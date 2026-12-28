'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const PUBLIC_JS = path.join(ROOT, 'public', 'js');

const KoinoniaAvatar = require(path.join(PUBLIC_JS, 'koinonia-avatar.js'));
const helpFaq = require(path.join(ROOT, 'lib', 'help-faq.js'));

const TARGET_3D_GAMES = [
    'koinonia-dawnbreak-3d.js',
    'koinonia-builders-bay.js',
    'koinonia-summit-trials.js',
    'koinonia-campaigns.js',
    'koinonia-sports-fest.js',
    'koinonia-sports.js',
    'koinonia-story-rescue.js',
    'koinonia-alpha-hub.js'
];

function createMockThree() {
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
    class Quaternion { constructor() { this.x = 0; this.y = 0; this.z = 0; this.w = 1; } }
    class Color {
        constructor(v = 0xffffff) { this.hex = v; this.r = 1; this.g = 1; this.b = 1; }
        setHex(v) { this.hex = v; return this; }
        set(v) { this.hex = v; return this; }
        copy(c) { this.hex = c.hex; this.r = c.r; this.g = c.g; this.b = c.b; return this; }
        lerp(c, u) { this.r += (c.r - this.r) * u; this.g += (c.g - this.g) * u; this.b += (c.b - this.b) * u; return this; }
    }
    class Object3D {
        constructor() {
            this.position = new Vector3();
            this.rotation = new Vector3();
            this.scale = new Vector3(1, 1, 1);
            this.children = [];
            this.userData = {};
            this.visible = true;
            this.matrix = {};
        }
        add(...objs) { for (const o of objs) { if (o) { o.parent = this; this.children.push(o); } } return this; }
        remove(o) { const i = this.children.indexOf(o); if (i >= 0) this.children.splice(i, 1); }
        updateMatrix() {}
        traverse(fn) { fn(this); for (const c of this.children) { if (c && typeof c.traverse === 'function') c.traverse(fn); } }
        lookAt(x, y, z) { this._lastLookAt = { x, y, z }; }
    }
    class Group extends Object3D {}
    class Scene extends Object3D { constructor() { super(); this.fog = null; this.background = null; } }
    class PerspectiveCamera extends Object3D {
        constructor(fov = 46, aspect = 1.5, near = 0.2, far = 400) {
            super();
            this.fov = fov; this.aspect = aspect; this.near = near; this.far = far;
        }
        updateProjectionMatrix() { this._projUpdated = true; }
    }
    class BufferAttribute {
        constructor(arr, itemSize) { this.array = arr; this.itemSize = itemSize; this.count = Math.floor(arr.length / itemSize); this.needsUpdate = false; }
        getY(i) { return this.array[i * this.itemSize + 1] || 0; }
    }
    class Geometry {
        constructor() { this.attributes = {}; this.disposed = false; }
        setAttribute(k, v) { this.attributes[k] = v; }
        setIndex(idx) { this.index = idx; }
        rotateX() {}
        computeVertexNormals() {}
        dispose() { this.disposed = true; }
    }
    class Material {
        constructor(opts = {}) {
            this.color = new Color(opts.color || 0xffffff);
            this.emissive = new Color(opts.emissive || 0x000000);
            this.emissiveIntensity = opts.emissiveIntensity || 0;
            this.opacity = opts.opacity !== undefined ? opts.opacity : 1;
            this.disposed = false;
        }
        dispose() { this.disposed = true; }
    }
    class Mesh extends Object3D {
        constructor(geo, mat) { super(); this.geometry = geo; this.material = mat; }
    }
    class InstancedMesh extends Mesh {
        constructor(geo, mat, count) {
            super(geo, mat);
            this.isInstancedMesh = true;
            this.count = count;
            this.matrices = new Array(count);
            this.instanceMatrix = { needsUpdate: false };
        }
        setMatrixAt(i, m) { this.matrices[i] = m; }
    }
    class Points extends Mesh {}
    class Sprite extends Object3D { constructor(mat) { super(); this.material = mat; } }
    class CanvasTexture { constructor() { this.colorSpace = null; } dispose() {} }
    class Light extends Object3D {
        constructor(c, intensity = 1) {
            super();
            this.color = new Color(c);
            this.intensity = intensity;
            this.shadow = { mapSize: { width: 0, height: 0 }, camera: {} };
        }
    }
    class HemisphereLight extends Light { constructor(sky, ground, intensity) { super(sky, intensity); this.groundColor = new Color(ground); } }
    class DirectionalLight extends Light {}
    class PointLight extends Light {}
    class FogExp2 { constructor(color, density) { this.color = new Color(color); this.density = density; } }
    class WebGLRenderer {
        constructor(opts = {}) {
            this.opts = opts;
            this.domElement = createMockEventTarget();
            this.domElement.style = {};
            this.shadowMap = { enabled: false, type: null };
            this.outputColorSpace = null;
            this.toneMapping = null;
            this.toneMappingExposure = 1.0;
            this.pixelRatio = 1;
            this.disposed = false;
        }
        setPixelRatio(r) { this.pixelRatio = r; }
        setSize(w, h) { this.width = w; this.height = h; }
        render() { this._renderCount = (this._renderCount || 0) + 1; }
        dispose() { this.disposed = true; }
        forceContextLoss() {}
    }

    return {
        SRGBColorSpace: 'srgb',
        ACESFilmicToneMapping: 4,
        PCFShadowMap: 1,
        BackSide: 1,
        DoubleSide: 2,
        Vector3,
        Quaternion,
        Color,
        Object3D,
        Group,
        Scene,
        PerspectiveCamera,
        BufferAttribute,
        BufferGeometry: Geometry,
        BoxGeometry: Geometry,
        CylinderGeometry: Geometry,
        ConeGeometry: Geometry,
        SphereGeometry: Geometry,
        CircleGeometry: Geometry,
        PlaneGeometry: Geometry,
        TorusGeometry: Geometry,
        RingGeometry: Geometry,
        DodecahedronGeometry: Geometry,
        OctahedronGeometry: Geometry,
        IcosahedronGeometry: Geometry,
        MeshStandardMaterial: Material,
        MeshBasicMaterial: Material,
        PointsMaterial: Material,
        SpriteMaterial: Material,
        CanvasTexture,
        Sprite,
        Mesh,
        InstancedMesh,
        Points,
        HemisphereLight,
        DirectionalLight,
        PointLight,
        FogExp2,
        WebGLRenderer
    };
}

