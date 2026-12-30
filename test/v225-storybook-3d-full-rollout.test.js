'use strict';

/**
 * FOG Portal v225 — Full Storybook 3D Visual Rollout
 * (Main Island, All 3 Summit Trials Courses & Dawnbreak 5 Biomes)
 * test/v225-storybook-3d-full-rollout.test.js
 *
 * Covers:
 * 1. Storybook Atmosphere & Trim Helper Proof (Node VM):
 *    - STORYBOOK_ROLLOUT_VERSION = 225 while preserving all v211–v217 & v219 exports
 *    - applyStorybookIslandAtmosphereAndTrim(THREE, scene, opts) across standard, eco
 *      (leaner prop count / skips non-essential islets & string-light bulbs), and headless modes
 *    - Manila time-of-day & Starry Rest Mode glow boost (warmer sunset/night string lights)
 *    - 60-frame update(dt, elapsed) animation with zero NaN & live motion
 *    - 100% deterministic & idempotent GPU .dispose() cleanup
 * 2. Full Rollout Proof (Node VM):
 *    - Main Island (koinonia-world-map.js): mounts storybookTrim + storybookMaps cleanly without
 *      breaking the 12-seat Burning Bush circle (0–11), Sports Fest Grounds landmark, or palms
 *    - All 3 Summit Trials Courses (sky-ridge-run, harbor-crane-gauntlet, starlight-spire-climb):
 *      exact 3 top-level ESM imports in koinonia-obby-core.js, all 3 courses mount Storybook handles
 *      across all 3 tiers with v189 2.0s zero-fall physics stability & clean dispose()
 *    - Dawnbreak 5 Biomes (harbor_port, open_sea_voyage, mountain_ridge, coral_lagoon, spire_terraces):
 *      all 5 biomes mount storybookPolishHandle + storybookMaps cleanly in standard & eco modes,
 *      preserve Day 7 clear camera LOS & Day 1–30 reachability/colliders, and dispose cleanly
 * 3. Release Parity & Non-Negotiable Guardrails:
 *    - fog-portal-v232 SW precache parity, FAQ_ASSET_VERSION === '232', Synced · v232 byte-sync
 *    - Zero stale ?v=224 across SW, HTML entrypoints, and public/js/*.js ESM modules
 *    - Zero preserveDrawingBuffer: true in public/js/*.js
 *    - v189 CSS guardrail intact in ember-haven-3d.css
 *    - Exact 31 koinonia_* SQLite tables under PRAGMA foreign_keys = ON
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const sqlite3 = require('sqlite3');

const ROOT = path.resolve(__dirname, '..');
const { initEmberHavenSchema } = require(path.join(ROOT, 'lib', 'ember-haven-schema'));
const { initKoinoniaSchema } = require(path.join(ROOT, 'lib', 'koinonia-schema'));
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require(path.join(ROOT, 'lib', 'help-faq'));
const catalog = require(path.join(ROOT, 'lib', 'koinonia-season-catalog'));

function runSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function allSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
    });
}

function stripEsm(src) {
    return src
        .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
        .replace(/\bexport\s+default\s+[^;]+;/g, '')
        .replace(/\bexport\s+(const|let|var|function|class)\s+/g, '$1 ');
}

function createTrackingMockThree() {
    const geos = new Set();
    const mats = new Set();
    const texs = new Set();
    const rendererLog = { disposed: 0, contextLost: 0, renders: 0 };

    class Vector3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        clone() { return new Vector3(this.x, this.y, this.z); }
        setScalar(s) { this.x = s; this.y = s; this.z = s; return this; }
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
    class Quaternion {
        constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
        setFromAxisAngle() { return this; }
        setFromEuler() { return this; }
    }
    class Color {
        constructor(v = 0xffffff) { this.hex = v; }
        setHex(v) { this.hex = v; return this; }
        set(v) { this.hex = v; return this; }
        copy(c) { this.hex = c.hex; return this; }
        lerp() { return this; }
    }
    class Object3D {
        constructor() {
            this.name = '';
            this.position = new Vector3();
            this.rotation = new Euler();
            this.scale = new Vector3(1, 1, 1);
            this.children = [];
            this.parent = null;
            this.visible = true;
            this.matrix = {};
            this.userData = {};
            this.castShadow = false;
            this.receiveShadow = false;
        }
        add(...objs) {
            for (const o of objs) {
                if (o) {
                    o.parent = this;
                    this.children.push(o);
                }
            }
            return this;
        }
        remove(o) {
            this.children = this.children.filter((c) => c !== o);
            if (o && o.parent === this) o.parent = null;
        }
        updateMatrix() {}
        lookAt() {}
        clone() { return new Object3D(); }
        traverse(fn) {
            fn(this);
            for (const c of this.children) {
                if (c && typeof c.traverse === 'function') c.traverse(fn);
            }
        }
    }
    class Scene extends Object3D { constructor() { super(); this.background = null; this.fog = null; } }
    class Group extends Object3D {}
    class BufferAttribute {
        constructor(arr, itemSize) {
            this.array = arr;
            this.itemSize = itemSize || 3;
            this.count = arr ? Math.floor(arr.length / (itemSize || 3)) : 0;
            this.needsUpdate = false;
        }
        getX(i) { return this.array && this.array.length > i * 3 ? this.array[i * 3] : 0; }
        getY(i) { return this.array && this.array.length > i * 3 + 1 ? this.array[i * 3 + 1] : 0; }
        getZ(i) { return this.array && this.array.length > i * 3 + 2 ? this.array[i * 3 + 2] : 0; }
        setX(i, v) { if (this.array) this.array[i * 3] = v; }
        setY(i, v) { if (this.array) this.array[i * 3 + 1] = v; }
        setZ(i, v) { if (this.array) this.array[i * 3 + 2] = v; }
        setXYZ(i, x, y, z) {
            if (this.array) {
                this.array[i * 3] = x;
                this.array[i * 3 + 1] = y;
                this.array[i * 3 + 2] = z;
            }
        }
    }
    class Geometry {
        constructor(...args) {
            this.args = args;
            this.attributes = {
                position: new BufferAttribute(new Float32Array(180), 3)
            };
            this.userData = {};
            this.disposed = false;
            geos.add(this);
        }
        setAttribute(k, v) { this.attributes[k] = v; return this; }
        getAttribute(k) { return this.attributes[k]; }
        scale() { return this; }
        rotateX() { return this; }
        rotateY() { return this; }
        translate() { return this; }
        computeVertexNormals() {}
        dispose() { this.disposed = true; }
    }
    class Material {
        constructor(opts = {}) {
            Object.assign(this, opts);
            this.color = new Color(opts.color !== undefined ? opts.color : 0xffffff);
            this.emissive = new Color(opts.emissive !== undefined ? opts.emissive : 0x000000);
            this.disposed = false;
            mats.add(this);
        }
        dispose() { this.disposed = true; }
    }
    class CanvasTexture {
        constructor(canvas) {
            this.canvas = canvas;
            this.wrapS = null;
            this.wrapT = null;
            this.repeat = { x: 1, y: 1, set(rx, ry) { this.x = rx; this.y = ry; } };
            this.offset = { x: 0, y: 0, set(ox, oy) { this.x = ox; this.y = oy; } };
            this.anisotropy = 1;
            this.colorSpace = null;
            this.needsUpdate = false;
            this.disposed = false;
            texs.add(this);
        }
        dispose() { this.disposed = true; }
    }
    class Mesh extends Object3D {
        constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; }
    }
    class Points extends Object3D {
        constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; }
    }
    class Sprite extends Object3D {
        constructor(material) { super(); this.material = material; }
    }
    class InstancedMesh extends Mesh {
        constructor(geometry, material, count) {
            super(geometry, material);
            this.count = count;
            this.isInstancedMesh = true;
            this.instanceMatrix = { needsUpdate: false };
            this._matrices = new Array(count);
        }
        setMatrixAt(i, m) { this._matrices[i] = m; }
    }
    class CatmullRomCurve3 {
        constructor(pts) { this.points = pts || []; }
    }
    class PerspectiveCamera extends Object3D {
        constructor(fov, aspect, near, far) {
            super();
            this.fov = fov; this.aspect = aspect; this.near = near; this.far = far;
        }
        updateProjectionMatrix() {}
    }
    class FogExp2 { constructor(c, d) { this.color = new Color(c); this.density = d; } }
    class WebGLRenderer {
        constructor() {
            this.domElement = { tagName: 'CANVAS', style: {} };
            this.shadowMap = { enabled: false, type: null };
        }
        setPixelRatio(r) { this.pixelRatio = r; }
        setSize(w, h) { this.width = w; this.height = h; }
        render() { rendererLog.renders += 1; }
        dispose() { rendererLog.disposed += 1; }
        forceContextLoss() { rendererLog.contextLost += 1; }
    }

    const THREE = {
        Vector3,
        Euler,
        Quaternion,
        Color,
        Object3D,
        Scene,
        Group,
        Mesh,
        Points,
        Sprite,
        InstancedMesh,
        CatmullRomCurve3,
        PerspectiveCamera,
        FogExp2,
        CanvasTexture,
        WebGLRenderer,
        BufferAttribute,
        Float32BufferAttribute: BufferAttribute,
        BufferGeometry: Geometry,
        BoxGeometry: Geometry,
        CylinderGeometry: Geometry,
        SphereGeometry: Geometry,
        ConeGeometry: Geometry,
        TorusGeometry: Geometry,
        TubeGeometry: Geometry,
        RingGeometry: Geometry,
        CircleGeometry: Geometry,
        PlaneGeometry: Geometry,
        OctahedronGeometry: Geometry,
        DodecahedronGeometry: Geometry,
        MeshStandardMaterial: Material,
        MeshBasicMaterial: Material,
        PointsMaterial: Material,
        SpriteMaterial: Material,
        HemisphereLight: Object3D,
        DirectionalLight: Object3D,
        PointLight: Object3D,
        BackSide: 1,
        DoubleSide: 2,
        AdditiveBlending: 2,
        RepeatWrapping: 1000,
        PCFSoftShadowMap: 2,
        SRGBColorSpace: 'srgb'
    };

    return {
        THREE,
        rendererLog,
        counts() {
            let undisposedGeo = 0;
            let undisposedMat = 0;
            let undisposedTex = 0;
            for (const g of geos) if (!g.disposed) undisposedGeo += 1;
            for (const m of mats) if (!m.disposed) undisposedMat += 1;
            for (const t of texs) if (!t.disposed) undisposedTex += 1;
            return {
                totalGeo: geos.size,
                totalMat: mats.size,
                totalTex: texs.size,
                undisposedGeo,
                undisposedMat,
                undisposedTex
            };
        }
    };
}

function createMockCanvas2DContext() {
    return {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        font: '',
        textAlign: '',
        textBaseline: '',
        shadowColor: '',
        shadowBlur: 0,
        shadowOffsetY: 0,
        fillRect() {},
        strokeRect() {},
        clearRect() {},
        fillText() {},
        measureText(s) { return { width: String(s || '').length * 14 }; },
        beginPath() {},
        closePath() {},
        moveTo() {},
        lineTo() {},
        quadraticCurveTo() {},
        arc() {},
        ellipse() {},
        fill() {},
        stroke() {},
        save() {},
        restore() {},
        translate() {},
        rotate() {},
        scale() {},
        createLinearGradient() { return { addColorStop() {} }; },
        createRadialGradient() { return { addColorStop() {} }; }
    };
}

function createMockElement(tagName = 'DIV', enableCanvas2D = true) {
    const attrs = new Map();
    const listeners = new Map();
    const el = {
        tagName: tagName.toUpperCase(),
        id: '',
        className: '',
        hidden: false,
        style: {},
        children: [],
        parentNode: null,
        _innerHTML: '',
        _textContent: '',
        _subNodes: new Map(),
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
        appendChild(child) {
            if (child) {
                child.parentNode = this;
                this.children.push(child);
            }
            return child;
        },
        removeChild(child) {
            this.children = this.children.filter((c) => c !== child);
            if (child) child.parentNode = null;
        },
        remove() {
            if (this.parentNode) this.parentNode.removeChild(this);
        },
        addEventListener(evt, fn) {
            if (!listeners.has(evt)) listeners.set(evt, []);
            listeners.get(evt).push(fn);
        },
        removeEventListener(evt, fn) {
            if (!listeners.has(evt)) return;
            listeners.set(evt, listeners.get(evt).filter((f) => f !== fn));
        },
        get innerHTML() { return this._innerHTML; },
        set innerHTML(val) {
            this._innerHTML = String(val || '');
            this._subNodes.clear();
            const matches = this._innerHTML.matchAll(/<span[^>]*\s(data-kob-[a-z-]+)="1"[^>]*>([\s\S]*?)<\/span>/g);
            for (const m of matches) {
                const sub = createMockElement('SPAN', enableCanvas2D);
                sub._textContent = m[2];
                this._subNodes.set(`[${m[1]}="1"]`, sub);
            }
        },
        get textContent() { return this._textContent; },
        set textContent(val) { this._textContent = String(val || ''); },
        querySelector(sel) {
            if (this._subNodes.has(sel)) return this._subNodes.get(sel);
            for (const c of this.children) {
                if (sel.startsWith('[data-kob-')) {
                    const attrName = sel.slice(1, sel.indexOf('='));
                    if (c.getAttribute(attrName) === '1') return c;
                }
                const found = c.querySelector ? c.querySelector(sel) : null;
                if (found) return found;
            }
            return null;
        }
    };
    if (el.tagName === 'CANVAS') {
        el.getContext = enableCanvas2D ? () => createMockCanvas2DContext() : () => null;
    }
    return el;
}

function loadVisualPbrInVm({ enableCanvas2D = true } = {}) {
    const pbrSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-visual-pbr.js'), 'utf8'));
    const doc = { createElement: (tag) => createMockElement(tag, enableCanvas2D) };
    const win = {};
    const sandbox = {
        window: win,
        document: doc,
        Math, Number, String, Boolean, Array, Object, Set, Map, Date, Float32Array, Uint16Array,
        console
    };
    sandbox.globalThis = sandbox;
    win.window = win;
    vm.runInNewContext(`${pbrSrc}\nglobalThis.__PBR__ = KoinoniaVisualPBR;`, sandbox, { filename: 'v225-pbr-vm.js' });
    return sandbox.__PBR__;
}

function loadMainIslandInVm({ enableCanvas2D = true } = {}) {
    const mock = createTrackingMockThree();
    const pbrSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-visual-pbr.js'), 'utf8'));
    const wmSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-world-map.js'), 'utf8'));
    const doc = { createElement: (tag) => createMockElement(tag, enableCanvas2D) };
    const win = {};
    const sandbox = {
        THREE: mock.THREE,
        window: win,
        document: doc,
        Math, Number, String, Boolean, Array, Object, Set, Map, Date, Float32Array, Uint16Array,
        console
    };
    sandbox.globalThis = sandbox;
    win.window = win;
    vm.runInNewContext(
        `${pbrSrc}\n${wmSrc}\nglobalThis.__OUT__ = { DEFAULT_ARCHIPELAGO_PLACES, createArchipelagoWorld, updateArchipelagoWorld, buildCampfireSeatingCircle, CAMPFIRE_SEAT_COUNT, disposeObjectTree };`,
        sandbox,
        { filename: 'v225-main-island-vm.js' }
    );
    return { ...sandbox.__OUT__, mock };
}

function loadObbySummitInVm({ enableCanvas2D = true } = {}) {
    const mock = createTrackingMockThree();
    const { THREE, rendererLog } = mock;
    const pbrSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-visual-pbr.js'), 'utf8'));
    const obbySrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-obby-core.js'), 'utf8')
        .replace(/import \* as THREE from '[^']+';/, 'const THREE = globalThis.__MOCK_THREE__;')
        .replace(/import \{ KoinoniaMobileControls \} from '[^']+';/, 'const KoinoniaMobileControls = null;')
        .replace(/import \{[^}]+\} from '\.\/koinonia-main-map-rig\.js[^']*';/g, '')
        .replace(/export function /g, 'function ')
        .replace(/export const /g, 'const ');
    const summitSrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-summit-trials.js'), 'utf8')
        .replace(/import \{ KoinoniaObbyEngine, formatSpeedrunMs \} from '[^']+';/, '')
        .replace(/import \{[^}]+\} from '\.\/koinonia-main-map-rig\.js[^']*';/g, '')
        .replace(/export const /g, 'const ')
        .replace(/export function /g, 'function ');

    const body = createMockElement('BODY', enableCanvas2D);
    const createdById = new Map();
    const doc = {
        body,
        hidden: false,
        getElementById(id) { return createdById.get(id) || null; },
        createElement(tag) {
            const el = createMockElement(tag, enableCanvas2D);
            const origInnerDesc = Object.getOwnPropertyDescriptor(el, 'innerHTML');
            Object.defineProperty(el, 'innerHTML', {
                get() { return origInnerDesc.get.call(this); },
                set(v) {
                    origInnerDesc.set.call(this, v);
                    if (this.id) createdById.set(this.id, this);
                    if (String(v).includes('data-kob-canvas-host="1"')) {
                        const host = createMockElement('DIV', enableCanvas2D); host.setAttribute('data-kob-canvas-host', '1');
                        const hud = createMockElement('DIV', enableCanvas2D); hud.setAttribute('data-kob-hud', '1');
                        const toast = createMockElement('DIV', enableCanvas2D); toast.setAttribute('data-kob-toast', '1');
                        const modal = createMockElement('DIV', enableCanvas2D); modal.setAttribute('data-kob-modal-layer', '1');
                        this.children = [];
                        this.appendChild(host);
                        this.appendChild(hud);
                        this.appendChild(toast);
                        this.appendChild(modal);
                    }
                }
            });
            return el;
        }
    };
    const win = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 2,
        addEventListener() {},
        removeEventListener() {},
        requestAnimationFrame() { return 1; },
        cancelAnimationFrame() {},
        localStorage: { getItem: () => null, setItem: () => {} }
    };
    const sandbox = {
        __MOCK_THREE__: THREE,
        window: win,
        document: doc,
        performance: { now: () => 1000 },
        localStorage: win.localStorage,
        Math, Number, String, Boolean, Array, Object, Set, Map, Date, Float32Array, Uint16Array,
        setTimeout: () => 0,
        clearTimeout: () => {},
        fetch: async () => ({ ok: true, json: async () => ({ ok: true, entries: [] }) }),
        URLSearchParams,
        console
    };
    sandbox.globalThis = sandbox;
    win.window = win;
    vm.runInNewContext(
        `${pbrSrc}\n${obbySrc}\n${summitSrc}\nglobalThis.__EXPORTS__ = { KoinoniaObbyEngine, buildSummitObbyCourseDef, SUMMIT_TRIALS_COURSES, SUMMIT_TIERS };`,
        sandbox,
        { filename: 'v225-summit-vm.js' }
    );
    return { ...sandbox.__EXPORTS__, rendererLog, mock };
}

function loadDawnbreakInVm({ enableCanvas2D = true } = {}) {
    const mock = createTrackingMockThree();
    const pbrSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-visual-pbr.js'), 'utf8'));
    const rigSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-main-map-rig.js'), 'utf8'));
    const dbSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-dawnbreak-3d.js'), 'utf8'));
    const doc = {
        body: createMockElement('BODY', enableCanvas2D),
        hidden: false,
        createElement: (tag) => createMockElement(tag, enableCanvas2D),
        getElementById: () => null
    };
    const win = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 2,
        addEventListener() {},
        removeEventListener() {},
        requestAnimationFrame() { return 1; },
        cancelAnimationFrame() {},
        localStorage: { getItem: () => null, setItem: () => {} }
    };
    const sandbox = {
        THREE: mock.THREE,
        window: win,
        document: doc,
        performance: { now: () => 1000 },
        localStorage: win.localStorage,
        Math, Number, String, Boolean, Array, Object, Set, Map, Date, Float32Array, Uint16Array, Intl,
        setTimeout: () => 0,
        clearTimeout: () => {},
        console
    };
    sandbox.globalThis = sandbox;
    win.window = win;
    vm.runInNewContext(
        `${pbrSrc}\n${rigSrc}\n${dbSrc}\nglobalThis.__DB__ = { DawnbreakMissionEngine, KoinoniaDawnbreak3D };`,
        sandbox,
        { filename: 'v225-dawnbreak-vm.js' }
    );
    return { ...sandbox.__DB__, mock };
}

function segmentIntersectsBox3D(p0, p1, box) {
    let tmin = 0;
    let tmax = 1;
    for (const axis of ['x', 'y', 'z']) {
        const minK = 'min' + axis.toUpperCase();
        const maxK = 'max' + axis.toUpperCase();
        const d = p1[axis] - p0[axis];
        if (Math.abs(d) < 1e-8) {
            if (p0[axis] < box[minK] || p0[axis] > box[maxK]) return false;
        } else {
            let t1 = (box[minK] - p0[axis]) / d;
            let t2 = (box[maxK] - p0[axis]) / d;
            if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
            tmin = Math.max(tmin, t1);
            tmax = Math.min(tmax, t2);
            if (tmin > tmax) return false;
        }
    }
    return tmin <= tmax;
}

// =========================================================================
// 1. STORYBOOK ATMOSPHERE & TRIM HELPER PROOF (STANDARD / ECO / HEADLESS)
// =========================================================================
test('v225 — 1. applyStorybookIslandAtmosphereAndTrim runs in standard, eco & headless modes, animates 60 frames with zero NaN & disposes 100%', () => {
    const pbr = loadVisualPbrInVm({ enableCanvas2D: true });

    // Preserve all v211–v217 & v219 exports + expose v225 rollout helper
    assert.equal(pbr.VISUAL_PBR_VERSION, 211);
    assert.equal(pbr.STORYBOOK_PROTOTYPE_VERSION, 219);
    assert.equal(pbr.STORYBOOK_ROLLOUT_VERSION, 225);
    assert.equal(typeof pbr.createStorybookSurfaceMaps, 'function');
    assert.equal(typeof pbr.buildStorybookIslandPrototype, 'function');
    assert.equal(typeof pbr.applyStorybookIslandAtmosphereAndTrim, 'function');

    // 1A. Standard mode full accents + Manila sunset/night glow shift + 60-frame animation + 100% dispose
    const mockStd = createTrackingMockThree();
    const stdScene = new mockStd.THREE.Scene();
    const stdHandle = pbr.applyStorybookIslandAtmosphereAndTrim(mockStd.THREE, stdScene, {
        preset: 'main_island',
        graphicsMode: 'standard',
        isRestMode: false,
        timePhase: 'day'
    });
    assert.equal(stdHandle.version, 225);
    assert.equal(stdHandle.graphicsMode, 'standard');
    assert.ok(stdScene.children.includes(stdHandle.group), 'Helper mounts group onto scene');
    assert.ok(stdHandle.handles.stringLightsMesh && stdHandle.handles.stringLightsMesh.isInstancedMesh, 'String light bulbs use InstancedMesh');
    assert.ok(stdHandle.handles.contactShadowsMesh && stdHandle.handles.contactShadowsMesh.isInstancedMesh, 'Contact shadows batch in 1 InstancedMesh');
    assert.ok(stdHandle.stats.stringLightBulbCount >= 24, 'Standard mode builds catenary plaza string lights');
    assert.ok(stdHandle.stats.contactShadowCount >= 9, 'Standard mode places radial contact shadow discs');
    assert.ok(stdHandle.stats.satelliteIsletCount >= 4, 'Standard mode places outer satellite palm islets');

    // Sunset / Starry Rest Mode warms up string-light glow
    const dayGlow = stdHandle.handles.stringLightsMesh.material.emissiveIntensity;
    stdHandle.setTimeOfDay({ isRestMode: true, timePhase: 'night' });
    const nightGlow = stdHandle.handles.stringLightsMesh.material.emissiveIntensity;
    assert.ok(nightGlow > dayGlow, `Starry Rest / night glow (${nightGlow}) must exceed daylight glow (${dayGlow})`);

    // 60-frame animation loop: zero NaN & live sailboat/stream motion
    const boatY0 = stdHandle.handles.sailboatGroup.position.y;
    const streamOff0 = stdHandle.handles.surfaceMaps.streamWaterMap.offset.y;
    for (let f = 1; f <= 60; f += 1) {
        stdHandle.update(1 / 60, f / 60);
        assert.equal(Number.isNaN(stdHandle.handles.sailboatGroup.position.y), false);
        assert.equal(Number.isNaN(stdHandle.handles.sailboatGroup.rotation.z), false);
        assert.equal(Number.isNaN(stdHandle.handles.surfaceMaps.streamWaterMap.offset.y), false);
    }
    assert.notEqual(stdHandle.handles.sailboatGroup.position.y, boatY0, 'Pier sailboat must gently bob over 60 frames');
    assert.notEqual(stdHandle.handles.surfaceMaps.streamWaterMap.offset.y, streamOff0, 'Waterfall/stream UV must flow over 60 frames');

    // 1B. Eco mode skips non-essential islets & string-light bulbs for lean mobile draw calls
    const mockEco = createTrackingMockThree();
    const ecoScene = new mockEco.THREE.Scene();
    const ecoHandle = pbr.applyStorybookIslandAtmosphereAndTrim(mockEco.THREE, ecoScene, {
        preset: 'main_island',
        graphicsMode: 'eco'
    });
    assert.equal(ecoHandle.graphicsMode, 'eco');
    assert.equal(ecoHandle.stats.stringLightBulbCount, 0, 'Eco mode skips non-essential string-light bulbs');
    assert.equal(ecoHandle.stats.satelliteIsletCount, 0, 'Eco mode skips non-essential outer islets');
    assert.ok(ecoHandle.stats.drawCallHint < stdHandle.stats.drawCallHint, `Eco draw calls (${ecoHandle.stats.drawCallHint}) must be leaner than standard (${stdHandle.stats.drawCallHint})`);
    for (let f = 1; f <= 60; f += 1) ecoHandle.update(1 / 60, f / 60);

    // 1C. Headless zero-canvas mode
    const pbrHeadless = loadVisualPbrInVm({ enableCanvas2D: false });
    const mockHeadless = createTrackingMockThree();
    const headlessScene = new mockHeadless.THREE.Scene();
    const headlessHandle = pbrHeadless.applyStorybookIslandAtmosphereAndTrim(mockHeadless.THREE, headlessScene, {
        preset: 'main_island',
        graphicsMode: 'standard'
    });
    assert.equal(headlessHandle.handles.surfaceMaps.proceduralCanvasActive, false);
    for (let f = 1; f <= 60; f += 1) headlessHandle.update(1 / 60, f / 60);

    // 100% deterministic & idempotent dispose across all 3 modes
    stdHandle.dispose();
    stdHandle.dispose();
    assert.equal(stdScene.children.includes(stdHandle.group), false);
    assert.equal(mockStd.counts().undisposedGeo, 0);
    assert.equal(mockStd.counts().undisposedMat, 0);
    assert.equal(mockStd.counts().undisposedTex, 0);

    ecoHandle.dispose();
    assert.equal(mockEco.counts().undisposedGeo, 0);
    assert.equal(mockEco.counts().undisposedMat, 0);
    assert.equal(mockEco.counts().undisposedTex, 0);

    headlessHandle.dispose();
    assert.equal(mockHeadless.counts().undisposedGeo, 0);
    assert.equal(mockHeadless.counts().undisposedMat, 0);
    assert.equal(mockHeadless.counts().undisposedTex, 0);
});

// =========================================================================
// 2. MAIN ISLAND + ALL 3 SUMMIT COURSES + DAWNBREAK 5 BIOMES ROLLOUT PROOF
// =========================================================================
test('v225 — 2. Main Island, All 3 Summit Trials Courses & Dawnbreak 5 Biomes mount Storybook 3D cleanly with zero gameplay/physics/LOS regressions', () => {
    // 2A. Main Island (koinonia-world-map.js)
    const mi = loadMainIslandInVm({ enableCanvas2D: true });
    const miScene = new mi.mock.THREE.Scene();
    const islandGroup = new mi.mock.THREE.Group();
    miScene.add(islandGroup);

    const worldCtx = mi.createArchipelagoWorld({
        scene: miScene,
        islandGroup,
        hasScenicHorizon: true,
        ecoGraphics: false,
        isRestMode: false,
        timePhase: 'sunset'
    });
    assert.ok(worldCtx.storybookTrim, 'Main Island must mount storybookTrim');
    assert.ok(worldCtx.storybookMaps, 'Main Island must mount storybookMaps');
    assert.equal(worldCtx.storybookTrim.version, 225);
    assert.ok(worldCtx.palmFrondsInst && worldCtx.palmCoconutsInst, 'Main Island v216 sculpted palms preserved');

    // Verify 12-seat Burning Bush circle (0–11) & Sports Fest Grounds coordinates 100% untouched
    const circle = mi.buildCampfireSeatingCircle(mi.mock.THREE);
    assert.equal(mi.CAMPFIRE_SEAT_COUNT, 12);
    assert.equal(circle.seats.length, 12);
    const sportsPlace = mi.DEFAULT_ARCHIPELAGO_PLACES.find((p) => p.slug === 'sports-fest-grounds');
    assert.ok(sportsPlace && sportsPlace.mapX === -2.0 && sportsPlace.mapZ === 13.2, 'Sports Fest landmark coords must stay unchanged');

    for (let f = 1; f <= 60; f += 1) {
        mi.updateArchipelagoWorld(worldCtx, 1 / 60, f / 60, 'sports-fest-grounds');
    }
    assert.equal(Number.isNaN(worldCtx.storybookTrim.handles.sailboatGroup.position.y), false);
    worldCtx.dispose();
    assert.equal(worldCtx.storybookTrim, null, 'Main Island worldCtx.dispose() must clean up storybookTrim');
    assert.equal(worldCtx.storybookMaps, null, 'Main Island worldCtx.dispose() must clean up storybookMaps');

    // 2B. All 3 Summit Trials Courses across all 3 difficulty tiers
    const obbySrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-obby-core.js'), 'utf8');
    const obbyImports = obbySrc.match(/^\s*import\s+.+from\s+['"][^'"]+['"];?/gm) || [];
    assert.equal(obbyImports.length, 3, `koinonia-obby-core.js must keep exactly 3 static ESM imports (found ${obbyImports.length})`);

    const sm = loadObbySummitInVm({ enableCanvas2D: true });
    for (const course of sm.SUMMIT_TRIALS_COURSES) {
        assert.ok(course.visualTheme, `Course ${course.slug} must declare a Storybook visualTheme`);
        for (const tier of sm.SUMMIT_TIERS) {
            const def = sm.buildSummitObbyCourseDef(course.slug, tier.key);
            assert.equal(sm.KoinoniaObbyEngine.open(def, { skipBriefing: true }), true);
            assert.ok(sm.KoinoniaObbyEngine.storybookHandle, `${course.slug}/${tier.key} must mount storybookHandle`);
            for (let tick = 0; tick < 120; tick += 1) {
                sm.KoinoniaObbyEngine.stepSimulation(1 / 60);
            }
            assert.equal(sm.KoinoniaObbyEngine.runState.fallsCount, 0, `${course.slug}/${tier.key} must maintain v189 2.0s zero-fall stability`);
            sm.KoinoniaObbyEngine.dispose();
            assert.equal(sm.KoinoniaObbyEngine.storybookHandle, null, `${course.slug}/${tier.key} must dispose storybookHandle cleanly`);
        }
    }

    // 2C. Dawnbreak 5 Biomes (standard + eco + Day 7 LOS + all-30-days safety check)
    const dbVm = loadDawnbreakInVm({ enableCanvas2D: true });
    const representativeBiomeDays = [
        [1, 'harbor_port'],
        [7, 'open_sea_voyage'],
        [8, 'mountain_ridge'],
        [19, 'coral_lagoon'],
        [26, 'spire_terraces']
    ];
    for (const [dayNum, expectedRegion] of representativeBiomeDays) {
        const engStd = new dbVm.DawnbreakMissionEngine({
            THREE: dbVm.mock.THREE,
            dayDef: catalog.getSeasonDay(dayNum),
            graphicsMode: 'standard'
        });
        engStd.initScene({ width: 390, height: 844 });
        assert.equal(engStd.region, expectedRegion);
        assert.ok(engStd.storybookPolishHandle, `Dawnbreak Day ${dayNum} (${expectedRegion}) must mount storybookPolishHandle`);
        assert.ok(engStd.storybookMaps, `Dawnbreak Day ${dayNum} (${expectedRegion}) must mount storybookMaps`);
        for (let f = 0; f < 20; f += 1) engStd.step(1 / 60);
        assert.equal(Number.isNaN(engStd.playerPos.x), false);

        const engEco = new dbVm.DawnbreakMissionEngine({
            THREE: dbVm.mock.THREE,
            dayDef: catalog.getSeasonDay(dayNum),
            graphicsMode: 'eco'
        });
        engEco.initScene({ width: 390, height: 844 });
        assert.ok(engEco.storybookPolishHandle);
        assert.ok(
            engEco.storybookPolishHandle.stats.drawCallHint < engStd.storybookPolishHandle.stats.drawCallHint,
            `Dawnbreak ${expectedRegion} eco draw calls must be leaner than standard`
        );

        engStd.dispose();
        engEco.dispose();
        assert.equal(engStd.storybookPolishHandle, null);
        assert.equal(engStd.storybookMaps, null);
    }

    // Verify ALL 30 Dawnbreak days maintain clear spawn camera LOS & intact reachability after Storybook polish
    for (let day = 1; day <= 30; day += 1) {
        const eng = new dbVm.DawnbreakMissionEngine({
            THREE: dbVm.mock.THREE,
            dayDef: catalog.getSeasonDay(day),
            graphicsMode: 'standard'
        });
        eng.initScene({ width: 390, height: 844 });
        assert.ok(eng.storybookPolishHandle, `Day ${day} must mount storybookPolishHandle`);
        eng.cameraRig.update(eng.camera, 0, eng.playerPos);
        const cam = { x: eng.camera.position.x, y: eng.camera.position.y, z: eng.camera.position.z };
        const avatarTarget = { x: eng.playerPos.x, y: eng.playerPos.y + 1.0, z: eng.playerPos.z };
        for (const col of eng.solidColliders) {
            const blocked = segmentIntersectsBox3D(cam, avatarTarget, {
                minX: col.minX, maxX: col.maxX, minY: -1.0, maxY: col.maxY, minZ: col.minZ, maxZ: col.maxZ
            });
            assert.equal(blocked, false, `Day ${day} spawn camera LOS must stay clear of "${col.label}"`);
        }
        assert.equal(eng.layout.targets.length, 3, `Day ${day} must keep all 3 targets intact`);
        eng.dispose();
    }
});

// =========================================================================
// 3. PARITY & HYGIENE: fog-portal-v232, FAQ 225, NO preserveDrawingBuffer, 31 TABLES
// =========================================================================
test('v225 — 3. SW fog-portal-v232 parity, FAQ 225 sync, zero stale ?v=224, zero preserveDrawingBuffer: true, v189 CSS & exact 31 tables', async () => {
    const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const playHtml = fs.readFileSync(path.join(ROOT, 'public', 'play.html'), 'utf8');
    const playJoinHtml = fs.readFileSync(path.join(ROOT, 'public', 'play-join.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'index.html'), 'utf8');
    const faqJs = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'faq.js'), 'utf8');
    const ehCss = fs.readFileSync(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8');

    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v232';"), 'SW must use fog-portal-v232');
    assert.equal(sw.includes('?v=224'), false, 'SW must contain zero stale ?v=224 entries');
    assert.ok(sw.includes('/js/koinonia-visual-pbr.js?v=232'));
    assert.ok(sw.includes('/js/koinonia-world-map.js?v=232'));
    assert.ok(sw.includes('/js/koinonia-obby-core.js?v=232'));
    assert.ok(sw.includes('/js/koinonia-summit-trials.js?v=232'));
    assert.ok(sw.includes('/js/koinonia-dawnbreak-3d.js?v=232'));

    assert.equal(indexHtml.includes('?v=224'), false, 'index.html must contain zero stale ?v=224 refs');
    assert.equal(playHtml.includes('?v=224'), false, 'play.html must contain zero stale ?v=224 refs');
    assert.equal(playJoinHtml.includes('?v=224'), false, 'play-join.html must contain zero stale ?v=224 refs');

    // Zero stale ?v=224 and zero active preserveDrawingBuffer: true across public/js/*.js
    const jsDir = path.join(ROOT, 'public', 'js');
    for (const f of fs.readdirSync(jsDir).filter((n) => n.endsWith('.js'))) {
        const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
        assert.equal(src.includes('?v=224'), false, `public/js/${f} must not contain stale ?v=224`);
        const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
        assert.equal(/preserveDrawingBuffer\s*:\s*true/.test(codeOnly), false, `public/js/${f} must NOT set preserveDrawingBuffer: true`);
    }

    assert.equal(FAQ_ASSET_VERSION, '232');
    assert.ok(faqJs.includes('?v=232'));
    assert.ok(faqHtml.includes('Synced · v232'));
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must stay byte-synced with renderFaqPageHtml()');

    // v189 CSS guardrail intact
    const landIdx = ehCss.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0, 'Landscape media query must exist in ember-haven-3d.css');
    assert.equal(ehCss.slice(landIdx).includes('margin-left: auto'), false, 'v189 CSS guardrail: zero margin-left: auto after landscape media query');

    // Exact 31 koinonia_* SQLite tables under PRAGMA foreign_keys = ON
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v225-schema-'));
    const db = new sqlite3.Database(path.join(tmpDir, 'schema.sqlite'));
    try {
        await runSql(db, 'PRAGMA foreign_keys = ON');
        await runSql(db, 'CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)');
        await runSql(db, 'CREATE TABLE small_groups (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, leader_id INTEGER, meeting_schedule TEXT, venue TEXT, group_type TEXT, games_enabled INTEGER, created_at TEXT)');
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        const tables = await allSql(db, "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC");
        assert.equal(tables.length, 31, `Expected exact 31 koinonia_* tables, found ${tables.length}`);
    } finally {
        await new Promise((r) => db.close(() => r()));
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});
