'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const sqlite3 = require('sqlite3');

const KoinoniaAvatar = require('../public/js/koinonia-avatar.js');
const { initEmberHavenSchema } = require('../lib/ember-haven-schema');
const { initKoinoniaSchema } = require('../lib/koinonia-schema');
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require('../lib/help-faq');

const repositoryRoot = path.resolve(__dirname, '..');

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

function createRichMockThree() {
    const counters = {
        geoCreated: 0,
        geoDisposed: 0,
        matCreated: 0,
        matDisposed: 0,
        renderersCreated: 0,
        renderersDisposed: 0,
        contextLosses: 0,
        vec3Created: 0,
        ringGeoCreated: 0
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
        getY(i) { return this.array[i * this.itemSize + 1] || 0; }
    }

    class Geometry {
        constructor() {
            counters.geoCreated += 1;
            this.attributes = { position: new BufferAttribute(new Float32Array(24), 3) };
        }
        setAttribute(name, attr) { this.attributes[name] = attr; }
        setIndex(idx) { this.index = idx; }
        computeVertexNormals() {}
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
            const cols = segW + 1;
            const rows = segH + 1;
            const arr = new Float32Array(cols * rows * 3);
            let p = 0;
            for (let iy = 0; iy < rows; iy += 1) {
                const y = (iy / segH - 0.5) * h;
                for (let ix = 0; ix < cols; ix += 1) {
                    const x = (ix / segW - 0.5) * w;
                    arr[p] = x; arr[p + 1] = y; arr[p + 2] = 0;
                    p += 3;
                }
            }
            this.attributes.position = new BufferAttribute(arr, 3);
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
        updateMatrix() {}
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
        Vector3, Color, BufferAttribute,
        BufferGeometry: Geometry,
        PlaneGeometry, RingGeometry,
        SphereGeometry: Geometry, CircleGeometry: Geometry, ConeGeometry: Geometry,
        CylinderGeometry: Geometry, BoxGeometry: Geometry, OctahedronGeometry: Geometry,
        DodecahedronGeometry: Geometry, TorusGeometry: Geometry,
        MeshBasicMaterial: Material, MeshStandardMaterial: Material,
        PointsMaterial: Material, SpriteMaterial: Material,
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

function loadSessionPackInVm(relFile, exportNames) {
    const raw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', relFile), 'utf8');
    const clean = raw
        .replace(/^export const /gm, 'const ')
        .replace(/^export function /gm, 'function ')
        + `\nmodule.exports = { ${exportNames.join(', ')} };`;
    const sb = { window: {}, Math, Number, Boolean, String, Array, Object, module: { exports: {} }, exports: {} };
    vm.runInNewContext(clean, sb);
    return sb.module.exports;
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
        width: 300,
        height: 150,
        children: [],
        parentNode: null,
        setAttribute(k, v) { attrs.set(String(k), String(v)); if (k === 'id') this.id = String(v); },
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
            if (sel === '[data-kah-clock]') return this._clock || (this._clock = createMockElement('span', doc));
            if (sel === '[data-kah-bucket-fill]') return this._bucketFill || (this._bucketFill = createMockElement('span', doc));
            if (sel === '[data-kah-bucket-val]') return this._bucketVal || (this._bucketVal = createMockElement('span', doc));
            if (sel === '[data-kah-clock-24h]') return this._clock24h || (this._clock24h = createMockElement('div', doc));
            return null;
        },
        getContext() {
            return {
                fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
                measureText(txt) { return { width: String(txt || '').length * 14 }; },
                clearRect() {}, fillRect() {}, strokeRect() {}, fillText() {},
                beginPath() {}, roundRect() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, arc() {}, closePath() {}, fill() {}, stroke() {}
            };
        }
    };
    return el;
}

