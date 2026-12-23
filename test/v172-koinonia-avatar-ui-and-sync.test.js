'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const fsp = fs.promises;
const repositoryRoot = path.resolve(__dirname, '..');

const KoinoniaAvatar = require('../public/js/koinonia-avatar.js');
const {
    FAQ_ASSET_VERSION,
    renderFaqPageHtml
} = require('../lib/help-faq');

function createMockThreeSandbox() {
    let createdGeos = 0;
    let disposedGeos = 0;
    let createdMats = 0;
    let disposedMats = 0;

    class Vec3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        setScalar(s) { this.x = s; this.y = s; this.z = s; return this; }
        copy(other) { this.x = other.x; this.y = other.y; this.z = other.z; return this; }
    }

    class MockColor {
        constructor(hex = 0xffffff) { this.hex = hex; this.r = 1; this.g = 1; this.b = 1; }
        setHex(hex) { this.hex = hex; return this; }
        set(val) { this.hex = val; return this; }
        copy(other) { if (other) { this.hex = other.hex; this.r = other.r; this.g = other.g; this.b = other.b; } return this; }
        lerp() { return this; }
        clone() { return new MockColor(this.hex); }
    }

    class Obj3D {
        constructor() {
            this.name = '';
            this.position = new Vec3();
            this.rotation = new Vec3();
            this.scale = new Vec3(1, 1, 1);
            this.children = [];
            this.parent = null;
            this.userData = {};
            this.visible = true;
            this.matrix = {};
        }
        add(...items) {
            for (const item of items) {
                if (!item) continue;
                item.parent = this;
                this.children.push(item);
            }
            return this;
        }
        remove(...items) {
            for (const item of items) {
                const idx = this.children.indexOf(item);
                if (idx >= 0) {
                    this.children.splice(idx, 1);
                    item.parent = null;
                }
            }
            return this;
        }
        traverse(cb) {
            cb(this);
            for (const child of this.children) {
                if (child && typeof child.traverse === 'function') child.traverse(cb);
            }
        }
        updateMatrix() {}
    }

    class MockGeo {
        constructor(geoType = 'BufferGeometry') {
            createdGeos += 1;
            this.geoType = geoType;
            this.disposed = false;
            this.attributes = {
                position: {
                    count: 0,
                    array: new Float32Array(0),
                    needsUpdate: false,
                    setXYZ() {},
                    getX() { return 0; },
                    getY() { return 0; },
                    getZ() { return 0; },
                    setX() {},
                    setZ() {}
                }
            };
        }
        setAttribute(name, attr) { this.attributes[name] = attr; }
        scale() {}
        rotateX() {}
        rotateY() {}
        rotateZ() {}
        computeVertexNormals() {}
        dispose() {
            assert.equal(this.disposed, false, 'Geometry must never be double-disposed');
            this.disposed = true;
            disposedGeos += 1;
        }
    }

    class MockConeGeo extends MockGeo {
        constructor(...args) {
            super('ConeGeometry');
            this.args = args;
        }
    }

    class MockMat {
        constructor(opts = {}) {
            createdMats += 1;
            this.disposed = false;
            Object.assign(this, opts);
            this.color = new MockColor(opts.color !== undefined ? opts.color : 0xffffff);
        }
        dispose() {
            assert.equal(this.disposed, false, 'Material must never be double-disposed');
            this.disposed = true;
            disposedMats += 1;
        }
    }

    class MockMesh extends Obj3D {
        constructor(geometry, material) {
            super();
            this.geometry = geometry;
            this.material = material;
        }
    }

    class MockInstancedMesh extends MockMesh {
        constructor(geometry, material, count) {
            super(geometry, material);
            this.count = count;
            this.instanceMatrix = { needsUpdate: false };
            this.instanceColor = { needsUpdate: false };
            this.recordedColors = [];
        }
        setMatrixAt() {}
        setColorAt(idx, colorObj) {
            this.recordedColors[idx] = colorObj ? colorObj.hex : null;
        }
    }

    class MockSprite extends Obj3D {
        constructor(material) {
            super();
            this.material = material;
        }
    }

    class MockTexture {
        constructor() {
            this.disposed = false;
            this.needsUpdate = false;
        }
        dispose() {
            this.disposed = true;
        }
    }

    class MockLight extends Obj3D {
        constructor(color = 0xffffff, intensity = 1, distance = 0) {
            super();
            this.color = new MockColor(color);
            this.intensity = intensity;
            this.distance = distance;
            this.castShadow = false;
            this.shadow = {
                mapSize: new Vec3(512, 512, 0),
                camera: {}
            };
        }
    }

    class MockCamera extends Obj3D {
        constructor() { super(); }
        lookAt() {}
    }

    class MockBufferAttribute {
        constructor(array, itemSize) {
            this.array = array;
            this.itemSize = itemSize;
            this.count = array ? Math.floor(array.length / Math.max(1, itemSize)) : 0;
            this.needsUpdate = false;
        }
        setXYZ() {}
        getY() { return 0; }
    }

    class MockFogExp2 {
        constructor(color, density) { this.color = color; this.density = density; }
    }

    const THREE = {
        Scene: Obj3D,
        Group: Obj3D,
        Object3D: Obj3D,
        Vector3: Vec3,
        Color: MockColor,
        FogExp2: MockFogExp2,
        PerspectiveCamera: MockCamera,
        HemisphereLight: MockLight,
        DirectionalLight: MockLight,
        PointLight: MockLight,
        BufferAttribute: MockBufferAttribute,
        Mesh: MockMesh,
        InstancedMesh: MockInstancedMesh,
        Sprite: MockSprite,
        CanvasTexture: MockTexture,
        BufferGeometry: MockGeo,
        BoxGeometry: MockGeo,
        CircleGeometry: MockGeo,
        ConeGeometry: MockConeGeo,
        CylinderGeometry: MockGeo,
        DodecahedronGeometry: MockGeo,
        IcosahedronGeometry: MockGeo,
        OctahedronGeometry: MockGeo,
        PlaneGeometry: MockGeo,
        RingGeometry: MockGeo,
        SphereGeometry: MockGeo,
        TorusGeometry: MockGeo,
        MeshStandardMaterial: MockMat,
        MeshBasicMaterial: MockMat,
        SpriteMaterial: MockMat,
        BackSide: 1,
        DoubleSide: 2,
        SRGBColorSpace: 'srgb'
    };

    const mockDocument = {
        addEventListener() {},
        removeEventListener() {},
        createElement(tag) {
            if (tag === 'canvas') {
                return {
                    width: 256,
                    height: 64,
                    getContext() {
                        return {
                            font: '',
                            fillStyle: '',
                            strokeStyle: '',
                            lineWidth: 1,
                            textAlign: 'left',
                            textBaseline: 'alphabetic',
                            measureText(txt) { return { width: String(txt || '').length * 14 }; },
                            clearRect() {},
                            beginPath() {},
                            moveTo() {},
                            lineTo() {},
                            quadraticCurveTo() {},
                            arc() {},
                            closePath() {},
                            fill() {},
                            stroke() {},
                            fillText() {}
                        };
                    }
                };
            }
            return {};
        }
    };

    return {
        THREE,
        mockDocument,
        stats: () => ({ createdGeos, disposedGeos, createdMats, disposedMats })
    };
}