function createMockEventTarget() {
    const listeners = new Map();
    return {
        _listeners: listeners,
        addEventListener(type, fn) {
            if (!listeners.has(type)) listeners.set(type, new Set());
            listeners.get(type).add(fn);
        },
        removeEventListener(type, fn) {
            if (listeners.has(type)) listeners.get(type).delete(fn);
        },
        dispatch(type, ev) {
            const set = listeners.get(type);
            if (!set) return;
            for (const fn of set) fn(ev);
        },
        listenerCount(type) {
            return listeners.has(type) ? listeners.get(type).size : 0;
        }
    };
}

function loadEsmInVm(relPath, extraGlobals = {}) {
    const fullPath = path.join(PUBLIC_JS, relPath);
    let src = fs.readFileSync(fullPath, 'utf8');
    // Strip ESM import statements and rewrite export keywords for Node VM evaluation
    src = src.replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '');
    src = src.replace(/export\s+default\s+([^;]+);?/g, 'module.exports.default = $1;');
    src = src.replace(/^\s*export\s*\{([^}]+)\};?\s*$/gm, (_m, list) => list.split(',').map((s) => {
        const parts = s.trim().split(/\s+as\s+/);
        const local = parts[0].trim();
        const exported = (parts[1] || parts[0]).trim();
        return local ? `module.exports.${exported} = ${local};` : '';
    }).join('\n'));
    src = src.replace(/\bexport\s+(?:async\s+)?(const|let|var|function|class)\s+([A-Za-z0-9_$]+)/g, (m, kw, name) => m.replace(/^export\s+/, ''));

    // Collect top-level exported names from original file
    const orig = fs.readFileSync(fullPath, 'utf8');
    const names = [];
    const re = /\bexport\s+(?:const|let|var|function|class)\s+([A-Za-z0-9_$]+)/g;
    let m;
    while ((m = re.exec(orig)) !== null) names.push(m[1]);
    const exportTail = names.map((n) => `if (typeof ${n} !== 'undefined') module.exports.${n} = ${n};`).join('\n');

    const sandbox = {
        module: { exports: {} },
        exports: {},
        console,
        Math,
        Date,
        Map,
        Set,
        Float32Array,
        Uint16Array,
        Int32Array,
        Number,
        Object,
        Array,
        String,
        Boolean,
        RegExp,
        Error,
        setTimeout,
        clearTimeout,
        performance: { now: () => Date.now() },
        ...extraGlobals
    };
    sandbox.globalThis = sandbox;
    sandbox.window = sandbox.window || sandbox;
    vm.runInNewContext(`${src}\n${exportTail}`, sandbox, { filename: fullPath });
    return sandbox.module.exports;
}

