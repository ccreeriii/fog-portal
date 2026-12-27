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

function stripEsmToCommonJs(src) {
    return src
        .replace(/^\s*import\s+[^;]+;\s*$/gm, '')
        .replace(/\bexport\s+default\s+[^;]+;\s*$/gm, '')
        .replace(/\bexport\s+(const|let|var|function|class)\b/g, '$1');
}

function loadDawnbreakInVm(threeMock) {
    const mobileSrc = stripEsmToCommonJs(fs.readFileSync(path.join(ROOT, 'public/js/koinonia-mobile-controls.js'), 'utf8'));
    const rigSrc = stripEsmToCommonJs(fs.readFileSync(path.join(ROOT, 'public/js/koinonia-main-map-rig.js'), 'utf8'));
    const dbSrc = stripEsmToCommonJs(fs.readFileSync(path.join(ROOT, 'public/js/koinonia-dawnbreak-3d.js'), 'utf8'));

    const listeners = [];
    const windowObj = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 2,
        addEventListener(type, fn) { listeners.push({ target: 'window', type, fn }); },
        removeEventListener(type, fn) {
            const idx = listeners.findIndex((l) => l.target === 'window' && l.type === type && l.fn === fn);
            if (idx >= 0) listeners.splice(idx, 1);
        }
    };

    const sandbox = {
        DEFAULT_THREE: threeMock.THREE,
        THREE: threeMock.THREE,
        buildScenicHorizonBackdrop: () => ({ update() {}, dispose() {} }),
        sampleOceanWaveHeight: (x, z, t) => Math.sin(t * 2 + x * 0.2) * 0.2,
        window: windowObj,
        document: {
            hidden: false,
            addEventListener() {},
            removeEventListener() {}
        },
        navigator: { vibrate: () => true },
        performance: { now: () => Date.now() },
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: () => {},
        console,
        Math,
        Date,
        Set,
        Map,
        Array,
        Object,
        Number,
        String,
        Boolean,
        Float32Array,
        JSON
    };

    vm.createContext(sandbox);
    vm.runInContext(mobileSrc, sandbox, { filename: 'koinonia-mobile-controls.js' });
    vm.runInContext(rigSrc, sandbox, { filename: 'koinonia-main-map-rig.js' });
    vm.runInContext(dbSrc, sandbox, { filename: 'koinonia-dawnbreak-3d.js' });
    return {
        DawnbreakMissionEngine: sandbox.window.KoinoniaDawnbreak3D.DawnbreakMissionEngine,
        KoinoniaDawnbreak3D: sandbox.window.KoinoniaDawnbreak3D,
        createMainMapCameraRig: sandbox.window.KoinoniaMainMapRig.createMainMapCameraRig,
        renderProActionButtonsHtml: sandbox.window.KoinoniaMobileControls.renderProActionButtonsHtml,
        listeners
    };
}

