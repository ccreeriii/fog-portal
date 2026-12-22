'use strict';

const assert = require('node:assert/strict');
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

const {
    initOfflineIdempotencySchema,
    createIdempotencyMiddleware,
    computeRequestHash,
    validateIdempotencyKey
} = require('../lib/offline-idempotency');

function run(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function onRun(error) {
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
        database.close((error) => (error ? reject(error) : resolve()));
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
            } catch (_err) {
                json = null;
            }
            const responseHeaders = {};
            const rawHeaders = typeof res.getHeaders === 'function' ? res.getHeaders() : {};
            for (const [hk, hv] of Object.entries(rawHeaders)) {
                responseHeaders[hk.toLowerCase()] = hv;
            }
            resolve({
                status: res.statusCode,
                headers: responseHeaders,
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
        res.once('error', (err) => {
            if (!settled) {
                settled = true;
                reject(err);
            }
        });

        app(req, res, (err) => {
            if (!settled) {
                settled = true;
                if (err) reject(err);
                else {
                    res.statusCode = 404;
                    resolve({ status: 404, headers: {}, json: null, text: '' });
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
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v159-idempotency-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });

        await fsp.cp(path.join(repositoryRoot, 'public', 'sw.js'), path.join(temporaryRoot, 'public', 'sw.js'));
        await fsp.cp(path.join(repositoryRoot, 'public', 'index.html'), path.join(temporaryRoot, 'public', 'index.html'));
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

        async function createUserSession({ name, username, permissions = [] }) {
            const qrCode = `QR-${username.toUpperCase()}-${Math.random().toString(16).slice(2, 6)}`;
            const yRes = await run(
                application.db,
                `INSERT INTO youth (name, email, mobile, birthday, qr_code, created_at)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [name, `${username}@example.test`, '09170000000', '2005-05-05', qrCode, '2026-01-01 10:00:00']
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
                userId,
                youthId,
                username,
                name,
                cookie: `koinonia_session=${sessionId}`
            };
        }

        return {
            app: application.app,
            db: application.db,
            createUserSession,
            request: (pathname, options) => dispatchExpressRequest(application.app, pathname, options),
            async close() {
                if (application && application.db) {
                    await closeDatabase(application.db).catch(() => {});
                }
                for (const key of Object.keys(require.cache)) {
                    if (key.startsWith(temporaryRoot)) {
                        delete require.cache[key];
                    }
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

function createOutboxVmHarness(outboxSource, options = {}) {
    const localStorageMap = new Map(Object.entries(options.initialLocalStorage || {}));
    let onlineFlag = options.online !== undefined ? Boolean(options.online) : true;
    const dispatchedEvents = [];

    const sandbox = {
        window: null,
        navigator: {
            get onLine() { return onlineFlag; }
        },
        location: { origin: 'https://portal.example.test' },
        document: {
            body: { classList: { add() {}, remove() {} } },
            getElementById() { return null; },
            addEventListener() {}
        },
        localStorage: {
            getItem(k) { return localStorageMap.has(k) ? localStorageMap.get(k) : null; },
            setItem(k, v) { localStorageMap.set(k, String(v)); },
            removeItem(k) { localStorageMap.delete(k); }
        },
        crypto: globalThis.crypto,
        URL,
        URLSearchParams,
        TextEncoder,
        Response: globalThis.Response,
        CustomEvent: function CustomEvent(type, detail) { this.type = type; this.detail = detail; },
        dispatchEvent(evt) { dispatchedEvents.push(evt.type); },
        addEventListener() {},
        Promise,
        Set,
        Map,
        console,
        setTimeout,
        clearTimeout,
        currentMember: options.member || { id: 55, name: 'Ana Reyes' },
        currentUser: options.username || 'ana.reyes',
        koinoniaAuthStatus: options.authStatus || 'authenticated'
    };
    sandbox.window = sandbox;

    vm.createContext(sandbox);
    vm.runInContext(outboxSource, sandbox);

    return {
        outbox: sandbox.FogOfflineOutbox,
        sandbox,
        localStorageMap,
        dispatchedEvents,
        setOnline(v) { onlineFlag = Boolean(v); }
    };
}

function extractIndexLocalAssets(indexHtml) {
    const assets = [];
    const seen = new Set();
    const pattern = /(?:href|src)="(\/(?:css|js)\/[^"]+)"/g;
    let match;
    while ((match = pattern.exec(indexHtml)) !== null) {
        const url = match[1];
        if (!seen.has(url)) {
            seen.add(url);
            assets.push(url);
        }
    }
    return assets;
}

test('v159 (1): Server-side idempotency guard prevents duplicate inserts/XP, enforces 409 on payload mismatch, and isolates actors', async () => {
    const appCtx = await createIsolatedApplication();
    try {
        // 1. Verify schema initialization is idempotent under PRAGMA foreign_keys = ON
        await run(appCtx.db, 'PRAGMA foreign_keys = ON;');
        await initOfflineIdempotencySchema(appCtx.db);
        await initOfflineIdempotencySchema(appCtx.db);

        const tableInfo = await get(
            appCtx.db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'offline_idempotency_keys'`
        );
        assert.ok(tableInfo && tableInfo.name === 'offline_idempotency_keys', 'offline_idempotency_keys table must exist');

        // Verify key validator & canonical hashing helpers
        assert.equal(validateIdempotencyKey('short').valid, false);
        assert.equal(validateIdempotencyKey('bad key with spaces!').valid, false);
        assert.equal(validateIdempotencyKey('123e4567-e89b-12d3-a456-426614174000').valid, true);
        assert.equal(
            computeRequestHash({ b: 2, a: 1 }),
            computeRequestHash({ a: 1, b: 2 }),
            'Canonical request hash must be key-order invariant'
        );

        const userA = await appCtx.createUserSession({
            name: 'Ana Reyes',
            username: 'ana_v159',
            permissions: ['access_checkin']
        });
        const userB = await appCtx.createUserSession({
            name: 'Ben Santos',
            username: 'ben_v159',
            permissions: []
        });

        // 2. Malformed X-Idempotency-Key safely rejected with 400
        const badKeyRes = await appCtx.request('/api/prayers', {
            method: 'POST',
            cookie: userA.cookie,
            headers: { 'X-Idempotency-Key': 'too-short!' },
            body: { title: 'Test', request: 'Please pray', is_anonymous: false }
        });
        assert.equal(badKeyRes.status, 400, 'Malformed X-Idempotency-Key must return 400');

        // 3. Real Endpoint #1: POST /api/prayers — exact replay prevents duplicate DB row
        const prayerKey = 'v159-prayer-idem-0001-abcdef123456';
        const prayerBody = { title: 'Exam Peace', request: 'Praying for wisdom during finals', is_anonymous: false };

        const firstPrayer = await appCtx.request('/api/prayers', {
            method: 'POST',
            cookie: userA.cookie,
            headers: { 'X-Idempotency-Key': prayerKey },
            body: prayerBody
        });
        assert.equal(firstPrayer.status, 200);
        assert.equal(firstPrayer.json && firstPrayer.json.success, true);
        assert.notEqual(firstPrayer.headers['x-idempotency-replayed'], '1');

        const replayPrayer = await appCtx.request('/api/prayers', {
            method: 'POST',
            cookie: userA.cookie,
            headers: { 'X-Idempotency-Key': prayerKey },
            body: prayerBody
        });
        assert.equal(replayPrayer.status, 200);
        assert.equal(replayPrayer.headers['x-idempotency-replayed'], '1', 'Replayed response must set X-Idempotency-Replayed: 1');
        assert.deepEqual(replayPrayer.json, firstPrayer.json);

        const prayerCountAfterReplay = await get(
            appCtx.db,
            `SELECT COUNT(*) AS cnt FROM prayer_requests WHERE youth_id = ?`,
            [userA.youthId]
        );
        assert.equal(prayerCountAfterReplay.cnt, 1, 'Replay must NOT insert a duplicate prayer row');

        // 4. Same user + same X-Idempotency-Key + DIFFERENT payload -> 409 Conflict
        const mismatchPrayer = await appCtx.request('/api/prayers', {
            method: 'POST',
            cookie: userA.cookie,
            headers: { 'X-Idempotency-Key': prayerKey },
            body: { title: 'Different Prayer', request: 'Tampered payload', is_anonymous: true }
        });
        assert.equal(mismatchPrayer.status, 409, 'Reusing key with different payload must return 409 Conflict');
        assert.match(String(mismatchPrayer.json && mismatchPrayer.json.error), /different payload/i);

        const prayerCountAfterConflict = await get(
            appCtx.db,
            `SELECT COUNT(*) AS cnt FROM prayer_requests WHERE youth_id = ?`,
            [userA.youthId]
        );
        assert.equal(prayerCountAfterConflict.cnt, 1, '409 Conflict must NOT insert a new row');

        // 5. Cross-user isolation: User B sending the EXACT same X-Idempotency-Key does NOT replay User A's response
        const userBPrayer = await appCtx.request('/api/prayers', {
            method: 'POST',
            cookie: userB.cookie,
            headers: { 'X-Idempotency-Key': prayerKey },
            body: prayerBody
        });
        assert.equal(userBPrayer.status, 200);
        assert.notEqual(userBPrayer.headers['x-idempotency-replayed'], '1', 'User B must NEVER replay User A cached response');

        const userBPrayerCount = await get(
            appCtx.db,
            `SELECT COUNT(*) AS cnt FROM prayer_requests WHERE youth_id = ?`,
            [userB.youthId]
        );
        assert.equal(userBPrayerCount.cnt, 1, 'User B must execute their own write isolated by actor_key');

        // 6. Real Endpoint #2: POST /api/games/universal-submit (Arcade XP) — replay creates ZERO duplicate XP!
        const arcadeKey = 'v159-arcade-idem-0002-abcdef123456';
        const arcadeBody = {
            game_name: "David's Slingshot",
            score: 120,
            type: 'arcade',
            submission_id: 'sub-v159-001'
        };

        const firstArcade = await appCtx.request('/api/games/universal-submit', {
            method: 'POST',
            cookie: userA.cookie,
            headers: { 'X-Idempotency-Key': arcadeKey },
            body: arcadeBody
        });
        assert.equal(firstArcade.status, 200);
        assert.equal(firstArcade.json && firstArcade.json.success, true);

        const txBeforeReplay = await get(
            appCtx.db,
            `SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total_pts FROM point_transactions WHERE youth_id = ?`,
            [userA.youthId]
        );

        const replayArcade = await appCtx.request('/api/games/universal-submit', {
            method: 'POST',
            cookie: userA.cookie,
            headers: { 'X-Idempotency-Key': arcadeKey },
            body: arcadeBody
        });
        assert.equal(replayArcade.status, 200);
        assert.equal(replayArcade.headers['x-idempotency-replayed'], '1');
        assert.deepEqual(replayArcade.json, firstArcade.json);

        const txAfterReplay = await get(
            appCtx.db,
            `SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total_pts FROM point_transactions WHERE youth_id = ?`,
            [userA.youthId]
        );
        assert.equal(txAfterReplay.cnt, txBeforeReplay.cnt, 'Arcade replay must create ZERO duplicate point transactions');
        assert.equal(txAfterReplay.total_pts, txBeforeReplay.total_pts, 'Arcade replay must award ZERO duplicate XP');

        // 7. Real Endpoint #3: POST /api/checkin — replay returns cached 200 instead of 400 "already checked in"
        const evRes = await run(
            appCtx.db,
            `INSERT INTO events (name, event_date, venue) VALUES (?, ?, ?)`,
            ['Saturday GiG v159', '2026-12-26', 'FOG Center']
        );
        const checkinKey = 'v159-checkin-idem-0003-abcdef123456';
        const checkinBody = { youth_id: userB.youthId, event_id: evRes.lastID, is_walkin: 0 };

        const firstCheckin = await appCtx.request('/api/checkin', {
            method: 'POST',
            cookie: userA.cookie,
            headers: { 'X-Idempotency-Key': checkinKey },
            body: checkinBody
        });
        assert.equal(firstCheckin.status, 200);
        assert.equal(firstCheckin.json && firstCheckin.json.success, true);

        const replayCheckin = await appCtx.request('/api/checkin', {
            method: 'POST',
            cookie: userA.cookie,
            headers: { 'X-Idempotency-Key': checkinKey },
            body: checkinBody
        });
        assert.equal(replayCheckin.status, 200);
        assert.equal(replayCheckin.headers['x-idempotency-replayed'], '1');
        assert.deepEqual(replayCheckin.json, firstCheckin.json);

        const attendanceCount = await get(
            appCtx.db,
            `SELECT COUNT(*) AS cnt FROM attendance WHERE youth_id = ? AND event_id = ?`,
            [userB.youthId, evRes.lastID]
        );
        assert.equal(attendanceCount.cnt, 1, 'Check-in replay must create ZERO duplicate attendance rows');

        // 8. Verify 5xx responses are NEVER cached by createIdempotencyMiddleware
        const express = require('express');
        const miniApp = express();
        miniApp.use(express.json());
        let flakyAttempts = 0;
        miniApp.post(
            '/api/test-flaky',
            (req, _res, next) => { req.auth = { youthId: 999, userId: 999 }; next(); },
            createIdempotencyMiddleware(appCtx.db),
            (_req, res) => {
                flakyAttempts += 1;
                if (flakyAttempts === 1) {
                    return res.status(500).json({ success: false, error: 'Transient failure' });
                }
                return res.status(200).json({ success: true, attempt: flakyAttempts });
            }
        );

        const flakyKey = 'v159-flaky-500-key-0004-abcdef123456';
        const first500 = await dispatchExpressRequest(miniApp, '/api/test-flaky', {
            method: 'POST',
            headers: { 'X-Idempotency-Key': flakyKey },
            body: { ping: 1 }
        });
        assert.equal(first500.status, 500);

        const retryAfter500 = await dispatchExpressRequest(miniApp, '/api/test-flaky', {
            method: 'POST',
            headers: { 'X-Idempotency-Key': flakyKey },
            body: { ping: 1 }
        });
        assert.equal(retryAfter500.status, 200, 'Transient 500 must NOT be cached so retries succeed');
        assert.equal(retryAfter500.json && retryAfter500.json.attempt, 2);
    } finally {
        await appCtx.close();
    }
});

test('v159 (2): FogOfflineOutbox allowlist, strict Tier-3 denylist, FormData/binary block & encrypted-only Private Journal guard', async () => {
    const outboxSource = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-offline-outbox.js'), 'utf8');
    const harness = createOutboxVmHarness(outboxSource, {
        initialLocalStorage: {
            fog_offline_queue: JSON.stringify([
                {
                    method: 'POST',
                    path: '/api/prayers',
                    body: JSON.stringify({ title: 'Migrated Prayer', request: 'Peace', is_anonymous: false }),
                    owner: { memberId: '55', username: 'ana.reyes' }
                },
                {
                    method: 'POST',
                    path: '/api/login',
                    body: JSON.stringify({ username: 'x', password: 'secret' })
                }
            ])
        }
    });
    const { outbox } = harness;

    // 1. One-time legacy localStorage migration drains allowlisted items and clears fog_offline_queue
    const migratedCount = await outbox.migrateLegacyQueue();
    assert.equal(migratedCount, 1, 'Legacy migration must migrate ONLY allowlisted entries');
    assert.equal(harness.localStorageMap.has('fog_offline_queue'), false, 'Legacy localStorage key must be cleared after migration');
    await outbox.clearAll();

    // 2. Allowlisted Phase 2 endpoints MUST be accepted
    const validEncryptedJournal = {
        entry_uuid: 'journal-uuid-1234567890',
        crypto_version: 1,
        cipher_alg: 'AES-256-GCM',
        iv_b64: 'YWJjZGVmZ2hpamts',
        ciphertext_b64: 'ZW5jcnlwdGVkLWNpcGhlcnRleHQtcGF5bG9hZC12MTU5',
        key_fingerprint: 'fp-abc123456789'
    };

    const allowedCases = [
        ['POST', '/api/checkin', { youth_id: 5, event_id: 2, is_walkin: 0 }, 'Event Check-In'],
        ['POST', '/api/checkin', { youth_id: 5, event_id: 2, is_walkin: 1 }, 'Walk-In Check-In'],
        ['POST', '/api/prayers', { title: 'Healing', request: 'Please pray', is_anonymous: false }, 'Prayer Wall'],
        ['POST', '/api/prayers/12/intercede', { youth_id: 55 }, 'Prayer Wall'],
        ['POST', '/api/prayer-covenant/daily-pal/send', { receiver_id: 9, message: 'Praying for you!' }, '21-Day Prayer Covenant'],
        ['POST', '/api/facilitator-hub/debriefs', { group_label: 'Fire Circle A', session_date: '2026-12-26', vibe_score: 5, highlight_text: 'Great sharing' }, '30-Sec Debrief'],
        ['POST', '/api/facilitator-hub/prep/3/ready', { status: 'ready' }, 'Weekly Prep Readiness'],
        ['POST', '/api/forms/youth-camp/submit', { answers: { q1: 'Yes' }, respondent_name: 'Ana' }, 'FOG Form Submission'],
        ['POST', '/api/forms/public/youth-camp/submit', { answers: { q1: 'Yes' }, respondent_name: 'Guest' }, 'FOG Form Submission'],
        ['POST', '/api/journals', validEncryptedJournal, 'Private Journal'],
        ['PUT', '/api/journals/7', validEncryptedJournal, 'Private Journal'],
        ['POST', '/api/games/universal-submit', { game_name: "David's Slingshot", score: 90, type: 'arcade' }, 'Arcade XP'],
        ['POST', '/api/arcade/submit', { game_name: "David's Slingshot", score: 90 }, 'Arcade XP'],
        ['POST', '/api/fq-leaderboard/submit', { game_name: 'Catechism Clash', score: 80 }, 'Faith Quest Score']
    ];

    for (const [method, url, body, expectedLabel] of allowedCases) {
        const cls = outbox.classifyMutation(url, method, { body: JSON.stringify(body) });
        assert.equal(cls.allowed, true, `Expected ${method} ${url} to be allowlisted (got reason: ${cls.reason})`);
        assert.equal(cls.label, expectedLabel);
    }

    // 3. Tier 3 online-only, sensitive, and binary endpoints MUST be strictly DENIED
    const deniedCases = [
        ['POST', '/api/login', { username: 'ana', password: 'pw' }],
        ['POST', '/api/logout', {}],
        ['POST', '/api/auth/google', { credential: 'jwt' }],
        ['POST', '/api/pin/setup', { pin: '1234' }],
        ['POST', '/api/pass/me/rotate', {}],
        ['POST', '/api/bookings', { room: 'Hall A' }],
        ['POST', '/api/bookings/4/approve', { approved: true }],
        ['POST', '/api/facilitator-hub/covers', { group_label: 'A' }],
        ['POST', '/api/facilitator-hub/covers/2/claim', {}],
        ['POST', '/api/facilitator-hub/prep', { title: 'Lead Create' }],
        ['PUT', '/api/facilitator-hub/prep/4', { title: 'Lead Edit' }],
        ['DELETE', '/api/facilitator-hub/prep/4', {}],
        ['POST', '/api/embercare/cases', { note: 'Pastoral care PII' }],
        ['POST', '/api/backups/restore', { file: 'db.sqlite' }],
        ['POST', '/api/settings/featured', { game: 'x' }],
        ['POST', '/api/admin/member-access', { youth_id: 2 }],
        ['POST', '/api/youth', { name: 'New Member' }],
        ['PUT', '/api/youth/profile/55', { mobile: '0917' }],
        ['POST', '/api/forms/upload-image', { file: 'x' }],
        ['PUT', '/api/journal-security/key-envelope', validEncryptedJournal],
        ['POST', '/api/journal-security/reset', {}]
    ];

    for (const [method, url, body] of deniedCases) {
        assert.equal(
            outbox.canQueue(url, method, { body: JSON.stringify(body) }),
            false,
            `Expected sensitive/online-only ${method} ${url} to be DENIED`
        );
    }

    // 4. FormData / multipart / inline data:image binary payloads MUST be rejected
    function FakeFormData() {}
    Object.defineProperty(FakeFormData, 'name', { value: 'FormData' });
    assert.equal(
        outbox.canQueue('/api/forms/camp/submit', 'POST', { body: new FakeFormData() }),
        false,
        'FormData body must NEVER be queued'
    );
    assert.equal(
        outbox.canQueue('/api/forms/camp/submit', 'POST', {
            headers: { 'Content-Type': 'multipart/form-data; boundary=abc' },
            body: JSON.stringify({ answers: { q1: 'x' } })
        }),
        false,
        'multipart/form-data must NEVER be queued'
    );
    assert.equal(
        outbox.canQueue('/api/forms/camp/submit', 'POST', {
            body: JSON.stringify({ answers: { photo: 'data:image/png;base64,iVBORw0KGgo=' } })
        }),
        false,
        'Inline base64 image payload must NEVER be queued'
    );

    // 5. Private Journal MUST strictly refuse plaintext or unencrypted fields
    assert.equal(
        outbox.canQueue('/api/journals', 'POST', {
            body: JSON.stringify({ title: 'My Secret', content: 'Unencrypted journal body', mood: 'Peaceful' })
        }),
        false,
        'Plaintext Private Journal payload must be REFUSED'
    );
    assert.equal(
        outbox.canQueue('/api/journals', 'POST', {
            body: JSON.stringify({ ...validEncryptedJournal, content: 'leaked plaintext' })
        }),
        false,
        'Hybrid encrypted+plaintext Private Journal payload must be REFUSED'
    );
    assert.equal(
        outbox.canQueue('/api/journals', 'POST', {
            body: JSON.stringify({ entry_uuid: 'abc12345', crypto_version: 1, cipher_alg: 'NONE', iv_b64: 'YWJjZGVmZ2hpamts', ciphertext_b64: 'ZW5jcnlwdGVkLWNpcGhlcnRleHQ=' })
        }),
        false,
        'Non AES-256-GCM journal payload must be REFUSED'
    );
});

test('v159 (3): FIFO sync with X-Idempotency-Key, 4xx failure isolation, 401 pause, OfflineManager 202 integration & logout wipe', async () => {
    const [outboxSource, cacheSource, appSource] = await Promise.all([
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-offline-outbox.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-offline-cache.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8')
    ]);

    const harness = createOutboxVmHarness(outboxSource, { online: false });
    const { outbox } = harness;

    // 1. Enqueue 3 actions while offline
    const rec1 = await outbox.enqueue('/api/checkin', {
        method: 'POST',
        body: JSON.stringify({ youth_id: 11, event_id: 1, is_walkin: 0 })
    });
    const rec2 = await outbox.enqueue('/api/prayers', {
        method: 'POST',
        body: JSON.stringify({ title: '', request: 'Missing title', is_anonymous: false })
    });
    const rec3 = await outbox.enqueue('/api/games/universal-submit', {
        method: 'POST',
        body: JSON.stringify({ game_name: "David's Slingshot", score: 150, type: 'arcade' })
    });

    assert.ok(rec1 && rec1.id && rec1.idempotencyKey);
    assert.ok(rec2 && rec2.id && rec2.idempotencyKey);
    assert.ok(rec3 && rec3.id && rec3.idempotencyKey);
    assert.equal(rec1.ownerId, 'youth:55');
    assert.equal((await outbox.list()).length, 3);

    // Owner isolation check: another member on shared device cannot see Ana's queued items
    assert.equal((await outbox.list({ ownerId: 'youth:99' })).length, 0, 'Other user must not see Ana outbox items');

    // 2. Come online and run FIFO sync: #1 succeeds (200), #2 fails permanently (400), #3 still succeeds (200 replayed)!
    harness.setOnline(true);
    const replayLog = [];
    const syncResult = await outbox.syncAll({
        force: true,
        fetchFn: async (url, init) => {
            replayLog.push({
                url,
                method: init.method,
                idemKey: init.headers['X-Idempotency-Key'],
                syncHeader: init.headers['X-FOG-Offline-Sync']
            });
            if (url === '/api/checkin') {
                return new Response(JSON.stringify({ success: true }), { status: 200 });
            }
            if (url === '/api/prayers') {
                return new Response(JSON.stringify({ error: 'Title required <script>bad</script>' }), { status: 400 });
            }
            if (url === '/api/games/universal-submit') {
                return new Response(JSON.stringify({ success: true, score: 150 }), {
                    status: 200,
                    headers: { 'X-Idempotency-Replayed': '1' }
                });
            }
            return new Response('{}', { status: 200 });
        }
    });

    assert.equal(syncResult.synced, 2, 'Item #1 and Item #3 must sync');
    assert.equal(syncResult.failed, 1, 'Item #2 must be marked failed without blocking Item #3');
    assert.equal(syncResult.remaining, 1);
    assert.deepEqual(
        replayLog.map((r) => r.url),
        ['/api/checkin', '/api/prayers', '/api/games/universal-submit'],
        'Sync must execute strictly in FIFO order'
    );
    assert.equal(replayLog[0].idemKey, rec1.idempotencyKey);
    assert.equal(replayLog[0].syncHeader, '1');
    assert.equal(replayLog[2].idemKey, rec3.idempotencyKey);

    const remainingAfterSync = await outbox.list();
    assert.equal(remainingAfterSync.length, 1);
    assert.equal(remainingAfterSync[0].id, rec2.id);
    assert.equal(remainingAfterSync[0].status, 'failed');
    assert.match(remainingAfterSync[0].lastError, /Title required/);

    // Verify modal HTML escapes XSS in lastError and has zero inline handlers
    const modalHtml = outbox.buildModalListHtml(remainingAfterSync);
    assert.ok(!modalHtml.includes('<script>'), 'Modal list HTML must escape script tags in lastError');
    assert.ok(modalHtml.includes('&lt;script&gt;bad&lt;/script&gt;'));
    assert.ok(modalHtml.includes(`data-outbox-retry="${rec2.id}"`));
    assert.ok(modalHtml.includes(`data-outbox-discard="${rec2.id}"`));
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(modalHtml), false);

    // 3. Discard failed item, then test 401 pause preserves pending work without silently deleting it
    await outbox.discardItem(rec2.id);
    assert.equal((await outbox.list()).length, 0);

    const recAuth1 = await outbox.enqueue('/api/prayers', {
        method: 'POST',
        body: JSON.stringify({ title: 'Grace', request: 'For our team', is_anonymous: false })
    });
    const recAuth2 = await outbox.enqueue('/api/prayers', {
        method: 'POST',
        body: JSON.stringify({ title: 'Hope', request: 'For our youth', is_anonymous: false })
    });
    const authCalls = [];
    const pausedRes = await outbox.syncAll({
        force: true,
        fetchFn: async (url) => {
            authCalls.push(url);
            return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
        }
    });
    assert.equal(pausedRes.pausedAuth, true, '401 must pause sync immediately');
    assert.equal(authCalls.length, 1, '401 must stop loop without attempting subsequent items');
    const stillPending = await outbox.list();
    assert.equal(stillPending.length, 2, '401 inside syncAll must NOT silently delete queued items');
    assert.equal(stillPending[0].id, recAuth1.id);
    assert.equal(stillPending[0].status, 'pending');
    assert.equal(stillPending[1].id, recAuth2.id);

    // 4. Logout / clearAll() wipes outbox completely
    await outbox.clearAll();
    assert.equal((await outbox.list({ allOwners: true })).length, 0, 'clearAll must completely wipe the outbox');

    // 5. End-to-end OfflineManager.overrideFetch integration with FogOfflineOutbox
    const overrideStart = appSource.indexOf('function getSameOriginRequestUrlParts(resource)');
    const overrideEnd = appSource.indexOf('window.OfflineManager = OfflineManager;');
    let isOnline = false;
    const rawNetworkCalls = [];
    const omSandbox = {
        window: null,
        navigator: { get onLine() { return isOnline; } },
        document: {
            body: { classList: { add() {}, remove() {} } },
            getElementById() { return null; },
            querySelector() { return null; },
            addEventListener() {}
        },
        localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
        crypto: globalThis.crypto,
        URL,
        URLSearchParams,
        TextEncoder,
        Response: globalThis.Response,
        CustomEvent: function CustomEvent(type, detail) { this.type = type; this.detail = detail; },
        dispatchEvent() {},
        addEventListener() {},
        Promise,
        Set,
        Map,
        console,
        setTimeout,
        clearTimeout,
        currentMember: { id: 77, name: 'Marco Cruz' },
        currentUser: 'marco',
        koinoniaAuthStatus: 'offline-readonly',
        koinoniaReadOnlyLock: true,
        authReady: Promise.resolve(),
        OFFLINE_SAFE_METHODS: new Set(['GET', 'HEAD', 'OPTIONS']),
        getOfflineRequestMethod: (r, o) => String((o && o.method) || 'GET').toUpperCase(),
        getSameOriginRequestPath: (r) => new URL(String(r), 'https://portal.example.test').pathname,
        readAndSanitizeOfflineQueue: () => [],
        hasPendingLogout: () => false,
        normalizeOfflineMutationPath: (r) => new URL(String(r), 'https://portal.example.test').pathname,
        getOfflineAllowlistRule: () => null,
        isPermanentlyBlockedOfflineMutation: () => true,
        currentCanonicalOfflineOwner: () => null,
        validateOfflineBody: () => null,
        createOfflineQueueId: () => null,
        isSafeVersionedQueueEntry: () => false,
        writeSafeOfflineQueue: () => true,
        getCanonicalOfflineOwner: () => null,
        offlineOwnersMatch: () => false,
        handleAuthenticatedApi401: () => {},
        _originalFetch: async (url, init) => {
            rawNetworkCalls.push({ url, init });
            return new Response(JSON.stringify({ success: true }), { status: 200 });
        }
    };
    omSandbox.window = omSandbox;
    vm.createContext(omSandbox);
    vm.runInContext(cacheSource, omSandbox);
    vm.runInContext(outboxSource, omSandbox);
    vm.runInContext(`${appSource.slice(overrideStart, overrideEnd)}\nwindow.OfflineManager = OfflineManager;`, omSandbox);
    omSandbox.OfflineManager.overrideFetch();

    // Offline allowlisted POST /api/prayers -> 202 Accepted queued into FogOfflineOutbox (never 503!)
    const offlinePrayerRes = await omSandbox.fetch('/api/prayers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Offline Grace', request: 'Sync when online', is_anonymous: false })
    });
    assert.equal(offlinePrayerRes.status, 202, 'Allowlisted offline mutation must return 202 Accepted');
    const offlinePrayerJson = await offlinePrayerRes.json();
    assert.equal(offlinePrayerJson.ok, true);
    assert.equal(offlinePrayerJson.success, true);
    assert.equal(offlinePrayerJson.queuedOffline, true);
    assert.equal(offlinePrayerJson.offlineQueued, true);
    assert.ok(offlinePrayerJson.queueId);
    assert.equal(rawNetworkCalls.length, 0);

    // Offline Tier 3 POST /api/bookings -> 503 online-only
    const offlineBookingRes = await omSandbox.fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ room: 'Hall A' })
    });
    assert.equal(offlineBookingRes.status, 503, 'Online-only bookings mutation must return 503');

    // Come online and trigger OfflineManager.syncQueue() -> replays with X-Idempotency-Key!
    isOnline = true;
    omSandbox.koinoniaAuthStatus = 'authenticated';
    omSandbox.koinoniaReadOnlyLock = false;
    await omSandbox.OfflineManager.syncQueue();
    assert.equal(rawNetworkCalls.length, 1);
    assert.equal(rawNetworkCalls[0].url, '/api/prayers');
    assert.equal(rawNetworkCalls[0].init.headers['X-FOG-Offline-Sync'], '1');
    assert.ok(rawNetworkCalls[0].init.headers['X-Idempotency-Key']);
    assert.equal((await omSandbox.FogOfflineOutbox.list()).length, 0);
});

