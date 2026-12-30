'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const sqlite3 = require('sqlite3');

const { initEmberHavenSchema } = require('../lib/ember-haven-schema');
const { initKoinoniaSchema } = require('../lib/koinonia-schema');

const repositoryRoot = path.resolve(__dirname, '..');

function runSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) reject(err);
            else resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function allSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
    });
}

function loadMobileControlsInVm(env = {}) {
    const raw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-mobile-controls.js'), 'utf8');
    const clean = raw
        .replace(/^export function /gm, 'function ')
        .replace(/^export const /gm, 'const ')
        + '\nmodule.exports = { triggerControlFeedback, updateJoystickVisuals, renderProActionButtonsHtml, updateDashCooldownRing, resetControlFeedbackStateForTest, KoinoniaMobileControls };';

    let nowVal = 1000;
    const sb = {
        window: env.window || {},
        navigator: env.navigator !== undefined ? env.navigator : {},
        performance: { now: () => nowVal },
        Date,
        Math, Number, Boolean, String, Array, Object, Set,
        module: { exports: {} },
        exports: {}
    };
    vm.runInNewContext(clean, sb);
    return {
        api: sb.module.exports,
        window: sb.window,
        advanceTime(ms) { nowVal += ms; }
    };
}

function createRichMockThree() {
    const counters = {
        geoCreated: 0,
        geoDisposed: 0,
        matCreated: 0,
        matDisposed: 0,
        vec3Created: 0,
        planeGeoCreated: 0,
        ringGeoCreated: 0,
        normalRecomputes: 0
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
    }

    class Color {
        constructor(hex = 0xffffff) { this.hex = hex; this.r = 1; this.g = 1; this.b = 1; }
        setHex(h) { this.hex = h; return this; }
        copy(c) { this.hex = c.hex; this.r = c.r; this.g = c.g; this.b = c.b; return this; }
        lerp() { return this; }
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
    }

    class Geometry {
        constructor() {
            counters.geoCreated += 1;
            this.attributes = { position: new BufferAttribute(new Float32Array(24), 3) };
        }
        setAttribute(name, attr) { this.attributes[name] = attr; }
        setIndex(idx) { this.index = idx; }
        computeVertexNormals() { counters.normalRecomputes += 1; }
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
        dispose() { counters.geoDisposed += 1; }
    }

    class PlaneGeometry extends Geometry {
        constructor(w = 10, h = 10, segW = 4, segH = 4) {
            super();
            counters.planeGeoCreated += 1;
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
            this.parameters = { width: w, height: h, widthSegments: segW, heightSegments: segH };
        }
    }

    class RingGeometry extends Geometry {
        constructor(...args) {
            super(...args);
            counters.ringGeoCreated += 1;
        }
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
    }

    class Mesh extends Object3D {
        constructor(geo, mat) { super(); this.geometry = geo; this.material = mat; this.isMesh = true; }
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
        constructor(c, i) { super(); this.color = new Color(c); this.intensity = i; this.shadow = { mapSize: {}, camera: {} }; }
    }
    class PerspectiveCamera extends Object3D {
        constructor(f, a, n, fr) { super(); this.fov = f; this.aspect = a; this.near = n; this.far = fr; }
        updateProjectionMatrix() {}
    }
    class WebGLRenderer {
        constructor(opts = {}) {
            assert.notEqual(opts.preserveDrawingBuffer, true, 'WebGLRenderer MUST NOT set preserveDrawingBuffer: true');
            this.shadowMap = { enabled: false, type: 0 };
        }
        setPixelRatio(r) { this._dpr = r; }
        setSize() {}
        render() {}
        dispose() {}
        forceContextLoss() {}
    }
    class CanvasTexture {
        constructor() { this.needsUpdate = true; }
        dispose() {}
    }

    const THREE = {
        Vector3, Color, BufferAttribute,
        BufferGeometry: Geometry,
        PlaneGeometry,
        RingGeometry,
        SphereGeometry: Geometry,
        CircleGeometry: Geometry,
        ConeGeometry: Geometry,
        CylinderGeometry: Geometry,
        BoxGeometry: Geometry,
        OctahedronGeometry: Geometry,
        DodecahedronGeometry: Geometry,
        TorusGeometry: Geometry,
        MeshBasicMaterial: Material,
        MeshStandardMaterial: Material,
        PointsMaterial: Material,
        SpriteMaterial: Material,
        Object3D, Mesh, InstancedMesh, Points, Sprite, Group, Scene,
        HemisphereLight: Light, DirectionalLight: Light, PointLight: Light,
        PerspectiveCamera, WebGLRenderer, CanvasTexture,
        FogExp2: class { constructor(c, d) { this.color = new Color(c); this.density = d; } },
        BackSide: 1, DoubleSide: 2, PCFShadowMap: 1, SRGBColorSpace: 'srgb'
    };

    return { THREE, counters };
}

