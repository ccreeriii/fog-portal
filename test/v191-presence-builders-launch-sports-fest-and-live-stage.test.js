'use strict';

/**
 * FOG Portal v191 — Koinonia Critical Fixes (Unified Live Guest+Member 3D Presence &
 * Real Builders Bay 3D Launch) + Phase 4 (Sports Fest Stadium 4-Game Expansion &
 * Torchbearers Live Stage VIP Pass Bridge) + fog-portal-v255 Parity
 * test/v191-presence-builders-launch-sports-fest-and-live-stage.test.js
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
const { createEmberHavenCoopManager } = require(path.join(repoRoot, 'lib', 'ember-haven-coop'));
const { mountKoinoniaRoutes } = require(path.join(repoRoot, 'routes', 'koinonia'));
const { mountKoinoniaPublicRoutes } = require(path.join(repoRoot, 'routes', 'koinonia-public'));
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
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v191-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const db = new sqlite3.Database(dbPath);
    await runSql(db, 'PRAGMA foreign_keys = ON');
    await runSql(db, 'PRAGMA journal_mode = WAL');

    await runSql(db, `CREATE TABLE youth (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT,
        mobile TEXT,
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
        leader_id INTEGER,
        created_at TEXT
    )`);
    await runSql(db, `CREATE TABLE events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        event_date TEXT,
        time_start TEXT,
        venue TEXT,
        prereg_title TEXT,
        prereg_subtitle TEXT,
        site_other TEXT,
        roles_restricted_notes TEXT
    )`);
    await runSql(db, `CREATE TABLE pre_registrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id INTEGER NOT NULL,
        youth_id INTEGER NOT NULL,
        created_at TEXT,
        UNIQUE(event_id, youth_id)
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

async function startTestServer(db, memberByToken = new Map()) {
    const app = express();
    app.use(express.json());
    const coopManager = createEmberHavenCoopManager();
    app.locals.emberHavenCoop = coopManager;

    const loadOptionalAuthorizationContext = async (req) => {
        const rawCookie = String(req.headers.cookie || '');
        const m = rawCookie.match(/fog_member_sid=([^;]+)/);
        if (!m) return null;
        return memberByToken.get(m[1]) || null;
    };
    const requireAuth = async (req, res, next) => {
        const auth = await loadOptionalAuthorizationContext(req);
        if (!auth) return res.status(401).json({ ok: false, error: 'Auth required' });
        req.auth = auth;
        return next();
    };

    const koinoniaHandle = mountKoinoniaRoutes(app, {
        db,
        requireAuth,
        getManilaTime: () => '2026-12-26 12:00:00'
    });
    const publicHandle = mountKoinoniaPublicRoutes(app, {
        db,
        requireAuth,
        loadOptionalAuthorizationContext,
        getLiveMemberPresenceEntries: koinoniaHandle.getLiveMemberPresenceEntries,
        coopManager
    });

    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;
    return {
        app,
        server,
        baseUrl,
        coopManager,
        publicHandle,
        async close() {
            coopManager.destroy();
            await new Promise((resolve) => server.close(resolve));
        }
    };
}

function createMockThree() {
    class Vector3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        clone() { return new Vector3(this.x, this.y, this.z); }
    }
    class Euler {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    }
    class Color {
        constructor(v = 0xffffff) { this.hex = v; }
        setHex(v) { this.hex = v; return this; }
    }
    class Object3D {
        constructor() {
            this.position = new Vector3();
            this.rotation = new Euler();
            this.scale = new Vector3(1, 1, 1);
            this.children = [];
            this.visible = true;
            this.userData = {};
            this.matrix = {};
        }
        add(...objs) { this.children.push(...objs); return this; }
        remove(obj) { this.children = this.children.filter((c) => c !== obj); return this; }
        updateMatrix() {}
        lookAt() {}
    }
    class Scene extends Object3D { constructor() { super(); this.background = null; this.fog = null; } }
    class Group extends Object3D {}
    class Geometry { constructor() { this.disposed = false; } dispose() { this.disposed = true; } }
    class Material {
        constructor(opts = {}) { Object.assign(this, opts); this.color = new Color(opts.color || 0xffffff); this.disposed = false; }
        dispose() { this.disposed = true; }
    }
    class Mesh extends Object3D {
        constructor(geo, mat) { super(); this.geometry = geo; this.material = mat; }
    }
    class InstancedMesh extends Mesh {
        constructor(geo, mat, count) {
            super(geo, mat);
            this.count = count;
            this.instanceMatrix = { needsUpdate: false };
            this.matrices = new Array(count);
        }
        setMatrixAt(i, m) { this.matrices[i] = m; }
    }
    class PerspectiveCamera extends Object3D {
        constructor(fov, aspect, near, far) { super(); this.fov = fov; this.aspect = aspect; this.near = near; this.far = far; }
        updateProjectionMatrix() {}
    }
    class WebGLRenderer {
        constructor(opts = {}) {
            this.opts = opts;
            this.domElement = { tagName: 'CANVAS', style: {} };
            this.disposed = false;
            this.contextLost = false;
            this.pixelRatio = 1;
            this.width = 0;
            this.height = 0;
            this.renderCalls = 0;
        }
        setPixelRatio(r) { this.pixelRatio = r; }
        setSize(w, h) { this.width = w; this.height = h; }
        render() { this.renderCalls += 1; }
        dispose() { this.disposed = true; }
        forceContextLoss() { this.contextLost = true; }
    }
    class Light extends Object3D {}
    return {
        DoubleSide: 2,
        Vector3,
        Euler,
        Color,
        Object3D,
        Scene,
        Group,
        Mesh,
        InstancedMesh,
        PerspectiveCamera,
        WebGLRenderer,
        FogExp2: class { constructor(c, d) { this.color = c; this.density = d; } },
        HemisphereLight: Light,
        DirectionalLight: Light,
        BoxGeometry: Geometry,
        CylinderGeometry: Geometry,
        SphereGeometry: Geometry,
        ConeGeometry: Geometry,
        OctahedronGeometry: Geometry,
        TorusGeometry: Geometry,
        RingGeometry: Geometry,
        PlaneGeometry: Geometry,
        MeshStandardMaterial: Material,
        MeshBasicMaterial: Material
    };
}

function createMiniDom() {
    class MiniEl {
        constructor(tag) {
            this.tagName = String(tag || 'DIV').toUpperCase();
            this.id = '';
            this.className = '';
            this.style = {};
            this.attrs = {};
            this.children = [];
            this.parentNode = null;
            this.listeners = new Map();
            this._innerHTML = '';
            this.textContent = '';
            this.hidden = false;
            this.clientWidth = 800;
            this.clientHeight = 600;
        }
        set innerHTML(val) {
            this._innerHTML = String(val == null ? '' : val);
            this.children = [];
        }
        get innerHTML() { return this._innerHTML; }
        setAttribute(k, v) { this.attrs[k] = String(v); }
        getAttribute(k) { return this.attrs[k] || null; }
        appendChild(ch) {
            ch.parentNode = this;
            this.children.push(ch);
            return ch;
        }
        removeChild(ch) {
            this.children = this.children.filter((c) => c !== ch);
            ch.parentNode = null;
            return ch;
        }
        addEventListener(type, fn) {
            if (!this.listeners.has(type)) this.listeners.set(type, []);
            this.listeners.get(type).push(fn);
        }
        removeEventListener(type, fn) {
            const arr = this.listeners.get(type);
            if (arr) this.listeners.set(type, arr.filter((f) => f !== fn));
        }
        querySelector(sel) {
            if (sel === '[data-kbb-canvas-host]' || sel === '[data-ksf-canvas-host]') {
                const host = new MiniEl('div');
                host.clientWidth = 800;
                host.clientHeight = 600;
                return host;
            }
            return null;
        }
        getBoundingClientRect() { return { left: 0, top: 0, width: 120, height: 120 }; }
    }
    const body = new MiniEl('body');
    const doc = {
        body,
        createElement: (tag) => new MiniEl(tag),
        getElementById: (id) => body.children.find((c) => c.id === id) || null
    };
    return { doc, body, MiniEl };
}

function loadEsModuleInVm(relPath, extraGlobals = {}) {
    const abs = path.join(repoRoot, relPath);
    let src = fs.readFileSync(abs, 'utf8');
    // Strip ESM import/export syntax for Node VM execution
    src = src
        .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
        .replace(/^\s*export\s+const\s+/gm, 'const ')
        .replace(/^\s*export\s+function\s+/gm, 'function ')
        .replace(/^\s*export\s+\{[\s\S]*?\};?\s*$/gm, '')
        .replace(/^\s*export\s+default\s+[\s\S]*?;?\s*$/gm, '');

    const { doc } = createMiniDom();
    const mockThree = createMockThree();
    const winListeners = new Map();
    const win = {
        THREE: mockThree,
        devicePixelRatio: 2,
        innerWidth: 800,
        innerHeight: 600,
        addEventListener: (t, fn) => {
            if (!winListeners.has(t)) winListeners.set(t, []);
            winListeners.get(t).push(fn);
        },
        removeEventListener: (t, fn) => {
            const arr = winListeners.get(t);
            if (arr) winListeners.set(t, arr.filter((f) => f !== fn));
        },
        location: { assign: () => {} },
        ...extraGlobals
    };
    const sandbox = {
        window: win,
        document: doc,
        DEFAULT_THREE: mockThree,
        createScenicHorizon: () => ({ update() {}, dispose() {} }),
        sampleOceanWaveHeight: () => 0.1,
        triggerControlFeedback: () => {},
        updateJoystickVisuals: () => ({ nx: 0, ny: 0 }),
        fetch: async () => ({ ok: true, json: async () => ({ ok: true, entries: [], personalBests: [] }) }),
        navigator: { clipboard: { writeText: async () => {} } },
        performance: { now: () => Date.now() },
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: () => {},
        setTimeout,
        clearTimeout,
        console,
        Math,
        Date,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Map,
        Set,
        JSON,
        encodeURIComponent
    };
    vm.runInNewContext(src, sandbox, { filename: relPath });
    return { window: win, document: doc, mockThree };
}

// ============================================================================
// 1. CRITICAL FIX #1 — UNIFIED LIVE GUEST + MEMBER 3D PRESENCE ACROSS DEVICES
// ============================================================================
test('v191 — 1. Unified Guest+Guest & Guest+Member 3D presence + Matthew 6 incognito + actorKey client keying', async () => {
    const { db, tmpDir } = await createBaseTestDb();
    const yRes = await runSql(
        db,
        `INSERT INTO youth (name, email, mobile, qr_code, affiliation_type, created_at)
         VALUES ('Clara Santos', 'clara@example.test', '09171234567', 'QR-CLARA', 'fog_member', '2026-12-26')`
    );
    const claraId = yRes.lastID;
    const memberByToken = new Map([
        ['tok-clara', { userId: 10, youthId: claraId, username: 'clara', member: { id: claraId, name: 'Clara Santos', affiliation_type: 'fog_member' } }]
    ]);
    const srv = await startTestServer(db, memberByToken);

    try {
        const g1 = await createGuestSession(db, { displayName: 'Ana', avatar: { robeColor: 'ember-orange', hairStyle: 'short', hairColor: 'espresso', skinTone: 'tone-2', accessory: 'lantern' } });
        const g2 = await createGuestSession(db, { displayName: 'Ben', avatar: { robeColor: 'sky-blue', hairStyle: 'curly', hairColor: 'warm-black', skinTone: 'tone-4', accessory: 'guitar' } });
        const cookieAna = `${GUEST_COOKIE_NAME}=${g1.rawToken}`;
        const cookieBen = `${GUEST_COOKIE_NAME}=${g2.rawToken}`;
        const cookieClara = 'fog_member_sid=tok-clara';

        // Ana sits on Burning Bush seat 3; Ben roams to (11.5, -6.2); Clara sits on seat 7
        const hbAna = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/presence', {
            headers: { Cookie: cookieAna },
            body: { seat: 3, heading: 0.45 }
        });
        assert.equal(hbAna.status, 200);
        assert.ok(String(hbAna.headers['cache-control'] || '').includes('no-store'));

        const hbBen = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/presence', {
            headers: { Cookie: cookieBen },
            body: { seat: null, x: 11.5, z: -6.2, heading: 1.25, state: 'walking' }
        });
        assert.equal(hbBen.status, 200);

        const hbClara = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/presence', {
            headers: { Cookie: cookieClara },
            body: { seatIndex: 7 }
        });
        assert.equal(hbClara.status, 200);

        // Reject free-text fields in presence heartbeat with 400
        const badFreeText = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/presence', {
            headers: { Cookie: cookieAna },
            body: { seat: 3, message: 'hello world' }
        });
        assert.equal(badFreeText.status, 400);

        // Guest Ana polls GET /api/koinonia/public/presence -> sees BOTH Guest Ben & Member Clara with exact coords/seat and ZERO PII
        const anaPoll = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/public/presence', {
            headers: { Cookie: cookieAna }
        });
        assert.equal(anaPoll.status, 200);
        assert.ok(String(anaPoll.headers['cache-control'] || '').includes('no-store'));
        assert.equal(anaPoll.json.onlineCount, 3);
        const rawJson = JSON.stringify(anaPoll.json);
        assert.ok(!rawJson.includes('clara@example.test'), 'Must never expose email');
        assert.ok(!rawJson.includes('Santos'), 'Must never expose surname');
        assert.ok(!rawJson.includes('09171234567'), 'Must never expose mobile');
        assert.ok(!rawJson.includes('youth_id'), 'Must never expose raw youth_id');
        assert.ok(!rawJson.includes('"youthId"'), 'Public presence must not expose raw youthId');

        const benPeer = anaPoll.json.peers.find((p) => p.displayName === 'Ben');
        const claraPeer = anaPoll.json.peers.find((p) => p.displayName === 'Clara');
        assert.ok(benPeer, 'Guest Ana must see Guest Ben in peers');
        assert.equal(benPeer.seat, null);
        assert.equal(benPeer.x, 11.5);
        assert.equal(benPeer.z, -6.2);
        assert.equal(benPeer.avatar.robeColor, 'sky-blue');
        assert.ok(claraPeer, 'Guest Ana must see Member Clara in peers');
        assert.equal(claraPeer.seat, 7);
        assert.equal(claraPeer.badgeKind, 'member');
        assert.notEqual(benPeer.actorKey, claraPeer.actorKey);

        // Member Clara polls GET /api/koinonia/presence -> sees BOTH Guests Ana & Ben!
        const claraPoll = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/presence', {
            headers: { Cookie: cookieClara }
        });
        assert.equal(claraPoll.status, 200);
        assert.equal(claraPoll.json.totalOnline, 3);
        assert.ok(claraPoll.json.visitors.some((v) => v.displayName === 'Ana' && v.badgeKind === 'guest' && v.seat === 3));
        assert.ok(claraPoll.json.visitors.some((v) => v.displayName === 'Ben' && v.badgeKind === 'guest' && v.x === 11.5));

        // Toggle Clara to Matthew 6 incognito_mode = 1 -> hides ONLY Clara while Ana & Ben stay visible!
        await runSql(
            db,
            `INSERT INTO koinonia_preferences (youth_id, incognito_mode, updated_at) VALUES (?, 1, '2026-12-26')`,
            [claraId]
        );
        const afterIncog = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/public/presence', {
            headers: { Cookie: cookieAna }
        });
        assert.equal(afterIncog.status, 200);
        assert.equal(afterIncog.json.onlineCount, 2);
        assert.ok(!afterIncog.json.visitors.some((v) => v.displayName === 'Clara'), 'Incognito member must be hidden');
        assert.ok(afterIncog.json.peers.some((p) => p.displayName === 'Ben'), 'Guest Ben must remain visible');

        // Verify client presence keying in ember-haven-3d.js & koinonia-world-map.js never filters out null-youthId guests
        const ehSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
        assert.ok(ehSrc.includes('const PRESENCE_POLL_MS = 4000;'), 'Presence must poll every 4 seconds');
        assert.ok(ehSrc.includes('getPeerPresenceKey(peer)'), 'Peers must be keyed by actorKey || id || youth_id');
        assert.ok(!ehSrc.includes('Number(v.youthId) > 0 && Number(v.youthId) !== myYouthId'), 'Must not filter out null-youthId guest peers');
        const wmSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-world-map.js'), 'utf8');
        assert.ok(wmSrc.includes('actorKey: peerKey'), 'Outer crowd must key by actorKey');
    } finally {
        await srv.close();
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// ============================================================================
// 2. CRITICAL FIX #2 — BUILDERS BAY REAL 3D LAUNCH & LIVE SQUAD AUTO-START SSE
// ============================================================================
test('v191 — 2. Builders Bay v188 stub removed, SSE mission_started auto-launch, and real 3D VM mount', async () => {
    // 2A. Confirm v188 stub is completely gone
    const ehSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    assert.ok(!ehSrc.includes('Complete Harbor Teamwork Run'), 'Old v188 stub button must be removed');
    assert.ok(!ehSrc.includes('renderPublicBuildersCoopModal'), 'Old v188 stub modal renderer must be removed');

    // 2B. Server SSE mission_started + active status broadcast on Host Start
    const { db, tmpDir } = await createBaseTestDb();
    const srv = await startTestServer(db);
    try {
        const gHost = await createGuestSession(db, { displayName: 'HostA' });
        const gPeer = await createGuestSession(db, { displayName: 'PeerB' });
        const hostCookie = `${GUEST_COOKIE_NAME}=${gHost.rawToken}`;
        const peerCookie = `${GUEST_COOKIE_NAME}=${gPeer.rawToken}`;

        const createRes = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/builders/rooms', {
            headers: { Cookie: hostCookie },
            body: { missionSlug: 'bridge-crossing' }
        });
        assert.equal(createRes.status, 201);
        const code = createRes.json.code;

        const joinRes = await httpJson(srv.baseUrl, 'POST', `/api/koinonia/public/builders/rooms/${code}/join`, {
            headers: { Cookie: peerCookie },
            body: {}
        });
        assert.equal(joinRes.status, 200);
        assert.equal(joinRes.json.room.playerCount, 2);

        // Open SSE stream for PeerB and assert mission_started arrives when Host starts!
        const sseEvents = [];
        const sseUrl = new URL(`/api/koinonia/public/builders/rooms/${code}/stream`, srv.baseUrl);
        const sseReady = new Promise((resolve, reject) => {
            const req = http.request({
                method: 'GET',
                hostname: sseUrl.hostname,
                port: sseUrl.port,
                path: sseUrl.pathname,
                headers: { Cookie: peerCookie, Accept: 'text/event-stream' }
            }, (res) => {
                res.setEncoding('utf8');
                let buf = '';
                res.on('data', (chunk) => {
                    buf += chunk;
                    if (buf.includes('event: mission_started')) {
                        sseEvents.push(buf);
                        req.destroy();
                        resolve(buf);
                    }
                });
                // Resolve connection established slightly after headers arrive
                setTimeout(() => {
                    httpJson(srv.baseUrl, 'POST', `/api/koinonia/public/builders/rooms/${code}/action`, {
                        headers: { Cookie: hostCookie },
                        body: { type: 'start', missionSlug: 'lantern-relay' }
                    }).then((startRes) => {
                        assert.equal(startRes.status, 200);
                        assert.equal(startRes.json.room.status, 'active');
                        assert.equal(startRes.json.room.missionSlug, 'lantern-relay');
                    }).catch(reject);
                }, 80);
            });
            req.on('error', (err) => {
                if (sseEvents.length > 0) return;
                reject(err);
            });
            req.end();
        });

        const sseText = await sseReady;
        assert.ok(sseText.includes('event: mission_started'), 'Teammate SSE stream must receive mission_started');
        assert.ok(sseText.includes('"missionSlug":"lantern-relay"'), 'mission_started payload must carry chosen missionSlug');
    } finally {
        await srv.close();
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }

    // 2C. Headless Node VM runtime verification of KoinoniaBuildersBay.open() & 3D launch
    const vmEnv = loadEsModuleInVm('public/js/koinonia-builders-bay.js');
    const api = vmEnv.window.KoinoniaBuildersBay;
    assert.ok(api && typeof api.open === 'function', 'window.KoinoniaBuildersBay must be exposed');

    api.open({ actorMode: 'guest', missionSlug: 'bridge-crossing' });
    const overlay = vmEnv.document.getElementById('koinoniaBuildersBayOverlay');
    assert.ok(overlay && overlay.parentNode === vmEnv.document.body, '#koinoniaBuildersBayOverlay must mount directly under document.body');
    assert.equal(overlay.style.display, 'flex');
    assert.ok(Number(overlay.style.zIndex) >= 13375);

    // Solo + Bot 3D harbor launch + tick + dispose
    const soloEngine = api.createBuildersBayEngine({ THREE: vmEnv.mockThree, missionSlug: 'bridge-crossing', mode: 'solo_bot' });
    const fakeHost = vmEnv.document.createElement('div');
    assert.equal(soloEngine.initScene(fakeHost), true);
    soloEngine.step(0.016);
    soloEngine.step(0.016);
    soloEngine.dispose();

    // Live 2P Co-Op 3D harbor launch + remote peer pose + dispose
    const coopEngine = api.createBuildersBayEngine({ THREE: vmEnv.mockThree, missionSlug: 'supply-rescue', mode: 'coop' });
    assert.equal(coopEngine.initScene(fakeHost), true);
    coopEngine.applyRemotePose({ actorKey: 'peer_1', displayName: 'PeerB', x: 2.1, y: 0.62, z: -3.4, rotY: 0.5 });
    coopEngine.step(0.016);
    assert.equal(coopEngine.state.peers.size, 1);
    coopEngine.dispose();
    api.close();
});

// ============================================================================
// 3. PHASE 4A — SPORTS FEST EXPANSION (26 TABLES, MERGE, API & 3D NODE VM)
// ============================================================================
test('v191 — 3. Sports Fest Stadium: 26 tables, Guest->Member merge, API anti-spoof + Top-15, and 3D Node VM for all 3 new sports', async () => {
    const { db, tmpDir } = await createBaseTestDb();
    const yMember = await runSql(
        db,
        `INSERT INTO youth (name, email, qr_code, affiliation_type, created_at)
         VALUES ('Marco Reyes', 'marco@example.test', 'QR-MARCO', 'exploring', '2026-12-26')`
    );
    const yIncog = await runSql(
        db,
        `INSERT INTO youth (name, email, qr_code, affiliation_type, created_at)
         VALUES ('Hidden Sam', 'hidden@example.test', 'QR-HID', 'fog_member', '2026-12-26')`
    );
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, incognito_mode, updated_at) VALUES (?, 1, '2026-12-26')`, [yIncog.lastID]);

    const memberByToken = new Map([
        ['tok-marco', { userId: 20, youthId: yMember.lastID, username: 'marco', member: { id: yMember.lastID, name: 'Marco Reyes', affiliation_type: 'exploring' } }],
        ['tok-hidden', { userId: 21, youthId: yIncog.lastID, username: 'hidden', member: { id: yIncog.lastID, name: 'Hidden Sam', affiliation_type: 'fog_member' } }]
    ]);
    const srv = await startTestServer(db, memberByToken);

    try {
        // 3A. Verify exact 26 koinonia_* tables under PRAGMA foreign_keys = ON
        const fkRow = await getSql(db, 'PRAGMA foreign_keys');
        assert.equal(Number(fkRow.foreign_keys), 1);
        const tables = (await allSql(db, `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC`)).map((r) => r.name);
        assert.equal(tables.length, 31, `Expected 28 koinonia_* tables, found ${tables.length}: ${tables.join(', ')}`);
        assert.ok(tables.includes('koinonia_sports_fest_scores'));

        const g = await createGuestSession(db, { displayName: 'Kiko' });
        const guestCookie = `${GUEST_COOKIE_NAME}=${g.rawToken}`;
        const incogCookie = 'fog_member_sid=tok-hidden';

        // 3B. Overview returns all Sports Fest games (v191 4 + v221 Coastal Pickleball + v224 Beach Tennis = 6)
        const ovRes = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/public/sports/overview', { headers: { Cookie: guestCookie } });
        assert.equal(ovRes.status, 200);
        assert.ok(String(ovRes.headers['cache-control'] || '').includes('no-store'));
        assert.equal(ovRes.json.sports.length, 7);

        // 3C. Anti-spoof bounds rejection (400) across all 3 new sports
        assert.equal((await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/sports/score', {
            headers: { Cookie: guestCookie },
            body: { sportSlug: 'penalty-kick', score: 999 }
        })).status, 400);
        assert.equal((await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/sports/score', {
            headers: { Cookie: guestCookie },
            body: { sportSlug: 'volley-rally', score: -5 }
        })).status, 400);
        assert.equal((await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/sports/score', {
            headers: { Cookie: guestCookie },
            body: { sportSlug: 'sprint-relay', score: 180, elapsedMs: 4200 }
        })).status, 400);

        // 3D. Valid submissions for penalty-kick, volley-rally, sprint-relay + Shared Community Goal +10 each
        const pkRes = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/sports/score', {
            headers: { Cookie: guestCookie },
            body: { sportSlug: 'penalty-kick', score: 145 }
        });
        assert.equal(pkRes.status, 200);
        assert.equal(pkRes.json.medal, 'gold');
        assert.equal(pkRes.json.lanternsAdded, 10);
        assert.ok(pkRes.json.communityGoal.currentPoints >= 10);

        const vrRes = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/sports/score', {
            headers: { Cookie: guestCookie },
            body: { sportSlug: 'volley-rally', score: 115 }
        });
        assert.equal(vrRes.status, 200);
        assert.equal(vrRes.json.medal, 'silver');

        const srRes = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/sports/score', {
            headers: { Cookie: guestCookie },
            body: { sportSlug: 'sprint-relay', score: 190, elapsedMs: 22400 }
        });
        assert.equal(srRes.status, 200);
        assert.equal(srRes.json.medal, 'gold');
        assert.equal(srRes.json.bestMs, 22400);

        // Incognito member submits penalty-kick score -> must NOT appear on public Top-15 leaderboard
        const incogSubmit = await httpJson(srv.baseUrl, 'POST', '/api/koinonia/public/sports/score', {
            headers: { Cookie: incogCookie },
            body: { sportSlug: 'penalty-kick', score: 195 }
        });
        assert.equal(incogSubmit.status, 200);

        const lbRes = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/public/sports/leaderboard?sport=penalty-kick');
        assert.equal(lbRes.status, 200);
        assert.ok(String(lbRes.headers['cache-control'] || '').includes('no-store'));
        const lbText = JSON.stringify(lbRes.json);
        assert.ok(!lbText.includes('hidden@example.test') && !lbText.includes('Hidden'), 'Incognito member must be excluded from Sports Fest leaderboard');
        assert.ok(lbRes.json.entries.some((e) => e.displayName === 'Kiko' && e.bestScore === 145));

        // 3E. Atomic Guest -> Member merge migrates koinonia_sports_fest_scores with ZERO point_transactions LP inflation
        const mergeRes = await mergeGuestIntoMember(db, {
            rawGuestToken: g.rawToken,
            youthId: yMember.lastID
        });
        assert.equal(mergeRes.merged, true);
        assert.equal(mergeRes.sportsFestScoresMigrated, 3);
        const migratedRows = await allSql(
            db,
            `SELECT sport_slug, best_score, best_ms, medal FROM koinonia_sports_fest_scores WHERE youth_id = ? ORDER BY sport_slug ASC`,
            [yMember.lastID]
        );
        assert.equal(migratedRows.length, 3);
        assert.equal(migratedRows.find((r) => r.sport_slug === 'sprint-relay').best_ms, 22400);
        const lpRows = await allSql(db, `SELECT * FROM point_transactions WHERE youth_id = ?`, [yMember.lastID]);
        assert.equal(lpRows.length, 0, 'Merging guest Sports Fest scores must cause ZERO point_transactions LP inflation');
    } finally {
        await srv.close();
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }

    // 3F. Real Node VM runtime verification of KoinoniaSportsFest for ALL 3 new 3D sports
    const vmEnv = loadEsModuleInVm('public/js/koinonia-sports-fest.js');
    const sfApi = vmEnv.window.KoinoniaSportsFest;
    assert.ok(sfApi && typeof sfApi.open === 'function', 'window.KoinoniaSportsFest must be exposed');

    for (const slug of ['penalty-kick', 'volley-rally', 'sprint-relay']) {
        sfApi.open({ sportSlug: slug, actorMode: 'guest', THREE: vmEnv.mockThree });
        const overlay = vmEnv.document.getElementById('koinoniaSportsFestOverlay');
        assert.ok(overlay && overlay.parentNode === vmEnv.document.body, `${slug}: overlay must mount under document.body`);
        assert.ok(Number(overlay.style.zIndex) >= 13380);
        assert.ok(!overlay.innerHTML.includes('undefined'), `${slug}: HUD must contain zero "undefined"`);

        const eng = sfApi.createSportsFestEngine({ THREE: vmEnv.mockThree, sportSlug: slug });
        const host = vmEnv.document.createElement('div');
        assert.equal(eng.initScene(host), true, `${slug}: 3D stadium scene must mount cleanly`);
        for (let i = 0; i < 15; i += 1) {
            if (slug === 'penalty-kick' && i === 3) eng.launchPenaltyKick(2.1, 0.85);
            if (slug === 'sprint-relay' && i === 4) { eng.shiftSprintLane(1); eng.queueAction(); }
            if (slug === 'volley-rally' && i === 5) eng.queueAction();
            eng.step(0.016);
        }
        const snap = eng.getSnapshot();
        assert.equal(snap.sportSlug, slug);
        assert.ok(!String(snap.statusPrompt).includes('undefined'));
        eng.dispose();
        sfApi.close();
    }
});

// ============================================================================
// 4. PHASE 4B — TORCHBEARERS LIVE STAGE & REAL-LIFE VIP PASS BRIDGE
// ============================================================================
test('v191 — 4. Torchbearers Live Stage safe event feed, zero PII, 1-tap RSVP, and /play/join event param bridge', async () => {
    const { db, tmpDir } = await createBaseTestDb();
    const yMem = await runSql(
        db,
        `INSERT INTO youth (name, email, qr_code, affiliation_type, created_at)
         VALUES ('Joy Lim', 'joy@example.test', 'QR-JOY-191', 'exploring', '2026-12-26')`
    );
    const memberByToken = new Map([
        ['tok-joy', { userId: 30, youthId: yMem.lastID, username: 'joy', member: { id: yMem.lastID, name: 'Joy Lim', affiliation_type: 'exploring' } }]
    ]);
    const srv = await startTestServer(db, memberByToken);

    try {
        // 4A. Fallback invitation card when no future event is seeded
        const emptyRes = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/public/live-stage');
        assert.equal(emptyRes.status, 200);
        assert.ok(String(emptyRes.headers['cache-control'] || '').includes('no-store'));
        assert.equal(emptyRes.json.hasUpcomingEvents, false);
        assert.ok(emptyRes.json.featuredEvent.title.includes('Torchbearers Gathering'));

        // 4B. Seed upcoming public event with internal notes (must NEVER leak internal notes or PII!)
        const evInsert = await runSql(
            db,
            `INSERT INTO events (name, event_date, time_start, venue, prereg_title, prereg_subtitle, roles_restricted_notes)
             VALUES ('Torchbearers Coastal Night', '2099-05-15', '17:00', 'Cebu Youth Hall', 'Torchbearers Coastal Night', 'Live worship, games & fellowship!', 'INTERNAL_ONLY_SECRET_NOTE')`
        );
        const eventId = evInsert.lastID;

        const stageRes = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/public/live-stage');
        assert.equal(stageRes.status, 200);
        assert.equal(stageRes.json.hasUpcomingEvents, true);
        assert.equal(stageRes.json.featuredEvent.id, eventId);
        assert.ok(stageRes.json.featuredEvent.countdownSeconds > 0);
        const stageRaw = JSON.stringify(stageRes.json);
        assert.ok(!stageRaw.includes('INTERNAL_ONLY_SECRET_NOTE'), 'Must never leak internal event notes');
        assert.ok(!stageRaw.includes('joy@example.test'), 'Must never leak member PII');

        // 4C. Signed-in Explorer 1-tap RSVP flips isPreRegistered to true
        const rsvpRes = await httpJson(srv.baseUrl, 'POST', `/api/koinonia/public/live-stage/${eventId}/preregister`, {
            headers: { Cookie: 'fog_member_sid=tok-joy' },
            body: {}
        });
        assert.equal(rsvpRes.status, 200);
        assert.equal(rsvpRes.json.isPreRegistered, true);

        const signedInStage = await httpJson(srv.baseUrl, 'GET', '/api/koinonia/public/live-stage', {
            headers: { Cookie: 'fog_member_sid=tok-joy' }
        });
        assert.equal(signedInStage.json.featuredEvent.isPreRegistered, true);

        // 4D. Guest VIP Pass routes cleanly to /play/join?return=/play&event=... and /play/join preserves event param
        const ehSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
        assert.ok(ehSrc.includes('/play/join?return=/play&event='), 'Guest Live Stage CTA must route to /play/join with event param');
        const joinSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-public-join.js'), 'utf8');
        assert.ok(joinSrc.includes("sp.get('event')"), '/play/join must read & preserve event query param');
        assert.ok(joinSrc.includes('Complete Event RSVP &amp; View Check-In QR'), '/play/join must show 1-tap RSVP button after sign-in');
    } finally {
        await srv.close();
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// ============================================================================
// 5. PARITY: fog-portal-v255 SW PRECACHE & /faq/ v191 SYNC
// ============================================================================
test('v191 — 5. Service Worker fog-portal-v255 precache parity & /faq/ v191 visible sync', () => {
    const sw = fs.readFileSync(path.join(repoRoot, 'public', 'sw.js'), 'utf8');
    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v255'"));
    assert.ok(sw.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v255'"));
    assert.ok(sw.includes("'/js/koinonia-sports-fest.js?v=255'"));
    assert.ok(sw.includes('staleWhileRevalidateStatic'));
    assert.ok(sw.includes('/api/koinonia/public/'));
    assert.ok(sw.includes('/api/koinonia/campfires/'));
    assert.ok(sw.includes('/play/join'));

    const indexHtml = fs.readFileSync(path.join(repoRoot, 'public', 'index.html'), 'utf8');
    const playHtml = fs.readFileSync(path.join(repoRoot, 'public', 'play.html'), 'utf8');
    assert.ok(indexHtml.includes('fog_sw_reloaded_v199'));
    assert.ok(indexHtml.includes('/js/koinonia-sports-fest.js?v=255'));
    assert.ok(playHtml.includes('/js/koinonia-sports-fest.js?v=255'));

    assert.equal(FAQ_ASSET_VERSION, '255');
    const faqHtml = fs.readFileSync(path.join(repoRoot, 'public', 'faq', 'index.html'), 'utf8');
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must match lib/help-faq.js');
    assert.ok(faqHtml.includes('v192'), 'FAQ HTML must visibly display v191');
    assert.ok(faqHtml.includes('Futsal Penalty Kick') && faqHtml.includes('Beach Volley Rally') && faqHtml.includes('Sprint Relay Dash'));
    assert.ok(faqHtml.includes('Torchbearers Live Stage'));
});
