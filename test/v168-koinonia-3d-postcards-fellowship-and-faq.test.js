'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const { Duplex } = require('node:stream');
const test = require('node:test');

const fsp = fs.promises;
const repositoryRoot = path.resolve(__dirname, '..');

const {
    FELLOWSHIP_REACTIONS,
    FELLOWSHIP_PRESETS,
    FELLOWSHIP_CHEER_DAILY_LIMIT,
    FELLOWSHIP_CHEER_RECIPIENT_WATER,
    FELLOWSHIP_CHEER_COMMUNITY_WATER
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

function extractIndexLocalAssets(indexHtml) {
    const assets = [];
    const seen = new Set();
    const pattern = /(?:href|src)="(\/(?:css|js)\/[^"]+)"/g;
    let match;
    while ((match = pattern.exec(indexHtml)) !== null) {
        const url = match[1];
        if (!seen.has(url)) {
            seen.add(url);
            assets.push(url);
        }
    }
    return assets;
}

function collectObjectKeys(value, bag = new Set()) {
    if (!value || typeof value !== 'object') return bag;
    if (Array.isArray(value)) {
        for (const item of value) collectObjectKeys(item, bag);
        return bag;
    }
    for (const [k, v] of Object.entries(value)) {
        bag.add(k.toLowerCase());
        collectObjectKeys(v, bag);
    }
    return bag;
}

function assertZeroPii(payload, piiTokens, label) {
    const serialized = JSON.stringify(payload || {});
    for (const token of piiTokens) {
        assert.equal(serialized.includes(token), false, `${label}: must NEVER leak PII token "${token}"`);
    }
    const keys = collectObjectKeys(payload);
    const forbiddenKeys = [
        'email',
        'mobile',
        'birthday',
        'address',
        'parents_name',
        'qr_code',
        'password',
        'restricted_notes',
        'intent_message',
        'social_media'
    ];
    for (const fk of forbiddenKeys) {
        assert.equal(keys.has(fk), false, `${label}: must NEVER expose forbidden field "${fk}"`);
    }
}

async function createSharedIsolatedApp() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v168-postcards-'));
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
            const qrCode = `FOG-SECRET-PASS-V168-${username.toUpperCase()}-${seq}`;
            const email = `${username}@secret-pii-v168.test`;
            const mobile = `09179995${String(100 + seq)}`;
            const birthday = '2005-04-12';
            const parentsName = `Private Parent ${seq}`;
            const socialMedia = `@private_v168_${seq}`;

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
                    'super-secret-hash-v168',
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
                [username, 'hashed-user-pass-v168', JSON.stringify(permissions), youthId, '2026-09-01 09:00:00']
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `sess-v168-${username}-${Date.now()}-${seq}`;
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
                piiTokens: [email, mobile, birthday, parentsName, socialMedia, qrCode, 'super-secret-hash-v168']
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

