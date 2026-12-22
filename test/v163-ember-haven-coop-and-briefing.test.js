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
    computeRescueRewards,
    getManilaDateKey,
    getDailySeed
} = require('../lib/ember-haven-schema');

const {
    ROOM_CODE_REGEX,
    MAX_PLAYERS_PER_ROOM
} = require('../lib/ember-haven-coop');

const {
    FAQ_ASSET_VERSION,
    FAQ_SECTIONS
} = require('../lib/help-faq');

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

function all(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => (error ? reject(error) : resolve(rows || [])));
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
                text,
                byteLength: buffer.length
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
                    resolve({ status: 404, headers: {}, json: null, text: '', byteLength: 0 });
                }
            }
        });

        setImmediate(() => {
            if (payloadBuf) req.push(payloadBuf);
            req.push(null);
        });
    });
}

function openExpressSseStream(app, pathname, { cookie } = {}) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const socket = new MockSocket();
        const req = new http.IncomingMessage(socket);
        req._read = () => {};
        req.method = 'GET';
        req.url = pathname;
        req.originalUrl = pathname;
        req.headers = { host: 'isolated.test', accept: 'text/event-stream' };
        if (cookie) req.headers.cookie = cookie;

        const res = new http.ServerResponse(req);
        res.assignSocket(socket);

        const chunks = [];
        const originalWrite = res.write.bind(res);
        const originalEnd = res.end.bind(res);

        const getHeadersMap = () => {
            const out = {};
            const raw = typeof res.getHeaders === 'function' ? res.getHeaders() : {};
            for (const [k, v] of Object.entries(raw)) {
                out[k.toLowerCase()] = v;
            }
            return out;
        };

        const streamHandle = {
            get status() { return res.statusCode; },
            get headers() { return getHeadersMap(); },
            get text() { return chunks.join(''); },
            close() {
                try { req.emit('close'); } catch (_err) {}
                if (!res.writableEnded) {
                    try { originalEnd(); } catch (_err) {}
                }
            }
        };

        const resolveOnce = () => {
            if (settled) return;
            settled = true;
            resolve(streamHandle);
        };

        res.write = (chunk, encoding, callback) => {
            if (chunk) {
                chunks.push(Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk));
            }
            originalWrite(chunk, encoding, callback);
            resolveOnce();
            return true;
        };

        res.end = (chunk, encoding, callback) => {
            if (chunk && typeof chunk !== 'function') {
                chunks.push(Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk));
            }
            const out = originalEnd(chunk, encoding, callback);
            resolveOnce();
            return out;
        };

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
                else resolve(streamHandle);
            }
        });

        setImmediate(() => {
            req.push(null);
        });
    });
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

function collectObjectKeys(value, bag = new Set()) {
    if (!value || typeof value !== 'object') return bag;
    if (Array.isArray(value)) {
        for (const item of value) collectObjectKeys(item, bag);
        return bag;
    }
    for (const [k, v] of Object.entries(value)) {
        bag.add(k.toLowerCase());
        collectObjectKeys(v, bag);
    }
    return bag;
}

