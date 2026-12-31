'use strict';

/**
 * FOG Portal v236 — Main Island Sunlit Storybook Atmosphere (3-Point Lighting,
 * Coastal Mist & Eco-Aware Sunbeams), Bright Hero User Dashboard & Real-Life
 * Milestone Stepper, Diamond Top-3 Podium Leaderboards & fog-portal-v236 Parity
 *
 * test/v236-sunlit-island-atmosphere-hero-dashboard-and-diamond-podiums.test.js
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
const KoinoniaAvatar = require(path.join(ROOT, 'public', 'js', 'koinonia-avatar.js'));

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

    class Vector3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        clone() { return new Vector3(this.x, this.y, this.z); }
        setScalar(s) { this.x = s; this.y = s; this.z = s; return this; }
    }
    class Euler {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    }
    class Color {
        constructor(v = 0xffffff) { this.hex = v; }
        setHex(v) { this.hex = v; return this; }
        set(v) { this.hex = v; return this; }
        copy(c) { this.hex = c.hex; return this; }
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
            this.shadow = { mapSize: { width: 512, height: 512 }, camera: {}, bias: 0 };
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
    }
    class Geometry {
        constructor(...args) {
            this.args = args;
            this.attributes = { position: new BufferAttribute(new Float32Array(180), 3) };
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
            this.repeat = { x: 1, y: 1, set(rx, ry) { this.x = rx; this.y = ry; } };
            this.offset = { x: 0, y: 0, set(ox, oy) { this.x = ox; this.y = oy; } };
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

    const THREE = {
        Vector3, Euler, Color, Object3D, Scene, Group, Mesh, Points, Sprite, InstancedMesh,
        HemisphereLight, DirectionalLight, PointLight, FogExp2, CanvasTexture,
        BufferAttribute, Float32BufferAttribute: BufferAttribute,
        BufferGeometry: Geometry, BoxGeometry: Geometry, CylinderGeometry: Geometry,
        SphereGeometry: Geometry, ConeGeometry: Geometry, TorusGeometry: Geometry,
        RingGeometry: Geometry, CircleGeometry: Geometry, PlaneGeometry: Geometry,
        OctahedronGeometry: Geometry, DodecahedronGeometry: Geometry,
        MeshStandardMaterial: Material, MeshBasicMaterial: Material,
        PointsMaterial: Material, SpriteMaterial: Material,
        BackSide: 1, DoubleSide: 2, AdditiveBlending: 2, RepeatWrapping: 1000, SRGBColorSpace: 'srgb'
    };

    return {
        THREE,
        counts() {
            let undisposedGeo = 0;
            let undisposedMat = 0;
            let undisposedTex = 0;
            for (const g of geos) if (!g.disposed) undisposedGeo += 1;
            for (const m of mats) if (!m.disposed) undisposedMat += 1;
            for (const t of texs) if (!t.disposed) undisposedTex += 1;
            return { totalGeo: geos.size, totalMat: mats.size, totalTex: texs.size, undisposedGeo, undisposedMat, undisposedTex };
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
        window: win, document: doc,
        Math, Number, String, Boolean, Array, Object, Set, Map, Date, Float32Array, Uint16Array, console
    };
    sandbox.globalThis = sandbox;
    win.window = win;
    vm.runInNewContext(`${pbrSrc}\nglobalThis.__PBR__ = KoinoniaVisualPBR;`, sandbox, { filename: 'v236-pbr-vm.js' });
    return sandbox.__PBR__;
}

function loadEmberHavenEngineForV236() {
    const ehSrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const bodyStart = ehSrc.indexOf('const TREE_STAGE_THRESHOLDS =');
    const mock = createTrackingMockThree();
    const store = new Map();
    const mockWindow = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 1,
        location: { pathname: '/', search: '', hash: '' },
        KoinoniaAvatar,
        addEventListener: () => {},
        removeEventListener: () => {}
    };
    const mockDoc = {
        hidden: false,
        body: { classList: { add() {}, remove() {} }, appendChild() {} },
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
        createElement: () => ({
            className: '', hidden: false, innerHTML: '', style: {},
            setAttribute() {}, querySelector: () => null, querySelectorAll: () => [], appendChild() {}
        }),
        addEventListener: () => {},
        removeEventListener: () => {}
    };
    const sandbox = {
        window: mockWindow,
        globalThis: mockWindow,
        document: mockDoc,
        localStorage: {
            getItem: (k) => (store.has(k) ? store.get(k) : null),
            setItem: (k, v) => { store.set(k, String(v)); },
            removeItem: (k) => { store.delete(k); }
        },
        navigator: { onLine: true, userAgent: 'NodeTestV236' },
        performance: { now: () => Date.now() },
        requestAnimationFrame: () => 0,
        cancelAnimationFrame: () => {},
        setTimeout, clearTimeout, setInterval, clearInterval,
        fetch: async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) }),
        THREE: mock.THREE,
        KoinoniaAvatar,
        ALPHA_YOUTH_CHAPTERS_FALLBACK: [],
        DEFAULT_ARCHIPELAGO_PLACES: [],
        PUBLIC_GENERAL_DISTRICTS: [],
        CAMPFIRE_SEAT_COUNT: 12,
        CAMERA_MIN_RADIUS: 8,
        CAMERA_MAX_RADIUS: 34,
        ISLAND_WALK_RADIUS: 18,
        formatAvatarFirstName: (raw) => (String(raw || 'Explorer').trim().split(/\s+/)[0] || 'Explorer').slice(0, 8),
        getDistrictChipLabel: (p) => (p && p.name) || 'Place',
        Math, Date, Number, String, Boolean, Array, Object, Map, Set, JSON, Promise, RegExp, Error, console
    };
    const ctx = vm.createContext(sandbox);
    vm.runInContext(
        `(() => {\n${ehSrc.slice(bodyStart)}\nglobalThis.__EH__ = EmberHavenEngine;\n})();`,
        ctx,
        { filename: 'ember-haven-3d.v236.vm.js' }
    );
    return { engine: mockWindow.__EH__, windowObj: mockWindow, THREE: mock.THREE };
}

// =========================================================================
// 1. MAIN ISLAND SUNLIT ATMOSPHERE PROOF (STANDARD / ECO / HEADLESS)
// =========================================================================
test('v236 — 1. Main Island Sunlit Atmosphere: 3-point lighting, Manila coastal mist, Eco/Rest-aware sunbeams, 60 frames zero-NaN & 100% dispose', () => {
    const pbrStd = loadVisualPbrInVm({ enableCanvas2D: true });
    assert.equal(pbrStd.SUNLIT_ATMOSPHERE_VERSION, 236);
    assert.equal(pbrStd.STORYBOOK_ROLLOUT_VERSION, 225);
    assert.equal(typeof pbrStd.getSunlitAtmospherePalette, 'function');
    assert.equal(typeof pbrStd.applyMainIslandSunlitAtmosphere, 'function');

    // Verify exact daylight, sunset, and Starry Rest Mode palettes
    const palDay = pbrStd.getSunlitAtmospherePalette('day', false);
    const palSunset = pbrStd.getSunlitAtmospherePalette('sunset', false);
    const palRest = pbrStd.getSunlitAtmospherePalette('day', true);
    assert.equal(palDay.hemiSky, 0xFFF8EB, 'Daylight HemisphereLight sky must be warm sunlit ivory #FFF8EB');
    assert.equal(palDay.hemiGround, 0x7DD3C8, 'Daylight HemisphereLight bounce must be luminous coastal seafoam #7DD3C8');
    assert.equal(palDay.sunbeamsEnabled, true);
    assert.equal(palSunset.sunbeamsEnabled, true);
    assert.notEqual(palSunset.fogHex, palDay.fogHex, 'Sunset FogExp2 must shift to warm golden-apricot mist');
    assert.equal(palRest.sunbeamsEnabled, false, 'Starry Rest Mode must automatically disable sunbeams');
    assert.equal(palRest.hemiSky, 0x93C5FD);

    // 1A. Standard mode: 3-point lighting + FogExp2 + 3 additive sunbeams + pedestal tracking + 60 frames + 100% dispose
    const mockStd = createTrackingMockThree();
    const stdScene = new mockStd.THREE.Scene();
    const atmosStd = pbrStd.applyMainIslandSunlitAtmosphere(mockStd.THREE, stdScene, {
        graphicsMode: 'standard',
        isRestMode: false,
        timePhase: 'day'
    });
    assert.equal(atmosStd.version, 236);
    assert.equal(atmosStd.stats.hasThreePointLighting, true);
    assert.equal(atmosStd.stats.hasCoastalMist, true);
    assert.equal(atmosStd.stats.sunbeamCount, 3, 'Standard mode must mount 3 lightweight additive sunbeam cones');
    assert.ok(atmosStd.lights.hemiLight && atmosStd.lights.hemiLight.color.hex === 0xFFF8EB);
    assert.ok(atmosStd.lights.hemiLight.groundColor.hex === 0x7DD3C8);
    assert.ok(atmosStd.lights.sunLight && atmosStd.lights.rimLight && atmosStd.lights.fillLight);
    assert.ok(stdScene.fog && stdScene.fog.isFogExp2 && stdScene.fog.color.hex === palDay.fogHex);
    assert.equal(atmosStd.sunbeamsGroup.visible, true);

    for (const beam of atmosStd.sunbeamMeshes) {
        assert.equal(beam.material.depthWrite, false, 'Sunbeam cones must set depthWrite: false');
        assert.equal(beam.material.transparent, true);
        assert.equal(beam.material.blending, mockStd.THREE.AdditiveBlending, 'Sunbeams must use additive blending');
        assert.ok(beam.material.opacity > 0 && beam.material.opacity <= 0.2, 'Sunbeams must stay subtle low-opacity');
    }

    // Track Avatar Showcase stone pedestal position
    atmosStd.setShowcasePedestalPosition({ x: 4.5, y: 0.85, z: -3.2 });
    const pedestalBeam = atmosStd.sunbeamMeshes.find((m) => m.userData.sunbeamId === 'showcase-pedestal');
    assert.ok(pedestalBeam && Math.abs(pedestalBeam.position.x - 4.85) < 0.01, 'Showcase sunbeam must align over stone pedestal');

    // Animate 60 frames cleanly with zero NaN & live opacity/sway motion
    const opBefore = atmosStd.sunbeamMeshes[0].material.opacity;
    const rzBefore = atmosStd.sunbeamMeshes[0].rotation.z;
    for (let f = 1; f <= 60; f += 1) {
        atmosStd.update(1 / 60, f / 60);
        assert.equal(Number.isNaN(atmosStd.sunbeamMeshes[0].material.opacity), false);
        assert.equal(Number.isNaN(atmosStd.sunbeamMeshes[0].rotation.z), false);
    }
    assert.notEqual(atmosStd.sunbeamMeshes[0].material.opacity, opBefore, 'Sunbeam opacity should breathe gently');
    assert.notEqual(atmosStd.sunbeamMeshes[0].rotation.z, rzBefore, 'Sunbeam angle should sway subtly');

    // Switch to Sunset -> golden-apricot mist & warm peach/amber sky
    atmosStd.setTimeOfDay({ timePhase: 'sunset', isRestMode: false });
    assert.equal(atmosStd.lights.hemiLight.color.hex, palSunset.hemiSky);
    assert.equal(stdScene.fog.color.hex, palSunset.fogHex);
    assert.equal(atmosStd.sunbeamsGroup.visible, true);

    // Switch to Starry Rest Mode -> twilight indigo & sunbeams auto-disabled
    atmosStd.setTimeOfDay({ timePhase: 'night', isRestMode: true });
    assert.equal(atmosStd.lights.hemiLight.color.hex, palRest.hemiSky);
    assert.equal(stdScene.fog.color.hex, palRest.fogHex);
    assert.equal(atmosStd.sunbeamsGroup.visible, false, 'Starry Rest Mode must hide sunbeams');

    // Back to day, then Eco toggle disables sunbeams cleanly
    atmosStd.setTimeOfDay({ timePhase: 'day', isRestMode: false });
    assert.equal(atmosStd.sunbeamsGroup.visible, true);
    atmosStd.setEcoMode(true);
    assert.equal(atmosStd.sunbeamsGroup.visible, false, 'Eco mode must disable sunbeams');

    // 100% deterministic & idempotent dispose
    atmosStd.dispose();
    atmosStd.dispose();
    assert.equal(stdScene.children.length, 0, 'dispose() must remove all owned lights & sunbeam group from scene');
    const stdCounts = mockStd.counts();
    assert.equal(stdCounts.undisposedGeo, 0);
    assert.equal(stdCounts.undisposedMat, 0);

    // 1B. Eco mode: skips sunbeam geometry allocation completely
    const mockEco = createTrackingMockThree();
    const ecoScene = new mockEco.THREE.Scene();
    const atmosEco = pbrStd.applyMainIslandSunlitAtmosphere(mockEco.THREE, ecoScene, {
        graphicsMode: 'eco',
        isRestMode: false,
        timePhase: 'day'
    });
    assert.equal(atmosEco.stats.sunbeamCount, 0, 'Eco mode must create zero sunbeam cones');
    assert.equal(atmosEco.stats.hasThreePointLighting, true);
    assert.equal(atmosEco.stats.hasCoastalMist, true);
    for (let f = 1; f <= 60; f += 1) atmosEco.update(1 / 60, f / 60);
    atmosEco.dispose();
    assert.equal(mockEco.counts().undisposedGeo, 0);
    assert.equal(mockEco.counts().undisposedMat, 0);

    // 1C. Headless zero-canvas mode: both atmosphere helper and Storybook island trim run & dispose 100%
    const pbrHeadless = loadVisualPbrInVm({ enableCanvas2D: false });
    const mockHeadless = createTrackingMockThree();
    const headlessScene = new mockHeadless.THREE.Scene();
    const atmosHeadless = pbrHeadless.applyMainIslandSunlitAtmosphere(mockHeadless.THREE, headlessScene, {
        graphicsMode: 'standard',
        isRestMode: false,
        timePhase: 'day'
    });
    const trimHeadless = pbrHeadless.applyStorybookIslandAtmosphereAndTrim(mockHeadless.THREE, headlessScene, {
        preset: 'main_island',
        graphicsMode: 'standard',
        isRestMode: false,
        timePhase: 'day'
    });
    assert.equal(trimHeadless.stats.sunbeamCount, 3, 'Main Island Storybook trim mounts 3 sunbeams in standard headless mode');
    for (let f = 1; f <= 60; f += 1) {
        atmosHeadless.update(1 / 60, f / 60);
        trimHeadless.update(1 / 60, f / 60);
    }
    atmosHeadless.dispose();
    trimHeadless.dispose();
    const hCounts = mockHeadless.counts();
    assert.equal(hCounts.undisposedGeo, 0, 'Headless dispose leaked geometries');
    assert.equal(hCounts.undisposedMat, 0, 'Headless dispose leaked materials');
    assert.equal(hCounts.undisposedTex, 0, 'Headless dispose leaked textures');
});

// =========================================================================
// 2. HERO USER DASHBOARD & REAL-LIFE MILESTONE STEPPER PROOF (NODE VM)
// =========================================================================
test('v236 — 2. Hero User Dashboard: Dual-Economy pills, Daily Visit Bonus banner, 1→3→5→10→20 Stepper, 4-Tile Grid, Guest/Incognito & XSS/Zero-PII', () => {
    const { engine } = loadEmberHavenEngineForV236();
    let hudHtml = '';
    let sheetHtml = '';
    engine.isOpenFlag = true;
    engine.mode = 'sanctuary';
    engine.hudEl = {
        classList: { add() {}, remove() {}, toggle() {} },
        get innerHTML() { return hudHtml; },
        set innerHTML(v) { hudHtml = String(v || ''); },
        querySelector: () => null
    };
    engine.sheetEl = {
        className: '',
        hidden: true,
        get innerHTML() { return sheetHtml; },
        set innerHTML(v) { sheetHtml = String(v || ''); },
        querySelector: () => null
    };

    // Member with 4 Real-Life Gatherings, claimable Daily Sparks, and XSS payload attempt in title/name
    engine.state = {
        profile: { first_name: '<b>Josh</b> Reyes', display_name: 'Josh Reyes', streak_days: 4, ember_sparks: 80, lantern_level: 2 },
        sanctuary: { tree_stage: 3, community_water_total: 180 }
    };
    engine.preferencesState.koinonia_alias = '<b>Josh</b>';
    engine.preferencesState.incognito_mode = 0;
    engine.avatarState.saved = { robeColor: 'ocean-teal' };
    engine.avatarState.sparkBalance = 140;
    engine.avatarState.dailyStreak = 4;
    engine.avatarState.canClaimDailySparks = true;
    engine.avatarState.unlocks = {
        highestTitle: 'Harbor <img src=x onerror=alert(1)> Regular',
        highestTitleIcon: '📸',
        showcase: { attendedEvents: 4 }
    };
    engine.mirrorState.data = {
        identity: { firstName: 'Josh', accountTier: 'Committed Member' },
        attendance: { totalEventsAttended: 4, preRegCount: 3, lushnessTier: 3, outreachCount: 1 },
        growthJourney: { phaseNumber: 3, phaseName: 'Growing', pastoralDisclaimer: 'Participation & growth companion — never a holiness score.' }
    };

    // 2A. Render full My Journey (#ehMirrorModal) with Hero User Dashboard
    engine.renderMirrorModal();
    assert.ok(sheetHtml.includes('id="ehMirrorModal"'));
    assert.ok(sheetHtml.includes('data-eh-hero-dashboard="1"'));
    assert.ok(sheetHtml.includes('data-eh-hero-dual-economy="1"'));
    assert.ok(sheetHtml.includes('140 Daily Sparks'), 'Dual-Economy pill must show Daily Sparks balance');
    assert.ok(sheetHtml.includes('4 Real-Life Gatherings'), 'Dual-Economy pill must show Real-Life Gatherings');
    assert.ok(sheetHtml.includes('data-eh-claim-daily-sparks="1"'), 'Claimable Daily Visit Bonus button must appear');
    assert.ok(sheetHtml.includes('Claim +20 Daily Sparks · Day 5 Streak'), 'Daily Visit Bonus banner must display Day X Streak');

    // Stepper: 1 & 3 completed, 5 highlighted as next with exact unbuyable Faithful Flame reward!
    assert.ok(sheetHtml.includes('data-eh-rl-milestone-stepper="1"'));
    for (const stepNum of [1, 3, 5, 10, 20]) {
        assert.ok(sheetHtml.includes(`data-eh-rl-step="${stepNum}"`), `Stepper must include milestone ${stepNum}`);
    }
    assert.ok(sheetHtml.includes('class="eh-rl-step is-done" data-eh-rl-step="1"'));
    assert.ok(sheetHtml.includes('class="eh-rl-step is-done" data-eh-rl-step="3"'));
    assert.ok(sheetHtml.includes('class="eh-rl-step is-next" data-eh-rl-step="5"'));
    assert.ok(sheetHtml.includes('Faithful Flame') && sheetHtml.includes('Sunburst Gold + Soft Ember'), 'Next unbuyable reward at 5 Gatherings must be shown clearly');
    assert.ok(sheetHtml.includes('cannot be bought with Sparks'), 'Must emphasize unbuyable real-life reward');

    // 4-Tile Bright Quick Action Grid
    assert.ok(sheetHtml.includes('data-eh-hero-quick-grid="1"'));
    assert.ok(sheetHtml.includes('Wardrobe &amp; Shop'));
    assert.ok(sheetHtml.includes('Wall of Faith'));
    assert.ok(sheetHtml.includes('Top Podiums'));
    assert.ok(sheetHtml.includes('Grace Report'));

    // Zero PII, XSS Escaped, Non-Holiness Framing, Clean Copy (no unnecessary 3D), Zero Incognito toggle in #ehMirrorModal
    assert.equal(sheetHtml.includes('<img src=x onerror='), false, 'XSS payload in title must be HTML-escaped');
    assert.equal(sheetHtml.includes('<b>Josh</b>'), false, 'XSS payload in IGN must be HTML-escaped');
    assert.equal(sheetHtml.includes('Reyes'), false, 'Surname / PII must never appear in Hero Dashboard');
    assert.ok(/never a holiness score/i.test(sheetHtml));
    assert.equal(sheetHtml.includes('data-eh-pref-toggle="incognito_mode"'), false, 'v170 guardrail: zero incognito toggle inside #ehMirrorModal');
    const heroDashStart = sheetHtml.indexOf('data-eh-hero-dashboard="1"');
    const heroDashSlice = sheetHtml.slice(heroDashStart, sheetHtml.indexOf('<div class="eh-mirror-card eh-mirror-card--highlight">', heroDashStart));
    assert.equal(/\b3D\b/i.test(heroDashSlice), false, 'Hero User Dashboard must avoid unnecessary "3D" labels');

    // 2B. Already-claimed state + 20 Gatherings Legend completion + Status Popover (#ehStatusPopover) with Incognito ON
    engine.avatarState.canClaimDailySparks = false;
    engine.mirrorState.data.attendance.totalEventsAttended = 20;
    engine.preferencesState.incognito_mode = 1;
    engine.hudState.statusPopoverOpen = true;
    engine.renderHUD();
    assert.ok(hudHtml.includes('id="ehStatusPopover"'));
    assert.ok(hudHtml.includes('data-eh-hero-dashboard="1"'), 'Top-left Koinonia identity pill popover must render Hero User Dashboard');
    assert.ok(hudHtml.includes('Daily Sparks Claimed · Day 4 Streak'), 'Claimed state must show calm streak status');
    assert.ok(hudHtml.includes('All 5 Real-Life Gathering Milestones Completed!'), '20+ gatherings must show Legend completion message');
    assert.ok(hudHtml.includes('🔒 Hidden (Incognito)'), 'Status popover must honor Matthew 6 Incognito status');
    assert.ok(hudHtml.includes('👕 Customize Look'), 'v172 guardrail: status popover must preserve 👕 Customize Look');

    // 2C. Guest mode shows welcoming exploration prompt + 1-tap Upcoming Events
    engine.publicModeState.actorMode = 'guest';
    engine.preferencesState.incognito_mode = 0;
    const guestDash = engine.renderHeroUserDashboardHtml({ compact: false });
    assert.ok(guestDash.includes('Welcome to Koinonia Island!'));
    assert.ok(guestDash.includes('Upcoming Events') && guestDash.includes('data-eh-open-live-stage="1"'));
    assert.equal(guestDash.includes('data-eh-claim-daily-sparks="1"'), false, 'Guests must not see member daily sparks claim button');
});

// =========================================================================
// 3. DIAMOND TOP-3 PODIUM LEADERBOARDS & v236 PARITY / GUARDRAILS PROOF
// =========================================================================
test('v236 — 3. Diamond Top-3 Podiums (0/1/2/5 entries, Incognito exclusion, all hubs) & fog-portal-v236 Parity', async () => {
    const { engine, windowObj } = loadEmberHavenEngineForV236();
    assert.equal(typeof engine.renderDiamondPodiumLeaderboardHtml, 'function');
    assert.ok(windowObj.KoinoniaDiamondPodium && typeof windowObj.KoinoniaDiamondPodium.renderDiamondPodiumLeaderboardHtml === 'function');

    const renderPodium = engine.renderDiamondPodiumLeaderboardHtml;

    // 3A. 0-entry board
    const html0 = renderPodium([], { emptyText: 'No runs yet — climb first!' });
    assert.ok(html0.includes('data-eh-podium-empty="1"'));
    assert.ok(html0.includes('No runs yet — climb first!'));
    assert.ok(/never a holiness score/i.test(html0));

    // 3B. 1-entry board
    const html1 = renderPodium([{ rank: 1, displayName: 'Joshua Reyes', bestScore: 180, robeColor: 'sunburst-gold', isSelf: true }]);
    assert.ok(html1.includes('data-eh-podium-rank="1"') && html1.includes('👑'));
    assert.equal(html1.includes('data-eh-podium-rank="2"'), false, '1-entry board must not fabricate #2 slot');
    assert.equal(html1.includes('Reyes'), false, 'Podium must strip surnames / PII');
    assert.ok(html1.includes('Joshua') && html1.includes('180 pts'));

    // 3C. 2-entry board
    const html2 = renderPodium([
        { rank: 1, displayName: 'Grace', bestScore: 210, robeColor: 'ocean-teal' },
        { rank: 2, displayName: 'Mark', bestScore: 175, robeColor: 'ember-orange' }
    ]);
    assert.ok(html2.includes('data-eh-podium-rank="2"') && html2.includes('data-eh-podium-rank="1"'));
    assert.equal(html2.includes('data-eh-podium-rank="3"'), false, '2-entry board must not fabricate #3 slot');
    assert.ok(html2.indexOf('data-eh-podium-rank="2"') < html2.indexOf('data-eh-podium-rank="1"'), '#2 should sit left of #1');

    // 3D. 5-entry board + Matthew 6 Incognito exclusion + XSS escaping + #4+ warm-ivory pill rows + self highlight
    const html5 = renderPodium([
        { rank: 1, displayName: 'SecretPaul', bestScore: 999, isIncognito: true },
        { rank: 1, displayName: 'BartholomewCruz', bestScore: 250, robeColor: 'sunburst-gold', medal: 'gold' },
        { rank: 2, displayName: '<script>x</script>', bestScore: 220, robeColor: 'ocean-teal', medal: 'silver' },
        { rank: 3, displayName: 'Hannah@mail.com', bestScore: 195, robeColor: 'coral-rose', medal: 'bronze' },
        { rank: 4, displayName: 'Caleb', bestScore: 160, robeColor: 'sky-blue', isSelf: true },
        { rank: 5, displayName: 'Lydia', bestScore: 140, robeColor: 'forest-green' }
    ], {
        isIncognito: true,
        formatSubMeta: (e) => `${Number(e.bestScore) >= 200 ? 'Gold' : 'Silver'} tier`
    });
    assert.equal(html5.includes('SecretPaul'), false, 'Incognito entry MUST be 100% excluded from podium');
    assert.equal(html5.includes('<script>'), false, 'XSS in podium displayName must be escaped');
    assert.equal(html5.includes('@mail.com'), false, 'Email suffix must never leak on podium');
    assert.equal(html5.includes('BartholomewCruz'), false, 'IGN must truncate to <= 8 chars');
    assert.ok(html5.includes('Bartholo'), 'First 8 chars of IGN should render cleanly');
    assert.ok(html5.includes('eh-podium-diamond--gold') && html5.includes('eh-podium-diamond--teal') && html5.includes('eh-podium-diamond--coral'));
    assert.ok(html5.includes('data-eh-podium-rows="1"'));
    assert.ok(html5.includes('data-eh-podium-row-rank="4"') && html5.includes('eh-podium-row--self'));
    assert.ok(html5.includes('data-eh-podium-row-rank="5"'));
    assert.ok(html5.includes('Incognito Mode is ON'));
    assert.equal(/\b3D\b/i.test(html5), false, 'Diamond Podium markup must avoid unnecessary "3D" labels');

    // 3E. Verify Sports Fest, Summit Trials, Story Rescue, and Family Feud Pulse wiring
    const [ehSrc, sfSrc, stSrc, srSrc] = [
        fs.readFileSync(path.join(ROOT, 'public', 'js', 'ember-haven-3d.js'), 'utf8'),
        fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-sports-fest.js'), 'utf8'),
        fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-summit-trials.js'), 'utf8'),
        fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-story-rescue.js'), 'utf8')
    ];
    assert.ok(ehSrc.includes("boardKey: 'sports-fest-hoops'"));
    assert.ok(ehSrc.includes('boardKey: `sports-hub-${activeSportMeta.slug}`'));
    assert.ok(ehSrc.includes("boardKey: 'community-pulse'"));
    assert.ok(ehSrc.includes("boardKey: 'sanctuary-guardians'"));
    assert.ok(sfSrc.includes('KoinoniaDiamondPodium') && sfSrc.includes('sports-fest-${meta.slug}'));
    assert.ok(stSrc.includes('KoinoniaDiamondPodium') && stSrc.includes('summit-${course.slug}-${tier.key}'));
    assert.ok(srSrc.includes('KoinoniaDiamondPodium') && srSrc.includes("listAttr: 'data-ksr-leaderboard=\"1\"'"));

    // 3F. Full v236 Parity, Exact 31 SQLite Tables, Exact 3 Obby ESM Imports, Zero preserveDrawingBuffer & v189 CSS Guardrail
    const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const playHtml = fs.readFileSync(path.join(ROOT, 'public', 'play.html'), 'utf8');
    const playJoinHtml = fs.readFileSync(path.join(ROOT, 'public', 'play-join.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'index.html'), 'utf8');
    const faqJs = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'faq.js'), 'utf8');
    const ehCss = fs.readFileSync(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    const obbySrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-obby-core.js'), 'utf8');

    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v236';"));
    assert.ok(sw.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v236';"));
    for (const [label, src] of [['sw.js', sw], ['index.html', indexHtml], ['play.html', playHtml], ['play-join.html', playJoinHtml], ['faq.js', faqJs]]) {
        assert.equal(src.includes('?v=235'), false, `${label} must have zero stale ?v=235 references`);
    }
    const jsDir = path.join(ROOT, 'public', 'js');
    for (const f of fs.readdirSync(jsDir).filter((n) => n.endsWith('.js'))) {
        const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
        assert.equal(src.includes('?v=235'), false, `public/js/${f} must have zero stale ?v=235 references`);
        const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
        assert.equal(/preserveDrawingBuffer\s*:\s*true/.test(codeOnly), false, `public/js/${f} must NOT set preserveDrawingBuffer: true`);
    }

    // Exact 3 top-level static ESM imports in koinonia-obby-core.js
    const obbyImports = obbySrc.match(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];/gm) || [];
    assert.equal(obbyImports.length, 3, `Expected exact 3 top-level static ESM imports in koinonia-obby-core.js, found ${obbyImports.length}`);

    // FAQ v236 parity & Clean Copy Rule
    assert.equal(FAQ_ASSET_VERSION, '236');
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must match renderFaqPageHtml() byte-for-byte');
    assert.ok(faqHtml.includes('Synced · v236 / Current Portal Features'));
    for (const guideId of [
        'growth-koinonia-v236-hero-user-dashboard-and-milestone-stepper',
        'growth-koinonia-v236-diamond-top3-podium-standings'
    ]) {
        const idx = faqHtml.indexOf(`id="${guideId}"`);
        assert.ok(idx > 0, `FAQ must include guide ${guideId}`);
        const slice = faqHtml.slice(idx, faqHtml.indexOf('</article>', idx));
        assert.equal(/\b3D\b/i.test(slice), false, `v236 FAQ guide "${guideId}" must avoid unnecessary "3D" labels`);
    }

    // v189 CSS guardrail intact
    const landIdx = ehCss.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0);
    assert.equal(ehCss.slice(landIdx).includes('margin-left: auto'), false, 'v189 CSS guardrail: zero margin-left: auto after landscape block');

    // Exact 31 koinonia_* SQLite tables under PRAGMA foreign_keys = ON
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v236-schema-'));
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