function createHubHarness() {
    const { THREE, counters } = createRichMockThree();
    const horizonMod = loadScenicHorizonInVm(THREE);

    const doc = {
        _byId: new Map(),
        hidden: false,
        body: null,
        activeElement: { blur() {} },
        createElement(tag) { return createMockElement(tag, doc); },
        getElementById(id) { return doc._byId.get(id) || null; },
        addEventListener() {},
        removeEventListener() {}
    };
    doc.body = createMockElement('body', doc);

    let avatarDisposeCalls = 0;
    const wrappedAvatar = Object.assign({}, KoinoniaAvatar, {
        disposeAvatarParts(parts) {
            avatarDisposeCalls += 1;
            return KoinoniaAvatar.disposeAvatarParts(parts);
        }
    });

    const mockWin = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 2,
        KoinoniaAvatar: wrappedAvatar,
        KoinoniaScenicHorizon: horizonMod,
        scrollTo() {},
        addEventListener() {},
        removeEventListener() {}
    };

    const rawHub = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-alpha-hub.js'), 'utf8');
    const cleanHub = rawHub
        .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];\s*$/gm, '')
        .replace(/^export function /gm, 'function ')
        .replace(/^export const /gm, 'const ')
        + '\nmodule.exports = { KoinoniaAlphaHub, KoinoniaAlphaHubEngine };';

    const sb = {
        THREE,
        buildScenicHorizonBackdrop: horizonMod.buildScenicHorizonBackdrop,
        sampleOceanWaveHeight: horizonMod.sampleOceanWaveHeight,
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
    return {
        THREE,
        counters,
        horizonMod,
        KoinoniaAlphaHub: sb.module.exports.KoinoniaAlphaHub,
        KoinoniaAlphaHubEngine: sb.module.exports.KoinoniaAlphaHubEngine,
        getAvatarDisposeCalls: () => avatarDisposeCalls
    };
}

// =========================================================================
// 1. DISTINCT LAYOUTS, NON-CLONED COORDINATES & STORY-LINK NOTES
// =========================================================================
test('v186 — 1. Distinct Layouts (festival_plaza vs galilee_harbor), Non-Cloned Coordinates, Distinct Mechanics & Story-Link Notes', () => {
    const s1 = loadSessionPackInVm('koinonia-alpha-session1.js', ['getSession1HubCampaign', 'ALPHA_SESSION1_GATES']);
    const s2 = loadSessionPackInVm('koinonia-alpha-session2.js', ['getSession2HubCampaign', 'ALPHA_SESSION2_GATES']);

    const s1Pre = s1.getSession1HubCampaign('pre');
    const s1After = s1.getSession1HubCampaign('after');
    const s2Pre = s2.getSession2HubCampaign('pre');
    const s2After = s2.getSession2HubCampaign('after');

    assert.equal(s1Pre.layoutType, 'festival_plaza');
    assert.equal(s1After.layoutType, 'festival_plaza');
    assert.equal(s2Pre.layoutType, 'galilee_harbor');
    assert.equal(s2After.layoutType, 'galilee_harbor');

    // Verify all 10 Pre + 10 Post gates remain intact
    assert.equal(s1.ALPHA_SESSION1_GATES.pre.length, 10);
    assert.equal(s1.ALPHA_SESSION1_GATES.after.length, 10);
    assert.equal(s2.ALPHA_SESSION2_GATES.pre.length, 10);
    assert.equal(s2.ALPHA_SESSION2_GATES.after.length, 10);

    // Zero identical N/E/S/W clone coordinates & distinct stage coords between S1 and S2
    const legacyClones = new Set(['0,-34', '34,0', '0,34', '-34,0']);
    const s1Coords = s1Pre.stages.map((st) => `${st.pos.x},${st.pos.z}`);
    const s2Coords = s2Pre.stages.map((st) => `${st.pos.x},${st.pos.z}`);
    for (const c of [...s1Coords, ...s2Coords]) {
        assert.equal(legacyClones.has(c), false, `Stage coordinate (${c}) must NOT be a legacy N/E/S/W clone`);
    }
    for (let i = 0; i < 4; i += 1) {
        assert.notEqual(s1Coords[i], s2Coords[i], `Stage ${i + 1} coordinates must differ between Session 1 and Session 2`);
    }

    // Verify Session 1 terraces rise in elevation (y rises across stages)
    assert.ok(s1Pre.stages[0].pos.y < s1Pre.stages[1].pos.y && s1Pre.stages[1].pos.y < s1Pre.stages[3].pos.y,
        'Session 1 Sunset Festival Plaza terraces must rise in elevation');

    // Verify exact mechanicTypes across all 4 campaigns
    assert.deepEqual(Array.from(s1Pre.stages, (st) => st.mechanicType), ['decision_crosswalk', 'leaking_bucket', 'mask_spotlight', 'clock_hand_bridge']);
    assert.deepEqual(Array.from(s1After.stages, (st) => st.mechanicType), ['decision_crosswalk', 'leaking_bucket', 'mask_spotlight', 'clock_hand_bridge']);
    assert.deepEqual(Array.from(s2Pre.stages, (st) => st.mechanicType), ['fame_bc_ad_pier', 'lighthouse_fact_check', 'storm_boats_be_still', 'judge_to_campfire_cove']);
    assert.deepEqual(Array.from(s2After.stages, (st) => st.mechanicType), ['fame_bc_ad_pier', 'unconditional_court', 'storm_boats_be_still', 'judge_to_campfire_cove']);

    // Every stage across Pre & Post for both sessions defines a rich non-empty storyLinkNote
    for (const camp of [s1Pre, s1After, s2Pre, s2After]) {
        for (const st of camp.stages) {
            assert.equal(typeof st.storyLinkNote, 'string');
            assert.ok(st.storyLinkNote.trim().length >= 30, `Stage ${st.stageNum} in ${camp.campaignId} must have a meaningful storyLinkNote`);
        }
    }
});

