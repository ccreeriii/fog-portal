'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const sqlite3 = require('sqlite3');
const { initEmberHavenSchema } = require('../lib/ember-haven-schema');
const { initKoinoniaSchema } = require('../lib/koinonia-schema');
const {
    KOINONIA_ACCESS_MODES,
    hasAnyTesterScope,
    canEnterKoinonia,
    loadKoinoniaAccessModeFromDb,
    invalidateKoinoniaAccessModeCache,
    loadUserAccessScopesFromDb
} = require('../lib/koinonia-features');
const { FAQ_ASSET_VERSION } = require('../lib/help-faq');

function runSql(db, sql, params = []) {
    return new Promise((resolve, reject) => db.run(sql, params, function (err) { err ? reject(err) : resolve(this); }));
}
function allSql(db, sql, params = []) {
    return new Promise((resolve, reject) => db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows || [])));
}

test('v218 — 1. TorchLabs Closed-Beta Access Mode Schema (Exact 31 Tables) & Role Matrix', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v218-'));
    const dbPath = path.join(tmpDir, 'test.db');
    const db = new sqlite3.Database(dbPath);
    try {
        await runSql(db, 'PRAGMA foreign_keys = ON');
        await runSql(db, 'CREATE TABLE IF NOT EXISTS youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)');
        await runSql(db, 'CREATE TABLE IF NOT EXISTS small_groups (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, leader_id INTEGER, meeting_schedule TEXT, venue TEXT, group_type TEXT, games_enabled INTEGER, created_at TEXT)');
        await runSql(db, 'CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT)');
        await runSql(db, 'CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)');
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        const tbls = await allSql(db, "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%'");
        assert.equal(tbls.length, 31, 'Must preserve exact 31 koinonia_* tables');
        const cols = await allSql(db, 'PRAGMA table_info(koinonia_screentime_settings)');
        assert.ok(cols.some((c) => c.name === 'koinonia_access_mode'), 'koinonia_access_mode column must exist');
        assert.deepEqual([...KOINONIA_ACCESS_MODES], ['open', 'testers_only']);

        const defaultMode = await loadKoinoniaAccessModeFromDb(db, { bypassCache: true });
        assert.equal(defaultMode, 'open');
        assert.equal(canEnterKoinonia({ accessMode: 'open', isLeaderPreview: false, userScopes: null, isGuest: true }), true);

        await runSql(db, "UPDATE koinonia_screentime_settings SET koinonia_access_mode = 'testers_only' WHERE id = 1");
        invalidateKoinoniaAccessModeCache(db);
        const lockedMode = await loadKoinoniaAccessModeFromDb(db, { bypassCache: true });
        assert.equal(lockedMode, 'testers_only');

        assert.equal(canEnterKoinonia({ accessMode: 'testers_only', isLeaderPreview: false, userScopes: null, isGuest: true }), false, 'Guest blocked in testers_only');
        assert.equal(canEnterKoinonia({ accessMode: 'testers_only', isLeaderPreview: false, userScopes: {}, isGuest: false }), false, 'Regular member blocked in testers_only');
        assert.equal(canEnterKoinonia({ accessMode: 'testers_only', isLeaderPreview: true, userScopes: null, isGuest: false }), true, 'Authorized leader allowed in testers_only');

        const ins = await runSql(db, "INSERT INTO youth (name) VALUES ('LabTester')");
        await runSql(db, "INSERT INTO koinonia_user_access (youth_id, scopes_json, updated_at) VALUES (?, ?, datetime('now'))", [ins.lastID, JSON.stringify({ can_submit_feedback: true })]);
        const scopes = await loadUserAccessScopesFromDb(db, ins.lastID, { bypassCache: true });
        assert.equal(hasAnyTesterScope(scopes), true);
        assert.equal(canEnterKoinonia({ accessMode: 'testers_only', isLeaderPreview: false, userScopes: scopes, isGuest: false }), true, 'Approved TorchLabs tester allowed in testers_only');
    } finally {
        await new Promise((r) => db.close(() => r()));
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('v218 — 2. Backend Route Gates, Always-Visible Floating Lab Button, Context Detection & Closed-Beta UI', () => {
    const kRoutes = fs.readFileSync('routes/koinonia.js', 'utf8');
    const pRoutes = fs.readFileSync('routes/koinonia-public.js', 'utf8');
    const pubEntry = fs.readFileSync('public/js/koinonia-public-entry.js', 'utf8');
    const eh3d = fs.readFileSync('public/js/ember-haven-3d.js', 'utf8');
    const css = fs.readFileSync('public/css/ember-haven-3d.css', 'utf8');

    assert.match(kRoutes, /async function requireKoinoniaBetaAccess/);
    assert.match(kRoutes, /TORCHLABS_CLOSED_BETA/);
    assert.match(kRoutes, /app\.get\('\/api\/koinonia\/mirror',\s*requireAuth,\s*requireKoinoniaBetaAccess,/);
    assert.doesNotMatch(kRoutes, /app\.get\('\/api\/koinonia\/settings\/features',\s*requireAuth,\s*requireKoinoniaBetaAccess,/);
    assert.doesNotMatch(kRoutes, /app\.post\('\/api\/koinonia\/tester-feedback',\s*requireAuth,\s*requireKoinoniaBetaAccess,/);

    assert.match(pRoutes, /async function requirePublicBetaAccess/);
    assert.match(pRoutes, /TORCHLABS_CLOSED_BETA/);
    assert.match(pRoutes, /canEnterKoinonia:/);
    assert.match(pubEntry, /function renderClosedBetaNotice/);
    assert.match(pubEntry, /data-kp-closed-beta/);

    assert.match(eh3d, /syncTorchLabsFeedbackFab\(/);
    assert.match(eh3d, /removeTorchLabsFeedbackFab\(/);
    assert.match(eh3d, /detectCurrentTesterContext\(/);
    assert.match(eh3d, /openTorchLabsFeedbackOverlay\(/);
    assert.match(eh3d, /data-eh-torchlabs-fab/);
    assert.match(eh3d, /name="koinonia_access_mode"/);
    assert.match(eh3d, /renderClosedBetaGateOverlay\(/);
    assert.match(css, /\.eh-torchlabs-fab/);
    assert.match(css, /\.eh-torchlabs-overlay/);

    const landIdx = css.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0);
    assert.equal(css.slice(landIdx).includes('margin-left: auto'), false, 'v189 CSS rule preserved');
});

test('v218 — 3. Service Worker fog-portal-v235, FAQ & ESM Precache Parity', () => {
    const sw = fs.readFileSync('public/sw.js', 'utf8');
    assert.match(sw, /const CACHE_NAME = 'fog-portal-v235';/);
    assert.equal(FAQ_ASSET_VERSION, '235');
    assert.equal(sw.includes('?v=219'), false, 'Zero stale ?v=219 in sw.js');
    const eh3d = fs.readFileSync('public/js/ember-haven-3d.js', 'utf8');
    assert.equal(eh3d.includes('?v=219'), false, 'Zero stale ?v=219 in ember-haven-3d.js');
});
