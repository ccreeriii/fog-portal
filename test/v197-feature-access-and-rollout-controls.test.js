'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const sqlite3 = require('sqlite3');
const { initEmberHavenSchema } = require('../lib/ember-haven-schema');
const { initKoinoniaSchema } = require('../lib/koinonia-schema');
const { mountKoinoniaRoutes } = require('../routes/koinonia');
const { mountKoinoniaPublicRoutes } = require('../routes/koinonia-public');
const coopMod = require('../lib/ember-haven-coop');
const dbRun = (db, sql, p = []) => new Promise((res, rej) => db.run(sql, p, function (e) { e ? rej(e) : res({ lastID: this.lastID, changes: this.changes }); }));
const dbGet = (db, sql, p = []) => new Promise((res, rej) => db.get(sql, p, (e, r) => (e ? rej(e) : res(r || null))));
const dbAll = (db, sql, p = []) => new Promise((res, rej) => db.all(sql, p, (e, r) => (e ? rej(e) : res(r || []))));
test('v197 - Koinonia Feature Access & 4-State Rollout Controls', async (t) => {
    const db = new sqlite3.Database(':memory:');
    await dbRun(db, 'PRAGMA foreign_keys = ON');
    await dbRun(db, 'CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, email TEXT, affiliation_type TEXT, account_tier TEXT, qr_code TEXT, created_at TEXT)');
    await dbRun(db, 'CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, password TEXT, permissions TEXT, youth_id INTEGER)');
    await dbRun(db, 'CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, event_date TEXT, time_start TEXT, venue TEXT, prereg_title TEXT, site_other TEXT)');
    await dbRun(db, 'CREATE TABLE small_groups (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, leader_id INTEGER, co_leader_id INTEGER)');
    await dbRun(db, 'CREATE TABLE attendance (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER, event_id INTEGER, status TEXT, check_in_time TEXT)');
    await dbRun(db, 'CREATE TABLE small_group_members (id INTEGER PRIMARY KEY AUTOINCREMENT, group_id INTEGER, youth_id INTEGER)');
    await dbRun(db, 'CREATE TABLE point_transactions (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER, points INTEGER, reason TEXT, created_at TEXT)');
    await initEmberHavenSchema(db); await initKoinoniaSchema(db);
    const youthId = (await dbRun(db, "INSERT INTO youth (name, email, affiliation_type, account_tier) VALUES ('Test Youth', 'youth@example.com', 'member', 'verified')")).lastID;
    const permMap = { youth: [], event_leader: ['access_events'], shepherd: ['access_shepherd_lead'], feature_manager: ['manage_koinonia_features'] };
    const buildAuth = (r) => r === 'guest' ? null : { userId: 1, youthId, username: r, permissions: permMap[r] || [], member: { id: youthId, name: 'Test Youth', affiliation_type: 'member' } };
    const app = express(); app.use(express.json());
    const requireAuth = (req, res, next) => { const a = buildAuth(String(req.headers['x-test-role'] || 'youth')); if (!a) return res.status(401).json({ ok: false }); req.auth = a; req.user = { id: 1, youthId, youth_id: youthId, username: a.username }; next(); };
    const loadOpt = async (req) => buildAuth(String(req.headers['x-test-role'] || 'guest'));
    const coopManager = coopMod.createEmberHavenCoopManager();
    mountKoinoniaRoutes(app, { db, dbGet: (s, p) => dbGet(db, s, p), dbAll: (s, p) => dbAll(db, s, p), dbRun: (s, p) => dbRun(db, s, p), requireAuth, idempotencyGuard: (_q, _s, n) => n(), loadAuthorizationContext: loadOpt, logActivity: () => {}, awardLifePoints: async () => 0 });
    mountKoinoniaPublicRoutes(app, { db, dbGet: (s, p) => dbGet(db, s, p), dbAll: (s, p) => dbAll(db, s, p), dbRun: (s, p) => dbRun(db, s, p), requireAuth, loadOptionalAuthorizationContext: loadOpt, coopManager, getLiveMemberPresenceEntries: () => [], logActivity: () => {} });
    const server = await new Promise((r) => { const sv = app.listen(0, '127.0.0.1', () => r(sv)); });
    const baseUrl = 'http://127.0.0.1:' + server.address().port;
    try {
        await t.test('1. Additive feature_flags_json keeps exactly 27 koinonia_* tables', async () => {
            assert.ok((await dbAll(db, 'PRAGMA table_info(koinonia_screentime_settings)')).some((c) => c.name === 'feature_flags_json'));
            assert.equal((await dbAll(db, "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%'")).length, 27);
        });
        await t.test('2. Strict RBAC & 4-state server enforcement (live/coming_soon/leaders_only/hidden)', async () => {
            const payload = { features: { alpha_youth: { state: 'coming_soon', note: 'Launching June 2027' }, builders_bay: { state: 'leaders_only', note: 'Rehearsal' }, campaigns: { state: 'hidden', note: '' }, sports_fest: { state: 'live', note: '' } } };
            assert.equal((await fetch(baseUrl + '/api/koinonia/settings/features', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'x-test-role': 'youth' }, body: JSON.stringify(payload) })).status, 403);
            assert.equal((await fetch(baseUrl + '/api/koinonia/settings/features', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'x-test-role': 'event_leader' }, body: JSON.stringify(payload) })).status, 403);
            assert.equal((await fetch(baseUrl + '/api/koinonia/settings/features', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'x-test-role': 'feature_manager' }, body: JSON.stringify({ features: { alpha_youth: { state: 'invalid', note: '' } } }) })).status, 400);
            assert.equal((await fetch(baseUrl + '/api/koinonia/settings/features', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'x-test-role': 'feature_manager' }, body: JSON.stringify(payload) })).status, 200);
            const cfg = await (await fetch(baseUrl + '/api/koinonia/public/config')).json();
            assert.equal(cfg.features.alpha_youth.state, 'coming_soon'); assert.equal(cfg.features.alpha_youth.note, 'Launching June 2027');
            const aRes = await fetch(baseUrl + '/api/koinonia/alpha-obby/1', { headers: { 'x-test-role': 'youth' } });
            assert.equal(aRes.status, 403); const aBody = await aRes.json(); assert.equal(aBody.code, 'FEATURE_UNAVAILABLE'); assert.equal(aBody.note, 'Launching June 2027');
            assert.equal((await fetch(baseUrl + '/api/koinonia/public/builders/missions', { headers: { 'x-test-role': 'guest' } })).status, 403);
            assert.equal((await fetch(baseUrl + '/api/koinonia/public/builders/missions', { headers: { 'x-test-role': 'shepherd' } })).status, 200);
            assert.equal((await fetch(baseUrl + '/api/koinonia/public/campaigns', { headers: { 'x-test-role': 'shepherd' } })).status, 403);
            assert.equal((await fetch(baseUrl + '/api/koinonia/public/sports/leaderboard?sport=penalty-kick', { headers: { 'x-test-role': 'guest' } })).status, 200);
        });
        await t.test('3. Portal RBAC, Leader Controls tab & fog-portal-v198 parity', () => {
            const root = path.resolve(__dirname, '..');
            assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("'manage_koinonia_features'"));
            assert.ok(fs.readFileSync(path.join(root, 'public/js/app.js'), 'utf8').includes('manage_koinonia_features:'));
            const eh = fs.readFileSync(path.join(root, 'public/js/ember-haven-3d.js'), 'utf8');
            assert.ok(eh.includes('data-eh-leader-tab="features"') && eh.includes('data-eh-feature-access-form="1"') && eh.includes('renderFeatureCardHtml('));
            assert.ok(fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8').includes("CACHE_NAME = 'fog-portal-v198'"));
            assert.ok(fs.readFileSync(path.join(root, 'public/faq/index.html'), 'utf8').includes('v198'));
        });
    } finally { if (coopManager && coopManager.dispose) coopManager.dispose(); await new Promise((r) => server.close(r)); await new Promise((r) => db.close(r)); }
});
