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
const { mergeGuestIntoMember, createGuestSession } = require('../lib/koinonia-guest');
const { mountKoinoniaRoutes } = require('../routes/koinonia');
const { mountKoinoniaPublicRoutes } = require('../routes/koinonia-public');
const coopMod = require('../lib/ember-haven-coop');
const catalog = require('../lib/koinonia-season-catalog');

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
        }
        add(child) { this.children.push(child); return this; }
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
            Mesh, InstancedMesh, Points, FogExp2,
            HemisphereLight: Light, DirectionalLight: Light,
            WebGLRenderer, BackSide: 1, DoubleSide: 2
        },
        getDisposedCount: () => disposedCount
    };
}

function loadDawnbreakModuleInVm() {
    const srcPath = path.resolve(__dirname, '..', 'public', 'js', 'koinonia-dawnbreak-3d.js');
    let code = fs.readFileSync(srcPath, 'utf8');
    // Strip ES module imports/exports for clean Node VM execution
    code = code
        .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];\s*$/gm, '')
        .replace(/\bexport\s+default\s+KoinoniaDawnbreak3D;\s*$/m, '')
        .replace(/\bexport\s+(const|function|class)\s+/g, '$1 ');
    const sandbox = {
        window: {},
        console,
        Math,
        Date,
        Number,
        String,
        Array,
        Object,
        Set,
        Float32Array,
        DEFAULT_THREE: null,
        buildScenicHorizonBackdrop: () => ({
            group: { children: [], traverse() {} },
            update() {},
            dispose() {}
        }),
        sampleOceanWaveHeight: () => 0,
        triggerControlFeedback: () => {},
        updateJoystickVisuals: () => {}
    };
    vm.runInNewContext(code, sandbox, { filename: 'koinonia-dawnbreak-3d.js' });
    return sandbox.window.KoinoniaDawnbreak3D;
}

