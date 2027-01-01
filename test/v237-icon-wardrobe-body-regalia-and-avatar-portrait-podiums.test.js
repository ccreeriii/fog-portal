'use strict';

/**
 * FOG Portal v237 — Visual Overhaul Phase 1:
 * Icon-First Wardrobe & SVG Thumbnail Engine, Layered Body-Worn Real-Life Role &
 * Lifetime Regalia (Zero New Tables), Custom Avatar Bust Portrait Podiums & Hero Dashboard,
 * and fog-portal-v246 Parity
 *
 * test/v237-icon-wardrobe-body-regalia-and-avatar-portrait-podiums.test.js
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const { Duplex } = require('node:stream');
const test = require('node:test');
const vm = require('node:vm');

const fsp = fs.promises;
const ROOT = path.resolve(__dirname, '..');

const {
    AVATAR_REGALIA_IDS,
    AVATAR_ALL_ROBE_COLORS,
    AVATAR_HAIR_STYLES,
    AVATAR_HAIR_COLORS,
    AVATAR_SKIN_TONES,
    AVATAR_ALL_ACCESSORIES,
    AVATAR_HEADWEAR_IDS,
    AVATAR_BACK_GEAR_IDS,
    AVATAR_AURA_IDS
} = require(path.join(ROOT, 'lib', 'koinonia-schema'));
const {
    REGALIA_CATALOG,
    SPARK_SHOP_CATALOG,
    isRealLifeUnbuyableItem
} = require(path.join(ROOT, 'lib', 'koinonia-unlocks'));
const KoinoniaAvatar = require(path.join(ROOT, 'public', 'js', 'koinonia-avatar.js'));
const KoinoniaAvatarIcons = require(path.join(ROOT, 'public', 'js', 'koinonia-avatar-icons.js'));
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require(path.join(ROOT, 'lib', 'help-faq'));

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

function closeDatabase(db) {
    return new Promise((resolve, reject) => {
        db.close((err) => (err ? reject(err) : resolve()));
    });
}

class MockSocket extends Duplex {
    constructor() {
        super({ highWaterMark: 4 * 1024 * 1024 });
        this.remoteAddress = '127.0.0.1';
        this.encrypted = false;
        this.chunks = [];
    }
    _read() {}
    _write(chunk, encoding, callback) {
        this.chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
        callback();
    }
    destroy() { return this; }
}

function dispatchExpressRequest(app, pathname, { method = 'GET', cookie, body, headers = {} } = {}) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const socket = new MockSocket();
        const req = new http.IncomingMessage(socket);
        req._read = () => {};
        req.method = method.toUpperCase();
        req.url = pathname;
        req.originalUrl = pathname;
        req.headers = { host: 'isolated.test' };
        for (const [k, v] of Object.entries(headers)) {
            req.headers[k.toLowerCase()] = v;
        }
        if (cookie) req.headers.cookie = cookie;

        let payloadBuf = null;
        if (body !== undefined) {
            payloadBuf = Buffer.from(JSON.stringify(body), 'utf8');
            req.headers['content-type'] = 'application/json';
            req.headers['content-length'] = String(payloadBuf.length);
        }

        const res = new http.ServerResponse(req);
        res.assignSocket(socket);

        const bodyBuffers = [];
        const originalWrite = res.write.bind(res);
        const originalEnd = res.end.bind(res);

        const finishResponse = () => {
            if (settled) return;
            settled = true;
            const buffer = Buffer.concat(bodyBuffers);
            const text = buffer.toString('utf8');
            let json = null;
            try { json = JSON.parse(text); } catch (_e) {}
            const responseHeaders = {};
            const rawHeaders = typeof res.getHeaders === 'function' ? res.getHeaders() : {};
            for (const [hk, hv] of Object.entries(rawHeaders)) {
                responseHeaders[hk.toLowerCase()] = hv;
            }
            resolve({ status: res.statusCode, headers: responseHeaders, json, text });
        };

        res.write = (chunk, encoding, callback) => {
            if (chunk) bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'));
            originalWrite(chunk, encoding, callback);
            return true;
        };
        res.end = (chunk, encoding, callback) => {
            if (chunk && typeof chunk !== 'function') bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'));
            const result = originalEnd(chunk, encoding, callback);
            finishResponse();
            return result;
        };
        res.once('finish', finishResponse);
        res.once('error', (err) => { if (!settled) { settled = true; reject(err); } });

        app(req, res, (err) => {
            if (!settled) {
                settled = true;
                if (err) reject(err);
                else { res.statusCode = 404; resolve({ status: 404, headers: {}, json: null, text: '' }); }
            }
        });

        setImmediate(() => {
            if (payloadBuf) req.push(payloadBuf);
            req.push(null);
        });
    });
}

function createMockThree() {
    let createdGeos = 0;
    let disposedGeos = 0;
    let createdMats = 0;
    let disposedMats = 0;

    class Vec3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        setScalar(s) { this.x = s; this.y = s; this.z = s; return this; }
        copy(other) { this.x = other.x; this.y = other.y; this.z = other.z; return this; }
    }
    class MockColor {
        constructor(hex = 0xffffff) { this.hex = hex; }
        setHex(hex) { this.hex = hex; return this; }
        set(val) { this.hex = val; return this; }
    }
    class Obj3D {
        constructor() {
            this.name = '';
            this.position = new Vec3();
            this.rotation = new Vec3();
            this.scale = new Vec3(1, 1, 1);
            this.children = [];
            this.parent = null;
            this.userData = {};
            this.visible = true;
        }
        add(...items) {
            for (const item of items) {
                if (!item) continue;
                item.parent = this;
                this.children.push(item);
            }
            return this;
        }
        remove(...items) {
            for (const item of items) {
                const idx = this.children.indexOf(item);
                if (idx >= 0) {
                    this.children.splice(idx, 1);
                    item.parent = null;
                }
            }
            return this;
        }
        traverse(cb) {
            cb(this);
            for (const child of this.children) {
                if (child && typeof child.traverse === 'function') child.traverse(cb);
            }
        }
    }
    class MockGeo {
        constructor() {
            createdGeos += 1;
            this.disposed = false;
        }
        dispose() {
            assert.equal(this.disposed, false, 'Geometry must never be double-disposed');
            this.disposed = true;
            disposedGeos += 1;
        }
    }
    class MockMat {
        constructor(opts = {}) {
            createdMats += 1;
            this.disposed = false;
            Object.assign(this, opts);
            this.color = new MockColor(opts.color !== undefined ? opts.color : 0xffffff);
        }
        dispose() {
            assert.equal(this.disposed, false, 'Material must never be double-disposed');
            this.disposed = true;
            disposedMats += 1;
        }
    }
    class MockMesh extends Obj3D {
        constructor(geometry, material) {
            super();
            this.geometry = geometry;
            this.material = material;
        }
    }

    return {
        THREE: {
            Group: Obj3D,
            Object3D: Obj3D,
            Vector3: Vec3,
            Color: MockColor,
            Mesh: MockMesh,
            CylinderGeometry: MockGeo,
            SphereGeometry: MockGeo,
            BoxGeometry: MockGeo,
            ConeGeometry: MockGeo,
            TorusGeometry: MockGeo,
            OctahedronGeometry: MockGeo,
            DodecahedronGeometry: MockGeo,
            RingGeometry: MockGeo,
            MeshStandardMaterial: MockMat,
            MeshBasicMaterial: MockMat,
            DoubleSide: 2
        },
        stats: () => ({ createdGeos, disposedGeos, createdMats, disposedMats })
    };
}

async function createIsolatedApp() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v237-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(ROOT, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(ROOT, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });
        await fsp.cp(
            path.join(ROOT, 'public', 'js', 'koinonia-avatar.js'),
            path.join(temporaryRoot, 'public', 'js', 'koinonia-avatar.js')
        );
        await fsp.cp(
            path.join(ROOT, 'public', 'js', 'koinonia-avatar-icons.js'),
            path.join(temporaryRoot, 'public', 'js', 'koinonia-avatar-icons.js')
        );
        for (const directory of ['terms', 'privacy']) {
            await fsp.cp(path.join(ROOT, 'public', directory), path.join(temporaryRoot, 'public', directory), { recursive: true });
        }

        const nodeModulesDir = path.join(ROOT, 'node_modules');
        process.env.NODE_PATH = previousNodePath
            ? `${nodeModulesDir}${path.delimiter}${previousNodePath}`
            : nodeModulesDir;
        Module._initPaths();

        const serverSource = await fsp.readFile(path.join(ROOT, 'server.js'), 'utf8');
        const exportHook = [
            'module.exports = {',
            '    app,',
            '    db,',
            '    sessionStore,',
            '    legalAcceptanceStore,',
            '    ready: applyDeterministicRuntimeMigration()',
            '};'
        ].join('\n');
        const isolatedSource = serverSource
            .replace('void runDatabaseBackup();', 'void Promise.resolve();')
            .replace(
                'setInterval(() => { void runDatabaseBackup(); }, 1000 * 60 * 60);',
                'setInterval(() => {}, 1000 * 60 * 60).unref();'
            )
            .replace(
                "cron.schedule('0 9 * * 1',",
                "((expression, task, options) => ({ stop() {} }))('0 9 * * 1',"
            )
            .replace('startServerAfterRuntimeSchemaReady();', exportHook);

        const isolatedServerPath = path.join(temporaryRoot, 'server.js');
        await fsp.writeFile(isolatedServerPath, isolatedSource);

        application = require(isolatedServerPath);
        await application.ready;

        let seq = 0;
        async function createMemberSession({ name, username, permissions = [] }) {
            seq += 1;
            const yRes = await runSql(
                application.db,
                `INSERT INTO youth (name, age, email, mobile, birthday, parents_name, qr_code, password, profile_picture, account_tier, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    name,
                    21,
                    `${username}@v237.test`,
                    `0917888${String(1000 + seq)}`,
                    '2004-06-15',
                    `Guardian ${seq}`,
                    `FOG-V237-${username.toUpperCase()}-${seq}`,
                    'secret-hash-v237',
                    'data:image/png;base64,iVBORw0KGgo=',
                    'Committed Member',
                    '2026-10-01 09:00:00'
                ]
            );
            const youthId = yRes.lastID;

            const uRes = await runSql(
                application.db,
                `INSERT INTO users (username, password, permissions, youth_id, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                [username, 'hashed-v237', JSON.stringify(permissions), youthId, '2026-10-01 09:00:00']
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({ userId, accepted: true });

            const sessionId = `sess-v237-${username}-${Date.now()}-${seq}`;
            application.sessionStore.set(sessionId, {
                userId,
                youthId,
                username,
                createdAt: Date.now(),
                expiresAt: Date.now() + 60 * 60 * 1000
            });

            return {
                userId,
                youthId,
                username,
                name,
                cookie: `koinonia_session=${sessionId}`
            };
        }

        return {
            app: application.app,
            db: application.db,
            request: (pathname, opts) => dispatchExpressRequest(application.app, pathname, opts),
            createMemberSession,
            async cleanup() {
                if (application && application.app && application.app.locals && application.app.locals.emberHavenCoop) {
                    application.app.locals.emberHavenCoop.destroy();
                }
                if (application && application.db) {
                    await closeDatabase(application.db).catch(() => {});
                }
                for (const key of Object.keys(require.cache)) {
                    if (key.startsWith(temporaryRoot)) delete require.cache[key];
                }
                if (previousNodePath === undefined) delete process.env.NODE_PATH;
                else process.env.NODE_PATH = previousNodePath;
                Module._initPaths();
                await fsp.rm(temporaryRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
            }
        };
    } catch (err) {
        if (application && application.db) await closeDatabase(application.db).catch(() => {});
        if (previousNodePath === undefined) delete process.env.NODE_PATH;
        else process.env.NODE_PATH = previousNodePath;
        Module._initPaths();
        await fsp.rm(temporaryRoot, { recursive: true, force: true }).catch(() => {});
        throw err;
    }
}

function loadEmberHavenEngineForV237() {
    const ehSrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const bodyStart = ehSrc.indexOf('const TREE_STAGE_THRESHOLDS =');
    const env = createMockThree();
    const store = new Map();
    const mockWindow = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 1,
        location: { pathname: '/', search: '', hash: '' },
        KoinoniaAvatar,
        KoinoniaAvatarIcons,
        addEventListener: () => {},
        removeEventListener: () => {}
    };
    const mockDoc = {
        hidden: false,
        body: { classList: { add() {}, remove() {} }, appendChild() {} },
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
        createElement: () => ({
            className: '', hidden: false, innerHTML: '', style: {},
            setAttribute() {}, querySelector: () => null, querySelectorAll: () => [], appendChild() {}
        }),
        addEventListener: () => {},
        removeEventListener: () => {}
    };
    const sandbox = {
        window: mockWindow,
        globalThis: mockWindow,
        document: mockDoc,
        localStorage: {
            getItem: (k) => (store.has(k) ? store.get(k) : null),
            setItem: (k, v) => { store.set(k, String(v)); },
            removeItem: (k) => { store.delete(k); }
        },
        navigator: { onLine: true, userAgent: 'NodeTestV237' },
        performance: { now: () => Date.now() },
        requestAnimationFrame: () => 0,
        cancelAnimationFrame: () => {},
        setTimeout, clearTimeout, setInterval, clearInterval,
        fetch: async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) }),
        THREE: env.THREE,
        KoinoniaAvatar,
        KoinoniaAvatarIcons,
        ALPHA_YOUTH_CHAPTERS_FALLBACK: [],
        DEFAULT_ARCHIPELAGO_PLACES: [],
        PUBLIC_GENERAL_DISTRICTS: [],
        CAMPFIRE_SEAT_COUNT: 12,
        CAMERA_MIN_RADIUS: 8,
        CAMERA_MAX_RADIUS: 34,
        ISLAND_WALK_RADIUS: 18,
        formatAvatarFirstName: (raw) => (String(raw || 'Explorer').trim().split(/\s+/)[0] || 'Explorer').slice(0, 8),
        getDistrictChipLabel: (p) => (p && p.name) || 'Place',
        previewLocalAvatar: (walker, cfg) => {
            if (walker && walker.avatar && typeof walker.avatar.setAvatarAppearance === 'function') {
                return walker.avatar.setAvatarAppearance(cfg);
            }
            return cfg;
        },
        setAvatarPreviewYawOffset: (walker, rad) => {
            if (walker) walker.previewYawOffset = rad;
            return rad;
        },
        Math, Date, Number, String, Boolean, Array, Object, Map, Set, JSON, Promise, RegExp, Error, console
    };
    const ctx = vm.createContext(sandbox);
    vm.runInContext(
        `(() => {\n${ehSrc.slice(bodyStart)}\nglobalThis.__EH__ = EmberHavenEngine;\n})();`,
        ctx,
        { filename: 'ember-haven-3d.v237.vm.js' }
    );
    return {
        engine: mockWindow.__EH__,
        windowObj: mockWindow,
        THREE: env.THREE
    };
}

// =========================================================================
// 1. REAL-LIFE ROLE & LIFETIME REGALIA BACKEND + LEADERBOARD HYDRATION PROOF
// =========================================================================
test('v237 — 1. Real-Life Role & Lifetime Regalia Backend, 403 Unbuyable Guard, hiddenRegaliaIds, Leaderboard Avatar Hydration & Exact 31 Tables', async (t) => {
    const ctx = await createIsolatedApp();
    t.after(async () => { await ctx.cleanup(); });

    const veteran = await ctx.createMemberSession({
        name: 'Celso Santos',
        username: 'celso_v237',
        permissions: ['access_shepherd_lead', 'manage_koinonia_features']
    });
    const peer = await ctx.createMemberSession({
        name: 'Hannah Cruz',
        username: 'hannah_v237'
    });
    const incognito = await ctx.createMemberSession({
        name: 'Quiet Mark',
        username: 'mark_v237'
    });

    // Seed real-life roles & 20 gatherings for veteran:
    // - Fire Circle leader -> role-fire-facilitator
    await runSql(
        ctx.db,
        `INSERT INTO small_groups (name, leader_id, group_type, created_at) VALUES (?, ?, 'fire_circle', ?)`,
        ['Harbor Fire Circle', veteran.youthId, '2026-10-01 09:00:00']
    );
    // - Worship Ministry + Leader role -> role-worship-strap + role-ministry-leader
    const minRes = await runSql(
        ctx.db,
        `INSERT INTO ministries (name, description, created_at) VALUES (?, ?, ?)`,
        ['Worship & Music Team', 'Praise and worship fellowship', '2026-10-01 09:00:00']
    );
    await runSql(
        ctx.db,
        `INSERT INTO ministry_members (ministry_id, youth_id, role, assigned_at) VALUES (?, ?, ?, ?)`,
        [minRes.lastID, veteran.youthId, 'Ministry Head', '2026-10-01 09:00:00']
    );
    // - TorchLabs Beta Tester (koinonia_user_access) -> role-torchlabs-pioneer
    await runSql(
        ctx.db,
        `INSERT OR REPLACE INTO koinonia_user_access (youth_id, scopes_json, note, updated_at) VALUES (?, ?, ?, ?)`,
        [veteran.youthId, JSON.stringify({ torchlabs_beta: true }), 'Founding beta tester', '2026-10-01 09:00:00']
    );
    // - 20 real-life gatherings attended + 3 event roles served -> role-event-crew + all 4 lifetime wearables!
    for (let i = 1; i <= 20; i += 1) {
        const dayStr = String(i).padStart(2, '0');
        const ev = await runSql(
            ctx.db,
            `INSERT INTO events (name, event_date, time_start, venue, created_at) VALUES (?, ?, ?, ?, ?)`,
            [`Saturday GiG #${i}`, `2026-09-${dayStr}`, '16:00', 'FOG Center', '2026-09-01 08:00:00']
        );
        await runSql(
            ctx.db,
            `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 0, ?)`,
            [veteran.youthId, ev.lastID, `2026-09-${dayStr} 15:50:00`]
        );
        if (i <= 3) {
            await runSql(
                ctx.db,
                `INSERT INTO event_roles (event_id, youth_id, role_name, assigned_at) VALUES (?, ?, ?, ?)`,
                [ev.lastID, veteran.youthId, 'Tech & Media Crew', `2026-09-${dayStr} 14:00:00`]
            );
        }
    }

    // Peer attends 3 gatherings -> only life-wrist-cuffs earned!
    const existingEvs = await allSql(ctx.db, `SELECT id FROM events ORDER BY id ASC LIMIT 3`);
    for (const ev of existingEvs) {
        await runSql(
            ctx.db,
            `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 0, ?)`,
            [peer.youthId, ev.id, '2026-09-01 15:55:00']
        );
    }

    // 1A. Verify GET /api/koinonia/unlocks & GET /api/koinonia/avatar compute all 6 role + 4 lifetime regalia
    const unlocksRes = await ctx.request('/api/koinonia/unlocks', { cookie: veteran.cookie });
    assert.equal(unlocksRes.status, 200);
    assert.ok(unlocksRes.json.regalia && Array.isArray(unlocksRes.json.regalia.catalog));
    assert.equal(unlocksRes.json.regalia.catalog.length, 10, 'Expected exact 10 real-life regalia pieces in catalog');
    for (const expectedId of AVATAR_REGALIA_IDS) {
        assert.ok(
            unlocksRes.json.regalia.earnedIds.includes(expectedId),
            `Veteran must earn regalia "${expectedId}"`
        );
        assert.ok(
            unlocksRes.json.regalia.activeIds.includes(expectedId),
            `Earned regalia "${expectedId}" must default to active/visibly worn`
        );
    }

    const peerUnlocks = await ctx.request('/api/koinonia/unlocks', { cookie: peer.cookie });
    assert.equal(peerUnlocks.status, 200);
    assert.deepEqual(peerUnlocks.json.regalia.earnedIds, ['life-wrist-cuffs'], 'Peer with 3 gatherings must earn Beaded Wrist Cuffs only');

    const avGet = await ctx.request('/api/koinonia/avatar', { cookie: veteran.cookie });
    assert.equal(avGet.status, 200);
    assert.ok(avGet.json.regalia && avGet.json.regalia.earnedIds.length === 10);

    // 1B. Enforce HTTP 403 REAL_LIFE_ONLY_UNBUYABLE on /api/koinonia/shop/buy for EVERY regalia ID
    await runSql(
        ctx.db,
        `INSERT INTO koinonia_avatars (youth_id, robe_color, hair_style, hair_color, skin_tone, accessory, extras_json, claims_json, daily_shop_json, updated_at)
         VALUES (?, 'ocean-teal', 'curly', 'warm-black', 'tone-4', 'lantern', '{}', '[]', ?, '2026-12-30 10:00:00')
         ON CONFLICT(youth_id) DO UPDATE SET daily_shop_json = excluded.daily_shop_json`,
        [peer.youthId, JSON.stringify({ sparkBalance: 999, lastDailyClaimDate: '2026-12-30', dailyStreak: 5, purchasedItemIds: [] })]
    );
    for (const regId of AVATAR_REGALIA_IDS) {
        assert.equal(isRealLifeUnbuyableItem(regId), true, `isRealLifeUnbuyableItem("${regId}") must be true`);
        const buyRes = await ctx.request('/api/koinonia/shop/buy', {
            method: 'POST',
            cookie: peer.cookie,
            headers: { 'X-Idempotency-Key': `buy-reg-${regId}-${Date.now()}` },
            body: { itemId: regId }
        });
        assert.equal(buyRes.status, 403, `Buying regalia "${regId}" MUST return HTTP 403`);
        assert.equal(buyRes.json.error, 'REAL_LIFE_ONLY_UNBUYABLE');
    }

    // 1C. Optional hiddenRegaliaIds on PUT /api/koinonia/avatar + strict 400 INVALID_AVATAR_OPTION + v172 5-field compatibility
    const badRegPut = await ctx.request('/api/koinonia/avatar', {
        method: 'PUT',
        cookie: veteran.cookie,
        headers: { 'X-Idempotency-Key': `bad-reg-${Date.now()}` },
        body: { hiddenRegaliaIds: ['role-nonexistent-wings'] }
    });
    assert.equal(badRegPut.status, 400);
    assert.equal(badRegPut.json.error, 'INVALID_AVATAR_OPTION');

    const unknownKeyPut = await ctx.request('/api/koinonia/avatar', {
        method: 'PUT',
        cookie: veteran.cookie,
        headers: { 'X-Idempotency-Key': `bad-key-${Date.now()}` },
        body: { robeColor: 'ocean-teal', customBio: 'forbidden' }
    });
    assert.equal(unknownKeyPut.status, 400);
    assert.equal(unknownKeyPut.json.error, 'INVALID_AVATAR_OPTION');

    // v172 5-field request stays 100% backward compatible
    const v172Put = await ctx.request('/api/koinonia/avatar', {
        method: 'PUT',
        cookie: veteran.cookie,
        headers: { 'X-Idempotency-Key': `v172-compat-${Date.now()}` },
        body: {
            robeColor: 'sky-blue',
            hairStyle: 'ponytail',
            hairColor: 'auburn',
            skinTone: 'tone-2',
            accessory: 'compass'
        }
    });
    assert.equal(v172Put.status, 200);
    assert.deepEqual(Object.keys(v172Put.json.avatar).sort(), ['accessory', 'hairColor', 'hairStyle', 'robeColor', 'skinTone']);

    // Hide one regalia piece via hiddenRegaliaIds
    const hideRegPut = await ctx.request('/api/koinonia/avatar', {
        method: 'PUT',
        cookie: veteran.cookie,
        headers: { 'X-Idempotency-Key': `hide-reg-${Date.now()}` },
        body: { hiddenRegaliaIds: ['role-worship-strap'] }
    });
    assert.equal(hideRegPut.status, 200);
    assert.deepEqual(hideRegPut.json.extras.hiddenRegaliaIds, ['role-worship-strap']);
    assert.equal(hideRegPut.json.regalia.activeIds.includes('role-worship-strap'), false);
    assert.equal(hideRegPut.json.regalia.activeIds.includes('role-fire-facilitator'), true);

    // 1D. GET /api/koinonia/presence attaches compact regaliaIds (max 6) and honors Matthew 6 Incognito
    await ctx.request('/api/koinonia/presence', { method: 'POST', cookie: veteran.cookie, body: { seatIndex: 0, state: 'seated' } });
    await ctx.request('/api/koinonia/presence', { method: 'POST', cookie: peer.cookie, body: { seatIndex: 1, state: 'seated' } });
    await ctx.request('/api/koinonia/preferences', { method: 'PUT', cookie: incognito.cookie, body: { incognito_mode: true } });
    await ctx.request('/api/koinonia/presence', { method: 'POST', cookie: incognito.cookie, body: { seatIndex: 2, state: 'seated' } });

    const presRes = await ctx.request('/api/koinonia/presence', { cookie: peer.cookie });
    assert.equal(presRes.status, 200);
    const vetEntry = presRes.json.innerCircle.find((m) => m.youthId === veteran.youthId);
    assert.ok(vetEntry && vetEntry.showcase && Array.isArray(vetEntry.showcase.regaliaIds));
    assert.ok(vetEntry.showcase.regaliaIds.length > 0 && vetEntry.showcase.regaliaIds.length <= 6, 'Presence regaliaIds must be capped at max 6');
    assert.equal(vetEntry.showcase.regaliaIds.includes('role-worship-strap'), false, 'Hidden regalia must stay excluded from presence');
    assert.ok(vetEntry.showcase.regaliaIds.includes('role-fire-facilitator'));
    assert.deepEqual(vetEntry.avatarExtras.regaliaIds, vetEntry.showcase.regaliaIds);
    // Incognito stays hidden
    assert.equal(presRes.json.roster.some((m) => m.youthId === incognito.youthId), false);

    // 1E. Batch-hydrated non-PII `avatar` portraits on Leaderboard APIs (Sports Fest Hoops & 6-sport, Summit Trials, Story Rescue, Family Feud Pulse, Sanctuary Guardians)
    await runSql(
        ctx.db,
        `INSERT INTO koinonia_sports_scores (youth_id, game_slug, score, shots_made, max_streak, sparks_awarded, play_date, created_at)
         VALUES (?, 'free-throw-hoops', 145, 9, 5, 5, '2026-12-30', '2026-12-30 12:00:00')`,
        [veteran.youthId]
    );
    await runSql(
        ctx.db,
        `INSERT INTO koinonia_sports_fest_scores (actor_type, youth_id, sport_slug, best_score, best_ms, medal, updated_at)
         VALUES ('member', ?, 'penalty-kick', 160, 28000, 'gold', '2026-12-30 12:00:00')`,
        [veteran.youthId]
    );
    await runSql(
        ctx.db,
        `INSERT INTO koinonia_summit_scores (actor_type, youth_id, course_slug, tier, best_ms, best_falls, medal, updated_at)
         VALUES ('member', ?, 'sky-ridge-run', 'casual', 42000, 0, 'gold_crown', '2026-12-30 12:00:00')`,
        [veteran.youthId]
    );
    await runSql(
        ctx.db,
        `INSERT INTO koinonia_story_checkpoints (youth_id, story_slug, current_level, highest_unlocked_level, campaign_score, last_saved_at)
         VALUES (?, 'good-samaritan', 5, 5, 1850, '2026-12-30 12:00:00')`,
        [veteran.youthId]
    );
    await runSql(
        ctx.db,
        `INSERT INTO koinonia_story_level_progress (youth_id, story_slug, level_num, completed, best_seconds, best_score, last_played_at)
         VALUES (?, 'good-samaritan', 1, 1, 45, 450, '2026-12-30 12:00:00')`,
        [veteran.youthId]
    );
    await runSql(
        ctx.db,
        `INSERT INTO koinonia_dawnbreak_pulse_answers (season_slug, day_num, step_index, actor_type, youth_id, choice_index, points_earned, rank_matched, answered_at)
         VALUES ('jan-2027-dawnbreak', 1, 0, 'member', ?, 0, 50, 1, '2026-12-30 12:00:00')`,
        [veteran.youthId]
    );
    await runSql(
        ctx.db,
        `INSERT OR REPLACE INTO ember_haven_profiles (youth_id, living_water, ember_sparks, streak_days, best_streak, lantern_level, total_rescued, best_rescue_score, sanctuary_theme, updated_at)
         VALUES (?, 120, 220, 7, 7, 3, 5, 340, 'golden_hour', '2026-12-30 12:00:00')`,
        [veteran.youthId]
    );

    const assertHydratedVeteranAvatar = (entry, label) => {
        assert.ok(entry && entry.avatar, `${label} must hydrate non-PII avatar object`);
        assert.equal(entry.avatar.robeColor, 'sky-blue', `${label} avatar.robeColor mismatch`);
        assert.equal(entry.avatar.hairStyle, 'ponytail', `${label} avatar.hairStyle mismatch`);
        assert.equal(entry.avatar.hairColor, 'auburn', `${label} avatar.hairColor mismatch`);
        assert.equal(entry.avatar.skinTone, 'tone-2', `${label} avatar.skinTone mismatch`);
        assert.ok(Array.isArray(entry.avatar.regaliaIds) && entry.avatar.regaliaIds.includes('role-fire-facilitator'), `${label} avatar.regaliaIds must include active regalia`);
        assert.equal('email' in entry.avatar || 'mobile' in entry.avatar, false, `${label} avatar must contain zero PII`);
    };

    const [hoopsRes, sport6Res, summitRes, storyRes, pulseRes, ehStateRes] = await Promise.all([
        ctx.request('/api/koinonia/sports/overview', { cookie: peer.cookie }),
        ctx.request('/api/koinonia/public/sports/leaderboard?sport=penalty-kick', { cookie: peer.cookie }),
        ctx.request('/api/koinonia/public/summit/leaderboard?course=sky-ridge-run&tier=casual', { cookie: peer.cookie }),
        ctx.request('/api/koinonia/stories/good-samaritan/leaderboard', { cookie: peer.cookie }),
        ctx.request('/api/koinonia/public/season/jan-2027-dawnbreak/pulse/summary', { cookie: peer.cookie }),
        ctx.request('/api/ember-haven/state', { cookie: peer.cookie })
    ]);

    assert.equal(hoopsRes.status, 200);
    assertHydratedVeteranAvatar(hoopsRes.json.leaderboard.find((e) => e.youthId === veteran.youthId), 'Sports Hoops');
    assert.equal(sport6Res.status, 200);
    assertHydratedVeteranAvatar(sport6Res.json.entries[0], 'Sports Fest 6-sport');
    assert.equal(summitRes.status, 200);
    assertHydratedVeteranAvatar(summitRes.json.entries[0], 'Summit Trials');
    assert.equal(storyRes.status, 200);
    assertHydratedVeteranAvatar(storyRes.json.leaderboard[0], 'Story Rescue');
    assert.equal(pulseRes.status, 200);
    assertHydratedVeteranAvatar(pulseRes.json.leaderboard[0], 'Family Feud Community Pulse');
    assert.equal(ehStateRes.status, 200);
    assertHydratedVeteranAvatar(ehStateRes.json.leaderboard.find((e) => e.youth_id === veteran.youthId), 'Sanctuary Guardians');

    // Exact 31 koinonia_* SQLite tables (ZERO new tables!)
    const tables = await allSql(ctx.db, `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC`);
    assert.equal(tables.length, 31, `Expected exact 31 koinonia_* tables, found ${tables.length}`);
});

// =========================================================================
// 2. VISUAL SVG ICON ENGINE, AVATAR PORTRAITS & LAYERED REGALIA MESH PROOF
// =========================================================================
test('v237 — 2. SVG Wardrobe Icon Engine, Custom Avatar Bust Portraits & All 10 Body-Worn Regalia Meshes + 100% Dispose', () => {
    assert.equal(KoinoniaAvatarIcons.WARDROBE_ICON_VERSION, 237);
    assert.equal(typeof KoinoniaAvatarIcons.renderWardrobeItemIconSvg, 'function');
    assert.equal(typeof KoinoniaAvatarIcons.renderAvatarPortraitSvg, 'function');

    const assertSafeSvg = (svg, label) => {
        assert.equal(typeof svg, 'string', `${label} must return SVG string`);
        assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'), `${label} must be complete <svg> markup`);
        assert.equal(/<script|onerror=|onload=|onclick=/i.test(svg), false, `${label} must have zero inline scripts/handlers`);
    };

    // Every single customizable item across ALL categories produces crisp unique SVG
    const categorySets = [
        ['robeColor', AVATAR_ALL_ROBE_COLORS],
        ['headwear', AVATAR_HEADWEAR_IDS],
        ['hairStyle', AVATAR_HAIR_STYLES],
        ['hairColor', AVATAR_HAIR_COLORS],
        ['skinTone', AVATAR_SKIN_TONES],
        ['accessory', AVATAR_ALL_ACCESSORIES],
        ['backGear', AVATAR_BACK_GEAR_IDS],
        ['aura', AVATAR_AURA_IDS],
        ['regalia', AVATAR_REGALIA_IDS],
        ['shop', SPARK_SHOP_CATALOG.map((i) => i.id)],
        ['badge', ['island-explorer', 'faithful-flame', 'torchbearer-veteran']]
    ];
    for (const [cat, ids] of categorySets) {
        for (const id of ids) {
            const svg = KoinoniaAvatarIcons.renderWardrobeItemIconSvg(cat, id, { size: 50, tier: 'steward' });
            assertSafeSvg(svg, `${cat}:${id}`);
            assert.ok(svg.includes('viewBox="0 0 64 64"'), `${cat}:${id} must use 64x64 viewBox`);
        }
    }

    // Distinctness spot-check: headwear & regalia silhouettes are genuinely different
    const sunhatSvg = KoinoniaAvatarIcons.renderWardrobeItemIconSvg('headwear', 'straw-sunhat');
    const bucketSvg = KoinoniaAvatarIcons.renderWardrobeItemIconSvg('headwear', 'bucket-hat');
    assert.notEqual(sunhatSvg, bucketSvg, 'Headwear icons must have distinct vector silhouettes');
    const stoleSvg = KoinoniaAvatarIcons.renderWardrobeItemIconSvg('regalia', 'role-fire-facilitator');
    const cuffsSvg = KoinoniaAvatarIcons.renderWardrobeItemIconSvg('regalia', 'life-wrist-cuffs');
    assert.notEqual(stoleSvg, cuffsSvg, 'Regalia icons must have distinct vector silhouettes');

    // Avatar bust portrait reflects custom skin/hair/robe/headwear/regalia + XSS-safe fallback
    const customPortrait = KoinoniaAvatarIcons.renderAvatarPortraitSvg({
        skinTone: 'tone-5',
        hairStyle: 'curly',
        hairColor: 'silver',
        robeColor: 'sunburst-gold',
        headwear: 'straw-sunhat',
        regaliaIds: ['role-fire-facilitator', 'life-torchbearer-crest']
    }, { size: 56 });
    assertSafeSvg(customPortrait, 'customPortrait');
    assert.ok(customPortrait.includes('viewBox="0 0 80 80"'));
    assert.ok(customPortrait.includes('#8D5524'), 'Portrait must render exact tone-5 skin hex');
    assert.ok(customPortrait.includes('#CBD5E1'), 'Portrait must render exact silver hair hex');
    assert.ok(customPortrait.includes('#F59E0B'), 'Portrait must render exact sunburst-gold robe hex');
    assert.ok(customPortrait.includes('#FACC15'), 'Portrait must render active straw-sunhat');

    // Fallback portrait when null / XSS payload passed
    const fallbackPortrait = KoinoniaAvatarIcons.renderAvatarPortraitSvg(null);
    assertSafeSvg(fallbackPortrait, 'fallbackPortrait');
    const xssPortrait = KoinoniaAvatarIcons.renderAvatarPortraitSvg({
        robeColor: '"><script>alert(1)</script>',
        skinTone: 'tone-1" onload="alert(1)',
        headwear: '<img src=x onerror=alert(1)>'
    }, { className: '"><script>x</script>' });
    assertSafeSvg(xssPortrait, 'xssPortrait');

    // Layered Body-Worn Regalia Meshes in public/js/koinonia-avatar.js (all 10 build, swap, animate Eco/Std, 100% dispose)
    const mock = createMockThree();
    const avGroup = KoinoniaAvatar.buildAvatarParts(mock.THREE, {
        robeColor: 'ocean-teal',
        hairStyle: 'short',
        hairColor: 'espresso',
        skinTone: 'tone-3',
        accessory: 'lantern',
        headwear: 'straw-sunhat',
        backGear: 'daypack-canvas',
        aura: 'soft-ember',
        regaliaIds: [...AVATAR_REGALIA_IDS]
    });

    const mountedRegaliaNames = new Set();
    avGroup.traverse((node) => {
        if (node && typeof node.name === 'string' && node.name.startsWith('avatar-regalia-')) {
            mountedRegaliaNames.add(node.name);
        }
        if (node && node.position) {
            assert.equal(Number.isNaN(node.position.x) || Number.isNaN(node.position.y) || Number.isNaN(node.position.z), false, 'Zero NaN mesh coordinates');
        }
    });
    for (const regId of AVATAR_REGALIA_IDS) {
        assert.ok(mountedRegaliaNames.has(`avatar-regalia-${regId}`), `Missing layered 3D mesh for regalia "${regId}"`);
    }

    // Update regaliaIds to subset and animate in both Standard and Eco modes
    KoinoniaAvatar.applyAvatarAppearance(avGroup, mock.THREE, {
        robeColor: 'sunburst-gold',
        hairStyle: 'long',
        hairColor: 'chestnut',
        skinTone: 'tone-2',
        accessory: 'golden-torch',
        regaliaIds: ['role-fire-facilitator', 'life-torchbearer-crest']
    });
    KoinoniaAvatar.animateAvatarFlair(avGroup, 1.5, false);
    KoinoniaAvatar.animateAvatarFlair(avGroup, 2.0, true);

    KoinoniaAvatar.disposeAvatarParts(avGroup);
    const stats = mock.stats();
    assert.ok(stats.createdGeos > 0 && stats.createdMats > 0);
    assert.equal(stats.disposedGeos, stats.createdGeos, 'Every regalia & avatar geometry must dispose cleanly');
    assert.equal(stats.disposedMats, stats.createdMats, 'Every regalia & avatar material must dispose cleanly');
});

// =========================================================================
// 3. ICON-FIRST STUDIO, SPOTLIGHT REGALIA, PORTRAIT PODIUMS & v237 PARITY
// =========================================================================
test('v237 — 3. Icon-First Studio Tiles, Regalia Tab, Spotlight Regalia Cards, Portrait Podiums & fog-portal-v246 Parity', () => {
    const { engine, THREE } = loadEmberHavenEngineForV237();
    let sheetHtml = '';
    let infoBarInner = '';
    engine.isOpenFlag = true;
    engine.mode = 'sanctuary';
    engine.sheetEl = {
        className: '',
        hidden: true,
        get innerHTML() { return sheetHtml; },
        set innerHTML(v) { sheetHtml = String(v || ''); },
        querySelector(sel) {
            if (sel === '#ehAvatarModal') return sheetHtml.includes('id="ehAvatarModal"') ? { id: 'ehAvatarModal' } : null;
            if (sel === '#ehInspectAvatarModal') return sheetHtml.includes('id="ehInspectAvatarModal"') ? { id: 'ehInspectAvatarModal' } : null;
            if (sel === '[data-eh-wardrobe-info-bar="1"]') {
                return {
                    get innerHTML() { return infoBarInner; },
                    set innerHTML(v) { infoBarInner = String(v || ''); }
                };
            }
            return null;
        }
    };
    engine.state = {
        profile: { first_name: 'Celso', streak_days: 5, ember_sparks: 120, lantern_level: 3 },
        sanctuary: { tree_stage: 3, community_water_total: 200 }
    };
    engine.avatarState.saved = { robeColor: 'ocean-teal', hairStyle: 'curly', hairColor: 'espresso', skinTone: 'tone-3', accessory: 'lantern' };
    engine.avatarState.savedExtras = { headwear: 'straw-sunhat', backGear: 'none', aura: 'none', pinnedBadges: [], hideBadges: false, roomPrivacy: 'community', hiddenRegaliaIds: [] };
    engine.avatarState.unlocks = {
        highestTitle: 'Torchbearer Veteran',
        highestTitleTier: 'legend',
        highestTitleIcon: '🔥',
        unclaimedSlugs: [],
        claimedSlugs: ['island-explorer'],
        badges: [],
        items: {
            robeColor: [
                { slot: 'robeColor', id: 'ocean-teal', label: 'Ocean Teal', hex: '#0D9488', tier: 'starter', tierLabel: 'Starter', value: 10, unlocked: true, howToUnlock: 'Available from Day 1' },
                { slot: 'robeColor', id: 'sunburst-gold', label: 'Sunburst Gold', hex: '#F59E0B', tier: 'gatherer', tierLabel: 'Gatherer', value: 120, isRealLife: true, unbuyableRealLife: true, unlocked: false, progress: 2, target: 5, unitLabel: 'Gatherings', howToUnlock: 'Attend 5 real-life gatherings — Real-Life Only, cannot be bought with Sparks' }
            ],
            accessory: [], headwear: [], backGear: [], aura: []
        },
        regalia: {
            earnedIds: ['role-fire-facilitator', 'life-torchbearer-crest'],
            activeIds: ['role-fire-facilitator', 'life-torchbearer-crest'],
            hiddenIds: [],
            catalog: REGALIA_CATALOG.map((r) => ({
                ...r,
                earned: r.id === 'role-fire-facilitator' || r.id === 'life-torchbearer-crest',
                active: r.id === 'role-fire-facilitator' || r.id === 'life-torchbearer-crest',
                hidden: false,
                progress: r.id === 'role-fire-facilitator' ? 1 : (r.id === 'life-torchbearer-crest' ? 20 : 0),
                target: r.target || 1
            }))
        },
        showcase: {
            highestTitle: 'Torchbearer Veteran',
            highestTitleTier: 'legend',
            highestTitleIcon: '🔥',
            pinnedBadges: [],
            equippedRealLifePerks: [],
            regaliaIds: ['role-fire-facilitator', 'life-torchbearer-crest'],
            regaliaItems: [
                REGALIA_CATALOG.find((r) => r.id === 'role-fire-facilitator'),
                REGALIA_CATALOG.find((r) => r.id === 'life-torchbearer-crest')
            ],
            attendedEvents: 20,
            servedEvents: 4,
            hideBadges: false,
            roomPrivacy: 'community'
        }
    };

    // 3A. Icon-First Studio Tiles + Regalia Diamond Tab + Toggle + Hover/Tap Info Strip
    engine.openAvatarModal();
    assert.ok(sheetHtml.includes('id="ehAvatarModal"'));
    assert.ok(sheetHtml.includes('eh-wardrobe-tile'), 'Outfits tab must render rounded .eh-wardrobe-tile icon cards');
    assert.ok(sheetHtml.includes('<svg ') && sheetHtml.includes('eh-wardrobe-icon-svg'), 'Wardrobe tiles must embed crisp SVG artwork');
    assert.ok(sheetHtml.includes('data-eh-avatar-tab="regalia"'), 'Avatar Studio must render Regalia diamond category tab');
    assert.ok(sheetHtml.includes('data-eh-wardrobe-info-bar="1"'), 'Hover/tap info strip contract must stay intact');

    // Switch to Regalia tab & toggle an earned piece
    engine.avatarState.activeTab = 'regalia';
    engine.renderAvatarModal();
    assert.ok(sheetHtml.includes('data-eh-regalia-panel="1"'));
    assert.ok(sheetHtml.includes('data-eh-toggle-regalia="role-fire-facilitator"'));
    assert.ok(sheetHtml.includes('Fire Circle Stole') && sheetHtml.includes('Golden Torchbearer Crest'));
    assert.ok(/never a holiness score/i.test(sheetHtml));

    engine.toggleRegaliaVisibility('role-fire-facilitator');
    assert.ok(engine.avatarState.draftExtras.hiddenRegaliaIds.includes('role-fire-facilitator'));
    assert.ok(infoBarInner.includes('Fire Circle Stole') && infoBarInner.includes('Fire Circle Facilitator'));
    engine.toggleRegaliaVisibility('role-fire-facilitator');
    assert.equal(engine.avatarState.draftExtras.hiddenRegaliaIds.includes('role-fire-facilitator'), false);

    // 3B. Zoom-In Character Spotlight (#ehInspectAvatarModal) shows Real-Life Calling & Lifetime Regalia cards
    const selfGroup = new THREE.Group();
    selfGroup.position.set(1, 0.85, 2);
    engine.sanctuaryCtx = {
        islandGroup: new THREE.Group(),
        playerWalker: {
            avatar: { group: selfGroup, setPreviewYawOffset() {}, setAvatarAppearance() {}, setPinnedBadges() {} },
            state: 'seated',
            activeWalk: null
        },
        presenceMeshes: new Map()
    };
    engine.orbitState = {
        azimuth: 0.4, targetAzimuth: 0.4, elevation: 0.55, targetElevation: 0.55,
        radius: 24, targetRadius: 24, lookX: 0, targetLookX: 0, lookY: 1, targetLookY: 1, lookZ: 0, targetLookZ: 0,
        focusSlug: null, avatarPreviewActive: false, minRadiusOverride: null
    };
    engine.openCharacterSpotlight({ isSelf: true });
    assert.ok(sheetHtml.includes('id="ehInspectAvatarModal"'));
    assert.ok(sheetHtml.includes('data-eh-spotlight-regalia="1"'), 'Spotlight must render Real-Life Calling & Lifetime Regalia section');
    assert.ok(sheetHtml.includes('data-eh-spotlight-regalia-card="role-fire-facilitator"'));
    assert.ok(sheetHtml.includes('data-eh-spotlight-regalia-card="life-torchbearer-crest"'));
    assert.ok(sheetHtml.includes('Fire Circle Facilitator · Guiding community fellowship'));
    assert.ok(sheetHtml.includes('<svg '), 'Spotlight regalia cards must display SVG icons');
    engine.closeCharacterSpotlight();

    // 3C. Custom Avatar Bust Portraits on Diamond Top-3 Podiums (#1..#3 & #4+ rows + fallback + Incognito exclusion)
    const podiumHtml = engine.renderDiamondPodiumLeaderboardHtml([
        { rank: 1, displayName: 'HiddenGuy', bestScore: 999, isIncognito: true },
        { rank: 1, displayName: 'Celso', bestScore: 250, avatar: { robeColor: 'sunburst-gold', hairStyle: 'curly', hairColor: 'espresso', skinTone: 'tone-4', headwear: 'straw-sunhat', regaliaIds: ['role-fire-facilitator'] } },
        { rank: 2, displayName: 'Hannah', bestScore: 220, avatar: { robeColor: 'ocean-teal', hairStyle: 'long', hairColor: 'chestnut', skinTone: 'tone-2', headwear: 'bucket-hat', regaliaIds: [] } },
        { rank: 3, displayName: 'Noah', bestScore: 190 }, // Legacy row with no avatar -> clean fallback portrait!
        { rank: 4, displayName: 'Lydia', bestScore: 150, isSelf: true, avatar: { robeColor: 'coral-rose', hairStyle: 'ponytail', hairColor: 'warm-black', skinTone: 'tone-3', headwear: 'none', regaliaIds: [] } }
    ]);
    assert.equal(podiumHtml.includes('HiddenGuy'), false, 'Matthew 6 Incognito must stay 100% excluded');
    assert.ok(podiumHtml.includes('data-eh-podium-portrait="1"'), 'Top-3 podium slots must embed custom avatar bust portraits');
    assert.ok(podiumHtml.includes('eh-podium-portrait-svg') && podiumHtml.includes('<svg '), 'Top-3 podium portraits must be crisp inline SVG');
    assert.ok(podiumHtml.includes('data-eh-podium-row-portrait="1"') && podiumHtml.includes('eh-podium-row-portrait-svg'), '#4+ rows must embed circular custom avatar bust portraits');
    assert.equal(/\b3D\b/i.test(podiumHtml), false, 'Podium markup must avoid unnecessary "3D" labels');
    assert.ok(/never a holiness score/i.test(podiumHtml));

    // 3D. Hero User Dashboard embeds live custom avatar bust portrait SVG
    const heroHtml = engine.renderHeroUserDashboardHtml({ compact: false });
    assert.ok(heroHtml.includes('data-eh-hero-avatar-portrait="1"'), 'Hero Dashboard must render custom avatar portrait container');
    assert.ok(heroHtml.includes('eh-hero-portrait-svg') && heroHtml.includes('<svg '), 'Hero Dashboard must embed live SVG bust portrait');
    assert.equal(/\b3D\b/i.test(heroHtml), false, 'Hero Dashboard must avoid unnecessary "3D" labels');

    // 3E. Full v237 Parity, Precache Parity (/js/koinonia-avatar-icons.js?v=246), Exact 3 Obby Imports, Zero preserveDrawingBuffer & v189 CSS Guardrail
    const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const playHtml = fs.readFileSync(path.join(ROOT, 'public', 'play.html'), 'utf8');
    const playJoinHtml = fs.readFileSync(path.join(ROOT, 'public', 'play-join.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'index.html'), 'utf8');
    const faqJs = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'faq.js'), 'utf8');
    const ehCss = fs.readFileSync(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    const obbySrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-obby-core.js'), 'utf8');

    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v246';"));
    assert.ok(sw.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v246';"));
    assert.ok(sw.includes("'/js/koinonia-avatar-icons.js?v=246'"), 'sw.js must precache /js/koinonia-avatar-icons.js?v=246');
    assert.ok(indexHtml.includes('/js/koinonia-avatar-icons.js?v=246'), 'index.html must load /js/koinonia-avatar-icons.js?v=246');
    assert.ok(playHtml.includes('/js/koinonia-avatar-icons.js?v=246'), 'play.html must load /js/koinonia-avatar-icons.js?v=246');

    for (const [label, src] of [['sw.js', sw], ['index.html', indexHtml], ['play.html', playHtml], ['play-join.html', playJoinHtml], ['faq.js', faqJs]]) {
        assert.equal(src.includes('?v=236'), false, `${label} must have zero stale ?v=236 references`);
    }
    const jsDir = path.join(ROOT, 'public', 'js');
    for (const f of fs.readdirSync(jsDir).filter((n) => n.endsWith('.js'))) {
        const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
        assert.equal(src.includes('?v=236'), false, `public/js/${f} must have zero stale ?v=236 references`);
        const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
        assert.equal(/preserveDrawingBuffer\s*:\s*true/.test(codeOnly), false, `public/js/${f} must NOT set preserveDrawingBuffer: true`);
    }

    // Exact 3 top-level static ESM imports in koinonia-obby-core.js
    const obbyImports = obbySrc.match(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];/gm) || [];
    assert.equal(obbyImports.length, 3, `Expected exact 3 top-level static ESM imports in koinonia-obby-core.js, found ${obbyImports.length}`);

    // FAQ v237 parity & Clean Copy Rule (zero unnecessary "3D" labels in new v237 guides)
    assert.equal(FAQ_ASSET_VERSION, '246');
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must match renderFaqPageHtml() byte-for-byte');
    assert.ok(faqHtml.includes('Synced · v246 / Current Portal Features'));
    for (const guideId of [
        'growth-koinonia-v237-icon-first-avatar-wardrobe',
        'growth-koinonia-v237-real-life-role-and-lifetime-regalia',
        'growth-koinonia-v237-custom-avatar-portrait-podiums'
    ]) {
        const idx = faqHtml.indexOf(`id="${guideId}"`);
        assert.ok(idx > 0, `FAQ must include guide ${guideId}`);
        const slice = faqHtml.slice(idx, faqHtml.indexOf('</article>', idx));
        assert.equal(/\b3D\b/i.test(slice), false, `v237 FAQ guide "${guideId}" must avoid unnecessary "3D" labels`);
    }

    // v189 CSS guardrail intact
    const landIdx = ehCss.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0);
    assert.equal(ehCss.slice(landIdx).includes('margin-left: auto'), false, 'v189 CSS guardrail: zero margin-left: auto after landscape block');
});