test('v168 — Koinonia 3D Phase 3: Shareable 3D Postcards, Matthew 6 Incognito Privacy, Youth-Safe Preset Fellowship & /faq/ v168 Parity', async (t) => {
    const sandbox = await createSharedIsolatedApp();
    t.after(async () => {
        await sandbox.cleanup();
    });

    const alice = await sandbox.createMemberSession({
        name: 'Alice Mendoza',
        username: 'alice_v168',
        permissions: []
    });
    const bob = await sandbox.createMemberSession({
        name: 'Bob Villanueva',
        username: 'bob_v168',
        permissions: []
    });
    const clara = await sandbox.createMemberSession({
        name: 'Clara Santos',
        username: 'clara_v168',
        permissions: []
    });
    const allPii = [...alice.piiTokens, ...bob.piiTokens, ...clara.piiTokens];

    await t.test('1. Matthew 6 Privacy Preferences & Incognito Enforcement on Presence and Leaderboards', async () => {
        // 401 unauthenticated checks
        const unauthGet = await sandbox.request('/api/koinonia/preferences');
        assert.equal(unauthGet.status, 401, 'Unauthenticated GET /api/koinonia/preferences must return 401');

        const unauthPut = await sandbox.request('/api/koinonia/preferences', {
            method: 'PUT',
            body: { incognito_mode: 1 }
        });
        assert.equal(unauthPut.status, 401, 'Unauthenticated PUT /api/koinonia/preferences must return 401');

        // Default preferences for Alice
        const defRes = await sandbox.request('/api/koinonia/preferences', { cookie: alice.cookie });
        assert.equal(defRes.status, 200);
        assert.equal(defRes.json.ok, true);
        assert.equal(defRes.json.preferences.incognito_mode, 0);
        assert.equal(defRes.json.preferences.share_first_name_only, 1);
        assertZeroPii(defRes.json, allPii, 'GET /api/koinonia/preferences');

        // Reject invalid preference flag with 400
        const badPref = await sandbox.request('/api/koinonia/preferences', {
            method: 'PUT',
            cookie: alice.cookie,
            body: { incognito_mode: 'invalid' }
        });
        assert.equal(badPref.status, 400, 'Invalid incognito_mode must return 400');

        // Initialize Ember Haven profiles & live presence for Alice and Bob
        const aliceWater = await sandbox.request('/api/ember-haven/water', { method: 'POST', cookie: alice.cookie });
        assert.equal(aliceWater.status, 200);
        const bobWater = await sandbox.request('/api/ember-haven/water', { method: 'POST', cookie: bob.cookie });
        assert.equal(bobWater.status, 200);

        const alicePresenceBefore = await sandbox.request('/api/ember-haven/presence', {
            method: 'POST',
            cookie: alice.cookie,
            body: { angle: 1.2 }
        });
        assert.equal(alicePresenceBefore.status, 200);
        assert.equal(alicePresenceBefore.json.incognito, false);

        const bobPresenceBefore = await sandbox.request('/api/ember-haven/presence', {
            method: 'POST',
            cookie: bob.cookie,
            body: { angle: 2.1 }
        });
        assert.equal(bobPresenceBefore.status, 200);
        assert.equal(
            bobPresenceBefore.json.visitors.some((v) => Number(v.youthId) === alice.youthId),
            true,
            'Bob must see Alice in live Sanctuary presence while Alice is visible'
        );

        const bobStateBefore = await sandbox.request('/api/ember-haven/state', { cookie: bob.cookie });
        assert.equal(bobStateBefore.status, 200);
        assert.equal(
            bobStateBefore.json.leaderboard.some((row) => Number(row.youth_id) === alice.youthId),
            true,
            'Bob must see Alice on Guardians leaderboard while Alice has incognito_mode = 0'
        );

        // Alice enables Matthew 6 Incognito Mode (with idempotency key)
        const prefKey = 'v168-pref-incognito-001';
        const enableRes = await sandbox.request('/api/koinonia/preferences', {
            method: 'PUT',
            cookie: alice.cookie,
            headers: { 'X-Idempotency-Key': prefKey },
            body: { incognito_mode: 1, share_first_name_only: 1 }
        });
        assert.equal(enableRes.status, 200);
        assert.equal(enableRes.json.preferences.incognito_mode, 1);
        assert.equal(enableRes.json.preferences.share_first_name_only, 1);

        // Idempotent replay succeeds cleanly
        const replayPref = await sandbox.request('/api/koinonia/preferences', {
            method: 'PUT',
            cookie: alice.cookie,
            headers: { 'X-Idempotency-Key': prefKey },
            body: { incognito_mode: 1, share_first_name_only: 1 }
        });
        assert.equal(replayPref.status, 200);
        assert.equal(replayPref.json.preferences.incognito_mode, 1);

        // Alice immediately vanishes from Bob's presence & leaderboard
        const alicePresenceIncognito = await sandbox.request('/api/ember-haven/presence', {
            method: 'POST',
            cookie: alice.cookie,
            body: { angle: 1.5 }
        });
        assert.equal(alicePresenceIncognito.status, 200);
        assert.equal(alicePresenceIncognito.json.incognito, true);

        const bobPresenceAfter = await sandbox.request('/api/ember-haven/presence', {
            method: 'POST',
            cookie: bob.cookie,
            body: { angle: 2.3 }
        });
        assert.equal(bobPresenceAfter.status, 200);
        assert.equal(
            bobPresenceAfter.json.visitors.some((v) => Number(v.youthId) === alice.youthId),
            false,
            'Incognito Alice must NEVER appear in Bob live Sanctuary presence visitors'
        );

        const bobStateAfter = await sandbox.request('/api/ember-haven/state', { cookie: bob.cookie });
        assert.equal(bobStateAfter.status, 200);
        assert.equal(
            bobStateAfter.json.leaderboard.some((row) => Number(row.youth_id) === alice.youthId),
            false,
            'Incognito Alice must be omitted from public Guardians leaderboard'
        );
        assert.equal(
            bobStateAfter.json.teammates.some((row) => Number(row.youth_id) === alice.youthId),
            false,
            'Incognito Alice must be omitted from public teammates list'
        );

        const bobCheersAfter = await sandbox.request('/api/koinonia/fellowship/cheers', { cookie: bob.cookie });
        assert.equal(bobCheersAfter.status, 200);
        assert.equal(
            bobCheersAfter.json.teammates.some((row) => Number(row.youth_id) === alice.youthId),
            false,
            'Incognito Alice must be omitted from fellowship teammates list'
        );

        // Mirror embeds preferences and recentCheers with ZERO PII
        const mirrorRes = await sandbox.request('/api/koinonia/mirror', { cookie: alice.cookie });
        assert.equal(mirrorRes.status, 200);
        assert.equal(mirrorRes.json.preferences.incognito_mode, 1);
        assert.equal(mirrorRes.json.preferences.share_first_name_only, 1);
        assert.ok(mirrorRes.json.recentCheers && typeof mirrorRes.json.recentCheers.dailyLimit === 'number');
        assertZeroPii(mirrorRes.json, allPii, 'GET /api/koinonia/mirror');

        // Alice turns incognito off -> reappears cleanly
        const disableRes = await sandbox.request('/api/koinonia/preferences', {
            method: 'PUT',
            cookie: alice.cookie,
            body: { incognito_mode: 0 }
        });
        assert.equal(disableRes.status, 200);
        assert.equal(disableRes.json.preferences.incognito_mode, 0);

        const bobStateRestored = await sandbox.request('/api/ember-haven/state', { cookie: bob.cookie });
        assert.equal(
            bobStateRestored.json.leaderboard.some((row) => Number(row.youth_id) === alice.youthId),
            true,
            'Alice must reappear on leaderboard after disabling incognito_mode'
        );
    });

    await t.test('2. Youth-Safe Preset Fellowship: Hard Zero-Free-Text Guardrail, Whitelisted Enums, 10/Day Cap & Idempotent Replay', async () => {
        // 401 unauthenticated checks
        const unauthGet = await sandbox.request('/api/koinonia/fellowship/cheers');
        assert.equal(unauthGet.status, 401, 'Unauthenticated GET /api/koinonia/fellowship/cheers must return 401');

        const unauthPost = await sandbox.request('/api/koinonia/fellowship/cheer', {
            method: 'POST',
            body: { to_youth_id: bob.youthId, reaction_code: 'clap', preset_key: 'hi' }
        });
        assert.equal(unauthPost.status, 401, 'Unauthenticated POST /api/koinonia/fellowship/cheer must return 401');

        // Verify allowlist catalog & zero PII on GET
        const cheersList = await sandbox.request('/api/koinonia/fellowship/cheers', { cookie: alice.cookie });
        assert.equal(cheersList.status, 200);
        assert.equal(cheersList.json.ok, true);
        assert.deepEqual(cheersList.json.reactions, FELLOWSHIP_REACTIONS);
        assert.deepEqual(cheersList.json.presets, FELLOWSHIP_PRESETS);
        assert.equal(cheersList.json.dailyLimit, FELLOWSHIP_CHEER_DAILY_LIMIT);
        assert.equal(
            cheersList.json.teammates.some((tm) => Number(tm.youth_id) === alice.youthId),
            false,
            'Teammates list must exclude self'
        );
        assertZeroPii(cheersList.json, allPii, 'GET /api/koinonia/fellowship/cheers');

        // HARD YOUTH-SAFETY ENFORCEMENT: Reject ANY free-text / custom field with 400
        const freeTextProbes = [
            { to_youth_id: bob.youthId, reaction_code: 'clap', preset_key: 'hi', message: 'DM me privately' },
            { to_youth_id: bob.youthId, reaction_code: 'pray', preset_key: 'praying', text: 'Custom chat text' },
            { to_youth_id: bob.youthId, reaction_code: 'fire', preset_key: 'lets_go', body: 'Meet after class' },
            { to_youth_id: bob.youthId, reaction_code: 'heart', preset_key: 'god_bless', note: 'My phone is 0917...' },
            { to_youth_id: bob.youthId, reaction_code: 'growth', preset_key: 'see_you_gig', customText: 'Anything' }
        ];
        for (const badBody of freeTextProbes) {
            const res = await sandbox.request('/api/koinonia/fellowship/cheer', {
                method: 'POST',
                cookie: alice.cookie,
                body: badBody
            });
            assert.equal(res.status, 400, `Free-text payload (${Object.keys(badBody).join(',')}) MUST be rejected with 400`);
            assert.equal(res.json.code, 'FREE_TEXT_FORBIDDEN');
        }

        // Reject unknown / prototype reactionCode and presetKey with 400
        for (const badReaction of ['unknown_emoji', 'constructor', 'toString', '😂', '']) {
            const res = await sandbox.request('/api/koinonia/fellowship/cheer', {
                method: 'POST',
                cookie: alice.cookie,
                body: { to_youth_id: bob.youthId, reaction_code: badReaction, preset_key: 'hi' }
            });
            assert.equal(res.status, 400, `Unknown reaction_code "${badReaction}" must return 400`);
        }
        for (const badPreset of ['custom_phrase', '__proto__', 'constructor', 'Hello there!', '']) {
            const res = await sandbox.request('/api/koinonia/fellowship/cheer', {
                method: 'POST',
                cookie: alice.cookie,
                body: { to_youth_id: bob.youthId, reaction_code: 'clap', preset_key: badPreset }
            });
            assert.equal(res.status, 400, `Unknown preset_key "${badPreset}" must return 400`);
        }

        // Block self-cheer -> 400
        const selfCheer = await sandbox.request('/api/koinonia/fellowship/cheer', {
            method: 'POST',
            cookie: alice.cookie,
            body: { to_youth_id: alice.youthId, reaction_code: 'clap', preset_key: 'hi' }
        });
        assert.equal(selfCheer.status, 400, 'Self-cheer must be rejected with 400');
        assert.equal(selfCheer.json.code, 'SELF_CHEER_FORBIDDEN');

        // Non-existent teammate -> 404
        const ghostCheer = await sandbox.request('/api/koinonia/fellowship/cheer', {
            method: 'POST',
            cookie: alice.cookie,
            body: { to_youth_id: 999999, reaction_code: 'clap', preset_key: 'hi' }
        });
        assert.equal(ghostCheer.status, 404);

        // Snapshot Bob Living Water, Community Tree Water & Life Points before valid cheer
        const bobProfileBefore = await get(sandbox.db, `SELECT living_water FROM ember_haven_profiles WHERE youth_id = ?`, [bob.youthId]);
        const sancBefore = await get(sandbox.db, `SELECT community_water_total FROM ember_haven_sanctuary WHERE id = 1`);
        const aliceLpBefore = await get(sandbox.db, `SELECT COALESCE(points, 0) AS pts FROM gamification_points WHERE youth_id = ?`, [alice.youthId]);
        const bobLpBefore = await get(sandbox.db, `SELECT COALESCE(points, 0) AS pts FROM gamification_points WHERE youth_id = ?`, [bob.youthId]);

        const cheerIdempKey = 'v168-cheer-alice-to-bob-001';
        const validCheer = await sandbox.request('/api/koinonia/fellowship/cheer', {
            method: 'POST',
            cookie: alice.cookie,
            headers: { 'X-Idempotency-Key': cheerIdempKey },
            body: { to_youth_id: bob.youthId, reaction_code: 'pray', preset_key: 'praying' }
        });
        assert.equal(validCheer.status, 201);
        assert.equal(validCheer.json.ok, true);
        assert.equal(validCheer.json.cheer.reaction_code, 'pray');
        assert.equal(validCheer.json.cheer.reaction_emoji, '🙏');
        assert.equal(validCheer.json.cheer.preset_key, 'praying');
        assert.equal(validCheer.json.cheer.preset_label, 'Praying for you!');
        assert.equal(validCheer.json.rewards.recipientWater, FELLOWSHIP_CHEER_RECIPIENT_WATER);
        assert.equal(validCheer.json.rewards.communityWater, FELLOWSHIP_CHEER_COMMUNITY_WATER);
        assert.equal(validCheer.json.rewards.lifePoints, 0, 'Fellowship cheers must NEVER inflate Life Points');
        assert.equal(validCheer.json.sentTodayCount, 1);
        assertZeroPii(validCheer.json, allPii, 'POST /api/koinonia/fellowship/cheer');

        // Idempotent replay with same X-Idempotency-Key must NOT double-credit or insert duplicate row
        const replayCheer = await sandbox.request('/api/koinonia/fellowship/cheer', {
            method: 'POST',
            cookie: alice.cookie,
            headers: { 'X-Idempotency-Key': cheerIdempKey },
            body: { to_youth_id: bob.youthId, reaction_code: 'pray', preset_key: 'praying' }
        });
        assert.equal(replayCheer.status, 201);
        assert.equal(replayCheer.json.cheer.id, validCheer.json.cheer.id);

        const bobProfileAfter = await get(sandbox.db, `SELECT living_water FROM ember_haven_profiles WHERE youth_id = ?`, [bob.youthId]);
        const sancAfter = await get(sandbox.db, `SELECT community_water_total FROM ember_haven_sanctuary WHERE id = 1`);
        const aliceLpAfter = await get(sandbox.db, `SELECT COALESCE(points, 0) AS pts FROM gamification_points WHERE youth_id = ?`, [alice.youthId]);
        const bobLpAfter = await get(sandbox.db, `SELECT COALESCE(points, 0) AS pts FROM gamification_points WHERE youth_id = ?`, [bob.youthId]);

        assert.equal(
            Number(bobProfileAfter.living_water) - Number(bobProfileBefore.living_water),
            FELLOWSHIP_CHEER_RECIPIENT_WATER,
            'Recipient must receive exactly +5 Living Water (no double credit on idempotent replay)'
        );
        assert.equal(
            Number(sancAfter.community_water_total) - Number(sancBefore.community_water_total),
            FELLOWSHIP_CHEER_COMMUNITY_WATER,
            'Community Tree must receive exactly +5 water'
        );
        assert.equal(Number(aliceLpAfter && aliceLpAfter.pts || 0), Number(aliceLpBefore && aliceLpBefore.pts || 0));
        assert.equal(Number(bobLpAfter && bobLpAfter.pts || 0), Number(bobLpBefore && bobLpBefore.pts || 0));

        // Bob sees received cheer in GET /api/koinonia/fellowship/cheers with ZERO PII
        const bobInbox = await sandbox.request('/api/koinonia/fellowship/cheers', { cookie: bob.cookie });
        assert.equal(bobInbox.status, 200);
        assert.equal(bobInbox.json.receivedToday.length, 1);
        assert.equal(bobInbox.json.receivedToday[0].reaction_emoji, '🙏');
        assert.equal(bobInbox.json.receivedToday[0].preset_label, 'Praying for you!');
        assert.equal(bobInbox.json.receivedToday[0].from_first_name, 'Alice');
        assertZeroPii(bobInbox.json, allPii, 'Bob GET /api/koinonia/fellowship/cheers');

        // Send 9 more valid cheers to reach the 10/day cap (testing camelCase aliases too)
        const reactions = Object.keys(FELLOWSHIP_REACTIONS);
        const presets = Object.keys(FELLOWSHIP_PRESETS);
        for (let i = 2; i <= FELLOWSHIP_CHEER_DAILY_LIMIT; i += 1) {
            const targetId = i % 2 === 0 ? clara.youthId : bob.youthId;
            const res = await sandbox.request('/api/koinonia/fellowship/cheer', {
                method: 'POST',
                cookie: alice.cookie,
                body: {
                    toYouthId: targetId,
                    reactionCode: reactions[i % reactions.length],
                    presetKey: presets[i % presets.length]
                }
            });
            assert.equal(res.status, 201, `Cheer #${i} within daily cap must succeed`);
            assert.equal(res.json.sentTodayCount, i);
        }

        // 11th cheer on the same Asia/Manila day must be rejected by daily limit of 10
        const overCap = await sandbox.request('/api/koinonia/fellowship/cheer', {
            method: 'POST',
            cookie: alice.cookie,
            body: { to_youth_id: bob.youthId, reaction_code: 'fire', preset_key: 'lets_go' }
        });
        assert.ok(overCap.status === 429 || overCap.status === 400, '11th cheer on same day must be rejected');
        assert.equal(overCap.json.code, 'DAILY_CHEER_CAP_REACHED');
    });

    await t.test('3. Postcard Composer Asset, No preserveDrawingBuffer: true, Offline Allowlists & Security Hygiene', async () => {
        // Static serving of new ES module
        const postcardAsset = await sandbox.request('/js/koinonia-postcard.js');
        assert.equal(postcardAsset.status, 200, '/js/koinonia-postcard.js must serve HTTP 200');
        assert.ok(postcardAsset.text.includes('export async function composeKoinoniaPostcard'));
        assert.ok(postcardAsset.text.includes('sanitizePostcardFirstName'));
        assert.ok(postcardAsset.text.includes('width: 1080'));
        assert.ok(postcardAsset.text.includes('height: 1920'));
        assert.ok(postcardAsset.text.includes('height: 1080'));
        assert.ok(postcardAsset.text.includes('fogmin.site'));
        assert.equal(/holiness\s+score/i.test(postcardAsset.text), false, 'Postcard must never mention holiness score');
        assert.equal(/preserveDrawingBuffer/i.test(postcardAsset.text), false, 'Postcard module must never use preserveDrawingBuffer');
        assert.equal(/https?:\/\/(?:cdn|unpkg|jsdelivr|cdnjs|fonts\.googleapis)/i.test(postcardAsset.text), false, 'Zero external CDN URLs');

        // Offline Cache Allowlist & Outbox Allowlist verification
        const cacheMod = require(path.join(repositoryRoot, 'public', 'js', 'fog-offline-cache.js'));
        assert.equal(cacheMod.canCache('/api/koinonia/preferences', 'GET', alice.youthId), true);
        assert.equal(cacheMod.canCache('/api/koinonia/fellowship/cheers', 'GET', alice.youthId), true);
        assert.equal(cacheMod.canCache('/api/koinonia/preferences', 'PUT', alice.youthId), false);
        assert.equal(cacheMod.canCache('/api/koinonia/fellowship/cheer', 'POST', alice.youthId), false);

        const outboxMod = require(path.join(repositoryRoot, 'public', 'js', 'fog-offline-outbox.js'));
        assert.equal(outboxMod.canQueue('/api/koinonia/preferences', 'PUT', { body: { incognito_mode: 1 }, ownerId: alice.youthId }), true);
        assert.equal(outboxMod.canQueue('/api/koinonia/fellowship/cheer', 'POST', { body: { to_youth_id: 2, reaction_code: 'clap', preset_key: 'hi' }, ownerId: alice.youthId }), true);
        assert.equal(outboxMod.canQueue('/api/youth', 'POST', { body: { name: 'PII' }, ownerId: alice.youthId }), false);

        const [engineJs, engineCss] = await Promise.all([
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8')
        ]);

        // Performance & WebGL hygiene: NO preserveDrawingBuffer: true; on-demand captureSnapshot()
        assert.equal(/preserveDrawingBuffer\s*:\s*true/i.test(engineJs), false, 'ember-haven-3d.js MUST NOT enable preserveDrawingBuffer: true');
        assert.equal(/preserveDrawingBuffer/i.test(engineJs), false, 'ember-haven-3d.js must not reference preserveDrawingBuffer');
        assert.ok(engineJs.includes('captureSnapshot()'));
        assert.ok(engineJs.includes('this.renderer.render(this.scene, this.camera);'));
        assert.ok(engineJs.includes('id="ehShareModal"'));
        assert.ok(engineJs.includes('id="ehFellowshipModal"'));
        assert.ok(engineJs.includes('data-eh-pref-toggle="incognito_mode"'));
        assert.ok(engineJs.includes('data-eh-pref-toggle="share_first_name_only"'));
        assert.ok(engineJs.includes('data-eh-postcard-format="story"'));
        assert.ok(engineJs.includes('data-eh-postcard-format="square"'));
        assert.ok(engineJs.includes('data-eh-send-cheer="1"'));
        assert.ok(engineJs.includes('window.Koinonia3D ='));
        assert.ok(engineJs.includes('window.EmberHaven3D ='));
        assert.ok(engineJs.includes('function escapeHtml('));
        assert.equal(/\bon(?:click|change|input|submit|keydown|pointerdown|error)\s*=/i.test(engineJs), false, 'ZERO inline dynamic handlers in ember-haven-3d.js');
        assert.equal(/\bon(?:click|change|input|submit|keydown|pointerdown|error)\s*=/i.test(postcardAsset.text), false, 'ZERO inline dynamic handlers in koinonia-postcard.js');

        for (const token of ['#FAF8F5', '#FFFFFF', '#EAE3DA', '#EA580C', '#FFF7ED']) {
            assert.ok(engineCss.includes(token), `ember-haven-3d.css must keep warm minimalist token ${token}`);
            assert.ok(postcardAsset.text.includes(token), `koinonia-postcard.js must keep warm minimalist token ${token}`);
        }
    });

    await t.test('4. In-App /faq/ v168 Sync, Wave 1 Contact Support Security & fog-portal-v168 Precache Parity', async () => {
        assert.equal(FAQ_ASSET_VERSION, '168', 'FAQ_ASSET_VERSION must be 168');

        const faqRes = await sandbox.request('/faq/');
        assert.equal(faqRes.status, 200, 'GET /faq/ must return HTTP 200');
        assert.ok(faqRes.text.includes('v168 / Current Portal Features'), '/faq/ must display v168 release pill');
        assert.ok(faqRes.text.includes('/css/fog-faq.css?v=168'));
        assert.ok(faqRes.text.includes('/js/fog-faq.js?v=168'));

        // All 3 phases of Koinonia 3D + core Portal features present in /faq/
        for (const phrase of [
            'Koinonia 3D',
            'Open-Map 3D Archipelago',
            'Real-Life Community Mirror',
            'Shareable 3D Island Postcards',
            'Story (9:16)',
            'Square (1:1)',
            'Incognito Mode',
            'Youth-Safe Structured Preset Fellowship',
            'zero free-text',
            'Fire Circle Hearth',
            'Commemorative Memory Ember Stones',
            'External Activity Log',
            'Starry Rest Mode',
            'Alpha Youth 10-Session 3D Companion',
            '2–4P Co-Op',
            'FlameKeep',
            'Sites Registry',
            'Offline Mode'
        ]) {
            assert.ok(
                faqRes.text.toLowerCase().includes(phrase.toLowerCase()),
                `/faq/ must document "${phrase}"`
            );
        }

        // Byte-for-byte parity between generated public/faq/index.html and renderFaqPageHtml({ authenticated: false })
        const [staticFaqHtml, faqShim, indexHtml, swSource, engineJs] = await Promise.all([
            fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8')
        ]);

        assert.equal(
            staticFaqHtml,
            renderFaqPageHtml({ authenticated: false }),
            'public/faq/index.html must match renderFaqPageHtml({ authenticated: false }) byte-for-byte'
        );
        assert.ok(faqShim.includes('/js/fog-faq.js?v=168'), 'public/faq/faq.js must reference /js/fog-faq.js?v=168');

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
                message: 'Unauthenticated v168 contact support probe message.'
            }
        });
        assert.equal(unauthSupport.status, 401, 'Wave 1 Contact Support must strictly reject unauthenticated POST /api/help/contact-support with 401');

        // fog-portal-v168 cache-busting & 100% index.html -> sw.js precache parity
        assert.ok(swSource.includes("const CACHE_NAME = 'fog-portal-v168';"));
        assert.ok(swSource.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v168';"));
        assert.ok(swSource.includes("'/js/koinonia-postcard.js?v=168'"));
        assert.ok(swSource.includes("'/js/koinonia-world-map.js?v=168'"));
        assert.ok(swSource.includes("'/js/ember-haven-chapters.js?v=168'"));
        assert.ok(swSource.includes("'/js/ember-haven-3d.js?v=168'"));
        assert.ok(swSource.includes("'/css/ember-haven-3d.css?v=168'"));
        assert.ok(swSource.includes("'/js/fog-offline-cache.js?v=168'"));
        assert.ok(swSource.includes("'/js/fog-offline-outbox.js?v=168'"));
        assert.ok(swSource.includes("'/css/fog-faq.css?v=168'"));
        assert.ok(swSource.includes("'/js/fog-faq.js?v=168'"));

        assert.ok(indexHtml.includes('fog_sw_reloaded_v168'));
        assert.ok(indexHtml.includes('/css/ember-haven-3d.css?v=168'));
        assert.ok(indexHtml.includes('/js/fog-offline-cache.js?v=168'));
        assert.ok(indexHtml.includes('/js/fog-offline-outbox.js?v=168'));
        assert.ok(indexHtml.includes('<script type="module" src="/js/ember-haven-3d.js?v=168"></script>'));
        assert.ok(engineJs.includes("from './ember-haven-chapters.js?v=168'"));
        assert.ok(engineJs.includes("from './koinonia-world-map.js?v=168'"));
        assert.ok(engineJs.includes("from './koinonia-postcard.js?v=168'"));

        const indexAssets = extractIndexLocalAssets(indexHtml);
        const missingFromSw = indexAssets.filter((url) => !swSource.includes(`'${url}'`));
        assert.deepEqual(missingFromSw, [], `100% index.html -> sw.js precache parity (missing: ${missingFromSw.join(', ')})`);
    });
});