async function createSharedIsolatedApp() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v163-ember-haven-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'img'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'faq'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'vendor', 'three'), { recursive: true });

        const staticCopies = [
            ['public', 'index.html'],
            ['public', 'sw.js'],
            ['public', 'img', 'logo.png'],
            ['public', 'css', 'ember-haven-3d.css'],
            ['public', 'js', 'ember-haven-3d.js'],
            ['public', 'css', 'fog-faq.css'],
            ['public', 'js', 'fog-faq.js'],
            ['public', 'faq', 'index.html'],
            ['public', 'faq', 'faq.js'],
            ['public', 'vendor', 'three', 'three.module.min.js'],
            ['public', 'vendor', 'three', 'three.core.min.js']
        ];
        for (const parts of staticCopies) {
            await fsp.cp(path.join(repositoryRoot, ...parts), path.join(temporaryRoot, ...parts));
        }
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

        let seq = 0;
        async function createMemberSession({ name, username }) {
            seq += 1;
            const qrCode = `FOG-SECRET-PASS-V163-${username.toUpperCase()}-${seq}`;
            const email = `${username}@secret-pii-v163.test`;
            const mobile = `09175550${String(100 + seq)}`;
            const birthday = '2004-08-15';
            const parentsName = `Private Parent ${seq}`;
            const socialMedia = `@private_ig_${seq}`;

            const yRes = await run(
                application.db,
                `INSERT INTO youth (name, age, email, mobile, social_media, birthday, parents_name, qr_code, password, profile_picture, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    name,
                    21,
                    email,
                    mobile,
                    socialMedia,
                    birthday,
                    parentsName,
                    qrCode,
                    'super-secret-hash-v163',
                    'data:image/png;base64,iVBORw0KGgo=',
                    '2026-06-01 09:00:00'
                ]
            );
            const youthId = yRes.lastID;

            const uRes = await run(
                application.db,
                `INSERT INTO users (username, password, permissions, youth_id, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                [username, 'hashed-user-pass', JSON.stringify([]), youthId, '2026-06-01 09:00:00']
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `sess-v163-${username}-${Date.now()}-${seq}`;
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
                cookie: `koinonia_session=${sessionId}`,
                piiTokens: [email, mobile, birthday, parentsName, socialMedia, qrCode, 'super-secret-hash-v163']
            };
        }

        return {
            app: application.app,
            db: application.db,
            request: (pathname, opts) => dispatchExpressRequest(application.app, pathname, opts),
            openSse: (pathname, opts) => openExpressSseStream(application.app, pathname, opts),
            createMemberSession,
            async cleanup() {
                if (application && application.app && application.app.locals && application.app.locals.emberHavenCoop) {
                    application.app.locals.emberHavenCoop.destroy();
                }
                if (application && application.db) {
                    await closeDatabase(application.db).catch(() => {});
                }
                if (previousNodePath === undefined) delete process.env.NODE_PATH;
                else process.env.NODE_PATH = previousNodePath;
                Module._initPaths();
                await fsp.rm(temporaryRoot, { recursive: true, force: true }).catch(() => {});
            }
        };
    } catch (error) {
        if (application && application.app && application.app.locals && application.app.locals.emberHavenCoop) {
            application.app.locals.emberHavenCoop.destroy();
        }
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

test('v163 — Ember Haven 3D Part 2: Live 2–4P Co-Op Rooms, Presence, Branding, Briefing & /faq/ v163 Sync', async (t) => {
    const sandbox = await createSharedIsolatedApp();
    t.after(async () => {
        await sandbox.cleanup();
    });

    const alice = await sandbox.createMemberSession({ name: 'Alice Santos', username: 'alice_v163' });
    const bob = await sandbox.createMemberSession({ name: 'Bob Reyes', username: 'bob_v163' });
    const cara = await sandbox.createMemberSession({ name: 'Cara Cruz', username: 'cara_v163' });
    const dan = await sandbox.createMemberSession({ name: 'Dan Lim', username: 'dan_v163' });
    const eva = await sandbox.createMemberSession({ name: 'Eva Tan', username: 'eva_v163' });
    const allMembers = [alice, bob, cara, dan, eva];

    const forbiddenPiiKeys = [
        'email', 'mobile', 'phone', 'birthday', 'address',
        'parents_name', 'social_media', 'password', 'qr_code', 'pass_token', 'profile_picture'
    ];

    function assertZeroPii(res, label) {
        const keys = collectObjectKeys(res.json);
        for (const badKey of forbiddenPiiKeys) {
            assert.equal(keys.has(badKey), false, `${label} must never expose PII key "${badKey}"`);
        }
        for (const member of allMembers) {
            for (const token of member.piiTokens) {
                assert.equal(res.text.includes(token), false, `${label} must never leak PII value "${token}"`);
            }
        }
    }

    await t.test('1. Co-Op Room Lifecycle, 4-Player Cap, Host Auth, SSE Proxy Headers & Zero-PII Presence', async () => {
        // Unauthenticated requests MUST be rejected with 401
        assert.equal((await sandbox.request('/api/ember-haven/presence', { method: 'POST', body: {} })).status, 401);
        assert.equal((await sandbox.request('/api/ember-haven/coop/rooms', { method: 'POST', body: {} })).status, 401);
        assert.equal((await sandbox.request('/api/ember-haven/coop/rooms/ABCD/join', { method: 'POST', body: {} })).status, 401);
        assert.equal((await sandbox.request('/api/ember-haven/coop/rooms/ABCD/start', { method: 'POST', body: {} })).status, 401);
        assert.equal((await sandbox.request('/api/ember-haven/coop/rooms/ABCD/stream')).status, 401);
        assert.equal((await sandbox.request('/api/ember-haven/coop/rooms/ABCD/sync', { method: 'POST', body: {} })).status, 401);
        assert.equal((await sandbox.request('/api/ember-haven/coop/rooms/ABCD/finish', { method: 'POST', body: {} })).status, 401);

        // Authenticated Live Sanctuary Presence (zero PII, excludes self)
        const pAlice = await sandbox.request('/api/ember-haven/presence', {
            method: 'POST',
            cookie: alice.cookie,
            body: { angle: 1.25, youth_id: bob.youthId }
        });
        assert.equal(pAlice.status, 200);
        assert.equal(pAlice.json.ok, true);
        assert.equal(pAlice.json.onlineCount, 1);
        assert.equal(pAlice.json.visitors.length, 0);

        const pBob = await sandbox.request('/api/ember-haven/presence', {
            method: 'POST',
            cookie: bob.cookie,
            body: { angle: 2.5 }
        });
        assert.equal(pBob.status, 200);
        assert.equal(pBob.json.onlineCount, 2);
        assert.equal(pBob.json.visitors.length, 1);
        assert.equal(pBob.json.visitors[0].youthId, alice.youthId);
        assert.equal(pBob.json.visitors[0].firstName, 'Alice');
        assert.equal(pBob.json.visitors[0].lanternLevel, 1);
        assertZeroPii(pBob, 'Presence response');

        // Create room -> valid 4-char uppercase code (safe charset), host = Alice
        const created = await sandbox.request('/api/ember-haven/coop/rooms', {
            method: 'POST',
            cookie: alice.cookie,
            body: {}
        });
        assert.equal(created.status, 201);
        assert.equal(created.json.ok, true);
        const roomCode = created.json.code;
        assert.match(roomCode, ROOM_CODE_REGEX, 'Room code must match safe 4-char uppercase alphabet');
        assert.equal(created.json.room.hostYouthId, alice.youthId);
        assert.equal(created.json.room.status, 'lobby');
        assert.equal(created.json.room.maxPlayers, MAX_PLAYERS_PER_ROOM);
        assertZeroPii(created, 'Create room response');

        // Joining up to 4 players succeeds (and idempotent re-join works)
        const jBob = await sandbox.request(`/api/ember-haven/coop/rooms/${roomCode}/join`, { method: 'POST', cookie: bob.cookie, body: {} });
        assert.equal(jBob.status, 200);
        assert.equal(jBob.json.room.playerCount, 2);

        const jBobAgain = await sandbox.request(`/api/ember-haven/coop/rooms/${roomCode}/join`, { method: 'POST', cookie: bob.cookie, body: {} });
        assert.equal(jBobAgain.status, 200);
        assert.equal(jBobAgain.json.alreadyJoined, true);
        assert.equal(jBobAgain.json.room.playerCount, 2);

        const jCara = await sandbox.request(`/api/ember-haven/coop/rooms/${roomCode}/join`, { method: 'POST', cookie: cara.cookie, body: {} });
        assert.equal(jCara.status, 200);
        assert.equal(jCara.json.room.playerCount, 3);

        const jDan = await sandbox.request(`/api/ember-haven/coop/rooms/${roomCode}/join`, { method: 'POST', cookie: dan.cookie, body: {} });
        assert.equal(jDan.status, 200);
        assert.equal(jDan.json.room.playerCount, 4);
        assertZeroPii(jDan, 'Join room response');

        // 5th player (Eva) MUST receive 409 ROOM_FULL
        const jEva = await sandbox.request(`/api/ember-haven/coop/rooms/${roomCode}/join`, { method: 'POST', cookie: eva.cookie, body: {} });
        assert.equal(jEva.status, 409, '5th player joining full 4-player room must receive 409');
        assert.equal(jEva.json.code, 'ROOM_FULL');

        // Non-member attempting SSE stream -> 403
        const evaStream = await sandbox.request(`/api/ember-haven/coop/rooms/${roomCode}/stream`, { cookie: eva.cookie });
        assert.equal(evaStream.status, 403, 'Non-member SSE stream must return 403');

        // Member opening SSE stream receives proxy-safe headers + immediate room_state
        const aliceStream = await sandbox.openSse(`/api/ember-haven/coop/rooms/${roomCode}/stream`, { cookie: alice.cookie });
        try {
            assert.equal(aliceStream.status, 200);
            assert.equal(aliceStream.headers['content-type'], 'text/event-stream');
            assert.equal(aliceStream.headers['cache-control'], 'no-cache, no-transform');
            assert.equal(aliceStream.headers['connection'], 'keep-alive');
            assert.equal(aliceStream.headers['x-accel-buffering'], 'no');
            assert.ok(aliceStream.text.includes('event: room_state'), 'SSE stream must emit initial room_state');
            assert.ok(aliceStream.text.includes(`"code":"${roomCode}"`));
        } finally {
            aliceStream.close();
        }

        // Non-host (Bob) calling /start -> 403
        const bobStart = await sandbox.request(`/api/ember-haven/coop/rooms/${roomCode}/start`, {
            method: 'POST',
            cookie: bob.cookie,
            body: {}
        });
        assert.equal(bobStart.status, 403, 'Non-host /start must return 403');

        // Host (Alice) starts room -> status transitions to 'running'
        const aliceStart = await sandbox.request(`/api/ember-haven/coop/rooms/${roomCode}/start`, {
            method: 'POST',
            cookie: alice.cookie,
            body: {}
        });
        assert.equal(aliceStart.status, 200);
        assert.equal(aliceStart.json.room.status, 'running');
        assert.deepEqual(aliceStart.json.room.beaconsLit, [false, false, false]);
        assert.equal(aliceStart.json.room.travelers.length, 7);

        // Joining a running room -> 409
        const lateJoin = await sandbox.request(`/api/ember-haven/coop/rooms/${roomCode}/join`, {
            method: 'POST',
            cookie: eva.cookie,
            body: {}
        });
        assert.equal(lateJoin.status, 409, 'Joining a running room must return 409');

        // Verify /leave transfers host to next player and deletes empty room
        const tempRoom = await sandbox.request('/api/ember-haven/coop/rooms', { method: 'POST', cookie: eva.cookie, body: {} });
        assert.equal(tempRoom.status, 201);
        const tempCode = tempRoom.json.code;
        await sandbox.request(`/api/ember-haven/coop/rooms/${tempCode}/join`, { method: 'POST', cookie: dan.cookie, body: {} });

        const evaLeave = await sandbox.request(`/api/ember-haven/coop/rooms/${tempCode}/leave`, { method: 'POST', cookie: eva.cookie, body: {} });
        assert.equal(evaLeave.status, 200);
        assert.equal(evaLeave.json.roomDeleted, false);
        assert.equal(evaLeave.json.room.hostYouthId, dan.youthId, 'Host must transfer when creator leaves');

        const danLeave = await sandbox.request(`/api/ember-haven/coop/rooms/${tempCode}/leave`, { method: 'POST', cookie: dan.cookie, body: {} });
        assert.equal(danLeave.status, 200);
        assert.equal(danLeave.json.roomDeleted, true, 'Empty room must be cleaned up immediately');

        const joinDeleted = await sandbox.request(`/api/ember-haven/coop/rooms/${tempCode}/join`, { method: 'POST', cookie: eva.cookie, body: {} });
        assert.equal(joinDeleted.status, 404, 'Deleted room must return 404');
    });

    await t.test('2. Server-Authoritative Co-Op Sync, Atomic Anti-Double-Rescue, +20% Team Bonus & Shared Daily LP Cap', async () => {
        // Create a fresh 2-player room with Alice (host) + Bob
        const createRes = await sandbox.request('/api/ember-haven/coop/rooms', { method: 'POST', cookie: alice.cookie, body: {} });
        assert.equal(createRes.status, 201);
        const code = createRes.json.code;

        const joinRes = await sandbox.request(`/api/ember-haven/coop/rooms/${code}/join`, { method: 'POST', cookie: bob.cookie, body: {} });
        assert.equal(joinRes.status, 200);

        const startRes = await sandbox.request(`/api/ember-haven/coop/rooms/${code}/start`, { method: 'POST', cookie: alice.cookie, body: {} });
        assert.equal(startRes.status, 200);
        assert.equal(startRes.json.room.status, 'running');

        const bobStream = await sandbox.openSse(`/api/ember-haven/coop/rooms/${code}/stream`, { cookie: bob.cookie });
        try {
            // Two players attempting pickup_traveler on index 0 simultaneously -> ONLY ONE succeeds!
            const [p1, p2] = await Promise.all([
                sandbox.request(`/api/ember-haven/coop/rooms/${code}/sync`, {
                    method: 'POST',
                    cookie: alice.cookie,
                    body: { x: 4.5, z: -3.2, rotY: 1.1, pulseActive: false, action: { type: 'pickup_traveler', index: 0 } }
                }),
                sandbox.request(`/api/ember-haven/coop/rooms/${code}/sync`, {
                    method: 'POST',
                    cookie: bob.cookie,
                    body: { x: 4.6, z: -3.1, rotY: 0.9, pulseActive: false, action: { type: 'pickup_traveler', index: 0 } }
                })
            ]);
            assert.equal(p1.status, 200);
            assert.equal(p2.status, 200);
            const appliedCount = (p1.json.applied ? 1 : 0) + (p2.json.applied ? 1 : 0);
            assert.equal(appliedCount, 1, 'Exactly ONE player must capture traveler 0 (anti-double-rescue)');
            const t0 = p2.json.room.travelers[0];
            assert.equal(t0.status, 'carried');
            assert.ok(t0.carrierId === alice.youthId || t0.carrierId === bob.youthId);

            // Two players attempting light_beacon on index 0 -> ONLY ONE lights it
            const [b1, b2] = await Promise.all([
                sandbox.request(`/api/ember-haven/coop/rooms/${code}/sync`, {
                    method: 'POST',
                    cookie: alice.cookie,
                    body: { x: -10, z: -12, action: { type: 'light_beacon', index: 0 } }
                }),
                sandbox.request(`/api/ember-haven/coop/rooms/${code}/sync`, {
                    method: 'POST',
                    cookie: bob.cookie,
                    body: { x: -10, z: -12, action: { type: 'light_beacon', index: 0 } }
                })
            ]);
            assert.equal((b1.json.applied ? 1 : 0) + (b2.json.applied ? 1 : 0), 1, 'Beacon 0 must only be lit once');
            assert.equal(b2.json.room.beaconsLitCount, 1);

            // Light beacons 1 and 2
            await sandbox.request(`/api/ember-haven/coop/rooms/${code}/sync`, {
                method: 'POST',
                cookie: bob.cookie,
                body: { x: 20, z: 2, action: { type: 'light_beacon', index: 1 } }
            });
            const b3 = await sandbox.request(`/api/ember-haven/coop/rooms/${code}/sync`, {
                method: 'POST',
                cookie: alice.cookie,
                body: { x: -12, z: 14, action: { type: 'light_beacon', index: 2 } }
            });
            assert.equal(b3.json.room.beaconsLitCount, 3);

            // Pick up remaining travelers 1..3 by Alice and 4..6 by Bob
            for (const idx of [1, 2, 3]) {
                const res = await sandbox.request(`/api/ember-haven/coop/rooms/${code}/sync`, {
                    method: 'POST',
                    cookie: alice.cookie,
                    body: { x: idx * 2, z: 3, action: { type: 'pickup_traveler', index: idx } }
                });
                assert.equal(res.json.applied, true);
            }
            for (const idx of [4, 5, 6]) {
                const res = await sandbox.request(`/api/ember-haven/coop/rooms/${code}/sync`, {
                    method: 'POST',
                    cookie: bob.cookie,
                    body: { x: -idx * 2, z: -3, action: { type: 'pickup_traveler', index: idx } }
                });
                assert.equal(res.json.applied, true);
            }

            // Deliver travelers: Alice delivers hers, then Bob delivers his -> reaches 7/7 and triggers mission_complete
            const dAlice = await sandbox.request(`/api/ember-haven/coop/rooms/${code}/sync`, {
                method: 'POST',
                cookie: alice.cookie,
                body: { x: 0.5, z: 0.5, action: { type: 'deliver_travelers' } }
            });
            assert.equal(dAlice.status, 200);
            assert.equal(dAlice.json.applied, true);

            const dBob = await sandbox.request(`/api/ember-haven/coop/rooms/${code}/sync`, {
                method: 'POST',
                cookie: bob.cookie,
                body: { x: -0.5, z: 0.5, action: { type: 'deliver_travelers' } }
            });
            assert.equal(dBob.status, 200);
            assert.equal(dBob.json.room.rescuedCount, 7, 'Shared rescuedCount must equal exactly 7 (no double counting)');
            assert.equal(dBob.json.room.status, 'finished');
            assert.equal(dBob.json.room.allRescued, true);

            assert.ok(bobStream.text.includes('event: world_event'), 'SSE stream must receive world_event broadcasts');
            assert.ok(bobStream.text.includes('event: mission_complete'), 'SSE stream must receive mission_complete broadcast');
        } finally {
            bobStream.close();
        }

        // Finalize Co-Op run for Alice & Bob
        const finAlice = await sandbox.request(`/api/ember-haven/coop/rooms/${code}/finish`, {
            method: 'POST',
            cookie: alice.cookie,
            body: {}
        });
        assert.equal(finAlice.status, 200);
        assert.equal(finAlice.json.ok, true);
        assert.equal(finAlice.json.mode, 'coop_room');
        assert.equal(finAlice.json.teamSize, 2);
        assert.equal(finAlice.json.teamworkBonusApplied, true);
        assert.equal(finAlice.json.teamworkBonusPct, 20);
        assert.equal(finAlice.json.rescuedCount, 7);
        assert.equal(finAlice.json.beaconsLit, 3);
        assert.equal(finAlice.json.lifePointsAwarded, 25);

        const baseExpected = computeRescueRewards({
            rescuedCount: 7,
            beaconsLit: 3,
            durationSec: finAlice.json.durationSec
        });
        assert.equal(finAlice.json.sparksEarned, Math.round(baseExpected.sparksEarned * 1.2), '+20% Co-Op teamwork bonus on Sparks');
        assert.equal(finAlice.json.waterEarned, Math.round(baseExpected.waterEarned * 1.2), '+20% Co-Op teamwork bonus on Water');

        // Idempotent second /finish call for Alice must NOT double-credit or duplicate DB rows
        const finAliceAgain = await sandbox.request(`/api/ember-haven/coop/rooms/${code}/finish`, {
            method: 'POST',
            cookie: alice.cookie,
            body: {}
        });
        assert.equal(finAliceAgain.status, 200);
        assert.equal(finAliceAgain.json.alreadyFinalized, true);

        const aliceRuns = await all(sandbox.db, `SELECT mode, life_points_awarded FROM ember_haven_daily_runs WHERE youth_id = ?`, [alice.youthId]);
        assert.equal(aliceRuns.length, 1);
        assert.equal(aliceRuns[0].mode, 'coop_room');
        assert.equal(aliceRuns[0].life_points_awarded, 25);

        // Bob finishes the same room -> also gets +20% teamwork bonus & his daily +25 LP
        const finBob = await sandbox.request(`/api/ember-haven/coop/rooms/${code}/finish`, {
            method: 'POST',
            cookie: bob.cookie,
            body: {}
        });
        assert.equal(finBob.status, 200);
        assert.equal(finBob.json.teamworkBonusApplied, true);
        assert.equal(finBob.json.lifePointsAwarded, 25);

        // Strict once-per-day FOG Life Points cap across Co-Op -> Solo!
        const aliceSoloAfterCoop = await sandbox.request('/api/ember-haven/rescue/complete', {
            method: 'POST',
            cookie: alice.cookie,
            body: {
                rescued_count: 7,
                beacons_lit: 3,
                duration_sec: 45,
                map_seed: getDailySeed(getManilaDateKey())
            }
        });
        assert.equal(aliceSoloAfterCoop.status, 200);
        assert.equal(aliceSoloAfterCoop.json.lifePointsAwarded, 0, 'Solo rescue after same-day Co-Op must award ZERO duplicate LP');
        assert.equal(aliceSoloAfterCoop.json.dailyLpAlreadyClaimed, true);

        // Strict once-per-day FOG Life Points cap across Solo -> Co-Op!
        const caraSolo = await sandbox.request('/api/ember-haven/rescue/complete', {
            method: 'POST',
            cookie: cara.cookie,
            body: {
                rescued_count: 7,
                beacons_lit: 3,
                duration_sec: 50,
                map_seed: getDailySeed(getManilaDateKey())
            }
        });
        assert.equal(caraSolo.status, 200);
        assert.equal(caraSolo.json.lifePointsAwarded, 25);

        const caraRoom = await sandbox.request('/api/ember-haven/coop/rooms', { method: 'POST', cookie: cara.cookie, body: {} });
        const caraCode = caraRoom.json.code;
        await sandbox.request(`/api/ember-haven/coop/rooms/${caraCode}/start`, { method: 'POST', cookie: cara.cookie, body: {} });
        await sandbox.request(`/api/ember-haven/coop/rooms/${caraCode}/sync`, {
            method: 'POST',
            cookie: cara.cookie,
            body: { x: 1, z: 1, action: { type: 'light_beacon', index: 0 } }
        });
        const caraCoopFin = await sandbox.request(`/api/ember-haven/coop/rooms/${caraCode}/finish`, {
            method: 'POST',
            cookie: cara.cookie,
            body: {}
        });
        assert.equal(caraCoopFin.status, 200);
        assert.equal(caraCoopFin.json.lifePointsAwarded, 0, 'Co-Op rescue after same-day Solo must award ZERO duplicate LP');
        assert.equal(caraCoopFin.json.dailyLpAlreadyClaimed, true);

        const gpAlice = await get(sandbox.db, `SELECT points, arcade_xp FROM gamification_points WHERE youth_id = ?`, [alice.youthId]);
        assert.equal(gpAlice.arcade_xp, 25, 'Alice daily rescue XP strictly capped at 25');
        const gpCara = await get(sandbox.db, `SELECT points, arcade_xp FROM gamification_points WHERE youth_id = ?`, [cara.youthId]);
        assert.equal(gpCara.arcade_xp, 25, 'Cara daily rescue XP strictly capped at 25');
    });

    await t.test('3. In-App /faq/ v163 Sync Preserves FlameKeep, Sites, Offline Mode & Wave 1 Contact Support Security', async () => {
        assert.equal(FAQ_ASSET_VERSION, '163', 'FAQ_ASSET_VERSION must be 163');
        assert.equal(FAQ_SECTIONS.length, 10, 'All 10 canonical FAQ sections must remain intact');

        const faqRes = await sandbox.request('/faq/', { cookie: alice.cookie });
        assert.equal(faqRes.status, 200);
        assert.ok(faqRes.text.includes('v163 / Current Portal Features'), '/faq/ must display v163 release pill');
        assert.ok(faqRes.text.includes('/css/fog-faq.css?v=163'), '/faq/ must load fog-faq.css?v=163');
        assert.ok(faqRes.text.includes('/js/fog-faq.js?v=163'), '/faq/ must load fog-faq.js?v=163');

        const requiredPhrases = [
            'Ember Haven 3D',
            'Living Vine Sanctuary',
            'Pre-Game Mission Briefing',
            '+15 Life Points',
            '3D Lantern Rescue',
            'Flame Pulse',
            '3 Campfire Beacons',
            '7 Lost Travelers',
            'Level 1 to Level 5',
            '4-letter Fire Circle Room Code',
            '+20% Teamwork Bonus',
            // Preserved prior guides
            'FlameKeep',
            'Sites',
            'Using the Portal Offline',
            'View Queue',
            'Outreach Offline Check-In Packs'
        ];
        for (const phrase of requiredPhrases) {
            assert.ok(
                faqRes.text.toLowerCase().includes(phrase.toLowerCase()),
                `/faq/ HTML must include "${phrase}"`
            );
        }

        // Wave 1 Contact Support security preserved (unauthenticated POST -> 401)
        const unauthSupport = await sandbox.request('/api/help/contact-support', {
            method: 'POST',
            body: { category: 'Technical Problem', message: 'Unauthenticated v163 probe.' }
        });
        assert.equal(unauthSupport.status, 401, 'Unauthenticated POST /api/help/contact-support must remain blocked with 401');
    });

    await t.test('4. FOG Icon Logo Branding, Pre-Game Briefing Modal, SSE/GPU Cleanup & v163 Precache Parity', async () => {
        // Verify /img/logo.png & Ember Haven assets return HTTP 200
        for (const assetPath of ['/img/logo.png', '/js/ember-haven-3d.js', '/css/ember-haven-3d.css']) {
            const res = await sandbox.request(assetPath);
            assert.equal(res.status, 200, `${assetPath} must serve HTTP 200`);
            assert.ok(res.byteLength > 200, `${assetPath} must be non-empty`);
        }

        const [
            indexHtml,
            swSource,
            engineJs,
            engineCss,
            staticFaqHtml,
            faqShim
        ] = await Promise.all([
            fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8')
        ]);

        // Official FOG Icon Logo branding in HUD, Briefing, Co-Op Lobby & Victory Summary
        const logoMatches = engineJs.match(/<img src="\/img\/logo\.png" alt="FOG Portal" class="eh-brand-logo/g) || [];
        assert.ok(logoMatches.length >= 5, `Expected FOG logo in Sanctuary HUD, Rescue HUD, Briefing, Co-Op & Victory Summary (found ${logoMatches.length})`);
        assert.ok(engineJs.includes('FOG PORTAL'), 'Must include subtle FOG PORTAL micro-label');

        // Pre-Game Briefing Modal & First-Launch Persistence + Guide triggers
        assert.ok(engineJs.includes('id="ehBriefingModal"'), 'Must render #ehBriefingModal');
        assert.ok(engineJs.includes("fog_ember_haven_briefing_seen_v1"), 'Must persist first-launch briefing flag');
        assert.ok(engineJs.includes('data-eh-close-briefing="1"'), 'Must use delegated briefing close button');
        assert.ok(engineJs.includes('❓ Guide'), 'Must expose ? Guide trigger in HUD');
        assert.ok(engineJs.includes('View Controls &amp; Mission'), 'Must include View Controls & Mission link in Co-Op Lobby');
        assert.ok(engineJs.includes('id="ehCoopModal"'), 'Must render #ehCoopModal');

        // SSE EventSource cleanup & WebGL GPU dispose() hygiene
        assert.ok(engineJs.includes('new EventSource('), 'Must use EventSource for live Co-Op streaming');
        assert.ok(engineJs.includes('this.coopState.eventSource.close()'), 'Must cleanly close EventSource on finish/exit');
        assert.ok(engineJs.includes('this.renderer.dispose()'), 'Must dispose WebGLRenderer on exit');
        assert.ok(engineJs.includes('disposeObjectTree('), 'Must dispose scene meshes, materials & sprite textures');
        assert.ok(engineJs.includes('THREE.InstancedMesh'));
        assert.ok(engineJs.includes('THREE.PCFShadowMap'));
        assert.ok(engineJs.includes('Math.min(window.devicePixelRatio || 1, 2)'));
        assert.equal(/https?:\/\/(?:cdn|unpkg|jsdelivr|cdnjs|fonts\.googleapis)/i.test(engineJs), false, 'Zero external CDNs');

        // XSS & Delegation contract
        assert.ok(engineJs.includes('function escapeHtml('), 'Must define escapeHtml()');
        assert.equal(/\bon(?:click|change|input|submit|keydown|pointerdown|error)\s*=/i.test(engineJs), false, 'ZERO inline dynamic handlers in ember-haven-3d.js');
        assert.equal(/\bon(?:click|change|input|submit|keydown|pointerdown)\s*=/i.test(staticFaqHtml), false, 'ZERO inline dynamic handlers in public/faq/index.html');

        // Warm minimalist tokens & iOS scroll-safe modals
        for (const token of ['#FAF8F5', '#FFFFFF', '#EAE3DA', '#EA580C', '#FFF7ED', '#FDBA74', '#C2410C']) {
            assert.ok(engineCss.includes(token), `ember-haven-3d.css must keep token ${token}`);
        }
        assert.ok(engineCss.includes('-webkit-overflow-scrolling: touch'), 'Modals must be iOS scroll-safe');
        assert.ok(engineCss.includes('overscroll-behavior: contain'), 'Modals must contain scroll bounce');

        // v163 Cache-Busting & 100% index.html -> sw.js Precache Parity
        assert.ok(swSource.includes("const CACHE_NAME = 'fog-portal-v164';"));
        assert.ok(swSource.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v164';"));
        assert.ok(swSource.includes("'/css/ember-haven-3d.css?v=164'"));
        assert.ok(swSource.includes("'/js/ember-haven-3d.js?v=164'"));
        assert.ok(swSource.includes("'/css/fog-faq.css?v=163'"));
        assert.ok(swSource.includes("'/js/fog-faq.js?v=163'"));
        assert.ok(indexHtml.includes('fog_sw_reloaded_v164'));
        assert.ok(indexHtml.includes('/css/ember-haven-3d.css?v=164'));
        assert.ok(indexHtml.includes('<script type="module" src="/js/ember-haven-3d.js?v=164"></script>'));
        assert.ok(staticFaqHtml.includes('/css/fog-faq.css?v=163'));
        assert.ok(staticFaqHtml.includes('/js/fog-faq.js?v=163'));
        assert.ok(staticFaqHtml.includes('v163 / Current Portal Features'));
        assert.ok(faqShim.includes('/js/fog-faq.js?v=163'));

        const indexAssets = extractIndexLocalAssets(indexHtml);
        const missingFromSw = indexAssets.filter((url) => !swSource.includes(`'${url}'`));
        assert.deepEqual(missingFromSw, [], `100% index.html -> sw.js precache parity (missing: ${missingFromSw.join(', ')})`);
    });
});
