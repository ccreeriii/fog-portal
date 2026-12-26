'use strict';

/**
 * FOG Portal v193 — Koinonia Polish, Interactive 3D Peer Actions/Greetings & Multi-Chapter Campaigns
 * test/v193-coop-camera-guides-peers-live-stage-and-campaigns.test.js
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
const { createEmberHavenCoopManager } = require(path.join(repoRoot, 'lib', 'ember-haven-coop'));
const { mergeGuestIntoMember, getGuestCookieToken } = require(path.join(repoRoot, 'lib', 'koinonia-guest'));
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

async function createIsolatedKoinoniaServer(t) {
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v193-'));
    const dbPath = path.join(tmpDir, 'v193.sqlite');
    const db = new sqlite3.Database(dbPath);

    await runSql(db, 'PRAGMA foreign_keys = ON');
    await runSql(db, 'PRAGMA journal_mode = WAL');
    await runSql(db, `CREATE TABLE IF NOT EXISTS youth (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        affiliation_type TEXT DEFAULT 'member',
        qr_code TEXT
    )`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        event_date TEXT NOT NULL,
        time_start TEXT,
        venue TEXT,
        description TEXT
    )`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS point_transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        youth_id INTEGER NOT NULL,
        points INTEGER NOT NULL,
        reason TEXT
    )`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS personal_inbox (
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

    // Seed verified FOG member + future Torchbearers event
    await runSql(db, `INSERT INTO youth (id, name, affiliation_type, qr_code) VALUES (101, 'Daniel Cruz', 'member', 'QR101')`);
    await runSql(db, `INSERT INTO events (name, event_date, time_start, venue, description) VALUES ('Saturday Torchbearers Gathering', '2099-06-15', '3:00 PM', 'FOG Center Cebu', 'Music, games & friendships')`);

    const app = express();
    app.use(express.json());
    const coopManager = createEmberHavenCoopManager();

    const loadOptionalAuthorizationContext = async (req) => {
        const memberId = req.headers['x-test-member-id'] ? Number(req.headers['x-test-member-id']) : null;
        if (!memberId) return null;
        const row = await getSql(db, `SELECT id, name, affiliation_type FROM youth WHERE id = ?`, [memberId]);
        if (!row) return null;
        return {
            userId: row.id,
            youthId: row.id,
            username: `member_${row.id}`,
            member: row
        };
    };

    const requireAuth = async (req, res, next) => {
        const auth = await loadOptionalAuthorizationContext(req);
        if (!auth) return res.status(401).json({ ok: false, error: 'Auth required' });
        req.auth = auth;
        return next();
    };

    mountKoinoniaPublicRoutes(app, {
        db,
        requireAuth,
        loadOptionalAuthorizationContext,
        coopManager
    });

    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    t.after(async () => {
        coopManager.destroy();
        await new Promise((resolve) => server.close(resolve));
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    });

    return { db, app, coopManager, port, baseUrl: `http://127.0.0.1:${port}` };
}

function httpJson(port, reqPath, { method = 'GET', headers = {}, body = null } = {}) {
    return new Promise((resolve, reject) => {
        const payload = body !== null ? JSON.stringify(body) : null;
        const reqHeaders = { Accept: 'application/json', ...headers };
        if (payload !== null) {
            reqHeaders['Content-Type'] = 'application/json';
            reqHeaders['Content-Length'] = Buffer.byteLength(payload);
        }
        const req = http.request({ hostname: '127.0.0.1', port, path: reqPath, method, headers: reqHeaders }, (res) => {
            let raw = '';
            res.setEncoding('utf8');
            res.on('data', (chunk) => { raw += chunk; });
            res.on('end', () => {
                let json = null;
                try { json = JSON.parse(raw); } catch (_err) {}
                const setCookie = res.headers['set-cookie'];
                const cookieStr = Array.isArray(setCookie)
                    ? setCookie.map((c) => c.split(';')[0]).join('; ')
                    : (typeof setCookie === 'string' ? setCookie.split(';')[0] : '');
                resolve({ status: res.statusCode, headers: res.headers, cookie: cookieStr, text: raw, json });
            });
        });
        req.on('error', reject);
        if (payload !== null) req.write(payload);
        req.end();
    });
}

function stripEsm(source) {
    return source
        .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
        .replace(/^\s*export\s+default\s+/gm, 'const __default_export__ = ')
        .replace(/^\s*export\s+(?=(const|let|var|function|class|async\s+function)\b)/gm, '')
        .replace(/^\s*export\s*\{[\s\S]*?\};?\s*$/gm, '');
}

function createMockThree() {
    class Vector3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        clone() { return new Vector3(this.x, this.y, this.z); }
        lerp(v, a) {
            this.x += (v.x - this.x) * a;
            this.y += (v.y - this.y) * a;
            this.z += (v.z - this.z) * a;
            return this;
        }
    }
    class Euler {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    }
    class Color {
        constructor(v = 0xffffff) { this.hex = v; }
        setHex(v) { this.hex = v; return this; }
        copy(c) { this.hex = c.hex; return this; }
        lerp() { return this; }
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
            this._lastLookAt = null;
        }
        add(...objs) { for (const o of objs) { if (o) this.children.push(o); } return this; }
        remove(o) { this.children = this.children.filter((c) => c !== o); }
        updateMatrix() {}
        lookAt(x, y, z) { this._lastLookAt = { x, y, z }; }
        traverse(fn) {
            fn(this);
            for (const c of this.children) {
                if (c && typeof c.traverse === 'function') c.traverse(fn);
            }
        }
    }
    class Scene extends Object3D { constructor() { super(); this.background = null; this.fog = null; } }
    class Group extends Object3D {}
    class Disposable {
        constructor() { this.disposed = false; }
        dispose() { this.disposed = true; }
    }
    class Geometry extends Disposable {
        constructor(...args) {
            super();
            this.args = args;
            this.attributes = {
                position: {
                    count: 9,
                    needsUpdate: false,
                    getX: (i) => ((i % 3) - 1) * 10,
                    getY: (i) => (Math.floor(i / 3) - 1) * 10,
                    setZ: () => {}
                }
            };
        }
        setAttribute() {}
        computeVertexNormals() {}
    }
    class Material extends Disposable {
        constructor(opts = {}) {
            super();
            Object.assign(this, opts);
            this.color = new Color(opts.color || 0xffffff);
        }
    }
    class Mesh extends Object3D {
        constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; }
    }
    class InstancedMesh extends Mesh {
        constructor(g, m, count) { super(g, m); this.count = count; this.instanceMatrix = { needsUpdate: false }; }
        setMatrixAt() {}
        setColorAt() {}
    }
    class PerspectiveCamera extends Object3D {
        constructor(fov = 55, aspect = 1.33, near = 0.1, far = 200) {
            super();
            this.fov = fov;
            this.aspect = aspect;
            this.near = near;
            this.far = far;
            this.projectionUpdated = 0;
        }
        updateProjectionMatrix() { this.projectionUpdated += 1; }
    }
    const rendererStats = { created: 0, disposed: 0, forceContextLost: 0 };
    class WebGLRenderer {
        constructor(opts = {}) {
            this.opts = opts;
            this.domElement = { tagName: 'CANVAS', style: {}, width: 390, height: 844, addEventListener() {}, removeEventListener() {} };
            this.shadowMap = { enabled: false, type: 0 };
            rendererStats.created += 1;
        }
        setPixelRatio(r) { this.pixelRatio = r; }
        setSize(w, h) { this.width = w; this.height = h; }
        render() {}
        dispose() { rendererStats.disposed += 1; }
        forceContextLoss() { rendererStats.forceContextLost += 1; }
    }
    return {
        rendererStats,
        THREE: {
            Vector3, Euler, Color, Object3D, Scene, Group, Mesh, InstancedMesh, PerspectiveCamera, WebGLRenderer,
            FogExp2: class { constructor(c, d) { this.color = c; this.density = d; } },
            HemisphereLight: class extends Object3D {},
            DirectionalLight: class extends Object3D {},
            AmbientLight: class extends Object3D {},
            PointLight: class extends Object3D {},
            BoxGeometry: Geometry,
            SphereGeometry: Geometry,
            CylinderGeometry: Geometry,
            ConeGeometry: Geometry,
            PlaneGeometry: Geometry,
            TorusGeometry: Geometry,
            RingGeometry: Geometry,
            OctahedronGeometry: Geometry,
            CircleGeometry: Geometry,
            BufferGeometry: Geometry,
            BufferAttribute: class {},
            MeshStandardMaterial: Material,
            MeshBasicMaterial: Material,
            SpriteMaterial: Material,
            Sprite: class extends Object3D { constructor(mat) { super(); this.material = mat; } },
            CanvasTexture: class extends Disposable { constructor(c) { super(); this.image = c; } },
            DoubleSide: 2,
            PCFSoftShadowMap: 1,
            SRGBColorSpace: 'srgb'
        }
    };
}

function createMinimalDom() {
    const byId = new Map();
    const makeEl = (tag = 'div') => {
        const attrs = new Map();
        const listeners = new Map();
        const el = {
            tagName: String(tag).toUpperCase(),
            id: '',
            className: '',
            hidden: false,
            style: {},
            clientWidth: 390,
            clientHeight: 844,
            children: [],
            parentNode: null,
            _innerHTML: '',
            _textContent: '',
            classList: {
                add() {},
                remove() {},
                toggle() {},
                contains: () => false
            },
            setAttribute(k, v) {
                attrs.set(k, String(v));
                if (k === 'id') { this.id = String(v); byId.set(this.id, this); }
            },
            getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
            hasAttribute(k) { return attrs.has(k); },
            appendChild(c) {
                if (c) {
                    c.parentNode = this;
                    this.children.push(c);
                    if (c.id) byId.set(c.id, c);
                }
                return c;
            },
            removeChild(c) {
                this.children = this.children.filter((x) => x !== c);
                if (c) {
                    if (c.id) byId.delete(c.id);
                    c.parentNode = null;
                }
            },
            addEventListener(t, fn) {
                if (!listeners.has(t)) listeners.set(t, []);
                listeners.get(t).push(fn);
            },
            removeEventListener(t, fn) {
                const arr = listeners.get(t);
                if (arr) listeners.set(t, arr.filter((x) => x !== fn));
            },
            querySelector(sel) {
                if (sel && sel.startsWith('[data-kob-')) {
                    const attrName = sel.slice(1, sel.indexOf('=') > 0 ? sel.indexOf('=') : sel.length - 1);
                    return this._findAttr(attrName);
                }
                return this.children[0] || null;
            },
            _findAttr(attrName) {
                if (attrs.has(attrName)) return this;
                for (const c of this.children) {
                    if (c && typeof c._findAttr === 'function') {
                        const hit = c._findAttr(attrName);
                        if (hit) return hit;
                    }
                }
                return null;
            },
            querySelectorAll() { return []; },
            closest() { return null; },
            get innerHTML() { return this._innerHTML; },
            set innerHTML(html) {
                this._innerHTML = String(html || '');
                // Parse minimal child data-kob-* hosts when mountOverlay runs
                if (this._innerHTML.includes('data-kob-canvas-host')) {
                    this.children = [];
                    for (const attr of ['data-kob-canvas-host', 'data-kob-hud', 'data-kob-toast', 'data-kob-modal-layer']) {
                        const sub = makeEl('div');
                        sub.setAttribute(attr, '1');
                        this.appendChild(sub);
                    }
                }
            },
            get textContent() { return this._textContent; },
            set textContent(v) { this._textContent = String(v == null ? '' : v); }
        };
        return el;
    };
    const body = makeEl('body');
    return {
        body,
        hidden: false,
        createElement: (tag) => makeEl(tag),
        getElementById: (id) => byId.get(id) || null
    };
}

// =========================================================================
// 1. STATIC ESM IMPORT / EXPORT PARITY ACROSS ALL KOINONIA MODULES
// =========================================================================
test('v193 — 1. Static ESM import/export parity (including koinonia-campaigns.js)', () => {
    const jsDir = path.join(repoRoot, 'public', 'js');
    const files = fs.readdirSync(jsDir).filter((f) => /^(koinonia-|ember-haven-).*\.js$/.test(f));
    assert.ok(files.includes('koinonia-campaigns.js'), 'koinonia-campaigns.js must exist');

    const exportMap = new Map();
    for (const f of files) {
        const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
        const exported = new Set();
        for (const m of src.matchAll(/^\s*export\s+(?:async\s+)?(?:const|let|var|function|class)\s+([A-Za-z0-9_$]+)/gm)) {
            exported.add(m[1]);
        }
        for (const m of src.matchAll(/^\s*export\s*\{([^}]+)\}/gm)) {
            for (const part of m[1].split(',')) {
                const seg = part.trim();
                if (!seg) continue;
                const alias = seg.includes(' as ') ? seg.split(/\s+as\s+/)[1].trim() : seg;
                exported.add(alias);
            }
        }
        if (/^\s*export\s+default\b/m.test(src)) exported.add('default');
        exportMap.set(f, exported);
    }

    for (const f of files) {
        const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
        for (const m of src.matchAll(/^\s*import\s+\{([^}]+)\}\s+from\s+['"]\.\/([^'"?]+)(?:\?[^'"]*)?['"]/gm)) {
            const targetFile = m[2];
            const targetExports = exportMap.get(targetFile);
            assert.ok(targetExports, `${f} imports from missing local module ${targetFile}`);
            for (const rawSym of m[1].split(',')) {
                const clean = rawSym.trim();
                if (!clean) continue;
                const origName = clean.split(/\s+as\s+/)[0].trim();
                assert.ok(
                    targetExports.has(origName),
                    `ESM mismatch: ${f} imports "${origName}" from ./${targetFile}`
                );
            }
        }
    }
});

// =========================================================================
// 2. BUILDERS BAY MID-MISSION DROP-IN JOIN & HOST CANCEL / RESET TO LOBBY
// =========================================================================
test('v193 — 2. Builders Bay mid-mission drop-in join (HTTP 200) & Host cancel_to_lobby -> waiting', async (t) => {
    const srv = await createIsolatedKoinoniaServer(t);

    const gA = await httpJson(srv.port, '/api/koinonia/public/guest', {
        method: 'POST',
        body: { displayName: 'HostOne' }
    });
    const gB = await httpJson(srv.port, '/api/koinonia/public/guest', {
        method: 'POST',
        body: { displayName: 'DropIn' }
    });
    assert.equal(gA.status, 201);
    assert.equal(gB.status, 201);

    // Host creates Builders Bay room and immediately starts mission -> status === 'active'
    const createRes = await httpJson(srv.port, '/api/koinonia/public/builders/rooms', {
        method: 'POST',
        headers: { Cookie: gA.cookie },
        body: { missionSlug: 'bridge-crossing' }
    });
    assert.equal(createRes.status, 201);
    const code = createRes.json.code;

    const startRes = await httpJson(srv.port, `/api/koinonia/public/builders/rooms/${code}/action`, {
        method: 'POST',
        headers: { Cookie: gA.cookie },
        body: { type: 'start', missionSlug: 'bridge-crossing' }
    });
    assert.equal(startRes.status, 200);
    assert.equal(startRes.json.room.status, 'active');

    // Teammate joins MID-MISSION with valid 4-letter code -> MUST SUCCEED (HTTP 200, NOT blocked!)
    const midJoinRes = await httpJson(srv.port, `/api/koinonia/public/builders/rooms/${code}/join`, {
        method: 'POST',
        headers: { Cookie: gB.cookie },
        body: {}
    });
    assert.equal(midJoinRes.status, 200, `Mid-mission join must succeed, got ${midJoinRes.status}: ${midJoinRes.text}`);
    assert.equal(midJoinRes.json.ok, true);
    assert.equal(midJoinRes.json.room.status, 'active');
    assert.equal(midJoinRes.json.room.playerCount, 2);

    // Non-host cannot trigger cancel_to_lobby
    const nonHostCancel = await httpJson(srv.port, `/api/koinonia/public/builders/rooms/${code}/action`, {
        method: 'POST',
        headers: { Cookie: gB.cookie },
        body: { type: 'cancel_to_lobby' }
    });
    assert.equal(nonHostCancel.status, 403);

    // Host triggers cancel_to_lobby -> room returns cleanly to status === 'waiting' with both teammates retained
    const hostCancel = await httpJson(srv.port, `/api/koinonia/public/builders/rooms/${code}/action`, {
        method: 'POST',
        headers: { Cookie: gA.cookie },
        body: { type: 'cancel_to_lobby' }
    });
    assert.equal(hostCancel.status, 200);
    assert.equal(hostCancel.json.room.status, 'waiting');
    assert.equal(hostCancel.json.room.playerCount, 2);

    // Host can switch missions while waiting and close_room cleanly
    const switchRes = await httpJson(srv.port, `/api/koinonia/public/builders/rooms/${code}/action`, {
        method: 'POST',
        headers: { Cookie: gA.cookie },
        body: { type: 'set_mission', missionSlug: 'lantern-relay' }
    });
    assert.equal(switchRes.status, 200);
    assert.equal(switchRes.json.room.missionSlug, 'lantern-relay');

    const closeRes = await httpJson(srv.port, `/api/koinonia/public/builders/rooms/${code}/action`, {
        method: 'POST',
        headers: { Cookie: gA.cookie },
        body: { type: 'close_room' }
    });
    assert.equal(closeRes.status, 200);
    assert.equal(closeRes.json.closed, true);
});

// =========================================================================
// 3. CALLOUTS DEFAULT CLOSED + CAMERA FRAMING + ZOOM + UNIVERSAL ❓ GUIDES
// =========================================================================
test('v193 — 3. Dark-glass closed callouts, Penalty Kick portrait framing, zoom (− / + / 🔭) & universal ❓ guides', () => {
    const bbSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-builders-bay.js'), 'utf8');
    const sfSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-sports-fest.js'), 'utf8');
    const spSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-sports.js'), 'utf8');
    const obSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-obby-core.js'), 'utf8');
    const cpSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-campaigns.js'), 'utf8');
    const cssSrc = fs.readFileSync(path.join(repoRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');

    // Callouts default closed + dark-glass popover CSS + hidden override
    assert.ok(bbSrc.includes('data-kbb-callout-tray="1" hidden'), 'Builders Bay callout tray must default hidden');
    assert.ok(cssSrc.includes('.kbb-callout-tray[hidden]') && cssSrc.includes('rgba(15, 23, 42, 0.90)'), 'Callout tray must use sleek dark-glass CSS and respect [hidden]');

    // Zoom controls (− / + / 🔭) + universal ❓ Goal & How to Play button across ALL 3D games
    for (const [name, src] of [
        ['Builders Bay', bbSrc],
        ['Sports Fest', sfSrc],
        ['Free-Throw Hoops', spSrc],
        ['ObbyCore (Summit & Campaigns)', obSrc]
    ]) {
        assert.ok(src.includes('❓') && src.includes('Goal &amp; How to Play'), `${name} must include ❓ Goal & How to Play button`);
        assert.ok(src.includes('🔭') && src.includes('−') && src.includes('+'), `${name} must include − / + / 🔭 camera zoom controls`);
        assert.ok(src.includes('Got It — Resume Game'), `${name} must include 1-tap Resume Game guide button`);
    }
    assert.ok(cpSrc.includes('guide:') && cpSrc.includes('Chapter 1') && cpSrc.includes('Chapter 4'), 'Campaigns must supply tailored chapter guides');

    // Runtime Node VM verification for Penalty Kick portrait camera + Builders Bay zoom/pause
    const { THREE } = createMockThree();
    const vmCtx = vm.createContext({
        window: { THREE, devicePixelRatio: 2, innerWidth: 390, innerHeight: 844 },
        DEFAULT_THREE: THREE,
        THREE,
        buildScenicHorizonBackdrop: () => ({ update() {}, dispose() {} }),
        sampleOceanWaveHeight: () => 0.1,
        triggerControlFeedback: () => {},
        updateJoystickVisuals: () => ({ nx: 0, ny: 0 }),
        performance: { now: () => Date.now() },
        Math, Date, Number, String, Boolean, Array, Object, Map, Set, JSON, console
    });
    vm.runInContext(`(() => {\n${stripEsm(sfSrc)}\nglobalThis.__SF__ = { createSportsFestEngine };\n})();`, vmCtx);
    vm.runInContext(`(() => {\n${stripEsm(bbSrc)}\nglobalThis.__BB__ = { createBuildersBayEngine };\n})();`, vmCtx);

    const portraitHost = { clientWidth: 390, clientHeight: 844, innerHTML: '', appendChild() {} };
    const pkEngine = vmCtx.__SF__.createSportsFestEngine({ THREE, sportSlug: 'penalty-kick' });
    assert.equal(pkEngine.initScene(portraitHost), true);
    const camPortrait = pkEngine.getCameraState();
    assert.ok(camPortrait.fov > 58 && camPortrait.fov <= 68, `Penalty Kick portrait FOV must compensate cleanly, got ${camPortrait.fov}`);
    assert.ok(camPortrait.position.y >= 5.0 && camPortrait.position.z >= 13.5, 'Penalty Kick portrait camera must pull back & up to frame pitch, ball & goal');
    assert.equal(pkEngine.setZoomScale(0.5), 0.72, 'Sports Fest zoomScale must clamp lower bound at 0.72');
    assert.equal(pkEngine.setZoomScale(3.0), 1.65, 'Sports Fest zoomScale must clamp upper bound at 1.65');
    assert.equal(pkEngine.resetCamera(), 1.0, 'resetCamera must restore zoomScale to 1.0');
    pkEngine.dispose();

    const bbEngine = vmCtx.__BB__.createBuildersBayEngine({ THREE, missionSlug: 'bridge-crossing', mode: 'solo_bot' });
    assert.equal(bbEngine.initScene(portraitHost), true);
    bbEngine.step(0.016);
    const tBeforePause = bbEngine.getSnapshot().elapsedMs;
    bbEngine.setPaused(true);
    bbEngine.step(0.05);
    assert.equal(bbEngine.getSnapshot().elapsedMs, tBeforePause, 'Pausing Builders Bay for ❓ guide must freeze timer');
    assert.equal(bbEngine.setZoomScale(0.2), 0.65);
    assert.equal(bbEngine.setZoomScale(4.0), 1.75);
    bbEngine.dispose();
});

// =========================================================================
// 4. TAP-A-FRIEND PEER ACTIONS, LIVE GREETING/CO-OP DELIVERY & INBOX BADGE
// =========================================================================
test('v193 — 4. Live Peer Greetings, Builders Bay Co-Op Invite, Free-Text 400 & Inbox Ack', async (t) => {
    const srv = await createIsolatedKoinoniaServer(t);

    const gA = await httpJson(srv.port, '/api/koinonia/public/guest', {
        method: 'POST',
        body: { displayName: 'Mika' }
    });
    const gB = await httpJson(srv.port, '/api/koinonia/public/guest', {
        method: 'POST',
        body: { displayName: 'Nico' }
    });
    const actorB = gB.json.profile.actorKey;

    // Free-text payload on /cheers MUST return HTTP 400 FREE_TEXT_FORBIDDEN
    const badCheer = await httpJson(srv.port, '/api/koinonia/public/cheers', {
        method: 'POST',
        headers: { Cookie: gA.cookie },
        body: { targetActorKey: actorB, presetCode: 'hi_there', emote: 'wave', message: 'call me 0917' }
    });
    assert.equal(badCheer.status, 400);
    assert.equal(badCheer.json.code, 'FREE_TEXT_FORBIDDEN');

    // Free-text payload on /peer-invite MUST return HTTP 400 FREE_TEXT_FORBIDDEN
    const badInvite = await httpJson(srv.port, '/api/koinonia/public/peer-invite', {
        method: 'POST',
        headers: { Cookie: gA.cookie },
        body: { targetActorKey: actorB, inviteKind: 'coop', text: 'custom text' }
    });
    assert.equal(badInvite.status, 400);
    assert.equal(badInvite.json.code, 'FREE_TEXT_FORBIDDEN');

    // Guest A sends preset greeting + Builders Bay Co-Op invite to Guest B
    const okCheer = await httpJson(srv.port, '/api/koinonia/public/cheers', {
        method: 'POST',
        headers: { Cookie: gA.cookie },
        body: { targetActorKey: actorB, presetCode: 'hi_there', emote: 'wave' }
    });
    assert.equal(okCheer.status, 200);
    assert.ok(okCheer.json.deliveredNotification && okCheer.json.deliveredNotification.kind === 'greeting');

    const okInvite = await httpJson(srv.port, '/api/koinonia/public/peer-invite', {
        method: 'POST',
        headers: { Cookie: gA.cookie },
        body: { targetActorKey: actorB, inviteKind: 'coop', missionSlug: 'bridge-crossing' }
    });
    assert.equal(okInvite.status, 200);
    assert.ok(okInvite.json.code && okInvite.json.code.length === 4);
    assert.equal(okInvite.json.invite.kind, 'coop_invite');

    // Guest B polls GET /api/koinonia/public/presence -> receives BOTH unread notifications!
    const presB = await httpJson(srv.port, '/api/koinonia/public/presence', {
        method: 'GET',
        headers: { Cookie: gB.cookie }
    });
    assert.equal(presB.status, 200);
    assert.equal(presB.json.unreadNotificationsCount, 2);
    assert.equal(presB.json.incomingNotifications.length, 2);
    for (const n of presB.json.incomingNotifications) {
        assert.ok(n.fromName.length <= 8, 'fromName must be <= 8 chars');
        assert.equal(n.fromName, 'Mika');
        assert.equal(n.read, false);
    }

    // Guest B acknowledges all notifications -> unreadNotificationsCount === 0
    const ackRes = await httpJson(srv.port, '/api/koinonia/public/inbox/ack', {
        method: 'POST',
        headers: { Cookie: gB.cookie },
        body: { all: true }
    });
    assert.equal(ackRes.status, 200);
    assert.equal(ackRes.json.unreadNotificationsCount, 0);

    // Client wiring verification for peerActorKey raycast, hide popups pref & bottom badge
    const wmSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-world-map.js'), 'utf8');
    const ehSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    assert.ok(wmSrc.includes('group.userData.peerActorKey'), 'koinonia-world-map.js must tag remote peer meshes with peerActorKey');
    assert.ok(ehSrc.includes('openPeerActionSheet') && ehSrc.includes('cur.userData.peerActorKey'), 'ember-haven-3d.js must open Peer Action Sheet on peer raycast');
    assert.ok(ehSrc.includes('koinonia_hide_greeting_popups'), 'ember-haven-3d.js must persist koinonia_hide_greeting_popups');
    assert.ok(ehSrc.includes('id="ehGreetingsBadgeBtn"'), 'ember-haven-3d.js must render #ehGreetingsBadgeBtn');
});

// =========================================================================
// 5. TORCHBEARERS LIVE STAGE CATHOLIC CHARISMATIC IDENTITY & FACEBOOK LINK
// =========================================================================
test('v193 — 5. Torchbearers Live Stage Catholic Charismatic identity & Facebook link', async (t) => {
    const srv = await createIsolatedKoinoniaServer(t);
    const lsRes = await httpJson(srv.port, '/api/koinonia/public/live-stage');
    assert.equal(lsRes.status, 200);
    assert.ok(lsRes.json.aboutTorchbearers, 'live-stage API must include aboutTorchbearers');
    assert.ok(lsRes.json.aboutTorchbearers.identity.includes('Catholic Charismatic youth community'));
    assert.ok(lsRes.json.aboutTorchbearers.identity.includes('youth ministry of Fire of God Ministries'));
    assert.equal(lsRes.json.aboutTorchbearers.facebookUrl, 'https://www.facebook.com/fireofgodministriesccc');

    const ehSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    assert.ok(ehSrc.includes('Catholic Charismatic youth community'), 'Live Stage UI must include Catholic Charismatic youth community');
    assert.ok(ehSrc.includes('youth ministry of <strong>Fire of God Ministries</strong>'), 'Live Stage UI must state youth ministry of Fire of God Ministries');
    assert.ok(
        ehSrc.includes('href="https://www.facebook.com/fireofgodministriesccc" target="_blank" rel="noopener noreferrer"'),
        'Live Stage UI must include safe external Facebook link'
    );
});

// =========================================================================
// 6. 4-CHAPTER CAMPAIGNS (27 TABLES), GUEST MERGE & NODE VM 3D RUNTIME
// =========================================================================
test('v193 — 6. 27 koinonia_* tables, sequential 4-chapter Campaigns, anti-spoof, Guest vs Member notes & atomic merge', async (t) => {
    const srv = await createIsolatedKoinoniaServer(t);

    // Exact 27 koinonia_* tables under PRAGMA foreign_keys = ON
    const tableRows = await allSql(
        srv.db,
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name`
    );
    const tables = tableRows.map((r) => r.name);
    assert.equal(tables.length, 27, `Expected 27 koinonia_* tables, found ${tables.length}: ${tables.join(', ')}`);
    assert.ok(tables.includes('koinonia_campaign_progress'));

    // Guest session
    const gRes = await httpJson(srv.port, '/api/koinonia/public/guest', {
        method: 'POST',
        body: { displayName: 'Sailor' }
    });
    assert.equal(gRes.status, 201);
    const guestCookie = gRes.cookie;

    // Guest overview: Ch. 1 unlocked, Ch. 2-4 locked, NO memberFaithNote
    const ovGuest = await httpJson(srv.port, '/api/koinonia/public/campaigns', { headers: { Cookie: guestCookie } });
    assert.equal(ovGuest.status, 200);
    assert.equal(ovGuest.json.chapters.length, 4);
    assert.equal(ovGuest.json.chapters[0].unlocked, true);
    assert.equal(ovGuest.json.chapters[1].unlocked, false);
    assert.equal(ovGuest.json.includeMemberFaithNote, false);
    assert.equal(ovGuest.json.chapters[0].memberFaithNote, undefined);

    // Verified FOG Member overview: includes memberFaithNote!
    const ovMember = await httpJson(srv.port, '/api/koinonia/public/campaigns', {
        headers: { 'X-Test-Member-Id': '101' }
    });
    assert.equal(ovMember.status, 200);
    assert.equal(ovMember.json.includeMemberFaithNote, true);
    assert.ok(typeof ovMember.json.chapters[0].memberFaithNote === 'string' && ovMember.json.chapters[0].memberFaithNote.length > 20);

    // Reject locked Ch. 2 before Ch. 1
    const lockedRes = await httpJson(srv.port, '/api/koinonia/public/campaigns/complete', {
        method: 'POST',
        headers: { Cookie: guestCookie },
        body: { chapterNum: 2, elapsedMs: 25000 }
    });
    assert.equal(lockedRes.status, 400);
    assert.equal(lockedRes.json.code, 'CHAPTER_LOCKED');

    // Anti-spoof < 8000ms rejected with 400
    const spoofRes = await httpJson(srv.port, '/api/koinonia/public/campaigns/complete', {
        method: 'POST',
        headers: { Cookie: guestCookie },
        body: { chapterNum: 1, elapsedMs: 3200 }
    });
    assert.equal(spoofRes.status, 400);
    assert.equal(spoofRes.json.code, 'IMPLAUSIBLE_TIME');

    // Free text rejected with 400 FREE_TEXT_FORBIDDEN
    const freeTextRes = await httpJson(srv.port, '/api/koinonia/public/campaigns/complete', {
        method: 'POST',
        headers: { Cookie: guestCookie },
        body: { chapterNum: 1, elapsedMs: 22000, note: 'hello free text' }
    });
    assert.equal(freeTextRes.status, 400);
    assert.equal(freeTextRes.json.code, 'FREE_TEXT_FORBIDDEN');

    // Complete Ch. 1..4 sequentially -> +15 lanterns each into Shared Community Goal Bar
    const choices = ['greet_first', 'help_home', 'focus_block', 'invite_crew'];
    for (let ch = 1; ch <= 4; ch += 1) {
        const comp = await httpJson(srv.port, '/api/koinonia/public/campaigns/complete', {
            method: 'POST',
            headers: { Cookie: guestCookie },
            body: { chapterNum: ch, elapsedMs: 30000 + ch * 1000, storyChoice: choices[ch - 1] }
        });
        assert.equal(comp.status, 200);
        assert.equal(comp.json.lanternsAdded, 15);
        assert.equal(comp.json.medal, 'gold');
        assert.equal(comp.json.unlockedNextChapter, ch < 4 ? ch + 1 : null);
        assert.equal(comp.json.memberFaithNote, undefined, 'Guest must never receive member-only faith reflection');
        assert.ok(comp.json.communityGoal && comp.json.communityGoal.currentPoints >= ch * 15);
    }

    // Atomic mergeGuestIntoMember migrates koinonia_campaign_progress with ZERO point_transactions LP inflation
    const rawGuestToken = getGuestCookieToken({ headers: { cookie: guestCookie } });
    const mergeOut = await mergeGuestIntoMember(srv.db, { rawGuestToken, youthId: 101 });
    assert.equal(mergeOut.ok, true);
    assert.equal(mergeOut.merged, true);
    assert.equal(mergeOut.campaignProgressMigrated, 4);

    const memberProg = await allSql(srv.db, `SELECT chapter_num, best_ms, medal FROM koinonia_campaign_progress WHERE youth_id = 101 ORDER BY chapter_num`);
    assert.equal(memberProg.length, 4);
    const lpRows = await allSql(srv.db, `SELECT * FROM point_transactions WHERE youth_id = 101`);
    assert.equal(lpRows.length, 0, 'Guest campaign merge must NEVER inflate point_transactions');
});

test('v193 — 7. Node VM 3D Runtime Verification for all 4 Campaign Chapters (distinct modes, 2.0s stable, ❓ guide & clean dispose)', () => {
    const obbySrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-obby-core.js'), 'utf8');
    const campSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-campaigns.js'), 'utf8');
    const doc = createMinimalDom();
    const { THREE, rendererStats } = createMockThree();

    const win = {
        THREE,
        devicePixelRatio: 2,
        innerWidth: 390,
        innerHeight: 844,
        addEventListener() {},
        removeEventListener() {},
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: () => {},
        localStorage: { getItem: () => null, setItem: () => {} }
    };
    win.window = win;

    const sandbox = {
        window: win,
        document: doc,
        THREE,
        KoinoniaMobileControls: null,
        performance: { now: () => Date.now() },
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: () => {},
        setTimeout: () => 0,
        clearTimeout: () => {},
        Math, Date, Number, String, Boolean, Array, Object, Map, Set, JSON, console
    };
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);

    vm.runInContext(`${stripEsm(obbySrc)}\nglobalThis.__OBBY__ = KoinoniaObbyEngine;`, ctx, { filename: 'koinonia-obby-core.js' });
    vm.runInContext(`${stripEsm(campSrc)}\nglobalThis.__CAMP__ = { buildCampaignChapterCourseDef, CAMPAIGN_CHAPTER_DEFS };`, ctx, { filename: 'koinonia-campaigns.js' });

    const Obby = ctx.__OBBY__;
    const { buildCampaignChapterCourseDef } = ctx.__CAMP__;

    const seenSignatures = new Set();
    for (let ch = 1; ch <= 4; ch += 1) {
        const courseDef = buildCampaignChapterCourseDef(ch);
        const obsTypes = new Set(courseDef.acts[0].obstacles.map((o) => o.type));
        const sig = `${courseDef.summitFormat}:${courseDef.acts[0].skyTop}:${obsTypes.size}`;
        seenSignatures.add(sig);

        const opened = Obby.open(courseDef, { skipBriefing: true, graphicsMode: 'standard' });
        assert.equal(opened, true, `Campaign Chapter ${ch} must open cleanly`);

        // Stand / sail stably for 2.0 seconds (125 steps * 0.016s) -> 0 falls!
        for (let s = 0; s < 125; s += 1) {
            Obby.stepSimulation(0.016);
        }
        assert.equal(Obby.runState.fallsCount, 0, `Chapter ${ch} must have 0 falls over 2.0s idle/sailing`);
        assert.ok(Obby.hudEl && !Obby.hudEl.innerHTML.includes('undefined'), `Chapter ${ch} HUD must have zero "undefined"`);

        // Verify ❓ Guide modal opens, pauses timer, and closes cleanly
        const msBeforeGuide = Obby.runState.elapsedMs;
        Obby.openGuideModal();
        assert.equal(Obby.runState.pausedByGuide, true);
        assert.ok(Obby.modalEl.innerHTML.includes('Got It — Resume Game'));
        Obby.stepSimulation(0.05);
        assert.equal(Obby.runState.elapsedMs, msBeforeGuide, `Chapter ${ch} timer must pause while ❓ Guide is open`);
        Obby.closeGuideModal();
        assert.equal(Obby.runState.pausedByGuide, false);

        Obby.dispose();
    }

    assert.equal(seenSignatures.size, 4, 'All 4 Campaign chapters must have genuinely distinct biome/layout signatures');
    assert.equal(rendererStats.created, 4);
    assert.equal(rendererStats.disposed, 4, 'All 4 WebGLRenderers must dispose cleanly');
    assert.equal(rendererStats.forceContextLost, 4, 'All 4 WebGLRenderers must call forceContextLoss()');
});

// =========================================================================
// 8. SW fog-portal-v193 PRECACHE PARITY, HTML & /faq/ v193 VISIBLE SYNC
// =========================================================================
test('v193 — 8. Service Worker fog-portal-v193 precache parity & /faq/ v193 visible sync', () => {
    const swSrc = fs.readFileSync(path.join(repoRoot, 'public', 'sw.js'), 'utf8');
    const playHtml = fs.readFileSync(path.join(repoRoot, 'public', 'play.html'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(repoRoot, 'public', 'index.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(repoRoot, 'public', 'faq', 'index.html'), 'utf8');

    assert.ok(swSrc.includes("const CACHE_NAME = 'fog-portal-v193';"));
    assert.ok(swSrc.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v193';"));
    assert.ok(swSrc.includes("'/js/koinonia-campaigns.js?v=193'"), 'sw.js must precache /js/koinonia-campaigns.js?v=193');
    assert.ok(playHtml.includes('/js/koinonia-campaigns.js?v=193'), 'play.html must load koinonia-campaigns.js?v=193');
    assert.ok(indexHtml.includes('/js/koinonia-campaigns.js?v=193'), 'index.html must load koinonia-campaigns.js?v=193');
    assert.ok(indexHtml.includes('fog_sw_reloaded_v193'));

    assert.equal(FAQ_ASSET_VERSION, '193');
    assert.ok(faqHtml.includes('Synced · v193 / Current Portal Features'));
    assert.ok(faqHtml.includes('Harbor Crew Chronicles'));
    const freshHtml = renderFaqPageHtml({ authenticated: false, permissions: [] });
    assert.equal(faqHtml, freshHtml, 'public/faq/index.html must stay 100% synced with lib/help-faq.js');
});
