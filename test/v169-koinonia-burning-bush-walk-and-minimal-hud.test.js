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
    DEFAULT_KOINONIA_PLACES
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

/**
 * Loads pure functions + 3D world builders from public/js/koinonia-world-map.js
 * in a lightweight offline Node VM using a minimal mock THREE engine.
 */
function loadWorldMapModuleOffline(worldMapSource) {
    let disposedCount = 0;

    class Vec3 {
        constructor(x = 0, y = 0, z = 0) {
            this.x = x;
            this.y = y;
            this.z = z;
        }
        set(x, y, z) {
            this.x = x;
            this.y = y;
            this.z = z;
            return this;
        }
        setScalar(s) {
            this.x = s;
            this.y = s;
            this.z = s;
            return this;
        }
        copy(v) {
            this.x = v.x;
            this.y = v.y;
            this.z = v.z;
            return this;
        }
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
        }
        add(...items) {
            for (const item of items) {
                if (!item) continue;
                item.parent = this;
                this.children.push(item);
            }
            return this;
        }
        remove(item) {
            const idx = this.children.indexOf(item);
            if (idx >= 0) {
                this.children.splice(idx, 1);
                item.parent = null;
            }
            return this;
        }
        traverse(cb) {
            cb(this);
            for (const child of this.children) {
                if (child && typeof child.traverse === 'function') {
                    child.traverse(cb);
                }
            }
        }
        updateMatrix() {}
    }

    class MockGeo {
        constructor() {
            this.attributes = {
                position: {
                    count: 0,
                    array: new Float32Array(0),
                    needsUpdate: false,
                    setXYZ(idx, x, y, z) {
                        this.array[idx * 3] = x;
                        this.array[idx * 3 + 1] = y;
                        this.array[idx * 3 + 2] = z;
                    },
                    getX() { return 0; },
                    getY() { return 0; },
                    getZ() { return 0; },
                    setX() {},
                    setZ() {}
                }
            };
        }
        setAttribute(name, attr) {
            this.attributes[name] = attr;
        }
        scale() {}
        rotateZ() {}
        computeVertexNormals() {}
        dispose() { disposedCount += 1; }
    }

    class MockMat {
        constructor(opts = {}) {
            Object.assign(this, opts);
        }
        dispose() { disposedCount += 1; }
    }

    class MockMesh extends Obj3D {
        constructor(geometry, material) {
            super();
            this.geometry = geometry;
            this.material = material;
        }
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

    class MockBufferAttribute {
        constructor(array, itemSize) {
            this.array = array;
            this.itemSize = itemSize;
            this.count = Math.floor(array.length / itemSize);
            this.needsUpdate = false;
        }
        setXYZ(idx, x, y, z) {
            this.array[idx * 3] = x;
            this.array[idx * 3 + 1] = y;
            this.array[idx * 3 + 2] = z;
        }
    }

    class MockTexture {
        constructor(canvas) {
            this.image = canvas;
            this.colorSpace = null;
        }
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
        BufferAttribute: MockBufferAttribute,
        CatmullRomCurve3: class { constructor(pts) { this.pts = pts; } },
        Color: class { setHex() { return this; } },
        MeshStandardMaterial: MockMat,
        MeshBasicMaterial: MockMat,
        PointsMaterial: MockMat,
        SpriteMaterial: MockMat,
        CanvasTexture: MockTexture,
        AdditiveBlending: 2,
        DoubleSide: 2,
        SRGBColorSpace: 'srgb'
    };

    const mockCanvasCtx = {
        clearRect() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        quadraticCurveTo() {},
        closePath() {},
        fill() {},
        stroke() {},
        fillText() {}
    };

    const mockDocument = {
        createElement() {
            return {
                width: 0,
                height: 0,
                getContext() { return mockCanvasCtx; }
            };
        }
    };

    // Strip ES module import/export syntax for synchronous offline VM evaluation
    let transformed = worldMapSource
        .replace(/^\s*import\s+\*\s+as\s+THREE\s+from\s+['"][^'"]+['"];?/m, '')
        .replace(/\bexport\s+const\s+/g, 'const ')
        .replace(/\bexport\s+function\s+/g, 'function ');

    transformed += `
module.exports = {
    DEFAULT_ARCHIPELAGO_PLACES,
    formatAvatarFirstName,
    buildBurningBushCenterpiece,
    buildCampfireSeatingCircle,
    CAMPFIRE_SEAT_COUNT,
    CAMPFIRE_SEAT_RADIUS,
    createPilgrimAvatar,
    buildIslandWalkPath,
    createPlayerWalkerController,
    startWalkToPlace,
    updatePlayerWalk,
    completeActiveWalk,
    getDisposedCount: () => __getDisposedCount()
};
`;

    const sandboxMod = { exports: {} };
    vm.runInNewContext(transformed, {
        THREE: mockThree,
        document: mockDocument,
        module: sandboxMod,
        exports: sandboxMod.exports,
        Math,
        Number,
        String,
        Array,
        Object,
        Set,
        Map,
        Float32Array,
        Boolean,
        isFinite,
        parseInt,
        __getDisposedCount: () => disposedCount
    });
    return { mod: sandboxMod.exports, THREE: mockThree };
}