test('v159 (4): 100% index.html -> sw.js precache parity, warm minimalist Queue UI, delegation & XSS safety contract', async () => {
    const [
        swSource,
        indexHtml,
        unifiedCss,
        outboxJs,
        appJs,
        v10Js,
        fhubJs
    ] = await Promise.all([
        fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-theme-unified.css'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-offline-outbox.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'v10-expansion.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'facilitator-hub.js'), 'utf8')
    ]);

    // 1. Version bump & precache parity
    assert.ok(swSource.includes("const CACHE_NAME = 'fog-portal-v171';"));
    assert.ok(swSource.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v171';"));
    assert.ok(swSource.includes("'/js/fog-offline-outbox.js?v=171'"));
    assert.ok(indexHtml.includes('fog_sw_reloaded_v171'));
    assert.ok(indexHtml.includes('/js/fog-offline-outbox.js?v=171'));
    assert.ok(indexHtml.includes('/js/app.js?v=13.42'));
    assert.ok(indexHtml.includes('/css/fog-theme-unified.css?v=160'));
    assert.ok(indexHtml.includes('/js/v10-expansion.js?v=159'));
    assert.ok(indexHtml.includes('/js/facilitator-hub.js?v=165'));
    assert.ok(
        indexHtml.indexOf('/js/fog-offline-outbox.js?v=171') < indexHtml.indexOf('/js/app.js?v=13.42'),
        'fog-offline-outbox.js must load BEFORE app.js'
    );

    const indexAssets = extractIndexLocalAssets(indexHtml);
    const missingFromSw = indexAssets.filter((url) => !swSource.includes(`'${url}'`));
    assert.deepEqual(missingFromSw, [], '100% of /css/* and /js/* in index.html must be in sw.js ESSENTIAL_SHELL_ASSETS');

    // 2. #fogOfflineOutboxModal delegated markup & zero inline handlers
    const modalStart = indexHtml.indexOf('<div id="fogOfflineOutboxModal"');
    const modalEnd = indexHtml.indexOf('<footer id="globalLegalFooter"');
    assert.ok(modalStart > 0 && modalEnd > modalStart, '#fogOfflineOutboxModal must exist in public/index.html');
    const modalSlice = indexHtml.slice(modalStart, modalEnd);
    assert.ok(modalSlice.includes('data-outbox-close="1"'));
    assert.ok(modalSlice.includes('data-outbox-sync-all="1"'));
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(modalSlice), false, '#fogOfflineOutboxModal must have ZERO inline handlers');

    // 3. Banner 5-state contract via FogOfflineOutbox.computeBannerDescriptor
    const harness = createOutboxVmHarness(outboxJs);
    const { outbox } = harness;

    const b1 = outbox.computeBannerDescriptor({ total: 0, failed: 0 }, true);
    assert.ok(b1.html.includes('Offline Mode — Showing saved data (some live tools paused)'));

    const b2 = outbox.computeBannerDescriptor({ total: 3, failed: 0 }, true);
    assert.ok(b2.html.includes('Offline Mode · 3 saved to sync'));
    assert.ok(b2.html.includes('data-outbox-open="1"'));
    assert.ok(b2.html.includes('View Queue'));

    const b5 = outbox.computeBannerDescriptor({ total: 2, failed: 2 }, false);
    assert.ok(b5.html.includes('2 offline action(s) need attention'));
    assert.ok(b5.html.includes('data-outbox-open="1"'));
    assert.ok(b5.html.includes('Review'));

    // 4. Arcade & Facilitator Hub offline queueing integration + shared-device clear hooks
    assert.ok(v10Js.includes('Score saved offline — XP will sync automatically when online'));
    assert.ok(fhubJs.includes('saved offline — will sync automatically when back online'));
    const clearAuthSlice = appJs.slice(
        appJs.indexOf('window.clearAuthenticatedClientState = function'),
        appJs.indexOf('window.applyCanonicalAuthenticatedIdentity = function')
    );
    assert.ok(clearAuthSlice.includes('FogOfflineOutbox.clearAll'), 'clearAuthenticatedClientState must clear FogOfflineOutbox');
    assert.ok(clearAuthSlice.includes('OFFLINE_QUEUE_STORAGE_KEY'), 'clearAuthenticatedClientState must clear legacy fog_offline_queue');

    // 5. Warm minimalist tokens + strict delegation / zero inline handlers in fog-offline-outbox.js
    for (const token of ['#FAF8F5', '#FFFFFF', '#EAE3DA', '#EA580C', '#FFF7ED', '#FDBA74', '#C2410C']) {
        assert.ok(unifiedCss.includes(token), `fog-theme-unified.css must retain warm token ${token}`);
    }
    assert.ok(unifiedCss.includes('.fog-outbox-modal'));
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(outboxJs), false, 'fog-offline-outbox.js must have ZERO inline event handlers');
    assert.equal(outbox.escapeHtml('<img src=x onerror="x">'), '&lt;img src=x onerror=&quot;x&quot;&gt;');
});
