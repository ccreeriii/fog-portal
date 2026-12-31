'use strict';

/**
 * FOG Portal v216 — Sculpted Arching Coconut Palms (Zero Rectangle Fronds),
 * 30 Unique Interactive Multi-Stage 3D Build Projects (Days 1–30),
 * ~2x Extended Weeks 1–3 Travel Spacing & fog-portal-v237 Parity
 * test/v216-dawnbreak-30-build-projects-and-expanded-world.test.js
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
    function mkGeo(kind) {
        const attrs = {};
        return {
            type: kind || 'BufferGeometry',
            attributes: attrs,
            userData: {},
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
        Mesh: function (g, m) { const o = mkObj(); o.isMesh = true; o.geometry = g; o.material = m; return o; },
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
                if (prop.endsWith('Geometry')) return function () { return mkGeo(prop); };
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
    const mkSlot = (initialHidden = false) => ({
        hidden: initialHidden,
        innerHTML: '',
        textContent: '',
        classList: mkClassList(),
        style: {},
        querySelector: () => null,
        querySelectorAll: () => []
    });
    const modalSlot = mkSlot(true);
    const buildChip = mkSlot(false);
    const crewChip = mkSlot(true);
    const overlayEl = {
        hidden: false,
        innerHTML: '',
        textContent: '',
        classList: mkClassList(),
        style: {},
        querySelector: (sel) => {
            const s = String(sel || '');
            if (s.includes('data-kdb-modal-slot')) return modalSlot;
            if (s.includes('data-kdb-build-chip')) return buildChip;
            if (s.includes('data-kdb-crew-chip')) return crewChip;
            return null;
        },
        querySelectorAll: () => [],
        addEventListener() {},
        removeEventListener() {},
        remove() {}
    };
    return { overlayEl, modalSlot, buildChip, crewChip };
}

function stripEsm(src) {
    return src
        .replace(/^\s*import\s+[\s\S]*?;\s*$/gm, '')
        .replace(/^\s*export\s+default\s+[\s\S]*?;\s*$/gm, '')
        .replace(/^\s*export\s+\{[\s\S]*?\};\s*$/gm, '')
        .replace(/\bexport\s+(?=(?:async\s+)?function|const|let|var|class)/g, '');
}

function loadV216Modules(threeMock, { with2DContext = true } = {}) {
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

test('v216 — Sculpted Arching Coconut Palms, 30 Unique Interactive 3D Build Projects & ~2x Expanded Weeks 1–3', async (t) => {
    await t.test('1. Sculpted Arching Coconut Palm Proof (Node VM): Curved Tapered Frond Geometry, Ringed Trunks, Serrated Texture & Main Island Wiring', async () => {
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

        const pbr = wmSandbox.window.KoinoniaVisualPBR;
        assert.equal(pbr.VISUAL_PBR_VERSION, 211);
        assert.equal(pbr.LIVING_WORLD_VERSION, 212);
        assert.equal(pbr.WEEK2_PBR_VERSION, 213);
        assert.equal(pbr.WEEK3_PBR_VERSION, 214);
        assert.equal(pbr.WEEK4_PBR_VERSION, 215);
        assert.equal(pbr.BUILD_PROJECTS_PBR_VERSION, 216);

        // 1a. Sculpted arching frond geometry — real BufferGeometry (NEVER BoxGeometry) with arch rise & drooping pointed tip
        const frondGeo = pbr.createSculptedPalmFrondGeometry(THREE, { segments: 7, length: 2.55, width: 0.84, archRise: 0.56, tipDroop: 0.82, vFold: 0.15 });
        assert.ok(frondGeo instanceof THREE.BufferGeometry, 'Frond must be a THREE.BufferGeometry');
        assert.notEqual(frondGeo.type, 'BoxGeometry', 'Frond must NEVER be a rectangular BoxGeometry');
        assert.equal(frondGeo.userData.sculptedPalmFrond, true);
        assert.equal(frondGeo.userData.segments, 7);
        const posAttr = frondGeo.getAttribute('position');
        const uvAttr = frondGeo.getAttribute('uv');
        assert.ok(posAttr && posAttr.count === 7 * 4 * 3, `Expected 84 vertices for 7-segment V-folded frond, got ${posAttr && posAttr.count}`);
        assert.ok(uvAttr && uvAttr.count === posAttr.count, 'Frond must include matching UVs');

        let maxY = -Infinity;
        let minY = Infinity;
        let maxAbsXAtMid = 0;
        let tipY = 0;
        let tipAbsX = 0;
        for (let i = 0; i < posAttr.count; i += 1) {
            const vx = posAttr.getX(i);
            const vy = posAttr.getY(i);
            const vz = posAttr.getZ(i);
            if (vy > maxY) maxY = vy;
            if (vy < minY) minY = vy;
            if (vz > 0.8 && vz < 1.8 && Math.abs(vx) > maxAbsXAtMid) maxAbsXAtMid = Math.abs(vx);
            if (vz >= 2.54) {
                tipY = vy;
                tipAbsX = Math.max(tipAbsX, Math.abs(vx));
            }
        }
        assert.ok(maxY > 0.25, `Frond must arch upward out of crown (maxY=${maxY.toFixed(3)})`);
        assert.ok(tipY < -0.15, `Frond tip must droop smoothly downward (tipY=${tipY.toFixed(3)})`);
        assert.ok(maxAbsXAtMid > 0.28, `Frond must widen in middle (maxAbsX=${maxAbsXAtMid.toFixed(3)})`);
        assert.ok(tipAbsX < 1e-4, `Frond tip must taper to a crisp point (tipAbsX=${tipAbsX})`);
        frondGeo.dispose();

        // 1b. Curved ringed palm trunk geometry with warm caramel vertex colors
        const trunkGeo = pbr.createCurvedRingedPalmTrunkGeometry(THREE, { segments: 6, height: 4.1, lean: 0.78 });
        assert.ok(trunkGeo instanceof THREE.BufferGeometry);
        assert.equal(trunkGeo.userData.curvedRingedPalmTrunk, true);
        assert.equal(trunkGeo.userData.segments, 6);
        assert.ok(trunkGeo.getAttribute('color') && trunkGeo.getAttribute('color').count > 0, 'Ringed trunk must carry warm caramel-brown banding vertex colors');
        assert.ok(trunkGeo.userData.tipOffset && trunkGeo.userData.tipOffset.x > 0.7, 'Curved trunk must lean gracefully outward');
        trunkGeo.dispose();

        // 1c. Procedural serrated frond texture (Standard 256px, Eco 128px, Headless null fallback)
        const frondTexStd = pbr.createPalmFrondTextureMap(THREE, { graphicsMode: 'standard' });
        const frondTexEco = pbr.createPalmFrondTextureMap(THREE, { graphicsMode: 'eco' });
        assert.ok(frondTexStd && frondTexStd.image && frondTexStd.image.width === 256, 'Standard palm frond texture must be 256px');
        assert.ok(frondTexEco && frondTexEco.image && frondTexEco.image.width === 128, 'Eco palm frond texture must be 128px');
        frondTexStd.dispose();
        frondTexEco.dispose();

        const headlessMock = createRichMockThree();
        const { KoinoniaVisualPBR: pbrHeadless } = loadV216Modules(headlessMock, { with2DContext: false });
        assert.equal(pbrHeadless.createPalmFrondTextureMap(headlessMock.THREE, { graphicsMode: 'eco' }), null, 'Headless mode without Canvas2D must return null cleanly');

        // 1d. Standalone buildCurvedCoconutPalm & buildBranchingTree({ style: 'palm' }) have ZERO BoxGeometry fronds + bright-green coconuts
        const texStd = pbr.createProceduralPBRTextureSet(THREE, { graphicsMode: 'standard', seed: 216001 });
        for (const palmObj of [
            pbr.buildCurvedCoconutPalm(THREE, texStd, { x: 1, y: 0, z: 2 }),
            pbr.buildBranchingTree(THREE, texStd, { style: 'palm', x: -1, y: 0, z: 2 })
        ]) {
            let boxCount = 0;
            let sculptedFrondMeshes = 0;
            let ringedTrunkMeshes = 0;
            let greenCoconutMeshes = 0;
            palmObj.traverse((node) => {
                if (node && node.isMesh && node.geometry) {
                    if (node.geometry.type === 'BoxGeometry') boxCount += 1;
                    if (node.geometry.userData && node.geometry.userData.sculptedPalmFrond) sculptedFrondMeshes += 1;
                    if (node.geometry.userData && node.geometry.userData.curvedRingedPalmTrunk) ringedTrunkMeshes += 1;
                    if (node.geometry.type === 'SphereGeometry' && node.material && node.material.color) {
                        const hex = node.material.color.getHex();
                        if (hex === 0x65A30D || hex === 0x84CC16) greenCoconutMeshes += 1;
                    }
                }
            });
            assert.equal(boxCount, 0, 'Sculpted Coconut Palm must have ZERO BoxGeometry rectangular planks');
            assert.ok(sculptedFrondMeshes >= 7, `Coconut Palm must render >= 7 sculpted fronds (got ${sculptedFrondMeshes})`);
            assert.equal(ringedTrunkMeshes, 1, 'Coconut Palm must render curved ringed trunk');
            assert.ok(greenCoconutMeshes >= 3, `Coconut Palm must render plump bright-green coconut cluster (got ${greenCoconutMeshes})`);
        }
        texStd.dispose();

        // 1e. Main Island (koinonia-world-map.js) Priority Upgrade + clean disposeObjectTree
        const scene = new THREE.Scene();
        const islandGroup = new THREE.Group();
        scene.add(islandGroup);
        const worldCtx = wmSandbox.createArchipelagoWorld({ scene, islandGroup, ecoGraphics: false });
        assert.ok(worldCtx.palmFrondsInst && worldCtx.palmFrondsInst.geometry, 'Main Island must mount instanced sculpted palm fronds');
        assert.equal(worldCtx.palmFrondsInst.geometry.userData.sculptedPalmFrond, true, 'Main Island palmFrondsInst must use sculpted arching frond geometry');
        assert.notEqual(worldCtx.palmFrondsInst.geometry.type, 'BoxGeometry', 'Main Island palmFrondsInst must NEVER use BoxGeometry');
        assert.ok(worldCtx.palmFrondsInst.material.alphaTest >= 0.4, 'Main Island palm fronds must use alphaTest for crisp serrated leaflets');
        assert.ok(worldCtx.palmUpperTrunksInst && worldCtx.palmUpperTrunksInst.geometry.userData.curvedRingedPalmTrunk, 'Main Island palms must use curved ringed trunks');
        assert.ok(worldCtx.palmCoconutsInst && worldCtx.palmCoconutsInst.count >= 4, 'Main Island palms must mount plump bright-green coconut clusters');
        assert.ok(worldCtx.palmRootGrassInst && worldCtx.palmRootGrassInst.count >= 4, 'Main Island palms must mount pointed root grass tufts');
        // Preserve v212 hooks
        assert.ok(worldCtx.pineCrowns && Array.isArray(worldCtx.pineCoords) && worldCtx.pineCoords.length >= 20);
        assert.ok(islandGroup.children.length >= 10, 'Main Island must mount instanced trees, palms, water, and Filipino coastal landmarks');
        worldCtx.dispose();
        wmSandbox.disposeObjectTree(islandGroup);
    });

    await t.test('2. 30 Unique Interactive Multi-Stage 3D Build Projects Proof (Node VM — Standard, Eco & Headless + Full Dispose)', () => {
        const mockStd = createRichMockThree();
        const { KoinoniaVisualPBR: pbrStd } = loadV216Modules(mockStd, { with2DContext: true });
        const texStd = pbrStd.createProceduralPBRTextureSet(mockStd.THREE, { graphicsMode: 'standard', seed: 216002 });

        const projects = pbrStd.DAWNBREAK_BUILD_PROJECTS;
        assert.ok(Array.isArray(projects) && projects.length === 30, `Expected 30 DAWNBREAK_BUILD_PROJECTS, got ${projects && projects.length}`);

        const expectedKeys = [
            'nipa_welcome_hut', 'bamboo_footbridge', 'cargo_derrick_tower', 'star_lantern_watchpost',
            'coral_stepped_monument', 'outrigger_boat_shed', 'channel_beacon_tower',
            'quarry_stone_arch', 'windbreak_bell_shelter', 'waterfall_viewing_deck', 'floating_waystation',
            'sea_arch_buoy_tower', 'supply_barge_pier', 'twin_lantern_lighthouse',
            'heritage_watchtower', 'chasm_suspension_gate', 'aqueduct_stone_gate', 'tidal_nipa_gazebo',
            'pearl_lantern_pier', 'coral_reef_chapel', 'summit_bell_pavilion',
            'sandbar_fiesta_arch', 'star_lantern_boathouse', 'tidepool_amphitheater', 'heritage_stepped_pyramid',
            'windward_belfry_spire', 'twin_falls_bridge_gate', 'fiesta_market_bandstand', 'ridge_star_obelisk',
            'grand_fiesta_pavilion'
        ];
        const taglishPattern = /\b(po|opo|kuya|ate|barkada|tara|laban|salamat|mabuhay|naman|talaga|grabe|ayos|charot)\b/i;

        const seenKeys = new Set();
        const seenTitles = new Set();

        for (let day = 1; day <= 30; day += 1) {
            const def = pbrStd.getDawnbreakBuildProject(day);
            assert.equal(def.day, day);
            assert.equal(def.projectKey, expectedKeys[day - 1], `Day ${day} expected key ${expectedKeys[day - 1]}, got ${def.projectKey}`);
            assert.equal(seenKeys.has(def.projectKey), false, `Duplicate projectKey ${def.projectKey}`);
            assert.equal(seenTitles.has(def.projectTitle), false, `Duplicate projectTitle ${def.projectTitle}`);
            assert.equal(taglishPattern.test(def.projectTitle), false, `Day ${day} build project title must be 100% International English: ${def.projectTitle}`);
            seenKeys.add(def.projectKey);
            seenTitles.add(def.projectTitle);

            // Standard mode build progression 0 -> 1 -> 2 -> 3
            const handle = pbrStd.buildInteractiveCommunityProject(mockStd.THREE, texStd, def, { graphicsMode: 'standard' });
            assert.equal(handle.version, 216);
            assert.equal(handle.projectKey, def.projectKey);
            assert.equal(handle.getStage(), 0);
            assert.equal(handle.stage0Group.visible, true, `Day ${day} Stage 0 blueprint must be visible initially`);
            assert.equal(handle.stage1Group.visible, false);
            assert.equal(handle.stage2Group.visible, false);
            assert.equal(handle.stage3Group.visible, false);

            handle.setStage(1);
            assert.equal(handle.getStage(), 1);
            assert.equal(handle.stage0Group.visible, false, `Day ${day} Stage 0 blueprint hides once construction begins`);
            const vis1 = handle.getVisibleMeshCount();

            handle.setStage(2);
            assert.equal(handle.getStage(), 2);
            const vis2 = handle.getVisibleMeshCount();

            handle.setStage(3);
            assert.equal(handle.getStage(), 3);
            const vis3 = handle.getVisibleMeshCount();

            assert.ok(vis1 > 0 && vis2 > vis1 && vis3 > vis2, `Day ${day} (${def.projectKey}) visible geometry must strictly increase across Stages 1->2->3 (${vis1} < ${vis2} < ${vis3})`);

            handle.update(0.5);
            handle.update(1.25);

            const pre = mockStd.stats();
            handle.dispose();
            const post = mockStd.stats();
            assert.ok(post.disposedGeos > pre.disposedGeos, `Day ${day} build project must dispose geometries`);
            assert.ok(post.disposedMats > pre.disposedMats, `Day ${day} build project must dispose materials`);
        }

        assert.equal(seenKeys.size, 30);
        assert.equal(seenTitles.size, 30);

        // Eco mode + Headless fallback (no 2D canvas, pbrSet = null)
        const mockHeadless = createRichMockThree();
        const { KoinoniaVisualPBR: pbrHeadless } = loadV216Modules(mockHeadless, { with2DContext: false });
        for (const dayNum of [1, 7, 14, 21, 30]) {
            const def = pbrHeadless.getDawnbreakBuildProject(dayNum);
            const ecoHandle = pbrHeadless.buildInteractiveCommunityProject(mockHeadless.THREE, null, def, { graphicsMode: 'eco' });
            ecoHandle.setStage(1);
            ecoHandle.setStage(2);
            ecoHandle.setStage(3);
            ecoHandle.update(0.8);
            ecoHandle.dispose();
        }
        texStd.dispose();
    });

    await t.test('3. All-30-Days ~2x Expanded Distance, Goal->Stage 0..3 Progression, Crew Teamwork, Camera LOS, Idle Guard & v216 Parity', async () => {
        const mock = createRichMockThree();
        const { DawnbreakMissionEngine } = loadV216Modules(mock, { with2DContext: true });

        const sampledBuildDays = new Set([1, 7, 8, 14, 20, 30]);

        for (let day = 1; day <= 30; day += 1) {
            const dayDef = catalog.getSeasonDay(day);

            // 3a. Boot in Portrait & Landscape to verify clear spawn camera LOS across all 30 days
            for (const [label, width, height] of [['Portrait', 390, 844], ['Landscape', 1280, 720]]) {
                const engLos = new DawnbreakMissionEngine({ THREE: mock.THREE, dayDef });
                engLos.initScene({ width, height });
                engLos.cameraRig.update(engLos.camera, 0, engLos.playerPos);
                const cam = { x: engLos.camera.position.x, y: engLos.camera.position.y, z: engLos.camera.position.z };
                const avatarTarget = { x: engLos.playerPos.x, y: engLos.playerPos.y + 1.0, z: engLos.playerPos.z };
                for (const col of engLos.solidColliders) {
                    const hit = segmentIntersectsBox3D(cam, avatarTarget, {
                        minX: col.minX, maxX: col.maxX, minY: -1.0, maxY: col.maxY, minZ: col.minZ, maxZ: col.maxZ
                    });
                    assert.equal(hit, false, `Day ${day} (${label}) spawn camera LOS obstructed by "${col.label}"`);
                }
                if (day === 7) {
                    const skyline = engLos.citadelSkylineGroup;
                    assert.ok(skyline && skyline.position.z < -20.0, 'Day 7 skyline must remain clear on North horizon');
                }
                engLos.dispose();
            }

            // 3b. Full Day run: distance metrics, reachability, idle-stand guard & build project wiring
            const engine = new DawnbreakMissionEngine({ THREE: mock.THREE, dayDef });
            const { overlayEl, modalSlot, buildChip, crewChip } = createMockOverlayEl();
            engine.overlayEl = overlayEl;
            engine.initScene({ width: 390, height: 844 });

            assert.ok(engine.buildProjectDef && engine.buildProjectDef.day === day, `Day ${day} must bind buildProjectDef`);
            assert.ok(engine.buildProjectHandle && engine.buildProjectHandle.getStage() === 0, `Day ${day} must start buildProjectHandle at stage 0`);

            // Sequential route distance (spawn -> target 1 -> target 2 -> target 3) >= 36.0m & avg inter-target >= 12.0m
            const sp = engine.layout.spawn;
            const spY = Number.isFinite(Number(sp.y)) ? Number(sp.y) : 0.65;
            const tgs = engine.layout.targets;
            assert.equal(tgs.length, 3, `Day ${day} must have 3 targets`);

            let totalRoute = Math.hypot(tgs[0].x - sp.x, tgs[0].z - sp.z);
            let interSum = 0;
            for (let i = 1; i < tgs.length; i += 1) {
                const seg = Math.hypot(tgs[i].x - tgs[i - 1].x, tgs[i].z - tgs[i - 1].z);
                totalRoute += seg;
                interSum += seg;
            }
            const avgInter = interSum / (tgs.length - 1);
            assert.ok(totalRoute >= 36.0, `Day ${day} total route ${totalRoute.toFixed(1)}m must be >= 36.0m`);
            assert.ok(avgInter >= 12.0, `Day ${day} avg inter-target distance ${avgInter.toFixed(1)}m must be >= 12.0m`);

            // Reachability, >= 0.85m clearance, >= 5.0m 3D spawn distance, walkable ground
            for (let i = 0; i < tgs.length; i += 1) {
                const tg = tgs[i];
                const ty = Number.isFinite(Number(tg.y)) ? Number(tg.y) : 0.65;
                const d3 = Math.hypot(tg.x - sp.x, ty - spY, tg.z - sp.z);
                assert.ok(d3 >= 5.0, `Day ${day} target[${i}] 3D spawn distance ${d3.toFixed(2)}m < 5.0m`);
                const clr = engine._minClearanceToColliders(tg.x, tg.z, ty);
                assert.ok(clr >= 0.85, `Day ${day} target[${i}] collider clearance ${clr.toFixed(2)}m < 0.85m`);
                if (!engine.isBoatMode) {
                    assert.equal(engine._isStaticWalkablePoint(tg.x, tg.z, 0.0), true, `Day ${day} target[${i}] must sit on walkable ground`);
                }
            }
            if (engine.buildSitePos) {
                const bsClr = engine._minClearanceToColliders(engine.buildSitePos.x, engine.buildSitePos.z, engine.buildSitePos.y);
                assert.ok(bsClr >= 0.85, `Day ${day} buildSitePos collider clearance ${bsClr.toFixed(2)}m < 0.85m`);
            }

            // 5.0s idle stand (167 x 0.03s) -> 0 targets, 0 prompts
            engine.input.moveX = 0;
            engine.input.moveZ = 0;
            for (let f = 0; f < 167; f += 1) engine.step(0.03);
            assert.equal(tgs.filter((tg) => tg.completed).length, 0, `Day ${day} triggered target while idle`);
            assert.equal(engine.pausedByPrompt, false, `Day ${day} opened step prompt while idle`);
            assert.equal(modalSlot.hidden, true, `Day ${day} modal must stay hidden while idle`);

            // 3c. Sampled Days (1, 7, 8, 14, 20, 30): Complete Goals 1->2->3 and prove Build Project advances 0 -> 1 -> 2 -> 3 + crew teamwork
            if (sampledBuildDays.has(day)) {
                let missionCompleted = false;
                engine._handleMissionComplete = () => { missionCompleted = true; };

                // Simulate live peer joining same Dawnbreak day via liveRoomSync -> crewTogether badge + +0.55m team reach bonus
                const reportedGoals = [];
                engine.liveRoomSync = {
                    getPeers: () => [{ id: 'peer_1', displayName: 'Mateo', x: sp.x + 2, y: spY, z: sp.z }],
                    reportGoalCompleted(goalId) { reportedGoals.push(goalId); },
                    update() {},
                    dispose() {}
                };
                engine.hasMovedSinceStart = true;
                engine._checkObjectives();
                engine._refreshHudDom();
                assert.equal(engine.crewTogether, true, `Day ${day} must activate crewTogether when live peer joins`);
                assert.equal(crewChip.hidden, false, `Day ${day} must show live crew-teamwork chip when peer active`);

                for (let gi = 0; gi < 3; gi += 1) {
                    const tg = tgs[gi];
                    if (tg.requiresCarry && !engine.carryingSupply && engine.layout.dockSupplyPos) {
                        engine.playerPos.x = engine.layout.dockSupplyPos.x;
                        engine.playerPos.y = Number.isFinite(Number(engine.layout.dockSupplyPos.y)) ? Number(engine.layout.dockSupplyPos.y) : spY;
                        engine.playerPos.z = engine.layout.dockSupplyPos.z;
                        engine._checkObjectives();
                    }
                    const ty = Number.isFinite(Number(tg.y)) ? Number(tg.y) : spY;
                    engine.playerPos.x = tg.x;
                    engine.playerPos.y = ty;
                    engine.playerPos.z = tg.z;
                    if (tg.coopPlate && engine.botPos) {
                        engine.botPos.x = tg.x;
                        engine.botPos.y = ty;
                        engine.botPos.z = tg.z;
                    }
                    engine._checkObjectives();
                    assert.equal(tg.completed, true, `Day ${day} goal ${gi + 1} must complete on arrival`);
                    assert.equal(engine.buildProjectHandle.getStage(), gi + 1, `Day ${day} buildProjectHandle must advance to stage ${gi + 1}`);
                    assert.ok(buildChip.textContent.includes(`${gi + 1}/3 Built`), `Day ${day} build chip must display ${gi + 1}/3 Built (got "${buildChip.textContent}")`);
                    // Dismiss themed step prompt cleanly to continue to next goal
                    if (engine.pausedByPrompt && typeof engine._closeStepPrompt === 'function') {
                        engine._closeStepPrompt('', 'Keep building!');
                    }
                }
                assert.equal(engine.buildProjectHandle.getStage(), 3, `Day ${day} buildProjectHandle must reach stage 3`);
                assert.equal(missionCompleted, true, `Day ${day} mission must complete after all 3 goals & step prompt dismissal`);
            }

            const preDisp = mock.stats();
            engine.dispose();
            const postDisp = mock.stats();
            assert.equal(engine.disposed, true);
            assert.equal(engine.buildProjectHandle, null);
            assert.ok(postDisp.disposedGeos > preDisp.disposedGeos);
            assert.ok(postDisp.disposedMats > preDisp.disposedMats);
        }

        // 3d. SW fog-portal-v237 precache parity, FAQ_ASSET_VERSION = '223', zero stale ?v=215 imports & v189 CSS guard
        const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
        assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v237';"));
        assert.ok(sw.includes("'/js/koinonia-visual-pbr.js?v=237'"));
        assert.ok(sw.includes("'/js/koinonia-world-map.js?v=237'"));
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
            assert.equal(src.includes('?v=215'), false, `${f} must not contain stale ?v=215 import`);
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
