'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const vm = require('node:vm');
const express = require('express');
const sqlite3 = require('sqlite3');
const { initEmberHavenSchema } = require('../lib/ember-haven-schema');
const { initKoinoniaSchema } = require('../lib/koinonia-schema');
const coopMod = require('../lib/ember-haven-coop');
const { mountKoinoniaPublicRoutes } = require('../routes/koinonia-public');
const root = path.resolve(__dirname, '..');

const dbRun = (db, sql, p = []) => new Promise((res, rej) => db.run(sql, p, function (e) { e ? rej(e) : res({ lastID: this.lastID, changes: this.changes }); }));
const dbGet = (db, sql, p = []) => new Promise((res, rej) => db.get(sql, p, (e, r) => (e ? rej(e) : res(r || null))));
const dbAll = (db, sql, p = []) => new Promise((res, rej) => db.all(sql, p, (e, r) => (e ? rej(e) : res(r || []))));

async function reqJson(baseUrl, method, urlPath, body = null, cookie = '') {
    const headers = { 'Content-Type': 'application/json' };
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(baseUrl + urlPath, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined
    });
    const data = await res.json().catch(() => null);
    const setCookie = res.headers.get('set-cookie') || '';
    return { status: res.status, data, cookie: setCookie.split(';')[0] };
}

