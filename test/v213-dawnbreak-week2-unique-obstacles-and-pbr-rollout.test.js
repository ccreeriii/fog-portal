'use strict';

/**
 * FOG Portal v213 — Dawnbreak Week 2 (Days 8–14) Unique Daily Obstacles,
 * 21 Unique Week 2 Reflection Prompts & Main Island Crisp Surface PBR Rollout
 * test/v213-dawnbreak-week2-unique-obstacles-and-pbr-rollout.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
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
            rotation: { x: 0, y: 0, z: 0, set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; return this; }, copy(r) { this.x = r.x; this.y = r.y; this.z = r.z; return this; } },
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

function stripEsm(src) {
    return src
        .replace(/^\s*import\s+[\s\S]*?;\s*$/gm, '')
        .replace(/^\s*export\s+default\s+[\s\S]*?;\s*$/gm, '')
        .replace(/^\s*export\s+\{[\s\S]*?\};\s*$/gm, '')
        .replace(/\bexport\s+(?=(?:async\s+)?function|const|let|var|class)/g, '');
}

function loadV213Modules(threeMock, { with2DContext = true } = {}) {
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

test('v213 — Dawnbreak Week 2 Unique Obstacles, 21 Prompts, Reachability & Main Island Crisp Surface PBR', async (t) => {
    await t.test('1. Week 2 Uniqueness & Dynamic Obstacles (Node VM): Days 8–14 variants, 42 unique prompts across Days 1–14, physics, falls & dispose', () => {
        const mock = createRichMockThree();
        const { DawnbreakMissionEngine, KoinoniaDawnbreak3D } = loadV213Modules(mock, { with2DContext: true });

        const expectedWeek2Variants = {
            8: 'foothill_quarry_switchbacks',
            9: 'gale_force_ridge_bridge',
            10: 'alpine_waterfall_ravine',
            11: 'driftwood_channel_slalom',
            12: 'tidal_sea_arch_passage',
            13: 'storm_lantern_supply_run',
            14: 'fogbound_lighthouse_rescue'
        };

        // Collect all 21 Week 1 questions first to assert zero duplicates across all 42 questions of Days 1–14
        const allQuestionsDays1To14 = new Set();
        for (let day = 1; day <= 7; day += 1) {
            const eng = new DawnbreakMissionEngine({ THREE: mock.THREE, dayDef: catalog.getSeasonDay(day) });
            eng.initScene({ width: 390, height: 844 });
            for (let i = 0; i < eng.layout.targets.length; i += 1) {
                const pr = eng._buildThemedStepPrompt(i, eng.layout.targets[i], i + 1, eng.layout.targets.length);
                allQuestionsDays1To14.add(pr.question);
            }
            eng.dispose();
        }
        assert.equal(allQuestionsDays1To14.size, 21, 'Week 1 (Days 1–7) must contribute 21 unique questions');

        const seenVariants = new Set();
        const seenMechanics = new Set();
        const seenTargetSigs = new Set();
        const week2Questions = new Set();

        for (let day = 8; day <= 14; day += 1) {
            const dayDef = catalog.getSeasonDay(day);
            assert.ok(dayDef && dayDef.zoneName, `Catalog Day ${day} must define zoneName`);
            const engine = new DawnbreakMissionEngine({ THREE: mock.THREE, dayDef });
            engine.initScene({ width: 390, height: 844 });

            assert.equal(engine.dayVariant, expectedWeek2Variants[day], `Day ${day} must map to expected Week 2 dayVariant`);
            assert.equal(seenVariants.has(engine.dayVariant), false);
            seenVariants.add(engine.dayVariant);

            assert.ok(engine.mechanicKey && !seenMechanics.has(engine.mechanicKey), `Day ${day} mechanicKey must be unique`);
            seenMechanics.add(engine.mechanicKey);

            const sig = engine.layout.targets.map((tg) => `${tg.x.toFixed(1)},${tg.z.toFixed(1)}`).join('|');
            assert.equal(seenTargetSigs.has(sig), false, `Day ${day} target layout must be distinct`);
            seenTargetSigs.add(sig);

            // Check 3 unique reflection questions per day & zero duplicates across Days 1–14
            for (let i = 0; i < engine.layout.targets.length; i += 1) {
                const prompt = engine._buildThemedStepPrompt(i, engine.layout.targets[i], i + 1, engine.layout.targets.length);
                assert.ok(prompt && prompt.question && prompt.choices.length >= 3);
                assert.equal(week2Questions.has(prompt.question), false, `Day ${day} step ${i + 1} question must be unique in Week 2`);
                assert.equal(allQuestionsDays1To14.has(prompt.question), false, `Day ${day} step ${i + 1} question must not duplicate Days 1–7`);
                week2Questions.add(prompt.question);
                allQuestionsDays1To14.add(prompt.question);
            }

            // Verify day-specific obstacles and initial animation states
            let initVal = null;
            if (day === 8) {
                assert.equal(engine.isBoatMode, false);
                const lift = engine.dynamicPlatforms.find((p) => p.type === 'quarry_lift');
                assert.ok(lift, 'Day 8 must include rising quarry_lift platform');
                assert.ok(engine.waterfallMesh, 'Day 8 mountain_ridge must include quarry spring waterfall');
                assert.ok(engine.islandDogsHandle && engine.islandDogsHandle.count >= 2, 'Day 8 walkable ridge must include friendly highland dogs');
                initVal = lift.y;
            } else if (day === 9) {
                assert.equal(engine.isBoatMode, false);
                assert.ok(engine.windGustZones.length >= 2, 'Day 9 must have 2 periodic crosswind gust corridors');
                assert.ok(engine.torchClusterHandle && engine.torchClusterHandle.braziers.length >= 6, 'Day 9 must have warm shelter braziers');
            } else if (day === 10) {
                assert.equal(engine.isBoatMode, false);
                assert.ok(engine.waterfallSetPiece, 'Day 10 must mount buildAnimatedWaterfallSetPiece');
                assert.ok(engine.bouncePads.length >= 2, 'Day 10 must have springy geyser bounce pads');
                const ledges = engine.dynamicPlatforms.filter((p) => p.type === 'crumbling_ledge');
                assert.ok(ledges.length >= 3, 'Day 10 must have >= 3 crumbling rock ledges');
                ledges[0].state = 'shaking';
            } else if (day === 11) {
                assert.equal(engine.isBoatMode, true);
                const drifts = engine.dynamicPlatforms.filter((p) => p.type === 'drifting_timber');
                assert.ok(drifts.length >= 3, 'Day 11 must have drifting timber hazards');
                assert.ok(engine.windBoostRings.length >= 3, 'Day 11 must have 3 golden tailwind boost rings');
                initVal = drifts[0].x;
            } else if (day === 12) {
                assert.equal(engine.isBoatMode, true);
                const arches = engine.scene.children.filter((c) => c && c.userData && c.userData.architecturalType === 'tidal_sea_arch');
                assert.ok(arches.length >= 3, 'Day 12 must include 3 sculpted PBR stone sea arches');
                assert.ok(engine.windBoostRings.length >= 3, 'Day 12 must include wind-boost rings along the arch turns');
            } else if (day === 13) {
                assert.equal(engine.isBoatMode, true);
                const barges = engine.solidColliders.filter((c) => c.label.startsWith('supply_barge_'));
                assert.equal(barges.length, 3, 'Day 13 must place 3 anchored floating timber supply barges');
                assert.ok(engine.windBoostRings.length >= 3, 'Day 13 must include tailwind boost gates');
            } else if (day === 14) {
                assert.equal(engine.isBoatMode, true);
                assert.equal(engine.layout.isCoop, true);
                assert.ok(engine.lighthouseHandle && engine.lighthouseHandle.beamPivot, 'Day 14 must build PBR Coastal Lighthouse with rotating beacon beam');
                assert.ok(engine.windBoostRings.length >= 3, 'Day 14 must include tailwind boost gates');
                assert.equal(engine.layout.targets.filter((tg) => tg.coopPlate).length, 2, 'Day 14 must include dual-switch Co-Op channel beacons');
                initVal = engine.lighthouseHandle.beamPivot.rotation.y;
            }

            // Simulate 2.1s (70 ticks of 0.03s) cleanly with zero NaN or crash
            let gustActive = false;
            for (let tick = 0; tick < 70; tick += 1) {
                engine.step(0.03);
                assert.ok(
                    Number.isFinite(engine.playerPos.x) && Number.isFinite(engine.playerPos.y) && Number.isFinite(engine.playerPos.z),
                    `Day ${day} playerPos must remain finite`
                );
                if (day === 9 && engine.windGustZones.some((g) => g.active)) gustActive = true;
            }

            if (day === 8) {
                const lift = engine.dynamicPlatforms.find((p) => p.type === 'quarry_lift');
                assert.notEqual(lift.y, initVal, 'Day 8 quarry lift must animate height');
            } else if (day === 9) {
                for (let extra = 0; extra < 70 && !gustActive; extra += 1) {
                    engine.step(0.03);
                    if (engine.windGustZones.some((g) => g.active)) gustActive = true;
                }
                assert.equal(gustActive, true, 'Day 9 crosswind gust corridor must cycle active');
            } else if (day === 10) {
                const ledge = engine.dynamicPlatforms.find((p) => p.type === 'crumbling_ledge');
                assert.equal(ledge.state, 'fallen', 'Day 10 triggered crumbling ledge must drop after 1.4s');
            } else if (day === 11) {
                const drift = engine.dynamicPlatforms.find((p) => p.type === 'drifting_timber');
                assert.notEqual(drift.x, initVal, 'Day 11 drifting timber hazard must animate position');
            } else if (day === 14) {
                assert.notEqual(engine.lighthouseHandle.beamPivot.rotation.y, initVal, 'Day 14 Coastal Lighthouse beacon beam must rotate');
            }

            // Days 8–10 fall-off respawn check: stepping off ridge/catwalk/ledge respawns strictly at respawnPos!
            if (day >= 8 && day <= 10) {
                const fallCoords = day === 8 ? [0.0, -7.0] : (day === 9 ? [0.0, 4.5] : [0.0, 4.5]);
                assert.equal(engine.isOnWalkableSurface(fallCoords[0], fallCoords[1]), false, `Day ${day} test gorge spot must be non-walkable`);
                engine.playerPos.x = fallCoords[0];
                engine.playerPos.z = fallCoords[1];
                engine.playerPos.y = 0.4;
                engine.playerVelY = -1.0;
                let fell = false;
                for (let f = 0; f < 30; f += 1) {
                    engine.step(0.03);
                    if (engine.splashTimer > 0) { fell = true; break; }
                }
                assert.equal(fell, true, `Day ${day} falling off ridge must trigger respawn timer`);
                for (let r = 0; r < 25; r += 1) engine.step(0.03);
                assert.equal(engine.splashTimer, 0);
                assert.ok(Math.abs(engine.playerPos.x - engine.respawnPos.x) < 0.02, `Day ${day} must respawn at respawnPos.x`);
                assert.ok(Math.abs(engine.playerPos.y - engine.respawnPos.y) < 0.02, `Day ${day} must respawn at respawnPos.y`);
                assert.ok(Math.abs(engine.playerPos.z - engine.respawnPos.z) < 0.02, `Day ${day} must respawn at respawnPos.z`);
            }

            // Clean .dispose() frees GPU resources
            const before = mock.stats();
            engine.dispose();
            const after = mock.stats();
            assert.equal(engine.disposed, true);
            assert.equal(engine.pbrTextureSet, null);
            assert.equal(engine.lighthouseHandle, null);
            assert.ok(after.disposedTexs > before.disposedTexs, `Day ${day} dispose() must free CanvasTextures`);
            assert.ok(after.disposedGeos > before.disposedGeos, `Day ${day} dispose() must free geometries`);
            assert.ok(after.disposedMats > before.disposedMats, `Day ${day} dispose() must free materials`);
        }

        assert.equal(seenVariants.size, 7);
        assert.equal(seenMechanics.size, 7);
        assert.equal(seenTargetSigs.size, 7);
        assert.equal(week2Questions.size, 21, 'Week 2 (Days 8–14) must have 21 unique reflection questions');
        assert.equal(allQuestionsDays1To14.size, 42, 'Days 1–14 must have 42 unique reflection questions with zero duplicates');
        assert.ok(KoinoniaDawnbreak3D.WEEK2_STEP_PROMPT_BANKS && Object.keys(KoinoniaDawnbreak3D.WEEK2_STEP_PROMPT_BANKS).length === 7);
    });

    await t.test('2. All-30-Days Reachability Guard (Node VM) + Day 7 v202 Sea Stack Preservation', () => {
        const mock = createRichMockThree();
        const { DawnbreakMissionEngine } = loadV213Modules(mock, { with2DContext: true });

        for (let day = 1; day <= 30; day += 1) {
            const dayDef = catalog.getSeasonDay(day);
            const engine = new DawnbreakMissionEngine({ THREE: mock.THREE, dayDef });
            engine.initScene({ width: 960, height: 540 });

            assert.ok(engine.layout.targets.length >= 3, `Day ${day} must have >= 3 targets`);

            const checkpoints = [
                { name: 'spawn', pt: engine.layout.spawn },
                { name: 'anchorPos', pt: engine.layout.anchorPos },
                { name: 'dockSupplyPos', pt: engine.layout.dockSupplyPos },
                ...engine.layout.targets.map((tg, idx) => ({ name: `target[${idx}](${tg.label})`, pt: tg }))
            ];
            for (const item of checkpoints) {
                const { x, z } = item.pt;
                const y = Number.isFinite(Number(item.pt.y)) ? Number(item.pt.y) : 0.65;
                const clearance = engine._minClearanceToColliders(x, z, y);
                assert.ok(
                    clearance >= 0.85,
                    `Day ${day} (${engine.dayVariant}) ${item.name} at (${x}, ${z}) clearance ${clearance.toFixed(2)}m < 0.85m`
                );
                if (!engine.isBoatMode) {
                    assert.equal(
                        engine._isStaticWalkablePoint(x, z, 0.0),
                        true,
                        `Day ${day} (${engine.dayVariant}) ${item.name} at (${x}, ${z}) must sit squarely on a walkableZone`
                    );
                }
            }

            // Day 7 regression guard: preserve great_harbor_bridge_channel + Sea Stack 0 at (-17.5, 6.0)
            if (day === 7) {
                assert.equal(engine.dayVariant, 'great_harbor_bridge_channel');
                assert.equal(engine.isBoatMode, true);
                assert.ok(engine.solidColliders.length >= 8, 'Day 7 must keep >= 8 solid colliders');
                engine.playerPos.x = -11.5;
                engine.playerPos.z = 6.0;
                engine.input.moveX = -1;
                engine.input.moveZ = 0;
                for (let k = 0; k < 25; k += 1) engine.step(0.03);
                assert.ok(engine.playerPos.x > -13.5, `Day 7 Sea Stack 0 must block boat (x=${engine.playerPos.x})`);
            }

            engine.dispose();
        }
    });

    await t.test('3. Main Island Crisp Surface PBR (Standard/Eco/Headless) + SW fog-portal-v215 Parity + Exact 30 koinonia_* Tables', async () => {
        const THREE = await import(pathToFileURL(path.join(ROOT, 'public/vendor/three/three.module.min.js')).href);

        // 3a. Standard vs Eco + Headless guard for createWorldSurfacePBRMaps
        const mockStd = createRichMockThree();
        const { KoinoniaVisualPBR: pbrStd } = loadV213Modules(mockStd, { with2DContext: true });
        assert.equal(pbrStd.VISUAL_PBR_VERSION, 211);
        assert.equal(pbrStd.LIVING_WORLD_VERSION, 212);
        assert.equal(pbrStd.WEEK2_PBR_VERSION, 213);

        const stdSurf = pbrStd.createWorldSurfacePBRMaps(mockStd.THREE, { graphicsMode: 'standard' });
        const ecoSurf = pbrStd.createWorldSurfacePBRMaps(mockStd.THREE, { graphicsMode: 'eco' });
        assert.equal(stdSurf.texSize, 256);
        assert.equal(ecoSurf.texSize, 128);
        assert.equal(stdSurf.proceduralCanvasActive, true);
        assert.ok(stdSurf.cobblestoneMap && stdSurf.terrainMap && stdSurf.timberMap);
        assert.ok(stdSurf.cobblestoneMap.anisotropy >= 4 && ecoSurf.terrainMap.anisotropy >= 4);
        stdSurf.dispose();
        ecoSurf.dispose();
        assert.equal(stdSurf.cobblestoneMap.disposed, true);
        assert.equal(stdSurf.terrainMap.disposed, true);
        assert.equal(stdSurf.timberMap.disposed, true);

        const mockHeadless = createRichMockThree();
        const { KoinoniaVisualPBR: pbrHeadless } = loadV213Modules(mockHeadless, { with2DContext: false });
        const headlessSurf = pbrHeadless.createWorldSurfacePBRMaps(mockHeadless.THREE, { graphicsMode: 'standard' });
        assert.equal(headlessSurf.proceduralCanvasActive, false);
        assert.equal(headlessSurf.cobblestoneMap, null);
        assert.equal(headlessSurf.terrainMap, null);
        assert.equal(headlessSurf.timberMap, null);
        headlessSurf.dispose();

        // 3b. Main Island createArchipelagoWorld wires cobblestone, terrain & timber PBR maps & disposes cleanly via disposeObjectTree
        const pbrSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public/js/koinonia-visual-pbr.js'), 'utf8').replace(/\r\n/g, '\n'));
        const wmSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public/js/koinonia-world-map.js'), 'utf8').replace(/\r\n/g, '\n'));
        const wmSandbox = {
            console, Math, Date, Intl, Number, String, Boolean, Array, Object, Set, Map,
            Float32Array, Uint16Array, Uint8Array, Uint32Array, Int32Array, ArrayBuffer,
            isFinite, parseInt, parseFloat,
            THREE,
            window: {},
            document: createMockCanvasDocument(true)
        };
        wmSandbox.globalThis = wmSandbox;
        vm.createContext(wmSandbox);
        vm.runInContext(pbrSrc, wmSandbox, { filename: 'koinonia-visual-pbr.js' });
        vm.runInContext(wmSrc, wmSandbox, { filename: 'koinonia-world-map.js' });

        const scene = new THREE.Scene();
        const islandGroup = new THREE.Group();
        scene.add(islandGroup);
        const worldCtx = wmSandbox.createArchipelagoWorld({ scene, islandGroup, hasScenicHorizon: true, ecoGraphics: false });
        const boundMaps = new Set();
        islandGroup.traverse((obj) => {
            if (obj && obj.material && obj.material.map) boundMaps.add(obj.material.map);
        });
        // Terrain + cobblestone + timber + bark + leaf = at least 5 distinct procedural CanvasTextures attached
        assert.ok(boundMaps.size >= 5, `Main Island must attach cobblestone, terrain, timber & foliage PBR maps (found ${boundMaps.size})`);
        wmSandbox.disposeObjectTree(islandGroup);
        worldCtx.dispose();

        // 3c. SW fog-portal-v215 precache parity, FAQ_ASSET_VERSION & exact 30 koinonia_* SQLite tables
        const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
        assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v215';"));
        assert.ok(sw.includes("'/js/koinonia-visual-pbr.js?v=215'"));
        assert.ok(sw.includes('staleWhileRevalidateStatic'));
        assert.equal(FAQ_ASSET_VERSION, '215');

        const db = new sqlite3.Database(':memory:');
        await dbRun(db, 'PRAGMA foreign_keys = ON');
        await dbRun(db, 'CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)');
        await dbRun(db, 'CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)');
        await dbRun(db, 'CREATE TABLE attendance (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER, event_id INTEGER)');
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        const tables = await dbAll(db, "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%'");
        await new Promise((r) => db.close(r));
        assert.equal(tables.length, 30, `Expected exactly 30 koinonia_* tables, found ${tables.length}`);
    });
});
