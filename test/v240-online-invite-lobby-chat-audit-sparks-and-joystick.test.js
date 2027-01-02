'use strict';

/**
 * FOG Portal v240 — Live Online Party/Co-Op/Duel Invite Lobby & Verified Lobby Chat,
 * Leader-Only Chat Safety Audit Log (coop_chat_audit_logs) & Universal Christian Youth Profanity Filter,
 * Clickable Sparks Counter Pill & Points Explainer Modal, Joystick Layer/Auto-Hide Fix,
 * Dawnbreak Wide/Short Collapsible HUD & Full fog-portal-v252 Parity
 *
 * test/v240-online-invite-lobby-chat-audit-sparks-and-joystick.test.js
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
const { resolveKoinoniaActor } = require(path.join(ROOT, 'lib', 'koinonia-guest'));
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
    evaluateChatSafety,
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

function openSseClient(baseUrl, urlPath, cookieHeader = '') {
    return new Promise((resolve, reject) => {
        const u = new URL(urlPath, baseUrl);
        const events = [];
        const waiters = [];
        let buf = '';

        const req = http.request({
            method: 'GET',
            hostname: u.hostname,
            port: u.port,
            path: u.pathname + u.search,
            headers: {
                Accept: 'text/event-stream',
                ...(cookieHeader ? { Cookie: cookieHeader } : {})
            }
        }, (res) => {
            res.setEncoding('utf8');
            res.on('data', (chunk) => {
                buf += chunk;
                const blocks = buf.split('\n\n');
                buf = blocks.pop();
                for (const block of blocks) {
                    const lines = block.split('\n').filter((l) => l && !l.startsWith(':'));
                    if (lines.length === 0) continue;
                    let evName = 'message';
                    let dataStr = '';
                    for (const line of lines) {
                        if (line.startsWith('event:')) evName = line.slice(6).trim();
                        else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
                    }
                    let data = null;
                    try { data = JSON.parse(dataStr); } catch (_e) { data = dataStr; }
                    const item = { event: evName, data };
                    let matched = false;
                    for (let i = 0; i < waiters.length; i += 1) {
                        if (waiters[i].pred(item)) {
                            const w = waiters.splice(i, 1)[0];
                            clearTimeout(w.timer);
                            w.resolve(item);
                            matched = true;
                            break;
                        }
                    }
                    if (!matched) events.push(item);
                }
            });

            resolve({
                status: res.statusCode,
                nextEvent(pred = () => true, timeoutMs = 4000) {
                    const idx = events.findIndex(pred);
                    if (idx >= 0) return Promise.resolve(events.splice(idx, 1)[0]);
                    return new Promise((resEv, rejEv) => {
                        const timer = setTimeout(() => {
                            const pos = waiters.findIndex((w) => w.timer === timer);
                            if (pos >= 0) waiters.splice(pos, 1);
                            rejEv(new Error('Timed out waiting for SSE event'));
                        }, timeoutMs);
                        if (typeof timer.unref === 'function') timer.unref();
                        waiters.push({ pred, resolve: resEv, timer });
                    });
                },
                close() {
                    try { req.destroy(); } catch (_e) {}
                    try { res.destroy(); } catch (_e) {}
                }
            });
        });
        req.on('error', reject);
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
        ws.once('error', (err) => reject(err));
    });
}

async function createV240TestDb() {
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v240-'));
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

async function startV240Server(db, memberByToken = new Map()) {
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
        getManilaTime: () => '2026-12-31 16:00:00'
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

    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const port = httpServer.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;
    return {
        app,
        httpServer,
        dawnbreakWs,
        baseUrl,
        dawnbreakUrl: `ws://127.0.0.1:${port}${DAWNBREAK_WS_PATH}`,
        async close() {
            await dawnbreakWs.close();
            await new Promise((resolve) => httpServer.close(resolve));
        }
    };
}

// ============================================================================
// 1. LIVE ONLINE INVITE LOBBY & VERIFIED LOBBY CHAT API PROOF
// ============================================================================
test('v240 — 1. Live Online Party/Co-Op/Duel Invite Lobby (Incognito Privacy, SSE Delivery, 1-Tap Respond) & Verified Lobby Chat', async () => {
    const { db, tmpDir } = await createV240TestDb();
    const ev1 = await runSql(db, `INSERT INTO events (name, event_date, time_start, venue) VALUES ('Saturday GiG', '2026-12-19', '16:00', 'FOG Center')`);
    const ev2 = await runSql(db, `INSERT INTO events (name, event_date, time_start, venue) VALUES ('Youth Night', '2026-12-26', '16:00', 'FOG Center')`);

    const yHost = await runSql(db, `INSERT INTO youth (name, age, email, qr_code, affiliation_type) VALUES ('Sofia Reyes', 21, 'sofia@v240.test', 'QR-H', 'fog_member')`);
    const yFriend = await runSql(db, `INSERT INTO youth (name, age, email, qr_code, affiliation_type) VALUES ('Mateo Cruz', 20, 'mateo@v240.test', 'QR-F', 'fog_member')`);
    const yIncog = await runSql(db, `INSERT INTO youth (name, age, email, qr_code, affiliation_type) VALUES ('Daniel Santos', 22, 'daniel@v240.test', 'QR-I', 'fog_member')`);
    const yLeader = await runSql(db, `INSERT INTO youth (name, age, email, qr_code, affiliation_type) VALUES ('Pastor Celso', 32, 'leader@v240.test', 'QR-L', 'fog_member')`);

    // 2 attendances for Sofia, 1 attendance for Mateo
    await runSql(db, `INSERT INTO attendance (youth_id, event_id, checked_in_at) VALUES (?, ?, '2026-12-19 16:00:00')`, [yHost.lastID, ev1.lastID]);
    await runSql(db, `INSERT INTO attendance (youth_id, event_id, checked_in_at) VALUES (?, ?, '2026-12-26 16:00:00')`, [yHost.lastID, ev2.lastID]);
    await runSql(db, `INSERT INTO attendance (youth_id, event_id, checked_in_at) VALUES (?, ?, '2026-12-19 16:00:00')`, [yFriend.lastID, ev1.lastID]);

    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, incognito_mode, updated_at) VALUES (?, 'Sof', 0, '2026-12-31')`, [yHost.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, incognito_mode, updated_at) VALUES (?, 'Mat', 0, '2026-12-31')`, [yFriend.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, incognito_mode, updated_at) VALUES (?, 'Dan', 1, '2026-12-31')`, [yIncog.lastID]);

    await runSql(db, `INSERT INTO koinonia_avatars (youth_id, robe_color, hair_style, hair_color, skin_tone, accessory, updated_at) VALUES (?, 'ocean-teal', 'curly', 'espresso', 'tone-2', 'guitar', '2026-12-31')`, [yFriend.lastID]);

    const memberByToken = new Map([
        ['tok-host', { userId: 10, youthId: yHost.lastID, username: 'sofia', role: 'member', permissions: [], member: { id: yHost.lastID, name: 'Sofia Reyes' } }],
        ['tok-friend', { userId: 11, youthId: yFriend.lastID, username: 'mateo', role: 'member', permissions: [], member: { id: yFriend.lastID, name: 'Mateo Cruz' } }],
        ['tok-incog', { userId: 12, youthId: yIncog.lastID, username: 'daniel', role: 'member', permissions: [], member: { id: yIncog.lastID, name: 'Daniel Santos' } }],
        ['tok-leader', { userId: 13, youthId: yLeader.lastID, username: 'leader', role: 'admin', permissions: ['manage_koinonia_features', 'view_koinonia_chat_logs'], member: { id: yLeader.lastID, name: 'Pastor Celso' } }]
    ]);

    const srv = await startV240Server(db, memberByToken);
    let sseHost = null;
    let sseFriend = null;

    try {
        // Put all 3 players online via presence heartbeat
        for (const tok of ['tok-host', 'tok-friend', 'tok-incog']) {
            const hb = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/presence', {
                headers: { Cookie: `fog_member_sid=${tok}` },
                body: { x: 1, z: 2, heading: 0, state: 'standing' }
            });
            assert.equal(hb.status, 200);
        }

        // 1A. GET /api/koinonia/lobby/online returns non-incognito peers with avatar portraits, excludes self & incognito, zero PII
        const onlineRes = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/lobby/online', {
            headers: { Cookie: 'fog_member_sid=tok-host' }
        });
        assert.equal(onlineRes.status, 200);
        assert.match(String(onlineRes.headers['cache-control'] || ''), /no-store/i);
        assert.equal(onlineRes.json.ok, true);
        assert.equal(onlineRes.json.players.length, 1, 'Only Mateo (non-incognito, non-self) should be visible');
        const mat = onlineRes.json.players[0];
        assert.equal(mat.ign, 'Mat');
        assert.equal(mat.youthId, yFriend.lastID);
        assert.equal(mat.avatar.robeColor, 'ocean-teal');
        assert.equal(mat.avatar.accessory, 'guitar');
        assert.equal(JSON.stringify(onlineRes.json).includes('Cruz'), false, 'Zero surname PII in /lobby/online');
        assert.equal(JSON.stringify(onlineRes.json).includes('Daniel'), false, 'Incognito user must never appear in /lobby/online');
        assert.equal(JSON.stringify(onlineRes.json).includes('Dan'), false, 'Incognito IGN must never appear in /lobby/online');

        // 1B. Reject incognito target, self target, invalid mode, and free-text custom message
        const incogInv = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/lobby/invite', {
            headers: { Cookie: 'fog_member_sid=tok-host' },
            body: { mode: 'pickleball', targetYouthIds: [yIncog.lastID] }
        });
        assert.equal(incogInv.status, 400);
        assert.equal(incogInv.json.code, 'TARGET_INCOGNITO');

        const selfInv = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/lobby/invite', {
            headers: { Cookie: 'fog_member_sid=tok-host' },
            body: { mode: 'pickleball', targetYouthIds: [yHost.lastID] }
        });
        assert.equal(selfInv.status, 400);
        assert.equal(selfInv.json.code, 'CANNOT_INVITE_SELF');

        const freeTextInv = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/lobby/invite', {
            headers: { Cookie: 'fog_member_sid=tok-host' },
            body: { mode: 'pickleball', targetActorKeys: [mat.actorKey], message: 'Meet me outside' }
        });
        assert.equal(freeTextInv.status, 400);
        assert.equal(freeTextInv.json.code, 'FREE_TEXT_FORBIDDEN');

        const badModeInv = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/lobby/invite', {
            headers: { Cookie: 'fog_member_sid=tok-host' },
            body: { mode: 'custom_chat_room', targetActorKeys: [mat.actorKey] }
        });
        assert.equal(badModeInv.status, 400);
        assert.equal(badModeInv.json.code, 'INVALID_LOBBY_MODE');

        // 1C. Open live SSE streams for host & friend, send invite, assert real-time party_invite + respond + party_invite_response
        sseHost = await openSseClient(srv.baseUrl, '/api/koinonia/public/presence/stream', 'fog_member_sid=tok-host');
        await sseHost.nextEvent((e) => e.event === 'snapshot');
        sseFriend = await openSseClient(srv.baseUrl, '/api/koinonia/public/presence/stream', 'fog_member_sid=tok-friend');
        await sseFriend.nextEvent((e) => e.event === 'snapshot');

        const sendInv = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/lobby/invite', {
            headers: { Cookie: 'fog_member_sid=tok-host' },
            body: { mode: 'pickleball', roomCode: 'PK24', subMode: '1v1', targetActorKeys: [mat.actorKey] }
        });
        assert.equal(sendInv.status, 200);
        assert.equal(sendInv.json.ok, true);
        assert.equal(sendInv.json.invite.mode, 'pickleball');
        assert.equal(sendInv.json.invite.roomCode, 'PK24');
        assert.equal(sendInv.json.sseDelivered, 1);

        const sseInvEvt = await sseFriend.nextEvent((e) => e.event === 'party_invite');
        assert.equal(sseInvEvt.data.invite.inviteId, sendInv.json.invite.inviteId);
        assert.equal(sseInvEvt.data.invite.hostIgn, 'Sof');
        assert.equal(sseInvEvt.data.invite.modeLabel, 'Coastal Pickleball');

        // Poll fallback also returns pending invite before response
        const friendPoll = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/lobby/online', {
            headers: { Cookie: 'fog_member_sid=tok-friend' }
        });
        assert.equal(friendPoll.status, 200);
        assert.equal(friendPoll.json.pendingInvites.length, 1);
        assert.equal(friendPoll.json.pendingInvites[0].inviteId, sendInv.json.invite.inviteId);

        // Friend accepts -> host gets SSE party_invite_response & friend gets exact room launch payload
        const respAccept = await httpJson(srv.baseUrl, 'POST', `/api/koinonia/lobby/invite/${sendInv.json.invite.inviteId}/respond`, {
            headers: { Cookie: 'fog_member_sid=tok-friend' },
            body: { action: 'accept' }
        });
        assert.equal(respAccept.status, 200);
        assert.equal(respAccept.json.status, 'accepted');
        assert.equal(respAccept.json.launch.mode, 'pickleball');
        assert.equal(respAccept.json.launch.roomCode, 'PK24');
        assert.equal(respAccept.json.launch.subMode, '1v1');

        const hostRespEvt = await sseHost.nextEvent((e) => e.event === 'party_invite_response');
        assert.equal(hostRespEvt.data.action, 'accept');
        assert.equal(hostRespEvt.data.responderIgn, 'Mat');

        // 1D. Verified Lobby Chat enforces Squad Chat policy & face-to-face check-in threshold
        const chatOff = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/lobby/chat', {
            headers: { Cookie: 'fog_member_sid=tok-host' },
            body: { roomCode: 'PK24', text: 'Ready to play?' }
        });
        assert.equal(chatOff.status, 403);
        assert.equal(chatOff.json.code, 'SQUAD_CHAT_DISABLED');

        // Leader enables verified_all with minEvents = 2
        const polRes = await httpJson(srv.baseUrl, 'PUT', '/api/koinonia/settings/policy', {
            headers: { Cookie: 'fog_member_sid=tok-leader' },
            body: { squadChatMode: 'verified_all', squadChatMinEvents: 2 }
        });
        assert.equal(polRes.status, 200);

        // Friend with 1 attendance gets FACE_TO_FACE_REQUIRED
        const chatOneEvent = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/lobby/chat', {
            headers: { Cookie: 'fog_member_sid=tok-friend' },
            body: { roomCode: 'PK24', text: 'Hi squad!' }
        });
        assert.equal(chatOneEvent.status, 403);
        assert.equal(chatOneEvent.json.code, 'FACE_TO_FACE_REQUIRED');
        assert.equal(chatOneEvent.json.eligibility.remainingEvents, 1);

        // Host with 2 attendances can send clean lobby chat
        const chatClean = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/lobby/chat', {
            headers: { Cookie: 'fog_member_sid=tok-host' },
            body: { roomCode: 'PK24', text: 'Blessings team, see you in class and fellowship!' }
        });
        assert.equal(chatClean.status, 200);
        assert.equal(chatClean.json.message.displayName, 'Sof');

        const chatGet = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/lobby/chat?roomCode=PK24', {
            headers: { Cookie: 'fog_member_sid=tok-host' }
        });
        assert.equal(chatGet.status, 200);
        assert.equal(chatGet.json.messages.length, 1);
    } finally {
        if (sseHost) sseHost.close();
        if (sseFriend) sseFriend.close();
        await srv.close();
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// ============================================================================
// 2. LEADER-ONLY CHAT AUDIT LOG & UNIVERSAL PROFANITY FILTER PROOF
// ============================================================================
test('v240 — 2. Universal Christian Youth Profanity Filter (EN/TL/CEB + Evasions + Zero False Positives), coop_chat_audit_logs, Leader RBAC & Exact 31 koinonia_* Tables', async () => {
    // 2A. Direct unit checks for English, Tagalog, Cebuano, spaced, leetspeak, stretched repeats, and harmless words
    const mustFlag = [
        'fuck you',
        'f.u.c.k off',
        'f4ck this',
        'fuuuuck',
        'sh1t happens',
        'b1tch please',
        'dumb a55',
        'p u t a',
        'putangina mo',
        'g4go ka',
        'tanga bobo ulol',
        'tarantado pakyu leche',
        'piste pisti y4w4',
        'yaaaawa atay buang boang',
        'bilat oten iyot kantot',
        'kupal hinayupak punyeta'
    ];
    for (const phrase of mustFlag) {
        const res = evaluateChatSafety(phrase);
        assert.equal(res.flagged, true, `Expected restricted phrase to be flagged: "${phrase}"`);
        assert.ok(res.matchedTerms.length >= 1, `Expected matchedTerms for "${phrase}"`);
        assert.ok(res.censoredMessage.includes('***'), `Expected censoredMessage to mask "${phrase}" with ***`);
        assert.equal(validateSquadChatMessage(phrase).code, 'CHAT_MODERATION_BLOCKED');
    }

    const mustAllow = [
        'See you in class tomorrow!',
        'Walk on the grass and pass the ball!',
        'God bless our fellowship!',
        'Hello everyone, bring your compass!',
        'Do not assume, let us pray together.',
        'Put a lantern beside the pier!'
    ];
    for (const phrase of mustAllow) {
        const res = evaluateChatSafety(phrase);
        assert.equal(res.flagged, false, `Harmless everyday/faith sentence must NOT be flagged: "${phrase}" (matched: ${JSON.stringify(res.matchedTerms)})`);
        assert.equal(validateSquadChatMessage(phrase).ok, true);
    }

    // 2B. End-to-end DB audit log + WS + Lobby Chat + strict Leader RBAC + exact 31 koinonia_* tables
    const { db, tmpDir } = await createV240TestDb();
    const ev1 = await runSql(db, `INSERT INTO events (name, event_date, time_start, venue) VALUES ('GiG', '2026-12-19', '16:00', 'FOG Center')`);
    const yMember = await runSql(db, `INSERT INTO youth (name, age, email, qr_code, affiliation_type) VALUES ('Lucas Tan', 19, 'lucas@v240.test', 'QR-M', 'fog_member')`);
    const yLeader = await runSql(db, `INSERT INTO youth (name, age, email, qr_code, affiliation_type) VALUES ('Ate Grace', 28, 'grace@v240.test', 'QR-L', 'fog_member')`);
    const ySuper = await runSql(db, `INSERT INTO youth (name, age, email, qr_code, affiliation_type) VALUES ('Pastor Celso', 34, 'super@v240.test', 'QR-S', 'fog_member')`);
    await runSql(db, `INSERT INTO attendance (youth_id, event_id, checked_in_at) VALUES (?, ?, '2026-12-19 16:00:00')`, [yMember.lastID, ev1.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, updated_at) VALUES (?, 'Luke', '2026-12-31')`, [yMember.lastID]);

    const memberByToken = new Map([
        ['tok-member', { userId: 21, youthId: yMember.lastID, username: 'lucas', role: 'member', permissions: [], member: { id: yMember.lastID, name: 'Lucas Tan' } }],
        ['tok-leader', { userId: 22, youthId: yLeader.lastID, username: 'grace', role: 'admin', permissions: ['view_koinonia_chat_logs'], member: { id: yLeader.lastID, name: 'Ate Grace' } }],
        ['tok-super', { userId: 23, youthId: ySuper.lastID, username: 'super', role: 'superadmin', permissions: ['manage_koinonia_features'], member: { id: ySuper.lastID, name: 'Pastor Celso' } }]
    ]);

    const srv = await startV240Server(db, memberByToken);
    let wsMember = null;

    try {
        // Exact 31 koinonia_* tables + 1 separate coop_chat_audit_logs table
        const koinoniaTables = await allSql(db, `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC`);
        assert.equal(koinoniaTables.length, 31, `Must preserve exact 31 koinonia_* SQLite tables (found ${koinoniaTables.length})`);
        const auditTables = await allSql(db, `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'coop_chat_audit_logs'`);
        assert.equal(auditTables.length, 1, 'coop_chat_audit_logs table must exist');

        // Enable verified_all (minEvents = 1)
        const en = await httpJson(srv.baseUrl, 'PUT', '/api/koinonia/settings/policy', {
            headers: { Cookie: 'fog_member_sid=tok-super' },
            body: { squadChatMode: 'verified_all', squadChatMinEvents: 1 }
        });
        assert.equal(en.status, 200);

        // Send 1 flagged message + 1 clean message via Lobby Chat API
        const badChat = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/lobby/chat', {
            headers: { Cookie: 'fog_member_sid=tok-member' },
            body: { roomCode: 'AUD1', text: 'y4w4 p u t a ka' }
        });
        assert.equal(badChat.status, 400);
        assert.equal(badChat.json.code, 'CHAT_MODERATION_BLOCKED');

        const cleanChat = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/lobby/chat', {
            headers: { Cookie: 'fog_member_sid=tok-member' },
            body: { roomCode: 'AUD1', text: 'God bless our fellowship!' }
        });
        assert.equal(cleanChat.status, 200);

        // Also send 1 flagged message over Dawnbreak WS -> blocked AND logged to coop_chat_audit_logs
        wsMember = await connectWs(srv.dawnbreakUrl, 'fog_member_sid=tok-member');
        await wsMember.nextMessage((m) => m.type === 'welcome');
        wsMember.send(JSON.stringify({ type: 'create_room', mode: 'coop', dayNumber: 1 }));
        const joined = await wsMember.nextMessage((m) => m.type === 'room_joined');
        wsMember.send(JSON.stringify({ type: 'squad_chat', text: 'g4go ka' }));
        const wsErr = await wsMember.nextMessage((m) => m.type === 'error');
        assert.equal(wsErr.code, 'CHAT_MODERATION_BLOCKED');

        // Unauthenticated gets 401; ordinary member gets 403 on all 3 chat audit endpoints
        const unauthLogs = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/moderation/chat-logs');
        assert.equal(unauthLogs.status, 401);
        const memLogs = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/moderation/chat-logs', {
            headers: { Cookie: 'fog_member_sid=tok-member' }
        });
        assert.equal(memLogs.status, 403);
        const memCount = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/moderation/chat-alerts/count', {
            headers: { Cookie: 'fog_member_sid=tok-member' }
        });
        assert.equal(memCount.status, 403);
        const memRev = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/moderation/chat-logs/1/review', {
            headers: { Cookie: 'fog_member_sid=tok-member' },
            body: {}
        });
        assert.equal(memRev.status, 403);

        // Leader with view_koinonia_chat_logs gets 200, sees unreadFlaggedCount = 2, sees senderPortalName ('Lucas Tan')
        const cntRes = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/moderation/chat-alerts/count', {
            headers: { Cookie: 'fog_member_sid=tok-leader' }
        });
        assert.equal(cntRes.status, 200);
        assert.equal(cntRes.json.unreadFlaggedCount, 2);

        const allLogsRes = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/moderation/chat-logs?limit=50', {
            headers: { Cookie: 'fog_member_sid=tok-leader' }
        });
        assert.equal(allLogsRes.status, 200);
        assert.equal(allLogsRes.json.logs.length, 3, 'Should contain 2 flagged + 1 clean chat entries');
        const flaggedOnlyRes = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/moderation/chat-logs?flaggedOnly=1', {
            headers: { Cookie: 'fog_member_sid=tok-leader' }
        });
        assert.equal(flaggedOnlyRes.status, 200);
        assert.equal(flaggedOnlyRes.json.logs.length, 2);
        const firstFlagged = flaggedOnlyRes.json.logs[0];
        assert.equal(firstFlagged.senderIgn, 'Luke');
        assert.equal(firstFlagged.senderPortalName, 'Lucas Tan');
        assert.equal(firstFlagged.wasFlagged, true);
        assert.ok(firstFlagged.censoredMessage.includes('***'));
        assert.ok(firstFlagged.matchedTerms.length >= 1);

        // Search filter by room code
        const searchRes = await httpJson(srv.baseUrl, 'GET', `/api/koinonia/moderation/chat-logs?search=${encodeURIComponent(joined.code)}`, {
            headers: { Cookie: 'fog_member_sid=tok-super' }
        });
        assert.equal(searchRes.status, 200);
        assert.equal(searchRes.json.logs.length, 1);
        assert.equal(searchRes.json.logs[0].contextType, 'dawnbreak');

        // Mark 1 flagged alert reviewed -> unreadFlaggedCount drops from 2 to 1
        const reviewRes = await httpJson(srv.baseUrl, 'POST', `/api/koinonia/moderation/chat-logs/${firstFlagged.id}/review`, {
            headers: { Cookie: 'fog_member_sid=tok-leader' },
            body: {}
        });
        assert.equal(reviewRes.status, 200);
        assert.equal(reviewRes.json.unreadFlaggedCount, 1);
        assert.ok(reviewRes.json.alertReviewedAt);
    } finally {
        if (wsMember) wsMember.terminate();
        await srv.close();
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// ============================================================================
// 3. SPARKS PILL, POINTS GUIDE, JOYSTICK LAYER/AUTO-HIDE, DAWNBREAK HUD & v240 PARITY
// ============================================================================
test('v240 — 3. Clickable Sparks Pill & Points Explainer, Joystick Z-Index/Auto-Hide, Dawnbreak Wide/Short Collapsible HUD, Permissions & fog-portal-v252 Parity', () => {
    const ehJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const dbJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-dawnbreak-3d.js'), 'utf8');
    const sfJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-sports-fest.js'), 'utf8');
    const stJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-summit-trials.js'), 'utf8');
    const ehCss = fs.readFileSync(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'app.js'), 'utf8');
    const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
    const playHtml = fs.readFileSync(path.join(ROOT, 'public', 'play.html'), 'utf8');
    const playJoinHtml = fs.readFileSync(path.join(ROOT, 'public', 'play-join.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'index.html'), 'utf8');
    const faqJs = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'faq.js'), 'utf8');
    const obbySrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-obby-core.js'), 'utf8');
    const horizonSrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-scenic-horizon.js'), 'utf8');

    // 3A. Clickable Sparks Counter Pill (#ehSparksCounterPill) & Points Explainer Modal (#ehPointsGuideModal)
    assert.ok(ehJs.includes('id="ehSparksCounterPill"'), 'Must render clickable #ehSparksCounterPill below Koinonia pill');
    assert.ok(ehJs.includes('data-eh-open-points-guide="1"'), 'Sparks counter pill must open Points Explainer modal');
    assert.ok(ehJs.includes('id="ehPointsGuideModal"'), 'Must render #ehPointsGuideModal');
    assert.ok(ehJs.includes('1. Daily Sparks (Everyday Fun &amp; Shop)'), 'Points guide must explain Track 1: Daily Sparks');
    assert.ok(ehJs.includes('2. Real-Life Gatherings &amp; Service (Unbuyable Rare &amp; Legendary Perks)'), 'Points guide must explain Track 2: Real-Life Gatherings & Service');
    assert.ok(ehJs.includes('3. FOG Life Points (Portal Growth)'), 'Points guide must explain Track 3: FOG Life Points');
    assert.ok(ehJs.includes('never a holiness score'), 'Points guide must celebrate participation & fellowship, never a holiness score');
    assert.ok(ehJs.includes('data-eh-open-spark-shop="1"'), 'Points guide must provide 1-tap Open Spark Shop button');

    // 3B. Live Online Lobby UI (#ehOnlineLobbyModal), Top-Banner Toast (#ehPartyInviteBanner) & Pre-Game Lobby entry points
    assert.ok(ehJs.includes('id="ehOnlineLobbyModal"'), 'Must render #ehOnlineLobbyModal');
    assert.ok(ehJs.includes("banner.id = 'ehPartyInviteBanner'"), 'Must render #ehPartyInviteBanner top-banner toast');
    assert.ok(ehJs.includes('data-eh-party-invite-accept='), 'Invite toast must include 1-tap Join Now button');
    assert.ok(ehJs.includes('data-eh-party-invite-decline='), 'Invite toast must include 1-tap Decline button');
    assert.ok(ehJs.includes("es.addEventListener('party_invite'"), 'SSE listener must subscribe to party_invite');
    assert.ok(ehJs.includes('data-eh-lobby-chat-form="1"') && ehJs.includes('data-eh-lobby-chat-locked="1"'), 'Lobby chat must render verified form when eligible and locked progress card otherwise');
    assert.ok(dbJs.includes('data-kdb-open-online-lobby="1"'), 'Dawnbreak pre-game lobby must offer Invite Online Friends button');
    assert.ok(sfJs.includes('data-ksf-open-online-lobby="1"'), 'Sports Fest pre-game lobby must offer Invite Online Friends button');
    assert.ok(stJs.includes('data-kst-open-online-lobby="1"'), 'Summit Trials lobby must offer Invite Online Friends button');

    // 3C. Private Leader Chat Safety Audit Log panel & Admin Permissions checkbox
    assert.ok(ehJs.includes('id="ehChatSafetyAuditPanel"'), 'Leader Controls Chat & Badges tab must render #ehChatSafetyAuditPanel');
    assert.ok(ehJs.includes('data-eh-chat-audit-filter="flagged"'), 'Audit panel must support Flagged Alerts Only filter');
    assert.ok(ehJs.includes('data-eh-chat-audit-review='), 'Audit panel must support 1-tap Mark Reviewed');
    assert.match(indexHtml, /class="permCheckModal"[^>]*value="view_koinonia_chat_logs"/, 'index.html must include view_koinonia_chat_logs permCheckModal checkbox');
    assert.match(indexHtml, /class="permCheckModal"[^>]*value="view_koinonia_online"/, 'v222 view_koinonia_online checkbox preserved');
    assert.ok(appJs.includes('view_koinonia_chat_logs:'), 'app.js must label view_koinonia_chat_logs permission');

    // 3D. Joystick Strict Auto-Hide & Hard Z-Index Defense-in-Depth over FOG / Map / Dock Menus
    assert.ok(ehJs.includes('actionsOpen') && ehJs.includes('mapStripVisible') && ehJs.includes('statusOpen') && ehJs.includes("this.hudEl.classList.toggle('eh-hud--menu-open', isModalBlockingRoam)"), 'Joystick must hide whenever FOG, Map, Status, or any modal/drawer opens');
    assert.ok(ehJs.includes('syncRoamJoystickVisibility()'), 'Must expose syncRoamJoystickVisibility() guard');
    const v240CssIdx = ehCss.indexOf('v240 — Live Online Party/Co-Op Invite Lobby');
    assert.ok(v240CssIdx > 0, 'ember-haven-3d.css must contain v240 CSS block');
    const v240Css = ehCss.slice(v240CssIdx);
    const joyZ = Number((v240Css.match(/\.eh-roam-joystick\s*\{[^}]*z-index:\s*(\d+)/s) || [])[1]);
    const dockZ = Number((v240Css.match(/\.eh-sanctuary-dock\s*\{[^}]*z-index:\s*(\d+)/s) || [])[1]);
    const fogZ = Number((v240Css.match(/\.eh-actions-popover\s*\{[^}]*z-index:\s*(\d+)/s) || [])[1]);
    const mapZ = Number((v240Css.match(/\.eh-map-strip-wrap\s*\{[^}]*z-index:\s*(\d+)/s) || [])[1]);
    assert.ok(joyZ > 0 && dockZ > joyZ && fogZ > joyZ && mapZ > joyZ, `Joystick z-index (${joyZ}) must stay strictly lower than dock (${dockZ}), FOG menu (${fogZ}), and Map strip (${mapZ})`);
    assert.ok(v240Css.includes('.eh-roam-joystick--hidden') && v240Css.includes('.eh-hud--menu-open .eh-roam-joystick'), 'CSS must hard-hide joystick when menu/drawer is open');

    // 3E. Dawnbreak Wide & Short Collapsible Top-Left HUD (Open by Default, Zero Clipped Text)
    assert.ok(dbJs.includes('this.hudDetailsExpanded = true;'), 'Dawnbreak HUD details must start expanded by default');
    assert.ok(dbJs.includes('data-kdb-hud-expand="1" aria-expanded="true"'), 'Dawnbreak HUD chevron must default to aria-expanded="true"');
    assert.ok(dbJs.includes('<div class="kdb-hud-extra kdb-hud-dropdown" data-kdb-hud-extra="1">'), 'Dawnbreak drop-down body must be visible by default (no hidden attribute)');
    assert.ok(v240Css.includes('width: min(244px, calc(100vw - 146px))'), 'Dawnbreak mobile HUD dropdown must use wide left-to-center width clear of Navigator pill');
    assert.ok(v240Css.includes('width: min(340px, 52vw)'), 'Dawnbreak wider-screen HUD dropdown must use spacious width');
    assert.ok(v240Css.includes('text-overflow: clip;'), 'Dawnbreak project/title chips must not clip mid-word with narrow ellipsis');

    // 3F. Full v240 Parity, Exact 3 Obby Imports, Zero Stale ?v=239, Clean FAQ Copy, Zero preserveDrawingBuffer/RingGeometry & v189 Guardrail
    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v252';"));
    assert.ok(sw.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v252';"));
    for (const [label, src] of [
        ['sw.js', sw],
        ['index.html', indexHtml],
        ['play.html', playHtml],
        ['play-join.html', playJoinHtml],
        ['faq/index.html', faqHtml],
        ['faq/faq.js', faqJs]
    ]) {
        assert.equal(src.includes('?v=239'), false, `${label} must have zero stale ?v=239 refs`);
        assert.equal(src.includes('fog-portal-v239'), false, `${label} must have zero stale fog-portal-v239 refs`);
    }
    const jsDir = path.join(ROOT, 'public', 'js');
    for (const f of fs.readdirSync(jsDir).filter((n) => n.endsWith('.js'))) {
        const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
        assert.equal(src.includes('?v=239'), false, `public/js/${f} must have zero stale ?v=239 refs`);
        const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
        assert.equal(/preserveDrawingBuffer\s*:\s*true/.test(codeOnly), false, `public/js/${f} must never set preserveDrawingBuffer: true`);
    }
    const horizonCode = horizonSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.equal(horizonCode.includes('RingGeometry'), false, 'koinonia-scenic-horizon.js must never use RingGeometry wave circles');

    const obbyImports = obbySrc.match(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];/gm) || [];
    assert.equal(obbyImports.length, 3, `Exact 3 top-level static ESM imports in koinonia-obby-core.js required (found ${obbyImports.length})`);

    assert.equal(FAQ_ASSET_VERSION, '252');
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must match renderFaqPageHtml() byte-for-byte');
    assert.ok(faqHtml.includes('Synced · v252 / Current Portal Features'));
    for (const gid of [
        'growth-koinonia-v240-live-online-party-and-coop-invite-lobby',
        'growth-koinonia-v240-sparks-and-life-points-guide',
        'growth-koinonia-v240-leader-chat-safety-audit-log-and-profanity-shield'
    ]) {
        const idx = faqHtml.indexOf(`id="${gid}"`);
        assert.ok(idx > 0, `FAQ must include ${gid}`);
        const slice = faqHtml.slice(idx, faqHtml.indexOf('</article>', idx));
        assert.equal(/\b3D\b/i.test(slice), false, `New v240 FAQ guide ${gid} must avoid unnecessary "3D" labels`);
    }

    const landIdx = ehCss.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0);
    assert.equal(ehCss.slice(landIdx).includes('margin-left: auto'), false, 'v189 CSS guardrail: zero margin-left: auto after landscape 540px block');
});
