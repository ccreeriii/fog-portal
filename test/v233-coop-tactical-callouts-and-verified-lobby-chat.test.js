'use strict';

/**
 * FOG Portal v233 — Two-Layer Co-Op Communication (Tactical Callouts + Ephemeral
 * Face-to-Face Verified Squad Chat), Leader Controls Policy API, Exact 31 Tables,
 * Exact 3 Obby Imports & fog-portal-v238 Parity
 * test/v233-coop-tactical-callouts-and-verified-lobby-chat.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const sqlite3 = require('sqlite3');
const WebSocket = require('ws');

const fsp = fs.promises;
const ROOT = path.resolve(__dirname, '..');

const { initEmberHavenSchema } = require(path.join(ROOT, 'lib', 'ember-haven-schema'));
const { initKoinoniaSchema } = require(path.join(ROOT, 'lib', 'koinonia-schema'));
const { resolveKoinoniaActor, createGuestSession, GUEST_COOKIE_NAME } = require(path.join(ROOT, 'lib', 'koinonia-guest'));
const {
    loadFeatureFlagsFromDb,
    loadKoinoniaAccessModeFromDb,
    loadUserAccessScopesFromDb,
    hasFeaturePreviewPermission,
    canAccessFeature,
    canEnterKoinonia
} = require(path.join(ROOT, 'lib', 'koinonia-features'));
const {
    createKoinoniaDawnbreakWsServer,
    DAWNBREAK_WS_PATH
} = require(path.join(ROOT, 'lib', 'koinonia-dawnbreak-ws'));
const {
    createKoinoniaSportsWsServer,
    SPORTS_WS_PATH
} = require(path.join(ROOT, 'lib', 'koinonia-sports-ws'));
const {
    createKoinoniaSummitWsServer,
    SUMMIT_WS_PATH
} = require(path.join(ROOT, 'lib', 'koinonia-summit-ws'));
const {
    TACTICAL_CALLOUTS_BY_MODE,
    SQUAD_CHAT_MAX_LENGTH,
    validateSquadChatMessage
} = require(path.join(ROOT, 'lib', 'koinonia-coop-chat'));
const { mountKoinoniaRoutes } = require(path.join(ROOT, 'routes', 'koinonia'));
const { mountKoinoniaPublicRoutes } = require(path.join(ROOT, 'routes', 'koinonia-public'));
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require(path.join(ROOT, 'lib', 'help-faq'));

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

        ws.nextMessage = (pred = () => true, timeoutMs = 4500) => {
            const idx = queue.findIndex(pred);
            if (idx >= 0) return Promise.resolve(queue.splice(idx, 1)[0]);
            return new Promise((res, rej) => {
                const timer = setTimeout(() => {
                    const pos = waiters.findIndex((w) => w.timer === timer);
                    if (pos >= 0) waiters.splice(pos, 1);
                    rej(new Error('Timed out waiting for WS message'));
                }, timeoutMs);
                if (typeof timer.unref === 'function') timer.unref();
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

async function createV233TestDb() {
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v233-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const db = new sqlite3.Database(dbPath);
    await runSql(db, 'PRAGMA foreign_keys = ON');
    await runSql(db, `CREATE TABLE youth (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        age INTEGER,
        birthday TEXT,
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
    await runSql(db, `CREATE TABLE attendance (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        youth_id INTEGER,
        event_id INTEGER,
        is_walkin INTEGER DEFAULT 0,
        checked_in_at TEXT,
        UNIQUE(youth_id, event_id)
    )`);
    await initEmberHavenSchema(db);
    await initKoinoniaSchema(db);
    return { db, tmpDir };
}

async function startV233Server(db, memberByToken = new Map()) {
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
        getManilaTime: () => '2026-12-30 20:00:00'
    });
    mountKoinoniaPublicRoutes(app, {
        db,
        requireAuth,
        loadOptionalAuthorizationContext,
        getLiveMemberPresenceEntries: koinoniaHandle.getLiveMemberPresenceEntries
    });

    const httpServer = http.createServer(app);
    const sharedWsDeps = {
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
    };
    const dawnbreakWs = createKoinoniaDawnbreakWsServer(sharedWsDeps);
    const sportsWs = createKoinoniaSportsWsServer(sharedWsDeps);
    const summitWs = createKoinoniaSummitWsServer(sharedWsDeps);

    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const port = httpServer.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;

    return {
        app,
        httpServer,
        dawnbreakWs,
        sportsWs,
        summitWs,
        baseUrl,
        dawnbreakUrl: `ws://127.0.0.1:${port}${DAWNBREAK_WS_PATH}`,
        sportsUrl: `ws://127.0.0.1:${port}${SPORTS_WS_PATH}`,
        summitUrl: `ws://127.0.0.1:${port}${SUMMIT_WS_PATH}`,
        async close() {
            await dawnbreakWs.close();
            await sportsWs.close();
            await summitWs.close();
            await new Promise((resolve) => httpServer.close(resolve));
        }
    };
}

// ============================================================================
// 1. REAL WEBSOCKET (ws) TACTICAL CALLOUTS & DYNAMIC FACE-TO-FACE SQUAD CHAT
// ============================================================================
test('v233 — 1. Real WebSocket (ws) Tactical Callouts & Dynamic Face-to-Face Squad Chat: policy RBAC, attendance threshold, profanity shield, 100-char limit, slow-mode, guest lock, adults_only & ephemeral room cleanup', async () => {
    const { db, tmpDir } = await createV233TestDb();

    // Seed events & members with different attendance counts and ages
    const ev1 = await runSql(db, `INSERT INTO events (name, event_date, time_start, venue) VALUES ('Saturday GiG 1', '2026-12-12', '16:00', 'FOG Center')`);
    const ev2 = await runSql(db, `INSERT INTO events (name, event_date, time_start, venue) VALUES ('Saturday GiG 2', '2026-12-19', '16:00', 'FOG Center')`);

    const yLeader = await runSql(db, `INSERT INTO youth (name, age, email, qr_code, affiliation_type) VALUES ('Pastor Celso Creer', 32, 'leader@v233.test', 'QR-L', 'fog_member')`);
    const yOneEvent = await runSql(db, `INSERT INTO youth (name, age, email, qr_code, affiliation_type) VALUES ('Mateo Cruz', 20, 'mateo@v233.test', 'QR-M', 'fog_member')`);
    const yTwoAdult = await runSql(db, `INSERT INTO youth (name, age, email, qr_code, affiliation_type) VALUES ('Sofia Reyes', 21, 'sofia@v233.test', 'QR-S', 'fog_member')`);
    const yTwoTeen = await runSql(db, `INSERT INTO youth (name, age, email, qr_code, affiliation_type) VALUES ('Lucas Tan', 16, 'lucas@v233.test', 'QR-T', 'fog_member')`);

    // 1 attendance for Mateo; 2 attendances for Sofia & Lucas
    await runSql(db, `INSERT INTO attendance (youth_id, event_id, checked_in_at) VALUES (?, ?, '2026-12-12 16:00:00')`, [yOneEvent.lastID, ev1.lastID]);
    await runSql(db, `INSERT INTO attendance (youth_id, event_id, checked_in_at) VALUES (?, ?, '2026-12-12 16:00:00')`, [yTwoAdult.lastID, ev1.lastID]);
    await runSql(db, `INSERT INTO attendance (youth_id, event_id, checked_in_at) VALUES (?, ?, '2026-12-19 16:00:00')`, [yTwoAdult.lastID, ev2.lastID]);
    await runSql(db, `INSERT INTO attendance (youth_id, event_id, checked_in_at) VALUES (?, ?, '2026-12-12 16:00:00')`, [yTwoTeen.lastID, ev1.lastID]);
    await runSql(db, `INSERT INTO attendance (youth_id, event_id, checked_in_at) VALUES (?, ?, '2026-12-19 16:00:00')`, [yTwoTeen.lastID, ev2.lastID]);

    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'Mat', '2026-12-30')`, [yOneEvent.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'Sof', '2026-12-30')`, [yTwoAdult.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'Luke', '2026-12-30')`, [yTwoTeen.lastID]);

    const guest = await createGuestSession(db, { displayName: 'Miko' });
    const guestCookie = `${GUEST_COOKIE_NAME}=${guest.rawToken}`;

    const memberByToken = new Map([
        ['tok-leader', { userId: 1, youthId: yLeader.lastID, username: 'leader', role: 'admin', permissions: ['manage_koinonia_features', 'access_shepherd_lead'], member: { id: yLeader.lastID, name: 'Pastor Celso Creer' } }],
        ['tok-one', { userId: 2, youthId: yOneEvent.lastID, username: 'mateo', role: 'member', permissions: [], member: { id: yOneEvent.lastID, name: 'Mateo Cruz' } }],
        ['tok-adult', { userId: 3, youthId: yTwoAdult.lastID, username: 'sofia', role: 'member', permissions: [], member: { id: yTwoAdult.lastID, name: 'Sofia Reyes' } }],
        ['tok-teen', { userId: 4, youthId: yTwoTeen.lastID, username: 'lucas', role: 'member', permissions: [], member: { id: yTwoTeen.lastID, name: 'Lucas Tan' } }]
    ]);

    const srv = await startV233Server(db, memberByToken);
    let wsAdult = null;
    let wsOne = null;
    let wsTeen = null;
    let wsGuest = null;

    try {
        // 1A. Default policy is OFF / minEvents = 1; ordinary member gets 403 on PUT /api/koinonia/settings/policy
        const getPol = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/settings/policy', {
            headers: { Cookie: 'fog_member_sid=tok-adult' }
        });
        assert.equal(getPol.status, 200);
        assert.equal(getPol.json.squadChatMode, 'off');
        assert.equal(getPol.json.squadChatMinEvents, 1);

        const forbidPut = await httpJson(srv.baseUrl, 'PUT', '/api/koinonia/settings/policy', {
            headers: { Cookie: 'fog_member_sid=tok-adult' },
            body: { squadChatMode: 'verified_all', squadChatMinEvents: 2 }
        });
        assert.equal(forbidPut.status, 403, 'Non-leader must get 403 on PUT /api/koinonia/settings/policy');

        const badModePut = await httpJson(srv.baseUrl, 'PUT', '/api/koinonia/settings/policy', {
            headers: { Cookie: 'fog_member_sid=tok-leader' },
            body: { squadChatMode: 'global_open', squadChatMinEvents: 2 }
        });
        assert.equal(badModePut.status, 400, 'Invalid squadChatMode must return 400');

        const badMinPut = await httpJson(srv.baseUrl, 'PUT', '/api/koinonia/settings/policy', {
            headers: { Cookie: 'fog_member_sid=tok-leader' },
            body: { squadChatMode: 'verified_all', squadChatMinEvents: 15 }
        });
        assert.equal(badMinPut.status, 400, 'Out-of-range squadChatMinEvents must return 400');

        // 1B. Connect to Dawnbreak WS while mode = 'off' -> tactical_callout works, unknown callout rejected, squad_chat returns SQUAD_CHAT_DISABLED
        wsAdult = await connectWs(srv.dawnbreakUrl, 'fog_member_sid=tok-adult');
        await wsAdult.nextMessage((m) => m.type === 'welcome');
        wsOne = await connectWs(srv.dawnbreakUrl, 'fog_member_sid=tok-one');
        await wsOne.nextMessage((m) => m.type === 'welcome');

        wsAdult.send(JSON.stringify({ type: 'create_room', mode: 'coop', dayNumber: 1 }));
        const joinAdult = await wsAdult.nextMessage((m) => m.type === 'room_joined');
        assert.equal(joinAdult.squadChatEligibility.eligible, false);
        assert.equal(joinAdult.squadChatEligibility.reasonCode, 'SQUAD_CHAT_DISABLED');

        wsOne.send(JSON.stringify({ type: 'join_room', code: joinAdult.code }));
        const joinOne = await wsOne.nextMessage((m) => m.type === 'room_joined');
        assert.equal(joinOne.squadChatEligibility.reasonCode, 'SQUAD_CHAT_DISABLED');
        const stateAfterOne = await wsAdult.nextMessage((m) => m.type === 'room_state');
        assert.ok(stateAfterOne.squadChatEligibility, 'room_state must carry squadChatEligibility');
        assert.equal(JSON.stringify(stateAfterOne).includes('youthId'), false, 'Zero youthId PII on WS frames');
        assert.equal(JSON.stringify(stateAfterOne).includes('Reyes'), false, 'Zero real surname PII on WS frames');

        // Layer 1 Tactical Callout broadcast + FREE_TEXT_FORBIDDEN on unknown callout
        wsAdult.send(JSON.stringify({ type: 'tactical_callout', callout: 'Step on your pad!' }));
        const coRecv = await wsOne.nextMessage((m) => m.type === 'tactical_callout');
        assert.equal(coRecv.displayName, 'Sof');
        assert.equal(coRecv.callout, 'Step on your pad!');
        assert.equal(JSON.stringify(coRecv).includes('youthId'), false);

        wsAdult.send(JSON.stringify({ type: 'tactical_callout', callout: 'Unlisted custom callout!' }));
        const coErr = await wsAdult.nextMessage((m) => m.type === 'error');
        assert.equal(coErr.code, 'FREE_TEXT_FORBIDDEN');

        // Layer 2 squad_chat blocked when mode = 'off'
        wsAdult.send(JSON.stringify({ type: 'squad_chat', text: 'Hello squad!' }));
        const offErr = await wsAdult.nextMessage((m) => m.type === 'error');
        assert.equal(offErr.code, 'SQUAD_CHAT_DISABLED');

        // 1C. Leader enables verified_all with squadChatMinEvents = 2
        const enablePut = await httpJson(srv.baseUrl, 'PUT', '/api/koinonia/settings/policy', {
            headers: { Cookie: 'fog_member_sid=tok-leader' },
            body: { squadChatMode: 'verified_all', squadChatMinEvents: 2 }
        });
        assert.equal(enablePut.status, 200);
        assert.equal(enablePut.json.squadChatMode, 'verified_all');
        assert.equal(enablePut.json.squadChatMinEvents, 2);

        // User with 1 attendance gets FACE_TO_FACE_REQUIRED (remainingEvents: 1)
        wsOne.send(JSON.stringify({ type: 'squad_chat', text: 'Can I chat yet?' }));
        const f2fErr = await wsOne.nextMessage((m) => m.type === 'error');
        assert.equal(f2fErr.code, 'FACE_TO_FACE_REQUIRED');
        assert.equal(f2fErr.eligibility.attendedCount, 1);
        assert.equal(f2fErr.eligibility.minEvents, 2);
        assert.equal(f2fErr.eligibility.remainingEvents, 1);

        // Guest joins room and is ALWAYS blocked with GUEST_CHAT_LOCKED
        wsGuest = await connectWs(srv.dawnbreakUrl, guestCookie);
        await wsGuest.nextMessage((m) => m.type === 'welcome');
        wsGuest.send(JSON.stringify({ type: 'join_room', code: joinAdult.code }));
        const joinGuest = await wsGuest.nextMessage((m) => m.type === 'room_joined');
        assert.equal(joinGuest.squadChatEligibility.eligible, false);
        assert.equal(joinGuest.squadChatEligibility.reasonCode, 'GUEST_CHAT_LOCKED');

        wsGuest.send(JSON.stringify({ type: 'squad_chat', text: 'Guest trying to chat' }));
        const guestErr = await wsGuest.nextMessage((m) => m.type === 'error');
        assert.equal(guestErr.code, 'GUEST_CHAT_LOCKED');

        // User with 2 attendances sends clean squad_chat message -> broadcast to room (zero PII)
        wsAdult.send(JSON.stringify({ type: 'squad_chat', text: '  Ready   for   goal 2!  ' }));
        const chatMsg = await wsOne.nextMessage((m) => m.type === 'squad_chat');
        assert.equal(chatMsg.displayName, 'Sof');
        assert.equal(chatMsg.text, 'Ready for goal 2!');
        assert.ok(chatMsg.id);
        assert.equal(JSON.stringify(chatMsg).includes('youthId'), false);
        assert.equal(JSON.stringify(chatMsg).includes('portalName'), false);
        assert.equal(srv.dawnbreakWs.getRoomEphemeralChatCount(joinAdult.code), 1);

        // Immediate second message hits 2.5s slow-mode cooldown
        wsAdult.send(JSON.stringify({ type: 'squad_chat', text: 'Spam right away' }));
        const slowErr = await wsAdult.nextMessage((m) => m.type === 'error');
        assert.equal(slowErr.code, 'CHAT_SLOW_MODE');

        // Teen with 2 attendances joins while mode='verified_all': test profanity shield & 100-char limit!
        wsTeen = await connectWs(srv.dawnbreakUrl, 'fog_member_sid=tok-teen');
        await wsTeen.nextMessage((m) => m.type === 'welcome');
        wsTeen.send(JSON.stringify({ type: 'join_room', code: joinAdult.code }));
        const joinTeen = await wsTeen.nextMessage((m) => m.type === 'room_joined');
        assert.equal(joinTeen.squadChatEligibility.eligible, true);

        // 101-character message rejected with MESSAGE_TOO_LONG
        wsTeen.send(JSON.stringify({ type: 'squad_chat', text: 'A'.repeat(SQUAD_CHAT_MAX_LENGTH + 1) }));
        const lenErr = await wsTeen.nextMessage((m) => m.type === 'error');
        assert.equal(lenErr.code, 'MESSAGE_TOO_LONG');

        // English, Tagalog, and Cebuano profanity blocked with CHAT_MODERATION_BLOCKED
        wsTeen.send(JSON.stringify({ type: 'squad_chat', text: 'putangina mo' }));
        const modErr1 = await wsTeen.nextMessage((m) => m.type === 'error');
        assert.equal(modErr1.code, 'CHAT_MODERATION_BLOCKED');

        wsTeen.send(JSON.stringify({ type: 'squad_chat', text: 'yawa piste ka' }));
        const modErr2 = await wsTeen.nextMessage((m) => m.type === 'error');
        assert.equal(modErr2.code, 'CHAT_MODERATION_BLOCKED');

        assert.equal(validateSquadChatMessage('f u c k you').code, 'CHAT_MODERATION_BLOCKED');
        assert.equal(validateSquadChatMessage('Nice teamwork everyone!').ok, true);

        // 1D. Leader switches mode to adults_only -> Teen (16yo) gets SQUAD_CHAT_ADULTS_ONLY!
        const adultOnlyPut = await httpJson(srv.baseUrl, 'PUT', '/api/koinonia/settings/policy', {
            headers: { Cookie: 'fog_member_sid=tok-leader' },
            body: { squadChatMode: 'adults_only', squadChatMinEvents: 2 }
        });
        assert.equal(adultOnlyPut.status, 200);
        assert.equal(adultOnlyPut.json.squadChatMode, 'adults_only');

        wsTeen.send(JSON.stringify({ type: 'squad_chat', text: 'Teen trying in adults_only' }));
        const teenErr = await wsTeen.nextMessage((m) => m.type === 'error');
        assert.equal(teenErr.code, 'SQUAD_CHAT_ADULTS_ONLY');

        // 1E. Ephemeral cleanup: leaving closes room and wipes in-memory messages completely (zero SQLite table!)
        const roomCode = joinAdult.code;
        for (const sock of [wsAdult, wsOne, wsGuest, wsTeen]) {
            sock.send(JSON.stringify({ type: 'leave_room' }));
            await sock.nextMessage((m) => m.type === 'room_left');
        }
        assert.equal(srv.dawnbreakWs.getActiveRoomCount(), 0);
        assert.equal(srv.dawnbreakWs.getRoomEphemeralChatCount(roomCode), 0, 'Ephemeral room chat must vanish on room close');
    } finally {
        for (const s of [wsAdult, wsOne, wsTeen, wsGuest]) {
            if (s) s.terminate();
        }
        await srv.close();
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// ============================================================================
// 2. LEGACY FREE_TEXT_FORBIDDEN, EXACT 31 TABLES & EXACT 3 OBBY IMPORTS PROOF
// ============================================================================
test('v233 — 2. Legacy preset_cheer FREE_TEXT_FORBIDDEN across Sports/Dawnbreak/Summit WS, Exact 31 koinonia_* SQLite tables & Exact 3 Obby ESM imports', async () => {
    const { db, tmpDir } = await createV233TestDb();
    const y1 = await runSql(db, `INSERT INTO youth (name, age, email, qr_code, affiliation_type) VALUES ('Sofia Reyes', 21, 'sofia@v233.test', 'QR-1', 'fog_member')`);
    const y2 = await runSql(db, `INSERT INTO youth (name, age, email, qr_code, affiliation_type) VALUES ('Joshua Lim', 21, 'josh@v233.test', 'QR-2', 'fog_member')`);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'Sof', '2026-12-30')`, [y1.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'Josh', '2026-12-30')`, [y2.lastID]);

    const memberByToken = new Map([
        ['tok-1', { userId: 11, youthId: y1.lastID, username: 'sofia', role: 'member', permissions: [], member: { id: y1.lastID, name: 'Sofia Reyes' } }],
        ['tok-2', { userId: 12, youthId: y2.lastID, username: 'josh', role: 'member', permissions: [], member: { id: y2.lastID, name: 'Joshua Lim' } }]
    ]);

    const srv = await startV233Server(db, memberByToken);
    const sockets = [];

    try {
        // 2A. Exact 31 koinonia_* SQLite tables (ZERO new tables!) + 2 additive columns on koinonia_screentime_settings
        const tables = await allSql(db, `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC`);
        assert.equal(tables.length, 31, `Must preserve exact 31 koinonia_* SQLite tables (found ${tables.length})`);
        const stCols = await allSql(db, `PRAGMA table_info(koinonia_screentime_settings)`);
        const stColNames = new Set(stCols.map((c) => c.name));
        assert.ok(stColNames.has('squad_chat_mode'), 'koinonia_screentime_settings must have squad_chat_mode');
        assert.ok(stColNames.has('squad_chat_min_events'), 'koinonia_screentime_settings must have squad_chat_min_events');

        // 2B. Exact 3 top-level static ESM imports in public/js/koinonia-obby-core.js
        const obbySrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-obby-core.js'), 'utf8');
        const obbyImports = obbySrc.match(/^\s*import\s+.+from\s+['"][^'"]+['"];?/gm) || [];
        assert.equal(obbyImports.length, 3, `koinonia-obby-core.js MUST preserve exact 3 top-level ESM imports (found ${obbyImports.length})`);

        // 2C. Verify Sports, Dawnbreak, and Summit WS servers all enforce FREE_TEXT_FORBIDDEN on preset_cheer + allow valid tactical_callout
        const checks = [
            {
                name: 'dawnbreak',
                url: srv.dawnbreakUrl,
                createMsg: { type: 'create_room', mode: 'coop', dayNumber: 1 },
                validCallout: TACTICAL_CALLOUTS_BY_MODE.dawnbreak[0]
            },
            {
                name: 'sports',
                url: srv.sportsUrl,
                createMsg: { type: 'create_room', sportSlug: 'pickleball', mode: '2v2' },
                validCallout: TACTICAL_CALLOUTS_BY_MODE.sports[0]
            },
            {
                name: 'summit',
                url: srv.summitUrl,
                createMsg: { type: 'create_room', courseSlug: 'sky-ridge-run', tier: 'bronze' },
                validCallout: TACTICAL_CALLOUTS_BY_MODE.summit[0]
            }
        ];

        for (const c of checks) {
            const s1 = await connectWs(c.url, 'fog_member_sid=tok-1');
            const s2 = await connectWs(c.url, 'fog_member_sid=tok-2');
            sockets.push(s1, s2);
            await s1.nextMessage((m) => m.type === 'welcome');
            await s2.nextMessage((m) => m.type === 'welcome');

            s1.send(JSON.stringify(c.createMsg));
            const j1 = await s1.nextMessage((m) => m.type === 'room_joined');
            s2.send(JSON.stringify({ type: 'join_room', code: j1.code }));
            await s2.nextMessage((m) => m.type === 'room_joined');

            // Valid tactical callout broadcasts cleanly
            s1.send(JSON.stringify({ type: 'tactical_callout', callout: c.validCallout }));
            const gotCo = await s2.nextMessage((m) => m.type === 'tactical_callout');
            assert.equal(gotCo.callout, c.validCallout, `${c.name}: valid tactical_callout must broadcast`);

            // Custom preset_cheer MUST still return FREE_TEXT_FORBIDDEN
            s1.send(JSON.stringify({ type: 'preset_cheer', cheer: 'Arbitrary free text in preset_cheer' }));
            const errCheer = await s1.nextMessage((m) => m.type === 'error');
            assert.equal(errCheer.code, 'FREE_TEXT_FORBIDDEN', `${c.name}: preset_cheer must still enforce FREE_TEXT_FORBIDDEN`);

            // Forbidden text field on non-squad_chat frame MUST still return FREE_TEXT_FORBIDDEN
            s1.send(JSON.stringify({ type: 'set_ready', ready: true, text: 'Sneaky text field' }));
            const errField = await s1.nextMessage((m) => m.type === 'error');
            assert.equal(errField.code, 'FREE_TEXT_FORBIDDEN', `${c.name}: forbidden text field on non-squad_chat frame must return FREE_TEXT_FORBIDDEN`);
        }
    } finally {
        for (const s of sockets) s.terminate();
        await srv.close();
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// ============================================================================
// 3. FRONTEND HOOKS, XSS SAFETY & v233 PARITY PROOF
// ============================================================================
test('v233 — 3. Frontend Tactical Callout & Squad Chat hooks, escapeHtml() XSS safety, v189 CSS guardrail, Clean Copy & fog-portal-v238 parity', () => {
    const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const playHtml = fs.readFileSync(path.join(ROOT, 'public', 'play.html'), 'utf8');
    const playJoinHtml = fs.readFileSync(path.join(ROOT, 'public', 'play-join.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'index.html'), 'utf8');
    const faqJs = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'faq.js'), 'utf8');
    const ehJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const ehCss = fs.readFileSync(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    const dbJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-dawnbreak-3d.js'), 'utf8');
    const sfJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-sports-fest.js'), 'utf8');
    const spJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-sports.js'), 'utf8');
    const obbyJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-obby-core.js'), 'utf8');

    // 3A. Leader Controls Squad Chat Policy card hooks in ember-haven-3d.js
    assert.ok(ehJs.includes('data-eh-squad-chat-policy-form="1"'), 'Leader Controls must render Squad Chat Policy form');
    assert.ok(ehJs.includes('/api/koinonia/settings/policy'), 'Leader Controls must submit to /api/koinonia/settings/policy');
    assert.ok(ehJs.includes('💬 Co-Op Squad Chat Policy'), 'Leader Controls must title the card Co-Op Squad Chat Policy');
    assert.ok(ehJs.includes('data-eh-squad-chat-preset='), 'Leader Controls must provide quick check-in threshold presets');

    // 3B. Tactical Callout, Squad Chat lock/mute hooks & escapeHtml() across all 4 multiplayer JS modules
    for (const [label, src, toggleHook, muteHook, calloutHook] of [
        ['koinonia-dawnbreak-3d.js', dbJs, 'data-kdb-squad-chat-toggle', 'data-kdb-squad-chat-mute', 'data-kdb-send-callout'],
        ['koinonia-sports-fest.js', sfJs, 'data-ksf-squad-chat-toggle', 'data-ksf-squad-chat-mute', 'data-ksf-callout'],
        ['koinonia-sports.js', spJs, 'toggle-squad-chat', 'data-ks-squad-chat-mute', 'data-ks-callout'],
        ['koinonia-obby-core.js', obbyJs, 'race-toggle-squad-chat', 'race-mute-squad-chat', 'race-send-callout']
    ]) {
        assert.ok(src.includes(toggleHook), `${label} must include Squad Chat toggle hook`);
        assert.ok(src.includes(muteHook), `${label} must include 1-tap Mute Room Chat hook`);
        assert.ok(src.includes(calloutHook), `${label} must include Tactical Callout button hook`);
        assert.ok(src.includes('⚡ Tactical Callouts'), `${label} must label Tactical Callouts section`);
        assert.ok(src.includes('FACE_TO_FACE_REQUIRED'), `${label} must render Face-to-Face progress curiosity card`);
        assert.ok(src.includes('escapeHtml(m.text'), `${label} must escape incoming squad chat messages via escapeHtml()`);
        assert.equal(/\bon(?:click|change|input|submit)=/i.test(src), false, `${label} must have zero inline event handlers`);
    }

    // 3C. SW, Asset & FAQ v233 Parity (zero stale ?v=232 refs)
    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v238';"), 'public/sw.js must use fog-portal-v238');
    assert.equal(sw.includes('?v=232'), false, 'public/sw.js must have zero stale ?v=232 refs');
    assert.equal(indexHtml.includes('?v=232'), false, 'public/index.html must have zero stale ?v=232 refs');
    assert.equal(playHtml.includes('?v=232'), false, 'public/play.html must have zero stale ?v=232 refs');
    assert.equal(playJoinHtml.includes('?v=232'), false, 'public/play-join.html must have zero stale ?v=232 refs');
    assert.equal(FAQ_ASSET_VERSION, '238', 'FAQ_ASSET_VERSION must be 233');
    assert.ok(faqJs.includes('?v=238'), 'public/faq/faq.js must reference ?v=238');
    assert.ok(faqHtml.includes('Synced · v238'), 'public/faq/index.html must display Synced · v238');
    assert.ok(faqHtml.includes('growth-koinonia-v233-coop-communication'), 'FAQ must include v233 Two-Layer Co-Op Communication guide');
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must match renderFaqPageHtml() byte-for-byte');

    // Clean Copy check on new v233 FAQ entry: zero unnecessary "3D" labels
    const v233FaqSlice = faqHtml.slice(faqHtml.indexOf('growth-koinonia-v233-coop-communication'), faqHtml.indexOf('growth-koinonia-v233-coop-communication') + 2200);
    assert.equal(/\b3D\b/.test(v233FaqSlice), false, 'New v233 FAQ entry must avoid unnecessary "3D" labels');

    const jsDir = path.join(ROOT, 'public', 'js');
    for (const f of fs.readdirSync(jsDir).filter((n) => n.endsWith('.js'))) {
        const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
        assert.equal(src.includes('?v=232'), false, `public/js/${f} must have zero stale ?v=232 imports`);
    }

    // 3D. v189 CSS Guardrail intact
    const landIdx = ehCss.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0, 'ember-haven-3d.css must contain landscape 540px media query');
    assert.equal(
        ehCss.slice(landIdx).includes('margin-left: auto'),
        false,
        'v189 CSS guardrail: zero margin-left: auto allowed after @media (orientation: landscape) and (max-height: 540px)'
    );
});
