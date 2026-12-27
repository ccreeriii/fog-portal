'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const express = require('express');
const sqlite3 = require('sqlite3');

const { initEmberHavenSchema } = require('../lib/ember-haven-schema');
const { initKoinoniaSchema } = require('../lib/koinonia-schema');
const { mountKoinoniaRoutes } = require('../routes/koinonia');
const { mountKoinoniaPublicRoutes } = require('../routes/koinonia-public');
const coopMod = require('../lib/ember-haven-coop');
const catalog = require('../lib/koinonia-season-catalog');

const ROOT = path.resolve(__dirname, '..');

const dbRun = (db, sql, p = []) => new Promise((res, rej) => db.run(sql, p, function (e) { e ? rej(e) : res({ lastID: this.lastID, changes: this.changes }); }));
const dbGet = (db, sql, p = []) => new Promise((res, rej) => db.get(sql, p, (e, r) => (e ? rej(e) : res(r || null))));
const dbAll = (db, sql, p = []) => new Promise((res, rej) => db.all(sql, p, (e, r) => (e ? rej(e) : res(r || []))));

function createThreeMock() {
    let disposedCount = 0;
    class Vector3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    }
    class Quaternion {
        constructor() { this.x = 0; this.y = 0; this.z = 0; this.w = 1; }
    }
    class Color {
        constructor(hex = 0xffffff) { this.hex = hex; this.r = 1; this.g = 1; this.b = 1; }
        setHex(hex) { this.hex = hex; return this; }
        copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; }
        lerp() { return this; }
    }
    class Object3D {
        constructor() {
            this.position = new Vector3();
            this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
            this.scale = new Vector3(1, 1, 1);
            this.children = [];
            this.visible = true;
            this.matrix = {};
            this.userData = {};
        }
        add(...children) { for (const c of children) if (c) this.children.push(c); return this; }
        updateMatrix() {}
        lookAt() {}
        traverse(fn) { fn(this); for (const c of this.children) if (c && typeof c.traverse === 'function') c.traverse(fn); }
    }
    class Group extends Object3D {}
    class Scene extends Object3D {
        constructor() { super(); this.background = null; this.fog = null; }
    }
    class PerspectiveCamera extends Object3D {
        constructor(fov, aspect) { super(); this.fov = fov; this.aspect = aspect; }
        updateProjectionMatrix() {}
    }
    class BufferAttribute {
        constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.count = Math.floor(array.length / itemSize); this.needsUpdate = false; }
        getY(i) { return this.array[i * 3 + 1] || 0; }
    }
    class BufferGeometry {
        constructor() { this.attributes = {}; }
        setAttribute(k, v) { this.attributes[k] = v; }
        dispose() { disposedCount += 1; }
    }
    class Material {
        constructor(opts = {}) {
            Object.assign(this, opts);
            this.color = new Color(opts.color || 0xffffff);
            this.emissive = new Color(opts.emissive || 0x000000);
        }
        dispose() { disposedCount += 1; }
    }
    class Mesh extends Object3D {
        constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; }
    }
    class InstancedMesh extends Mesh {
        constructor(geometry, material, count) {
            super(geometry, material);
            this.count = count;
            this.isInstancedMesh = true;
            this.instanceMatrix = { needsUpdate: false };
            this._matrices = [];
        }
        setMatrixAt(i, m) { this._matrices[i] = m; }
    }
    class Points extends Object3D {
        constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; }
    }
    class Sprite extends Object3D {
        constructor(material) { super(); this.material = material; }
    }
    class CanvasTexture {
        constructor() { this.needsUpdate = false; }
        dispose() { disposedCount += 1; }
    }
    class FogExp2 {
        constructor(hex, density) { this.color = new Color(hex); this.density = density; }
    }
    class Light extends Object3D {
        constructor(c, i) { super(); this.color = new Color(c); this.intensity = i; }
    }
    class WebGLRenderer {
        constructor(opts) { this.opts = opts; this.disposed = false; }
        setPixelRatio() {}
        setSize() {}
        render() {}
        dispose() { this.disposed = true; disposedCount += 1; }
        forceContextLoss() {}
    }
    return {
        THREE: {
            Vector3, Quaternion, Color, Object3D, Group, Scene, PerspectiveCamera,
            BufferAttribute, BufferGeometry,
            SphereGeometry: BufferGeometry, CylinderGeometry: BufferGeometry, BoxGeometry: BufferGeometry,
            ConeGeometry: BufferGeometry, CircleGeometry: BufferGeometry, TorusGeometry: BufferGeometry,
            PlaneGeometry: BufferGeometry, OctahedronGeometry: BufferGeometry,
            MeshBasicMaterial: Material, MeshStandardMaterial: Material, PointsMaterial: Material,
            SpriteMaterial: Material, Sprite, CanvasTexture,
            Mesh, InstancedMesh, Points, FogExp2,
            HemisphereLight: Light, DirectionalLight: Light,
            WebGLRenderer, BackSide: 1, DoubleSide: 2,
            SRGBColorSpace: 'srgb', ACESFilmicToneMapping: 4
        },
        getDisposedCount: () => disposedCount
    };
}

