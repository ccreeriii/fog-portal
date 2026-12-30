'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');

function makeMockThree() {
    function mkVec(x = 0, y = 0, z = 0) {
        return {
            x, y, z,
            set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; return this; },
            setScalar(s) { this.x = s; this.y = s; this.z = s; return this; },
            copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; },
            add() { return this; }, sub() { return this; }, normalize() { return this; }, multiplyScalar() { return this; },
            clone() { return mkVec(this.x, this.y, this.z); }
        };
    }
    function mkObj() {
        return {
            children: [], visible: true, position: mkVec(),
            rotation: { x: 0, y: 0, z: 0, set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; return this; }, copy(r) { this.x = r.x; this.y = r.y; this.z = r.z; return this; } },
            scale: mkVec(1, 1, 1), userData: {},
            lookAt() {}, updateMatrix() {}, updateMatrixWorld() {},
            add(c) { this.children.push(c); },
            remove(c) { this.children = this.children.filter((x) => x !== c); },
            traverse(fn) { fn(this); for (const c of this.children) if (c && c.traverse) c.traverse(fn); }
        };
    }
    function mkGeo() {
        const attrs = { position: { count: 4, array: new Float32Array(12), getX: () => 0, getY: () => 0, getZ: () => 0, setY() {}, needsUpdate: false } };
        return {
            dispose() {}, rotateX() {}, rotateY() {}, rotateZ() {}, translate() {}, scale() {},
            attributes: attrs,
            setAttribute(name, attr) { attrs[name] = attr; return this; },
            getAttribute(name) { return attrs[name]; },
            setFromPoints() { return this; },
            computeVertexNormals() {}
        };
    }
    function mkMat(o = {}) {
        return { ...o, color: { setHex() {}, set() {} }, emissive: { setHex() {}, set() {} }, clone() { return mkMat(o); }, dispose() {} };
    }
    function mkAttr(arr, itemSize) {
        return { array: arr, itemSize: itemSize || 3, count: arr ? Math.floor(arr.length / (itemSize || 3)) : 0, needsUpdate: false };
    }
    const base = {
        Scene: function() { const s = mkObj(); s.fog = null; s.background = null; return s; },
        Group: function() { return mkObj(); },
        Mesh: function(g, m) { const o = mkObj(); o.geometry = g; o.material = m; return o; },
        Points: function(g, m) { const o = mkObj(); o.geometry = g; o.material = m; return o; },
        Line: function(g, m) { const o = mkObj(); o.geometry = g; o.material = m; return o; },
        LineSegments: function(g, m) { const o = mkObj(); o.geometry = g; o.material = m; return o; },
        Sprite: function(m) { const o = mkObj(); o.material = m; return o; },
        InstancedMesh: function(g, m, n) {
            const o = mkObj(); o.geometry = g; o.material = m; o.count = n;
            o.setMatrixAt = () => {}; o.setColorAt = () => {};
            o.instanceMatrix = { needsUpdate: false }; o.instanceColor = { needsUpdate: false };
            return o;
        },
        Object3D: function() { const o = mkObj(); o.matrix = {}; return o; },
        PerspectiveCamera: function() { const c = mkObj(); c.aspect = 1; c.updateProjectionMatrix = () => {}; return c; },
        DirectionalLight: function() { const l = mkObj(); l.shadow = { mapSize: {}, camera: {} }; return l; },
        BufferAttribute: mkAttr, Float32BufferAttribute: mkAttr,
        FogExp2: function(c, d) { this.color = c; this.density = d; },
        Color: function(c) { this.hex = c; this.setHex = (h) => { this.hex = h; return this; }; this.set = (v) => { this.hex = v; return this; }; },
        Vector3: function(x, y, z) { return mkVec(x, y, z); },
        Quaternion: function() { return { set() { return this; }, copy() { return this; }, setFromEuler() { return this; } }; },
        CanvasTexture: function() { return { dispose() {}, needsUpdate: false }; },
        DoubleSide: 2, FrontSide: 0, BackSide: 1, AdditiveBlending: 2, NormalBlending: 1,
        MathUtils: { clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)) }
    };
    return new Proxy(base, {
        get(target, prop) {
            if (prop in target) return target[prop];
            if (typeof prop === 'string') {
                if (prop.endsWith('Geometry')) return mkGeo;
                if (prop.endsWith('Material')) return mkMat;
                if (/^[A-Z]/.test(prop)) return function() { return mkObj(); };
            }
            return undefined;
        }
    });
}

