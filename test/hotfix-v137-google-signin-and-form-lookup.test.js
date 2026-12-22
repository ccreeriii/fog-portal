'use strict';

const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const { Duplex } = require('node:stream');
const test = require('node:test');
const vm = require('node:vm');

const fsp = fs.promises;
const repositoryRoot = path.resolve(__dirname, '..');

function run(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function (error) {
            if (error) return reject(error);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function getRow(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => (error ? reject(error) : resolve(row || null)));
    });
}

function closeDatabase(database) {
    return new Promise((resolve, reject) => {
        database.close(error => (error ? reject(error) : resolve()));
    });
}

class MockSocket extends Duplex {
    constructor(remoteAddress = '127.0.0.1') {
        super({ highWaterMark: 4 * 1024 * 1024 });
        this.remoteAddress = remoteAddress;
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

function dispatchExpressRequest(app, pathname, { method = 'GET', cookie, body, headers = {}, remoteAddress = '127.0.0.1' } = {}) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const socket = new MockSocket(remoteAddress);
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
            const text = Buffer.concat(bodyBuffers).toString('utf8');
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

async function createIsolatedApplication({ envOverrides = {} } = {}) {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-hotfix-v137-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;
    const managedEnvKeys = ['GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_CLIENT_ID'];
    const savedEnv = {};
    for (const key of managedEnvKeys) {
        savedEnv[key] = process.env[key];
    }

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'public', 'sw.js'), path.join(temporaryRoot, 'public', 'sw.js'));
        await fsp.cp(path.join(repositoryRoot, 'public', 'index.html'), path.join(temporaryRoot, 'public', 'index.html'));
        for (const directory of ['terms', 'privacy']) {
            await fsp.cp(
                path.join(repositoryRoot, 'public', directory),
                path.join(temporaryRoot, 'public', directory),
                { recursive: true }
            );
        }

        delete process.env.GOOGLE_OAUTH_CLIENT_ID;
        delete process.env.GOOGLE_CLIENT_ID;
        for (const [key, value] of Object.entries(envOverrides)) {
            if (value === undefined || value === null) {
                delete process.env[key];
            } else {
                process.env[key] = String(value);
            }
        }

        const nodeModulesDir = path.join(repositoryRoot, 'node_modules');
        assert.ok(fs.existsSync(path.join(nodeModulesDir, 'express', 'package.json')));
        process.env.NODE_PATH = previousNodePath
            ? `${nodeModulesDir}${path.delimiter}${previousNodePath}`
            : nodeModulesDir;
        Module._initPaths();

