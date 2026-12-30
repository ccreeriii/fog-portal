'use strict';

/**
 * FOG Portal v221 — Lightweight In-Memory WebSocket Sports Room Engine,
 * Coastal Pickleball (Solo + Live 1v1/2v2), Upgraded Live Beach Volley (2v2/3v3),
 * Tester Ping HUD, Leader Online Roster Real-Name Fix & fog-portal-v222 Parity
 * test/v221-ws-sports-pickleball-and-live-volley.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const express = require('express');
const sqlite3 = require('sqlite3');
const WebSocket = require('ws');

const fsp = fs.promises;
const repoRoot = path.resolve(__dirname, '..');

const { initEmberHavenSchema } = require(path.join(repoRoot, 'lib', 'ember-haven-schema'));
const { initKoinoniaSchema } = require(path.join(repoRoot, 'lib', 'koinonia-schema'));
const { resolveKoinoniaActor, createGuestSession, GUEST_COOKIE_NAME } = require(path.join(repoRoot, 'lib', 'koinonia-guest'));
const {
    loadFeatureFlagsFromDb,
    loadKoinoniaAccessModeFromDb,
    loadUserAccessScopesFromDb,
    hasFeaturePreviewPermission,
    canAccessFeature,
    canEnterKoinonia,
    invalidateKoinoniaAccessModeCache,
    invalidateUserAccessCache
} = require(path.join(repoRoot, 'lib', 'koinonia-features'));
const { createKoinoniaSportsWsServer, SPORTS_WS_PATH } = require(path.join(repoRoot, 'lib', 'koinonia-sports-ws'));
const { mountKoinoniaRoutes } = require(path.join(repoRoot, 'routes', 'koinonia'));
const { mountKoinoniaPublicRoutes } = require(path.join(repoRoot, 'routes', 'koinonia-public'));
const { FAQ_ASSET_VERSION } = require(path.join(repoRoot, 'lib', 'help-faq'));
const KoinoniaAvatar = require(path.join(repoRoot, 'public', 'js', 'koinonia-avatar.js'));

function runSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function allSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
    });
}

function closeDb(db) {
    return new Promise((resolve) => db.close(() => resolve()));
}

async function createBaseTestDb() {
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v221-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const db = new sqlite3.Database(dbPath);
    await runSql(db, 'PRAGMA foreign_keys = ON');
    await runSql(db, `CREATE TABLE youth (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT,
        qr_code TEXT,
        affiliation_type TEXT,
        created_at TEXT
    )`);
    await runSql(db, `CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL,
        permissions TEXT DEFAULT '[]',
        youth_id INTEGER,
        created_at TEXT
    )`);
    await runSql(db, `CREATE TABLE events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        event_date TEXT,
        time_start TEXT,
        venue TEXT
    )`);
    await initEmberHavenSchema(db);
    await initKoinoniaSchema(db);
    return { db, tmpDir };
}

function httpJson(baseUrl, method, urlPath, { body = null, headers = {} } = {}) {
    return new Promise((resolve, reject) => {
        const u = new URL(urlPath, baseUrl);
        const payload = body !== null ? JSON.stringify(body) : null;
        const req = http.request({
            method,
            hostname: u.hostname,
            port: u.port,
            path: u.pathname + u.search,
            headers: {
                ...(payload !== null ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
                ...headers
            }
        }, (res) => {
            let raw = '';
            res.setEncoding('utf8');
            res.on('data', (c) => { raw += c; });
            res.on('end', () => {
                let json = null;
                try { json = JSON.parse(raw); } catch (_err) {}
                resolve({ status: res.statusCode, headers: res.headers, text: raw, json });
            });
        });
        req.on('error', reject);
        if (payload !== null) req.write(payload);
        req.end();
    });
}

function connectWs(url, cookieHeader = '') {
    return new Promise((resolve, reject) => {
        const headers = cookieHeader ? { Cookie: cookieHeader } : {};
        const ws = new WebSocket(url, { headers });
        const queue = [];
        const waiters = [];

        ws.on('message', (raw) => {
            let parsed = null;
            try { parsed = JSON.parse(raw.toString('utf8')); } catch (_e) { return; }
            for (let i = 0; i < waiters.length; i += 1) {
                if (waiters[i].pred(parsed)) {
                    const w = waiters.splice(i, 1)[0];
                    clearTimeout(w.timer);
                    w.resolve(parsed);
                    return;
                }
            }
            queue.push(parsed);
        });

        ws.nextMessage = (pred = () => true, timeoutMs = 4000) => {
            const idx = queue.findIndex(pred);
            if (idx >= 0) return Promise.resolve(queue.splice(idx, 1)[0]);
            return new Promise((res, rej) => {
                const timer = setTimeout(() => {
                    const pos = waiters.findIndex((w) => w.timer === timer);
                    if (pos >= 0) waiters.splice(pos, 1);
                    rej(new Error('Timed out waiting for WS message'));
                }, timeoutMs);
                waiters.push({ pred, resolve: res, timer });
            });
        };

        ws.once('open', () => resolve(ws));
        ws.once('unexpected-response', (_req, res) => {
            reject(Object.assign(new Error(`WS HTTP ${res.statusCode}`), { statusCode: res.statusCode }));
        });
        ws.once('error', (err) => reject(err));
    });
}

async function startV221TestServer(db, memberByToken = new Map()) {
    const app = express();
    app.use(express.json());

    const loadOptionalAuthorizationContext = async (req) => {
        const rawCookie = String((req && req.headers && req.headers.cookie) || '');
        const m = rawCookie.match(/fog_member_sid=([^;]+)/);
        if (!m) return null;
        return memberByToken.get(m[1]) || null;
    };
    const requireAuth = async (req, res, next) => {
        const auth = await loadOptionalAuthorizationContext(req);
        if (!auth) return res.status(401).json({ ok: false, error: 'Auth required' });
        req.auth = auth;
        return next();
    };

    const koinoniaHandle = mountKoinoniaRoutes(app, {
        db,
        requireAuth,
        getManilaTime: () => '2026-12-29 19:30:00'
    });
    mountKoinoniaPublicRoutes(app, {
        db,
        requireAuth,
        loadOptionalAuthorizationContext,
        getLiveMemberPresenceEntries: koinoniaHandle.getLiveMemberPresenceEntries
    });

    const httpServer = http.createServer(app);
    const sportsWs = createKoinoniaSportsWsServer({
        httpServer,
        db,
        resolveKoinoniaActor,
        loadOptionalAuthorizationContext,
        loadFeatureFlagsFromDb,
        loadKoinoniaAccessModeFromDb,
        loadUserAccessScopesFromDb,
        hasFeaturePreviewPermission,
        canAccessFeature,
        canEnterKoinonia
    });
    app.locals.koinoniaSportsWs = sportsWs;

    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const port = httpServer.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;
    const wsUrl = `ws://127.0.0.1:${port}${SPORTS_WS_PATH}`;

    return {
        app,
        httpServer,
        sportsWs,
        baseUrl,
        wsUrl,
        async close() {
            await sportsWs.close();
            await new Promise((resolve) => httpServer.close(resolve));
        }
    };
}

// ============================================================================
// 1. REAL WEBSOCKET (ws) INTEGRATION TEST
// ============================================================================
test('v221 — 1. Real WebSocket (ws) sports room engine: auth, TorchLabs gate, Pickleball 2v2, Volley 3v3, shot_arc, ping/pong & FREE_TEXT_FORBIDDEN', async () => {
    const { db, tmpDir } = await createBaseTestDb();
    const yRegular = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Mateo Cruz', 'mateo@example.test', 'QR-MAT', 'fog_member')`);
    const yTester1 = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Sofia Reyes', 'sofia@example.test', 'QR-SOF', 'fog_member')`);
    const yTester2 = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Gabriel Santos', 'gab@example.test', 'QR-GAB', 'fog_member')`);

    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'Sof', '2026-12-29')`, [yTester1.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'Gabby', '2026-12-29')`, [yTester2.lastID]);
    await runSql(db, `INSERT INTO koinonia_user_access (youth_id, scopes_json, updated_at) VALUES (?, ?, '2026-12-29')`, [yTester1.lastID, JSON.stringify({ test_sports_builders: true, can_submit_feedback: true })]);
    await runSql(db, `INSERT INTO koinonia_user_access (youth_id, scopes_json, updated_at) VALUES (?, ?, '2026-12-29')`, [yTester2.lastID, JSON.stringify({ test_sports_builders: true, can_submit_feedback: true })]);
    await runSql(db, `UPDATE koinonia_screentime_settings SET koinonia_access_mode = 'testers_only' WHERE id = 1`);
    invalidateKoinoniaAccessModeCache(db);
    invalidateUserAccessCache(db);

    const memberByToken = new Map([
        ['tok-regular', { userId: 100, youthId: yRegular.lastID, username: 'mateo', role: 'member', permissions: [], member: { id: yRegular.lastID, name: 'Mateo Cruz' } }],
        ['tok-tester1', { userId: 101, youthId: yTester1.lastID, username: 'sofia', role: 'member', permissions: [], member: { id: yTester1.lastID, name: 'Sofia Reyes' } }],
        ['tok-tester2', { userId: 102, youthId: yTester2.lastID, username: 'gabriel', role: 'member', permissions: [], member: { id: yTester2.lastID, name: 'Gabriel Santos' } }]
    ]);

    const srv = await startV221TestServer(db, memberByToken);
    let ws1 = null;
    let ws2 = null;

    try {
        // 1A. Unauthenticated upgrade rejected with 401
        await assert.rejects(
            () => connectWs(srv.wsUrl),
            (err) => err && err.statusCode === 401,
            'Unauthenticated WS upgrade must return HTTP 401'
        );

        // 1B. TorchLabs Closed Beta (testers_only) blocks regular member with 403
        await assert.rejects(
            () => connectWs(srv.wsUrl, 'fog_member_sid=tok-regular'),
            (err) => err && err.statusCode === 403,
            'Regular member must be blocked with 403 when TorchLabs Closed Beta is active'
        );

        // 1C. Approved Test Crew testers connect cleanly
        ws1 = await connectWs(srv.wsUrl, 'fog_member_sid=tok-tester1');
        const welcome1 = await ws1.nextMessage((m) => m.type === 'welcome');
        assert.equal(welcome1.displayName, 'Sof');

        ws2 = await connectWs(srv.wsUrl, 'fog_member_sid=tok-tester2');
        const welcome2 = await ws2.nextMessage((m) => m.type === 'welcome');
        assert.equal(welcome2.displayName, 'Gabby');

        // 1D. Real-time ping -> pong RTT probe
        const sentTs = Date.now() - 12;
        ws1.send(JSON.stringify({ type: 'ping', clientTs: sentTs }));
        const pong = await ws1.nextMessage((m) => m.type === 'pong');
        assert.equal(pong.clientTs, sentTs);
        assert.ok(Number.isFinite(pong.serverTs) && pong.serverTs >= sentTs);

        // 1E. Create & join Coastal Pickleball 2v2 room + start_match + shot_arc broadcast
        ws1.send(JSON.stringify({ type: 'create_room', sportSlug: 'pickleball', mode: '2v2' }));
        const joined1 = await ws1.nextMessage((m) => m.type === 'room_joined');
        assert.match(joined1.code, /^[A-Z]{4}$/, 'Room code must be 4 uppercase letters');
        assert.equal(joined1.room.sportSlug, 'pickleball');
        assert.equal(joined1.room.mode, '2v2');
        assert.equal(joined1.room.maxPlayers, 4);
        assert.equal(srv.sportsWs.getActiveSportsRoomCount(), 1);

        ws2.send(JSON.stringify({ type: 'join_room', code: joined1.code }));
        const joined2 = await ws2.nextMessage((m) => m.type === 'room_joined');
        assert.equal(joined2.code, joined1.code);
        assert.equal(joined2.room.playerCount, 2);

        ws1.send(JSON.stringify({ type: 'start_match' }));
        const started2 = await ws2.nextMessage((m) => m.type === 'match_started');
        assert.equal(started2.room.status, 'playing');

        ws1.send(JSON.stringify({
            type: 'shot_arc',
            shotId: 'arc-01',
            fromX: 0.4,
            fromZ: 4.5,
            targetX: -1.8,
            targetZ: -4.2,
            arcHeight: 2.6,
            durationMs: 980,
            power: 0.92,
            hitQuality: 'drive',
            touchCount: 1
        }));
        const arcOnClient2 = await ws2.nextMessage((m) => m.type === 'shot_arc' && m.shotId === 'arc-01');
        assert.equal(arcOnClient2.targetX, -1.8);
        assert.equal(arcOnClient2.targetZ, -4.2);
        assert.equal(arcOnClient2.hitQuality, 'drive');
        assert.ok(Number.isFinite(arcOnClient2.serverTs));

        // 1F. Youth safety: preset_cheer whitelist allowed, custom free-text rejected with FREE_TEXT_FORBIDDEN
        ws1.send(JSON.stringify({ type: 'preset_cheer', cheer: 'Nice shot!' }));
        const validCheer = await ws2.nextMessage((m) => m.type === 'preset_cheer');
        assert.equal(validCheer.cheer, 'Nice shot!');

        ws1.send(JSON.stringify({ type: 'preset_cheer', cheer: 'Hey whats your phone number?' }));
        const errFreeText = await ws1.nextMessage((m) => m.type === 'error');
        assert.equal(errFreeText.code, 'FREE_TEXT_FORBIDDEN');

        // 1G. Leave & create Beach Volley Rally 3v3 room + join
        ws1.send(JSON.stringify({ type: 'leave_room' }));
        await ws1.nextMessage((m) => m.type === 'room_left');
        ws2.send(JSON.stringify({ type: 'leave_room' }));
        await ws2.nextMessage((m) => m.type === 'room_left');
        assert.equal(srv.sportsWs.getActiveSportsRoomCount(), 0);

        ws1.send(JSON.stringify({ type: 'create_room', sportSlug: 'volley-rally', mode: '3v3', variant: 'coop' }));
        const vJoined1 = await ws1.nextMessage((m) => m.type === 'room_joined');
        assert.equal(vJoined1.room.sportSlug, 'volley-rally');
        assert.equal(vJoined1.room.mode, '3v3');
        assert.equal(vJoined1.room.maxPlayers, 6);

        ws2.send(JSON.stringify({ type: 'join_room', code: vJoined1.code }));
        const vJoined2 = await ws2.nextMessage((m) => m.type === 'room_joined');
        assert.equal(vJoined2.room.playerCount, 2);
    } finally {
        if (ws1) ws1.terminate();
        if (ws2) ws2.terminate();
        await srv.close();
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// ============================================================================
// 2. PICKLEBALL SCORE API, LEADER ROSTER REAL-NAME PROOF & EXACT 31 TABLES
// ============================================================================
test('v221 — 2. Pickleball score/leaderboard APIs, Leader Online Roster displays <=8-char IGN + full real Portal name, ZERO public PII leak, exact 31 tables', async () => {
    const { db, tmpDir } = await createBaseTestDb();
    const yMemberA = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Alexander Villanueva', 'alex@example.test', 'QR-ALEX', 'fog_member')`);
    const yMemberB = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Isabella Mendoza', 'isa@example.test', 'QR-ISA', 'fog_member')`);
    const yLeader = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Pastor Celso Creer', 'leader@example.test', 'QR-LEAD', 'fog_member')`);

    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'AlexV', '2026-12-29')`, [yMemberA.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'Bella', '2026-12-29')`, [yMemberB.lastID]);

    const memberByToken = new Map([
        ['tok-alex', { userId: 201, youthId: yMemberA.lastID, username: 'alex', role: 'member', permissions: [], member: { id: yMemberA.lastID, name: 'Alexander Villanueva' } }],
        ['tok-bella', { userId: 202, youthId: yMemberB.lastID, username: 'isa', role: 'member', permissions: [], member: { id: yMemberB.lastID, name: 'Isabella Mendoza' } }],
        ['tok-leader', { userId: 203, youthId: yLeader.lastID, username: 'leader', role: 'admin', permissions: ['view_koinonia_online'], member: { id: yLeader.lastID, name: 'Pastor Celso Creer' } }]
    ]);

    const srv = await startV221TestServer(db, memberByToken);
    let wsBella = null;

    try {
        // 2A. Confirm exact 31 koinonia_* SQLite tables intact (zero new tables!)
        const tables = await allSql(db, `SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%'`);
        assert.equal(tables.length, 31, `Must preserve exact 31 koinonia_* tables (found ${tables.length})`);

        // 2B. Coastal Pickleball score & leaderboard APIs
        const scoreRes = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/sports/score', {
            headers: { Cookie: 'fog_member_sid=tok-alex' },
            body: { sportSlug: 'pickleball', score: 135 }
        });
        assert.equal(scoreRes.status, 200);
        assert.equal(scoreRes.json.sportSlug, 'pickleball');
        assert.equal(scoreRes.json.medal, 'gold');

        const lbRes = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/public/sports/leaderboard?sport=pickleball');
        assert.equal(lbRes.status, 200);
        assert.equal(lbRes.json.sportSlug, 'pickleball');
        assert.ok(lbRes.json.entries.some((e) => e.displayName === 'AlexV' && e.bestScore === 135));
        assert.equal(JSON.stringify(lbRes.json).includes('Villanueva'), false, 'Public leaderboard must NEVER leak full real surname');

        // 2C. Member A heartbeats via /api/koinonia/public/presence; Member B joins live WS Pickleball 2v2 room; Guest joins too
        const guest = await createGuestSession(db, { displayName: 'Miko' });
        const guestCookie = `${GUEST_COOKIE_NAME}=${guest.rawToken}`;

        const pubPresAlex = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/presence', {
            headers: { Cookie: 'fog_member_sid=tok-alex' },
            body: { seat: null, x: 4.5, z: -2.2, heading: 0.4, state: 'walking' }
        });
        assert.equal(pubPresAlex.status, 200);
        const pubPresRaw = JSON.stringify(pubPresAlex.json);
        assert.equal(pubPresRaw.includes('Villanueva'), false, '/api/koinonia/public/presence must NEVER leak portalName');
        assert.equal(pubPresRaw.includes('"portalName"'), false, '/api/koinonia/public/presence must NEVER serialize portalName');
        assert.equal(pubPresRaw.includes('"youthId"'), false, '/api/koinonia/public/presence must NEVER serialize youthId');

        const pubPresGuest = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/presence', {
            headers: { Cookie: guestCookie },
            body: { seat: 2, heading: 0.1 }
        });
        assert.equal(pubPresGuest.status, 200);

        // Member B connects to WS Sports Pickleball 2v2
        wsBella = await connectWs(srv.wsUrl, 'fog_member_sid=tok-bella');
        await wsBella.nextMessage((m) => m.type === 'welcome');
        wsBella.send(JSON.stringify({ type: 'create_room', sportSlug: 'pickleball', mode: '2v2' }));
        await wsBella.nextMessage((m) => m.type === 'room_joined');

        // 2D. Leader with view_koinonia_online calls GET /api/koinonia/moderation/online-roster
        const rosterRes = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/moderation/online-roster', {
            headers: { Cookie: 'fog_member_sid=tok-leader' }
        });
        assert.equal(rosterRes.status, 200);
        assert.equal(rosterRes.json.ok, true);

        const alexEntry = rosterRes.json.players.find((p) => p.portalName === 'Alexander Villanueva');
        assert.ok(alexEntry, 'Leader roster must resolve full real Portal name for member on /api/koinonia/public/presence');
        assert.equal(alexEntry.displayName, 'AlexV');
        assert.ok(alexEntry.displayName.length <= 8);
        assert.equal(alexEntry.actorType, 'member');

        const bellaEntry = rosterRes.json.players.find((p) => p.portalName === 'Isabella Mendoza');
        assert.ok(bellaEntry, 'Leader roster must include WS Sports player with full real Portal name');
        assert.equal(bellaEntry.displayName, 'Bella');
        assert.equal(bellaEntry.location, 'Sports Fest · Pickleball (2v2)');

        const guestEntry = rosterRes.json.players.find((p) => p.displayName === 'Miko');
        assert.ok(guestEntry && guestEntry.actorType === 'guest' && guestEntry.roleBadge === 'Guest');

        // Non-leader member denied 403 on online-roster
        const deniedRes = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/moderation/online-roster', {
            headers: { Cookie: 'fog_member_sid=tok-alex' }
        });
        assert.equal(deniedRes.status, 403);
    } finally {
        if (wsBella) wsBella.terminate();
        await srv.close();
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// ============================================================================
// 3. 3D NODE VM RUNTIME, KITCHEN RULE, TESTER PING BADGE & v221 HYGIENE
// ============================================================================
function createMockThree() {
    class Vector3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        clone() { return new Vector3(this.x, this.y, this.z); }
    }
    class Euler {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    }
    class Color {
        constructor(v = 0xffffff) { this.hex = v; }
        setHex(v) { this.hex = v; return this; }
    }
    class Object3D {
        constructor() {
            this.position = new Vector3();
            this.rotation = new Euler();
            this.scale = new Vector3(1, 1, 1);
            this.children = [];
            this.visible = true;
            this.userData = {};
            this.matrix = {};
        }
        add(...objs) { for (const o of objs) { if (o) this.children.push(o); } return this; }
        remove(o) { this.children = this.children.filter((c) => c !== o); }
        updateMatrix() {}
        lookAt() {}
        traverse(fn) { fn(this); for (const c of this.children) { if (c && c.traverse) c.traverse(fn); } }
    }
    class Scene extends Object3D {}
    class Group extends Object3D {}
    class Geometry { constructor() { this.disposed = false; } dispose() { this.disposed = true; } }
    class Material {
        constructor(opts = {}) { Object.assign(this, opts); this.color = new Color(opts.color || 0xffffff); this.disposed = false; }
        dispose() { this.disposed = true; }
    }
    class Mesh extends Object3D { constructor(geo, mat) { super(); this.geometry = geo; this.material = mat; } }
    class InstancedMesh extends Mesh {
        constructor(geo, mat, count) { super(geo, mat); this.count = count; this.instanceMatrix = { needsUpdate: false }; }
        setMatrixAt() {}
    }
    class PerspectiveCamera extends Object3D {
        constructor(fov, aspect, near, far) { super(); this.fov = fov; this.aspect = aspect; this.near = near; this.far = far; }
        updateProjectionMatrix() {}
    }
    class WebGLRenderer {
        constructor() { this.domElement = { tagName: 'CANVAS', style: {} }; this.disposed = false; this.contextLost = false; }
        setPixelRatio() {}
        setSize() {}
        render() {}
        dispose() { this.disposed = true; }
        forceContextLoss() { this.contextLost = true; }
    }
    return {
        DoubleSide: 2,
        Vector3, Euler, Color, Object3D, Scene, Group, Mesh, InstancedMesh, PerspectiveCamera, WebGLRenderer,
        FogExp2: class {},
        HemisphereLight: Object3D,
        DirectionalLight: Object3D,
        BoxGeometry: Geometry,
        CylinderGeometry: Geometry,
        SphereGeometry: Geometry,
        ConeGeometry: Geometry,
        OctahedronGeometry: Geometry,
        TorusGeometry: Geometry,
        RingGeometry: Geometry,
        PlaneGeometry: Geometry,
        MeshStandardMaterial: Material,
        MeshBasicMaterial: Material
    };
}

function createMockDom() {
    const byId = new Map();
    class El {
        constructor(tag = 'DIV') {
            this.tagName = tag.toUpperCase();
            this.id = '';
            this.className = '';
            this.hidden = false;
            this.style = {};
            this.attrs = {};
            this.children = [];
            this.parentNode = null;
            this.clientWidth = 390;
            this.clientHeight = 844;
            this._innerHTML = '';
            this.textContent = '';
            this.listeners = new Map();
        }
        setAttribute(k, v) {
            this.attrs[k] = String(v);
            if (k === 'id') { this.id = String(v); byId.set(this.id, this); }
            if (k === 'class') this.className = String(v);
            if (k === 'hidden') this.hidden = true;
        }
        getAttribute(k) { return this.attrs[k] !== undefined ? this.attrs[k] : null; }
        hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); }
        appendChild(c) { c.parentNode = this; this.children.push(c); if (c.id) byId.set(c.id, c); return c; }
        removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parentNode = null; return c; }
        addEventListener(t, fn) { if (!this.listeners.has(t)) this.listeners.set(t, []); this.listeners.get(t).push(fn); }
        removeEventListener(t, fn) { if (this.listeners.has(t)) this.listeners.set(t, this.listeners.get(t).filter((x) => x !== fn)); }
        set innerHTML(html) {
            this._innerHTML = String(html || '');
            this.children = [];
            const stack = [this];
            const re = /<(\/?)([a-zA-Z0-9-]+)([^>]*)>/g;
            let m;
            while ((m = re.exec(this._innerHTML)) !== null) {
                const close = m[1] === '/';
                const tag = m[2].toLowerCase();
                const rest = m[3] || '';
                const selfClose = rest.trim().endsWith('/') || ['input', 'img', 'br', 'hr'].includes(tag);
                if (close) { if (stack.length > 1) stack.pop(); }
                else {
                    const node = new El(tag);
                    const attrRe = /([a-zA-Z0-9_-]+)(?:="([^"]*)")?/g;
                    let am;
                    while ((am = attrRe.exec(rest)) !== null) node.setAttribute(am[1], am[2] !== undefined ? am[2] : '');
                    stack[stack.length - 1].appendChild(node);
                    if (!selfClose) stack.push(node);
                }
            }
        }
        get innerHTML() { return this._innerHTML; }
        matches(sel) {
            const attrEq = sel.match(/^\[([^=\]]+)="([^"]*)"\]$/);
            if (attrEq) return this.getAttribute(attrEq[1]) === attrEq[2];
            const attrHas = sel.match(/^\[([^=\]]+)\]$/);
            if (attrHas) return this.hasAttribute(attrHas[1]);
            return false;
        }
        querySelector(sel) {
            for (const c of this.children) {
                if (c && typeof c.matches === 'function' && c.matches(sel)) return c;
                const d = (c && typeof c.querySelector === 'function') ? c.querySelector(sel) : null;
                if (d) return d;
            }
            return null;
        }
        getBoundingClientRect() { return { left: 0, top: 0, width: 120, height: 120 }; }
    }
    const body = new El('body');
    return {
        doc: {
            body,
            createElement: (t) => new El(t),
            getElementById: (id) => byId.get(id) || null,
            addEventListener() {},
            removeEventListener() {}
        }
    };
}

test('v221 — 3. 3D Node VM runtime for Coastal Pickleball (Solo + Kitchen rule + Avatar + Ping badge) & Volley Live Crew + v221 SW/FAQ/CSS hygiene', () => {
    const sfPath = path.join(repoRoot, 'public', 'js', 'koinonia-sports-fest.js');
    let src = fs.readFileSync(sfPath, 'utf8')
        .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
        .replace(/^\s*export\s+default\s+[\s\S]*?;?\s*$/gm, '')
        .replace(/^\s*export\s+\{[^}]*\};?\s*$/gm, '')
        .replace(/\bexport\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/g, '');

    const THREE = createMockThree();
    const { doc } = createMockDom();
    const win = {
        THREE,
        KoinoniaAvatar,
        devicePixelRatio: 2,
        innerWidth: 390,
        innerHeight: 844,
        location: { protocol: 'https:', host: 'fogmin.site', assign() {} },
        addEventListener() {},
        removeEventListener() {}
    };
    const sandbox = {
        window: win,
        document: doc,
        DEFAULT_THREE: THREE,
        THREE,
        KoinoniaAvatar,
        buildScenicHorizonBackdrop: () => ({ update() {}, dispose() {} }),
        triggerControlFeedback: () => {},
        updateJoystickVisuals: () => ({ nx: 0, ny: 0 }),
        performance: { now: () => Date.now() },
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: () => {},
        setTimeout, clearTimeout, setInterval, clearInterval,
        fetch: async () => ({ ok: true, json: async () => ({ ok: true, entries: [] }) }),
        navigator: {},
        Math, Date, Number, String, Boolean, Array, Object, Map, Set, JSON, console, encodeURIComponent
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(`${src}\nglobalThis.__KSF__ = KoinoniaSportsFest;`, sandbox, { filename: 'koinonia-sports-fest.js' });
    const KSF = sandbox.__KSF__;

    const customAvatar = { robeColor: 'ocean-teal', hairStyle: 'spiky', hairColor: 'warm-black', skinTone: 'tone-4', accessory: 'guitar' };

    // 3A. Mount Coastal Pickleball with showPingBadge: true & custom avatar carry-over
    KSF.open({ THREE, sportSlug: 'pickleball', avatarConfig: customAvatar, displayName: 'Sof', showPingBadge: true, muted: true });
    const pbOverlay = doc.getElementById('koinoniaSportsFestOverlay');
    assert.ok(pbOverlay && pbOverlay.parentNode === doc.body, 'Pickleball overlay must mount under document.body');
    assert.equal(pbOverlay.innerHTML.includes('undefined'), false, 'Pickleball HUD must contain zero undefined');

    const pingChip = pbOverlay.querySelector('[data-ksf-ping-chip="1"]');
    assert.ok(pingChip, 'Tester showPingBadge=true must render ping chip');
    KSF.updatePingMs(54);
    assert.equal(pingChip.hidden, false);
    assert.equal(pingChip.textContent, '54 ms');
    assert.ok(pingChip.className.includes('ksf-ping-chip--good'));
    KSF.updatePingMs(142);
    assert.ok(pingChip.className.includes('ksf-ping-chip--warn'));
    KSF.updatePingMs(230);
    assert.ok(pingChip.className.includes('ksf-ping-chip--bad'));

    // Verify custom avatar carry-over & 60-frame stability
    const pbEng = KSF.engine;
    assert.equal(pbEng.getPlayerAvatarConfig().robeColor, 'ocean-teal');
    assert.equal(pbEng.getPlayerAvatarConfig().accessory, 'guitar');
    for (let i = 0; i < 60; i += 1) {
        pbEng.step(0.016);
        assert.ok(Number.isFinite(pbEng.state.pb.ballX) && Number.isFinite(pbEng.state.pb.ballY) && Number.isFinite(pbEng.state.pb.ballZ));
    }

    // Verify Kitchen Fault rule: standing inside Kitchen & swinging BEFORE bounce triggers Kitchen Fault!
    pbEng.state.pb.playerX = 0;
    pbEng.state.pb.playerZ = 1.4; // inside Kitchen (<= 2.15)
    pbEng.state.pb.direction = 'to_player';
    pbEng.state.pb.targetX = 0;
    pbEng.state.pb.targetZ = 1.4;
    pbEng.state.pb.flightT = 0.55; // before bounceT (0.72)
    pbEng.queueAction('drive');
    pbEng.step(0.016);
    assert.equal(pbEng.state.pb.kitchenFaults, 1, 'Volleying before bounce inside Kitchen must trigger Kitchen Fault');
    assert.ok(pbEng.state.feedbackBanner.includes('Kitchen Fault'));

    // Verify Clean Kitchen Dink: standing inside Kitchen & swinging AFTER bounce succeeds with zero fault!
    pbEng.state.pb.playerX = 0;
    pbEng.state.pb.playerZ = 1.5;
    pbEng.state.pb.direction = 'to_player';
    pbEng.state.pb.targetX = 0;
    pbEng.state.pb.targetZ = 1.5;
    pbEng.state.pb.flightT = 0.85; // after bounceT (0.72)
    pbEng.queueAction('drive');
    pbEng.step(0.016);
    assert.equal(pbEng.state.pb.kitchenFaults, 1, 'Bounced Kitchen dink must NOT trigger Kitchen Fault');
    assert.ok(pbEng.state.pb.rallies >= 1);

    KSF.close();
    assert.equal(pbEng.state.disposed, true, 'Pickleball close() must cleanly dispose engine');

    // 3B. Mount Beach Volley Rally (Solo default + Live 2v2/3v3 UI hook + 60 frames + dispose)
    KSF.open({ THREE, sportSlug: 'volley-rally', avatarConfig: customAvatar, showPingBadge: false, muted: true });
    const vrOverlay = doc.getElementById('koinoniaSportsFestOverlay');
    assert.ok(vrOverlay.querySelector('[data-ksf-open-mp="1"]'), 'Volley Rally must expose Live Crew lobby button');
    assert.ok(vrOverlay.querySelector('[data-ksf-touch-indicator="1"]'), 'Volley Rally must include 3-touch teamwork indicator');
    assert.equal(vrOverlay.querySelector('[data-ksf-ping-chip="1"]'), null, 'showPingBadge=false must NOT render ping chip for regular players');

    const vrEng = KSF.engine;
    for (let i = 0; i < 60; i += 1) {
        vrEng.step(0.016);
        assert.ok(Number.isFinite(vrEng.state.vr.ballX) && Number.isFinite(vrEng.state.vr.ballY));
    }
    KSF.close();
    assert.equal(vrEng.state.disposed, true);

    // 3C. v221 SW precache, FAQ parity, zero stale ?v=220, Leader Roster real-name rendering & v189 CSS guardrail
    const sw = fs.readFileSync(path.join(repoRoot, 'public', 'sw.js'), 'utf8');
    assert.match(sw, /const CACHE_NAME = 'fog-portal-v222';/);
    assert.equal(sw.includes('?v=220'), false, 'Zero stale ?v=220 in sw.js');
    assert.equal(FAQ_ASSET_VERSION, '222');

    const eh3d = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    assert.equal(eh3d.includes('?v=220'), false, 'Zero stale ?v=220 in ember-haven-3d.js');
    assert.ok(eh3d.includes("slug: 'pickleball'"), 'Sports Fest Hub catalog must include Coastal Pickleball');
    assert.ok(eh3d.includes('showPingBadge: Boolean(this.canSubmitTesterNote() || this.canViewOnlineRoster())'));
    assert.ok(eh3d.includes("pl.actorType === 'member' && pl.portalName"), 'Leader roster modal must always display full real Portal name for logged-in members');

    const css = fs.readFileSync(path.join(repoRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    const landIdx = css.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0);
    assert.equal(css.slice(landIdx).includes('margin-left: auto'), false, 'v189 CSS guardrail preserved');
});