test('1. Static ESM import/export parity across all public/js/koinonia-*.js & ember-haven-3d.js (zero stale ?v=199)', () => {
    const jsFiles = fs.readdirSync(PUBLIC_JS).filter((f) => f === 'ember-haven-3d.js' || f.startsWith('koinonia-'));
    assert.ok(jsFiles.includes('koinonia-main-map-rig.js'), 'koinonia-main-map-rig.js must exist');
    assert.ok(jsFiles.includes('koinonia-dawnbreak-3d.js'), 'koinonia-dawnbreak-3d.js must exist');

    for (const file of jsFiles) {
        const src = fs.readFileSync(path.join(PUBLIC_JS, file), 'utf8');
        assert.equal(src.includes('?v=199'), false, `${file} must not contain stale ?v=199 imports`);

        // Verify every relative import resolves to an existing file and exports requested symbols
        const importRe = /import\s+\{([^}]+)\}\s+from\s+['"]\.\/([^'"?]+)(?:\?v=(\d+))?['"]/g;
        let match;
        while ((match = importRe.exec(src)) !== null) {
            const symbols = match[1].split(',').map((s) => s.trim().split(/\s+as\s+/)[0].trim()).filter(Boolean);
            const targetFile = match[2];
            const versionTag = match[3];
            assert.equal(versionTag, '209', `${file} import of ${targetFile} must use ?v=209`);
            const targetPath = path.join(PUBLIC_JS, targetFile);
            assert.ok(fs.existsSync(targetPath), `${file} imports missing ${targetFile}`);
            const targetSrc = fs.readFileSync(targetPath, 'utf8');
            for (const sym of symbols) {
                const hasExport = new RegExp(`export\\s+(?:async\\s+)?(?:const|let|var|function|class)\\s+${sym}\\b|export\\s*\\{[^}]*\\b${sym}\\b`).test(targetSrc);
                assert.ok(hasExport, `${targetFile} must export "${sym}" imported by ${file}`);
            }
        }
    }
});

