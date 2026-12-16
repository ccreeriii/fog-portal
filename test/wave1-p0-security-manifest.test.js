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

function closeDatabase(database) {
    return new Promise((resolve, reject) => {
        database.close(error => (error ? reject(error) : resolve()));
    });
}

class MockSocket extends Duplex {
    constructor() {
        super();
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

function dispatchExpressRequest(app, pathname, { method = 'GET', cookie, body } = {}) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const socket = new MockSocket();
        const req = new http.IncomingMessage(socket);
        req._read = () => {};
        req.method = method.toUpperCase();
        req.url = pathname;
        req.originalUrl = pathname;
        req.headers = { host: 'isolated.test' };
        if (cookie) req.headers.cookie = cookie;

        let rawBody = null;
        if (body !== undefined) {
            rawBody = Buffer.from(JSON.stringify(body), 'utf8');
            req.headers['content-type'] = 'application/json';
            req.headers['content-length'] = String(rawBody.length);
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
                json,
                text
            });
        };

        res.write = (chunk, encoding, callback) => {
            if (chunk) {
                bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'));
            }
            return originalWrite(chunk, encoding, callback);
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

        if (rawBody) req.push(rawBody);
        req.push(null);

        app(req, res, err => {
            if (err && !settled) {
                settled = true;
                reject(err);
            }
        });
    });
}

async function createIsolatedApplication() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-wave1-p0-staging-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;
    const previousGeminiApiKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public'), { recursive: true });
        for (const directory of ['terms', 'privacy']) {
            await fsp.cp(
                path.join(repositoryRoot, 'public', directory),
                path.join(temporaryRoot, 'public', directory),
                { recursive: true }
            );
        }
        await fsp.writeFile(
            path.join(temporaryRoot, 'public', 'index.html'),
            '<!doctype html><title>Wave 1 P0 Security Test</title>'
        );
        // Deliberately place a stale 1x1 placeholder manifest on disk to prove
        // app.get('/manifest.json') is registered BEFORE express.static('public').
        await fsp.writeFile(
            path.join(temporaryRoot, 'public', 'manifest.json'),
            JSON.stringify({
                name: 'STALE STATIC MANIFEST',
                icons: [
                    {
                        src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
                        sizes: '192x192',
                        type: 'image/png'
                    }
                ]
            })
        );

        const nodeModulesDir = path.join(repositoryRoot, 'node_modules');
        assert.ok(
            fs.existsSync(path.join(nodeModulesDir, 'express', 'package.json')),
            'repository node_modules must be installed'
        );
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
            '    BOOTSTRAP_STRONG_ADMIN_USERNAME,',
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
        assert.notEqual(isolatedSource, serverSource);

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
                if (application && application.db) {
                    await closeDatabase(application.db).catch(() => {});
                }
                if (previousNodePath === undefined) {
                    delete process.env.NODE_PATH;
                } else {
                    process.env.NODE_PATH = previousNodePath;
                }
                if (previousGeminiApiKey === undefined) {
                    delete process.env.GEMINI_API_KEY;
                } else {
                    process.env.GEMINI_API_KEY = previousGeminiApiKey;
                }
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
        if (previousNodePath === undefined) {
            delete process.env.NODE_PATH;
        } else {
            process.env.NODE_PATH = previousNodePath;
        }
        if (previousGeminiApiKey === undefined) {
            delete process.env.GEMINI_API_KEY;
        } else {
            process.env.GEMINI_API_KEY = previousGeminiApiKey;
        }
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

