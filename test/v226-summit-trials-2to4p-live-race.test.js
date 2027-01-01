'use strict';

/**
 * FOG Portal v226 — Summit Trials 2–4P Live Race WebSocket Engine (/ws/koinonia/summit),
 * Pre-Game Race Lobby, Smooth 3D Opponent Sync, Mini-Map Racer Dots, Finish Podium,
 * Leader Online Roster Merge & fog-portal-v247 Parity
 * test/v226-summit-trials-2to4p-live-race.test.js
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
const { resolveKoinoniaActor } = require(path.join(repoRoot, 'lib', 'koinonia-guest'));
const {
    loadFeatureFlagsFromDb,
    loadKoinoniaAccessModeFromDb,
    loadUserAccessScopesFromDb,
    hasFeaturePreviewPermission,
    canAccessFeature,
    canEnterKoinonia,
    invalidateKoinoniaAccessModeCache,
    invalidateUserAccessCache,
    invalidateFeatureFlagsCache
} = require(path.join(repoRoot, 'lib', 'koinonia-features'));
const {
    createKoinoniaSummitWsServer,
    SUMMIT_WS_PATH,
    DEFAULT_COUNTDOWN_MS,
    SUMMIT_WS_PRESET_CHEERS
} = require(path.join(repoRoot, 'lib', 'koinonia-summit-ws'));
const { mountKoinoniaRoutes } = require(path.join(repoRoot, 'routes', 'koinonia'));
const { mountKoinoniaPublicRoutes } = require(path.join(repoRoot, 'routes', 'koinonia-public'));
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require(path.join(repoRoot, 'lib', 'help-faq'));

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
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v226-'));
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

        ws.nextMessage = (pred = () => true, timeoutMs = 6000) => {
            const idx = queue.findIndex(pred);
            if (idx >= 0) return Promise.resolve(queue.splice(idx, 1)[0]);
            return new Promise((res, rej) => {
                const timer = setTimeout(() => {
                    const pos = waiters.findIndex((w) => w.timer === timer);
                    if (pos >= 0) waiters.splice(pos, 1);
                    rej(new Error('Timed out waiting for Summit WS message'));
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

async function startV226TestServer(db, memberByToken = new Map(), wsOpts = {}) {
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
        getManilaTime: () => '2026-12-30 17:45:00'
    });
    mountKoinoniaPublicRoutes(app, {
        db,
        requireAuth,
        loadOptionalAuthorizationContext,
        getLiveMemberPresenceEntries: koinoniaHandle.getLiveMemberPresenceEntries
    });

    const httpServer = http.createServer(app);
    const summitWs = createKoinoniaSummitWsServer({
        httpServer,
        db,
        resolveKoinoniaActor,
        loadOptionalAuthorizationContext,
        loadFeatureFlagsFromDb,
        loadKoinoniaAccessModeFromDb,
        loadUserAccessScopesFromDb,
        hasFeaturePreviewPermission,
        canAccessFeature,
        canEnterKoinonia,
        ...wsOpts
    });
    app.locals.koinoniaSummitWs = summitWs;

    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const port = httpServer.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;
    const wsUrl = `ws://127.0.0.1:${port}${SUMMIT_WS_PATH}`;

    return {
        app,
        httpServer,
        summitWs,
        baseUrl,
        wsUrl,
        async close() {
            await summitWs.close();
            await new Promise((resolve) => httpServer.close(resolve));
        }
    };
}

// ============================================================================
// 1. REAL WEBSOCKET (ws) SUMMIT TRIALS 2–4P LIVE RACE INTEGRATION TEST
// ============================================================================
test('v226 — 1. Real WebSocket (ws) Summit Race: 401/403 gates, 2–4P host/join across courses, 3-2-1-GO countdown, racer_pos, checkpoint_hit, anti-spoof racer_finished podium, disconnect anti-softlock, rematch, ping/pong & FREE_TEXT_FORBIDDEN', async () => {
    assert.equal(DEFAULT_COUNTDOWN_MS, 3000);
    assert.equal(SUMMIT_WS_PRESET_CHEERS.length, 9);

    const { db, tmpDir } = await createBaseTestDb();
    const yRegular = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Mateo Cruz', 'mateo@example.test', 'QR-MAT', 'fog_member')`);
    const yP1 = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Sofia Reyes', 'sofia@example.test', 'QR-SOF', 'fog_member')`);
    const yP2 = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Joshua Lim', 'josh@example.test', 'QR-JSH', 'fog_member')`);
    const yP3 = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Hannah Tan', 'hannah@example.test', 'QR-HAN', 'fog_member')`);

    for (const [id, alias] of [[yP1.lastID, 'Sof'], [yP2.lastID, 'Josh'], [yP3.lastID, 'Han']]) {
        await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, ?, '2026-12-30')`, [id, alias]);
        await runSql(db, `INSERT INTO koinonia_user_access (youth_id, scopes_json, updated_at) VALUES (?, ?, '2026-12-30')`, [id, JSON.stringify({ test_sports_builders: true, can_submit_feedback: true })]);
    }
    await runSql(db, `UPDATE koinonia_screentime_settings SET koinonia_access_mode = 'testers_only' WHERE id = 1`);
    invalidateKoinoniaAccessModeCache(db);
    invalidateUserAccessCache(db);
    invalidateFeatureFlagsCache(db);

    const memberByToken = new Map([
        ['tok-reg', { userId: 100, youthId: yRegular.lastID, username: 'mateo', role: 'member', permissions: [], member: { id: yRegular.lastID, name: 'Mateo Cruz' } }],
        ['tok-p1', { userId: 101, youthId: yP1.lastID, username: 'sofia', role: 'member', permissions: [], member: { id: yP1.lastID, name: 'Sofia Reyes' } }],
        ['tok-p2', { userId: 102, youthId: yP2.lastID, username: 'josh', role: 'member', permissions: [], member: { id: yP2.lastID, name: 'Joshua Lim' } }],
        ['tok-p3', { userId: 103, youthId: yP3.lastID, username: 'hannah', role: 'member', permissions: [], member: { id: yP3.lastID, name: 'Hannah Tan' } }]
    ]);

    const srv = await startV226TestServer(db, memberByToken);
    let ws1 = null;
    let ws2 = null;
    let ws3 = null;

    try {
        // 1A. Auth 401 & TorchLabs Closed Beta 403 rejection
        await assert.rejects(
            () => connectWs(srv.wsUrl),
            (err) => err && err.statusCode === 401,
            'Unauthenticated Summit WS upgrade must return HTTP 401'
        );
        await assert.rejects(
            () => connectWs(srv.wsUrl, 'fog_member_sid=tok-reg'),
            (err) => err && err.statusCode === 403,
            'Regular member must be rejected with HTTP 403 during TorchLabs Closed Beta'
        );

        // 1B. Connect 3 authorized testers & verify ZERO PII on welcome
        ws1 = await connectWs(srv.wsUrl, 'fog_member_sid=tok-p1');
        const w1 = await ws1.nextMessage((m) => m.type === 'welcome');
        assert.equal(w1.displayName, 'Sof');
        assert.equal(JSON.stringify(w1).includes('Reyes'), false);
        assert.equal(JSON.stringify(w1).includes('youthId'), false);

        ws2 = await connectWs(srv.wsUrl, 'fog_member_sid=tok-p2');
        await ws2.nextMessage((m) => m.type === 'welcome');

        ws3 = await connectWs(srv.wsUrl, 'fog_member_sid=tok-p3');
        await ws3.nextMessage((m) => m.type === 'welcome');

        // 1C. Live RTT ping -> pong
        const pingTs = Date.now() - 15;
        ws1.send(JSON.stringify({ type: 'ping', clientTs: pingTs }));
        const pong = await ws1.nextMessage((m) => m.type === 'pong');
        assert.equal(pong.clientTs, pingTs);
        assert.ok(Number.isFinite(pong.serverTs) && pong.serverTs >= pingTs);

        // 1D. Host 3-player race on harbor-crane-gauntlet (Silver), join by code & quick_match
        ws1.send(JSON.stringify({ type: 'create_room', courseSlug: 'harbor-crane-gauntlet', tier: 'silver' }));
        const j1 = await ws1.nextMessage((m) => m.type === 'room_joined');
        assert.match(j1.code, /^[A-Z]{4}$/);
        assert.equal(j1.selfColor, 'gold');
        assert.equal(j1.room.courseSlug, 'harbor-crane-gauntlet');
        assert.equal(j1.room.tier, 'silver');
        assert.equal(srv.summitWs.getActiveRoomCount(), 1);

        ws2.send(JSON.stringify({ type: 'join_room', code: j1.code }));
        const j2 = await ws2.nextMessage((m) => m.type === 'room_joined');
        assert.equal(j2.selfColor, 'coral');

        ws3.send(JSON.stringify({ type: 'quick_match', courseSlug: 'harbor-crane-gauntlet', tier: 'silver' }));
        const j3 = await ws3.nextMessage((m) => m.type === 'room_joined');
        assert.equal(j3.code, j1.code, 'quick_match must pair into open matching room');
        assert.equal(j3.selfColor, 'cyan');
        assert.equal(j3.room.playerCount, 3);

        ws2.send(JSON.stringify({ type: 'set_ready', ready: true }));
        const stReady = await ws1.nextMessage((m) => m.type === 'room_state' && m.room.players.filter((p) => p.ready).length >= 2);
        assert.ok(stReady.room.players.find((p) => p.displayName === 'Josh' && p.ready === true));

        // 1E. Synchronized 3-2-1-GO server countdown -> race_go
        ws1.send(JSON.stringify({ type: 'start_race' }));
        const cd1 = await ws1.nextMessage((m) => m.type === 'race_countdown');
        const cd2 = await ws2.nextMessage((m) => m.type === 'race_countdown');
        assert.equal(cd1.countdownMs, 3000);
        assert.equal(cd2.countdownMs, 3000);
        assert.ok(cd1.startAtServerTs >= cd1.serverTs + 2900);

        const go1 = await ws1.nextMessage((m) => m.type === 'race_go', 5000);
        const go2 = await ws2.nextMessage((m) => m.type === 'race_go', 5000);
        assert.equal(go1.room.status, 'racing');
        assert.equal(go2.room.status, 'racing');

        // 1F. racer_pos broadcast + checkpoint_hit standings sort
        ws1.send(JSON.stringify({ type: 'racer_pos', x: 12.25, y: 0.52, z: -18.4, yaw: 2.9, pose: 'sailing', checkpointIndex: 1, progress: 0.35 }));
        const pos2 = await ws2.nextMessage((m) => m.type === 'racer_pos' && m.displayName === 'Sof');
        assert.equal(pos2.x, 12.25);
        assert.equal(pos2.color, 'gold');
        assert.equal(JSON.stringify(pos2).includes('youthId'), false);

        ws2.send(JSON.stringify({ type: 'checkpoint_hit', checkpointIndex: 3, progress: 0.72 }));
        const cpStand = await ws1.nextMessage((m) => m.type === 'standings_update' && m.standings[0].displayName === 'Josh');
        assert.equal(cpStand.standings[0].checkpointIndex, 3);
        assert.equal(cpStand.standings[0].rank, 1);

        // 1G. Anti-spoof finish bounds + server-enforced zeroFall + Disconnect Anti-Softlock!
        ws1.send(JSON.stringify({ type: 'racer_finished', elapsedMs: 1200, falls: 0, zeroFall: true }));
        const spoofErr = await ws1.nextMessage((m) => m.type === 'error');
        assert.equal(spoofErr.code, 'INVALID_FINISH_TIME', 'Must reject impossibly fast spoofed finish time');

        // Josh finishes 1st with 0 falls (34.2s), Sof finishes 2nd with 2 falls (trying to spoof zeroFall: true -> server enforces false!)
        ws2.send(JSON.stringify({ type: 'racer_finished', elapsedMs: 34200, falls: 0, zeroFall: true }));
        const finJosh = await ws1.nextMessage((m) => m.type === 'racer_finished' && m.displayName === 'Josh');
        assert.equal(finJosh.finishMs, 34200);
        assert.equal(finJosh.zeroFall, true);

        ws1.send(JSON.stringify({ type: 'racer_finished', elapsedMs: 38900, falls: 2, zeroFall: true }));
        const finSof = await ws2.nextMessage((m) => m.type === 'racer_finished' && m.displayName === 'Sof');
        assert.equal(finSof.finishMs, 38900);
        assert.equal(finSof.falls, 2);
        assert.equal(finSof.zeroFall, false, 'Server must enforce zeroFall === (falls === 0)');

        // Han (3rd racer) disconnects mid-race -> server immediately finalizes race & emits podium (anti-softlock!)
        ws3.close();
        const podiumMsg = await ws1.nextMessage((m) => m.type === 'race_finished');
        assert.equal(podiumMsg.reason, 'disconnect_recalc');
        assert.equal(podiumMsg.podium.length, 2);
        assert.equal(podiumMsg.podium[0].displayName, 'Josh');
        assert.equal(podiumMsg.podium[0].rank, 1);
        assert.equal(podiumMsg.podium[0].zeroFall, true);
        assert.equal(podiumMsg.podium[1].displayName, 'Sof');
        assert.equal(podiumMsg.podium[1].rank, 2);
        assert.equal(podiumMsg.podium[1].zeroFall, false);

        // 1H. Youth Safety: whitelisted preset_cheer passes, custom cheer & disallowed free-text rejected
        ws1.send(JSON.stringify({ type: 'preset_cheer', cheer: 'Photo finish!' }));
        const okCheer = await ws2.nextMessage((m) => m.type === 'preset_cheer');
        assert.equal(okCheer.cheer, 'Photo finish!');

        ws1.send(JSON.stringify({ type: 'preset_cheer', cheer: 'Call my phone number' }));
        const freeErr1 = await ws1.nextMessage((m) => m.type === 'error');
        assert.equal(freeErr1.code, 'FREE_TEXT_FORBIDDEN');

        ws1.send(JSON.stringify({ type: 'racer_pos', x: 0, y: 1, z: 0, message: 'hidden chat' }));
        const freeErr2 = await ws1.nextMessage((m) => m.type === 'error');
        assert.equal(freeErr2.code, 'FREE_TEXT_FORBIDDEN');

        // 1I. Rematch re-opens room cleanly for another race
        ws1.send(JSON.stringify({ type: 'rematch' }));
        const rm2 = await ws2.nextMessage((m) => m.type === 'rematch_ready');
        assert.equal(rm2.room.status, 'waiting');
        assert.equal(rm2.room.players.every((p) => p.finished === false && p.checkpointIndex === 0), true);

        // 1J. Leave room cleans up empty room
        ws1.send(JSON.stringify({ type: 'leave_room' }));
        await ws1.nextMessage((m) => m.type === 'room_left');
        ws2.send(JSON.stringify({ type: 'leave_room' }));
        await ws2.nextMessage((m) => m.type === 'room_left');
        assert.equal(srv.summitWs.getActiveRoomCount(), 0);
    } finally {
        for (const sock of [ws1, ws2, ws3]) {
            if (sock) sock.terminate();
        }
        await srv.close();
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// ============================================================================
// 2. LEADER ONLINE ROSTER MERGE & EXACT 31 SQLITE TABLES PROOF
// ============================================================================
test('v226 — 2. Leader Online Roster reports active Summit Live Race player (<=8-char IGN + real portalName + Summit Trials location), ZERO public PII & exact 31 koinonia_* SQLite tables', async () => {
    const { db, tmpDir } = await createBaseTestDb();
    const yRacer = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Sofia Reyes', 'sofia@example.test', 'QR-SOF', 'fog_member')`);
    const yLeader = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Pastor Celso Creer', 'leader@example.test', 'QR-LEAD', 'fog_member')`);

    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'SofSpeed', '2026-12-30')`, [yRacer.lastID]);

    const memberByToken = new Map([
        ['tok-sof', { userId: 201, youthId: yRacer.lastID, username: 'sofia', role: 'member', permissions: [], member: { id: yRacer.lastID, name: 'Sofia Reyes' } }],
        ['tok-leader', { userId: 202, youthId: yLeader.lastID, username: 'leader', role: 'admin', permissions: ['view_koinonia_online'], member: { id: yLeader.lastID, name: 'Pastor Celso Creer' } }]
    ]);

    const srv = await startV226TestServer(db, memberByToken);
    let wsSof = null;

    try {
        // Exact 31 koinonia_* SQLite tables before live race
        const tablesBefore = await allSql(db, `SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%'`);
        assert.equal(tablesBefore.length, 31, `Must preserve exact 31 koinonia_* tables (found ${tablesBefore.length})`);

        // Connect Sofia to Starlight Courtyard Live Race
        wsSof = await connectWs(srv.wsUrl, 'fog_member_sid=tok-sof');
        const welcome = await wsSof.nextMessage((m) => m.type === 'welcome');
        assert.ok(welcome.displayName.length <= 8);
        assert.equal(JSON.stringify(welcome).includes('Reyes'), false);
        assert.equal(JSON.stringify(welcome).includes('portalName'), false);

        wsSof.send(JSON.stringify({ type: 'create_room', courseSlug: 'starlight-spire-climb', tier: 'gold' }));
        const joined = await wsSof.nextMessage((m) => m.type === 'room_joined');
        assert.equal(JSON.stringify(joined).includes('Reyes'), false);
        assert.equal(JSON.stringify(joined).includes('youthId'), false);

        // Leader queries RBAC-gated online roster -> sees <=8-char IGN + full real portalName + Summit Trials Live Race location
        const rosterRes = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/moderation/online-roster', {
            headers: { Cookie: 'fog_member_sid=tok-leader' }
        });
        assert.equal(rosterRes.status, 200);
        assert.equal(rosterRes.json.ok, true);
        assert.equal(rosterRes.json.activeSummitRooms, 1);

        const sofRow = rosterRes.json.players.find((p) => p.portalName === 'Sofia Reyes');
        assert.ok(sofRow, 'Leader online roster must include active Summit Live Race player with real portalName');
        assert.equal(sofRow.displayName, 'SofSpeed');
        assert.ok(sofRow.displayName.length <= 8);
        assert.equal(sofRow.location, 'Summit Trials · Starlight Courtyard (Live Race)');

        // Regular member blocked from leader roster
        const nonLeaderRes = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/moderation/online-roster', {
            headers: { Cookie: 'fog_member_sid=tok-sof' }
        });
        assert.equal(nonLeaderRes.status, 403);

        // Still exact 31 koinonia_* SQLite tables after live race activity (ZERO mid-race SQLite writes/tables)
        const tablesAfter = await allSql(db, `SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%'`);
        assert.equal(tablesAfter.length, 31);
    } finally {
        if (wsSof) wsSof.terminate();
        await srv.close();
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// ============================================================================
// 3. NODE VM 3D RUNTIME (OPEN LOBBY PAUSE, OPPONENT SYNC, MINI-MAP, PING,
//    60-FRAME STABILITY, DISPOSE) & v226 RELEASE HYGIENE
// ============================================================================
function createTrackingMockThree() {
    const rendererLog = { disposed: 0, contextLost: 0, renders: 0 };
    class Vector3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        lerp(v, a) {
            this.x += (v.x - this.x) * a;
            this.y += (v.y - this.y) * a;
            this.z += (v.z - this.z) * a;
            return this;
        }
    }
    class Euler {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    }
    class Color {
        constructor(v = 0xffffff) { this.hex = v; }
        setHex(v) { this.hex = v; return this; }
        set(v) { this.hex = v; return this; }
    }
    class Object3D {
        constructor() {
            this.position = new Vector3();
            this.rotation = new Euler();
            this.scale = new Vector3(1, 1, 1);
            this.children = [];
            this.parent = null;
            this.visible = true;
            this.matrix = {};
            this.userData = {};
        }
        add(...objs) { for (const o of objs) if (o) { o.parent = this; this.children.push(o); } return this; }
        remove(o) { this.children = this.children.filter((c) => c !== o); if (o && o.parent === this) o.parent = null; }
        updateMatrix() {}
        lookAt() {}
        traverse(fn) { fn(this); for (const c of this.children) if (c && typeof c.traverse === 'function') c.traverse(fn); }
    }
    class Scene extends Object3D { constructor() { super(); this.background = null; this.fog = null; } }
    class Group extends Object3D {}
    class BufferAttribute {
        constructor(arr, itemSize) { this.array = arr; this.itemSize = itemSize || 3; this.count = arr ? Math.floor(arr.length / (itemSize || 3)) : 0; }
        getX() { return 0; }
        getY() { return 0; }
        setZ() {}
    }
    class Geometry {
        constructor() { this.attributes = { position: new BufferAttribute(new Float32Array(27), 3) }; this.userData = {}; this.disposed = false; }
        setAttribute(k, v) { this.attributes[k] = v; return this; }
        getAttribute(k) { return this.attributes[k]; }
        computeVertexNormals() {}
        dispose() { this.disposed = true; }
    }
    class Material {
        constructor(opts = {}) { Object.assign(this, opts); this.color = new Color(opts.color || 0xffffff); this.emissive = new Color(opts.emissive || 0x000000); this.disposed = false; }
        dispose() { this.disposed = true; }
    }
    class CanvasTexture {
        constructor(canvas) { this.canvas = canvas; this.repeat = { x: 1, y: 1, set() {} }; this.offset = { x: 0, y: 0, set() {} }; this.disposed = false; }
        dispose() { this.disposed = true; }
    }
    class Mesh extends Object3D { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
    class InstancedMesh extends Mesh {
        constructor(g, m, c) { super(g, m); this.count = c; this.isInstancedMesh = true; this.instanceMatrix = { needsUpdate: false }; }
        setMatrixAt() {}
    }
    class PerspectiveCamera extends Object3D {
        constructor(fov, aspect, near, far) { super(); this.fov = fov; this.aspect = aspect; this.near = near; this.far = far; }
        updateProjectionMatrix() {}
    }
    class FogExp2 { constructor(c, d) { this.color = c; this.density = d; } }
    class WebGLRenderer {
        constructor() { this.domElement = { tagName: 'CANVAS', style: {} }; this.shadowMap = { enabled: false, type: null }; }
        setPixelRatio() {}
        setSize() {}
        render() { rendererLog.renders += 1; }
        dispose() { rendererLog.disposed += 1; }
        forceContextLoss() { rendererLog.contextLost += 1; }
    }
    return {
        THREE: {
            Vector3, Euler, Color, Object3D, Scene, Group, Mesh, InstancedMesh,
            PerspectiveCamera, FogExp2, CanvasTexture, WebGLRenderer, BufferAttribute,
            Float32BufferAttribute: BufferAttribute,
            BufferGeometry: Geometry, BoxGeometry: Geometry, CylinderGeometry: Geometry,
            SphereGeometry: Geometry, ConeGeometry: Geometry, TorusGeometry: Geometry,
            RingGeometry: Geometry, CircleGeometry: Geometry, PlaneGeometry: Geometry,
            OctahedronGeometry: Geometry, DodecahedronGeometry: Geometry,
            MeshStandardMaterial: Material, MeshBasicMaterial: Material,
            HemisphereLight: Object3D, DirectionalLight: Object3D, PointLight: Object3D,
            BackSide: 1, DoubleSide: 2, RepeatWrapping: 1000, PCFSoftShadowMap: 2, SRGBColorSpace: 'srgb'
        },
        rendererLog
    };
}

function createMockDomWithCanvasLog() {
    const miniMapDraws = { arcs: [], fillRects: 0 };
    const byId = new Map();
    const makeCtx = () => {
        let pendingArc = false;
        return {
            fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
            fillRect() { miniMapDraws.fillRects += 1; },
            strokeRect() {},
            clearRect() {},
            fillText() {},
            beginPath() { pendingArc = false; },
            closePath() {},
            moveTo() {},
            lineTo() {},
            arc(x, y, r) { pendingArc = true; miniMapDraws.arcs.push({ x, y, r, fillStyle: this.fillStyle }); },
            ellipse() {},
            fill() {
                if (pendingArc && miniMapDraws.arcs.length > 0) {
                    miniMapDraws.arcs[miniMapDraws.arcs.length - 1].fillStyle = this.fillStyle;
                }
            },
            stroke() {},
            save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
            createLinearGradient() { return { addColorStop() {} }; },
            createRadialGradient() { return { addColorStop() {} }; }
        };
    };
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
            this.width = 144;
            this.height = 144;
            this._innerHTML = '';
            this.textContent = '';
            this.listeners = new Map();
            this.classList = {
                add: (c) => { if (!this.className.includes(c)) this.className = (this.className + ' ' + c).trim(); },
                remove: (c) => { this.className = this.className.split(/\s+/).filter((x) => x !== c).join(' '); },
                toggle: (c, f) => { if (f) this.classList.add(c); else this.classList.remove(c); },
                contains: (c) => this.className.split(/\s+/).includes(c)
            };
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
        getContext(k) { return (this.tagName === 'CANVAS' && k === '2d') ? makeCtx() : null; }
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
    }
    const body = new El('body');
    return {
        miniMapDraws,
        doc: {
            body,
            hidden: false,
            activeElement: null,
            createElement: (t) => new El(t),
            getElementById: (id) => byId.get(id) || null
        }
    };
}

test('v226 — 3. Node VM 3D Runtime (openLobbyFirst pause, opponent avatar sync + mini-map dots + showPingBadge + 60-frame zero-NaN + dispose) & Release Hygiene', () => {
    // 3A. CRITICAL GUARDRAIL: exact 3 top-level ESM imports in koinonia-obby-core.js
    const obbySrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-obby-core.js'), 'utf8');
    const obbyImports = obbySrc.match(/^\s*import\s+.+from\s+['"][^'"]+['"];?/gm) || [];
    assert.equal(obbyImports.length, 3, `koinonia-obby-core.js MUST preserve exact 3 top-level static ESM imports (found ${obbyImports.length})`);

    // 3B. Load Obby + Summit in Node VM
    const mock = createTrackingMockThree();
    const { doc, miniMapDraws } = createMockDomWithCanvasLog();
    const obbyClean = obbySrc
        .replace(/import \* as THREE from '[^']+';/, 'const THREE = globalThis.__MOCK_THREE__;')
        .replace(/import \{ KoinoniaMobileControls \} from '[^']+';/, 'const KoinoniaMobileControls = null;')
        .replace(/import \{[^}]+\} from '\.\/koinonia-main-map-rig\.js[^']*';/g, '')
        .replace(/export function /g, 'function ')
        .replace(/export const /g, 'const ');
    const summitClean = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-summit-trials.js'), 'utf8')
        .replace(/import \{ KoinoniaObbyEngine, formatSpeedrunMs \} from '[^']+';/, '')
        .replace(/import \{[^}]+\} from '\.\/koinonia-main-map-rig\.js[^']*';/g, '')
        .replace(/export const /g, 'const ')
        .replace(/export function /g, 'function ');

    const win = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 2,
        addEventListener() {},
        removeEventListener() {},
        requestAnimationFrame() { return 1; },
        cancelAnimationFrame() {},
        localStorage: { getItem: () => null, setItem: () => {} }
    };
    const sandbox = {
        __MOCK_THREE__: mock.THREE,
        window: win,
        document: doc,
        performance: { now: () => 1000 },
        localStorage: win.localStorage,
        Math, Number, String, Boolean, Array, Object, Set, Map, Date, Float32Array, Uint16Array,
        setTimeout: () => 0,
        clearTimeout: () => {},
        setInterval: () => 0,
        clearInterval: () => {},
        URLSearchParams,
        console
    };
    sandbox.globalThis = sandbox;
    win.window = win;

    vm.runInNewContext(
        `${obbyClean}\n${summitClean}\nglobalThis.__VM__ = { KoinoniaObbyEngine, buildSummitObbyCourseDef };`,
        sandbox,
        { filename: 'v226-summit-vm.js' }
    );
    const { KoinoniaObbyEngine, buildSummitObbyCourseDef } = sandbox.__VM__;

    // Mount Course #1 (sky-ridge-run) with openLobbyFirst: true & showPingBadge: true
    const def = buildSummitObbyCourseDef('sky-ridge-run', 'casual');
    assert.equal(KoinoniaObbyEngine.open(def, {
        skipBriefing: true,
        openLobbyFirst: true,
        showPingBadge: true,
        displayName: 'Sof'
    }), true);

    // Must be paused while Pre-Game Mode & Live Race Lobby is open
    assert.equal(KoinoniaObbyEngine.runState.pausedByLobby, true);
    assert.ok(KoinoniaObbyEngine.modalEl.innerHTML.includes('Play Solo Time-Attack'));
    assert.ok(KoinoniaObbyEngine.modalEl.innerHTML.includes('Host Race'));
    assert.ok(KoinoniaObbyEngine.modalEl.innerHTML.includes('Quick Match'));
    assert.ok(KoinoniaObbyEngine.modalEl.innerHTML.includes('Join 4-Letter Code'));
    for (let i = 0; i < 15; i += 1) KoinoniaObbyEngine.stepSimulation(1 / 60);
    assert.equal(KoinoniaObbyEngine.runState.elapsedMs, 0, 'Obby timer must remain paused while pre-game lobby is open');

    // Tester/leader ping chip updates with color-coded thresholds (<100 green, 100-199 amber, >=200 red)
    const pingChip = KoinoniaObbyEngine.hudEl.querySelector('[data-kob-ping-chip="1"]');
    assert.ok(pingChip, 'showPingBadge must render [data-kob-ping-chip="1"] in HUD');
    KoinoniaObbyEngine.updatePingMs(48);
    assert.equal(pingChip.hidden, false);
    assert.equal(pingChip.textContent, '48 ms');
    assert.ok(pingChip.className.includes('kob-ping-chip--good'));
    KoinoniaObbyEngine.updatePingMs(142);
    assert.ok(pingChip.className.includes('kob-ping-chip--warn'));
    KoinoniaObbyEngine.updatePingMs(240);
    assert.ok(pingChip.className.includes('kob-ping-chip--bad'));

    // Simulate live opponent 3D racer sync + smooth lerp + mini-map color-coded dots
    KoinoniaObbyEngine.runState.pausedByLobby = false;
    KoinoniaObbyEngine.raceState.active = true;
    KoinoniaObbyEngine.raceState.status = 'racing';
    const opp1 = KoinoniaObbyEngine.upsertRemoteRacer({
        actorKey: 'peer-josh',
        displayName: 'Josh',
        color: 'coral',
        slot: 1,
        x: 2, y: 0.52, z: -4, yaw: Math.PI
    });
    assert.ok(opp1 && opp1.group && opp1.ringMesh, 'Remote opponent must mount 3D group + glowing color ring');
    assert.equal(KoinoniaObbyEngine.scene.children.includes(opp1.group), true);
    // Advance target & verify smooth lerp (no instant teleport)
    KoinoniaObbyEngine.upsertRemoteRacer({
        actorKey: 'peer-josh',
        displayName: 'Josh',
        color: 'coral',
        x: 10, y: 1.2, z: -14, yaw: 2.5
    });
    const xBeforeLerp = opp1.currentX;
    for (let f = 0; f < 60; f += 1) {
        KoinoniaObbyEngine.stepSimulation(1 / 60);
        assert.equal(Number.isNaN(KoinoniaObbyEngine.world.playerGroup.position.y), false);
        assert.equal(Number.isNaN(opp1.currentX), false);
    }
    assert.ok(opp1.currentX > xBeforeLerp && opp1.currentX <= 10.01, 'Remote opponent must interpolate smoothly toward target');
    assert.equal(KoinoniaObbyEngine.runState.fallsCount, 0, '60-frame stability with zero falls');

    // Mini-map draws color-coded opponent dot (#FB7185 for coral)
    miniMapDraws.arcs.length = 0;
    assert.equal(KoinoniaObbyEngine.toggleMiniMap(true), true);
    assert.ok(
        miniMapDraws.arcs.some((a) => a.fillStyle === '#FB7185'),
        'Mini-map must render color-coded opponent racer dot (#FB7185 coral)'
    );

    // Full .dispose() cleans up remote racers, timers & WebGL context
    KoinoniaObbyEngine.dispose();
    assert.equal(KoinoniaObbyEngine.isOpen(), false);
    assert.equal(KoinoniaObbyEngine.raceState, null);
    assert.equal(mock.rendererLog.disposed, 1);
    assert.equal(mock.rendererLog.contextLost, 1);

    // 3C. Release v226 Parity & Non-Negotiable Guardrails
    const sw = fs.readFileSync(path.join(repoRoot, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(repoRoot, 'public', 'index.html'), 'utf8');
    const playHtml = fs.readFileSync(path.join(repoRoot, 'public', 'play.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(repoRoot, 'public', 'faq', 'index.html'), 'utf8');
    const faqJs = fs.readFileSync(path.join(repoRoot, 'public', 'faq', 'faq.js'), 'utf8');
    const ehCss = fs.readFileSync(path.join(repoRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    const ehJs = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');

    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v247';"), 'SW must use fog-portal-v247');
    assert.equal(sw.includes('?v=225'), false, 'SW must contain zero stale ?v=225 refs');
    assert.equal(indexHtml.includes('?v=225'), false, 'index.html must contain zero stale ?v=225 refs');
    assert.equal(playHtml.includes('?v=225'), false, 'play.html must contain zero stale ?v=225 refs');
    assert.ok(ehJs.includes('openLobbyFirst: true'), 'ember-haven-3d.js must pass openLobbyFirst: true');
    assert.ok(ehJs.includes('showPingBadge: Boolean(this.canSubmitTesterNote() || this.canViewOnlineRoster())'));

    const jsDir = path.join(repoRoot, 'public', 'js');
    for (const f of fs.readdirSync(jsDir).filter((n) => n.endsWith('.js'))) {
        const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
        assert.equal(src.includes('?v=225'), false, `public/js/${f} must not contain stale ?v=225`);
    }

    assert.equal(FAQ_ASSET_VERSION, '247');
    assert.ok(faqJs.includes('?v=247'));
    assert.ok(faqHtml.includes('Synced · v247'));
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must stay byte-synced with renderFaqPageHtml()');

    // v189 CSS guardrail intact
    const landIdx = ehCss.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0, 'Landscape media query must exist in ember-haven-3d.css');
    assert.equal(ehCss.slice(landIdx).includes('margin-left: auto'), false, 'v189 CSS guardrail: zero margin-left: auto after landscape media query');
});
