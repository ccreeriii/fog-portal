'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { Duplex } = require('node:stream');
const test = require('node:test');
const vm = require('node:vm');

const express = require('express');
const sqlite3 = require('sqlite3');
const KoinoniaAvatar = require('../public/js/koinonia-avatar.js');

const repositoryRoot = path.resolve(__dirname, '..');

const {
    ALPHA_YOUTH_CHAPTERS,
    ALPHA_SESSION1_GATES,
    ALPHA_SESSION1_OTHER_PRIVACY_NOTE,
    validateAlphaSession1Response,
    getChapterBySession
} = require('../lib/alpha-youth-campaign');
const { initEmberHavenSchema } = require('../lib/ember-haven-schema');
const { initKoinoniaSchema, DEFAULT_KOINONIA_PLACES } = require('../lib/koinonia-schema');
const { mountKoinoniaRoutes } = require('../routes/koinonia');
const { createIdempotencyMiddleware, initOfflineIdempotencySchema } = require('../lib/offline-idempotency');
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require('../lib/help-faq');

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
    return new Promise((resolve, reject) => {
        db.close((err) => (err ? reject(err) : resolve()));
    });
}

class MockSocket extends Duplex {
    constructor() {
        super({ highWaterMark: 4 * 1024 * 1024 });
        this.remoteAddress = '127.0.0.1';
        this.encrypted = false;
    }
    _read() {}
    _write(_chunk, _enc, cb) { cb(); }
    destroy() { return this; }
}

function dispatchRequest(app, pathname, { method = 'GET', body, headers = {} } = {}) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const socket = new MockSocket();
        const req = new http.IncomingMessage(socket);
        req._read = () => {};
        req.method = method.toUpperCase();
        req.url = pathname;
        req.originalUrl = pathname;
        req.headers = { host: 'isolated.test' };
        for (const [k, v] of Object.entries(headers)) {
            req.headers[k.toLowerCase()] = v;
        }
        let payloadBuf = null;
        if (body !== undefined) {
            payloadBuf = Buffer.from(JSON.stringify(body), 'utf8');
            req.headers['content-type'] = 'application/json';
            req.headers['content-length'] = String(payloadBuf.length);
        }
        const res = new http.ServerResponse(req);
        res.assignSocket(socket);
        const chunks = [];
        const origWrite = res.write.bind(res);
        const origEnd = res.end.bind(res);

        const finish = () => {
            if (settled) return;
            settled = true;
            const text = Buffer.concat(chunks).toString('utf8');
            let json = null;
            try { json = JSON.parse(text); } catch (_e) { json = null; }
            const hdrs = {};
            const raw = typeof res.getHeaders === 'function' ? res.getHeaders() : {};
            for (const [k, v] of Object.entries(raw)) {
                hdrs[k.toLowerCase()] = v;
            }
            resolve({ status: res.statusCode, headers: hdrs, json, text });
        };

        res.write = (chunk, enc, cb) => {
            if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, enc || 'utf8'));
            origWrite(chunk, enc, cb);
            return true;
        };
        res.end = (chunk, enc, cb) => {
            if (chunk && typeof chunk !== 'function') {
                chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, enc || 'utf8'));
            }
            const r = origEnd(chunk, enc, cb);
            finish();
            return r;
        };
        res.once('finish', finish);
        res.once('error', (err) => {
            if (!settled) { settled = true; reject(err); }
        });

        app(req, res, (err) => {
            if (!settled) {
                settled = true;
                if (err) reject(err);
                else resolve({ status: 404, headers: {}, json: null, text: '' });
            }
        });

        setImmediate(() => {
            if (payloadBuf) req.push(payloadBuf);
            req.push(null);
        });
    });
}