function loadWorldMapModule({ withKoinoniaAvatar = true } = {}) {
    const raw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-world-map.js'), 'utf8');
    const transformed = raw
        .replace(/^import \* as THREE from '[^']+';\s*$/m, '')
        .replace(/\bexport const /g, 'const ')
        .replace(/\bexport function /g, 'function ')
        + `\nmodule.exports = {
            CAMERA_MIN_RADIUS,
            CAMERA_MAX_RADIUS,
            updateArchipelagoCamera,
            buildCampfireSeatingCircle,
            createPilgrimAvatar,
            createPlayerWalkerController,
            previewLocalAvatar,
            setAvatarPreviewYawOffset,
            createOuterCrowdManager,
            updatePlayerWalk
        };`;

    const env = createMockThreeSandbox();
    const sandbox = {
        THREE: env.THREE,
        document: env.mockDocument,
        window: {},
        module: { exports: {} },
        exports: {},
        Math,
        Number,
        String,
        Array,
        Object,
        Set,
        Map,
        Date,
        Float32Array,
        Boolean,
        parseInt,
        isFinite
    };
    sandbox.globalThis = sandbox;
    if (withKoinoniaAvatar) {
        sandbox.KoinoniaAvatar = KoinoniaAvatar;
        sandbox.window.KoinoniaAvatar = KoinoniaAvatar;
    }
    vm.runInNewContext(transformed, sandbox, { filename: 'koinonia-world-map.vm.js' });
    return {
        mod: sandbox.module.exports,
        THREE: env.THREE,
        stats: env.stats,
        sandbox
    };
}

function loadPostcardModule({ withKoinoniaAvatar = true } = {}) {
    const raw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-postcard.js'), 'utf8');
    const transformed = raw
        .replace(/\bexport const /g, 'const ')
        .replace(/\bexport async function /g, 'async function ')
        .replace(/\bexport function /g, 'function ')
        + `\nmodule.exports = {
            POSTCARD_FORMATS,
            sanitizePostcardFirstName,
            resolvePostcardAccentPalette,
            composeKoinoniaPostcard
        };`;

    const drawnTexts = [];
    const fillStylesUsed = [];
    const strokeStylesUsed = [];
    const mockDocument = {
        addEventListener() {},
        removeEventListener() {},
        createElement(tag) {
            if (tag === 'canvas') {
                return {
                    width: 1080,
                    height: 1920,
                    getContext() {
                        const ctx = {
                            _fillStyle: '',
                            _strokeStyle: '',
                            get fillStyle() { return this._fillStyle; },
                            set fillStyle(v) { this._fillStyle = v; if (typeof v === 'string') fillStylesUsed.push(v); },
                            get strokeStyle() { return this._strokeStyle; },
                            set strokeStyle(v) { this._strokeStyle = v; if (typeof v === 'string') strokeStylesUsed.push(v); },
                            lineWidth: 1,
                            font: '',
                            textAlign: 'left',
                            textBaseline: 'alphabetic',
                            shadowColor: '',
                            shadowBlur: 0,
                            shadowOffsetY: 0,
                            save() {},
                            restore() {},
                            clip() {},
                            beginPath() {},
                            moveTo() {},
                            lineTo() {},
                            arcTo() {},
                            quadraticCurveTo() {},
                            bezierCurveTo() {},
                            ellipse() {},
                            translate() {},
                            rotate() {},
                            scale() {},
                            closePath() {},
                            arc() {},
                            fill() {},
                            stroke() {},
                            fillRect() {},
                            drawImage() {},
                            createLinearGradient() { return { addColorStop() {} }; },
                            createRadialGradient() { return { addColorStop() {} }; },
                            measureText(txt) { return { width: String(txt || '').length * 10 }; },
                            fillText(txt) { drawnTexts.push(String(txt || '')); }
                        };
                        return ctx;
                    },
                    toDataURL() {
                        return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
                    }
                };
            }
            return {};
        }
    };

    const sandbox = {
        document: mockDocument,
        window: {},
        Blob,
        atob: (s) => Buffer.from(s, 'base64').toString('binary'),
        Uint8Array,
        module: { exports: {} },
        exports: {},
        Math,
        Number,
        String,
        Array,
        Object,
        Boolean,
        Promise,
        parseInt,
        isFinite
    };
    sandbox.globalThis = sandbox;
    if (withKoinoniaAvatar) {
        sandbox.KoinoniaAvatar = KoinoniaAvatar;
        sandbox.window.KoinoniaAvatar = KoinoniaAvatar;
    }
    vm.runInNewContext(transformed, sandbox, { filename: 'koinonia-postcard.vm.js' });
    return {
        mod: sandbox.module.exports,
        drawnTexts,
        fillStylesUsed,
        strokeStylesUsed
    };
}

function loadChaptersModule({ withKoinoniaAvatar = true } = {}) {
    const raw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'ember-haven-chapters.js'), 'utf8');
    const transformed = raw
        .replace(/^import \* as THREE from '[^']+';\s*$/m, '')
        .replace(/\bexport const /g, 'const ')
        .replace(/\bexport function /g, 'function ')
        + `\nmodule.exports = {
            createChapterStage,
            disposeChapterObjectTree
        };`;

    const env = createMockThreeSandbox();
    let disposeAvatarPartsCalls = 0;
    let buildAvatarPartsCalls = 0;
    let applyAvatarAppearanceCalls = 0;
    const wrappedAvatarApi = withKoinoniaAvatar ? {
        ...KoinoniaAvatar,
        buildAvatarParts(...args) {
            buildAvatarPartsCalls += 1;
            return KoinoniaAvatar.buildAvatarParts(...args);
        },
        applyAvatarAppearance(...args) {
            applyAvatarAppearanceCalls += 1;
            return KoinoniaAvatar.applyAvatarAppearance(...args);
        },
        disposeAvatarParts(...args) {
            disposeAvatarPartsCalls += 1;
            return KoinoniaAvatar.disposeAvatarParts(...args);
        }
    } : null;

    const sandbox = {
        THREE: env.THREE,
        document: env.mockDocument,
        window: { innerWidth: 1280, innerHeight: 720 },
        module: { exports: {} },
        exports: {},
        Math,
        Number,
        String,
        Array,
        Object,
        Set,
        Map,
        Date,
        Float32Array,
        Boolean,
        parseInt,
        isFinite
    };
    sandbox.globalThis = sandbox;
    if (wrappedAvatarApi) {
        sandbox.KoinoniaAvatar = wrappedAvatarApi;
        sandbox.window.KoinoniaAvatar = wrappedAvatarApi;
    }
    vm.runInNewContext(transformed, sandbox, { filename: 'ember-haven-chapters.vm.js' });
    return {
        mod: sandbox.module.exports,
        THREE: env.THREE,
        stats: env.stats,
        counters: () => ({ buildAvatarPartsCalls, applyAvatarAppearanceCalls, disposeAvatarPartsCalls })
    };
}