// =========================================================================
// 2. DYNAMIC WAVE CALMER HOOK IN KOINONIA-SCENIC-HORIZON.JS
// =========================================================================
test('v186 — 2. Dynamic Wave Amplitude Damping Hook (setWaveScale & sampleOceanWaveHeight opts.waveScale)', () => {
    const { THREE, counters } = createRichMockThree();
    const { sampleOceanWaveHeight, buildScenicHorizonBackdrop } = loadScenicHorizonInVm(THREE);

    // sampleOceanWaveHeight scales linearly with opts.waveScale & defaults to 1.0
    const baseH = sampleOceanWaveHeight(14, -9, 2.3);
    const stormH = sampleOceanWaveHeight(14, -9, 2.3, { waveScale: 1.48 });
    const calmH = sampleOceanWaveHeight(14, -9, 2.3, { waveScale: 0.18 });
    assert.ok(Math.abs(baseH) > 0.001, 'Wave height should be non-zero at sample point');
    assert.ok(Math.abs(stormH / baseH - 1.48) < 1e-6, 'Storm waveScale 1.48 must scale amplitude by 1.48x');
    assert.ok(Math.abs(calmH / baseH - 0.18) < 1e-6, 'Calm waveScale 0.18 must scale amplitude by 0.18x');

    // Backdrop controller exports setWaveScale / getWaveScale and visibly flattens ocean mesh vertices
    const scene = new THREE.Scene();
    const horizon = buildScenicHorizonBackdrop(THREE, scene, {
        islandRadius: 42,
        oceanRadius: 340,
        ecoGraphics: true,
        waveScale: 1.48
    });
    assert.equal(counters.ringGeoCreated, 0, 'Living Ocean must preserve ZERO RingGeometry concentric circles');
    assert.equal(typeof horizon.setWaveScale, 'function');
    assert.equal(horizon.getWaveScale(), 1.48);

    // Measure stormy vertex displacement RMS
    horizon.update(1.5, false);
    const posArr = horizon.oceanMesh.geometry.attributes.position.array;
    const maxAbsY = (arr) => {
        let mx = 0;
        for (let i = 1; i < arr.length; i += 3) {
            const a = Math.abs(arr[i]);
            if (a > mx) mx = a;
        }
        return mx;
    };
    const stormPeakY = maxAbsY(posArr);

    // Trigger "Be Still!" -> lerp waveScale down to 0.18 with zero allocations
    const vecBefore = counters.vec3Created;
    horizon.setWaveScale(0.18);
    assert.equal(horizon.getTargetWaveScale(), 0.18);
    for (let step = 0; step < 60; step += 1) {
        horizon.update(1.5 + (step + 1) * 0.05, false);
    }
    assert.equal(counters.vec3Created, vecBefore, 'Horizon wave damping update must allocate ZERO Vector3');
    assert.ok(horizon.getWaveScale() <= 0.22, `waveScale should smoothly settle near 0.18 (got ${horizon.getWaveScale()})`);

    const calmPeakY = maxAbsY(posArr);
    assert.ok(calmPeakY < stormPeakY * 0.28, `Ocean mesh wave peak must visibly flatten (storm=${stormPeakY.toFixed(3)}, calm=${calmPeakY.toFixed(3)})`);

    horizon.dispose();
});

