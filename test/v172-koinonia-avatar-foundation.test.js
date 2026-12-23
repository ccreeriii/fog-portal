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
    KOINONIA_AVATAR_OPTIONS,
    DEFAULT_AVATAR_CONFIG,
    AVATAR_HEX_PALETTE,
    AVATAR_ROBE_COLORS,
    AVATAR_HAIR_STYLES,
    AVATAR_HAIR_COLORS,
    AVATAR_SKIN_TONES,
    AVATAR_ACCESSORIES,
    sanitizeAvatarConfig
} = require('../lib/koinonia-schema');

const KoinoniaAvatar = require('../public/js/koinonia-avatar.js');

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

function assertZeroPii(payload, piiTokens, label) {
    const serialized = JSON.stringify(payload || {});
    for (const token of piiTokens) {
        assert.equal(serialized.includes(token), false, `${label}: must NEVER leak PII token "${token}"`);
    }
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
            assert.equal(this.disposed, false, 'Geometry must not be double-disposed');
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
            assert.equal(this.disposed, false, 'Material must not be double-disposed');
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
            Mesh: MockMesh,
            CylinderGeometry: MockGeo,
            SphereGeometry: MockGeo,
            BoxGeometry: MockGeo,
            ConeGeometry: MockGeo,
            TorusGeometry: MockGeo,
            OctahedronGeometry: MockGeo,
            DodecahedronGeometry: MockGeo,
            MeshStandardMaterial: MockMat
        },
        stats: () => ({ createdGeos, disposedGeos, createdMats, disposedMats })
    };
}

