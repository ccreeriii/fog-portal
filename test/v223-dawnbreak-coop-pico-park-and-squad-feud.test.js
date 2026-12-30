'use strict';

/**
 * FOG Portal v223 — Dawnbreak Co-Op WebSocket Engine (/ws/koinonia/dawnbreak),
 * "No One Left Behind" Pico Park Obstacles, Synced Squad Family Feud & 2v2 Partner Clash,
 * Async Squad Challenge Codes, Leader Online Roster Merge & fog-portal-v228 Parity
 * test/v223-dawnbreak-coop-pico-park-and-squad-feud.test.js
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
    invalidateUserAccessCache
} = require(path.join(repoRoot, 'lib', 'koinonia-features'));
const {
    createKoinoniaDawnbreakWsServer,
    DAWNBREAK_WS_PATH,
    TEAM_SYNC_BONUS_PTS
} = require(path.join(repoRoot, 'lib', 'koinonia-dawnbreak-ws'));
const { mountKoinoniaRoutes } = require(path.join(repoRoot, 'routes', 'koinonia'));
const { mountKoinoniaPublicRoutes } = require(path.join(repoRoot, 'routes', 'koinonia-public'));
const catalog = require(path.join(repoRoot, 'lib', 'koinonia-season-catalog'));
const { FAQ_ASSET_VERSION } = require(path.join(repoRoot, 'lib', 'help-faq'));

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
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v223-'));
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

async function startV223TestServer(db, memberByToken = new Map()) {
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
        getManilaTime: () => '2026-12-30 16:30:00'
    });
    mountKoinoniaPublicRoutes(app, {
        db,
        requireAuth,
        loadOptionalAuthorizationContext,
        getLiveMemberPresenceEntries: koinoniaHandle.getLiveMemberPresenceEntries
    });

    const httpServer = http.createServer(app);
    const dawnbreakWs = createKoinoniaDawnbreakWsServer({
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
    app.locals.koinoniaDawnbreakWs = dawnbreakWs;

    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const port = httpServer.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;
    const wsUrl = `ws://127.0.0.1:${port}${DAWNBREAK_WS_PATH}`;

    return {
        app,
        httpServer,
        dawnbreakWs,
        baseUrl,
        wsUrl,
        async close() {
            await dawnbreakWs.close();
            await new Promise((resolve) => httpServer.close(resolve));
        }
    };
}

// ============================================================================
// 1. REAL WEBSOCKET (ws) DAWNBREAK CO-OP & 2v2 CLASH INTEGRATION TEST
// ============================================================================
test('v223 — 1. Real WebSocket (ws) Dawnbreak Co-Op & 2v2 Clash: auth/beta gates, Pressure Plates + anti-softlock disconnect, Tether, Color Relays, Synced Family Feud (+25 Sync Bonus), 2v2 Split Scoreboard, ping/pong & FREE_TEXT_FORBIDDEN', async () => {
    const { db, tmpDir } = await createBaseTestDb();
    const yRegular = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Mateo Cruz', 'mateo@example.test', 'QR-MAT', 'fog_member')`);
    const yP1 = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Sofia Reyes', 'sofia@example.test', 'QR-SOF', 'fog_member')`);
    const yP2 = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Joshua Lim', 'josh@example.test', 'QR-JSH', 'fog_member')`);
    const yP3 = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Hannah Tan', 'hannah@example.test', 'QR-HAN', 'fog_member')`);
    const yP4 = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Daniel Go', 'dan@example.test', 'QR-DAN', 'fog_member')`);

    for (const [id, alias] of [[yP1.lastID, 'Sof'], [yP2.lastID, 'Josh'], [yP3.lastID, 'Han'], [yP4.lastID, 'Dan']]) {
        await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, ?, '2026-12-30')`, [id, alias]);
        await runSql(db, `INSERT INTO koinonia_user_access (youth_id, scopes_json, updated_at) VALUES (?, ?, '2026-12-30')`, [id, JSON.stringify({ test_dawnbreak: true, can_submit_feedback: true })]);
    }
    await runSql(db, `UPDATE koinonia_screentime_settings SET koinonia_access_mode = 'testers_only' WHERE id = 1`);
    invalidateKoinoniaAccessModeCache(db);
    invalidateUserAccessCache(db);

    const memberByToken = new Map([
        ['tok-reg', { userId: 100, youthId: yRegular.lastID, username: 'mateo', role: 'member', permissions: [], member: { id: yRegular.lastID, name: 'Mateo Cruz' } }],
        ['tok-p1', { userId: 101, youthId: yP1.lastID, username: 'sofia', role: 'member', permissions: [], member: { id: yP1.lastID, name: 'Sofia Reyes' } }],
        ['tok-p2', { userId: 102, youthId: yP2.lastID, username: 'josh', role: 'member', permissions: [], member: { id: yP2.lastID, name: 'Joshua Lim' } }],
        ['tok-p3', { userId: 103, youthId: yP3.lastID, username: 'hannah', role: 'member', permissions: [], member: { id: yP3.lastID, name: 'Hannah Tan' } }],
        ['tok-p4', { userId: 104, youthId: yP4.lastID, username: 'dan', role: 'member', permissions: [], member: { id: yP4.lastID, name: 'Daniel Go' } }]
    ]);

    const srv = await startV223TestServer(db, memberByToken);
    let ws1 = null;
    let ws2 = null;
    let ws3 = null;
    let ws4 = null;

    try {
        // 1A. Auth 401 & Closed Beta 403 gates
        await assert.rejects(
            () => connectWs(srv.wsUrl),
            (err) => err && err.statusCode === 401,
            'Unauthenticated Dawnbreak WS upgrade must return HTTP 401'
        );
        await assert.rejects(
            () => connectWs(srv.wsUrl, 'fog_member_sid=tok-reg'),
            (err) => err && err.statusCode === 403,
            'Regular member must be blocked with 403 during TorchLabs Closed Beta'
        );

        // 1B. Connect 3 testers & verify ZERO PII (no youthId / surname) on welcome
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
        const pingTs = Date.now() - 18;
        ws1.send(JSON.stringify({ type: 'ping', clientTs: pingTs }));
        const pong = await ws1.nextMessage((m) => m.type === 'pong');
        assert.equal(pong.clientTs, pingTs);
        assert.ok(Number.isFinite(pong.serverTs) && pong.serverTs >= pingTs);

        // 1D. Create 3-player Co-Op room on Day 5, join, ready & start_run
        ws1.send(JSON.stringify({ type: 'create_room', mode: 'coop', dayNumber: 5 }));
        const j1 = await ws1.nextMessage((m) => m.type === 'room_joined');
        assert.match(j1.code, /^[A-Z]{4}$/);
        assert.equal(j1.selfColor, 'gold');
        assert.equal(j1.room.dayNumber, 5);
        assert.equal(srv.dawnbreakWs.getActiveRoomCount(), 1);

        ws2.send(JSON.stringify({ type: 'join_room', code: j1.code }));
        const j2 = await ws2.nextMessage((m) => m.type === 'room_joined');
        assert.equal(j2.selfColor, 'coral');

        ws3.send(JSON.stringify({ type: 'join_room', code: j1.code }));
        const j3 = await ws3.nextMessage((m) => m.type === 'room_joined');
        assert.equal(j3.selfColor, 'cyan');
        assert.equal(j3.room.playerCount, 3);

        ws1.send(JSON.stringify({ type: 'start_run' }));
        const run2 = await ws2.nextMessage((m) => m.type === 'run_started');
        assert.equal(run2.room.status, 'running');

        // 1E. All-Hands Pressure Plates + Anti-Softlock Disconnect Recalculation!
        // Player 1 & Player 2 step on pads (2/3 -> NOT unlocked yet)
        ws1.send(JSON.stringify({ type: 'plate_update', onPlate: true }));
        const ps1 = await ws1.nextMessage((m) => m.type === 'plate_state' && m.occupiedCount === 1);
        assert.equal(ps1.unlocked, false);
        assert.equal(ps1.requiredCount, 3);

        ws2.send(JSON.stringify({ type: 'plate_update', onPlate: true }));
        const ps2 = await ws1.nextMessage((m) => m.type === 'plate_state' && m.occupiedCount === 2);
        assert.equal(ps2.unlocked, false);
        assert.equal(ps2.requiredCount, 3);

        // Player 3 disconnects mid-run -> server immediately recomputes 2/2 and UNLOCKS the gate!
        ws3.close();
        const psUnlock = await ws1.nextMessage((m) => m.type === 'plate_state' && m.unlocked === true);
        assert.equal(psUnlock.justUnlocked, true);
        assert.equal(psUnlock.occupiedCount, 2);
        assert.equal(psUnlock.requiredCount, 2);
        assert.equal(psUnlock.reason, 'disconnect_recalc');

        // 1F. Tether carry update broadcast
        ws1.send(JSON.stringify({ type: 'tether_update', x: 3.5, y: 0.65, z: -8.2, carrying: true, maxSpread: 7.4, stretched: true }));
        const tState = await ws2.nextMessage((m) => m.type === 'tether_state' && m.carrying === true);
        assert.equal(tState.stretched, true);
        assert.equal(tState.maxSpread, 7.4);

        // 1G. Color-Coded Relay Beacons: gold + coral ignite -> allIgnited!
        ws1.send(JSON.stringify({ type: 'relay_trigger', color: 'gold' }));
        const r1 = await ws2.nextMessage((m) => m.type === 'relay_state' && m.ignitedCount === 1);
        assert.equal(r1.allIgnited, false);

        ws2.send(JSON.stringify({ type: 'relay_trigger', color: 'coral' }));
        const r2 = await ws1.nextMessage((m) => m.type === 'relay_state' && m.allIgnited === true);
        assert.equal(r2.justCompleted, true);
        assert.equal(r2.ignitedCount, 2);

        // 1H. Synced Squad Family Feud with +25 Team Sync Bonus!
        // Compute Day 5 Step 0 top answer index so both Sof & Josh pick #1
        const d5Base = catalog.computePulseBaselineCounts(5, 0);
        const topChoice = d5Base.indexOf(Math.max(...d5Base));
        ws1.send(JSON.stringify({ type: 'pulse_open', stepIndex: 0 }));
        const opened2 = await ws2.nextMessage((m) => m.type === 'pulse_opened');
        assert.equal(opened2.countdownSec, 15);
        assert.equal(opened2.participants.length, 2);

        ws1.send(JSON.stringify({ type: 'pulse_vote', stepIndex: 0, choiceIndex: topChoice }));
        await ws2.nextMessage((m) => m.type === 'pulse_lock_update' && m.lockedCount === 1);

        ws2.send(JSON.stringify({ type: 'pulse_vote', stepIndex: 0, choiceIndex: topChoice }));
        const resolved1 = await ws1.nextMessage((m) => m.type === 'pulse_resolved');
        assert.equal(resolved1.roundBasePoints, 100, 'Two #1 answers = 50 + 50 = 100 base pts');
        assert.equal(resolved1.syncBonus, TEAM_SYNC_BONUS_PTS, 'Must award +25 Team Sync Bonus');
        assert.equal(resolved1.roundTotalPoints, 125);
        assert.equal(resolved1.scores.squad.pulseScore, 125);
        assert.equal(resolved1.scores.squad.syncBonuses, 1);

        // 1I. Strict Youth Safety: whitelisted preset_cheer allowed, custom cheer & free-text fields rejected with FREE_TEXT_FORBIDDEN
        ws1.send(JSON.stringify({ type: 'preset_cheer', cheer: 'On my pad!' }));
        const okCheer = await ws2.nextMessage((m) => m.type === 'preset_cheer');
        assert.equal(okCheer.cheer, 'On my pad!');

        ws1.send(JSON.stringify({ type: 'preset_cheer', cheer: 'Meet me outside school' }));
        const err1 = await ws1.nextMessage((m) => m.type === 'error');
        assert.equal(err1.code, 'FREE_TEXT_FORBIDDEN');

        ws1.send(JSON.stringify({ type: 'player_pos', x: 1, y: 0.65, z: 1, chat: 'sneaky text' }));
        const err2 = await ws1.nextMessage((m) => m.type === 'error');
        assert.equal(err2.code, 'FREE_TEXT_FORBIDDEN');

        // 1J. 2v2 Partner Clash (Team Dawn vs. Team Ember) live split scoreboard
        ws1.send(JSON.stringify({ type: 'leave_room' }));
        await ws1.nextMessage((m) => m.type === 'room_left');
        ws2.send(JSON.stringify({ type: 'leave_room' }));
        await ws2.nextMessage((m) => m.type === 'room_left');
        assert.equal(srv.dawnbreakWs.getActiveRoomCount(), 0);

        ws3 = await connectWs(srv.wsUrl, 'fog_member_sid=tok-p3');
        await ws3.nextMessage((m) => m.type === 'welcome');
        ws4 = await connectWs(srv.wsUrl, 'fog_member_sid=tok-p4');
        await ws4.nextMessage((m) => m.type === 'welcome');

        ws1.send(JSON.stringify({ type: 'create_room', mode: 'clash_2v2', dayNumber: 1, team: 'dawn' }));
        const c1 = await ws1.nextMessage((m) => m.type === 'room_joined');
        assert.equal(c1.selfTeam, 'dawn');

        ws2.send(JSON.stringify({ type: 'join_room', code: c1.code, team: 'dawn' }));
        const c2 = await ws2.nextMessage((m) => m.type === 'room_joined');
        assert.equal(c2.selfTeam, 'dawn');

        ws3.send(JSON.stringify({ type: 'join_room', code: c1.code, team: 'ember' }));
        const c3 = await ws3.nextMessage((m) => m.type === 'room_joined');
        assert.equal(c3.selfTeam, 'ember');

        ws4.send(JSON.stringify({ type: 'join_room', code: c1.code, team: 'ember' }));
        const c4 = await ws4.nextMessage((m) => m.type === 'room_joined');
        assert.equal(c4.selfTeam, 'ember');
        assert.equal(c4.room.playerCount, 4);

        ws1.send(JSON.stringify({ type: 'start_run' }));
        await ws3.nextMessage((m) => m.type === 'run_started');

        // Team Dawn coordinates on #1 (125 pts); Team Ember splits picks (50 + 10 = 60 pts, 0 sync bonus)
        const d1Base = catalog.computePulseBaselineCounts(1, 0);
        const d1Top = d1Base.indexOf(Math.max(...d1Base));
        const d1Low = d1Base.indexOf(Math.min(...d1Base));

        ws1.send(JSON.stringify({ type: 'pulse_vote', stepIndex: 0, choiceIndex: d1Top }));
        ws2.send(JSON.stringify({ type: 'pulse_vote', stepIndex: 0, choiceIndex: d1Top }));
        const dawnRes = await ws1.nextMessage((m) => m.type === 'pulse_resolved' && m.team === 'dawn');
        assert.equal(dawnRes.scores.dawn.pulseScore, 125);
        assert.equal(dawnRes.scores.ember.pulseScore, 0);

        ws3.send(JSON.stringify({ type: 'pulse_vote', stepIndex: 0, choiceIndex: d1Top }));
        ws4.send(JSON.stringify({ type: 'pulse_vote', stepIndex: 0, choiceIndex: d1Low }));
        const emberRes = await ws1.nextMessage((m) => m.type === 'pulse_resolved' && m.team === 'ember');
        assert.equal(emberRes.scores.dawn.pulseScore, 125);
        assert.equal(emberRes.scores.ember.pulseScore, 60);
        assert.equal(emberRes.syncBonus, 0);
    } finally {
        for (const sock of [ws1, ws2, ws3, ws4]) {
            if (sock) sock.terminate();
        }
        await srv.close();
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// ============================================================================
// 2. ASYNC SQUAD CHALLENGE CODES, LEADER ONLINE ROSTER & EXACT 31 TABLES PROOF
// ============================================================================
test('v223 — 2. Async Squad Challenge POST/GET API, Leader Online Roster merges Dawnbreak Co-Op & 2v2 Clash (Nickname + portalName), ZERO public PII & exact 31 SQLite tables', async () => {
    const { db, tmpDir } = await createBaseTestDb();
    const yMemberA = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Sofia Reyes', 'sofia@example.test', 'QR-SOF', 'fog_member')`);
    const yMemberB = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Joshua Lim', 'josh@example.test', 'QR-JSH', 'fog_member')`);
    const yLeader = await runSql(db, `INSERT INTO youth (name, email, qr_code, affiliation_type) VALUES ('Pastor Celso Creer', 'leader@example.test', 'QR-LEAD', 'fog_member')`);

    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'Sof', '2026-12-30')`, [yMemberA.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'Josh', '2026-12-30')`, [yMemberB.lastID]);

    const memberByToken = new Map([
        ['tok-sof', { userId: 201, youthId: yMemberA.lastID, username: 'sofia', role: 'member', permissions: [], member: { id: yMemberA.lastID, name: 'Sofia Reyes' } }],
        ['tok-josh', { userId: 202, youthId: yMemberB.lastID, username: 'josh', role: 'member', permissions: [], member: { id: yMemberB.lastID, name: 'Joshua Lim' } }],
        ['tok-leader', { userId: 203, youthId: yLeader.lastID, username: 'leader', role: 'admin', permissions: ['view_koinonia_online'], member: { id: yLeader.lastID, name: 'Pastor Celso Creer' } }]
    ]);

    const srv = await startV223TestServer(db, memberByToken);
    let wsSof = null;
    let wsJosh = null;

    try {
        // 2A. Exact 31 koinonia_* SQLite tables preserved (ZERO new tables!)
        const tables = await allSql(db, `SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%'`);
        assert.equal(tables.length, 31, `Must preserve exact 31 koinonia_* SQLite tables (found ${tables.length})`);

        // 2B. Async Squad Challenge POST / GET (auth gate, free-text gate, zero PII)
        const unauthPost = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/season/jan-2027-dawnbreak/squad-challenges', {
            body: { dayNumber: 4, elapsedMs: 92000, squadPulseScore: 325, teamSize: 2, memberNames: ['Sof', 'Josh'] }
        });
        assert.equal(unauthPost.status, 401);

        const freeTextPost = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/season/jan-2027-dawnbreak/squad-challenges', {
            headers: { Cookie: 'fog_member_sid=tok-sof' },
            body: { dayNumber: 4, elapsedMs: 92000, squadPulseScore: 325, teamSize: 2, memberNames: ['Sof'], note: 'Do not allow' }
        });
        assert.equal(freeTextPost.status, 400);
        assert.equal(freeTextPost.json.code, 'FREE_TEXT_FORBIDDEN');

        const createRes = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/season/jan-2027-dawnbreak/squad-challenges', {
            headers: { Cookie: 'fog_member_sid=tok-sof' },
            body: { dayNumber: 4, elapsedMs: 92000, squadPulseScore: 325, teamSize: 2, memberNames: ['Sofia Reyes', 'Joshua Lim'] }
        });
        assert.equal(createRes.status, 201);
        assert.equal(createRes.json.ok, true);
        assert.match(createRes.json.challengeCode, /^[A-Z]{4}$/);
        assert.deepEqual(createRes.json.record.memberNames, ['Sofia', 'Joshua']);
        assert.equal(JSON.stringify(createRes.json).includes('Reyes'), false, 'Public squad challenge must NEVER leak surname');
        assert.equal(JSON.stringify(createRes.json).includes('youthId'), false, 'Public squad challenge must NEVER leak youthId');
        assert.equal(JSON.stringify(createRes.json).includes('portalName'), false, 'Public squad challenge must NEVER leak portalName');

        const getRes = await httpJson(srv.baseUrl, 'GET', `/api/koinonia/public/season/jan-2027-dawnbreak/squad-challenges/${createRes.json.challengeCode}`);
        assert.equal(getRes.status, 200);
        assert.equal(getRes.json.record.dayNumber, 4);
        assert.equal(getRes.json.record.elapsedMs, 92000);
        assert.equal(getRes.json.record.squadPulseScore, 325);
        assert.equal(JSON.stringify(getRes.json).includes('Reyes'), false);

        const missingRes = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/public/season/jan-2027-dawnbreak/squad-challenges/ZZZZ');
        assert.equal(missingRes.status, 404);

        // 2C. Leader Online Roster merges active Dawnbreak Co-Op & 2v2 Clash players with Nickname + real portalName
        wsSof = await connectWs(srv.wsUrl, 'fog_member_sid=tok-sof');
        await wsSof.nextMessage((m) => m.type === 'welcome');
        wsSof.send(JSON.stringify({ type: 'create_room', mode: 'coop', dayNumber: 7 }));
        await wsSof.nextMessage((m) => m.type === 'room_joined');

        wsJosh = await connectWs(srv.wsUrl, 'fog_member_sid=tok-josh');
        await wsJosh.nextMessage((m) => m.type === 'welcome');
        wsJosh.send(JSON.stringify({ type: 'create_room', mode: 'clash_2v2', dayNumber: 12 }));
        await wsJosh.nextMessage((m) => m.type === 'room_joined');

        const rosterRes = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/moderation/online-roster', {
            headers: { Cookie: 'fog_member_sid=tok-leader' }
        });
        assert.equal(rosterRes.status, 200);
        assert.equal(rosterRes.json.ok, true);
        assert.equal(rosterRes.json.activeDawnbreakRooms, 2);

        const sofRow = rosterRes.json.players.find((p) => p.portalName === 'Sofia Reyes');
        assert.ok(sofRow, 'Leader online roster must include active Dawnbreak Co-Op player with real portalName');
        assert.equal(sofRow.displayName, 'Sof');
        assert.equal(sofRow.location, 'Dawnbreak · Day 7 (Co-Op)');

        const joshRow = rosterRes.json.players.find((p) => p.portalName === 'Joshua Lim');
        assert.ok(joshRow, 'Leader online roster must include active Dawnbreak 2v2 Clash player with real portalName');
        assert.equal(joshRow.displayName, 'Josh');
        assert.equal(joshRow.location, 'Dawnbreak · Day 12 (2v2 Clash)');

        // Tables still strictly 31 after all WS + squad-challenge operations
        const tablesAfter = await allSql(db, `SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%'`);
        assert.equal(tablesAfter.length, 31);
    } finally {
        if (wsSof) wsSof.terminate();
        if (wsJosh) wsJosh.terminate();
        await srv.close();
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// ============================================================================
// 3. NODE VM 3D DAWNBREAK CO-OP RUNTIME, PICO PARK MECHANICS & v223 PARITY
// ============================================================================
function createRichMockThree() {
    let disposedGeos = 0;
    let disposedMats = 0;
    function mkVec(x = 0, y = 0, z = 0) {
        return {
            x, y, z,
            set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; return this; },
            setScalar(s) { this.x = s; this.y = s; this.z = s; return this; },
            copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; },
            clone() { return mkVec(this.x, this.y, this.z); }
        };
    }
    function mkObj() {
        return {
            children: [],
            visible: true,
            position: mkVec(),
            rotation: {
                x: 0, y: 0, z: 0,
                set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; return this; },
                copy(r) { this.x = r.x; this.y = r.y; this.z = r.z; return this; }
            },
            scale: mkVec(1, 1, 1),
            userData: {},
            matrix: {},
            lookAt() {},
            updateMatrix() {},
            add(...kids) { for (const c of kids) if (c) this.children.push(c); return this; },
            remove(c) { this.children = this.children.filter((x) => x !== c); },
            traverse(fn) { fn(this); for (const c of this.children) if (c && c.traverse) c.traverse(fn); }
        };
    }
    function mkGeo(kind) {
        const attrs = {};
        return {
            type: kind || 'BufferGeometry',
            attributes: attrs,
            userData: {},
            setAttribute(k, v) { attrs[k] = v; return this; },
            getAttribute(k) { return attrs[k]; },
            rotateX() {},
            computeVertexNormals() {},
            dispose() { disposedGeos += 1; }
        };
    }
    function mkMat(opts = {}) {
        return {
            ...opts,
            color: { hex: opts.color || 0xffffff, setHex(h) { this.hex = h; }, set(h) { this.hex = h; } },
            emissive: { hex: opts.emissive || 0x000000, setHex(h) { this.hex = h; }, set(h) { this.hex = h; } },
            dispose() { disposedMats += 1; }
        };
    }
    function mkAttr(arr, itemSize) {
        return { array: arr, itemSize: itemSize || 3, count: arr ? Math.floor(arr.length / (itemSize || 3)) : 0, needsUpdate: false };
    }
    const base = {
        Scene: function () { const s = mkObj(); s.fog = null; s.background = null; return s; },
        Group: function () { return mkObj(); },
        Mesh: function (g, m) { const o = mkObj(); o.isMesh = true; o.geometry = g; o.material = m; return o; },
        Points: function (g, m) { const o = mkObj(); o.geometry = g; o.material = m; return o; },
        Sprite: function (m) { const o = mkObj(); o.material = m; return o; },
        InstancedMesh: function (g, m, n) {
            const o = mkObj();
            o.geometry = g;
            o.material = m;
            o.count = n;
            o.isInstancedMesh = true;
            o.setMatrixAt = () => {};
            o.instanceMatrix = { needsUpdate: false };
            return o;
        },
        Object3D: function () { return mkObj(); },
        PerspectiveCamera: function (fov, aspect) {
            const c = mkObj();
            c.fov = fov || 46;
            c.aspect = aspect || 1;
            c.updateProjectionMatrix = () => {};
            return c;
        },
        HemisphereLight: function (s, g, i) { const l = mkObj(); l.intensity = i; return l; },
        DirectionalLight: function (c, i) { const l = mkObj(); l.intensity = i; l.shadow = { mapSize: {}, camera: {} }; return l; },
        PointLight: function (c, i, d) { const l = mkObj(); l.intensity = i; l.distance = d; return l; },
        BufferAttribute: mkAttr,
        Float32BufferAttribute: mkAttr,
        FogExp2: function (c, d) { this.color = c; this.density = d; },
        Color: function (c) { this.hex = c; this.setHex = (h) => { this.hex = h; return this; }; },
        Vector3: function (x, y, z) { return mkVec(x, y, z); },
        Quaternion: function () { return { x: 0, y: 0, z: 0, w: 1 }; },
        CanvasTexture: function (canvas) {
            return {
                canvas,
                wrapS: null,
                wrapT: null,
                repeat: { x: 1, y: 1, set(rx, ry) { this.x = rx; this.y = ry; } },
                offset: { x: 0, y: 0 },
                anisotropy: 1,
                needsUpdate: false,
                dispose() {}
            };
        },
        RepeatWrapping: 1000,
        SRGBColorSpace: 'srgb',
        ACESFilmicToneMapping: 4,
        DoubleSide: 2,
        BackSide: 1,
        MathUtils: { clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)) }
    };
    const THREE = new Proxy(base, {
        get(target, prop) {
            if (prop in target) return target[prop];
            if (typeof prop === 'string') {
                if (prop.endsWith('Geometry')) return function () { return mkGeo(prop); };
                if (prop.endsWith('Material')) return function (o) { return mkMat(o); };
                if (/^[A-Z]/.test(prop)) return function () { return mkObj(); };
            }
            return undefined;
        }
    });
    return { THREE, stats: () => ({ disposedGeos, disposedMats }) };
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
        remove() { if (this.parentNode) this.parentNode.removeChild(this); }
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
        querySelectorAll(sel) {
            const out = [];
            const visit = (node) => {
                for (const c of node.children) {
                    if (c && typeof c.matches === 'function' && c.matches(sel)) out.push(c);
                    if (c && c.children && c.children.length) visit(c);
                }
            };
            visit(this);
            return out;
        }
        getBoundingClientRect() { return { left: 0, top: 0, width: 120, height: 120 }; }
    }
    const body = new El('body');
    return {
        doc: {
            body,
            hidden: false,
            activeElement: null,
            createElement: (t) => new El(t),
            getElementById: (id) => byId.get(id) || null,
            addEventListener() {},
            removeEventListener() {}
        }
    };
}

function stripEsm(src) {
    return src
        .replace(/^\s*import\s+[\s\S]*?;\s*$/gm, '')
        .replace(/^\s*export\s+default\s+[\s\S]*?;\s*$/gm, '')
        .replace(/^\s*export\s+\{[\s\S]*?\};\s*$/gm, '')
        .replace(/\bexport\s+(?=(?:async\s+)?function|const|let|var|class)/g, '');
}

test('v223 — 3. Node VM 3D Dawnbreak Co-Op Runtime: Pre-Game Lobby Pause, All-Hands Pressure Plates, Tether Stretch Slowdown, Color Relay Beacons, Ping Chip, 60-Frame Stability, Dispose & v223 Parity', () => {
    const mock = createRichMockThree();
    const { doc } = createMockDom();
    const pbrSrc = stripEsm(fs.readFileSync(path.join(repoRoot, 'public/js/koinonia-visual-pbr.js'), 'utf8').replace(/\r\n/g, '\n'));
    const rigSrc = stripEsm(fs.readFileSync(path.join(repoRoot, 'public/js/koinonia-main-map-rig.js'), 'utf8').replace(/\r\n/g, '\n'));
    const dbSrc = stripEsm(fs.readFileSync(path.join(repoRoot, 'public/js/koinonia-dawnbreak-3d.js'), 'utf8').replace(/\r\n/g, '\n'));

    const winObj = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 2,
        addEventListener() {},
        removeEventListener() {},
        location: { protocol: 'https:', host: 'fogmin.site' }
    };

    const sandbox = {
        console, Math, Date, Intl, Number, String, Boolean, Array, Object, Set, Map, Float32Array, Uint16Array, parseInt, parseFloat, isFinite,
        performance: { now: () => Date.now() },
        setTimeout, clearTimeout, setInterval, clearInterval,
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: () => {},
        DEFAULT_THREE: mock.THREE,
        THREE: mock.THREE,
        buildScenicHorizonBackdrop: () => ({ update() {}, dispose() {} }),
        sampleOceanWaveHeight: () => 0,
        triggerControlFeedback: () => {},
        updateJoystickVisuals: () => {},
        window: winObj,
        document: doc,
        navigator: {}
    };
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(pbrSrc, sandbox, { filename: 'koinonia-visual-pbr.js' });
    vm.runInContext(rigSrc, sandbox, { filename: 'koinonia-main-map-rig.js' });
    vm.runInContext(dbSrc, sandbox, { filename: 'koinonia-dawnbreak-3d.js' });

    const { KoinoniaDawnbreak3D } = sandbox.window;

    // 3A. Mount Day 1 with openLobbyFirst: true & showPingBadge: true -> verify strictly paused before Play Solo / Co-Op!
    const engine = KoinoniaDawnbreak3D.open({
        THREE: mock.THREE,
        dayDef: catalog.getSeasonDay(1),
        displayName: 'Sof',
        openLobbyFirst: true,
        showPingBadge: true
    });
    assert.equal(engine.pausedByLobby, true, 'openLobbyFirst=true must pause simulation on entry');
    assert.equal(engine.lobbyOpen, true);
    const lobbyPanel = engine.overlayEl.querySelector('[data-kdb-lobby-panel="1"]');
    assert.ok(lobbyPanel && lobbyPanel.hidden === false, 'Pre-game Mode & Squad Lobby panel must be visible');
    assert.ok(lobbyPanel.innerHTML.includes('Play Solo'));
    assert.ok(lobbyPanel.innerHTML.includes('Co-Op Squad'));
    assert.ok(lobbyPanel.innerHTML.includes('2v2 Partner Clash'));
    assert.ok(lobbyPanel.innerHTML.includes('Beat Squad Challenge'));

    // Run 60 frames with input while lobby is open -> ZERO movement, ZERO elapsedSec, ZERO target triggers!
    const startX = engine.playerPos.x;
    const startZ = engine.playerPos.z;
    engine.input.moveX = 1;
    engine.input.moveZ = -1;
    for (let f = 0; f < 60; f += 1) engine.step(0.016);
    assert.equal(engine.elapsedSec, 0, 'Lobby pause must keep elapsedSec at 0');
    assert.equal(engine.playerPos.x, startX, 'Lobby pause must block movement');
    assert.equal(engine.playerPos.z, startZ);
    assert.equal(engine.layout.targets.filter((t) => t.completed).length, 0);
    engine.input.moveX = 0;
    engine.input.moveZ = 0;

    // Verify showPingBadge DOM pill color tiers
    const pingChip = engine.overlayEl.querySelector('[data-kdb-ping-chip="1"]');
    assert.ok(pingChip, 'showPingBadge=true must render ping chip');
    engine.updatePingMs(48);
    assert.equal(pingChip.hidden, false);
    assert.equal(pingChip.textContent, '48 ms');
    assert.ok(pingChip.className.includes('kdb-ping-chip--good'));
    engine.updatePingMs(155);
    assert.ok(pingChip.className.includes('kdb-ping-chip--warn'));
    engine.updatePingMs(240);
    assert.ok(pingChip.className.includes('kdb-ping-chip--bad'));

    // Verify Preset Cheer tray is closed by default
    const cheerTray = engine.overlayEl.querySelector('[data-kdb-cheer-tray="1"]');
    assert.ok(cheerTray && cheerTray.hidden === true, 'Preset Cheer tray must be closed by default');

    // 3B. Activate Co-Op mode with simulated remote teammate (Josh, coral)
    const pad0Target = engine.layout.targets[0];
    engine.activateCoopMode({
        mode: 'coop',
        roomCode: 'DAWN',
        selfActorKey: 'sof-key',
        selfColor: 'gold',
        selfTeam: 'squad',
        peers: [{ actorKey: 'josh-key', displayName: 'Josh', color: 'coral', team: 'squad', x: startX + 1.5, y: 0.65, z: startZ }]
    });
    assert.equal(engine.pausedByLobby, false);
    assert.equal(engine.coopState.active, true);
    assert.ok(engine.coopState.obstacleMeshes.pads.length >= 2, 'Co-Op must spawn All-Hands Pressure Plates');
    assert.ok(engine.coopState.obstacleMeshes.relicGroup, 'Co-Op must spawn Tethered Master Relic');
    assert.equal(engine.coopState.obstacleMeshes.relayRings.length, 4, 'Co-Op must spawn Color-Coded Relay Beacons');

    // Mechanic 1: Pressure Plates — standing alone on pad 0 does NOT unlock gate; teammate stepping on pad 1 unlocks it!
    const p0 = engine.coopState.obstacleMeshes.pads[0];
    const p1 = engine.coopState.obstacleMeshes.pads[1];
    engine.playerPos.x = p0.x;
    engine.playerPos.y = p0.y;
    engine.playerPos.z = p0.z;
    engine.step(0.016);
    assert.equal(engine.coopState.platesUnlocked, false, 'Gate must NOT unlock with only 1 of 2 teammates on pad');
    assert.equal(pad0Target.completed, false);

    // Move teammate onto pad 1 & step to let lerp bring Josh onto pad 1 -> unlocks gate!
    engine.upsertRemoteTeammate({ actorKey: 'josh-key', x: p1.x, y: p1.y, z: p1.z });
    for (let f = 0; f < 30; f += 1) {
        if (!engine.pausedByPrompt) engine.step(0.03);
    }
    assert.equal(engine.coopState.platesUnlocked, true, 'Gate must unlock once all active teammates stand on pads');
    assert.equal(pad0Target.completed, true, 'Goal 1 must complete after All-Hands gate unlocks');
    if (engine.pausedByPrompt) engine._closeStepPrompt('', '', { skipShowcase: true });

    // Mechanic 2: Tethered Heavy-Build Relic Carry stretch slowdown (> 6.5m)
    const rPos = engine.coopState.tetherPos;
    engine.playerPos.x = rPos.x;
    engine.playerPos.y = rPos.y;
    engine.playerPos.z = rPos.z;
    // Place Josh far away (> 9m) so tether stretches
    const joshPeer = engine.coopState.remotePeers.get('josh-key');
    joshPeer.curX = rPos.x + 10.5;
    joshPeer.targetX = rPos.x + 10.5;
    joshPeer.curZ = rPos.z;
    joshPeer.targetZ = rPos.z;
    engine.step(0.016);
    assert.equal(engine.coopState.tetherCarrying, true, 'Stepping onto Master Relic must start tethered carry');
    assert.equal(engine.coopState.tetherStretched, true, 'Spread > 6.5m must stretch tether');
    assert.equal(engine.coopState.obstacleMeshes.tetherLines[0].mat.color.hex, 0xF59E0B, 'Stretched tether must turn warm amber');

    // Verify velocity slowdown when stretched vs unstretched
    engine.input.moveX = 1;
    engine.step(0.016);
    const slowSpeed = Math.hypot(engine.playerVelX, engine.playerVelZ);
    joshPeer.curX = engine.playerPos.x + 1.5;
    joshPeer.targetX = engine.playerPos.x + 1.5;
    engine.step(0.016); // clears stretched flag
    engine.step(0.016); // moves at normal speed
    const normalSpeed = Math.hypot(engine.playerVelX, engine.playerVelZ);
    assert.ok(slowSpeed > 0 && normalSpeed > slowSpeed * 1.5, `Stretched tether must slow carry speed (slow=${slowSpeed.toFixed(2)}, normal=${normalSpeed.toFixed(2)})`);
    engine.input.moveX = 0;

    // Mechanic 3: Color-Coded Relay Beacons (gold + coral)
    const goldRelay = engine.coopState.obstacleMeshes.relayRings.find((r) => r.color === 'gold');
    const coralRelay = engine.coopState.obstacleMeshes.relayRings.find((r) => r.color === 'coral');
    engine.playerPos.x = goldRelay.x;
    engine.playerPos.y = goldRelay.y;
    engine.playerPos.z = goldRelay.z;
    joshPeer.curX = coralRelay.x;
    joshPeer.targetX = coralRelay.x;
    joshPeer.curZ = coralRelay.z;
    joshPeer.targetZ = coralRelay.z;
    engine.step(0.016);
    assert.equal(engine.coopState.relaysIgnited.has('gold'), true, 'Gold player must ignite gold relay beacon');
    assert.equal(engine.coopState.relaysIgnited.has('coral'), true, 'Coral teammate must ignite coral relay beacon');
    assert.equal(engine.coopState.relaysUnlocked, true, 'All active color relay beacons ignited');
    if (engine.pausedByPrompt) engine._closeStepPrompt('', '', { skipShowcase: true });

    // 60-frame stability with zero NaN
    for (let f = 0; f < 60; f += 1) {
        engine.step(0.016);
        assert.ok(Number.isFinite(engine.playerPos.x) && Number.isFinite(engine.playerPos.y) && Number.isFinite(engine.playerPos.z));
        assert.ok(Number.isFinite(joshPeer.curX) && Number.isFinite(joshPeer.curY) && Number.isFinite(joshPeer.curZ));
    }

    // Full .dispose() cleans up Co-Op Three.js geometries & materials
    const beforeDispose = mock.stats();
    engine.dispose();
    const afterDispose = mock.stats();
    assert.equal(engine.disposed, true);
    assert.equal(engine.coopState.remotePeers.size, 0);
    assert.equal(engine.coopState.obstacleMeshes.root, null);
    assert.ok(afterDispose.disposedGeos > beforeDispose.disposedGeos);
    assert.ok(afterDispose.disposedMats > beforeDispose.disposedMats);

    // 3C. v223 SW precache parity, FAQ_ASSET_VERSION = '223', zero stale ?v=222 & v189 CSS guardrail
    const sw = fs.readFileSync(path.join(repoRoot, 'public', 'sw.js'), 'utf8');
    assert.match(sw, /const CACHE_NAME = 'fog-portal-v228';/);
    assert.equal(sw.includes('?v=222'), false, 'Zero stale ?v=222 in sw.js');
    assert.equal(FAQ_ASSET_VERSION, '228');

    const eh3d = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    assert.equal(eh3d.includes('?v=222'), false, 'Zero stale ?v=222 in ember-haven-3d.js');
    assert.ok(eh3d.includes('openLobbyFirst: true'));
    assert.ok(eh3d.includes('showPingBadge: Boolean(this.canSubmitTesterNote() || this.canViewOnlineRoster())'));

    const css = fs.readFileSync(path.join(repoRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    const landIdx = css.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0);
    assert.equal(css.slice(landIdx).includes('margin-left: auto'), false, 'v189 CSS guardrail preserved');
});