        const serverSource = await fsp.readFile(path.join(repositoryRoot, 'server.js'), 'utf8');
        const exportHook = [
            'module.exports = {',
            '    app,',
            '    db,',
            '    campfireChallengeDatabase,',
            '    gameDatabase,',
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
                'const PASSWORD_RECOVERY_WORKER_INTERVAL_MS = 30 * 1000;',
                'const PASSWORD_RECOVERY_WORKER_INTERVAL_MS = 60 * 60 * 1000;'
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
        assert.equal(application.db.filename, path.join(temporaryRoot, 'fog_community.db'));

        return {
            ...application,
            temporaryRoot,
            request(pathname, options) {
                return dispatchExpressRequest(application.app, pathname, options);
            },
            async close() {
                for (const database of [
                    application && application.db,
                    application && application.campfireChallengeDatabase,
                    application && application.gameDatabase
                ]) {
                    if (database) await closeDatabase(database).catch(() => {});
                }
                for (const key of managedEnvKeys) {
                    if (savedEnv[key] === undefined) delete process.env[key];
                    else process.env[key] = savedEnv[key];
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
        for (const database of [
            application && application.db,
            application && application.campfireChallengeDatabase,
            application && application.gameDatabase
        ]) {
            if (database) await closeDatabase(database).catch(() => {});
        }
        for (const key of managedEnvKeys) {
            if (savedEnv[key] === undefined) delete process.env[key];
            else process.env[key] = savedEnv[key];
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
        throw error;
    }
}

async function seedMember(isolated, {
    name,
    email,
    mobile,
    birthday = '2003-06-15',
    age = 23,
    parentsName = 'Parent Secret',
    socialMedia = '@secret_handle',
    qrCode,
    username = null,
    permissions = []
}) {
    const youth = await run(
        isolated.db,
        `INSERT INTO youth (name, age, email, mobile, social_media, birthday, parents_name, qr_code, password, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'secret-youth-pw', '2026-12-16 09:00:00')`,
        [name, age, email, mobile, socialMedia, birthday, parentsName, qrCode]
    );
    if (!username) {
        return { youthId: youth.lastID, name };
    }
    const user = await run(
        isolated.db,
        `INSERT INTO users (username, password, permissions, youth_id, created_at)
         VALUES (?, 'hashed-secret-pw', ?, ?, '2026-12-16 09:00:00')`,
        [username, JSON.stringify(permissions), youth.lastID]
    );
    const legal = await isolated.legalAcceptanceStore.acceptCurrentPolicies({
        userId: user.lastID,
        accepted: true
    });
    assert.equal(legal.accepted, true);
    const sessionId = `v137-sess-${user.lastID}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    isolated.sessionStore.set(sessionId, {
        userId: user.lastID,
        youthId: youth.lastID,
        username,
        createdAt: Date.now(),
        expiresAt: Date.now() + 600_000
    });
    return {
        youthId: youth.lastID,
        userId: user.lastID,
        name,
        cookie: `koinonia_session=${sessionId}`
    };
}

function buildFacilitatorAnswers(fullName, journey = 'new_facilitator') {
    const heartOptions = [
        'I will listen more than I talk—creating a safe, judgment-free space for honest questions.',
        'I will pray regularly for my small group members by name.',
        'I will show up prepared, on time, and communicate early if an emergency comes up.',
        'I will honor confidentiality and protect every youth member’s trust and dignity.',
        'I will stay teachable, depend on the Holy Spirit, and serve in unity with my co-facilitator and leaders.'
    ];
    if (journey === 'returning_facilitator') {
        return {
            full_name: fullName,
            nickname_fb: `${fullName} (FB)`,
            age_group: '23–25 (Young Professional)',
            alpha_batch: 'Alpha Youth Batch 2',
            facilitator_journey: 'returning_facilitator',
            ret_highlight: 'Seeing quiet youth open up in faith.',
            ret_mentoring: "Yes, I'd love to mentor a new co-facilitator!",
            heart_checklist: heartOptions,
            jan_2027_availability: ['Sat, Jan 23, 2027 (Session 2)']
        };
    }
    return {
        full_name: fullName,
        nickname_fb: `${fullName} (FB)`,
        age_group: '19–22 (College / Young Adult)',
        alpha_batch: 'Alpha Youth 2025 / 2026',
        facilitator_journey: 'new_facilitator',
        new_excitement: 'Excited to welcome new friends into faith!',
        new_starting_style: 'Co-facilitating alongside an experienced facilitator',
        heart_checklist: heartOptions,
        jan_2027_availability: ['Sat, Jan 23, 2027 (Session 2)']
    };
}

async function collectScanFiles(relRoots) {
    const results = [];
    async function walk(targetPath) {
        const stat = await fsp.stat(targetPath);
        if (stat.isFile()) {
            if (/\.(js|html|css|json)$/i.test(targetPath)) results.push(targetPath);
            return;
        }
        if (stat.isDirectory()) {
            const entries = await fsp.readdir(targetPath, { withFileTypes: true });
            for (const entry of entries) {
                if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'uploads') continue;
                await walk(path.join(targetPath, entry.name));
            }
        }
    }
    for (const rel of relRoots) {
        const full = path.join(repositoryRoot, rel);
        if (fs.existsSync(full)) await walk(full);
    }
    return results;
}

test('v137 (1): Public Form Member Lookup enforces 3-char minimum, LIMIT 12, active/public scoping, and zero PII', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const maria = await seedMember(isolated, {
            name: 'Maria Clara',
            email: 'maria.secret@example.com',
            mobile: '09171110001',
            birthday: '2003-05-10',
            age: 23,
            parentsName: 'Capitan Tiago',
            socialMedia: '@mariaclara_fb',
            qrCode: 'FOG-V137-001'
        });
        const omar = await seedMember(isolated, {
            name: 'Omar Santos',
            email: 'omar.secret@example.com',
            mobile: '09171110002',
            birthday: '2002-04-12',
            age: 24,
            parentsName: 'Parent Santos',
            socialMedia: '@omarsantos_fb',
            qrCode: 'FOG-V137-002'
        });
        const juan = await seedMember(isolated, {
            name: 'Juan Dela Cruz',
            email: 'juan.secret@example.com',
            mobile: '09171110003',
            birthday: '2004-01-22',
            age: 22,
            parentsName: 'Parent Cruz',
            socialMedia: '@juandelacruz_fb',
            qrCode: 'FOG-V137-003'
        });

        // Seed 15 similarly named members to assert LIMIT 12 cap
        for (let i = 1; i <= 15; i += 1) {
            await seedMember(isolated, {
                name: `Alpha Member ${String(i).padStart(2, '0')}`,
                email: `alpha${i}@example.com`,
                mobile: `091700001${String(i).padStart(2, '0')}`,
                qrCode: `FOG-V137-A${String(i).padStart(2, '0')}`
            });
        }

        // Seed inactive (closed) public form and active private (allow_public = 0) form
        const minimalSchema = JSON.stringify({
            version: 2,
            themeColor: '#EA580C',
            submitLabel: 'Submit',
            oneResponsePerUser: false,
            sections: [
                {
                    id: 'sec_1',
                    title: 'Info',
                    questions: [{ id: 'full_name', type: 'short_text', label: 'Full Name', required: true }]
                }
            ]
        });
        await run(
            isolated.db,
            `INSERT INTO fog_forms (slug, title, status, allow_public, schema_json, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, '2026-12-16T00:00:00Z', '2026-12-16T00:00:00Z')`,
            ['closed-public-form', 'Closed Public Form', 'closed', 1, minimalSchema]
        );
        await run(
            isolated.db,
            `INSERT INTO fog_forms (slug, title, status, allow_public, schema_json, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, '2026-12-16T00:00:00Z', '2026-12-16T00:00:00Z')`,
            ['members-only-form', 'Members Only Form', 'active', 0, minimalSchema]
        );

        // 1. < 3 chars returns empty matches array
        for (const shortQ of ['', 'a', 'ma', '  ab  ']) {
            const res = await isolated.request(
                `/api/forms/public/2027-facilitator-signup/member-lookup?q=${encodeURIComponent(shortQ)}`
            );
            assert.equal(res.status, 200);
            assert.deepEqual(res.json, { success: true, matches: [] });
        }

        // 2. >= 3 chars returns ONLY { id, full_name } with prefix match ranked before substring match
        const marRes = await isolated.request('/api/forms/public/2027-facilitator-signup/member-lookup?q=mar');
        assert.equal(marRes.status, 200);
        assert.equal(marRes.json.success, true);
        assert.equal(marRes.json.matches.length, 2);
        assert.deepEqual(marRes.json.matches[0], { id: maria.youthId, full_name: 'Maria Clara' });
        assert.deepEqual(marRes.json.matches[1], { id: omar.youthId, full_name: 'Omar Santos' });

        for (const match of marRes.json.matches) {
            assert.deepEqual(Object.keys(match).sort(), ['full_name', 'id']);
            assert.equal(match.email, undefined);
            assert.equal(match.mobile, undefined);
            assert.equal(match.birthday, undefined);
            assert.equal(match.age, undefined);
            assert.equal(match.address, undefined);
            assert.equal(match.parents_name, undefined);
            assert.equal(match.social_media, undefined);
            assert.equal(match.qr_code, undefined);
            assert.equal(match.password, undefined);
            assert.equal(match.notes, undefined);
        }
        assert.equal(marRes.text.includes('maria.secret@example.com'), false);
        assert.equal(marRes.text.includes('09171110001'), false);
        assert.equal(marRes.text.includes('Capitan Tiago'), false);
        assert.equal(marRes.text.includes('@mariaclara_fb'), false);
        assert.equal(marRes.text.includes('FOG-V137-001'), false);

        // 3. Multi-word tokenized match ("juan cruz" -> "Juan Dela Cruz")
        const tokenRes = await isolated.request(
            `/api/forms/public/2027-facilitator-signup/member-lookup?q=${encodeURIComponent('juan cruz')}`
        );
        assert.equal(tokenRes.status, 200);
        assert.equal(tokenRes.json.matches.length, 1);
        assert.deepEqual(tokenRes.json.matches[0], { id: juan.youthId, full_name: 'Juan Dela Cruz' });

        // 4. Result cap enforced at LIMIT 12
        const capRes = await isolated.request(
            `/api/forms/public/2027-facilitator-signup/member-lookup?q=${encodeURIComponent('Alpha Member')}`
        );
        assert.equal(capRes.status, 200);
        assert.equal(capRes.json.matches.length, 12, 'Lookup results must be capped at 12');

        // 5. Inactive / non-public / nonexistent forms reject lookup
        const closedRes = await isolated.request('/api/forms/public/closed-public-form/member-lookup?q=mar');
        assert.equal(closedRes.status, 403);

        const privateRes = await isolated.request('/api/forms/public/members-only-form/member-lookup?q=mar');
        assert.equal(privateRes.status, 403);

        const missingRes = await isolated.request('/api/forms/public/does-not-exist-form/member-lookup?q=mar');
        assert.equal(missingRes.status, 404);
    } finally {
        await isolated.close();
    }
});

test('v137 (2): Public form submission verifies selected_youth_id, blocks spoofing, allows new guests, and preserves session linking', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const maria = await seedMember(isolated, {
            name: 'Maria Clara',
            email: 'maria.link@example.com',
            mobile: '09172220001',
            qrCode: 'FOG-V137-L01'
        });
        const omar = await seedMember(isolated, {
            name: 'Omar Santos',
            email: 'omar.link@example.com',
            mobile: '09172220002',
            qrCode: 'FOG-V137-L02',
            username: 'omar_v137_member',
            permissions: []
        });

        // 1. Unauthenticated guest selects existing member (case + extra whitespace normalized) -> links youth_id & canonical name
        const linkedSubmit = await isolated.request('/api/forms/2027-facilitator-signup/submit', {
            method: 'POST',
            body: {
                answers: buildFacilitatorAnswers('  maria   clara  ', 'new_facilitator'),
                respondent_name: '  maria   clara  ',
                selected_youth_id: maria.youthId
            }
        });
        assert.equal(linkedSubmit.status, 201);
        assert.equal(linkedSubmit.json.success, true);
        const linkedRow = await getRow(
            isolated.db,
            `SELECT youth_id, respondent_name FROM fog_form_responses WHERE id = ?`,
            [linkedSubmit.json.responseId]
        );
        assert.equal(linkedRow.youth_id, maria.youthId, 'Verified guest selection must persist youth_id');
        assert.equal(linkedRow.respondent_name, 'Maria Clara', 'Verified guest selection must persist canonical youth name');

        // 2. Spoofed / mismatched selected_youth_id (even if top-level respondent_name tries to spoof Maria!) -> youth_id MUST stay null
        const spoofSubmit = await isolated.request('/api/forms/public/2027-facilitator-signup/submit', {
            method: 'POST',
            body: {
                answers: buildFacilitatorAnswers('Impostor Person', 'returning_facilitator'),
                respondent_name: 'Maria Clara',
                selected_youth_id: maria.youthId
            }
        });
        assert.equal(spoofSubmit.status, 201);
        const spoofRow = await getRow(
            isolated.db,
            `SELECT youth_id, respondent_name FROM fog_form_responses WHERE id = ?`,
            [spoofSubmit.json.responseId]
        );
        assert.equal(spoofRow.youth_id, null, 'Mismatched selected_youth_id must NEVER attach to wrong member');
        assert.equal(spoofRow.respondent_name, 'Impostor Person');

        // 3. Brand-new guest typing a name not in youth -> submits cleanly with youth_id = null
        const newGuestSubmit = await isolated.request('/api/forms/2027-facilitator-signup/submit', {
            method: 'POST',
            body: {
                answers: buildFacilitatorAnswers('Brand New Guest', 'new_facilitator'),
                respondent_name: 'Brand New Guest',
                selected_youth_id: null
            }
        });
        assert.equal(newGuestSubmit.status, 201);
        const newGuestRow = await getRow(
            isolated.db,
            `SELECT youth_id, respondent_name FROM fog_form_responses WHERE id = ?`,
            [newGuestSubmit.json.responseId]
        );
        assert.equal(newGuestRow.youth_id, null);
        assert.equal(newGuestRow.respondent_name, 'Brand New Guest');

        // 4. Logged-in member submission links youth_id strictly from session (ignores any foreign selected_youth_id)
        const loggedInSubmit = await isolated.request('/api/forms/2027-facilitator-signup/submit', {
            method: 'POST',
            cookie: omar.cookie,
            body: {
                answers: buildFacilitatorAnswers('Omar Santos', 'returning_facilitator'),
                selected_youth_id: maria.youthId
            }
        });
        assert.equal(loggedInSubmit.status, 201);
        const loggedInRow = await getRow(
            isolated.db,
            `SELECT youth_id, respondent_name FROM fog_form_responses WHERE id = ?`,
            [loggedInSubmit.json.responseId]
        );
        assert.equal(loggedInRow.youth_id, omar.youthId, 'Authenticated session must strictly determine youth_id');
        assert.equal(loggedInRow.respondent_name, 'Omar Santos');

        // 5. oneResponsePerUser enforcement for verified public guest selection -> 409 on duplicate
        const onePerUserSchema = JSON.stringify({
            version: 2,
            themeColor: '#059669',
            submitLabel: 'Submit',
            oneResponsePerUser: true,
            sections: [
                {
                    id: 'sec_1',
                    title: 'Check-In',
                    questions: [{ id: 'q_name', type: 'short_text', label: 'Your Full Name', required: true }]
                }
            ]
        });
        await run(
            isolated.db,
            `INSERT INTO fog_forms (slug, title, status, allow_public, schema_json, created_at, updated_at)
             VALUES (?, ?, 'active', 1, ?, '2026-12-16T00:00:00Z', '2026-12-16T00:00:00Z')`,
            ['one-response-public', 'One Response Public Form', onePerUserSchema]
        );

        const firstOnePerUser = await isolated.request('/api/forms/one-response-public/submit', {
            method: 'POST',
            body: {
                answers: { q_name: 'Maria Clara' },
                selected_youth_id: maria.youthId
            }
        });
        assert.equal(firstOnePerUser.status, 201);
        const firstRow = await getRow(
            isolated.db,
            `SELECT youth_id, respondent_name FROM fog_form_responses WHERE id = ?`,
            [firstOnePerUser.json.responseId]
        );
        assert.equal(firstRow.youth_id, maria.youthId, 'Label-matched "Your Full Name" field must also verify and link youth_id');

        const dupOnePerUser = await isolated.request('/api/forms/one-response-public/submit', {
            method: 'POST',
            body: {
                answers: { q_name: 'Maria Clara' },
                selected_youth_id: maria.youthId
            }
        });
        assert.equal(dupOnePerUser.status, 409);
        assert.equal(dupOnePerUser.json.error, 'You have already submitted a response for this form.');
    } finally {
        await isolated.close();
    }
});

test('v137 (3): Bulletproof dynamic Google Sign-In render, zero hardcoded Client IDs, XSS/delegation safety, and v137 cache-busting', async () => {
    // 1. Static scan across server.js, routes/, lib/, public/ confirms ZERO hardcoded apps.googleusercontent.com strings
    const scanFiles = await collectScanFiles(['server.js', 'routes', 'lib', 'public']);
    assert.ok(scanFiles.length > 10);
    const offending = [];
    for (const filePath of scanFiles) {
        const content = await fsp.readFile(filePath, 'utf8');
        if (/apps\.googleusercontent\.com/i.test(content)) {
            offending.push(path.relative(repositoryRoot, filePath));
        }
    }
    assert.deepEqual(offending, [], `Hardcoded apps.googleusercontent.com found in: ${offending.join(', ')}`);

    // 2. Verify server.js GET /api/config/public reads fallback GOOGLE_CLIENT_ID cleanly
    const fallbackApp = await createIsolatedApplication({
        envOverrides: {
            GOOGLE_OAUTH_CLIENT_ID: null,
            GOOGLE_CLIENT_ID: 'fallback-client-id-v137.example.invalid'
        }
    });
    try {
        const cfgRes = await fallbackApp.request('/api/config/public');
        assert.equal(cfgRes.status, 200);
        assert.deepEqual(cfgRes.json, {
            googleOauthClientId: 'fallback-client-id-v137.example.invalid',
            googleSignInEnabled: true
        });
    } finally {
        await fallbackApp.close();
    }

    // 3. Static asset + cache-busting v138 contract
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const appJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');
    const formsJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-forms.js'), 'utf8');
    const formsCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-forms.css'), 'utf8');

    assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v159'"));
    assert.ok(sw.includes('/js/app.js?v=13.39'));
    assert.ok(sw.includes('/js/fog-forms.js?v=1b4'));
    assert.ok(sw.includes('/css/fog-forms.css?v=1b4'));

    assert.ok(html.includes('fog_sw_reloaded_v159'));
    assert.ok(html.includes('/js/app.js?v=13.39'));
    assert.ok(html.includes('/js/fog-forms.js?v=1b4'));
    assert.ok(html.includes('/css/fog-forms.css?v=1b4'));
    assert.ok(html.includes('id="googleSignInContainer"'));
    assert.ok(html.includes('id="googleSignInDivider"'));
    assert.ok(html.includes('id="googleSignInButton"'));

    // 4. app.js Google Sign-In readiness, unhiding, duplicate-init guard, and re-render hooks
    assert.ok(appJs.includes('ensureGoogleGsiScript'));
    assert.ok(appJs.includes('waitForGoogleGsiReady'));
    assert.ok(appJs.includes('__fogGsiInitialized'));
    assert.ok(appJs.includes('clearInterval('));
    assert.ok(appJs.includes('Math.min(340, containerWidth || 300)'));
    assert.ok(appJs.includes("tabId === 'loginTab'"));

    // 5. Runtime sandbox verification of initFogPublicConfigAndGoogleSignIn async race + re-render behavior
    const gsiIifeStart = appJs.indexOf('(function initFogPublicConfigAndGoogleSignIn() {');
    assert.ok(gsiIifeStart > 0, 'initFogPublicConfigAndGoogleSignIn IIFE must exist in app.js');
    const gsiIifeSource = appJs.slice(gsiIifeStart);

    const containerEl = {
        hidden: true,
        attrs: { hidden: '' },
        style: { display: 'none' },
        clientWidth: 360,
        setAttribute(k, v) { this.attrs[k] = String(v); },
        removeAttribute(k) { delete this.attrs[k]; }
    };
    const dividerEl = {
        hidden: true,
        attrs: { hidden: '' },
        style: { display: 'none' },
        setAttribute(k, v) { this.attrs[k] = String(v); },
        removeAttribute(k) { delete this.attrs[k]; }
    };
    const buttonHostEl = { hidden: false, style: {}, clientWidth: 360, textContent: '', childElementCount: 0 };
    const scriptListeners = {};
    const createdScripts = [];

    const mockDocument = {
        readyState: 'complete',
        head: {
            appendChild(el) {
                createdScripts.push(el);
                return el;
            }
        },
        getElementById(id) {
            if (id === 'googleSignInContainer') return containerEl;
            if (id === 'googleSignInDivider') return dividerEl;
            if (id === 'googleSignInButton') return buttonHostEl;
            return null;
        },
        querySelector() {
            return createdScripts[0] || null;
        },
        createElement(tag) {
            return {
                tagName: tag.toUpperCase(),
                attrs: {},
                setAttribute(k, v) { this.attrs[k] = v; },
                addEventListener(ev, fn) { scriptListeners[ev] = fn; },
                removeEventListener(ev, fn) { if (scriptListeners[ev] === fn) delete scriptListeners[ev]; }
            };
        },
        addEventListener() {}
    };

    const gsiCalls = { initialize: [], renderButton: [] };
    const mockWindow = {};
    const sandbox = {
        window: mockWindow,
        document: mockDocument,
        setInterval,
        clearInterval,
        setTimeout,
        clearTimeout,
        fetch: async (url) => {
            assert.equal(url, '/api/config/public');
            return {
                ok: true,
                json: async () => ({
                    googleOauthClientId: 'sandbox-client-v137.example.invalid',
                    googleSignInEnabled: true
                })
            };
        }
    };

    // Simulate script 'load' firing BEFORE window.google.accounts.id is ready, then GSI appearing 180ms later
    // so the 150ms polling interval catches it and clears itself cleanly
    setTimeout(() => {
        if (typeof scriptListeners.load === 'function') {
            scriptListeners.load();
        }
    }, 25);

    setTimeout(() => {
        mockWindow.google = {
            accounts: {
                id: {
                    initialize(opts) {
                        gsiCalls.initialize.push(opts);
                    },
                    renderButton(host, opts) {
                        // Container & divider MUST already be unhidden before renderButton runs
                        assert.equal(containerEl.hidden, false, 'Container must be unhidden before renderButton');
                        assert.equal(containerEl.attrs.hidden, undefined, 'Container hidden attribute must be removed before renderButton');
                        assert.equal(containerEl.style.display, 'block', 'Container display must be block before renderButton');
                        assert.equal(dividerEl.hidden, false, 'Divider must be unhidden before renderButton');
                        assert.equal(dividerEl.attrs.hidden, undefined, 'Divider hidden attribute must be removed before renderButton');
                        assert.equal(dividerEl.style.display, 'flex', 'Divider display must be flex before renderButton');
                        gsiCalls.renderButton.push({ host, opts });
                        host.childElementCount = 1;
                    }
                }
            }
        };
    }, 180);

    vm.runInNewContext(gsiIifeSource, sandbox);

    // Wait up to 900ms for async 150ms poll + render
    for (let i = 0; i < 45 && gsiCalls.renderButton.length === 0; i += 1) {
        await new Promise(r => setTimeout(r, 20));
    }

    assert.equal(createdScripts.length, 1, 'GSI script should be injected once');
    assert.equal(gsiCalls.initialize.length, 1, 'google.accounts.id.initialize should be called once');
    assert.equal(gsiCalls.initialize[0].client_id, 'sandbox-client-v137.example.invalid');
    assert.equal(gsiCalls.initialize[0].auto_select, false);
    assert.equal(mockWindow.__fogGsiInitialized, true);
    assert.equal(gsiCalls.renderButton.length, 1, 'renderButton should render on initial load');
    assert.equal(gsiCalls.renderButton[0].opts.width, 340, 'width should clamp to Math.min(340, containerWidth)');
    assert.equal(containerEl.hidden, false);

    // Simulate logout & returning to loginTab -> clean re-render without duplicate initialize()
    await mockWindow.initFogGoogleSignIn({ forceRender: true });
    assert.equal(gsiCalls.initialize.length, 1, 'initialize() must NOT be called twice for same client_id');
    assert.equal(gsiCalls.renderButton.length, 2, 'renderButton() must cleanly re-render on logout/return to loginTab');

    // 6. Frontend FOG Forms XSS, delegation, and scroll-safe modal/dropdown contracts
    assert.equal(/\bonclick\s*=/i.test(formsJs), false, 'fog-forms.js must have ZERO inline onclick handlers');
    assert.equal(/\boninput\s*=/i.test(formsJs), false, 'fog-forms.js must have ZERO inline oninput handlers');
    assert.ok(formsJs.includes('data-form-member-id="'));
    assert.ok(formsJs.includes('data-form-member-name="'));
    assert.ok(formsJs.includes('data-form-clear-member="'));
    assert.ok(formsJs.includes('/member-lookup?q='));
    assert.ok(formsJs.includes('selected_youth_id'));
    assert.ok(formsJs.includes('escapeHtml(match.full_name)'));
    assert.ok(formsJs.includes('Linked to existing FOG profile'));
    assert.ok(formsJs.includes('No existing profile found'));

    assert.ok(formsCss.includes('.fog-member-option'));
    assert.ok(formsCss.includes('min-height: 44px;'));
    assert.ok(formsCss.includes('92dvh'));
    assert.ok(formsCss.includes('min-height: 0;'));
    assert.ok(formsCss.includes('-webkit-overflow-scrolling: touch;'));
    assert.ok(formsCss.includes('overscroll-behavior: contain;'));
    assert.ok(formsCss.includes('touch-action: pan-y;'));
});

async function runIsolatedDotenvChild({ dotenvContent = null, childEnvOverrides = {} } = {}) {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-hotfix-v138-'));
    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'public', 'sw.js'), path.join(temporaryRoot, 'public', 'sw.js'));
        await fsp.cp(path.join(repositoryRoot, 'public', 'index.html'), path.join(temporaryRoot, 'public', 'index.html'));
        for (const directory of ['terms', 'privacy']) {
            await fsp.cp(
                path.join(repositoryRoot, 'public', directory),
                path.join(temporaryRoot, 'public', directory),
                { recursive: true }
            );
        }

        if (dotenvContent !== null) {
            await fsp.writeFile(path.join(temporaryRoot, '.env'), dotenvContent, 'utf8');
        }

        const serverSource = await fsp.readFile(path.join(repositoryRoot, 'server.js'), 'utf8');
        const exportHook = [
            'module.exports = {',
            '    app,',
            '    db,',
            '    campfireChallengeDatabase,',
            '    gameDatabase,',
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
                'const PASSWORD_RECOVERY_WORKER_INTERVAL_MS = 30 * 1000;',
                'const PASSWORD_RECOVERY_WORKER_INTERVAL_MS = 60 * 60 * 1000;'
            )
            .replace(
                "cron.schedule('0 9 * * 1',",
                "((expression, task, options) => ({ stop() {} }))('0 9 * * 1',"
            )
            .replace('startServerAfterRuntimeSchemaReady();', exportHook);

        await fsp.writeFile(path.join(temporaryRoot, 'server.js'), isolatedSource, 'utf8');

        const probeScript = [
            "'use strict';",
            "const http = require('node:http');",
            "const { Duplex } = require('node:stream');",
            'class MockSocket extends Duplex {',
            '    constructor() { super({ highWaterMark: 1024 * 1024 }); this.remoteAddress = "127.0.0.1"; this.encrypted = false; }',
            '    _read() {}',
            '    _write(_chunk, _enc, cb) { cb(); }',
            '    destroy() { return this; }',
            '}',
            'function dispatchGet(app, pathname) {',
            '    return new Promise((resolve, reject) => {',
            '        let settled = false;',
            '        const socket = new MockSocket();',
            '        const req = new http.IncomingMessage(socket);',
            '        req._read = () => {};',
            '        req.method = "GET";',
            '        req.url = pathname;',
            '        req.originalUrl = pathname;',
            '        req.headers = { host: "isolated.test" };',
            '        const res = new http.ServerResponse(req);',
            '        res.assignSocket(socket);',
            '        const chunks = [];',
            '        const origWrite = res.write.bind(res);',
            '        const origEnd = res.end.bind(res);',
            '        const done = () => {',
            '            if (settled) return;',
            '            settled = true;',
            '            const text = Buffer.concat(chunks).toString("utf8");',
            '            resolve({ status: res.statusCode, text, json: JSON.parse(text) });',
            '        };',
            '        res.write = (c, e, cb) => { if (c) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c, e || "utf8")); origWrite(c, e, cb); return true; };',
            '        res.end = (c, e, cb) => { if (c && typeof c !== "function") chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c, e || "utf8")); const r = origEnd(c, e, cb); done(); return r; };',
            '        res.once("finish", done);',
            '        res.once("error", err => { if (!settled) { settled = true; reject(err); } });',
            '        app(req, res, err => { if (!settled) { settled = true; reject(err || new Error("404")); } });',
            '        setImmediate(() => req.push(null));',
            '    });',
            '}',
            '(async () => {',
            '    const mod = require("./server.js");',
            '    await mod.ready;',
            '    const cfg = await dispatchGet(mod.app, "/api/config/public");',
            '    for (const db of [mod.db, mod.campfireChallengeDatabase, mod.gameDatabase]) {',
            '        if (db) await new Promise(r => db.close(() => r()));',
            '    }',
            '    const result = {',
            '        status: cfg.status,',
            '        json: cfg.json,',
            '        text: cfg.text,',
            '        geminiKeyLoaded: process.env.GEMINI_API_KEY === "test-dotenv-key",',
            '        geminiKeyEmpty: process.env.GEMINI_API_KEY === "",',
            '        exportVar: process.env.FOG_TEST_EXPORT_VAR || null,',
            '        doubleQuotedVar: process.env.FOG_TEST_DOUBLE_QUOTED || null,',
            '        singleQuotedVar: process.env.FOG_TEST_SINGLE_QUOTED || null,',
            '        inlineCommentVar: process.env.FOG_TEST_INLINE_COMMENT || null',
            '    };',
            '    process.stdout.write("__FOG_PROBE_JSON__:" + JSON.stringify(result) + "\\n", () => process.exit(0));',
            '})().catch(err => {',
            '    console.error(err);',
            '    process.exit(1);',
            '});'
        ].join('\n');
        const probePath = path.join(temporaryRoot, '_dotenv_probe.js');
        await fsp.writeFile(probePath, probeScript, 'utf8');

        const stripNames = new Set([
            'GOOGLE_OAUTH_CLIENT_ID',
            'GOOGLE_CLIENT_ID',
            'GEMINI_API_KEY',
            'FOG_DISABLE_DOTENV',
            'FOG_TEST_EXPORT_VAR',
            'FOG_TEST_DOUBLE_QUOTED',
            'FOG_TEST_SINGLE_QUOTED',
            'FOG_TEST_INLINE_COMMENT'
        ]);
        const childEnv = {};
        for (const [k, v] of Object.entries(process.env)) {
            if (!stripNames.has(k.toUpperCase())) {
                childEnv[k] = v;
            }
        }
        const nodeModulesDir = path.join(repositoryRoot, 'node_modules');
        childEnv.NODE_PATH = childEnv.NODE_PATH
            ? `${nodeModulesDir}${path.delimiter}${childEnv.NODE_PATH}`
            : nodeModulesDir;

        for (const [k, v] of Object.entries(childEnvOverrides)) {
            if (v === undefined || v === null) {
                delete childEnv[k];
            } else {
                childEnv[k] = String(v);
            }
        }

        const stdout = await new Promise((resolve, reject) => {
            execFile(
                process.execPath,
                [probePath],
                { cwd: temporaryRoot, env: childEnv, timeout: 20000 },
                (error, out, errOut) => {
                    if (error) {
                        return reject(new Error(`Isolated dotenv child failed: ${error.message}\n${errOut || out}`));
                    }
                    resolve(out);
                }
            );
        });

        const markerLine = stdout
            .split(/\r?\n/)
            .find(line => line.startsWith('__FOG_PROBE_JSON__:'));
        assert.ok(markerLine, `Expected __FOG_PROBE_JSON__ marker in child output:\n${stdout}`);
        return JSON.parse(markerLine.slice('__FOG_PROBE_JSON__:'.length));
    } finally {
        await fsp.rm(temporaryRoot, {
            recursive: true,
            force: true,
            maxRetries: 5,
            retryDelay: 100
        }).catch(() => {});
    }
}

test('v138 (4): Zero-dependency .env loader loads local .env without overwriting explicit env, and GSI script tag is guaranteed', async () => {
    const sampleDotenv = [
        '# Comment line should be ignored',
        '',
        'GOOGLE_OAUTH_CLIENT_ID=from-dotenv-test.apps.googleusercontent.com',
        'GEMINI_API_KEY=test-dotenv-key',
        'export FOG_TEST_EXPORT_VAR=exported-ok',
        'FOG_TEST_DOUBLE_QUOTED="quoted # value"\r',
        "FOG_TEST_SINGLE_QUOTED='single quoted value'",
        'FOG_TEST_INLINE_COMMENT=trimmed-value # inline comment to strip',
        '123_INVALID_KEY=should-ignore'
    ].join('\n');

    // 1. Sandbox .env loads automatically when keys are absent from child env
    const loadedProbe = await runIsolatedDotenvChild({
        dotenvContent: sampleDotenv
    });
    assert.equal(loadedProbe.status, 200);
    assert.deepEqual(loadedProbe.json, {
        googleOauthClientId: 'from-dotenv-test.apps.googleusercontent.com',
        googleSignInEnabled: true
    });
    assert.equal(loadedProbe.geminiKeyLoaded, true, 'GEMINI_API_KEY should load from sandbox .env');
    assert.equal(loadedProbe.text.includes('test-dotenv-key'), false, '/api/config/public must never leak GEMINI_API_KEY');
    assert.equal(loadedProbe.exportVar, 'exported-ok');
    assert.equal(loadedProbe.doubleQuotedVar, 'quoted # value');
    assert.equal(loadedProbe.singleQuotedVar, 'single quoted value');
    assert.equal(loadedProbe.inlineCommentVar, 'trimmed-value');

    // 2. Explicit empty-string child env overrides sandbox .env (non-overwrite rule)
    const overrideProbe = await runIsolatedDotenvChild({
        dotenvContent: sampleDotenv,
        childEnvOverrides: {
            GOOGLE_OAUTH_CLIENT_ID: '',
            GEMINI_API_KEY: ''
        }
    });
    assert.equal(overrideProbe.status, 200);
    assert.deepEqual(overrideProbe.json, {
        googleOauthClientId: null,
        googleSignInEnabled: false
    });
    assert.equal(overrideProbe.geminiKeyEmpty, true, 'Explicit empty GEMINI_API_KEY must not be overwritten by .env');

    // 2b. FOG_DISABLE_DOTENV=1 skips reading .env cleanly
    const disabledProbe = await runIsolatedDotenvChild({
        dotenvContent: sampleDotenv,
        childEnvOverrides: {
            FOG_DISABLE_DOTENV: '1'
        }
    });
    assert.equal(disabledProbe.status, 200);
    assert.deepEqual(disabledProbe.json, {
        googleOauthClientId: null,
        googleSignInEnabled: false
    });
    assert.equal(disabledProbe.geminiKeyLoaded, false);

    // 2c. Missing .env returns cleanly with zero errors
    const missingProbe = await runIsolatedDotenvChild({
        dotenvContent: null
    });
    assert.equal(missingProbe.status, 200);
    assert.deepEqual(missingProbe.json, {
        googleOauthClientId: null,
        googleSignInEnabled: false
    });

    // 3. public/index.html & auth pages include https://accounts.google.com/gsi/client and ZERO hardcoded Client IDs
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    assert.ok(
        html.includes('<script src="https://accounts.google.com/gsi/client" async defer></script>'),
        'public/index.html <head> must include https://accounts.google.com/gsi/client script tag'
    );
    assert.equal(/apps\.googleusercontent\.com/i.test(html), false, 'public/index.html must contain ZERO hardcoded Client IDs');

    for (const relPath of ['public/register.html', 'public/register-s.html', 'public/register-w.html', 'public/js/claim.js']) {
        const content = await fsp.readFile(path.join(repositoryRoot, relPath), 'utf8');
        assert.ok(content.includes('https://accounts.google.com/gsi/client'), `${relPath} must include https://accounts.google.com/gsi/client`);
        assert.equal(/apps\.googleusercontent\.com/i.test(content), false, `${relPath} must contain ZERO hardcoded Client IDs`);
    }
});