async function createIsolatedApp() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v172-avatar-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'js', 'koinonia-avatar.js'),
            path.join(temporaryRoot, 'public', 'js', 'koinonia-avatar.js')
        );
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
            const qrCode = `FOG-SECRET-V172-${username.toUpperCase()}-${seq}`;
            const email = `${username}@secret-v172.test`;
            const mobile = `0917666${String(1000 + seq)}`;
            const birthday = '2005-04-20';
            const parentsName = `Private Guardian ${seq}`;

            const yRes = await run(
                application.db,
                `INSERT INTO youth (name, age, email, mobile, birthday, parents_name, qr_code, password, profile_picture, account_tier, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    name,
                    18,
                    email,
                    mobile,
                    birthday,
                    parentsName,
                    qrCode,
                    'secret-hash-v172',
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
                [username, 'hashed-user-pass-v172', JSON.stringify(permissions), youthId, '2026-09-01 09:00:00']
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `sess-v172-${username}-${Date.now()}-${seq}`;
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
                piiTokens: [email, mobile, birthday, parentsName, qrCode, 'secret-hash-v172']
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

test('v172 Part 1 — Koinonia Avatar Schema, Whitelisted APIs, Live Presence & Low-Poly Builder', async (t) => {
    await t.test('1. Schema whitelists, sanitizeAvatarConfig strict vs fallback, and standalone koinonia-avatar.js exports', async () => {
        // Verify schema enum counts and defaults
        assert.equal(AVATAR_ROBE_COLORS.length, 10);
        assert.equal(AVATAR_HAIR_STYLES.length, 6);
        assert.equal(AVATAR_HAIR_COLORS.length, 6);
        assert.equal(AVATAR_SKIN_TONES.length, 6);
        assert.equal(AVATAR_ACCESSORIES.length, 7);
        assert.deepEqual(DEFAULT_AVATAR_CONFIG, {
            robeColor: 'ember-orange',
            hairStyle: 'short',
            hairColor: 'espresso',
            skinTone: 'tone-3',
            accessory: 'none'
        });

        // Fallback mode (strict: false) returns clean defaults
        assert.deepEqual(sanitizeAvatarConfig(null), DEFAULT_AVATAR_CONFIG);
        assert.deepEqual(
            sanitizeAvatarConfig({
                robe_color: 'ocean-teal',
                hair_style: 'invalid-hair',
                hair_color: 'auburn',
                skin_tone: 'tone-5',
                accessory: 'guitar',
                injectedFreeText: 'should be stripped'
            }),
            {
                robeColor: 'ocean-teal',
                hairStyle: 'short',
                hairColor: 'auburn',
                skinTone: 'tone-5',
                accessory: 'guitar'
            }
        );

        // Strict mode rejects unknown keys and bad values
        const badKey = sanitizeAvatarConfig({ robeColor: 'sky-blue', customBio: 'hello world' }, { strict: true });
        assert.deepEqual(badKey, { ok: false, error: 'INVALID_AVATAR_OPTION', field: 'customBio' });

        const badEnum = sanitizeAvatarConfig({ accessory: 'magic-sword' }, { strict: true });
        assert.deepEqual(badEnum, { ok: false, error: 'INVALID_AVATAR_OPTION', field: 'accessory' });

        const validStrict = sanitizeAvatarConfig(
            {
                robeColor: 'forest-green',
                hairStyle: 'ponytail',
                hairColor: 'silver',
                skinTone: 'tone-2',
                accessory: 'alpha-pin'
            },
            { strict: true }
        );
        assert.equal(validStrict.ok, true);
        assert.deepEqual(validStrict.config, {
            robeColor: 'forest-green',
            hairStyle: 'ponytail',
            hairColor: 'silver',
            skinTone: 'tone-2',
            accessory: 'alpha-pin'
        });

        // Standalone public/js/koinonia-avatar.js exports & palette parity
        assert.equal(typeof KoinoniaAvatar.sanitize, 'function');
        assert.equal(typeof KoinoniaAvatar.getRobeHex, 'function');
        assert.equal(typeof KoinoniaAvatar.buildAvatarParts, 'function');
        assert.equal(typeof KoinoniaAvatar.applyAvatarAppearance, 'function');
        assert.equal(typeof KoinoniaAvatar.disposeAvatarParts, 'function');
        assert.deepEqual(KoinoniaAvatar.DEFAULT_AVATAR_CONFIG, DEFAULT_AVATAR_CONFIG);
        assert.deepEqual(KoinoniaAvatar.AVATAR_HEX_PALETTE, AVATAR_HEX_PALETTE);
        assert.deepEqual(KoinoniaAvatar.KOINONIA_AVATAR_OPTIONS, KOINONIA_AVATAR_OPTIONS);

        // sanitize() and getRobeHex()
        assert.deepEqual(
            KoinoniaAvatar.sanitize({ robeColor: 'royal-purple', hairStyle: 'bogus', freeText: 'ignored' }),
            {
                robeColor: 'royal-purple',
                hairStyle: 'short',
                hairColor: 'espresso',
                skinTone: 'tone-3',
                accessory: 'none'
            }
        );
        assert.equal(KoinoniaAvatar.getRobeHex('sky-blue'), '#0284C7');
        assert.equal(KoinoniaAvatar.getRobeHex('not-a-color'), '#EA580C');
        assert.equal(KoinoniaAvatar.getRobeHex(null), '#EA580C');

        // Verify browser global attachment (window.KoinoniaAvatar) and zero renderer/canvas usage
        const avatarSource = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'koinonia-avatar.js'), 'utf8');
        assert.equal(avatarSource.includes('preserveDrawingBuffer'), false, 'koinonia-avatar.js must have zero preserveDrawingBuffer');
        assert.equal(/new\s+(?:THREE\.)?WebGLRenderer/.test(avatarSource), false, 'koinonia-avatar.js must have zero new WebGLRenderer');
        assert.equal(avatarSource.includes('getContext('), false, 'koinonia-avatar.js must not create canvas contexts');

        const browserWindow = {};
        const browserCtx = vm.createContext({ window: browserWindow, globalThis: browserWindow });
        vm.runInContext(avatarSource, browserCtx, { filename: 'koinonia-avatar.js' });
        assert.ok(browserWindow.KoinoniaAvatar, 'Browser global window.KoinoniaAvatar must be exported');
        assert.equal(browserWindow.KoinoniaAvatar.getRobeHex('olive-sage'), '#657C4A');

        // Exercise buildAvatarParts, applyAvatarAppearance (all hairStyles + all accessories), and disposeAvatarParts
        const mock = createMockThree();
        const group = KoinoniaAvatar.buildAvatarParts(mock.THREE, DEFAULT_AVATAR_CONFIG, { scale: 1.1 });
        assert.equal(group.name, 'koinonia-avatar-parts');
        assert.equal(group.scale.x, 1.1);
        assert.ok(group.children.length >= 3);

        for (const hairStyle of AVATAR_HAIR_STYLES) {
            KoinoniaAvatar.applyAvatarAppearance(group, mock.THREE, {
                robeColor: 'ocean-teal',
                hairStyle,
                hairColor: 'auburn',
                skinTone: 'tone-4',
                accessory: 'none'
            });
            assert.equal(group.userData.koinoniaAvatar.config.hairStyle, hairStyle);
        }
        for (const accessory of AVATAR_ACCESSORIES) {
            KoinoniaAvatar.applyAvatarAppearance(group, mock.THREE, {
                robeColor: 'sand-gold',
                hairStyle: 'cap',
                hairColor: 'chestnut',
                skinTone: 'tone-5',
                accessory
            });
            assert.equal(group.userData.koinoniaAvatar.config.accessory, accessory);
        }

        KoinoniaAvatar.disposeAvatarParts(group);
        assert.equal(group.children.length, 0);
        assert.equal(group.userData.koinoniaAvatar, undefined);
        const s = mock.stats();
        assert.ok(s.createdGeos > 0 && s.createdMats > 0);
        assert.equal(s.disposedGeos, s.createdGeos, 'All created geometries must be disposed cleanly');
        assert.equal(s.disposedMats, s.createdMats, 'All created materials must be disposed cleanly');
    });

    const ctx = await createIsolatedApp();
    t.after(async () => {
        await ctx.cleanup();
    });

    const memberA = await ctx.createMemberSession({ name: 'Mikael Santos', username: 'mikael_v172' });
    const memberB = await ctx.createMemberSession({ name: 'Hannah Reyes', username: 'hannah_v172' });
    const memberIncognito = await ctx.createMemberSession({ name: 'Quiet Caleb', username: 'caleb_v172' });
    const allPiiTokens = [...memberA.piiTokens, ...memberB.piiTokens, ...memberIncognito.piiTokens];

    await t.test('2. GET /api/koinonia/avatar — 401 unauth, default return, Cache-Control: no-store, zero PII', async () => {
        const unauthRes = await ctx.request('/api/koinonia/avatar');
        assert.equal(unauthRes.status, 401);

        const res = await ctx.request('/api/koinonia/avatar', { cookie: memberA.cookie });
        assert.equal(res.status, 200);
        assert.ok(
            String(res.headers['cache-control'] || '').includes('no-store'),
            `Expected Cache-Control to include no-store, got: ${res.headers['cache-control']}`
        );
        assert.equal(res.json.ok, true);
        assert.equal(res.json.isDefault, true);
        assert.deepEqual(res.json.avatar, DEFAULT_AVATAR_CONFIG);
        assert.deepEqual(res.json.options, KOINONIA_AVATAR_OPTIONS);
        assert.deepEqual(res.json.hexPalette, AVATAR_HEX_PALETTE);
        assertZeroPii(res.json, allPiiTokens, 'GET /api/koinonia/avatar');
    });

    await t.test('3. PUT /api/koinonia/avatar — valid save, persistence, idempotent replay, /api/ember-haven/avatar alias', async () => {
        const idemKey = `v172-avatar-save-${Date.now()}`;
        const desired = {
            robeColor: 'sky-blue',
            hairStyle: 'curly',
            hairColor: 'auburn',
            skinTone: 'tone-4',
            accessory: 'lantern'
        };

        const putRes = await ctx.request('/api/koinonia/avatar', {
            method: 'PUT',
            cookie: memberA.cookie,
            headers: { 'X-Idempotency-Key': idemKey },
            body: desired
        });
        assert.equal(putRes.status, 200);
        assert.ok(String(putRes.headers['cache-control'] || '').includes('no-store'));
        assert.equal(putRes.json.ok, true);
        assert.deepEqual(putRes.json.avatar, desired);
        assertZeroPii(putRes.json, allPiiTokens, 'PUT /api/koinonia/avatar');

        // Idempotent replay with same X-Idempotency-Key returns same saved response
        const replayRes = await ctx.request('/api/koinonia/avatar', {
            method: 'PUT',
            cookie: memberA.cookie,
            headers: { 'X-Idempotency-Key': idemKey },
            body: desired
        });
        assert.equal(replayRes.status, 200);
        assert.deepEqual(replayRes.json.avatar, desired);

        // Re-fetch persists saved values from SQLite
        const getRes = await ctx.request('/api/koinonia/avatar', { cookie: memberA.cookie });
        assert.equal(getRes.status, 200);
        assert.equal(getRes.json.isDefault, false);
        assert.deepEqual(getRes.json.avatar, desired);

        const dbRow = await get(ctx.db, `SELECT * FROM koinonia_avatars WHERE youth_id = ?`, [memberA.youthId]);
        assert.ok(dbRow, 'Row must exist in koinonia_avatars');
        assert.equal(dbRow.robe_color, 'sky-blue');
        assert.equal(dbRow.hair_style, 'curly');
        assert.equal(dbRow.accessory, 'lantern');

        // Backward-compatible /api/ember-haven/avatar alias (GET & PUT)
        const aliasGet = await ctx.request('/api/ember-haven/avatar', { cookie: memberA.cookie });
        assert.equal(aliasGet.status, 200);
        assert.deepEqual(aliasGet.json.avatar, desired);

        const aliasPut = await ctx.request('/api/ember-haven/avatar', {
            method: 'PUT',
            cookie: memberA.cookie,
            headers: { 'X-Idempotency-Key': `v172-alias-${Date.now()}` },
            body: {
                robeColor: 'ocean-teal',
                hairStyle: 'headband',
                hairColor: 'warm-black',
                skinTone: 'tone-2',
                accessory: 'guitar'
            }
        });
        assert.equal(aliasPut.status, 200);
        assert.equal(aliasPut.json.avatar.robeColor, 'ocean-teal');
        assert.equal(aliasPut.json.avatar.accessory, 'guitar');
    });

    await t.test('4. PUT /api/koinonia/avatar — HTTP 400 INVALID_AVATAR_OPTION for bad enums & unexpected free-text keys', async () => {
        const badEnumRes = await ctx.request('/api/koinonia/avatar', {
            method: 'PUT',
            cookie: memberA.cookie,
            body: { robeColor: 'neon-laser-pink' }
        });
        assert.equal(badEnumRes.status, 400);
        assert.equal(badEnumRes.json.error, 'INVALID_AVATAR_OPTION');
        assert.equal(badEnumRes.json.field, 'robeColor');

        const badAccessoryRes = await ctx.request('/api/koinonia/avatar', {
            method: 'PUT',
            cookie: memberA.cookie,
            body: { accessory: 'halo-holiness-crown' }
        });
        assert.equal(badAccessoryRes.status, 400);
        assert.equal(badAccessoryRes.json.error, 'INVALID_AVATAR_OPTION');
        assert.equal(badAccessoryRes.json.field, 'accessory');

        const freeTextRes = await ctx.request('/api/koinonia/avatar', {
            method: 'PUT',
            cookie: memberA.cookie,
            body: {
                robeColor: 'forest-green',
                customTagline: 'Free text injection attempt!'
            }
        });
        assert.equal(freeTextRes.status, 400);
        assert.equal(freeTextRes.json.error, 'INVALID_AVATAR_OPTION');
        assert.equal(freeTextRes.json.field, 'customTagline');

        const spoofIdRes = await ctx.request('/api/koinonia/avatar', {
            method: 'PUT',
            cookie: memberA.cookie,
            body: {
                robeColor: 'forest-green',
                youthId: memberB.youthId
            }
        });
        assert.equal(spoofIdRes.status, 400);
        assert.equal(spoofIdRes.json.error, 'INVALID_AVATAR_OPTION');
        assert.equal(spoofIdRes.json.field, 'youthId');

        // Confirm memberB remained untouched at default
        const bCheck = await ctx.request('/api/koinonia/avatar', { cookie: memberB.cookie });
        assert.equal(bCheck.status, 200);
        assert.deepEqual(bCheck.json.avatar, DEFAULT_AVATAR_CONFIG);
    });

    await t.test('5. Live Presence Propagation (innerCircle, outerCrowd, roster) & Matthew 6 Incognito Exclusion', async () => {
        // Member A and Member B join live presence
        const joinA = await ctx.request('/api/koinonia/presence', {
            method: 'POST',
            cookie: memberA.cookie,
            body: { seatIndex: 1, state: 'seated' }
        });
        assert.equal(joinA.status, 200);

        const joinB = await ctx.request('/api/koinonia/presence', {
            method: 'POST',
            cookie: memberB.cookie,
            body: { seatIndex: 2, state: 'seated' }
        });
        assert.equal(joinB.status, 200);

        // Member C turns ON Matthew 6 incognito mode, updates avatar, and pings presence
        const incogPref = await ctx.request('/api/koinonia/preferences', {
            method: 'PUT',
            cookie: memberIncognito.cookie,
            body: { incognito_mode: true }
        });
        assert.equal(incogPref.status, 200);

        const incogAvatar = await ctx.request('/api/koinonia/avatar', {
            method: 'PUT',
            cookie: memberIncognito.cookie,
            body: {
                robeColor: 'royal-purple',
                hairStyle: 'long',
                hairColor: 'silver',
                skinTone: 'tone-6',
                accessory: 'pilgrim-staff'
            }
        });
        assert.equal(incogAvatar.status, 200);

        await ctx.request('/api/koinonia/presence', {
            method: 'POST',
            cookie: memberIncognito.cookie,
            body: { seatIndex: 3, state: 'seated' }
        });

        // Member A updates avatar while online — must propagate immediately in livePresenceMap
        const newOutfitA = {
            robeColor: 'coral-rose',
            hairStyle: 'cap',
            hairColor: 'golden-brown',
            skinTone: 'tone-5',
            accessory: 'compass'
        };
        const updateA = await ctx.request('/api/koinonia/avatar', {
            method: 'PUT',
            cookie: memberA.cookie,
            body: newOutfitA
        });
        assert.equal(updateA.status, 200);

        // Seed 12 extra synthetic entries so outerCrowd is also populated and verified
        const presenceMap = ctx.app.locals.koinoniaPresence.map;
        const now = Date.now();
        for (let i = 0; i < 12; i += 1) {
            const syntheticId = 9000 + i;
            presenceMap.set(syntheticId, {
                youthId: syntheticId,
                firstName: `Guest${i}`,
                x: 6 + i * 0.2,
                z: 4,
                facingY: 0,
                seatIndex: null,
                state: 'standing',
                colorIndex: i % 12,
                lanternLevel: 1,
                affinityKeys: new Set(),
                avatar: null,
                updatedAt: now - (i + 1) * 100
            });
        }

        // Member B polls GET /api/koinonia/presence
        const pollB = await ctx.request('/api/koinonia/presence', { cookie: memberB.cookie });
        assert.equal(pollB.status, 200);
        assert.ok(String(pollB.headers['cache-control'] || '').includes('no-store'));
        assertZeroPii(pollB.json, allPiiTokens, 'GET /api/koinonia/presence');

        // Member A appears in innerCircle & roster with updated 5-enum avatar
        const aInInner = pollB.json.innerCircle.find((m) => m.youthId === memberA.youthId);
        const aInRoster = pollB.json.roster.find((m) => m.youthId === memberA.youthId);
        assert.ok(aInInner, 'Member A must appear in innerCircle');
        assert.ok(aInRoster, 'Member A must appear in roster');
        assert.deepEqual(aInInner.avatar, newOutfitA);
        assert.deepEqual(aInRoster.avatar, newOutfitA);
        assert.deepEqual(Object.keys(aInInner.avatar).sort(), ['accessory', 'hairColor', 'hairStyle', 'robeColor', 'skinTone']);

        // outerCrowd entries also carry sanitized 5-enum avatar objects
        assert.ok(pollB.json.outerCrowd.length > 0, 'outerCrowd should contain overflow members');
        for (const outerMember of pollB.json.outerCrowd) {
            assert.deepEqual(outerMember.avatar, DEFAULT_AVATAR_CONFIG);
        }

        // Matthew 6 Incognito member MUST remain completely excluded from all presence arrays
        const allSeenIds = new Set([
            ...pollB.json.innerCircle.map((m) => m.youthId),
            ...pollB.json.outerCrowd.map((m) => m.youthId),
            ...pollB.json.roster.map((m) => m.youthId),
            ...pollB.json.members.map((m) => m.youthId),
            ...pollB.json.visitors.map((m) => m.youthId)
        ]);
        assert.equal(allSeenIds.has(memberIncognito.youthId), false, 'Matthew 6 incognito member MUST NOT appear in live presence');
    });
});