// =========================================================================
// 3. SESSION 1 ("SUNSET FESTIVAL PLAZA") PRE & POST RUNTIME MECHANICS
// =========================================================================
test('v186 — 3. Session 1 (festival_plaza) Node VM Runtime: Leaking Bucket, Living Flame Fountain, Fit-In Mask Spotlights, 24h Clock, Story-Link Banner & Custom Other', async () => {
    const h = createHubHarness();
    const s1 = loadSessionPackInVm('koinonia-alpha-session1.js', ['getSession1HubCampaign']);

    // --- 3a. Pre-Session (Welcome to the Conversation) ---
    assert.equal(h.KoinoniaAlphaHub.open(s1.getSession1HubCampaign('pre'), {
        checkpoint: { stageNum: 2, elapsedMs: 10000, fallsCount: 0 }
    }), true);
    const eng = h.KoinoniaAlphaHubEngine;
    assert.equal(eng.world.layoutType, 'festival_plaza');
    eng.beginPlaying();

    // Leaking Bucket: grab first Likes orb -> spikes Bucket Meter -> leaks over time
    const likesOrb1 = eng.world.mechanics.orbs.find((o) => o.category === 'likes');
    const likesOrbDup = eng.world.mechanics.orbs.filter((o) => o.category === 'likes')[1];
    assert.ok(likesOrb1 && likesOrbDup, 'Session 1 Stage 2 must spawn Hype Orbs including a repeat category');

    const beforeSpike = eng.runState.mechanic.bucketLevel;
    eng.player.group.position.set(likesOrb1.x, 1.0, likesOrb1.z);
    eng.stepSimulation(0.02);
    const afterSpike = eng.runState.mechanic.bucketLevel;
    assert.ok(afterSpike > beforeSpike + 30, 'New Hype Orb must spike Bucket Meter');
    assert.ok(eng.hudEl.innerHTML.includes('data-kah-bucket-meter="1"'), 'HUD must render Bucket Meter');

    // Watch bucket leak away over subsequent frames
    for (let f = 0; f < 25; f += 1) eng.stepSimulation(0.04);
    assert.ok(eng.runState.mechanic.bucketLevel < afterSpike - 5, 'Pre-Session Bucket Meter must leak away after spiking');

    // Touching duplicate Likes orb does NOT refill and shows "Already faded — chase the next one!"
    const levelBeforeDup = eng.runState.mechanic.bucketLevel;
    eng.player.group.position.set(likesOrbDup.x, 1.0, likesOrbDup.z);
    eng.stepSimulation(0.02);
    assert.ok(eng.runState.mechanic.bucketLevel <= levelBeforeDup, 'Repeated orb category must NOT refill the bucket');
    assert.ok(eng.runState.hudSparkToast.includes('Already faded'), 'Duplicate orb must show "Already faded — chase the next one!"');

    // Open Stage 2 Gate -> verify storyLinkNote cue banner & custom "Other" progression
    const st2Node = eng.world.stageNodes.get(2);
    eng.player.group.position.set(st2Node.pedestalX, st2Node.islandY + 0.3, st2Node.pedestalZ);
    eng.stepSimulation(0.02);
    assert.equal(eng.runState.phase, 'gate');
    assert.ok(eng.modalEl.innerHTML.includes('data-kah-story-link="1"'), 'Gate Modal must render Story-Link Cue Banner');
    assert.ok(eng.modalEl.innerHTML.includes('Bucket Meter'), 'Stage 2 Story-Link Banner must connect directly to the Leaking Bucket mechanic');
    assert.equal(await eng.handleGateChoice('other', 'My honest thought on what lasts'), true);
    assert.equal(eng.runState.activeGateIndex, 1, 'Custom Other must advance cleanly to next gate');

    h.KoinoniaAlphaHub.close();

    // --- 3b. Pre-Session Stage 3 (Mask Spotlights + "Be Yourself" Arch) & Stage 4 (24h Clock) ---
    assert.equal(h.KoinoniaAlphaHub.open(s1.getSession1HubCampaign('pre'), {
        checkpoint: { stageNum: 3, elapsedMs: 25000, fallsCount: 0 }
    }), true);
    eng.beginPlaying();

    const spot = eng.world.mechanics.spotlights[0];
    assert.ok(spot, 'Stage 3 must build sweeping crowd spotlights');
    eng.stepSimulation(0.02); // updates spot.x / spot.z
    eng.player.group.position.set(spot.x, spot.baseY, spot.z);
    eng.stepSimulation(0.02);
    assert.equal(eng.runState.mechanic.maskDebuffActive, true, 'Stepping in crowd spotlight must apply Fit-In Mask debuff');
    assert.equal(eng.player.maskVisor.visible, true, 'Fit-In Mask visor must appear on avatar');
    assert.ok(eng.hudEl.innerHTML.includes('data-kah-mask-pill="1"'), 'HUD must display Fit-In Mask debuff pill');

    // Verify jump height is reduced (~0.72x) while masked vs unmasked
    eng.runState.grounded = true;
    eng.requestJump();
    eng.stepSimulation(0.016);
    const maskedJumpVy = eng._vel.y;

    // Dash through "Be Yourself" Arch -> shatters mask & restores full jump!
    const clearArch = eng.world.mechanics.clearArches[0];
    eng.player.group.position.set(clearArch.x, clearArch.y, clearArch.z);
    eng.stepSimulation(0.02);
    assert.equal(eng.runState.mechanic.maskDebuffActive, false, '"Be Yourself" Arch must clear Fit-In Mask debuff');
    assert.equal(eng.player.maskVisor.visible, false, 'Fit-In Mask visor must disappear once shattered');

    eng.runState.grounded = true;
    eng.requestJump();
    eng.stepSimulation(0.016);
    const unmaskedJumpVy = eng._vel.y;
    assert.ok(maskedJumpVy < unmaskedJumpVy * 0.8, `Masked jump (${maskedJumpVy.toFixed(2)}) must be ~0.72x of unmasked jump (${unmaskedJumpVy.toFixed(2)})`);
    h.KoinoniaAlphaHub.close();

    // --- 3c. Post-Session Stage 2 (Living Flame Fountain seals Steady Light) + Stage 4 (Clock Hand) ---
    assert.equal(h.KoinoniaAlphaHub.open(s1.getSession1HubCampaign('after'), {
        checkpoint: { stageNum: 2, elapsedMs: 12000, fallsCount: 0 }
    }), true);
    eng.beginPlaying();

    // Post-Session Stage 2 pedestal stays locked until Living Flame Fountain seals Steady Light
    const st2AfterNode = eng.world.stageNodes.get(2);
    eng.player.group.position.set(st2AfterNode.pedestalX, st2AfterNode.islandY + 0.3, st2AfterNode.pedestalZ);
    eng.stepSimulation(0.02);
    assert.equal(eng.runState.phase, 'playing', 'Post-Session Stage 2 summit must wait for Living Flame Fountain seal');

    // Touch Living Flame Fountain -> permanently seals Steady Light gold (zero leak!)
    const fountain = eng.world.mechanics.fountains[0];
    assert.ok(fountain, 'Post-Session Stage 2 must build the Living Flame Fountain');
    eng.player.group.position.set(fountain.x, fountain.y, fountain.z);
    eng.stepSimulation(0.02);
    assert.equal(eng.runState.mechanic.bucketSealed, true);
    assert.equal(eng.runState.mechanic.bucketLevel, 100);
    assert.equal(eng.runState.mechanic.bucketLeakRate, 0);
    for (let f = 0; f < 20; f += 1) eng.stepSimulation(0.04);
    assert.equal(eng.runState.mechanic.bucketLevel, 100, 'Sealed Steady Light must have ZERO leak');
    assert.ok(eng.hudEl.innerHTML.includes('Steady Light'), 'HUD must switch to gold Steady Light meter');

    // Now Stage 2 pedestal opens cleanly!
    eng.player.group.position.set(st2AfterNode.pedestalX, st2AfterNode.islandY + 0.3, st2AfterNode.pedestalZ);
    eng.stepSimulation(0.02);
    assert.equal(eng.runState.phase, 'gate');
    assert.ok(eng.modalEl.innerHTML.includes('Living Flame Fountain'));

    // Also verify clock hand rotates & Post-Session Stage 1 shortcut crumbles in 1.1s
    const shortcutMid = eng.world.platforms.find((p) => p.id === 's1-cw-mid');
    assert.ok(shortcutMid && shortcutMid.crumbleDuration === 1.1, 'Post-Session Stage 1 shortcut must crumble in 1.1s');
    const clockHand = eng.world.mechanics.clockHands[0];
    assert.ok(clockHand, 'Stage 4 must build rotating 24-Hour Clock Hand');
    const angleBefore = clockHand.angle;
    eng.runState.phase = 'playing';
    eng.stepSimulation(0.05);
    assert.notEqual(clockHand.angle, angleBefore, '24-Hour Clock Hand must rotate');

    h.KoinoniaAlphaHub.close();
    assert.equal(h.counters.renderersDisposed, h.counters.renderersCreated);
    assert.ok(h.counters.contextLosses >= 3);
});

