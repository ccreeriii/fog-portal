'use strict';

/**
 * FOG Portal v242 — Game-Specific Live Party Rooms (Zero Visible Room Codes,
 * Minimize & Roam, Synchronized Host Launch & Automatic Host Handover),
 * Main Map Community Trophy Rankings Hub (Zero-PII, Matthew 6 Incognito Excluded),
 * Avatar Studio 3-Col Wrapped Icon Grid, Tap-to-Explain Detail Pop-Up,
 * Studio HUD Clearance, Foreground Street Lamp Clearance & Full fog-portal-v243 Parity
 *
 * test/v242-game-party-rooms-trophy-hub-and-avatar-studio-polish.test.js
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

const fsp = fs.promises;
const ROOT = path.resolve(__dirname, '..');

const { initEmberHavenSchema } = require(path.join(ROOT, 'lib', 'ember-haven-schema'));
const { initKoinoniaSchema } = require(path.join(ROOT, 'lib', 'koinonia-schema'));
const { mountKoinoniaRoutes } = require(path.join(ROOT, 'routes', 'koinonia'));
const { mountKoinoniaPublicRoutes } = require(path.join(ROOT, 'routes', 'koinonia-public'));
const { invalidateSquadChatPolicyCache } = require(path.join(ROOT, 'lib', 'koinonia-coop-chat'));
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
                nextEvent(pred = () => true, timeoutMs = 4500) {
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

async function createV242TestDb() {
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v242-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const db = new sqlite3.Database(dbPath);
    await runSql(db, 'PRAGMA foreign_keys = ON');
    await runSql(db, `CREATE TABLE youth (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        age INTEGER,
        birthday TEXT,
        email TEXT,
        mobile TEXT,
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
    await runSql(db, `CREATE TABLE event_roles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id INTEGER,
        youth_id INTEGER,
        role_name TEXT
    )`);
    await runSql(db, `CREATE TABLE ministries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT
    )`);
    await runSql(db, `CREATE TABLE ministry_members (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ministry_id INTEGER,
        youth_id INTEGER
    )`);
    await initEmberHavenSchema(db);
    await initKoinoniaSchema(db);
    return { db, tmpDir };
}

async function startV242Server(db, memberByToken = new Map()) {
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
        getManilaTime: () => '2026-12-31 18:00:00'
    });
    mountKoinoniaPublicRoutes(app, {
        db,
        requireAuth,
        loadOptionalAuthorizationContext,
        getLiveMemberPresenceEntries: koinoniaHandle.getLiveMemberPresenceEntries
    });

    const httpServer = http.createServer(app);
    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const port = httpServer.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;
    return {
        app,
        httpServer,
        baseUrl,
        async close() {
            await new Promise((resolve) => httpServer.close(resolve));
        }
    };
}

// ============================================================================
// 1. GAME-SPECIFIC PARTY ROOM LIFECYCLE, LAUNCH & HOST HANDOVER API PROOF
// ============================================================================
test('v242 — 1. Game-Specific Live Party Rooms (Create, Invite Privacy, Respond, Policy-Gated Chat + Profanity Shield, Synchronized Launch & Host Handover)', async () => {
    const { db, tmpDir } = await createV242TestDb();
    const ev1 = await runSql(db, `INSERT INTO events (name, event_date, time_start, venue) VALUES ('Saturday GiG', '2026-12-19', '16:00', 'FOG Center')`);
    const ev2 = await runSql(db, `INSERT INTO events (name, event_date, time_start, venue) VALUES ('Torchbearers Night', '2026-12-26', '16:00', 'FOG Center')`);

    const yHost = await runSql(db, `INSERT INTO youth (name, age, email, mobile, qr_code) VALUES ('Sofia Reyes', 21, 'sofia@v242.test', '09170001111', 'QR-1')`);
    const yFriend1 = await runSql(db, `INSERT INTO youth (name, age, email, mobile, qr_code) VALUES ('Mateo Cruz', 20, 'mateo@v242.test', '09170002222', 'QR-2')`);
    const yFriend2 = await runSql(db, `INSERT INTO youth (name, age, email, mobile, qr_code) VALUES ('Hannah Lim', 19, 'hannah@v242.test', '09170003333', 'QR-3')`);
    const yIncog = await runSql(db, `INSERT INTO youth (name, age, email, mobile, qr_code) VALUES ('Daniel Santos', 22, 'daniel@v242.test', '09170004444', 'QR-4')`);

    // Sofia has 2 attendances, Mateo has 1 attendance
    await runSql(db, `INSERT INTO attendance (youth_id, event_id, checked_in_at) VALUES (?, ?, '2026-12-19 16:00:00')`, [yHost.lastID, ev1.lastID]);
    await runSql(db, `INSERT INTO attendance (youth_id, event_id, checked_in_at) VALUES (?, ?, '2026-12-26 16:00:00')`, [yHost.lastID, ev2.lastID]);
    await runSql(db, `INSERT INTO attendance (youth_id, event_id, checked_in_at) VALUES (?, ?, '2026-12-19 16:00:00')`, [yFriend1.lastID, ev1.lastID]);

    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, incognito_mode, updated_at) VALUES (?, 'Sof', 0, '2026-12-31')`, [yHost.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, incognito_mode, updated_at) VALUES (?, 'Mat', 0, '2026-12-31')`, [yFriend1.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, incognito_mode, updated_at) VALUES (?, 'Han', 0, '2026-12-31')`, [yFriend2.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, incognito_mode, updated_at) VALUES (?, 'Dan', 1, '2026-12-31')`, [yIncog.lastID]);

    await runSql(db, `INSERT INTO koinonia_avatars (youth_id, robe_color, hair_style, hair_color, skin_tone, accessory, updated_at) VALUES (?, 'ocean-teal', 'curly', 'espresso', 'tone-2', 'guitar', '2026-12-31')`, [yHost.lastID]);
    await runSql(db, `INSERT INTO koinonia_avatars (youth_id, robe_color, hair_style, hair_color, skin_tone, accessory, updated_at) VALUES (?, 'coral-rose', 'short', 'warm-black', 'tone-3', 'lantern', '2026-12-31')`, [yFriend1.lastID]);

    const memberByToken = new Map([
        ['tok-host', { userId: 101, youthId: yHost.lastID, username: 'sofia', role: 'member', permissions: [], member: { id: yHost.lastID, name: 'Sofia Reyes' } }],
        ['tok-f1', { userId: 102, youthId: yFriend1.lastID, username: 'mateo', role: 'member', permissions: [], member: { id: yFriend1.lastID, name: 'Mateo Cruz' } }],
        ['tok-f2', { userId: 103, youthId: yFriend2.lastID, username: 'hannah', role: 'member', permissions: [], member: { id: yFriend2.lastID, name: 'Hannah Lim' } }],
        ['tok-incog', { userId: 104, youthId: yIncog.lastID, username: 'daniel', role: 'member', permissions: [], member: { id: yIncog.lastID, name: 'Daniel Santos' } }]
    ]);

    const srv = await startV242Server(db, memberByToken);
    let sseHost = null;
    let sseF1 = null;
    let sseF2 = null;

    try {
        // Bring all 4 players online via presence heartbeat
        for (const tok of ['tok-host', 'tok-f1', 'tok-f2', 'tok-incog']) {
            const hb = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/presence', {
                headers: { Cookie: `fog_member_sid=${tok}` },
                body: { x: 2, z: 3, heading: 0, state: 'standing' }
            });
            assert.equal(hb.status, 200);
        }

        sseHost = await openSseClient(srv.baseUrl, '/api/koinonia/public/presence/stream', 'fog_member_sid=tok-host');
        sseF1 = await openSseClient(srv.baseUrl, '/api/koinonia/public/presence/stream', 'fog_member_sid=tok-f1');
        sseF2 = await openSseClient(srv.baseUrl, '/api/koinonia/public/presence/stream', 'fog_member_sid=tok-f2');
        await Promise.all([
            sseHost.nextEvent((e) => e.event === 'snapshot'),
            sseF1.nextEvent((e) => e.event === 'snapshot'),
            sseF2.nextEvent((e) => e.event === 'snapshot')
        ]);

        // 1a. Reject invalid gameMode
        const badCreate = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/party/create', {
            headers: { Cookie: 'fog_member_sid=tok-host', 'X-Idempotency-Key': 'v242-bad-create' },
            body: { gameMode: 'unknown_hack_mode' }
        });
        assert.equal(badCreate.status, 400);
        assert.equal(badCreate.json.code, 'INVALID_GAME_MODE');

        // 1b. Create a Game-Specific Party Room for Dawnbreak Co-Op Quest
        const createRes = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/party/create', {
            headers: { Cookie: 'fog_member_sid=tok-host', 'X-Idempotency-Key': 'v242-create-1' },
            body: { gameMode: 'dawnbreak_coop', subMode: 'day_3', dayNumber: 3 }
        });
        assert.equal(createRes.status, 200);
        assert.equal(createRes.json.ok, true);
        const party = createRes.json.party;
        assert.ok(party.partyId && party.internalRoomCode);
        assert.equal(party.gameMode, 'dawnbreak_coop');
        assert.equal(party.gameLabel, 'Dawnbreak Co-Op Quest');
        assert.equal(party.dayNumber, 3);
        assert.equal(party.status, 'waiting');
        assert.equal(party.members.length, 1);
        assert.equal(party.members[0].role, 'host');
        assert.equal(party.members[0].state, 'joined');
        assert.equal(party.members[0].avatar.robeColor, 'ocean-teal');

        // 1c. Reject self invite & incognito target
        const selfInv = await httpJson(srv.baseUrl, 'POST', `/api/koinonia/party/${party.partyId}/invite`, {
            headers: { Cookie: 'fog_member_sid=tok-host', 'X-Idempotency-Key': 'v242-inv-self' },
            body: { targetYouthIds: [yHost.lastID] }
        });
        assert.equal(selfInv.status, 400);
        assert.equal(selfInv.json.code, 'CANNOT_INVITE_SELF');

        const incogInv = await httpJson(srv.baseUrl, 'POST', `/api/koinonia/party/${party.partyId}/invite`, {
            headers: { Cookie: 'fog_member_sid=tok-host', 'X-Idempotency-Key': 'v242-inv-incog' },
            body: { targetYouthIds: [yIncog.lastID] }
        });
        assert.equal(incogInv.status, 400);
        assert.equal(incogInv.json.code, 'TARGET_INCOGNITO');

        // 1d. Host invites Friend 1 (Mateo) & Friend 2 (Hannah) -> SSE party_invite delivered!
        const pF1Inv = sseF1.nextEvent((e) => e.event === 'party_invite');
        const pF2Inv = sseF2.nextEvent((e) => e.event === 'party_invite');
        const invRes = await httpJson(srv.baseUrl, 'POST', `/api/koinonia/party/${party.partyId}/invite`, {
            headers: { Cookie: 'fog_member_sid=tok-host', 'X-Idempotency-Key': 'v242-inv-ok' },
            body: { targetYouthIds: [yFriend1.lastID, yFriend2.lastID] }
        });
        assert.equal(invRes.status, 200);
        assert.equal(invRes.json.invitedCount, 2);
        assert.equal(invRes.json.party.members.length, 3);

        const [evInv1, evInv2] = await Promise.all([pF1Inv, pF2Inv]);
        assert.equal(evInv1.data.partyId, party.partyId);
        assert.equal(evInv1.data.gameLabel, 'Dawnbreak Co-Op Quest');
        assert.equal(evInv2.data.hostIgn, 'Sof');

        // 1e. Starting with only 1 joined player fails NEED_MORE_PLAYERS
        const soloStart = await httpJson(srv.baseUrl, 'POST', `/api/koinonia/party/${party.partyId}/start`, {
            headers: { Cookie: 'fog_member_sid=tok-host', 'X-Idempotency-Key': 'v242-start-solo' },
            body: {}
        });
        assert.equal(soloStart.status, 400);
        assert.equal(soloStart.json.code, 'NEED_MORE_PLAYERS');

        // 1f. Friend 1 accepts -> joins room & Host gets SSE party_update; Friend 2 declines -> removed
        const pHostJoinUpd = sseHost.nextEvent((e) => e.event === 'party_update' && e.data.event === 'member_joined');
        const accRes = await httpJson(srv.baseUrl, 'POST', `/api/koinonia/party/${party.partyId}/respond`, {
            headers: { Cookie: 'fog_member_sid=tok-f1' },
            body: { action: 'accept' }
        });
        assert.equal(accRes.status, 200);
        assert.equal(accRes.json.action, 'accept');
        assert.ok(accRes.json.party.members.some((m) => m.ign === 'Mat' && m.state === 'joined'));
        await pHostJoinUpd;

        const decRes = await httpJson(srv.baseUrl, 'POST', `/api/koinonia/party/${party.partyId}/respond`, {
            headers: { Cookie: 'fog_member_sid=tok-f2' },
            body: { action: 'decline' }
        });
        assert.equal(decRes.status, 200);
        assert.equal(decRes.json.party.members.length, 2, 'Declined invitee must be removed from party');

        // 1g. Verified Party Chat: blocked while squad_chat_mode = 'off', then enabled + profanity shield + audit log!
        const chatOffRes = await httpJson(srv.baseUrl, 'POST', `/api/koinonia/party/${party.partyId}/chat`, {
            headers: { Cookie: 'fog_member_sid=tok-host', 'X-Idempotency-Key': 'v242-chat-off' },
            body: { text: 'Ready to play?' }
        });
        assert.equal(chatOffRes.status, 403);

        await runSql(db, `UPDATE koinonia_screentime_settings SET squad_chat_mode = 'verified_all', squad_chat_min_events = 1 WHERE id = 1`);
        invalidateSquadChatPolicyCache(db);

        const pF1Chat = sseF1.nextEvent((e) => e.event === 'party_chat');
        const chatCleanRes = await httpJson(srv.baseUrl, 'POST', `/api/koinonia/party/${party.partyId}/chat`, {
            headers: { Cookie: 'fog_member_sid=tok-host', 'X-Idempotency-Key': 'v242-chat-clean' },
            body: { text: 'Ready for Day 3 squad!' }
        });
        assert.equal(chatCleanRes.status, 200);
        assert.equal(chatCleanRes.json.message.text, 'Ready for Day 3 squad!');
        const evChat = await pF1Chat;
        assert.equal(evChat.data.message.displayName, 'Sof');

        const chatBadRes = await httpJson(srv.baseUrl, 'POST', `/api/koinonia/party/${party.partyId}/chat`, {
            headers: { Cookie: 'fog_member_sid=tok-f1', 'X-Idempotency-Key': 'v242-chat-bad' },
            body: { text: 'yawa g4go ka' }
        });
        assert.equal(chatBadRes.status, 400);
        assert.equal(chatBadRes.json.code, 'CHAT_MODERATION_BLOCKED');

        const auditRows = await allSql(db, `SELECT context_type, sender_ign, was_flagged, censored_message FROM coop_chat_audit_logs ORDER BY id ASC`);
        assert.equal(auditRows.length, 2, 'Both clean and flagged party chat attempts must log to coop_chat_audit_logs');
        assert.equal(auditRows[0].context_type, 'party');
        assert.equal(auditRows[0].was_flagged, 0);
        assert.equal(auditRows[1].context_type, 'party');
        assert.equal(auditRows[1].was_flagged, 1);
        assert.ok(auditRows[1].censored_message.includes('***'));

        // 1h. Non-host cannot start (403 HOST_ONLY); Host starts -> broadcasts party_launch with countdownSec: 3 & internalRoomCode!
        const nonHostStart = await httpJson(srv.baseUrl, 'POST', `/api/koinonia/party/${party.partyId}/start`, {
            headers: { Cookie: 'fog_member_sid=tok-f1', 'X-Idempotency-Key': 'v242-start-f1' },
            body: {}
        });
        assert.equal(nonHostStart.status, 403);
        assert.equal(nonHostStart.json.code, 'HOST_ONLY');

        const pHostLaunch = sseHost.nextEvent((e) => e.event === 'party_launch');
        const pF1Launch = sseF1.nextEvent((e) => e.event === 'party_launch');
        const startRes = await httpJson(srv.baseUrl, 'POST', `/api/koinonia/party/${party.partyId}/start`, {
            headers: { Cookie: 'fog_member_sid=tok-host', 'X-Idempotency-Key': 'v242-start-host' },
            body: {}
        });
        assert.equal(startRes.status, 200);
        assert.equal(startRes.json.party.status, 'starting');
        assert.equal(startRes.json.launch.countdownSec, 3);
        assert.equal(startRes.json.launch.internalRoomCode, party.internalRoomCode);

        const [evLaunchHost, evLaunchF1] = await Promise.all([pHostLaunch, pF1Launch]);
        assert.equal(evLaunchHost.data.internalRoomCode, party.internalRoomCode);
        assert.equal(evLaunchF1.data.countdownSec, 3);
        assert.equal(evLaunchF1.data.members.length, 2);

        // Poll fallback GET /api/koinonia/party/active also returns pendingLaunch & private no-store header
        const activePoll = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/party/active', {
            headers: { Cookie: 'fog_member_sid=tok-f1' }
        });
        assert.equal(activePoll.status, 200);
        assert.ok(String(activePoll.headers['cache-control'] || '').includes('no-store'));
        assert.equal(activePoll.json.pendingLaunch.partyId, party.partyId);

        // 1i. Automatic Host Handover when Host leaves, and clean dissolve when last member leaves!
        const pF1Handover = sseF1.nextEvent((e) => e.event === 'party_update' && e.data.hostHandover === true);
        const hostLeaveRes = await httpJson(srv.baseUrl, 'POST', `/api/koinonia/party/${party.partyId}/leave`, {
            headers: { Cookie: 'fog_member_sid=tok-host' },
            body: {}
        });
        assert.equal(hostLeaveRes.status, 200);
        assert.equal(hostLeaveRes.json.hostHandover, true);
        assert.equal(hostLeaveRes.json.dissolved, false);
        assert.equal(hostLeaveRes.json.party.hostIgn, 'Mat');
        const evHandover = await pF1Handover;
        assert.equal(evHandover.data.newHostIgn, 'Mat');

        const lastLeaveRes = await httpJson(srv.baseUrl, 'POST', `/api/koinonia/party/${party.partyId}/leave`, {
            headers: { Cookie: 'fog_member_sid=tok-f1' },
            body: {}
        });
        assert.equal(lastLeaveRes.status, 200);
        assert.equal(lastLeaveRes.json.dissolved, true);
        assert.equal(lastLeaveRes.json.party, null);
    } finally {
        if (sseHost) sseHost.close();
        if (sseF1) sseF1.close();
        if (sseF2) sseF2.close();
        await srv.close();
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// ============================================================================
// 2. COMMUNITY TROPHY RANKINGS HUB API & NON-HOLINESS / INCOGNITO PROOF
// ============================================================================
test('v242 — 2. Community Trophy Rankings Hub (Zero PII, Matthew 6 Incognito Excluded, Hydrated Avatars, All 4 Categories + 5 Games & Exact 31 Tables)', async () => {
    const { db, tmpDir } = await createV242TestDb();
    const ev1 = await runSql(db, `INSERT INTO events (name, event_date, time_start, venue) VALUES ('GiG 1', '2026-12-05', '16:00', 'FOG Center')`);
    const ev2 = await runSql(db, `INSERT INTO events (name, event_date, time_start, venue) VALUES ('GiG 2', '2026-12-12', '16:00', 'FOG Center')`);
    const ev3 = await runSql(db, `INSERT INTO events (name, event_date, time_start, venue) VALUES ('GiG 3', '2026-12-19', '16:00', 'FOG Center')`);
    const min1 = await runSql(db, `INSERT INTO ministries (name) VALUES ('Worship Crew')`);

    const yVis1 = await runSql(db, `INSERT INTO youth (name, age, email, mobile, qr_code) VALUES ('Clara Mendoza', 20, 'clara.secret@v242.test', '09171234567', 'QR-C')`);
    const yVis2 = await runSql(db, `INSERT INTO youth (name, age, email, mobile, qr_code) VALUES ('Noah Bautista', 19, 'noah.secret@v242.test', '09177654321', 'QR-N')`);
    const yIncog = await runSql(db, `INSERT INTO youth (name, age, email, mobile, qr_code) VALUES ('Secret Topper', 23, 'secret.top@v242.test', '09179999999', 'QR-S')`);

    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, incognito_mode, updated_at) VALUES (?, 'Clara', 0, '2026-12-31')`, [yVis1.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, incognito_mode, updated_at) VALUES (?, 'Noah', 0, '2026-12-31')`, [yVis2.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, incognito_mode, updated_at) VALUES (?, 'Shadow', 1, '2026-12-31')`, [yIncog.lastID]);

    await runSql(db, `INSERT INTO koinonia_avatars (youth_id, robe_color, hair_style, hair_color, skin_tone, accessory, updated_at) VALUES (?, 'sand-gold', 'long', 'espresso', 'tone-2', 'lantern', '2026-12-31')`, [yVis1.lastID]);

    // Attendance: Incognito has 3 (highest!), Clara has 2, Noah has 1
    for (const evId of [ev1.lastID, ev2.lastID, ev3.lastID]) {
        await runSql(db, `INSERT INTO attendance (youth_id, event_id, checked_in_at) VALUES (?, ?, '2026-12-19 16:00:00')`, [yIncog.lastID, evId]);
    }
    await runSql(db, `INSERT INTO attendance (youth_id, event_id, checked_in_at) VALUES (?, ?, '2026-12-19 16:00:00')`, [yVis1.lastID, ev1.lastID]);
    await runSql(db, `INSERT INTO attendance (youth_id, event_id, checked_in_at) VALUES (?, ?, '2026-12-19 16:00:00')`, [yVis1.lastID, ev2.lastID]);
    await runSql(db, `INSERT INTO attendance (youth_id, event_id, checked_in_at) VALUES (?, ?, '2026-12-19 16:00:00')`, [yVis2.lastID, ev1.lastID]);

    // Service crew: Incognito has 3 shifts, Clara has 2 shifts + 1 ministry
    await runSql(db, `INSERT INTO event_roles (event_id, youth_id, role_name) VALUES (?, ?, 'Host'), (?, ?, 'Tech'), (?, ?, 'Usher')`, [ev1.lastID, yIncog.lastID, ev2.lastID, yIncog.lastID, ev3.lastID, yIncog.lastID]);
    await runSql(db, `INSERT INTO event_roles (event_id, youth_id, role_name) VALUES (?, ?, 'Worship'), (?, ?, 'Hospitality')`, [ev1.lastID, yVis1.lastID, ev2.lastID, yVis1.lastID]);
    await runSql(db, `INSERT INTO ministry_members (ministry_id, youth_id) VALUES (?, ?)`, [min1.lastID, yVis1.lastID]);

    // Island Sparks: Incognito has 999, Clara has 240, Noah has 120
    await runSql(db, `INSERT INTO ember_haven_profiles (youth_id, ember_sparks, streak_days, updated_at) VALUES (?, 999, 10, '2026-12-31'), (?, 240, 5, '2026-12-31'), (?, 120, 2, '2026-12-31')`, [yIncog.lastID, yVis1.lastID, yVis2.lastID]);

    // Games across all 5 sub-tabs (Incognito also seeded to prove exclusion everywhere!)
    await runSql(db, `INSERT INTO koinonia_sports_fest_scores (sport_slug, actor_type, youth_id, best_score, medal, updated_at) VALUES ('pickleball', 'member', ?, 99, 'gold', '2026-12-31'), ('pickleball', 'member', ?, 45, 'gold', '2026-12-31')`, [yIncog.lastID, yVis1.lastID]);
    await runSql(db, `INSERT INTO koinonia_summit_scores (course_slug, tier, actor_type, youth_id, best_ms, best_falls, medal, updated_at) VALUES ('sky-ridge-run', 'casual', 'member', ?, 20000, 0, 'gold', '2026-12-31'), ('sky-ridge-run', 'casual', 'member', ?, 34500, 0, 'gold', '2026-12-31')`, [yIncog.lastID, yVis2.lastID]);
    await runSql(db, `INSERT INTO koinonia_story_checkpoints (youth_id, story_slug, campaign_score, highest_unlocked_level) VALUES (?, 'gideon', 900, 5), (?, 'gideon', 420, 3)`, [yIncog.lastID, yVis1.lastID]);
    await runSql(db, `INSERT INTO koinonia_season_progress (season_slug, actor_type, youth_id, started_date, highest_completed_day, created_at, updated_at) VALUES ('jan-2027-dawnbreak', 'member', ?, '2026-12-01', 20, '2026-12-01', '2026-12-31'), ('jan-2027-dawnbreak', 'member', ?, '2026-12-01', 8, '2026-12-01', '2026-12-31')`, [yIncog.lastID, yVis1.lastID]);
    await runSql(db, `INSERT INTO koinonia_builders_scores (mission_slug, mode, actor_type, youth_id, best_ms, medal, updated_at) VALUES ('bridge-crossing', 'coop', 'member', ?, 18000, 'gold', '2026-12-31'), ('bridge-crossing', 'coop', 'member', ?, 31200, 'gold', '2026-12-31')`, [yIncog.lastID, yVis2.lastID]);

    const memberByToken = new Map([
        ['tok-clara', { userId: 201, youthId: yVis1.lastID, username: 'clara', role: 'member', permissions: [], member: { id: yVis1.lastID, name: 'Clara Mendoza' } }],
        ['tok-incog', { userId: 202, youthId: yIncog.lastID, username: 'shadow', role: 'member', permissions: [], member: { id: yIncog.lastID, name: 'Secret Topper' } }]
    ]);

    const srv = await startV242Server(db, memberByToken);
    try {
        const res = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/rankings/hub', {
            headers: { Cookie: 'fog_member_sid=tok-clara' }
        });
        assert.equal(res.status, 200);
        assert.ok(String(res.headers['cache-control'] || '').includes('no-store'));
        assert.equal(res.json.ok, true);
        assert.match(res.json.disclaimer, /fun, fellowship/i);
        assert.match(res.json.disclaimer, /never a measurement of holiness/i);

        // Strictly zero PII leaked anywhere in JSON response
        for (const pii of ['clara.secret@v242.test', 'noah.secret@v242.test', 'secret.top@v242.test', '09171234567', 'Mendoza', 'Bautista', 'Shadow', 'Secret Topper']) {
            assert.equal(res.text.includes(pii), false, `Rankings Hub must NEVER expose PII or Incognito user "${pii}"`);
        }

        const cats = res.json.categories;
        assert.equal(cats.real_life_gatherings[0].displayName, 'Clara');
        assert.equal(cats.real_life_gatherings[0].metricValue, 2);
        assert.equal(cats.real_life_gatherings[0].avatar.robeColor, 'sand-gold');
        assert.equal(cats.service_crew[0].displayName, 'Clara');
        assert.equal(cats.island_sparks[0].displayName, 'Clara');
        assert.equal(cats.island_sparks[0].metricValue, 240);
        assert.equal(cats.games.sports[0].displayName, 'Clara');
        assert.equal(cats.games.summit[0].displayName, 'Noah');
        assert.equal(cats.games.story_rescue[0].displayName, 'Clara');
        assert.equal(cats.games.dawnbreak_pulse[0].displayName, 'Clara');
        assert.equal(cats.games.builders_bay[0].displayName, 'Noah');

        // Incognito caller receives private standing note & stays absent from every list
        const incogRes = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/rankings/hub', {
            headers: { Cookie: 'fog_member_sid=tok-incog' }
        });
        assert.equal(incogRes.status, 200);
        assert.equal(incogRes.json.callerStanding.isIncognito, true);
        assert.ok(incogRes.json.callerStanding.incognitoNote.includes('Incognito'));

        // Player showcase inspection respects Incognito
        const pubInspect = await httpJson(srv.baseUrl, 'GET', `/api/koinonia/rankings/player/${yVis1.lastID}`, {
            headers: { Cookie: 'fog_member_sid=tok-clara' }
        });
        assert.equal(pubInspect.status, 200);
        assert.equal(pubInspect.json.player.displayName, 'Clara');

        const incogInspect = await httpJson(srv.baseUrl, 'GET', `/api/koinonia/rankings/player/${yIncog.lastID}`, {
            headers: { Cookie: 'fog_member_sid=tok-clara' }
        });
        assert.equal(incogInspect.status, 404);

        // Exact 31 koinonia_* SQLite tables + 1 coop_chat_audit_logs preserved
        const kTables = await allSql(db, `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC`);
        assert.equal(kTables.length, 31, `Expected exact 31 koinonia_* SQLite tables, got ${kTables.length}`);
        const auditTbl = await allSql(db, `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'coop_chat_audit_logs'`);
        assert.equal(auditTbl.length, 1, 'coop_chat_audit_logs table must stay intact');
    } finally {
        await srv.close();
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// ============================================================================
// 3. ZERO-CODE PARTY UI, TROPHY HUB, AVATAR STUDIO POLISH, LAMP CLEARANCE & v242 PARITY
// ============================================================================
test('v242 — 3. Zero-Code Party Room UI, Trophy Hub, Avatar Studio 3-Col Grid / Detail Pop-Up / HUD Hide / Lamp Clearance & Full fog-portal-v243 Parity', () => {
    const ehJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const wmJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-world-map.js'), 'utf8');
    const dbJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-dawnbreak-3d.js'), 'utf8');
    const bbJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-builders-bay.js'), 'utf8');
    const sfJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-sports-fest.js'), 'utf8');
    const spJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-sports.js'), 'utf8');
    const stJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-summit-trials.js'), 'utf8');
    const ehCss = fs.readFileSync(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const playHtml = fs.readFileSync(path.join(ROOT, 'public', 'play.html'), 'utf8');
    const playJoinHtml = fs.readFileSync(path.join(ROOT, 'public', 'play-join.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'index.html'), 'utf8');
    const faqJs = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'faq.js'), 'utf8');
    const obbySrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-obby-core.js'), 'utf8');
    const horizonSrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-scenic-horizon.js'), 'utf8');

    // 3A. Party Room Modal, Floating Pill, Glowing Invite Banner & Synchronized Countdown
    assert.ok(ehJs.includes('id="ehPartyRoomModal"'), 'Must render #ehPartyRoomModal');
    assert.ok(ehJs.includes("pill.id = 'ehFloatingPartyPill'"), 'Must render minimized #ehFloatingPartyPill');
    assert.ok(ehJs.includes('data-eh-party-minimize="1"') && ehJs.includes('data-eh-party-leave="1"') && ehJs.includes('data-eh-party-start="1"'), 'Party Room must expose Minimize, Leave, and Host Start actions');
    assert.ok(ehJs.includes('data-eh-party-countdown="1"') && ehJs.includes('handlePartyLaunchEvent('), 'Party Room must handle synchronized 3-2-1 countdown & auto-focus launch');
    assert.ok(ehJs.includes('data-eh-party-chat-form="1"') && ehJs.includes('data-eh-party-chat-locked="1"'), 'Party Room must gate chat strictly via leader policy with zero <input> when locked');

    // Multiplayer pre-game lobbies replaced visible code prompts with Play with Friends (Party Room)
    assert.ok(dbJs.includes('Play with Friends (Party Room)') && !dbJs.includes('placeholder="CODE"'), 'Dawnbreak pre-game lobby must use Party Room with zero visible room code input');
    assert.ok(bbJs.includes('Play with Friends (Party Room)') && !bbJs.includes('4-letter code (e.g. ABCD)'), 'Builders Bay pre-game lobby must use Party Room with zero visible room code input');
    assert.ok(sfJs.includes('Play with Friends (Party Room)') && !sfJs.includes('placeholder="ABCD"'), 'Sports Fest pre-game lobby must use Party Room with zero visible room code input');
    assert.ok(spJs.includes('Play with Friends (Party Room)') && !spJs.includes('placeholder="ABCD"'), 'Hoops pre-game lobby must use Party Room with zero visible room code input');
    assert.ok(stJs.includes('Play with Friends (Party Room)'), 'Summit Trials lobby must offer Play with Friends (Party Room)');

    // 3B. Main Map Trophy Button & Sunlit Trophy Hub Modal
    assert.ok(ehJs.includes('id="ehTrophyHubBtn"') && ehJs.includes('data-eh-open-trophy-hub="1"'), 'Main Map HUD must render #ehTrophyHubBtn shortcut');
    assert.ok(ehJs.includes('id="ehTrophyHubModal"'), 'Must render #ehTrophyHubModal');
    assert.ok(ehJs.includes('data-eh-trophy-inspect-youth='), 'Tapping any player in Trophy Hub must inspect Badges & Regalia');
    assert.ok(ehJs.includes('never a measurement of holiness or spiritual worth'), 'Trophy Hub must display non-holiness fellowship disclaimer');

    // 3C. Avatar Studio 3-Col Wrapped Icon Grid, Detail Pop-Up, HUD Hide & No Duplicate Bottom Footer
    assert.ok(ehJs.includes('eh-wardrobe-grid--icons-3col'), 'Avatar Studio must use 3-column wrapped icon grid');
    assert.ok(ehJs.includes('id="ehWardrobeDetailPopup"') && ehJs.includes('openWardrobeDetailPopup('), 'Avatar Studio must render crisp #ehWardrobeDetailPopup on tap');
    assert.ok(ehJs.includes('eh-hud--studio-open') && ehCss.includes('.eh-hud--studio-open .eh-topbar-wrap'), 'Studio/Spotlight must hide Main Map top HUD cleanly behind header');
    assert.equal(ehJs.includes('<div class="eh-avatar-sheet__footer">'), false, 'Redundant bottom Save/Cancel/Reset footer bar must be removed from #ehAvatarModal');
    assert.ok(ehJs.includes('data-eh-avatar-save="1"') && ehJs.includes('data-eh-avatar-cancel="1"') && ehJs.includes('data-eh-avatar-reset="1"'), 'Top floating Save/Cancel and turntable Reset buttons must stay intact');
    assert.ok(ehCss.includes('overflow-wrap: break-word;') && ehCss.includes('-webkit-line-clamp: 2;'), 'Wardrobe 3-col labels must wrap cleanly up to 2 lines without mid-word truncation');

    // 3D. Foreground CoastalPlazaStreetLamps clearance via setStudioCameraActive()
    assert.ok(wmJs.includes('setStudioCameraActive('), 'koinonia-world-map.js must expose setStudioCameraActive()');
    assert.ok(ehJs.includes('setStudioCameraActive(true)') && ehJs.includes('setStudioCameraActive(false)'), 'ember-haven-3d.js must toggle setStudioCameraActive(true/false) around Studio & Spotlight');

    // Runtime VM proof of setStudioCameraActive toggling plazaLampsGroup visibility
    const mockWorldCtx = { plazaLampsGroup: { name: 'CoastalPlazaStreetLamps', visible: true } };
    const setStudioFnMatch = wmJs.match(/export function setStudioCameraActive\([\s\S]*?\n\}/);
    assert.ok(setStudioFnMatch, 'Must export standalone setStudioCameraActive helper');
    const vmCtx = {};
    vm.runInNewContext(`${setStudioFnMatch[0].replace(/^export\s+/, '')}; this.setStudioCameraActive = setStudioCameraActive;`, vmCtx);
    vmCtx.setStudioCameraActive(mockWorldCtx, true);
    assert.equal(mockWorldCtx.plazaLampsGroup.visible, false, 'setStudioCameraActive(true) must hide foreground CoastalPlazaStreetLamps');
    vmCtx.setStudioCameraActive(mockWorldCtx, false);
    assert.equal(mockWorldCtx.plazaLampsGroup.visible, true, 'setStudioCameraActive(false) must restore CoastalPlazaStreetLamps cleanly');

    // 3E. Full v242 Parity, Exact 3 Obby ESM Imports, Zero Stale ?v=241, Clean FAQ & v189 CSS Guardrail
    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v243';"));
    assert.ok(sw.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v243';"));
    for (const [label, src] of [
        ['sw.js', sw],
        ['index.html', indexHtml],
        ['play.html', playHtml],
        ['play-join.html', playJoinHtml],
        ['faq/index.html', faqHtml],
        ['faq/faq.js', faqJs]
    ]) {
        assert.equal(src.includes('?v=241'), false, `${label} must have zero stale ?v=241 refs`);
        assert.equal(src.includes('fog-portal-v241'), false, `${label} must have zero stale fog-portal-v241 refs`);
    }
    const jsDir = path.join(ROOT, 'public', 'js');
    for (const f of fs.readdirSync(jsDir).filter((n) => n.endsWith('.js'))) {
        const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
        assert.equal(src.includes('?v=241'), false, `public/js/${f} must have zero stale ?v=241 refs`);
        const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
        assert.equal(/preserveDrawingBuffer\s*:\s*true/.test(codeOnly), false, `public/js/${f} must never set preserveDrawingBuffer: true`);
    }
    const horizonCode = horizonSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.equal(horizonCode.includes('RingGeometry'), false, 'koinonia-scenic-horizon.js must never use RingGeometry wave circles');

    const obbyImports = obbySrc.match(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];/gm) || [];
    assert.equal(obbyImports.length, 3, `Exact 3 top-level static ESM imports in koinonia-obby-core.js required (found ${obbyImports.length})`);

    assert.equal(FAQ_ASSET_VERSION, '243');
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must match renderFaqPageHtml() byte-for-byte');
    assert.ok(faqHtml.includes('Synced · v243 / Current Portal Features'));
    for (const gid of [
        'growth-koinonia-v242-game-specific-party-rooms-and-synced-launch',
        'growth-koinonia-v242-community-trophy-rankings-hub'
    ]) {
        const idx = faqHtml.indexOf(`id="${gid}"`);
        assert.ok(idx > 0, `FAQ must include ${gid}`);
        const slice = faqHtml.slice(idx, faqHtml.indexOf('</article>', idx));
        assert.equal(/\b3D\b/i.test(slice), false, `New v242 FAQ guide ${gid} must avoid unnecessary "3D" labels`);
    }

    const landIdx = ehCss.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0);
    assert.equal(ehCss.slice(landIdx).includes('margin-left: auto'), false, 'v189 CSS guardrail: zero margin-left: auto after landscape 540px block');
});