function loadScenicHorizonInVm(THREE) {
    const raw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-scenic-horizon.js'), 'utf8');
    const clean = raw
        .replace(/^import \* as DEFAULT_THREE from .*?;\s*$/m, '')
        .replace(/^export function /gm, 'function ')
        .replace(/^export const /gm, 'const ')
        + '\nmodule.exports = { sampleOceanWaveHeight, buildScenicHorizonBackdrop, KoinoniaScenicHorizon };';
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

function createFakeEl() {
    const classes = new Set();
    const vars = {};
    const attrs = {};
    return {
        style: {
            transform: '',
            setProperty(k, v) { vars[k] = v; },
            getPropertyValue(k) { return vars[k] || ''; }
        },
        classList: {
            add(c) { classes.add(c); },
            remove(c) { classes.delete(c); },
            toggle(c, force) {
                if (force === undefined) {
                    if (classes.has(c)) classes.delete(c);
                    else classes.add(c);
                } else if (force) {
                    classes.add(c);
                } else {
                    classes.delete(c);
                }
            },
            contains(c) { return classes.has(c); }
        },
        setAttribute(k, v) { attrs[k] = String(v); },
        getAttribute(k) { return attrs[k]; },
        _vars: vars,
        _classes: classes,
        _attrs: attrs
    };
}

// =========================================================================
// 1. PRO-GRADE MOBILE CONTROLS MODULE (HAPTICS, IOS AUDIO, STEERING ARC, SVG JUMP/DASH & CSS)
// =========================================================================
test('v185 — 1. Pro Mobile Controls Module: Haptics, iOS Audio Micro-Feedback, Steering Arc, Circular SVG JUMP/DASH & Ergonomic CSS', () => {
    // 1a. Android with navigator.vibrate + Web Audio micro-feedback + throttling
    const vibrateCalls = [];
    let audioStarts = 0;
    class MockAudioCtx {
        constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
        createOscillator() {
            return {
                type: 'sine',
                frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
                connect() {},
                start() { audioStarts += 1; },
                stop() {}
            };
        }
        createGain() {
            return {
                gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
                connect() {}
            };
        }
    }

    const androidEnv = loadMobileControlsInVm({
        navigator: { vibrate(ms) { vibrateCalls.push(ms); return true; } },
        window: { AudioContext: MockAudioCtx }
    });
    const mc = androidEnv.api;
    assert.equal(typeof mc.triggerControlFeedback, 'function');
    assert.equal(typeof mc.updateJoystickVisuals, 'function');
    assert.equal(typeof mc.renderProActionButtonsHtml, 'function');
    assert.equal(typeof mc.updateDashCooldownRing, 'function');
    assert.ok(androidEnv.window.KoinoniaMobileControls, 'Must attach window.KoinoniaMobileControls');

    const r1 = mc.triggerControlFeedback('stick_engage', true);
    assert.equal(r1.vibrated, true);
    assert.equal(r1.sounded, true);
    assert.equal(r1.throttled, false);
    assert.equal(vibrateCalls[0], 10);

    // Rapid repeat must throttle (never buzz continuously)
    const r1Repeat = mc.triggerControlFeedback('stick_engage', true);
    assert.equal(r1Repeat.throttled, true);
    assert.equal(vibrateCalls.length, 1);

    // Jump & Dash vibrate with distinct pulses (16ms & 22ms)
    androidEnv.advanceTime(300);
    const rJump = mc.triggerControlFeedback('jump', true);
    const rDash = mc.triggerControlFeedback('dash', false); // muted audio
    assert.equal(rJump.vibrated, true);
    assert.equal(rJump.sounded, true);
    assert.equal(rDash.vibrated, true);
    assert.equal(rDash.sounded, false, 'Muted audioEnabled=false must skip Web Audio micro-click');
    assert.deepEqual(vibrateCalls, [10, 16, 22]);
    assert.equal(audioStarts, 2);

    // 1b. iOS Safari (NO navigator.vibrate) must skip vibrate without throwing and play tactile Web Audio micro-feedback
    let iosAudioStarts = 0;
    class MockWebkitAudioCtx extends MockAudioCtx {
        createOscillator() {
            const osc = super.createOscillator();
            osc.start = () => { iosAudioStarts += 1; };
            return osc;
        }
    }
    const iosEnv = loadMobileControlsInVm({
        navigator: {}, // No vibrate on iOS Safari
        window: { webkitAudioContext: MockWebkitAudioCtx }
    });
    const rIos = iosEnv.api.triggerControlFeedback('jump', true);
    assert.equal(rIos.vibrated, false);
    assert.equal(rIos.sounded, true, 'iOS Safari without navigator.vibrate must synthesize Web Audio tactile micro-feedback');
    assert.equal(iosAudioStarts, 1);

    // 1c. updateJoystickVisuals drives --joy-angle, --joy-mag, .is-active, .is-edge & knob transform
    const padEl = createFakeEl();
    const knobEl = createFakeEl();
    const st1 = mc.updateJoystickVisuals(padEl, knobEl, 0.95, 0, true, { maxTravel: 40, floatingOffsetX: 12, floatingOffsetY: -8 });
    assert.equal(padEl._classes.has('is-active'), true);
    assert.equal(padEl._classes.has('is-edge'), true);
    assert.equal(padEl._vars['--joy-angle'], '90deg');
    assert.equal(padEl._vars['--joy-mag'], '0.950');
    assert.equal(padEl._vars['--joy-float-x'], '12px');
    assert.equal(padEl._vars['--joy-float-y'], '-8px');
    assert.ok(knobEl.style.transform.includes('38.0px'), `Knob transform must translate along X, got ${knobEl.style.transform}`);
    assert.equal(st1.isEdge, true);

    mc.updateJoystickVisuals(padEl, knobEl, 0, 0, false, { maxTravel: 40, floatingOffsetX: 0, floatingOffsetY: 0 });
    assert.equal(padEl._classes.has('is-active'), false);
    assert.equal(padEl._classes.has('is-edge'), false);
    assert.equal(padEl._vars['--joy-mag'], '0.000');
    assert.equal(knobEl.style.transform, 'translate3d(0.0px, 0.0px, 0)');

    // 1d. renderProActionButtonsHtml outputs circular SVG JUMP + DASH with SVG cooldown ring & zero free-text inputs
    const btnHtml = mc.renderProActionButtonsHtml({
        wrapperClass: 'kah-action-btns kmc-action-arc',
        jumpAttr: 'data-kah-jump="1"',
        dashAttr: 'data-kah-dash="1"'
    });
    assert.ok(btnHtml.includes('<svg') && btnHtml.includes('kmc-cooldown-svg__arc'), 'Must render circular SVG dash cooldown ring');
    assert.ok(btnHtml.includes('stroke-dasharray=') && btnHtml.includes('stroke-dashoffset="0"'));
    assert.ok(btnHtml.includes('data-kah-jump="1"') && btnHtml.includes('JUMP'));
    assert.ok(btnHtml.includes('data-kah-dash="1"') && btnHtml.includes('DASH'));
    assert.equal(/<input\b|<textarea\b/i.test(btnHtml), false, 'Action button markup must contain ZERO free-text <input>/<textarea>');

    // 1e. updateDashCooldownRing updates stroke-dashoffset & .is-cooling/.is-ready
    const arcEl = createFakeEl();
    const dashBtnEl = createFakeEl();
    const fakeRoot = {
        querySelector(sel) {
            if (sel === '[data-kmc-dash-ring]') return arcEl;
            if (sel === '.kmc-btn--dash') return dashBtnEl;
            return null;
        }
    };
    mc.updateDashCooldownRing(fakeRoot, 0.5);
    assert.equal(dashBtnEl._classes.has('is-cooling'), true);
    assert.equal(dashBtnEl._classes.has('is-ready'), false);
    assert.ok(Number(arcEl._attrs['stroke-dashoffset']) > 130 && Number(arcEl._attrs['stroke-dashoffset']) < 150);
    mc.updateDashCooldownRing(fakeRoot, 1);
    assert.equal(dashBtnEl._classes.has('is-ready'), true);
    assert.equal(dashBtnEl._classes.has('is-cooling'), false);
    assert.equal(Number(arcEl._attrs['stroke-dashoffset']), 0);

    // 1f. CSS verification: >= 120px ergonomic thumbstick, pulled inward with safe-area insets, 176px hit zone, circular JUMP/DASH & map-open preserved
    const css = fs.readFileSync(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    assert.ok(css.includes('.kmc-joy-zone') && css.includes('width: 176px;') && css.includes('height: 176px;'), 'CSS must provide forgiving 176px lower-left touch hit zone');
    assert.ok(css.includes('.kmc-joy-pad') && css.includes('width: 126px;') && css.includes('height: 126px;'), 'CSS must enlarge thumbstick ring to >= 120px (126px)');
    assert.ok(css.includes('left: max(22px, calc(env(safe-area-inset-left, 0px) + 16px));'), 'CSS must pull thumbstick cleanly inward with safe-area-inset-left');
    assert.ok(css.includes('bottom: max(28px, calc(env(safe-area-inset-bottom, 0px) + 20px));'), 'CSS must pull controls upward with safe-area-inset-bottom');
    assert.ok(css.includes('.eh-hud--map-open .eh-roam-joystick'), 'CSS must preserve .eh-hud--map-open thumbstick clearance');
    assert.ok(css.includes('.eh-hud--avatar-preview .eh-roam-joystick'), 'CSS must preserve .eh-hud--avatar-preview hide rule');
    assert.ok(css.includes('var(--joy-angle') && css.includes('var(--joy-mag'), 'CSS must drive directional steering arc via --joy-angle and --joy-mag');
    assert.ok(css.includes('.kmc-btn--jump') && css.includes('width: 74px;') && css.includes('width: 78px;'), 'CSS must style circular 74px mobile / 78px tablet JUMP ring');
    assert.ok(css.includes('.kmc-btn--dash') && css.includes('width: 60px;') && css.includes('width: 64px;'), 'CSS must style circular 60px mobile / 64px tablet DASH ring');
});

// =========================================================================
// 2. LIVING ANIMATED OCEAN, ZERO CONCENTRIC CIRCLE LINES, FISH SCHOOLS & SAILBOATS
// =========================================================================
test('v185 — 2. Living Animated Ocean Surface, Zero Concentric Circle Lines, Organic Foam, Swimming/Leaping Fish, Sailboats, Rest Mode, Eco & Dispose', () => {
    const horizonSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-scenic-horizon.js'), 'utf8');
    const alphaHubSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-alpha-hub.js'), 'utf8');
    const worldMapSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-world-map.js'), 'utf8');

    // Zero RingGeometry shoreline/shimmer concentric circle lines in horizon & alpha-hub terraced island & world-map waterRings
    assert.equal(/new\s+[A-Za-z0-9_$.]*RingGeometry\b/.test(horizonSrc), false, 'koinonia-scenic-horizon.js must contain ZERO RingGeometry concentric circle lines');
    const terraceSliceStart = alphaHubSrc.indexOf('function createTerracedIsland');
    const terraceSliceEnd = alphaHubSrc.indexOf('function buildCenterHubLandmark');
    const terraceSlice = alphaHubSrc.slice(terraceSliceStart, terraceSliceEnd);
    assert.equal(/new\s+[A-Za-z0-9_$.]*RingGeometry\b/.test(terraceSlice), false, 'koinonia-alpha-hub.js createTerracedIsland must NOT use RingGeometry shoreline circle lines');
    assert.ok(terraceSlice.includes('InstancedMesh'), 'koinonia-alpha-hub.js createTerracedIsland must use organic InstancedMesh shore foam puffs');

    const archSliceStart = worldMapSrc.indexOf('export function createArchipelagoWorld');
    const archSliceEnd = worldMapSrc.indexOf('// 2. Sculpted Expanded Main Floating Island');
    const archWaterSlice = worldMapSrc.slice(archSliceStart, archSliceEnd);
    assert.equal(/new\s+[A-Za-z0-9_$.]*RingGeometry\b/.test(archWaterSlice), false, 'koinonia-world-map.js createArchipelagoWorld must NOT build concentric ocean RingGeometry lines');

    // Runtime verification in Standard Graphics
    const { THREE, counters } = createRichMockThree();
    const { sampleOceanWaveHeight, buildScenicHorizonBackdrop } = loadScenicHorizonInVm(THREE);

    // Deterministic continuous sampleOceanWaveHeight
    const hA1 = sampleOceanWaveHeight(12, -8, 1.25);
    const hA2 = sampleOceanWaveHeight(12, -8, 1.25);
    const hB = sampleOceanWaveHeight(12, -8, 2.75);
    assert.equal(hA1, hA2, 'sampleOceanWaveHeight must be deterministic');
    assert.notEqual(hA1, hB, 'sampleOceanWaveHeight must animate smoothly over time');
    assert.ok(Math.abs(sampleOceanWaveHeight(12.01, -8, 1.25) - hA1) < 0.05, 'sampleOceanWaveHeight must be spatially continuous');

    const scene = new THREE.Scene();
    const horizon = buildScenicHorizonBackdrop(THREE, scene, {
        islandRadius: 24.7,
        ecoGraphics: false,
        isRestMode: false
    });

    assert.equal(counters.ringGeoCreated, 0, 'Horizon must construct ZERO RingGeometry instances');
    assert.equal(counters.planeGeoCreated, 1, 'Ocean surface must use subdivided PlaneGeometry');
    assert.equal(horizon.meta.oceanSegments, 40, 'Standard graphics ocean must use 40x40 subdivisions');
    assert.equal(horizon.shimmerRings.length, 0, 'shimmerRings must be empty (zero concentric circle lines)');
    assert.ok(horizon.shoreFoamInst && horizon.shoreFoamInst.isInstancedMesh, 'Shoreline foam must be organic InstancedMesh');
    assert.ok(horizon.fishInst && horizon.fishInst.isInstancedMesh && horizon.meta.fishCount >= 24, 'Standard graphics must build 24-32 InstancedMesh coastal fish');
    assert.ok(horizon.splashInst && horizon.splashInst.isInstancedMesh, 'Leaping fish splash bursts must use pooled InstancedMesh');
    assert.ok(horizon.boats && horizon.boats.length >= 3, 'Standard graphics must build 3-4 rocking wooden sailboats');

    // Verify animated rolling ocean vertex Y heights change from t1 -> t2 with ZERO per-frame allocations
    const posArr = horizon.oceanMesh.geometry.attributes.position.array;
    const vecBefore = counters.vec3Created;
    const geoBefore = counters.geoCreated;
    const matBefore = counters.matCreated;

    horizon.update(0.5, false);
    const sampleY1 = Array.from(posArr.slice(0, 30)).filter((_, idx) => idx % 3 === 1);
    const boatY1 = horizon.boats[0].group.position.y;
    const boatPitch1 = horizon.boats[0].group.rotation.x;

    horizon.update(2.4, false);
    const sampleY2 = Array.from(posArr.slice(0, 30)).filter((_, idx) => idx % 3 === 1);
    const boatY2 = horizon.boats[0].group.position.y;
    const boatPitch2 = horizon.boats[0].group.rotation.x;

    const changedVerts = sampleY1.filter((y, idx) => Math.abs(y - sampleY2[idx]) > 1e-4).length;
    assert.ok(changedVerts >= 5, `Ocean vertex Y heights must animate across update(t1)->update(t2) (changed=${changedVerts})`);
    assert.ok(Math.abs(boatY1 - boatY2) > 1e-4 || Math.abs(boatPitch1 - boatPitch2) > 1e-4, 'Sailboats must visibly bob/pitch with wave swells');

    // Verify at least one designated leaping fish breaks cleanly above the wave surface during its leap arc
    let maxLeapClearance = -999;
    const leaperSpec = horizon.fishSpecs.find((f) => f.isLeaper);
    assert.ok(leaperSpec, 'Must include designated leaping fish');
    for (let t = 0; t <= leaperSpec.leapPeriod + 1; t += 0.15) {
        horizon.update(t, false);
        const clearance = leaperSpec.lastY - horizon.meta.oceanY;
        if (clearance > maxLeapClearance) maxLeapClearance = clearance;
    }
    assert.ok(maxLeapClearance > 1.0, `Leaping fish must arc cleanly above the water surface (max clearance=${maxLeapClearance.toFixed(2)})`);

    // Verify Starry Rest Mode shifts ocean colors & brightens sailboat bow lanterns
    const dayLanternGlow = horizon.bowLanternMat.emissiveIntensity;
    const dayColorR = horizon.oceanMesh.geometry.attributes.color.array[0];
    horizon.update(5.0, true);
    const restLanternGlow = horizon.bowLanternMat.emissiveIntensity;
    const restColorR = horizon.oceanMesh.geometry.attributes.color.array[0];
    assert.ok(restLanternGlow > dayLanternGlow + 0.8, `Starry Rest Mode must brighten sailboat bow lanterns (day=${dayLanternGlow}, rest=${restLanternGlow})`);
    assert.notEqual(dayColorR, restColorR, 'Starry Rest Mode must shift ocean vertex color gradient to moonlit indigo');

    // Strictly ZERO per-frame allocations across all those update() calls!
    assert.equal(counters.vec3Created, vecBefore, 'update() must allocate ZERO Vector3 objects per frame');
    assert.equal(counters.geoCreated, geoBefore, 'update() must allocate ZERO geometries per frame');
    assert.equal(counters.matCreated, matBefore, 'update() must allocate ZERO materials per frame');

    // Full GPU dispose()
    horizon.dispose();
    assert.equal(scene.children.includes(horizon.group), false);
    assert.equal(counters.geoDisposed, counters.geoCreated, 'dispose() must release every created horizon geometry');
    assert.equal(counters.matDisposed, counters.matCreated, 'dispose() must release every created horizon material');

    // Eco Graphics must reduce ocean subdivisions, fish count, foam count & sailboat count
    const ecoMock = createRichMockThree();
    const ecoApi = loadScenicHorizonInVm(ecoMock.THREE);
    const ecoScene = new ecoMock.THREE.Scene();
    const ecoHorizon = ecoApi.buildScenicHorizonBackdrop(ecoMock.THREE, ecoScene, {
        islandRadius: 24.7,
        ecoGraphics: true,
        isRestMode: false
    });
    assert.equal(ecoHorizon.meta.oceanSegments, 22, 'Eco Graphics must use 22x22 ocean subdivisions');
    assert.ok(ecoHorizon.meta.fishCount <= 14 && ecoHorizon.meta.fishCount < horizon.meta.fishCount, 'Eco Graphics must reduce coastal fish count');
    assert.ok(ecoHorizon.meta.boatCount <= 2 && ecoHorizon.meta.boatCount < horizon.meta.boatCount, 'Eco Graphics must reduce sailboat count');
    assert.ok(ecoHorizon.meta.foamCount < horizon.meta.foamCount, 'Eco Graphics must reduce shore foam puff count');
    ecoHorizon.dispose();
    assert.equal(ecoMock.counters.geoDisposed, ecoMock.counters.geoCreated);
    assert.equal(ecoMock.counters.matDisposed, ecoMock.counters.matCreated);
});

// =========================================================================
// 3. INTEGRATION & PARITY (ALPHA HUB MOUNT, SW v185, INDEX, FAQ & 17 SQLITE TABLES)
// =========================================================================
test('v185 — 3. Integration & Parity: Alpha Hub Pro Controls VM Mount, Cache-Bust fog-portal-v223, FAQ Sync & 17 koinonia_* Tables', async () => {
    // 3a. Mount koinonia-alpha-hub.js in VM with KoinoniaMobileControls & verify pro SVG JUMP/DASH + enlarged joystick DOM
    const { THREE } = createRichMockThree();
    const horizonMod = loadScenicHorizonInVm(THREE);
    const vibrateLog = [];
    const mcEnv = loadMobileControlsInVm({
        navigator: { vibrate(ms) { vibrateLog.push(ms); return true; } },
        window: {}
    });

    const createdOverlay = {
        id: '',
        className: '',
        innerHTML: '',
        setAttribute() {},
        addEventListener() {},
        removeEventListener() {},
        querySelector(sel) {
            if (sel === '[data-kah-canvas]') return { style: {} };
            if (sel === '[data-kah-hud]') return { innerHTML: '', querySelector: () => null };
            if (sel === '[data-kah-modal]') return { innerHTML: '', hidden: true, querySelector: () => null };
            return null;
        }
    };
    const mockDoc = {
        hidden: false,
        body: { appendChild() {}, removeChild() {} },
        createElement(tag) {
            if (tag === 'canvas') {
                return {
                    width: 256,
                    height: 64,
                    getContext: () => ({
                        measureText: (t) => ({ width: String(t || '').length * 14 }),
                        clearRect() {}, fillRect() {}, strokeRect() {}, fillText() {},
                        beginPath() {}, roundRect() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, closePath() {}, fill() {}, stroke() {}
                    })
                };
            }
            return createdOverlay;
        },
        getElementById: () => null,
        addEventListener() {},
        removeEventListener() {}
    };
    const mockWin = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 2,
        KoinoniaScenicHorizon: horizonMod.KoinoniaScenicHorizon,
        KoinoniaMobileControls: mcEnv.api.KoinoniaMobileControls,
        addEventListener() {},
        removeEventListener() {},
        scrollTo() {}
    };

    const rawHub = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-alpha-hub.js'), 'utf8');
    const cleanHub = rawHub
        .replace(/^import \* as THREE from .*?;\s*$/m, '')
        .replace(/^import \{ buildScenicHorizonBackdrop \} from .*?;\s*$/m, '')
        .replace(/^import \{[^}]+\} from '\.\/koinonia-main-map-rig\.js[^']*';\s*$/m, '')
        .replace(/^export function /gm, 'function ')
        .replace(/^export const /gm, 'const ')
        + '\nmodule.exports = { KoinoniaAlphaHub, KoinoniaAlphaHubEngine };';
    const hubSb = {
        THREE,
        buildScenicHorizonBackdrop: horizonMod.buildScenicHorizonBackdrop,
        window: mockWin,
        document: mockDoc,
        performance: { now: () => 1000 },
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: () => {},
        Math, Number, Boolean, String, Array, Object, Set, Map, Float32Array, Date,
        module: { exports: {} },
        exports: {}
    };
    vm.runInNewContext(cleanHub, hubSb);

    const s1Raw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-alpha-session1.js'), 'utf8');
    const s1Sb = { window: {}, module: { exports: {} }, exports: {} };
    vm.runInNewContext(
        s1Raw.replace(/^export const /gm, 'const ').replace(/^export function /gm, 'function ') + '\nmodule.exports = { getSession1HubCampaign };',
        s1Sb
    );

    const opened = hubSb.module.exports.KoinoniaAlphaHub.open(s1Sb.module.exports.getSession1HubCampaign('pre'), { graphicsMode: 'standard' });
    assert.equal(opened, true);
    assert.ok(createdOverlay.innerHTML.includes('kah-joy-zone kmc-joy-zone'), 'Alpha Hub must mount forgiving 176px joystick zone');
    assert.ok(createdOverlay.innerHTML.includes('kah-joystick kmc-joy-pad'), 'Alpha Hub must mount ergonomic joystick pad');
    assert.ok(createdOverlay.innerHTML.includes('kmc-btn--jump') && createdOverlay.innerHTML.includes('data-kah-jump="1"'), 'Alpha Hub must mount circular SVG JUMP button');
    assert.ok(createdOverlay.innerHTML.includes('kmc-btn--dash') && createdOverlay.innerHTML.includes('data-kmc-dash-ring="1"'), 'Alpha Hub must mount circular SVG DASH button with cooldown ring');
    assert.equal(/<input\b|<textarea\b/i.test(createdOverlay.innerHTML), false, 'Controls overlay must contain ZERO free-text inputs');

    // Trigger jump & dash -> verify haptics fire via KoinoniaMobileControls
    hubSb.module.exports.KoinoniaAlphaHubEngine.beginPlaying();
    hubSb.module.exports.KoinoniaAlphaHubEngine.requestJump();
    hubSb.module.exports.KoinoniaAlphaHubEngine.requestDash();
    assert.ok(vibrateLog.includes(16) && vibrateLog.includes(22), `Alpha Hub jump & dash must invoke tactile feedback (log=${JSON.stringify(vibrateLog)})`);
    hubSb.module.exports.KoinoniaAlphaHub.close();

    // 3b. Verify wiring in Main Island, Story Rescue & Obby Core
    for (const rel of ['ember-haven-3d.js', 'koinonia-story-rescue.js', 'koinonia-obby-core.js']) {
        const src = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', rel), 'utf8');
        assert.ok(src.includes('./koinonia-mobile-controls.js?v=223'), `${rel} must import koinonia-mobile-controls.js?v=223`);
        assert.ok(src.includes('triggerControlFeedback('), `${rel} must call triggerControlFeedback`);
        assert.ok(src.includes('updateJoystickVisuals('), `${rel} must call updateJoystickVisuals`);
    }

    // 3c. Verify fog-portal-v223 cache-bust & precache in sw.js & index.html
    const swSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    assert.ok(swSrc.includes("CACHE_NAME = 'fog-portal-v223'"));
    assert.ok(swSrc.includes("MEDIA_CACHE_NAME = 'fog-portal-media-v201'"));
    assert.ok(swSrc.includes('/js/koinonia-mobile-controls.js?v=223'), 'sw.js must precache koinonia-mobile-controls.js?v=223');
    assert.ok(swSrc.includes('/js/koinonia-scenic-horizon.js?v=223'), 'sw.js must precache koinonia-scenic-horizon.js?v=223');
    assert.ok(swSrc.includes('async function staleWhileRevalidateStatic'), 'sw.js must keep staleWhileRevalidateStatic intact');
    assert.ok(indexHtml.includes('fog_sw_reloaded_v199'));
    assert.ok(indexHtml.includes('/js/koinonia-mobile-controls.js?v=223'));
    assert.ok(indexHtml.includes('/js/koinonia-scenic-horizon.js?v=223'));
    assert.ok(indexHtml.includes('/css/ember-haven-3d.css?v=223'));

    // 3d. Verify /faq/ synced to v185 with mobile controls + living ocean mentions
    const helpFaq = require('../lib/help-faq');
    assert.equal(helpFaq.FAQ_ASSET_VERSION, '223');
    const faqHtml = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');
    const faqShim = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8');
    assert.ok(faqHtml.includes('Synced · v223 / Current Portal Features'));
    assert.ok(faqHtml.includes('/js/fog-faq.js?v=223'));
    assert.ok(faqHtml.includes('living animated ocean') && faqHtml.includes('circular Jump/Dash'), 'FAQ must mention living animated ocean & circular Jump/Dash buttons');
    assert.ok(faqShim.includes('/js/fog-faq.js?v=223'));

    // 3e. Verify all 17 koinonia_* SQLite tables remain untouched under PRAGMA foreign_keys = ON
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v185-schema-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const db = new sqlite3.Database(dbPath);
    try {
        await runSql(db, 'PRAGMA foreign_keys = ON');
        await runSql(db, 'CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)');
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        const tables = (await allSql(
            db,
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC"
        )).map((r) => r.name);
        assert.ok(tables.length >= 17, `Expected 17 koinonia_* tables intact, found ${tables.length}: ${tables.join(', ')}`);
    } finally {
        await new Promise((resolve) => db.close(() => resolve()));
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});