test('2. Camera & Movement Audit (Node VM): koinonia-main-map-rig.js follow, 360 orbit, pinch/wheel/button zoom, camera-relative move & dispose + all 3D games wired', () => {
    const THREE = createMockThree();
    const rigMod = loadEsmInVm('koinonia-main-map-rig.js', {
        DEFAULT_THREE: THREE,
        buildScenicHorizonBackdrop: (_T, _scene, opts) => ({
            group: new THREE.Group(),
            opts,
            update() {},
            setRestMode() {},
            dispose() {}
        })
    });

    const canvas = createMockEventTarget();
    const win = createMockEventTarget();
    const camera = new THREE.PerspectiveCamera(46, 1.5, 0.2, 400);

    const rig = rigMod.createMainMapCameraRig({
        canvas,
        windowObj: win,
        azimuth: 0,
        elevation: 0.45,
        radius: 18,
        minRadius: 8,
        maxRadius: 40,
        followYOffset: 1.2
    });

    assert.equal(canvas.listenerCount('pointerdown'), 1);
    assert.equal(canvas.listenerCount('wheel'), 1);
    assert.equal(win.listenerCount('pointermove'), 1);

    // 2a. Smooth follow tracking
    rig.update(camera, 0.05, { x: 10, y: 0.5, z: -6 });
    assert.ok(rig.state.lookX > 0 && rig.state.lookZ < 0, 'Camera rig must damp-follow moving target');

    // 2b. 1-finger / mouse drag-to-orbit (azimuth + elevation/polar)
    const azBefore = rig.targetAzimuth;
    const polarBefore = rig.targetPolar;
    canvas.dispatch('pointerdown', { pointerId: 1, clientX: 200, clientY: 200 });
    win.dispatch('pointermove', { pointerId: 1, clientX: 280, clientY: 240 });
    win.dispatch('pointerup', { pointerId: 1 });
    assert.notEqual(rig.targetAzimuth, azBefore, 'Dragging horizontally must rotate azimuth');
    assert.notEqual(rig.targetPolar, polarBefore, 'Dragging vertically must adjust polar/elevation pitch');

    // 2c. 2-finger pinch-to-zoom
    const radBeforePinch = rig.targetRadius;
    canvas.dispatch('pointerdown', { pointerId: 10, clientX: 100, clientY: 100 });
    canvas.dispatch('pointerdown', { pointerId: 11, clientX: 200, clientY: 100 });
    win.dispatch('pointermove', { pointerId: 11, clientX: 300, clientY: 100 }); // fingers apart -> zoom in
    win.dispatch('pointerup', { pointerId: 10 });
    win.dispatch('pointerup', { pointerId: 11 });
    assert.ok(rig.targetRadius < radBeforePinch, '2-finger pinch apart must zoom in');

    // 2d. Mouse wheel & HUD button zoom + recenter
    const radBeforeWheel = rig.targetRadius;
    canvas.dispatch('wheel', { deltaY: 120, preventDefault() {} });
    assert.ok(rig.targetRadius > radBeforeWheel, 'Mouse wheel down must zoom out');
    const radAfterIn = rig.zoomIn();
    assert.ok(radAfterIn < rig.targetRadius + 0.01);
    rig.recenter({ x: 0, y: 0, z: 0 }, { immediate: true });
    assert.equal(rig.azimuth, 0);

    // 2e. Exact Main-Map camera-relative movement vector math
    rig.state.azimuth = Math.PI / 2; // camera looking from +X toward -X
    const fwd = rig.getCameraRelativeMove(0, -1); // push stick forward (inZ = -1)
    assert.ok(Math.abs(fwd.x - (-1)) < 1e-6 && Math.abs(fwd.z) < 1e-6, 'Forward must align with rotated camera');
    const right = rig.getCameraRelativeMove(1, 0);
    assert.ok(Math.abs(right.x) < 1e-6 && Math.abs(right.z - (-1)) < 1e-6, 'Right strafe must stay orthogonal to camera');

    // 2f. Clean dispose removes all listeners
    rig.dispose();
    assert.equal(canvas.listenerCount('pointerdown'), 0, 'dispose() must remove pointerdown');
    assert.equal(canvas.listenerCount('wheel'), 0, 'dispose() must remove wheel');
    assert.equal(win.listenerCount('pointermove'), 0, 'dispose() must remove pointermove');
    assert.equal(win.listenerCount('pointerup'), 0, 'dispose() must remove pointerup');

    // 2g. Every 3D game module + Rescue mode in ember-haven-3d.js wires into createMainMapCameraRig
    for (const gameFile of [...TARGET_3D_GAMES, 'koinonia-obby-core.js', 'ember-haven-3d.js']) {
        const src = fs.readFileSync(path.join(PUBLIC_JS, gameFile), 'utf8');
        assert.ok(
            src.includes('createMainMapCameraRig'),
            `${gameFile} must wire into createMainMapCameraRig`
        );
    }
});