// ============================================================================
// 1. Multi-Touch Joystick + Simultaneous Directional JUMP & DASH + Orbit Isolation
// ============================================================================
test('v202 (1): multi-touch directional JUMP & DASH preserves movement vector and orbit ignores HUD/buttons', () => {
    const mock = createThreeMock();
    const { DawnbreakMissionEngine, createMainMapCameraRig, renderProActionButtonsHtml } = loadDawnbreakInVm(mock);

    // Pro action buttons include touch-action:none
    const btnHtml = renderProActionButtonsHtml({ includeJump: true, includeDash: true });
    assert.match(btnHtml, /touch-action:none/);

    // Orbit rig ignores joystick, jump, dash, role, minimap buttons
    const rig = createMainMapCameraRig({ azimuth: 0.4, radius: 18 });
    const fakeEvent = (selectorHit) => ({
        pointerId: 7,
        clientX: 120,
        clientY: 200,
        target: { closest: (sel) => (sel.includes(selectorHit) ? {} : null) }
    });
    rig.handlePointerDown(fakeEvent('[data-kdb-jump]'));
    rig.handlePointerDown(fakeEvent('[data-kdb-dash]'));
    rig.handlePointerDown(fakeEvent('[data-kdb-joy]'));
    rig.handlePointerDown(fakeEvent('[data-kdb-minimap-toggle]'));
    assert.equal(rig.state.activePointers.size, 0, 'Orbit rig must never intercept pointers starting on game controls');

    // Dawnbreak directional jump preserves horizontal velocity & allows mid-air steering
    const day1 = catalog.getSeasonDay(1);
    const engine = new DawnbreakMissionEngine({ THREE: mock.THREE, dayDef: day1 });
    engine.initScene({ width: 390, height: 844 });
    engine.playerPos.x = -5.0;
    engine.playerPos.z = 2.0;
    engine.playerPos.y = 0.65;

    // Hold joystick to the right-forward while tapping JUMP
    engine.input.moveX = 0.8;
    engine.input.moveZ = -0.6;
    const jumped = engine.triggerJump();
    assert.equal(jumped, true, 'triggerJump should launch from walkable quay');
    assert.ok(engine.playerVelY > 7.5, 'Vertical velocity should be set on jump');
    const startX = engine.playerPos.x;
    const startZ = engine.playerPos.z;
    engine.step(0.04);
    assert.ok(engine.playerPos.x > startX + 0.15, 'Directional jump must preserve horizontal +X motion');
    assert.ok(engine.playerPos.z < startZ - 0.1, 'Directional jump must preserve horizontal -Z motion');
    assert.ok(engine.playerPos.y > 0.65, 'Avatar should be airborne after jumping');

    // Directional DASH immediately orients avatar & dashes along joystick vector
    engine.playerPos.y = 0.65;
    engine.playerVelY = 0;
    engine.input.moveX = -1.0;
    engine.input.moveZ = 0.0;
    const dashed = engine.triggerDash();
    assert.equal(dashed, true, 'triggerDash should succeed when off cooldown');
    assert.ok(engine.dashDirX < -0.9, 'Dash direction must follow joystick -X vector');
    assert.ok(Math.abs(engine.playerHeading - Math.atan2(engine.dashDirX, engine.dashDirZ)) < 0.05, 'Avatar must orient immediately along dash vector');

    // Verify Obby & Alpha Hub & Builders Bay & Sports Fest bind pointerdown for jump/dash/action
    const obbySrc = fs.readFileSync(path.join(ROOT, 'public/js/koinonia-obby-core.js'), 'utf8');
    const alphaSrc = fs.readFileSync(path.join(ROOT, 'public/js/koinonia-alpha-hub.js'), 'utf8');
    const bbSrc = fs.readFileSync(path.join(ROOT, 'public/js/koinonia-builders-bay.js'), 'utf8');
    const sfSrc = fs.readFileSync(path.join(ROOT, 'public/js/koinonia-sports-fest.js'), 'utf8');
    assert.match(obbySrc, /_lastJumpPtrAt/);
    assert.match(alphaSrc, /_lastJumpPtrAt[\s\S]*_lastDashPtrAt/);
    assert.match(bbSrc, /boundActionPointerDown/);
    assert.match(sfSrc, /boundActionPointerDown/);

    engine.dispose();
    rig.dispose();
});