function createMiniEventTarget(extra = {}) {
    const listeners = new Map();
    return Object.assign({
        addEventListener(type, fn) {
            if (!listeners.has(type)) listeners.set(type, new Set());
            listeners.get(type).add(fn);
        },
        removeEventListener(type, fn) {
            if (listeners.has(type)) listeners.get(type).delete(fn);
        },
        dispatch(type, ev = {}) {
            const set = listeners.get(type);
            if (!set) return;
            for (const fn of Array.from(set)) fn(ev);
        }
    }, extra);
}

function loadVmModules() {
    const mobileSrc = fs.readFileSync(path.join(ROOT, 'public/js/koinonia-mobile-controls.js'), 'utf8')
        .replace(/\bexport\s+(const|function|class)\s+/g, '$1 ');
    const rigSrc = fs.readFileSync(path.join(ROOT, 'public/js/koinonia-main-map-rig.js'), 'utf8')
        .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];\s*$/gm, '')
        .replace(/\bexport\s+default\s+[\s\S]*?;$/m, '')
        .replace(/\bexport\s+(const|function|class)\s+/g, '$1 ');
    const avatarSrc = fs.readFileSync(path.join(ROOT, 'public/js/koinonia-avatar.js'), 'utf8');
    const dawnbreakSrc = fs.readFileSync(path.join(ROOT, 'public/js/koinonia-dawnbreak-3d.js'), 'utf8')
        .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];\s*$/gm, '')
        .replace(/\bexport\s+default\s+KoinoniaDawnbreak3D;\s*$/m, '')
        .replace(/\bexport\s+(const|function|class)\s+/g, '$1 ');

    const winTarget = createMiniEventTarget({
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 2
    });
    const docTarget = createMiniEventTarget({ hidden: false });

    const sandbox = {
        window: winTarget,
        globalThis: null,
        document: docTarget,
        console,
        Math,
        Date,
        Number,
        String,
        Array,
        Object,
        Set,
        Map,
        Float32Array,
        performance: { now: () => Date.now() },
        DEFAULT_THREE: null,
        buildScenicHorizonBackdrop: () => ({
            group: { children: [], traverse() {} },
            update() {},
            dispose() {}
        }),
        sampleOceanWaveHeight: () => 0.08
    };
    sandbox.globalThis = sandbox.window;

    vm.runInNewContext(avatarSrc, sandbox, { filename: 'koinonia-avatar.js' });
    vm.runInNewContext(mobileSrc, sandbox, { filename: 'koinonia-mobile-controls.js' });
    vm.runInNewContext(rigSrc, sandbox, { filename: 'koinonia-main-map-rig.js' });
    vm.runInNewContext(dawnbreakSrc, sandbox, { filename: 'koinonia-dawnbreak-3d.js' });

    return {
        window: sandbox.window,
        document: sandbox.document,
        KoinoniaMobileControls: sandbox.window.KoinoniaMobileControls,
        KoinoniaMainMapRig: sandbox.window.KoinoniaMainMapRig,
        KoinoniaDawnbreak3D: sandbox.window.KoinoniaDawnbreak3D
    };
}

