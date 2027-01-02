'use strict';

/**
 * FOG Portal v224 — Sports Wave 2: 3v3 Crew Showdowns (Penalty Kick & Hoops)
 * & 3D Beach Tennis (Solo / 1v1 / 2v2) + Leader Online Roster + fog-portal-v252 Parity
 * test/v224-sports-wave2-3v3-showdowns-and-beach-tennis.test.js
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
    canEnterKoinonia
} = require(path.join(repoRoot, 'lib', 'koinonia-features'));
const { createKoinoniaSportsWsServer, SPORTS_WS_PATH } = require(path.join(repoRoot, 'lib', 'koinonia-sports-ws'));
const { mountKoinoniaRoutes } = require(path.join(repoRoot, 'routes', 'koinonia'));
const { mountKoinoniaPublicRoutes } = require(path.join(repoRoot, 'routes', 'koinonia-public'));
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require(path.join(repoRoot, 'lib', 'help-faq'));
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
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v224-'));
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

async function startV224TestServer(db, memberByToken = new Map()) {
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
        getManilaTime: () => '2026-12-30 16:55:00'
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
// 1. REAL WEBSOCKET (ws) 3v3 CREW SHOWDOWN & BEACH TENNIS INTEGRATION TEST
// ============================================================================
test('v224 — 1. Real WebSocket (ws) 3v3 Crew Showdown (Penalty Kick & Hoops) + Beach Tennis 2v2: turn_shot anti-spoof, disconnect anti-softlock, shot_arc, ping/pong & FREE_TEXT_FORBIDDEN', async () => {
    const { db, tmpDir } = await createBaseTestDb();
    const y1 = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Sofia Reyes', 'sofia@example.test', 'QR-1', 'fog_member')`);
    const y2 = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Gabriel Santos', 'gab@example.test', 'QR-2', 'fog_member')`);
    const y3 = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Lucas Tan', 'lucas@example.test', 'QR-3', 'fog_member')`);
    const y4 = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Hannah Cruz', 'hannah@example.test', 'QR-4', 'fog_member')`);

    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'Sof', '2026-12-30')`, [y1.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'Gabby', '2026-12-30')`, [y2.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'Luke', '2026-12-30')`, [y3.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'Hana', '2026-12-30')`, [y4.lastID]);

    const memberByToken = new Map([
        ['tok-1', { userId: 301, youthId: y1.lastID, username: 'sofia', role: 'member', permissions: [], member: { id: y1.lastID, name: 'Sofia Reyes' } }],
        ['tok-2', { userId: 302, youthId: y2.lastID, username: 'gab', role: 'member', permissions: [], member: { id: y2.lastID, name: 'Gabriel Santos' } }],
        ['tok-3', { userId: 303, youthId: y3.lastID, username: 'lucas', role: 'member', permissions: [], member: { id: y3.lastID, name: 'Lucas Tan' } }],
        ['tok-4', { userId: 304, youthId: y4.lastID, username: 'hannah', role: 'member', permissions: [], member: { id: y4.lastID, name: 'Hannah Cruz' } }]
    ]);

    const srv = await startV224TestServer(db, memberByToken);
    let ws1 = null;
    let ws2 = null;
    let ws3 = null;
    let ws4 = null;

    try {
        ws1 = await connectWs(srv.wsUrl, 'fog_member_sid=tok-1');
        const w1 = await ws1.nextMessage((m) => m.type === 'welcome');
        ws2 = await connectWs(srv.wsUrl, 'fog_member_sid=tok-2');
        const w2 = await ws2.nextMessage((m) => m.type === 'welcome');
        ws3 = await connectWs(srv.wsUrl, 'fog_member_sid=tok-3');
        const w3 = await ws3.nextMessage((m) => m.type === 'welcome');
        ws4 = await connectWs(srv.wsUrl, 'fog_member_sid=tok-4');
        const w4 = await ws4.nextMessage((m) => m.type === 'welcome');

        // 1A. 3v3 Penalty Kick Crew Showdown (Team Sun: ws1, ws3 vs Team Wave: ws2, ws4)
        ws1.send(JSON.stringify({ type: 'create_room', sportSlug: 'penalty-kick', mode: 'showdown_3v3' }));
        const pkJoin1 = await ws1.nextMessage((m) => m.type === 'room_joined');
        assert.equal(pkJoin1.room.sportSlug, 'penalty-kick');
        assert.equal(pkJoin1.room.mode, 'showdown_3v3');
        assert.equal(pkJoin1.room.maxPlayers, 6);
        assert.equal(pkJoin1.selfTeam, 'sun');

        ws2.send(JSON.stringify({ type: 'join_room', code: pkJoin1.code }));
        const pkJoin2 = await ws2.nextMessage((m) => m.type === 'room_joined');
        assert.equal(pkJoin2.selfTeam, 'wave');

        ws3.send(JSON.stringify({ type: 'join_room', code: pkJoin1.code }));
        const pkJoin3 = await ws3.nextMessage((m) => m.type === 'room_joined');
        assert.equal(pkJoin3.selfTeam, 'sun');

        ws4.send(JSON.stringify({ type: 'join_room', code: pkJoin1.code }));
        const pkJoin4 = await ws4.nextMessage((m) => m.type === 'room_joined');
        assert.equal(pkJoin4.selfTeam, 'wave');

        // Start 3v3 Penalty Showdown -> activeActorKey starts on Team Sun (ws1)
        ws1.send(JSON.stringify({ type: 'start_match' }));
        const sdStart1 = await ws1.nextMessage((m) => m.type === 'showdown_state');
        const sdStart2 = await ws2.nextMessage((m) => m.type === 'showdown_state');
        assert.equal(sdStart1.showdown.activeActorKey, w1.actorKey);
        assert.equal(sdStart2.showdown.activeTeam, 'sun');
        assert.equal(sdStart1.showdown.turnTimeoutMs, 12000);

        // Out-of-turn shot rejected with NOT_YOUR_TURN
        ws2.send(JSON.stringify({ type: 'turn_shot', scored: true, points: 20, quality: 'top_bin', aimX: 2.1, power: 0.9 }));
        const outOfTurnErr = await ws2.nextMessage((m) => m.type === 'error');
        assert.equal(outOfTurnErr.code, 'NOT_YOUR_TURN');

        // Active shooter (ws1) sends spoofed points (999) -> server clamps to max 25, updates teamScores.sun, advances to ws2 (Team Wave)
        ws1.send(JSON.stringify({ type: 'turn_shot', scored: true, points: 999, quality: 'top_bin', aimX: 2.2, power: 0.95 }));
        const tr1 = await ws2.nextMessage((m) => m.type === 'turn_result');
        assert.equal(tr1.scored, true);
        assert.equal(tr1.points, 25, 'Penalty showdown turn_shot points must be anti-spoof clamped to 25');
        assert.equal(tr1.teamScores.sun, 25);
        const sdNext1 = await ws2.nextMessage((m) => m.type === 'showdown_state');
        assert.equal(sdNext1.showdown.activeActorKey, w2.actorKey);
        assert.equal(sdNext1.showdown.activeTeam, 'wave');
        assert.equal(sdNext1.showdown.turnIndex, 1);

        // Sidelined teammate spams whitelisted preset cheer -> allowed; custom text -> FREE_TEXT_FORBIDDEN
        ws3.send(JSON.stringify({ type: 'preset_cheer', cheer: '🔥' }));
        const cheerMsg = await ws1.nextMessage((m) => m.type === 'preset_cheer');
        assert.equal(cheerMsg.cheer, '🔥');
        assert.equal(JSON.stringify(cheerMsg).includes('Reyes'), false, 'WS frames must NEVER leak surnames');

        ws3.send(JSON.stringify({ type: 'preset_cheer', cheer: 'DM me on ig @test' }));
        const freeTextErr = await ws3.nextMessage((m) => m.type === 'error');
        assert.equal(freeTextErr.code, 'FREE_TEXT_FORBIDDEN');

        // Anti-Softlock on Disconnect: active shooter (ws2, Team Wave) disconnects mid-turn!
        // Server must IMMEDIATELY advance turnIndex to next active player (ws3, Team Sun) without freezing!
        ws2.close();
        const sdAfterDc = await ws3.nextMessage((m) => m.type === 'showdown_state' && m.skippedActorKey === w2.actorKey);
        assert.equal(sdAfterDc.status, 'playing', 'Match must stay alive because Team Wave still has ws4');
        assert.equal(sdAfterDc.showdown.activeActorKey, w3.actorKey, 'Turn must immediately advance past disconnected active shooter');

        // ws3 sends a missed shot with spoofed points: 50 -> clamped to 0!
        ws3.send(JSON.stringify({ type: 'turn_shot', scored: false, points: 50, quality: 'save', aimX: 0.4, power: 0.6 }));
        const tr3 = await ws4.nextMessage((m) => m.type === 'turn_result' && m.actorKey === w3.actorKey);
        assert.equal(tr3.scored, false);
        assert.equal(tr3.points, 0, 'Missed turn_shot must strictly award 0 points');
        const sdAfter3 = await ws4.nextMessage((m) => m.type === 'showdown_state' && m.showdown.activeActorKey === w4.actorKey);
        assert.equal(sdAfter3.showdown.activeActorKey, w4.actorKey);

        // If the last remaining Team Wave player (ws4) disconnects, showdown finishes cleanly without softlock!
        ws4.close();
        const sdTeamEmptied = await ws1.nextMessage((m) => m.type === 'showdown_state' && m.status === 'finished');
        assert.equal(sdTeamEmptied.status, 'finished');
        assert.equal(sdTeamEmptied.showdown.winnerTeam, 'sun');

        ws1.send(JSON.stringify({ type: 'leave_room' }));
        await ws1.nextMessage((m) => m.type === 'room_left');
        ws3.send(JSON.stringify({ type: 'leave_room' }));
        await ws3.nextMessage((m) => m.type === 'room_left');

        // 1B. 3v3 Hoops Showdown (hoops-showdown)
        ws1.send(JSON.stringify({ type: 'create_room', sportSlug: 'hoops-showdown', mode: 'showdown_3v3' }));
        const hpJoin1 = await ws1.nextMessage((m) => m.type === 'room_joined');
        assert.equal(hpJoin1.room.sportSlug, 'hoops-showdown');
        assert.equal(hpJoin1.room.mode, 'showdown_3v3');
        assert.equal(hpJoin1.room.maxPlayers, 6);

        ws3.send(JSON.stringify({ type: 'join_room', code: hpJoin1.code }));
        await ws3.nextMessage((m) => m.type === 'room_joined');
        ws1.send(JSON.stringify({ type: 'start_match' }));
        await ws1.nextMessage((m) => m.type === 'showdown_state');

        ws1.send(JSON.stringify({ type: 'turn_shot', scored: true, points: 777, quality: 'swish', aimX: 0.02, power: 0.76 }));
        const hpTr1 = await ws3.nextMessage((m) => m.type === 'turn_result' && m.code === hpJoin1.code);
        assert.equal(hpTr1.points, 20, 'Hoops showdown turn_shot points must be anti-spoof clamped to 20');
        assert.equal(hpTr1.quality, 'swish');

        ws1.send(JSON.stringify({ type: 'leave_room' }));
        await ws1.nextMessage((m) => m.type === 'room_left');
        ws3.send(JSON.stringify({ type: 'leave_room' }));
        await ws3.nextMessage((m) => m.type === 'room_left');

        // 1C. Beach Tennis 2v2 (shot_arc broadcast + ping/pong RTT + FREE_TEXT_FORBIDDEN)
        ws1.send(JSON.stringify({ type: 'create_room', sportSlug: 'beach-tennis', mode: '2v2' }));
        const btJoin1 = await ws1.nextMessage((m) => m.type === 'room_joined');
        assert.equal(btJoin1.room.sportSlug, 'beach-tennis');
        assert.equal(btJoin1.room.mode, '2v2');
        assert.equal(btJoin1.room.maxPlayers, 4);

        ws3.send(JSON.stringify({ type: 'join_room', code: btJoin1.code }));
        await ws3.nextMessage((m) => m.type === 'room_joined');
        ws1.send(JSON.stringify({ type: 'start_match' }));
        await ws3.nextMessage((m) => m.type === 'match_started');

        ws1.send(JSON.stringify({
            type: 'shot_arc',
            shotId: 'bt-ace-01',
            fromX: 1.1,
            fromZ: 4.9,
            targetX: -2.9,
            targetZ: -5.6,
            arcHeight: 3.6,
            durationMs: 920,
            power: 1.15,
            hitQuality: 'sand_ace',
            touchCount: 1
        }));
        const btArc = await ws3.nextMessage((m) => m.type === 'shot_arc' && m.shotId === 'bt-ace-01');
        assert.equal(btArc.hitQuality, 'sand_ace');
        assert.equal(btArc.targetX, -2.9);

        const pingTs = Date.now() - 8;
        ws1.send(JSON.stringify({ type: 'ping', clientTs: pingTs }));
        const pong = await ws1.nextMessage((m) => m.type === 'pong');
        assert.equal(pong.clientTs, pingTs);
        assert.ok(Number.isFinite(pong.serverTs) && pong.serverTs >= pingTs);

        ws1.send(JSON.stringify({ type: 'shot_arc', message: 'free text attack' }));
        const freeTextArcErr = await ws1.nextMessage((m) => m.type === 'error');
        assert.equal(freeTextArcErr.code, 'FREE_TEXT_FORBIDDEN');
    } finally {
        if (ws1) ws1.terminate();
        if (ws2) ws2.terminate();
        if (ws3) ws3.terminate();
        if (ws4) ws4.terminate();
        await srv.close();
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// ============================================================================
// 2. BEACH TENNIS API, LEADER ONLINE ROSTER & EXACT 31 TABLES PROOF
// ============================================================================
test('v224 — 2. Beach Tennis score/leaderboard APIs, Leader Online Roster (3v3 Showdowns & Beach Tennis) + Nickname & portalName, ZERO public PII & exact 31 tables', async () => {
    const { db, tmpDir } = await createBaseTestDb();
    const yBt = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Camille Bautista', 'cam@example.test', 'QR-CAM', 'fog_member')`);
    const yPk = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Rafael Morales', 'raf@example.test', 'QR-RAF', 'fog_member')`);
    const yHp = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Bianca Lim', 'bia@example.test', 'QR-BIA', 'fog_member')`);
    const yLeader = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Pastor Celso Creer', 'leader@example.test', 'QR-LEAD', 'fog_member')`);

    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'Cami', '2026-12-30')`, [yBt.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'Rafa', '2026-12-30')`, [yPk.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'Bia', '2026-12-30')`, [yHp.lastID]);

    const memberByToken = new Map([
        ['tok-bt', { userId: 401, youthId: yBt.lastID, username: 'cam', role: 'member', permissions: [], member: { id: yBt.lastID, name: 'Camille Bautista' } }],
        ['tok-pk', { userId: 402, youthId: yPk.lastID, username: 'raf', role: 'member', permissions: [], member: { id: yPk.lastID, name: 'Rafael Morales' } }],
        ['tok-hp', { userId: 403, youthId: yHp.lastID, username: 'bia', role: 'member', permissions: [], member: { id: yHp.lastID, name: 'Bianca Lim' } }],
        ['tok-leader', { userId: 404, youthId: yLeader.lastID, username: 'leader', role: 'admin', permissions: ['view_koinonia_online'], member: { id: yLeader.lastID, name: 'Pastor Celso Creer' } }]
    ]);

    const srv = await startV224TestServer(db, memberByToken);
    let wsBt = null;
    let wsPk = null;
    let wsHp = null;

    try {
        // 2A. Exact 31 koinonia_* SQLite tables proof (zero new tables!)
        const tables = await allSql(db, `SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%'`);
        assert.equal(tables.length, 31, `Must preserve exact 31 koinonia_* tables (found ${tables.length})`);

        // 2B. Beach Tennis score submission & Top-15 leaderboard (silver 70, gold 120, anti-spoof 400)
        const badScore = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/sports/score', {
            headers: { Cookie: 'fog_member_sid=tok-bt' },
            body: { sportSlug: 'beach-tennis', score: 999 }
        });
        assert.equal(badScore.status, 400);

        const goodScore = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/sports/score', {
            headers: { Cookie: 'fog_member_sid=tok-bt' },
            body: { sportSlug: 'beach-tennis', score: 140 }
        });
        assert.equal(goodScore.status, 200);
        assert.equal(goodScore.json.sportSlug, 'beach-tennis');
        assert.equal(goodScore.json.medal, 'gold');

        const lbRes = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/public/sports/leaderboard?sport=beach-tennis');
        assert.equal(lbRes.status, 200);
        assert.equal(lbRes.json.sportSlug, 'beach-tennis');
        assert.ok(lbRes.json.entries.some((e) => e.displayName === 'Cami' && e.bestScore === 140));
        assert.equal(JSON.stringify(lbRes.json).includes('Bautista'), false, 'Public leaderboard must NEVER leak full surname');

        // 2C. Players join Beach Tennis 2v2, 3v3 Penalty Showdown, and 3v3 Hoops Showdown
        wsBt = await connectWs(srv.wsUrl, 'fog_member_sid=tok-bt');
        await wsBt.nextMessage((m) => m.type === 'welcome');
        wsBt.send(JSON.stringify({ type: 'create_room', sportSlug: 'beach-tennis', mode: '2v2' }));
        await wsBt.nextMessage((m) => m.type === 'room_joined');

        wsPk = await connectWs(srv.wsUrl, 'fog_member_sid=tok-pk');
        await wsPk.nextMessage((m) => m.type === 'welcome');
        wsPk.send(JSON.stringify({ type: 'create_room', sportSlug: 'penalty-kick', mode: 'showdown_3v3' }));
        await wsPk.nextMessage((m) => m.type === 'room_joined');

        wsHp = await connectWs(srv.wsUrl, 'fog_member_sid=tok-hp');
        await wsHp.nextMessage((m) => m.type === 'welcome');
        wsHp.send(JSON.stringify({ type: 'create_room', sportSlug: 'hoops-showdown', mode: 'showdown_3v3' }));
        await wsHp.nextMessage((m) => m.type === 'room_joined');

        // Direct check on getActiveSportsRosterEntries()
        const rawEntries = srv.sportsWs.getActiveSportsRosterEntries();
        assert.ok(rawEntries.some((e) => e.locationLabel === 'Beach Tennis (2v2)'));
        assert.ok(rawEntries.some((e) => e.locationLabel === '3v3 Penalty Showdown'));
        assert.ok(rawEntries.some((e) => e.locationLabel === '3v3 Hoops Showdown'));

        // Leader Online Roster reports all 3 with Nickname + full real portalName
        const rosterRes = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/moderation/online-roster', {
            headers: { Cookie: 'fog_member_sid=tok-leader' }
        });
        assert.equal(rosterRes.status, 200);
        const btEntry = rosterRes.json.players.find((p) => p.portalName === 'Camille Bautista');
        assert.ok(btEntry && btEntry.displayName === 'Cami' && btEntry.location === 'Sports Fest · Beach Tennis (2v2)');
        const pkEntry = rosterRes.json.players.find((p) => p.portalName === 'Rafael Morales');
        assert.ok(pkEntry && pkEntry.displayName === 'Rafa' && pkEntry.location === 'Sports Fest · 3v3 Penalty Showdown');
        const hpEntry = rosterRes.json.players.find((p) => p.portalName === 'Bianca Lim');
        assert.ok(hpEntry && hpEntry.displayName === 'Bia' && hpEntry.location === 'Sports Fest · 3v3 Hoops Showdown');

        // Non-leader denied 403
        const deniedRes = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/moderation/online-roster', {
            headers: { Cookie: 'fog_member_sid=tok-bt' }
        });
        assert.equal(deniedRes.status, 403);
    } finally {
        if (wsBt) wsBt.terminate();
        if (wsPk) wsPk.terminate();
        if (wsHp) wsHp.terminate();
        await srv.close();
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// ============================================================================
// 3. NODE VM 3D RUNTIME (BEACH TENNIS, 3v3 PENALTY & 3v3 HOOPS) + v224 PARITY
// ============================================================================
function stripEsm(src) {
    return src
        .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
        .replace(/^\s*export\s+default\s+[\s\S]*?;?\s*$/gm, '')
        .replace(/^\s*export\s+\{[^}]*\};?\s*$/gm, '')
        .replace(/\bexport\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/g, '');
}

function createMockThree() {
    class Vector3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        setScalar(s) { this.x = s; this.y = s; this.z = s; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        clone() { return new Vector3(this.x, this.y, this.z); }
    }
    class Euler {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    }
    class Color {
        constructor(v = 0xffffff) { this.hex = v; this.r = 1; this.g = 1; this.b = 1; }
        setHex(v) { this.hex = v; return this; }
        copy(c) { if (c) { this.hex = c.hex; } return this; }
        lerp() { return this; }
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
    class Geometry {
        constructor() {
            this.disposed = false;
            this.attributes = { position: { count: 4, getY: () => 1 } };
        }
        setAttribute() {}
        rotateZ() {}
        dispose() { this.disposed = true; }
    }
    class Material {
        constructor(opts = {}) { Object.assign(this, opts); this.color = new Color(opts.color || 0xffffff); this.disposed = false; }
        dispose() { this.disposed = true; }
    }
    class Mesh extends Object3D { constructor(geo, mat) { super(); this.geometry = geo; this.material = mat; } }
    class InstancedMesh extends Mesh {
        constructor(geo, mat, count) {
            super(geo, mat);
            this.count = count;
            this.instanceMatrix = { needsUpdate: false };
            this.instanceColor = { needsUpdate: false };
        }
        setMatrixAt() {}
        setColorAt() {}
    }
    class PerspectiveCamera extends Object3D {
        constructor(fov, aspect, near, far) { super(); this.fov = fov; this.aspect = aspect; this.near = near; this.far = far; }
        updateProjectionMatrix() {}
    }
    class WebGLRenderer {
        constructor() {
            this.domElement = { tagName: 'CANVAS', style: {} };
            this.shadowMap = { enabled: false };
            this.disposed = false;
            this.contextLost = false;
        }
        setPixelRatio() {}
        setSize() {}
        render() {}
        dispose() { this.disposed = true; }
        forceContextLoss() { this.contextLost = true; }
    }
    return {
        DoubleSide: 2,
        BackSide: 1,
        PCFShadowMap: 1,
        ACESFilmicToneMapping: 4,
        SRGBColorSpace: 'srgb',
        Vector3, Euler, Color, Object3D, Scene, Group, Mesh, InstancedMesh, PerspectiveCamera, WebGLRenderer,
        Points: Mesh,
        PointsMaterial: Material,
        BufferGeometry: Geometry,
        BufferAttribute: class { constructor(a, s) { this.array = a; this.itemSize = s; } },
        FogExp2: class {},
        HemisphereLight: Object3D,
        DirectionalLight: Object3D,
        PointLight: Object3D,
        BoxGeometry: Geometry,
        CylinderGeometry: Geometry,
        SphereGeometry: Geometry,
        ConeGeometry: Geometry,
        OctahedronGeometry: Geometry,
        TorusGeometry: Geometry,
        RingGeometry: Geometry,
        CircleGeometry: Geometry,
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
            this.value = '';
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
        closest(sel) {
            let cur = this;
            while (cur) {
                if (typeof cur.matches === 'function' && cur.matches(sel)) return cur;
                cur = cur.parentNode;
            }
            return null;
        }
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
            hidden: false,
            createElement: (t) => new El(t),
            getElementById: (id) => byId.get(id) || null,
            addEventListener() {},
            removeEventListener() {}
        }
    };
}

test('v224 — 3. Node VM 3D Runtime: Beach Tennis (custom avatar + 60 frames + lobby pause + Sand Ace + dispose), Penalty Kick 3v3 & Hoops 3v3 Showdown hooks + fog-portal-v252 parity', () => {
    const sfSrc = stripEsm(fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-sports-fest.js'), 'utf8'));
    const spSrc = stripEsm(fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-sports.js'), 'utf8'));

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
    const ctx = vm.createContext(sandbox);
    vm.runInContext(`${sfSrc}\nglobalThis.__KSF__ = KoinoniaSportsFest;`, ctx, { filename: 'koinonia-sports-fest.js' });
    vm.runInContext(`${spSrc}\nglobalThis.__KS__ = KoinoniaSportsEngine;`, ctx, { filename: 'koinonia-sports.js' });

    const KSF = sandbox.__KSF__;
    const KS = sandbox.__KS__;
    const customAvatar = { robeColor: 'coral-rose', hairStyle: 'curly', hairColor: 'espresso', skinTone: 'tone-3', accessory: 'compass' };

    // 3A. Mount Beach Tennis with openLobbyFirst: true -> paused before start, custom avatar, 60 frames, Sand Ace, dispose
    KSF.open({ THREE, sportSlug: 'beach-tennis', avatarConfig: customAvatar, displayName: 'Cami', openLobbyFirst: true, showPingBadge: true, muted: true });
    const btOverlay = doc.getElementById('koinoniaSportsFestOverlay');
    assert.ok(btOverlay && btOverlay.parentNode === doc.body);
    assert.equal(KSF.mpState.lobbyOpen, true, 'Beach Tennis openLobbyFirst=true must open pre-game lobby');
    const btLobbyPanel = btOverlay.querySelector('[data-ksf-mp-panel="1"]');
    const btLobbyBody = btOverlay.querySelector('[data-ksf-mp-body="1"]');
    assert.equal(btLobbyPanel.hidden, false);
    assert.ok(btLobbyBody && btLobbyBody.innerHTML.includes('Play Solo') && btLobbyBody.innerHTML.includes('2v2 Doubles') && btLobbyBody.innerHTML.includes('Back to Play Sports'));

    const btEng = KSF.engine;
    const elapsedWhilePaused = btEng.state.elapsedMs;
    btEng.step(0.016);
    assert.equal(btEng.state.elapsedMs, elapsedWhilePaused, 'Pre-game lobby must pause Beach Tennis simulation');

    // Resume into Solo play & verify 60-frame stability + zero NaN + custom avatar carry-over
    KSF.setLobbyOpen(false);
    assert.equal(btEng.getPlayerAvatarConfig().robeColor, 'coral-rose');
    assert.equal(btEng.getPlayerAvatarConfig().accessory, 'compass');
    for (let i = 0; i < 60; i += 1) {
        btEng.step(0.016);
        assert.ok(Number.isFinite(btEng.state.bt.ballX) && Number.isFinite(btEng.state.bt.ballY) && Number.isFinite(btEng.state.bt.ballZ));
    }

    // Trigger a zero-bounce Sand Ace smash
    btEng.state.bt.direction = 'to_player';
    btEng.state.bt.playerX = 0;
    btEng.state.bt.playerZ = 4.9;
    btEng.state.bt.targetX = 0;
    btEng.state.bt.targetZ = 4.9;
    btEng.state.bt.flightT = 0.72;
    btEng.queueAction('drive');
    btEng.step(0.016);
    assert.ok(btEng.state.bt.sandAces >= 1, 'Sweet-spot mid-air volley must trigger Sand Ace bonus');
    assert.ok(btEng.state.feedbackBanner.includes('Sand Ace'));

    KSF.close();
    assert.equal(btEng.state.disposed, true, 'Beach Tennis close() must dispose GPU & engine');

    // 3B. Penalty Kick: Solo default unpaused when openLobbyFirst omitted, AND 3v3 Showdown hook when openLobbyFirst: true
    KSF.open({ THREE, sportSlug: 'penalty-kick', avatarConfig: customAvatar, muted: true });
    assert.equal(KSF.mpState.lobbyOpen, false, 'Penalty Kick without openLobbyFirst preserves Solo default for v191/v194 compatibility');
    KSF.close();

    KSF.open({ THREE, sportSlug: 'penalty-kick', avatarConfig: customAvatar, openLobbyFirst: true, showPingBadge: true, muted: true });
    const pkOverlay = doc.getElementById('koinoniaSportsFestOverlay');
    const pkLobbyBody = pkOverlay.querySelector('[data-ksf-mp-body="1"]');
    assert.equal(KSF.mpState.lobbyOpen, true, 'Penalty Kick with openLobbyFirst=true must pause on Pre-Game Lobby');
    assert.ok(pkLobbyBody && pkLobbyBody.innerHTML.includes('3v3 Crew Showdown') && pkLobbyBody.innerHTML.includes('Play Solo (10 Kicks)'));
    KSF.setLobbyOpen(false);
    KSF.mpState.selfActorKey = 'actor_me';
    KSF.handleWsMessage({
        type: 'showdown_state',
        showdown: {
            turnIndex: 1,
            totalTurns: 12,
            activeActorKey: 'actor_other',
            activeTeam: 'wave',
            activeDisplayName: 'Sof',
            turnDeadlineAt: Date.now() + 10000,
            teamScores: { sun: 20, wave: 12 }
        }
    });
    const pkSdBar = pkOverlay.querySelector('[data-ksf-showdown-bar="1"]');
    assert.ok(pkSdBar && pkSdBar.hidden === false && pkSdBar.textContent.includes('Sun 20') && pkSdBar.textContent.includes('Watching Sof (Team Wave)'));
    const pkEng = KSF.engine;
    KSF.close();
    assert.equal(pkEng.state.disposed, true);

    // 3C. KoinoniaSports Free-Throw Hoops: 3v3 Showdown Pre-Game Lobby + Showdown HUD + Ping Badge + clean dispose()
    KS.open({ publicMode: true, avatarConfig: customAvatar, openLobbyFirst: true, showPingBadge: true, muted: true });
    assert.equal(KS.pausedByLobby, true, 'Hoops openLobbyFirst=true must pause in Pre-Game Mode/Lobby');
    const hsLobbyBody = KS.hudEl.querySelector('[data-ks-mp-body="1"]');
    assert.ok(hsLobbyBody && hsLobbyBody.innerHTML.includes('3v3 HOOPS SHOWDOWN') && hsLobbyBody.innerHTML.includes('Play Solo (10 Shots)'));
    const hsPing = KS.hudEl.querySelector('[data-ks-ping-chip="1"]');
    assert.ok(hsPing, 'Hoops showPingBadge=true must render ping chip');
    KS.updatePingMs(42);
    assert.equal(hsPing.hidden, false);
    assert.equal(hsPing.textContent, '42 ms');

    KS.setLobbyOpen(false);
    KS.mpState.selfActorKey = 'actor_hoops_me';
    KS.handleWsMessage({
        type: 'showdown_state',
        showdown: {
            turnIndex: 0,
            totalTurns: 12,
            activeActorKey: 'actor_hoops_me',
            activeTeam: 'sun',
            activeDisplayName: 'Cami',
            turnDeadlineAt: Date.now() + 11500,
            teamScores: { sun: 15, wave: 10 }
        }
    });
    const hsSdBar = KS.hudEl.querySelector('[data-ks-showdown-bar="1"]');
    assert.ok(hsSdBar && hsSdBar.hidden === false && hsSdBar.textContent.includes('Sun 15') && hsSdBar.textContent.includes('Your Turn'));
    KS.close();
    assert.equal(KS.isOpen(), false);
    assert.equal(KS.renderer, null, 'Hoops close() must cleanly dispose WebGL renderer');

    // 3D. v224 SW precache parity, FAQ_ASSET_VERSION = '224', zero stale ?v=223, Sports Hub badges & v189 CSS guardrail
    const sw = fs.readFileSync(path.join(repoRoot, 'public', 'sw.js'), 'utf8');
    assert.match(sw, /const CACHE_NAME = 'fog-portal-v252';/);
    assert.equal(sw.includes('?v=223'), false, 'Zero stale ?v=223 in sw.js');
    assert.equal(FAQ_ASSET_VERSION, '252');
    assert.ok(renderFaqPageHtml().includes('Synced · v252'));

    const eh3d = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    assert.equal(eh3d.includes('?v=223'), false, 'Zero stale ?v=223 in ember-haven-3d.js');
    assert.ok(eh3d.includes("slug: 'beach-tennis'"), 'Play Sports Hub catalog must include Beach Tennis');
    assert.ok(eh3d.includes("badge: 'Solo · 3v3 Live'"), 'Hoops & Penalty Kick must highlight Solo · 3v3 Live');
    assert.ok(eh3d.includes('All 6 Sports'));

    const css = fs.readFileSync(path.join(repoRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    const landIdx = css.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0);
    assert.equal(css.slice(landIdx).includes('margin-left: auto'), false, 'v189 CSS guardrail preserved');
});