async function createMember(application, {
    name,
    age = 20,
    email,
    mobile = '09170000001',
    birthday = '2005-05-05',
    parentsName = 'Guardian Name',
    address = '123 Test Street',
    permissions = [],
    username
}) {
    const loginKey = username || email;
    const youth = await run(
        application.db,
        `INSERT INTO youth (name, age, email, mobile, social_media, birthday, parents_name, qr_code, address, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [name, age, email, mobile, '@testmember', birthday, parentsName, loginKey, address]
    );
    const user = await run(
        application.db,
        `INSERT INTO users (username, permissions, youth_id, created_at)
         VALUES (?, ?, ?, datetime('now'))`,
        [loginKey, JSON.stringify(permissions), youth.lastID]
    );
    const legalResult = await application.legalAcceptanceStore.acceptCurrentPolicies({
        userId: user.lastID,
        accepted: true
    });
    assert.equal(legalResult.accepted, true);

    const sessionId = `wave1-${user.lastID}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    application.sessionStore.set(sessionId, {
        userId: user.lastID,
        youthId: youth.lastID,
        username: loginKey,
        createdAt: Date.now(),
        expiresAt: Date.now() + 600_000
    });

    return {
        youthId: youth.lastID,
        userId: user.lastID,
        username: loginKey,
        name,
        cookie: `koinonia_session=${sessionId}`
    };
}

test('Wave 1 P0 security remediation & PWA manifest route order', { concurrency: false }, async t => {
    const appCtx = await createIsolatedApplication();
    t.after(() => appCtx.close());

    const ordinaryA = await createMember(appCtx, {
        name: 'Ordinary Member A',
        age: 19,
        email: 'ordinary.a@invalid.test',
        mobile: '09171111111',
        parentsName: 'Parent A',
        address: 'Address A',
        permissions: []
    });
    const ordinaryB = await createMember(appCtx, {
        name: 'Ordinary Member B',
        age: 20,
        email: 'ordinary.b@invalid.test',
        mobile: '09172222222',
        parentsName: 'Parent B',
        address: 'Address B',
        permissions: []
    });
    const attendanceStaff = await createMember(appCtx, {
        name: 'Attendance Staff',
        age: 25,
        email: 'attendance.staff@invalid.test',
        permissions: ['access_attendance']
    });
    const directoryAdmin = await createMember(appCtx, {
        name: 'Directory Admin',
        age: 28,
        email: 'directory.admin@invalid.test',
        permissions: ['access_directory']
    });
    const aiOperator = await createMember(appCtx, {
        name: 'AI Operator',
        age: 27,
        email: 'ai.operator@invalid.test',
        permissions: ['access_ai']
    });
    const discipleshipLeader = await createMember(appCtx, {
        name: 'Discipleship Leader',
        age: 29,
        email: 'discipleship.leader@invalid.test',
        permissions: ['access_discipleship']
    });

    // Seed an event + attendance record for ordinaryA
    const evt = await run(
        appCtx.db,
        `INSERT INTO events (name, event_date, venue) VALUES (?, ?, ?)`,
        ['Sunday Gathering', '2026-11-29', 'Main Hall']
    );
    await run(
        appCtx.db,
        `INSERT INTO attendance (youth_id, event_id, checked_in_at, is_walkin) VALUES (?, ?, ?, ?)`,
        [ordinaryA.youthId, evt.lastID, '2026-11-29 09:00:00', 0]
    );

    // Seed points for ordinaryA
    await run(
        appCtx.db,
        `INSERT OR REPLACE INTO gamification_points (youth_id, points, arcade_xp, growth_xp, event_xp, created_at)
         VALUES (?, ?, ?, ?, ?, datetime('now'))`,
        [ordinaryA.youthId, 120, 40, 50, 30]
    );

    await t.test('1. Unauthenticated callers receive 401 on all newly protected endpoints', async () => {
        const checks = [
            ['GET', '/api/youth'],
            ['GET', `/api/youth/${ordinaryA.youthId}/history`],
            ['POST', '/api/ai/chat', { prompt: 'how many members' }],
            ['GET', `/api/discipleship/next-step/${ordinaryA.youthId}`],
            ['GET', `/api/discipleship/member-progress/${ordinaryA.youthId}`],
            ['GET', '/api/discipleship/analytics/stages'],
            ['GET', `/api/gamification/points/${ordinaryA.youthId}`],
            ['POST', '/api/fq-leaderboard/submit', { player_name: 'Spoof', game_name: 'Daily Manna Scramble', score: 5 }]
        ];

        for (const [method, endpoint, body] of checks) {
            const res = await appCtx.request(endpoint, { method, body });
            assert.equal(res.status, 401, `Expected 401 for unauthenticated ${method} ${endpoint}, got ${res.status}`);
        }
    });

    await t.test('2. Ordinary permissions:[] member gets 403 on directory, AI, analytics, and cross-member routes', async () => {
        const forbiddenChecks = [
            ['GET', '/api/youth'],
            ['GET', `/api/youth/${ordinaryB.youthId}/history`],
            ['GET', `/api/discipleship/next-step/${ordinaryB.youthId}`],
            ['GET', `/api/discipleship/member-progress/${ordinaryB.youthId}`],
            ['GET', '/api/discipleship/analytics/stages'],
            ['GET', `/api/gamification/points/${ordinaryB.youthId}`],
            ['POST', '/api/ai/chat', { prompt: 'show youth list' }]
        ];

        for (const [method, endpoint, body] of forbiddenChecks) {
            const res = await appCtx.request(endpoint, {
                method,
                cookie: ordinaryA.cookie,
                body
            });
            assert.equal(res.status, 403, `Expected 403 for ordinary member on ${method} ${endpoint}, got ${res.status}`);
        }
    });

    await t.test('3. Ordinary member can access their own history, discipleship, points, and submit leaderboard under server-derived identity', async () => {
        const histRes = await appCtx.request(`/api/youth/${ordinaryA.youthId}/history`, {
            cookie: ordinaryA.cookie
        });
        assert.equal(histRes.status, 200);
        assert.ok(Array.isArray(histRes.json));
        assert.equal(histRes.json.length, 1);
        assert.equal(histRes.json[0].event_name, 'Sunday Gathering');

        const nextStepRes = await appCtx.request(`/api/discipleship/next-step/${ordinaryA.youthId}`, {
            cookie: ordinaryA.cookie
        });
        assert.equal(nextStepRes.status, 200);
        assert.ok(Array.isArray(nextStepRes.json.allSteps));

        const progressRes = await appCtx.request(`/api/discipleship/member-progress/${ordinaryA.youthId}`, {
            cookie: ordinaryA.cookie
        });
        assert.equal(progressRes.status, 200);
        assert.ok(Array.isArray(progressRes.json));

        const pointsRes = await appCtx.request(`/api/gamification/points/${ordinaryA.youthId}`, {
            cookie: ordinaryA.cookie
        });
        assert.equal(pointsRes.status, 200);
        assert.equal(pointsRes.json.points, 120);

        const lbRes = await appCtx.request('/api/fq-leaderboard/submit', {
            method: 'POST',
            cookie: ordinaryA.cookie,
            body: {
                player_name: 'Spoofed Name <script>',
                game_name: 'Daily Manna Scramble',
                score: 5,
                avatar: 'javascript:alert(1)'
            }
        });
        assert.equal(lbRes.status, 200);
        assert.equal(lbRes.json.success, true);

        const savedScore = await get(
            appCtx.db,
            'SELECT player_name, game_name, score, avatar FROM fq_daily_scores ORDER BY id DESC LIMIT 1'
        );
        assert.equal(savedScore.player_name, ordinaryA.name);
        assert.equal(savedScore.game_name, 'Daily Manna Scramble');
        assert.equal(savedScore.score, 5);
        assert.equal(savedScore.avatar, '');
    });

    await t.test('4. Operational role without access_directory gets non-PII minimal fields on /api/youth and can view history', async () => {
        const youthRes = await appCtx.request('/api/youth', {
            cookie: attendanceStaff.cookie
        });
        assert.equal(youthRes.status, 200);
        assert.ok(Array.isArray(youthRes.json) && youthRes.json.length >= 2);
        for (const member of youthRes.json) {
            assert.deepEqual(Object.keys(member).sort(), ['id', 'name']);
            assert.equal(member.email, undefined);
            assert.equal(member.mobile, undefined);
            assert.equal(member.birthday, undefined);
            assert.equal(member.parents_name, undefined);
            assert.equal(member.address, undefined);
        }

        const histRes = await appCtx.request(`/api/youth/${ordinaryA.youthId}/history`, {
            cookie: attendanceStaff.cookie
        });
        assert.equal(histRes.status, 200);
        assert.equal(histRes.json.length, 1);
    });

    await t.test('5. Authorized permission holders access directory PII, hardened AI chat, and discipleship analytics', async () => {
        const dirRes = await appCtx.request('/api/youth', {
            cookie: directoryAdmin.cookie
        });
        assert.equal(dirRes.status, 200);
        const foundA = dirRes.json.find(m => m.id === ordinaryA.youthId);
        assert.ok(foundA);
        assert.equal(foundA.email, 'ordinary.a@invalid.test');
        assert.equal(foundA.mobile, '09171111111');
        assert.equal(foundA.parents_name, 'Parent A');

        // AI chat: reflected XSS escaping + spoofed actor ignored
        const xssRes = await appCtx.request('/api/ai/chat', {
            method: 'POST',
            cookie: aiOperator.cookie,
            body: {
                prompt: 'who has role <script>alert(1)</script>',
                actor: 'Spoofed Superadmin',
                is_private: false
            }
        });
        assert.equal(xssRes.status, 200);
        assert.ok(!xssRes.json.response.includes('<script>'), 'Response must escape <script> tags');
        assert.ok(xssRes.json.response.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));

        const chatLog = await get(
            appCtx.db,
            'SELECT username, prompt FROM ai_chat_logs ORDER BY id DESC LIMIT 1'
        );
        assert.equal(chatLog.username, aiOperator.name);

        // AI chat: operator-precedence fix for empty vs non-empty minis list
        const emptyMinisRes = await appCtx.request('/api/ai/chat', {
            method: 'POST',
            cookie: aiOperator.cookie,
            body: { prompt: 'show minis list', is_private: true }
        });
        assert.equal(emptyMinisRes.status, 200);
        assert.equal(emptyMinisRes.json.response, 'No minis found in the database.');

        await run(
            appCtx.db,
            `INSERT INTO youth (name, age, email, qr_code, created_at)
             VALUES (?, ?, ?, ?, datetime('now'))`,
            ['Little <Mini>', 9, 'mini@invalid.test', 'MINI-1']
        );
        const populatedMinisRes = await appCtx.request('/api/ai/chat', {
            method: 'POST',
            cookie: aiOperator.cookie,
            body: { prompt: 'show minis list', is_private: true }
        });
        assert.equal(populatedMinisRes.status, 200);
        assert.ok(populatedMinisRes.json.response.includes('Little &lt;Mini&gt;'));
        assert.ok(!populatedMinisRes.json.response.includes('Little <Mini>'));

        // Discipleship analytics
        const analyticsRes = await appCtx.request('/api/discipleship/analytics/stages', {
            cookie: discipleshipLeader.cookie
        });
        assert.equal(analyticsRes.status, 200);
        assert.ok(Array.isArray(analyticsRes.json.stages));
        assert.equal(typeof analyticsRes.json.unassigned, 'number');
    });

    await t.test('6. GET /manifest.json returns dynamic manifest with real icons and is not shadowed by static file', async () => {
        const res = await appCtx.request('/manifest.json');
        assert.equal(res.status, 200);
        assert.ok(res.contentType.includes('application/json'), `Expected application/json, got ${res.contentType}`);
        assert.equal(res.json.name, 'FOG MINISTRIES (STAGING)');
        assert.equal(res.json.short_name, 'FOG Staging');
        assert.ok(Array.isArray(res.json.icons) && res.json.icons.length === 2);
        for (const icon of res.json.icons) {
            assert.equal(icon.src, '/img/icon-staging.png');
            assert.ok(!icon.src.startsWith('data:image/png;base64,'));
        }

        // Also verify repo public/manifest.json does not contain the 1x1 placeholder
        const staticManifest = JSON.parse(
            await fsp.readFile(path.join(repositoryRoot, 'public', 'manifest.json'), 'utf8')
        );
        assert.ok(Array.isArray(staticManifest.icons) && staticManifest.icons.length >= 1);
        for (const icon of staticManifest.icons) {
            assert.ok(!String(icon.src || '').startsWith('data:image/png;base64,'));
            assert.ok(String(icon.src || '').startsWith('/img/icon-'));
        }
    });
});
