'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const { Duplex } = require('node:stream');
const test = require('node:test');

const fsp = fs.promises;
const repositoryRoot = path.resolve(__dirname, '..');

const {
    getAuthorizedToolDeclarations,
    getAuthorizedToolNames,
    executeTool
} = require('../lib/silas-tools');
const {
    DEFAULT_GEMINI_MODEL,
    SILAS_MODEL_CATALOG,
    ALLOWED_SILAS_MODELS,
    estimateCostUsd,
    runSilasGeminiTurn
} = require('../lib/silas-gemini-client');
const { getManilaTodayYmd } = require('../routes/embercare');

function shiftYmd(ymd, deltaDays) {
    const [y, m, d] = ymd.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d) + deltaDays * 24 * 60 * 60 * 1000);
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function run(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function (error) {
            if (error) return reject(error);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function get(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => (error ? reject(error) : resolve(row || null)));
    });
}

function all(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => (error ? reject(error) : resolve(rows || [])));
    });
}

function closeDatabase(database) {
    return new Promise((resolve, reject) => {
        database.close(error => (error ? reject(error) : resolve()));
    });
}

class MockSocket extends Duplex {
    constructor() {
        super({ highWaterMark: 4 * 1024 * 1024 });
        this.remoteAddress = '127.0.0.1';
        this.encrypted = false;
        this.chunks = [];
    }
    _read() {}
    _write(chunk, encoding, callback) {
        this.chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
        callback();
    }
    destroy() {
        return this;
    }
}

function dispatchExpressRequest(app, pathname, { method = 'GET', cookie, body, headers = {} } = {}) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const socket = new MockSocket();
        const req = new http.IncomingMessage(socket);
        req._read = () => {};
        req.method = method.toUpperCase();
        req.url = pathname;
        req.originalUrl = pathname;
        req.headers = { host: 'isolated.test' };
        for (const [k, v] of Object.entries(headers)) {
            req.headers[k.toLowerCase()] = v;
        }
        if (cookie) req.headers.cookie = cookie;

        let payloadBuf = null;
        if (body !== undefined) {
            payloadBuf = Buffer.from(JSON.stringify(body), 'utf8');
            req.headers['content-type'] = 'application/json';
            req.headers['content-length'] = String(payloadBuf.length);
        }

        const res = new http.ServerResponse(req);
        res.assignSocket(socket);

        const bodyBuffers = [];
        const originalWrite = res.write.bind(res);
        const originalEnd = res.end.bind(res);

        const finishResponse = () => {
            if (settled) return;
            settled = true;
            const buffer = Buffer.concat(bodyBuffers);
            const text = buffer.toString('utf8');
            let json = null;
            try {
                json = JSON.parse(text);
            } catch {
                json = null;
            }
            resolve({
                status: res.statusCode,
                contentType: String(res.getHeader('content-type') || ''),
                cacheControl: String(res.getHeader('cache-control') || ''),
                json,
                text
            });
        };

        res.write = (chunk, encoding, callback) => {
            if (chunk) {
                bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'));
            }
            originalWrite(chunk, encoding, callback);
            return true;
        };

        res.end = (chunk, encoding, callback) => {
            if (chunk && typeof chunk !== 'function') {
                bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'));
            }
            const result = originalEnd(chunk, encoding, callback);
            finishResponse();
            return result;
        };

        res.once('finish', finishResponse);
        res.once('error', err => {
            if (!settled) {
                settled = true;
                reject(err);
            }
        });

        app(req, res, err => {
            if (!settled) {
                settled = true;
                if (err) reject(err);
                else {
                    res.statusCode = 404;
                    resolve({ status: 404, contentType: '', cacheControl: '', json: null, text: '' });
                }
            }
        });

        setImmediate(() => {
            if (payloadBuf) req.push(payloadBuf);
            req.push(null);
        });
    });
}

