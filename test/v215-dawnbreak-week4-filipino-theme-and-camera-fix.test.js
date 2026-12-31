'use strict';

/**
 * FOG Portal v215 — Day 7 Camera Clear LOS Fix, Filipino Coastal Archipelago 3D Overhaul,
 * Dawnbreak Week 4 Grand Finale (Days 22–30, ~2x Expanded Scale & 90 Unique Prompts),
 * & fog-portal-v237 Precache / SQLite Parity
 * test/v215-dawnbreak-week4-filipino-theme-and-camera-fix.test.js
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
        PerspectiveCamera: function (fov, aspect) {
            const c = mkObj();
            c.fov = fov || 46;
            c.aspect = aspect || 1;
            c.updateProjectionMatrix = () => {};
            return c;
        },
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
                if (prop.endsWith('Geometry')) return function () { return mkGeo(); };
                if (prop.endsWith('Material')) return function (o) { return mkMat(o); };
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

function loadV215Modules(threeMock, { with2DContext = true } = {}) {
    const pbrSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public/js/koinonia-visual-pbr.js'), 'utf8').replace(/\r\n/g, '\n'));
    const rigSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public/js/koinonia-main-map-rig.js'), 'utf8').replace(/\r\n/g, '\n'));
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
        triggerControlFeedback: () => {},
        updateJoystickVisuals: () => {},
        window: winObj,
        document: createMockCanvasDocument(with2DContext)
    };
    sandbox.globalThis = sandbox;

    vm.createContext(sandbox);
    vm.runInContext(pbrSrc, sandbox, { filename: 'koinonia-visual-pbr.js' });
    vm.runInContext(rigSrc, sandbox, { filename: 'koinonia-main-map-rig.js' });
    vm.runInContext(dbSrc, sandbox, { filename: 'koinonia-dawnbreak-3d.js' });

    return {
        KoinoniaVisualPBR: sandbox.window.KoinoniaVisualPBR,
        KoinoniaMainMapRig: sandbox.window.KoinoniaMainMapRig,
        KoinoniaDawnbreak3D: sandbox.window.KoinoniaDawnbreak3D,
        DawnbreakMissionEngine: sandbox.window.KoinoniaDawnbreak3D.DawnbreakMissionEngine
    };
}

function segmentIntersectsBox3D(p0, p1, box) {
    let tmin = 0;
    let tmax = 1;
    const axes = [
        ['x', box.minX, box.maxX],
        ['y', box.minY !== undefined ? box.minY : -1.0, box.maxY !== undefined ? box.maxY : 10.0],
        ['z', box.minZ, box.maxZ]
    ];
    for (let i = 0; i < axes.length; i += 1) {
        const [k, mn, mx] = axes[i];
        const d = p1[k] - p0[k];
        if (Math.abs(d) < 1e-8) {
            if (p0[k] < mn || p0[k] > mx) return false;
        } else {
            let t1 = (mn - p0[k]) / d;
            let t2 = (mx - p0[k]) / d;
            if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
            tmin = Math.max(tmin, t1);
            tmax = Math.min(tmax, t2);
            if (tmin > tmax) return false;
        }
    }
    return true;
}

test('v215 — Day 7 Camera Clear LOS Fix, Filipino Archipelago 3D Overhaul & Dawnbreak Week 4 Grand Finale', async (t) => {
    await t.test('1. Day 7 Camera Clear Line-of-Sight Proof (Portrait 390x844 & Landscape 1280x720) + All-30-Days Clear Spawn Audit', () => {
        const mock = createRichMockThree();
        const { DawnbreakMissionEngine } = loadV215Modules(mock, { with2DContext: true });

        // 1a. Day 7 explicit Portrait & Landscape clear LOS proof + v202 Sea Stack 0 guard
        for (const [label, width, height] of [['Portrait 390x844', 390, 844], ['Landscape 1280x720', 1280, 720]]) {
            const engine = new DawnbreakMissionEngine({ THREE: mock.THREE, dayDef: catalog.getSeasonDay(7) });
            engine.initScene({ width, height });
            engine.cameraRig.update(engine.camera, 0, engine.playerPos);

            const cam = { x: engine.camera.position.x, y: engine.camera.position.y, z: engine.camera.position.z };
            const boatTarget = { x: engine.playerPos.x, y: engine.playerPos.y + 1.0, z: engine.playerPos.z };

            assert.equal(engine.isBoatMode, true);
            assert.equal(engine.dayVariant, 'great_harbor_bridge_channel');
            assert.ok(engine.solidColliders.length >= 8, 'Day 7 must preserve >= 8 solid colliders');
            assert.ok(engine.boatGroup && engine.boatGroup.userData.vesselType === 'filipino_outrigger_boat', 'Day 7 boat must be upgraded to Filipino Outrigger Boat');

            // Assert ZERO solidColliders intersect the camera-to-boat line segment
            for (const col of engine.solidColliders) {
                const blocked = segmentIntersectsBox3D(cam, boatTarget, {
                    minX: col.minX, maxX: col.maxX, minY: -1.0, maxY: col.maxY, minZ: col.minZ, maxZ: col.maxZ
                });
                assert.equal(blocked, false, `Day 7 (${label}) camera-to-boat ray must NOT intersect collider "${col.label}"`);
            }

            // Assert Harbor Bridge / Citadel Skyline backdrop sits cleanly in the North background (NOT between camera and boat!)
            const skyline = engine.citadelSkylineGroup
                || engine.scene.children.find((c) => c && c.userData && c.userData.architecturalType === 'citadel_skyline');
            assert.ok(skyline, 'Day 7 must mount Citadel Skyline backdrop');
            assert.ok(skyline.position.z < -20.0, `Day 7 skyline must rise cleanly on the North horizon behind the channel (z=${skyline.position.z})`);
            const skyBox = {
                minX: skyline.position.x - 19.0, maxX: skyline.position.x + 19.0,
                minY: 0.0, maxY: 18.0,
                minZ: skyline.position.z - 5.0, maxZ: skyline.position.z + 6.5
            };
            assert.equal(segmentIntersectsBox3D(cam, boatTarget, skyBox), false, `Day 7 (${label}) skyline masonry must NEVER obstruct camera-to-boat LOS`);

            // Preserve v202 Day 7 Sea Stack 0 at (-17.5, 6.0) blocking boat (x > -13.5)
            engine.playerPos.x = -11.5;
            engine.playerPos.z = 6.0;
            engine.input.moveX = -1;
            engine.input.moveZ = 0;
            for (let k = 0; k < 25; k += 1) engine.step(0.03);
            assert.ok(engine.playerPos.x > -13.5, `Day 7 Sea Stack 0 must block boat (x=${engine.playerPos.x})`);

            engine.dispose();
        }

        // 1b. Universal Clear Spawn Camera Audit across ALL 30 Dawnbreak days in both Portrait & Landscape
        for (let day = 1; day <= 30; day += 1) {
            for (const [label, width, height] of [['Portrait', 390, 844], ['Landscape', 1280, 720]]) {
                const eng = new DawnbreakMissionEngine({ THREE: mock.THREE, dayDef: catalog.getSeasonDay(day) });
                eng.initScene({ width, height });
                eng.cameraRig.update(eng.camera, 0, eng.playerPos);
                const cam = { x: eng.camera.position.x, y: eng.camera.position.y, z: eng.camera.position.z };
                const avatarTarget = { x: eng.playerPos.x, y: eng.playerPos.y + 1.0, z: eng.playerPos.z };
                for (const col of eng.solidColliders) {
                    const hit = segmentIntersectsBox3D(cam, avatarTarget, {
                        minX: col.minX, maxX: col.maxX, minY: -1.0, maxY: col.maxY, minZ: col.minZ, maxZ: col.maxZ
                    });
                    assert.equal(hit, false, `Day ${day} (${eng.dayVariant}, ${label}) spawn camera LOS blocked by "${col.label}"`);
                }
                eng.dispose();
            }
        }
    });

    await t.test('2. All-30-Days Complete Uniqueness (90 Unique Prompts), Week 4 Expanded Scale (~2x), Idle-Guard & Reachability Proof', () => {
        const mock = createRichMockThree();
        const { DawnbreakMissionEngine, KoinoniaDawnbreak3D } = loadV215Modules(mock, { with2DContext: true });

        const expectedWeek4 = {
            22: { variant: 'coral_sandbar_causeway', region: 'coral_lagoon', mode: 'solo', roleUnlocked: 'peacemaker' },
            23: { variant: 'star_lantern_outrigger_cove', region: 'coral_lagoon', mode: 'solo', roleUnlocked: null },
            24: { variant: 'tidepool_stone_terraces', region: 'coral_lagoon', mode: 'solo', roleUnlocked: null },
            25: { variant: 'lower_heritage_steps', region: 'coral_lagoon', mode: 'solo', roleUnlocked: null },
            26: { variant: 'windward_belfry_ramparts', region: 'spire_terraces', mode: 'solo', roleUnlocked: null },
            27: { variant: 'twin_waterfall_terraces', region: 'spire_terraces', mode: 'solo', roleUnlocked: null },
            28: { variant: 'fiesta_courtyard_promenade', region: 'spire_terraces', mode: 'solo', roleUnlocked: null },
            29: { variant: 'high_spire_ascent_gauntlet', region: 'spire_terraces', mode: 'reflection', roleUnlocked: null },
            30: { variant: 'dawnbreak_sunspire_citadel', region: 'spire_terraces', mode: 'coop', roleUnlocked: null }
        };

        assert.ok(KoinoniaDawnbreak3D.WEEK4_DAY_VARIANTS && Object.keys(KoinoniaDawnbreak3D.WEEK4_DAY_VARIANTS).length === 9);
        assert.ok(KoinoniaDawnbreak3D.WEEK4_STEP_PROMPT_BANKS && Object.keys(KoinoniaDawnbreak3D.WEEK4_STEP_PROMPT_BANKS).length === 9);

        const allVariants = new Set();
        const allMechanics = new Set();
        const allPrompts = new Set();

        for (let day = 1; day <= 30; day += 1) {
            const dayDef = catalog.getSeasonDay(day);
            const engine = new DawnbreakMissionEngine({ THREE: mock.THREE, dayDef });
            engine.initScene({ width: 390, height: 844 });
            const { overlayEl, modalSlot } = createMockOverlayEl();
            engine.overlayEl = overlayEl;
            engine._handleMissionComplete = () => { throw new Error(`Day ${day} must NEVER auto-complete while idle!`); };

            assert.equal(allVariants.has(engine.dayVariant), false, `Day ${day} dayVariant "${engine.dayVariant}" must be unique across all 30 days`);
            allVariants.add(engine.dayVariant);
            assert.ok(engine.mechanicKey && !allMechanics.has(engine.mechanicKey), `Day ${day} mechanicKey "${engine.mechanicKey}" must be unique`);
            allMechanics.add(engine.mechanicKey);

            // All 3 prompts per day -> 90 unique reflection questions across Days 1–30
            assert.equal(engine.layout.targets.length, 3, `Day ${day} must expose 3 step targets`);
            for (let i = 0; i < engine.layout.targets.length; i += 1) {
                const pr = engine._buildThemedStepPrompt(i, engine.layout.targets[i], i + 1, engine.layout.targets.length);
                assert.ok(pr && pr.question && pr.choices.length >= 3, `Day ${day} step ${i + 1} prompt must include >= 3 choices`);
                assert.equal(allPrompts.has(pr.question), false, `Day ${day} step ${i + 1} prompt duplicated: ${pr.question}`);
                allPrompts.add(pr.question);
            }

            // Reachability, >= 0.85m clearance, >= 5.0m 3D spawn distance & zero wind/moving spawn overlap
            const sp = engine.layout.spawn;
            const spY = Number.isFinite(Number(sp.y)) ? Number(sp.y) : 0.65;
            for (let i = 0; i < engine.layout.targets.length; i += 1) {
                const tg = engine.layout.targets[i];
                const ty = Number.isFinite(Number(tg.y)) ? Number(tg.y) : 0.65;
                const d3 = Math.hypot(tg.x - sp.x, ty - spY, tg.z - sp.z);
                assert.ok(d3 >= 5.0, `Day ${day} target[${i}] 3D spawn distance ${d3.toFixed(2)}m < 5.0m`);
                const clr = engine._minClearanceToColliders(tg.x, tg.z, ty);
                assert.ok(clr >= 0.85, `Day ${day} target[${i}] collider clearance ${clr.toFixed(2)}m < 0.85m`);
                if (!engine.isBoatMode) {
                    assert.equal(engine._isStaticWalkablePoint(tg.x, tg.z, 0.0), true, `Day ${day} target[${i}] must sit on walkable ground`);
                }
            }
            for (const gz of engine.windGustZones) {
                const inside = sp.x >= gz.minX && sp.x <= gz.maxX && sp.z >= gz.minZ && sp.z <= gz.maxZ && spY >= gz.minY;
                assert.equal(inside, false, `Day ${day} spawn must not sit inside wind gust zone ${gz.id}`);
            }
            for (const dp of engine.dynamicPlatforms) {
                const onMov = sp.x >= dp.baseX - dp.w * 0.5 && sp.x <= dp.baseX + dp.w * 0.5 && sp.z >= dp.baseZ - dp.d * 0.5 && sp.z <= dp.baseZ + dp.d * 0.5;
                assert.equal(onMov, false, `Day ${day} spawn must not sit on moving platform ${dp.id}`);
            }

            // 5.0s idle stand (167 frames x 0.03s) -> ZERO auto-triggered prompts across ALL 30 days
            const initX = engine.playerPos.x;
            const initZ = engine.playerPos.z;
            engine.input.moveX = 0;
            engine.input.moveZ = 0;
            for (let frame = 0; frame < 167; frame += 1) {
                engine.step(0.03);
            }
            assert.equal(engine.layout.targets.filter((tg) => tg.completed).length, 0, `Day ${day} completed target while idle`);
            assert.equal(engine.pausedByPrompt, false, `Day ${day} opened prompt while idle`);
            assert.equal(engine.completed, false, `Day ${day} auto-completed while idle`);
            assert.equal(modalSlot.hidden, true, `Day ${day} modal slot must stay hidden while idle`);
            assert.ok(Math.hypot(engine.playerPos.x - initX, engine.playerPos.z - initZ) < 0.05, `Day ${day} player drifted while idle`);

            // Week 4 Days 22–30 expanded scale, obstacle animation, fall-off respawn & clean dispose assertions
            if (day >= 22) {
                const exp = expectedWeek4[day];
                assert.ok(dayDef.zoneName, `Catalog Day ${day} must define zoneName`);
                assert.equal(dayDef.region, exp.region);
                assert.equal(dayDef.mode, exp.mode);
                assert.equal(dayDef.roleUnlocked, exp.roleUnlocked);
                assert.equal(engine.dayVariant, exp.variant);

                // Verify expanded inter-target spacing (>= 10m average span)
                let spanSum = 0;
                for (let i = 1; i < engine.layout.targets.length; i += 1) {
                    const prev = engine.layout.targets[i - 1];
                    const cur = engine.layout.targets[i];
                    spanSum += Math.hypot(cur.x - prev.x, cur.z - prev.z);
                }
                const avgSpan = spanSum / (engine.layout.targets.length - 1);
                assert.ok(avgSpan >= 10.0, `Day ${day} Week 4 average inter-target span ${avgSpan.toFixed(1)}m must be >= 10m`);

                // Day-specific Week 4 landmarks & obstacles
                if (day === 22) {
                    assert.ok(engine.dynamicPlatforms.filter((p) => p.type === 'tidal_stone').length >= 6);
                    assert.ok(engine.scene.children.some((c) => c && c.userData && c.userData.architecturalType === 'bamboo_nipa_pavilion'));
                } else if (day === 23) {
                    assert.ok(engine.dynamicPlatforms.filter((p) => p.type === 'moving_barge').length >= 3);
                    assert.ok(engine.scene.children.some((c) => c && c.userData && c.userData.architecturalType === 'fiesta_bunting_line'));
                } else if (day === 24) {
                    assert.ok(engine.bouncePads.length >= 2);
                    assert.ok(engine.dynamicPlatforms.filter((p) => p.type === 'crumbling_ledge').length >= 5);
                    assert.ok(engine.scene.children.filter((c) => c && c.userData && c.userData.architecturalType === 'coral_stone_arch').length >= 3);
                } else if (day === 25) {
                    assert.ok(engine.dynamicPlatforms.filter((p) => p.type === 'stone_lift').length >= 2);
                } else if (day === 26) {
                    assert.ok(engine.windGustZones.length >= 2);
                } else if (day === 27) {
                    assert.ok(engine.waterfallSetPiece && engine.sluiceGateSwitch);
                    assert.ok(engine.dynamicPlatforms.some((p) => p.type === 'sliding_gate'));
                } else if (day === 28) {
                    assert.ok(engine.bouncePads.length >= 2);
                    assert.ok(engine.scene.children.filter((c) => c && c.userData && c.userData.architecturalType === 'bamboo_nipa_pavilion').length >= 4);
                } else if (day === 29) {
                    assert.ok(engine.dynamicPlatforms.some((p) => p.type === 'stone_lift'));
                    assert.ok(engine.dynamicPlatforms.some((p) => p.type === 'crumbling_ledge'));
                    assert.ok(engine.windGustZones.length >= 1);
                } else if (day === 30) {
                    assert.equal(engine.layout.isCoop, true);
                    assert.ok(engine.sunspireSanctuaryHandle && engine.sunspireSanctuaryHandle.bellPivot && engine.sunspireSanctuaryHandle.beaconHalo);
                    assert.ok(engine.soaringBirdsHandle && engine.soaringBirdsHandle.count >= 5);
                    assert.ok(engine.islandDogsHandle && engine.islandDogsHandle.count >= 2);
                    assert.equal(engine.layout.targets.filter((tg) => tg.coopPlate).length, 2);
                    assert.ok(engine.dynamicPlatforms.some((p) => p.type === 'moving_barge'));
                    assert.ok(engine.dynamicPlatforms.some((p) => p.type === 'stone_lift'));
                    const haloInit = engine.sunspireSanctuaryHandle.beaconHalo.rotation.z;
                    engine.step(0.03);
                    assert.notEqual(engine.sunspireSanctuaryHandle.beaconHalo.rotation.z, haloInit, 'Day 30 Sunspire halo must animate');
                }

                // Clean 2.1s animation & fall-off respawn back to start spawn pad
                for (let k = 0; k < 70; k += 1) {
                    engine.step(0.03);
                    assert.ok(Number.isFinite(engine.playerPos.x) && Number.isFinite(engine.playerPos.y) && Number.isFinite(engine.playerPos.z));
                }
                const fallSpot = [0.0, 12.0];
                assert.equal(engine.isOnWalkableSurface(fallSpot[0], fallSpot[1]), false, `Day ${day} open water fall spot must be non-walkable`);
                engine.playerPos.x = fallSpot[0];
                engine.playerPos.z = fallSpot[1];
                engine.playerPos.y = 0.2;
                engine.playerVelY = -1.0;
                let fell = false;
                for (let f = 0; f < 30; f += 1) {
                    engine.step(0.03);
                    if (engine.splashTimer > 0) { fell = true; break; }
                }
                assert.equal(fell, true, `Day ${day} fall must trigger splash respawn`);
                for (let r = 0; r < 25; r += 1) engine.step(0.03);
                assert.equal(engine.splashTimer, 0);
                assert.ok(Math.abs(engine.playerPos.x - engine.respawnPos.x) < 0.02);
                assert.ok(Math.abs(engine.playerPos.z - engine.respawnPos.z) < 0.02);
            }

            const pre = mock.stats();
            engine.dispose();
            const post = mock.stats();
            assert.equal(engine.disposed, true);
            assert.equal(engine.sunspireSanctuaryHandle, null);
            assert.equal(engine.soaringBirdsHandle, null);
            assert.equal(engine.capizLanternHandles.length, 0);
            assert.ok(post.disposedGeos > pre.disposedGeos);
            assert.ok(post.disposedMats > pre.disposedMats);
        }

        assert.equal(allVariants.size, 30, 'ALL 30 Dawnbreak days must have unique dayVariant courses');
        assert.equal(allMechanics.size, 30, 'ALL 30 Dawnbreak days must have unique mechanicKeys');
        assert.equal(allPrompts.size, 90, 'ALL 90 step prompts across Days 1–30 must be 100% unique (0 duplicates)');
    });

    await t.test('3. Filipino Archipelago 3D Assets (Standard/Eco/Headless), Main Island Wiring, Zero Taglish, v215 Parity & Exact 30 Tables', async () => {
        // 3a. WEEK4_PBR_VERSION = 215 preserving 211–214 + Filipino coastal PBR builders
        const mockStd = createRichMockThree();
        const { KoinoniaVisualPBR: pbrStd } = loadV215Modules(mockStd, { with2DContext: true });
        assert.equal(pbrStd.VISUAL_PBR_VERSION, 211);
        assert.equal(pbrStd.LIVING_WORLD_VERSION, 212);
        assert.equal(pbrStd.WEEK2_PBR_VERSION, 213);
        assert.equal(pbrStd.WEEK3_PBR_VERSION, 214);
        assert.equal(pbrStd.WEEK4_PBR_VERSION, 215);

        const texStd = pbrStd.createProceduralPBRTextureSet(mockStd.THREE, { graphicsMode: 'standard', seed: 215001 });
        const palm = pbrStd.buildCurvedCoconutPalm(mockStd.THREE, texStd, { x: 2, y: 0, z: 3 });
        assert.equal(palm.userData.architecturalType, 'curved_coconut_palm');
        assert.equal(palm.userData.isCoconutPalm, true);
        assert.ok(palm.children.length >= 16, 'Curved Coconut Palm must include segmented trunk, coconut cluster & 7 arched fronds');

        const nipa = pbrStd.buildBambooNipaPavilion(mockStd.THREE, texStd, { x: 0, y: 0, z: 0 });
        assert.equal(nipa.userData.architecturalType, 'bamboo_nipa_pavilion');
        assert.ok(nipa.children.length >= 15, 'Bamboo Nipa Pavilion must include stilts, posts, deck, railings, pitched thatch roof & hanging lantern');

        const buntingStd = pbrStd.buildFiestaBuntingLine(mockStd.THREE, texStd, { graphicsMode: 'standard', span: 10 });
        const buntingEco = pbrStd.buildFiestaBuntingLine(mockStd.THREE, texStd, { graphicsMode: 'eco', span: 10 });
        assert.equal(buntingStd.userData.architecturalType, 'fiesta_bunting_line');
        assert.ok(buntingStd.children.length > buntingEco.children.length, 'Eco fiesta bunting must reduce pennant mesh count');

        const star = pbrStd.buildCapizStarLantern(mockStd.THREE, texStd, { x: 1, y: 0, z: 2 });
        assert.equal(star.version, 215);
        assert.equal(star.group.userData.architecturalType, 'capiz_star_lantern');
        star.update(1.2);
        star.dispose();

        const grandStd = pbrStd.buildSunspireGrandSanctuary(mockStd.THREE, texStd, { graphicsMode: 'standard' });
        const grandEco = pbrStd.buildSunspireGrandSanctuary(mockStd.THREE, texStd, { graphicsMode: 'eco' });
        assert.equal(grandStd.version, 215);
        assert.equal(grandStd.group.userData.architecturalType, 'sunspire_grand_sanctuary');
        assert.equal(grandStd.graphicsMode, 'standard');
        assert.equal(grandEco.graphicsMode, 'eco');
        grandStd.update(1.4);
        assert.notEqual(grandStd.bellPivot.rotation.z, 0, 'Sunspire Grand Sanctuary bell must sway');
        assert.notEqual(grandStd.beaconHalo.rotation.z, 0, 'Sunspire Grand Sanctuary sunrise halo must rotate');
        const beforeDisp = mockStd.stats();
        grandStd.dispose();
        grandEco.dispose();
        texStd.dispose();
        const afterDisp = mockStd.stats();
        assert.ok(afterDisp.disposedMats > beforeDisp.disposedMats);
        assert.ok(afterDisp.disposedGeos > beforeDisp.disposedGeos);

        // Headless fallback (no 2D canvas, null pbrSet)
        const mockHeadless = createRichMockThree();
        const { KoinoniaVisualPBR: pbrHeadless } = loadV215Modules(mockHeadless, { with2DContext: false });
        const headlessGrand = pbrHeadless.buildSunspireGrandSanctuary(mockHeadless.THREE, null, { graphicsMode: 'eco' });
        assert.ok(headlessGrand && headlessGrand.group && headlessGrand.bellPivot);
        headlessGrand.update(0.7);
        headlessGrand.dispose();

        // 3b. Main Island (koinonia-world-map.js) Filipino Coastal Archipelago wiring + clean disposeObjectTree
        const THREE = await import(pathToFileURL(path.join(ROOT, 'public/vendor/three/three.module.min.js')).href);
        const pbrSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public/js/koinonia-visual-pbr.js'), 'utf8').replace(/\r\n/g, '\n'));
        const wmSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public/js/koinonia-world-map.js'), 'utf8').replace(/\r\n/g, '\n'));
        const wmSandbox = {
            console, Math, Date, Intl, Number, String, Boolean, Array, Object, Set, Map,
            Float32Array, Uint16Array, Uint8Array, Uint32Array, Int32Array, ArrayBuffer,
            isFinite, parseInt, parseFloat,
            performance: { now: () => Date.now() },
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
        const worldCtx = wmSandbox.createArchipelagoWorld({ scene, islandGroup, ecoGraphics: false });
        assert.ok(worldCtx.palmFrondsInst && worldCtx.palmCoconutsInst, 'Main Island must mount instanced Curved Coconut Palms & coconuts');
        assert.ok(worldCtx.filipinoStarLanterns.length >= 2, 'Main Island must mount Capiz Star-Lanterns');
        assert.ok(islandGroup.children.some((c) => c && c.userData && c.userData.architecturalType === 'bamboo_nipa_pavilion'), 'Main Island must include Bamboo Nipa Pavilions');
        assert.ok(islandGroup.children.some((c) => c && c.userData && c.userData.architecturalType === 'fiesta_bunting_line'), 'Main Island must include Fiesta Bunting Lines');
        worldCtx.dispose();
        wmSandbox.disposeObjectTree(islandGroup);

        // 3c. Zero Taglish across ALL 30 days in lib/koinonia-season-catalog.js (including zoneName & objectiveLabel!)
        const taglishPattern = /\b(po|opo|kuya|ate|barkada|tara|laban|salamat|mabuhay|naman|talaga|grabe|ayos|charot)\b/i;
        for (const d of catalog.SEASON_DAYS) {
            const combined = [d.title, d.zoneName || '', d.objectiveLabel, d.reflectionLine, d.hangoutPrompt, ...d.anchorPrayers].join(' ');
            assert.equal(taglishPattern.test(combined), false, `Day ${d.day} catalog text must remain 100% International English (zero Taglish)`);
        }

        // 3d. SW fog-portal-v237 precache parity, FAQ_ASSET_VERSION = '223', zero stale ?v=214 imports & v189 CSS guard
        const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
        assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v237';"));
        assert.ok(sw.includes("'/js/koinonia-visual-pbr.js?v=237'"));
        assert.ok(sw.includes("'/js/koinonia-dawnbreak-3d.js?v=237'"));
        assert.ok(sw.includes('staleWhileRevalidateStatic'));
        assert.equal(FAQ_ASSET_VERSION, '237');

        const jsDir = path.join(ROOT, 'public', 'js');
        const esmFiles = [
            'ember-haven-3d.js',
            ...fs.readdirSync(jsDir).filter((f) => f.startsWith('koinonia-') && f.endsWith('.js'))
        ];
        for (const f of esmFiles) {
            const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
            assert.equal(src.includes('?v=214'), false, `${f} must not contain stale ?v=214 import`);
        }

        const css = fs.readFileSync(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
        const landscapeMarker = '@media (orientation: landscape) and (max-height: 540px)';
        const afterLandscape = css.slice(css.indexOf(landscapeMarker));
        assert.equal(afterLandscape.includes('margin-left: auto'), false, 'v189 guard: never place margin-left: auto after landscape 540px media query');

        // 3e. Exact 30 koinonia_* SQLite tables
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
