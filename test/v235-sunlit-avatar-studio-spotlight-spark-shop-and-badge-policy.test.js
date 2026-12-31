'use strict';

/**
 * FOG Portal v235 — Sunlit Storybook Avatar Studio, Zoom-In Character Spotlight,
 * Daily Visit Sparks & Everyday Spark Shop vs. Unbuyable Real-Life Perks,
 * Leader Badge Visibility Policy (allow_hide_badges default OFF),
 * Visible Floating Pinned Badges & fog-portal-v243 Parity
 *
 * test/v235-sunlit-avatar-studio-spotlight-spark-shop-and-badge-policy.test.js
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
    SPARK_SHOP_CATALOG,
    UNLOCK_TIERS,
    UNLOCK_MILESTONES
} = require(path.join(ROOT, 'lib', 'koinonia-unlocks'));
const KoinoniaAvatar = require(path.join(ROOT, 'public', 'js', 'koinonia-avatar.js'));
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require(path.join(ROOT, 'lib', 'help-faq'));

function runSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function getSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || null)));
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
    let createdTextures = 0;
    let disposedTextures = 0;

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
    class MockSprite extends Obj3D {
        constructor(material) {
            super();
            this.material = material;
        }
    }
    class MockTexture {
        constructor(canvas) {
            createdTextures += 1;
            this.image = canvas;
            this.disposed = false;
            this.colorSpace = null;
        }
        dispose() {
            assert.equal(this.disposed, false, 'Texture must never be double-disposed');
            this.disposed = true;
            disposedTextures += 1;
        }
    }

    return {
        THREE: {
            Group: Obj3D,
            Object3D: Obj3D,
            Vector3: Vec3,
            Color: MockColor,
            Mesh: MockMesh,
            Sprite: MockSprite,
            CanvasTexture: MockTexture,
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
            SpriteMaterial: MockMat,
            DoubleSide: 2,
            SRGBColorSpace: 'srgb'
        },
        stats: () => ({ createdGeos, disposedGeos, createdMats, disposedMats, createdTextures, disposedTextures })
    };
}

async function createIsolatedApp() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v235-'));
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
                    20,
                    `${username}@v235.test`,
                    `0917999${String(1000 + seq)}`,
                    '2004-06-15',
                    `Guardian ${seq}`,
                    `FOG-V235-${username.toUpperCase()}-${seq}`,
                    'secret-hash-v235',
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
                [username, 'hashed-v235', JSON.stringify(permissions), youthId, '2026-10-01 09:00:00']
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({ userId, accepted: true });

            const sessionId = `sess-v235-${username}-${Date.now()}-${seq}`;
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

function loadWorldMapForV235() {
    const raw = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-world-map.js'), 'utf8');
    const transformed = raw
        .replace(/^import \* as THREE from '[^']+';\s*$/m, '')
        .replace(/\bexport const /g, 'const ')
        .replace(/\bexport function /g, 'function ')
        + `\nmodule.exports = { createAvatarNameSprite, createPilgrimAvatar, previewLocalAvatar, setAvatarPreviewYawOffset };`;

    const env = createMockThree();
    let canvasCreations = 0;
    const mockDoc = {
        createElement(tag) {
            if (tag === 'canvas') {
                canvasCreations += 1;
                return {
                    width: 224,
                    height: 96,
                    getContext() {
                        return {
                            clearRect() {}, beginPath() {}, arc() {}, moveTo() {}, lineTo() {},
                            quadraticCurveTo() {}, closePath() {}, fill() {}, stroke() {}, fillText() {},
                            measureText(s) { return { width: String(s || '').length * 12 }; }
                        };
                    }
                };
            }
            return {};
        }
    };
    const sandbox = {
        THREE: env.THREE,
        document: mockDoc,
        window: { KoinoniaAvatar },
        KoinoniaAvatar,
        module: { exports: {} },
        exports: {},
        Math, Number, String, Array, Object, Set, Map, Date, Boolean, Float32Array, parseInt, isFinite
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(transformed, sandbox, { filename: 'koinonia-world-map.v235.vm.js' });
    return {
        mod: sandbox.module.exports,
        THREE: env.THREE,
        stats: env.stats,
        getCanvasCreations: () => canvasCreations
    };
}

function loadEmberHavenEngineForV235() {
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
        navigator: { onLine: true, userAgent: 'NodeTestV235' },
        performance: { now: () => Date.now() },
        requestAnimationFrame: () => 0,
        cancelAnimationFrame: () => {},
        setTimeout, clearTimeout, setInterval, clearInterval,
        fetch: async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) }),
        THREE: env.THREE,
        KoinoniaAvatar,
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
            if (walker && walker.avatar && typeof walker.avatar.setPreviewYawOffset === 'function') {
                walker.avatar.setPreviewYawOffset(rad);
            }
            return rad;
        },
        Math, Date, Number, String, Boolean, Array, Object, Map, Set, JSON, Promise, RegExp, Error, console
    };
    const ctx = vm.createContext(sandbox);
    vm.runInContext(
        `(() => {\n${ehSrc.slice(bodyStart)}\nglobalThis.__EH__ = EmberHavenEngine;\n})();`,
        ctx,
        { filename: 'ember-haven-3d.v235.vm.js' }
    );
    return {
        engine: mockWindow.__EH__,
        THREE: env.THREE,
        stats: env.stats
    };
}

test('v235 — Sunlit Avatar Studio, Zoom-In Spotlight, Daily Sparks Shop vs. Unbuyable Real-Life Perks & Leader Badge Policy', async (t) => {
    const ctx = await createIsolatedApp();
    t.after(async () => { await ctx.cleanup(); });

    const leader = await ctx.createMemberSession({
        name: 'Pastor Celso',
        username: 'leader_v235',
        permissions: ['access_shepherd_lead', 'access_events', 'manage_koinonia_features']
    });
    const memberA = await ctx.createMemberSession({ name: 'Joshua Reyes', username: 'josh_v235' });
    const memberB = await ctx.createMemberSession({ name: 'Grace Lim', username: 'grace_v235' });
    const incogMember = await ctx.createMemberSession({ name: 'Quiet Paul', username: 'paul_v235' });

    // Seed 5 real-life gatherings for memberA so they earn First Spark, Harbor Regular, and Faithful Flame (sunburst-gold!)
    for (let i = 1; i <= 5; i += 1) {
        const ev = await runSql(
            ctx.db,
            `INSERT INTO events (name, event_date, time_start, venue, created_at) VALUES (?, ?, ?, ?, ?)`,
            [`Saturday GiG #${i}`, `2026-11-0${i}`, '16:00', 'FOG Center', '2026-11-01 08:00:00']
        );
        await runSql(
            ctx.db,
            `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 0, ?)`,
            [memberA.youthId, ev.lastID, `2026-11-0${i} 15:50:00`]
        );
    }

    // -----------------------------------------------------------------------
    // 1. Leader allow_hide_badges Policy (Default OFF) & Server Enforcement Proof
    // -----------------------------------------------------------------------
    await t.test('1. Leader allow_hide_badges Policy (Default OFF), Server Enforcement, RBAC 403 & Matthew 6 Incognito Independence', async () => {
        // Default OFF across policy, avatar, mirror, and unlocks
        const policy0 = await ctx.request('/api/koinonia/settings/policy', { cookie: memberA.cookie });
        assert.equal(policy0.status, 200);
        assert.equal(policy0.json.allowHideBadges, false);
        assert.equal(policy0.json.policy.allowHideBadges, false);

        const av0 = await ctx.request('/api/koinonia/avatar', { cookie: memberA.cookie });
        assert.equal(av0.status, 200);
        assert.equal(av0.json.allowHideBadges, false);

        const mirror0 = await ctx.request('/api/koinonia/mirror', { cookie: memberA.cookie });
        assert.equal(mirror0.status, 200);
        assert.equal(mirror0.json.allowHideBadges, false);

        const unlocks0 = await ctx.request('/api/koinonia/unlocks', { cookie: memberA.cookie });
        assert.equal(unlocks0.status, 200);
        assert.equal(unlocks0.json.allowHideBadges, false);

        // Ordinary member cannot change allowHideBadges -> HTTP 403
        const forbiddenPolicy = await ctx.request('/api/koinonia/settings/policy', {
            method: 'PUT',
            cookie: memberA.cookie,
            headers: { 'X-Idempotency-Key': `forb-pol-${Date.now()}` },
            body: { allowHideBadges: true }
        });
        assert.equal(forbiddenPolicy.status, 403);

        // Member A claims faithful-flame & pins it + equips sunburst-gold + stores hideBadges: true
        const claimRes = await ctx.request('/api/koinonia/unlocks/claim', {
            method: 'POST',
            cookie: memberA.cookie,
            headers: { 'X-Idempotency-Key': `claim-ff-${Date.now()}` },
            body: { slug: 'faithful-flame' }
        });
        assert.equal(claimRes.status, 200);

        const putAv = await ctx.request('/api/koinonia/avatar', {
            method: 'PUT',
            cookie: memberA.cookie,
            headers: { 'X-Idempotency-Key': `put-av-hide-${Date.now()}` },
            body: {
                robeColor: 'sunburst-gold',
                aura: 'soft-ember',
                pinnedBadges: ['faithful-flame'],
                hideBadges: true
            }
        });
        assert.equal(putAv.status, 200);
        // Server enforcement: allow_hide_badges === 0 ignores stored hideBadges: true!
        assert.equal(putAv.json.showcase.hideBadges, false, 'allow_hide_badges=0 must ignore stored hideBadges:true on PUT /avatar');
        assert.equal(putAv.json.showcase.highestTitle, 'Faithful Flame');
        assert.equal(putAv.json.showcase.pinnedBadges.length, 1);
        assert.ok(
            putAv.json.showcase.equippedRealLifePerks.some((p) => p.id === 'sunburst-gold' && p.unbuyableRealLife === true),
            'Showcase must list active real-life gear perks when visible'
        );

        // Check GET /avatar, GET /mirror, and GET /presence while allow_hide_badges === 0
        const getAv1 = await ctx.request('/api/koinonia/avatar', { cookie: memberA.cookie });
        assert.equal(getAv1.json.showcase.hideBadges, false);
        assert.equal(getAv1.json.showcase.highestTitle, 'Faithful Flame');

        const getMir1 = await ctx.request('/api/koinonia/mirror', { cookie: memberA.cookie });
        assert.equal(getMir1.json.showcase.hideBadges, false);
        assert.equal(getMir1.json.showcase.highestTitle, 'Faithful Flame');

        // Member A, Member B, and Incognito Member join live presence
        await ctx.request('/api/koinonia/presence', { method: 'POST', cookie: memberA.cookie, body: { seatIndex: 1, state: 'seated' } });
        await ctx.request('/api/koinonia/presence', { method: 'POST', cookie: memberB.cookie, body: { seatIndex: 2, state: 'seated' } });
        await ctx.request('/api/koinonia/preferences', { method: 'PUT', cookie: incogMember.cookie, body: { incognito_mode: true } });
        await ctx.request('/api/koinonia/presence', { method: 'POST', cookie: incogMember.cookie, body: { seatIndex: 3, state: 'seated' } });

        const presDefault = await ctx.request('/api/koinonia/presence', { cookie: memberB.cookie });
        assert.equal(presDefault.status, 200);
        const peerAVisible = presDefault.json.innerCircle.find((m) => m.youthId === memberA.youthId);
        assert.ok(peerAVisible && peerAVisible.showcase);
        assert.equal(peerAVisible.showcase.hideBadges, false, 'Presence must ignore hideBadges:true while allow_hide_badges=0');
        assert.equal(peerAVisible.showcase.highestTitle, 'Faithful Flame');
        assert.equal(peerAVisible.showcase.pinnedBadges.length, 1);
        assert.equal(peerAVisible.showcase.attendedEvents, 5);

        // Matthew 6 incognito member stays completely hidden regardless of allow_hide_badges=0
        const incogSeen = presDefault.json.innerCircle.some((m) => m.youthId === incogMember.youthId)
            || presDefault.json.roster.some((m) => m.youthId === incogMember.youthId);
        assert.equal(incogSeen, false, 'Matthew 6 incognito_mode must stay completely hidden even when allow_hide_badges=0');

        // Leader enables allowHideBadges: true -> Member A's stored hideBadges: true immediately takes effect!
        const enableRes = await ctx.request('/api/koinonia/settings/policy', {
            method: 'PUT',
            cookie: leader.cookie,
            headers: { 'X-Idempotency-Key': `pol-on-${Date.now()}` },
            body: { allowHideBadges: true }
        });
        assert.equal(enableRes.status, 200);
        assert.equal(enableRes.json.allowHideBadges, true);

        const presEnabled = await ctx.request('/api/koinonia/presence', { cookie: memberB.cookie });
        const peerAHidden = presEnabled.json.innerCircle.find((m) => m.youthId === memberA.youthId);
        assert.equal(peerAHidden.showcase.hideBadges, true);
        assert.equal(peerAHidden.showcase.highestTitle, null);
        assert.deepEqual(peerAHidden.showcase.pinnedBadges, []);

        // Leader disables allowHideBadges: false again -> Member A showcase immediately reappears!
        const disableRes = await ctx.request('/api/koinonia/settings/policy', {
            method: 'PUT',
            cookie: leader.cookie,
            headers: { 'X-Idempotency-Key': `pol-off-${Date.now()}` },
            body: { allowHideBadges: false }
        });
        assert.equal(disableRes.status, 200);
        assert.equal(disableRes.json.allowHideBadges, false);

        const presReverted = await ctx.request('/api/koinonia/presence', { cookie: memberB.cookie });
        const peerAReverted = presReverted.json.innerCircle.find((m) => m.youthId === memberA.youthId);
        assert.equal(peerAReverted.showcase.hideBadges, false);
        assert.equal(peerAReverted.showcase.highestTitle, 'Faithful Flame');
    });

    // -----------------------------------------------------------------------
    // 2. Daily Visit Sparks & Everyday Spark Shop vs. Unbuyable Real-Life Perks Proof
    // -----------------------------------------------------------------------
    await t.test('2. Daily Visit Sparks (+20, 0 LP, Idempotent), Spark Shop Purchase, 403 REAL_LIFE_ONLY_UNBUYABLE & Exact 31 Tables', async () => {
        // Value ladder separation check
        assert.equal(SPARK_SHOP_CATALOG.length, 8, 'Expected exact 8 Everyday Spark Shop items');
        assert.deepEqual(Object.keys(UNLOCK_TIERS), ['starter', 'digital_keepsake', 'gatherer', 'steward', 'legend']);
        const maxShopValue = Math.max(...SPARK_SHOP_CATALOG.map((i) => i.value));
        const minRealLifeValue = Math.min(...UNLOCK_MILESTONES.filter((m) => m.isRealLife).map((m) => m.value));
        assert.ok(maxShopValue <= 35 && maxShopValue < minRealLifeValue, `Spark Shop (${maxShopValue}) must sit strictly below Real-Life (${minRealLifeValue})`);

        // Member B claims Daily Visit Sparks (+20 Sparks, 0 Life Points)
        const lpBefore = await getSql(ctx.db, `SELECT COUNT(*) AS cnt FROM point_transactions WHERE youth_id = ?`, [memberB.youthId]);
        const daily1 = await ctx.request('/api/koinonia/daily-sparks/claim', {
            method: 'POST',
            cookie: memberB.cookie,
            headers: { 'X-Idempotency-Key': `daily-1-${Date.now()}` },
            body: {}
        });
        assert.equal(daily1.status, 200);
        assert.equal(daily1.json.alreadyClaimedToday, false);
        assert.equal(daily1.json.sparksAwarded, 20);
        assert.equal(daily1.json.lifePointsAwarded, 0);
        assert.equal(daily1.json.sparkBalance, 20);
        assert.equal(daily1.json.canClaimDailySparks, false);

        const lpAfter = await getSql(ctx.db, `SELECT COUNT(*) AS cnt FROM point_transactions WHERE youth_id = ?`, [memberB.youthId]);
        assert.equal(Number(lpAfter.cnt), Number(lpBefore.cnt), 'Daily Visit Sparks must award ZERO Life Points');

        // Duplicate same-day claim awards 0 extra sparks
        const daily2 = await ctx.request('/api/koinonia/daily-sparks/claim', {
            method: 'POST',
            cookie: memberB.cookie,
            headers: { 'X-Idempotency-Key': `daily-2-${Date.now()}` },
            body: {}
        });
        assert.equal(daily2.status, 200);
        assert.equal(daily2.json.alreadyClaimedToday, true);
        assert.equal(daily2.json.sparksAwarded, 0);
        assert.equal(daily2.json.sparkBalance, 20);

        // Insufficient Sparks -> HTTP 400 INSUFFICIENT_SPARKS
        const brokeBuy = await ctx.request('/api/koinonia/shop/buy', {
            method: 'POST',
            cookie: memberB.cookie,
            headers: { 'X-Idempotency-Key': `buy-broke-${Date.now()}` },
            body: { itemId: 'mint-breeze' }
        });
        assert.equal(brokeBuy.status, 400);
        assert.equal(brokeBuy.json.error, 'INSUFFICIENT_SPARKS');

        // Equipping unowned Spark Shop item -> HTTP 403 ITEM_LOCKED
        const equipLockedShop = await ctx.request('/api/koinonia/avatar', {
            method: 'PUT',
            cookie: memberB.cookie,
            headers: { 'X-Idempotency-Key': `equip-shop-locked-${Date.now()}` },
            body: { robeColor: 'mint-breeze' }
        });
        assert.equal(equipLockedShop.status, 403);
        assert.equal(equipLockedShop.json.error, 'ITEM_LOCKED');

        // Seed 500 Sparks for memberB and verify Real-Life Gatherer/Legend perks are STRICTLY UNBUYABLE!
        await runSql(
            ctx.db,
            `UPDATE koinonia_avatars SET daily_shop_json = ? WHERE youth_id = ?`,
            [JSON.stringify({ sparkBalance: 500, lastDailyClaimDate: '2026-12-30', dailyStreak: 3, purchasedItemIds: [] }), memberB.youthId]
        );

        for (const forbiddenRealLifeId of ['sunburst-gold', 'ceremonial-cape', 'golden-torch', 'sunrise-halo']) {
            const unbuyableRes = await ctx.request('/api/koinonia/shop/buy', {
                method: 'POST',
                cookie: memberB.cookie,
                headers: { 'X-Idempotency-Key': `buy-rl-${forbiddenRealLifeId}-${Date.now()}` },
                body: { itemId: forbiddenRealLifeId }
            });
            assert.equal(unbuyableRes.status, 403, `Attempting to buy "${forbiddenRealLifeId}" MUST return HTTP 403`);
            assert.equal(unbuyableRes.json.error, 'REAL_LIFE_ONLY_UNBUYABLE');
        }

        // Unknown item -> HTTP 400 INVALID_SHOP_ITEM
        const badShopItem = await ctx.request('/api/koinonia/shop/buy', {
            method: 'POST',
            cookie: memberB.cookie,
            headers: { 'X-Idempotency-Key': `buy-bad-${Date.now()}` },
            body: { itemId: 'diamond-wings-999' }
        });
        assert.equal(badShopItem.status, 400);
        assert.equal(badShopItem.json.error, 'INVALID_SHOP_ITEM');

        // Valid Spark Shop purchase -> HTTP 200, deducts 40 Sparks, idempotent on re-buy, equippable via PUT /avatar!
        const buyOk = await ctx.request('/api/koinonia/shop/buy', {
            method: 'POST',
            cookie: memberB.cookie,
            headers: { 'X-Idempotency-Key': `buy-mint-${Date.now()}` },
            body: { itemId: 'mint-breeze' }
        });
        assert.equal(buyOk.status, 200);
        assert.equal(buyOk.json.alreadyOwned, false);
        assert.equal(buyOk.json.sparkBalance, 460);
        assert.ok(buyOk.json.purchasedItemIds.includes('mint-breeze'));

        const buyAgain = await ctx.request('/api/koinonia/shop/buy', {
            method: 'POST',
            cookie: memberB.cookie,
            headers: { 'X-Idempotency-Key': `buy-mint-again-${Date.now()}` },
            body: { itemId: 'mint-breeze' }
        });
        assert.equal(buyAgain.status, 200);
        assert.equal(buyAgain.json.alreadyOwned, true);
        assert.equal(buyAgain.json.sparkBalance, 460, 'Re-buying owned item must NOT double-charge');

        const equipPurchased = await ctx.request('/api/koinonia/avatar', {
            method: 'PUT',
            cookie: memberB.cookie,
            headers: { 'X-Idempotency-Key': `equip-mint-${Date.now()}` },
            body: { robeColor: 'mint-breeze' }
        });
        assert.equal(equipPurchased.status, 200);
        assert.equal(equipPurchased.json.avatar.robeColor, 'mint-breeze');

        // Verify GET /api/koinonia/unlocks marks every Real-Life Gatherer/Steward/Legend item unbuyableRealLife: true
        const uRes = await ctx.request('/api/koinonia/unlocks', { cookie: memberB.cookie });
        assert.equal(uRes.status, 200);
        assert.equal(uRes.json.sparkBalance, 460);
        const sunburstItem = uRes.json.items.robeColor.find((x) => x.id === 'sunburst-gold');
        assert.ok(sunburstItem && sunburstItem.unbuyableRealLife === true && /cannot be bought with Sparks/i.test(sunburstItem.howToUnlock));

        // Exact 31 koinonia_* SQLite tables + 2 new additive columns
        const tables = await allSql(ctx.db, `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC`);
        assert.equal(tables.length, 31, `Expected exact 31 koinonia_* tables, found ${tables.length}`);

        const stCols = new Set((await allSql(ctx.db, `PRAGMA table_info(koinonia_screentime_settings)`)).map((c) => c.name));
        assert.ok(stCols.has('allow_hide_badges'), 'koinonia_screentime_settings must have allow_hide_badges');
        const avCols = new Set((await allSql(ctx.db, `PRAGMA table_info(koinonia_avatars)`)).map((c) => c.name));
        assert.ok(avCols.has('daily_shop_json'), 'koinonia_avatars must have daily_shop_json');
    });

    // -----------------------------------------------------------------------
    // 3. Sunlit Avatar Studio, Zoom-In Spotlight, Floating Pins, Dual Shortcuts & Parity Proof
    // -----------------------------------------------------------------------
    await t.test('3. Avatar Spark Shop Geometry/Dispose, Pedestal, Floating Pins, Zoom-In Spotlight, Dual Shortcuts, Info Bar & v235 Parity', async () => {
        // 3a. koinonia-avatar.js builds & cleanly disposes all 8 Spark Shop items + chest crest + auras + pedestal
        const mock = createMockThree();
        const avGroup = KoinoniaAvatar.buildAvatarParts(mock.THREE, {
            robeColor: 'mint-breeze',
            hairStyle: 'short',
            hairColor: 'espresso',
            skinTone: 'tone-3',
            accessory: 'acoustic-ukulele',
            headwear: 'straw-sunhat',
            backGear: 'daypack-canvas',
            aura: 'sunrise-halo',
            pinnedBadges: ['faithful-flame', 'crew-builder']
        });

        let foundChestCrest = false;
        avGroup.traverse((n) => { if (n && n.name === 'avatar-chest-crest-pins') foundChestCrest = true; });
        assert.equal(foundChestCrest, true, 'Equipped pinnedBadges must mount visible chest crest pin group');

        // Swap across remaining Spark Shop items & auras to test disposal of replaced subtrees
        KoinoniaAvatar.applyAvatarAppearance(avGroup, mock.THREE, {
            robeColor: 'lavender-dusk',
            hairStyle: 'curly',
            hairColor: 'warm-black',
            skinTone: 'tone-4',
            accessory: 'wooden-canteen',
            headwear: 'bucket-hat',
            backGear: 'ribbon-streamer',
            aura: 'starlight-ring',
            pinnedBadges: ['faithful-flame']
        });
        KoinoniaAvatar.animateAvatarFlair(avGroup, 1.25, false);

        const pedestal = KoinoniaAvatar.buildShowcasePedestal(mock.THREE);
        assert.equal(pedestal.name, 'koinonia-showcase-pedestal');
        assert.ok(pedestal.children.length >= 6, 'Mossy coastal stone pedestal must include base, slab, gold rim, and moss tufts');

        KoinoniaAvatar.disposeAvatarParts(avGroup);
        KoinoniaAvatar.disposeShowcasePedestal(pedestal);
        const s = mock.stats();
        assert.ok(s.createdGeos > 0 && s.createdMats > 0);
        assert.equal(s.disposedGeos, s.createdGeos, 'Every geometry created for Spark Shop, crest, aura & pedestal must dispose cleanly');
        assert.equal(s.disposedMats, s.createdMats, 'Every material created for Spark Shop, crest, aura & pedestal must dispose cleanly');

        // 3b. koinonia-world-map.js floating pinned badge pips & tappable localAvatarHitMesh
        const wm = loadWorldMapForV235();
        const selfAv = wm.mod.createPilgrimAvatar({
            name: 'Joshua',
            isSelf: true,
            seated: true,
            pinnedBadges: [{ slug: 'faithful-flame', icon: '🔥', tier: 'gatherer', frameColor: '#0284C7' }]
        });
        assert.ok(selfAv.localAvatarHitMesh && selfAv.localAvatarHitMesh.userData.isLocalSelf === true, 'Local avatar must expose tappable localAvatarHitMesh with isLocalSelf:true');
        assert.equal(selfAv.nameSprite.userData.pinnedBadgesCount, 1);

        const canvasesAfterInit = wm.getCanvasCreations();
        // Calling setPinnedBadges with identical pins does NOT regenerate sprite (zero per-frame redraw)
        assert.equal(selfAv.setPinnedBadges([{ slug: 'faithful-flame', icon: '🔥', tier: 'gatherer', frameColor: '#0284C7' }]), false);
        assert.equal(wm.getCanvasCreations(), canvasesAfterInit);
        // Changing pins DOES regenerate sprite cleanly
        assert.equal(selfAv.setPinnedBadges([
            { slug: 'faithful-flame', icon: '🔥', tier: 'gatherer', frameColor: '#0284C7' },
            { slug: 'crew-builder', icon: '🎤', tier: 'steward', frameColor: '#D97706' }
        ]), true);
        assert.equal(selfAv.nameSprite.userData.pinnedBadgesCount, 2);
        assert.equal(wm.getCanvasCreations(), canvasesAfterInit + 1);
        selfAv.dispose();

        // 3c. Node VM Runtime test of EmberHavenEngine: Dual Shortcuts, Zoom-In Spotlight (Self & Teammate), Diamond Tabs & Info Strip
        const { engine, THREE } = loadEmberHavenEngineForV235();
        let hudHtml = '';
        let sheetHtml = '';
        let infoBarInner = '';
        engine.isOpenFlag = true;
        engine.mode = 'sanctuary';
        engine.state = { profile: { streak_days: 3, ember_sparks: 40, lantern_level: 2 }, sanctuary: { tree_stage: 2, community_water_total: 100 } };
        engine.hudEl = {
            classList: { add() {}, remove() {}, toggle() {} },
            get innerHTML() { return hudHtml; },
            set innerHTML(v) { hudHtml = String(v || ''); },
            querySelector: () => null
        };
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
        engine.avatarState.canClaimDailySparks = true;
        engine.avatarState.sparkBalance = 60;
        engine.avatarState.allowHideBadges = false;
        engine.avatarState.unlocks = {
            highestTitle: 'Faithful Flame',
            highestTitleTier: 'gatherer',
            highestTitleIcon: '🔥',
            unclaimedSlugs: [],
            claimedSlugs: ['island-explorer', 'faithful-flame'],
            badges: [{
                slug: 'faithful-flame', name: 'Faithful Flame', icon: '🔥', tier: 'gatherer', tierLabel: 'Gatherer',
                value: 120, isRealLife: true, unbuyableRealLife: true, progress: 5, target: 5, unitLabel: 'Gatherings',
                earned: true, claimed: true, claimable: false,
                howEarned: 'Attended 5+ real-life FOG gatherings',
                howToUnlock: 'Attend 5 real-life gatherings — Real-Life Only, cannot be bought with Sparks'
            }],
            items: {
                robeColor: [{
                    slot: 'robeColor', id: 'sunburst-gold', label: 'Sunburst Gold', hex: '#F59E0B',
                    tier: 'gatherer', tierLabel: 'Gatherer', value: 120, isRealLife: true, unbuyableRealLife: true,
                    unlocked: false, claimable: false, progress: 2, target: 5, unitLabel: 'Gatherings',
                    howToUnlock: 'Attend 5 real-life gatherings — Real-Life Only, cannot be bought with Sparks'
                }],
                accessory: [], headwear: [], backGear: [], aura: []
            },
            showcase: {
                highestTitle: 'Faithful Flame', highestTitleTier: 'gatherer', highestTitleIcon: '🔥',
                pinnedBadges: [{
                    slug: 'faithful-flame', name: 'Faithful Flame', icon: '🔥', tier: 'gatherer', tierLabel: 'Gatherer',
                    value: 120, valuePoints: 120, isRealLife: true, howToUnlock: 'Attend 5 real-life gatherings — Real-Life Only, cannot be bought with Sparks'
                }],
                equippedRealLifePerks: [{
                    slot: 'robeColor', id: 'sunburst-gold', label: 'Sunburst Gold', icon: '🔥', tier: 'gatherer', tierLabel: 'Gatherer',
                    value: 120, valuePoints: 120, unbuyableRealLife: true, howToUnlock: 'Attend 5 real-life gatherings — Real-Life Only, cannot be bought with Sparks'
                }],
                attendedEvents: 5, servedEvents: 2, hideBadges: false, roomPrivacy: 'community'
            }
        };

        // Dual Wardrobe Shortcuts in HUD
        engine.renderHUD();
        assert.ok(hudHtml.includes('data-eh-topbar-avatar-shortcut="1"'), 'Top bar must render compact 👕 Wardrobe shortcut');
        assert.ok(hudHtml.includes('data-eh-side-avatar-shortcut="1"'), 'Right-side action stack must render 👕 Look shortcut');
        assert.ok(hudHtml.includes('data-eh-wardrobe-dot="1"'), 'Top bar shortcut must show sunrise-gold dot when Daily Sparks are ready');

        // Setup sanctuary walker & teammate mesh for Zoom-In Spotlight test
        const islandGroup = new THREE.Group();
        const selfGroup = new THREE.Group();
        selfGroup.position.set(2, 0.85, 3.8);
        const peerGroup = new THREE.Group();
        peerGroup.position.set(-2.5, 0.85, 3.2);
        let peerYaw = 0;
        const peerAvatarMock = { group: peerGroup, setPreviewYawOffset(r) { peerYaw = r; } };
        engine.sanctuaryCtx = {
            islandGroup,
            playerWalker: {
                avatar: { group: selfGroup, setPreviewYawOffset() {}, setAvatarAppearance() {}, setPinnedBadges() {} },
                state: 'seated',
                activeWalk: null
            },
            presenceMeshes: new Map([
                ['member_77', {
                    actorKey: 'member_77', youthId: 77, firstName: 'Grace', badgeKind: 'member',
                    group: peerGroup, avatar: peerAvatarMock,
                    showcase: engine.avatarState.unlocks.showcase
                }]
            ])
        };
        engine.orbitState = {
            azimuth: 0.4, targetAzimuth: 0.4, elevation: 0.55, targetElevation: 0.55,
            radius: 26, targetRadius: 26, lookX: 0, targetLookX: 0, lookY: 1, targetLookY: 1, lookZ: 0, targetLookZ: 0,
            focusSlug: null, avatarPreviewActive: false, minRadiusOverride: null
        };

        // Spotlight SELF
        engine.openCharacterSpotlight({ isSelf: true });
        assert.equal(engine.spotlightState.open, true);
        assert.equal(engine.orbitState.focusSlug, '__character_spotlight__');
        assert.ok(engine.sanctuaryCtx.showcasePedestal && engine.sanctuaryCtx.showcasePedestal.visible === true, 'Pedestal must mount visibly on self spotlight');
        assert.ok(sheetHtml.includes('id="ehInspectAvatarModal"'));
        assert.ok(sheetHtml.includes('data-eh-spotlight-badge-card="faithful-flame"'));
        assert.ok(sheetHtml.includes('data-eh-spotlight-perk-card="sunburst-gold"'));
        assert.ok(sheetHtml.includes('👕 Customize Look') && sheetHtml.includes('🖼️ Ember Gallery') && sheetHtml.includes('✨ Grace Report'));

        engine.closeCharacterSpotlight();
        assert.equal(engine.spotlightState.open, false);
        assert.equal(engine.orbitState.targetRadius, 26, 'Closing spotlight must restore exact previous camera radius');
        assert.equal(engine.sanctuaryCtx.showcasePedestal.visible, false, 'Closing spotlight must hide pedestal');

        // Spotlight TEAMMATE
        engine.openCharacterSpotlight({ isSelf: false, actorKey: 'member_77', youthId: 77, displayName: 'Grace' });
        assert.equal(engine.spotlightState.open, true);
        assert.ok(sheetHtml.includes('data-eh-spotlight-phrase=') && sheetHtml.includes('data-eh-visit-gallery="77"'));
        engine.turnSpotlightAvatar('right');
        assert.ok(Math.abs(peerYaw) > 0, 'Turn button must rotate inspected teammate avatar');
        engine.closeCharacterSpotlight();
        assert.equal(peerYaw, 0, 'Closing teammate spotlight must reset teammate yaw');
        assert.equal(engine.orbitState.targetRadius, 26);

        // Open Sunlit Avatar Studio & test Diamond Tabs, Hidden hide-badges toggle, and Hover/Tap Info Strip
        engine.openAvatarModal();
        assert.ok(sheetHtml.includes('eh-avatar-diamond-tabs'), 'Avatar Studio must render diamond category tabs');
        assert.ok(sheetHtml.includes('data-eh-wardrobe-info-bar="1"'), 'Avatar Studio must render Hover/Tap How-to-Get-It info strip');
        assert.ok(sheetHtml.includes('data-eh-claim-daily-sparks="1"'), 'Avatar Studio must show Claim +20 Daily Sparks button');
        assert.equal(sheetHtml.includes('data-eh-wardrobe-hide-badges="1"'), false, 'Hide My Badges toggle must stay hidden when allowHideBadges=false');

        // Hover/Tap sunburst-gold -> info strip updates with Real-Life Only explanation!
        engine.inspectWardrobeEntry({ slot: 'robeColor', id: 'sunburst-gold' });
        assert.ok(infoBarInner.includes('Sunburst Gold') && infoBarInner.includes('cannot be bought with Sparks'), 'Info strip must update with Sunburst Gold Real-Life Only details');

        // Hover/Tap badge -> info strip updates with badge details!
        engine.inspectWardrobeEntry({ badgeSlug: 'faithful-flame' });
        assert.ok(infoBarInner.includes('Faithful Flame') && infoBarInner.includes('120 pts'), 'Info strip must update with badge details');

        // When allowHideBadges=true on Badges tab, toggle appears
        engine.avatarState.allowHideBadges = true;
        engine.avatarState.activeTab = 'badges';
        engine.renderAvatarModal();
        assert.ok(sheetHtml.includes('data-eh-wardrobe-hide-badges="1"'), 'Hide My Badges toggle must appear when Leader enables allowHideBadges=true');

        // 3d. v235 Parity, Exact 3 Obby ESM Imports, Clean Copy & v189 CSS Guardrail
        const [sw, indexHtml, playHtml, playJoinHtml, faqHtml, faqJs, ehCss, obbySrc] = await Promise.all([
            fsp.readFile(path.join(ROOT, 'public', 'sw.js'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'index.html'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'play.html'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'play-join.html'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'faq', 'index.html'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'faq', 'faq.js'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'js', 'koinonia-obby-core.js'), 'utf8')
        ]);

        assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v243';"));
        assert.ok(sw.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v243';"));
        for (const [label, src] of [['sw.js', sw], ['index.html', indexHtml], ['play.html', playHtml], ['play-join.html', playJoinHtml], ['faq.js', faqJs]]) {
            assert.equal(src.includes('?v=234'), false, `${label} must have zero stale ?v=234 references`);
        }
        const jsDir = path.join(ROOT, 'public', 'js');
        for (const f of fs.readdirSync(jsDir).filter((n) => n.endsWith('.js'))) {
            const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
            assert.equal(src.includes('?v=234'), false, `public/js/${f} must have zero stale ?v=234 references`);
        }

        // Exact 3 top-level static ESM imports in koinonia-obby-core.js
        const obbyImports = obbySrc.match(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];/gm) || [];
        assert.equal(obbyImports.length, 3, `Expected exact 3 top-level static ESM imports in koinonia-obby-core.js, found ${obbyImports.length}`);

        // FAQ v235 parity & Clean Copy Rule (zero unnecessary "3D" labels in new v235 FAQ guides)
        assert.equal(FAQ_ASSET_VERSION, '243');
        assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }));
        assert.ok(faqHtml.includes('Synced · v243 / Current Portal Features'));
        for (const guideId of [
            'growth-koinonia-v235-sunlit-avatar-studio-and-spark-shop',
            'growth-koinonia-v235-unbuyable-real-life-perks',
            'growth-koinonia-v235-character-spotlight-and-pinned-badges',
            'growth-koinonia-v235-leader-badge-visibility-policy'
        ]) {
            const idx = faqHtml.indexOf(`id="${guideId}"`);
            assert.ok(idx > 0, `FAQ must include guide ${guideId}`);
            const slice = faqHtml.slice(idx, faqHtml.indexOf('</article>', idx));
            assert.equal(/\b3D\b/i.test(slice), false, `v235 FAQ guide "${guideId}" must avoid unnecessary "3D" labels`);
        }

        // v189 CSS guardrail intact
        const landIdx = ehCss.indexOf('@media (orientation: landscape) and (max-height: 540px)');
        assert.ok(landIdx > 0);
        assert.equal(ehCss.slice(landIdx).includes('margin-left: auto'), false, 'v189 CSS guardrail: zero margin-left: auto after landscape block');
    });
});
