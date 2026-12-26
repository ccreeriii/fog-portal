'use strict';

/**
 * FOG Portal v188 — Koinonia Public Open-World General Game & Community-Stewarded Campfires
 * test/v188-koinonia-general-open-world-and-campfires.test.js
 *
 * Covers:
 * 1. Schema Parity: 24 koinonia_* tables under PRAGMA foreign_keys = ON.
 * 2. Strict Public-Mode Separation: public worldMode hides Alpha/Bible/Ministry drawers,
 *    exposes 4 Public Dock triggers & 6 General Districts, preserves Member Portal mode,
 *    and guest cookies receive HTTP 401 on /api/koinonia/stories & /api/koinonia/alpha-obby/1.
 * 3. Summit Trials (3 courses x 3 tiers), anti-spoof <8000ms rejection, Zero-Fall Gold Master Crown,
 *    Top-15 zero-PII & incognito-safe leaderboard, Public Hoops, Public Builders Bay 2-4P Co-Op
 *    (+ HTTP 400 on free-text callouts), 7-day Values Theme, and Shared Community Goal Bar unlock at 100%.
 * 4. Community-Stewarded Campfires (ZERO "Koinonia Circle" naming): non-Steward pending_steward
 *    (4-seat cap 409, cheers 409, free-text 400, zero PII), Steward claim/create -> active (12 seats,
 *    founder stays founder, steward becomes steward, Event Invite card), last-Steward leave -> needs_steward,
 *    full RBAC (401/403/200), Oversight promote-fire-circle & archive, and koinonia.fogmin.site/?campfire= 302.
 * 5. Atomic Guest Merge: Campfires + Summit Trials + Hoops migrate cleanly to youth_id with zero
 *    duplicates, MIN(best_ms) preserved on conflict, and zero point_transactions LP inflation.
 * 6. Parity: fog-portal-v189 SW precache + network-only bypass & /faq/ v188 sync.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const sqlite3 = require('sqlite3');

const fsp = fs.promises;
const repositoryRoot = path.resolve(__dirname, '..');
const { initEmberHavenSchema } = require(path.join(repositoryRoot, 'lib', 'ember-haven-schema'));
const { initKoinoniaSchema } = require(path.join(repositoryRoot, 'lib', 'koinonia-schema'));
const { GUEST_COOKIE_NAME } = require(path.join(repositoryRoot, 'lib', 'koinonia-guest'));
const {
    WEEKLY_VALUES_THEMES,
    SUMMIT_COURSES,
    getValuesThemeForDate
} = require(path.join(repositoryRoot, 'lib', 'koinonia-world-loop'));
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require(path.join(repositoryRoot, 'lib', 'help-faq'));

function runSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function getSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || null)));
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

function httpRequest(port, reqPath, { method = 'GET', headers = {}, body = null } = {}) {
    return new Promise((resolve, reject) => {
        const payload = body !== null && body !== undefined
            ? (typeof body === 'string' ? body : JSON.stringify(body))
            : null;
        const reqHeaders = { ...headers };
        if (payload !== null && !reqHeaders['Content-Type'] && !reqHeaders['content-type']) {
            reqHeaders['Content-Type'] = 'application/json';
            reqHeaders['Content-Length'] = Buffer.byteLength(payload);
        }
        const req = http.request(
            {
                hostname: '127.0.0.1',
                port,
                path: reqPath,
                method,
                headers: reqHeaders
            },
            (res) => {
                const chunks = [];
                res.on('data', (c) => chunks.push(c));
                res.on('end', () => {
                    const text = Buffer.concat(chunks).toString('utf8');
                    let json = null;
                    try { json = JSON.parse(text); } catch (_err) {}
                    resolve({ status: res.statusCode, headers: res.headers, text, json });
                });
            }
        );
        req.on('error', reject);
        if (payload !== null) req.write(payload);
        req.end();
    });
}

function extractCookiePair(setCookieHeader, cookieName) {
    const list = Array.isArray(setCookieHeader) ? setCookieHeader : (setCookieHeader ? [setCookieHeader] : []);
    for (const raw of list) {
        const first = String(raw).split(';')[0].trim();
        if (first.startsWith(`${cookieName}=`)) {
            return { pair: first, raw, value: decodeURIComponent(first.slice(cookieName.length + 1)) };
        }
    }
    return null;
}

async function bootIsolatedServer(t) {
    const tmpRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v188-srv-'));
    await fsp.symlink(path.join(repositoryRoot, 'node_modules'), path.join(tmpRoot, 'node_modules'), 'junction');
    await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(tmpRoot, 'lib'), { recursive: true });
    await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(tmpRoot, 'routes'), { recursive: true });
    await fsp.mkdir(path.join(tmpRoot, 'public', 'img'), { recursive: true });
    for (const dir of ['terms', 'privacy']) {
        await fsp.cp(path.join(repositoryRoot, 'public', dir), path.join(tmpRoot, 'public', dir), { recursive: true });
    }
    await fsp.copyFile(path.join(repositoryRoot, 'public', 'play.html'), path.join(tmpRoot, 'public', 'play.html'));

    let isolatedSource = fs.readFileSync(path.join(repositoryRoot, 'server.js'), 'utf8');
    for (const [original, replacement] of [
        ['void runDatabaseBackup();', 'void Promise.resolve();'],
        ['setInterval(() => { void runDatabaseBackup(); }, 1000 * 60 * 60);', 'setInterval(() => {}, 1000 * 60 * 60).unref();'],
        ["cron.schedule('0 9 * * 1',", "((expression, task, options) => ({ stop() {} }))('0 9 * * 1',"],
        ['startServerAfterRuntimeSchemaReady();', 'module.exports = { app, db, sessionStore, legalAcceptanceStore, ready: applyDeterministicRuntimeMigration() };']
    ]) {
        assert.ok(isolatedSource.includes(original), `isolation hook exists: ${original}`);
        isolatedSource = isolatedSource.replace(original, replacement);
    }
    const serverPath = path.join(tmpRoot, 'server.js');
    await fsp.writeFile(serverPath, isolatedSource, 'utf8');

    const loaded = require(serverPath);
    await loaded.ready;

    const server = http.createServer(loaded.app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    t.after(async () => {
        if (loaded.app && loaded.app.locals && loaded.app.locals.emberHavenCoop && typeof loaded.app.locals.emberHavenCoop.destroy === 'function') {
            loaded.app.locals.emberHavenCoop.destroy();
        }
        if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
        await new Promise((resolve) => server.close(() => resolve()));
        await closeDb(loaded.db);
        delete require.cache[serverPath];
        try {
            await fsp.rm(tmpRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
        } catch (_rmErr) {}
    });

    return { ...loaded, server, port, tmpRoot };
}

async function seedMember(srv, { name, email, affiliationType = null, permissions = [], role = 'Member' }) {
    const qrCode = `FOG-PASS-${Math.floor(1000 + Math.random() * 8999)}`;
    const youth = await runSql(
        srv.db,
        `INSERT INTO youth (name, email, qr_code, password, account_tier, affiliation_type, email_verified, created_at)
         VALUES (?, ?, ?, 'fixture', ?, ?, 1, datetime('now'))`,
        [name, email, qrCode, role, affiliationType]
    );
    const permList = Array.isArray(permissions)
        ? permissions
        : Object.keys(permissions || {}).filter((k) => Boolean(permissions[k]));
    const user = await runSql(
        srv.db,
        `INSERT INTO users (username, password, permissions, youth_id, created_at)
         VALUES (?, 'fixture', ?, ?, datetime('now'))`,
        [qrCode, JSON.stringify(permList), youth.lastID]
    );
    await srv.legalAcceptanceStore.acceptCurrentPolicies({ userId: user.lastID, accepted: true });
    const sid = `v188-sid-${user.lastID}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    srv.sessionStore.set(sid, {
        userId: user.lastID,
        youthId: youth.lastID,
        username: qrCode,
        createdAt: Date.now(),
        expiresAt: Date.now() + 3600_000
    });
    return { youthId: youth.lastID, userId: user.lastID, qrCode, cookie: `koinonia_session=${sid}` };
}

async function createGuest(srv, displayName, ip = '10.0.0.1') {
    const res = await httpRequest(srv.port, '/api/koinonia/public/guest', {
        method: 'POST',
        headers: { 'X-Forwarded-For': ip },
        body: {
            displayName,
            avatar: { robeColor: 'ember-orange', hairStyle: 'short', hairColor: 'espresso', skinTone: 'tone-3', accessory: 'lantern' }
        }
    });
    assert.equal(res.status, 201, `Guest creation for ${displayName} succeeded: ${res.text}`);
    const cookie = extractCookiePair(res.headers['set-cookie'], GUEST_COOKIE_NAME);
    assert.ok(cookie && cookie.pair, 'Guest cookie issued');
    return { cookie: cookie.pair, profile: res.json.profile };
}

// =========================================================================
// 1. SCHEMA PARITY: 24 koinonia_* TABLES UNDER PRAGMA foreign_keys = ON
// =========================================================================
test('v188 — 1. Schema parity: 24 koinonia_* tables under PRAGMA foreign_keys = ON', async () => {
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v188-schema-'));
    const db = new sqlite3.Database(path.join(tmpDir, 'schema.sqlite'));
    try {
        await runSql(db, 'PRAGMA foreign_keys = ON');
        await runSql(db, 'CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)');
        await runSql(db, 'CREATE TABLE small_groups (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, leader_id INTEGER, meeting_schedule TEXT, venue TEXT, group_type TEXT, games_enabled INTEGER, created_at TEXT)');
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        await initKoinoniaSchema(db); // idempotent

        const fkRow = await getSql(db, 'PRAGMA foreign_keys');
        assert.equal(fkRow.foreign_keys, 1);

        const tables = (await allSql(
            db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC`
        )).map((r) => r.name);
        assert.equal(tables.length, 24, `Expected exactly 24 koinonia_* tables, found ${tables.length}: ${tables.join(', ')}`);
        for (const expected of [
            'koinonia_campfires',
            'koinonia_campfire_members',
            'koinonia_campfire_activities',
            'koinonia_community_goals',
            'koinonia_summit_scores'
        ]) {
            assert.ok(tables.includes(expected), `Missing table ${expected}`);
        }
    } finally {
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
});

// =========================================================================
// 2. STRICT PUBLIC-MODE SEPARATION & GUEST PRIVACY FIREWALL
// =========================================================================
test('v188 — 2. Strict Public-Mode Isolation vs Member Portal & guest 401 on Alpha/Stories', async (t) => {
    const srv = await bootIsolatedServer(t);
    const guest = await createGuest(srv, 'Mika');

    // Guest cookies MUST receive HTTP 401 on internal Alpha & Story endpoints
    const storiesRes = await httpRequest(srv.port, '/api/koinonia/stories', {
        headers: { Cookie: guest.cookie }
    });
    assert.equal(storiesRes.status, 401, 'Guest blocked from /api/koinonia/stories');

    const alphaRes = await httpRequest(srv.port, '/api/koinonia/alpha-obby/1', {
        headers: { Cookie: guest.cookie }
    });
    assert.equal(alphaRes.status, 401, 'Guest blocked from /api/koinonia/alpha-obby/1');

    // Verify source contract for Public Mode isolation & 4 Dock triggers + 6 General Districts
    const entryJs = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-public-entry.js'), 'utf8');
    const engineJs = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const worldMapJs = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-world-map.js'), 'utf8');

    assert.ok(entryJs.includes("worldMode: 'public'"), '/play entry launches in strict public worldMode');
    assert.ok(!entryJs.includes('Bible stories'), '/play guest picker does not pitch Bible stories');
    assert.ok(engineJs.includes('data-eh-dock-public="1"'), 'Dedicated public dock rendered in public mode');
    assert.ok(engineJs.includes('data-eh-open-campfires="1"') && engineJs.includes('data-eh-open-public-play="1"') && engineJs.includes('data-eh-open-world-loop="1"'), 'Public dock exposes Campfires, Play, Districts, Goals');
    // Member portal Alpha & Story Rescue remain intact
    assert.ok(engineJs.includes('data-ember-haven-action="open-campaign"') && engineJs.includes('data-ember-haven-action="open-rescue-mode"'), 'Member Portal Alpha & Story Rescue preserved');

    for (const slug of ['campfire-commons', 'sports-fest-grounds', 'summit-trials', 'builders-bay', 'adventure-values-cove', 'torchbearers-live-stage']) {
        assert.ok(worldMapJs.includes(`'${slug}'`), `Public district ${slug} defined in koinonia-world-map.js`);
    }
});

// =========================================================================
// 3. SUMMIT TRIALS, PUBLIC HOOPS, BUILDERS BAY CO-OP & SHARED COMMUNITY GOAL BAR
// =========================================================================
test('v188 — 3. Summit Trials (3x3), anti-spoof, Zero-Fall Crown, Hoops, Co-Op & Goal Bar 100%', async (t) => {
    const srv = await bootIsolatedServer(t);
    const guest = await createGuest(srv, 'SkyKid');
    const hiddenMember = await seedMember(srv, { name: 'Secret Member', email: 'secret@example.com' });
    await runSql(
        srv.db,
        `INSERT INTO koinonia_preferences (youth_id, incognito_mode, share_first_name_only, public_badges_json, updated_at)
         VALUES (?, 1, 1, '[]', datetime('now'))`,
        [hiddenMember.youthId]
    );

    // 7-day Values Theme sanity
    assert.equal(Object.keys(WEEKLY_VALUES_THEMES).length, 7);
    assert.equal(SUMMIT_COURSES.length, 3);
    assert.equal(getValuesThemeForDate('2026-12-28').key, 'courage'); // Monday

    // Anti-spoof < 8000ms rejected with 400
    const spoofRes = await httpRequest(srv.port, '/api/koinonia/public/summit/complete', {
        method: 'POST',
        headers: { Cookie: guest.cookie },
        body: { courseSlug: 'sky-ridge-run', tier: 'master', elapsedMs: 3200, falls: 0 }
    });
    assert.equal(spoofRes.status, 400);
    assert.equal(spoofRes.json.code, 'INVALID_TIME_TOO_FAST');

    // Valid Gold Master run with 0 falls -> Gold Master Crown!
    const masterRes = await httpRequest(srv.port, '/api/koinonia/public/summit/complete', {
        method: 'POST',
        headers: { Cookie: guest.cookie },
        body: { courseSlug: 'starlight-spire-climb', tier: 'master', elapsedMs: 42500, falls: 0 }
    });
    assert.equal(masterRes.status, 200);
    assert.equal(masterRes.json.medal, 'gold_crown');
    assert.equal(masterRes.json.zeroFallCrown, true);
    assert.ok(masterRes.json.communityGoal.currentPoints >= 15);
    assert.ok(String(masterRes.headers['cache-control'] || '').includes('no-store'));

    // Incognito member completes same course faster -> hidden from public leaderboard!
    const incogRes = await httpRequest(srv.port, '/api/koinonia/public/summit/complete', {
        method: 'POST',
        headers: { Cookie: hiddenMember.cookie },
        body: { courseSlug: 'starlight-spire-climb', tier: 'master', elapsedMs: 25000, falls: 0 }
    });
    assert.equal(incogRes.status, 200);

    const lbRes = await httpRequest(srv.port, '/api/koinonia/public/summit/leaderboard?course=starlight-spire-climb&tier=master');
    assert.equal(lbRes.status, 200);
    assert.equal(lbRes.json.entries.length, 1, 'Incognito member excluded from Top-15 leaderboard');
    assert.equal(lbRes.json.entries[0].displayName, 'SkyKid');
    assert.equal(lbRes.json.entries[0].zeroFallCrown, true);
    assert.equal(lbRes.json.entries[0].youthId, undefined, 'No raw youthId leaked');

    // Public Hoops: reject implausible score, accept valid score
    const badHoops = await httpRequest(srv.port, '/api/koinonia/public/sports/score', {
        method: 'POST',
        headers: { Cookie: guest.cookie },
        body: { score: 999, shotsMade: 5, maxStreak: 3 }
    });
    assert.equal(badHoops.status, 400);

    const goodHoops = await httpRequest(srv.port, '/api/koinonia/public/sports/score', {
        method: 'POST',
        headers: { Cookie: guest.cookie },
        body: { score: 112, shotsMade: 8, maxStreak: 4 }
    });
    assert.equal(goodHoops.status, 200);
    assert.equal(goodHoops.json.medal, 'silver');

    const hoopsLb = await httpRequest(srv.port, '/api/koinonia/public/sports/leaderboard');
    assert.equal(hoopsLb.status, 200);
    assert.ok(hoopsLb.json.entries.some((e) => e.displayName === 'SkyKid' && e.bestScore === 112));

    // Builders Bay 2-4P Co-Op: Member creates, Guest joins, free-text callout -> 400, preset -> 200, complete -> +15 lanterns
    const member = await seedMember(srv, { name: 'Carlo Santos', email: 'carlo@example.com' });
    const createRoomRes = await httpRequest(srv.port, '/api/koinonia/public/coop/rooms', {
        method: 'POST',
        headers: { Cookie: member.cookie },
        body: {}
    });
    assert.equal(createRoomRes.status, 201);
    const roomCode = createRoomRes.json.code;
    assert.match(roomCode, /^[A-Z2-9]{4}$/);

    const joinRoomRes = await httpRequest(srv.port, `/api/koinonia/public/coop/rooms/${roomCode}/join`, {
        method: 'POST',
        headers: { Cookie: guest.cookie },
        body: {}
    });
    assert.equal(joinRoomRes.status, 200);
    assert.equal(joinRoomRes.json.room.playerCount, 2);
    assert.ok(!JSON.stringify(joinRoomRes.json.room).includes('Santos'), 'Zero surname PII in public Co-Op room');

    const badCallout = await httpRequest(srv.port, `/api/koinonia/public/coop/rooms/${roomCode}/callout`, {
        method: 'POST',
        headers: { Cookie: guest.cookie },
        body: { calloutKey: 'ready', message: 'DM me my phone 09171234567' }
    });
    assert.equal(badCallout.status, 400);

    const goodCallout = await httpRequest(srv.port, `/api/koinonia/public/coop/rooms/${roomCode}/callout`, {
        method: 'POST',
        headers: { Cookie: guest.cookie },
        body: { calloutKey: 'great_team' }
    });
    assert.equal(goodCallout.status, 200);

    // Lower today's target to verify 100% Shared Community Goal Bar unlock cleanly
    await runSql(srv.db, `UPDATE koinonia_community_goals SET target_points = 50`);
    const completeCoop = await httpRequest(srv.port, `/api/koinonia/public/coop/rooms/${roomCode}/complete`, {
        method: 'POST',
        headers: { Cookie: guest.cookie },
        body: {}
    });
    assert.equal(completeCoop.status, 200);
    assert.equal(completeCoop.json.communityGoal.unlocked, true);
    assert.equal(completeCoop.json.communityGoal.percent, 100);
    assert.ok(completeCoop.json.communityGoal.unlockedAt, 'unlocked_at timestamp set at 100%');
});

// =========================================================================
// 4. COMMUNITY-STEWARDED CAMPFIRES (ZERO "Koinonia Circle", RBAC, LIFECYCLE)
// =========================================================================
test('v188 — 4. Campfires lifecycle, Steward Queue, Oversight, Promote to Fire Circle & Vanity 302', async (t) => {
    const srv = await bootIsolatedServer(t);

    // Terminology Lock: ZERO "Koinonia Circle" branding in new files or FAQ
    for (const rel of [
        'lib/koinonia-campfires.js',
        'routes/koinonia-campfires.js',
        'public/js/koinonia-campfires-ui.js',
        'lib/help-faq.js'
    ]) {
        const content = fs.readFileSync(path.join(repositoryRoot, rel), 'utf8');
        // Strip explanatory comments about the terminology lock itself
        const stripped = content.replace(/NEVER use "Koinonia Circles"[^\n]*/g, '').replace(/NEVER uses "Koinonia Circles"[^\n]*/g, '');
        assert.ok(!/Koinonia\s+Circle/i.test(stripped), `Terminology lock violated in ${rel}`);
    }

    // Seed actors
    const g1 = await createGuest(srv, 'Guest1', '10.1.0.1');
    const g2 = await createGuest(srv, 'Guest2', '10.1.0.2');
    const g3 = await createGuest(srv, 'Guest3', '10.1.0.3');
    const g4 = await createGuest(srv, 'Guest4', '10.1.0.4');
    const g5 = await createGuest(srv, 'Guest5', '10.1.0.5');

    const explorer = await seedMember(srv, { name: 'New Explorer', email: 'exp@example.com', affiliationType: 'exploring' });
    const member = await seedMember(srv, { name: 'Plain Member', email: 'mem@example.com' });
    const steward = await seedMember(srv, { name: 'Steward Joy', email: 'steward@example.com', permissions: { koinonia_group_steward: true } });
    const shepherdLead = await seedMember(srv, { name: 'Shepherd Paul', email: 'lead@example.com', permissions: { access_shepherd_lead: true } });

    // Seed an upcoming event for Steward invite card test
    const ev = await runSql(
        srv.db,
        `INSERT INTO events (name, event_date, time_start, venue, created_at)
         VALUES ('Torchbearers Cebu Night', '2026-12-31', '18:00', 'FOG Center', datetime('now'))`
    );

    // Non-steward free-text rejection -> 400
    const badCreate = await httpRequest(srv.port, '/api/koinonia/public/campfires', {
        method: 'POST',
        headers: { Cookie: g1.cookie },
        body: { presetName: 'Sunset Crew', emblemKey: 'flame', message: 'hello world' }
    });
    assert.equal(badCreate.status, 400);

    // Non-steward creates Campfire -> pending_steward
    const created = await httpRequest(srv.port, '/api/koinonia/public/campfires', {
        method: 'POST',
        headers: { Cookie: g1.cookie },
        body: { presetName: 'Sunset Crew', emblemKey: 'flame' }
    });
    assert.equal(created.status, 201);
    const cf = created.json.campfire;
    assert.equal(cf.status, 'pending_steward');
    assert.equal(cf.myRole, 'founder');
    assert.match(cf.inviteCode, /^[A-HJ-NP-Z2-9]{6}$/);

    // Cheers blocked with 409 CAMPFIRE_NOT_ACTIVE while pending_steward
    const blockedCheer = await httpRequest(srv.port, `/api/koinonia/public/campfires/${cf.id}/cheers`, {
        method: 'POST',
        headers: { Cookie: g1.cookie },
        body: { presetCode: 'lets_play' }
    });
    assert.equal(blockedCheer.status, 409);
    assert.equal(blockedCheer.json.code, 'CAMPFIRE_NOT_ACTIVE');

    // Fill remaining 3 founding seats (total 4), then 5th guest hits 409 PENDING_STEWARD_CAP_REACHED
    for (const g of [g2, g3, g4]) {
        const jRes = await httpRequest(srv.port, '/api/koinonia/public/campfires/join', {
            method: 'POST',
            headers: { Cookie: g.cookie },
            body: { inviteCode: cf.inviteCode }
        });
        assert.equal(jRes.status, 200);
    }
    const fifthBlocked = await httpRequest(srv.port, '/api/koinonia/public/campfires/join', {
        method: 'POST',
        headers: { Cookie: g5.cookie },
        body: { inviteCode: cf.inviteCode }
    });
    assert.equal(fifthBlocked.status, 409);
    assert.equal(fifthBlocked.json.code, 'PENDING_STEWARD_CAP_REACHED');

    // RBAC checks on Steward Queue & Oversight
    assert.equal((await httpRequest(srv.port, '/api/koinonia/campfires/steward-queue', { headers: { Cookie: g1.cookie } })).status, 401);
    assert.equal((await httpRequest(srv.port, '/api/koinonia/campfires/steward-queue', { headers: { Cookie: explorer.cookie } })).status, 403);
    assert.equal((await httpRequest(srv.port, '/api/koinonia/campfires/steward-queue', { headers: { Cookie: member.cookie } })).status, 403);

    const queueRes = await httpRequest(srv.port, '/api/koinonia/campfires/steward-queue', { headers: { Cookie: steward.cookie } });
    assert.equal(queueRes.status, 200);
    assert.ok(queueRes.json.queue.some((c) => c.id === cf.id));

    // Steward claims Campfire -> active, founder stays founder, steward becomes steward, 5th guest can now join!
    const claimRes = await httpRequest(srv.port, `/api/koinonia/campfires/${cf.id}/claim-steward`, {
        method: 'POST',
        headers: { Cookie: steward.cookie },
        body: {}
    });
    assert.equal(claimRes.status, 200);
    assert.equal(claimRes.json.campfire.status, 'active');
    assert.ok(claimRes.json.campfire.members.some((m) => m.displayName === 'Guest1' && m.role === 'founder'));
    assert.ok(claimRes.json.campfire.members.some((m) => m.displayName === 'Steward' && m.role === 'steward'));
    assert.ok(!JSON.stringify(claimRes.json.campfire).includes('steward@example.com'), 'Zero PII exposed in Campfire detail');

    const fifthAllowed = await httpRequest(srv.port, '/api/koinonia/public/campfires/join', {
        method: 'POST',
        headers: { Cookie: g5.cookie },
        body: { inviteCode: cf.inviteCode }
    });
    assert.equal(fifthAllowed.status, 200);

    // Preset cheer succeeds now; free-text cheer still 400
    const badCheer = await httpRequest(srv.port, `/api/koinonia/public/campfires/${cf.id}/cheers`, {
        method: 'POST',
        headers: { Cookie: g1.cookie },
        body: { presetCode: 'lets_play', text: 'free chat attempt' }
    });
    assert.equal(badCheer.status, 400);

    const okCheer = await httpRequest(srv.port, `/api/koinonia/public/campfires/${cf.id}/cheers`, {
        method: 'POST',
        headers: { Cookie: g1.cookie },
        body: { presetCode: 'lets_play' }
    });
    assert.equal(okCheer.status, 200);
    assert.ok(okCheer.json.campfire.sharedSparks >= 5);

    // Steward posts real-life event invite card
    const evInvite = await httpRequest(srv.port, `/api/koinonia/campfires/${cf.id}/invite-event`, {
        method: 'POST',
        headers: { Cookie: steward.cookie },
        body: { eventId: ev.lastID }
    });
    assert.equal(evInvite.status, 200);
    assert.ok(evInvite.json.campfire.activities.some((a) => a.activityKind === 'event_invite' && a.eventCard.title === 'Torchbearers Cebu Night'));

    // Last Steward leaves while friends remain -> needs_steward (non-destructive pause)
    const leaveRes = await httpRequest(srv.port, `/api/koinonia/public/campfires/${cf.id}/leave`, {
        method: 'POST',
        headers: { Cookie: steward.cookie },
        body: {}
    });
    assert.equal(leaveRes.status, 200);
    assert.equal(leaveRes.json.shiftedToNeedsSteward, true);
    assert.equal(leaveRes.json.campfire.status, 'needs_steward');

    // Ordinary steward blocked from Oversight (403); Shepherd Lead allowed (200) + Promote to Fire Circle + Archive
    assert.equal((await httpRequest(srv.port, '/api/koinonia/campfires/oversight', { headers: { Cookie: steward.cookie } })).status, 403);

    const oversightRes = await httpRequest(srv.port, '/api/koinonia/campfires/oversight', { headers: { Cookie: shepherdLead.cookie } });
    assert.equal(oversightRes.status, 200);
    assert.ok(oversightRes.json.campfires.some((c) => c.id === cf.id));

    const promoteRes = await httpRequest(srv.port, `/api/koinonia/campfires/${cf.id}/promote-fire-circle`, {
        method: 'POST',
        headers: { Cookie: shepherdLead.cookie },
        body: {}
    });
    assert.equal(promoteRes.status, 200);
    assert.ok(Number.isInteger(promoteRes.json.promotedSmallGroupId));
    const sgRow = await getSql(srv.db, `SELECT id, name, group_type FROM small_groups WHERE id = ?`, [promoteRes.json.promotedSmallGroupId]);
    assert.equal(sgRow.group_type, 'fire_circle');

    const archiveRes = await httpRequest(srv.port, `/api/koinonia/campfires/${cf.id}/archive`, {
        method: 'POST',
        headers: { Cookie: shepherdLead.cookie },
        body: {}
    });
    assert.equal(archiveRes.status, 200);
    assert.equal(archiveRes.json.campfire.status, 'archived');

    // Vanity subdomain 302 redirect preserves ?campfire=ABC234&course=sky-ridge-run
    const redir = await httpRequest(srv.port, '/?campfire=ABC234&course=sky-ridge-run', {
        headers: { Host: 'koinonia.fogmin.site', 'User-Agent': 'Mozilla/5.0' }
    });
    assert.equal(redir.status, 302);
    assert.ok(String(redir.headers.location || '').includes('/play?campfire=ABC234&course=sky-ridge-run'));
});

