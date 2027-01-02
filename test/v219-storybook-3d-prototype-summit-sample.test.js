'use strict';

/**
 * FOG Portal v219 — Storybook Archipelago 3D Art Direction Prototype
 * & Sky Ridge Run Summit Trials Sample Integration
 * test/v219-storybook-3d-prototype-summit-sample.test.js
 *
 * Covers:
 * 1. STORYBOOK_PROTOTYPE_VERSION = 219 (preserving 211–217), createStorybookSurfaceMaps()
 *    & buildStorybookIslandPrototype() in standard (256px), eco (128px) & headless fallback:
 *    - All key landmark groups (island base, mountain peak, lighthouse + waterfall + stream,
 *      chapel with bell-tower/cross, 2 cottages + fences, campfire + InstancedMesh string lights,
 *      pier + bobbing moored sailboat, 4–5 satellite palm islets, sculpted coconut palms,
 *      fluffy clouds, sky dome, soaring birds)
 *    - Eco mode trims prop density & string-light bulb counts vs standard
 *    - 60-frame animation loop cleanly advances stream flow, lighthouse beam, sailboat bob, clouds
 *    - 100% deterministic & idempotent GPU .dispose() cleanup
 * 2. Sky Ridge Run Summit Trials sample wiring:
 *    - Exact 3 top-level imports in koinonia-obby-core.js (zero new import lines -> v189 VM safe!)
 *    - sky-ridge-run tagged visualTheme: 'storybook-prototype' + subtle Storybook 3D Preview badge
 *    - Mounts storybookHandle cleanly in KoinoniaObbyEngine (and headless fallback when PBR absent)
 *    - Maintains v189 2.0s (120 ticks) zero-fall physics stability across all 3 tiers
 *    - Disposes storybookHandle cleanly on exit
 *    - Leaves harbor-crane-gauntlet (Course #2) & starlight-spire-climb (Course #3) untouched
 *      (storybookHandle === null)
 * 3. Release parity & non-negotiable guardrails:
 *    - fog-portal-v256 SW precache parity, FAQ_ASSET_VERSION = '223', Synced · v256 FAQ parity
 *    - Zero stale ?v=218 references across SW, HTML entrypoints, and ESM modules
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

function createTrackingMockThree() {
    const geos = new Set();
    const mats = new Set();
    const texs = new Set();
    const rendererLog = { disposed: 0, contextLost: 0, renders: 0 };

    class Vector3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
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
        set(v) { this.hex = v; return this; }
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
        getX(i) { return ((i % 3) - 1) * 10; }
        getY(i) { return (Math.floor(i / 3) - 1) * 10; }
        setZ() {}
    }
    class Geometry {
        constructor(...args) {
            this.args = args;
            this.attributes = {
                position: new BufferAttribute(new Float32Array(27), 3)
            };
            this.userData = {};
            this.disposed = false;
            geos.add(this);
        }
        setAttribute(k, v) { this.attributes[k] = v; return this; }
        getAttribute(k) { return this.attributes[k]; }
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
    class PerspectiveCamera extends Object3D {
        constructor(fov, aspect, near, far) {
            super();
            this.fov = fov; this.aspect = aspect; this.near = near; this.far = far;
        }
        updateProjectionMatrix() {}
    }
    class FogExp2 { constructor(c, d) { this.color = c; this.density = d; } }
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
        Color,
        Object3D,
        Scene,
        Group,
        Mesh,
        InstancedMesh,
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
        RingGeometry: Geometry,
        CircleGeometry: Geometry,
        PlaneGeometry: Geometry,
        OctahedronGeometry: Geometry,
        DodecahedronGeometry: Geometry,
        MeshStandardMaterial: Material,
        MeshBasicMaterial: Material,
        HemisphereLight: Object3D,
        DirectionalLight: Object3D,
        PointLight: Object3D,
        BackSide: 1,
        DoubleSide: 2,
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
        fillRect() {},
        strokeRect() {},
        clearRect() {},
        fillText() {},
        beginPath() {},
        closePath() {},
        moveTo() {},
        lineTo() {},
        arc() {},
        ellipse() {},
        fill() {},
        stroke() {},
        save() {},
        restore() {},
        translate() {},
        rotate() {},
        scale() {},
        createLinearGradient() {
            return { addColorStop() {} };
        },
        createRadialGradient() {
            return { addColorStop() {} };
        }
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
    const pbrSrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-visual-pbr.js'), 'utf8')
        .replace(/export default [^;]+;/g, '')
        .replace(/\bexport\s+(const|function)\s+/g, '$1 ');

    const doc = enableCanvas2D
        ? { createElement: (tag) => createMockElement(tag, true) }
        : { createElement: (tag) => createMockElement(tag, false) };
    const win = {};
    const sandbox = {
        window: win,
        document: doc,
        Math, Number, String, Boolean, Array, Object, Set, Map, Date, Float32Array, Uint16Array,
        console
    };
    sandbox.globalThis = sandbox;
    win.window = win;

    vm.runInNewContext(
        `${pbrSrc}\nglobalThis.__PBR__ = KoinoniaVisualPBR;`,
        sandbox,
        { filename: 'v219-pbr-vm.js' }
    );
    return sandbox.__PBR__;
}

function loadObbySummitInVm({ attachVisualPBR = true, enableCanvas2D = true } = {}) {
    const mock = createTrackingMockThree();
    const { THREE, rendererLog } = mock;
    const pbrSrc = attachVisualPBR
        ? fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-visual-pbr.js'), 'utf8')
            .replace(/export default [^;]+;/g, '')
            .replace(/\bexport\s+(const|function)\s+/g, '$1 ')
        : '';

    // Exact same 3-import strip pattern as v189 loadSummitObbyVm()!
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
        `${pbrSrc}\n${obbySrc}\n${summitSrc}\nglobalThis.__EXPORTS__ = { KoinoniaObbyEngine, KoinoniaObbyCore, buildSummitObbyCourseDef, SUMMIT_TRIALS_COURSES, SUMMIT_TIERS, KoinoniaSummitTrials };`,
        sandbox,
        { filename: 'v219-obby-summit-vm.js' }
    );

    return { ...sandbox.__EXPORTS__, rendererLog, mock };
}

// =========================================================================
// 1. STORYBOOK ARCHIPELAGO 3D ENGINE (VERSIONS, MAPS, LANDMARKS, ECO, DISPOSE)
// =========================================================================
test('v219 — 1. Storybook 3D Engine: versions 211–217 & 219, surface maps, all landmarks (standard/eco/headless), 60-frame update & 100% dispose', () => {
    const pbr = loadVisualPbrInVm({ enableCanvas2D: true });

    // Preserve 211–217 + expose STORYBOOK_PROTOTYPE_VERSION = 219
    assert.equal(pbr.VISUAL_PBR_VERSION, 211);
    assert.equal(pbr.LIVING_WORLD_VERSION, 212);
    assert.equal(pbr.WEEK2_PBR_VERSION, 213);
    assert.equal(pbr.WEEK3_PBR_VERSION, 214);
    assert.equal(pbr.WEEK4_PBR_VERSION, 215);
    assert.equal(pbr.BUILD_PROJECTS_PBR_VERSION, 216);
    assert.equal(pbr.BUILD_SHOWCASE_PBR_VERSION, 217);
    assert.equal(pbr.STORYBOOK_PROTOTYPE_VERSION, 219);
    assert.equal(typeof pbr.createStorybookSurfaceMaps, 'function');
    assert.equal(typeof pbr.buildStorybookIslandPrototype, 'function');

    // 1A. createStorybookSurfaceMaps() in standard (256px) and eco (128px)
    const mockStdMaps = createTrackingMockThree();
    const stdMaps = pbr.createStorybookSurfaceMaps(mockStdMaps.THREE, { graphicsMode: 'standard' });
    assert.equal(stdMaps.version, 219);
    assert.equal(stdMaps.texSize, 256);
    assert.equal(stdMaps.proceduralCanvasActive, true);
    for (const key of ['sunlitGrassMap', 'warmSandMap', 'storybookPlasterMap', 'terracottaRoofMap', 'streamWaterMap', 'contactShadowMap']) {
        assert.ok(stdMaps[key], `standard surfaceMaps.${key} must be created`);
    }
    stdMaps.dispose();
    stdMaps.dispose(); // idempotent
    assert.equal(mockStdMaps.counts().undisposedTex, 0, 'All standard Storybook textures must dispose cleanly');

    const mockEcoMaps = createTrackingMockThree();
    const ecoMaps = pbr.createStorybookSurfaceMaps(mockEcoMaps.THREE, { ecoGraphics: true });
    assert.equal(ecoMaps.texSize, 128);
    assert.equal(ecoMaps.graphicsMode, 'eco');
    ecoMaps.dispose();
    assert.equal(mockEcoMaps.counts().undisposedTex, 0, 'All eco Storybook textures must dispose cleanly');

    // 1B. Headless zero-canvas fallback
    const pbrHeadless = loadVisualPbrInVm({ enableCanvas2D: false });
    const mockHeadless = createTrackingMockThree();
    const headlessMaps = pbrHeadless.createStorybookSurfaceMaps(mockHeadless.THREE, { graphicsMode: 'standard' });
    assert.equal(headlessMaps.proceduralCanvasActive, false);
    assert.equal(headlessMaps.sunlitGrassMap, null);
    assert.equal(headlessMaps.contactShadowMap, null);
    headlessMaps.dispose();

    const headlessProto = pbrHeadless.buildStorybookIslandPrototype(mockHeadless.THREE, { graphicsMode: 'standard' });
    assert.equal(headlessProto.version, 219);
    for (let f = 0; f < 10; f += 1) headlessProto.update(f / 60, 1 / 60);
    headlessProto.dispose();
    const hCounts = mockHeadless.counts();
    assert.equal(hCounts.undisposedGeo, 0, 'Headless prototype must dispose 100% of geometries');
    assert.equal(hCounts.undisposedMat, 0, 'Headless prototype must dispose 100% of materials');
    assert.equal(hCounts.undisposedTex, 0, 'Headless prototype must dispose 100% of textures');

    // 1C. Full buildStorybookIslandPrototype() in Standard vs Eco modes + 60-frame animation + 100% GPU cleanup
    const mockStd = createTrackingMockThree();
    const stdScene = new mockStd.THREE.Scene();
    const protoStd = pbr.buildStorybookIslandPrototype(mockStd.THREE, { graphicsMode: 'standard', isRestMode: false });
    stdScene.add(protoStd.group);

    assert.equal(protoStd.version, 219);
    assert.equal(protoStd.graphicsMode, 'standard');
    const h = protoStd.handles;
    for (const key of [
        'surfaceMaps', 'skyDomeMesh', 'islandBaseGroup', 'mountainGroup',
        'lighthouseWaterfallGroup', 'lighthouseBeamPivot', 'villageGroup',
        'chapelGroup', 'cottagesGroup', 'campfireGroup', 'stringLightsMesh',
        'pierSailboatGroup', 'mooredSailboatGroup', 'satelliteIsletsGroup',
        'floraGroup', 'shrubMesh', 'cloudsGroup', 'birdsHandle'
    ]) {
        assert.ok(h[key], `Expected Storybook handle "${key}" to exist`);
    }
    assert.equal(h.cottagesGroup.children.length, 2, 'Village must include 2 cozy cottages');
    assert.equal(h.stringLightsMesh.isInstancedMesh, true, 'Festival string lights must use InstancedMesh');
    assert.equal(protoStd.stats.satelliteIsletCount, 5, 'Standard mode builds 5 turquoise-ringed satellite islets');
    assert.ok(protoStd.stats.palmCount >= 14, `Expected sculpted coconut palms across main island & islets (got ${protoStd.stats.palmCount})`);

    // Animate 60 frames cleanly and confirm live motion
    const beamBefore = h.lighthouseBeamPivot.rotation.y;
    const streamBefore = h.surfaceMaps.streamWaterMap.offset.y;
    const boatBeforeY = h.mooredSailboatGroup.position.y;
    const cloudBeforeX = h.cloudsGroup.children[0].position.x;
    for (let f = 1; f <= 60; f += 1) {
        protoStd.update(f / 60, 1 / 60);
    }
    assert.notEqual(h.lighthouseBeamPivot.rotation.y, beamBefore, 'Lighthouse beam must rotate over 60 frames');
    assert.notEqual(h.surfaceMaps.streamWaterMap.offset.y, streamBefore, 'Waterfall/stream UV must flow over 60 frames');
    assert.notEqual(h.mooredSailboatGroup.position.y, boatBeforeY, 'Moored sailboat must bob over 60 frames');
    assert.notEqual(h.cloudsGroup.children[0].position.x, cloudBeforeX, 'Sunlit clouds must drift over 60 frames');

    // Eco mode trims prop density & string-light bulbs
    const mockEco = createTrackingMockThree();
    const protoEco = pbr.buildStorybookIslandPrototype(mockEco.THREE, { ecoGraphics: true, isRestMode: true });
    assert.equal(protoEco.graphicsMode, 'eco');
    assert.equal(protoEco.stats.satelliteIsletCount, 4, 'Eco mode builds 4 satellite islets');
    assert.ok(protoEco.stats.stringLightBulbCount < protoStd.stats.stringLightBulbCount, 'Eco mode trims string-light bulb count');
    assert.ok(protoEco.stats.cloudCount < protoStd.stats.cloudCount, 'Eco mode trims cloud count');
    assert.ok(protoEco.stats.shrubCount < protoStd.stats.shrubCount, 'Eco mode trims instanced flora count');
    for (let f = 1; f <= 60; f += 1) protoEco.update(f / 60, 1 / 60);

    // 100% GPU cleanup on both Standard & Eco (idempotent)
    protoStd.dispose();
    protoStd.dispose();
    assert.equal(stdScene.children.includes(protoStd.group), false, 'dispose() detaches Storybook group from scene');
    const stdCounts = mockStd.counts();
    assert.ok(stdCounts.totalGeo > 30 && stdCounts.totalMat > 15 && stdCounts.totalTex >= 7);
    assert.equal(stdCounts.undisposedGeo, 0, `Standard dispose leaked ${stdCounts.undisposedGeo} geometries`);
    assert.equal(stdCounts.undisposedMat, 0, `Standard dispose leaked ${stdCounts.undisposedMat} materials`);
    assert.equal(stdCounts.undisposedTex, 0, `Standard dispose leaked ${stdCounts.undisposedTex} textures`);

    protoEco.dispose();
    const ecoCounts = mockEco.counts();
    assert.equal(ecoCounts.undisposedGeo, 0, `Eco dispose leaked ${ecoCounts.undisposedGeo} geometries`);
    assert.equal(ecoCounts.undisposedMat, 0, `Eco dispose leaked ${ecoCounts.undisposedMat} materials`);
    assert.equal(ecoCounts.undisposedTex, 0, `Eco dispose leaked ${ecoCounts.undisposedTex} textures`);
});

// =========================================================================
// 2. SKY RIDGE RUN SAMPLE WIRING, ZERO EXTRA IMPORTS & v189 PHYSICS PARITY
// =========================================================================
test('v219 — 2. Sky Ridge Run mounts storybookHandle with zero extra obby imports, v189 zero-fall physics across 3 tiers & leaves Courses #2-#3 untouched', () => {
    // CRITICAL VM GUARDRAIL: koinonia-obby-core.js must have EXACTLY the 3 original top-level imports
    const obbySrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-obby-core.js'), 'utf8');
    const importLines = obbySrc.match(/^\s*import\s+.+from\s+['"][^'"]+['"];?/gm) || [];
    assert.equal(importLines.length, 3, `koinonia-obby-core.js MUST keep exactly 3 top-level imports (found ${importLines.length})`);
    assert.equal(obbySrc.includes('koinonia-visual-pbr.js'), false, 'koinonia-obby-core.js must NOT import koinonia-visual-pbr.js directly');
    assert.ok(obbySrc.includes('window.KoinoniaVisualPBR'), 'koinonia-obby-core.js accesses Storybook builder via window.KoinoniaVisualPBR');

    const { KoinoniaObbyEngine, buildSummitObbyCourseDef, SUMMIT_TRIALS_COURSES, SUMMIT_TIERS, KoinoniaSummitTrials, rendererLog } = loadObbySummitInVm({ attachVisualPBR: true });

    // Course metadata check: sky-ridge-run keeps storybook-prototype; Courses #2-#3 rolled out in v225
    const skyCourse = SUMMIT_TRIALS_COURSES.find((c) => c.slug === 'sky-ridge-run');
    const harborCourse = SUMMIT_TRIALS_COURSES.find((c) => c.slug === 'harbor-crane-gauntlet');
    const starCourse = SUMMIT_TRIALS_COURSES.find((c) => c.slug === 'starlight-spire-climb');
    assert.equal(skyCourse.visualTheme, 'storybook-prototype');
    assert.equal(skyCourse.summitFormat, 'alpine-zigzag');
    assert.equal(harborCourse.visualTheme, 'storybook-regatta');
    assert.equal(starCourse.visualTheme, 'storybook-courtyard');

    // Course card renders subtle Storybook 3D Preview badge on Sky Ridge Run only
    KoinoniaSummitTrials.open({});
    const hubHtml = KoinoniaSummitTrials.overlayEl.innerHTML;
    assert.ok(hubHtml.includes('Storybook 3D Preview'), 'Sky Ridge Run card must display subtle Storybook 3D Preview badge');
    assert.equal((hubHtml.match(/Storybook 3D Preview/g) || []).length, 1, 'Badge must appear ONLY on Sky Ridge Run card');
    KoinoniaSummitTrials.dispose();

    // Verify Sky Ridge Run across ALL 3 tiers (casual, skilled, master)
    for (const tier of SUMMIT_TIERS) {
        const def = buildSummitObbyCourseDef('sky-ridge-run', tier.key);
        assert.equal(def.visualTheme, 'storybook-prototype');
        assert.equal(KoinoniaObbyEngine.open(def, { skipBriefing: true }), true);
        assert.ok(KoinoniaObbyEngine.storybookHandle, `sky-ridge-run/${tier.key} must mount storybookHandle`);
        assert.equal(KoinoniaObbyEngine.storybookHandle.version, 219);
        assert.ok(KoinoniaObbyEngine.scene.children.includes(KoinoniaObbyEngine.storybookHandle.group));

        // Verify playable platforms styled with Storybook visuals without changing coordinates/dimensions
        const startPlat = KoinoniaObbyEngine.world.platforms.find((p) => p.id === 'start');
        assert.ok(startPlat && startPlat.mesh.userData.storybookStyled === true);
        assert.equal(startPlat.x, 0);
        assert.equal(startPlat.y, 0);
        assert.equal(startPlat.z, 0);
        assert.equal(startPlat.w, 6.4);
        assert.equal(startPlat.h, 1.0);
        assert.equal(startPlat.d, 6.4);

        // v189 2.0s (120 ticks) zero-input physics stability
        const beamStart = KoinoniaObbyEngine.storybookHandle.handles.lighthouseBeamPivot.rotation.y;
        for (let tick = 0; tick < 120; tick += 1) {
            KoinoniaObbyEngine.stepSimulation(1 / 60);
        }
        assert.equal(KoinoniaObbyEngine.runState.fallsCount, 0, `sky-ridge-run/${tier.key} must maintain 0 falls after 2.0s idle`);
        assert.equal(KoinoniaObbyEngine.world.grounded, true);
        assert.ok(Math.abs(KoinoniaObbyEngine.world.playerGroup.position.y - 0.5) < 0.05);
        assert.notEqual(KoinoniaObbyEngine.storybookHandle.handles.lighthouseBeamPivot.rotation.y, beamStart, 'Obby loop must animate storybookHandle');

        const prevDisposed = rendererLog.disposed;
        KoinoniaObbyEngine.dispose();
        assert.equal(KoinoniaObbyEngine.storybookHandle, null, 'dispose() must clean up and null storybookHandle');
        assert.equal(rendererLog.disposed, prevDisposed + 1);
    }

    // Verify Courses #2 (harbor-crane-gauntlet) and #3 (starlight-spire-climb) mount full v225 Storybook 3D presets cleanly!
    for (const [slug, expectedTheme] of [['harbor-crane-gauntlet', 'storybook-regatta'], ['starlight-spire-climb', 'storybook-courtyard']]) {
        const def = buildSummitObbyCourseDef(slug, 'casual');
        assert.equal(def.visualTheme, expectedTheme);
        assert.equal(KoinoniaObbyEngine.open(def, { skipBriefing: true }), true);
        assert.ok(KoinoniaObbyEngine.storybookHandle, `${slug} must mount v225 Storybook handle`);
        assert.equal(KoinoniaObbyEngine.storybookHandle.version, 225);
        for (let tick = 0; tick < 60; tick += 1) KoinoniaObbyEngine.stepSimulation(1 / 60);
        assert.equal(KoinoniaObbyEngine.runState.fallsCount, 0);
        KoinoniaObbyEngine.dispose();
        assert.equal(KoinoniaObbyEngine.storybookHandle, null);
    }

    // Verify zero-crash headless fallback when window.KoinoniaVisualPBR is NOT attached
    const headlessVm = loadObbySummitInVm({ attachVisualPBR: false });
    const skyDef = headlessVm.buildSummitObbyCourseDef('sky-ridge-run', 'casual');
    assert.equal(headlessVm.KoinoniaObbyEngine.open(skyDef, { skipBriefing: true }), true);
    assert.equal(headlessVm.KoinoniaObbyEngine.storybookHandle, null);
    for (let tick = 0; tick < 120; tick += 1) headlessVm.KoinoniaObbyEngine.stepSimulation(1 / 60);
    assert.equal(headlessVm.KoinoniaObbyEngine.runState.fallsCount, 0);
    headlessVm.KoinoniaObbyEngine.dispose();
});

// =========================================================================
// 3. PARITY: fog-portal-v256, FAQ v219, ZERO STALE ?v=218, CSS & 31 TABLES
// =========================================================================
test('v219 — 3. SW fog-portal-v256 parity, FAQ v219 sync, zero stale ?v=218 ESM refs, v189 CSS rule & exact 31 koinonia_* tables', async () => {
    const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const playHtml = fs.readFileSync(path.join(ROOT, 'public', 'play.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'index.html'), 'utf8');
    const faqJs = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'faq.js'), 'utf8');
    const ehCss = fs.readFileSync(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8');

    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v256';"), 'SW must use fog-portal-v256');
    assert.equal(sw.includes('?v=218'), false, 'SW must contain zero stale ?v=218 entries');
    assert.ok(sw.includes('/js/koinonia-visual-pbr.js?v=256'));
    assert.ok(sw.includes('/js/koinonia-obby-core.js?v=256'));
    assert.ok(sw.includes('/js/koinonia-summit-trials.js?v=256'));
    assert.equal(indexHtml.includes('?v=218'), false, 'index.html must contain zero stale ?v=218 refs');
    assert.equal(playHtml.includes('?v=218'), false, 'play.html must contain zero stale ?v=218 refs');

    // Zero stale ?v=218 across all public/js/*.js modules
    const jsDir = path.join(ROOT, 'public', 'js');
    for (const f of fs.readdirSync(jsDir).filter((n) => n.endsWith('.js'))) {
        const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
        assert.equal(src.includes('?v=218'), false, `public/js/${f} must not contain stale ?v=218`);
    }

    assert.equal(FAQ_ASSET_VERSION, '256');
    assert.ok(faqJs.includes('?v=256'));
    assert.ok(faqHtml.includes('Synced · v256'));
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must stay byte-synced with renderFaqPageHtml()');

    // v189 CSS guardrail intact
    const landIdx = ehCss.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0, 'Landscape media query must exist in ember-haven-3d.css');
    assert.equal(ehCss.slice(landIdx).includes('margin-left: auto'), false, 'v189 CSS guardrail: zero margin-left: auto after landscape media query');

    // Exact 31 koinonia_* SQLite tables under PRAGMA foreign_keys = ON
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v219-schema-'));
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