// ============================================================================
// 2. Overworld SVG Map CSS Non-Collapsing Height & Keepsake Header Spacing
// ============================================================================
test('v202 (2): overworld map SVG has non-collapsing mobile height, r>=13 nodes & clean Keepsake spacing', () => {
    const css = fs.readFileSync(path.join(ROOT, 'public/css/ember-haven-3d.css'), 'utf8');
    const js = fs.readFileSync(path.join(ROOT, 'public/js/ember-haven-3d.js'), 'utf8');

    assert.match(css, /\.kdb-map-canvas,\s*\.kdb-overworld-map\s*\{[\s\S]*min-height:\s*300px;[\s\S]*height:\s*clamp\(300px,\s*44vh,\s*390px\);[\s\S]*flex-shrink:\s*0;/);
    assert.match(js, /class="eh-db-overworld-wrap kdb-map-canvas kdb-overworld-map"/);
    assert.match(js, /width="100%"\s+height="100%"\s+viewBox="0 0 760 430"\s+preserveAspectRatio="xMidYMid meet"/);
    assert.match(js, /const r = d\.mode === 'coop' \? 15 : 13\.5;/);
    // Clean block title for Keepsake card (no missing space between title and subtitle)
    assert.match(js, /<div class="eh-db-keepsake__title">🌅 Day-30 Dawnbreak Keepsake Card<\/div><small class="eh-db-keepsake__sub">Complete Day 30/);
});

// ============================================================================
// 3. Solid Wall AABB Collision, True Water Fall/Splash Respawn & Boat Mode
// ============================================================================
test('v202 (3): solid AABB walls block penetration, water fall triggers splash respawn, boat glides & bumps sea stacks', () => {
    const mock = createThreeMock();
    const { DawnbreakMissionEngine } = loadDawnbreakInVm(mock);

    // A) Harbor Port: Solid Warehouse AABB collision (-11.5, 3.0, 5.8x7.6 -> x in [-14.4, -8.6], z in [-0.8, 6.8])
    const harborEngine = new DawnbreakMissionEngine({ THREE: mock.THREE, dayDef: catalog.getSeasonDay(1) });
    harborEngine.initScene({ width: 960, height: 540 });
    assert.ok(harborEngine.solidColliders.length >= 5, 'Harbor should register solid building/crane/crate colliders');
    assert.ok(harborEngine.walkableZones.length >= 4, 'Harbor should register explicit walkable quay & pier zones');

    // Place player right outside warehouse east wall (-8.6) and walk West (-X) into it
    harborEngine.playerPos.x = -7.9;
    harborEngine.playerPos.y = 0.65;
    harborEngine.playerPos.z = 3.0;
    harborEngine.input.moveX = -1;
    harborEngine.input.moveZ = 0;
    for (let i = 0; i < 20; i += 1) harborEngine.step(0.03);
    assert.ok(harborEngine.playerPos.x >= -8.6 + 0.46, `Player must NOT penetrate warehouse wall (x=${harborEngine.playerPos.x})`);

    // B) Stepping off pier into open harbor water (x=5.0, z=2.0 is inside open water basin!) falls & splash-respawns
    harborEngine.playerPos.x = -2.0;
    harborEngine.playerPos.y = 0.65;
    harborEngine.playerPos.z = 2.0;
    harborEngine.input.moveX = 0;
    harborEngine.input.moveZ = 0;
    harborEngine.step(0.02); // record lastSafePos on west quay
    assert.equal(harborEngine.isOnWalkableSurface(5.0, 2.0), false, 'Open harbor basin must not be walkable');

    // Move into open water and simulate gravity fall
    harborEngine.playerPos.x = 5.0;
    harborEngine.playerPos.z = 2.0;
    harborEngine.playerPos.y = 0.65;
    harborEngine.playerVelY = 0;
    let splashed = false;
    for (let i = 0; i < 30; i += 1) {
        harborEngine.step(0.03);
        if (harborEngine.splashTimer > 0) {
            splashed = true;
            break;
        }
    }
    assert.equal(splashed, true, 'Stepping into open water must apply gravity and trigger water splash');
    assert.match(harborEngine.splashToastText, /Splashed into the harbor/);

    // Advance past 0.55s splash timer -> must respawn at lastSafePos
    for (let i = 0; i < 25; i += 1) harborEngine.step(0.03);
    assert.equal(harborEngine.splashTimer, 0);
    assert.ok(Math.abs(harborEngine.playerPos.x - harborEngine.lastSafePos.x) < 0.05, 'Must respawn at lastSafePos.x');
    assert.ok(Math.abs(harborEngine.playerPos.y - harborEngine.lastSafePos.y) < 0.05, 'Must respawn at lastSafePos.y');
    harborEngine.dispose();

    // C) Boat Mode (Day 7 open_sea_voyage): glides on waves & collides solidly with sea stacks
    const boatEngine = new DawnbreakMissionEngine({ THREE: mock.THREE, dayDef: catalog.getSeasonDay(7) });
    boatEngine.initScene({ width: 960, height: 540 });
    assert.equal(boatEngine.isBoatMode, true);
    assert.ok(boatEngine.solidColliders.length >= 8, 'Open Sea must register sea-stack & dock colliders');
    // Sea stack 0 is at (-17.5, 6.0) with width ~8.06 -> east edge ~ -13.47
    boatEngine.playerPos.x = -11.5;
    boatEngine.playerPos.z = 6.0;
    boatEngine.input.moveX = -1;
    boatEngine.input.moveZ = 0;
    for (let i = 0; i < 25; i += 1) boatEngine.step(0.03);
    assert.ok(boatEngine.playerPos.x > -13.5, `Boat must collide solidly with sea-stack (x=${boatEngine.playerPos.x})`);
    assert.equal(boatEngine.splashTimer, 0, 'Boat mode must glide on waves without splash respawn');
    boatEngine.dispose();
});

// ============================================================================
// 4. Active Crew Role Abilities, 3D Wayfinder Arrow, 1-Step Prompt & Mini-Map Radar
// ============================================================================
test('v202 (4): Crew Role abilities (Navigator trail, Builder lift, Light-Bearer glow, Peacemaker rally), Wayfinder, 1-Step HUD & Mini-Map + dispose', () => {
    const mock = createThreeMock();
    const { DawnbreakMissionEngine } = loadDawnbreakInVm(mock);

    const engine = new DawnbreakMissionEngine({
        THREE: mock.THREE,
        dayDef: catalog.getSeasonDay(1),
        unlockedRoles: ['navigator', 'builder', 'light_bearer', 'peacemaker']
    });
    engine.initScene({ width: 960, height: 540 });

    // 3D Wayfinder arrow & 1-step prompt
    assert.ok(engine.wayfinderArrowGroup, '3D Golden Wayfinder arrow must be created');
    assert.ok(engine.targetBeacons.length > 0 && engine.targetRings.length > 0, 'Targets must have vertical beacons and pulsing rings');
    const prompt1 = engine.getLiveStepPrompt();
    assert.ok(prompt1.includes('Step 1:'), `Expected 1-step prompt, got: ${prompt1}`);

    // Navigator: Golden Wayfinder Trail (8 breadcrumb meshes visible)
    const navRes = engine.activateRoleAbility();
    assert.equal(navRes.ok, true);
    assert.equal(navRes.role, 'navigator');
    assert.equal(engine.wayfinderTrailMeshes.filter((m) => m.visible).length, 8, 'Navigator ability must light 8 golden breadcrumb markers');

    // Builder: Crew Lift + golden aura
    engine.roleAbilityCooldown = 0;
    engine.switchRole('builder');
    const bldRes = engine.activateRoleAbility();
    assert.equal(bldRes.ok, true);
    assert.equal(engine.roleAuraMesh.visible, true);

    // Light-Bearer: Clarity Glow clears fog
    engine.roleAbilityCooldown = 0;
    engine.switchRole('light_bearer');
    const lbRes = engine.activateRoleAbility();
    assert.equal(lbRes.ok, true);
    assert.equal(engine.scene.fog.density, 0.0018);

    // Peacemaker: Team Rally
    engine.roleAbilityCooldown = 0;
    engine.switchRole('peacemaker');
    const pmRes = engine.activateRoleAbility();
    assert.equal(pmRes.ok, true);

    // Mini-map toggle
    assert.equal(engine.miniMapOpen, false);
    assert.equal(engine.toggleMiniMap(), true);
    assert.equal(engine.toggleMiniMap(), false);

    // Clean dispose
    const beforeDispose = mock.getDisposedCount();
    engine.dispose();
    assert.equal(engine.disposed, true);
    assert.ok(mock.getDisposedCount() > beforeDispose, 'dispose() must free Three.js geometries/materials');
});

// ============================================================================
// 5. Exact 30 koinonia_* Tables, Per-User Test Crew RBAC & fog-portal-v203 Parity
// ============================================================================
test('v202 (5): exact 30 koinonia_* tables, Per-User Test Crew RBAC, per-user playtest/preview isolation, feedback inbox & zero PII', async () => {
    const db = new sqlite3.Database(':memory:');
    await dbRun(db, 'PRAGMA foreign_keys = ON');
    await dbRun(db, `CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, affiliation_type TEXT, email TEXT, phone TEXT)`);
    await dbRun(db, `CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, event_date TEXT, time_start TEXT, venue TEXT, prereg_title TEXT, site_other TEXT)`);
    await dbRun(db, `CREATE TABLE attendance (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER, event_id INTEGER, status TEXT, date TEXT)`);
    await initEmberHavenSchema(db);
    await initKoinoniaSchema(db);

    const tables = await dbAll(db, "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%' ORDER BY name ASC");
    assert.equal(tables.length, 30, `Expected exactly 30 koinonia_* tables, got ${tables.length}`);
    assert.ok(tables.some((t) => t.name === 'koinonia_user_access'));
    assert.ok(tables.some((t) => t.name === 'koinonia_tester_feedback'));

    // Seed 3 members (1 admin, 1 tester youth, 1 ordinary youth) with email/phone PII to ensure ZERO PII leaks
    await dbRun(db, `INSERT INTO youth (id, name, affiliation_type, email, phone) VALUES (1, 'Pastor Leader', 'member', 'leader@secret.test', '09170000001')`);
    await dbRun(db, `INSERT INTO youth (id, name, affiliation_type, email, phone) VALUES (2, 'Alex Tester', 'youth', 'alex@secret.test', '09170000002')`);
    await dbRun(db, `INSERT INTO youth (id, name, affiliation_type, email, phone) VALUES (3, 'Jamie Ordinary', 'youth', 'jamie@secret.test', '09170000003')`);

    const AUTH_USERS = {
        admin: { userId: 101, youthId: 1, role: 'superadmin', permissions: ['manage_koinonia_features'] },
        tester: { userId: 102, youthId: 2, role: 'youth', permissions: [] },
        ordinary: { userId: 103, youthId: 3, role: 'youth', permissions: [] }
    };

    const app = express();
    app.use(express.json());
    const requireAuth = (req, res, next) => {
        const who = req.headers['x-test-user'];
        if (!who || !AUTH_USERS[who]) return res.status(401).json({ ok: false, error: 'Unauthorized' });
        req.auth = AUTH_USERS[who];
        return next();
    };
    const loadOptionalAuthorizationContext = async (req) => {
        const who = req.headers['x-test-user'];
        return (who && AUTH_USERS[who]) ? AUTH_USERS[who] : null;
    };

    mountKoinoniaRoutes(app, { db, requireAuth, idempotencyGuard: (_req, _res, next) => next(), coopMod });
    mountKoinoniaPublicRoutes(app, { db, requireAuth, loadOptionalAuthorizationContext, coopMod });

    const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const api = async (method, urlPath, user, body = undefined) => {
        const res = await fetch(`${baseUrl}${urlPath}`, {
            method,
            headers: {
                'Content-Type': 'application/json',
                ...(user ? { 'x-test-user': user } : {})
            },
            body: body !== undefined ? JSON.stringify(body) : undefined
        });
        const data = await res.json().catch(() => null);
        return { status: res.status, data };
    };

    try {
        // 1. Ordinary youth gets 403 on all leader tester moderation APIs and tester feedback submission
        assert.equal((await api('GET', '/api/koinonia/moderation/testers', 'ordinary')).status, 403);
        assert.equal((await api('PUT', '/api/koinonia/moderation/testers/2', 'ordinary', { scopes: { playtest_all_days: true } })).status, 403);
        assert.equal((await api('DELETE', '/api/koinonia/moderation/testers/2', 'ordinary')).status, 403);
        assert.equal((await api('GET', '/api/koinonia/moderation/tester-feedback', 'ordinary')).status, 403);
        assert.equal((await api('POST', '/api/koinonia/tester-feedback', 'ordinary', { area: 'dawnbreak', category: 'bug', message: 'Should be blocked' })).status, 403);

        // 2. Admin searches testers (?q=Alex) — ZERO email/phone PII returned
        const searchRes = await api('GET', '/api/koinonia/moderation/testers?q=Alex', 'admin');
        assert.equal(searchRes.status, 200);
        assert.equal(searchRes.data.candidates.length, 1);
        assert.deepEqual(Object.keys(searchRes.data.candidates[0]).sort(), ['affiliationType', 'name', 'youthId']);
        assert.equal(JSON.stringify(searchRes.data).includes('secret.test'), false, 'Zero email PII allowed');
        assert.equal(JSON.stringify(searchRes.data).includes('0917'), false, 'Zero phone PII allowed');

        // 3. Admin grants Alex Tester per-user scopes: playtest_all_days + test_dawnbreak + can_submit_feedback
        const grantRes = await api('PUT', '/api/koinonia/moderation/testers/2', 'admin', {
            scopes: { playtest_all_days: true, test_dawnbreak: true, can_submit_feedback: true },
            note: 'Weekend playtester'
        });
        assert.equal(grantRes.status, 200);
        assert.equal(grantRes.data.scopes.playtest_all_days, true);

        // 4. Admin sets campaigns to coming_soon (global playtestUnlockAll = false)
        const flagRes = await api('PUT', '/api/koinonia/settings/features', 'admin', {
            features: { campaigns: { state: 'coming_soon', note: 'Jan 2027', playtestUnlockAll: false } }
        });
        assert.equal(flagRes.status, 200);

        // 5. Ordinary youth is blocked (403) on coming_soon Dawnbreak, while Alex Tester CAN access & gets Days 1-30 unlocked!
        const ordSeason = await api('GET', '/api/koinonia/public/season/jan-2027-dawnbreak', 'ordinary');
        assert.equal(ordSeason.status, 403);
        const testerSeason = await api('GET', '/api/koinonia/public/season/jan-2027-dawnbreak', 'tester');
        assert.equal(testerSeason.status, 200);
        assert.equal(testerSeason.data.playtestUnlockAll, true, 'Per-user playtest_all_days must unlock all 30 days');
        assert.equal(testerSeason.data.days.every((d) => d.unlocked), true);

        // 6. Alex Tester STILL cannot access Admin write endpoints (403)
        assert.equal((await api('PUT', '/api/koinonia/settings/features', 'tester', { features: { campaigns: { state: 'live' } } })).status, 403);

        // 7. Hidden features are NEVER bypassed even with preview_coming_soon
        await api('PUT', '/api/koinonia/settings/features', 'admin', {
            features: { campaigns: { state: 'hidden', note: '' } }
        });
        assert.equal((await api('GET', '/api/koinonia/public/season/jan-2027-dawnbreak', 'tester')).status, 403);

        // 8. Alex Tester submits feedback; Admin lists & resolves it
        const fbRes = await api('POST', '/api/koinonia/tester-feedback', 'tester', {
            area: 'dawnbreak',
            category: 'controls',
            message: 'Multi-touch jump feels super smooth on iOS!'
        });
        assert.equal(fbRes.status, 201);
        const fbId = fbRes.data.id;
        assert.ok(fbId > 0);

        // Rejects message > 400 chars
        const longRes = await api('POST', '/api/koinonia/tester-feedback', 'tester', {
            area: 'dawnbreak',
            category: 'bug',
            message: 'a'.repeat(405)
        });
        assert.equal(longRes.status, 400);

        const listFb = await api('GET', '/api/koinonia/moderation/tester-feedback', 'admin');
        assert.equal(listFb.status, 200);
        assert.equal(listFb.data.items.length, 1);
        assert.equal(listFb.data.items[0].status, 'open');

        const resFb = await api('POST', `/api/koinonia/moderation/tester-feedback/${fbId}/resolve`, 'admin');
        assert.equal(resFb.status, 200);
        assert.equal(resFb.data.status, 'resolved');

        // 9. Admin revokes Alex Tester -> feedback submit now 403
        const delRes = await api('DELETE', '/api/koinonia/moderation/testers/2', 'admin');
        assert.equal(delRes.status, 200);
        assert.equal((await api('POST', '/api/koinonia/tester-feedback', 'tester', { area: 'general', category: 'idea', message: 'Revoked test' })).status, 403);
    } finally {
        await new Promise((r) => server.close(r));
        await new Promise((r) => db.close(r));
    }

    // 10. Release parity: fog-portal-v203 across sw.js, index.html, play.html, play-join.html, faq
    const sw = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
    const idx = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const play = fs.readFileSync(path.join(ROOT, 'public/play.html'), 'utf8');
    const join = fs.readFileSync(path.join(ROOT, 'public/play-join.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(ROOT, 'public/faq/index.html'), 'utf8');
    assert.match(sw, /fog-portal-v203/);
    assert.match(sw, /staleWhileRevalidateStatic/);
    assert.match(idx, /\?v=203/);
    assert.match(play, /\?v=203/);
    assert.match(join, /\?v=203/);
    assert.match(faqHtml, /\?v=203/);
});
