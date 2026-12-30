'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const sqlite3 = require('sqlite3');
const { initKoinoniaSchema } = require('../lib/koinonia-schema');
const {
    ONLINE_ROSTER_PERMISSIONS,
    hasOnlineRosterPermission
} = require('../lib/koinonia-features');
const { FAQ_ASSET_VERSION } = require('../lib/help-faq');

function runSql(db, sql, params = []) {
    return new Promise((resolve, reject) => db.run(sql, params, function (err) { err ? reject(err) : resolve(this); }));
}
function allSql(db, sql, params = []) {
    return new Promise((resolve, reject) => db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows || [])));
}

test('v220 — 1. Granular RBAC (view_koinonia_online) & Exact 31 SQLite Tables Preserved', async () => {
    assert.deepEqual([...ONLINE_ROSTER_PERMISSIONS], ['view_koinonia_online']);
    assert.equal(hasOnlineRosterPermission(null), false);
    assert.equal(hasOnlineRosterPermission({ role: 'member', permissions: [] }), false);
    assert.equal(hasOnlineRosterPermission({ role: 'admin', permissions: ['manage_koinonia_features'] }), false, 'Must require explicit view_koinonia_online for non-superadmin');
    assert.equal(hasOnlineRosterPermission({ role: 'admin', permissions: ['view_koinonia_online'] }), true, 'Authorized leader with view_koinonia_online allowed');
    assert.equal(hasOnlineRosterPermission({ role: 'superadmin', permissions: [] }), true, 'Superadmin always allowed');

    const serverSrc = fs.readFileSync('server.js', 'utf8');
    const appSrc = fs.readFileSync('public/js/app.js', 'utf8');
    assert.match(serverSrc, /'view_koinonia_online'/);
    assert.match(appSrc, /view_koinonia_online:\s*'Koinonia: View Live Online Players Roster'/);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v220-'));
    const db = new sqlite3.Database(path.join(tmpDir, 'test.db'));
    try {
        await runSql(db, 'PRAGMA foreign_keys = ON');
        await runSql(db, 'CREATE TABLE IF NOT EXISTS youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)');
        await runSql(db, 'CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT)');
        await runSql(db, 'CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)');
        await initKoinoniaSchema(db);
        const tbls = await allSql(db, "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%'");
        assert.equal(tbls.length, 31, 'Must preserve exact 31 koinonia_* tables');
    } finally {
        await new Promise((r) => db.close(() => r()));
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('v220 — 2. Leader-Only Online Roster Route, On-Click Pill UI & Zero Lag Guardrails', () => {
    const kRoutes = fs.readFileSync('routes/koinonia.js', 'utf8');
    const pRoutes = fs.readFileSync('routes/koinonia-public.js', 'utf8');
    const eh3d = fs.readFileSync('public/js/ember-haven-3d.js', 'utf8');
    const css = fs.readFileSync('public/css/ember-haven-3d.css', 'utf8');

    assert.match(kRoutes, /app\.get\('\/api\/koinonia\/moderation\/online-roster',\s*requireAuth/);
    assert.match(kRoutes, /if \(!hasOnlineRosterPermission\(req\.auth\)\)/);
    assert.match(kRoutes, /canViewOnlineRoster:\s*hasOnlineRosterPermission\(req\.auth\)/);
    assert.match(pRoutes, /app\.locals\.getKoinoniaLiveActivitySummary/);

    assert.match(eh3d, /canViewOnlineRoster\(\)/);
    assert.match(eh3d, /syncLeaderOnlinePill\(\)/);
    assert.match(eh3d, /removeLeaderOnlinePill\(\)/);
    assert.match(eh3d, /openOnlineRosterOverlay\(\)/);
    assert.match(eh3d, /data-eh-open-online-roster/);
    assert.match(eh3d, /\/api\/koinonia\/moderation\/online-roster/);
    assert.match(css, /\.eh-leader-online-pill/);
    assert.match(css, /\.eh-online-roster-list/);

    const landIdx = css.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0);
    assert.equal(css.slice(landIdx).includes('margin-left: auto'), false, 'v189 CSS guardrail preserved');
});

test('v220 — 3. Service Worker fog-portal-v225, FAQ & ESM Precache Parity', () => {
    const sw = fs.readFileSync('public/sw.js', 'utf8');
    assert.match(sw, /const CACHE_NAME = 'fog-portal-v225';/);
    assert.equal(FAQ_ASSET_VERSION, '225');
    assert.equal(sw.includes('?v=219'), false, 'Zero stale ?v=219 in sw.js');
    const eh3d = fs.readFileSync('public/js/ember-haven-3d.js', 'utf8');
    assert.equal(eh3d.includes('?v=219'), false, 'Zero stale ?v=219 in ember-haven-3d.js');
});