test('3. 100% Universal Custom Avatar Carry-Over Audit (Node VM): ocean-teal + spiky + guitar + "I Am Loved" across ALL 3D games', () => {
    const THREE = createMockThree();
    const customAvatar = {
        robeColor: 'ocean-teal',
        hairStyle: 'spiky',
        hairColor: 'warm-black',
        skinTone: 'tone-4',
        accessory: 'guitar'
    };
    const customName = 'I Am Loved';

    const sharedGlobals = {
        DEFAULT_THREE: THREE,
        THREE,
        KoinoniaAvatar,
        EmberHavenEngine: {
            getActivePlayerAvatarConfig: () => ({ ...customAvatar }),
            getLocalPlayerDisplayName: () => customName
        },
        buildScenicHorizonBackdrop: (_T, _scene, opts) => ({
            group: new THREE.Group(),
            opts,
            update() {},
            setRestMode() {},
            dispose() {}
        })
    };

    const rigMod = loadEsmInVm('koinonia-main-map-rig.js', sharedGlobals);

    // 3a. Direct createActivePlayerAvatar verification (explicit + fallback to EmberHavenEngine)
    const builtDirect = rigMod.createActivePlayerAvatar(THREE, {
        avatarConfig: customAvatar,
        displayName: customName
    });
    assert.equal(builtDirect.avatarConfig.robeColor, 'ocean-teal');
    assert.equal(builtDirect.avatarConfig.accessory, 'guitar');
    assert.equal(builtDirect.displayName, 'I Am Loved');
    assert.equal(builtDirect.group.userData.appliedAvatarConfig.robeColor, 'ocean-teal');
    assert.equal(builtDirect.group.userData.appliedAvatarConfig.accessory, 'guitar');
    assert.equal(builtDirect.group.userData.displayName, 'I Am Loved');
    builtDirect.dispose();

    const builtFromEngine = rigMod.createActivePlayerAvatar(THREE, {});
    assert.equal(builtFromEngine.avatarConfig.robeColor, 'ocean-teal', 'Must pull custom avatar from EmberHavenEngine when omitted');
    assert.equal(builtFromEngine.avatarConfig.accessory, 'guitar');
    assert.equal(builtFromEngine.displayName, 'I Am Loved', 'Must preserve "I Am Loved" from EmberHavenEngine');
    builtFromEngine.dispose();

    // 3b. Dawnbreak 3D engine (Node VM live scene instantiation)
    const dawnMod = loadEsmInVm('koinonia-dawnbreak-3d.js', {
        ...sharedGlobals,
        ...rigMod,
        sampleOceanWaveHeight: () => 0,
        triggerControlFeedback: () => {},
        updateJoystickVisuals: () => {}
    });
    const dbEngine = new dawnMod.DawnbreakMissionEngine({
        THREE,
        avatarConfig: customAvatar,
        displayName: customName
    });
    dbEngine.initScene({ width: 960, height: 540 });
    assert.equal(dbEngine.avatarConfig.robeColor, 'ocean-teal');
    assert.equal(dbEngine.avatarConfig.accessory, 'guitar');
    assert.equal(dbEngine.displayName, 'I Am Loved');
    assert.equal(dbEngine.playerGroup.userData.appliedAvatarConfig.robeColor, 'ocean-teal');
    assert.equal(dbEngine.playerGroup.userData.displayName, 'I Am Loved');
    assert.ok(dbEngine.cameraRig && dbEngine.cameraRig.isMainMapCameraRig, 'Dawnbreak must initialize MainMapCameraRig');
    dbEngine.dispose();

    // 3c. Builders Bay engine (Node VM live instantiation)
    const bbMod = loadEsmInVm('koinonia-builders-bay.js', {
        ...sharedGlobals,
        ...rigMod,
        sampleOceanWaveHeight: () => 0,
        triggerControlFeedback: () => {},
        updateJoystickVisuals: () => {}
    });
    const bbEngine = bbMod.createBuildersBayEngine({
        THREE,
        avatarConfig: customAvatar,
        displayName: customName
    });
    assert.equal(bbEngine.getPlayerAvatarConfig().robeColor, 'ocean-teal');
    assert.equal(bbEngine.getPlayerAvatarConfig().accessory, 'guitar');
    bbEngine.dispose();

    // 3d. Sports Fest engine (Node VM live instantiation)
    const sfMod = loadEsmInVm('koinonia-sports-fest.js', {
        ...sharedGlobals,
        ...rigMod,
        triggerControlFeedback: () => {},
        updateJoystickVisuals: () => {}
    });
    const sfEngine = sfMod.createSportsFestEngine({
        THREE,
        sportSlug: 'volley-rally',
        avatarConfig: customAvatar,
        displayName: customName
    });
    assert.equal(sfEngine.getPlayerAvatarConfig().robeColor, 'ocean-teal');
    assert.equal(sfEngine.getPlayerAvatarConfig().accessory, 'guitar');
    sfEngine.dispose();

    // 3e. Static audit: EVERY 3D game module + ember-haven-3d.js uses createActivePlayerAvatar / resolveActivePlayerAvatarConfig / getActivePlayerAvatarConfig
    for (const gameFile of ['koinonia-dawnbreak-3d.js', 'koinonia-builders-bay.js', 'koinonia-sports-fest.js', 'koinonia-sports.js', 'koinonia-story-rescue.js', 'koinonia-alpha-hub.js', 'koinonia-obby-core.js']) {
        const src = fs.readFileSync(path.join(PUBLIC_JS, gameFile), 'utf8');
        assert.ok(src.includes('createActivePlayerAvatar'), `${gameFile} must build player avatar via createActivePlayerAvatar`);
    }
    for (const wrapper of ['koinonia-summit-trials.js', 'koinonia-campaigns.js']) {
        const src = fs.readFileSync(path.join(PUBLIC_JS, wrapper), 'utf8');
        assert.ok(src.includes('resolveActivePlayerAvatarConfig'), `${wrapper} must resolve avatar via resolveActivePlayerAvatarConfig`);
        assert.ok(src.includes('resolveActivePlayerDisplayName'), `${wrapper} must pass displayName via resolveActivePlayerDisplayName`);
    }
    const ehSrc = fs.readFileSync(path.join(PUBLIC_JS, 'ember-haven-3d.js'), 'utf8');
    assert.equal(
        ehSrc.includes('const savedAvatar = this.sanitizeAvatarConfigSafe(this.avatarState && this.avatarState.saved);'),
        false,
        'ember-haven-3d.js must never bypass getActivePlayerAvatarConfig() in game launchers or Rescue mode'
    );
});