// =========================================================================
// 4. SESSION 2 ("SEA OF GALILEE CRESCENT HARBOR") PRE & POST RUNTIME MECHANICS
// =========================================================================
test('v186 — 4. Session 2 (galilee_harbor) Node VM Runtime: Lighthouse Fact-Check, Scrolls/Lantern, Unconditional Court, Storm Boats & "Be Still!" Wave Calmer', () => {
    const h = createHubHarness();
    const s2 = loadSessionPackInVm('koinonia-alpha-session2.js', ['getSession2HubCampaign']);

    // --- 4a. Pre-Session (Who Is He?): Crescent Harbor + Lighthouse Cone + Fact-Check Planks + Storm Boats ---
    assert.equal(h.KoinoniaAlphaHub.open(s2.getSession2HubCampaign('pre'), {
        checkpoint: { stageNum: 2, elapsedMs: 15000, fallsCount: 0 }
    }), true);
    const eng = h.KoinoniaAlphaHubEngine;
    assert.equal(eng.world.layoutType, 'galilee_harbor');
    assert.ok(eng.world.lighthouse && eng.world.lighthouse.beamCone && eng.world.lighthouse.beamCone.userData.isLighthouseBeamCone,
        'Sea of Galilee Crescent Harbor must include rotating coastal Lighthouse with volumetric light cone');

    eng.beginPlaying();
    const beamYawBefore = eng.world.lighthouse.beamPivot.rotation.y;
    const factPlanks = eng.world.mechanics.factCheckPlanks;
    const miragePlanks = factPlanks.filter((p) => p.isMirage);
    const verifiedPlanks = factPlanks.filter((p) => !p.isMirage);
    assert.equal(miragePlanks.length, 4, 'Lighthouse Fact-Check pier must have 4 Mirage Rumor Planks');
    assert.equal(verifiedPlanks.length, 4, 'Lighthouse Fact-Check pier must have 4 Verified Truth Planks');
    assert.equal(miragePlanks[0].crumbleDuration, 0.45, 'Mirage planks must rapidly drop when stepped on');

    // Step simulation and verify Lighthouse beam rotates & Storm Boats bob with ocean waves
    const boats = eng.world.mechanics.stormBoats;
    assert.ok(boats.length >= 4 && boats.length <= 5, 'Stage 3 must have 4–5 playable bobbing sailboats');
    eng.stepSimulation(0.05);
    assert.notEqual(eng.world.lighthouse.beamPivot.rotation.y, beamYawBefore, 'Lighthouse volumetric beam must sweep continuously');

    // Open Stage 2 Pre Gate -> verify storyLinkNote inside Gate Modal
    const st2PreNode = eng.world.stageNodes.get(2);
    eng.player.group.position.set(st2PreNode.pedestalX, st2PreNode.islandY + 0.3, st2PreNode.pedestalZ);
    eng.stepSimulation(0.02);
    assert.equal(eng.runState.phase, 'gate');
    assert.ok(eng.modalEl.innerHTML.includes('data-kah-story-link="1"'));
    assert.ok(eng.modalEl.innerHTML.includes('Lighthouse'));
    h.KoinoniaAlphaHub.close();

    // --- 4b. Post-Session Stage 1 (3 Eyewitness Scrolls + 1 Overlooked Villager Lantern) ---
    assert.equal(h.KoinoniaAlphaHub.open(s2.getSession2HubCampaign('after'), {
        checkpoint: { stageNum: 1, elapsedMs: 0, fallsCount: 0 }
    }), true);
    eng.beginPlaying();
    assert.equal(eng.world.mechanics.scrolls.length, 3, 'Session 2 Post Stage 1 must spawn 3 Eyewitness Scrolls');
    assert.equal(eng.world.mechanics.villagerLanterns.length, 1, 'Session 2 Post Stage 1 must spawn 1 Overlooked Villager Lantern');

    const st1PostNode = eng.world.stageNodes.get(1);
    eng.player.group.position.set(st1PostNode.pedestalX, st1PostNode.islandY + 0.3, st1PostNode.pedestalZ);
    eng.stepSimulation(0.02);
    assert.equal(eng.runState.phase, 'playing', 'Archives Gate must wait until 3 Scrolls & Villager Lantern are complete');

    for (const sc of eng.world.mechanics.scrolls) {
        eng.player.group.position.set(sc.x, sc.y, sc.z);
        eng.stepSimulation(0.02);
    }
    const vl = eng.world.mechanics.villagerLanterns[0];
    eng.player.group.position.set(vl.x, vl.y, vl.z);
    eng.stepSimulation(0.02);
    assert.equal(eng.runState.mechanic.scrollsCollected, 3);
    assert.equal(eng.runState.mechanic.villagerLanternLit, true);

    eng.player.group.position.set(st1PostNode.pedestalX, st1PostNode.islandY + 0.3, st1PostNode.pedestalZ);
    eng.stepSimulation(0.02);
    assert.equal(eng.runState.phase, 'gate', 'Archives Gate must open once 3/3 Scrolls & 1/1 Lantern are complete');
    h.KoinoniaAlphaHub.close();

    // --- 4c. Post-Session Stage 2 (Jeremy Lin's Unconditional Court) ---
    assert.equal(h.KoinoniaAlphaHub.open(s2.getSession2HubCampaign('after'), {
        checkpoint: { stageNum: 2, elapsedMs: 20000, fallsCount: 0 }
    }), true);
    eng.beginPlaying();
    assert.ok(eng.hudEl.innerHTML.includes('data-kah-shoot-hoop="1"'), 'Unconditional Court must render [data-kah-shoot-hoop] shot button');

    // First shot triggers Performance Meter dim
    eng.triggerCourtShot();
    assert.equal(eng.runState.mechanic.courtPerformanceDim, true, 'First shot must trigger flickering Performance Meter dim');

    // Touching Unconditional Rim Beacon turns court gold & unlocks Stage 2 M3/E2!
    const courtPad = eng.world.mechanics.courtPads[0];
    eng.player.group.position.set(courtPad.beaconX, 0.8, courtPad.beaconZ);
    eng.stepSimulation(0.02);
    assert.equal(eng.runState.mechanic.courtUnconditionalLit, true);
    assert.ok(eng.runState.hudSparkToast.includes('Loved win or lose'));

    const st2PostNode = eng.world.stageNodes.get(2);
    eng.player.group.position.set(st2PostNode.pedestalX, st2PostNode.islandY + 0.3, st2PostNode.pedestalZ);
    eng.stepSimulation(0.02);
    assert.equal(eng.runState.phase, 'gate', 'Unconditional Court Gate (M3/E2) must open after touching Unconditional Rim Beacon');
    assert.ok(eng.modalEl.innerHTML.includes('Unconditional Rim Beacon'));
    h.KoinoniaAlphaHub.close();

    // --- 4d. Post-Session Stage 3 (Storm Boats + "Be Still!" Wave Calmer) + Zero Per-Frame Alloc ---
    assert.equal(h.KoinoniaAlphaHub.open(s2.getSession2HubCampaign('after'), {
        checkpoint: { stageNum: 3, elapsedMs: 40000, fallsCount: 0 }
    }), true);
    eng.beginPlaying();
    assert.equal(eng.world.scenicHorizon.getWaveScale(), 1.48, 'Session 2 Post must start with stormy waveScale 1.48');

    // Zero per-frame allocations check across storm-boat simulation frames
    const vecBefore = h.counters.vec3Created;
    const geoBefore = h.counters.geoCreated;
    const matBefore = h.counters.matCreated;
    const boatY0 = eng.world.mechanics.stormBoats[0].y;
    for (let f = 0; f < 20; f += 1) eng.stepSimulation(0.03);
    assert.equal(h.counters.vec3Created, vecBefore, 'Session 2 stepSimulation must allocate ZERO Vector3 per frame');
    assert.equal(h.counters.geoCreated, geoBefore, 'Session 2 stepSimulation must allocate ZERO geometries per frame');
    assert.equal(h.counters.matCreated, matBefore, 'Session 2 stepSimulation must allocate ZERO materials per frame');
    assert.notEqual(eng.world.mechanics.stormBoats[0].y, boatY0, 'Playable storm boats must bob live on ocean waves');

    // Reach mid-sea "Be Still!" Beacon -> calls horizon.setWaveScale(0.18) & unlocks Stage 3 Gate!
    const beStill = eng.world.mechanics.beStillBeacons[0];
    assert.ok(beStill, 'Session 2 Post Stage 3 must place a mid-sea "Be Still!" Beacon');
    eng.player.group.position.set(beStill.x, 0.0, beStill.z);
    eng.stepSimulation(0.02);
    assert.equal(eng.runState.mechanic.beStillTriggered, true);
    assert.equal(eng.world.scenicHorizon.getTargetWaveScale(), 0.18, '"Be Still!" Beacon must flatten ocean waves to 0.18');
    for (let f = 0; f < 55; f += 1) eng.stepSimulation(0.05);
    assert.ok(eng.world.scenicHorizon.getWaveScale() <= 0.25, 'Ocean waveScale must smoothly settle into glassy calm sea');

    const st3PostNode = eng.world.stageNodes.get(3);
    eng.player.group.position.set(st3PostNode.pedestalX, st3PostNode.islandY + 0.3, st3PostNode.pedestalZ);
    eng.stepSimulation(0.02);
    assert.equal(eng.runState.phase, 'gate');
    assert.ok(eng.modalEl.innerHTML.includes('Be Still!'));

    // Also verify Judge Pillar & Beach Campfire Cove built on Stage 4
    assert.equal(eng.world.mechanics.judgePillars.length, 1);
    assert.equal(eng.world.mechanics.beachCampfires.length, 1);
    assert.equal(eng.world.mechanics.tombFlames.length, 1);

    h.KoinoniaAlphaHub.close();
    assert.equal(h.counters.renderersDisposed, h.counters.renderersCreated);
    assert.ok(h.counters.contextLosses >= 4);
    assert.ok(h.getAvatarDisposeCalls() >= 4);
});