function loadEmberHavenEngineModule({ withKoinoniaAvatar = true } = {}) {
    const raw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const bodyStart = raw.indexOf('const TREE_STAGE_THRESHOLDS =');
    assert.ok(bodyStart > 0, 'ember-haven-3d.js must define TREE_STAGE_THRESHOLDS after imports');
    const transformed = raw.slice(bodyStart)
        + `\nmodule.exports = { EmberHavenEngine, disposeObjectTree };`;

    const env = createMockThreeSandbox();
    let disposeAvatarPartsCalls = 0;
    let buildAvatarPartsCalls = 0;
    let applyAvatarAppearanceCalls = 0;
    const wrappedAvatarApi = withKoinoniaAvatar ? {
        ...KoinoniaAvatar,
        buildAvatarParts(...args) {
            buildAvatarPartsCalls += 1;
            return KoinoniaAvatar.buildAvatarParts(...args);
        },
        applyAvatarAppearance(...args) {
            applyAvatarAppearanceCalls += 1;
            return KoinoniaAvatar.applyAvatarAppearance(...args);
        },
        disposeAvatarParts(...args) {
            disposeAvatarPartsCalls += 1;
            return KoinoniaAvatar.disposeAvatarParts(...args);
        }
    } : null;

    const noop = () => {};
    const mockWindow = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 2,
        addEventListener: noop,
        removeEventListener: noop
    };
    const sandbox = {
        THREE: env.THREE,
        ALPHA_YOUTH_CHAPTERS_FALLBACK: [],
        buildSanctuaryRelicsGroup: noop,
        updateSanctuaryRelics: noop,
        createChapterStage: noop,
        DEFAULT_ARCHIPELAGO_PLACES: [],
        getDistrictChipLabel: (p) => (p && p.name) || '',
        createArchipelagoWorld: noop,
        syncArchipelagoLandmarks: noop,
        updateArchipelagoWorld: noop,
        pickArchipelagoLandmark: noop,
        flyCameraToPlace: noop,
        updateArchipelagoCamera: noop,
        CAMERA_MIN_RADIUS: 8,
        CAMERA_MAX_RADIUS: 28,
        formatAvatarFirstName: (s) => String(s || 'Friend'),
        buildBurningBushCenterpiece: noop,
        buildCampfireSeatingCircle: noop,
        CAMPFIRE_SEAT_COUNT: 12,
        pickCampfireSeat: noop,
        createPilgrimAvatar: noop,
        createReactionFloatSprite: noop,
        createPlayerWalkerController: noop,
        previewLocalAvatar: noop,
        setAvatarPreviewYawOffset: noop,
        startWalkToPlace: noop,
        startWalkToSeat: noop,
        startWalkToPoint: noop,
        stepFreeRoamWalker: noop,
        createOuterCrowdManager: noop,
        updatePlayerWalk: noop,
        composeKoinoniaPostcard: noop,
        KoinoniaSports: { isOpen: () => false, close: noop },
        document: env.mockDocument,
        window: mockWindow,
        navigator: { onLine: true },
        localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
        performance: { now: () => 0 },
        Intl,
        fetch: async () => ({ ok: false, json: async () => null }),
        setTimeout,
        clearTimeout,
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: noop,
        module: { exports: {} },
        exports: {},
        Math,
        Number,
        String,
        Array,
        Object,
        Set,
        Map,
        Date,
        Float32Array,
        Boolean,
        Promise,
        parseInt,
        isFinite,
        encodeURIComponent
    };
    sandbox.globalThis = sandbox;
    if (wrappedAvatarApi) {
        sandbox.KoinoniaAvatar = wrappedAvatarApi;
        mockWindow.KoinoniaAvatar = wrappedAvatarApi;
    }
    vm.runInNewContext(transformed, sandbox, { filename: 'ember-haven-3d.vm.js' });
    return {
        engine: sandbox.module.exports.EmberHavenEngine,
        THREE: env.THREE,
        stats: env.stats,
        counters: () => ({ buildAvatarPartsCalls, applyAvatarAppearanceCalls, disposeAvatarPartsCalls })
    };
}

