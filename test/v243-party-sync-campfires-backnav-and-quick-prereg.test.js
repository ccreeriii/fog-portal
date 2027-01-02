'use strict';

/**
 * FOG Portal v243 — Synchronized Party Launch + Zero-Flicker Modal Patching,
 * Campfire Branding / ? Explainer / Create(3) & Join(15) Caps / Delete Campfire,
 * In-Koinonia Modal <- Back Navigation Stack, Stay-in-Koinonia Event Pre-Reg
 * (Members + Guest Quick Pre-Register Popup) & Floating Portal Back Pill + v243 Parity
 *
 * test/v243-party-sync-campfires-backnav-and-quick-prereg.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const sqlite3 = require('sqlite3');

const fsp = fs.promises;
const ROOT = path.resolve(__dirname, '..');

const { initEmberHavenSchema } = require(path.join(ROOT, 'lib', 'ember-haven-schema'));
const { initKoinoniaSchema } = require(path.join(ROOT, 'lib', 'koinonia-schema'));
const { mountKoinoniaRoutes } = require(path.join(ROOT, 'routes', 'koinonia'));
const { mountKoinoniaPublicRoutes } = require(path.join(ROOT, 'routes', 'koinonia-public'));
const { mountKoinoniaCampfireRoutes } = require(path.join(ROOT, 'routes', 'koinonia-campfires'));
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

function openSseClient(baseUrl, urlPath, headers = {}) {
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
            headers: { Accept: 'text/event-stream', ...headers }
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
                    let data = dataStr;
                    try { data = JSON.parse(dataStr); } catch (_err) {}
                    const item = { event: evName, data };
                    events.push(item);
                    for (let i = waiters.length - 1; i >= 0; i -= 1) {
                        if (waiters[i].pred(item)) {
                            const w = waiters.splice(i, 1)[0];
                            clearTimeout(w.timer);
                            w.resolve(item);
                        }
                    }
                }
            });
            resolve({
                events,
                waitFor(pred, timeoutMs = 4000) {
                    const existing = events.find(pred);
                    if (existing) return Promise.resolve(existing);
                    return new Promise((resW, rejW) => {
                        const timer = setTimeout(() => rejW(new Error('SSE event timed out')), timeoutMs);
                        waiters.push({ pred, resolve: resW, timer });
                    });
                },
                close() {
                    try { req.destroy(); } catch (_err) {}
                    try { res.destroy(); } catch (_err) {}
                }
            });
        });
        req.on('error', reject);
        req.end();
    });
}

async function createTestHarness() {
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v243-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const db = new sqlite3.Database(dbPath);

    await runSql(db, `CREATE TABLE IF NOT EXISTS youth (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        age INTEGER,
        qr_code TEXT UNIQUE,
        affiliation_type TEXT DEFAULT 'fog_member',
        home_community_name TEXT,
        home_site_id INTEGER,
        home_site_other TEXT,
        created_at TEXT
    )`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        event_date TEXT,
        time_start TEXT,
        venue TEXT,
        site_other TEXT,
        prereg_title TEXT,
        prereg_subtitle TEXT,
        category TEXT,
        created_at TEXT
    )`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS attendance (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        youth_id INTEGER,
        event_id INTEGER,
        checked_in_at TEXT,
        UNIQUE(youth_id, event_id)
    )`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS pre_registrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        youth_id INTEGER,
        event_id INTEGER,
        created_at TEXT,
        affiliation_at_registration TEXT,
        home_community_at_registration TEXT,
        home_site_id_at_registration INTEGER,
        home_site_other_at_registration TEXT,
        UNIQUE(youth_id, event_id)
    )`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS small_groups (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        leader_id INTEGER,
        meeting_schedule TEXT,
        venue TEXT,
        group_type TEXT DEFAULT 'campfire',
        games_enabled INTEGER NOT NULL DEFAULT 0,
        created_at TEXT
    )`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS small_group_members (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_id INTEGER,
        youth_id INTEGER,
        role TEXT DEFAULT 'Member',
        status TEXT DEFAULT 'Approved',
        joined_at TEXT,
        UNIQUE(group_id, youth_id)
    )`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE,
        password TEXT,
        permissions TEXT,
        youth_id INTEGER,
        created_at TEXT
    )`);

    await initEmberHavenSchema(db);
    await initKoinoniaSchema(db);

    // Seed 20 members (id 1..20) + 1 leader (id 1 has shepherd lead oversight)
    for (let i = 1; i <= 20; i += 1) {
        await runSql(
            db,
            `INSERT INTO youth (id, name, age, qr_code, affiliation_type, created_at) VALUES (?, ?, 20, ?, 'fog_member', datetime('now'))`,
            [i, `Member ${i}`, `QR-M${i}`]
        );
    }
    await runSql(
        db,
        `INSERT INTO events (id, name, event_date, time_start, venue, created_at) VALUES (101, 'Torchbearer Youth Rally', '2027-01-15', '3:00 PM', 'FOG Center Cebu', datetime('now'))`
    );

    const app = express();
    app.use(express.json());

    function authFromReq(req) {
        const rawId = req.headers['x-test-youth-id'];
        if (!rawId) return null;
        const yid = Number(rawId);
        if (!Number.isInteger(yid) || yid <= 0) return null;
        const isLeader = String(req.headers['x-test-leader'] || '') === '1';
        return {
            userId: yid,
            youthId: yid,
            username: `member${yid}`,
            role: isLeader ? 'admin' : 'member',
            permissions: isLeader ? ['access_shepherd_lead', 'access_discipleship', 'koinonia_group_steward'] : [],
            member: { id: yid, name: `Member ${yid}`, affiliation_type: 'fog_member' }
        };
    }

    function requireAuth(req, res, next) {
        const auth = authFromReq(req);
        if (!auth) return res.status(401).json({ ok: false, error: 'Unauthorized' });
        req.auth = auth;
        return next();
    }

    async function loadOptionalAuthorizationContext(req) {
        return authFromReq(req);
    }

    const idempotencyGuard = (_req, _res, next) => next();

    mountKoinoniaRoutes(app, {
        db,
        requireAuth,
        idempotencyGuard,
        getManilaTime: () => '2026-12-31 20:00:00',
        logActivity: () => {}
    });
    mountKoinoniaPublicRoutes(app, {
        db,
        requireAuth,
        loadOptionalAuthorizationContext,
        getManilaTime: () => '2026-12-31 20:00:00',
        logActivity: () => {}
    });
    mountKoinoniaCampfireRoutes(app, {
        db,
        requireAuth,
        requireNonExplorer: requireAuth,
        loadOptionalAuthorizationContext,
        logActivity: () => {}
    });

    const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    return {
        db,
        baseUrl,
        async cleanup() {
            await new Promise((r) => server.close(() => r()));
            await closeDb(db);
            await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
        }
    };
}

test('v243 Goal 1: Party launch dual-path (SSE party_launch + /party/active pendingLaunch & launchPayload) + autoJoinRoomCode & non-flicker modal patching', async () => {
    const h = await createTestHarness();
    let sseGuest = null;
    try {
        const hostHeaders = { 'x-test-youth-id': '1' };
        const friendHeaders = { 'x-test-youth-id': '2' };

        // Put both players online via presence heartbeat
        await httpJson(h.baseUrl, 'POST', '/api/koinonia/presence', {
            headers: hostHeaders,
            body: { x: 1, z: 1, facingY: 0, state: 'standing' }
        });
        await httpJson(h.baseUrl, 'POST', '/api/koinonia/presence', {
            headers: friendHeaders,
            body: { x: 3, z: 2, facingY: 0, state: 'standing' }
        });

        // Connect invited friend to SSE stream
        sseGuest = await openSseClient(h.baseUrl, '/api/koinonia/public/presence/stream', friendHeaders);

        // Host creates a Party Room
        const createRes = await httpJson(h.baseUrl, 'POST', '/api/koinonia/party/create', {
            headers: hostHeaders,
            body: { gameMode: 'dawnbreak_coop', dayNumber: 2 }
        });
        assert.equal(createRes.status, 200);
        assert.equal(createRes.json.ok, true);
        const partyId = createRes.json.party.partyId;
        const internalRoomCode = createRes.json.party.internalRoomCode;
        assert.ok(internalRoomCode && internalRoomCode.length >= 4);

        // Host invites friend (youthId 2)
        const invRes = await httpJson(h.baseUrl, 'POST', `/api/koinonia/party/${partyId}/invite`, {
            headers: hostHeaders,
            body: { targetYouthIds: [2] }
        });
        assert.equal(invRes.status, 200);
        assert.equal(invRes.json.invitedCount, 1);

        // Friend accepts
        const accRes = await httpJson(h.baseUrl, 'POST', `/api/koinonia/party/${partyId}/respond`, {
            headers: friendHeaders,
            body: { action: 'accept' }
        });
        assert.equal(accRes.status, 200);
        assert.equal(accRes.json.party.members.filter((m) => m.state === 'joined').length, 2);

        // Host starts the game
        const launchEventPromise = sseGuest.waitFor((e) => e.event === 'party_launch');
        const startRes = await httpJson(h.baseUrl, 'POST', `/api/koinonia/party/${partyId}/start`, {
            headers: hostHeaders,
            body: {}
        });
        assert.equal(startRes.status, 200);
        assert.equal(startRes.json.ok, true);
        assert.equal(startRes.json.launch.internalRoomCode, internalRoomCode);
        assert.equal(startRes.json.launch.countdownSec, 3);
        assert.ok(startRes.json.party.launchPayload);
        assert.equal(startRes.json.party.launchPayload.internalRoomCode, internalRoomCode);

        // 1) Verify invited player received SSE party_launch
        const sseEvt = await launchEventPromise;
        assert.equal(sseEvt.event, 'party_launch');
        assert.equal(sseEvt.data.partyId, partyId);
        assert.equal(sseEvt.data.internalRoomCode, internalRoomCode);
        assert.equal(sseEvt.data.dayNumber, 2);

        // 2) Verify GET /api/koinonia/party/active returns durable pendingLaunch + launchPayload for invited friend
        const activeRes = await httpJson(h.baseUrl, 'GET', '/api/koinonia/party/active', { headers: friendHeaders });
        assert.equal(activeRes.status, 200);
        assert.ok(activeRes.json.pendingLaunch);
        assert.equal(activeRes.json.pendingLaunch.partyId, partyId);
        assert.equal(activeRes.json.pendingLaunch.internalRoomCode, internalRoomCode);
        assert.ok(activeRes.json.activeParty);
        assert.ok(['starting', 'launched'].includes(activeRes.json.activeParty.status));
        assert.ok(activeRes.json.activeParty.launchPayload);

        // 3) Static verification of 1200ms poll loop, autoJoinRoomCode/skipPreGameLobby across all launchers, and in-place DOM patching
        const ehSrc = await fsp.readFile(path.join(ROOT, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
        assert.match(ehSrc, /1200\);/, 'startPartyPollLoop must poll every 1200ms while in a party');
        assert.match(ehSrc, /autoJoinRoomCode:\s*internalCode/, 'launchFromGameParty must pass autoJoinRoomCode');
        assert.match(ehSrc, /skipPreGameLobby:\s*true/, 'launchFromGameParty must pass skipPreGameLobby: true');
        assert.match(ehSrc, /data-eh-party-countdown="1"/, 'Party room shell must have dedicated countdown slot');
        assert.match(ehSrc, /data-eh-party-members="1"/, 'Party room shell must have dedicated members slot');
        assert.match(ehSrc, /data-eh-party-chat-list="1"/, 'Party room shell must have dedicated chat list slot');
        assert.match(ehSrc, /data-eh-party-actions="1"/, 'Party room shell must have dedicated actions slot');
        assert.match(ehSrc, /const patchIfChanged =/, 'Party room updates must patch in-place without replacing sheetEl.innerHTML');

        for (const rel of [
            'public/js/koinonia-dawnbreak-3d.js',
            'public/js/koinonia-builders-bay.js',
            'public/js/koinonia-sports-fest.js',
            'public/js/koinonia-sports.js',
            'public/js/koinonia-summit-trials.js'
        ]) {
            const src = await fsp.readFile(path.join(ROOT, rel), 'utf8');
            assert.match(src, /autoJoinRoomCode/, `${rel} must honor autoJoinRoomCode`);
        }
    } finally {
        if (sseGuest) sseGuest.close();
        await h.cleanup();
    }
});

test('v243 Goal 2: Campfire ? explainer, create max 3 cap (promoted Fire Circles excluded), DELETE /campfires/:id freeing a slot, join max 15 cap & exact 31 koinonia_* tables', async () => {
    const h = await createTestHarness();
    try {
        // Verify exact 31 koinonia_* SQLite tables + 1 coop_chat_audit_logs
        const tables = await allSql(h.db, `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name`);
        assert.equal(tables.length, 31, `Expected exact 31 koinonia_* tables, got ${tables.length}: ${tables.map((t) => t.name).join(', ')}`);
        const auditTbl = await allSql(h.db, `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'coop_chat_audit_logs'`);
        assert.equal(auditTbl.length, 1);

        const member1 = { 'x-test-youth-id': '1' };
        const leader1 = { 'x-test-youth-id': '1', 'x-test-leader': '1' };
        const member2 = { 'x-test-youth-id': '2' };

        // Create 3 Campfires as member 1 -> all succeed
        const createdIds = [];
        for (let i = 0; i < 3; i += 1) {
            const r = await httpJson(h.baseUrl, 'POST', '/api/koinonia/public/campfires', {
                headers: member1,
                body: { presetName: 'Sunset Crew', emblemKey: 'flame' }
            });
            assert.equal(r.status, 201);
            createdIds.push(r.json.campfire.id);
        }

        // 4th Campfire rejected with 400 CAMPFIRE_CREATE_LIMIT_REACHED
        const fourth = await httpJson(h.baseUrl, 'POST', '/api/koinonia/public/campfires', {
            headers: member1,
            body: { presetName: 'Harbor Squad', emblemKey: 'lantern' }
        });
        assert.equal(fourth.status, 400);
        assert.equal(fourth.json.code, 'CAMPFIRE_CREATE_LIMIT_REACHED');

        // Another member (non-creator, non-leader) cannot DELETE member 1's Campfire -> 403
        const forbiddenDel = await httpJson(h.baseUrl, 'DELETE', `/api/koinonia/campfires/${createdIds[0]}`, {
            headers: member2
        });
        assert.equal(forbiddenDel.status, 403);

        // Creator deletes 1 Campfire -> 200 and frees a slot!
        const okDel = await httpJson(h.baseUrl, 'DELETE', `/api/koinonia/campfires/${createdIds[0]}`, {
            headers: member1
        });
        assert.equal(okDel.status, 200);
        assert.equal(okDel.json.deleted, true);
        assert.equal(okDel.json.quota.createdCount, 2);

        // Now member 1 can create a 3rd active Campfire again!
        const replacement = await httpJson(h.baseUrl, 'POST', '/api/koinonia/public/campfires', {
            headers: member1,
            body: { presetName: 'Summit Seekers', emblemKey: 'mountain' }
        });
        assert.equal(replacement.status, 201);
        const toPromoteId = replacement.json.campfire.id;

        // Promote one of member 1's Campfires into a permanent Fire Circle -> does NOT count against the 3-Campfire cap!
        const promo = await httpJson(h.baseUrl, 'POST', `/api/koinonia/campfires/${toPromoteId}/promote-fire-circle`, {
            headers: leader1,
            body: { fireCircleName: 'Cebu Lighthouse Fire Circle' }
        });
        assert.equal(promo.status, 200);
        assert.ok(promo.json.promotedSmallGroupId > 0);

        const afterPromoCreate = await httpJson(h.baseUrl, 'POST', '/api/koinonia/public/campfires', {
            headers: member1,
            body: { presetName: 'Beacon Builders', emblemKey: 'anchor' }
        });
        assert.equal(afterPromoCreate.status, 201, 'Promoted Fire Circles must not count against the 3 active Campfires create limit');

        // Join cap (max 15 active Campfires) tested with member 20 joining 15 Campfires created by members 3..18
        const inviteCodes = [];
        for (let mId = 3; mId <= 18; mId += 1) {
            const cRes = await httpJson(h.baseUrl, 'POST', '/api/koinonia/public/campfires', {
                headers: { 'x-test-youth-id': String(mId) },
                body: { presetName: 'Island Explorers', emblemKey: 'compass' }
            });
            assert.equal(cRes.status, 201);
            inviteCodes.push(cRes.json.campfire.inviteCode);
        }
        const joiner = { 'x-test-youth-id': '20' };
        for (let i = 0; i < 15; i += 1) {
            const jRes = await httpJson(h.baseUrl, 'POST', '/api/koinonia/public/campfires/join', {
                headers: joiner,
                body: { inviteCode: inviteCodes[i] }
            });
            assert.equal(jRes.status, 200, `Join #${i + 1} should succeed`);
        }
        const sixteenth = await httpJson(h.baseUrl, 'POST', '/api/koinonia/public/campfires/join', {
            headers: joiner,
            body: { inviteCode: inviteCodes[15] }
        });
        assert.equal(sixteenth.status, 400);
        assert.equal(sixteenth.json.code, 'CAMPFIRE_JOIN_LIMIT_REACHED');

        // Verify UI has ? explainer button & popover + quota counter
        const cfUiSrc = await fsp.readFile(path.join(ROOT, 'public', 'js', 'koinonia-campfires-ui.js'), 'utf8');
        assert.match(cfUiSrc, /data-eh-campfire-explainer="1"/);
        assert.match(cfUiSrc, /What is a Campfire\?/);
        assert.match(cfUiSrc, /Created:.*Joined:/);
        assert.match(cfUiSrc, /Delete Campfire/);
    } finally {
        await h.cleanup();
    }
});

test('v243 Goals 3 & 4 + Parity: Modal <- Back stack, Guest Quick Pre-Register (duplicate guard + zero PII), Floating Portal Back Pill & v243/v189 guardrails', async () => {
    const h = await createTestHarness();
    try {
        // 1) Guest Quick Pre-Register validation: guest_other_community requires homeCommunity
        const badGuest = await httpJson(h.baseUrl, 'POST', '/api/koinonia/public/events/101/preregister', {
            body: {
                fullName: 'Maria Santos',
                communityStatus: 'guest_other_community',
                homeCommunity: ''
            }
        });
        assert.equal(badGuest.status, 400);
        assert.equal(badGuest.json.code, 'HOME_COMMUNITY_REQUIRED');

        // 2) Valid Guest Quick Pre-Register (no password, no account creation, zero PII leaked in response)
        const okGuest = await httpJson(h.baseUrl, 'POST', '/api/koinonia/public/events/101/preregister', {
            body: {
                fullName: 'Maria Santos',
                communityStatus: 'exploring',
                contact: '0917-555-0199'
            }
        });
        assert.equal(okGuest.status, 201);
        assert.equal(okGuest.json.ok, true);
        assert.equal(okGuest.json.preRegistered, true);
        assert.equal(okGuest.json.alreadyPreRegistered, false);
        assert.equal(okGuest.text.includes('0917-555-0199'), false, 'Contact PII must never be echoed in response');
        assert.equal(okGuest.text.includes('Maria Santos'), false, 'Full name PII must not be echoed in public response');

        // 3) Duplicate guard (case-insensitive trimmed full_name on same event_id) -> alreadyPreRegistered: true, zero duplicate rows
        const dupGuest = await httpJson(h.baseUrl, 'POST', '/api/koinonia/public/events/101/preregister', {
            body: {
                fullName: '  maria santos  ',
                communityStatus: 'exploring'
            }
        });
        assert.equal(dupGuest.status, 200);
        assert.equal(dupGuest.json.ok, true);
        assert.equal(dupGuest.json.alreadyPreRegistered, true);

        const rows = await allSql(h.db, `SELECT id, youth_id, event_id, guest_full_name FROM pre_registrations WHERE event_id = 101`);
        assert.equal(rows.length, 1, 'Duplicate guard must prevent duplicate pre_registrations rows');
        assert.equal(rows[0].youth_id, null, 'Guest quick pre-reg must not force account creation');

        // 4) Static verification of Modal <- Back stack, Guest Quick Pre-Reg modal, and Floating Portal Back Pill
        const ehSrc = await fsp.readFile(path.join(ROOT, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
        assert.match(ehSrc, /modalNavStack/, 'ember-haven-3d.js must implement modalNavStack');
        assert.match(ehSrc, /data-eh-modal-back/, 'ember-haven-3d.js must render data-eh-modal-back Back button');
        assert.match(ehSrc, /ehGuestQuickPreRegModal/, 'ember-haven-3d.js must render #ehGuestQuickPreRegModal');
        assert.match(ehSrc, /fog_return_to_koinonia/, 'jumpToPortalTarget must set fog_return_to_koinonia flag');

        const indexHtml = await fsp.readFile(path.join(ROOT, 'public', 'index.html'), 'utf8');
        assert.match(indexHtml, /id="fogReturnToKoinoniaBtn"/, 'index.html must include floating #fogReturnToKoinoniaBtn');
        const appJs = await fsp.readFile(path.join(ROOT, 'public', 'js', 'app.js'), 'utf8');
        assert.match(appJs, /fogReturnToKoinoniaBtn/, 'app.js must wire #fogReturnToKoinoniaBtn');
        assert.match(appJs, /fog_return_to_koinonia/, 'app.js must read and clear fog_return_to_koinonia');

        // 5) Runtime v243 parity + v189 CSS + obby-core 3 static ESM imports + zero preserveDrawingBuffer: true
        const swSrc = await fsp.readFile(path.join(ROOT, 'public', 'sw.js'), 'utf8');
        assert.match(swSrc, /fog-portal-v252/);
        assert.match(swSrc, /fog-portal-media-v252/);
        assert.equal(FAQ_ASSET_VERSION, '252');
        const faqHtml = renderFaqPageHtml({ role: 'member', previewRole: 'member' });
        assert.match(faqHtml, /\?v=252/);

        const cssSrc = await fsp.readFile(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
        const landscapeIdx = cssSrc.indexOf('@media (orientation: landscape) and (max-height: 540px)');
        assert.ok(landscapeIdx >= 0, 'Expected v189 landscape media query in ember-haven-3d.css');
        const afterLandscape = cssSrc.slice(landscapeIdx);
        assert.equal(/margin-left\s*:\s*auto/i.test(afterLandscape), false, 'v189 guardrail: NO margin-left: auto after landscape max-height: 540px');

        const obbyCoreSrc = await fsp.readFile(path.join(ROOT, 'public', 'js', 'koinonia-obby-core.js'), 'utf8');
        const staticImports = obbyCoreSrc.match(/^\s*import\s+[^;]+;/gm) || [];
        assert.equal(staticImports.length, 3, `Expected exact 3 static ESM imports in koinonia-obby-core.js, got ${staticImports.length}`);

        assert.equal(/preserveDrawingBuffer\s*:\s*true/.test(ehSrc), false, 'Guardrail: zero preserveDrawingBuffer: true');
    } finally {
        await h.cleanup();
    }
});
