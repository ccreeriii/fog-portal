'use strict';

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
const repositoryRoot = path.resolve(__dirname, '..');

const {
    DEFAULT_KOINONIA_PLACES,
    SPORTS_DAILY_REWARD_CAP,
    SPORTS_SPARKS_PER_REWARDED_ROUND,
    SPORTS_CHALLENGE_PHRASES,
    initKoinoniaSchema
} = require('../lib/koinonia-schema');

const {
    FAQ_ASSET_VERSION,
    renderFaqPageHtml
} = require('../lib/help-faq');

function run(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function onRun(error) {
            if (error) return reject(error);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function all(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => (error ? reject(error) : resolve(rows || [])));
    });
}

function get(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => (error ? reject(error) : resolve(row || null)));
    });
}

function closeDatabase(database) {
    return new Promise((resolve, reject) => {
        database.close((error) => (error ? reject(error) : resolve()));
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
    destroy() {
        return this;
    }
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
            try {
                json = JSON.parse(text);
            } catch (_err) {
                json = null;
            }
            const responseHeaders = {};
            const rawHeaders = typeof res.getHeaders === 'function' ? res.getHeaders() : {};
            for (const [hk, hv] of Object.entries(rawHeaders)) {
                responseHeaders[hk.toLowerCase()] = hv;
            }
            resolve({
                status: res.statusCode,
                headers: responseHeaders,
                json,
                text,
                byteLength: buffer.length
            });
        };

        res.write = (chunk, encoding, callback) => {
            if (chunk) {
                bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'));
            }
            originalWrite(chunk, encoding, callback);
            return true;
        };

        res.end = (chunk, encoding, callback) => {
            if (chunk && typeof chunk !== 'function') {
                bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'));
            }
            const result = originalEnd(chunk, encoding, callback);
            finishResponse();
            return result;
        };

        res.once('finish', finishResponse);
        res.once('error', (err) => {
            if (!settled) {
                settled = true;
                reject(err);
            }
        });

        app(req, res, (err) => {
            if (!settled) {
                settled = true;
                if (err) reject(err);
                else {
                    res.statusCode = 404;
                    resolve({ status: 404, headers: {}, json: null, text: '', byteLength: 0 });
                }
            }
        });

        setImmediate(() => {
            if (payloadBuf) req.push(payloadBuf);
            req.push(null);
        });
    });
}

function assertZeroPii(payload, piiTokens, label) {
    const serialized = JSON.stringify(payload || {});
    for (const token of piiTokens) {
        assert.equal(serialized.includes(token), false, `${label}: must NEVER leak PII token "${token}"`);
    }
}

function extractIndexLocalAssets(html) {
    const urls = new Set();
    const linkPattern = /<link[^>]+href="(\/[^"#]+)"/gi;
    const scriptPattern = /<script[^>]+src="(\/[^"#]+)"/gi;
    let m;
    while ((m = linkPattern.exec(html)) !== null) {
        const u = m[1];
        if (!u.startsWith('/socket.io/') && (u.startsWith('/css/') || u.startsWith('/js/') || u === '/manifest.json')) {
            urls.add(u);
        }
    }
    while ((m = scriptPattern.exec(html)) !== null) {
        const u = m[1];
        if (!u.startsWith('/socket.io/') && (u.startsWith('/js/') || u.startsWith('/vendor/'))) {
            urls.add(u);
        }
    }
    return Array.from(urls);
}