test('v172 Part 2 — Koinonia Avatar Customizer UI (#ehAvatarModal), 3D Island/Crowd Sync, Postcard Accent Tint, /faq/ Sync & fog-portal-v172 Parity', async (t) => {
    await t.test('1. public/index.html Script Order & fog-portal-v172 SW Precache Parity', async () => {
        const [indexHtml, swSource, engineJs] = await Promise.all([
            fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8')
        ]);

        const avatarScriptTag = '<script src="/js/koinonia-avatar.js?v=172"></script>';
        const mapScriptTag = '<script type="module" src="/js/koinonia-world-map.js?v=172"></script>';
        const avatarIdx = indexHtml.indexOf(avatarScriptTag);
        const mapIdx = indexHtml.indexOf(mapScriptTag);
        const engineIdx = indexHtml.indexOf('<script type="module" src="/js/ember-haven-3d.js?v=172"></script>');

        assert.ok(avatarIdx > 0, 'public/index.html must include <script src="/js/koinonia-avatar.js?v=172"></script>');
        assert.ok(mapIdx > 0, 'public/index.html must include /js/koinonia-world-map.js?v=172');
        assert.ok(avatarIdx < mapIdx, '/js/koinonia-avatar.js?v=172 must load strictly BEFORE /js/koinonia-world-map.js?v=172');
        assert.ok(mapIdx < engineIdx, '/js/koinonia-world-map.js?v=172 must appear before /js/ember-haven-3d.js?v=172');

        assert.ok(indexHtml.includes('fog_sw_reloaded_v172'), 'index.html must bump reload guard to fog_sw_reloaded_v172');
        assert.ok(indexHtml.includes('/css/ember-haven-3d.css?v=172'), 'index.html must link ember-haven-3d.css?v=172');
        assert.ok(indexHtml.includes('<script type="module" src="/js/koinonia-sports.js?v=172"></script>'), 'index.html must link koinonia-sports.js?v=172');

        assert.ok(swSource.includes("const CACHE_NAME = 'fog-portal-v172';"), 'sw.js must bump CACHE_NAME to fog-portal-v172');
        assert.ok(swSource.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v172';"), 'sw.js must bump MEDIA_CACHE_NAME to fog-portal-media-v172');

        const requiredPrecacheAssets = [
            '/css/fog-faq.css?v=172',
            '/js/fog-faq.js?v=172',
            '/css/ember-haven-3d.css?v=172',
            '/js/fog-offline-cache.js?v=172',
            '/js/fog-offline-outbox.js?v=172',
            '/js/koinonia-avatar.js?v=172',
            '/js/ember-haven-3d.js?v=172',
            '/js/ember-haven-chapters.js?v=172',
            '/js/koinonia-world-map.js?v=172',
            '/js/koinonia-postcard.js?v=172',
            '/js/koinonia-sports.js?v=172'
        ];
        for (const asset of requiredPrecacheAssets) {
            assert.ok(swSource.includes(`'${asset}'`), `sw.js must precache ${asset}`);
        }

        // Verify 100% index.html -> sw.js local asset parity
        const assetMatches = Array.from(indexHtml.matchAll(/(?:href|src)="(\/(?:css|js)\/[^"]+)"/g)).map((m) => m[1]);
        assert.ok(assetMatches.length > 20, 'Expected local css/js assets in index.html');
        for (const asset of assetMatches) {
            assert.ok(swSource.includes(`'${asset}'`), `sw.js must precache index.html asset ${asset}`);
        }

        // Verify ES module imports in ember-haven-3d.js match ?v=172
        assert.ok(engineJs.includes("from './ember-haven-chapters.js?v=172'"));
        assert.ok(engineJs.includes("from './koinonia-world-map.js?v=172'"));
        assert.ok(engineJs.includes("from './koinonia-postcard.js?v=172'"));
        assert.ok(engineJs.includes("from './koinonia-sports.js?v=172'"));
    });

    await t.test('2. #ehAvatarModal UI Triggers, Tabs, Live-Camera Hygiene & Zero Second WebGLRenderer', async () => {
        const [engineJs, engineCss, avatarJs, postcardJs] = await Promise.all([
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'koinonia-avatar.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'koinonia-postcard.js'), 'utf8')
        ]);

        // Top bar must stay strictly at 5 compact icons (📸, ⚙️, ❓, 🔊/🔇, ✕)
        const sanctuaryTopbarStart = engineJs.indexOf('data-eh-toggle-status="1"');
        assert.ok(sanctuaryTopbarStart > 0, 'Sanctuary brand pill trigger must exist');
        const sanctuaryTopbarSlice = engineJs.slice(sanctuaryTopbarStart, sanctuaryTopbarStart + 2200);
        const topbarMatch = sanctuaryTopbarSlice.match(/<div class="eh-topbar__actions">([\s\S]*?)<\/div>/);
        assert.ok(topbarMatch, 'Sanctuary topbar actions container must exist');
        const topbarButtons = topbarMatch[1].match(/<button\b/g) || [];
        assert.equal(topbarButtons.length, 5, 'Sanctuary top bar must stay strictly at 5 compact icons');

        // Customize Look trigger inside both #ehSettingsModal AND Koinonia ▾ (#ehStatusPopover)
        const statusPopoverStart = engineJs.indexOf('id="ehStatusPopover"');
        const statusPopoverEnd = engineJs.indexOf('const fullInfoBarHtml', statusPopoverStart);
        const statusPopoverSlice = engineJs.slice(statusPopoverStart, statusPopoverEnd);
        assert.ok(statusPopoverSlice.includes('data-eh-open-avatar="1"'), 'Koinonia ▾ popover must include Customize Look quick-launch');
        assert.ok(statusPopoverSlice.includes('👕 Customize Look'), 'Koinonia ▾ popover must show 👕 Customize Look');

        const settingsStart = engineJs.indexOf('id="ehSettingsModal"');
        const settingsEnd = engineJs.indexOf('getKoinoniaAvatarHelper()', settingsStart);
        const settingsSlice = engineJs.slice(settingsStart, settingsEnd);
        assert.ok(settingsSlice.includes('data-eh-open-avatar="1"'), '#ehSettingsModal must include Customize Look trigger');
        assert.ok(settingsSlice.includes('👕 Customize Look'), '#ehSettingsModal must show 👕 Customize Look button');

        // #ehAvatarModal contract: 4 tabs, turn buttons, Reset/Cancel/Save Look, X-Idempotency-Key, offline notice
        assert.ok(engineJs.includes('id="ehAvatarModal"'), 'Must render #ehAvatarModal bottom sheet');
        assert.ok(engineJs.includes("fetch('/api/koinonia/avatar'"), 'Must fetch & save avatar via /api/koinonia/avatar');
        assert.ok(engineJs.includes("'X-Idempotency-Key': idempotencyKey"), 'PUT /api/koinonia/avatar must send X-Idempotency-Key header');
        for (const tabMarker of ["{ id: 'robe', label: 'Robe' }", "{ id: 'hair', label: 'Hair' }", "{ id: 'skin', label: 'Skin' }", "{ id: 'prop', label: 'Prop' }"]) {
            assert.ok(engineJs.includes(tabMarker), `Avatar customizer must include tab ${tabMarker}`);
        }
        assert.ok(engineJs.includes('data-eh-avatar-turn="left"') && engineJs.includes('↺'), 'Must include ↺ turn button');
        assert.ok(engineJs.includes('data-eh-avatar-turn="right"') && engineJs.includes('↻'), 'Must include ↻ turn button');
        assert.ok(engineJs.includes('data-eh-avatar-reset="1"'), 'Must include Reset action');
        assert.ok(engineJs.includes('data-eh-avatar-cancel="1"'), 'Must include Cancel action');
        assert.ok(engineJs.includes('data-eh-avatar-save="1"'), 'Must include Save Look action');
        assert.ok(engineJs.includes('never a holiness score'), 'Must clearly frame props as fun/participation gear, never a holiness score');
        assert.ok(engineJs.includes('frameCameraForAvatarPreview()') && engineJs.includes('restoreCameraFromAvatarPreview()'), 'Must frame & restore live island camera');
        assert.ok(engineJs.includes('eh-hud--avatar-preview'), 'Must auto-hide virtual thumbstick & dock while #ehAvatarModal is open');

        // Zero second WebGLRenderer, zero preserveDrawingBuffer: true, zero inline handlers
        assert.equal(/new\s+(?:THREE\.)?WebGLRenderer/.test(avatarJs), false, 'koinonia-avatar.js must NEVER create a WebGLRenderer');
        const engineRendererMatches = engineJs.match(/new\s+THREE\.WebGLRenderer/g) || [];
        assert.equal(engineRendererMatches.length, 1, 'ember-haven-3d.js must keep strictly 1 shared WebGLRenderer (NO second simultaneous context)');
        for (const [label, src] of [['ember-haven-3d.js', engineJs], ['koinonia-avatar.js', avatarJs], ['koinonia-postcard.js', postcardJs]]) {
            assert.equal(/preserveDrawingBuffer\s*:\s*true/.test(src), false, `${label} must NEVER enable preserveDrawingBuffer: true`);
            assert.equal(/\bon(?:click|change|input|submit)=/i.test(src), false, `${label} must use 100% delegated data-* listeners (zero inline handlers)`);
        }

        // Scroll-safe bottom sheet CSS contract
        const avatarCssStart = engineCss.indexOf('#ehAvatarModal');
        assert.ok(avatarCssStart > 0, 'ember-haven-3d.css must define #ehAvatarModal bottom sheet styles');
        const avatarCssSlice = engineCss.slice(avatarCssStart);
        assert.ok(avatarCssSlice.includes('min-height: 0'), '#ehAvatarModal must include min-height: 0');
        assert.ok(avatarCssSlice.includes('-webkit-overflow-scrolling: touch'), '#ehAvatarModal must include -webkit-overflow-scrolling: touch');
        assert.ok(avatarCssSlice.includes('overscroll-behavior: contain'), '#ehAvatarModal must include overscroll-behavior: contain');
        assert.ok(avatarCssSlice.includes('.eh-hud--avatar-preview .eh-roam-joystick'), 'CSS must hide thumbstick during avatar preview');
    });

    await t.test('3. 3D Island Local Avatar, Inner 12-Seat Sync, Outer InstancedMesh Crowd & Full Dispose', async () => {
        const worldMapSrc = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'koinonia-world-map.js'), 'utf8');
        assert.ok(worldMapSrc.includes('applyAvatarAppearance'), 'koinonia-world-map.js must call applyAvatarAppearance');
        assert.ok(worldMapSrc.includes('getRobeHex'), 'koinonia-world-map.js must use getRobeHex for crowd & avatars');
        assert.ok(worldMapSrc.includes('disposeAvatarParts'), 'koinonia-world-map.js must call disposeAvatarParts on teardown');
        assert.ok(worldMapSrc.includes('setColorAt') && worldMapSrc.includes('instanceColor.needsUpdate = true'), 'Outer crowd must color via InstancedMesh setColorAt + instanceColor.needsUpdate');

        // Runtime VM verification WITH window.KoinoniaAvatar loaded
        const { mod, THREE, stats } = loadWorldMapModule({ withKoinoniaAvatar: true });
        const root = new THREE.Group();
        const circle = mod.buildCampfireSeatingCircle(THREE);
        const localAvatar = mod.createPilgrimAvatar({
            name: 'David',
            colorIndex: 0,
            isSelf: true,
            seated: true,
            avatar: {
                robeColor: 'sky-blue',
                hairStyle: 'curly',
                hairColor: 'warm-black',
                skinTone: 'tone-4',
                accessory: 'guitar'
            }
        });
        assert.ok(localAvatar.avatarParts, 'Local avatar must mount KoinoniaAvatar.buildAvatarParts');
        assert.equal(localAvatar.avatarConfig.robeColor, 'sky-blue');
        assert.equal(localAvatar.avatarConfig.accessory, 'guitar');

        const walker = mod.createPlayerWalkerController({ avatar: localAvatar, seat0: circle.seats[0], parentGroup: root });
        const beforeSwap = stats();
        const previewRes = mod.previewLocalAvatar(walker, {
            robeColor: 'royal-purple',
            hairStyle: 'cap',
            hairColor: 'silver',
            skinTone: 'tone-2',
            accessory: 'lantern'
        });
        const afterSwap = stats();
        assert.equal(previewRes.robeColor, 'royal-purple');
        assert.equal(previewRes.hairStyle, 'cap');
        assert.equal(previewRes.accessory, 'lantern');
        assert.ok(afterSwap.disposedGeos > beforeSwap.disposedGeos, 'Swapping hair/accessory must dispose replaced geometries cleanly');

        // Turntable yaw helper (smooth easing + immediate)
        mod.setAvatarPreviewYawOffset(walker, Math.PI / 2, { immediate: true });
        assert.equal(walker.previewYawOffset, Math.PI / 2);
        assert.ok(Math.abs(localAvatar.bodyPivot.rotation.y - Math.PI / 2) < 0.001);
        mod.setAvatarPreviewYawOffset(walker, Math.PI, { immediate: false });
        mod.updatePlayerWalk(walker, 0.05, 1.0);
        assert.ok(localAvatar.bodyPivot.rotation.y > Math.PI / 2, 'updatePlayerWalk must smoothly ease turntable yaw toward previewYawOffset');

        // Camera close-up preview override vs normal clamp
        const cam = { position: new THREE.Vector3(), lookAt() {} };
        const orbitState = {
            dragging: false,
            focusSlug: '__avatar_preview__',
            avatarPreviewActive: true,
            minRadiusOverride: 3.1,
            azimuth: 0,
            targetAzimuth: 0,
            elevation: 0.14,
            targetElevation: 0.14,
            radius: 4.0,
            targetRadius: 4.0,
            lookX: 0,
            targetLookX: 0,
            lookY: 0.9,
            targetLookY: 0.9,
            lookZ: 4.45,
            targetLookZ: 4.45
        };
        mod.updateArchipelagoCamera(cam, orbitState, 0);
        assert.ok(orbitState.radius < mod.CAMERA_MIN_RADIUS, 'Avatar preview framing must allow close-up camera radius below default island minimum');

        // Inner 12-seat teammate avatar appearance sync
        const teammateAvatar = mod.createPilgrimAvatar({
            name: 'Hannah',
            colorIndex: 2,
            isSelf: false,
            seated: true,
            youthId: 22,
            avatar: { robeColor: 'forest-green', hairStyle: 'ponytail', hairColor: 'espresso', skinTone: 'tone-3', accessory: 'apron' }
        });
        assert.equal(teammateAvatar.avatarConfig.robeColor, 'forest-green');
        teammateAvatar.setAvatarAppearance({ robeColor: 'coral-rose', hairStyle: 'long', hairColor: 'auburn', skinTone: 'tone-5', accessory: 'alpha-pin' });
        assert.equal(teammateAvatar.avatarConfig.robeColor, 'coral-rose');
        assert.equal(teammateAvatar.avatarConfig.accessory, 'alpha-pin');

        // Outer InstancedMesh crowd (13–48) colors via KoinoniaAvatar.getRobeHex + setColorAt + instanceColor.needsUpdate
        const crowd = mod.createOuterCrowdManager(root, THREE);
        crowd.sync([
            { youthId: 101, firstName: 'Luke', colorIndex: 1, avatar: { robeColor: 'royal-purple', hairColor: 'silver', skinTone: 'tone-1' } },
            { youthId: 102, firstName: 'Ruth', colorIndex: 2, avatar: { robeColor: 'ocean-teal', hairColor: 'espresso', skinTone: 'tone-6' } },
            { youthId: 103, firstName: 'Mark', colorIndex: 3, avatar: null }
        ]);
        assert.equal(crowd.cloakInst.count, 3);
        assert.equal(crowd.cloakInst.recordedColors[0], 0x7C3AED, 'Outer crowd instance 0 must match royal-purple hex');
        assert.equal(crowd.cloakInst.recordedColors[1], 0x0D9488, 'Outer crowd instance 1 must match ocean-teal hex');
        assert.equal(crowd.cloakInst.instanceColor.needsUpdate, true, 'cloakInst.instanceColor.needsUpdate must be set true');
        assert.equal(crowd.headInst.instanceColor.needsUpdate, true, 'headInst.instanceColor.needsUpdate must be set true');
        assert.equal(crowd.hoodInst.instanceColor.needsUpdate, true, 'hoodInst.instanceColor.needsUpdate must be set true');
        assert.equal(crowd.activeMembers[0].hex, '#7C3AED');

        // Full disposal frees resources cleanly with zero double-dispose
        const preDispose = stats();
        walker.dispose();
        teammateAvatar.dispose();
        crowd.dispose();
        circle.dispose();
        const postDispose = stats();
        assert.ok(postDispose.disposedGeos > preDispose.disposedGeos, 'Teardown must dispose geometries');
        assert.ok(postDispose.disposedMats > preDispose.disposedMats, 'Teardown must dispose materials');
        assert.equal(localAvatar.avatarParts, null, 'Avatar dispose must clear owned avatarParts reference');

        // Fallback safety when window.KoinoniaAvatar is absent
        const fallbackEnv = loadWorldMapModule({ withKoinoniaAvatar: false });
        const fallbackRoot = new fallbackEnv.THREE.Group();
        const fallbackAvatar = fallbackEnv.mod.createPilgrimAvatar({ name: 'Noah', colorIndex: 4, isSelf: true, seated: true });
        assert.equal(fallbackAvatar.avatarParts, null, 'When KoinoniaAvatar is absent, legacy fallback builds cleanly');
        const fallbackCrowd = fallbackEnv.mod.createOuterCrowdManager(fallbackRoot, fallbackEnv.THREE);
        fallbackCrowd.sync([{ youthId: 201, firstName: 'Grace', colorIndex: 0, avatar: { robeColor: 'sky-blue' } }]);
        assert.equal(fallbackCrowd.cloakInst.count, 1);
        fallbackAvatar.dispose();
        fallbackCrowd.dispose();
    });

    await t.test('4. Postcard Accent Tint (koinonia-postcard.js) with Safe Fallback & Zero PII', async () => {
        const { mod, drawnTexts, fillStylesUsed, strokeStylesUsed } = loadPostcardModule({ withKoinoniaAvatar: true });

        const tealAccent = mod.resolvePostcardAccentPalette({ robeColor: 'ocean-teal' });
        assert.equal(tealAccent.isCustom, true);
        assert.equal(tealAccent.accentHex, '#0D9488');
        assert.equal(tealAccent.robeColor, 'ocean-teal');

        // Default or invalid / malicious strings fall back cleanly to warm amber
        const defaultAccent = mod.resolvePostcardAccentPalette(null);
        assert.equal(defaultAccent.isCustom, false);
        assert.equal(defaultAccent.accentHex, '#EA580C');

        const invalidAccent = mod.resolvePostcardAccentPalette({ robeColor: 'javascript:alert(1)' });
        assert.equal(invalidAccent.isCustom, false);
        assert.equal(invalidAccent.accentHex, '#EA580C');

        // Compose full postcard passing avatar robeColor + decoy PII fields that MUST be ignored
        const composed = await mod.composeKoinoniaPostcard({
            format: 'square',
            firstName: 'Esther secret@example.com 09171234567',
            shareFirstNameOnly: true,
            milestoneLabel: 'Phase 2 · Fellowship',
            statsLines: ['🔥 Burning Bush', '🏀 Sports Fest'],
            avatar: {
                robeColor: 'royal-purple',
                email: 'private@fog.test',
                phone: '09179998888'
            }
        });
        assert.equal(composed.width, 1080);
        assert.equal(composed.height, 1080);
        assert.ok(composed.filename.includes('koinonia-esther-square.png'));

        // Verify subtle purple tint was actually drawn onto postcard borders/badges
        const purpleAccent = mod.resolvePostcardAccentPalette({ robeColor: 'royal-purple' });
        assert.ok(
            fillStylesUsed.includes(purpleAccent.tintHex) || strokeStylesUsed.includes(purpleAccent.borderHex),
            'Composed postcard must apply subtle matching border/badge tint from avatar robeColor'
        );

        // Verify ZERO PII leaked into drawn canvas text
        const allText = drawnTexts.join(' | ');
        assert.equal(allText.includes('secret@example.com'), false);
        assert.equal(allText.includes('09171234567'), false);
        assert.equal(allText.includes('private@fog.test'), false);
        assert.equal(allText.includes('09179998888'), false);
        assert.equal(allText.includes('royal-purple'), false, 'Internal enum key must not clutter postcard text');
    });

    await t.test('5. /faq/ v172 Sync Markers & Regenerated public/faq/index.html Parity', async () => {
        const [staticFaqHtml, faqShim] = await Promise.all([
            fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8')
        ]);

        assert.equal(FAQ_ASSET_VERSION, '172', 'FAQ_ASSET_VERSION must be 172');
        const renderedFaq = renderFaqPageHtml({ authenticated: false });
        assert.equal(staticFaqHtml, renderedFaq, 'public/faq/index.html must match renderFaqPageHtml({ authenticated: false }) byte-for-byte');
        assert.ok(staticFaqHtml.includes('Synced · v172 / Current Portal Features'), 'FAQ must show v172 version pill');
        assert.ok(staticFaqHtml.includes('/css/fog-faq.css?v=172'));
        assert.ok(staticFaqHtml.includes('/js/fog-faq.js?v=172'));
        assert.ok(staticFaqHtml.includes('Customize Look'), 'FAQ must document Customize Look trigger');
        assert.ok(staticFaqHtml.includes('growth-koinonia-avatar-customization'), 'FAQ must include dedicated avatar customization guide');
        assert.ok(staticFaqHtml.includes('Incognito'), 'FAQ must confirm Matthew 6 Incognito privacy is still honored');
        assert.ok(staticFaqHtml.includes('never a holiness score'), 'FAQ must clearly frame props as participation gear, never a holiness score');
        assert.ok(faqShim.includes('/js/fog-faq.js?v=172'), 'public/faq/faq.js shim must reference v172');
    });

    await t.test('6. Daily Lantern Rescue (Solo & Co-Op) + Alpha Youth Chapters Avatar Reuse, Co-Op Ring & Clean Disposal', async () => {
        const [engineJs, chaptersJs] = await Promise.all([
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'ember-haven-chapters.js'), 'utf8')
        ]);

        // Daily Lantern Rescue (Solo & Co-Op) contract in ember-haven-3d.js
        const rescueStart = engineJs.indexOf('buildRescueScene({ coopRoom = null } = {})');
        const rescueEnd = engineJs.indexOf('triggerFlamePulse()', rescueStart);
        assert.ok(rescueStart > 0 && rescueEnd > rescueStart, 'buildRescueScene block must exist in ember-haven-3d.js');
        const rescueSlice = engineJs.slice(rescueStart, rescueEnd);
        assert.ok(rescueSlice.includes('this.sanitizeAvatarConfigSafe(this.avatarState && this.avatarState.saved)'), 'Daily Rescue must read the caller’s saved/current avatar config');
        assert.ok(rescueSlice.includes('avatarApi.buildAvatarParts(THREE, savedAvatarConfig'), 'Daily Rescue must build the local pilgrim via KoinoniaAvatar.buildAvatarParts');
        assert.ok(rescueSlice.includes("coopTeamRing.name = 'coop-local-team-ring'"), '2–4P Co-Op Rescue must preserve distinct player team color ground ring for local pilgrim');
        assert.ok(rescueSlice.includes('new THREE.PointLight(0xffb35c, baseLanternIntensity, baseLanternDist)'), 'Daily Rescue must keep lantern_level-scaled PointLight attached');
        assert.ok(rescueSlice.includes('const pulseWave = new THREE.Mesh('), 'Daily Rescue must preserve Flame Pulse shockwave ring');

        // Live sync + explicit disposeAvatarParts on Rescue teardown
        const teardownStart = engineJs.indexOf('teardownActiveScene()');
        const teardownEnd = engineJs.indexOf('renderWebGLFallback()', teardownStart);
        assert.ok(teardownStart > 0 && teardownEnd > teardownStart, 'teardownActiveScene block must exist');
        const teardownSlice = engineJs.slice(teardownStart, teardownEnd);
        assert.ok(teardownSlice.includes('this.rescueCtx && this.rescueCtx.avatarParts'), 'teardownActiveScene must clean up rescueCtx.avatarParts');
        assert.ok(teardownSlice.includes('avatarApi.disposeAvatarParts(rescueAvatarParts)'), 'Exiting Daily Rescue must call KoinoniaAvatar.disposeAvatarParts');

        assert.ok(engineJs.includes('applyRescuePlayerAvatar(config)'), 'Engine must expose applyRescuePlayerAvatar for live avatar sync');
        assert.ok(engineJs.includes('api.applyAvatarAppearance(ctx.avatarParts, THREE, config)'), 'applyRescuePlayerAvatar must call KoinoniaAvatar.applyAvatarAppearance');

        // Chapter stage launch forwards saved avatar config
        const chapterStart = engineJs.indexOf('enterChapterStage(sessionNumber');
        const chapterEnd = engineJs.indexOf('triggerChapterAction()', chapterStart);
        assert.ok(chapterStart > 0 && chapterEnd > chapterStart, 'enterChapterStage block must exist');
        const chapterLaunchSlice = engineJs.slice(chapterStart, chapterEnd);
        assert.ok(
            chapterLaunchSlice.includes('avatarConfig: this.sanitizeAvatarConfigSafe(this.avatarState && this.avatarState.saved)'),
            'enterChapterStage must forward caller’s saved avatarConfig into createChapterStage'
        );

        // Renderer & WebGL hygiene across ember-haven-3d.js & ember-haven-chapters.js
        const engineRendererMatches = engineJs.match(/new\s+(?:THREE\.)?WebGLRenderer/g) || [];
        assert.equal(engineRendererMatches.length, 1, 'ember-haven-3d.js must keep strictly 1 WebGLRenderer');
        assert.equal(/new\s+(?:THREE\.)?WebGLRenderer/.test(chaptersJs), false, 'ember-haven-chapters.js must NEVER construct a WebGLRenderer');
        assert.equal(/preserveDrawingBuffer\s*:\s*true/.test(engineJs), false, 'ember-haven-3d.js must NEVER enable preserveDrawingBuffer: true');
        assert.equal(/preserveDrawingBuffer\s*:\s*true/.test(chaptersJs), false, 'ember-haven-chapters.js must NEVER enable preserveDrawingBuffer: true');
        assert.equal(/\bon(?:click|change|input|submit)=/i.test(chaptersJs), false, 'ember-haven-chapters.js must have zero inline handlers');

        // Runtime VM verification of Alpha Youth Chapters WITH window.KoinoniaAvatar
        const chEnv = loadChaptersModule({ withKoinoniaAvatar: true });
        const customLook = {
            robeColor: 'ocean-teal',
            hairStyle: 'curly',
            hairColor: 'warm-black',
            skinTone: 'tone-4',
            accessory: 'guitar'
        };
        const ch1 = chEnv.mod.createChapterStage(1, { avatarConfig: customLook });
        assert.ok(ch1.avatarParts, 'Chapter 1 player must mount KoinoniaAvatar.buildAvatarParts');
        assert.equal(ch1.avatarParts.userData.koinoniaAvatar.config.robeColor, 'ocean-teal');
        assert.equal(ch1.avatarParts.userData.koinoniaAvatar.config.hairStyle, 'curly');
        assert.equal(ch1.avatarParts.userData.koinoniaAvatar.config.accessory, 'guitar');
        assert.equal(chEnv.counters().buildAvatarPartsCalls, 1);

        const beforeUpdate = chEnv.stats();
        const updatedLook = ch1.setPlayerAvatar({
            robeColor: 'royal-purple',
            hairStyle: 'cap',
            hairColor: 'silver',
            skinTone: 'tone-2',
            accessory: 'lantern'
        });
        const afterUpdate = chEnv.stats();
        assert.equal(updatedLook.robeColor, 'royal-purple');
        assert.equal(updatedLook.accessory, 'lantern');
        assert.equal(chEnv.counters().applyAvatarAppearanceCalls, 1);
        assert.ok(afterUpdate.disposedGeos > beforeUpdate.disposedGeos, 'Updating chapter avatar must dispose replaced geometries');

        const preCh1Dispose = chEnv.stats();
        ch1.dispose();
        const postCh1Dispose = chEnv.stats();
        assert.equal(chEnv.counters().disposeAvatarPartsCalls, 1, 'Chapter 1 dispose() must invoke KoinoniaAvatar.disposeAvatarParts');
        assert.ok(postCh1Dispose.disposedGeos > preCh1Dispose.disposedGeos, 'Chapter 1 dispose() must free geometries');
        assert.ok(postCh1Dispose.disposedMats > preCh1Dispose.disposedMats, 'Chapter 1 dispose() must free materials');

        // Chapter 8 Co-Op: custom avatar + distinct local Co-Op team ring + clean disposal
        const ch8 = chEnv.mod.createChapterStage(8, {
            avatarConfig: customLook,
            myYouthId: 7,
            coopRoom: {
                code: 'CH8AVT',
                chapterSession: 8,
                players: [
                    { youthId: 7, firstName: 'David', colorIndex: 2, x: 0, z: 10 },
                    { youthId: 8, firstName: 'Hannah', colorIndex: 3, x: 2, z: 9 }
                ]
            }
        });
        assert.ok(ch8.avatarParts, 'Chapter 8 Co-Op local player must mount KoinoniaAvatar.buildAvatarParts');
        let foundTeamRing = false;
        ch8.scene.traverse((obj) => {
            if (obj && obj.name === 'coop-local-team-ring') foundTeamRing = true;
        });
        assert.equal(foundTeamRing, true, 'Chapter 8 Co-Op local player must render distinct team color ground ring');
        ch8.dispose();
        assert.equal(chEnv.counters().disposeAvatarPartsCalls, 2, 'Chapter 8 dispose() must invoke KoinoniaAvatar.disposeAvatarParts');

        // Runtime VM fallback verification WITHOUT window.KoinoniaAvatar
        const fallbackEnv = loadChaptersModule({ withKoinoniaAvatar: false });
        const ch1Fallback = fallbackEnv.mod.createChapterStage(1, { avatarConfig: customLook });
        assert.equal(ch1Fallback.avatarParts, null, 'Chapter 1 must fall back cleanly to legacy pilgrim mesh when KoinoniaAvatar is absent');
        ch1Fallback.dispose();
    });

    await t.test('7. Real Node VM Runtime Test of buildRescueScene (ocean-teal + cap + guitar), Lantern Clearance, Teardown & Map Sub-Bar Thumbstick Offset', async () => {
        const { engine, THREE, stats, counters } = loadEmberHavenEngineModule({ withKoinoniaAvatar: true });

        engine.state = {
            dailySeed: 'fog-2026-12-23',
            profile: { id: 42, lantern_level: 3 }
        };
        engine.avatarState.loaded = true;
        engine.avatarState.saved = {
            robeColor: 'ocean-teal',
            hairStyle: 'cap',
            hairColor: 'espresso',
            skinTone: 'tone-3',
            accessory: 'guitar'
        };

        engine.buildRescueScene({ coopRoom: null });

        const ctx = engine.rescueCtx;
        assert.ok(ctx, 'buildRescueScene must initialize rescueCtx');
        assert.ok(ctx.playerGroup, 'rescueCtx.playerGroup must exist');
        assert.ok(ctx.avatarParts, 'playerGroup must mount KoinoniaAvatar parts (NOT legacy cone fallback)');
        assert.equal(ctx.avatarParts.name, 'koinonia-avatar-parts');
        assert.equal(ctx.avatarParts.parent, ctx.playerGroup, 'avatarParts must be a direct child of playerGroup');
        assert.equal(counters().buildAvatarPartsCalls, 1, 'buildRescueScene must invoke KoinoniaAvatar.buildAvatarParts once');

        const mountedCfg = ctx.avatarParts.userData && ctx.avatarParts.userData.koinoniaAvatar && ctx.avatarParts.userData.koinoniaAvatar.config;
        assert.ok(mountedCfg, 'avatarParts must carry userData.koinoniaAvatar metadata');
        assert.equal(mountedCfg.robeColor, 'ocean-teal');
        assert.equal(mountedCfg.hairStyle, 'cap');
        assert.equal(mountedCfg.accessory, 'guitar');

        // Confirm legacy dotted cone pilgrim meshes (cloak cone + hood cone) are NOT mounted on playerGroup
        const directConeMeshes = ctx.playerGroup.children.filter((child) => child && child.geometry && child.geometry.geoType === 'ConeGeometry');
        assert.equal(directConeMeshes.length, 0, 'playerGroup must NOT mount legacy ConeGeometry cloak or pointed hood meshes');
        let anyAvatarCone = false;
        ctx.avatarParts.traverse((node) => {
            if (node && node.geometry && node.geometry.geoType === 'ConeGeometry') anyAvatarCone = true;
        });
        assert.equal(anyAvatarCone, false, 'ocean-teal + cap + guitar avatar must contain zero legacy ConeGeometry meshes');

        // Verify guitar prop exists on the back with outward clearance and diagonal angle
        let guitarNode = null;
        ctx.avatarParts.traverse((node) => {
            if (node && node.name === 'avatar-prop-guitar') guitarNode = node;
        });
        assert.ok(guitarNode, 'Guitar prop group (avatar-prop-guitar) must exist in avatarParts');
        assert.ok(guitarNode.children.length >= 4, 'Guitar must include lower bout, upper bout, neck, and headstock meshes');
        assert.ok(guitarNode.position.z <= -0.26, `Guitar must sit behind back with clearance (got z=${guitarNode.position.z})`);
        assert.ok(guitarNode.rotation.z < -0.2, 'Guitar must be slung diagonally across the back');

        // Verify rescue staff + lantern + lantern_level PointLight sit on the non-conflicting side (opposite guitar headstock + front Z)
        assert.ok(ctx.staffGroup, 'rescueCtx.staffGroup must exist');
        assert.equal(ctx.staffGroup.parent, ctx.playerGroup);
        assert.ok(ctx.staffGroup.position.x < 0, `Rescue lantern staff must sit on the opposite (-X) side from the angled guitar headstock (got x=${ctx.staffGroup.position.x})`);
        assert.ok(ctx.staffGroup.position.z > 0, `Rescue lantern staff must sit in front (+Z) opposite the back-slung guitar (got z=${ctx.staffGroup.position.z})`);
        const attachedPointLights = ctx.staffGroup.children.filter((child) => child instanceof THREE.PointLight);
        assert.equal(attachedPointLights.length, 1, 'staffGroup must hold the lantern_level PointLight');
        assert.equal(attachedPointLights[0], ctx.lanternLight);
        assert.ok(ctx.lanternLight.distance > 11.5, 'lantern_level 3 must scale PointLight distance above level 1 baseline');
        assert.ok(ctx.lanternLight.intensity > 2.6, 'lantern_level 3 must scale PointLight intensity above level 1 baseline');
        assert.ok(ctx.pulseWave, 'Flame Pulse shockwave ring must stay mounted');

        // Verify live applyRescuePlayerAvatar switches lantern side when prop changes
        const swappedToNone = engine.applyRescuePlayerAvatar({
            robeColor: 'ocean-teal',
            hairStyle: 'cap',
            hairColor: 'espresso',
            skinTone: 'tone-3',
            accessory: 'none'
        });
        assert.equal(swappedToNone.accessory, 'none');
        assert.equal(ctx.staffGroup.position.x, 0.54, 'Switching to accessory:none must return rescue lantern to +0.54');
        engine.applyRescuePlayerAvatar({
            robeColor: 'ocean-teal',
            hairStyle: 'cap',
            hairColor: 'espresso',
            skinTone: 'tone-3',
            accessory: 'guitar'
        });
        assert.equal(ctx.staffGroup.position.x, -0.54, 'Switching back to guitar must mirror rescue lantern to -0.54');

        // Verify teardownActiveScene runs disposeAvatarParts cleanly with zero double-dispose
        const preTeardown = stats();
        engine.teardownActiveScene();
        const postTeardown = stats();
        assert.equal(counters().disposeAvatarPartsCalls, 1, 'teardownActiveScene must invoke KoinoniaAvatar.disposeAvatarParts');
        assert.ok(postTeardown.disposedGeos > preTeardown.disposedGeos, 'Teardown must dispose Rescue geometries');
        assert.ok(postTeardown.disposedMats > preTeardown.disposedMats, 'Teardown must dispose Rescue materials');
        assert.equal(engine.rescueCtx, null);

        // Verify pre-teardown sanctuary walker avatar carry-over when avatarState.loaded is false
        engine.avatarState.loaded = false;
        engine.avatarState.saved = { robeColor: 'ember-orange', hairStyle: 'short', hairColor: 'espresso', skinTone: 'tone-3', accessory: 'none' };
        engine.sanctuaryCtx = {
            playerWalker: {
                avatar: {
                    avatarConfig: { robeColor: 'ocean-teal', hairStyle: 'cap', hairColor: 'espresso', skinTone: 'tone-3', accessory: 'guitar' }
                },
                dispose() {}
            }
        };
        engine.buildRescueScene({
            coopRoom: {
                code: 'TEAM99',
                mapSeed: 'coop-team99',
                players: [{ youthId: 42, firstName: 'Celso', colorIndex: 2, x: 1, z: 3 }]
            }
        });
        assert.equal(engine.rescueCtx.avatarParts.userData.koinoniaAvatar.config.robeColor, 'ocean-teal', 'Rescue must carry forward resolved island avatar if avatarState.loaded is still false');
        assert.equal(engine.rescueCtx.avatarParts.userData.koinoniaAvatar.config.accessory, 'guitar');
        assert.ok(engine.rescueCtx.coopTeamRing && engine.rescueCtx.coopTeamRing.name === 'coop-local-team-ring', 'Co-Op Rescue must mount coop-local-team-ring alongside custom avatar');
        engine.teardownActiveScene();
        assert.equal(counters().disposeAvatarPartsCalls, 2, 'Co-Op Rescue teardown must invoke disposeAvatarParts cleanly');

        // Verify Map sub-bar expanded thumbstick clearance class & CSS rule
        const [engineJs, engineCss] = await Promise.all([
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8')
        ]);
        assert.ok(engineJs.includes("this.hudEl.classList.toggle('eh-hud--map-open', mapStripVisible)"), 'renderHUD must toggle eh-hud--map-open when the Map sub-bar is expanded');
        assert.ok(engineCss.includes('.eh-hud--map-open .eh-roam-joystick'), 'CSS must nudge bottom-left virtual thumbstick upward when Map sub-bar is expanded');
    });
});