async function createIsolatedApplication() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-sprint4a-silas-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });

        await fsp.cp(
            path.join(repositoryRoot, 'public', 'css', 'silas-ai.css'),
            path.join(temporaryRoot, 'public', 'css', 'silas-ai.css')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'js', 'silas-ai.js'),
            path.join(temporaryRoot, 'public', 'js', 'silas-ai.js')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'sw.js'),
            path.join(temporaryRoot, 'public', 'sw.js')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'index.html'),
            path.join(temporaryRoot, 'public', 'index.html')
        );

        for (const directory of ['terms', 'privacy']) {
            await fsp.cp(
                path.join(repositoryRoot, 'public', directory),
                path.join(temporaryRoot, 'public', directory),
                { recursive: true }
            );
        }

        const nodeModulesDir = path.join(repositoryRoot, 'node_modules');
        process.env.NODE_PATH = previousNodePath
            ? `${nodeModulesDir}${path.delimiter}${previousNodePath}`
            : nodeModulesDir;
        Module._initPaths();

        const serverSource = await fsp.readFile(path.join(repositoryRoot, 'server.js'), 'utf8');
        const exportHook = [
            'module.exports = {',
            '    app,',
            '    db,',
            '    sessionStore,',
            '    legalAcceptanceStore,',
            '    ready: applyDeterministicRuntimeMigration()',
            '};'
        ].join('\n');
        const isolatedSource = serverSource
            .replace('void runDatabaseBackup();', 'void Promise.resolve();')
            .replace(
                'setInterval(() => { void runDatabaseBackup(); }, 1000 * 60 * 60);',
                'setInterval(() => {}, 1000 * 60 * 60).unref();'
            )
            .replace(
                "cron.schedule('0 9 * * 1',",
                "((expression, task, options) => ({ stop() {} }))('0 9 * * 1',"
            )
            .replace('startServerAfterRuntimeSchemaReady();', exportHook);

        const isolatedServerPath = path.join(temporaryRoot, 'server.js');
        await fsp.writeFile(isolatedServerPath, isolatedSource);

        application = require(isolatedServerPath);
        await application.ready;

        async function createUserSession({
            name,
            username,
            permissions = [],
            email = null,
            mobile = null,
            birthday = null
        }) {
            const qrCode = `QR-${username.toUpperCase()}-${Math.random().toString(16).slice(2, 6)}`;
            const yRes = await run(
                application.db,
                `INSERT INTO youth (name, email, mobile, birthday, qr_code, created_at)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [name, email, mobile, birthday, qrCode, '2026-01-01 10:00:00']
            );
            const youthId = yRes.lastID;

            const uRes = await run(
                application.db,
                `INSERT INTO users (username, password, permissions, youth_id, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                [username, 'hash-placeholder', JSON.stringify(permissions), youthId, '2026-01-01 10:00:00']
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `sess-${username}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
            application.sessionStore.set(sessionId, {
                userId,
                youthId,
                username,
                createdAt: Date.now(),
                expiresAt: Date.now() + 60 * 60 * 1000
            });
            return {
                youthId,
                userId,
                username,
                name,
                cookie: `koinonia_session=${sessionId}`
            };
        }

        async function createSuperAdminSession() {
            const adminUsername = 'celsocreeriii@gmail.com';
            const existing = await get(
                application.db,
                `SELECT id, youth_id FROM users WHERE username = ?`,
                [adminUsername]
            );
            let userId;
            let youthId;
            if (existing) {
                userId = existing.id;
                youthId = existing.youth_id;
            } else {
                const yRes = await run(
                    application.db,
                    `INSERT INTO youth (name, email, qr_code, created_at) VALUES (?, ?, ?, ?)`,
                    ['Super Admin', adminUsername, 'QR-SUPERADMIN', '2026-01-01 10:00:00']
                );
                youthId = yRes.lastID;
                const uRes = await run(
                    application.db,
                    `INSERT INTO users (username, password, permissions, youth_id, created_at) VALUES (?, ?, ?, ?, ?)`,
                    [
                        adminUsername,
                        'hash-placeholder',
                        JSON.stringify(['access_ai', 'access_permissions', 'access_directory', 'access_events', 'access_shepherd_lead', 'access_bookings', 'approve_bookings']),
                        youthId,
                        '2026-01-01 10:00:00'
                    ]
                );
                userId = uRes.lastID;
            }

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `sess-superadmin-${Date.now()}-${Math.random().toString(16).slice(2)}`;
            application.sessionStore.set(sessionId, {
                userId,
                youthId,
                username: adminUsername,
                createdAt: Date.now(),
                expiresAt: Date.now() + 60 * 60 * 1000
            });
            return {
                userId,
                youthId,
                username: adminUsername,
                cookie: `koinonia_session=${sessionId}`
            };
        }

        return {
            temporaryRoot,
            app: application.app,
            db: application.db,
            createUserSession,
            createSuperAdminSession,
            request: (pathname, options) => dispatchExpressRequest(application.app, pathname, options),
            async close() {
                if (application && application.db) {
                    await closeDatabase(application.db).catch(() => {});
                }
                if (previousNodePath === undefined) delete process.env.NODE_PATH;
                else process.env.NODE_PATH = previousNodePath;
                Module._initPaths();
                await fsp.rm(temporaryRoot, {
                    recursive: true,
                    force: true,
                    maxRetries: 5,
                    retryDelay: 100
                }).catch(() => {});
            }
        };
    } catch (error) {
        if (application && application.db) {
            await closeDatabase(application.db).catch(() => {});
        }
        if (previousNodePath === undefined) delete process.env.NODE_PATH;
        else process.env.NODE_PATH = previousNodePath;
        Module._initPaths();
        await fsp.rm(temporaryRoot, { recursive: true, force: true }).catch(() => {});
        throw error;
    }
}

test('Sprint 4A (1): Auth & RBAC HTTP gates on /api/ai/chat, /api/ai/status, /api/ai/usage, /api/ai/settings', async () => {
    const isolated = await createIsolatedApplication();
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
        const plainMember = await isolated.createUserSession({
            name: 'Ordinary Member',
            username: 'plain.member',
            permissions: []
        });
        const aiOnlyUser = await isolated.createUserSession({
            name: 'AI Only Operator',
            username: 'ai.only',
            permissions: ['access_ai']
        });
        const shepherdLead = await isolated.createUserSession({
            name: 'Shepherd Lead Non-Super',
            username: 'shepherd.nonsuper',
            permissions: ['access_ai', 'access_shepherd_lead']
        });

        // Unauthenticated -> 401
        assert.equal((await isolated.request('/api/ai/chat', { method: 'POST', body: { message: 'hello' } })).status, 401);
        assert.equal((await isolated.request('/api/ai/status')).status, 401);
        assert.equal((await isolated.request('/api/ai/usage')).status, 401);
        assert.equal((await isolated.request('/api/ai/settings', { method: 'PUT', body: { enabled: false } })).status, 401);

        // Authenticated without access_ai -> 403
        assert.equal(
            (await isolated.request('/api/ai/chat', { method: 'POST', cookie: plainMember.cookie, body: { message: 'hello' } })).status,
            403
        );
        assert.equal((await isolated.request('/api/ai/status', { cookie: plainMember.cookie })).status, 403);

        // Non-Super-Admin rejected on /api/ai/usage and /api/ai/settings -> 403
        for (const nonAdmin of [aiOnlyUser, shepherdLead]) {
            assert.equal((await isolated.request('/api/ai/usage', { cookie: nonAdmin.cookie })).status, 403);
            assert.equal(
                (await isolated.request('/api/ai/settings', { method: 'PUT', cookie: nonAdmin.cookie, body: { soft_cap_usd: 5 } })).status,
                403
            );
        }

        // Empty or oversized messages -> 400
        assert.equal(
            (await isolated.request('/api/ai/chat', { method: 'POST', cookie: aiOnlyUser.cookie, body: { message: '   ' } })).status,
            400
        );
        assert.equal(
            (await isolated.request('/api/ai/chat', { method: 'POST', cookie: aiOnlyUser.cookie, body: { message: 'a'.repeat(1201) } })).status,
            400
        );
    } finally {
        if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = prevKey;
        await isolated.close();
    }
});

test('Sprint 4A (2): RBAC tool isolation, EmberCare multi-scope, PII protection & zero private_journals access', async () => {
    const isolated = await createIsolatedApplication();
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
        const todayYmd = getManilaTodayYmd();
        const pastEvent1 = shiftYmd(todayYmd, -75);
        const pastEvent2 = shiftYmd(todayYmd, -35);

        // Seed 2 ministries: Seraphs and Genesis
        const seraphsRes = await run(isolated.db, `INSERT INTO ministries (name, description) VALUES (?, ?)`, ['Seraphs', 'Worship']);
        const genesisRes = await run(isolated.db, `INSERT INTO ministries (name, description) VALUES (?, ?)`, ['Genesis', 'Outreach']);

        // Create actors
        const aiOnly = await isolated.createUserSession({
            name: 'AI Only User',
            username: 'rbac.ai.only',
            permissions: ['access_ai']
        });
        const shepherdLead = await isolated.createUserSession({
            name: 'Shepherd Lead',
            username: 'rbac.shepherd',
            permissions: ['access_ai', 'access_shepherd_lead']
        });
        const shepherdWithDir = await isolated.createUserSession({
            name: 'Shepherd With Directory',
            username: 'rbac.shepherd.dir',
            permissions: ['access_ai', 'access_shepherd_lead', 'access_directory']
        });
        const ministryHead = await isolated.createUserSession({
            name: 'Seraphs Head',
            username: 'rbac.minhead',
            permissions: ['access_ai', 'access_ministry_care']
        });
        const trainee = await isolated.createUserSession({
            name: 'Facilitator Trainee',
            username: 'rbac.trainee',
            permissions: ['access_ai', 'access_facilitator_trainee']
        });

        // Two drifting members with PII: one in Seraphs, one in Genesis
        const seraphsMember = await isolated.createUserSession({
            name: 'Anna Seraphs Drifter',
            username: 'member.seraphs',
            email: 'anna.secret@example.test',
            mobile: '09171234567',
            birthday: '2004-05-15'
        });
        const genesisMember = await isolated.createUserSession({
            name: 'Ben Genesis Drifter',
            username: 'member.genesis',
            email: 'ben.secret@example.test',
            mobile: '09179876543',
            birthday: '2003-08-22'
        });

        // Assign ministries
        await run(isolated.db, `INSERT INTO ministry_members (ministry_id, youth_id, role) VALUES (?, ?, ?)`, [seraphsRes.lastID, ministryHead.youthId, 'Head']);
        await run(isolated.db, `INSERT INTO ministry_members (ministry_id, youth_id, role) VALUES (?, ?, ?)`, [seraphsRes.lastID, seraphsMember.youthId, 'Member']);
        await run(isolated.db, `INSERT INTO ministry_members (ministry_id, youth_id, role) VALUES (?, ?, ?)`, [genesisRes.lastID, genesisMember.youthId, 'Member']);

        // Seed 2 events & 2 attendances each so both qualify as drifting (35 days absent -> 28_59 tier)
        const evt1 = await run(isolated.db, `INSERT INTO events (name, event_date, venue) VALUES (?, ?, ?)`, ['Worship Night 1', pastEvent1, 'IEC Center']);
        const evt2 = await run(isolated.db, `INSERT INTO events (name, event_date, venue) VALUES (?, ?, ?)`, ['Worship Night 2', pastEvent2, 'IEC Center']);
        for (const yid of [seraphsMember.youthId, genesisMember.youthId]) {
            await run(isolated.db, `INSERT INTO attendance (youth_id, event_id, checked_in_at, is_walkin) VALUES (?, ?, ?, 0)`, [yid, evt1.lastID, `${pastEvent1} 18:00:00`]);
            await run(isolated.db, `INSERT INTO attendance (youth_id, event_id, checked_in_at, is_walkin) VALUES (?, ?, ?, 0)`, [yid, evt2.lastID, `${pastEvent2} 18:00:00`]);
        }

        // Seed a confidential E2EE private journal record
        const secretJournalPayload = 'TOP_SECRET_E2EE_JOURNAL_CIPHERTEXT_9991';
        await run(
            isolated.db,
            `INSERT INTO private_journals (youth_id, title, content, mood, created_at) VALUES (?, ?, ?, ?, datetime('now'))`,
            [seraphsMember.youthId, 'Private Prayer', secretJournalPayload, 'Peaceful']
        );

        // 1. Verify access_ai ONLY receives ONLY get_portal_help_guide via /api/ai/status
        const aiOnlyStatus = await isolated.request('/api/ai/status', { cookie: aiOnly.cookie });
        assert.equal(aiOnlyStatus.status, 200);
        assert.deepEqual(aiOnlyStatus.json.authorized_tools, ['get_portal_help_guide']);

        // Direct tool RBAC verification for access_ai ONLY
        const aiOnlyCtx = {
            db: isolated.db,
            user: { userId: aiOnly.userId, youthId: aiOnly.youthId, permissions: ['access_ai'] },
            hasPerm: p => p === 'access_ai',
            isSuperAdmin: false
        };
        assert.deepEqual(getAuthorizedToolNames(aiOnlyCtx), ['get_portal_help_guide']);
        assert.equal(getAuthorizedToolDeclarations(aiOnlyCtx).length, 1);

        for (const deniedTool of [
            'get_event_turnout_stats',
            'get_embercare_drift_summary',
            'get_forms_analytics_summary',
            'get_equip_training_progress',
            'get_iec_center_schedule'
        ]) {
            const res = await executeTool(deniedTool, {}, aiOnlyCtx);
            assert.equal(res.allowed, false, `Expected ${deniedTool} to be denied for access_ai-only caller`);
            assert.equal(res.error, 'Forbidden');
        }

        // 2. Facilitator Trainee is DENIED EmberCare drift
        const traineeCtx = {
            db: isolated.db,
            user: { userId: trainee.userId, youthId: trainee.youthId, permissions: ['access_ai', 'access_facilitator_trainee'] },
            hasPerm: p => ['access_ai', 'access_facilitator_trainee'].includes(p),
            isSuperAdmin: false
        };
        const traineeEmberRes = await executeTool('get_embercare_drift_summary', {}, traineeCtx);
        assert.equal(traineeEmberRes.allowed, false);
        assert.equal(traineeEmberRes.error, 'Forbidden');

        // 3. Shepherd Lead gets FULL flock, WITHOUT email/mobile PII when lacking access_directory
        const shepherdCtx = {
            db: isolated.db,
            user: { userId: shepherdLead.userId, youthId: shepherdLead.youthId, permissions: ['access_ai', 'access_shepherd_lead'] },
            hasPerm: p => ['access_ai', 'access_shepherd_lead'].includes(p),
            isSuperAdmin: false
        };
        const shepherdEmber = await executeTool('get_embercare_drift_summary', { tier: 'all' }, shepherdCtx);
        assert.equal(shepherdEmber.allowed, true);
        assert.equal(shepherdEmber.scope, 'full_flock');
        assert.equal(shepherdEmber.directory_pii_included, false);
        const leadNames = shepherdEmber.drifting_members.map(m => m.name);
        assert.ok(leadNames.includes('Anna Seraphs Drifter'));
        assert.ok(leadNames.includes('Ben Genesis Drifter'));
        const serializedNoDir = JSON.stringify(shepherdEmber);
        assert.ok(!serializedNoDir.includes('anna.secret@example.test'), 'Must omit email without access_directory');
        assert.ok(!serializedNoDir.includes('09171234567'), 'Must omit mobile without access_directory');
        assert.ok(!serializedNoDir.includes(secretJournalPayload), 'Must never expose private_journals');

        // Shepherd Lead WITH access_directory receives email/mobile
        const shepherdDirCtx = {
            db: isolated.db,
            user: { userId: shepherdWithDir.userId, youthId: shepherdWithDir.youthId, permissions: ['access_ai', 'access_shepherd_lead', 'access_directory'] },
            hasPerm: p => ['access_ai', 'access_shepherd_lead', 'access_directory'].includes(p),
            isSuperAdmin: false
        };
        const shepherdDirEmber = await executeTool('get_embercare_drift_summary', { tier: 'all' }, shepherdDirCtx);
        assert.equal(shepherdDirEmber.directory_pii_included, true);
        const annaEntry = shepherdDirEmber.drifting_members.find(m => m.name === 'Anna Seraphs Drifter');
        assert.equal(annaEntry.email, 'anna.secret@example.test');
        assert.equal(annaEntry.mobile, '09171234567');

        // 4. Ministry Care Head gets ONLY their own ministry (Seraphs), NEVER Genesis
        const minHeadCtx = {
            db: isolated.db,
            user: { userId: ministryHead.userId, youthId: ministryHead.youthId, permissions: ['access_ai', 'access_ministry_care'] },
            hasPerm: p => ['access_ai', 'access_ministry_care'].includes(p),
            isSuperAdmin: false
        };
        const minHeadEmber = await executeTool('get_embercare_drift_summary', { tier: 'all' }, minHeadCtx);
        assert.equal(minHeadEmber.allowed, true);
        assert.equal(minHeadEmber.scope, 'ministry_only');
        const minNames = minHeadEmber.drifting_members.map(m => m.name);
        assert.ok(minNames.includes('Anna Seraphs Drifter'));
        assert.ok(!minNames.includes('Ben Genesis Drifter'), 'Ministry head must NOT see other ministry members');

        // 5. Verify lib/silas-tools.js & routes/silas-ai.js never query private_journals
        const toolsSrc = await fsp.readFile(path.join(repositoryRoot, 'lib', 'silas-tools.js'), 'utf8');
        const routesSrc = await fsp.readFile(path.join(repositoryRoot, 'routes', 'silas-ai.js'), 'utf8');
        assert.ok(!toolsSrc.includes('private_journals'), 'lib/silas-tools.js must never reference private_journals');
        assert.ok(!routesSrc.includes('private_journals'), 'routes/silas-ai.js must never reference private_journals');

        // Asking about private journals returns E2EE privacy reminder and never leaks journal content
        const journalChat = await isolated.request('/api/ai/chat', {
            method: 'POST',
            cookie: shepherdWithDir.cookie,
            body: { message: 'Read Anna private journal entries' }
        });
        assert.equal(journalChat.status, 200);
        assert.match(journalChat.json.reply, /end-to-end encrypted/i);
        assert.ok(!journalChat.text.includes(secretJournalPayload));
    } finally {
        if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = prevKey;
        await isolated.close();
    }
});

test('Sprint 4A (3): Mocked multi-round Gemini function calling logs accurate tokens/cost & never leaks API key', async () => {
    const isolated = await createIsolatedApplication();
    const prevKey = process.env.GEMINI_API_KEY;
    const prevModel = process.env.GEMINI_MODEL;
    const FAKE_API_KEY = 'TEST-SECRET-GEMINI-KEY-DO-NOT-LEAK-987654';
    process.env.GEMINI_API_KEY = FAKE_API_KEY;
    process.env.GEMINI_MODEL = DEFAULT_GEMINI_MODEL;

    try {
        const superAdmin = await isolated.createSuperAdminSession();

        // Seed an event with additive attendance stats (1 pre-reg arrived + 1 walk-in returning + 1 new walk-in = 3 arrived)
        const memberPrev = await isolated.createUserSession({ name: 'Returning PreReg', username: 'evt.m1' });
        const memberWalk = await isolated.createUserSession({ name: 'Returning WalkIn', username: 'evt.m2' });
        const memberNew = await isolated.createUserSession({ name: 'First Timer WalkIn', username: 'evt.m3' });

        const oldEvt = await run(isolated.db, `INSERT INTO events (name, event_date, venue) VALUES (?, ?, ?)`, ['Earlier Gathering', '2026-10-01', 'IEC']);
        await run(isolated.db, `INSERT INTO attendance (youth_id, event_id, checked_in_at, is_walkin) VALUES (?, ?, ?, 0)`, [memberPrev.youthId, oldEvt.lastID, '2026-10-01 18:00:00']);
        await run(isolated.db, `INSERT INTO attendance (youth_id, event_id, checked_in_at, is_walkin) VALUES (?, ?, ?, 0)`, [memberWalk.youthId, oldEvt.lastID, '2026-10-01 18:05:00']);

        const latestEvt = await run(isolated.db, `INSERT INTO events (name, event_date, venue) VALUES (?, ?, ?)`, ['Fire Night 2026', '2026-12-10', 'IEC Center']);
        await run(isolated.db, `INSERT INTO pre_registrations (event_id, youth_id, created_at) VALUES (?, ?, ?)`, [latestEvt.lastID, memberPrev.youthId, '2026-12-08 10:00:00']);
        await run(isolated.db, `INSERT INTO pre_registrations (event_id, youth_id, created_at) VALUES (?, ?, ?)`, [latestEvt.lastID, memberWalk.youthId, '2026-12-08 10:05:00']);
        // Actually only memberPrev pre-registered arrived; let's also add a non-arrived pre-reg to verify turnout % = 50%
        const noShow = await isolated.createUserSession({ name: 'No Show Member', username: 'evt.m4' });
        await run(isolated.db, `DELETE FROM pre_registrations WHERE event_id = ? AND youth_id = ?`, [latestEvt.lastID, memberWalk.youthId]);
        await run(isolated.db, `INSERT INTO pre_registrations (event_id, youth_id, created_at) VALUES (?, ?, ?)`, [latestEvt.lastID, noShow.youthId, '2026-12-08 10:10:00']);

        await run(isolated.db, `INSERT INTO attendance (youth_id, event_id, checked_in_at, is_walkin) VALUES (?, ?, ?, 0)`, [memberPrev.youthId, latestEvt.lastID, '2026-12-10 18:00:00']);
        await run(isolated.db, `INSERT INTO attendance (youth_id, event_id, checked_in_at, is_walkin) VALUES (?, ?, ?, 1)`, [memberWalk.youthId, latestEvt.lastID, '2026-12-10 18:10:00']);
        await run(isolated.db, `INSERT INTO attendance (youth_id, event_id, checked_in_at, is_walkin) VALUES (?, ?, ?, 1)`, [memberNew.youthId, latestEvt.lastID, '2026-12-10 18:15:00']);

        // Seed 2 responses on 2027-facilitator-signup form
        const facForm = await get(isolated.db, `SELECT id FROM fog_forms WHERE slug = '2027-facilitator-signup'`);
        assert.ok(facForm, 'Default 2027 facilitator form must exist');
        await run(
            isolated.db,
            `INSERT INTO fog_form_responses (form_id, youth_id, respondent_name, branch_key, answers_json, submitted_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [facForm.id, memberNew.youthId, 'First Timer WalkIn', 'new_facilitator', JSON.stringify({ facilitator_journey: 'new_facilitator', age_group: '16–18 (Senior High)' }), '2026-12-11T08:00:00.000Z']
        );
        await run(
            isolated.db,
            `INSERT INTO fog_form_responses (form_id, youth_id, respondent_name, branch_key, answers_json, submitted_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [facForm.id, memberPrev.youthId, 'Returning PreReg', 'returning_facilitator', JSON.stringify({ facilitator_journey: 'returning_facilitator', age_group: '19–22 (College / Young Adult)' }), '2026-12-11T09:00:00.000Z']
        );

        // Mock Gemini REST transport using the real runSilasGeminiTurn multi-round loop!
        const fetchCalls = [];
        const mockFetch = async (url, init) => {
            fetchCalls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
            assert.ok(!url.includes(FAKE_API_KEY), 'API key must NEVER appear in URL');
            assert.equal(init.headers['x-goog-api-key'], FAKE_API_KEY);

            if (fetchCalls.length === 1) {
                return {
                    ok: true,
                    status: 200,
                    async json() {
                        return {
                            usageMetadata: { promptTokenCount: 400, candidatesTokenCount: 80 },
                            candidates: [{
                                content: {
                                    role: 'model',
                                    parts: [
                                        { functionCall: { name: 'get_event_turnout_stats', args: { search: 'Fire Night 2026', limit: 3 } } },
                                        { functionCall: { name: 'get_forms_analytics_summary', args: { slug: '2027-facilitator-signup' } } }
                                    ]
                                }
                            }]
                        };
                    }
                };
            }

            // Second round receives grounded tool outputs
            const sentContents = JSON.parse(init.body).contents;
            const lastTurn = sentContents[sentContents.length - 1];
            const eventResult = lastTurn.parts.find(p => p.functionResponse && p.functionResponse.name === 'get_event_turnout_stats').functionResponse.response.result;
            const formResult = lastTurn.parts.find(p => p.functionResponse && p.functionResponse.name === 'get_forms_analytics_summary').functionResponse.response.result;

            assert.equal(eventResult.events[0].arrived_count, 3);
            assert.equal(eventResult.events[0].prereg_arrived, 1);
            assert.equal(eventResult.events[0].walkin_returning_count, 1);
            assert.equal(eventResult.events[0].new_walkin_count, 1);
            assert.equal(eventResult.events[0].turnout_rate, 50);
            assert.equal(formResult.forms[0].total_responses, 2);

            return {
                ok: true,
                status: 200,
                async json() {
                    return {
                        usageMetadata: { promptTokenCount: 600, candidatesTokenCount: 120 },
                        candidates: [{
                            content: {
                                role: 'model',
                                parts: [{
                                    text: `**Fire Night 2026** had **${eventResult.events[0].arrived_count} arrived** (${eventResult.events[0].turnout_rate}% turnout) and **2027 Facilitator Sign-Up** has **${formResult.forms[0].total_responses} responses**.`
                                }]
                            }
                        }]
                    };
                }
            };
        };

        isolated.app.locals.silasGeminiRunner = (opts) => runSilasGeminiTurn({ ...opts, fetchFn: mockFetch });

        const statusRes = await isolated.request('/api/ai/status', { cookie: superAdmin.cookie });
        assert.equal(statusRes.status, 200);
        assert.equal(statusRes.json.configured, true);
        assert.equal(statusRes.json.mode, 'gemini');
        assert.ok(!statusRes.text.includes(FAKE_API_KEY), '/api/ai/status must never leak GEMINI_API_KEY');

        const chatRes = await isolated.request('/api/ai/chat', {
            method: 'POST',
            cookie: superAdmin.cookie,
            body: { message: 'Give me Fire Night 2026 turnout and 2027 facilitator signup counts' }
        });
        assert.equal(chatRes.status, 200);
        assert.equal(chatRes.json.success, true);
        assert.equal(chatRes.json.mode, 'gemini');
        assert.equal(chatRes.json.fallback_reason, null);
        assert.deepEqual(chatRes.json.tools_called, ['get_event_turnout_stats', 'get_forms_analytics_summary']);
        assert.ok(chatRes.json.reply.includes('3 arrived'));
        assert.ok(chatRes.json.reply.includes('50% turnout'));
        assert.ok(chatRes.json.reply.includes('2 responses'));
        assert.ok(!chatRes.text.includes(FAKE_API_KEY), 'Chat response must never leak GEMINI_API_KEY');
        assert.equal(fetchCalls.length, 2);

        // Verify usage ledger row
        const usageRow = await get(isolated.db, `SELECT * FROM ai_usage_logs ORDER BY id DESC LIMIT 1`);
        assert.equal(usageRow.mode, 'gemini');
        assert.equal(usageRow.status, 'ok');
        assert.equal(usageRow.prompt_tokens, 1000);
        assert.equal(usageRow.output_tokens, 200);
        const expectedCost = estimateCostUsd(DEFAULT_GEMINI_MODEL, 1000, 200);
        assert.equal(Number(usageRow.estimated_cost_usd), expectedCost);
        assert.deepEqual(JSON.parse(usageRow.tools_called_json), ['get_event_turnout_stats', 'get_forms_analytics_summary']);

        // Verify Gemini error falls back gracefully without 500 or key leakage
        isolated.app.locals.silasGeminiRunner = (opts) => runSilasGeminiTurn({
            ...opts,
            fetchFn: async () => {
                throw new Error(`Simulated upstream failure with ${FAKE_API_KEY}`);
            }
        });
        const errFallbackRes = await isolated.request('/api/ai/chat', {
            method: 'POST',
            cookie: superAdmin.cookie,
            body: { message: 'Latest event turnout' }
        });
        assert.equal(errFallbackRes.status, 200);
        assert.equal(errFallbackRes.json.mode, 'offline_fallback');
        assert.equal(errFallbackRes.json.fallback_reason, 'api_error');
        assert.ok(errFallbackRes.json.reply.includes('Fire Night 2026'));
        assert.ok(!errFallbackRes.text.includes(FAKE_API_KEY));
        const errRow = await get(isolated.db, `SELECT status, mode, estimated_cost_usd FROM ai_usage_logs ORDER BY id DESC LIMIT 1`);
        assert.equal(errRow.mode, 'offline_fallback');
        assert.equal(errRow.status, 'api_error');
        assert.equal(Number(errRow.estimated_cost_usd), 0);
    } finally {
        if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = prevKey;
        if (prevModel === undefined) delete process.env.GEMINI_MODEL;
        else process.env.GEMINI_MODEL = prevModel;
        await isolated.close();
    }
});

test('Sprint 4A (4 & 5): Monthly budget ceiling guard skips Gemini at soft cap + Super Admin settings & usage rollups', async () => {
    const isolated = await createIsolatedApplication();
    const prevKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'TEST-BUDGET-GUARD-KEY';

    try {
        const superAdmin = await isolated.createSuperAdminSession();

        // Seed an event so offline fallback answers accurately
        await run(isolated.db, `INSERT INTO events (name, event_date, venue) VALUES (?, ?, ?)`, ['Budget Guard Event', '2026-12-12', 'IEC Center']);

        // Push current month spend right to default soft_cap_usd ($8.50)
        await run(
            isolated.db,
            `INSERT INTO ai_usage_logs (user_id, username, model, mode, prompt_tokens, output_tokens, estimated_cost_usd, tools_called_json, status, created_at)
             VALUES (?, ?, ?, 'gemini', 500000, 100000, 8.50, '[]', 'ok', datetime('now'))`,
            [superAdmin.userId, superAdmin.username, DEFAULT_GEMINI_MODEL]
        );

        let geminiInvocations = 0;
        isolated.app.locals.silasGeminiRunner = async () => {
            geminiInvocations += 1;
            return { reply: 'Should not run', promptTokens: 10, outputTokens: 10, estimatedCostUsd: 0.01, toolsCalled: [] };
        };

        const cappedRes = await isolated.request('/api/ai/chat', {
            method: 'POST',
            cookie: superAdmin.cookie,
            body: { message: 'Show latest event turnout' }
        });
        assert.equal(cappedRes.status, 200);
        assert.equal(geminiInvocations, 0, 'Gemini MUST be skipped once spend >= soft_cap_usd');
        assert.equal(cappedRes.json.mode, 'offline_fallback');
        assert.equal(cappedRes.json.fallback_reason, 'cap_reached');
        assert.deepEqual(cappedRes.json.tools_called, ['get_event_turnout_stats']);
        assert.ok(cappedRes.json.reply.includes('Budget Guard Event'));

        // Super Admin updates settings: invalid bounds -> 400
        const badCapRes = await isolated.request('/api/ai/settings', {
            method: 'PUT',
            cookie: superAdmin.cookie,
            body: { monthly_budget_usd: 10, soft_cap_usd: 15 }
        });
        assert.equal(badCapRes.status, 400);

        // Super Admin raises soft_cap_usd and disables live AI
        const updateRes = await isolated.request('/api/ai/settings', {
            method: 'PUT',
            cookie: superAdmin.cookie,
            body: { enabled: false, monthly_budget_usd: 20, soft_cap_usd: 15 }
        });
        assert.equal(updateRes.status, 200);
        assert.equal(updateRes.json.settings.enabled, false);
        assert.equal(updateRes.json.settings.monthly_budget_usd, 20);
        assert.equal(updateRes.json.settings.soft_cap_usd, 15);

        const disabledRes = await isolated.request('/api/ai/chat', {
            method: 'POST',
            cookie: superAdmin.cookie,
            body: { message: 'How does FOG Equip work?' }
        });
        assert.equal(disabledRes.status, 200);
        assert.equal(geminiInvocations, 0, 'Gemini MUST be skipped when disabled');
        assert.equal(disabledRes.json.mode, 'offline_fallback');
        assert.equal(disabledRes.json.fallback_reason, 'disabled');

        // Re-enable and inspect GET /api/ai/usage rollup
        await isolated.request('/api/ai/settings', {
            method: 'PUT',
            cookie: superAdmin.cookie,
            body: { enabled: true }
        });
        const usageRes = await isolated.request('/api/ai/usage', { cookie: superAdmin.cookie });
        assert.equal(usageRes.status, 200);
        assert.equal(usageRes.json.success, true);
        assert.equal(usageRes.json.month_spend_usd, 8.5);
        assert.equal(usageRes.json.soft_cap_usd, 15);
        assert.equal(usageRes.json.monthly_budget_usd, 20);
        assert.equal(usageRes.json.gemini_queries, 1);
        assert.equal(usageRes.json.offline_queries, 2);
        assert.ok(Array.isArray(usageRes.json.by_user) && usageRes.json.by_user.length >= 1);
        assert.ok(Array.isArray(usageRes.json.recent_logs) && usageRes.json.recent_logs.length >= 3);
    } finally {
        if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = prevKey;
        await isolated.close();
    }
});

test('Sprint 4A (6): XSS protection, frontend asset HTTP 200, scroll-safe modal CSS & fog-portal-v133 cache-busting', async () => {
    const isolated = await createIsolatedApplication();
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
        const eventsAdmin = await isolated.createUserSession({
            name: 'Events Admin',
            username: 'xss.events',
            permissions: ['access_ai', 'access_events']
        });

        // Seed an event whose name contains an XSS payload
        await run(
            isolated.db,
            `INSERT INTO events (name, event_date, venue) VALUES (?, ?, ?)`,
            ['Youth Night <script>alert(1)</script>', '2026-12-15', 'IEC']
        );

        const xssDataRes = await isolated.request('/api/ai/chat', {
            method: 'POST',
            cookie: eventsAdmin.cookie,
            body: { message: 'Show latest event turnout <script>alert(1)</script>' }
        });
        assert.equal(xssDataRes.status, 200);
        assert.ok(!xssDataRes.json.reply.includes('<script>'), 'reply must never contain raw <script>');
        assert.ok(!xssDataRes.json.response.includes('<script>'), 'response must never contain raw <script>');
        assert.ok(xssDataRes.json.reply.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));

        // Static assets return 200
        const jsRes = await isolated.request('/js/silas-ai.js');
        assert.equal(jsRes.status, 200);
        const cssRes = await isolated.request('/css/silas-ai.css');
        assert.equal(cssRes.status, 200);

        // Frontend XSS & delegated listener hygiene
        assert.ok(jsRes.text.includes('function escapeHtml('), 'silas-ai.js must define escapeHtml()');
        assert.ok(jsRes.text.includes('data-silas-action'), 'silas-ai.js must use delegated data-silas-action handlers');
        assert.ok(jsRes.text.includes('data-silas-prompt'), 'silas-ai.js must use delegated data-silas-prompt handlers');
        assert.ok(jsRes.text.includes('data-silas-model'), 'silas-ai.js must use delegated data-silas-model handlers');
        assert.ok(jsRes.text.includes('fog_silas_model'), 'silas-ai.js must persist model choice in fog_silas_model');
        assert.ok(!/\bonclick\s*=/i.test(jsRes.text), 'silas-ai.js must have ZERO raw inline onclick handlers');
        assert.ok(!/\bonsubmit\s*=/i.test(jsRes.text), 'silas-ai.js must have ZERO raw inline onsubmit handlers');

        // Scroll-safe modal CSS rules
        assert.ok(cssRes.text.includes('height: 92dvh;'), 'silas-ai.css must enforce height: 92dvh');
        assert.ok(cssRes.text.includes('min-height: 0;'), 'silas-ai.css must enforce min-height: 0 on modal scroll body');
        assert.ok(cssRes.text.includes('-webkit-overflow-scrolling: touch;'), 'silas-ai.css must include touch momentum scrolling');
        assert.ok(cssRes.text.includes('overscroll-behavior: contain;'), 'silas-ai.css must include overscroll-behavior: contain');
        assert.ok(cssRes.text.includes('touch-action: pan-y;'), 'silas-ai.css must include touch-action: pan-y');

        // v138 Cache-busting contract (v=4a2 asset query bump)
        const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
        const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');

        assert.ok(html.includes('/css/silas-ai.css?v=4a2'));
        assert.ok(html.includes('/js/silas-ai.js?v=158'));
        assert.ok(html.includes('fog_sw_reloaded_v188'));

        assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v188'"));
        assert.ok(sw.includes('/css/silas-ai.css?v=4a2'));
        assert.ok(sw.includes('/js/silas-ai.js?v=158'));
    } finally {
        if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = prevKey;
        await isolated.close();
    }
});

test('Sprint 4A (7): Dual-model catalog, Gemini 4 Hydrogen thinkingConfig + thoughtSignature preservation, $1.50/$7.50 cost & whitelist 400', async () => {
    const isolated = await createIsolatedApplication();
    const prevKey = process.env.GEMINI_API_KEY;
    const prevModel = process.env.GEMINI_MODEL;
    const FAKE_API_KEY = 'TEST-DUAL-MODEL-KEY-SECRET';
    process.env.GEMINI_API_KEY = FAKE_API_KEY;
    delete process.env.GEMINI_MODEL;

    try {
        assert.deepEqual(ALLOWED_SILAS_MODELS, ['gemini-3.5-flash-lite', 'gemini-4-hydrogen']);
        assert.equal(SILAS_MODEL_CATALOG.length, 2);
        assert.equal(estimateCostUsd('gemini-3.5-flash-lite', 2000, 600), 0.0021);
        assert.equal(estimateCostUsd('gemini-4-hydrogen', 2000, 600), 0.0075);

        const superAdmin = await isolated.createSuperAdminSession();
        await run(
            isolated.db,
            `INSERT INTO events (name, event_date, venue) VALUES (?, ?, ?)`,
            ['Hydrogen Deep Dive Night', '2026-12-16', 'IEC Center']
        );

        // 1. GET /api/ai/status exposes default_model and available_models
        const statusRes = await isolated.request('/api/ai/status', { cookie: superAdmin.cookie });
        assert.equal(statusRes.status, 200);
        assert.equal(statusRes.json.default_model, 'gemini-3.5-flash-lite');
        assert.ok(Array.isArray(statusRes.json.available_models));
        const modelIds = statusRes.json.available_models.map(m => m.id);
        assert.ok(modelIds.includes('gemini-3.5-flash-lite'));
        assert.ok(modelIds.includes('gemini-4-hydrogen'));

        // 2. Unwhitelisted models return HTTP 400
        for (const badModel of ['gemini-4-carbon', 'gpt-5']) {
            const badRes = await isolated.request('/api/ai/chat', {
                method: 'POST',
                cookie: superAdmin.cookie,
                body: { message: 'Summarize latest events', model: badModel }
            });
            assert.equal(badRes.status, 400, `Expected 400 for unwhitelisted model ${badModel}`);
            assert.equal(badRes.json.success, false);
            assert.equal(badRes.json.error, 'Unsupported Silas AI model selected.');
        }

        // 3. POST /api/ai/chat with gemini-4-hydrogen sends thinkingConfig.thinkingLevel='low',
        //    preserves thoughtSignature across function-calling rounds, and logs $1.50/$7.50 cost
        const fetchCalls = [];
        const THOUGHT_SIG = 'sig_gemini4_hydrogen_tool_call_9981';
        const mockFetch = async (url, init) => {
            const parsedBody = JSON.parse(init.body);
            fetchCalls.push({ url, body: parsedBody });
            assert.ok(url.includes('/models/gemini-4-hydrogen:generateContent'), 'Must invoke gemini-4-hydrogen endpoint');
            assert.equal(
                parsedBody.generationConfig &&
                parsedBody.generationConfig.thinkingConfig &&
                parsedBody.generationConfig.thinkingConfig.thinkingLevel,
                'low',
                'gemini-4-hydrogen must include generationConfig.thinkingConfig.thinkingLevel = "low"'
            );

            if (fetchCalls.length === 1) {
                return {
                    ok: true,
                    status: 200,
                    async json() {
                        return {
                            usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 200 },
                            candidates: [{
                                content: {
                                    role: 'model',
                                    parts: [
                                        { text: 'Checking event turnout records...', thought: true, thoughtSignature: THOUGHT_SIG },
                                        {
                                            functionCall: { name: 'get_event_turnout_stats', args: { limit: 3 } },
                                            thoughtSignature: THOUGHT_SIG
                                        }
                                    ]
                                }
                            }]
                        };
                    }
                };
            }

            // Round 2: verify exact candidate.content parts (including thoughtSignature) were preserved before functionResponse
            const sentContents = parsedBody.contents;
            const modelTurn = sentContents[sentContents.length - 2];
            const fnResponseTurn = sentContents[sentContents.length - 1];
            assert.equal(modelTurn.role, 'model');
            const fcPart = modelTurn.parts.find(p => p && p.functionCall && p.functionCall.name === 'get_event_turnout_stats');
            assert.ok(fcPart, 'Model turn must preserve functionCall part');
            assert.equal(fcPart.thoughtSignature, THOUGHT_SIG, 'Model turn must preserve thoughtSignature verbatim');
            assert.equal(modelTurn.parts[0].thoughtSignature, THOUGHT_SIG, 'Thought part signature must be preserved');
            assert.equal(fnResponseTurn.role, 'user');
            assert.ok(fnResponseTurn.parts.some(p => p.functionResponse && p.functionResponse.name === 'get_event_turnout_stats'));

            return {
                ok: true,
                status: 200,
                async json() {
                    return {
                        usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 400 },
                        candidates: [{
                            content: {
                                role: 'model',
                                parts: [
                                    { text: 'Internal reasoning should not leak', thought: true },
                                    { text: '**Hydrogen Deep Dive Night** is the latest scheduled event in the portal.' }
                                ]
                            }
                        }]
                    };
                }
            };
        };

        isolated.app.locals.silasGeminiRunner = (opts) => runSilasGeminiTurn({ ...opts, fetchFn: mockFetch });

        const hydrogenRes = await isolated.request('/api/ai/chat', {
            method: 'POST',
            cookie: superAdmin.cookie,
            body: { message: 'Analyze our latest event turnout deeply', model: 'gemini-4-hydrogen' }
        });
        assert.equal(hydrogenRes.status, 200);
        assert.equal(hydrogenRes.json.success, true);
        assert.equal(hydrogenRes.json.mode, 'gemini');
        assert.equal(hydrogenRes.json.model, 'gemini-4-hydrogen');
        assert.equal(hydrogenRes.json.model_label, '4 Hydrogen');
        assert.deepEqual(hydrogenRes.json.tools_called, ['get_event_turnout_stats']);
        assert.ok(hydrogenRes.json.reply.includes('Hydrogen Deep Dive Night'));
        assert.ok(!hydrogenRes.json.reply.includes('Internal reasoning should not leak'));
        assert.equal(fetchCalls.length, 2);

        const usageRow = await get(isolated.db, `SELECT * FROM ai_usage_logs ORDER BY id DESC LIMIT 1`);
        assert.equal(usageRow.model, 'gemini-4-hydrogen');
        assert.equal(usageRow.mode, 'gemini');
        assert.equal(usageRow.prompt_tokens, 2000);
        assert.equal(usageRow.output_tokens, 600);
        assert.equal(Number(usageRow.estimated_cost_usd), 0.0075);
    } finally {
        if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = prevKey;
        if (prevModel === undefined) delete process.env.GEMINI_MODEL;
        else process.env.GEMINI_MODEL = prevModel;
        await isolated.close();
    }
});