function loadWorldMapModuleOffline(worldMapSource) {
    let disposedCount = 0;

    class Vec3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        setScalar(s) { this.x = s; this.y = s; this.z = s; return this; }
    }
    class Obj3D {
        constructor() {
            this.position = new Vec3();
            this.rotation = new Vec3();
            this.scale = new Vec3(1, 1, 1);
            this.children = [];
            this.parent = null;
            this.userData = {};
            this.matrix = {};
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
        traverse(cb) {
            cb(this);
            for (const child of this.children) {
                if (child && typeof child.traverse === 'function') child.traverse(cb);
            }
        }
        updateMatrix() {}
    }
    class MockGeo {
        constructor() { this.attributes = { position: { count: 0, array: new Float32Array(0) } }; }
        scale() {}
        rotateZ() {}
        computeVertexNormals() {}
        dispose() { disposedCount += 1; }
    }
    class MockMat {
        constructor(opts = {}) { Object.assign(this, opts); }
        dispose() { disposedCount += 1; }
    }
    class MockMesh extends Obj3D {
        constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; }
    }
    class MockInstancedMesh extends MockMesh {
        constructor(geometry, material, count) {
            super(geometry, material);
            this.count = count;
            this.instanceMatrix = { needsUpdate: false };
            this.instanceColor = { needsUpdate: false };
        }
        setMatrixAt() {}
        setColorAt() {}
    }
    class MockPointLight extends Obj3D {
        constructor(color, intensity = 1, distance = 10) {
            super();
            this.color = color;
            this.intensity = intensity;
            this.distance = distance;
        }
    }
    class MockTexture {
        constructor(canvas) { this.image = canvas; this.colorSpace = null; }
        dispose() { disposedCount += 1; }
    }

    const mockThree = {
        Group: Obj3D,
        Object3D: Obj3D,
        Vector3: Vec3,
        Mesh: MockMesh,
        Points: MockMesh,
        Sprite: MockMesh,
        InstancedMesh: MockInstancedMesh,
        PointLight: MockPointLight,
        CylinderGeometry: MockGeo,
        DodecahedronGeometry: MockGeo,
        IcosahedronGeometry: MockGeo,
        ConeGeometry: MockGeo,
        OctahedronGeometry: MockGeo,
        TorusGeometry: MockGeo,
        BoxGeometry: MockGeo,
        SphereGeometry: MockGeo,
        RingGeometry: MockGeo,
        CircleGeometry: MockGeo,
        TubeGeometry: MockGeo,
        BufferGeometry: MockGeo,
        BufferAttribute: class { constructor(a, s) { this.array = a; this.itemSize = s; } },
        CatmullRomCurve3: class {},
        Color: class { setHex() { return this; } },
        MeshStandardMaterial: MockMat,
        MeshBasicMaterial: MockMat,
        PointsMaterial: MockMat,
        SpriteMaterial: MockMat,
        CanvasTexture: MockTexture,
        SRGBColorSpace: 'srgb',
        DoubleSide: 2,
        AdditiveBlending: 2
    };

    const mockDocument = {
        createElement() {
            return {
                width: 384,
                height: 96,
                getContext() {
                    return {
                        clearRect() {},
                        beginPath() {},
                        moveTo() {},
                        lineTo() {},
                        quadraticCurveTo() {},
                        closePath() {},
                        fill() {},
                        stroke() {},
                        fillRect() {},
                        fillText() {},
                        save() {},
                        restore() {},
                        measureText(t) { return { width: String(t || '').length * 14 }; },
                        createRadialGradient() { return { addColorStop() {} }; }
                    };
                }
            };
        }
    };

    const transformed = worldMapSource
        .replace(/import\s+\*\s+as\s+THREE\s+from\s+['"][^'"]+['"];/, 'const THREE = __MOCK_THREE__;')
        .replace(/\bexport\s+const\s+/g, 'const ')
        .replace(/\bexport\s+function\s+/g, 'function ');

    const wrapped = `${transformed}\n__OUT__.exports = {
        DEFAULT_ARCHIPELAGO_PLACES,
        getDistrictChipLabel,
        getLandmarkSignLabel,
        buildSportsFestGroundsLandmark,
        disposeObjectTree,
        getDisposedCount: () => __GET_DISPOSED__()
    };`;

    const out = { exports: null };
    const ctx = vm.createContext({
        __MOCK_THREE__: mockThree,
        __OUT__: out,
        __GET_DISPOSED__: () => disposedCount,
        document: mockDocument,
        Math,
        Number,
        String,
        Array,
        Object,
        Set,
        Map,
        Float32Array,
        Boolean,
        parseInt
    });
    vm.runInContext(wrapped, ctx, { filename: 'koinonia-world-map.js' });
    return out.exports;
}