test('v199 — Season 1: Dawnbreak ("Abide & Rebuild") 30-Day Saga', async (t) => {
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

    const youthId = (await dbRun(db, "INSERT INTO youth (name, email, affiliation_type, account_tier) VALUES ('Dawn Tester', 'dawn@example.com', 'member', 'verified')")).lastID;
    const permMap = { youth: [], leader: ['manage_koinonia_features'] };
    const buildAuth = (r) => r === 'guest' ? null : { userId: 1, youthId, username: r, permissions: permMap[r] || [], member: { id: youthId, name: 'Dawn Tester', affiliation_type: 'member' } };

    const app = express();
    app.use(express.json());
    const requireAuth = (req, res, next) => {
        const a = buildAuth(String(req.headers['x-test-role'] || 'youth'));
        if (!a) return res.status(401).json({ ok: false });
        req.auth = a;
        req.user = { id: 1, youthId, youth_id: youthId, username: a.username };
        next();
    };
    const loadOpt = async (req) => buildAuth(String(req.headers['x-test-role'] || 'guest'));
    const coopManager = coopMod.createEmberHavenCoopManager();
    mountKoinoniaRoutes(app, { db, dbGet: (s, p) => dbGet(db, s, p), dbAll: (s, p) => dbAll(db, s, p), dbRun: (s, p) => dbRun(db, s, p), requireAuth, idempotencyGuard: (_q, _s, n) => n(), loadAuthorizationContext: loadOpt, logActivity: () => {}, awardLifePoints: async () => 0 });
    mountKoinoniaPublicRoutes(app, { db, dbGet: (s, p) => dbGet(db, s, p), dbAll: (s, p) => dbAll(db, s, p), dbRun: (s, p) => dbRun(db, s, p), requireAuth, loadOptionalAuthorizationContext: loadOpt, coopManager, getLiveMemberPresenceEntries: () => [], logActivity: () => {} });

    const server = await new Promise((r) => { const sv = app.listen(0, '127.0.0.1', () => r(sv)); });
    const baseUrl = 'http://127.0.0.1:' + server.address().port;

    try {
        await t.test('1. 30-day catalog integrity: 4 acts, 4 roles, 4 Co-Op ops, God-centered prayers & zero Taglish', () => {
            assert.equal(catalog.SEASON_SLUG, 'jan-2027-dawnbreak');
            assert.equal(catalog.SEASON_DAYS.length, 30);
            assert.equal(catalog.SEASON_WEEKS.length, 4);
            assert.equal(catalog.SEASON_ROLES.length, 4);
            assert.equal(catalog.SEASON_SKY_PHASES.length, 4);

            const coopDays = catalog.SEASON_DAYS.filter((d) => d.mode === 'coop').map((d) => d.day);
            assert.deepEqual(coopDays, [7, 14, 21, 30]);

            const roleUnlocks = catalog.SEASON_DAYS.filter((d) => d.roleUnlocked).map((d) => [d.day, d.roleUnlocked]);
            assert.deepEqual(roleUnlocks, [[1, 'navigator'], [8, 'builder'], [15, 'light_bearer'], [22, 'peacemaker']]);

            const taglishPattern = /\b(po|opo|kuya|ate|barkada|tara|laban|salamat|mabuhay|naman|talaga|grabe|ayos|charot)\b/i;
            for (let i = 0; i < catalog.SEASON_DAYS.length; i += 1) {
                const d = catalog.SEASON_DAYS[i];
                assert.equal(d.day, i + 1);
                assert.ok(Array.isArray(d.anchorPrayers) && d.anchorPrayers.length >= 3, `Day ${d.day} needs >= 3 anchor prayers`);
                assert.ok(d.anchorPrayers.some((p) => /\b(Lord|Jesus)\b/i.test(p)), `Day ${d.day} prayers must be God-centered`);
                const combined = [d.title, d.objectiveLabel, d.reflectionLine, d.hangoutPrompt, ...d.anchorPrayers].join(' ');
                assert.equal(taglishPattern.test(combined), false, `Day ${d.day} must be 100% International English (zero Taglish)`);
            }
            assert.ok(/never a holiness score/i.test(catalog.SEASON_PASTORAL_NOTE));
        });

        await t.test('2. Additive schema (28 koinonia_* tables) + atomic Guest->Member merge without LP inflation', async () => {
            const tables = (await dbAll(db, "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%' ORDER BY name ASC")).map((r) => r.name);
            assert.equal(tables.length, 30, `Expected 28 koinonia_* tables, got ${tables.length}`);
            assert.ok(tables.includes('koinonia_season_progress'));

            const guestSession = await createGuestSession(db, { displayName: 'DawnGst' });
            const guestCookie = `koinonia_guest_sid=${guestSession.rawToken}`;
            const completeRes = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/days/1/complete`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Cookie: guestCookie, 'x-test-role': 'guest' },
                body: JSON.stringify({ anchorPrayerUsed: true, elapsedMs: 12000 })
            });
            assert.equal(completeRes.status, 200);
            const completeBody = await completeRes.json();
            assert.equal(completeBody.highestCompletedDay, 1);

            const mergeRes = await mergeGuestIntoMember(db, { rawGuestToken: guestSession.rawToken, youthId });
            assert.equal(mergeRes.ok, true);
            assert.equal(mergeRes.seasonProgressMigrated, 1);

            const memberRow = await dbGet(db, "SELECT highest_completed_day, unlocked_roles_json FROM koinonia_season_progress WHERE season_slug = 'jan-2027-dawnbreak' AND youth_id = ?", [youthId]);
            assert.equal(memberRow.highest_completed_day, 1);
            assert.ok(JSON.parse(memberRow.unlocked_roles_json).includes('navigator'));

            const lpRows = await dbAll(db, 'SELECT * FROM point_transactions WHERE youth_id = ?', [youthId]);
            assert.equal(lpRows.length, 0, 'Guest->Member season merge must NOT inflate point_transactions');
        });

        await t.test('3. API sequential/daily/anti-spoof validation, Playtest Unlock All & v197 feature gating', async () => {
            // v201: Optional Moment of Peace — completing with anchorPrayerUsed: false succeeds (200)
            const noPrayer = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/days/1/complete`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-test-role': 'youth' },
                body: JSON.stringify({ anchorPrayerUsed: false, elapsedMs: 12000 })
            });
            assert.equal(noPrayer.status, 200);
            assert.equal((await noPrayer.json()).ok, true);

            // Anti-spoof duration -> 400
            const tooFast = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/days/1/complete`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-test-role': 'youth' },
                body: JSON.stringify({ anchorPrayerUsed: true, elapsedMs: 800 })
            });
            assert.equal(tooFast.status, 400);
            assert.equal((await tooFast.json()).code, 'IMPLAUSIBLE_DURATION');

            // Free text rejected -> 400
            const freeText = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/days/1/complete`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-test-role': 'youth' },
                body: JSON.stringify({ anchorPrayerUsed: true, elapsedMs: 9000, message: 'hello' })
            });
            assert.equal(freeText.status, 400);
            assert.equal((await freeText.json()).code, 'FREE_TEXT_FORBIDDEN');

            // Day 2 locked on Day 1 calendar day
            const lockedDay2 = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/days/2/complete`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-test-role': 'youth' },
                body: JSON.stringify({ anchorPrayerUsed: true, elapsedMs: 12000 })
            });
            assert.equal(lockedDay2.status, 403);
            assert.equal((await lockedDay2.json()).code, 'DAY_LOCKED_DAILY');

            // Leader enables Playtest Unlock All (Days 1–30) under campaigns feature flag
            const putFlag = await fetch(`${baseUrl}/api/koinonia/settings/features`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'x-test-role': 'leader' },
                body: JSON.stringify({ features: { campaigns: { state: 'live', note: '', playtestUnlockAll: true } } })
            });
            assert.equal(putFlag.status, 200);

            // Now Day 30 Grand Finale can be playtested and unlocks all 4 roles + Keepsake Card
            const day30Res = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/days/30/complete`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-test-role': 'youth' },
                body: JSON.stringify({ anchorPrayerUsed: true, elapsedMs: 18500 })
            });
            assert.equal(day30Res.status, 200);
            const day30Body = await day30Res.json();
            assert.equal(day30Body.highestCompletedDay, 30);
            assert.deepEqual(day30Body.unlockedRoles, ['navigator', 'builder', 'light_bearer', 'peacemaker']);
            assert.equal(day30Body.currentSkyPhase.key, 'golden_sunrise');
            assert.equal(day30Body.lanternsAdded, 15);
            assert.ok(day30Body.communityGoal && day30Body.communityGoal.currentPoints >= 15);

            // v197 Feature Access gating: setting campaigns to coming_soon blocks non-leaders
            await fetch(`${baseUrl}/api/koinonia/settings/features`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'x-test-role': 'leader' },
                body: JSON.stringify({ features: { campaigns: { state: 'coming_soon', note: 'Launching Jan 2027' } } })
            });
            const gated = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak`, { headers: { 'x-test-role': 'youth' } });
            assert.equal(gated.status, 403);
            assert.equal((await gated.json()).code, 'FEATURE_UNAVAILABLE');
        });

        await t.test('4. Node VM 3D runtime across all 4 weekly environments, Quiet Anchor mechanic & clean .dispose()', () => {
            const db3d = loadDawnbreakModuleInVm();
            assert.ok(db3d && typeof db3d.DawnbreakMissionEngine === 'function');

            const sampleDays = [1, 8, 16, 30];
            const fogHexes = new Set();
            for (const dayNum of sampleDays) {
                const { THREE, getDisposedCount } = createThreeMock();
                const dayDef = catalog.getSeasonDay(dayNum);
                const engine = new db3d.DawnbreakMissionEngine({
                    THREE,
                    dayDef,
                    unlockedRoles: ['navigator', 'builder', 'light_bearer', 'peacemaker']
                });
                engine.initScene({ canvas: {}, width: 412, height: 915 });
                fogHexes.add(engine.palette.fogHex);

                // Verify InstancedMesh palms & Harbor Chapel stained-glass + Cross-Beacon exist
                assert.ok(engine.palmTrunksMesh && engine.palmTrunksMesh.isInstancedMesh);
                assert.ok(engine.palmCrownsMesh && engine.palmCrownsMesh.isInstancedMesh);
                assert.ok(engine.crossBeaconMesh);
                assert.ok(engine.emberPoints);
                assert.equal(engine.renderer.opts.preserveDrawingBuffer, false);

                // v201: Idle character stands completely still (zero auto-drift)
                if (dayNum === 1) {
                    const startX = engine.playerPos.x;
                    const startZ = engine.playerPos.z;
                    for (let i = 0; i < 30; i += 1) engine.step(0.05);
                    assert.equal(engine.playerPos.x, startX, 'Untouched character must not drift on X');
                    assert.equal(engine.playerPos.z, startZ, 'Untouched character must not drift on Z');
                }

                // Praying at Quiet Anchor restores Resolve, starts 2.5s golden ripple, and NEVER auto-wins
                const prayRes = engine.prayAtAnchor(0);
                assert.equal(prayRes.ok, true);
                assert.equal(engine.anchorPrayerUsed, true);
                assert.equal(engine.resolveLevel, 100);
                assert.equal(engine.prayerRippleTimer, 2.5);
                assert.equal(engine.completed, false, 'Quiet Anchor prayer must NEVER auto-win the mission');

                if (dayNum === 30) {
                    assert.ok(engine.botGroup, 'Day 30 Co-Op must spawn Pip the Bot');
                    assert.equal(engine.linkBeamMesh.visible, true, 'Anchor prayer links Pip the Bot lantern beam');
                }

                // Step frames & verify clean dispose
                engine.step(0.016);
                engine.dispose();
                assert.equal(engine.disposed, true);
                assert.ok(getDisposedCount() > 10, 'dispose() must release Three.js geometries, materials & renderer');
            }
            assert.equal(fogHexes.size, 4, 'All 4 weekly sky phases must have distinct atmospheric fog palettes');
        });

        await t.test('5. v199 SW precache, HTML scripts, Play Hub UI & FAQ parity', () => {
            const root = path.resolve(__dirname, '..');
            const sw = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');
            assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v214'"));
            assert.ok(sw.includes("'/js/koinonia-dawnbreak-3d.js?v=214'"));
            assert.ok(sw.includes('staleWhileRevalidateStatic'));

            const indexHtml = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
            const playHtml = fs.readFileSync(path.join(root, 'public/play.html'), 'utf8');
            assert.ok(indexHtml.includes('/js/koinonia-dawnbreak-3d.js?v=214'));
            assert.ok(playHtml.includes('/js/koinonia-dawnbreak-3d.js?v=214'));

            const eh = fs.readFileSync(path.join(root, 'public/js/ember-haven-3d.js'), 'utf8');
            assert.ok(eh.includes('data-eh-open-dawnbreak="1"'));
            assert.ok(eh.includes('openDawnbreakHub()'));
            assert.ok(eh.includes('playtest_unlock_all_campaigns'));

            const faq = fs.readFileSync(path.join(root, 'lib/help-faq.js'), 'utf8');
            assert.ok(faq.includes('growth-koinonia-v199-season1-dawnbreak'));
            assert.ok(fs.readFileSync(path.join(root, 'public/faq/index.html'), 'utf8').includes('v199'));
        });
    } finally {
        if (coopManager && coopManager.dispose) coopManager.dispose();
        await new Promise((r) => server.close(r));
        await new Promise((r) => db.close(r));
    }
});