test('v209 - Live In-Game Presence, Play Hub Online Counters & Layered Multi-Color Community Beacons', async (t) => {
    const db = new sqlite3.Database(':memory:');
    await dbRun(db, 'PRAGMA foreign_keys = ON');
    await dbRun(db, 'CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, email TEXT, affiliation_type TEXT, account_tier TEXT, qr_code TEXT, created_at TEXT)');
    await dbRun(db, 'CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, password TEXT, permissions TEXT, youth_id INTEGER)');
    await dbRun(db, 'CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, event_date TEXT, location TEXT, description TEXT, is_public INTEGER DEFAULT 1)');
    await dbRun(db, 'CREATE TABLE small_groups (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, leader_id INTEGER, co_leader_id INTEGER)');
    await initEmberHavenSchema(db);
    await initKoinoniaSchema(db);

    await dbRun(db, "INSERT INTO youth (id, name, email) VALUES (101, 'Secret Member', 'secret@fog.test')");
    await dbRun(db, "INSERT INTO koinonia_preferences (youth_id, incognito_mode, koinonia_alias) VALUES (101, 1, 'HiddenFox')");

    const app = express();
    app.use(express.json());
    const coopFactory = coopMod.createEmberHavenCoopManager || coopMod.createCoopManager || coopMod.EmberHavenCoopManager;
    let coopManager = null;
    if (typeof coopFactory === 'function') {
        try { coopManager = coopFactory(); } catch (_e) { coopManager = new coopFactory(); }
    } else {
        for (const fn of Object.values(coopMod)) {
            if (typeof fn === 'function') {
                try { const inst = fn(); if (inst && typeof inst.createRoom === 'function') { coopManager = inst; break; } } catch (_e) {}
            }
        }
    }
    assert.ok(coopManager && typeof coopManager.createRoom === 'function', 'coopManager must expose createRoom');

    const loadOptionalAuthorizationContext = async (req) => {
        const c = String(req.headers.cookie || '');
        if (c.includes('member_incog=1')) return { authenticated: true, youthId: 101, userId: 101, fullName: 'Secret Member', permissions: [] };
        return null;
    };
    mountKoinoniaPublicRoutes(app, {
        db,
        dbGet: (s, p) => dbGet(db, s, p),
        dbAll: (s, p) => dbAll(db, s, p),
        dbRun: (s, p) => dbRun(db, s, p),
        requireAuth: (_req, res) => res.status(401).json({ ok: false }),
        loadOptionalAuthorizationContext,
        coopManager,
        getLiveMemberPresenceEntries: () => [],
        logActivity: () => {}
    });

    const server = await new Promise((resolve) => { const s = http.createServer(app); s.listen(0, '127.0.0.1', () => resolve(s)); });
    const baseUrl = 'http://127.0.0.1:' + server.address().port;
    t.after(() => { server.close(); db.close(); });

    await t.test('1. Real HTTP API: Live activity counters, peer presence, Incognito shield, free-text 400 & multi-color layered beacons', async () => {
        const g1 = await reqJson(baseUrl, 'POST', '/api/koinonia/public/guest', { displayName: 'Alice' });
        const g2 = await reqJson(baseUrl, 'POST', '/api/koinonia/public/guest', { displayName: 'Ben' });
        const g3 = await reqJson(baseUrl, 'POST', '/api/koinonia/public/guest', { displayName: 'Cara' });
        assert.equal(g1.status, 201); assert.equal(g2.status, 201); assert.equal(g3.status, 201);

        const unauth = await reqJson(baseUrl, 'POST', '/api/koinonia/public/live-activity', { hubKey: 'summit_trials', roomKey: 'summit_trials:regatta:act1' });
        assert.equal(unauth.status, 401);

        const badTxt = await reqJson(baseUrl, 'POST', '/api/koinonia/public/live-activity', { hubKey: 'summit_trials', roomKey: 'summit_trials:regatta:act1', message: 'hello' }, g1.cookie);
        assert.equal(badTxt.status, 400);
        assert.equal(badTxt.data.code, 'FREE_TEXT_NOT_ALLOWED');

        const room = 'summit_trials:harbor-wave-regatta:act1';
        const h1 = await reqJson(baseUrl, 'POST', '/api/koinonia/public/live-activity', { hubKey: 'summit_trials', roomKey: room, x: 4, y: 1, z: -12, heading: 1.5 }, g1.cookie);
        const h2 = await reqJson(baseUrl, 'POST', '/api/koinonia/public/live-activity', { hubKey: 'summit_trials', roomKey: room, x: 8, y: 1, z: -18, heading: 0.4 }, g2.cookie);
        assert.equal(h1.status, 200); assert.equal(h2.status, 200);
        assert.equal(h2.data.countsByHub.summit_trials, 2);
        assert.equal(h2.data.peers.length, 1);
        assert.equal(h2.data.peers[0].displayName, 'Alice');

        const incogRes = await reqJson(baseUrl, 'POST', '/api/koinonia/public/live-activity', { hubKey: 'summit_trials', roomKey: room, x: 1, y: 1, z: -2 }, 'member_incog=1');
        assert.equal(incogRes.status, 200);
        assert.equal(incogRes.data.hiddenByIncognito, true);
        assert.equal(incogRes.data.countsByHub.summit_trials, 2);

        const b1 = await reqJson(baseUrl, 'POST', '/api/koinonia/public/goal-beacon', { roomKey: room, goalId: 'buoy-1' }, g1.cookie);
        assert.equal(b1.status, 200);
        assert.equal(b1.data.beacon.count, 1);
        assert.deepEqual(b1.data.beacon.layers, ['#F59E0B']);

        const b1Dup = await reqJson(baseUrl, 'POST', '/api/koinonia/public/goal-beacon', { roomKey: room, goalId: 'buoy-1' }, g1.cookie);
        assert.equal(b1Dup.data.beacon.count, 1);

        const b2 = await reqJson(baseUrl, 'POST', '/api/koinonia/public/goal-beacon', { roomKey: room, goalId: 'buoy-1' }, g2.cookie);
        assert.equal(b2.data.beacon.count, 2);
        assert.deepEqual(b2.data.beacon.layers, ['#F59E0B', '#0EA5E9']);

        const b3 = await reqJson(baseUrl, 'POST', '/api/koinonia/public/goal-beacon', { roomKey: room, goalId: 'buoy-1' }, g3.cookie);
        assert.equal(b3.data.beacon.count, 3);
        assert.deepEqual(b3.data.beacon.layers, ['#F59E0B', '#0EA5E9', '#F43F5E']);

        const leave = await reqJson(baseUrl, 'POST', '/api/koinonia/public/live-activity', { action: 'leave', hubKey: 'summit_trials', roomKey: room }, g1.cookie);
        assert.equal(leave.status, 200);
        assert.equal(leave.data.countsByHub.summit_trials, 1);
    });

    await t.test('2. Node VM: createLiveRoomSync mounts 3D peer avatars, draws mini-map dots, stacks multi-color beacon rings & disposes cleanly', () => {
        const rigSrc = fs.readFileSync(path.join(root, 'public/js/koinonia-main-map-rig.js'), 'utf8').replace(/\r\n/g, '\n');
        const sceneKids = new Set();
        let disposedGeos = 0, disposedMats = 0;
        function mkObj() { return { children: [], position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, rotation: { x: 0, y: 0, z: 0 }, add(c) { this.children.push(c); }, traverse(fn) { fn(this); for (const c of this.children) if (c && c.traverse) c.traverse(fn); } }; }
        const mockThree = {
            Group: function() { return mkObj(); },
            Mesh: function(g, m) { const o = mkObj(); o.geometry = g; o.material = m; return o; },
            CylinderGeometry: function() { return { dispose() { disposedGeos += 1; } }; },
            TorusGeometry: function() { return { dispose() { disposedGeos += 1; } }; },
            MeshStandardMaterial: function(o) { return { ...o, dispose() { disposedMats += 1; } }; },
            MeshBasicMaterial: function(o) { return { ...o, dispose() { disposedMats += 1; } }; },
            Vector3: function() { return { set() { return this; }, copy() { return this; } }; },
            Color: function() {},
            MathUtils: { clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)) }
        };
        const mockScene = { add(o) { sceneKids.add(o); }, remove(o) { sceneKids.delete(o); } };
        const sandbox = {
            console, Math, Date, Intl, Number, String, Boolean, Array, Object, Set, Map, Float32Array, parseInt,
            performance: { now: () => Date.now() },
            setTimeout, clearTimeout, setInterval, clearInterval, requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
            THREE: mockThree, DEFAULT_THREE: mockThree,
            window: { innerWidth: 390, innerHeight: 844, addEventListener() {}, removeEventListener() {} },
            document: { getElementById: () => null, createElement: () => ({ style: {}, setAttribute() {}, addEventListener() {}, removeEventListener() {} }) }
        };
        sandbox.globalThis = sandbox;
        const cleanRig = rigSrc
            .replace(/^import\s+[\s\S]*?;\s*$/gm, '')
            .replace(/^export\s+default\s+[\s\S]*?;\s*$/gm, '')
            .replace(/^export\s+\{[\s\S]*?\};\s*$/gm, '')
            .replace(/\bexport\s+(?=(?:async\s+)?function|const|let|var|class)/g, '');
        vm.runInNewContext(cleanRig + '\nwindow.__V209__ = { createLiveRoomSync };', sandbox);
        const sync = sandbox.window.__V209__.createLiveRoomSync({ THREE: mockThree, scene: mockScene, hubKey: 'summit_trials', roomKey: 'summit_trials:regatta:act1' });
        sync.setPeers([{ actorKey: 'g_a', displayName: 'Alice', x: 5, y: 1, z: -10, heading: 0.5 }, { actorKey: 'g_b', displayName: 'Ben', x: 9, y: 1, z: -14, heading: 1.2 }]);
        sync.syncPeerMeshes(0.016);
        sync.applyLayeredBeacon('buoy-1', 4, 0, -12, { goalId: 'buoy-1', count: 3, layers: ['#F59E0B', '#0EA5E9', '#F43F5E'], radiant: false });
        sync.updateBeacons(1.25);
        assert.equal(sceneKids.size, 3, '2 peer groups + 1 3-layer beacon group mounted in scene');
        let arcs = 0;
        const mockCtx = { beginPath() {}, arc() { arcs += 1; }, fill() {}, stroke() {} };
        const drawn = sync.drawPeersOnMiniMap(mockCtx, (x) => x, (z) => z);
        assert.equal(drawn, 2);
        assert.equal(arcs, 2);
        sync.dispose();
        assert.equal(sceneKids.size, 0, 'dispose() must remove all peer & beacon groups from scene');
        assert.ok(disposedGeos >= 5 && disposedMats >= 5, 'dispose() must clean up all GPU geometries & materials');
    });

    await t.test('3. Play Hub live pills, Obby/Dawnbreak wiring, exact 30 koinonia_* tables & fog-portal-v245 parity', async () => {
        const tables = await dbAll(db, "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%'");
        assert.equal(tables.length, 31, 'Exact 31 koinonia_* tables preserved');
        const eh = fs.readFileSync(path.join(root, 'public/js/ember-haven-3d.js'), 'utf8');
        const ob = fs.readFileSync(path.join(root, 'public/js/koinonia-obby-core.js'), 'utf8');
        const db3d = fs.readFileSync(path.join(root, 'public/js/koinonia-dawnbreak-3d.js'), 'utf8');
        const sw = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');
        assert.ok(eh.includes('data-eh-hub-count="dawnbreak"') && eh.includes('data-eh-hub-count="summit_trials"') && eh.includes('data-eh-hub-count="campaigns"'));
        assert.ok(eh.includes('refreshPlayHubLiveCounts()'));
        assert.ok(ob.includes('startLiveRoomSync()') && ob.includes('reportLayeredGoal(') && ob.includes('drawPeersOnMiniMap('));
        assert.ok(db3d.includes('createLiveRoomSync') && db3d.includes('reportGoalCompleted(') && db3d.includes('drawPeersOnMiniMap('));
        assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v245'"));
    });
});
