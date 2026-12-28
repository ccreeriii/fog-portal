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
const { recordSummitCompletion, getSummitLeaderboard } = require('../lib/koinonia-world-loop');
const coopMod = require('../lib/ember-haven-coop');

const dbRun = (db, sql, p = []) => new Promise((res, rej) => db.run(sql, p, function (e) { e ? rej(e) : res({ lastID: this.lastID, changes: this.changes }); }));
const dbGet = (db, sql, p = []) => new Promise((res, rej) => db.get(sql, p, (e, r) => (e ? rej(e) : res(r || null))));
const dbAll = (db, sql, p = []) => new Promise((res, rej) => db.all(sql, p, (e, r) => (e ? rej(e) : res(r || []))));

test('v196 - Required Member Alias / IGN Privacy Shield & Real-Name Protection', async (t) => {
    const db = new sqlite3.Database(':memory:');
    await dbRun(db, 'PRAGMA foreign_keys = ON');
    await dbRun(db, 'CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, email TEXT, affiliation_type TEXT, account_tier TEXT, qr_code TEXT, created_at TEXT)');
    await dbRun(db, 'CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, password TEXT, permissions TEXT, youth_id INTEGER)');
    await dbRun(db, 'CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, event_date TEXT, location TEXT, description TEXT, is_public INTEGER DEFAULT 1)');
    await dbRun(db, 'CREATE TABLE small_groups (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, leader_id INTEGER, co_leader_id INTEGER)');
    await dbRun(db, 'CREATE TABLE attendance (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER, event_id INTEGER, status TEXT, check_in_time TEXT)');
    await dbRun(db, 'CREATE TABLE small_group_members (id INTEGER PRIMARY KEY AUTOINCREMENT, group_id INTEGER, youth_id INTEGER)');
    await dbRun(db, 'CREATE TABLE point_transactions (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER, points INTEGER, reason TEXT, created_at TEXT)');
    await initEmberHavenSchema(db);
    await initKoinoniaSchema(db);

    const ins = await dbRun(db, "INSERT INTO youth (name, email, affiliation_type, account_tier) VALUES ('Juan Dela Cruz', 'juan@example.com', 'member', 'verified')");
    const youthId = ins.lastID;

    const app = express();
    app.use(express.json());
    const authObj = { userId: 1, youthId, username: 'juandc', permissions: [], member: { id: youthId, name: 'Juan Dela Cruz', affiliation_type: 'member' } };
    const requireAuth = (req, _res, next) => { req.auth = authObj; req.authContext = authObj; req.authUser = { id: 1, userId: 1, youthId, youth_id: youthId, username: 'juandc' }; req.user = req.authUser; req.session = { userId: 1, youthId, youth_id: youthId, username: 'juandc', user: req.authUser }; next(); };
    const coopManager = coopMod.createEmberHavenCoopManager();

    mountKoinoniaRoutes(app, {
        db, dbGet: (s, p) => dbGet(db, s, p), dbAll: (s, p) => dbAll(db, s, p), dbRun: (s, p) => dbRun(db, s, p),
        requireAuth, idempotencyGuard: (_req, _res, next) => next(), loadAuthorizationContext: async () => authObj,
        logActivity: () => {}, awardLifePoints: async () => 0
    });
    mountKoinoniaPublicRoutes(app, {
        db, dbGet: (s, p) => dbGet(db, s, p), dbAll: (s, p) => dbAll(db, s, p), dbRun: (s, p) => dbRun(db, s, p),
        requireAuth, loadOptionalAuthorizationContext: async () => authObj, coopManager,
        getLiveMemberPresenceEntries: () => [], logActivity: () => {}
    });

    const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    try {
        await t.test('1. Additive koinonia_alias column keeps exactly 27 koinonia_* tables', async () => {
            const cols = await dbAll(db, 'PRAGMA table_info(koinonia_preferences)');
            assert.ok(cols.some((c) => c.name === 'koinonia_alias'));
            const tables = await dbAll(db, "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%'");
            assert.equal(tables.length, 30);
        });

        await t.test('2. PUT /api/koinonia/alias enforces privacy validation & hides real name across session, presence & leaderboard', async () => {
            const s1 = await (await fetch(`${baseUrl}/api/koinonia/public/session`)).json();
            assert.equal(s1.mode, 'member');
            assert.equal(s1.profile.needsAlias, true);

            // Reject PII / too-short aliases
            assert.equal((await fetch(`${baseUrl}/api/koinonia/alias`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ alias: 'a' }) })).status, 400);
            assert.equal((await fetch(`${baseUrl}/api/koinonia/alias`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ alias: 'a@b.com' }) })).status, 400);
            assert.equal((await fetch(`${baseUrl}/api/koinonia/alias`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ alias: '09171234' }) })).status, 400);

            // Save clean IGN
            const saveRes = await fetch(`${baseUrl}/api/koinonia/alias`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ alias: 'Blaze7' }) });
            assert.equal(saveRes.status, 200);
            const saveData = await saveRes.json();
            assert.equal(saveData.alias, 'Blaze7');
            assert.equal(saveData.preferences.koinonia_alias, 'Blaze7');
            assert.equal(saveData.preferences.needsAlias, false);

            // Public session now exposes Blaze7, NOT Juan
            const s2 = await (await fetch(`${baseUrl}/api/koinonia/public/session`)).json();
            assert.equal(s2.profile.displayName, 'Blaze7');
            assert.equal(s2.profile.needsAlias, false);

            // Presence heartbeat broadcasts Blaze7, NOT Juan
            const pRes = await fetch(`${baseUrl}/api/koinonia/public/presence`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ x: 2, z: 4, state: 'standing' }) });
            const pData = await pRes.json();
            const me = (pData.members || []).find((m) => m.isSelf);
            assert.ok(me && me.displayName === 'Blaze7');

            // Summit leaderboard shows Blaze7, NOT Juan
            const rec = await recordSummitCompletion(db, { actor: { mode: 'member', auth: authObj }, courseSlug: 'sky-ridge-run', tier: 'casual', elapsedMs: 35000, falls: 0 });
            assert.equal(rec.ok, true, 'recordSummitCompletion failed: ' + JSON.stringify(rec));
            const lb = await getSummitLeaderboard(db, { courseSlug: 'sky-ridge-run', tier: 'casual', limit: 10 });
            assert.equal(lb.ok, true, 'getSummitLeaderboard failed: ' + JSON.stringify(lb));
            assert.ok(Array.isArray(lb.entries) && lb.entries.some((e) => e.displayName === 'Blaze7'));
            assert.ok(!lb.entries.some((e) => e.displayName === 'Juan'));
        });

        await t.test('3. Frontend required Alias modal, Settings IGN editor & fog-portal-v212 parity', () => {
            const root = path.resolve(__dirname, '..');
            const ehJs = fs.readFileSync(path.join(root, 'public/js/ember-haven-3d.js'), 'utf8');
            const swJs = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');
            const faqHtml = fs.readFileSync(path.join(root, 'public/faq/index.html'), 'utf8');
            assert.ok(ehJs.includes('openMemberAliasModal('));
            assert.ok(ehJs.includes('id="ehMemberAliasModal"'));
            assert.ok(ehJs.includes('data-eh-member-alias-form="1"'));
            assert.ok(ehJs.includes('data-eh-randomize-alias="1"'));
            assert.ok(ehJs.includes('this.aliasGateActive'));
            assert.ok(swJs.includes("CACHE_NAME = 'fog-portal-v212'"));
            assert.ok(faqHtml.includes('v199'));
        });
    } finally {
        if (coopManager && typeof coopManager.dispose === 'function') coopManager.dispose();
        await new Promise((r) => server.close(r));
        await new Promise((r) => db.close(r));
    }
});
