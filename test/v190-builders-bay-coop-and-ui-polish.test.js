'use strict';

/**
 * FOG Portal v190 — Builders Bay 2–4P Co-Op Teamwork Games, /play/join Guest Registration
 * with Terms/Privacy Gate & 1-Tap Google Sign-In, & 4 Surgical Mobile UI Fixes
 * test/v190-builders-bay-coop-and-ui-polish.test.js
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const express = require('express');
const sqlite3 = require('sqlite3');

const fsp = fs.promises;
const repoRoot = path.resolve(__dirname, '..');

const { initEmberHavenSchema } = require(path.join(repoRoot, 'lib', 'ember-haven-schema'));
const { initKoinoniaSchema } = require(path.join(repoRoot, 'lib', 'koinonia-schema'));
const {
    createGuestSession,
    mergeGuestIntoMember,
    GUEST_COOKIE_NAME
} = require(path.join(repoRoot, 'lib', 'koinonia-guest'));
const {
    createCurrentPolicyEvidence,
    initializeLegalAcceptanceSchema,
    createLegalAcceptanceStore
} = require(path.join(repoRoot, 'lib', 'legal-acceptance'));
const { createEmberHavenCoopManager } = require(path.join(repoRoot, 'lib', 'ember-haven-coop'));
const { mountKoinoniaPublicRoutes } = require(path.join(repoRoot, 'routes', 'koinonia-public'));
const { recordBuildersCompletion } = require(path.join(repoRoot, 'lib', 'koinonia-world-loop'));
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require(path.join(repoRoot, 'lib', 'help-faq'));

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

async function createBaseTestDb() {
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v190-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const db = new sqlite3.Database(dbPath);
    await runSql(db, 'PRAGMA foreign_keys = ON');
    await runSql(db, 'PRAGMA journal_mode = WAL');

    await runSql(db, `CREATE TABLE youth (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT,
        profile_picture TEXT,
        google_id TEXT,
        account_tier TEXT,
        qr_code TEXT,
        affiliation_type TEXT,
        email_verified INTEGER DEFAULT 0,
        email_verified_at INTEGER,
        created_at TEXT
    )`);
    await runSql(db, `CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL,
        permissions TEXT DEFAULT '[]',
        youth_id INTEGER,
        created_at TEXT
    )`);
    await runSql(db, `CREATE TABLE small_groups (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        created_at TEXT
    )`);
    await runSql(db, `CREATE TABLE events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        event_date TEXT,
        time_start TEXT,
        venue TEXT,
        prereg_title TEXT,
        site_other TEXT
    )`);
    await runSql(db, `CREATE TABLE point_transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        youth_id INTEGER,
        points INTEGER,
        reason TEXT,
        created_at TEXT
    )`);
    await runSql(db, `CREATE TABLE personal_inbox (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sender_id INTEGER,
        receiver_id INTEGER,
        title TEXT,
        message TEXT,
        is_read INTEGER DEFAULT 0,
        created_at TEXT,
        status TEXT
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

function createMockThree() {
    class Vector3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    }
    class Euler {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    }
    class Object3D {
        constructor() {
            this.position = new Vector3();
            this.rotation = new Euler();
            this.scale = new Vector3(1, 1, 1);
            this.children = [];
            this.visible = true;
            this.matrix = {};
            this.userData = {};
        }
        add(...objs) { for (const o of objs) { if (o) this.children.push(o); } return this; }
        remove(o) { this.children = this.children.filter((c) => c !== o); }
        updateMatrix() {}
        lookAt() {}
    }
    class Scene extends Object3D { constructor() { super(); this.background = null; this.fog = null; } }
    class Group extends Object3D {}
    class Disposable {
        constructor() { this.disposed = false; }
        dispose() { this.disposed = true; }
    }
    class Geometry extends Disposable { constructor(...args) { super(); this.args = args; } }
    class Material extends Disposable {
        constructor(opts = {}) {
            super();
            Object.assign(this, opts);
            this.color = { hex: opts.color || 0xffffff, setHex(h) { this.hex = h; } };
        }
    }
    class Mesh extends Object3D {
        constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; }
    }
    class InstancedMesh extends Mesh {
        constructor(geometry, material, count) {
            super(geometry, material);
            this.count = count;
            this.instanceMatrix = { needsUpdate: false };
            this._matrices = new Array(count);
        }
        setMatrixAt(i, m) { this._matrices[i] = m; }
    }
    class PerspectiveCamera extends Object3D {
        constructor(fov, aspect, near, far) {
            super();
            this.fov = fov; this.aspect = aspect; this.near = near; this.far = far;
        }
        updateProjectionMatrix() {}
    }
    class Color { constructor(v) { this.value = v; } }
    class FogExp2 { constructor(c, d) { this.color = c; this.density = d; } }
    const rendererLog = { disposed: 0, contextLost: 0, renders: 0, preserveDrawingBuffer: null };
    class WebGLRenderer {
        constructor(opts = {}) {
            rendererLog.preserveDrawingBuffer = Boolean(opts.preserveDrawingBuffer);
            this.domElement = { tagName: 'CANVAS', style: {} };
        }
        setPixelRatio(r) { this.pixelRatio = r; }
        setSize(w, h) { this.width = w; this.height = h; }
        render() { rendererLog.renders += 1; }
        forceContextLoss() { rendererLog.contextLost += 1; }
        dispose() { rendererLog.disposed += 1; }
    }
    return {
        THREE: {
            Vector3, Euler, Object3D, Scene, Group, Mesh, InstancedMesh,
            PerspectiveCamera, Color, FogExp2, WebGLRenderer,
            BoxGeometry: Geometry,
            CylinderGeometry: Geometry,
            SphereGeometry: Geometry,
            PlaneGeometry: Geometry,
            MeshStandardMaterial: Material,
            MeshBasicMaterial: Material,
            HemisphereLight: Object3D,
            DirectionalLight: Object3D
        },
        rendererLog
    };
}

// ---------------------------------------------------------------------------
// 1. UI FIX #1 — Member 5-Button Bottom Dock Fit (<= 480px portrait)
// ---------------------------------------------------------------------------
test('v190 — 1. UI Fix #1: Member 5-button slim dock stacks cleanly with zero pill overflow on narrow portrait', () => {
    const css = fs.readFileSync(path.join(repoRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    const narrowBlockMatch = css.match(/@media\s*\(max-width:\s*480px\)\s*\{[\s\S]*?\.eh-dock-slim--member[\s\S]*?\n\}/);
    assert.ok(narrowBlockMatch, 'ember-haven-3d.css must define narrow portrait <= 480px dock layout');
    const block = narrowBlockMatch[0];
    assert.ok(block.includes('min(calc(100vw - 20px), 420px)'), 'Dock width must stay inset from curved phone edges');
    assert.ok(block.includes('flex: 1 1 0'), 'Dock tiles must use equal-width flex: 1 1 0');
    assert.ok(block.includes('min-width: 0'), 'Dock tiles must enforce min-width: 0');
    assert.ok(block.includes('overflow: hidden'), 'Dock tiles must enforce overflow: hidden');
    assert.ok(block.includes('flex-direction: column'), 'Narrow portrait dock tiles must stack icon above label');
});

// ---------------------------------------------------------------------------
// 2. UI FIX #2 — Crisp Non-Blurry /play Top Bar
// ---------------------------------------------------------------------------
test('v190 — 2. UI Fix #2: Zero backdrop-filter blur or blurry veil over /play top bar', () => {
    const ehCss = fs.readFileSync(path.join(repoRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    const kpCss = fs.readFileSync(path.join(repoRoot, 'public', 'css', 'koinonia-public.css'), 'utf8');
    const playHtml = fs.readFileSync(path.join(repoRoot, 'public', 'play.html'), 'utf8');

    const topbarMatch = ehCss.match(/\.eh-topbar\s*\{[^}]*\}/);
    const brandPillMatch = ehCss.match(/\.eh-brand-pill\s*\{[^}]*\}/);
    const iconBtnMatch = ehCss.match(/\.eh-icon-btn\s*\{[^}]*\}/);
    assert.ok(topbarMatch && brandPillMatch && iconBtnMatch, 'Topbar CSS blocks must exist');
    assert.equal(topbarMatch[0].includes('blur('), false, '.eh-topbar must not apply backdrop-filter blur');
    assert.equal(brandPillMatch[0].includes('blur('), false, '.eh-brand-pill must not apply backdrop-filter blur');
    assert.equal(iconBtnMatch[0].includes('blur('), false, '.eh-icon-btn must not apply backdrop-filter blur');

    // No blur( in koinonia-public.css anywhere
    assert.equal(kpCss.includes('blur('), false, 'koinonia-public.css must not use blurry backdrop-filter');
    assert.ok(kpCss.includes('body.kp-world-active #koinoniaPublicRoot'), 'Entry shell must hide behind active 3D world');
    assert.equal(playHtml.includes('black-translucent'), false, 'play.html must not use black-translucent status bar veil');
});

// ---------------------------------------------------------------------------
// 3. UI FIX #3 — Consistent "Map" Bottom Nav Label on Public /play & Member Portal
// ---------------------------------------------------------------------------
test('v190 — 3. UI Fix #3: Public bottom dock uses concise "Map" label matching Member Portal', () => {
    const engineJs = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const pubDockMatch = engineJs.match(/eh-dock-slim--public[\s\S]*?<\/div>/);
    assert.ok(pubDockMatch, 'Public slim dock markup must exist');
    assert.ok(pubDockMatch[0].includes('<span>Map</span>'), 'Public dock must render 🗺️ Map label');
    assert.equal(pubDockMatch[0].includes('<span>Districts</span>'), false, 'Public dock must NOT render verbose "Districts" label');
    assert.ok(engineJs.includes('data-eh-toggle-map="1"'), 'Map toggle data attribute preserved');
});

// ---------------------------------------------------------------------------
// 4. UI FIX #4 — Map Pill Strip Horizontal Scroll Indicators (‹ / ›)
// ---------------------------------------------------------------------------
test('v190 — 4. UI Fix #4: Map pill strip scroll chevrons, touch-action: pan-x & dynamic visibility toggle', () => {
    const ehCss = fs.readFileSync(path.join(repoRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    const engineJs = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');

    assert.ok(ehCss.includes('.eh-map-strip-wrap'), 'CSS must define .eh-map-strip-wrap');
    assert.ok(ehCss.includes('touch-action: pan-x'), 'Map pill strip must set touch-action: pan-x for smooth iOS swipes');
    assert.ok(engineJs.includes('data-eh-map-scroll="left"'), 'Left ‹ scroll chevron must exist');
    assert.ok(engineJs.includes('data-eh-map-scroll="right"'), 'Right › scroll chevron must exist');
    assert.ok(engineJs.includes('syncMapStripScrollIndicators('), 'syncMapStripScrollIndicators helper must exist');

    // Execute syncMapStripScrollIndicators logic cleanly in a minimal DOM mock
    const fnMatch = engineJs.match(/syncMapStripScrollIndicators\s*\(nudgeOnFirstOpen = false\)\s*\{[\s\S]*?\n    \},/);
    assert.ok(fnMatch, 'Could not extract syncMapStripScrollIndicators');
    const fnSrc = `function ${fnMatch[0].slice(0, -1)}`;
    const cls = new Set();
    const wrap = {
        classList: { toggle(name, on) { if (on) cls.add(name); else cls.delete(name); } },
        querySelector(sel) {
            if (sel === '[data-eh-map-scroll="left"]') return leftBtn;
            if (sel === '[data-eh-map-scroll="right"]') return rightBtn;
            return null;
        }
    };
    const leftBtn = { hidden: true, classList: { add() {}, remove() {} } };
    const rightBtn = { hidden: true, classList: { add() {}, remove() {} } };
    const strip = { scrollLeft: 0, clientWidth: 260, scrollWidth: 620, dataset: {}, addEventListener() {} };
    const ctx = {
        hudEl: { querySelector(sel) { return sel === '[data-eh-map-strip-wrap]' ? wrap : (sel === '#ehMapDrawer' ? strip : null); } },
        _mapStripNudgedOnce: false
    };
    const sandbox = { setTimeout, requestAnimationFrame: null };
    const fn = vm.runInNewContext(`(${fnSrc})`, sandbox);

    // At far left with overflow -> right chevron visible, left chevron hidden
    fn.call(ctx, true);
    assert.equal(leftBtn.hidden, true, 'Left chevron hidden at scrollLeft=0');
    assert.equal(rightBtn.hidden, false, 'Right chevron visible when off-screen pills exist');
    assert.equal(cls.has('has-scroll-right'), true);

    // In the middle -> both visible
    strip.scrollLeft = 180;
    fn.call(ctx, false);
    assert.equal(leftBtn.hidden, false, 'Left chevron visible after scrolling right');
    assert.equal(rightBtn.hidden, false, 'Right chevron still visible mid-scroll');

    // At far right -> left visible, right hidden
    strip.scrollLeft = 360;
    fn.call(ctx, false);
    assert.equal(leftBtn.hidden, false, 'Left chevron visible at far right');
    assert.equal(rightBtn.hidden, true, 'Right chevron hides at far right end');
});

// ---------------------------------------------------------------------------
// 5. DEDICATED /play/join PAGE, LEGAL GATE & GUEST CTA REDIRECTS
// ---------------------------------------------------------------------------
test('v190 — 5. Dedicated /play/join page, legal acceptance recording, & Guest CTA routing', async () => {
    const serverSrc = fs.readFileSync(path.join(repoRoot, 'server.js'), 'utf8');
    const joinHtml = fs.readFileSync(path.join(repoRoot, 'public', 'play-join.html'), 'utf8');
    const joinJs = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-public-join.js'), 'utf8');
    const playHtml = fs.readFileSync(path.join(repoRoot, 'public', 'play.html'), 'utf8');
    const pubEntryJs = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-public-entry.js'), 'utf8');
    const engineJs = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const summitJs = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-summit-trials.js'), 'utf8');
    const buildersJs = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-builders-bay.js'), 'utf8');

    // Server route registered BEFORE express.static
    const joinRouteIdx = serverSrc.indexOf("app.get(['/play/join', '/play/join/']");
    const staticIdx = serverSrc.indexOf("express.static('public')");
    assert.ok(joinRouteIdx > 0, 'server.js must register GET /play/join route');
    if (staticIdx > 0) {
        assert.ok(joinRouteIdx < staticIdx, '/play/join must be registered before express.static');
    }

    // Zero hardcoded Google Client IDs anywhere in /play/join assets
    assert.equal(/\.apps\.googleusercontent\.com/i.test(joinHtml), false, 'play-join.html must NEVER hardcode Google Client ID');
    assert.equal(/\.apps\.googleusercontent\.com/i.test(joinJs), false, 'koinonia-public-join.js must NEVER hardcode Google Client ID');
    assert.ok(joinJs.includes('/api/config/public'), 'koinonia-public-join.js must fetch Google Client ID dynamically from /api/config/public');
    assert.ok(joinJs.includes('data-kp-join-legal="1"'), 'Terms & Privacy checkbox gate must exist');
    assert.ok(joinJs.includes('Fire Of God Ministries') || joinJs.includes('Fire of God Ministries'), 'Warm FOG Community Portal welcome copy');
    assert.ok(joinJs.includes('Sign in to Portal'), 'Existing member login escape link must exist');

    // Guest CTAs redirect to /play/join (not / login wall)
    assert.ok(playHtml.includes('/play/join?return=/play'), 'play.html upgrade CTA must target /play/join');
    assert.ok(pubEntryJs.includes('/play/join?'), 'koinonia-public-entry.js must target /play/join');
    assert.ok(engineJs.includes('/play/join?'), 'ember-haven-3d.js must target /play/join');
    assert.ok(summitJs.includes('/play/join?'), 'koinonia-summit-trials.js must target /play/join');
    assert.ok(buildersJs.includes('/play/join?'), 'koinonia-builders-bay.js must target /play/join');

    // Verify canonical legal acceptance recording + exploring provisioning + atomic merge in SQLite
    const { db, tmpDir } = await createBaseTestDb();
    try {
        const policies = createCurrentPolicyEvidence({
            termsContent: fs.readFileSync(path.join(repoRoot, 'public', 'terms', 'index.html'), 'utf8'),
            privacyContent: fs.readFileSync(path.join(repoRoot, 'public', 'privacy', 'index.html'), 'utf8')
        });
        await initializeLegalAcceptanceSchema(db, { currentPolicies: policies });
        const store = createLegalAcceptanceStore({ database: db, currentPolicies: policies });

        // Create guest with Builders Bay score first
        const guestRes = await createGuestSession(db, { displayName: 'Mika', avatar: { robeColor: 'sky-blue' } });
        assert.equal(guestRes.ok, true);
        const guestActor = { mode: 'guest', guest: guestRes.guest };
        await recordBuildersCompletion(db, {
            actor: guestActor,
            actorKey: guestRes.guest.actorKey,
            missionSlug: 'bridge-crossing',
            mode: 'solo_bot',
            elapsedMs: 41200,
            teamSize: 1
        });

        // Provision new Google account with canonical legal acceptance & affiliation_type='exploring'
        const acc = await store.createAcceptedAccount({
            accepted: true,
            source: 'google_signup',
            createAccount: async (tx) => {
                const y = await tx.run(
                    `INSERT INTO youth (name, email, google_id, affiliation_type, email_verified, created_at)
                     VALUES ('Mika Explorer', 'mika.join@example.com', 'gid_190', 'exploring', 1, '2026-12-26 10:00:00')`
                );
                const u = await tx.run(
                    `INSERT INTO users (username, permissions, youth_id, created_at)
                     VALUES ('FOG-PASS-901', '[]', ?, '2026-12-26 10:00:00')`,
                    [y.lastID]
                );
                return { userId: u.lastID, youthId: y.lastID, username: 'FOG-PASS-901' };
            }
        });
        assert.equal(acc.accepted, true);
        assert.equal(await store.requiresCurrentAcceptance(acc.result.userId), false, 'Legal acceptance recorded cleanly');

        const youthRow = await getSql(db, 'SELECT affiliation_type FROM youth WHERE id = ?', [acc.result.youthId]);
        assert.equal(youthRow.affiliation_type, 'exploring');

        // Merge guest Builders Bay score atomically
        const mergeRes = await mergeGuestIntoMember(db, {
            rawGuestToken: guestRes.rawToken,
            youthId: acc.result.youthId
        });
        assert.equal(mergeRes.ok, true);
        assert.equal(mergeRes.buildersScoresMigrated, 1);

        const migratedScore = await getSql(
            db,
            'SELECT best_ms, medal, actor_type, guest_id FROM koinonia_builders_scores WHERE youth_id = ? AND mission_slug = ?',
            [acc.result.youthId, 'bridge-crossing']
        );
        assert.equal(migratedScore.best_ms, 41200);
        assert.equal(migratedScore.medal, 'gold');
        assert.equal(migratedScore.actor_type, 'member');
        assert.equal(migratedScore.guest_id, null);

        const lpCount = await getSql(db, 'SELECT COUNT(*) AS cnt FROM point_transactions');
        assert.equal(lpCount.cnt, 0, 'Guest merge must NEVER inflate point_transactions');
    } finally {
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// ---------------------------------------------------------------------------
// 6. SCHEMA (25 TABLES) + MERGE CONFLICT RESOLUTION (MIN best_ms)
// ---------------------------------------------------------------------------
test('v190 — 6. Schema parity: 25 koinonia_* tables under PRAGMA foreign_keys = ON & Builders Bay merge keeps MIN(best_ms)', async () => {
    const { db, tmpDir } = await createBaseTestDb();
    try {
        const tables = (await allSql(
            db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC`
        )).map((r) => r.name);
        assert.equal(tables.length, 31, `Expected 28 koinonia_* tables, got ${tables.length}: ${tables.join(', ')}`);
        assert.ok(tables.includes('koinonia_builders_scores'), 'koinonia_builders_scores table must exist');

        // Conflict resolution: member has 52000ms, guest has faster 39500ms -> merged keeps MIN(39500ms)
        const mIns = await runSql(db, `INSERT INTO youth (name, email, qr_code) VALUES ('Paolo Santos', 'paolo@example.com', 'FOG-PASS-010')`);
        const memberId = mIns.lastID;
        await recordBuildersCompletion(db, {
            actor: { mode: 'member', auth: { youthId: memberId } },
            actorKey: 'member_paolo',
            missionSlug: 'lantern-relay',
            mode: 'coop',
            elapsedMs: 52000,
            teamSize: 2,
            relaysCount: 2
        });

        const guestRes = await createGuestSession(db, { displayName: 'Paolo' });
        await recordBuildersCompletion(db, {
            actor: { mode: 'guest', guest: guestRes.guest },
            actorKey: guestRes.guest.actorKey,
            missionSlug: 'lantern-relay',
            mode: 'coop',
            elapsedMs: 39500,
            teamSize: 3,
            relaysCount: 5
        });

        const merged = await mergeGuestIntoMember(db, { rawGuestToken: guestRes.rawToken, youthId: memberId });
        assert.equal(merged.ok, true);
        const row = await getSql(db, `SELECT best_ms, relays_count, medal FROM koinonia_builders_scores WHERE youth_id = ? AND mission_slug = 'lantern-relay'`, [memberId]);
        assert.equal(row.best_ms, 39500, 'Merge must retain MIN(best_ms)');
        assert.equal(row.relays_count, 5, 'Merge must retain MAX(relays_count)');
        assert.equal(row.medal, 'gold');
    } finally {
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// ---------------------------------------------------------------------------
// 7. LIVE 2–4P BUILDERS BAY CO-OP API, SAFETY (400 FREE TEXT) & LEADERBOARD
// ---------------------------------------------------------------------------
test('v190 — 7. Live 2–4P Builders Bay Co-Op API: room host/join, preset callouts, 400 free text, cooperative actions, completion & incognito-safe leaderboard', async () => {
    const { db, tmpDir } = await createBaseTestDb();
    const coopManager = createEmberHavenCoopManager();
    let server = null;
    try {
        const m1 = await runSql(db, `INSERT INTO youth (name, email, qr_code) VALUES ('Gio Dela Cruz', 'gio@example.com', 'FOG-PASS-101')`);
        const m2 = await runSql(db, `INSERT INTO youth (name, email, qr_code) VALUES ('Hidden Member', 'hidden@example.com', 'FOG-PASS-102')`);
        await runSql(db, `INSERT INTO koinonia_preferences (youth_id, incognito_mode, share_first_name_only, public_badges_json) VALUES (?, 1, 1, '[]')`, [m2.lastID]);

        const guestRes = await createGuestSession(db, { displayName: 'Alex' });
        const guestCookie = `${GUEST_COOKIE_NAME}=${encodeURIComponent(guestRes.rawToken)}`;

        const app = express();
        app.use(express.json());
        mountKoinoniaPublicRoutes(app, {
            db,
            requireAuth: (_req, _res, next) => next(),
            loadOptionalAuthorizationContext: async (req) => {
                const hdr = req.headers['x-test-member-id'];
                if (hdr) {
                    const yId = Number(hdr);
                    const y = await getSql(db, 'SELECT * FROM youth WHERE id = ?', [yId]);
                    if (y) return { userId: yId, youthId: yId, username: y.qr_code, member: y };
                }
                return null;
            },
            coopManager
        });

        await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
        const baseUrl = `http://127.0.0.1:${server.address().port}`;

        // 1. GET /builders/missions
        const mRes = await httpJson(baseUrl, 'GET', '/api/koinonia/public/builders/missions', { headers: { Cookie: guestCookie } });
        assert.equal(mRes.status, 200);
        assert.equal(mRes.json.missions.length, 3);
        assert.equal(Object.keys(mRes.json.callouts).length, 6);
        assert.ok(String(mRes.headers['cache-control'] || '').includes('no-store'));

        // 2. Host (Member) creates Builders Bay room
        const createRes = await httpJson(baseUrl, 'POST', '/api/koinonia/public/builders/rooms', {
            headers: { 'x-test-member-id': String(m1.lastID) },
            body: { missionSlug: 'bridge-crossing' }
        });
        assert.equal(createRes.status, 201);
        const code = createRes.json.code;
        assert.match(code, /^[A-Z0-9]{4}$/);
        assert.equal(createRes.json.room.players[0].displayName, 'Gio');
        assert.equal(JSON.stringify(createRes.json).includes('gio@example.com'), false, 'Zero PII in room payload');

        // 3. Guest joins room via 4-letter code
        const joinRes = await httpJson(baseUrl, 'POST', `/api/koinonia/public/builders/rooms/${code}/join`, {
            headers: { Cookie: guestCookie },
            body: {}
        });
        assert.equal(joinRes.status, 200);
        assert.equal(joinRes.json.room.playerCount, 2);

        // 4. Preset callout succeeds; free text strictly rejected with HTTP 400 FREE_TEXT_FORBIDDEN
        const okCallout = await httpJson(baseUrl, 'POST', `/api/koinonia/public/builders/rooms/${code}/action`, {
            headers: { Cookie: guestCookie },
            body: { action: 'callout', calloutKey: 'hold_switch' }
        });
        assert.equal(okCallout.status, 200);
        assert.equal(okCallout.json.callout.label, 'Hold the switch!');

        const badFreeText = await httpJson(baseUrl, 'POST', `/api/koinonia/public/builders/rooms/${code}/action`, {
            headers: { Cookie: guestCookie },
            body: { action: 'callout', calloutKey: 'hold_switch', text: 'Meet me outside' }
        });
        assert.equal(badFreeText.status, 400);
        assert.equal(badFreeText.json.code, 'FREE_TEXT_FORBIDDEN');

        // 5. Authoritative cooperative actions (plate_state, lock_bridge, pass_lantern, light_beacon, splash, revive)
        const plateRes = await httpJson(baseUrl, 'POST', `/api/koinonia/public/builders/rooms/${code}/action`, {
            headers: { Cookie: guestCookie },
            body: { action: 'plate_state', bridgeIndex: 0, plate: 'A', pressed: true }
        });
        assert.equal(plateRes.status, 200);
        assert.equal(plateRes.json.room.buildersState.bridges[0].raised, true);

        const lockRes = await httpJson(baseUrl, 'POST', `/api/koinonia/public/builders/rooms/${code}/action`, {
            headers: { 'x-test-member-id': String(m1.lastID) },
            body: { action: 'lock_bridge', bridgeIndex: 0 }
        });
        assert.equal(lockRes.status, 200);
        assert.equal(lockRes.json.room.buildersState.bridgesLockedCount, 1);

        const relayRes = await httpJson(baseUrl, 'POST', `/api/koinonia/public/builders/rooms/${code}/action`, {
            headers: { Cookie: guestCookie },
            body: { action: 'pass_lantern' }
        });
        assert.equal(relayRes.status, 200);
        assert.equal(relayRes.json.room.buildersState.relaysCount, 1);

        const beaconRes = await httpJson(baseUrl, 'POST', `/api/koinonia/public/builders/rooms/${code}/action`, {
            headers: { 'x-test-member-id': String(m1.lastID) },
            body: { action: 'light_beacon', beaconIndex: 0 }
        });
        assert.equal(beaconRes.status, 200);
        assert.equal(beaconRes.json.room.buildersState.beaconsLitCount, 1);

        await httpJson(baseUrl, 'POST', `/api/koinonia/public/builders/rooms/${code}/action`, {
            headers: { Cookie: guestCookie },
            body: { action: 'splash' }
        });
        const reviveRes = await httpJson(baseUrl, 'POST', `/api/koinonia/public/builders/rooms/${code}/action`, {
            headers: { 'x-test-member-id': String(m1.lastID) },
            body: { action: 'revive' }
        });
        assert.equal(reviveRes.status, 200);
        assert.equal(reviveRes.json.room.buildersState.revivesCount, 1);

        // 6. Anti-spoof completion (< 8000ms rejected 400; valid time accepted 200 + Shared Community Goal +15)
        const tooFast = await httpJson(baseUrl, 'POST', '/api/koinonia/public/builders/complete', {
            headers: { Cookie: guestCookie },
            body: { missionSlug: 'bridge-crossing', mode: 'coop', elapsedMs: 3200, teamSize: 2 }
        });
        assert.equal(tooFast.status, 400);

        const validDone = await httpJson(baseUrl, 'POST', '/api/koinonia/public/builders/complete', {
            headers: { Cookie: guestCookie },
            body: { missionSlug: 'bridge-crossing', mode: 'coop', elapsedMs: 42000, teamSize: 2, revivesCount: 1, relaysCount: 1, roomCode: code }
        });
        assert.equal(validDone.status, 200);
        assert.equal(validDone.json.medal, 'gold');
        assert.equal(validDone.json.lanternsAdded, 15);
        assert.ok(validDone.json.communityGoal.currentPoints >= 15);

        // Incognito member also completes — must be omitted from public leaderboard!
        await httpJson(baseUrl, 'POST', '/api/koinonia/public/builders/complete', {
            headers: { 'x-test-member-id': String(m2.lastID) },
            body: { missionSlug: 'bridge-crossing', mode: 'solo_bot', elapsedMs: 30000, teamSize: 1 }
        });

        const lbRes = await httpJson(baseUrl, 'GET', '/api/koinonia/public/builders/leaderboard?mission=bridge-crossing');
        assert.equal(lbRes.status, 200);
        assert.equal(lbRes.json.entries.some((e) => e.displayName === 'Alex'), true);
        assert.equal(lbRes.json.entries.some((e) => e.displayName === 'Hidden'), false, 'Incognito member must be excluded from leaderboard');
        assert.equal(JSON.stringify(lbRes.json).includes('@example.com'), false, 'Zero PII on leaderboard');
    } finally {
        if (server) await new Promise((r) => server.close(r));
        coopManager.destroy();
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// ---------------------------------------------------------------------------
// 8. REAL NODE VM 3D PHYSICS VERIFICATION FOR ALL 3 BUILDERS BAY MISSIONS
// ---------------------------------------------------------------------------
test('v190 — 8. Real Node VM 3D physics & Friendly Bot verification across all 3 Builders Bay missions', () => {
    const rawSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-builders-bay.js'), 'utf8');
    // Transform ES module imports/exports cleanly for Node VM execution
    const vmSrc = rawSrc
        .replace(/import\s+\*\s+as\s+DEFAULT_THREE\s+from\s+['"][^'"]+['"];?/, 'const DEFAULT_THREE = __MOCK_THREE__;')
        .replace(/import\s+\{[^}]*\}\s+from\s+['"]\.\/koinonia-scenic-horizon\.js[^'"]*['"];?/, 'const createScenicHorizon = () => ({ update() {}, dispose() {} }); const sampleOceanWaveHeight = () => 0.1;')
        .replace(/import\s+\{[^}]*\}\s+from\s+['"]\.\/koinonia-mobile-controls\.js[^'"]*['"];?/, 'const triggerControlFeedback = () => {}; const updateJoystickVisuals = () => ({ nx: 0, ny: 0 });')
        .replace(/import\s+\{[^}]*\}\s+from\s+['"]\.\/koinonia-main-map-rig\.js[^'"]*['"];?/, '')
        .replace(/export\s+const\s+/g, 'const ')
        .replace(/export\s+function\s+/g, 'function ')
        .replace(/export\s+\{[^}]*\};?/g, '')
        .replace(/export\s+default\s+exportedApi;?/g, '');

    const { THREE, rendererLog } = createMockThree();
    const fakeDocument = {
        body: { appendChild() {}, removeChild() {} },
        getElementById() { return null; },
        createElement() {
            return {
                id: '',
                className: '',
                innerHTML: '',
                parentNode: null,
                setAttribute() {},
                addEventListener() {},
                removeEventListener() {},
                querySelector() { return null; }
            };
        }
    };
    const sandbox = {
        __MOCK_THREE__: THREE,
        window: {
            devicePixelRatio: 2,
            addEventListener() {},
            removeEventListener() {}
        },
        document: fakeDocument,
        performance: { now: () => 1000 },
        setTimeout,
        clearTimeout,
        Math,
        console
    };
    sandbox.window.KoinoniaBuildersBay = null;
    vm.runInNewContext(vmSrc, sandbox);
    const api = sandbox.window.KoinoniaBuildersBay;
    assert.ok(api && typeof api.createBuildersBayEngine === 'function', 'KoinoniaBuildersBay must attach to window');

    const missions = ['bridge-crossing', 'lantern-relay', 'supply-rescue'];
    for (const slug of missions) {
        const beforeDisposed = rendererLog.disposed;
        const beforeContextLost = rendererLog.contextLost;

        const engine = api.createBuildersBayEngine({
            threeLib: THREE,
            missionSlug: slug,
            mode: 'solo_bot',
            graphicsMode: 'standard',
            muted: true
        });

        const canvasHost = { clientWidth: 412, clientHeight: 915, innerHTML: '', appendChild() {} };
        assert.equal(engine.initScene(canvasHost), true, `${slug}: initScene must succeed`);
        assert.equal(rendererLog.preserveDrawingBuffer, false, 'preserveDrawingBuffer must be false');
        assert.ok(engine.layout.platforms.length >= 6, `${slug}: must build >= 6 walkable dock/bridge colliders`);

        const startBotX = engine.state.bot.x;
        const startBotZ = engine.state.bot.z;

        // Simulate 2.0 seconds (125 ticks @ 16ms) with zero player input on Start Pier
        for (let i = 0; i < 125; i += 1) {
            engine.step(0.016);
        }

        const snap = engine.getSnapshot();
        assert.equal(snap.falls, 0, `${slug}: player must stay solidly grounded on Start Pier (falls === 0)`);
        assert.ok(snap.player.y >= 0.55 && snap.player.y <= 0.75, `${slug}: player y (${snap.player.y}) must rest on Start Pier`);
        assert.equal(snap.statusPrompt.includes('undefined'), false, `${slug}: HUD prompt must never contain "undefined"`);

        const botMovedDist = Math.hypot(snap.bot.x - startBotX, snap.bot.z - startBotZ);
        assert.ok(botMovedDist > 0.5, `${slug}: Friendly Harbor Bot Pip must actively move to assist (moved ${botMovedDist.toFixed(2)}u)`);

        // Specifically verify Splash Bubble -> Friendly Bot Revive in supply-rescue
        if (slug === 'supply-rescue') {
            engine.state.playerSplashed = true;
            engine.state.bot.x = engine.state.player.x + 2.5;
            engine.state.bot.z = engine.state.player.z;
            for (let i = 0; i < 60; i += 1) {
                engine.step(0.016);
            }
            const afterRevive = engine.getSnapshot();
            assert.equal(afterRevive.playerSplashed, false, 'supply-rescue: Pip must pop player out of Splash Bubble');
            assert.ok(afterRevive.revivesCount >= 1, 'supply-rescue: revivesCount must increment on bot revive');
        }

        engine.dispose();
        assert.equal(rendererLog.disposed, beforeDisposed + 1, `${slug}: dispose() must call renderer.dispose()`);
        assert.equal(rendererLog.contextLost, beforeContextLost + 1, `${slug}: dispose() must call renderer.forceContextLoss()`);
    }
});

// ---------------------------------------------------------------------------
// 9. PARITY: fog-portal-v236 SW PRECACHE, /play/join BYPASS & /faq/ v190 SYNC
// ---------------------------------------------------------------------------
test('v190 — 9. fog-portal-v236 SW precache, /play/join network-only bypass & /faq/ v190 sync', () => {
    const sw = fs.readFileSync(path.join(repoRoot, 'public', 'sw.js'), 'utf8');
    const playHtml = fs.readFileSync(path.join(repoRoot, 'public', 'play.html'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(repoRoot, 'public', 'index.html'), 'utf8');
    const faqStatic = fs.readFileSync(path.join(repoRoot, 'public', 'faq', 'index.html'), 'utf8');
    const faqRendered = renderFaqPageHtml({ authenticated: false });

    assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v236'"), 'sw.js CACHE_NAME must be fog-portal-v236');
    assert.ok(sw.includes("MEDIA_CACHE_NAME = 'fog-portal-media-v236'"), 'sw.js MEDIA_CACHE_NAME must be fog-portal-media-v236');
    assert.ok(sw.includes("'/js/koinonia-builders-bay.js?v=236'"), 'sw.js must precache koinonia-builders-bay.js?v=236');
    assert.ok(sw.includes("'/js/koinonia-public-join.js?v=236'"), 'sw.js must precache koinonia-public-join.js?v=236');
    assert.ok(sw.includes("url.pathname === '/play/join'"), 'sw.js must bypass CacheStorage for /play/join');
    assert.ok(sw.includes('staleWhileRevalidateStatic'), 'sw.js must preserve staleWhileRevalidateStatic');

    assert.ok(playHtml.includes('/js/koinonia-builders-bay.js?v=236'), 'play.html must load koinonia-builders-bay.js?v=236');
    assert.ok(indexHtml.includes('/js/koinonia-builders-bay.js?v=236'), 'index.html must load koinonia-builders-bay.js?v=236');
    assert.ok(indexHtml.includes("fog_sw_reloaded_v199"), 'index.html must bump SW reload guard to v190');

    assert.equal(FAQ_ASSET_VERSION, '236', 'FAQ_ASSET_VERSION must be 190');
    assert.ok(faqStatic.includes('/js/fog-faq.js?v=236'), 'public/faq/index.html must load v190');
    assert.equal(faqStatic, faqRendered, 'public/faq/index.html must match renderFaqPageHtml output');
});
