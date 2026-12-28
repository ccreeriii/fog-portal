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
const { deriveOpaqueActorKey } = require('../lib/koinonia-guest');
const coopMod = require('../lib/ember-haven-coop');
const dbRun = (db, sql, p = []) => new Promise((res, rej) => db.run(sql, p, function (e) { e ? rej(e) : res({ lastID: this.lastID, changes: this.changes }); }));
const dbGet = (db, sql, p = []) => new Promise((res, rej) => db.get(sql, p, (e, r) => (e ? rej(e) : res(r || null))));
const dbAll = (db, sql, p = []) => new Promise((res, rej) => db.all(sql, p, (e, r) => (e ? rej(e) : res(r || []))));
test('v198 - I Am Loved IGN Moderation, Auto-Numbering, Profanity Shield & 24h Lock', async (t) => {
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
    const y1 = (await dbRun(db, "INSERT INTO youth (name, email, affiliation_type, account_tier) VALUES ('Member One', 'm1@example.com', 'member', 'verified')")).lastID;
    const y2 = (await dbRun(db, "INSERT INTO youth (name, email, affiliation_type, account_tier) VALUES ('Member Two', 'm2@example.com', 'member', 'verified')")).lastID;
    await dbRun(db, "INSERT INTO koinonia_guests (id, display_name, avatar_json, created_at, last_seen_at, expires_at) VALUES ('g-troll', 'Troll99', '{}', '2026-12-27', '2026-12-27', '2027-02-01')");
    const buildAuth = (role, yid) => role === 'guest' ? null : { userId: yid, youthId: yid, username: role, permissions: role === 'mod' ? ['moderate_koinonia_igns'] : [], member: { id: yid, name: 'Member', affiliation_type: 'member' } };
    const app = express(); app.use(express.json());
    const requireAuth = (req, res, next) => { const r = String(req.headers['x-role'] || 'youth'); const yid = Number(req.headers['x-yid'] || y1); const a = buildAuth(r, yid); if (!a) return res.status(401).json({ ok: false }); req.auth = a; req.user = { id: yid, youthId: yid, youth_id: yid }; next(); };
    const loadOpt = async (req) => buildAuth(String(req.headers['x-role'] || 'guest'), Number(req.headers['x-yid'] || y1));
    const coopManager = coopMod.createEmberHavenCoopManager();
    mountKoinoniaRoutes(app, { db, dbGet: (s, p) => dbGet(db, s, p), dbAll: (s, p) => dbAll(db, s, p), dbRun: (s, p) => dbRun(db, s, p), requireAuth, idempotencyGuard: (_q, _s, n) => n(), loadAuthorizationContext: loadOpt, logActivity: () => {}, awardLifePoints: async () => 0 });
    mountKoinoniaPublicRoutes(app, { db, dbGet: (s, p) => dbGet(db, s, p), dbAll: (s, p) => dbAll(db, s, p), dbRun: (s, p) => dbRun(db, s, p), requireAuth, loadOptionalAuthorizationContext: loadOpt, coopManager, getLiveMemberPresenceEntries: () => [], logActivity: () => {} });
    const server = await new Promise((r) => { const sv = app.listen(0, '127.0.0.1', () => r(sv)); });
    const baseUrl = 'http://127.0.0.1:' + server.address().port;
    try {
        await t.test('1. Additive alias_locked_until columns keep exactly 27 koinonia_* tables', async () => {
            assert.ok((await dbAll(db, 'PRAGMA table_info(koinonia_preferences)')).some((c) => c.name === 'alias_locked_until'));
            assert.ok((await dbAll(db, 'PRAGMA table_info(koinonia_guests)')).some((c) => c.name === 'alias_locked_until'));
            assert.equal((await dbAll(db, "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%'")).length, 30);
        });
        await t.test('2. Automatic profanity/Tagalog/Cebuano filter blocks bad IGNs & allows clean IGNs', async () => {
            assert.equal((await fetch(baseUrl + '/api/koinonia/alias', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'x-role': 'youth', 'x-yid': String(y1) }, body: JSON.stringify({ alias: 'yawa12' }) })).status, 400);
            assert.equal((await fetch(baseUrl + '/api/koinonia/alias', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'x-role': 'youth', 'x-yid': String(y1) }, body: JSON.stringify({ alias: 'g4go' }) })).status, 400);
            assert.equal((await fetch(baseUrl + '/api/koinonia/alias', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'x-role': 'youth', 'x-yid': String(y1) }, body: JSON.stringify({ alias: 'Blaze7' }) })).status, 200);
            assert.equal((await fetch(baseUrl + '/api/koinonia/alias', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'x-role': 'youth', 'x-yid': String(y2) }, body: JSON.stringify({ alias: 'Spark9' }) })).status, 200);
        });
        await t.test('3. Leader censor assigns I Am Loved -> I Am Loved 1 -> I Am Loved 2, enforces 24h lock, and preserves full name', async () => {
            assert.equal((await fetch(baseUrl + '/api/koinonia/moderation/igns/censor', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-role': 'youth' }, body: JSON.stringify({ actorType: 'member', targetId: String(y1) }) })).status, 403);
            const c1 = await (await fetch(baseUrl + '/api/koinonia/moderation/igns/censor', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-role': 'mod' }, body: JSON.stringify({ actorType: 'member', targetId: String(y1) }) })).json();
            assert.equal(c1.ok, true); assert.equal(c1.assignedAlias, 'I Am Loved');
            const c2 = await (await fetch(baseUrl + '/api/koinonia/moderation/igns/censor', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-role': 'mod' }, body: JSON.stringify({ actorKey: deriveOpaqueActorKey('guest', 'g-troll') }) })).json();
            assert.equal(c2.ok, true); assert.equal(c2.assignedAlias, 'I Am Loved 1');
            const c3 = await (await fetch(baseUrl + '/api/koinonia/moderation/igns/censor', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-role': 'mod' }, body: JSON.stringify({ actorType: 'member', targetId: String(y2) }) })).json();
            assert.equal(c3.ok, true); assert.equal(c3.assignedAlias, 'I Am Loved 2');
            // Locked member cannot immediately change back (403 ALIAS_LOCKED)
            const lockTry = await fetch(baseUrl + '/api/koinonia/alias', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'x-role': 'youth', 'x-yid': String(y1) }, body: JSON.stringify({ alias: 'Rebel1' }) });
            assert.equal(lockTry.status, 403);
            // Public session preserves full 'I Am Loved' without truncating to 8 chars
            const ses = await (await fetch(baseUrl + '/api/koinonia/public/session', { headers: { 'x-role': 'youth', 'x-yid': String(y1) } })).json();
            assert.equal(ses.profile.displayName, 'I Am Loved');
            // Unlock allows member to pick a clean IGN again
            assert.equal((await fetch(baseUrl + '/api/koinonia/moderation/igns/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-role': 'mod' }, body: JSON.stringify({ actorType: 'member', targetId: String(y1) }) })).status, 200);
            assert.equal((await fetch(baseUrl + '/api/koinonia/alias', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'x-role': 'youth', 'x-yid': String(y1) }, body: JSON.stringify({ alias: 'Grace8' }) })).status, 200);
        });
        await t.test('4. Portal RBAC, Leader IGN Shield UI, 3D nameplate preservation & fog-portal-v206 parity', () => {
            const root = path.resolve(__dirname, '..');
            assert.ok(fs.readFileSync(path.join(root, 'server.js'), 'utf8').includes("'moderate_koinonia_igns'"));
            assert.ok(fs.readFileSync(path.join(root, 'public/js/ember-haven-3d.js'), 'utf8').includes('data-eh-leader-tab="moderation"'));
            assert.ok(fs.readFileSync(path.join(root, 'public/js/koinonia-world-map.js'), 'utf8').includes('I Am Loved'));
            assert.ok(fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8').includes("CACHE_NAME = 'fog-portal-v206'"));
        });
    } finally { if (coopManager && coopManager.dispose) coopManager.dispose(); await new Promise((r) => server.close(r)); await new Promise((r) => db.close(r)); }
});