// =========================================================================
// 5. v186 CACHE-BUST, FAQ SYNC, v185 PRESERVATION & 17 KOINONIA TABLES PARITY
// =========================================================================
test('v186 — 5. fog-portal-v186 SW Precache Parity, /faq/ Sync, v185 Controls Preservation & 17 koinonia_* Tables Intact', async () => {
    const swText = fs.readFileSync(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const faqHtmlDisk = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');
    const faqJsDisk = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8');

    assert.ok(swText.includes("const CACHE_NAME = 'fog-portal-v186';"));
    assert.ok(swText.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v186';"));
    assert.ok(swText.includes('staleWhileRevalidateStatic'), 'SW must preserve staleWhileRevalidateStatic');
    assert.ok(swText.includes('/js/koinonia-alpha-hub.js?v=186'));
    assert.ok(swText.includes('/js/koinonia-alpha-session1.js?v=186'));
    assert.ok(swText.includes('/js/koinonia-alpha-session2.js?v=186'));
    assert.ok(swText.includes('/js/koinonia-scenic-horizon.js?v=186'));
    assert.ok(swText.includes('/js/koinonia-mobile-controls.js?v=186'));
    assert.ok(swText.includes('/css/ember-haven-3d.css?v=186'));

    assert.ok(indexHtml.includes("fog_sw_reloaded_v186"));
    assert.ok(indexHtml.includes('/js/koinonia-alpha-hub.js?v=186'));
    assert.ok(indexHtml.includes('/js/koinonia-mobile-controls.js?v=186'));

    assert.equal(FAQ_ASSET_VERSION, '186');
    const renderedFaq = renderFaqPageHtml({ authenticated: false });
    assert.equal(faqHtmlDisk, renderedFaq, 'public/faq/index.html must match renderFaqPageHtml()');
    assert.ok(faqHtmlDisk.includes('Synced · v186 / Current Portal Features'));
    assert.ok(faqHtmlDisk.includes('Sunset Festival Plaza'));
    assert.ok(faqHtmlDisk.includes('Sea of Galilee Crescent Harbor'));
    assert.ok(faqJsDisk.includes('v186') && faqJsDisk.includes('Sunset Festival Plaza'));

    // Verify 17 koinonia_* tables remain completely intact
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v186-db-'));
    const db = new sqlite3.Database(path.join(tmpDir, 'check.sqlite'));
    try {
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        const rows = await allSql(db, `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name`);
        assert.equal(rows.length, 17, `Expected 17 koinonia_* tables intact, found ${rows.length}`);
    } finally {
        await closeDb(db);
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});
