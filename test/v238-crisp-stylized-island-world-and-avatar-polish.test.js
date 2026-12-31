'use strict';

/**
 * FOG Portal v238 — Visual Overhaul Phase 2:
 * Crisp Stylized Main Island World Overhaul (Studio-Crisp ACESFilmicToneMapping,
 * Tight-Frustum PCFSoftShadowMap Shadows, Shallow-to-Deep Turquoise Bay Water,
 * Painterly Layered Ochre Cliff Strata, Sandstone-Curbed Cobblestone Plaza,
 * Miniature Street Lamps & Potted Flowers, Expressive Stylized Avatar Catchlights,
 * Pooled Cartoon Running Dust Puffs, and fog-portal-v238 Parity)
 *
 * test/v238-crisp-stylized-island-world-and-avatar-polish.test.js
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
        meshCreated: 0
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
        copy(c) { if (c) { this.hex = c.hex; this.r = c.r; this.g = c.g; this.b = c.b; } return this; }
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
            this.matrix = {
                x: this.position.x,
                y: this.position.y,
                z: this.position.z,
                rx: this.rotation.x,
                ry: this.rotation.y,
                rz: this.rotation.z,
                sx: this.scale.x,
                sy: this.scale.y,
                sz: this.scale.z
            };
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
        constructor() {
            super();
            this.background = null;
            this.fog = null;
        }
    }
    class Group extends Object3D {}

    class HemisphereLight extends Object3D {
        constructor(sky = 0xffffff, ground = 0x444444, intensity = 1) {
            super();
            this.isHemisphereLight = true;
            this.color = new Color(sky);
            this.groundColor = new Color(ground);
            this.intensity = intensity;
        }
    }

    class DirectionalLight extends Object3D {
        constructor(hex = 0xffffff, intensity = 1) {
            super();
            this.isDirectionalLight = true;
            this.color = new Color(hex);
            this.intensity = intensity;
            this.shadow = {
                mapSize: { width: 512, height: 512 },
                camera: {
                    left: -10,
                    right: 10,
                    top: 10,
                    bottom: -10,
                    near: 0.5,
                    far: 500,
                    updatedCount: 0,
                    updateProjectionMatrix() { this.updatedCount += 1; }
                },
                bias: 0,
                normalBias: 0
            };
        }
    }

    class PointLight extends Object3D {
        constructor(hex = 0xffffff, intensity = 1, distance = 0) {
            super();
            this.isPointLight = true;
            this.color = new Color(hex);
            this.intensity = intensity;
            this.distance = distance;
        }
    }

    class FogExp2 {
        constructor(hex, density) {
            this.isFogExp2 = true;
            this.color = new Color(hex);
            this.density = density;
        }
    }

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
            if (!this.array) return;
            this.array[i * 3] = x;
            this.array[i * 3 + 1] = y;
            this.array[i * 3 + 2] = z;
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
        setIndex(idx) { this.index = idx; }
        scale() { return this; }
        rotateX(rad) {
            const pos = this.attributes.position;
            if (!pos || !pos.array) return this;
            const c = Math.cos(rad);
            const s = Math.sin(rad);
            for (let i = 0; i < pos.count; i += 1) {
                const y = pos.array[i * 3 + 1];
                const z = pos.array[i * 3 + 2];
                pos.array[i * 3 + 1] = y * c - z * s;
                pos.array[i * 3 + 2] = y * s + z * c;
            }
            return this;
        }
        computeVertexNormals() {}
        dispose() {
            assert.equal(this.disposed, false, `Geometry (${this.geoType}) must never be double-disposed`);
            this.disposed = true;
        }
    }

    class PlaneGeometry extends Geometry {
        constructor(w = 10, h = 10, segW = 4, segH = 4) {
            super(w, h, segW, segH);
            this.geoType = 'PlaneGeometry';
            const cols = segW + 1;
            const rows = segH + 1;
            const arr = new Float32Array(cols * rows * 3);
            let p = 0;
            for (let iy = 0; iy < rows; iy += 1) {
                const y = (iy / segH - 0.5) * h;
                for (let ix = 0; ix < cols; ix += 1) {
                    const x = (ix / segW - 0.5) * w;
                    arr[p] = x;
                    arr[p + 1] = y;
                    arr[p + 2] = 0;
                    p += 3;
                }
            }
            this.attributes.position = new BufferAttribute(arr, 3);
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
            counters.meshCreated += 1;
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
            this._colors = new Array(count);
        }
        setMatrixAt(i, m) { this._matrices[i] = m; }
        setColorAt(i, c) { this._colors[i] = c ? c.hex : null; }
    }

    class WebGLRenderer {
        constructor(opts = {}) {
            assert.notEqual(opts.preserveDrawingBuffer, true, 'WebGLRenderer must never set preserveDrawingBuffer: true');
            this.opts = opts;
            this.shadowMap = { enabled: false, type: null };
            this.toneMapping = null;
            this.toneMappingExposure = 1.0;
            this.outputColorSpace = null;
            this.domElement = { tagName: 'CANVAS' };
        }
        setPixelRatio(r) { this.pixelRatio = r; }
        setSize(w, h) { this.size = { w, h }; }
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
        SphereGeometry: Geometry, ConeGeometry, TorusGeometry: Geometry,
        RingGeometry, CircleGeometry: Geometry, PlaneGeometry,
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

function createMockCanvasElement(enableCanvas2D = true) {
    return {
        tagName: 'CANVAS',
        width: 256,
        height: 256,
        getContext: enableCanvas2D
            ? () => ({
                fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
                shadowColor: '', shadowBlur: 0, shadowOffsetY: 0,
                fillRect() {}, strokeRect() {}, clearRect() {}, fillText() {},
                measureText(s) { return { width: String(s || '').length * 14 }; },
                beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {},
                arc() {}, ellipse() {}, fill() {}, stroke() {}, save() {}, restore() {},
                translate() {}, rotate() {}, scale() {},
                createLinearGradient() { return { addColorStop() {} }; },
                createRadialGradient() { return { addColorStop() {} }; }
            })
            : () => null
    };
}

function loadVisualPbrInVm({ enableCanvas2D = true } = {}) {
    const pbrSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-visual-pbr.js'), 'utf8'));
    const doc = { createElement: () => createMockCanvasElement(enableCanvas2D) };
    const win = {};
    const sandbox = {
        window: win,
        document: doc,
        Math, Number, String, Boolean, Array, Object, Set, Map, Date, Float32Array, Uint16Array, console
    };
    sandbox.globalThis = sandbox;
    win.window = win;
    vm.runInNewContext(`${pbrSrc}\nglobalThis.__PBR__ = KoinoniaVisualPBR;`, sandbox, { filename: 'v238-pbr-vm.js' });
    return sandbox.__PBR__;
}

function loadScenicHorizonInVm(THREE, { enableCanvas2D = true } = {}) {
    const raw = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-scenic-horizon.js'), 'utf8');
    const clean = stripEsm(raw) + '\nmodule.exports = { sampleOceanWaveHeight, buildScenicHorizonBackdrop, KoinoniaScenicHorizon };';
    const sb = {
        DEFAULT_THREE: THREE,
        window: {},
        document: enableCanvas2D ? { createElement: () => createMockCanvasElement(true) } : undefined,
        Math, Number, Boolean, String, Array, Object, Set, Float32Array,
        module: { exports: {} },
        exports: {}
    };
    vm.runInNewContext(clean, sb, { filename: 'v238-horizon-vm.js' });
    return sb.module.exports;
}

function loadWorldMapWithPbrInVm(THREE, { enableCanvas2D = true } = {}) {
    const pbrSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-visual-pbr.js'), 'utf8'));
    const wmSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-world-map.js'), 'utf8'));
    const doc = { createElement: () => createMockCanvasElement(enableCanvas2D) };
    const win = { KoinoniaAvatar };
    const sandbox = {
        THREE,
        window: win,
        document: doc,
        Math, Number, String, Boolean, Array, Object, Set, Map, Date, Float32Array, Uint16Array, console
    };
    sandbox.globalThis = sandbox;
    win.window = win;
    vm.runInNewContext(
        `${pbrSrc}\n${wmSrc}\nglobalThis.__OUT__ = {
            KoinoniaVisualPBR,
            DEFAULT_ARCHIPELAGO_PLACES,
            CAMPFIRE_SEAT_COUNT,
            CAMPFIRE_SEAT_RADIUS,
            ISLAND_WALK_RADIUS,
            DUST_PUFF_POOL_SIZE,
            createArchipelagoWorld,
            updateArchipelagoWorld,
            buildCampfireSeatingCircle,
            createPilgrimAvatar,
            createRunningDustPuffPool,
            createPlayerWalkerController,
            stepFreeRoamWalker,
            startWalkToPoint,
            updatePlayerWalk,
            disposeObjectTree
        };`,
        sandbox,
        { filename: 'v238-world-map-vm.js' }
    );
    return sandbox.__OUT__;
}

// ============================================================================
// 1. CRISP RENDERER, TIGHT-FRUSTUM SHADOWS & PAINTERLY TEXTURES PROOF (Node VM)
// ============================================================================
test('1. Crisp Renderer, Tight-Frustum Shadows, Painterly Textures & Turquoise Bay Water (Standard, Eco & Headless)', () => {
    const pbrStd = loadVisualPbrInVm({ enableCanvas2D: true });
    assert.equal(pbrStd.CRISP_WORLD_VERSION, 238, 'CRISP_WORLD_VERSION must equal 238');

    // 1A. Calibrated ACESFilmicToneMapping, SRGBColorSpace & tight-frustum directional shadows
    const mockStd = createTrackingMockThree();
    const { THREE } = mockStd;
    const scene = new THREE.Scene();
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const atmos = pbrStd.applyMainIslandSunlitAtmosphere(THREE, scene, {
        graphicsMode: 'standard',
        timePhase: 'day',
        isRestMode: false,
        renderer
    });

    assert.equal(atmos.crispWorldVersion, 238);
    assert.equal(renderer.toneMapping, THREE.ACESFilmicToneMapping, 'Standard renderer must use ACESFilmicToneMapping');
    assert.equal(renderer.outputColorSpace, THREE.SRGBColorSpace, 'Renderer must output SRGBColorSpace');
    assert.ok(renderer.toneMappingExposure >= 1.06 && renderer.toneMappingExposure <= 1.10, `Daylight exposure ~1.08 (got ${renderer.toneMappingExposure})`);
    assert.equal(renderer.shadowMap.enabled, true);
    assert.equal(renderer.shadowMap.type, THREE.PCFSoftShadowMap, 'Standard shadows must use PCFSoftShadowMap');

    const sun = atmos.lights.sunLight;
    assert.equal(sun.castShadow, true);
    assert.equal(sun.shadow.mapSize.width, 1024);
    assert.equal(sun.shadow.mapSize.height, 1024);
    assert.equal(sun.shadow.camera.left, -24);
    assert.equal(sun.shadow.camera.right, 24);
    assert.equal(sun.shadow.camera.top, 24);
    assert.equal(sun.shadow.camera.bottom, -24);
    assert.equal(sun.shadow.camera.near, 2);
    assert.equal(sun.shadow.camera.far, 72);
    assert.equal(sun.shadow.bias, -0.0005);
    assert.equal(sun.shadow.normalBias, 0.035);

    // Sunset & Starry Rest Mode calibrated exposures
    atmos.setTimeOfDay({ timePhase: 'sunset', isRestMode: false });
    assert.ok(Math.abs(renderer.toneMappingExposure - 1.05) < 0.01, `Sunset exposure ~1.05 (got ${renderer.toneMappingExposure})`);
    atmos.setTimeOfDay({ timePhase: 'night', isRestMode: true });
    assert.ok(Math.abs(renderer.toneMappingExposure - 0.96) < 0.01, `Starry Rest Mode exposure ~0.96 (got ${renderer.toneMappingExposure})`);

    // Eco Mode cleanly disables directional shadow maps
    atmos.setEcoMode(true);
    assert.equal(renderer.shadowMap.enabled, false, 'Eco Mode must disable renderer shadowMap');
    assert.equal(sun.castShadow, false, 'Eco Mode must disable sun castShadow');

    // Animate 60 frames with zero NaN
    atmos.setEcoMode(false);
    atmos.setTimeOfDay({ timePhase: 'day', isRestMode: false });
    for (let f = 0; f < 60; f += 1) {
        atmos.update(1 / 60, f / 60);
    }
    for (const beam of atmos.sunbeamMeshes) {
        assert.equal(Number.isFinite(beam.rotation.z), true);
        assert.equal(Number.isFinite(beam.material.opacity), true);
    }
    atmos.dispose();
    const afterAtmos = mockStd.counts();
    assert.equal(afterAtmos.undisposedGeo, 0, 'All atmosphere geometries must dispose cleanly');
    assert.equal(afterAtmos.undisposedMat, 0, 'All atmosphere materials must dispose cleanly');

    // 1B. Procedural Painterly Cliff Strata, Cobblestone Plaza & Turquoise Bay Water Maps (Standard, Eco & Headless)
    const mockMaps = createTrackingMockThree();
    const mapsStd = pbrStd.createStorybookSurfaceMaps(mockMaps.THREE, { graphicsMode: 'standard', seed: 23801 });
    assert.equal(mapsStd.crispWorldVersion, 238);
    assert.equal(mapsStd.texSize, 256);
    assert.ok(mapsStd.painterlyCliffMap, 'Standard mode must generate painterlyCliffMap');
    assert.ok(mapsStd.cobblestonePlazaMap, 'Standard mode must generate cobblestonePlazaMap');
    assert.ok(mapsStd.turquoiseBayWaterMap, 'Standard mode must generate turquoiseBayWaterMap');
    assert.ok(mapsStd.sunlitGrassMap && mapsStd.warmSandMap, 'Sharpened grass & sand maps must generate');
    assert.ok(mapsStd.sunlitGrassMap.anisotropy <= 4, 'Anisotropy must be capped safely for mobile');
    mapsStd.dispose();
    assert.equal(mockMaps.counts().undisposedTex, 0, 'All Standard surface textures must dispose cleanly');

    const mockEco = createTrackingMockThree();
    const mapsEco = pbrStd.createStorybookSurfaceMaps(mockEco.THREE, { graphicsMode: 'eco', seed: 23802 });
    assert.equal(mapsEco.texSize, 128, 'Eco mode must use lightweight 128px procedural textures');
    assert.ok(mapsEco.painterlyCliffMap && mapsEco.cobblestonePlazaMap && mapsEco.turquoiseBayWaterMap);
    mapsEco.dispose();
    assert.equal(mockEco.counts().undisposedTex, 0, 'All Eco surface textures must dispose cleanly');

    const pbrHeadless = loadVisualPbrInVm({ enableCanvas2D: false });
    const mockHeadless = createTrackingMockThree();
    const mapsHeadless = pbrHeadless.createStorybookSurfaceMaps(mockHeadless.THREE, { graphicsMode: 'standard' });
    assert.equal(mapsHeadless.proceduralCanvasActive, false);
    assert.equal(mapsHeadless.painterlyCliffMap, null);
    assert.equal(mapsHeadless.cobblestonePlazaMap, null);
    assert.equal(mapsHeadless.turquoiseBayWaterMap, null);
    mapsHeadless.dispose();

    // 1C. Shallow-to-Deep Turquoise Bay Water & Animated Organic Shoreline Foam (ZERO RingGeometry!)
    const mockOcean = createTrackingMockThree();
    const horizonMod = loadScenicHorizonInVm(mockOcean.THREE, { enableCanvas2D: true });
    const oceanScene = new mockOcean.THREE.Scene();
    const horizon = horizonMod.buildScenicHorizonBackdrop(mockOcean.THREE, oceanScene, {
        islandRadius: 24.5,
        ecoGraphics: false,
        isRestMode: false,
        timePhase: 'day'
    });
    assert.equal(mockOcean.counters.ringGeoCreated, 0, 'Living ocean & shoreline foam must NEVER use RingGeometry');
    assert.equal(horizon.oceanMesh.userData.hasCrispTurquoiseBay, true);
    assert.ok(horizon.oceanMesh.material.map, 'Ocean surface should mount procedural radial bay water caustic texture when canvas is present');
    assert.ok(horizon.shoreFoamInst && horizon.shoreFoamInst.isInstancedMesh, 'Shoreline foam must use organic InstancedMesh');
    assert.ok(horizon.shoreFoamInst.count >= 50, 'Standard shoreline foam must render dense organic white surf puffs');

    // Animate 60 frames in daylight & switch to Starry Rest Mode with zero NaN
    for (let f = 0; f < 60; f += 1) {
        horizon.update(f * (1 / 60), f >= 45);
    }
    const posArr = horizon.oceanMesh.geometry.attributes.position.array;
    for (let i = 0; i < Math.min(posArr.length, 300); i += 1) {
        assert.equal(Number.isFinite(posArr[i]), true, 'Ocean vertex coordinate must remain finite');
    }
    horizon.dispose();
    const oceanCounts = mockOcean.counts();
    assert.equal(oceanCounts.undisposedGeo, 0, 'All horizon geometries must dispose cleanly');
    assert.equal(oceanCounts.undisposedMat, 0, 'All horizon materials must dispose cleanly');
    assert.equal(oceanCounts.undisposedTex, 0, 'All horizon textures must dispose cleanly');

    // 1D. Verify ember-haven-3d.js wires crisp renderer, tight-frustum shadows & PBR shadow upgrade without preserveDrawingBuffer
    const ehSrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    assert.ok(ehSrc.includes('THREE.ACESFilmicToneMapping'), 'ember-haven-3d.js must configure ACESFilmicToneMapping');
    assert.ok(ehSrc.includes('renderer: this.renderer'), 'ember-haven-3d.js must pass renderer into applyMainIslandSunlitAtmosphere for PCFSoftShadowMap & calibrated exposure');
    assert.ok(ehSrc.includes('sun.shadow.camera.far = 72;'), 'ember-haven-3d.js must tighten sun shadow far plane to 72');
    assert.ok(ehSrc.includes('sun.shadow.camera.left = -24;'), 'ember-haven-3d.js must tighten sun shadow frustum to ±24');
    assert.ok(ehSrc.includes('sun.shadow.normalBias = 0.035;'), 'ember-haven-3d.js must set shadow normalBias = 0.035');
    const codeOnly = ehSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.equal(/preserveDrawingBuffer\s*:\s*true/.test(codeOnly), false, 'ember-haven-3d.js must never set preserveDrawingBuffer: true');
});

// ============================================================================
// 2. COBBLESTONE PLAZA, STREET DETAILS & POOLED RUNNING DUST PUFFS PROOF (Node VM)
// ============================================================================
test('2. Cobblestone Circular Plaza, Curbed Walkways, Street Lamps, Planters & Pooled Running Dust Puffs', () => {
    const mock = createTrackingMockThree();
    const { THREE } = mock;
    const wm = loadWorldMapWithPbrInVm(THREE, { enableCanvas2D: true });

    // Preserve exact core gameplay & seating constants
    assert.equal(wm.CAMPFIRE_SEAT_COUNT, 12);
    assert.equal(wm.CAMPFIRE_SEAT_RADIUS, 4.45);
    assert.equal(wm.ISLAND_WALK_RADIUS, 23.2);
    assert.equal(wm.DUST_PUFF_POOL_SIZE, 14);

    // 2A. Build Main Island world and verify cobblestone plaza, sandstone curb, lamps & planters
    const scene = new THREE.Scene();
    const islandGroup = new THREE.Group();
    scene.add(islandGroup);

    const worldCtx = wm.createArchipelagoWorld({
        scene,
        islandGroup,
        hasScenicHorizon: true,
        ecoGraphics: false,
        isRestMode: false,
        timePhase: 'day'
    });

    assert.ok(worldCtx.plazaCurbGroup && worldCtx.plazaCurbGroup.userData.isCobblestonePlaza, 'Cobblestone circular plaza group must mount');
    assert.ok(worldCtx.plazaDisc && worldCtx.plazaDisc.name === 'CentralCobblestonePlazaDisc');
    assert.ok(worldCtx.plazaCurbRing && worldCtx.plazaCurbRing.name === 'PlazaBeveledSandstoneCurb');
    assert.ok(worldCtx.plazaDisc.position.y < 0.85, 'Cobblestone plaza disc must sit flush beneath the 12 seats (y=0.85)');
    assert.ok(worldCtx.curbedWalkwaysInst && worldCtx.curbedWalkwaysInst.isInstancedMesh, 'Curbed radial walkway edging must use InstancedMesh');
    assert.ok(worldCtx.plazaLampPostsInst && worldCtx.plazaLampPostsInst.isInstancedMesh && worldCtx.plazaLampPostsInst.count >= 6, 'Miniature plaza street lamps must use InstancedMesh');
    assert.ok(worldCtx.plazaLampGlobesInst && worldCtx.plazaLampGlobesInst.isInstancedMesh);
    assert.ok(worldCtx.planterPotsInst && worldCtx.planterPotsInst.isInstancedMesh && worldCtx.planterPotsInst.count >= 6, 'Potted flower planters must use InstancedMesh');
    assert.ok(worldCtx.planterBloomsInst && worldCtx.planterBloomsInst.isInstancedMesh);

    // Verify plaza street lamps glow warmer at sunset & Starry Rest Mode
    const dayGlow = worldCtx.getPlazaLampBaseGlow();
    worldCtx.setTimeOfDay({ isRestMode: false, timePhase: 'sunset' });
    const sunsetGlow = worldCtx.getPlazaLampBaseGlow();
    worldCtx.setTimeOfDay({ isRestMode: true, timePhase: 'night' });
    const restGlow = worldCtx.getPlazaLampBaseGlow();
    assert.ok(sunsetGlow > dayGlow, `Sunset street lamp glow (${sunsetGlow}) must exceed daylight (${dayGlow})`);
    assert.ok(restGlow > sunsetGlow, `Starry Rest Mode street lamp glow (${restGlow}) must exceed sunset (${sunsetGlow})`);

    // Verify 12-seat Apostles circle builds cleanly atop the plaza with 12 distinct hit meshes
    const circle = wm.buildCampfireSeatingCircle(THREE);
    islandGroup.add(circle.group);
    assert.equal(circle.seats.length, 12);
    assert.equal(circle.seatHitMeshes.length, 12);

    // Animate world 60 frames with zero NaN
    for (let f = 0; f < 60; f += 1) {
        wm.updateArchipelagoWorld(worldCtx, 1 / 60, f / 60, 'home_sanctuary');
    }
    assert.equal(Number.isFinite(worldCtx.plazaLampMat.emissiveIntensity), true);

    // 2B. Pooled Cartoon Running Dust Puffs (Standard Mode: zero per-frame allocation; Eco Mode: disabled)
    const avatar = wm.createPilgrimAvatar({ name: 'Celso', colorIndex: 0, isSelf: true, seated: true });
    islandGroup.add(avatar.group);
    const walker = wm.createPlayerWalkerController({
        avatar,
        seat0: circle.seats[0],
        parentGroup: islandGroup,
        ecoGraphics: false
    });

    assert.ok(walker.dustPuffs, 'Walker controller must initialize pooled Running Dust Puff system');
    assert.equal(walker.dustPuffs.poolSize, 14, 'Dust puff pool must allocate fixed 14 meshes');
    assert.equal(walker.dustPuffs.meshes.length, 14);
    assert.equal(walker.dustPuffs.getActiveCount(), 0);

    // Snapshot GPU allocation counters BEFORE moving/emitting dust puffs
    const dustTestPool = wm.createRunningDustPuffPool(THREE, islandGroup, { ecoGraphics: false });
    const geosBeforeDust = mock.counters.geoCreated;
    const matsBeforeDust = mock.counters.matCreated;
    const meshesBeforeDust = mock.counters.meshCreated;

    for (let step = 0; step < 30; step += 1) {
        if (step % 2 === 0) {
            const emitted = dustTestPool.emit(step * 0.4, 0.56, 2.0, 1, 0);
            assert.equal(emitted, true);
        }
        dustTestPool.update(0.05);
    }
    assert.equal(mock.counters.geoCreated, geosBeforeDust, 'Dust puff emit/update must perform ZERO geometry allocations');
    assert.equal(mock.counters.matCreated, matsBeforeDust, 'Dust puff emit/update must perform ZERO material allocations');
    assert.equal(mock.counters.meshCreated, meshesBeforeDust, 'Dust puff emit/update must perform ZERO mesh allocations');
    assert.ok(dustTestPool.getTotalEmitted() === 15, 'Round-robin pool must wrap cleanly past 14 without allocating');
    assert.ok(dustTestPool.getActiveCount() > 0, 'Active dust puffs must animate smoothly while moving');

    // Eco Mode toggle immediately hides active puffs and prevents emission
    dustTestPool.setEcoMode(true);
    assert.equal(dustTestPool.getActiveCount(), 0, 'Switching to Eco Mode must clear active dust puffs');
    assert.equal(dustTestPool.emit(1, 0.56, 1, 1, 0), false, 'Eco Mode must suppress dust puff emission');
    dustTestPool.dispose();

    // Free-roam walking emits pooled dust puffs on walker
    for (let f = 0; f < 25; f += 1) {
        wm.stepFreeRoamWalker(walker, 0.8, 0.4, 0.05, f * 0.05);
    }
    assert.ok(walker.dustPuffs.getTotalEmitted() >= 5, 'Free-roam movement must emit trailing cartoon dust puffs');

    // Walk-to-point path also emits & smoothly finishes fading dust puffs
    wm.startWalkToPoint(walker, 8.0, 6.0, 2.0);
    const emittedBeforeAutoWalk = walker.dustPuffs.getTotalEmitted();
    for (let f = 0; f < 30; f += 1) {
        wm.updatePlayerWalk(walker, 0.05, 2.0 + f * 0.05);
    }
    assert.ok(walker.dustPuffs.getTotalEmitted() > emittedBeforeAutoWalk, 'Auto walk-to-point must emit trailing dust puffs');

    // Eco Mode walker suppresses dust puffs cleanly
    walker.setEcoMode(true);
    const emittedBeforeEcoMove = walker.dustPuffs.getTotalEmitted();
    wm.stepFreeRoamWalker(walker, 1, 0, 0.2, 5.0);
    assert.equal(walker.dustPuffs.getTotalEmitted(), emittedBeforeEcoMove, 'Walker Eco Mode must suppress dust puff emission');

    // Full GPU disposal check (walker + worldCtx + islandGroup + scene)
    walker.dispose();
    worldCtx.dispose();
    wm.disposeObjectTree(scene);
    const finalCounts = mock.counts();
    assert.equal(finalCounts.undisposedGeo, 0, `Expected 0 undisposed geometries, found ${finalCounts.undisposedGeo}`);
    assert.equal(finalCounts.undisposedMat, 0, `Expected 0 undisposed materials, found ${finalCounts.undisposedMat}`);
    assert.equal(finalCounts.undisposedTex, 0, `Expected 0 undisposed textures, found ${finalCounts.undisposedTex}`);
});

// ============================================================================
// 3. EXPRESSIVE STYLIZED AVATAR CATCHLIGHTS, FULL REGALIA & v238 PARITY PROOF
// ============================================================================
test('3. Expressive Avatar Catchlights, All 10 Regalia + Guitar Compatibility & Full v238 Parity', async () => {
    assert.equal(KoinoniaAvatar.STYLIZED_AVATAR_VERSION, 238, 'KoinoniaAvatar.STYLIZED_AVATAR_VERSION must be 238');

    // 3A. Build avatar with expressive facial catchlights, guitar, headwear, backGear, aura, chest crest & ALL 10 v237 Regalia
    const mockAv = createTrackingMockThree();
    const { THREE } = mockAv;
    const allRegalia = [...KoinoniaAvatar.AVATAR_REGALIA_IDS];
    assert.equal(allRegalia.length, 10, 'All 10 v237 real-life regalia pieces must remain supported');

    const avGroup = KoinoniaAvatar.buildAvatarParts(THREE, {
        robeColor: 'ocean-teal',
        hairStyle: 'cap',
        hairColor: 'espresso',
        skinTone: 'tone-3',
        accessory: 'guitar',
        headwear: 'straw-sunhat',
        backGear: 'dawnbreak-cloak',
        aura: 'sunrise-halo',
        pinnedBadges: ['first-spark', 'harbor-regular', 'faithful-flame'],
        regaliaIds: allRegalia
    }, { castShadow: true, receiveShadow: true });

    const nodeNames = new Set();
    let guitarNode = null;
    let hasLegacyCone = false;
    avGroup.traverse((node) => {
        if (node && node.name) nodeNames.add(node.name);
        if (node && node.name === 'avatar-prop-guitar') guitarNode = node;
        if (node && node.geometry && node.geometry.geoType === 'ConeGeometry') hasLegacyCone = true;
    });

    // Expressive stylized facial features & shoes present
    for (const requiredName of [
        'avatar-eye-left',
        'avatar-eye-right',
        'avatar-eye-catchlight-left',
        'avatar-eye-catchlight-right',
        'avatar-eye-sparkle-left',
        'avatar-eye-sparkle-right',
        'avatar-brow-left',
        'avatar-brow-right',
        'avatar-cheek-blush-left',
        'avatar-cheek-blush-right',
        'avatar-smile',
        'avatar-collar-trim',
        'avatar-shoe-left',
        'avatar-shoe-right'
    ]) {
        assert.ok(nodeNames.has(requiredName), `Stylized avatar must include "${requiredName}"`);
    }

    // Zero legacy ConeGeometry (preserves v172 contract) & intact guitar clearance
    assert.equal(hasLegacyCone, false, 'Stylized avatar with cap + guitar + regalia must contain zero ConeGeometry meshes');
    assert.ok(guitarNode && guitarNode.position.z <= -0.26, 'Guitar back clearance must remain intact (z <= -0.26)');

    // All 10 regalia meshes mounted simultaneously
    for (const rid of allRegalia) {
        assert.ok(nodeNames.has(`avatar-regalia-${rid}`), `Regalia mesh avatar-regalia-${rid} must mount cleanly`);
    }

    // Verify in-place appearance swap + full disposal
    KoinoniaAvatar.applyAvatarAppearance(avGroup, THREE, {
        robeColor: 'mint-breeze',
        hairStyle: 'curly',
        hairColor: 'auburn',
        skinTone: 'tone-4',
        accessory: 'acoustic-ukulele',
        headwear: 'bucket-hat',
        backGear: 'daypack-canvas',
        aura: 'starlight-ring',
        pinnedBadges: ['first-spark'],
        regaliaIds: ['role-fire-facilitator', 'life-torchbearer-crest']
    });
    KoinoniaAvatar.animateAvatarFlair(avGroup, 1.5, false);
    KoinoniaAvatar.disposeAvatarParts(avGroup);

    const avCounts = mockAv.counts();
    assert.equal(avCounts.undisposedGeo, 0, 'disposeAvatarParts must dispose 100% of geometries');
    assert.equal(avCounts.undisposedMat, 0, 'disposeAvatarParts must dispose 100% of materials');

    // 3B. Exact 31 koinonia_* SQLite tables (ZERO new tables)
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v238-db-'));
    const dbPath = path.join(tmpDir, 'v238.sqlite');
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

    // 3C. Full v238 Parity, Exact 3 Obby Imports, Zero Stale ?v=237 Refs, FAQ Clean Copy & v189 CSS Guardrail
    const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const playHtml = fs.readFileSync(path.join(ROOT, 'public', 'play.html'), 'utf8');
    const playJoinHtml = fs.readFileSync(path.join(ROOT, 'public', 'play-join.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'index.html'), 'utf8');
    const faqJs = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'faq.js'), 'utf8');
    const ehCss = fs.readFileSync(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    const obbySrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-obby-core.js'), 'utf8');

    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v238';"));
    assert.ok(sw.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v238';"));
    for (const [label, src] of [
        ['sw.js', sw],
        ['index.html', indexHtml],
        ['play.html', playHtml],
        ['play-join.html', playJoinHtml],
        ['faq/index.html', faqHtml],
        ['faq/faq.js', faqJs]
    ]) {
        assert.equal(src.includes('?v=237'), false, `${label} must have zero stale ?v=237 references`);
        assert.equal(src.includes('fog-portal-v237'), false, `${label} must have zero stale fog-portal-v237 references`);
    }

    const jsDir = path.join(ROOT, 'public', 'js');
    for (const f of fs.readdirSync(jsDir).filter((n) => n.endsWith('.js'))) {
        const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
        assert.equal(src.includes('?v=237'), false, `public/js/${f} must have zero stale ?v=237 references`);
        const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
        assert.equal(/preserveDrawingBuffer\s*:\s*true/.test(codeOnly), false, `public/js/${f} must NOT set preserveDrawingBuffer: true`);
    }

    // Exact 3 top-level static ESM imports in koinonia-obby-core.js
    const obbyImports = obbySrc.match(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];/gm) || [];
    assert.equal(obbyImports.length, 3, `Expected exact 3 top-level static ESM imports in koinonia-obby-core.js, found ${obbyImports.length}`);

    // FAQ v238 parity & Clean Copy Rule (zero unnecessary "3D" labels in new v238 guide)
    assert.equal(FAQ_ASSET_VERSION, '238');
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must match renderFaqPageHtml() byte-for-byte');
    assert.ok(faqHtml.includes('Synced · v238 / Current Portal Features'));
    const v238GuideId = 'growth-koinonia-v238-crisp-stylized-island-world-and-expressive-avatars';
    const guideIdx = faqHtml.indexOf(`id="${v238GuideId}"`);
    assert.ok(guideIdx > 0, 'FAQ must include new v238 Crisp Stylized Main Island World & Expressive Avatars guide');
    const guideSlice = faqHtml.slice(guideIdx, faqHtml.indexOf('</article>', guideIdx));
    assert.equal(/\b3D\b/i.test(guideSlice), false, 'v238 FAQ guide must avoid unnecessary "3D" labels');

    // v189 CSS guardrail intact
    const landIdx = ehCss.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0);
    assert.equal(ehCss.slice(landIdx).includes('margin-left: auto'), false, 'v189 CSS guardrail: zero margin-left: auto after landscape block');
});