// =========================================================================
// 5. ATOMIC GUEST MERGE (CAMPFIRES + SUMMIT TRIALS + HOOPS, ZERO DUPLICATES, ZERO LP INFLATION)
// =========================================================================
test('v188 — 5. Atomic guest merge migrates Campfires, Summit scores (MIN best_ms) & Hoops with zero LP inflation', async (t) => {
    const srv = await bootIsolatedServer(t);
    const guest = await createGuest(srv, 'MergeKid', '10.2.0.1');
    const member = await seedMember(srv, { name: 'Leo Cruz', email: 'leo@example.com' });

    // Guest creates a Campfire, sets a faster Summit time, and plays Hoops
    const cfRes = await httpRequest(srv.port, '/api/koinonia/public/campfires', {
        method: 'POST',
        headers: { Cookie: guest.cookie },
        body: { presetName: 'Harbor Squad', emblemKey: 'anchor' }
    });
    assert.equal(cfRes.status, 201);
    const cfId = cfRes.json.campfire.id;

    // Member ALSO joins the same Campfire before merge (tests zero-duplicate conflict handling!)
    const memJoin = await httpRequest(srv.port, '/api/koinonia/public/campfires/join', {
        method: 'POST',
        headers: { Cookie: member.cookie },
        body: { inviteCode: cfRes.json.campfire.inviteCode }
    });
    assert.equal(memJoin.status, 200);

    // Member has a slower Summit run (60000ms), Guest has a faster Summit run (34000ms, 0 falls)
    await httpRequest(srv.port, '/api/koinonia/public/summit/complete', {
        method: 'POST',
        headers: { Cookie: member.cookie },
        body: { courseSlug: 'sky-ridge-run', tier: 'master', elapsedMs: 60000, falls: 2 }
    });
    await httpRequest(srv.port, '/api/koinonia/public/summit/complete', {
        method: 'POST',
        headers: { Cookie: guest.cookie },
        body: { courseSlug: 'sky-ridge-run', tier: 'master', elapsedMs: 34000, falls: 0 }
    });
    await httpRequest(srv.port, '/api/koinonia/public/sports/score', {
        method: 'POST',
        headers: { Cookie: guest.cookie },
        body: { score: 125, shotsMade: 9, maxStreak: 5 }
    });

    const lpBefore = await getSql(srv.db, `SELECT COUNT(*) AS cnt FROM point_transactions WHERE youth_id = ?`, [member.youthId]);

    // Merge guest into member
    const mergeRes = await httpRequest(srv.port, '/api/koinonia/public/merge', {
        method: 'POST',
        headers: { Cookie: `${member.cookie}; ${guest.cookie}` },
        body: {}
    });
    assert.equal(mergeRes.status, 200);
    assert.equal(mergeRes.json.merged, true);
    assert.equal(mergeRes.json.hoopsBestScore, 125);
    assert.equal(mergeRes.json.summitScoresMigrated, 1);

    // Verify MIN(best_ms) = 34000 & gold_crown kept on member with ZERO duplicate rows
    const summitRows = await allSql(
        srv.db,
        `SELECT best_ms, best_falls, medal FROM koinonia_summit_scores WHERE youth_id = ? AND course_slug = 'sky-ridge-run' AND tier = 'master'`,
        [member.youthId]
    );
    assert.equal(summitRows.length, 1);
    assert.equal(summitRows[0].best_ms, 34000);
    assert.equal(summitRows[0].medal, 'gold_crown');

    // Verify Campfire active membership has zero duplicates for member and creator migrated
    const activeMemberships = await allSql(
        srv.db,
        `SELECT id FROM koinonia_campfire_members WHERE campfire_id = ? AND youth_id = ? AND status = 'active'`,
        [cfId, member.youthId]
    );
    assert.equal(activeMemberships.length, 1, 'Zero duplicate active Campfire memberships after merge');

    const cfRow = await getSql(srv.db, `SELECT creator_actor_type, creator_youth_id, creator_guest_id FROM koinonia_campfires WHERE id = ?`, [cfId]);
    assert.equal(cfRow.creator_actor_type, 'member');
    assert.equal(cfRow.creator_youth_id, member.youthId);
    assert.equal(cfRow.creator_guest_id, null);

    // Verify ZERO point_transactions LP inflation
    const lpAfter = await getSql(srv.db, `SELECT COUNT(*) AS cnt FROM point_transactions WHERE youth_id = ?`, [member.youthId]);
    assert.equal(lpAfter.cnt, lpBefore.cnt, 'Zero real-life Life Points inflation from guest merge');
});