function createMockThree() {
    const counters = {
        geoCreated: 0,
        geoDisposed: 0,
        matCreated: 0,
        matDisposed: 0,
        renderersCreated: 0,
        renderersDisposed: 0,
        contextLosses: 0,
        vec3Created: 0
    };

    class Vector3 {
        constructor(x = 0, y = 0, z = 0) {
            counters.vec3Created += 1;
            this.x = x; this.y = y; this.z = z;
        }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        setScalar(s) { this.x = s; this.y = s; this.z = s; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        lerp(v, a) {
            this.x += (v.x - this.x) * a;
            this.y += (v.y - this.y) * a;
            this.z += (v.z - this.z) * a;
            return this;
        }
        distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
    }
    class Vector2 {
        constructor(x = 0, y = 0) { this.x = x; this.y = y; }
        set(x, y) { this.x = x; this.y = y; return this; }
    }
    class Color {
        constructor(hex = 0xffffff) { this.hex = hex; this.r = 1; this.g = 1; this.b = 1; }
        setHex(h) { this.hex = h; return this; }
        copy(c) { this.hex = c.hex; this.r = c.r; this.g = c.g; this.b = c.b; return this; }
        lerp(_c, _a) { return this; }
    }
    class BufferAttribute {
        constructor(arr, itemSize) {
            this.array = arr;
            this.itemSize = itemSize;
            this.count = Math.floor(arr.length / itemSize);
            this.needsUpdate = false;
        }
        getX(i) { return this.array[i * this.itemSize] || 0; }
        getY(i) { return this.array[i * this.itemSize + 1] || 0; }
        getZ(i) { return this.array[i * this.itemSize + 2] || 0; }
        setX(i, v) { this.array[i * this.itemSize] = v; }
        setZ(i, v) { this.array[i * this.itemSize + 2] = v; }
        setXYZ(i, x, y, z) {
            this.array[i * 3] = x;
            this.array[i * 3 + 1] = y;
            this.array[i * 3 + 2] = z;
        }
    }
    class Geometry {
        constructor() {
            counters.geoCreated += 1;
            this.attributes = { position: new BufferAttribute(new Float32Array(24), 3) };
        }
        setAttribute(name, attr) { this.attributes[name] = attr; }
        computeVertexNormals() {}
        scale() { return this; }
        dispose() { counters.geoDisposed += 1; }
    }
    class Material {
        constructor(opts = {}) {
            counters.matCreated += 1;
            Object.assign(this, opts);
            this.color = new Color(opts.color !== undefined ? opts.color : 0xffffff);
            this.emissive = new Color(opts.emissive !== undefined ? opts.emissive : 0x000000);
        }
        dispose() { counters.matDisposed += 1; }
    }
    class Object3D {
        constructor() {
            this.children = [];
            this.parent = null;
            this.position = new Vector3();
            this.rotation = new Vector3();
            this.scale = new Vector3(1, 1, 1);
            this.userData = {};
            this.visible = true;
            this.matrix = {};
            this.name = '';
        }
        add(...objs) {
            for (const o of objs) {
                if (!o) continue;
                o.parent = this;
                this.children.push(o);
            }
            return this;
        }
        remove(o) {
            const idx = this.children.indexOf(o);
            if (idx >= 0) this.children.splice(idx, 1);
            if (o && o.parent === this) o.parent = null;
            return this;
        }
        traverse(fn) {
            fn(this);
            for (const c of this.children) {
                if (c && typeof c.traverse === 'function') c.traverse(fn);
            }
        }
        lookAt() {}
        updateMatrix() {}
    }
    class Mesh extends Object3D {
        constructor(geo, mat) { super(); this.geometry = geo; this.material = mat; }
    }
    class InstancedMesh extends Mesh {
        constructor(geo, mat, count) {
            super(geo, mat);
            this.count = count;
            this.isInstancedMesh = true;
            this.instanceMatrix = { needsUpdate: false };
            this.instanceColor = { needsUpdate: false };
            this._matrices = new Array(count);
        }
        setMatrixAt(i, m) { this._matrices[i] = m; }
        setColorAt() {}
    }
    class Points extends Mesh {}
    class Sprite extends Mesh {}
    class Group extends Object3D {}
    class Scene extends Object3D {}
    class Light extends Object3D {
        constructor(color, intensity) {
            super();
            this.color = new Color(color);
            this.intensity = intensity;
            this.shadow = { mapSize: { width: 512, height: 512 }, camera: {} };
        }
    }
    class PerspectiveCamera extends Object3D {
        constructor(fov, aspect, near, far) {
            super();
            this.fov = fov; this.aspect = aspect; this.near = near; this.far = far;
        }
        updateProjectionMatrix() {}
    }
    class WebGLRenderer {
        constructor(opts = {}) {
            assert.notEqual(opts.preserveDrawingBuffer, true, 'WebGLRenderer MUST NOT set preserveDrawingBuffer: true');
            counters.renderersCreated += 1;
            this.shadowMap = { enabled: false, type: 0 };
        }
        setPixelRatio(r) { this._dpr = r; }
        setSize() {}
        render() {}
        dispose() { counters.renderersDisposed += 1; }
        forceContextLoss() { counters.contextLosses += 1; }
    }
    class CanvasTexture {
        constructor() { this.needsUpdate = true; }
        dispose() {}
    }

    const THREE = {
        Vector3,
        Vector2,
        Color,
        BufferAttribute,
        BufferGeometry: Geometry,
        SphereGeometry: Geometry,
        CircleGeometry: Geometry,
        RingGeometry: Geometry,
        ConeGeometry: Geometry,
        CylinderGeometry: Geometry,
        BoxGeometry: Geometry,
        OctahedronGeometry: Geometry,
        DodecahedronGeometry: Geometry,
        TorusGeometry: Geometry,
        TubeGeometry: Geometry,
        CatmullRomCurve3: class { constructor(pts) { this.pts = pts; } },
        MeshBasicMaterial: Material,
        MeshStandardMaterial: Material,
        PointsMaterial: Material,
        SpriteMaterial: Material,
        Object3D,
        Mesh,
        InstancedMesh,
        Points,
        Sprite,
        Group,
        Scene,
        HemisphereLight: Light,
        DirectionalLight: Light,
        PointLight: Light,
        PerspectiveCamera,
        WebGLRenderer,
        CanvasTexture,
        Plane: class { constructor() {} },
        FogExp2: class { constructor(c, d) { this.color = new Color(c); this.density = d; } },
        Raycaster: class { setFromCamera() {} intersectObjects() { return []; } },
        BackSide: 1,
        DoubleSide: 2,
        AdditiveBlending: 2,
        PCFShadowMap: 1,
        SRGBColorSpace: 'srgb'
    };

    return { THREE, counters };
}

function createMockElement(tagName, doc) {
    const attrs = new Map();
    const listeners = new Map();
    const el = {
        tagName: String(tagName || 'DIV').toUpperCase(),
        id: '',
        className: '',
        hidden: false,
        style: {},
        innerHTML: '',
        textContent: '',
        value: '',
        children: [],
        parentNode: null,
        setAttribute(k, v) {
            attrs.set(String(k), String(v));
            if (k === 'id') this.id = String(v);
        },
        getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
        appendChild(child) {
            child.parentNode = this;
            this.children.push(child);
            if (child.id && doc) doc._byId.set(child.id, child);
            return child;
        },
        removeChild(child) {
            const idx = this.children.indexOf(child);
            if (idx >= 0) this.children.splice(idx, 1);
            if (child && child.id && doc) doc._byId.delete(child.id);
            child.parentNode = null;
            return child;
        },
        addEventListener(evt, fn) {
            if (!listeners.has(evt)) listeners.set(evt, []);
            listeners.get(evt).push(fn);
        },
        removeEventListener(evt, fn) {
            const list = listeners.get(evt);
            if (!list) return;
            const idx = list.indexOf(fn);
            if (idx >= 0) list.splice(idx, 1);
        },
        querySelector(sel) {
            if (sel === '[data-kah-canvas]') return this._canvas || (this._canvas = createMockElement('canvas', doc));
            if (sel === '[data-kah-hud]') return this._hud || (this._hud = createMockElement('div', doc));
            if (sel === '[data-kah-modal]') return this._modal || (this._modal = createMockElement('div', doc));
            if (sel === '[data-kah-other-input]') return this._otherInput || null;
            return null;
        },
        getContext() {
            return {
                fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
                clearRect() {}, fillRect() {}, strokeRect() {}, fillText() {},
                beginPath() {}, roundRect() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, arc() {}, closePath() {}, fill() {}, stroke() {}
            };
        }
    };
    return el;
}

function loadScenicHorizonInVm(THREE) {
    const raw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-scenic-horizon.js'), 'utf8');
    const clean = raw
        .replace(/^import \* as DEFAULT_THREE from .*?;\s*$/m, '')
        .replace(/^export function /gm, 'function ')
        .replace(/^export const /gm, 'const ')
        + '\nmodule.exports = { buildScenicHorizonBackdrop, KoinoniaScenicHorizon };';
    const sb = {
        DEFAULT_THREE: THREE,
        window: {},
        Math, Number, Boolean, String, Array, Object, Set, Float32Array,
        module: { exports: {} },
        exports: {}
    };
    vm.runInNewContext(clean, sb);
    return sb.module.exports;
}

function loadWorldMapInVm(THREE) {
    const raw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-world-map.js'), 'utf8');
    const clean = raw
        .replace(/^import \* as THREE from .*?;\s*$/m, '')
        .replace(/^export const /gm, 'const ')
        .replace(/^export function /gm, 'function ')
        + '\nmodule.exports = { WORLD_LAYOUT_SPREAD, ISLAND_WALK_RADIUS, CAMERA_MIN_RADIUS, CAMERA_MAX_RADIUS, DEFAULT_ARCHIPELAGO_PLACES, scalePlaceWorldCoords, createArchipelagoWorld, syncArchipelagoLandmarks, buildCampfireSeatingCircle, createPilgrimAvatar, createPlayerWalkerController, startWalkToPlace, updatePlayerWalk, isWalkableIslandPoint, clampWalkableIslandPosition, computeOuterCrowdSlots };';
    const doc = { _byId: new Map(), createElement: (t) => createMockElement(t, null) };
    const sb = {
        THREE,
        window: { KoinoniaAvatar },
        document: doc,
        Math, Number, Boolean, String, Array, Object, Set, Map, Float32Array,
        module: { exports: {} },
        exports: {}
    };
    vm.runInNewContext(clean, sb);
    return sb.module.exports;
}

function loadSession1PackInVm() {
    const raw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-alpha-session1.js'), 'utf8');
    const clean = raw
        .replace(/^export const /gm, 'const ')
        .replace(/^export function /gm, 'function ')
        + '\nmodule.exports = { ALPHA_SESSION1_GATES, ALPHA_SESSION1_OTHER_PRIVACY_NOTE, SESSION1_HUB_PRE_CAMPAIGN, SESSION1_HUB_AFTER_CAMPAIGN, getSession1HubCampaign, getSession1Course, KoinoniaAlphaSession1 };';
    const sb = { window: {}, module: { exports: {} }, exports: {} };
    vm.runInNewContext(clean, sb);
    return sb.module.exports;
}

// =========================================================================
// 1. REUSABLE SCENIC HORIZON TEMPLATE (OCEAN, MOUNTAINS, CLOUDS, REST MODE & DISPOSE)
// =========================================================================
test('v183 — 1. Reusable Scenic Horizon Template (Ocean, Distant Mountains, Drifting Clouds, Rest Mode, Zero Per-Frame Alloc & Wiring)', () => {
    const { THREE, counters } = createMockThree();
    const { buildScenicHorizonBackdrop } = loadScenicHorizonInVm(THREE);
    const scene = new THREE.Scene();

    const horizon = buildScenicHorizonBackdrop(THREE, scene, {
        islandRadius: 24.7,
        ecoGraphics: false,
        isRestMode: false
    });

    assert.ok(horizon.group && horizon.group.userData.isScenicHorizon);
    assert.ok(horizon.oceanMesh && horizon.oceanMesh.userData.isScenicOcean);
    assert.equal(horizon.oceanMesh.position.y, -1.35);
    assert.ok(horizon.foamRing, 'Shoreline foam ring must hug islandRadius');
    assert.ok(horizon.mountainInst && horizon.mountainInst.isInstancedMesh, 'Distant mountains must use InstancedMesh');
    assert.ok(horizon.meta.mountainMinRadius >= 135, 'Distant mountains must sit strictly outside walkable bounds');
    assert.ok(horizon.cloudInst && horizon.cloudInst.isInstancedMesh, 'Drifting clouds must use InstancedMesh');
    assert.equal(horizon.goldenSkyDome.visible, true);
    assert.equal(horizon.starrySkyDome.visible, false);
    assert.equal(horizon.starField.visible, false);

    // Zero per-frame allocations during update() across both golden hour & Starry Rest Mode
    const vecBefore = counters.vec3Created;
    const geoBefore = counters.geoCreated;
    const matBefore = counters.matCreated;
    horizon.update(1.5, false);
    const cloudRot1 = horizon.cloudRingGroup.rotation.y;
    horizon.update(4.5, false);
    assert.ok(horizon.cloudRingGroup.rotation.y > cloudRot1, 'Clouds must drift smoothly across frames');

    // Switch to Starry Rest Mode
    horizon.update(6.0, true);
    assert.equal(horizon.goldenSkyDome.visible, false);
    assert.equal(horizon.starrySkyDome.visible, true);
    assert.equal(horizon.starField.visible, true);

    assert.equal(counters.vec3Created, vecBefore, 'update() must allocate ZERO Vector3 objects per frame');
    assert.equal(counters.geoCreated, geoBefore, 'update() must allocate ZERO geometries per frame');
    assert.equal(counters.matCreated, matBefore, 'update() must allocate ZERO materials per frame');

    // Full GPU dispose()
    horizon.dispose();
    assert.equal(scene.children.includes(horizon.group), false, 'dispose() must remove horizon group from scene');
    assert.ok(counters.geoDisposed >= 8, 'dispose() must release all horizon geometries');
    assert.ok(counters.matDisposed >= 8, 'dispose() must release all horizon materials');

    // Verify wired into BOTH Main Island (ember-haven-3d.js) AND Session 1 Mini-Island (koinonia-alpha-hub.js)
    const hubSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const miniSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-alpha-hub.js'), 'utf8');
    assert.ok(hubSrc.includes('./koinonia-scenic-horizon.js?v=237'), 'Main Island must import koinonia-scenic-horizon.js');
    assert.ok(hubSrc.includes('scenicHorizon.update('), 'Main Island render loop must update scenicHorizon');
    assert.ok(hubSrc.includes('scenicHorizon.dispose()'), 'Main Island teardown must dispose scenicHorizon');
    assert.ok(miniSrc.includes('./koinonia-scenic-horizon.js?v=237'), 'Alpha Mini-Island must import koinonia-scenic-horizon.js');
    assert.ok(miniSrc.includes('scenicHorizon.update('), 'Alpha Mini-Island loop must update scenicHorizon');
    assert.ok(miniSrc.includes('scenicHorizon.dispose()'), 'Alpha Mini-Island teardown must dispose scenicHorizon');
});

// =========================================================================
// 2. SPACIOUS ~1.48x MAIN ISLAND EXPANSION & DRAMATIC WALK-TO-LANDMARK ANIMATION
// =========================================================================
test('v183 — 2. Spacious 1.48x Main Island Expansion, Intact SQLite Place Coords & Dramatic Walk-to-Landmark Animation', () => {
    const { THREE } = createMockThree();
    const wm = loadWorldMapInVm(THREE);

    assert.ok(wm.WORLD_LAYOUT_SPREAD >= 1.4, `WORLD_LAYOUT_SPREAD (${wm.WORLD_LAYOUT_SPREAD}) must be >= 1.4`);
    assert.ok(wm.ISLAND_WALK_RADIUS >= 22, `ISLAND_WALK_RADIUS (${wm.ISLAND_WALK_RADIUS}) must expand to >= 22`);

    // Verify SQLite DEFAULT_KOINONIA_PLACES raw coordinates were NOT overwritten
    const dbSports = DEFAULT_KOINONIA_PLACES.find((p) => p.slug === 'sports-fest-grounds');
    assert.ok(dbSports, 'sports-fest-grounds must remain in DEFAULT_KOINONIA_PLACES');
    assert.equal(Number(dbSports.map_z !== undefined ? dbSports.map_z : dbSports.mapZ), 13.2, 'SQLite default place map_z must remain untouched');

    // Verify non-home landmarks scale cleanly by WORLD_LAYOUT_SPREAD while Home stays centered at (0, 0)
    const homePlace = wm.DEFAULT_ARCHIPELAGO_PLACES.find((p) => p.slug === 'home_sanctuary');
    const gigPlace = wm.DEFAULT_ARCHIPELAGO_PLACES.find((p) => p.slug === 'saturday_gig_plaza');
    const scaledHome = wm.scalePlaceWorldCoords(homePlace);
    const scaledGig = wm.scalePlaceWorldCoords(gigPlace);
    assert.equal(scaledHome.x, 0);
    assert.equal(scaledHome.z, 0);
    assert.ok(Math.abs(scaledGig.x - gigPlace.mapX * wm.WORLD_LAYOUT_SPREAD) < 0.05);
    assert.ok(Math.abs(scaledGig.z - gigPlace.mapZ * wm.WORLD_LAYOUT_SPREAD) < 0.05);

    // Outer crowd ring breathes cleanly around r = 8.4 and 10.2
    const outerSlots = wm.computeOuterCrowdSlots(36);
    const radii = outerSlots.map((s) => Math.hypot(s.x, s.z));
    assert.ok(Math.min(...radii) >= 8.2 && Math.max(...radii) <= 10.5, 'Outer crowd slots must breathe around r = 8.4 & 10.2');

    // Dramatic Walk-to-Landmark Animation: >= 1.5s duration, callback fires ONLY upon arrival (not on first tap!)
    const circle = wm.buildCampfireSeatingCircle(THREE);
    const root = new THREE.Group();
    const avatar = wm.createPilgrimAvatar({ name: 'Hannah', colorIndex: 0, isSelf: true, seated: true });
    root.add(avatar.group);
    const walker = wm.createPlayerWalkerController({ avatar, seat0: circle.seats[0], parentGroup: root });

    const lighthouse = wm.DEFAULT_ARCHIPELAGO_PLACES.find((p) => p.slug === 'outreach_lighthouse');
    let modalOpenedAt = null;
    const walkStart = wm.startWalkToPlace(walker, lighthouse, {
        onArrive: (pl) => { modalOpenedAt = pl ? pl.slug : 'arrived'; }
    });
    assert.equal(walkStart.mode, 'walking');
    assert.ok(walkStart.duration >= 1.5 && walkStart.duration <= 3.8, `Walk duration (${walkStart.duration}s) must be 1.5s..3.8s`);
    assert.equal(modalOpenedAt, null, '#ehPlaceModal callback MUST NOT open immediately on first tap');

    // Halfway through walk -> still walking, modal STILL not open!
    let t = 0;
    for (let f = 0; f < 40; f += 1) {
        t += 0.016;
        wm.updatePlayerWalk(walker, 0.016, t);
    }
    assert.equal(walker.state, 'walking', 'Avatar must still be visibly walking halfway to distant landmark');
    assert.equal(modalOpenedAt, null, 'Modal must remain closed while avatar is still walking');

    // Advance until physical arrival + 0.18s settle
    for (let f = 0; f < 300 && walker.state === 'walking'; f += 1) {
        t += 0.016;
        wm.updatePlayerWalk(walker, 0.016, t);
    }
    assert.equal(walker.state, 'standing');
    assert.equal(modalOpenedAt, 'outreach_lighthouse', 'Modal callback must fire ONLY once avatar arrives at landmark');
});

// =========================================================================
// 3. ADDITIVE SQLITE TABLE (17 koinonia_* TABLES) UNDER PRAGMA foreign_keys = ON
// =========================================================================
test('v183 — 3. Additive SQLite Table koinonia_alpha_session_responses (17 koinonia_* Tables) Under PRAGMA foreign_keys = ON', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v183-schema-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const db = new sqlite3.Database(dbPath);
    try {
        await runSql(db, 'PRAGMA foreign_keys = ON');
        await runSql(db, `CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)`);
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        await initKoinoniaSchema(db); // idempotent

        const tables = (await allSql(
            db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC`
        )).map((r) => r.name);

        assert.ok(tables.includes('koinonia_alpha_session_responses'), 'koinonia_alpha_session_responses table must exist');
        assert.ok(tables.length >= 17, `Expected 17 koinonia_* tables (16 -> 17), got ${tables.length}`);

        await runSql(db, `INSERT INTO youth (id, name) VALUES (1, 'Hannah Reyes')`);
        await assert.rejects(
            () => runSql(
                db,
                `INSERT INTO koinonia_alpha_session_responses (youth_id, session_number, mode, question_id, selected_choice_key, custom_answer_text, updated_at)
                 VALUES (1, 1, 'invalid', 'pre_q1', 'why_here', NULL, '2026-12-26 12:00:00')`
            ),
            /CHECK/i,
            'CHECK constraint must reject invalid mode'
        );

        await runSql(
            db,
            `INSERT INTO koinonia_alpha_session_responses (youth_id, session_number, mode, question_id, selected_choice_key, custom_answer_text, updated_at)
             VALUES (1, 1, 'pre', 'pre_q1', 'other', 'Honest question here', '2026-12-26 12:00:00')`
        );
        await runSql(db, `DELETE FROM youth WHERE id = 1`);
        const afterCascade = await getSql(db, `SELECT COUNT(*) AS cnt FROM koinonia_alpha_session_responses`);
        assert.equal(Number(afterCascade.cnt), 0, 'FOREIGN KEY ON DELETE CASCADE must remove responses when youth is deleted');
    } finally {
        await closeDb(db);
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

// =========================================================================
// 4. SESSION 1 CAMPAIGN DATA (STAGES 1–4, 10 PRE + 10 POST GATES) & PARKED OBBY CORE
// =========================================================================
test('v183 — 4. Session 1 Mini-Island Campaign Content (Stages 1–4, 10 Pre/Post Gates, 100% Int\'l English) & Parked Obby Core', () => {
    const ch1 = getChapterBySession(1);
    assert.ok(ch1 && ch1.facilitatorBridge.includes('Stage 1–4 Mini-Island'));
    assert.equal(ALPHA_SESSION1_GATES.pre.length, 10, 'Pre-Session must have exactly 10 reflection gates');
    assert.equal(ALPHA_SESSION1_GATES.after.length, 10, 'Post-Session must have exactly 10 gates');

    // All 10 Pre-Session gates allow private 'other' and use zero church jargon
    for (const g of ALPHA_SESSION1_GATES.pre) {
        assert.equal(g.allowOther, true, `Pre gate ${g.questionId} must allow private "Other"`);
        assert.ok(g.choices.some((c) => c.key === 'other'), `Pre gate ${g.questionId} must include "other" choice`);
    }

    const masteryGates = ALPHA_SESSION1_GATES.after.filter((g) => g.kind === 'mastery' || g.kind === 'mastery_wordbank');
    const echoGates = ALPHA_SESSION1_GATES.after.filter((g) => g.kind === 'echo');
    assert.equal(masteryGates.length, 6, 'Post-Session must have 6 Mastery Locks (M1–M6)');
    assert.equal(echoGates.length, 4, 'Post-Session must have 4 Personal Echo Gates (E1–E4)');
    const m6 = ALPHA_SESSION1_GATES.after.find((g) => g.questionId === 'after_m6');
    assert.ok(m6 && m6.kind === 'mastery_wordbank' && m6.choices.length === 8 && m6.correctChoiceKey === 'full');

    const pack = loadSession1PackInVm();
    const preCamp = pack.getSession1HubCampaign('pre');
    const afterCamp = pack.getSession1HubCampaign('after');
    assert.equal(preCamp.stages.length, 4);
    assert.equal(afterCamp.stages.length, 4);
    assert.equal(/\bAct\s+\d/i.test(JSON.stringify(preCamp)), false, 'Mini-Island Pre campaign must use Stage 1–4, NEVER "Act"');
    assert.equal(/\bAct\s+\d/i.test(JSON.stringify(afterCamp)), false, 'Mini-Island Post campaign must use Stage 1–4, NEVER "Act"');
    assert.equal(preCamp.privacyNote, ALPHA_SESSION1_OTHER_PRIVACY_NOTE);

    // Verify koinonia-obby-core.js is cleanly parked intact for upcoming Bible Story parkour upgrade!
    const obbySrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-obby-core.js'), 'utf8');
    assert.ok(obbySrc.includes('export const KoinoniaObbyCore ='), 'koinonia-obby-core.js must remain parked intact');
    assert.ok(obbySrc.includes('export function formatSpeedrunMs'), 'koinonia-obby-core.js exports must stay intact');

    // Validation helper checks
    assert.equal(validateAlphaSession1Response('pre', 'bad_q', 'why_here', null).ok, false);
    assert.equal(validateAlphaSession1Response('pre', 'pre_q1', 'bad_choice', null).ok, false);
    const goodOther = validateAlphaSession1Response('pre', 'pre_q1', 'other', '<b>  Why do stars shine? </b>' + 'x'.repeat(260));
    assert.equal(goodOther.ok, true);
    assert.equal(goodOther.customAnswerText.includes('<'), false);
    assert.ok(goodOther.customAnswerText.length <= 240);
});

// =========================================================================
// 5. NODE VM RUNTIME TEST OF koinonia-alpha-hub.js (CENTER TABLE LOOP, PAUSED TIMER, MASTERY LOCK & DISPOSE)
// =========================================================================
test('v183 — 5. Node VM Runtime of koinonia-alpha-hub.js (Center Welcome Table Loop, Gate Timer Pause, Private Other Notice, Mastery Penalty & Dispose)', async () => {
    const { THREE, counters } = createMockThree();
    const { buildScenicHorizonBackdrop } = loadScenicHorizonInVm(THREE);
    const pack = loadSession1PackInVm();

    const doc = {
        _byId: new Map(),
        hidden: false,
        body: null,
        createElement(tag) { return createMockElement(tag, doc); },
        getElementById(id) { return doc._byId.get(id) || null; },
        addEventListener() {},
        removeEventListener() {}
    };
    doc.body = createMockElement('body', doc);

    let avatarDisposeCalls = 0;
    const wrappedAvatar = Object.assign({}, KoinoniaAvatar, {
        buildAvatarParts(T, cfg, opts) { return KoinoniaAvatar.buildAvatarParts(T, cfg, opts); },
        disposeAvatarParts(parts) {
            avatarDisposeCalls += 1;
            return KoinoniaAvatar.disposeAvatarParts(parts);
        }
    });

    const mockWin = {
        innerWidth: 1024,
        innerHeight: 768,
        devicePixelRatio: 2,
        KoinoniaAvatar: wrappedAvatar,
        KoinoniaScenicHorizon: { buildScenicHorizonBackdrop },
        addEventListener() {},
        removeEventListener() {}
    };

    const rawHub = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-alpha-hub.js'), 'utf8');
    const cleanHub = rawHub
        .replace(/^import \* as THREE from .*?;\s*$/m, '')
        .replace(/^import \{ buildScenicHorizonBackdrop \} from .*?;\s*$/m, '')
        .replace(/^import \{[^}]+\} from '\.\/koinonia-main-map-rig\.js[^']*';\s*$/m, '')
        .replace(/^export function /gm, 'function ')
        .replace(/^export const /gm, 'const ')
        + '\nmodule.exports = { KoinoniaAlphaHub, KoinoniaAlphaHubEngine };';

    const sb = {
        THREE,
        buildScenicHorizonBackdrop,
        window: mockWin,
        document: doc,
        localStorage: { getItem: () => null, setItem() {} },
        performance: { now: () => 1000 },
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: () => {},
        setTimeout, clearTimeout,
        Math, Number, Boolean, String, Array, Object, Set, Map, Float32Array,
        module: { exports: {} },
        exports: {}
    };
    vm.runInNewContext(cleanHub, sb);
    const { KoinoniaAlphaHub, KoinoniaAlphaHubEngine } = sb.module.exports;

    const savedResponses = [];
    const savedCheckpoints = [];

    // 5a. Pre-Session Flow: Center Welcome Table -> Stage 1 Pedestal -> Gate Pauses Timer -> Private Other -> Turn-In Unlocks Stage 2
    assert.equal(KoinoniaAlphaHub.open(pack.getSession1HubCampaign('pre'), {
        graphicsMode: 'eco',
        onSaveResponses: (p) => savedResponses.push(p),
        onStageCheckpoint: (cp) => savedCheckpoints.push(cp)
    }), true);
    assert.equal(KoinoniaAlphaHub.isOpen(), true);
    assert.equal(KoinoniaAlphaHubEngine.renderer._dpr, 1.25, 'Eco graphics must clamp DPR <= 1.25');

    KoinoniaAlphaHubEngine.beginPlaying();
    KoinoniaAlphaHubEngine.stepSimulation(0.05);
    assert.ok(KoinoniaAlphaHubEngine.runState.elapsedMs > 0, 'Clock must tick during active platforming');

    // Reach Stage 1 Gate Pedestal
    const st1Node = KoinoniaAlphaHubEngine.world.stageNodes.get(1);
    KoinoniaAlphaHubEngine.player.group.position.set(st1Node.pedestalX, 0.3, st1Node.pedestalZ);
    KoinoniaAlphaHubEngine.stepSimulation(0.02);
    assert.equal(KoinoniaAlphaHubEngine.runState.phase, 'gate');
    assert.equal(KoinoniaAlphaHubEngine.runState.timerPaused, true, 'Opening a gate MUST auto-pause the timer');

    const frozenElapsed = KoinoniaAlphaHubEngine.runState.elapsedMs;
    KoinoniaAlphaHubEngine.stepSimulation(0.05);
    KoinoniaAlphaHubEngine.stepSimulation(0.05);
    assert.equal(KoinoniaAlphaHubEngine.runState.elapsedMs, frozenElapsed, 'Timer MUST stay completely paused while reading/answering a gate');

    // Clicking "Other" reveals private box with explicit privacy notice
    await KoinoniaAlphaHubEngine.handleGateChoice('other', null);
    assert.equal(KoinoniaAlphaHubEngine.runState.gateOtherOpen, true);
    assert.ok(
        KoinoniaAlphaHubEngine.modalEl.innerHTML.includes(ALPHA_SESSION1_OTHER_PRIVACY_NOTE),
        'Private Other box MUST display the exact youth-safe privacy notice'
    );

    // Submit private Other answer for Q1, continue to Q2, answer Q2 -> receive Stage 1 Spark!
    await KoinoniaAlphaHubEngine.handleGateChoice('other', 'My honest late-night question');
    assert.equal(savedResponses.length, 1);
    KoinoniaAlphaHubEngine.advanceAfterGateSpark();
    await KoinoniaAlphaHubEngine.handleGateChoice('curious', null);
    KoinoniaAlphaHubEngine.advanceAfterGateSpark();
    assert.equal(KoinoniaAlphaHubEngine.runState.carryingSparkStage, 1, 'Finishing Stage 1 gates must award Stage 1 Spark');
    assert.equal(KoinoniaAlphaHubEngine.runState.phase, 'playing');
    assert.equal(KoinoniaAlphaHubEngine.runState.timerPaused, false, 'Timer resumes once back on the Mini-Island');

    // Return to Center Welcome Table (x: 0, z: 0) -> turns in Spark, lights table lantern, saves checkpoint, unlocks Stage 2!
    KoinoniaAlphaHubEngine.player.group.position.set(0, 0.3, 1.5);
    KoinoniaAlphaHubEngine.stepSimulation(0.02);
    assert.equal(KoinoniaAlphaHubEngine.runState.activeStageNum, 2, 'Returning Stage 1 Spark to Center Table must unlock Stage 2');
    assert.equal(KoinoniaAlphaHubEngine.world.seatLanterns[0].lit, true, 'Center Welcome Table seat lantern #1 must light up');
    assert.equal(savedCheckpoints.length, 1);
    assert.equal(savedCheckpoints[0].stageNum, 2);

    KoinoniaAlphaHub.close();
    assert.equal(KoinoniaAlphaHub.isOpen(), false);

    // 5b. Post-Session Mastery Lock Penalty (-1 charge, +1 fall, 3s cooldown, 3 misses reset to bridge start)
    assert.equal(KoinoniaAlphaHub.open(pack.getSession1HubCampaign('after'), { graphicsMode: 'standard' }), true);
    KoinoniaAlphaHubEngine.beginPlaying();
    KoinoniaAlphaHubEngine.openStageGateModal(1);
    assert.equal(KoinoniaAlphaHubEngine.runState.lanternCharges, 3);

    await KoinoniaAlphaHubEngine.handleGateChoice('needed_more_stunts', null);
    assert.equal(KoinoniaAlphaHubEngine.runState.lanternCharges, 2, 'Wrong Mastery answer must deduct 1 Lantern Charge');
    assert.equal(KoinoniaAlphaHubEngine.runState.fallsCount, 1, 'Wrong Mastery answer must add +1 fall counter');
    assert.ok(KoinoniaAlphaHubEngine.runState.masteryLockoutSec >= 2.9, 'Wrong Mastery answer must apply 3s cooldown');

    // Tick down 3s cooldown, miss twice more -> resets player back to start of Stage 1 bridge!
    for (let i = 0; i < 65; i += 1) KoinoniaAlphaHubEngine.stepSimulation(0.05);
    await KoinoniaAlphaHubEngine.handleGateChoice('algorithm_only', null);
    for (let i = 0; i < 65; i += 1) KoinoniaAlphaHubEngine.stepSimulation(0.05);
    await KoinoniaAlphaHubEngine.handleGateChoice('no_friends_celebrating', null);
    assert.equal(KoinoniaAlphaHubEngine.runState.phase, 'playing', 'Losing all 3 charges must exit gate & reset to Stage bridge start');
    assert.equal(KoinoniaAlphaHubEngine.runState.lanternCharges, 3, 'Lantern Charges reset to 3 after bridge reset');

    KoinoniaAlphaHub.close();
    assert.equal(doc.getElementById('koinoniaAlphaHubOverlay'), null);
    assert.equal(counters.renderersDisposed, counters.renderersCreated, 'Every WebGLRenderer must be disposed');
    assert.ok(counters.contextLosses >= 2, 'dispose() must call forceContextLoss()');
    assert.ok(avatarDisposeCalls >= 2, 'dispose() must call KoinoniaAvatar.disposeAvatarParts()');

    // CSS .kah-overlay z-index: 13360
    const cssText = fs.readFileSync(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    assert.match(cssText, /\.kah-overlay\s*\{[\s\S]*?z-index:\s*13360;/, '.kah-overlay must have z-index: 13360');
});

// =========================================================================
// 6. BACKEND API, PRIVATE RESPONSES, RBAC LEADER INSIGHTS (ZERO PII) & v183 PARITY
// =========================================================================
test('v183 — 6. Backend API Private Responses, Zero Activity-Log Leak, Strict Leader Insights RBAC (Zero PII) & v183 Parity', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v183-api-'));
    const dbPath = path.join(tmpDir, 'api.sqlite');
    const db = new sqlite3.Database(dbPath);
    const activityLogs = [];
    try {
        await runSql(db, 'PRAGMA foreign_keys = ON');
        await runSql(db, `CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT, phone TEXT)`);
        await runSql(db, `CREATE TABLE point_transactions (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER NOT NULL, type TEXT NOT NULL, game_name TEXT NOT NULL, amount INTEGER NOT NULL, created_at TEXT NOT NULL)`);
        await runSql(db, `CREATE TABLE gamification_points (youth_id INTEGER PRIMARY KEY, arcade_xp INTEGER DEFAULT 0, growth_xp INTEGER DEFAULT 0, event_xp INTEGER DEFAULT 0, points INTEGER DEFAULT 0, created_at TEXT NOT NULL)`);
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        await initOfflineIdempotencySchema(db);

        await runSql(db, `INSERT INTO youth (id, name, email, phone) VALUES (1, 'Hannah Reyes', 'hannah@example.com', '09171112222')`);
        await runSql(db, `INSERT INTO youth (id, name, email, phone) VALUES (2, 'Marcus Santos', 'marcus@example.com', '09173334444')`);
        await runSql(db, `INSERT INTO youth (id, name, email, phone) VALUES (3, 'Leader Grace', 'grace@example.com', '09175556666')`);

        const app = express();
        app.use(express.json());
        const requireAuth = (req, res, next) => {
            const yid = Number(req.headers['x-test-youth-id']);
            if (!yid) return res.status(401).json({ ok: false, error: 'Unauthorized' });
            const role = String(req.headers['x-test-role'] || 'youth');
            const perms = req.headers['x-test-perms'] ? String(req.headers['x-test-perms']).split(',') : [];
            req.auth = { youthId: yid, role, permissions: perms };
            return next();
        };
        const idempotencyGuard = createIdempotencyMiddleware({ db });
        mountKoinoniaRoutes(app, {
            db,
            requireAuth,
            offlineIdempotencyMiddleware: idempotencyGuard,
            logActivity: (yid, action, detail) => activityLogs.push({ yid, action, detail })
        });

        // 1. Reject invalid questionId / choiceKey with HTTP 400
        const badQ = await dispatchRequest(app, '/api/koinonia/alpha-obby/1/responses', {
            method: 'POST',
            headers: { 'x-test-youth-id': '1', 'x-idempotency-key': 'fog-v183-badq-1' },
            body: { mode: 'pre', responses: [{ questionId: 'unknown_q', selectedChoiceKey: 'why_here' }] }
        });
        assert.equal(badQ.status, 400);

        const badChoice = await dispatchRequest(app, '/api/koinonia/alpha-obby/1/responses', {
            method: 'POST',
            headers: { 'x-test-youth-id': '1', 'x-idempotency-key': 'fog-v183-badc-1' },
            body: { mode: 'pre', responses: [{ questionId: 'pre_q1', selectedChoiceKey: 'hacked_choice' }] }
        });
        assert.equal(badChoice.status, 400);

        // 2. Youth 1 saves preset + private "Other" custom answer (>240 chars clamped, HTML stripped, ZERO activity_logs!)
        const secretNote = '<script>alert(1)</script> I honestly wonder if God hears quiet prayers when school feels overwhelming. ' + 'A'.repeat(220);
        const saveY1 = await dispatchRequest(app, '/api/koinonia/alpha-obby/1/responses', {
            method: 'POST',
            headers: { 'x-test-youth-id': '1', 'x-idempotency-key': 'fog-v183-save-y1' },
            body: {
                mode: 'pre',
                responses: [
                    { questionId: 'pre_q1', selectedChoiceKey: 'other', customAnswerText: secretNote },
                    { questionId: 'pre_q2', selectedChoiceKey: 'curious', customAnswerText: 'Should be ignored on non-other' }
                ]
            }
        });
        assert.equal(saveY1.status, 200);
        assert.equal(saveY1.headers['cache-control'], 'no-store, private');
        assert.equal(saveY1.json.savedCount, 2);
        const q1Saved = saveY1.json.myResponses.find((r) => r.questionId === 'pre_q1');
        const q2Saved = saveY1.json.myResponses.find((r) => r.questionId === 'pre_q2');
        assert.ok(q1Saved.customAnswerText.length <= 240, 'Custom answer must be clamped <= 240 chars');
        assert.equal(q1Saved.customAnswerText.includes('<'), false, 'HTML tags must be stripped');
        assert.equal(q2Saved.customAnswerText, null, 'Non-other preset choice must ignore customAnswerText');
        assert.equal(activityLogs.length, 0, 'ZERO custom text or responses may be written to activity_logs');

        // Youth 2 saves preset via /api/ember-haven alias
        const saveY2 = await dispatchRequest(app, '/api/ember-haven/alpha-obby/1/responses', {
            method: 'POST',
            headers: { 'x-test-youth-id': '2', 'x-idempotency-key': 'fog-v183-save-y2' },
            body: {
                mode: 'pre',
                responses: [
                    { questionId: 'pre_q1', selectedChoiceKey: 'why_here' },
                    { questionId: 'pre_q2', selectedChoiceKey: 'curious' }
                ]
            }
        });
        assert.equal(saveY2.status, 200);

        // 3. Youth 2 GET /alpha-obby/1 NEVER sees Youth 1's responses or custom text!
        const y2Get = await dispatchRequest(app, '/api/koinonia/alpha-obby/1', {
            headers: { 'x-test-youth-id': '2' }
        });
        assert.equal(y2Get.status, 200);
        assert.equal(y2Get.json.canViewLeaderInsights, false);
        assert.equal(y2Get.text.includes('quiet prayers'), false, 'Another player MUST NEVER see Youth 1 private custom text');
        assert.equal(y2Get.json.myResponses.pre.length, 2);

        // 4. Ordinary youth gets HTTP 403 FORBIDDEN on /leader-insights!
        const y1Insights = await dispatchRequest(app, '/api/koinonia/alpha-obby/1/leader-insights', {
            headers: { 'x-test-youth-id': '1', 'x-test-role': 'youth' }
        });
        assert.equal(y1Insights.status, 403);
        assert.equal(y1Insights.json.code, 'FORBIDDEN');

        // 5. Authorized Facilitator / Shepherd Lead gets HTTP 200 with anonymous percentages & anonymous customNotes (ZERO youth_id / names / PII!)
        const leaderInsights = await dispatchRequest(app, '/api/koinonia/alpha-obby/1/leader-insights', {
            headers: { 'x-test-youth-id': '3', 'x-test-role': 'youth', 'x-test-perms': 'access_facilitator_care' }
        });
        assert.equal(leaderInsights.status, 200);
        assert.equal(leaderInsights.headers['cache-control'], 'no-store, private');
        assert.equal(leaderInsights.json.pre.totalRespondents, 2);
        const q2Stats = leaderInsights.json.pre.questions.find((q) => q.questionId === 'pre_q2');
        const curiousStat = q2Stats.choices.find((c) => c.key === 'curious');
        assert.equal(curiousStat.count, 2);
        assert.equal(curiousStat.percentage, 100);
        assert.equal(leaderInsights.json.pre.customNotes.length, 1);
        const note = leaderInsights.json.pre.customNotes[0];
        assert.equal(note.questionId, 'pre_q1');
        assert.ok(note.text.includes('quiet prayers'));
        assert.equal('youth_id' in note, false, 'customNotes MUST NOT include youth_id');
        assert.equal('youthId' in note, false, 'customNotes MUST NOT include youthId');
        assert.equal('name' in note, false, 'customNotes MUST NOT include youth name');
        assert.equal(/Hannah|Reyes|Marcus|Santos|hannah@|0917/i.test(leaderInsights.text), false, 'Leader Insights response MUST contain ZERO youth names or contact PII');

        // 6. SW fog-portal-v237 precache, index.html, outbox & /faq/ v183 parity
        const swSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
        assert.ok(swSrc.includes("const CACHE_NAME = 'fog-portal-v237';"));
        assert.ok(swSrc.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v237';"));
        assert.ok(swSrc.includes('/js/koinonia-scenic-horizon.js?v=237'));
        assert.ok(swSrc.includes('/js/koinonia-alpha-hub.js?v=237'));
        assert.ok(swSrc.includes('/js/koinonia-obby-core.js?v=237'));
        assert.ok(swSrc.includes('staleWhileRevalidateStatic'));

        const indexHtml = fs.readFileSync(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
        assert.ok(indexHtml.includes('fog_sw_reloaded_v199'));
        assert.ok(indexHtml.includes('/js/koinonia-scenic-horizon.js?v=237'));
        assert.ok(indexHtml.includes('/js/koinonia-alpha-hub.js?v=237'));
        assert.ok(indexHtml.includes('/css/ember-haven-3d.css?v=237'));

        const outboxSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'fog-offline-outbox.js'), 'utf8');
        assert.ok(outboxSrc.includes('koinonia-alpha-obby-responses'));

        assert.equal(FAQ_ASSET_VERSION, '237');
        const faqHtml = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');
        assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false, role: 'guest' }));
        assert.ok(faqHtml.includes('Synced · v237 / Current Portal Features'));
        assert.ok(faqHtml.includes('Leader Prep Insights'));
        assert.ok(faqHtml.includes('Expanded Scenic Island'));
    } finally {
        await closeDb(db);
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});
