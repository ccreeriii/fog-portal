'use strict';

/**
 * FOG Portal v211 — Dawnbreak Week 1 Redesign, Cinematic Procedural PBR Visual Engine
 * & Permanent All-30-Days Reachability Guard
 * test/v211-dawnbreak-week1-unique-obstacles-pbr-and-reachability.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const sqlite3 = require('sqlite3');

const ROOT = path.resolve(__dirname, '..');
const catalog = require(path.join(ROOT, 'lib', 'koinonia-season-catalog'));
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
                            fillRect() {},
                            createLinearGradient() {
                                return { addColorStop() {} };
                            }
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

function loadV211Modules(threeMock, { with2DContext = true } = {}) {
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
        console, Math, Date, Intl, Number, String, Boolean, Array, Object, Set, Map, Float32Array, Uint16Array, parseInt, isFinite,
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

test('v211 — Dawnbreak Week 1 Unique Obstacles, Procedural PBR Visual Engine & All-30-Days Reachability', async (t) => {
    await t.test('1. All-30-Days Reachability Guard (Node VM): ZERO targets, spawns or crates within 0.85m of any collider + valid walkable ground', () => {
        const mock = createRichMockThree();
        const { DawnbreakMissionEngine } = loadV211Modules(mock, { with2DContext: true });

        for (let day = 1; day <= 30; day += 1) {
            const dayDef = catalog.getSeasonDay(day);
            assert.ok(dayDef, `Catalog must define Day ${day}`);
            const engine = new DawnbreakMissionEngine({ THREE: mock.THREE, dayDef });
            engine.initScene({ width: 960, height: 540 });

            assert.ok(engine.layout.targets.length >= 3, `Day ${day} must have >= 3 targets`);

            // Check spawn, dockSupplyPos, anchorPos, and every target against all solidColliders
            const checkpoints = [
                { name: 'spawn', pt: engine.layout.spawn },
                { name: 'anchorPos', pt: engine.layout.anchorPos },
                { name: 'dockSupplyPos', pt: engine.layout.dockSupplyPos },
                ...engine.layout.targets.map((tgt, idx) => ({ name: `target[${idx}](${tgt.label})`, pt: tgt }))
            ];

            for (const item of checkpoints) {
                const { x, z } = item.pt;
                const y = Number.isFinite(Number(item.pt.y)) ? Number(item.pt.y) : 0.65;
                const clearance = engine._minClearanceToColliders(x, z, y);
                assert.ok(
                    clearance >= 0.85,
                    `Day ${day} (${engine.dayVariant}) ${item.name} at (${x}, ${z}) has clearance ${clearance.toFixed(2)}m < 0.85m`
                );
                if (!engine.isBoatMode) {
                    const walkable = engine._isStaticWalkablePoint(x, z, 0.0);
                    assert.equal(
                        walkable,
                        true,
                        `Day ${day} (${engine.dayVariant}) ${item.name} at (${x}, ${z}) must lie squarely inside an active walkableZone`
                    );
                }
            }

            // Explicit Day 5 Goal 3 regression guard (must be 100% open & unobstructed!)
            if (day === 5) {
                const goal3 = engine.layout.targets[2];
                assert.ok(goal3, 'Day 5 must have Goal 3');
                assert.ok(
                    engine._minClearanceToColliders(goal3.x, goal3.z, goal3.y) >= 1.5,
                    'Day 5 Goal 3 must be completely open & unobstructed (no warehouse collider overlap)'
                );
                assert.equal(engine._isStaticWalkablePoint(goal3.x, goal3.z, 0.0), true, 'Day 5 Goal 3 must sit on walkable courtyard');
            }

            engine.dispose();
        }
    });

    await t.test('2. Week 1 Uniqueness Verification (Node VM): Days 1–7 have unique variants, targets, 21 unique step prompts, animated obstacles & clean dispose', () => {
        const mock = createRichMockThree();
        const { DawnbreakMissionEngine } = loadV211Modules(mock, { with2DContext: true });

        const seenVariants = new Set();
        const seenMechanics = new Set();
        const seenTargetSigs = new Set();
        const seenQuestions = new Set();

        for (let day = 1; day <= 7; day += 1) {
            const dayDef = catalog.getSeasonDay(day);
            const engine = new DawnbreakMissionEngine({ THREE: mock.THREE, dayDef });
            engine.initScene({ width: 390, height: 844 });

            // Unique zone variant & mechanic key
            assert.ok(engine.dayVariant, `Day ${day} must define dayVariant`);
            assert.equal(seenVariants.has(engine.dayVariant), false, `Day ${day} dayVariant "${engine.dayVariant}" must be unique`);
            seenVariants.add(engine.dayVariant);

            assert.ok(engine.mechanicKey, `Day ${day} must define mechanicKey`);
            assert.equal(seenMechanics.has(engine.mechanicKey), false, `Day ${day} mechanicKey "${engine.mechanicKey}" must be unique`);
            seenMechanics.add(engine.mechanicKey);

            // Distinct target layout coordinates
            const targetSig = engine.layout.targets.map((t) => `${t.x.toFixed(1)},${t.z.toFixed(1)}`).join('|');
            assert.equal(seenTargetSigs.has(targetSig), false, `Day ${day} target layout must be distinct from other Week 1 days`);
            seenTargetSigs.add(targetSig);

            // Distinct day-specific step-prompt questions (zero duplicates across Days 1–7)
            for (let i = 0; i < engine.layout.targets.length; i += 1) {
                const prompt = engine._buildThemedStepPrompt(i, engine.layout.targets[i], i + 1, engine.layout.targets.length);
                assert.ok(prompt && prompt.question && prompt.choices.length >= 3);
                assert.equal(seenQuestions.has(prompt.question), false, `Day ${day} Step ${i + 1} question must be unique across Week 1`);
                seenQuestions.add(prompt.question);
            }

            // Verify day-specific dynamic obstacles & animate cleanly over 2.0s of step(0.03)
            let initialDynVal = null;
            if (day === 2) {
                assert.ok(engine.dynamicPlatforms.some((p) => p.type === 'moving_barge'), 'Day 2 must have moving timber barges');
                assert.ok(engine.waterfallSetPiece, 'Day 2 must feature animated waterfall & rapids set-piece');
                assert.ok(engine.sluiceGateSwitch, 'Day 2 must include sluice-gate switch');
                initialDynVal = engine.dynamicPlatforms[0].x;
            } else if (day === 3) {
                assert.ok(engine.dynamicPlatforms.some((p) => p.type === 'crane_lift'), 'Day 3 must have rising crane-lift platform');
                initialDynVal = engine.dynamicPlatforms[0].y;
            } else if (day === 4) {
                assert.ok(engine.windGustZones.length >= 2, 'Day 4 must have timed crosswind gust corridors');
                assert.ok(engine.torchClusterHandle && engine.torchClusterHandle.braziers.length >= 4, 'Day 4 must have flickering torch braziers');
            } else if (day === 5) {
                assert.ok(engine.dynamicPlatforms.filter((p) => p.type === 'tidal_stone').length >= 6, 'Day 5 must have rising/sinking tidal stepping stones');
                initialDynVal = engine.dynamicPlatforms[0].y;
            } else if (day === 6) {
                assert.ok(engine.bouncePads.length >= 2, 'Day 6 must have springy bounce pads');
                assert.ok(engine.dynamicPlatforms.filter((p) => p.type === 'crumbling_ledge').length >= 3, 'Day 6 must have temporary crumbling ledges');
                // Trigger crumbling ledge state transition
                engine.dynamicPlatforms[0].state = 'shaking';
            } else if (day === 7) {
                assert.equal(engine.isBoatMode, true, 'Day 7 must remain Co-Op sailboat mode');
                assert.ok(engine.windBoostRings.length >= 3, 'Day 7 must feature wind-boost rings');
            }

            // Simulate 2.1s (70 ticks of 0.03s) with zero NaN or crash
            let gustWasActive = false;
            for (let stepIdx = 0; stepIdx < 70; stepIdx += 1) {
                engine.step(0.03);
                assert.ok(Number.isFinite(engine.playerPos.x) && Number.isFinite(engine.playerPos.y) && Number.isFinite(engine.playerPos.z), `Day ${day} playerPos must stay finite`);
                if (day === 4 && engine.windGustZones.some((g) => g.active || g.intensity > 0)) {
                    gustWasActive = true;
                }
            }

            if (day === 2) {
                assert.notEqual(engine.dynamicPlatforms[0].x, initialDynVal, 'Day 2 moving barge must animate position');
            } else if (day === 3) {
                assert.notEqual(engine.dynamicPlatforms[0].y, initialDynVal, 'Day 3 crane lift must animate height');
            } else if (day === 4) {
                // Advance an additional 2.5s so at least one wind gust activates
                for (let s = 0; s < 85; s += 1) {
                    engine.step(0.03);
                    if (engine.windGustZones.some((g) => g.active)) gustWasActive = true;
                }
                assert.equal(gustWasActive, true, 'Day 4 crosswind gust corridor must cycle active');
            } else if (day === 5) {
                const movedOrSubmerged = engine.dynamicPlatforms.some((p) => p.y !== initialDynVal || !p.active);
                assert.equal(movedOrSubmerged, true, 'Day 5 tidal stepping stones must rise & dip with tide');
            } else if (day === 6) {
                assert.equal(engine.dynamicPlatforms[0].state, 'fallen', 'Day 6 triggered crumbling ledge must drop after 1.4s');
            }

            // Clean .dispose() releases procedural textures, geometries & materials
            const before = mock.stats();
            engine.dispose();
            const after = mock.stats();
            assert.equal(engine.disposed, true);
            assert.equal(engine.pbrTextureSet, null);
            assert.ok(after.disposedTexs > before.disposedTexs, `Day ${day} dispose() must free generated CanvasTextures`);
            assert.ok(after.disposedGeos > before.disposedGeos, `Day ${day} dispose() must free geometries`);
            assert.ok(after.disposedMats > before.disposedMats, `Day ${day} dispose() must free materials`);
        }

        assert.equal(seenVariants.size, 7);
        assert.equal(seenMechanics.size, 7);
        assert.equal(seenTargetSigs.size, 7);
        assert.equal(seenQuestions.size, 21, 'Week 1 (Days 1–7) must have 21 completely unique reflection questions');
    });

    await t.test('3. Procedural PBR Module (Eco vs Standard, Headless Guard, Dispose) + SW v211 Precache + Exact 30 koinonia_* Tables', async () => {
        // 3a. Standard vs Eco mode with Canvas 2D
        const mockStd = createRichMockThree();
        const { KoinoniaVisualPBR: pbrStd } = loadV211Modules(mockStd, { with2DContext: true });
        assert.equal(pbrStd.VISUAL_PBR_VERSION, 211);

        const stdSet = pbrStd.createProceduralPBRTextureSet(mockStd.THREE, { graphicsMode: 'standard' });
        const ecoSet = pbrStd.createProceduralPBRTextureSet(mockStd.THREE, { graphicsMode: 'eco' });
        assert.equal(stdSet.texSize, 256);
        assert.equal(ecoSet.texSize, 128);
        assert.equal(stdSet.proceduralCanvasActive, true);
        assert.ok(stdSet.textures.length > ecoSet.textures.length, 'Standard mode generates bump maps in addition to color maps');
        assert.ok(stdSet.materials.stoneMasonry && stdSet.materials.weatheredTimber && stdSet.materials.fortressStone && stdSet.materials.rockyCliff && stdSet.materials.mossyStone && stdSet.materials.warmWindow && stdSet.materials.waterfallFoam);

        const scene = new mockStd.THREE.Scene();
        const stdTorches = pbrStd.createTorchBrazierCluster(mockStd.THREE, scene, stdSet, [[0, 0, 0], [5, 0, 5], [-5, 0, -5]], { graphicsMode: 'standard' });
        const ecoTorches = pbrStd.createTorchBrazierCluster(mockStd.THREE, scene, ecoSet, [[0, 0, 0], [5, 0, 5], [-5, 0, -5]], { graphicsMode: 'eco' });
        assert.ok(stdTorches.pointLightCount > 0, 'Standard mode enables warm torch PointLight accents');
        assert.equal(ecoTorches.pointLightCount, 0, 'Eco mode disables extra PointLights for 60 FPS mobile hygiene');

        const stdWf = pbrStd.buildAnimatedWaterfallSetPiece(mockStd.THREE, stdSet, { graphicsMode: 'standard' });
        const ecoWf = pbrStd.buildAnimatedWaterfallSetPiece(mockStd.THREE, ecoSet, { graphicsMode: 'eco' });
        assert.ok(stdWf.mistCount > ecoWf.mistCount, 'Eco mode reduces waterfall mist particle count');
        stdWf.update(0.03, 1.2);
        stdTorches.update(1.2);

        const wh = pbrStd.buildCitadelWarehouse(mockStd.THREE, stdSet);
        const tw = pbrStd.buildCitadelTower(mockStd.THREE, stdSet);
        const ob = pbrStd.buildObeliskMonument(mockStd.THREE, stdSet);
        const sky = pbrStd.buildCitadelSkylineBackdrop(mockStd.THREE, stdSet);
        assert.ok(wh.children.length >= 10, 'Citadel Warehouse must be a detailed multi-part architectural build');
        assert.ok(tw.children.length >= 12, 'Citadel Watchtower must have crenellations, windows & pennant');
        assert.ok(ob.children.length >= 5, 'Obelisk Monument must be multi-part');
        assert.ok(sky.children.length >= 8, 'Citadel Skyline backdrop must include bridge arches & towers');

        const preDispose = mockStd.stats();
        stdWf.dispose();
        ecoWf.dispose();
        stdTorches.dispose();
        ecoTorches.dispose();
        stdSet.dispose();
        ecoSet.dispose();
        const postDispose = mockStd.stats();
        assert.ok(postDispose.disposedTexs > preDispose.disposedTexs, 'PBR texture set dispose() must free all CanvasTextures');

        // 3b. Headless Node VM guard (no Canvas 2D context -> zero crash!)
        const mockHeadless = createRichMockThree();
        const { KoinoniaVisualPBR: pbrHeadless } = loadV211Modules(mockHeadless, { with2DContext: false });
        const fallbackSet = pbrHeadless.createProceduralPBRTextureSet(mockHeadless.THREE, { graphicsMode: 'standard' });
        assert.equal(fallbackSet.proceduralCanvasActive, false);
        assert.ok(fallbackSet.materials.stoneMasonry && fallbackSet.materials.waterfallFoam);
        fallbackSet.dispose();

        // 3c. SW fog-portal-v257 precache parity + exact 30 koinonia_* SQLite tables
        const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
        assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v257';"));
        assert.ok(sw.includes("'/js/koinonia-visual-pbr.js?v=257'"));
        assert.ok(sw.includes('staleWhileRevalidateStatic'));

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