test('v201 — Dawnbreak 5 Biomes, Overworld Map, Lighter Season 1 & Joystick/HUD Fixes', async (t) => {
    await t.test('1. Joystick idle-center (0,0), zero drift on release/cancel/blur & orbit drag ignores joystick', () => {
        const { window: win, document: doc, KoinoniaMainMapRig, KoinoniaDawnbreak3D } = loadVmModules();
        const { THREE } = createThreeMock();

        const makeClassList = () => {
            const set = new Set();
            return {
                add: (c) => set.add(c),
                remove: (c) => set.delete(c),
                toggle: (c, f) => (f ? set.add(c) : set.delete(c)),
                has: (c) => set.has(c)
            };
        };

        const knobEl = { style: {}, classList: makeClassList() };
        const joyEl = createMiniEventTarget({
            style: { setProperty(k, v) { this[k] = v; } },
            classList: makeClassList(),
            getBoundingClientRect: () => ({ left: 20, top: 700, width: 112, height: 112 }),
            setPointerCapture() {},
            closest: (sel) => (sel.includes('data-kdb-joy') || sel.includes('.kdb-joy-pad') ? joyEl : null)
        });
        const canvasEl = createMiniEventTarget({
            closest: () => null
        });
        const overlayEl = createMiniEventTarget({
            querySelector: (sel) => {
                if (sel.includes('data-kdb-joy-knob')) return knobEl;
                if (sel.includes('data-kdb-joy')) return joyEl;
                return null;
            },
            querySelectorAll: () => [],
            remove() {}
        });

        const engine = new KoinoniaDawnbreak3D.DawnbreakMissionEngine({
            THREE,
            dayDef: catalog.getSeasonDay(1),
            unlockedRoles: ['navigator']
        });
        engine.initScene({ canvas: canvasEl, width: 390, height: 844 });
        engine.overlayEl = overlayEl;
        engine._bindEvents();

        // At idle: knob is dead-center (0.0px, 0.0px, 0) and zero drift after 1.5s
        assert.equal(knobEl.style.transform, 'translate3d(0.0px, 0.0px, 0)');
        assert.equal(engine.input.moveX, 0);
        assert.equal(engine.input.moveZ, 0);
        const idleX = engine.playerPos.x;
        const idleZ = engine.playerPos.z;
        for (let i = 0; i < 60; i += 1) engine.step(0.025);
        assert.equal(engine.playerPos.x, idleX, 'Player must not drift X at idle');
        assert.equal(engine.playerPos.z, idleZ, 'Player must not drift Z at idle');

        // Pointer down on joystick: moves knob & sets input; second pointer ignored
        joyEl.dispatch('pointerdown', { pointerId: 11, clientX: 110, clientY: 756, preventDefault() {}, stopPropagation() {} });
        assert.ok(engine.input.moveX > 0.5);
        joyEl.dispatch('pointermove', { pointerId: 99, clientX: 20, clientY: 756 });
        assert.ok(engine.input.moveX > 0.5, 'Unrelated pointerId must be ignored');

        // Pointer up on window (finger dragged outside ring & released): zeroes input & snaps knob to center
        win.dispatch('pointerup', { pointerId: 11 });
        assert.equal(engine.input.moveX, 0);
        assert.equal(engine.input.moveZ, 0);
        assert.equal(knobEl.style.transform, 'translate3d(0.0px, 0.0px, 0)');

        // Blur & visibilitychange also unconditionally zero active joystick
        joyEl.dispatch('pointerdown', { pointerId: 12, clientX: 110, clientY: 756, preventDefault() {}, stopPropagation() {} });
        assert.ok(engine.input.moveX > 0.5);
        win.dispatch('blur', {});
        assert.equal(engine.input.moveX, 0);
        assert.equal(engine.input.moveZ, 0);

        joyEl.dispatch('pointerdown', { pointerId: 13, clientX: 110, clientY: 756, preventDefault() {}, stopPropagation() {} });
        doc.hidden = true;
        doc.dispatch('visibilitychange', {});
        assert.equal(engine.input.moveX, 0);
        assert.equal(engine.input.moveZ, 0);

        // Orbit drag strictly ignores pointer starting inside joystick
        const rig = KoinoniaMainMapRig.createMainMapCameraRig({ canvas: canvasEl, windowObj: win });
        const azBefore = rig.targetAzimuth;
        rig.handlePointerDown({ pointerId: 20, clientX: 76, clientY: 756, target: joyEl });
        rig.handlePointerMove({ pointerId: 20, clientX: 160, clientY: 756 });
        assert.equal(rig.targetAzimuth, azBefore, 'Orbit rig must ignore pointer starting inside joystick');
        assert.equal(rig.state.dragging, false);

        rig.dispose();
        engine.dispose();
    });

    await t.test('2. Top-left HUD card responsive containment CSS (no mobile portrait overflow)', () => {
        const css = fs.readFileSync(path.join(ROOT, 'public/css/ember-haven-3d.css'), 'utf8');
        assert.ok(css.includes('max-width: min(230px, calc(100vw - 178px))'), 'Portrait HUD card must cap width cleanly');
        assert.ok(css.includes('.kdb-hud-stats') && css.includes('flex-wrap: wrap'), 'Stats chips must wrap cleanly inside card');
        assert.ok(css.includes('.kdb-joy-pad') && css.includes('align-items: center') && css.includes('justify-content: center'), 'Joystick pad must flex-center knob');
        assert.ok(css.includes('.kdb-joy-knob') && css.includes('transform: translate3d(0px, 0px, 0)'), 'Joystick knob must rest at translate3d(0,0,0)');
    });

    await t.test('3. Interactive 30-Day Archipelago Overworld Map modal renders all 30 nodes across 5 regions', () => {
        const ehSrc = fs.readFileSync(path.join(ROOT, 'public/js/ember-haven-3d.js'), 'utf8');
        assert.ok(ehSrc.includes('buildDawnbreakOverworldMapHtml('), 'Overworld map builder must exist');
        assert.ok(ehSrc.includes('data-eh-dawnbreak-select-day='), 'Interactive day node click target must exist');
        assert.ok(ehSrc.includes('data-eh-dawnbreak-view='), 'Map/List view toggle must exist');
        assert.ok(ehSrc.includes('data-eh-db-drawer="1"'), 'Selected Mission Drawer must exist');

        // Verify all 5 region labels appear in the SVG overworld map
        assert.ok(ehSrc.includes('Harbor Port &amp; Docks'));
        assert.ok(ehSrc.includes('Open Sea &amp; Lighthouse Channel'));
        assert.ok(ehSrc.includes('Highland Switchback Ridge'));
        assert.ok(ehSrc.includes('Crystal Coral Reef Lagoon'));
        assert.ok(ehSrc.includes('Sunspire Terraced Town'));

        // Verify all 30 day coordinates (1..30) are plotted in NODE_POS
        for (let d = 1; d <= 30; d += 1) {
            const re = new RegExp(`\\b${d}:\\s*\\[\\d+,\\s*\\d+\\]`);
            assert.ok(re.test(ehSrc), `Overworld map NODE_POS missing coordinate for Day ${d}`);
        }
    });

    await t.test('4. All 5 diverse non-circular 3D biomes mount, carry custom avatar, run 2.0s cleanly & .dispose()', () => {
        const { KoinoniaDawnbreak3D } = loadVmModules();
        const customAvatar = {
            robeColor: 'ocean-teal',
            hairStyle: 'wavy',
            hairColor: 'espresso',
            skinTone: 'tone-3',
            accessory: 'guitar'
        };
        const biomeSampleDays = [
            { day: 1, expectedRegion: 'harbor_port', expectBoat: false },
            { day: 7, expectedRegion: 'open_sea_voyage', expectBoat: true },
            { day: 8, expectedRegion: 'mountain_ridge', expectBoat: false },
            { day: 19, expectedRegion: 'coral_lagoon', expectBoat: false },
            { day: 30, expectedRegion: 'spire_terraces', expectBoat: false }
        ];

        for (const sample of biomeSampleDays) {
            const { THREE, getDisposedCount } = createThreeMock();
            const dayDef = catalog.getSeasonDay(sample.day);
            assert.equal(dayDef.region, sample.expectedRegion);

            const engine = new KoinoniaDawnbreak3D.DawnbreakMissionEngine({
                THREE,
                dayDef,
                unlockedRoles: ['navigator', 'builder', 'light_bearer', 'peacemaker'],
                avatarConfig: customAvatar,
                displayName: 'I Am Loved'
            });
            engine.initScene({ canvas: {}, width: 390, height: 844 });

            assert.equal(engine.region, sample.expectedRegion);
            assert.equal(engine.isBoatMode, sample.expectBoat);
            if (sample.expectBoat) {
                assert.ok(engine.boatGroup && engine.boatSailMesh, 'open_sea_voyage must build playable sailboat');
            }
            if (sample.expectedRegion === 'mountain_ridge') {
                assert.ok(engine.waterfallMesh, 'mountain_ridge must include cascading waterfall');
            }
            if (sample.expectedRegion === 'coral_lagoon') {
                assert.ok(engine.coralInstancedMesh && engine.coralInstancedMesh.isInstancedMesh, 'coral_lagoon must include InstancedMesh coral');
                assert.ok(engine.fishMeshes.length > 0, 'coral_lagoon must include schooling fish');
            }

            // Verify custom avatar carry-over
            assert.equal(engine.avatarConfig.robeColor, 'ocean-teal');
            assert.equal(engine.avatarConfig.accessory, 'guitar');
            assert.equal(engine.displayName, 'I Am Loved');
            assert.equal(engine.renderer.opts.preserveDrawingBuffer, false);

            // Run 2.0s (40 steps * 0.05s) with movement input cleanly
            engine.input.moveZ = -1;
            for (let i = 0; i < 40; i += 1) engine.step(0.05);
            assert.ok(engine.elapsedSec >= 1.99);

            engine.dispose();
            assert.equal(engine.disposed, true);
            assert.ok(getDisposedCount() > 10, `${sample.expectedRegion} dispose() must release geometries & materials`);
        }
    });

    await t.test('5. Lighter Season 1 catalog (optional Peace moment, traits, API accepts anchorPrayerUsed: false) & v201 parity', async () => {
        assert.equal(catalog.SEASON_TITLE, 'Dawnbreak: Harbor Crew');
        assert.equal(catalog.SEASON_REGIONS.length, 5);
        assert.equal(catalog.SEASON_DAYS.length, 30);

        const traits = new Set();
        const regionsSeen = new Set();
        for (const d of catalog.SEASON_DAYS) {
            assert.ok(d.region && catalog.SEASON_REGION_KEYS.has(d.region), `Day ${d.day} must have a valid region`);
            assert.ok(typeof d.characterTrait === 'string' && d.characterTrait.length > 0, `Day ${d.day} must have a characterTrait`);
            traits.add(d.characterTrait);
            regionsSeen.add(d.region);
        }
        assert.equal(regionsSeen.size, 5);
        assert.ok(traits.has('Friendship') && traits.has('Teamwork') && traits.has('Responsibility') && traits.has('Trustworthiness'));

        // API accepts completion WITHOUT anchorPrayerUsed (optional Moment of Peace)
        const db = new sqlite3.Database(':memory:');
        await dbRun(db, 'PRAGMA foreign_keys = ON');
        await dbRun(db, 'CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, email TEXT, affiliation_type TEXT, account_tier TEXT, qr_code TEXT, created_at TEXT)');
        await dbRun(db, 'CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, password TEXT, permissions TEXT, youth_id INTEGER)');
        await dbRun(db, 'CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, event_date TEXT, time_start TEXT, venue TEXT, prereg_title TEXT, site_other TEXT)');
        await dbRun(db, 'CREATE TABLE small_groups (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, leader_id INTEGER, co_leader_id INTEGER)');
        await dbRun(db, 'CREATE TABLE attendance (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER, event_id INTEGER, status TEXT, check_in_time TEXT)');
        await dbRun(db, 'CREATE TABLE small_group_members (id INTEGER PRIMARY KEY AUTOINCREMENT, group_id INTEGER, youth_id INTEGER)');
        await dbRun(db, 'CREATE TABLE point_transactions (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER, points INTEGER, reason TEXT, created_at TEXT)');
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);

        const tables = (await dbAll(db, "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%'")).map((r) => r.name);
        assert.equal(tables.length, 28, 'Must keep exact 28 koinonia_* SQLite tables');

        const youthId = (await dbRun(db, "INSERT INTO youth (name, email, affiliation_type, account_tier) VALUES ('V201 Tester', 'v201@example.com', 'member', 'verified')")).lastID;
        const app = express();
        app.use(express.json());
        const authObj = { userId: 1, youthId, username: 'youth', permissions: [], member: { id: youthId, name: 'V201 Tester', affiliation_type: 'member' } };
        const requireAuth = (req, _res, next) => { req.auth = authObj; req.user = { id: 1, youthId, youth_id: youthId, username: 'youth' }; next(); };
        const coopManager = coopMod.createEmberHavenCoopManager();
        mountKoinoniaRoutes(app, { db, dbGet: (s, p) => dbGet(db, s, p), dbAll: (s, p) => dbAll(db, s, p), dbRun: (s, p) => dbRun(db, s, p), requireAuth, idempotencyGuard: (_q, _s, n) => n(), loadAuthorizationContext: async () => authObj, logActivity: () => {}, awardLifePoints: async () => 0 });
        mountKoinoniaPublicRoutes(app, { db, dbGet: (s, p) => dbGet(db, s, p), dbAll: (s, p) => dbAll(db, s, p), dbRun: (s, p) => dbRun(db, s, p), requireAuth, loadOptionalAuthorizationContext: async () => authObj, coopManager, getLiveMemberPresenceEntries: () => [], logActivity: () => {} });

        const server = await new Promise((r) => { const sv = app.listen(0, '127.0.0.1', () => r(sv)); });
        const baseUrl = 'http://127.0.0.1:' + server.address().port;
        try {
            const getRes = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak`);
            assert.equal(getRes.status, 200);
            const getBody = await getRes.json();
            assert.equal(getBody.regions.length, 5);
            assert.equal(getBody.days.length, 30);

            const compRes = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/days/1/complete`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ elapsedMs: 11000 })
            });
            assert.equal(compRes.status, 200, 'Completion without anchorPrayerUsed must succeed');
            const compBody = await compRes.json();
            assert.equal(compBody.ok, true);
            assert.equal(compBody.highestCompletedDay, 1);
        } finally {
            if (coopManager && coopManager.dispose) coopManager.dispose();
            await new Promise((r) => server.close(r));
            await new Promise((r) => db.close(r));
        }

        // SW, HTML & FAQ v201 parity
        const sw = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
        assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v201'"));
        assert.ok(sw.includes('staleWhileRevalidateStatic'));
        assert.ok(fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8').includes('?v=201'));
        assert.ok(fs.readFileSync(path.join(ROOT, 'public/play.html'), 'utf8').includes('?v=201'));
        assert.ok(fs.readFileSync(path.join(ROOT, 'public/play-join.html'), 'utf8').includes('?v=201'));
        assert.ok(fs.readFileSync(path.join(ROOT, 'lib/help-faq.js'), 'utf8').includes('growth-koinonia-v201-dawnbreak-overworld-biomes'));
        assert.ok(fs.readFileSync(path.join(ROOT, 'public/faq/index.html'), 'utf8').includes('Synced · v201'));
    });
});