async function createIsolatedApp() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v171-sports-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'img'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'faq'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'vendor', 'three'), { recursive: true });

        const staticCopies = [
            ['public', 'index.html'],
            ['public', 'sw.js'],
            ['public', 'img', 'logo.png'],
            ['public', 'css', 'ember-haven-3d.css'],
            ['public', 'css', 'fog-faq.css'],
            ['public', 'js', 'ember-haven-3d.js'],
            ['public', 'js', 'ember-haven-chapters.js'],
            ['public', 'js', 'koinonia-world-map.js'],
            ['public', 'js', 'koinonia-postcard.js'],
            ['public', 'js', 'koinonia-sports.js'],
            ['public', 'js', 'fog-offline-cache.js'],
            ['public', 'js', 'fog-offline-outbox.js'],
            ['public', 'js', 'fog-faq.js'],
            ['public', 'faq', 'index.html'],
            ['public', 'faq', 'faq.js'],
            ['public', 'vendor', 'three', 'three.module.min.js'],
            ['public', 'vendor', 'three', 'three.core.min.js']
        ];
        for (const parts of staticCopies) {
            await fsp.cp(path.join(repositoryRoot, ...parts), path.join(temporaryRoot, ...parts));
        }
        for (const directory of ['terms', 'privacy']) {
            await fsp.cp(
                path.join(repositoryRoot, 'public', directory),
                path.join(temporaryRoot, 'public', directory),
                { recursive: true }
            );
        }

        const nodeModulesDir = path.join(repositoryRoot, 'node_modules');
        process.env.NODE_PATH = previousNodePath
            ? `${nodeModulesDir}${path.delimiter}${previousNodePath}`
            : nodeModulesDir;
        Module._initPaths();

        const serverSource = await fsp.readFile(path.join(repositoryRoot, 'server.js'), 'utf8');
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
            const qrCode = `FOG-SECRET-V171-${username.toUpperCase()}-${seq}`;
            const email = `${username}@secret-v171.test`;
            const mobile = `0917555${String(1000 + seq)}`;
            const birthday = '2004-06-15';
            const parentsName = `Private Parent ${seq}`;

            const yRes = await run(
                application.db,
                `INSERT INTO youth (name, age, email, mobile, birthday, parents_name, qr_code, password, profile_picture, account_tier, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    name,
                    19,
                    email,
                    mobile,
                    birthday,
                    parentsName,
                    qrCode,
                    'secret-hash-v171',
                    'data:image/png;base64,iVBORw0KGgo=',
                    'Committed Member',
                    '2026-09-01 09:00:00'
                ]
            );
            const youthId = yRes.lastID;

            const uRes = await run(
                application.db,
                `INSERT INTO users (username, password, permissions, youth_id, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                [username, 'hashed-user-pass-v171', JSON.stringify(permissions), youthId, '2026-09-01 09:00:00']
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `sess-v171-${username}-${Date.now()}-${seq}`;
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
                cookie: `koinonia_session=${sessionId}`,
                piiTokens: [email, mobile, birthday, parentsName, qrCode, 'secret-hash-v171']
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
                    if (key.startsWith(temporaryRoot)) {
                        delete require.cache[key];
                    }
                }
                if (previousNodePath === undefined) {
                    delete process.env.NODE_PATH;
                } else {
                    process.env.NODE_PATH = previousNodePath;
                }
                Module._initPaths();
                await fsp.rm(temporaryRoot, { recursive: true, force: true }).catch(() => {});
            }
        };
    } catch (err) {
        if (application && application.db) {
            await closeDatabase(application.db).catch(() => {});
        }
        if (previousNodePath === undefined) {
            delete process.env.NODE_PATH;
        } else {
            process.env.NODE_PATH = previousNodePath;
        }
        Module._initPaths();
        await fsp.rm(temporaryRoot, { recursive: true, force: true }).catch(() => {});
        throw err;
    }
}