function loadDawnbreakClass(mockThree) {
    const src = fs.readFileSync(path.join(root, 'public/js/koinonia-dawnbreak-3d.js'), 'utf8').replace(/\r\n/g, '\n');
    const cleaned = src
        .replace(/^import\s+[\s\S]*?;\s*$/gm, '')
        .replace(/^export\s+default\s+[\s\S]*?;\s*$/gm, '')
        .replace(/^export\s+\{[\s\S]*?\};\s*$/gm, '')
        .replace(/\bexport\s+(?=(?:async\s+)?function|const|let|var|class)/g, '');
    const sandbox = {
        console, Math, Date, Intl, Number, String, Boolean, Array, Object, Set, Map, Float32Array, Uint16Array, parseInt, isFinite,
        performance: { now: () => Date.now() },
        setTimeout, clearTimeout, setInterval, clearInterval, requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
        DEFAULT_THREE: mockThree,
        buildScenicHorizonBackdrop: () => ({ update() {}, dispose() {} }),
        sampleOceanWaveHeight: () => 0,
        createMainMapCameraRig: () => ({ applyViewport() {}, update() {}, getCameraRelativeMove: (x, z, o) => { const r = o || {}; r.x = x; r.z = z; return r; }, dispose() {} }),
        createActivePlayerAvatar: () => ({ group: mockThree.Group(), dispose() {} }),
        applyMainMapLightingAndAtmosphere: () => {},
        buildMainMapScenicBase: () => ({ update() {}, dispose() {} }),
        stepAvatarHeading: (h) => h,
        getManilaTimeOfDayPalette: () => ({ key: 'day', skyTop: 0x87CEEB, fogDensity: 0.01 }),
        createLiveRoomSync: () => ({ start() {}, setPeers() {}, setBeacons() {}, applyLayeredBeacon() {}, reportGoalCompleted() {}, syncPeerMeshes() {}, updateBeacons() {}, drawPeersOnMiniMap: () => 0, dispose() {} }),
        triggerControlFeedback: () => {},
        window: { innerWidth: 390, innerHeight: 844, addEventListener() {}, removeEventListener() {}, location: { protocol: 'about:' } },
        document: { activeElement: null, getElementById: () => null, createElement: () => ({ style: {}, setAttribute() {}, addEventListener() {}, removeEventListener() {} }) }
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(cleaned + '\nwindow.__V210__ = { DawnbreakMissionEngine };', sandbox);
    return sandbox.window.__V210__.DawnbreakMissionEngine;
}

test('v210 - Start/Spawn Respawn Pad & Interactive Themed Checkpoint Prompts', async (t) => {
    await t.test('1. Node VM (Dawnbreak): water fall/death respawns strictly back at starting spawn point (never where player died)', () => {
        const mockThree = makeMockThree();
        const DawnbreakMissionEngine = loadDawnbreakClass(mockThree);
        const eng = new DawnbreakMissionEngine({ THREE: mockThree });
        eng.initScene({ width: 960, height: 540 });
        assert.ok(eng._respawnPadMesh, 'Start/Respawn pad mesh must be created at mission spawn');
        const startX = eng.layout.spawn.x;
        const startY = eng.layout.spawn.y;
        const startZ = eng.layout.spawn.z;
        assert.equal(eng.respawnPos.x, startX);
        assert.equal(eng.respawnPos.z, startZ);

        // Walk onto pier edge far from spawn and step several frames
        eng.playerPos.x = -2.0;
        eng.playerPos.y = 0.65;
        eng.playerPos.z = 2.0;
        for (let i = 0; i < 5; i += 1) eng.step(0.03);
        assert.equal(eng.lastSafePos.x, startX, 'lastSafePos must stay pinned to starting spawn point');
        assert.equal(eng.lastSafePos.z, startZ, 'lastSafePos must stay pinned to starting spawn point');

        // Step into open water and trigger splash respawn
        eng.playerPos.x = 5.0;
        eng.playerPos.z = 2.0;
        eng.playerPos.y = 0.65;
        eng.playerVelY = 0;
        let splashed = false;
        for (let i = 0; i < 30; i += 1) {
            eng.step(0.03);
            if (eng.splashTimer > 0) { splashed = true; break; }
        }
        assert.equal(splashed, true);
        assert.equal(eng.fallsCount, 1);
        assert.match(eng.splashToastText, /Splashed into the harbor/);
        assert.match(eng.splashToastText, /starting point/);

        // Advance past splash timer -> player must be back at starting spawn point (NOT -2.0, 2.0)
        for (let i = 0; i < 25; i += 1) eng.step(0.03);
        assert.equal(eng.splashTimer, 0);
        assert.ok(Math.abs(eng.playerPos.x - startX) < 0.01);
        assert.ok(Math.abs(eng.playerPos.y - startY) < 0.01);
        assert.ok(Math.abs(eng.playerPos.z - startZ) < 0.01);
        eng.dispose();
        assert.equal(eng._respawnPadMesh, null, 'dispose() must clean up respawn pad mesh');
    });

    await t.test('2. Node VM (Dawnbreak): objective completion opens themed step prompt, pauses movement, saves private thought & defers final complete', () => {
        const mockThree = makeMockThree();
        const DawnbreakMissionEngine = loadDawnbreakClass(mockThree);
        const eng = new DawnbreakMissionEngine({ THREE: mockThree });
        eng.initScene({ width: 390, height: 844 });
        const mkClassList = () => ({ add() {}, remove() {}, toggle() {}, contains: () => false });
        const modalSlot = {
            hidden: true,
            innerHTML: '',
            classList: mkClassList(),
            style: {},
            dataset: {},
            setAttribute() {},
            getAttribute: () => null,
            querySelector: () => null,
            querySelectorAll: () => []
        };
        eng.overlayEl = {
            parentNode: null,
            hidden: false,
            innerHTML: '',
            textContent: '',
            classList: mkClassList(),
            style: {},
            dataset: {},
            querySelector: (sel) => (String(sel || '').includes('data-kdb-modal-slot') ? modalSlot : null),
            querySelectorAll: () => [],
            addEventListener() {},
            removeEventListener() {},
            setAttribute() {},
            getAttribute: () => null,
            appendChild() {},
            removeChild() {},
            remove() {},
            contains: () => false
        };
        eng.resetJoystick = () => {};
        let completedCalls = 0;
        eng._handleMissionComplete = () => { completedCalls += 1; };

        // Complete target 0 via proximity check
        const t0 = eng.layout.targets[0];
        eng.playerPos.x = t0.x; eng.playerPos.y = t0.y; eng.playerPos.z = t0.z;
        eng._checkObjectives();
        assert.equal(t0.completed, true);
        assert.equal(eng.pausedByPrompt, true);
        assert.equal(modalSlot.hidden, false);
        assert.ok(modalSlot.innerHTML.includes('k-step-card') && modalSlot.innerHTML.includes('Private to your device'));
        assert.ok(modalSlot.innerHTML.includes('data-kdb-prompt-choice="0"'));

        // Select preset choice -> closes modal, stores privately, resumes play
        eng._closeStepPrompt('', eng._activeStepPrompt.choices[0]);
        assert.equal(eng.pausedByPrompt, false);
        assert.equal(modalSlot.hidden, true);
        assert.equal(eng.privateStepNotes.length, 1);

        // Mark remaining targets done except last, then hit final target -> defers _handleMissionComplete until prompt closed
        for (let i = 1; i < eng.layout.targets.length - 1; i += 1) eng.layout.targets[i].completed = true;
        const last = eng.layout.targets[eng.layout.targets.length - 1];
        eng.playerPos.x = last.x; eng.playerPos.y = last.y; eng.playerPos.z = last.z;
        eng._checkObjectives();
        assert.equal(completedCalls, 0, 'Final completion must wait for themed step prompt close');
        assert.equal(eng.pendingCompleteAfterPrompt, true);
        eng._closeStepPrompt('Grateful for my crew', '');
        assert.equal(completedCalls, 1);
        assert.equal(eng.privateStepNotes.length, 2);
        eng.dispose();
    });

    await t.test('3. Node VM (Obby Core): themed step prompt pauses timer via pausedByGuide, saves private note & resumes cleanly + v210 CSS/SW parity', () => {
        const obSrc = fs.readFileSync(path.join(root, 'public/js/koinonia-obby-core.js'), 'utf8').replace(/\r\n/g, '\n');
        const mGet = obSrc.match(/getThemedStepPrompt\(meta = \{\}\)\s*\{[\s\S]*?^    \},/m);
        const mOpen = obSrc.match(/openStepPrompt\(meta = \{\}\)\s*\{[\s\S]*?^    \},/m);
        const mClose = obSrc.match(/closeStepPrompt\(noteText = ''[^)]*\)\s*\{[\s\S]*?^    \},/m);
        assert.ok(mGet && mOpen && mClose, 'Obby Core must define getThemedStepPrompt, openStepPrompt & closeStepPrompt');
        assert.ok(obSrc.includes('startSpawnPos: new THREE.Vector3(spawn.x, spawn.y, spawn.z)'));
        const esc = (s) => String(s || '').replace(/[&<>"']/g, '');
        const fns = vm.runInNewContext('({ ' + mGet[0] + '\n' + mOpen[0] + '\n' + mClose[0] + ' })', { escapeHtml: esc, String, Array, Date, document: { activeElement: null } });
        const mockModal = { hidden: true, innerHTML: '' };
        const mockObby = {
            course: { title: 'Harbor Wave Regatta' },
            runState: { phase: 'playing', pausedByGuide: false },
            modalEl: mockModal,
            input: { keys: new Set(['KeyW']), joyPointerId: 1 },
            showToast() {},
            closeGuideModal() { this.runState.pausedByGuide = false; mockModal.hidden = true; mockModal.innerHTML = ''; }
        };
        Object.assign(mockObby, fns);
        assert.equal(mockObby.openStepPrompt({ id: 'buoy-1', icon: '⛵', title: 'Buoy Gate 1', stepLabel: '1/4' }), true);
        assert.equal(mockObby.runState.pausedByGuide, true);
        assert.equal(mockObby.input.keys.size, 0);
        assert.equal(mockModal.hidden, false);
        assert.ok(mockModal.innerHTML.includes('steer steady'));
        mockObby.closeStepPrompt('Keep calm', '');
        assert.equal(mockObby.runState.pausedByGuide, false);
        assert.equal(mockModal.hidden, true);
        assert.equal(mockObby._privateStepNotes.length, 1);

        const css = fs.readFileSync(path.join(root, 'public/css/ember-haven-3d.css'), 'utf8');
        const sw = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');
        const tailCss = css.slice(css.indexOf('v210 — Interactive Themed Checkpoint Prompts'));
        assert.ok(tailCss.includes('font-size: 16px;'), 'Step prompt input must use 16px font for iOS Safari');
        assert.equal(tailCss.includes('margin-left: auto'), false, 'Must respect v189 landscape dock guard');
        assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v232'"));
    });
});
