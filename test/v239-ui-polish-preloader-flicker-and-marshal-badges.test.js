'use strict';

/**
 * FOG Portal v239 — UX Polish, Sunlit Preloader & Anti-Flicker Performance Fix,
 * Dawnbreak / Builders Bay / Main Map HUD Polish, Leader Controls Chat & Badges Tab,
 * Avatar Neck-Ring Removal & Marshal-Style Chest Medal Pins, and fog-portal-v252 Parity
 *
 * test/v239-ui-polish-preloader-flicker-and-marshal-badges.test.js
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const sqlite3 = require('sqlite3');

const ROOT = path.resolve(__dirname, '..');
const { initEmberHavenSchema } = require(path.join(ROOT, 'lib', 'ember-haven-schema'));
const { initKoinoniaSchema } = require(path.join(ROOT, 'lib', 'koinonia-schema'));
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require(path.join(ROOT, 'lib', 'help-faq'));
const KoinoniaAvatar = require(path.join(ROOT, 'public', 'js', 'koinonia-avatar.js'));
const KoinoniaAvatarIcons = require(path.join(ROOT, 'public', 'js', 'koinonia-avatar-icons.js'));

function stripEsm(src) {
    return src
        .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
        .replace(/\bexport\s+default\s+[^;]+;/g, '')
        .replace(/\bexport\s+(const|let|var|function|class)\s+/g, '$1 ');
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
    const counters = {
        geoCreated: 0,
        matCreated: 0,
        texCreated: 0,
        ringGeoCreated: 0,
        coneGeoCreated: 0,
        torusGeoCreated: 0
    };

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

    class Color {
        constructor(v = 0xffffff) { this.hex = v; this.r = 1; this.g = 1; this.b = 1; }
        setHex(v) { this.hex = v; return this; }
        set(v) { this.hex = v; return this; }
        copy(c) { if (c) { this.hex = c.hex; } return this; }
        lerp() { return this; }
        clone() { return new Color(this.hex); }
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
        remove(...objs) {
            for (const o of objs) {
                const idx = this.children.indexOf(o);
                if (idx >= 0) {
                    this.children.splice(idx, 1);
                    if (o && o.parent === this) o.parent = null;
                }
            }
            return this;
        }
        updateMatrix() {
            this.matrix = { x: this.position.x, y: this.position.y, z: this.position.z };
        }
        lookAt() {}
        traverse(fn) {
            fn(this);
            for (const c of this.children) {
                if (c && typeof c.traverse === 'function') c.traverse(fn);
            }
        }
    }

    class Scene extends Object3D {
        constructor() { super(); this.background = null; this.fog = null; }
    }
    class Group extends Object3D {}

    class HemisphereLight extends Object3D {
        constructor(sky = 0xffffff, ground = 0x444444, intensity = 1) {
            super();
            this.color = new Color(sky);
            this.groundColor = new Color(ground);
            this.intensity = intensity;
        }
    }

    class DirectionalLight extends Object3D {
        constructor(hex = 0xffffff, intensity = 1) {
            super();
            this.color = new Color(hex);
            this.intensity = intensity;
            this.shadow = {
                mapSize: { width: 512, height: 512 },
                camera: {
                    left: -10, right: 10, top: 10, bottom: -10, near: 0.5, far: 500,
                    updateProjectionMatrix() {}
                },
                bias: 0,
                normalBias: 0
            };
        }
    }

    class PointLight extends Object3D {
        constructor(hex = 0xffffff, intensity = 1, distance = 0) {
            super();
            this.color = new Color(hex);
            this.intensity = intensity;
            this.distance = distance;
        }
    }

    class FogExp2 {
        constructor(hex, density) { this.color = new Color(hex); this.density = density; }
    }

    class BufferAttribute {
        constructor(arr, itemSize) {
            this.array = arr;
            this.itemSize = itemSize || 3;
            this.count = arr ? Math.floor(arr.length / (itemSize || 3)) : 0;
        }
        getX(i) { return this.array && this.array.length > i * 3 ? this.array[i * 3] : 0; }
        getY(i) { return this.array && this.array.length > i * 3 + 1 ? this.array[i * 3 + 1] : 0; }
        getZ(i) { return this.array && this.array.length > i * 3 + 2 ? this.array[i * 3 + 2] : 0; }
        setX(i, v) { if (this.array) this.array[i * 3] = v; }
        setY(i, v) { if (this.array) this.array[i * 3 + 1] = v; }
        setZ(i, v) { if (this.array) this.array[i * 3 + 2] = v; }
        setXYZ(i, x, y, z) {
            if (!this.array) return;
            this.array[i * 3] = x; this.array[i * 3 + 1] = y; this.array[i * 3 + 2] = z;
        }
    }

    class Geometry {
        constructor(...args) {
            this.geoType = 'Geometry';
            this.args = args;
            this.attributes = { position: new BufferAttribute(new Float32Array(180), 3) };
            this.disposed = false;
            counters.geoCreated += 1;
            geos.add(this);
        }
        setAttribute(k, v) { this.attributes[k] = v; return this; }
        getAttribute(k) { return this.attributes[k]; }
        scale() { return this; }
        rotateX() { return this; }
        computeVertexNormals() {}
        dispose() {
            assert.equal(this.disposed, false, `Geometry (${this.geoType}) must never be double-disposed`);
            this.disposed = true;
        }
    }

    class TorusGeometry extends Geometry {
        constructor(...args) {
            super(...args);
            this.geoType = 'TorusGeometry';
            counters.torusGeoCreated += 1;
        }
    }

    class RingGeometry extends Geometry {
        constructor(...args) {
            super(...args);
            this.geoType = 'RingGeometry';
            counters.ringGeoCreated += 1;
        }
    }

    class ConeGeometry extends Geometry {
        constructor(...args) {
            super(...args);
            this.geoType = 'ConeGeometry';
            counters.coneGeoCreated += 1;
        }
    }

    class CatmullRomCurve3 {
        constructor(pts = []) { this.points = pts; }
    }

    class Material {
        constructor(opts = {}) {
            Object.assign(this, opts);
            this.color = new Color(opts.color !== undefined ? opts.color : 0xffffff);
            this.emissive = new Color(opts.emissive !== undefined ? opts.emissive : 0x000000);
            this.disposed = false;
            counters.matCreated += 1;
            mats.add(this);
        }
        dispose() {
            assert.equal(this.disposed, false, 'Material must never be double-disposed');
            this.disposed = true;
        }
    }

    class CanvasTexture {
        constructor(canvas) {
            this.canvas = canvas;
            this.repeat = { x: 1, y: 1, set(rx, ry) { this.x = rx; this.y = ry; } };
            this.offset = { x: 0, y: 0, set(ox, oy) { this.x = ox; this.y = oy; } };
            this.anisotropy = 1;
            this.needsUpdate = false;
            this.disposed = false;
            counters.texCreated += 1;
            texs.add(this);
        }
        dispose() {
            assert.equal(this.disposed, false, 'Texture must never be double-disposed');
            this.disposed = true;
        }
    }

    class Mesh extends Object3D {
        constructor(geometry, material) {
            super();
            this.geometry = geometry;
            this.material = material;
            this.isMesh = true;
        }
    }
    class Points extends Mesh {}
    class Sprite extends Object3D {
        constructor(material) { super(); this.material = material; }
    }
    class InstancedMesh extends Mesh {
        constructor(geometry, material, count) {
            super(geometry, material);
            this.count = count;
            this.isInstancedMesh = true;
            this.instanceMatrix = { needsUpdate: false };
            this.instanceColor = { needsUpdate: false };
            this._matrices = new Array(count);
        }
        setMatrixAt(i, m) { this._matrices[i] = m; }
        setColorAt() {}
    }

    class WebGLRenderer {
        constructor(opts = {}) {
            assert.notEqual(opts.preserveDrawingBuffer, true, 'WebGLRenderer must never set preserveDrawingBuffer: true');
            this.shadowMap = { enabled: false, type: null };
            this.toneMapping = null;
            this.toneMappingExposure = 1.0;
            this.outputColorSpace = null;
            this.domElement = { tagName: 'CANVAS' };
        }
        setPixelRatio() {}
        setSize() {}
        render() {}
        dispose() { this.disposed = true; }
        forceContextLoss() {}
    }

    const THREE = {
        Vector3, Euler, Color, Object3D, Scene, Group, Mesh, Points, Sprite, InstancedMesh,
        HemisphereLight, DirectionalLight, PointLight, FogExp2, CanvasTexture, CatmullRomCurve3,
        WebGLRenderer,
        BufferAttribute, Float32BufferAttribute: BufferAttribute,
        BufferGeometry: Geometry, BoxGeometry: Geometry, CylinderGeometry: Geometry,
        SphereGeometry: Geometry, ConeGeometry, TorusGeometry,
        RingGeometry, CircleGeometry: Geometry, PlaneGeometry: Geometry,
        OctahedronGeometry: Geometry, DodecahedronGeometry: Geometry, IcosahedronGeometry: Geometry,
        TubeGeometry: Geometry,
        MeshStandardMaterial: Material, MeshBasicMaterial: Material,
        PointsMaterial: Material, SpriteMaterial: Material,
        BackSide: 1, DoubleSide: 2, AdditiveBlending: 2, RepeatWrapping: 1000,
        SRGBColorSpace: 'srgb',
        ACESFilmicToneMapping: 4,
        PCFShadowMap: 1,
        PCFSoftShadowMap: 2
    };

    return {
        THREE,
        counters,
        counts() {
            let undisposedGeo = 0;
            let undisposedMat = 0;
            let undisposedTex = 0;
            for (const g of geos) if (!g.disposed) undisposedGeo += 1;
            for (const m of mats) if (!m.disposed) undisposedMat += 1;
            for (const t of texs) if (!t.disposed) undisposedTex += 1;
            return { undisposedGeo, undisposedMat, undisposedTex };
        }
    };
}

function createMockCanvasTracker() {
    let canvasAllocations = 0;
    const doc = {
        createElement: () => {
            canvasAllocations += 1;
            return {
                tagName: 'CANVAS',
                width: 256,
                height: 256,
                getContext: () => ({
                    fillStyle: '', strokeStyle: '', lineWidth: 1,
                    fillRect() {}, strokeRect() {}, clearRect() {}, fillText() {},
                    measureText(s) { return { width: String(s || '').length * 12 }; },
                    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {},
                    arc() {}, ellipse() {}, fill() {}, stroke() {}, save() {}, restore() {},
                    createLinearGradient() { return { addColorStop() {} }; },
                    createRadialGradient() { return { addColorStop() {} }; }
                })
            };
        }
    };
    return { doc, getCanvasAllocations: () => canvasAllocations };
}

function loadPbrAndWorldInVm(THREE, { innerWidth = 390 } = {}) {
    const pbrSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-visual-pbr.js'), 'utf8'));
    const wmSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-world-map.js'), 'utf8'));
    const tracker = createMockCanvasTracker();
    const win = {
        innerWidth,
        matchMedia: (q) => ({ matches: String(q).includes('coarse') && innerWidth <= 900 }),
        KoinoniaAvatar
    };
    const sandbox = {
        THREE,
        window: win,
        document: tracker.doc,
        navigator: { maxTouchPoints: innerWidth <= 900 ? 5 : 0 },
        Math, Number, String, Boolean, Array, Object, Set, Map, WeakMap, Date, Float32Array, Uint16Array, console
    };
    sandbox.globalThis = sandbox;
    win.window = win;
    vm.runInNewContext(
        `${pbrSrc}\n${wmSrc}\nglobalThis.__OUT__ = { KoinoniaVisualPBR, createArchipelagoWorld, disposeObjectTree };`,
        sandbox,
        { filename: 'v239-pbr-world-vm.js' }
    );
    return { ...sandbox.__OUT__, getCanvasAllocations: tracker.getCanvasAllocations };
}

// ============================================================================
// 1. PRELOADER, ANTI-FLICKER & PERFORMANCE PROOF
// ============================================================================
test('1. Sunlit Preloader, Anti-Flicker Depth/PolygonOffset/Shadow Bias & Procedural Texture Caching Proof', () => {
    const ehSrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const dbSrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-dawnbreak-3d.js'), 'utf8');
    const bbSrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-builders-bay.js'), 'utf8');
    const ehCss = fs.readFileSync(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8');

    // 1A. Sunlit Preloader (#ehPreloader) wiring & fade-out on first rendered frame + safe fallback
    assert.ok(ehSrc.includes('id="ehPreloader"'), 'ember-haven-3d.js must render #ehPreloader overlay');
    assert.ok(ehSrc.includes('Preparing Koinonia Island...'), 'Preloader must show Preparing Koinonia Island... status');
    assert.ok(ehSrc.includes("this.showPreloader('Preparing Koinonia Island...');"), 'open() must show preloader immediately');
    assert.ok(ehSrc.includes('if (this._preloaderPending)'), 'startLoop() must hide preloader cleanly on first rendered frame');
    assert.ok(ehSrc.includes('this.preloaderFallbackTimer = setTimeout('), 'Preloader must guard against getting stuck via fallback timer');
    assert.ok(ehCss.includes('.eh-preloader') && ehCss.includes('.eh-preloader--fade-out'), 'CSS must style sunlit #ehPreloader and fade-out state');

    // 1B. Camera near-plane >= 0.35 & clean far-plane across Main Island, Dawnbreak, and Builders Bay
    const ehCamMatch = ehSrc.match(/new THREE\.PerspectiveCamera\(\s*46\s*,\s*window\.innerWidth\s*\/\s*Math\.max\(1,\s*window\.innerHeight\)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*\)/);
    assert.ok(ehCamMatch, 'Main Island PerspectiveCamera must be present');
    assert.ok(Number(ehCamMatch[1]) >= 0.35, `Main Island camera.near must be >= 0.35 (got ${ehCamMatch[1]})`);
    assert.ok(Number(ehCamMatch[2]) <= 340, `Main Island camera.far must stay tightened (got ${ehCamMatch[2]})`);

    const dbCamMatch = dbSrc.match(/new T\.PerspectiveCamera\([^,]+,[^,]+,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*\)/);
    assert.ok(dbCamMatch, 'Dawnbreak PerspectiveCamera must be present');
    assert.ok(Number(dbCamMatch[1]) >= 0.35, `Dawnbreak camera.near must be >= 0.35 (got ${dbCamMatch[1]})`);

    const bbCamMatch = bbSrc.match(/new T\.PerspectiveCamera\([^,]+,[^,]+,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*\)/);
    assert.ok(bbCamMatch, 'Builders Bay PerspectiveCamera must be present');
    assert.ok(Number(bbCamMatch[1]) >= 0.35, `Builders Bay camera.near must be >= 0.35 (got ${bbCamMatch[1]})`);

    // 1C. Shadow bias/normalBias tuning (-0.0012 / 0.05) + mobile texture cap + canvas/texture caching in Node VM
    const mock = createTrackingMockThree();
    const { THREE } = mock;
    const { KoinoniaVisualPBR: pbr, createArchipelagoWorld, disposeObjectTree, getCanvasAllocations } = loadPbrAndWorldInVm(THREE, { innerWidth: 390 });

    assert.equal(pbr.CRISP_SHADOW_CONFIG.bias, -0.0012, 'CRISP_SHADOW_CONFIG.bias must be -0.0012');
    assert.equal(pbr.CRISP_SHADOW_CONFIG.normalBias, 0.05, 'CRISP_SHADOW_CONFIG.normalBias must be 0.05');

    // Mobile cap forces <= 256px even if 512px/1024px is requested
    assert.equal(pbr.resolveProceduralTexSize({ texSize: 1024, isMobile: true }), 256, 'Mobile procedural canvas cap must clamp 1024px -> 256px');
    assert.equal(pbr.resolveProceduralTexSize({ texSize: 512, isMobile: true }), 256, 'Mobile procedural canvas cap must clamp 512px -> 256px');
    assert.equal(pbr.resolveProceduralTexSize({ graphicsMode: 'eco', isMobile: true }), 128, 'Eco mode keeps 128px canvases');

    // Concurrent calls reuse cached CanvasTextures (zero new textures, zero new canvases)
    pbr.clearProceduralTextureCache();
    const allocBeforeFirst = getCanvasAllocations();
    const firstMaps = pbr.createStorybookSurfaceMaps(THREE, { graphicsMode: 'standard', seed: 23901 });
    const allocAfterFirst = getCanvasAllocations();
    const texAfterFirst = mock.counters.texCreated;
    assert.equal(firstMaps.texSize, 256);
    assert.equal(firstMaps.fromCache, false);

    const secondMaps = pbr.createStorybookSurfaceMaps(THREE, { graphicsMode: 'standard', seed: 23901 });
    assert.equal(secondMaps.fromCache, true, 'Second concurrent call with same seed must reuse cached CanvasTextures');
    assert.equal(mock.counters.texCreated, texAfterFirst, 'Cached reuse must allocate ZERO new CanvasTextures');
    assert.equal(getCanvasAllocations(), allocAfterFirst, 'Cached reuse must allocate ZERO new 2D canvases');
    assert.equal(secondMaps.cobblestonePlazaMap, firstMaps.cobblestonePlazaMap);

    // Disposing first handle keeps second alive; disposing second frees all GPU textures cleanly
    firstMaps.dispose();
    assert.equal(secondMaps.cobblestonePlazaMap.disposed, false, 'Ref-counted disposal must keep texture alive while 2nd consumer holds ref');
    secondMaps.dispose();
    assert.equal(mock.counts().undisposedTex, 0, 'Final ref release must dispose 100% of CanvasTextures');

    // Re-entering after full unmount hits offscreen 2D canvas cache (no full 9-canvas repaint!)
    const allocBeforeRemount = getCanvasAllocations();
    const remountMaps = pbr.createStorybookSurfaceMaps(THREE, { graphicsMode: 'standard', seed: 23901 });
    assert.equal(remountMaps.canvasCacheHit, true, 'Re-mount after unmount must hit offscreen 2D canvas cache');
    assert.ok((getCanvasAllocations() - allocBeforeRemount) <= 1, 'Remount canvas cache hit must skip repainting all 9 surface canvases');
    remountMaps.dispose();
    assert.equal(mock.counts().undisposedTex, 0);

    // 1D. Coplanar plaza/walkway z-fighting fix verified in real Node VM world build
    const scene = new THREE.Scene();
    const islandGroup = new THREE.Group();
    scene.add(islandGroup);
    const worldCtx = createArchipelagoWorld({
        scene,
        islandGroup,
        hasScenicHorizon: true,
        ecoGraphics: false,
        isRestMode: false,
        timePhase: 'day'
    });

    assert.equal(worldCtx.plazaDisc.material.polygonOffset, true, 'CentralCobblestonePlazaDisc must enable polygonOffset');
    assert.equal(worldCtx.plazaDisc.material.polygonOffsetFactor, -1);
    assert.equal(worldCtx.plazaCurbRing.material.polygonOffset, true, 'PlazaBeveledSandstoneCurb must enable polygonOffset');
    assert.equal(worldCtx.curbedWalkwaysInst.material.polygonOffset, true, 'CurbedWalkwayEdging must enable polygonOffset');

    // Verify clear vertical separation between plazaDisc and apron underneath
    let plazaApron = null;
    islandGroup.traverse((n) => {
        if (n && n.name === 'PlazaCurbApron') plazaApron = n;
    });
    assert.ok(plazaApron, 'PlazaCurbApron must mount');
    const apronTopY = plazaApron.position.y + 0.06;
    const plazaTopY = worldCtx.plazaDisc.position.y + 0.025;
    assert.ok((plazaTopY - apronTopY) >= 0.035, `CentralCobblestonePlazaDisc top (${plazaTopY}) must have >= 0.035 separation above PlazaCurbApron top (${apronTopY})`);

    worldCtx.dispose();
    disposeObjectTree(scene);
    assert.equal(mock.counts().undisposedGeo, 0);
    assert.equal(mock.counts().undisposedMat, 0);
    assert.equal(mock.counts().undisposedTex, 0);

    // 1E. Zero preserveDrawingBuffer: true and zero RingGeometry ocean waves regression
    const horizonSrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-scenic-horizon.js'), 'utf8');
    const horizonCodeOnly = horizonSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.equal(horizonCodeOnly.includes('RingGeometry'), false, 'koinonia-scenic-horizon.js must never use RingGeometry wave circles');
    for (const f of fs.readdirSync(path.join(ROOT, 'public', 'js')).filter((n) => n.endsWith('.js'))) {
        const raw = fs.readFileSync(path.join(ROOT, 'public', 'js', f), 'utf8');
        const codeOnly = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
        assert.equal(/preserveDrawingBuffer\s*:\s*true/.test(codeOnly), false, `public/js/${f} must never set preserveDrawingBuffer: true`);
    }
});

// ============================================================================
// 2. HUD, SURVEY QUESTION, BUILDERS BAY, JOYSTICK CLEARANCE & LEADER CONTROLS
// ============================================================================
test('2. Dawnbreak Contrast & Survey Question Hierarchy, Builders Bay Bar/Callouts, Joystick Clearance & Leader Chat Tab', () => {
    const ehSrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const dbSrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-dawnbreak-3d.js'), 'utf8');
    const bbSrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-builders-bay.js'), 'utf8');
    const ehCss = fs.readFileSync(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8');

    // 2A. Dawnbreak high-contrast pill colors in v239 CSS section
    const v239CssIdx = ehCss.indexOf('v239 — Sunlit Preloader');
    assert.ok(v239CssIdx > 0, 'ember-haven-3d.css must contain v239 polish block');
    const v239Css = ehCss.slice(v239CssIdx);

    assert.match(v239Css, /\.kdb-stat-chip--build\s*\{[^}]*background:\s*#FEF3C7[^}]*border:[^;]*#F59E0B[^}]*color:\s*#713F12/s, 'Build pill must use #713F12 dark ink on #FEF3C7 with #F59E0B border');
    assert.match(v239Css, /\.kdb-stat-chip--crew\s*\{[^}]*background:\s*#E0F2FE[^}]*border:[^;]*#38BDF8[^}]*color:\s*#0C4A6E/s, 'Teamwork pill must use #0C4A6E dark ink on #E0F2FE with #38BDF8 border');
    assert.match(v239Css, /\.kdb-stat-chip--coop\s*\{[^}]*background:\s*#D1FAE5[^}]*border:[^;]*#10B981[^}]*color:\s*#065F46/s, 'Co-op/progress pill must use #065F46 dark ink on #D1FAE5 with #10B981 border');
    assert.ok(v239Css.includes('.kdb-stat-chip:empty'), 'Empty/stray HUD chips must be hidden cleanly');

    // 2B. Dawnbreak Survey / Checkpoint Prompt bold focal question above 1-4 options
    assert.ok(dbSrc.includes('class="k-step-location"'), 'Survey modal must render location title as subtle eyebrow');
    assert.ok(dbSrc.includes('class="k-step-question-box"'), 'Survey modal must wrap focal question inside highlight box above choices');
    assert.ok(
        dbSrc.indexOf('class="k-step-question-box"') < dbSrc.indexOf('class="k-step-choices"'),
        'Survey focal question box must render directly above the 1-4 answer choices'
    );
    assert.match(v239Css, /\.k-step-question-box\s*\{[^}]*border-left:[^;]*#F59E0B/s, 'Survey question highlight box must include crisp left accent bar');
    assert.match(v239Css, /\.k-step-question-box\s+\.k-step-question[^}]*font-size:\s*1\.08rem[^}]*font-weight:\s*800[^}]*color:\s*#0F172A/s, 'Survey question must use large bold dark #0F172A ink');

    // 2C. Builders Bay Co-Op non-clipped Lobby button & zero zoom overlap on callouts
    assert.ok(bbSrc.includes('kbb-topbar__row1'), 'Builders Bay top bar must use responsive flex-wrap row');
    assert.ok(bbSrc.includes('kbb-hud-btn--lobby') && bbSrc.includes('← Lobby'), 'Builders Bay Co-Op must render compact non-clipped ← Lobby button');
    assert.ok(bbSrc.includes("hud.classList.toggle('kbb-hud--callouts-open', isOpen)"), 'Opening Quick Teamwork Callouts must toggle kbb-hud--callouts-open');
    assert.match(v239Css, /\.kbb-hud--callouts-open\s+\.kbb-zoom-dock\s*\{[^}]*visibility:\s*hidden[^}]*pointer-events:\s*none/s, 'Opening Builders Bay callouts must hide right-side zoom buttons cleanly');

    // 2D. Main Map peer inbox notification pill strictly separated from bottom-left joystick zone
    assert.ok(ehSrc.includes('class="eh-right-fab-row"'), 'Main Map utility stack must separate #ehGreetingsBadgeBtn cleanly above Look + Actions row');
    assert.match(v239Css, /\.eh-right-fab-stack\s*\{[^}]*flex-direction:\s*column[^}]*align-items:\s*flex-end[^}]*max-width:\s*calc\(100vw - 168px\)/s, 'Right FAB stack must stay strictly clear of bottom-left joystick zone');

    // 2E. Leader Controls exposes prominent top-level Chat & Badges tab
    assert.ok(ehSrc.includes("'chatbadges'"), 'Leader Controls must support top-level chatbadges tab');
    assert.ok(ehSrc.includes('data-eh-leader-tab="chatbadges"'), 'Leader Controls must render 1-tap Chat & Badges tab button');
    assert.ok(ehSrc.includes("if (activeLeaderTab === 'chatbadges')"), 'Selecting Chat & Badges tab must immediately show Squad Chat & Badge Policy cards');
    assert.ok(ehSrc.includes('id="ehSquadChatPolicyForm"') && ehSrc.includes('data-eh-leader-allow-hide-badges="1"'), 'Squad Chat mode/threshold and Allow Members to Hide Badges controls must remain wired');
});

// ============================================================================
// 3. AVATAR NECK-RING REMOVAL, MARSHAL CHEST PINS & FULL v239 PARITY (Node VM)
// ============================================================================
test('3. Avatar Neck-Ring Removal, Marshal Star/Circle Chest Medal Pins (Up to 6) & Full v239 Parity', async () => {
    assert.equal(KoinoniaAvatar.AVATAR_MARSHAL_PINS_VERSION, 239, 'AVATAR_MARSHAL_PINS_VERSION must equal 239');

    // 3A. Build avatar with ALL 10 v237 regalia, sash/medallion backGear, guitar, sunhat & 6 pinned badges
    const mock = createTrackingMockThree();
    const { THREE } = mock;
    const allRegalia = [...KoinoniaAvatar.AVATAR_REGALIA_IDS];
    assert.equal(allRegalia.length, 10);

    const sixBadges = [
        { slug: 'b1', tier: 'steward' },
        { slug: 'b2', tier: 'digital_keepsake' },
        { slug: 'b3', tier: 'gatherer' },
        { slug: 'b4', tier: 'legend' },
        { slug: 'b5', tier: 'steward' },
        { slug: 'b6', tier: 'gatherer' }
    ];

    const avGroup = KoinoniaAvatar.buildAvatarParts(THREE, {
        robeColor: 'ocean-teal',
        hairStyle: 'cap',
        hairColor: 'espresso',
        skinTone: 'tone-3',
        accessory: 'guitar',
        headwear: 'straw-sunhat',
        backGear: 'steward-sash',
        aura: 'sunrise-halo',
        pinnedBadges: sixBadges,
        regaliaIds: allRegalia
    }, { castShadow: true, receiveShadow: true });

    let hasFaceCrossingTorus = false;
    let hasPurpleStrapMesh = false;
    let hasLegacyCone = false;
    let guitarNode = null;
    const chestPins = [];
    const mountedRegalia = new Set();

    avGroup.traverse((node) => {
        if (!node) return;
        if (node.name === 'avatar-prop-guitar') guitarNode = node;
        if (node.name && node.name.startsWith('avatar-regalia-')) mountedRegalia.add(node.name);
        if (node.name && node.name.startsWith('avatar-chest-marshal-pin-')) chestPins.push(node);
        if (node.geometry && node.geometry.geoType === 'ConeGeometry') hasLegacyCone = true;

        // Detect any broken YZ-plane face/neck crossing torus hoop OR oversized collarArc
        if (node.geometry && node.geometry.geoType === 'TorusGeometry') {
            const radius = Number(node.geometry.args && node.geometry.args[0]) || 0;
            const rotY = Math.abs(Number(node.rotation && node.rotation.y) || 0);
            const posY = Number(node.position && node.position.y) || 0;
            if (radius >= 0.14 && rotY > 1.0) {
                hasFaceCrossingTorus = true;
            }
            if (radius >= 0.17 && posY >= 0.56 && node.name !== 'avatar-collar-trim') {
                hasFaceCrossingTorus = true;
            }
        }
        // Detect any legacy purple (0x7C3AED) strap mesh in regalia
        if (node.material && node.material.color && node.material.color.hex === 0x7C3AED) {
            hasPurpleStrapMesh = true;
        }
    });

    assert.equal(hasFaceCrossingTorus, false, 'Avatar must contain ZERO face/neck-crossing YZ torus hoops or oversized collar arcs');
    assert.equal(hasPurpleStrapMesh, false, 'Avatar must contain ZERO legacy purple face/neck strap meshes');
    assert.equal(hasLegacyCone, false, 'Avatar must contain ZERO legacy ConeGeometry meshes');
    assert.ok(guitarNode && guitarNode.position.z <= -0.26, 'Guitar back clearance (v172) must remain intact (z <= -0.26)');

    // All 6 Marshal/Sheriff chest medal pins mounted in 2 neat horizontal rows strictly below collar/neck
    assert.equal(chestPins.length, 6, 'Avatar must render up to 6 Marshal/Sheriff chest medal pins');
    const row1Pins = chestPins.filter((p) => p.position.y >= 0.48);
    const row2Pins = chestPins.filter((p) => p.position.y < 0.48);
    assert.equal(row1Pins.length, 3, 'Row 1 must hold 3 chest medal pins');
    assert.equal(row2Pins.length, 3, 'Row 2 must hold 3 chest medal pins');
    const stylesSeen = new Set();
    for (const pin of chestPins) {
        assert.equal(pin.userData.isMarshalMedalPin, true);
        stylesSeen.add(pin.userData.marshalPinStyle);
        assert.ok(pin.position.y >= 0.40 && pin.position.y <= 0.54, `Chest pin y=${pin.position.y} must stay neatly on chest below neck`);
        assert.ok(pin.position.z >= 0.18 && pin.position.z <= 0.22, `Chest pin z=${pin.position.z} must sit flush on front tunic`);
    }
    assert.ok(stylesSeen.has('star') && stylesSeen.has('circle'), 'Chest medal pins must include both Star and Circle Marshal styles');

    // All 10 v237 regalia IDs still mount cleanly
    for (const rid of allRegalia) {
        assert.ok(mountedRegalia.has(`avatar-regalia-${rid}`), `Regalia group avatar-regalia-${rid} must mount cleanly`);
    }

    // Verify campfire-medallion & golden-sash also have zero face/neck rings + 100% GPU disposal
    KoinoniaAvatar.applyAvatarAppearance(avGroup, THREE, {
        robeColor: 'sky-blue',
        hairStyle: 'short',
        hairColor: 'warm-black',
        skinTone: 'tone-2',
        accessory: 'none',
        headwear: 'none',
        backGear: 'campfire-medallion',
        aura: 'none',
        pinnedBadges: sixBadges.slice(0, 4),
        regaliaIds: ['role-worship-strap', 'role-event-crew', 'life-torchbearer-crest']
    });
    KoinoniaAvatar.disposeAvatarParts(avGroup);
    assert.equal(mock.counts().undisposedGeo, 0, 'disposeAvatarParts must dispose 100% of geometries');
    assert.equal(mock.counts().undisposedMat, 0, 'disposeAvatarParts must dispose 100% of materials');

    // 3B. Verify koinonia-avatar-icons.js draws ribbonless Marshal pins & zero purple diagonal strap in portrait
    const worshipIcon = KoinoniaAvatarIcons.renderWardrobeItemIconSvg('regalia', 'role-worship-strap');
    assert.equal(worshipIcon.includes('#7C3AED'), false, 'role-worship-strap icon must not use legacy purple strap color');
    assert.ok(worshipIcon.includes('<polygon') && worshipIcon.includes('<circle'), 'role-worship-strap icon must render Marshal star & circle medal');
    const portraitSvg = KoinoniaAvatarIcons.renderAvatarPortraitSvg({
        robeColor: 'ocean-teal',
        regaliaIds: ['role-worship-strap', 'role-fire-facilitator', 'life-torchbearer-crest']
    });
    assert.equal(portraitSvg.includes('#7C3AED'), false, 'Avatar portrait SVG must not draw legacy purple strap');

    // 3C. Exact 31 koinonia_* SQLite tables (ZERO new tables)
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v239-db-'));
    const dbPath = path.join(tmpDir, 'v239.sqlite');
    const db = new sqlite3.Database(dbPath);
    try {
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        const tables = await allSql(
            db,
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name"
        );
        assert.equal(tables.length, 31, `Expected exact 31 koinonia_* SQLite tables, got ${tables.length}`);
    } finally {
        await new Promise((resolve) => db.close(() => resolve()));
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    // 3D. Full v239 Parity, Exact 3 Obby Imports, Zero Stale ?v=238 Refs, Clean FAQ Copy & v189 CSS Guardrail
    const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const playHtml = fs.readFileSync(path.join(ROOT, 'public', 'play.html'), 'utf8');
    const playJoinHtml = fs.readFileSync(path.join(ROOT, 'public', 'play-join.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'index.html'), 'utf8');
    const faqJs = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'faq.js'), 'utf8');
    const ehCss = fs.readFileSync(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    const obbySrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-obby-core.js'), 'utf8');

    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v252';"));
    assert.ok(sw.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v252';"));
    for (const [label, src] of [
        ['sw.js', sw],
        ['index.html', indexHtml],
        ['play.html', playHtml],
        ['play-join.html', playJoinHtml],
        ['faq/index.html', faqHtml],
        ['faq/faq.js', faqJs]
    ]) {
        assert.equal(src.includes('?v=238'), false, `${label} must have zero stale ?v=238 references`);
        assert.equal(src.includes('fog-portal-v238'), false, `${label} must have zero stale fog-portal-v238 references`);
    }

    const jsDir = path.join(ROOT, 'public', 'js');
    for (const f of fs.readdirSync(jsDir).filter((n) => n.endsWith('.js'))) {
        const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
        assert.equal(src.includes('?v=238'), false, `public/js/${f} must have zero stale ?v=238 references`);
    }

    // Exact 3 top-level static ESM imports in koinonia-obby-core.js
    const obbyImports = obbySrc.match(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];/gm) || [];
    assert.equal(obbyImports.length, 3, `Expected exact 3 top-level static ESM imports in koinonia-obby-core.js, found ${obbyImports.length}`);

    // FAQ v239 parity & Clean Copy Rule (zero unnecessary "3D" labels in new v239 guide)
    assert.equal(FAQ_ASSET_VERSION, '252');
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must match renderFaqPageHtml() byte-for-byte');
    assert.ok(faqHtml.includes('Synced · v252 / Current Portal Features'));
    const v239GuideId = 'growth-koinonia-v239-preloader-anti-flicker-hud-polish-and-marshal-badges';
    const guideIdx = faqHtml.indexOf(`id="${v239GuideId}"`);
    assert.ok(guideIdx > 0, 'FAQ must include new v239 guide');
    const guideSlice = faqHtml.slice(guideIdx, faqHtml.indexOf('</article>', guideIdx));
    assert.equal(/\b3D\b/i.test(guideSlice), false, 'v239 FAQ guide must avoid unnecessary "3D" labels');

    // v189 CSS guardrail intact
    const landIdx = ehCss.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0);
    assert.equal(ehCss.slice(landIdx).includes('margin-left: auto'), false, 'v189 CSS guardrail: zero margin-left: auto after landscape block');
});