test('v171 — Koinonia Sports Fest Grounds District, Portal Event Sync & 3D Free-Throw Hoops (Solo + Safe Friend Challenges)', async (t) => {
    const sandbox = await createIsolatedApp();
    t.after(async () => {
        await sandbox.cleanup();
    });

    const alice = await sandbox.createMemberSession({ name: 'Alice Cruz', username: 'alice_hoops' });
    const ben = await sandbox.createMemberSession({ name: 'Bartholomew Santos', username: 'ben_hoops' });
    const hidden = await sandbox.createMemberSession({ name: 'Incognito Reyes', username: 'hidden_hoops' });

    // Enable Matthew 6 Incognito Mode for `hidden`
    const prefRes = await sandbox.request('/api/koinonia/preferences', {
        method: 'PUT',
        cookie: hidden.cookie,
        body: { incognito_mode: 1 }
    });
    assert.equal(prefRes.status, 200);
    assert.equal(prefRes.json.preferences.incognito_mode, 1);

    await t.test('1. sports-fest-grounds Seeded Landmark, 3D Court Builder & Portal Sports Fest Event Keyword Sync', async () => {
        assert.equal(DEFAULT_KOINONIA_PLACES.length, 10, 'v241 must seed 10 core archipelago landmarks');
        const sfSeed = DEFAULT_KOINONIA_PLACES.find((p) => p.slug === 'sports-fest-grounds');
        assert.ok(sfSeed, 'sports-fest-grounds must be in DEFAULT_KOINONIA_PLACES');
        assert.equal(sfSeed.name, 'Sports Fest Grounds');

        // Verify idempotent schema init under PRAGMA foreign_keys = ON
        await run(sandbox.db, 'PRAGMA foreign_keys = ON');
        await initKoinoniaSchema(sandbox.db);
        await initKoinoniaSchema(sandbox.db);

        const placeRows = await all(sandbox.db, `SELECT slug, name FROM koinonia_places ORDER BY sort_order ASC, id ASC`);
        assert.equal(placeRows.length, 10);
        assert.ok(placeRows.some((r) => r.slug === 'sports-fest-grounds'));

        // Before any Sports Fest event exists -> sportsEventSynced is false
        const placesBefore = await sandbox.request('/api/koinonia/places', { cookie: alice.cookie });
        assert.equal(placesBefore.status, 200);
        const sfBefore = placesBefore.json.places.find((p) => p.slug === 'sports-fest-grounds');
        assert.ok(sfBefore);
        assert.equal(sfBefore.sportsEventSynced, false);
        assert.equal(sfBefore.upcomingEvent, null);

        // Insert a future Portal Sports Fest event matching sports keywords
        await run(
            sandbox.db,
            `INSERT INTO events (name, event_date, time_start, venue, event_points, created_at)
             VALUES ('FOG Annual Sports Fest & Basketball Tournament', '2099-08-22', '08:00', 'IEC Covered Court', 20, '2026-09-01 08:00:00')`
        );

        const placesAfter = await sandbox.request('/api/koinonia/places', { cookie: alice.cookie });
        assert.equal(placesAfter.status, 200);
        const sfAfter = placesAfter.json.places.find((p) => p.slug === 'sports-fest-grounds');
        assert.ok(sfAfter);
        assert.equal(sfAfter.sportsEventSynced, true);
        assert.ok(sfAfter.upcomingEvent);
        assert.match(sfAfter.upcomingEvent.title, /Sports Fest/i);
        assert.equal(sfAfter.upcomingEvent.venue, 'IEC Covered Court');
        assert.match(sfAfter.realLifeBonusNote, /Real-Life Activity Bonus/i);

        // Verify 3D Sports Fest Grounds landmark builder & GPU dispose() in mock Three.js VM
        const worldMapSrc = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'koinonia-world-map.js'), 'utf8');
        const mod = loadWorldMapModuleOffline(worldMapSrc);
        assert.equal(mod.DEFAULT_ARCHIPELAGO_PLACES.length, 10);
        assert.equal(mod.getLandmarkSignLabel(sfAfter), 'Sports Fest');
        assert.equal(mod.getDistrictChipLabel(sfAfter), 'Sports Fest');
        const animBag = { banners: [] };
        const courtGroup = mod.buildSportsFestGroundsLandmark(sfAfter, {}, animBag);
        assert.ok(courtGroup.children.length >= 12, 'Outdoor basketball court landmark must render slab, hoop, posts, and banners');
        assert.ok(animBag.banners.length >= 1, 'Synced Sports Fest pavilion must animate pennant banner');
        const beforeDispose = mod.getDisposedCount();
        mod.disposeObjectTree(courtGroup);
        assert.ok(mod.getDisposedCount() > beforeDispose, 'disposeObjectTree must dispose Sports Fest 3D resources');
    });

    await t.test('2. Score Validation (Spoof Rejection, Bounds, Daily Spark Cap, Idempotency) & Incognito Leaderboard Privacy', async () => {
        const unauth = await sandbox.request('/api/koinonia/sports/overview');
        assert.equal(unauth.status, 401);

        const unauthPost = await sandbox.request('/api/koinonia/sports/scores', {
            method: 'POST',
            body: { gameSlug: 'free-throw-hoops', score: 80, shotsMade: 6, shotsTotal: 10, maxStreak: 3 }
        });
        assert.equal(unauthPost.status, 401);

        // Reject spoofed score
        const spoofed = await sandbox.request('/api/koinonia/sports/scores', {
            method: 'POST',
            cookie: alice.cookie,
            body: { gameSlug: 'free-throw-hoops', score: 9999, shotsMade: 10, shotsTotal: 10, maxStreak: 10 }
        });
        assert.equal(spoofed.status, 400);
        assert.equal(spoofed.json.code, 'INVALID_SCORE');

        // Reject shotsMade > shotsTotal
        const badMade = await sandbox.request('/api/koinonia/sports/scores', {
            method: 'POST',
            cookie: alice.cookie,
            body: { gameSlug: 'free-throw-hoops', score: 110, shotsMade: 11, shotsTotal: 10, maxStreak: 5 }
        });
        assert.equal(badMade.status, 400);

        // Reject bad shotsTotal !== 10
        const badTotal = await sandbox.request('/api/koinonia/sports/scores', {
            method: 'POST',
            cookie: alice.cookie,
            body: { gameSlug: 'free-throw-hoops', score: 50, shotsMade: 5, shotsTotal: 12, maxStreak: 2 }
        });
        assert.equal(badTotal.status, 400);

        // Reject maxStreak > shotsMade
        const badStreak = await sandbox.request('/api/koinonia/sports/scores', {
            method: 'POST',
            cookie: alice.cookie,
            body: { gameSlug: 'free-throw-hoops', score: 50, shotsMade: 4, shotsTotal: 10, maxStreak: 6 }
        });
        assert.equal(badStreak.status, 400);

        // Submit valid round with Idempotency-Key & verify idempotent replay does not double-insert
        const idemKey = `v171-score-idem-${Date.now()}`;
        const r1 = await sandbox.request('/api/koinonia/sports/scores', {
            method: 'POST',
            cookie: alice.cookie,
            headers: { 'X-Idempotency-Key': idemKey },
            body: { gameSlug: 'free-throw-hoops', mode: 'solo', score: 112, shotsMade: 8, shotsTotal: 10, maxStreak: 4 }
        });
        assert.equal(r1.status, 201);
        assert.match(String(r1.headers['cache-control'] || ''), /no-store/i);
        assert.equal(r1.json.rewards.sparksAwarded, SPORTS_SPARKS_PER_REWARDED_ROUND);
        assert.equal(r1.json.rewards.lifePoints, 0, 'Sports mini-game must never inflate Life Points');

        const r1Replay = await sandbox.request('/api/koinonia/sports/scores', {
            method: 'POST',
            cookie: alice.cookie,
            headers: { 'X-Idempotency-Key': idemKey },
            body: { gameSlug: 'free-throw-hoops', mode: 'solo', score: 112, shotsMade: 8, shotsTotal: 10, maxStreak: 4 }
        });
        assert.equal(r1Replay.status, 201);
        assert.equal(r1Replay.json.scoreEntry.id, r1.json.scoreEntry.id, 'Idempotent replay must return identical scoreEntry ID');

        // Submit 4 more rounds to hit SPORTS_DAILY_REWARD_CAP (5/day), then verify 6th awards 0 sparks
        for (let i = 2; i <= SPORTS_DAILY_REWARD_CAP; i += 1) {
            const resp = await sandbox.request('/api/koinonia/sports/scores', {
                method: 'POST',
                cookie: alice.cookie,
                headers: { 'X-Idempotency-Key': `v171-cap-${i}-${Date.now()}` },
                body: { gameSlug: 'free-throw-hoops', mode: 'solo', score: 70, shotsMade: 6, shotsTotal: 10, maxStreak: 3 }
            });
            assert.equal(resp.status, 201);
            assert.equal(resp.json.rewards.sparksAwarded, SPORTS_SPARKS_PER_REWARDED_ROUND);
        }
        const sixthRound = await sandbox.request('/api/koinonia/sports/scores', {
            method: 'POST',
            cookie: alice.cookie,
            headers: { 'X-Idempotency-Key': `v171-cap-6-${Date.now()}` },
            body: { gameSlug: 'free-throw-hoops', mode: 'solo', score: 85, shotsMade: 7, shotsTotal: 10, maxStreak: 3 }
        });
        assert.equal(sixthRound.status, 201);
        assert.equal(sixthRound.json.rewards.sparksAwarded, 0, '6th round in a day must honor daily spark cap');
        assert.equal(sixthRound.json.rewards.remainingToday, 0);

        // Incognito member submits an even higher solo score (165) — must track personal best privately & stay hidden from leaderboard/opponents!
        const hiddenRound = await sandbox.request('/api/koinonia/sports/scores', {
            method: 'POST',
            cookie: hidden.cookie,
            body: { gameSlug: 'free-throw-hoops', mode: 'solo', score: 165, shotsMade: 10, shotsTotal: 10, maxStreak: 10 }
        });
        assert.equal(hiddenRound.status, 201);
        assert.equal(hiddenRound.json.personalBest.bestScore, 165);

        const hiddenOverview = await sandbox.request('/api/koinonia/sports/overview', { cookie: hidden.cookie });
        assert.equal(hiddenOverview.status, 200);
        assert.equal(hiddenOverview.json.incognitoMode, true);
        assert.equal(hiddenOverview.json.personalBest.bestScore, 165);

        const aliceOverview = await sandbox.request('/api/koinonia/sports/overview', { cookie: alice.cookie });
        assert.equal(aliceOverview.status, 200);
        assert.match(String(aliceOverview.headers['cache-control'] || ''), /no-store/i);
        assert.ok(aliceOverview.json.hasSyncedSportsEvent);
        assert.ok(aliceOverview.json.leaderboard.some((r) => r.youthId === alice.youthId));
        assert.equal(
            aliceOverview.json.leaderboard.some((r) => r.youthId === hidden.youthId),
            false,
            'Incognito member must NEVER appear on Sports leaderboard'
        );
        assert.equal(
            aliceOverview.json.opponents.some((o) => o.youthId === hidden.youthId),
            false,
            'Incognito member must NEVER appear in public opponent picker'
        );
        for (const entry of aliceOverview.json.leaderboard) {
            assert.ok(entry.firstName.length <= 8, 'Leaderboard firstName must be <= 8 chars');
        }
        assertZeroPii(aliceOverview.json, [...alice.piiTokens, ...ben.piiTokens, ...hidden.piiTokens], 'GET /sports/overview');
    });

    await t.test('3. Friend Challenge Lifecycle (Create -> Submit Win/Tie, Decline, Zero Free Text, No Self/Incognito Challenge)', async () => {
        // Reject custom free text phrase with HTTP 400 FREE_TEXT_FORBIDDEN
        const customPhrase = await sandbox.request('/api/koinonia/sports/challenges', {
            method: 'POST',
            cookie: alice.cookie,
            body: {
                opponentId: ben.youthId,
                presetPhrase: 'Hey meet me outside after church!',
                score: 100,
                shotsMade: 8,
                shotsTotal: 10,
                maxStreak: 4
            }
        });
        assert.equal(customPhrase.status, 400);
        assert.equal(customPhrase.json.code, 'FREE_TEXT_FORBIDDEN');

        // Reject extra free-text field even with valid presetPhrase
        const extraField = await sandbox.request('/api/koinonia/sports/challenges', {
            method: 'POST',
            cookie: alice.cookie,
            body: {
                opponentId: ben.youthId,
                presetPhrase: SPORTS_CHALLENGE_PHRASES[0],
                message: 'sneaky free text',
                score: 90,
                shotsMade: 7,
                shotsTotal: 10,
                maxStreak: 3
            }
        });
        assert.equal(extraField.status, 400);
        assert.equal(extraField.json.code, 'FREE_TEXT_FORBIDDEN');

        // Cannot challenge self
        const selfChallenge = await sandbox.request('/api/koinonia/sports/challenges', {
            method: 'POST',
            cookie: alice.cookie,
            body: {
                opponentId: alice.youthId,
                presetPhrase: SPORTS_CHALLENGE_PHRASES[0],
                score: 90,
                shotsMade: 7,
                shotsTotal: 10,
                maxStreak: 3
            }
        });
        assert.equal(selfChallenge.status, 400);
        assert.equal(selfChallenge.json.code, 'SELF_CHALLENGE_FORBIDDEN');

        // Cannot challenge incognito member
        const incogChallenge = await sandbox.request('/api/koinonia/sports/challenges', {
            method: 'POST',
            cookie: alice.cookie,
            body: {
                opponentId: hidden.youthId,
                presetPhrase: SPORTS_CHALLENGE_PHRASES[1],
                score: 90,
                shotsMade: 7,
                shotsTotal: 10,
                maxStreak: 3
            }
        });
        assert.equal(incogChallenge.status, 400);
        assert.equal(incogChallenge.json.code, 'OPPONENT_INCOGNITO');

        // Valid challenge #1: Alice (95) challenges Ben -> Ben submits 110 -> Ben wins!
        const ch1 = await sandbox.request('/api/koinonia/sports/challenges', {
            method: 'POST',
            cookie: alice.cookie,
            body: {
                opponentId: ben.youthId,
                presetPhrase: 'Beat my score!',
                score: 95,
                shotsMade: 7,
                shotsTotal: 10,
                maxStreak: 4
            }
        });
        assert.equal(ch1.status, 201);
        assert.equal(ch1.json.challenge.status, 'pending');
        assert.equal(ch1.json.challenge.opponentName, 'Barthol…'); // <= 8 chars safe truncation

        // Alice (non-opponent) cannot submit Ben's challenge
        const wrongSubmit = await sandbox.request(`/api/koinonia/sports/challenges/${ch1.json.challenge.id}/submit`, {
            method: 'POST',
            cookie: alice.cookie,
            body: { gameSlug: 'free-throw-hoops', score: 110, shotsMade: 8, shotsTotal: 10, maxStreak: 5 }
        });
        assert.equal(wrongSubmit.status, 403);

        const benSubmit = await sandbox.request(`/api/koinonia/sports/challenges/${ch1.json.challenge.id}/submit`, {
            method: 'POST',
            cookie: ben.cookie,
            body: { gameSlug: 'free-throw-hoops', score: 110, shotsMade: 8, shotsTotal: 10, maxStreak: 5 }
        });
        assert.equal(benSubmit.status, 200);
        assert.equal(benSubmit.json.challenge.status, 'completed');
        assert.equal(benSubmit.json.challenge.winnerId, ben.youthId);
        assert.equal(benSubmit.json.matchOutcome, 'opponent_win');

        // Valid challenge #2: Tie scenario (both 80 pts)
        const ch2 = await sandbox.request('/api/koinonia/sports/challenges', {
            method: 'POST',
            cookie: alice.cookie,
            body: {
                opponentId: ben.youthId,
                presetPhrase: 'Friendly match!',
                score: 80,
                shotsMade: 7,
                shotsTotal: 10,
                maxStreak: 3
            }
        });
        assert.equal(ch2.status, 201);
        const tieSubmit = await sandbox.request(`/api/koinonia/sports/challenges/${ch2.json.challenge.id}/submit`, {
            method: 'POST',
            cookie: ben.cookie,
            body: { gameSlug: 'free-throw-hoops', score: 80, shotsMade: 7, shotsTotal: 10, maxStreak: 3 }
        });
        assert.equal(tieSubmit.status, 200);
        assert.equal(tieSubmit.json.challenge.status, 'completed');
        assert.equal(tieSubmit.json.challenge.winnerId, null);
        assert.equal(tieSubmit.json.matchOutcome, 'tie');

        // Valid challenge #3: Polite decline
        const ch3 = await sandbox.request('/api/koinonia/sports/challenges', {
            method: 'POST',
            cookie: alice.cookie,
            body: {
                opponentId: ben.youthId,
                presetPhrase: "Let's shoot hoops!",
                score: 60,
                shotsMade: 6,
                shotsTotal: 10,
                maxStreak: 2
            }
        });
        assert.equal(ch3.status, 201);
        const decRes = await sandbox.request(`/api/koinonia/sports/challenges/${ch3.json.challenge.id}/decline`, {
            method: 'POST',
            cookie: ben.cookie,
            body: {}
        });
        assert.equal(decRes.status, 200);
        assert.equal(decRes.json.challenge.status, 'declined');

        const dbRow = await get(sandbox.db, `SELECT status FROM koinonia_sports_challenges WHERE id = ?`, [ch3.json.challenge.id]);
        assert.equal(dbRow.status, 'declined');
    });

    await t.test('4. public/js/koinonia-sports.js Asset Hygiene, SW Precache Parity (fog-portal-v243) & /faq/ v171 Sync', async () => {
        const [sportsJs, engineJs, swSource, indexHtml, staticFaqHtml, faqShim] = await Promise.all([
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'koinonia-sports.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8')
        ]);

        // GPU & disposal hygiene in koinonia-sports.js
        assert.equal(/preserveDrawingBuffer\s*:\s*true/.test(sportsJs), false, 'koinonia-sports.js must NEVER set preserveDrawingBuffer: true');
        assert.equal(/preserveDrawingBuffer\s*:\s*true/.test(engineJs), false, 'ember-haven-3d.js must NEVER set preserveDrawingBuffer: true');
        assert.ok(sportsJs.includes("from '/vendor/three/three.module.min.js'"), 'koinonia-sports.js must use local vendored Three.js');
        assert.ok(sportsJs.includes('dispose()'), 'koinonia-sports.js must expose dispose() cleanup');
        assert.ok(sportsJs.includes('cancelAnimationFrame'), 'koinonia-sports.js must cancel rAF on exit');
        assert.ok(sportsJs.includes('forceContextLoss'), 'koinonia-sports.js must release WebGL context on dispose');
        assert.ok(sportsJs.includes('removeEventListener'), 'koinonia-sports.js must unbind all listeners on exit');
        assert.ok(sportsJs.includes('escapeHtml('), 'koinonia-sports.js must escape dynamic HTML');

        // SW & index.html v171 parity
        assert.ok(swSource.includes("const CACHE_NAME = 'fog-portal-v243';"));
        assert.ok(swSource.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v243';"));
        assert.ok(swSource.includes("'/js/koinonia-sports.js?v=243'"), 'sw.js must precache /js/koinonia-sports.js?v=243');
        assert.ok(indexHtml.includes('fog_sw_reloaded_v199'), 'index.html must bump reload guard to v171');
        assert.ok(indexHtml.includes('<script type="module" src="/js/koinonia-sports.js?v=243"></script>'), 'index.html must link koinonia-sports.js?v=243');
        assert.ok(engineJs.includes("from './koinonia-sports.js?v=243'"), 'ember-haven-3d.js must import koinonia-sports.js?v=243');

        const indexAssets = extractIndexLocalAssets(indexHtml);
        for (const asset of indexAssets) {
            assert.ok(swSource.includes(`'${asset}'`), `sw.js must precache index.html asset ${asset}`);
        }

        // FAQ v171 sync
        assert.equal(FAQ_ASSET_VERSION, '243');
        const renderedFaq = renderFaqPageHtml({ authenticated: false });
        assert.equal(staticFaqHtml, renderedFaq, 'public/faq/index.html must stay 100% synced with lib/help-faq.js');
        assert.ok(staticFaqHtml.includes('v243 / Current Portal Features'));
        assert.ok(staticFaqHtml.includes('Sports Fest Grounds'));
        assert.ok(staticFaqHtml.includes('Free-Throw Hoops'));
        assert.ok(staticFaqHtml.includes('Real-Life Activity Bonus'));
        assert.ok(faqShim.includes('/js/fog-faq.js?v=243'));

        // HTTP 200 static serving check for /js/koinonia-sports.js
        const sportsRes = await sandbox.request('/js/koinonia-sports.js?v=243');
        assert.equal(sportsRes.status, 200);
    });
});