async function createSharedIsolatedApp() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v169-koinonia-'));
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
        async function createMemberSession({ name, username, permissions = [], accountTier = 'Committed Member' }) {
            seq += 1;
            const qrCode = `FOG-SECRET-PASS-V169-${username.toUpperCase()}-${seq}`;
            const email = `${username}@secret-pii-v169.test`;
            const mobile = `09179996${String(100 + seq)}`;
            const birthday = '2005-04-12';
            const parentsName = `Private Parent ${seq}`;
            const socialMedia = `@private_v169_${seq}`;

            const yRes = await run(
                application.db,
                `INSERT INTO youth (name, age, email, mobile, social_media, birthday, parents_name, qr_code, password, profile_picture, account_tier, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    name,
                    18,
                    email,
                    mobile,
                    socialMedia,
                    birthday,
                    parentsName,
                    qrCode,
                    'super-secret-hash-v169',
                    'data:image/png;base64,iVBORw0KGgo=',
                    accountTier,
                    '2026-09-01 09:00:00'
                ]
            );
            const youthId = yRes.lastID;

            const uRes = await run(
                application.db,
                `INSERT INTO users (username, password, permissions, youth_id, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                [username, 'hashed-user-pass-v169', JSON.stringify(permissions), youthId, '2026-09-01 09:00:00']
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `sess-v169-${username}-${Date.now()}-${seq}`;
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
                piiTokens: [email, mobile, birthday, parentsName, socialMedia, qrCode, 'super-secret-hash-v169']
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
        if (application && application.app && application.app.locals && application.app.locals.emberHavenCoop) {
            application.app.locals.emberHavenCoop.destroy();
        }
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

test('v169 — Koinonia UX & 3D Overhaul: Rebrand, Minimalist HUD, Burning Bush, Campfire Seating & Walk-to-Landmark', async (t) => {
    const sandbox = await createSharedIsolatedApp();
    t.after(async () => {
        await sandbox.cleanup();
    });

    const alice = await sandbox.createMemberSession({
        name: 'Alexander Dela Cruz',
        username: 'alex_v169',
        permissions: []
    });
    const bob = await sandbox.createMemberSession({
        name: 'Maria Santos',
        username: 'maria_v169',
        permissions: []
    });
    const clara = await sandbox.createMemberSession({
        name: 'Christopher Reyes',
        username: 'chris_v169',
        permissions: []
    });

    const [
        indexHtml,
        engineJs,
        engineCss,
        worldMapJs,
        postcardJs,
        swSource,
        staticFaqHtml,
        faqShim
    ] = await Promise.all([
        fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'koinonia-world-map.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'koinonia-postcard.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8')
    ]);

    await t.test('1. Rebrand to "Koinonia" (Zero User-Facing "Koinonia 3D") & Full Backward Compatibility', async () => {
        // #arcadeTab flagship card
        assert.ok(indexHtml.includes('<span class="eh-badge-new3d">KOINONIA</span>'), 'Badge must be KOINONIA without 3D');
        assert.ok(
            indexHtml.includes('Koinonia — Living Community Island &amp; Alpha Youth Companion'),
            'Flagship card title must be "Koinonia — Living Community Island & Alpha Youth Companion"'
        );
        assert.ok(indexHtml.includes('Enter Koinonia'), 'Launch CTA must read Enter Koinonia');
        assert.equal(/Koinonia\s+3D|KOINONIA\s+3D|KOINONIA\s*·\s*3D/i.test(indexHtml), false, 'index.html must contain ZERO user-facing "Koinonia 3D"');
        assert.ok(indexHtml.includes('data-launch-ember-haven="1"'), 'Legacy trigger attribute must stay intact');
        assert.ok(indexHtml.includes('data-launch-koinonia-3d="1"'), 'Koinonia 3D trigger attribute must stay intact');

        // HUD pill, Mission Briefing, Postcard header & engine strings
        assert.equal(/Koinonia\s+3D|KOINONIA\s+3D/i.test(engineJs), false, 'ember-haven-3d.js must contain ZERO "Koinonia 3D" strings');
        assert.equal(/Koinonia\s+3D|KOINONIA\s+3D/i.test(postcardJs), false, 'koinonia-postcard.js must contain ZERO "Koinonia 3D" strings');
        assert.ok(postcardJs.includes("ctx.fillText('Koinonia',"), 'Postcard header must render "Koinonia"');
        assert.ok(engineJs.includes('<h3 id="ehBriefingTitle">Welcome to Koinonia</h3>'), 'Briefing modal must say Welcome to Koinonia');
        assert.ok(engineJs.includes('<span class="eh-brand-pill__title">Koinonia</span>'), 'HUD brand pill must read Koinonia');

        // Triple window aliases pointing to the same controller
        assert.ok(engineJs.includes('window.Koinonia = KoinoniaPublicApi;'), 'Must expose window.Koinonia');
        assert.ok(engineJs.includes('window.Koinonia3D = KoinoniaPublicApi;'), 'Must preserve window.Koinonia3D alias');
        assert.ok(engineJs.includes('window.EmberHaven3D = KoinoniaPublicApi;'), 'Must preserve window.EmberHaven3D alias');

        // Schema & routes: home_sanctuary -> "Burning Bush · Home" + safe legacy display fallback
        const homeSeed = DEFAULT_KOINONIA_PLACES.find((p) => p.slug === 'home_sanctuary');
        assert.ok(homeSeed, 'home_sanctuary slug must remain in DEFAULT_KOINONIA_PLACES');
        assert.equal(homeSeed.name, 'Burning Bush · Home');

        const placesRes = await sandbox.request('/api/koinonia/places', { cookie: alice.cookie });
        assert.equal(placesRes.status, 200);
        const homePlace = placesRes.json.places.find((p) => p.slug === 'home_sanctuary');
        assert.ok(homePlace, 'GET /api/koinonia/places must include home_sanctuary');
        assert.equal(homePlace.name, 'Burning Bush · Home');
        assert.equal(homePlace.icon, '🔥');

        // Verify routes/koinonia.js safe display fallback even if a legacy DB still has "My Home & Living Tree"
        await run(
            sandbox.db,
            `UPDATE koinonia_places SET name = 'My Home & Living Tree', icon = '🌳' WHERE slug = 'home_sanctuary'`
        );
        const fallbackPlacesRes = await sandbox.request('/api/koinonia/places', { cookie: alice.cookie });
        assert.equal(fallbackPlacesRes.status, 200);
        const fallbackHome = fallbackPlacesRes.json.places.find((p) => p.slug === 'home_sanctuary');
        assert.equal(fallbackHome.name, 'Burning Bush · Home', 'routes/koinonia.js must safely fall back legacy home_sanctuary name to "Burning Bush · Home"');
        assert.equal(fallbackHome.icon, '🔥', 'routes/koinonia.js must safely fall back legacy home_sanctuary icon to flame');

        // Backward-compatible legacy & Koinonia API endpoints stay 200
        const [legacyState, mirrorRes, prefsRes, cheersRes] = await Promise.all([
            sandbox.request('/api/ember-haven/state', { cookie: alice.cookie }),
            sandbox.request('/api/koinonia/mirror', { cookie: alice.cookie }),
            sandbox.request('/api/koinonia/preferences', { cookie: alice.cookie }),
            sandbox.request('/api/koinonia/fellowship/cheers', { cookie: alice.cookie })
        ]);
        assert.equal(legacyState.status, 200);
        assert.equal(mirrorRes.status, 200);
        assert.equal(prefsRes.status, 200);
        assert.equal(cheersRes.status, 200);
    });

    await t.test('2. Compact Responsive HUD, Minimal/Full View Toggle, Collapsible Dock & Always-Visible Close Contract', async () => {
        // HUD markup & view-mode persistence
        assert.ok(engineJs.includes("const HUD_MODE_STORAGE_KEY = 'fog_koinonia_hud_mode_v1';"), 'HUD mode must persist under fog_koinonia_hud_mode_v1');
        assert.ok(engineJs.includes('id="ehStatusPopover"'), 'Must render floating #ehStatusPopover');
        assert.ok(engineJs.includes('data-eh-toggle-status="1"'), 'Brand pill must toggle status popover');
        assert.ok(engineJs.includes('data-eh-toggle-view-mode="1"'), 'Must include Minimal/Full View toggle button');
        assert.ok(engineJs.includes('data-eh-toggle-dock="1"'), 'Must include centered dock collapse/expand handle');
        assert.ok(engineJs.includes('data-eh-toggle-map="1"'), 'Slim bar must include Map strip toggle');
        assert.ok(engineJs.includes('data-eh-toggle-actions="1"'), 'Slim bar must include Actions toggle');
        assert.ok(engineJs.includes('id="ehActionsPopover"'), 'Collapsed dock must include quick actions popover');
        assert.ok(engineJs.includes('data-eh-hint-pill="1"'), 'Must include auto-fading orbit hint pill');
        assert.ok(engineJs.includes('3500'), 'Orbit hint must auto-fade after 3.5 seconds');

        // Strictly icon-only top action buttons (📸, ⚙️, ❓, 🔊/🔇, ✕ — v170 replaced top-bar 👁️ with ⚙️ Settings Hub)
        assert.ok(engineJs.includes('data-eh-open-share="1" aria-label="Share Postcard" title="Share Postcard">📸</button>'));
        assert.ok(engineJs.includes('data-eh-open-settings="1"'));
        assert.ok(engineJs.includes('data-eh-open-briefing="1" aria-label="Guide" title="Guide">❓</button>'));
        assert.ok(engineJs.includes('data-eh-toggle-view-mode="1"'));
        assert.ok(engineJs.includes('data-eh-toggle-audio="1" aria-label="Toggle Audio"'));
        assert.ok(engineJs.includes('data-eh-close="1" aria-label="Close Koinonia" title="Close Koinonia">✕</button>'));

        // Portrait & landscape responsive CSS rules + always-visible Close + warm minimalist tokens
        assert.ok(engineCss.includes('.eh-status-popover'), 'CSS must style #ehStatusPopover');
        assert.ok(engineCss.includes('.eh-dock-handle'), 'CSS must style centered collapse/expand dock handle');
        assert.ok(engineCss.includes('.eh-dock-slim'), 'CSS must style collapsed slim dock');
        assert.ok(engineCss.includes('.eh-icon-btn--close'), 'CSS must style high-contrast close button');
        assert.ok(engineCss.includes('flex-shrink: 0'), 'Close & icon buttons must enforce flex-shrink: 0');
        assert.ok(engineCss.includes('@media (max-width: 390px)'), 'CSS must protect ultra-compact portrait widths');
        assert.ok(engineCss.includes('@media (orientation: landscape) and (max-height: 500px)'), 'CSS must enforce compact mobile landscape layout');
        assert.ok(engineCss.includes('touch-action: none'), 'Canvas must enforce touch-action: none');
        for (const token of ['#FAF8F5', '#FFFFFF', '#EAE3DA', '#EA580C', '#FFF7ED']) {
            assert.ok(engineCss.includes(token), `CSS must preserve warm minimalist token ${token}`);
        }

        // Security hygiene: escapeHtml() & zero inline handlers
        assert.ok(engineJs.includes('function escapeHtml('));
        assert.equal(/\bon(?:click|change|input|submit|keydown|pointerdown|error)\s*=/i.test(engineJs), false, 'ZERO inline dynamic handlers in ember-haven-3d.js');
        assert.equal(/\bon(?:click|change|input|submit|keydown|pointerdown|error)\s*=/i.test(worldMapJs), false, 'ZERO inline dynamic handlers in koinonia-world-map.js');
    });

    await t.test('3. Burning Bush Centerpiece, 12-Seat Campfire Circle, 8-Char First-Name Truncation & Matthew 6 Presence', async () => {
        const { mod, THREE } = loadWorldMapModuleOffline(worldMapJs);

        // 8-Char First-Name Truncation & Zero PII contract
        assert.equal(mod.formatAvatarFirstName('Alexander Dela Cruz'), 'Alexand…');
        assert.equal(mod.formatAvatarFirstName('Maria Santos'), 'Maria');
        assert.equal(mod.formatAvatarFirstName('Christopher Reyes'), 'Christo…');
        assert.equal(mod.formatAvatarFirstName('Ana'), 'Ana');
        assert.equal(mod.formatAvatarFirstName('user@example.com 09171234567'), 'Friend');
        assert.equal(mod.formatAvatarFirstName('<script>alert(1)</script>'), 'scripta…');
        assert.equal(mod.formatAvatarFirstName(''), 'Friend');
        for (const sample of ['Alexander Dela Cruz', 'Maria', 'Bartholomew-Junior', 'a@b.co', '123456789', 'José Rizal']) {
            const out = mod.formatAvatarFirstName(sample);
            assert.ok(out.length > 0 && out.length <= 8, `Formatted avatar name "${out}" must be <= 8 chars`);
            assert.equal(out.includes(' '), false, 'Formatted avatar name must never include last name or spaces');
            assert.equal(out.includes('@'), false, 'Formatted avatar name must never contain email');
        }

        // Burning Bush Centerpiece Stages 1..7 + animation + GPU dispose()
        const bushStage1 = mod.buildBurningBushCenterpiece(THREE, 1);
        const bushStage5 = mod.buildBurningBushCenterpiece(THREE, 5);
        assert.ok(bushStage1.group && bushStage1.flameTongues.length >= 10, 'Burning Bush must build multi-layered flame tongues');
        assert.ok(bushStage5.flameTongues.length > bushStage1.flameTongues.length, 'Higher stages must enrich Burning Bush flames');
        assert.ok(bushStage5.haloGroup !== null, 'Stage 4+ Burning Bush must include golden flame halo');
        assert.ok(bushStage5.glowLight && bushStage5.glowLight.intensity > bushStage1.glowLight.intensity, 'Warm firelight must scale with stage');
        bushStage5.update(0.016, 1.5);
        const beforeDispose = mod.getDisposedCount();
        bushStage1.dispose();
        bushStage5.dispose();
        assert.ok(mod.getDisposedCount() > beforeDispose, 'Burning Bush dispose() must free geometries and materials');

        // 12-Seat Apostles Campfire Circle geometry & inward facing (upgraded from 8 in v170)
        const circle = mod.buildCampfireSeatingCircle(THREE);
        assert.equal(mod.CAMPFIRE_SEAT_COUNT, 12);
        assert.equal(circle.seats.length, 12, 'Campfire circle must have 12 seats (Seat 0 self + up to 11 seated online teammates)');
        for (const seat of circle.seats) {
            const r = Math.hypot(seat.x, seat.z);
            assert.ok(Math.abs(r - mod.CAMPFIRE_SEAT_RADIUS) < 0.05, `Seat ${seat.index} must lie on radius ~${mod.CAMPFIRE_SEAT_RADIUS}`);
        }
        circle.dispose();

        // Live Presence API: Bob visible, Clara in Matthew 6 Incognito Mode strictly omitted from visitors!
        const incogRes = await sandbox.request('/api/koinonia/preferences', {
            method: 'PUT',
            cookie: clara.cookie,
            body: { incognito_mode: 1, share_first_name_only: 1 }
        });
        assert.equal(incogRes.status, 200);

        await sandbox.request('/api/ember-haven/presence', { method: 'POST', cookie: bob.cookie, body: { angle: 0.4 } });
        await sandbox.request('/api/ember-haven/presence', { method: 'POST', cookie: clara.cookie, body: { angle: 1.2 } });
        const alicePresence = await sandbox.request('/api/ember-haven/presence', { method: 'POST', cookie: alice.cookie, body: { angle: 0.2 } });
        assert.equal(alicePresence.status, 200);
        const visitorIds = (alicePresence.json.visitors || []).map((v) => Number(v.youthId));
        assert.ok(visitorIds.includes(bob.youthId), 'Visible online teammate Maria must appear in live campfire presence');
        assert.equal(visitorIds.includes(clara.youthId), false, 'Incognito member MUST be strictly omitted from live campfire seating');

        // 60 FPS WebGL hygiene & teardown dispose() verification in ember-haven-3d.js
        assert.ok(engineJs.includes('Math.min(window.devicePixelRatio || 1, 2)'));
        assert.ok(engineJs.includes('THREE.PCFShadowMap'));
        assert.ok(engineJs.includes('THREE.ACESFilmicToneMapping'));
        assert.ok(engineJs.includes('THREE.InstancedMesh'));
        assert.ok(engineJs.includes('document.hidden'));
        assert.ok(engineJs.includes('burningBushHandle.dispose()'));
        assert.ok(engineJs.includes('seatingCircle.dispose()'));
        assert.ok(engineJs.includes('playerWalker.dispose()'));
    });

    await t.test('4. Animated Walk-to-Landmark State Machine, /faq/ v169 Sync & 100% fog-portal-v174 Precache Parity', async () => {
        const { mod, THREE } = loadWorldMapModuleOffline(worldMapJs);
        const circle = mod.buildCampfireSeatingCircle(THREE);
        const rootGroup = new THREE.Group();
        const playerAvatar = mod.createPilgrimAvatar({ name: 'Alexander Dela Cruz', colorIndex: 0, isSelf: true, seated: true });
        assert.equal(playerAvatar.formattedName, 'Alexand…', 'Seat 0 avatar must truncate first name to <= 8 chars');
        rootGroup.add(playerAvatar.group);
        const walker = mod.createPlayerWalkerController({
            avatar: playerAvatar,
            seat0: circle.seats[0],
            parentGroup: rootGroup
        });
        assert.equal(walker.state, 'seated', 'Player avatar starts seated on Seat 0 by the Burning Bush');

        // Bridge-aware routes for all 3 coastal islet landmarks (never walks through water!)
        for (const isletSlug of ['alpha_youth_pier', 'youth_hangout_cove', 'outreach_lighthouse']) {
            const targetPlace = mod.DEFAULT_ARCHIPELAGO_PLACES.find((p) => p.slug === isletSlug);
            const pathInfo = mod.buildIslandWalkPath(playerAvatar.group.position, walker.currentSlug, targetPlace, circle.seats[0]);
            assert.equal(pathInfo.usesBridge, true, `Route to ${isletSlug} MUST use wooden footbridge waypoints`);
            assert.ok(pathInfo.waypoints.length >= 4, `Route to ${isletSlug} must include bridge entry, arch mid, exit & arrival points`);
        }

        // Start brisk walk to Outreach Lighthouse and step animation until arrival opens Place Modal callback
        const lighthouse = mod.DEFAULT_ARCHIPELAGO_PLACES.find((p) => p.slug === 'outreach_lighthouse');
        let arrivedPlace = null;
        const walkStart = mod.startWalkToPlace(walker, lighthouse, {
            onArrive: (pl) => { arrivedPlace = pl; }
        });
        assert.equal(walkStart.mode, 'walking');
        assert.ok(walkStart.duration >= 0.85 && walkStart.duration <= 1.35, `Walk duration (${walkStart.duration}s) must be tuned snappy 0.85s-1.35s`);
        assert.equal(walker.state, 'walking');

        let tSec = 0;
        for (let frame = 0; frame < 120 && walker.state === 'walking'; frame += 1) {
            tSec += 0.016;
            mod.updatePlayerWalk(walker, 0.016, tSec);
        }
        assert.equal(walker.state, 'standing', 'Avatar must transition to standing at destination upon arrival');
        assert.ok(arrivedPlace && arrivedPlace.slug === 'outreach_lighthouse', 'Arrival must trigger Landmark Inspector callback');

        // Repeat tap mid-walk immediately snaps to arrival (instant snap-arrive)
        const gigPlaza = mod.DEFAULT_ARCHIPELAGO_PLACES.find((p) => p.slug === 'saturday_gig_plaza');
        let snappedPlace = null;
        const walk2 = mod.startWalkToPlace(walker, gigPlaza, {
            onArrive: (pl) => { snappedPlace = pl; }
        });
        assert.equal(walk2.mode, 'walking');
        mod.updatePlayerWalk(walker, 0.05, tSec + 0.05);
        assert.equal(walker.state, 'walking');
        const snapRes = mod.startWalkToPlace(walker, gigPlaza, {
            snapIfSameTarget: true,
            onArrive: (pl) => { snappedPlace = pl; }
        });
        assert.equal(snapRes.mode, 'snapped', 'Repeat tap on same landmark mid-walk must snap-arrive immediately');
        assert.equal(walker.state, 'standing');
        assert.ok(snappedPlace && snappedPlace.slug === 'saturday_gig_plaza');

        // Overview walks player avatar smoothly back to Seat 0 by the Burning Bush and sits down
        const homeWalk = mod.startWalkToPlace(walker, null, { snapIfSameTarget: false, onArrive: null });
        assert.equal(homeWalk.mode, 'walking');
        for (let frame = 0; frame < 120 && walker.state === 'walking'; frame += 1) {
            tSec += 0.016;
            mod.updatePlayerWalk(walker, 0.016, tSec);
        }
        assert.equal(walker.state, 'seated', 'Overview return must seat avatar back on Seat 0 by the Burning Bush');
        assert.equal(walker.currentSlug, 'home_sanctuary');

        // Clean walker + circle dispose()
        const disposedBefore = mod.getDisposedCount();
        walker.dispose();
        circle.dispose();
        assert.ok(mod.getDisposedCount() > disposedBefore, 'Walker and seating circle dispose() must free GPU resources');

        // Verify ember-haven-3d.js wires walkToDistrictAndInspect -> startWalkToPlace -> renderPlaceModal
        assert.ok(engineJs.includes('walkToDistrictAndInspect(slug)'));
        assert.ok(engineJs.includes('startWalkToPlace(this.sanctuaryCtx.playerWalker'));
        assert.ok(engineJs.includes('this.renderPlaceModal(arrivedPlace || place)'));

        // /faq/ v169 Sync, Zero "Koinonia 3D", Wave 1 Contact Support Security & 100% Precache Parity
        assert.equal(FAQ_ASSET_VERSION, '174', 'FAQ_ASSET_VERSION must be 169');
        const faqRes = await sandbox.request('/faq/');
        assert.equal(faqRes.status, 200, 'GET /faq/ must return HTTP 200');
        assert.ok(faqRes.text.includes('v174 / Current Portal Features'), '/faq/ must display v169 release pill');
        assert.ok(faqRes.text.includes('/css/fog-faq.css?v=174'));
        assert.ok(faqRes.text.includes('/js/fog-faq.js?v=174'));
        assert.equal(/Koinonia\s+3D/i.test(faqRes.text), false, '/faq/ must render "Koinonia" without "Koinonia 3D"');

        for (const phrase of [
            'Koinonia',
            'Burning Bush Centerpiece',
            'Live Online Circle Seating',
            'Animated Walk-to-Landmark Exploration',
            'Minimal vs. Full HUD View Toggle',
            'Collapsible Dock',
            'Real-Life Community Mirror',
            'Shareable 3D Island Postcards',
            'Incognito Mode',
            'Youth-Safe Structured Preset Fellowship'
        ]) {
            assert.ok(
                faqRes.text.toLowerCase().includes(phrase.toLowerCase()),
                `/faq/ v169 must document "${phrase}"`
            );
        }

        assert.equal(
            staticFaqHtml,
            renderFaqPageHtml({ authenticated: false }),
            'public/faq/index.html must match renderFaqPageHtml({ authenticated: false }) byte-for-byte'
        );
        assert.ok(faqShim.includes('/js/fog-faq.js?v=174'), 'public/faq/faq.js must reference /js/fog-faq.js?v=174');
        assert.equal(/Koinonia\s+3D/i.test(faqShim), false, 'public/faq/faq.js must not reference Koinonia 3D');

        // Wave 1 Contact Support security preserved
        assert.ok(faqRes.text.includes('id="faqSupportGuest"'));
        assert.ok(faqRes.text.includes('id="faqSupportAuthed" class="faq-support-panel" hidden'));
        assert.equal(/\bon(?:click|change|input|submit|keydown)\s*=/i.test(faqRes.text), false, 'ZERO inline handlers in /faq/');
        const unauthSupport = await sandbox.request('/api/help/contact-support', {
            method: 'POST',
            body: {
                name: 'Guest Probe',
                email: 'guest@example.com',
                category: 'Technical Problem',
                message: 'Unauthenticated v169 contact support security probe.'
            }
        });
        assert.equal(unauthSupport.status, 401, 'Wave 1 Contact Support must reject unauthenticated POST with 401');

        // 100% index.html -> sw.js precache parity on fog-portal-v174
        assert.ok(swSource.includes("const CACHE_NAME = 'fog-portal-v174';"));
        assert.ok(swSource.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v174';"));
        assert.ok(swSource.includes("'/js/koinonia-postcard.js?v=174'"));
        assert.ok(swSource.includes("'/js/koinonia-world-map.js?v=174'"));
        assert.ok(swSource.includes("'/js/ember-haven-chapters.js?v=174'"));
        assert.ok(swSource.includes("'/js/ember-haven-3d.js?v=174'"));
        assert.ok(swSource.includes("'/css/ember-haven-3d.css?v=174'"));
        assert.ok(swSource.includes("'/js/fog-offline-cache.js?v=174'"));
        assert.ok(swSource.includes("'/js/fog-offline-outbox.js?v=174'"));
        assert.ok(swSource.includes("'/css/fog-faq.css?v=174'"));
        assert.ok(swSource.includes("'/js/fog-faq.js?v=174'"));

        assert.ok(indexHtml.includes('fog_sw_reloaded_v174'));
        assert.ok(indexHtml.includes('/css/ember-haven-3d.css?v=174'));
        assert.ok(indexHtml.includes('/js/fog-offline-cache.js?v=174'));
        assert.ok(indexHtml.includes('/js/fog-offline-outbox.js?v=174'));
        assert.ok(indexHtml.includes('<script type="module" src="/js/ember-haven-3d.js?v=174"></script>'));
        assert.ok(engineJs.includes("from './ember-haven-chapters.js?v=174'"));
        assert.ok(engineJs.includes("from './koinonia-world-map.js?v=174'"));
        assert.ok(engineJs.includes("from './koinonia-postcard.js?v=174'"));

        const indexAssets = extractIndexLocalAssets(indexHtml);
        const missingFromSw = indexAssets.filter((url) => !swSource.includes(`'${url}'`));
        assert.deepEqual(missingFromSw, [], `100% index.html -> sw.js precache parity (missing: ${missingFromSw.join(', ')})`);
    });
});
