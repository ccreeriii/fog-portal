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
    FELLOWSHIP_REACTIONS,
    FELLOWSHIP_PRESETS,
    FELLOWSHIP_CHEER_DAILY_LIMIT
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
        setAttribute(name, attr) { this.attributes[name] = attr; }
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
        arc() {},
        moveTo() {},
        lineTo() {},
        quadraticCurveTo() {},
        closePath() {},
        fill() {},
        stroke() {},
        fillText() {},
        measureText(txt) { return { width: String(txt || '').length * 14 }; },
        save() {},
        restore() {},
        createRadialGradient() { return { addColorStop() {} }; },
        fillRect() {}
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

    let transformed = worldMapSource
        .replace(/^\s*import\s+\*\s+as\s+THREE\s+from\s+['"][^'"]+['"];?/m, '')
        .replace(/\bexport\s+const\s+/g, 'const ')
        .replace(/\bexport\s+function\s+/g, 'function ');

    transformed += `
module.exports = {
    CAMPFIRE_SEAT_COUNT,
    CAMPFIRE_SEAT_RADIUS,
    OUTER_CROWD_MAX,
    ISLAND_WALK_RADIUS,
    AVATAR_CLOAK_PALETTE,
    getLandmarkSignLabel,
    buildCampfireSeatingCircle,
    createPilgrimAvatar,
    createPlayerWalkerController,
    startWalkToSeat,
    startWalkToPoint,
    stepFreeRoamWalker,
    updatePlayerWalk,
    isWalkableIslandPoint,
    clampWalkableIslandPosition,
    computeOuterCrowdSlots,
    createOuterCrowdManager,
    createReactionFloatSprite,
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

async function createIsolatedApp() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v170-koinonia-'));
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
        async function createMemberSession({ name, username, permissions = [] }) {
            seq += 1;
            const qrCode = `FOG-SECRET-V170-${username.toUpperCase()}-${seq}`;
            const email = `${username}@secret-v170.test`;
            const mobile = `0917888${String(1000 + seq).slice(-4)}`;
            const birthday = '2005-08-21';
            const parentsName = `Private Parent ${seq}`;

            const yRes = await run(
                application.db,
                `INSERT INTO youth (name, age, email, mobile, social_media, birthday, parents_name, qr_code, password, profile_picture, account_tier, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    name,
                    18,
                    email,
                    mobile,
                    `@priv_${seq}`,
                    birthday,
                    parentsName,
                    qrCode,
                    'secret-hash-v170',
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
                [username, 'hashed-user-pass-v170', JSON.stringify(permissions), youthId, '2026-09-01 09:00:00']
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `sess-v170-${username}-${Date.now()}-${seq}`;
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
                piiTokens: [email, mobile, birthday, parentsName, qrCode, 'secret-hash-v170']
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
                if (application && application.app && application.app.locals && application.app.locals.koinoniaPresence) {
                    application.app.locals.koinoniaPresence.clear();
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

test('v170 — Koinonia Upgrade: 12-Seat Apostles Circle, Settings Hub, Free-Roam, Safe Proximity Greetings & 40+ Crowd', async (t) => {
    const sandbox = await createIsolatedApp();
    t.after(async () => {
        await sandbox.cleanup();
    });

    const [
        indexHtml,
        engineJs,
        engineCss,
        worldMapJs,
        swSource,
        faqLibSource,
        staticFaqHtml,
        faqShim
    ] = await Promise.all([
        fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'koinonia-world-map.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'lib', 'help-faq.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8')
    ]);

    await t.test('1. 12-Seat Apostles Burning Bush Circle (0–11, 30° layout), Roaming Bounds & Preserved v169 Visual Polish', async () => {
        const { mod, THREE } = loadWorldMapModuleOffline(worldMapJs);

        assert.equal(mod.CAMPFIRE_SEAT_COUNT, 12, 'CAMPFIRE_SEAT_COUNT must be 12');
        assert.ok(mod.AVATAR_CLOAK_PALETTE.length >= 12, 'Avatar cloak palette must support all 12 inner seats');

        const circle = mod.buildCampfireSeatingCircle(THREE);
        assert.equal(circle.seats.length, 12, 'Must generate 12 evenly spaced camp benches (0–11)');
        assert.equal(circle.seatHitMeshes.length, 12, 'Must generate 12 tappable seat hitboxes (0–11)');

        const expectedStep = Math.PI / 6; // 30 degrees
        for (let i = 0; i < 12; i += 1) {
            const s = circle.seats[i];
            assert.equal(s.index, i);
            assert.equal(circle.seatHitMeshes[i].userData.seatIndex, i);
            const r = Math.hypot(s.x, s.z);
            assert.ok(Math.abs(r - mod.CAMPFIRE_SEAT_RADIUS) < 0.05, `Seat ${i} must sit at radius ${mod.CAMPFIRE_SEAT_RADIUS}`);
            const next = circle.seats[(i + 1) % 12];
            const chord = Math.hypot(next.x - s.x, next.z - s.z);
            assert.ok(chord >= 2.2, `Adjacent bench chord (${chord.toFixed(2)}) must leave comfortable walking gaps (> 1.0 unit clear of 1.22 bench)`);
            const dAngle = ((next.angle - s.angle) + Math.PI * 2) % (Math.PI * 2);
            assert.ok(Math.abs(dAngle - expectedStep) < 0.002, `Seat ${i} -> ${(i + 1) % 12} must be spaced 30° apart`);
        }

        // Free-roam bounds & bridge clamping: cannot step into deep water or Burning Bush stone hearth
        const hearthClamped = mod.clampWalkableIslandPosition(0.1, 0.1, 0, 4.4);
        assert.ok(Math.hypot(hearthClamped.x, hearthClamped.z) >= 2.08, 'Player must stay clear of Burning Bush hearth');
        const oceanClamped = mod.clampWalkableIslandPosition(30, 30, 8, 8);
        assert.ok(Math.hypot(oceanClamped.x, oceanClamped.z) <= mod.ISLAND_WALK_RADIUS + 0.05, 'Player must not walk off into deep ocean');
        assert.equal(mod.isWalkableIslandPoint(13.5, -12.0), true, 'Outreach Lighthouse wooden footbridge must be walkable');

        // Seat picking & free-roam walker + Outer Meadow Crowd InstancedMesh + full dispose()
        const root = new THREE.Group();
        const playerAvatar = mod.createPilgrimAvatar({ name: 'Peter', colorIndex: 0, isSelf: true, seated: true });
        root.add(playerAvatar.group);
        const walker = mod.createPlayerWalkerController({ avatar: playerAvatar, seat0: circle.seats[0], parentGroup: root });

        const moved = mod.stepFreeRoamWalker(walker, 1, 0, 0.05, 0.5);
        assert.equal(moved, true, 'Free-roam step must move avatar');
        assert.equal(walker.currentSeatIndex, null, 'Free-roam walking must clear currentSeatIndex');

        const seatWalk = mod.startWalkToSeat(walker, circle.seats[7]);
        assert.ok(seatWalk && seatWalk.seatIndex === 7);
        for (let f = 0; f < 100 && walker.state === 'walking'; f += 1) {
            mod.updatePlayerWalk(walker, 0.02, f * 0.02);
        }
        assert.equal(walker.state, 'seated', 'Picking seat 7 must sit the avatar on arrival');
        assert.equal(walker.currentSeatIndex, 7);

        const crowdMgr = mod.createOuterCrowdManager(root, THREE);
        assert.equal(crowdMgr.slots.length, 36, 'Outer meadow crowd ring must provide 36 slots (members 13–48)');
        const fakeOuter = Array.from({ length: 33 }, (_, idx) => ({
            youthId: 200 + idx,
            firstName: `Friend${idx}`,
            colorIndex: idx % 12
        }));
        crowdMgr.sync(fakeOuter);
        assert.equal(crowdMgr.cloakInst.count, 33, 'InstancedMesh must render all 33 overflow members');
        crowdMgr.setFocusMember(crowdMgr.activeMembers[0]);

        const beforeDispose = mod.getDisposedCount();
        crowdMgr.dispose();
        walker.dispose();
        circle.dispose();
        assert.ok(mod.getDisposedCount() > beforeDispose, 'Full dispose() must free seating, walker, and outer crowd GPU resources');

        // Zero stale 8-seat copy in UI or FAQ
        for (const [label, src] of [
            ['ember-haven-3d.js', engineJs],
            ['koinonia-world-map.js', worldMapJs],
            ['lib/help-faq.js', faqLibSource],
            ['public/faq/index.html', staticFaqHtml],
            ['public/faq/faq.js', faqShim]
        ]) {
            assert.equal(/\b8-seat\b|\b8 seats\b|Eight carved log benches|Seats 1–7/i.test(src), false, `${label} must contain ZERO stale 8-seat copy`);
        }

        // Preserve ALL uncommitted v169 visual polish changes
        assert.ok(worldMapJs.includes('const SHORT_SIGN_LABELS = Object.freeze('), 'Must preserve v169 short landmark sign pills');
        assert.ok(worldMapJs.includes('function createSoftEmberTexture('), 'Must preserve v169 soft radial ember texture');
        assert.ok(worldMapJs.includes('const beamOpacity = isUnlocked ? 0.13 : 0.05;'), 'Must preserve v169 softened amphitheater beam');
        assert.ok(worldMapJs.includes('sign.position.set(0, crownY + 2.25, 0);'), 'Must preserve v169 Burning Bush label Y clearance');
        assert.ok(engineCss.includes('.eh-icon-btn--audio .eh-audio-icon'), 'Must preserve v169 high-contrast audio icon CSS');
    });

    await t.test('2. Dedicated ⚙️ Settings Gear Hub, Incognito Moved Out of My Journey & Incognito Badge State', async () => {
        // Top bar has ⚙️ Settings right beside 📸 Camera (replacing standalone 👁️ top-bar icon)
        const camIdx = engineJs.indexOf('data-eh-open-share="1"');
        const gearIdx = engineJs.indexOf('data-eh-open-settings="1"');
        const guideIdx = engineJs.indexOf('data-eh-open-briefing="1"');
        assert.ok(camIdx > 0 && gearIdx > camIdx && guideIdx > gearIdx, '⚙️ Settings button must sit right beside 📸 Camera in the top bar');
        assert.ok(engineJs.includes('data-eh-incognito-badge="1"'), '⚙️ Settings button must render amber incognito badge when incognito is ON');
        assert.ok(engineJs.includes('Hidden (Incognito)'), 'Koinonia status popover must show "Hidden (Incognito)" status tag');

        // #ehSettingsModal includes all 5 sections: Privacy, Controls, Audio, Graphics, Leader Controls
        assert.ok(engineJs.includes('id="ehSettingsModal"'), 'Must render dedicated #ehSettingsModal');
        assert.ok(engineJs.includes('Hide my avatar &amp; name from teammates and leaderboards'), 'Settings modal must include plain Incognito explanation');
        assert.ok(engineJs.includes('data-eh-local-pref="joystick"'), 'Settings modal must include Virtual Joystick toggle');
        assert.ok(engineJs.includes('data-eh-local-pref="tapToWalk"'), 'Settings modal must include Tap-to-Walk toggle');
        assert.ok(engineJs.includes('data-eh-local-pref="sound"'), 'Settings modal must include Sound toggle synced with speaker button');
        assert.ok(engineJs.includes('data-eh-graphics-mode="standard"') && engineJs.includes('data-eh-graphics-mode="eco"'), 'Settings modal must include Standard vs Eco graphics toggle');
        assert.ok(engineJs.includes('data-eh-open-leader-settings="1"'), 'Settings modal must include Leader Controls shortcut for authorized leaders');
        assert.ok(engineJs.includes("const UI_PREFS_STORAGE_KEY = 'fog_koinonia_ui_prefs_v1';"), 'Local UI prefs must persist in localStorage');

        // Matthew 6 Incognito Mode moved OUT of My Journey (#ehMirrorModal)
        const mirrorStart = engineJs.indexOf('id="ehMirrorModal"');
        const mirrorEnd = engineJs.indexOf('async submitExternalActivityForm', mirrorStart);
        assert.ok(mirrorStart > 0 && mirrorEnd > mirrorStart);
        const mirrorSection = engineJs.slice(mirrorStart, mirrorEnd);
        assert.equal(mirrorSection.includes('buildPrivacyControlsCardHtml'), false, 'Incognito card MUST be moved out of My Journey (#ehMirrorModal)');
        assert.equal(mirrorSection.includes('data-eh-pref-toggle="incognito_mode"'), false, 'Incognito toggle MUST NOT appear inside My Journey (#ehMirrorModal)');

        // Compact Greet Popover & low-profile Sanctuary Virtual Thumbstick present
        assert.ok(engineJs.includes('id="ehGreetPopover"'), 'Must render compact #ehGreetPopover');
        assert.ok(engineJs.includes('data-eh-sanctuary-joystick="1"'), 'Must render Sanctuary virtual thumbstick');
        assert.ok(engineJs.includes('data-eh-proximity-greet="1"'), 'Must render proximity "Greet" cue pill');
        assert.ok(engineCss.includes('.eh-settings-badge') && engineCss.includes('.eh-roam-joystick') && engineCss.includes('.eh-greet-popover'));
    });

    await t.test('3. Live Presence Sync, Strict Seat Validation (0–11/null), no-store & Matthew 6 Incognito Exclusion', async () => {
        const alice = await sandbox.createMemberSession({ name: 'Alice Cruz', username: 'alice_v170' });
        const bob = await sandbox.createMemberSession({ name: 'Bartholomew Santos', username: 'bart_v170' });
        const clara = await sandbox.createMemberSession({ name: 'Clara Reyes', username: 'clara_v170' });

        // Unauthenticated requests strictly rejected with 401
        assert.equal((await sandbox.request('/api/koinonia/presence')).status, 401);
        assert.equal((await sandbox.request('/api/koinonia/presence', { method: 'POST', body: { seatIndex: 0 } })).status, 401);

        // Strict seatIndex validation (0..11 or null)
        for (const badSeat of [-1, 12, 99, 1.5, 'bad']) {
            const badRes = await sandbox.request('/api/koinonia/presence', {
                method: 'POST',
                cookie: alice.cookie,
                body: { seatIndex: badSeat, x: 0, z: 4.45, facingY: 0 }
            });
            assert.equal(badRes.status, 400, `seatIndex=${String(badSeat)} must be rejected with HTTP 400`);
            assert.equal(badRes.json.code, 'INVALID_SEAT_INDEX');
        }

        // Valid seats 0, 11, and null (roaming) accepted + Cache-Control: no-store
        const seat0Res = await sandbox.request('/api/koinonia/presence', {
            method: 'POST',
            cookie: alice.cookie,
            body: { seatIndex: 0, x: 1.1, z: 4.3, facingY: 0.2, state: 'seated' }
        });
        assert.equal(seat0Res.status, 200);
        assert.ok(String(seat0Res.headers['cache-control'] || '').includes('no-store'), 'POST /api/koinonia/presence must set Cache-Control: no-store');

        const seat11Res = await sandbox.request('/api/koinonia/presence', {
            method: 'POST',
            cookie: bob.cookie,
            body: { seatIndex: 11, x: -1.1, z: 4.3, facingY: 0.1, state: 'seated' }
        });
        assert.equal(seat11Res.status, 200);

        const roamRes = await sandbox.request('/api/koinonia/presence', {
            method: 'POST',
            cookie: clara.cookie,
            body: { seatIndex: null, x: 7.2, z: -2.4, facingY: 1.5, state: 'standing' }
        });
        assert.equal(roamRes.status, 200);
        assert.equal(roamRes.json.totalOnline, 3);

        // Zero PII & first name max 8 chars
        const pollRes = await sandbox.request('/api/koinonia/presence', { cookie: alice.cookie });
        assert.equal(pollRes.status, 200);
        assert.ok(String(pollRes.headers['cache-control'] || '').includes('no-store'), 'GET /api/koinonia/presence must set Cache-Control: no-store');
        const bobEntry = pollRes.json.members.find((m) => m.youthId === bob.youthId);
        assert.ok(bobEntry, 'Bob must be present');
        assert.equal(bobEntry.firstName, 'Barthol…', 'Presence firstName must be capped at 8 chars');
        assert.equal(bobEntry.assignedSeatIndex, 11, 'Explicit seat 11 choice must be respected');
        const rawText = JSON.stringify(pollRes.json);
        for (const token of [...alice.piiTokens, ...bob.piiTokens, ...clara.piiTokens]) {
            assert.equal(rawText.includes(token), false, `Presence response must NEVER leak PII token ${token}`);
        }

        // Matthew 6 Incognito Mode: Clara enables incognito -> immediately removed from presence, counts & avatars
        const incogOn = await sandbox.request('/api/koinonia/preferences', {
            method: 'PUT',
            cookie: clara.cookie,
            body: { incognito_mode: 1, share_first_name_only: 1 }
        });
        assert.equal(incogOn.status, 200);

        // Even if Clara posts a presence heartbeat while incognito, she stays hidden from everyone
        const claraPostIncog = await sandbox.request('/api/koinonia/presence', {
            method: 'POST',
            cookie: clara.cookie,
            body: { seatIndex: 4, x: 2, z: 4, facingY: 0 }
        });
        assert.equal(claraPostIncog.status, 200);
        assert.equal(claraPostIncog.json.incognito, true);
        assert.equal(claraPostIncog.json.totalOnline, 2, 'Incognito user MUST NOT increment totalOnline');

        const aliceAfterIncog = await sandbox.request('/api/koinonia/presence', { cookie: alice.cookie });
        assert.equal(aliceAfterIncog.json.totalOnline, 2);
        assert.equal(aliceAfterIncog.json.members.some((m) => m.youthId === clara.youthId), false, 'Incognito Clara MUST NOT appear in Alice presence list');

        // Clean up presence map before crowd scaling subtest
        sandbox.app.locals.koinoniaPresence.clear();
    });

    await t.test('4. Youth-Safe Proximity Greetings (/api/koinonia/fellowship/cheers), HTTP 400 Free-Text Rejection, Spark Cooldown & Daily Cap', async () => {
        const sender = await sandbox.createMemberSession({ name: 'David Lim', username: 'david_v170' });
        const receiver = await sandbox.createMemberSession({ name: 'Esther Go', username: 'esther_v170' });

        // Reject arbitrary free text strictly with HTTP 400
        for (const badBody of [
            { to_youth_id: receiver.youthId, reaction_code: 'clap', preset_key: 'hi', message: 'free text' },
            { to_youth_id: receiver.youthId, reaction_code: 'pray', preset_key: 'praying', text: 'hello' },
            { to_youth_id: receiver.youthId, reaction_code: 'fire', preset_key: 'unlisted_phrase' },
            { to_youth_id: receiver.youthId, reaction_code: 'invalid_emote', preset_key: 'god_bless' }
        ]) {
            const bad = await sandbox.request('/api/koinonia/fellowship/cheers', {
                method: 'POST',
                cookie: sender.cookie,
                body: badBody
            });
            assert.equal(bad.status, 400, `Arbitrary/unlisted greeting payload must return 400`);
        }

        // First safe greeting awards +1 Fellowship spark (zero Life Points inflation)
        const greet1 = await sandbox.request('/api/koinonia/fellowship/cheers', {
            method: 'POST',
            cookie: sender.cookie,
            body: { to_youth_id: receiver.youthId, reaction_code: 'pray', preset_key: 'praying' }
        });
        assert.equal(greet1.status, 201);
        assert.equal(greet1.json.ok, true);
        assert.equal(greet1.json.rewards.fellowshipSparks, 1, 'First safe greeting awards +1 Fellowship spark');
        assert.equal(greet1.json.rewards.lifePoints, 0, 'Must never inflate Life Points');

        // Immediate repeat to same recipient triggers anti-spam spark cooldown (0 sparks, still within daily cheer cap)
        const greet2 = await sandbox.request('/api/koinonia/fellowship/cheers', {
            method: 'POST',
            cookie: sender.cookie,
            body: { to_youth_id: receiver.youthId, reaction_code: 'heart', preset_key: 'god_bless' }
        });
        assert.equal(greet2.status, 201);
        assert.equal(greet2.json.rewards.fellowshipSparks, 0, 'Immediate repeat to same recipient must not farm Fellowship sparks');

        // Verify remaining preset keys (hi, great_job, lets_go, see_you_gig) up to daily cap of 10
        const presetKeys = Object.keys(FELLOWSHIP_PRESETS);
        const reactionKeys = Object.keys(FELLOWSHIP_REACTIONS);
        for (let i = 3; i <= FELLOWSHIP_CHEER_DAILY_LIMIT; i += 1) {
            const r = await sandbox.request('/api/koinonia/fellowship/cheers', {
                method: 'POST',
                cookie: sender.cookie,
                body: {
                    to_youth_id: receiver.youthId,
                    reaction_code: reactionKeys[i % reactionKeys.length],
                    preset_key: presetKeys[i % presetKeys.length]
                }
            });
            assert.equal(r.status, 201, `Greeting #${i} within daily cap must succeed`);
        }

        // 11th greeting on same day rejected by daily cap (10/day)
        const overCap = await sandbox.request('/api/koinonia/fellowship/cheers', {
            method: 'POST',
            cookie: sender.cookie,
            body: { to_youth_id: receiver.youthId, reaction_code: 'clap', preset_key: 'hi' }
        });
        assert.equal(overCap.status, 429);
        assert.equal(overCap.json.code, 'DAILY_CHEER_CAP_REACHED');
    });

    await t.test('5. 40+ Smart Crowd Scaling: 45 Non-Incognito Members -> 12 Inner Seats + 33 Outer Crowd (Excluding Incognito)', async () => {
        sandbox.app.locals.koinoniaPresence.clear();

        // Create 45 visible members + 2 incognito members
        const visibleSessions = [];
        for (let i = 1; i <= 45; i += 1) {
            const sess = await sandbox.createMemberSession({
                name: `Member${i} Crowd`,
                username: `crowd_m${i}_v170`
            });
            visibleSessions.push(sess);
        }
        const incog1 = await sandbox.createMemberSession({ name: 'HiddenOne Test', username: 'hidden1_v170' });
        const incog2 = await sandbox.createMemberSession({ name: 'HiddenTwo Test', username: 'hidden2_v170' });
        await sandbox.request('/api/koinonia/preferences', { method: 'PUT', cookie: incog1.cookie, body: { incognito_mode: 1 } });
        await sandbox.request('/api/koinonia/preferences', { method: 'PUT', cookie: incog2.cookie, body: { incognito_mode: 1 } });

        // Put Member1 (viewer) and Member45 (arrives last) in the same Fire Circle to verify affinity prioritization!
        const sgRes = await run(
            sandbox.db,
            `INSERT INTO small_groups (name, group_type, leader_id, created_at) VALUES ('Apostles Fire Circle', 'fire_circle', ?, '2026-09-01 09:00:00')`,
            [visibleSessions[0].youthId]
        );
        await run(
            sandbox.db,
            `INSERT INTO small_group_members (group_id, youth_id, role, status) VALUES (?, ?, 'Member', 'approved')`,
            [sgRes.lastID, visibleSessions[44].youthId]
        );

        // All 45 visible + 2 incognito check in to presence
        for (let i = 0; i < visibleSessions.length; i += 1) {
            const seatChoice = i < 10 ? i : null;
            const res = await sandbox.request('/api/koinonia/presence', {
                method: 'POST',
                cookie: visibleSessions[i].cookie,
                body: { seatIndex: seatChoice, x: 0, z: 5, facingY: 0 }
            });
            assert.equal(res.status, 200);
        }
        await sandbox.request('/api/koinonia/presence', { method: 'POST', cookie: incog1.cookie, body: { seatIndex: 2 } });
        await sandbox.request('/api/koinonia/presence', { method: 'POST', cookie: incog2.cookie, body: { seatIndex: 3 } });

        const snap = await sandbox.request('/api/koinonia/presence', { cookie: visibleSessions[0].cookie });
        assert.equal(snap.status, 200);
        assert.equal(snap.json.seatCount, 12);
        assert.equal(snap.json.totalOnline, 45, 'True online count must be 45 (excluding the 2 incognito users)');
        assert.equal(snap.json.innerCircle.length, 12, 'Inner circle must hold exactly 12 members (seats 0–11)');
        assert.equal(snap.json.outerCrowd.length, 33, 'Overflow 33 members (45 - 12) must be placed in outer meadow crowd');
        assert.equal(snap.json.members.length, 45, 'Roster must return all 45 visible members (up to 60 cap)');

        const innerSeatNums = new Set(snap.json.innerCircle.map((m) => m.assignedSeatIndex));
        assert.equal(innerSeatNums.size, 12, 'All 12 inner circle members must receive distinct seats 0–11');
        assert.ok(
            snap.json.innerCircle.some((m) => m.youthId === visibleSessions[44].youthId && m.hasAffinity === true),
            'Shared Fire Circle teammate (Member45) must be prioritized into the inner 12-seat circle'
        );
        assert.equal(
            snap.json.members.some((m) => m.youthId === incog1.youthId || m.youthId === incog2.youthId),
            false,
            'Incognito members must never appear in 40+ crowd payload'
        );
    });

    await t.test('6. fog-portal-v170 Service Worker Precache Parity & /faq/ v170 Sync', async () => {
        assert.equal(FAQ_ASSET_VERSION, '170', 'FAQ_ASSET_VERSION must be 170');
        assert.ok(swSource.includes("const CACHE_NAME = 'fog-portal-v170';"));
        assert.ok(swSource.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v170';"));

        for (const asset of [
            '/css/ember-haven-3d.css?v=170',
            '/js/ember-haven-3d.js?v=170',
            '/js/ember-haven-chapters.js?v=170',
            '/js/koinonia-world-map.js?v=170',
            '/js/koinonia-postcard.js?v=170',
            '/css/fog-faq.css?v=170',
            '/js/fog-faq.js?v=170',
            '/js/fog-offline-cache.js?v=170',
            '/js/fog-offline-outbox.js?v=170'
        ]) {
            assert.ok(swSource.includes(`'${asset}'`), `sw.js must precache ${asset}`);
        }

        const indexAssets = extractIndexLocalAssets(indexHtml);
        const missingFromSw = indexAssets.filter((url) => !swSource.includes(`'${url}'`));
        assert.deepEqual(missingFromSw, [], `100% index.html -> sw.js precache parity (missing: ${missingFromSw.join(', ')})`);

        const faqRes = await sandbox.request('/faq/');
        assert.equal(faqRes.status, 200);
        assert.ok(faqRes.text.includes('v170 / Current Portal Features'));
        for (const phrase of [
            '12-seat',
            '12 Apostles',
            'Settings Gear Hub',
            'Incognito Mode',
            'Virtual Joystick',
            'Tap-to-Walk',
            'Eco Mode',
            'outer meadow crowd ring',
            'zero free-text'
        ]) {
            assert.ok(
                faqRes.text.toLowerCase().includes(phrase.toLowerCase()),
                `/faq/ v170 must document "${phrase}"`
            );
        }

        assert.equal(
            staticFaqHtml,
            renderFaqPageHtml({ authenticated: false }),
            'public/faq/index.html must match renderFaqPageHtml({ authenticated: false }) byte-for-byte'
        );
        assert.ok(faqShim.includes('/js/fog-faq.js?v=170'), 'public/faq/faq.js must reference /js/fog-faq.js?v=170');
    });
});