// =========================================================================
// 6. PARITY: fog-portal-v189 SW PRECACHE, NETWORK-ONLY BYPASS & /faq/ SYNC
// =========================================================================
test('v188 — 6. SW fog-portal-v189 precache, campfires/public bypass & /faq/ v188 sync', () => {
    const sw = fs.readFileSync(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const playHtml = fs.readFileSync(path.join(repositoryRoot, 'public', 'play.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');

    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v189'"));
    assert.ok(sw.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v189'"));
    assert.ok(sw.includes('/js/koinonia-summit-trials.js?v=189'));
    assert.ok(sw.includes('/js/koinonia-campfires-ui.js?v=189'));
    assert.ok(sw.includes("url.pathname.startsWith('/api/koinonia/public/')"));
    assert.ok(sw.includes("url.pathname.startsWith('/api/koinonia/campfires/')"));
    assert.ok(sw.includes('staleWhileRevalidateStatic'));

    assert.ok(indexHtml.includes('fog_sw_reloaded_v189'));
    assert.ok(indexHtml.includes('/js/koinonia-summit-trials.js?v=189'));
    assert.ok(indexHtml.includes('/js/koinonia-campfires-ui.js?v=189'));
    assert.ok(playHtml.includes('/js/koinonia-summit-trials.js?v=189'));
    assert.ok(playHtml.includes('/js/koinonia-campfires-ui.js?v=189'));

    assert.equal(FAQ_ASSET_VERSION, '189');
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }));
    assert.ok(faqHtml.includes('Summit Trials') && faqHtml.includes('Campfires'));
});
