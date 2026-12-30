'use strict';

/**
 * FOG Portal v214 — Dawnbreak Week 3 (Days 15–21) Unique Daily Obstacles,
 * 21 Unique Week 3 Prompts (63 across Days 1–21), Reef Bell-Sanctuary PBR Landmark,
 * & Permanent 30-Day Idle / Auto-Trigger Step-Prompt Fix
 * test/v214-dawnbreak-week3-and-idle-prompt-fix.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const sqlite3 = require('sqlite3');

const ROOT = path.resolve(__dirname, '..');
const catalog = require(path.join(ROOT, 'lib', 'koinonia-season-catalog'));
const { FAQ_ASSET_VERSION } = require(path.join(ROOT, 'lib', 'help-faq'));
const { initEmberHavenSchema } = require(path.join(ROOT, 'lib', 'ember-haven-schema'));
const { initKoinoniaSchema } = require(path.join(ROOT, 'lib', 'koinonia-schema'));

const dbRun = (db, sql, p = []) => new Promise((res, rej) => db.run(sql, p, function (e) { e ? rej(e) : res({ lastID: this.lastID, changes: this.changes }); }));
const dbAll = (db, sql, p = []) => new Promise((res, rej) => db.all(sql, p, (e, r) => (e ? rej(e) : res(r || []))));

function createRichMockThree() {
    let disposedGeos = 0;
    let disposedMats = 0;
    let disposedTexs = 0;

    function mkVec(x = 0, y = 0, z = 0) {
        return {
            x, y, z,
            set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; return this; },
            setScalar(s) { this.x = s; this.y = s; this.z = s; return this; },
            copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; },
            clone() { return mkVec(this.x, this.y, this.z); }
        };
    }
    function mkObj() {
        return {
            children: [],
            visible: true,
            position: mkVec(),
            rotation: {
                x: 0, y: 0, z: 0,
                set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; return this; },
                copy(r) { this.x = r.x; this.y = r.y; this.z = r.z; return this; }
            },
            scale: mkVec(1, 1, 1),
            userData: {},
            matrix: {},
            lookAt() {},
            updateMatrix() {},
            add(...kids) { for (const c of kids) if (c) this.children.push(c); return this; },
            remove(c) { this.children = this.children.filter((x) => x !== c); },
            traverse(fn) { fn(this); for (const c of this.children) if (c && c.traverse) c.traverse(fn); }
        };
    }
    function mkGeo() {
        const attrs = {};
        return {
            attributes: attrs,
            setAttribute(k, v) { attrs[k] = v; return this; },
            getAttribute(k) { return attrs[k]; },
            rotateX() {},
            computeVertexNormals() {},
            dispose() { disposedGeos += 1; }
        };
    }
    function mkMat(opts = {}) {
        return {
            ...opts,
            color: { hex: opts.color || 0xffffff, setHex(h) { this.hex = h; }, set(h) { this.hex = h; } },
            emissive: { hex: opts.emissive || 0x000000, setHex(h) { this.hex = h; }, set(h) { this.hex = h; } },
            dispose() { disposedMats += 1; }
        };
    }
    function mkAttr(arr, itemSize) {
        return { array: arr, itemSize: itemSize || 3, count: arr ? Math.floor(arr.length / (itemSize || 3)) : 0, needsUpdate: false };
    }
    const base = {
        Scene: function () { const s = mkObj(); s.fog = null; s.background = null; return s; },
        Group: function () { return mkObj(); },
        Mesh: function (g, m) { const o = mkObj(); o.geometry = g; o.material = m; return o; },
        Points: function (g, m) { const o = mkObj(); o.geometry = g; o.material = m; return o; },
        Sprite: function (m) { const o = mkObj(); o.material = m; return o; },
        InstancedMesh: function (g, m, n) {
            const o = mkObj();
            o.geometry = g;
            o.material = m;
            o.count = n;
            o.isInstancedMesh = true;
            o.setMatrixAt = () => {};
            o.instanceMatrix = { needsUpdate: false };
            return o;
        },
        Object3D: function () { return mkObj(); },
        PerspectiveCamera: function () { const c = mkObj(); c.aspect = 1; c.updateProjectionMatrix = () => {}; return c; },
        HemisphereLight: function (s, g, i) { const l = mkObj(); l.intensity = i; return l; },
        DirectionalLight: function (c, i) { const l = mkObj(); l.intensity = i; l.shadow = { mapSize: {}, camera: {} }; return l; },
        PointLight: function (c, i, d) { const l = mkObj(); l.intensity = i; l.distance = d; return l; },
        BufferAttribute: mkAttr,
        Float32BufferAttribute: mkAttr,
        FogExp2: function (c, d) { this.color = c; this.density = d; },
        Color: function (c) { this.hex = c; this.setHex = (h) => { this.hex = h; return this; }; },
        Vector3: function (x, y, z) { return mkVec(x, y, z); },
        Quaternion: function () { return { x: 0, y: 0, z: 0, w: 1 }; },
        CanvasTexture: function (canvas) {
            return {
                canvas,
                wrapS: null,
                wrapT: null,
                repeat: { x: 1, y: 1, set(rx, ry) { this.x = rx; this.y = ry; } },
                offset: { x: 0, y: 0 },
                anisotropy: 1,
                needsUpdate: false,
                disposed: false,
                dispose() { this.disposed = true; disposedTexs += 1; }
            };
        },
        RepeatWrapping: 1000,
        SRGBColorSpace: 'srgb',
        ACESFilmicToneMapping: 4,
        DoubleSide: 2,
        BackSide: 1,
        MathUtils: { clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)) }
    };
    const THREE = new Proxy(base, {
        get(target, prop) {
            if (prop in target) return target[prop];
            if (typeof prop === 'string') {
                if (prop.endsWith('Geometry')) return mkGeo;
                if (prop.endsWith('Material')) return mkMat;
                if (/^[A-Z]/.test(prop)) return function () { return mkObj(); };
            }
            return undefined;
        }
    });
    return {
        THREE,
        stats: () => ({ disposedGeos, disposedMats, disposedTexs })
    };
}

function createMockCanvasDocument(with2DContext = true) {
    return {
        hidden: false,
        activeElement: null,
        getElementById: () => null,
        addEventListener() {},
        removeEventListener() {},
        createElement(tag) {
            if (tag === 'canvas' && with2DContext) {
                return {
                    width: 256,
                    height: 256,
                    getContext(type) {
                        if (type !== '2d') return null;
                        return {
                            fillStyle: '',
                            strokeStyle: '',
                            lineWidth: 1,
                            font: '',
                            textAlign: 'center',
                            textBaseline: 'middle',
                            clearRect() {},
                            fillRect() {},
                            beginPath() {},
                            moveTo() {},
                            lineTo() {},
                            quadraticCurveTo() {},
                            closePath() {},
                            fill() {},
                            stroke() {},
                            fillText() {},
                            save() {},
                            restore() {},
                            measureText: (t) => ({ width: String(t || '').length * 10 }),
                            createLinearGradient() { return { addColorStop() {} }; },
                            createRadialGradient() { return { addColorStop() {} }; }
                        };
                    }
                };
            }
            return { style: {}, setAttribute() {}, addEventListener() {}, removeEventListener() {} };
        }
    };
}

function createMockOverlayEl() {
    const mkClassList = () => ({ add() {}, remove() {}, toggle() {}, contains: () => false });
    const modalSlot = {
        hidden: true,
        innerHTML: '',
        textContent: '',
        classList: mkClassList(),
        style: {},
        querySelector: () => null,
        querySelectorAll: () => []
    };
    const overlayEl = {
        hidden: false,
        innerHTML: '',
        textContent: '',
        classList: mkClassList(),
        style: {},
        querySelector: (sel) => (String(sel || '').includes('data-kdb-modal-slot') ? modalSlot : null),
        querySelectorAll: () => [],
        addEventListener() {},
        removeEventListener() {},
        remove() {}
    };
    return { overlayEl, modalSlot };
}

function stripEsm(src) {
    return src
        .replace(/^\s*import\s+[\s\S]*?;\s*$/gm, '')
        .replace(/^\s*export\s+default\s+[\s\S]*?;\s*$/gm, '')
        .replace(/^\s*export\s+\{[\s\S]*?\};\s*$/gm, '')
        .replace(/\bexport\s+(?=(?:async\s+)?function|const|let|var|class)/g, '');
}

function loadV214Modules(threeMock, { with2DContext = true } = {}) {
    const pbrSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public/js/koinonia-visual-pbr.js'), 'utf8').replace(/\r\n/g, '\n'));
    const dbSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public/js/koinonia-dawnbreak-3d.js'), 'utf8').replace(/\r\n/g, '\n'));

    const winObj = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 2,
        addEventListener() {},
        removeEventListener() {},
        location: { protocol: 'about:' }
    };

    const sandbox = {
        console, Math, Date, Intl, Number, String, Boolean, Array, Object, Set, Map, Float32Array, Uint16Array, parseInt, parseFloat, isFinite,
        performance: { now: () => Date.now() },
        setTimeout, clearTimeout, requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
        DEFAULT_THREE: threeMock.THREE,
        THREE: threeMock.THREE,
        buildScenicHorizonBackdrop: () => ({ update() {}, dispose() {} }),
        sampleOceanWaveHeight: (x, z, t) => Math.sin(t * 2 + x * 0.2) * 0.15,
        createMainMapCameraRig: () => ({
            isMainMapCameraRig: true,
            applyViewport() {},
            update() {},
            getCameraRelativeMove: (x, z, o) => { const r = o || {}; r.x = x; r.z = z; return r; },
            dispose() {}
        }),
        createActivePlayerAvatar: () => ({
            avatarConfig: { robeColor: 'ocean-teal' },
            displayName: 'Friend',
            group: threeMock.THREE.Group(),
            setPose() {},
            dispose() {}
        }),
        applyMainMapLightingAndAtmosphere: () => ({ dispose() {} }),
        buildMainMapScenicBase: () => ({ update() {}, dispose() {} }),
        stepAvatarHeading: (h) => h,
        getManilaTimeOfDayPalette: () => ({ key: 'day', skyTop: 0x1E2952, fogDensity: 0.008 }),
        createLiveRoomSync: () => ({
            start() {}, setPeers() {}, setBeacons() {}, applyLayeredBeacon() {},
            reportGoalCompleted() {}, syncPeerMeshes() {}, updateBeacons() {},
            drawPeersOnMiniMap: () => 0, dispose() {}
        }),
        triggerControlFeedback: () => {},
        updateJoystickVisuals: () => {},
        window: winObj,
        document: createMockCanvasDocument(with2DContext)
    };
    sandbox.globalThis = sandbox;

    vm.createContext(sandbox);
    vm.runInContext(pbrSrc, sandbox, { filename: 'koinonia-visual-pbr.js' });
    vm.runInContext(dbSrc, sandbox, { filename: 'koinonia-dawnbreak-3d.js' });

    return {
        KoinoniaVisualPBR: sandbox.window.KoinoniaVisualPBR,
        KoinoniaDawnbreak3D: sandbox.window.KoinoniaDawnbreak3D,
        DawnbreakMissionEngine: sandbox.window.KoinoniaDawnbreak3D.DawnbreakMissionEngine
    };
}

test('v214 — P0 Idle Auto-Trigger Fix (All 30 Days), Dawnbreak Week 3 (Days 15–21) & PBR Parity', async (t) => {
    await t.test('1. Idle-Stand Anti-Auto-Trigger Proof (Node VM — ALL 30 DAYS) + Pause Guard, 3D Elevation & Re-Entry Lock', () => {
        const mock = createRichMockThree();
        const { DawnbreakMissionEngine } = loadV214Modules(mock, { with2DContext: true });

        // 1a. ALL 30 DAYS: stand completely still (input = 0,0) for 5.0s (167 frames of 0.03s)
        for (let day = 1; day <= 30; day += 1) {
            const dayDef = catalog.getSeasonDay(day);
            const engine = new DawnbreakMissionEngine({ THREE: mock.THREE, dayDef });
            engine.initScene({ width: 390, height: 844 });
            const { overlayEl, modalSlot } = createMockOverlayEl();
            engine.overlayEl = overlayEl;
            engine._handleMissionComplete = () => { throw new Error(`Day ${day} should NEVER auto-complete while idle!`); };

            const initX = engine.playerPos.x;
            const initZ = engine.playerPos.z;
            engine.input.moveX = 0;
            engine.input.moveZ = 0;

            for (let frame = 0; frame < 167; frame += 1) {
                engine.step(0.03);
            }

            const completedTargets = engine.layout.targets.filter((tg) => tg.completed).length;
            assert.equal(completedTargets, 0, `Day ${day} (${engine.dayVariant}) completed ${completedTargets} target(s) while idle!`);
            assert.equal(engine.pausedByPrompt, false, `Day ${day} (${engine.dayVariant}) opened a step prompt while idle!`);
            assert.equal(engine.completed, false, `Day ${day} (${engine.dayVariant}) auto-completed while idle!`);
            assert.equal(modalSlot.hidden, true, `Day ${day} modal slot must remain hidden while idle`);
            assert.ok(
                Math.hypot(engine.playerPos.x - initX, engine.playerPos.z - initZ) < 0.05,
                `Day ${day} idle player must not drift from spawn (drifted ${Math.hypot(engine.playerPos.x - initX, engine.playerPos.z - initZ).toFixed(2)}m)`
            );
            engine.dispose();
        }

        // 1b. Day 8 3D elevation check, strict pause guard, single-target-per-step, and re-entry modal lock
        const day8 = new DawnbreakMissionEngine({ THREE: mock.THREE, dayDef: catalog.getSeasonDay(8) });
        day8.initScene({ width: 390, height: 844 });
        const { overlayEl: d8Overlay, modalSlot: d8Modal } = createMockOverlayEl();
        day8.overlayEl = d8Overlay;
        day8._handleMissionComplete = () => {};

        // Standing directly underneath High Quarry Summit Beacon (y=4.8) at lower elevation (y=0.65) MUST NOT trigger!
        const summitTgt = day8.layout.targets[2];
        day8.playerPos.x = summitTgt.x;
        day8.playerPos.y = 0.65;
        day8.playerPos.z = summitTgt.z;
        day8._checkObjectives();
        assert.equal(summitTgt.completed, false, 'Day 8 target at y=4.8 must NOT trigger from player at y=0.65 (3D elevation check)');
        assert.equal(day8.pausedByPrompt, false);

        // Moving to actual 3D elevation triggers target, opens step prompt, and locks pause state
        day8.playerPos.y = summitTgt.y;
        day8._checkObjectives();
        assert.equal(summitTgt.completed, true);
        assert.equal(day8.pausedByPrompt, true);
        assert.equal(d8Modal.hidden, false);
        assert.equal(summitTgt.promptShown, true);

        // Strict Pause Guard: while pausedByPrompt === true, step(0.03) with input MUST NOT move player or trigger targets
        const pausedX = day8.playerPos.x;
        const pausedY = day8.playerPos.y;
        const pausedZ = day8.playerPos.z;
        const pausedElapsed = day8.elapsedSec;
        day8.input.moveX = 1;
        day8.input.moveZ = -1;
        for (let k = 0; k < 20; k += 1) day8.step(0.03);
        assert.equal(day8.playerPos.x, pausedX, 'Paused step() must not change playerPos.x');
        assert.equal(day8.playerPos.y, pausedY, 'Paused step() must not change playerPos.y');
        assert.equal(day8.playerPos.z, pausedZ, 'Paused step() must not change playerPos.z');
        assert.equal(day8.elapsedSec, pausedElapsed, 'Paused step() must not advance elapsedSec');
        assert.equal(day8.layout.targets.filter((tg) => tg.completed).length, 1, 'Paused step() must not trigger additional targets');

        // Re-Entry Lock: dismissing prompt must NOT re-trigger the same target even while standing on it
        day8._closeStepPrompt('', '');
        assert.equal(day8.pausedByPrompt, false);
        assert.equal(d8Modal.hidden, true);
        for (let k = 0; k < 10; k += 1) day8.step(0.03);
        assert.equal(day8.pausedByPrompt, false, 'Dismissing prompt while standing still must not re-open the same prompt');
        assert.equal(day8.layout.targets.filter((tg) => tg.completed).length, 1);

        // At most 1 target triggers per step() even if two targets share coordinates
        day8.layout.targets[0].x = 5.0;
        day8.layout.targets[0].y = 2.5;
        day8.layout.targets[0].z = -2.0;
        day8.layout.targets[1].x = 5.0;
        day8.layout.targets[1].y = 2.5;
        day8.layout.targets[1].z = -2.0;
        day8.playerPos.x = 5.0;
        day8.playerPos.y = 2.5;
        day8.playerPos.z = -2.0;
        day8._checkObjectives();
        assert.equal(day8.layout.targets.filter((tg) => tg.completed).length, 2, 'At most 1 target may trigger per _checkObjectives/step call');
        assert.equal(day8.pausedByPrompt, true);
        day8.dispose();
    });

    await t.test('2. Week 3 (Days 15–21) Uniqueness, Dynamic Obstacles, 63 Unique Prompts (Days 1–21) & All-30-Days Reachability', () => {
        const mock = createRichMockThree();
        const { DawnbreakMissionEngine, KoinoniaDawnbreak3D } = loadV214Modules(mock, { with2DContext: true });

        const expectedWeek3Variants = {
            15: { variant: 'misty_ruins_battlements', region: 'mountain_ridge', mode: 'solo' },
            16: { variant: 'twin_bridge_chasm', region: 'mountain_ridge', mode: 'solo' },
            17: { variant: 'cascading_gorge_sluice', region: 'mountain_ridge', mode: 'solo' },
            18: { variant: 'coastal_bluff_tidal_atolls', region: 'mountain_ridge', mode: 'solo' },
            19: { variant: 'crystal_lagoon_ferry_rafts', region: 'coral_lagoon', mode: 'solo' },
            20: { variant: 'sunken_reef_sanctuary_arches', region: 'coral_lagoon', mode: 'solo' },
            21: { variant: 'summit_bell_sanctuary_citadel', region: 'mountain_ridge', mode: 'coop' }
        };

        // Collect all 42 questions from Days 1–14 to assert zero duplicates across all 63 questions of Days 1–21
        const allQuestionsDays1To21 = new Set();
        for (let day = 1; day <= 14; day += 1) {
            const eng = new DawnbreakMissionEngine({ THREE: mock.THREE, dayDef: catalog.getSeasonDay(day) });
            eng.initScene({ width: 390, height: 844 });
            for (let i = 0; i < eng.layout.targets.length; i += 1) {
                const pr = eng._buildThemedStepPrompt(i, eng.layout.targets[i], i + 1, eng.layout.targets.length);
                allQuestionsDays1To21.add(pr.question);
            }
            eng.dispose();
        }
        assert.equal(allQuestionsDays1To21.size, 42, 'Days 1–14 must contribute 42 unique questions');

        const seenVariants = new Set();
        const seenMechanics = new Set();
        const seenTargetSigs = new Set();
        const week3Questions = new Set();

        for (let day = 15; day <= 21; day += 1) {
            const dayDef = catalog.getSeasonDay(day);
            const exp = expectedWeek3Variants[day];
            assert.ok(dayDef && dayDef.zoneName, `Catalog Day ${day} must define zoneName`);
            assert.equal(dayDef.region, exp.region, `Day ${day} must preserve catalog region ${exp.region}`);
            assert.equal(dayDef.mode, exp.mode, `Day ${day} must preserve catalog mode ${exp.mode}`);

            const engine = new DawnbreakMissionEngine({ THREE: mock.THREE, dayDef });
            engine.initScene({ width: 390, height: 844 });

            assert.equal(engine.dayVariant, exp.variant, `Day ${day} must map to expected Week 3 dayVariant`);
            assert.equal(seenVariants.has(engine.dayVariant), false);
            seenVariants.add(engine.dayVariant);

            assert.ok(engine.mechanicKey && !seenMechanics.has(engine.mechanicKey), `Day ${day} mechanicKey must be unique`);
            seenMechanics.add(engine.mechanicKey);

            const sig = engine.layout.targets.map((tg) => `${tg.x.toFixed(1)},${tg.z.toFixed(1)}`).join('|');
            assert.equal(seenTargetSigs.has(sig), false, `Day ${day} target layout must be distinct`);
            seenTargetSigs.add(sig);

            // 3 unique reflection questions per day & zero duplicates across Days 1–21
            for (let i = 0; i < engine.layout.targets.length; i += 1) {
                const prompt = engine._buildThemedStepPrompt(i, engine.layout.targets[i], i + 1, engine.layout.targets.length);
                assert.ok(prompt && prompt.question && prompt.choices.length >= 3);
                assert.equal(week3Questions.has(prompt.question), false, `Day ${day} step ${i + 1} question must be unique in Week 3`);
                assert.equal(allQuestionsDays1To21.has(prompt.question), false, `Day ${day} step ${i + 1} must not duplicate Days 1–14`);
                week3Questions.add(prompt.question);
                allQuestionsDays1To21.add(prompt.question);
            }

            // Day-specific obstacle assertions & initial states
            let initVal = null;
            if (day === 15) {
                const lifts = engine.dynamicPlatforms.filter((p) => p.type === 'stone_lift');
                assert.equal(lifts.length, 2, 'Day 15 must include 2 rising stone lifts');
                assert.ok(engine.windGustZones.length >= 2, 'Day 15 must include 2 timed windbreak gust corridors');
                assert.ok(engine.islandDogsHandle && engine.islandDogsHandle.count >= 2, 'Day 15 must include friendly highland dogs');
                initVal = lifts[0].y;
            } else if (day === 16) {
                assert.ok(engine.bouncePads.length >= 2, 'Day 16 must include 2 springy updraft bounce pads');
                const planks = engine.dynamicPlatforms.filter((p) => p.type === 'crumbling_ledge');
                assert.ok(planks.length >= 4, 'Day 16 must include >= 4 crumbling timber planks');
                planks[0].state = 'shaking';
            } else if (day === 17) {
                assert.ok(engine.waterfallSetPiece, 'Day 17 must mount buildAnimatedWaterfallSetPiece');
                const gate = engine.dynamicPlatforms.find((p) => p.type === 'sliding_gate');
                assert.ok(gate && engine.sluiceGateSwitch, 'Day 17 must include timed sliding rock gate + switch');
                initVal = gate.x;
            } else if (day === 18) {
                const tidals = engine.dynamicPlatforms.filter((p) => p.type === 'tidal_stone');
                assert.ok(tidals.length >= 4, 'Day 18 must include >= 4 rising/sinking tidal stepping stones');
                initVal = tidals[0].y;
            } else if (day === 19) {
                assert.ok(engine.coralInstancedMesh && engine.fishMeshes.length > 0, 'Day 19 coral_lagoon must preserve coral & fish');
                const rafts = engine.dynamicPlatforms.filter((p) => p.type === 'moving_barge');
                assert.ok(rafts.length >= 3, 'Day 19 must include >= 3 gliding moving timber ferry rafts');
                const buoys = engine.scene.children.filter((c) => c && c.userData && c.userData.architecturalType === 'pearl_lantern_buoy');
                assert.ok(buoys.length >= 4, 'Day 19 must place glowing pearl-lantern buoys');
                initVal = rafts[0].x;
            } else if (day === 20) {
                assert.ok(engine.coralInstancedMesh && engine.fishMeshes.length > 0, 'Day 20 coral_lagoon must preserve coral & fish');
                const arches = engine.scene.children.filter((c) => c && c.userData && c.userData.architecturalType === 'coral_stone_arch');
                assert.ok(arches.length >= 3, 'Day 20 must include >= 3 sculpted PBR coral-stone archways');
                assert.ok(engine.bouncePads.length >= 2, 'Day 20 must include >= 2 bounce-coral pads');
                const ledges = engine.dynamicPlatforms.filter((p) => p.type === 'crumbling_ledge');
                assert.ok(ledges.length >= 3, 'Day 20 must include >= 3 crumbling tide-bridge ledges');
                ledges[0].state = 'shaking';
            } else if (day === 21) {
                assert.equal(engine.layout.isCoop, true, 'Day 21 must remain Co-Op Op 3');
                assert.ok(engine.bellSanctuaryHandle && engine.bellSanctuaryHandle.bellPivot && engine.bellSanctuaryHandle.beaconHalo, 'Day 21 must mount Bell-Sanctuary Citadel PBR landmark');
                assert.equal(engine.layout.targets.filter((tg) => tg.coopPlate).length, 2, 'Day 21 must include dual-switch Co-Op beacons');
                const ferry = engine.dynamicPlatforms.find((p) => p.type === 'moving_barge');
                assert.ok(ferry, 'Day 21 must include moving ferry bridge');
                assert.ok(engine.torchClusterHandle && engine.torchClusterHandle.braziers.length >= 6, 'Day 21 must include warm torchlight braziers');
                initVal = engine.bellSanctuaryHandle.beaconHalo.rotation.z;
            }

            // Simulate 2.1s (70 ticks of 0.03s) cleanly
            let gustActive = false;
            for (let tick = 0; tick < 70; tick += 1) {
                engine.step(0.03);
                assert.ok(Number.isFinite(engine.playerPos.x) && Number.isFinite(engine.playerPos.y) && Number.isFinite(engine.playerPos.z));
                if (day === 15 && engine.windGustZones.some((g) => g.active)) gustActive = true;
            }

            if (day === 15) {
                const lift = engine.dynamicPlatforms.find((p) => p.type === 'stone_lift');
                assert.notEqual(lift.y, initVal, 'Day 15 stone lift must animate');
                for (let extra = 0; extra < 70 && !gustActive; extra += 1) {
                    engine.step(0.03);
                    if (engine.windGustZones.some((g) => g.active)) gustActive = true;
                }
                assert.equal(gustActive, true, 'Day 15 windbreak gust corridor must cycle active');
            } else if (day === 16) {
                const plank = engine.dynamicPlatforms.find((p) => p.type === 'crumbling_ledge');
                assert.equal(plank.state, 'fallen', 'Day 16 triggered crumbling timber plank must drop after 1.4s');
            } else if (day === 17) {
                const gate = engine.dynamicPlatforms.find((p) => p.type === 'sliding_gate');
                assert.notEqual(gate.x, initVal, 'Day 17 sliding rock gate must animate');
            } else if (day === 18) {
                const tidal = engine.dynamicPlatforms.find((p) => p.type === 'tidal_stone');
                assert.notEqual(tidal.y, initVal, 'Day 18 tidal stepping stone must animate');
            } else if (day === 19) {
                const raft = engine.dynamicPlatforms.find((p) => p.type === 'moving_barge');
                assert.notEqual(raft.x, initVal, 'Day 19 moving ferry raft must glide');
            } else if (day === 20) {
                const ledge = engine.dynamicPlatforms.find((p) => p.type === 'crumbling_ledge');
                assert.equal(ledge.state, 'fallen', 'Day 20 crumbling tide-bridge ledge must drop after 1.4s');
            } else if (day === 21) {
                assert.notEqual(engine.bellSanctuaryHandle.beaconHalo.rotation.z, initVal, 'Day 21 Bell-Sanctuary halo must animate');
            }

            // Fall-off respawn back to starting spawn pad on every walkable Week 3 day
            const fallCoords = day === 17 ? [2.5, 4.8] : (day === 19 ? [0.0, 4.5] : [0.0, 5.2]);
            assert.equal(engine.isOnWalkableSurface(fallCoords[0], fallCoords[1]), false, `Day ${day} chasm/lagoon fall spot must be non-walkable`);
            engine.playerPos.x = fallCoords[0];
            engine.playerPos.z = fallCoords[1];
            engine.playerPos.y = 0.2;
            engine.playerVelY = -1.0;
            let fell = false;
            for (let f = 0; f < 30; f += 1) {
                engine.step(0.03);
                if (engine.splashTimer > 0) { fell = true; break; }
            }
            assert.equal(fell, true, `Day ${day} fall must trigger respawn timer`);
            for (let r = 0; r < 25; r += 1) engine.step(0.03);
            assert.equal(engine.splashTimer, 0);
            assert.ok(Math.abs(engine.playerPos.x - engine.respawnPos.x) < 0.02, `Day ${day} must respawn at respawnPos.x`);
            assert.ok(Math.abs(engine.playerPos.y - engine.respawnPos.y) < 0.02, `Day ${day} must respawn at respawnPos.y`);
            assert.ok(Math.abs(engine.playerPos.z - engine.respawnPos.z) < 0.02, `Day ${day} must respawn at respawnPos.z`);

            // Clean .dispose()
            const before = mock.stats();
            engine.dispose();
            const after = mock.stats();
            assert.equal(engine.disposed, true);
            assert.equal(engine.pbrTextureSet, null);
            assert.equal(engine.bellSanctuaryHandle, null);
            assert.ok(after.disposedTexs > before.disposedTexs, `Day ${day} dispose() must free CanvasTextures`);
            assert.ok(after.disposedGeos > before.disposedGeos, `Day ${day} dispose() must free geometries`);
            assert.ok(after.disposedMats > before.disposedMats, `Day ${day} dispose() must free materials`);
        }

        assert.equal(seenVariants.size, 7);
        assert.equal(seenMechanics.size, 7);
        assert.equal(seenTargetSigs.size, 7);
        assert.equal(week3Questions.size, 21, 'Week 3 (Days 15–21) must have 21 unique reflection questions');
        assert.equal(allQuestionsDays1To21.size, 63, 'Days 1–21 must have 63 unique reflection questions with zero duplicates');
        assert.ok(KoinoniaDawnbreak3D.WEEK3_DAY_VARIANTS && Object.keys(KoinoniaDawnbreak3D.WEEK3_DAY_VARIANTS).length === 7);
        assert.ok(KoinoniaDawnbreak3D.WEEK3_STEP_PROMPT_BANKS && Object.keys(KoinoniaDawnbreak3D.WEEK3_STEP_PROMPT_BANKS).length === 7);

        // Full 30-day reachability + >= 5.0m 3D spawn-to-target distance + zero spawn overlap with wind/moving platforms
        for (let day = 1; day <= 30; day += 1) {
            const eng = new DawnbreakMissionEngine({ THREE: mock.THREE, dayDef: catalog.getSeasonDay(day) });
            eng.initScene({ width: 960, height: 540 });
            const sp = eng.layout.spawn;
            const spY = Number.isFinite(Number(sp.y)) ? Number(sp.y) : 0.65;

            for (let i = 0; i < eng.layout.targets.length; i += 1) {
                const tg = eng.layout.targets[i];
                const ty = Number.isFinite(Number(tg.y)) ? Number(tg.y) : 0.65;
                const d3 = Math.hypot(tg.x - sp.x, ty - spY, tg.z - sp.z);
                assert.ok(d3 >= 5.0, `Day ${day} (${eng.dayVariant}) target[${i}] 3D spawn distance ${d3.toFixed(2)}m < 5.0m`);
                const clr = eng._minClearanceToColliders(tg.x, tg.z, ty);
                assert.ok(clr >= 0.85, `Day ${day} (${eng.dayVariant}) target[${i}] collider clearance ${clr.toFixed(2)}m < 0.85m`);
                if (!eng.isBoatMode) {
                    assert.equal(eng._isStaticWalkablePoint(tg.x, tg.z, 0.0), true, `Day ${day} target[${i}] must sit on walkable ground`);
                }
            }
            for (const gz of eng.windGustZones) {
                const insideWind = sp.x >= gz.minX && sp.x <= gz.maxX && sp.z >= gz.minZ && sp.z <= gz.maxZ && spY >= gz.minY;
                assert.equal(insideWind, false, `Day ${day} spawn must not sit inside a wind gust zone`);
            }
            for (const dp of eng.dynamicPlatforms) {
                const onMoving = sp.x >= dp.baseX - dp.w * 0.5 && sp.x <= dp.baseX + dp.w * 0.5 && sp.z >= dp.baseZ - dp.d * 0.5 && sp.z <= dp.baseZ + dp.d * 0.5;
                assert.equal(onMoving, false, `Day ${day} spawn must not sit on moving platform ${dp.id}`);
            }
            eng.dispose();
        }
    });

    await t.test('3. Week 3 PBR Landmark (Standard/Eco/Headless), v214 SW/ESM Parity & Exact 30 koinonia_* SQLite Tables', async () => {
        // 3a. WEEK3_PBR_VERSION = 214 preserving 211/212/213 + Bell-Sanctuary Citadel in standard, eco & headless modes
        const mockStd = createRichMockThree();
        const { KoinoniaVisualPBR: pbrStd } = loadV214Modules(mockStd, { with2DContext: true });
        assert.equal(pbrStd.VISUAL_PBR_VERSION, 211);
        assert.equal(pbrStd.LIVING_WORLD_VERSION, 212);
        assert.equal(pbrStd.WEEK2_PBR_VERSION, 213);
        assert.equal(pbrStd.WEEK3_PBR_VERSION, 214);

        const texStd = pbrStd.createProceduralPBRTextureSet(mockStd.THREE, { graphicsMode: 'standard', seed: 214001 });
        const sanctStd = pbrStd.buildLagoonBellSanctuaryLandmark(mockStd.THREE, texStd, { graphicsMode: 'standard', x: 0, y: 4.6, z: -18 });
        const sanctEco = pbrStd.buildLagoonBellSanctuaryLandmark(mockStd.THREE, texStd, { graphicsMode: 'eco', x: 0, y: 4.6, z: -18 });
        assert.equal(sanctStd.version, 214);
        assert.equal(sanctStd.graphicsMode, 'standard');
        assert.equal(sanctEco.graphicsMode, 'eco');
        assert.equal(sanctStd.group.userData.architecturalType, 'lagoon_bell_sanctuary');
        assert.ok(sanctStd.group.children.length > sanctEco.group.children.length, 'Standard Bell-Sanctuary must render richer colonnade detail than Eco');
        sanctStd.update(1.25);
        assert.notEqual(sanctStd.bellPivot.rotation.z, 0, 'Bell-Sanctuary bell must sway on update()');
        assert.notEqual(sanctStd.beaconHalo.rotation.z, 0, 'Bell-Sanctuary halo must rotate on update()');
        const beforeDispose = mockStd.stats();
        sanctStd.dispose();
        sanctEco.dispose();
        texStd.dispose();
        const afterDispose = mockStd.stats();
        assert.ok(afterDispose.disposedMats > beforeDispose.disposedMats);
        assert.ok(afterDispose.disposedGeos > beforeDispose.disposedGeos);

        // Headless fallback (no 2D canvas, null pbrSet)
        const mockHeadless = createRichMockThree();
        const { KoinoniaVisualPBR: pbrHeadless } = loadV214Modules(mockHeadless, { with2DContext: false });
        const sanctHeadless = pbrHeadless.buildLagoonBellSanctuaryLandmark(mockHeadless.THREE, null, { graphicsMode: 'standard' });
        assert.ok(sanctHeadless && sanctHeadless.group && sanctHeadless.bellPivot);
        sanctHeadless.update(0.8);
        sanctHeadless.dispose();

        // 3b. SW fog-portal-v225 precache parity, FAQ_ASSET_VERSION = '214', zero stale ?v=213 imports
        const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
        assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v225';"));
        assert.ok(sw.includes("'/js/koinonia-visual-pbr.js?v=225'"));
        assert.ok(sw.includes("'/js/koinonia-dawnbreak-3d.js?v=225'"));
        assert.ok(sw.includes('staleWhileRevalidateStatic'));
        assert.equal(FAQ_ASSET_VERSION, '225');

        const jsDir = path.join(ROOT, 'public', 'js');
        const esmFiles = [
            'ember-haven-3d.js',
            ...fs.readdirSync(jsDir).filter((f) => f.startsWith('koinonia-') && f.endsWith('.js'))
        ];
        for (const f of esmFiles) {
            const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
            assert.equal(src.includes('?v=213'), false, `${f} must not contain stale ?v=213 import`);
        }

        // 3c. Exact 30 koinonia_* SQLite tables
        const db = new sqlite3.Database(':memory:');
        await dbRun(db, 'PRAGMA foreign_keys = ON');
        await dbRun(db, 'CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)');
        await dbRun(db, 'CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)');
        await dbRun(db, 'CREATE TABLE attendance (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER, event_id INTEGER)');
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        const tables = await dbAll(db, "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%'");
        await new Promise((r) => db.close(r));
        assert.equal(tables.length, 31, `Expected exactly 31 koinonia_* tables, found ${tables.length}`);
    });
});
