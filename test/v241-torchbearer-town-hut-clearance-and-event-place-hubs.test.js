'use strict';

/**
 * FOG Portal v241 — Zero Nipa Hut / Tree Overlaps on Main Island Map,
 * Bridge-Connected "Torchbearer Town" Extension Island,
 * Real-Life FOG Event Place Hubs (Explainer + Video Placeholder/Embed + Live Upcoming Events
 * + Latest-to-Oldest Event Highlights Gallery & Zoomable Lightbox) & Full fog-portal-v241 Parity
 *
 * test/v241-torchbearer-town-hut-clearance-and-event-place-hubs.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const express = require('express');
const sqlite3 = require('sqlite3');

const fsp = fs.promises;
const ROOT = path.resolve(__dirname, '..');

const { initEmberHavenSchema } = require(path.join(ROOT, 'lib', 'ember-haven-schema'));
const { initKoinoniaSchema, DEFAULT_KOINONIA_PLACES } = require(path.join(ROOT, 'lib', 'koinonia-schema'));
const {
    validateAndBuildExplainerVideo,
    formatTime12h,
    resolveCanonicalPlaceSlug
} = require(path.join(ROOT, 'lib', 'koinonia-place-hubs'));
const { mountKoinoniaRoutes } = require(path.join(ROOT, 'routes', 'koinonia'));
const { mountKoinoniaPublicRoutes } = require(path.join(ROOT, 'routes', 'koinonia-public'));
const { FAQ_ASSET_VERSION } = require(path.join(ROOT, 'lib', 'help-faq'));

function runSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function allSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
    });
}

function getSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || null)));
    });
}

function closeDb(db) {
    return new Promise((resolve) => db.close(() => resolve()));
}

function httpJson(baseUrl, method, urlPath, { body = null, headers = {} } = {}) {
    return new Promise((resolve, reject) => {
        const u = new URL(urlPath, baseUrl);
        const payload = body !== null ? JSON.stringify(body) : null;
        const req = http.request({
            method,
            hostname: u.hostname,
            port: u.port,
            path: u.pathname + u.search,
            headers: {
                ...(payload !== null ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
                ...headers
            }
        }, (res) => {
            let raw = '';
            res.setEncoding('utf8');
            res.on('data', (c) => { raw += c; });
            res.on('end', () => {
                let json = null;
                try { json = JSON.parse(raw); } catch (_err) {}
                resolve({ status: res.statusCode, headers: res.headers, text: raw, json });
            });
        });
        req.on('error', reject);
        if (payload !== null) req.write(payload);
        req.end();
    });
}

// ============================================================================
// Mock Three.js VM Harness for public/js/koinonia-world-map.js
// ============================================================================
function loadWorldMapInVm(worldMapSource) {
    let disposedCount = 0;

    class Vec3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        setScalar(s) { this.x = s; this.y = s; this.z = s; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        clone() { return new Vec3(this.x, this.y, this.z); }
    }
    class Euler {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; this.order = 'XYZ'; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    }
    class Matrix4 { constructor() { this.elements = new Float32Array(16); } }
    class Color {
        constructor(hex = 0xffffff) { this.hex = hex; }
        setHex(hex) { this.hex = hex; return this; }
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
        setX(i, v) { this.array[i * this.itemSize] = v; }
        setZ(i, v) { this.array[i * this.itemSize + 2] = v; }
        setXYZ(i, x, y, z) {
            this.array[i * 3] = x;
            this.array[i * 3 + 1] = y;
            this.array[i * 3 + 2] = z;
        }
    }
    class BaseGeo {
        constructor(type) {
            this.type = type;
            this.userData = {};
            this.attributes = {
                position: new BufferAttribute(new Float32Array(30), 3)
            };
        }
        setAttribute(k, attr) { this.attributes[k] = attr; }
        computeVertexNormals() {}
        scale() { return this; }
        rotateX() { return this; }
        rotateY() { return this; }
        rotateZ() { return this; }
        dispose() { disposedCount += 1; }
    }
    class BaseMat {
        constructor(opts = {}) { Object.assign(this, opts); }
        dispose() { disposedCount += 1; }
    }
    class CanvasTexture {
        constructor(canvas) { this.canvas = canvas; this.offset = { x: 0, y: 0 }; }
        dispose() { disposedCount += 1; }
    }
    class Object3D {
        constructor() {
            this.name = '';
            this.children = [];
            this.parent = null;
            this.position = new Vec3();
            this.rotation = new Euler();
            this.scale = new Vec3(1, 1, 1);
            this.matrix = new Matrix4();
            this.userData = {};
            this.visible = true;
            this.castShadow = false;
            this.receiveShadow = false;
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
            if (o) o.parent = null;
            return this;
        }
        updateMatrix() {}
        traverse(fn) {
            fn(this);
            for (let i = 0; i < this.children.length; i += 1) {
                if (this.children[i] && typeof this.children[i].traverse === 'function') {
                    this.children[i].traverse(fn);
                }
            }
        }
        clone() {
            const c = new Object3D();
            c.geometry = this.geometry;
            c.material = this.material;
            return c;
        }
    }
    class Mesh extends Object3D {
        constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; }
    }
    class InstancedMesh extends Mesh {
        constructor(geometry, material, count) {
            super(geometry, material);
            this.count = count;
            this.matrices = new Array(count);
            this.instanceMatrix = { needsUpdate: false };
            this.instanceColor = { needsUpdate: false };
        }
        setMatrixAt(i, m) { this.matrices[i] = m; }
        setColorAt() {}
    }
    class Sprite extends Object3D {
        constructor(material) { super(); this.material = material; this.isSprite = true; }
    }
    class Points extends Object3D {
        constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; }
    }
    class PointLight extends Object3D {
        constructor(color, intensity, distance) { super(); this.color = color; this.intensity = intensity; this.distance = distance; }
    }
    class CatmullRomCurve3 { constructor(pts) { this.points = pts; } }

    const THREE = {
        SRGBColorSpace: 'srgb',
        DoubleSide: 2,
        AdditiveBlending: 2,
        Vector3: Vec3,
        Color,
        Object3D,
        Group: Object3D,
        Scene: Object3D,
        Mesh,
        InstancedMesh,
        Sprite,
        Points,
        PointLight,
        BufferAttribute,
        Float32BufferAttribute: BufferAttribute,
        BufferGeometry: class extends BaseGeo { constructor() { super('Buffer'); } },
        BoxGeometry: class extends BaseGeo { constructor() { super('Box'); } },
        CylinderGeometry: class extends BaseGeo { constructor() { super('Cylinder'); } },
        ConeGeometry: class extends BaseGeo { constructor() { super('Cone'); } },
        SphereGeometry: class extends BaseGeo { constructor() { super('Sphere'); } },
        CircleGeometry: class extends BaseGeo { constructor() { super('Circle'); } },
        RingGeometry: class extends BaseGeo { constructor() { super('Ring'); } },
        TorusGeometry: class extends BaseGeo { constructor() { super('Torus'); } },
        OctahedronGeometry: class extends BaseGeo { constructor() { super('Octahedron'); } },
        DodecahedronGeometry: class extends BaseGeo { constructor() { super('Dodecahedron'); } },
        IcosahedronGeometry: class extends BaseGeo { constructor() { super('Icosahedron'); } },
        TubeGeometry: class extends BaseGeo { constructor() { super('Tube'); } },
        CatmullRomCurve3,
        MeshStandardMaterial: BaseMat,
        MeshBasicMaterial: BaseMat,
        SpriteMaterial: BaseMat,
        PointsMaterial: BaseMat,
        CanvasTexture
    };

    const fakeCtx2d = {
        clearRect() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        quadraticCurveTo() {},
        arc() {},
        closePath() {},
        fill() {},
        stroke() {},
        fillRect() {},
        fillText() {},
        save() {},
        restore() {},
        measureText: (s) => ({ width: String(s || '').length * 14 }),
        createRadialGradient: () => ({ addColorStop() {} })
    };
    const fakeDoc = {
        createElement: () => ({ width: 0, height: 0, getContext: () => fakeCtx2d })
    };

    const transformed = worldMapSource
        .replace(/import\s+\*\s+as\s+THREE\s+from\s+['"][^'"]+['"];?/, '')
        .replace(/export\s+const\s+/g, 'const ')
        .replace(/export\s+function\s+/g, 'function ');

    const wrapped = `${transformed}
module.exports = {
    THREE,
    WORLD_LAYOUT_SPREAD,
    CAMPFIRE_SEAT_COUNT,
    CAMPFIRE_SEAT_RADIUS,
    ISLAND_WALK_RADIUS,
    DEFAULT_ARCHIPELAGO_PLACES,
    PUBLIC_GENERAL_DISTRICTS,
    getDistrictChipLabel,
    getLandmarkSignLabel,
    createArchipelagoWorld,
    buildTorchbearerTownLandmark,
    syncArchipelagoLandmarks,
    buildCampfireSeatingCircle,
    createPilgrimAvatar,
    createPlayerWalkerController,
    startWalkToPlace,
    updatePlayerWalk,
    stepFreeRoamWalker,
    isWalkableIslandPoint,
    getIslandGroundY,
    disposeObjectTree
};`;

    const sandbox = {
        THREE,
        document: fakeDoc,
        window: {},
        Math,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Map,
        Set,
        Float32Array,
        RegExp,
        console,
        module: { exports: {} },
        exports: {}
    };
    vm.runInNewContext(wrapped, sandbox, { filename: 'koinonia-world-map.vm.js' });
    return {
        ...sandbox.module.exports,
        getDisposedCount: () => disposedCount
    };
}

// ============================================================================
// Isolated Test DB + Express Sandbox
// ============================================================================
async function createV241Sandbox() {
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v241-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const db = new sqlite3.Database(dbPath);
    await runSql(db, 'PRAGMA foreign_keys = ON');

    await runSql(db, `CREATE TABLE youth (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        age INTEGER,
        email TEXT,
        mobile TEXT,
        address TEXT,
        qr_code TEXT,
        account_tier TEXT DEFAULT 'Regular Attendee',
        affiliation_type TEXT DEFAULT 'fog_member',
        home_community_name TEXT,
        home_site_id INTEGER,
        home_site_other TEXT,
        life_points INTEGER DEFAULT 0
    )`);
    await runSql(db, `CREATE TABLE sites (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL
    )`);
    await runSql(db, `CREATE TABLE events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        event_date TEXT NOT NULL,
        time_start TEXT,
        venue TEXT,
        site_id INTEGER,
        site_other TEXT,
        prereg_title TEXT,
        description TEXT,
        additional_info TEXT,
        poster TEXT,
        prereg_banner TEXT,
        event_points INTEGER DEFAULT 10,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )`);
    await runSql(db, `CREATE TABLE event_photos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id INTEGER NOT NULL,
        url TEXT NOT NULL,
        caption TEXT,
        sort_order INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )`);
    await runSql(db, `CREATE TABLE pre_registrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        youth_id INTEGER NOT NULL,
        event_id INTEGER NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(youth_id, event_id)
    )`);
    await runSql(db, `CREATE TABLE attendance (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        youth_id INTEGER NOT NULL,
        event_id INTEGER NOT NULL,
        checked_in_at TEXT DEFAULT CURRENT_TIMESTAMP
    )`);

    await initEmberHavenSchema(db);
    await initKoinoniaSchema(db);
    // Run idempotently a second time to verify PRAGMA table_info column guards & seed idempotency
    await initKoinoniaSchema(db);

    const authByCookie = new Map();
    const app = express();
    app.use(express.json());

    const loadOptionalAuthorizationContext = async (req) => {
        const rawCookie = String((req.headers && req.headers.cookie) || '');
        const match = rawCookie.match(/fog_test_auth=([^;]+)/);
        if (!match) return null;
        return authByCookie.get(match[1]) || null;
    };
    const requireAuth = async (req, res, next) => {
        const ctx = await loadOptionalAuthorizationContext(req);
        if (!ctx) return res.status(401).json({ ok: false, error: 'Authentication required.' });
        req.auth = ctx;
        return next();
    };

    mountKoinoniaRoutes(app, {
        db,
        requireAuth,
        idempotencyGuard: (_req, _res, next) => next(),
        getManilaTime: () => '2026-12-31 16:00:00'
    });
    mountKoinoniaPublicRoutes(app, {
        db,
        requireAuth,
        loadOptionalAuthorizationContext,
        getManilaTime: () => '2026-12-31 16:00:00'
    });

    const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    return {
        db,
        tmpDir,
        baseUrl,
        registerSession(token, authObj) {
            authByCookie.set(token, authObj);
            return `fog_test_auth=${token}`;
        },
        async cleanup() {
            await new Promise((resolve) => server.close(() => resolve()));
            await closeDb(db);
            await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
        }
    };
}

// ============================================================================
// TEST 1: Zero Nipa Hut / Tree Overlap & Torchbearer Town Bridge Geometry Proof
// ============================================================================
test('v241 — 1. Zero Nipa Hut / Tree Overlaps (placementAudit.overlapCount === 0), Torchbearer Town Bridge Crossing & GPU Dispose', async () => {
    const worldMapSrc = await fsp.readFile(path.join(ROOT, 'public', 'js', 'koinonia-world-map.js'), 'utf8');
    const wm = loadWorldMapInVm(worldMapSrc);

    // Preserve core campfire geometry constants
    assert.equal(wm.CAMPFIRE_SEAT_COUNT, 12, 'CAMPFIRE_SEAT_COUNT must remain 12');
    assert.equal(wm.CAMPFIRE_SEAT_RADIUS, 4.45, 'CAMPFIRE_SEAT_RADIUS must remain 4.45');

    // Verify Torchbearer Town is present in DEFAULT_ARCHIPELAGO_PLACES & PUBLIC_GENERAL_DISTRICTS
    const tbMemberPlace = wm.DEFAULT_ARCHIPELAGO_PLACES.find((p) => p.slug === 'torchbearer-town');
    const tbPublicPlace = wm.PUBLIC_GENERAL_DISTRICTS.find((p) => p.slug === 'torchbearer-town');
    assert.ok(tbMemberPlace, 'torchbearer-town must be in DEFAULT_ARCHIPELAGO_PLACES');
    assert.ok(tbPublicPlace, 'torchbearer-town must be in PUBLIC_GENERAL_DISTRICTS');
    assert.equal(wm.getDistrictChipLabel(tbMemberPlace), 'Torchbearer');
    assert.equal(wm.getLandmarkSignLabel(tbMemberPlace), 'Torchbearer Town');

    const scene = new wm.THREE.Scene();
    const islandGroup = new wm.THREE.Group();
    scene.add(islandGroup);

    const worldCtx = wm.createArchipelagoWorld({ scene, islandGroup });
    assert.ok(worldCtx.placementAudit, 'worldCtx.placementAudit must be exported');
    assert.equal(worldCtx.placementAudit.overlapCount, 0, `Expected 0 tree/structure overlaps, found ${worldCtx.placementAudit.overlapCount}`);
    assert.equal(worldCtx.placementAudit.overlaps.length, 0);
    assert.ok(worldCtx.placementAudit.trees.length >= 30, 'Island must still have lush collision-free foliage');

    // Independent mathematical verification across EVERY structure (incl. both Nipa huts & Torchbearer Town) and EVERY corridor
    const nipaEast = worldCtx.placementAudit.structures.find((s) => s.id === 'nipa_pavilion_east');
    const nipaWest = worldCtx.placementAudit.structures.find((s) => s.id === 'nipa_pavilion_west');
    const tbStruct = worldCtx.placementAudit.structures.find((s) => s.id === 'torchbearer-town');
    const plazaStruct = worldCtx.placementAudit.structures.find((s) => s.id === 'central_plaza');
    assert.ok(nipaEast && nipaEast.clearanceRadius >= nipaEast.structureRadius + 2.1);
    assert.ok(nipaWest && nipaWest.clearanceRadius >= nipaWest.structureRadius + 2.1);
    assert.ok(tbStruct && tbStruct.clearanceRadius >= tbStruct.structureRadius + 2.1);
    assert.ok(plazaStruct && plazaStruct.structureRadius >= 6.8);

    const segDist = (px, pz, ax, az, bx, bz) => {
        const dx = bx - ax;
        const dz = bz - az;
        const lenSq = dx * dx + dz * dz;
        const u = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq)) : 0;
        return Math.hypot(px - (ax + dx * u), pz - (az + dz * u));
    };

    for (const tree of worldCtx.placementAudit.trees) {
        for (const st of worldCtx.placementAudit.structures) {
            const d = Math.hypot(tree.x - st.x, tree.z - st.z);
            assert.ok(
                d >= st.clearanceRadius - 1e-6,
                `Tree #${tree.index} at (${tree.x},${tree.z}) overlaps ${st.id} (dist=${d.toFixed(2)} < ${st.clearanceRadius})`
            );
        }
        for (const cor of worldCtx.placementAudit.corridors) {
            const d = segDist(tree.x, tree.z, cor.ax, cor.az, cor.bx, cor.bz);
            assert.ok(
                d >= cor.clearanceHalfWidth - 1e-6,
                `Tree #${tree.index} at (${tree.x},${tree.z}) blocks corridor ${cor.id} (dist=${d.toFixed(2)} < ${cor.clearanceHalfWidth})`
            );
        }
    }

    // Verify Torchbearer Town extension island & bridge exist and landmark mounts cleanly
    assert.ok(worldCtx.torchbearerTownGroup && worldCtx.torchbearerTownGroup.userData.isTorchbearerTownIsland);
    assert.ok(worldCtx.torchbearerBridge && worldCtx.torchbearerBridge.userData.isTorchbearerTownBridge);

    wm.syncArchipelagoLandmarks(worldCtx, {
        places: wm.DEFAULT_ARCHIPELAGO_PLACES,
        mirrorData: {},
        unlockedRelics: [],
        treeStage: 2
    });
    const tbLandmark = worldCtx.landmarkGroupsBySlug.get('torchbearer-town');
    assert.ok(tbLandmark && tbLandmark.userData.isTorchbearerTownPavilion, 'Torchbearer Town Pavilion landmark must mount on sync');

    // Verify player walker smoothly crosses the bridge from Burning Bush plaza onto Torchbearer Town!
    assert.equal(wm.isWalkableIslandPoint(21.8, 3.6), true, 'Bridge west entrance must be walkable');
    assert.equal(wm.isWalkableIslandPoint(25.3, 4.2), true, 'Bridge midpoint over water must be walkable');
    assert.equal(wm.isWalkableIslandPoint(28.8, 4.8), true, 'Bridge east entrance must be walkable');
    assert.equal(wm.isWalkableIslandPoint(24.0 * wm.WORLD_LAYOUT_SPREAD, 4.0 * wm.WORLD_LAYOUT_SPREAD), true, 'Torchbearer Town square must be walkable');
    assert.ok(wm.getIslandGroundY(25.3, 4.2) > 0.72, 'Bridge deck should arch gently over water');

    const seating = wm.buildCampfireSeatingCircle(wm.THREE);
    assert.equal(seating.seats.length, 12);
    const avatar = wm.createPilgrimAvatar({ name: 'Mika', isSelf: true, seated: true });
    const walker = wm.createPlayerWalkerController({ avatar, seat0: seating.seats[0], parentGroup: islandGroup });

    let arrivedAt = null;
    const walkMeta = wm.startWalkToPlace(walker, tbMemberPlace, {
        onArrive: (pl) => { arrivedAt = pl; }
    });
    assert.equal(walkMeta.mode, 'walking');
    assert.equal(walkMeta.usesBridge, true, 'Walking to Torchbearer Town must route across its footbridge');

    for (let step = 0; step < 120 && !arrivedAt; step += 1) {
        wm.updatePlayerWalk(walker, 0.05, step * 0.05);
    }
    assert.ok(arrivedAt && arrivedAt.slug === 'torchbearer-town', 'Player walker must arrive cleanly in Torchbearer Town');
    assert.ok(avatar.group.position.x > 29.0, 'Arrived player must stand on Torchbearer Town extension island');

    // Verify free-roam walking works inside Torchbearer Town
    const moved = wm.stepFreeRoamWalker(walker, 1, 0, 0.08, 1.0);
    assert.equal(moved, true);
    assert.ok(avatar.group.position.x > 31.8);

    // Verify 100% GPU resource disposal
    const disposedBefore = wm.getDisposedCount();
    walker.dispose();
    seating.dispose();
    worldCtx.dispose();
    wm.disposeObjectTree(islandGroup);
    assert.ok(wm.getDisposedCount() > disposedBefore + 20, 'GPU dispose() must clean up Torchbearer Town, bridge, and island geometry/materials');
});

// ============================================================================
// TEST 2: Event Place Hub Showcase API, Video Validation, Pre-Reg & Gallery Order
// ============================================================================
test('v241 — 2. Real-Life Event Place Hub Showcase API, Strict Video URL Validation, Latest->Oldest Gallery, Zero PII & Exact 31 koinonia_* Tables', async () => {
    const sb = await createV241Sandbox();
    try {
        // 2A. Exact 31 koinonia_* SQLite tables preserved (+ coop_chat_audit_logs intact)
        const koinoniaTables = await allSql(
            sb.db,
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC"
        );
        assert.equal(koinoniaTables.length, 31, `Expected exact 31 koinonia_* tables, got ${koinoniaTables.length}`);
        const auditTbl = await getSql(sb.db, "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'coop_chat_audit_logs'");
        assert.ok(auditTbl, 'coop_chat_audit_logs must remain intact');

        // Verify torchbearer-town seeded cleanly
        assert.equal(DEFAULT_KOINONIA_PLACES.length, 10);
        const tbRow = await getSql(sb.db, "SELECT slug, name, event_keywords, explainer_video_url FROM koinonia_places WHERE slug = 'torchbearer-town'");
        assert.ok(tbRow, 'torchbearer-town must be seeded in koinonia_places');
        assert.match(tbRow.event_keywords, /torchbearer/i);
        assert.equal(tbRow.explainer_video_url, '');

        // Seed members with PII tokens to assert zero PII leakage
        const mRes = await runSql(
            sb.db,
            `INSERT INTO youth (name, age, email, mobile, address, qr_code, account_tier)
             VALUES ('Klara Santos', 19, 'klara.secret@example.com', '09171234567', '77 Hidden Lane Cebu', 'QR-KLARA-1', 'Regular Attendee')`
        );
        const lRes = await runSql(
            sb.db,
            `INSERT INTO youth (name, age, email, mobile, address, qr_code, account_tier)
             VALUES ('Pastor Joel Cruz', 32, 'joel.lead@example.com', '09189998888', '88 Shepherd Rd Cebu', 'QR-JOEL-1', 'Committed Member')`
        );
        const memberCookie = sb.registerSession('member_v241', {
            userId: 101,
            youthId: mRes.lastID,
            username: 'klara_v241',
            permissions: [],
            isAdmin: false,
            isSuperadmin: false
        });
        const leaderCookie = sb.registerSession('leader_v241', {
            userId: 102,
            youthId: lRes.lastID,
            username: 'joel_lead_v241',
            permissions: ['manage_koinonia_features', 'access_events', 'edit_entries'],
            isAdmin: false,
            isSuperadmin: false
        });

        // Seed Sites + Portal Events (past & upcoming) + event_photos with distinct dates
        const siteRes = await runSql(sb.db, `INSERT INTO sites (name) VALUES ('IEC Pavilion Cebu')`);
        const tbUpcoming1 = await runSql(
            sb.db,
            `INSERT INTO events (name, event_date, time_start, venue, site_id, poster, created_at)
             VALUES ("Torchbearer's Time: Ignite Youth Rally", '2099-05-15', '17:30', 'Main Auditorium', ?, 'poster-tb-upcoming.jpg', '2026-12-01 09:00:00')`,
            [siteRes.lastID]
        );
        const tbPastOlder = await runSql(
            sb.db,
            `INSERT INTO events (name, event_date, time_start, venue, site_id, created_at)
             VALUES ("Torchbearer's Time: January Worship Night", '2025-01-20', '18:00', 'FOG Center', ?, '2025-01-10 09:00:00')`,
            [siteRes.lastID]
        );
        const tbPastMid = await runSql(
            sb.db,
            `INSERT INTO events (name, event_date, time_start, venue, site_id, poster, created_at)
             VALUES ("Torchbearer's Time: Summer Youth Rally", '2025-06-14', '16:00', 'FOG Center', ?, 'poster-summer.jpg', '2025-06-01 09:00:00')`,
            [siteRes.lastID]
        );
        const tbPastNewest = await runSql(
            sb.db,
            `INSERT INTO events (name, event_date, time_start, venue, site_id, created_at)
             VALUES ("Torchbearer's Time: Harvest Worship Night", '2026-11-28', '18:30', 'IEC Pavilion', ?, '2026-11-15 09:00:00')`,
            [siteRes.lastID]
        );
        const gigUpcoming = await runSql(
            sb.db,
            `INSERT INTO events (name, event_date, time_start, venue, created_at)
             VALUES ('Saturday GiG · Joyful Praise', '2099-04-12', '15:00', 'FOG Center Hall', '2026-12-05 10:00:00')`
        );
        const sportsUpcoming = await runSql(
            sb.db,
            `INSERT INTO events (name, event_date, time_start, venue, created_at)
             VALUES ('FOG Sports Fest Basketball & Pickleball', '2099-06-20', '08:00', 'Cebu Sports Gym', '2026-12-06 10:00:00')`
        );

        // Deliberately insert event_photos out of chronological order + include a raw data: URL that must be skipped!
        await runSql(
            sb.db,
            `INSERT INTO event_photos (event_id, url, caption, created_at) VALUES
             (?, '/uploads/tb-jan-1.jpg', 'January Worship Opening', '2025-01-21 10:00:00'),
             (?, '/uploads/tb-nov-early.jpg', 'November Stage Setup', '2026-11-29 09:00:00'),
             (?, '/uploads/tb-nov-latest.jpg', 'November Finale Praise', '2026-11-29 15:30:00'),
             (?, 'data:image/png;base64,iVBORw0KGgoAAAANS', 'Must be rejected Base64', '2026-11-30 12:00:00')`,
            [tbPastOlder.lastID, tbPastNewest.lastID, tbPastNewest.lastID, tbPastNewest.lastID]
        );
        await runSql(
            sb.db,
            `INSERT INTO event_photos (event_id, url, caption, created_at) VALUES
             (?, '/uploads/gig-highlight.jpg', 'Saturday GiG Fellowship', '2026-12-10 14:00:00'),
             (?, '/uploads/sports-fest-hoops.jpg', 'Sports Fest Finals', '2026-12-12 14:00:00')`,
            [gigUpcoming.lastID, sportsUpcoming.lastID]
        );

        // 2B. GET /api/koinonia/places/torchbearer-town/showcase (Authenticated)
        const tbShowRes = await httpJson(sb.baseUrl, 'GET', '/api/koinonia/places/torchbearer-town/showcase', {
            headers: { cookie: memberCookie }
        });
        assert.equal(tbShowRes.status, 200);
        assert.equal(tbShowRes.json.ok, true);
        assert.equal(tbShowRes.json.video.hasVideo, false);
        assert.match(tbShowRes.json.video.placeholderTitle, /Coming Soon/i);
        assert.match(tbShowRes.json.explainer.headline, /Torchbearer/i);
        assert.equal(tbShowRes.json.canEditVideo, false);

        // Upcoming events matched, 12-hour AM/PM formatted, zero PII
        assert.equal(tbShowRes.json.upcomingEvents.length, 1);
        assert.equal(tbShowRes.json.upcomingEvents[0].id, tbUpcoming1.lastID);
        assert.equal(tbShowRes.json.upcomingEvents[0].eventTime12h, '5:30 PM');
        assert.equal(tbShowRes.json.upcomingEvents[0].preRegistered, false);
        assert.equal(tbShowRes.json.upcomingEvents[0].posterUrl, `/api/events/${tbUpcoming1.lastID}/media/poster`);

        // Gallery sorted strictly LATEST -> OLDEST (2099 poster -> 2026-11-28 latest -> 2026-11-28 earlier -> 2025-06-14 poster -> 2025-01-20)
        const gallery = tbShowRes.json.galleryPhotos;
        assert.ok(gallery.length >= 4, 'Must include uploaded photos and poster fallbacks');
        assert.equal(gallery.some((g) => String(g.url).startsWith('data:')), false, 'Must never return Base64 data URLs');
        for (let i = 1; i < gallery.length; i += 1) {
            assert.ok(
                gallery[i - 1].eventDate >= gallery[i].eventDate,
                `Gallery must be sorted latest to oldest: ${gallery[i - 1].eventDate} >= ${gallery[i].eventDate}`
            );
        }
        // Within same date (2026-11-28), newer created_at comes before earlier created_at
        const novPhotos = gallery.filter((g) => g.eventDate === '2026-11-28');
        assert.equal(novPhotos.length, 2);
        assert.equal(novPhotos[0].url, '/uploads/tb-nov-latest.jpg');
        assert.equal(novPhotos[1].url, '/uploads/tb-nov-early.jpg');

        // Zero PII anywhere in payload
        const rawText = tbShowRes.text;
        for (const pii of ['klara.secret@example.com', '09171234567', '77 Hidden Lane', 'joel.lead@example.com', 'QR-KLARA-1']) {
            assert.equal(rawText.includes(pii), false, `Showcase payload must NEVER leak PII: ${pii}`);
        }

        // 2C. Check saturday-gig alias & sports-fest-grounds showcases
        const gigRes = await httpJson(sb.baseUrl, 'GET', '/api/koinonia/places/saturday-gig/showcase', {
            headers: { cookie: memberCookie }
        });
        assert.equal(gigRes.status, 200);
        assert.equal(gigRes.json.place.canonicalSlug, 'saturday_gig_plaza');
        assert.equal(gigRes.json.upcomingEvents.length, 1);
        assert.equal(gigRes.json.upcomingEvents[0].eventTime12h, '3:00 PM');
        assert.equal(gigRes.json.galleryPhotos[0].url, '/uploads/gig-highlight.jpg');

        const sfRes = await httpJson(sb.baseUrl, 'GET', '/api/koinonia/places/sports-fest-grounds/showcase', {
            headers: { cookie: memberCookie }
        });
        assert.equal(sfRes.status, 200);
        assert.equal(sfRes.json.upcomingEvents.length, 1);
        assert.equal(sfRes.json.upcomingEvents[0].eventTime12h, '8:00 AM');
        assert.equal(sfRes.json.galleryPhotos[0].url, '/uploads/sports-fest-hoops.jpg');

        // 2D. Public Guest Showcase Endpoint (Zero PII, no auth required)
        const pubRes = await httpJson(sb.baseUrl, 'GET', '/api/koinonia/public/places/torchbearer-town/showcase');
        assert.equal(pubRes.status, 200);
        assert.equal(pubRes.json.ok, true);
        assert.equal(pubRes.json.canEditVideo, false);
        assert.equal(pubRes.json.upcomingEvents.length, 1);
        assert.equal(pubRes.text.includes('klara.secret@example.com'), false);

        // 2E. 1-Tap Idempotent Pre-Registration inside Event Hub
        const pr1 = await httpJson(
            sb.baseUrl,
            'POST',
            `/api/koinonia/places/torchbearer-town/events/${tbUpcoming1.lastID}/preregister`,
            { headers: { cookie: memberCookie }, body: {} }
        );
        assert.equal(pr1.status, 200);
        assert.equal(pr1.json.preRegistered, true);
        assert.equal(pr1.json.alreadyRegistered, false);

        const pr2 = await httpJson(
            sb.baseUrl,
            'POST',
            `/api/koinonia/places/torchbearer-town/events/${tbUpcoming1.lastID}/preregister`,
            { headers: { cookie: memberCookie }, body: {} }
        );
        assert.equal(pr2.status, 200);
        assert.equal(pr2.json.preRegistered, true);
        assert.equal(pr2.json.alreadyRegistered, true, 'Repeat 1-tap pre-registration must be idempotent');

        const preRegRows = await allSql(
            sb.db,
            `SELECT * FROM pre_registrations WHERE youth_id = ? AND event_id = ?`,
            [mRes.lastID, tbUpcoming1.lastID]
        );
        assert.equal(preRegRows.length, 1, 'Must never duplicate pre_registrations rows');

        // 2F. Leader Video URL Config RBAC + Strict Validation
        // Non-leader blocked with 403
        const memberPut = await httpJson(sb.baseUrl, 'PUT', '/api/koinonia/places/torchbearer-town', {
            headers: { cookie: memberCookie },
            body: { explainer_video_url: 'https://youtu.be/dQw4w9WgXcQ' }
        });
        assert.equal(memberPut.status, 403);

        // Leader submitting javascript:alert(1) rejected with HTTP 400 INVALID_VIDEO_URL
        const xssPut = await httpJson(sb.baseUrl, 'PUT', '/api/koinonia/places/torchbearer-town', {
            headers: { cookie: leaderCookie },
            body: { explainer_video_url: 'javascript:alert(1)' }
        });
        assert.equal(xssPut.status, 400);
        assert.equal(xssPut.json.code, 'INVALID_VIDEO_URL');

        // Leader submitting data: URI rejected with HTTP 400 INVALID_VIDEO_URL
        const dataPut = await httpJson(sb.baseUrl, 'PUT', '/api/koinonia/places/torchbearer-town', {
            headers: { cookie: leaderCookie },
            body: { explainer_video_url: 'data:text/html,<script>alert(1)</script>' }
        });
        assert.equal(dataPut.status, 400);
        assert.equal(dataPut.json.code, 'INVALID_VIDEO_URL');

        // Leader saves valid https://youtu.be/... link
        const validPut = await httpJson(sb.baseUrl, 'PUT', '/api/koinonia/places/torchbearer-town', {
            headers: { cookie: leaderCookie },
            body: { explainer_video_url: 'https://youtu.be/dQw4w9WgXcQ' }
        });
        assert.equal(validPut.status, 200);
        assert.equal(validPut.json.ok, true);
        assert.equal(validPut.json.video.hasVideo, true);
        assert.equal(validPut.json.video.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1');

        // Subsequent showcase reflects live embed URL + preRegistered: true
        const afterVidRes = await httpJson(sb.baseUrl, 'GET', '/api/koinonia/places/torchbearer-town/showcase', {
            headers: { cookie: memberCookie }
        });
        assert.equal(afterVidRes.status, 200);
        assert.equal(afterVidRes.json.video.hasVideo, true);
        assert.equal(afterVidRes.json.video.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1');
        assert.equal(afterVidRes.json.upcomingEvents[0].preRegistered, true);

        // Unit checks on helper edge cases
        assert.equal(validateAndBuildExplainerVideo('/uploads/welcome-clip.mp4').embedType, 'video');
        assert.equal(validateAndBuildExplainerVideo('/uploads/../etc/passwd.mp4').ok, false);
        assert.equal(validateAndBuildExplainerVideo('https://vimeo.com/123456789').provider, 'vimeo');
        assert.equal(formatTime12h('00:15'), '12:15 AM');
        assert.equal(formatTime12h('13:45'), '1:45 PM');
        assert.equal(resolveCanonicalPlaceSlug('saturday-gig'), 'saturday_gig_plaza');
    } finally {
        await sb.cleanup();
    }
});

// ============================================================================
// TEST 3: Event Place Hub UI, Lightbox, Leader Controls & Full v241 Parity Proof
// ============================================================================
test('v241 — 3. Sunlit Event Hub UI & Lightbox Contracts, v241 SW/FAQ Parity, Exact 3 Obby ESM Imports & v189 CSS Guardrail', async () => {
    const [
        engineJs,
        engineCss,
        swJs,
        indexHtml,
        playHtml,
        obbyCoreJs,
        faqHtml
    ] = await Promise.all([
        fsp.readFile(path.join(ROOT, 'public', 'js', 'ember-haven-3d.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'sw.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'index.html'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'play.html'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'js', 'koinonia-obby-core.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'faq', 'index.html'), 'utf8')
    ]);

    // 3A. Event Place Hub UI hooks & strict escapeHtml() + delegated data-* handlers
    assert.ok(engineJs.includes('data-eh-hub-explainer="1"'), 'Must render About This Gathering explainer section');
    assert.ok(engineJs.includes('data-eh-hub-video-placeholder="1"'), 'Must render sunlit Explainer Video Coming Soon placeholder');
    assert.ok(engineJs.includes('data-eh-hub-video-player="iframe"'), 'Must render responsive video iframe embed when configured');
    assert.ok(engineJs.includes('data-eh-hub-video-player="video"'), 'Must render native HTML5 video player for /uploads/ clips');
    assert.ok(engineJs.includes('data-eh-hub-prereg='), 'Must render 1-Tap Pre-Register button');
    assert.ok(engineJs.includes('data-eh-hub-gallery="1"'), 'Must render Latest -> Oldest Event Highlights Gallery');
    assert.ok(engineJs.includes('data-eh-hub-lightbox-open='), 'Must support opening Zoomable Photo Lightbox');
    assert.ok(engineJs.includes('data-eh-hub-lightbox-step="-1"') && engineJs.includes('data-eh-hub-lightbox-step="1"'), 'Lightbox must support Previous/Next navigation');
    assert.ok(engineJs.includes('data-eh-hub-lightbox-close="1"'), 'Lightbox must support Close action');
    assert.ok(engineJs.includes('data-eh-place-hub-form='), 'Leader Controls Places tab must include Event Hub Video & Keywords editor');
    assert.ok(engineJs.includes('data-eh-hub-open-video-editor='), 'Leaders must have quick Edit Video Link shortcut inside Place Hub');
    assert.equal(engineJs.includes('preserveDrawingBuffer: true'), false, 'Must NEVER enable preserveDrawingBuffer: true');

    // 3B. Exact 3 top-level static ESM imports in koinonia-obby-core.js
    const topImports = obbyCoreJs.match(/^import\s+.+$/gm) || [];
    assert.equal(topImports.length, 3, `Expected exact 3 top-level static ESM imports in koinonia-obby-core.js, found ${topImports.length}`);

    // 3C. Full v241 Parity & zero stale ?v=240 references
    assert.ok(swJs.includes("const CACHE_NAME = 'fog-portal-v241';"), 'sw.js must use fog-portal-v241');
    assert.ok(swJs.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v241';"), 'sw.js must use fog-portal-media-v241');
    assert.equal(swJs.includes('?v=240'), false, 'sw.js must have zero stale ?v=240 refs');
    assert.equal(indexHtml.includes('?v=240'), false, 'public/index.html must have zero stale ?v=240 refs');
    assert.equal(playHtml.includes('?v=240'), false, 'public/play.html must have zero stale ?v=240 refs');
    assert.equal(FAQ_ASSET_VERSION, '241');
    assert.ok(faqHtml.includes('Synced · v241 / Current Portal Features'), 'public/faq/index.html must reflect Synced · v241');
    assert.ok(faqHtml.includes('Torchbearer Town'), 'FAQ must include Torchbearer Town guide');
    assert.ok(faqHtml.includes('Real-Life FOG Event Place Hubs'), 'FAQ must include Real-Life FOG Event Place Hubs guide');

    // 3D. v189 CSS Guardrail intact: NO margin-left: auto after @media (orientation: landscape) and (max-height: 540px)
    const landscapeIdx = engineCss.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landscapeIdx > 0, 'v189 landscape media query must exist');
    const afterLandscape = engineCss.slice(landscapeIdx);
    assert.equal(afterLandscape.includes('margin-left: auto;'), false, 'v189 CSS guardrail: no margin-left: auto after landscape 540px media query');
    assert.ok(engineCss.includes('.eh-hub-video-placeholder'), 'v241 Event Hub CSS must be defined');
    assert.ok(engineCss.includes('.eh-hub-lightbox'), 'v241 Photo Lightbox CSS must be defined');
});