test('4. Main-Map Crisp Aesthetic Audit + SW/FAQ v200 parity + 28 koinonia_* tables intact', () => {
    const THREE = createMockThree();
    const renderer = new THREE.WebGLRenderer();
    const scene = new THREE.Scene();

    const rigMod = loadEsmInVm('koinonia-main-map-rig.js', {
        DEFAULT_THREE: THREE,
        buildScenicHorizonBackdrop: (T, sc, opts) => {
            const g = new T.Group();
            sc.add(g);
            return { group: g, opts, update() {}, setRestMode() {}, dispose() {} };
        }
    });

    // 4a. Lighting & renderer polish
    const lightHandle = rigMod.applyMainMapLightingAndAtmosphere(THREE, scene, renderer, { preset: 'golden' });
    assert.equal(renderer.outputColorSpace, THREE.SRGBColorSpace);
    assert.equal(renderer.toneMapping, THREE.ACESFilmicToneMapping);
    assert.ok(renderer.toneMappingExposure >= 1.0);
    assert.ok(lightHandle.hemi && lightHandle.sun && lightHandle.fillLight);

    // 4b. Scenic base with InstancedMesh foliage
    const scenic = rigMod.buildMainMapScenicBase(THREE, scene, {
        islandRadius: 24,
        includeIslandBase: true,
        includeNature: true,
        treeCount: 6,
        bushCount: 6,
        flowerCount: 8,
        boulderCount: 4
    });
    assert.ok(scenic.horizonHandle, 'buildMainMapScenicBase must attach scenic horizon');
    assert.ok(scenic.natureHandles.palmTrunks && scenic.natureHandles.palmTrunks.isInstancedMesh);
    assert.ok(scenic.natureHandles.bushes && scenic.natureHandles.bushes.isInstancedMesh);
    assert.ok(scenic.natureHandles.flowers && scenic.natureHandles.flowers.isInstancedMesh);
    assert.ok(scenic.natureHandles.boulders && scenic.natureHandles.boulders.isInstancedMesh);
    scenic.dispose();
    lightHandle.dispose();

    // 4c. Dawnbreak 3D uses Main-Map lighting, scenic base, InstancedMesh palms & Harbor Chapel
    const dbSrc = fs.readFileSync(path.join(PUBLIC_JS, 'koinonia-dawnbreak-3d.js'), 'utf8');
    assert.ok(dbSrc.includes('applyMainMapLightingAndAtmosphere'));
    assert.ok(dbSrc.includes('buildMainMapScenicBase'));
    assert.ok(dbSrc.includes('InstancedMesh'));

    // 4d. Service Worker & FAQ v200 parity
    const swSrc = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
    assert.ok(swSrc.includes("const CACHE_NAME = 'fog-portal-v209';"));
    assert.ok(swSrc.includes("'/js/koinonia-main-map-rig.js?v=209'"));
    assert.ok(swSrc.includes('staleWhileRevalidateStatic'));
    assert.equal(helpFaq.FAQ_ASSET_VERSION, '209');
    const faqHtml = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'index.html'), 'utf8');
    assert.ok(faqHtml.includes('v201'));
    assert.ok(faqHtml.includes('/js/fog-faq.js?v=209'));

    // 4e. Exact 28 koinonia_* tables intact in lib/koinonia-schema.js
    const schemaSrc = fs.readFileSync(path.join(ROOT, 'lib', 'koinonia-schema.js'), 'utf8');
    const tableSet = new Set();
    const tblRe = /CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+(koinonia_[a-z0-9_]+)/gi;
    let tm;
    while ((tm = tblRe.exec(schemaSrc)) !== null) tableSet.add(tm[1].toLowerCase());
    assert.equal(tableSet.size, 30, `Expected exactly 30 koinonia_* tables in lib/koinonia-schema.js, found ${tableSet.size}`);
});
