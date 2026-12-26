'use strict';

/**
 * FOG Portal v187 — Koinonia Public Open-World Phase 1 Regression Suite
 * test/v187-koinonia-public-front-door-guest-and-responsive.test.js
 *
 * Verifies:
 * 1. Schema parity: 19 koinonia_* tables under PRAGMA foreign_keys = ON,
 *    public_time_limit_enabled = 0 & guest_mode_enabled = 1 defaults, raw token NEVER stored.
 * 2. Hybrid routing: GET /play OG HTML; Host: koinonia.fogmin.site returns 200 OG HTML to
 *    social crawlers and 302 redirect preserving ?join=ABCD&ref=postcard to standard browsers
 *    (honoring KOINONIA_PUBLIC_ORIGIN).
 * 3. Guest creation, nickname sanitization (Admin, Pastor, FOG, profanity, >8 chars),
 *    avatar enum validation, IP rate limit, kill-switch (503), and Cache-Control: no-store.
 * 4. Privacy Firewall: guest cookie gets HTTP 401 on /api/youth, /api/prayers, /api/groups,
 *    /api/embercare/*, /api/admin/*, /api/koinonia/alpha-obby/1/leader-insights; presence omits
 *    raw DB IDs / PII and excludes incognito_mode = 1; cheers reject free text with HTTP 400.
 * 5. Atomic Merge: Case A (new exploring user -> migrates avatar/scores/badges, revokes guest
 *    sessions, clears cookie, zero point_transactions inflation), Case B (existing member ->
 *    preserves verified name/role/affiliation/avatar, merges MAX() scores & union badges),
 *    and idempotent replay (second merge is a clean no-op).
 * 6. Explorer View RBAC: affiliation_type = 'exploring' user with zero permissions gets HTTP 403
 *    explorer_restricted on internal directory/roster/peer endpoints while keeping own Profile/QR,
 *    Events, Koinonia, and Help/FAQ accessible; regular FOG members remain unaffected.
 * 7. Responsive Portrait/Landscape contract, aspect-compensated FOV math & joystick reset on
 *    orientationchange, postcard deep link (koinonia.fogmin.site / ?ref=postcard).
 * 8. fog-portal-v187 SW precache parity (+ /api/koinonia/public/* bypass) & /faq/ v187 sync.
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
const {
    GUEST_COOKIE_NAME,
    hashGuestToken,
    sanitizeGuestDisplayName,
    validateGuestAvatar,
    createGuestSession
} = require(path.join(repositoryRoot, 'lib', 'koinonia-guest'));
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
                    resolve({
                        status: res.statusCode,
                        headers: res.headers,
                        text,
                        json
                    });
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

async function bootIsolatedServer(t, extraEnv = {}) {
    const prevOrigin = process.env.KOINONIA_PUBLIC_ORIGIN;
    if (extraEnv.KOINONIA_PUBLIC_ORIGIN !== undefined) {
        process.env.KOINONIA_PUBLIC_ORIGIN = extraEnv.KOINONIA_PUBLIC_ORIGIN;
    } else {
        delete process.env.KOINONIA_PUBLIC_ORIGIN;
    }

    const tmpRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v187-srv-'));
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
        if (prevOrigin === undefined) delete process.env.KOINONIA_PUBLIC_ORIGIN;
        else process.env.KOINONIA_PUBLIC_ORIGIN = prevOrigin;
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

async function seedAuthenticatedMember(srv, { name, email, affiliationType = null, permissions = [] }) {
    const qrCode = `FOG-PASS-${Math.floor(100 + Math.random() * 899)}`;
    const youth = await runSql(
        srv.db,
        `INSERT INTO youth (name, email, qr_code, password, account_tier, affiliation_type, email_verified, created_at)
         VALUES (?, ?, ?, 'fixture', 'Member', ?, 1, datetime('now'))`,
        [name, email, qrCode, affiliationType]
    );
    const user = await runSql(
        srv.db,
        `INSERT INTO users (username, password, permissions, youth_id, created_at)
         VALUES (?, 'fixture', ?, ?, datetime('now'))`,
        [qrCode, JSON.stringify(permissions), youth.lastID]
    );
    // Record legal acceptance so legal gate never blocks test requests
    await srv.legalAcceptanceStore.acceptCurrentPolicies({
        userId: user.lastID,
        accepted: true
    });
    const sid = `v187-sid-${user.lastID}-${Date.now()}`;
    srv.sessionStore.set(sid, {
        userId: user.lastID,
        youthId: youth.lastID,
        username: qrCode,
        createdAt: Date.now(),
        expiresAt: Date.now() + 3600_000
    });
    return {
        youthId: youth.lastID,
        userId: user.lastID,
        qrCode,
        cookie: `koinonia_session=${sid}`
    };
}

// =========================================================================
// 1. SCHEMA PARITY: 19 koinonia_* TABLES, PRAGMA FK, DEFAULTS & HASH-ONLY TOKEN
// =========================================================================
test('v187 — 1. Schema parity: 19 koinonia_* tables, FK ON, Beta defaults & SHA-256 token hash only', async () => {
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v187-schema-'));
    const db = new sqlite3.Database(path.join(tmpDir, 'schema.sqlite'));
    try {
        await runSql(db, 'PRAGMA foreign_keys = ON');
        await runSql(db, 'CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)');
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        await initKoinoniaSchema(db); // idempotent re-run

        const fkRow = await getSql(db, 'PRAGMA foreign_keys');
        assert.equal(fkRow.foreign_keys, 1);

        const tables = (await allSql(
            db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC`
        )).map((r) => r.name);
        assert.equal(tables.length, 19, `Expected exactly 19 koinonia_* tables, found ${tables.length}: ${tables.join(', ')}`);
        assert.ok(tables.includes('koinonia_guests'));
        assert.ok(tables.includes('koinonia_guest_sessions'));

        const stRow = await getSql(db, `SELECT public_time_limit_enabled, guest_mode_enabled FROM koinonia_screentime_settings WHERE id = 1`);
        assert.equal(stRow.public_time_limit_enabled, 0, 'public_time_limit_enabled defaults to 0 (unlimited beta)');
        assert.equal(stRow.guest_mode_enabled, 1, 'guest_mode_enabled defaults to 1');

        const created = await createGuestSession(db, {
            displayName: 'Gio',
            avatar: { robeColor: 'sky-blue', hairStyle: 'curly', hairColor: 'espresso', skinTone: 'tone-3', accessory: 'lantern' },
            referralTag: 'postcard'
        });
        assert.equal(created.ok, true);
        assert.ok(created.rawToken.length >= 32);

        const sessionRows = await allSql(db, `SELECT token_hash, guest_id FROM koinonia_guest_sessions`);
        assert.equal(sessionRows.length, 1);
        assert.equal(sessionRows[0].token_hash, hashGuestToken(created.rawToken));
        assert.notEqual(sessionRows[0].token_hash, created.rawToken, 'Raw guest token must NEVER be stored in SQLite');
    } finally {
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// =========================================================================
// 2. HYBRID ROUTING: /play OG HTML & koinonia.fogmin.site CRAWLER vs 302
// =========================================================================
test('v187 — 2. Hybrid routing: /play OG tags & koinonia.fogmin.site 200 OG vs 302 redirect', async (t) => {
    const srv = await bootIsolatedServer(t, { KOINONIA_PUBLIC_ORIGIN: 'https://staging.fogmin.site' });

    // Canonical /play serves play.html with OG & Twitter tags and Cache-Control: no-store
    const playRes = await httpRequest(srv.port, '/play');
    assert.equal(playRes.status, 200);
    assert.ok(String(playRes.headers['cache-control'] || '').includes('no-store'));
    assert.ok(playRes.text.includes('property="og:title"'));
    assert.ok(playRes.text.includes('property="og:description"'));
    assert.ok(playRes.text.includes('property="og:image"'));
    assert.ok(playRes.text.includes('/js/koinonia-public-entry.js?v=187'));

    // Vanity subdomain -> social crawler receives 200 OG HTML
    const crawlerRes = await httpRequest(srv.port, '/?join=ABCD&ref=postcard', {
        headers: {
            Host: 'koinonia.fogmin.site',
            'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'
        }
    });
    assert.equal(crawlerRes.status, 200);
    assert.ok(crawlerRes.text.includes('property="og:title"'));
    assert.ok(crawlerRes.text.includes('https://staging.fogmin.site/play?join=ABCD&amp;ref=postcard'));
    assert.ok(crawlerRes.text.includes('http-equiv="refresh"'));

    // Vanity subdomain -> standard browser receives 302 redirect preserving sanitized params
    const browserRes = await httpRequest(srv.port, '/?join=ABCD&ref=postcard&evil=<script>', {
        headers: {
            Host: 'koinonia.fogmin.site',
            'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15'
        }
    });
    assert.equal(browserRes.status, 302);
    assert.equal(browserRes.headers.location, 'https://staging.fogmin.site/play?join=ABCD&ref=postcard');
});

// =========================================================================
// 3. GUEST CREATION, SANITIZATION, AVATAR VALIDATION, RATE LIMIT & KILL-SWITCH
// =========================================================================
test('v187 — 3. Guest nickname sanitization, avatar validation, rate limit, kill-switch & no-store', async (t) => {
    const srv = await bootIsolatedServer(t);

    // Direct unit checks on nickname sanitization
    for (const bad of ['Admin', 'Pastor', 'FOG', 'Mod1', 'f*ck', 'shit', 'TooLongName99', 'A', 'Hi<script>']) {
        const res = sanitizeGuestDisplayName(bad);
        assert.equal(res.ok, false, `Expected "${bad}" to be rejected`);
    }
    assert.deepEqual(sanitizeGuestDisplayName('  Gio  '), { ok: true, displayName: 'Gio' });

    // Avatar validation rejects arbitrary keys/URLs/invalid enums
    assert.equal(validateGuestAvatar({ robeColor: 'neon-hack' }).ok, false);
    assert.equal(validateGuestAvatar({ customUrl: 'https://evil.example/a.png' }).ok, false);
    assert.equal(validateGuestAvatar({ robe: 'sky-blue', prop: 'lantern' }).ok, true);

    // HTTP POST rejects reserved name & invalid avatar with 400 + no-store
    const badNameRes = await httpRequest(srv.port, '/api/koinonia/public/guest', {
        method: 'POST',
        body: { displayName: 'Pastor', avatar: { robeColor: 'sky-blue' } }
    });
    assert.equal(badNameRes.status, 400);
    assert.ok(String(badNameRes.headers['cache-control'] || '').includes('no-store'));

    const badAvatarRes = await httpRequest(srv.port, '/api/koinonia/public/guest', {
        method: 'POST',
        body: { displayName: 'Joy', avatar: { robeColor: 'invalid-color', uploadUrl: 'http://x' } }
    });
    assert.equal(badAvatarRes.status, 400);

    // Create 5 guests (limit is 5 / 10 min / IP) -> 6th hits 429
    let lastCookie = null;
    for (let i = 1; i <= 5; i += 1) {
        const createRes = await httpRequest(srv.port, '/api/koinonia/public/guest', {
            method: 'POST',
            body: { displayName: `Joy${i}`, avatar: { robeColor: 'sky-blue', accessory: 'lantern' }, ref: 'postcard' }
        });
        assert.equal(createRes.status, 201);
        assert.ok(String(createRes.headers['cache-control'] || '').includes('no-store'));
        lastCookie = extractCookiePair(createRes.headers['set-cookie'], GUEST_COOKIE_NAME);
        assert.ok(lastCookie && lastCookie.raw.includes('HttpOnly') && lastCookie.raw.includes('SameSite=Lax'));
    }

    const rateLimitedRes = await httpRequest(srv.port, '/api/koinonia/public/guest', {
        method: 'POST',
        body: { displayName: 'Joy6', avatar: { robeColor: 'sky-blue' } }
    });
    assert.equal(rateLimitedRes.status, 429);

    // Kill-switch: guest_mode_enabled = 0 -> HTTP 503
    await runSql(srv.db, `UPDATE koinonia_screentime_settings SET guest_mode_enabled = 0 WHERE id = 1`);
    const pausedRes = await httpRequest(srv.port, '/api/koinonia/public/guest', {
        method: 'POST',
        body: { displayName: 'Sam', avatar: { robeColor: 'ember-orange' } }
    });
    assert.equal(pausedRes.status, 503);
    assert.equal(pausedRes.json.code, 'GUEST_MODE_DISABLED');
});

// =========================================================================
// 4. PRIVACY FIREWALL, OPAQUE PRESENCE, INCOGNITO & ZERO FREE-TEXT CHEERS
// =========================================================================
test('v187 — 4. Privacy Firewall (401 on Portal routes), opaque presence, incognito & zero free-text cheers', async (t) => {
    const srv = await bootIsolatedServer(t);

    // Create guest cookie
    const gRes = await httpRequest(srv.port, '/api/koinonia/public/guest', {
        method: 'POST',
        body: { displayName: 'Mika', avatar: { robeColor: 'ocean-teal', accessory: 'compass' } }
    });
    assert.equal(gRes.status, 201);
    const guestCookie = extractCookiePair(gRes.headers['set-cookie'], GUEST_COOKIE_NAME).pair;

    // Privacy firewall: guest cookie receives strict HTTP 401 on ALL private Portal APIs
    for (const protectedPath of [
        '/api/youth',
        '/api/prayers',
        '/api/groups',
        '/api/small-groups',
        '/api/embercare/flock',
        '/api/admin/users/search?q=a',
        '/api/koinonia/alpha-obby/1/leader-insights'
    ]) {
        const res = await httpRequest(srv.port, protectedPath, { headers: { Cookie: guestCookie } });
        assert.equal(res.status, 401, `Guest cookie must receive 401 on ${protectedPath}, got ${res.status}`);
    }

    // Seed two members: one visible, one incognito_mode = 1
    const visibleMember = await seedAuthenticatedMember(srv, { name: 'Daniel Cruz', email: 'daniel@example.test' });
    const hiddenMember = await seedAuthenticatedMember(srv, { name: 'Secret Mateo', email: 'mateo@example.test' });
    await runSql(
        srv.db,
        `INSERT INTO koinonia_preferences (youth_id, incognito_mode, share_first_name_only) VALUES (?, 1, 1)`,
        [hiddenMember.youthId]
    );

    // Both members + guest push presence
    await httpRequest(srv.port, '/api/koinonia/public/presence', {
        method: 'POST',
        headers: { Cookie: visibleMember.cookie },
        body: { seat: 2 }
    });
    await httpRequest(srv.port, '/api/koinonia/public/presence', {
        method: 'POST',
        headers: { Cookie: hiddenMember.cookie },
        body: { seat: 4 }
    });
    await httpRequest(srv.port, '/api/koinonia/public/presence', {
        method: 'POST',
        headers: { Cookie: guestCookie },
        body: { seat: 5 }
    });

    const presRes = await httpRequest(srv.port, '/api/koinonia/public/presence', {
        headers: { Cookie: guestCookie }
    });
    assert.equal(presRes.status, 200);
    const presText = JSON.stringify(presRes.json);
    assert.ok(!presText.includes('daniel@example.test'), 'Presence must never leak emails');
    assert.ok(!presText.includes('Cruz'), 'Presence must never leak surnames');
    assert.ok(!presText.includes('Secret'), 'Incognito member must be excluded from public presence');
    assert.ok(!presText.includes('youth_id'), 'Presence must never expose raw youth_id');
    assert.ok(presRes.json.visitors.some((v) => v.displayName === 'Mika' && v.badgeKind === 'guest' && v.actorKey.length === 24));
    assert.ok(presRes.json.visitors.some((v) => v.displayName === 'Daniel' && v.badgeKind === 'member'));

    // Cheers: reject free text with 400; accept whitelisted preset emote/callout
    const freeTextRes = await httpRequest(srv.port, '/api/koinonia/public/cheers', {
        method: 'POST',
        headers: { Cookie: guestCookie },
        body: { emote: 'clap', callout: 'hi', message: 'DM me my phone number!' }
    });
    assert.equal(freeTextRes.status, 400);
    assert.equal(freeTextRes.json.code, 'FREE_TEXT_NOT_ALLOWED');

    const okCheerRes = await httpRequest(srv.port, '/api/koinonia/public/cheers', {
        method: 'POST',
        headers: { Cookie: guestCookie },
        body: { emote: 'clap', callout: 'god_bless' }
    });
    assert.equal(okCheerRes.status, 200);
    assert.equal(okCheerRes.json.calloutLabel, 'God bless!');
});

// =========================================================================
// 5. ATOMIC GUEST -> PORTAL MERGE (CASE A, CASE B & IDEMPOTENT REPLAY)
// =========================================================================
test('v187 — 5. Atomic Guest->Member Merge: Case A (exploring), Case B (existing member) & idempotent replay', async (t) => {
    const srv = await bootIsolatedServer(t);

    // --- Case A: New `exploring` account ---
    const g1Res = await httpRequest(srv.port, '/api/koinonia/public/guest', {
        method: 'POST',
        body: { displayName: 'Eli', avatar: { robeColor: 'royal-purple', hairStyle: 'long', hairColor: 'auburn', skinTone: 'tone-2', accessory: 'guitar' } }
    });
    assert.equal(g1Res.status, 201);
    const g1Cookie = extractCookiePair(g1Res.headers['set-cookie'], GUEST_COOKIE_NAME);

    const prog1 = await httpRequest(srv.port, '/api/koinonia/public/guest/progress', {
        method: 'POST',
        headers: { Cookie: g1Cookie.pair },
        body: {
            hoopsBestScore: 145,
            bestRescueScore: 980,
            storiesCompleted: ['good_samaritan'],
            badges: ['hoops_rookie', 'island_explorer']
        }
    });
    assert.equal(prog1.status, 200);

    const exploringMember = await seedAuthenticatedMember(srv, {
        name: 'Eli Santos',
        email: 'eli@example.test',
        affiliationType: 'exploring'
    });

    const mergeA = await httpRequest(srv.port, '/api/koinonia/public/merge', {
        method: 'POST',
        headers: { Cookie: `${exploringMember.cookie}; ${g1Cookie.pair}` },
        body: { guest_id: 'forged-id-should-be-ignored' }
    });
    assert.equal(mergeA.status, 200);
    assert.equal(mergeA.json.merged, true);
    assert.equal(mergeA.json.avatarMigrated, true);
    assert.equal(mergeA.json.hoopsBestScore, 145);
    assert.equal(mergeA.json.welcomeSent, true);
    assert.deepEqual(mergeA.json.badges.sort(), ['hoops_rookie', 'island_explorer']);

    // Cookie cleared, guest sessions revoked, ZERO point_transactions inserted
    const clearedCookie = extractCookiePair(mergeA.headers['set-cookie'], GUEST_COOKIE_NAME);
    assert.ok(clearedCookie && clearedCookie.raw.includes('Max-Age=0'));
    const ptCountA = await getSql(srv.db, `SELECT COUNT(*) AS cnt FROM point_transactions WHERE youth_id = ?`, [exploringMember.youthId]);
    assert.equal(ptCountA.cnt, 0, 'Guest merge must NEVER inflate real-life point_transactions');
    const avatarA = await getSql(srv.db, `SELECT robe_color, accessory FROM koinonia_avatars WHERE youth_id = ?`, [exploringMember.youthId]);
    assert.equal(avatarA.robe_color, 'royal-purple');
    assert.equal(avatarA.accessory, 'guitar');
    const activeSessionsA = await getSql(srv.db, `SELECT COUNT(*) AS cnt FROM koinonia_guest_sessions WHERE token_hash = ? AND revoked_at IS NULL`, [hashGuestToken(g1Cookie.value)]);
    assert.equal(activeSessionsA.cnt, 0);

    // Idempotent replay -> clean no-op
    const replayA = await httpRequest(srv.port, '/api/koinonia/public/merge', {
        method: 'POST',
        headers: { Cookie: `${exploringMember.cookie}; ${g1Cookie.pair}` },
        body: {}
    });
    assert.equal(replayA.status, 200);
    assert.equal(replayA.json.merged, false);
    assert.equal(replayA.json.alreadyMerged, true);

    // --- Case B: Existing verified FOG member with existing avatar, scores & badges ---
    const existingMember = await seedAuthenticatedMember(srv, {
        name: 'Maria Reyes',
        email: 'maria@example.test',
        affiliationType: 'fog_member'
    });
    await runSql(
        srv.db,
        `INSERT INTO koinonia_avatars (youth_id, robe_color, hair_style, hair_color, skin_tone, accessory, updated_at)
         VALUES (?, 'forest-green', 'ponytail', 'warm-black', 'tone-4', 'alpha-pin', datetime('now'))`,
        [existingMember.youthId]
    );
    await runSql(
        srv.db,
        `INSERT INTO koinonia_preferences (youth_id, incognito_mode, share_first_name_only, public_badges_json)
         VALUES (?, 0, 1, '["early_bird"]')`,
        [existingMember.youthId]
    );
    await runSql(
        srv.db,
        `INSERT INTO koinonia_sports_scores (youth_id, game_slug, mode, score, shots_made, shots_total, max_streak, play_date, sparks_awarded, created_at)
         VALUES (?, 'free-throw-hoops', 'solo', 180, 9, 10, 5, '2026-12-26', 5, datetime('now'))`,
        [existingMember.youthId]
    );

    const g2Res = await httpRequest(srv.port, '/api/koinonia/public/guest', {
        method: 'POST',
        body: { displayName: 'GuestM', avatar: { robeColor: 'coral-rose', accessory: 'lantern' } }
    });
    const g2Cookie = extractCookiePair(g2Res.headers['set-cookie'], GUEST_COOKIE_NAME);
    await httpRequest(srv.port, '/api/koinonia/public/guest/progress', {
        method: 'POST',
        headers: { Cookie: g2Cookie.pair },
        body: { hoopsBestScore: 120, bestRescueScore: 750, badges: ['sunset_walker'] }
    });

    const mergeB = await httpRequest(srv.port, '/api/koinonia/public/merge', {
        method: 'POST',
        headers: { Cookie: `${existingMember.cookie}; ${g2Cookie.pair}` },
        body: {}
    });
    assert.equal(mergeB.status, 200);
    assert.equal(mergeB.json.merged, true);
    assert.equal(mergeB.json.avatarMigrated, false, 'Existing member keeps verified avatar unless opting in');
    assert.equal(mergeB.json.hoopsBestScore, 180, 'MAX() keeps higher existing hoops score');
    assert.deepEqual(mergeB.json.badges.sort(), ['early_bird', 'sunset_walker']);
    assert.equal(mergeB.json.welcomeSent, false);

    const memberRowB = await getSql(srv.db, `SELECT name, affiliation_type FROM youth WHERE id = ?`, [existingMember.youthId]);
    assert.equal(memberRowB.name, 'Maria Reyes');
    assert.equal(memberRowB.affiliation_type, 'fog_member');
    const avatarB = await getSql(srv.db, `SELECT robe_color FROM koinonia_avatars WHERE youth_id = ?`, [existingMember.youthId]);
    assert.equal(avatarB.robe_color, 'forest-green');
});

// =========================================================================
// 6. EXPLORER VIEW RBAC: SCOPED FOR `exploring`, REGULAR MEMBERS UNAFFECTED
// =========================================================================
test('v187 — 6. Explorer View RBAC gates internal peer endpoints (403) while keeping Events/Profile/Koinonia/FAQ open', async (t) => {
    const srv = await bootIsolatedServer(t);

    const explorer = await seedAuthenticatedMember(srv, {
        name: 'Noah Explorer',
        email: 'noah.explorer@example.test',
        affiliationType: 'exploring',
        permissions: []
    });
    const regularMember = await seedAuthenticatedMember(srv, {
        name: 'Luke Member',
        email: 'luke.member@example.test',
        affiliationType: 'fog_member',
        permissions: []
    });

    // /api/auth/me exposes affiliation_type to self
    const meRes = await httpRequest(srv.port, '/api/auth/me', { headers: { Cookie: explorer.cookie } });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.json.member.affiliation_type, 'exploring');

    // Internal community/roster/peer endpoints return HTTP 403 explorer_restricted for explorer
    for (const restrictedPath of [
        '/api/prayers',
        '/api/small-groups',
        '/api/ministries',
        '/api/ministries/1/members',
        '/api/events/1/roles',
        '/api/admin/users/search?q=luke'
    ]) {
        const expRes = await httpRequest(srv.port, restrictedPath, { headers: { Cookie: explorer.cookie } });
        assert.equal(expRes.status, 403, `Explorer must get 403 on ${restrictedPath}, got ${expRes.status}`);
        assert.equal(expRes.json.error, 'explorer_restricted');
    }

    // Explorer keeps Public Events, Help/FAQ, and Koinonia accessible
    const eventsRes = await httpRequest(srv.port, '/api/events', { headers: { Cookie: explorer.cookie } });
    assert.equal(eventsRes.status, 200);
    const faqRes = await httpRequest(srv.port, '/api/help/faq', { headers: { Cookie: explorer.cookie } });
    assert.equal(faqRes.status, 200);
    const koinoniaSessRes = await httpRequest(srv.port, '/api/koinonia/public/session', { headers: { Cookie: explorer.cookie } });
    assert.equal(koinoniaSessRes.status, 200);
    assert.equal(koinoniaSessRes.json.mode, 'member');
    assert.equal(koinoniaSessRes.json.profile.isExploring, true);

    // Regular FOG member remains completely unaffected
    for (const memberAllowedPath of ['/api/prayers', '/api/small-groups', '/api/ministries']) {
        const regRes = await httpRequest(srv.port, memberAllowedPath, { headers: { Cookie: regularMember.cookie } });
        assert.equal(regRes.status, 200, `Regular member must remain 200 on ${memberAllowedPath}`);
    }
});

// =========================================================================
// 7. RESPONSIVE PORTRAIT/LANDSCAPE CONTRACT, FOV MATH, JOYSTICK RESET & POSTCARD
// =========================================================================
test('v187 — 7. Responsive Portrait/Landscape contract, camera FOV compensation, joystick reset & postcard deep link', async () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(repositoryRoot, 'public', 'play-manifest.json'), 'utf8'));
    assert.equal(manifest.orientation, 'any');
    assert.equal(manifest.start_url, '/play');
    assert.equal(manifest.display, 'standalone');

    const ehCss = fs.readFileSync(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    const pubCss = fs.readFileSync(path.join(repositoryRoot, 'public', 'css', 'koinonia-public.css'), 'utf8');
    assert.ok(ehCss.includes('@media (orientation: landscape) and (max-height: 540px)'));
    assert.ok(ehCss.includes('100dvh'));
    assert.ok(ehCss.includes('env(safe-area-inset-'));
    assert.ok(ehCss.includes('clamp(96px, 24dvh, 128px)'));
    assert.ok(pubCss.includes('@media (orientation: landscape) and (max-height: 540px)'));
    assert.ok(pubCss.includes('100dvh'));

    const mobileControlsUrl = new URL(`file:///${path.join(repositoryRoot, 'public', 'js', 'koinonia-mobile-controls.js').replace(/\\/g, '/')}`);
    const mc = await import(mobileControlsUrl.href);
    const landscapeCam = mc.computeAspectCompensatedCamera(844, 390);
    const portraitCam = mc.computeAspectCompensatedCamera(390, 844);
    assert.equal(landscapeCam.isPortrait, false);
    assert.equal(landscapeCam.fov, 54);
    assert.equal(portraitCam.isPortrait, true);
    assert.ok(portraitCam.fov >= 66 && portraitCam.fov <= 72, `Expected portrait FOV ~68-72, got ${portraitCam.fov}`);
    assert.ok(portraitCam.pullbackScale > 1.05);

    const eh3dSource = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    assert.ok(eh3dSource.includes('resetJoystickOnOrientationChange'));
    assert.ok(eh3dSource.includes('orientationchange'));
    assert.ok(eh3dSource.includes('ResizeObserver'));
    assert.ok(eh3dSource.includes('visualViewport'));
    assert.ok(eh3dSource.includes('public_time_limit_enabled'));
    assert.ok(eh3dSource.includes('guest_mode_enabled'));

    const postcardUrl = new URL(`file:///${path.join(repositoryRoot, 'public', 'js', 'koinonia-postcard.js').replace(/\\/g, '/')}`);
    const pc = await import(postcardUrl.href);
    assert.equal(pc.buildPostcardInviteUrl(), 'https://koinonia.fogmin.site/?ref=postcard');
    assert.equal(pc.buildPostcardInviteUrl({ joinCode: 'ab12' }), 'https://koinonia.fogmin.site/?ref=postcard&join=AB12');
    assert.equal(pc.sanitizePostcardFirstName('Alexandria Rivera', true).length <= 8, true);
});

// =========================================================================
// 8. fog-portal-v187 SW PRECACHE PARITY & /faq/ v187 SYNC
// =========================================================================
test('v187 — 8. fog-portal-v187 SW precache parity, /api/koinonia/public/* bypass & /faq/ v187 sync', () => {
    const swText = fs.readFileSync(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const faqHtmlDisk = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');
    const faqJsDisk = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8');

    assert.ok(swText.includes("const CACHE_NAME = 'fog-portal-v187';"));
    assert.ok(swText.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v187';"));
    assert.ok(swText.includes('staleWhileRevalidateStatic'));
    assert.ok(swText.includes("'/play-manifest.json'"));
    assert.ok(swText.includes("'/css/koinonia-public.css?v=187'"));
    assert.ok(swText.includes("'/js/koinonia-public-entry.js?v=187'"));
    assert.ok(swText.includes("'/js/fog-explorer-view.js?v=187'"));
    assert.ok(swText.includes("url.pathname.startsWith('/api/koinonia/public/')"));
    assert.ok(swText.includes("url.pathname === '/play'"));

    assert.ok(indexHtml.includes('fog_sw_reloaded_v187'));
    assert.ok(indexHtml.includes('/js/fog-explorer-view.js?v=187'));

    assert.equal(FAQ_ASSET_VERSION, '187');
    assert.equal(faqHtmlDisk, renderFaqPageHtml({ authenticated: false }));
    assert.ok(faqHtmlDisk.includes('Synced · v187 / Current Portal Features'));
    assert.ok(faqHtmlDisk.includes('Public Koinonia (/play)'));
    assert.ok(faqJsDisk.includes('v187'));
});
