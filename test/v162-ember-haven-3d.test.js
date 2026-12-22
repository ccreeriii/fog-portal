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
    TREE_STAGE_THRESHOLDS,
    computeTreeStage,
    computeLanternLevel,
    computeRescueRewards,
    getManilaDateKey,
    getYesterdayDateKey,
    getDailySeed
} = require('../lib/ember-haven-schema');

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

function all(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => (error ? reject(error) : resolve(rows || [])));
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

async function createSharedIsolatedApp() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v162-ember-haven-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'vendor', 'three'), { recursive: true });

        const staticCopies = [
            ['public', 'index.html'],
            ['public', 'sw.js'],
            ['public', 'css', 'ember-haven-3d.css'],
            ['public', 'js', 'ember-haven-3d.js'],
            ['public', 'js', 'fog-offline-cache.js'],
            ['public', 'js', 'fog-offline-outbox.js'],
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
        async function createMemberSession({ name, username }) {
            seq += 1;
            const qrCode = `FOG-SECRET-PASS-${username.toUpperCase()}-${seq}`;
            const email = `${username}@secret-pii-never-expose.test`;
            const mobile = `09170000${String(100 + seq)}`;
            const birthday = '2003-04-19';
            const parentsName = `Secret Guardian ${seq}`;
            const socialMedia = `@private_handle_${seq}`;

            const yRes = await run(
                application.db,
                `INSERT INTO youth (name, age, email, mobile, social_media, birthday, parents_name, qr_code, password, profile_picture, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    name,
                    22,
                    email,
                    mobile,
                    socialMedia,
                    birthday,
                    parentsName,
                    qrCode,
                    'super-secret-password-hash',
                    'data:image/png;base64,iVBORw0KGgo=',
                    '2026-06-01 09:00:00'
                ]
            );
            const youthId = yRes.lastID;

            const uRes = await run(
                application.db,
                `INSERT INTO users (username, password, permissions, youth_id, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                [username, 'hashed-user-pass', JSON.stringify([]), youthId, '2026-06-01 09:00:00']
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `sess-v162-${username}-${Date.now()}-${seq}`;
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
                piiTokens: [email, mobile, birthday, parentsName, socialMedia, qrCode, 'super-secret-password-hash']
            };
        }

        return {
            app: application.app,
            db: application.db,
            request: (pathname, opts) => dispatchExpressRequest(application.app, pathname, opts),
            createMemberSession,
            async cleanup() {
                if (application && application.db) {
                    await closeDatabase(application.db).catch(() => {});
                }
                if (previousNodePath === undefined) delete process.env.NODE_PATH;
                else process.env.NODE_PATH = previousNodePath;
                Module._initPaths();
                await fsp.rm(temporaryRoot, { recursive: true, force: true }).catch(() => {});
            }
        };
    } catch (error) {
        if (application && application.db) {
            await closeDatabase(application.db).catch(() => {});
        }
        if (previousNodePath === undefined) delete process.env.NODE_PATH;
        else process.env.NODE_PATH = previousNodePath;
        Module._initPaths();
        await fsp.rm(temporaryRoot, { recursive: true, force: true }).catch(() => {});
        throw error;
    }
}

test('v162 — Ember Haven 3D Sanctuary, Rescue Campaign, Blessings & Precache Parity', async (t) => {
    const sandbox = await createSharedIsolatedApp();
    t.after(async () => {
        await sandbox.cleanup();
    });

    const alice = await sandbox.createMemberSession({ name: 'Alice Santos', username: 'alice_eh' });
    const bob = await sandbox.createMemberSession({ name: 'Bob Reyes', username: 'bob_eh' });
    const cara = await sandbox.createMemberSession({ name: 'Cara Cruz', username: 'cara_eh' });
    const dan = await sandbox.createMemberSession({ name: 'Dan Lim', username: 'dan_eh' });
    const eva = await sandbox.createMemberSession({ name: 'Eva Tan', username: 'eva_eh' });

    const todayKey = getManilaDateKey();
    const expectedSeed = getDailySeed(todayKey);

    await t.test('1. Schema, Auth (401) & Zero-PII State API', async () => {
        // Unauthenticated requests must be rejected with 401
        const unauthState = await sandbox.request('/api/ember-haven/state');
        assert.equal(unauthState.status, 401, 'Unauthenticated GET /api/ember-haven/state must return 401');

        const unauthWater = await sandbox.request('/api/ember-haven/water', { method: 'POST', body: {} });
        assert.equal(unauthWater.status, 401, 'Unauthenticated POST /api/ember-haven/water must return 401');

        const unauthRescue = await sandbox.request('/api/ember-haven/rescue/complete', {
            method: 'POST',
            body: { rescued_count: 3, beacons_lit: 1, duration_sec: 40, map_seed: expectedSeed }
        });
        assert.equal(unauthRescue.status, 401, 'Unauthenticated POST /api/ember-haven/rescue/complete must return 401');

        const unauthBless = await sandbox.request('/api/ember-haven/bless', {
            method: 'POST',
            body: { to_youth_id: bob.youthId }
        });
        assert.equal(unauthBless.status, 401, 'Unauthenticated POST /api/ember-haven/bless must return 401');

        // Authenticated state initializes profile + singleton community sanctuary
        const stateRes = await sandbox.request('/api/ember-haven/state', { cookie: alice.cookie });
        assert.equal(stateRes.status, 200);
        assert.equal(stateRes.json.ok, true);
        assert.equal(stateRes.json.dateKey, todayKey);
        assert.equal(stateRes.json.dailySeed, expectedSeed);
        assert.equal(stateRes.json.wateredToday, false);
        assert.equal(stateRes.json.rescuedToday, false);
        assert.equal(stateRes.json.profile.youth_id, alice.youthId);
        assert.equal(stateRes.json.profile.first_name, 'Alice');
        assert.equal(stateRes.json.profile.lantern_level, 1);
        assert.equal(stateRes.json.sanctuary.tree_stage, 1);
        assert.equal(stateRes.json.sanctuary.nextStageWater, TREE_STAGE_THRESHOLDS[1]);
        assert.ok(Array.isArray(stateRes.json.leaderboard));
        assert.ok(Array.isArray(stateRes.json.teammates) && stateRes.json.teammates.length >= 4);
        assert.equal(
            stateRes.json.teammates.some((tm) => tm.youth_id === alice.youthId),
            false,
            'Teammates list must exclude self'
        );

        // ZERO PII contract: no sensitive keys and no sensitive string values anywhere
        const allKeys = collectObjectKeys(stateRes.json);
        const forbiddenKeys = ['email', 'mobile', 'phone', 'birthday', 'address', 'parents_name', 'social_media', 'password', 'qr_code', 'pass_token', 'profile_picture'];
        for (const badKey of forbiddenKeys) {
            assert.equal(allKeys.has(badKey), false, `State payload must never expose PII key "${badKey}"`);
        }
        for (const member of [alice, bob, cara, dan, eva]) {
            for (const token of member.piiTokens) {
                assert.equal(stateRes.text.includes(token), false, `State payload must never leak PII value "${token}"`);
            }
        }
    });

    await t.test('2. Daily Watering Streak, Idempotency & Once-Per-Day Life Points Cap', async () => {
        const idemKey = `eh-water-${Date.now()}-abcdef123456`;

        // First daily watering awards +25 water, +25 community water, +15 Life Points
        const w1 = await sandbox.request('/api/ember-haven/water', {
            method: 'POST',
            cookie: alice.cookie,
            headers: { 'X-Idempotency-Key': idemKey },
            body: { youth_id: bob.youthId, amount: 9999 } // spoofed fields must be ignored
        });
        assert.equal(w1.status, 200);
        assert.equal(w1.json.ok, true);
        assert.equal(w1.json.alreadyWateredToday, false);
        assert.equal(w1.json.waterAwarded, 25);
        assert.equal(w1.json.communityWaterAdded, 25);
        assert.equal(w1.json.lifePointsAwarded, 15);
        assert.equal(w1.json.streakDays, 1);
        assert.equal(w1.json.profile.youth_id, alice.youthId, 'Must use server-derived identity, never client youth_id');
        assert.equal(w1.json.profile.living_water, 25);
        assert.equal(w1.json.sanctuary.community_water_total, 25);

        // Verify exact Life Points persisted in point_transactions & gamification_points
        const gpAfter1 = await get(sandbox.db, `SELECT points, growth_xp FROM gamification_points WHERE youth_id = ?`, [alice.youthId]);
        assert.equal(gpAfter1.points, 15);
        assert.equal(gpAfter1.growth_xp, 15);

        // Idempotent replay with same X-Idempotency-Key returns cached response cleanly without duplicate writes
        const wReplay = await sandbox.request('/api/ember-haven/water', {
            method: 'POST',
            cookie: alice.cookie,
            headers: { 'X-Idempotency-Key': idemKey },
            body: { youth_id: bob.youthId, amount: 9999 }
        });
        assert.equal(wReplay.status, 200);
        assert.equal(wReplay.headers['x-idempotency-replayed'], '1');
        assert.equal(wReplay.json.waterAwarded, 25);

        // Second distinct call same Asia/Manila day returns alreadyWateredToday: true with ZERO duplicate LP
        const w2 = await sandbox.request('/api/ember-haven/water', {
            method: 'POST',
            cookie: alice.cookie,
            body: {}
        });
        assert.equal(w2.status, 200);
        assert.equal(w2.json.ok, true);
        assert.equal(w2.json.alreadyWateredToday, true);
        assert.equal(w2.json.waterAwarded, 0);
        assert.equal(w2.json.lifePointsAwarded, 0);

        const gpAfter2 = await get(sandbox.db, `SELECT points FROM gamification_points WHERE youth_id = ?`, [alice.youthId]);
        assert.equal(gpAfter2.points, 15, 'Second same-day watering must award ZERO duplicate Life Points');

        // Verify Asia/Manila streak continuity for Bob (seed yesterday's watering)
        const yesterdayKey = getYesterdayDateKey(todayKey);
        await run(
            sandbox.db,
            `INSERT INTO ember_haven_profiles (youth_id, living_water, ember_sparks, streak_days, best_streak, last_watered_date, lantern_level)
             VALUES (?, 50, 0, 4, 4, ?, 1)`,
            [bob.youthId, yesterdayKey]
        );
        // Also raise community water to 80 so Bob's +25 pushes tree_stage from 1 -> 2 (>= 100)
        await run(sandbox.db, `UPDATE ember_haven_sanctuary SET community_water_total = 80, tree_stage = 1 WHERE id = 1`);

        const bobWater = await sandbox.request('/api/ember-haven/water', {
            method: 'POST',
            cookie: bob.cookie,
            body: {}
        });
        assert.equal(bobWater.status, 200);
        assert.equal(bobWater.json.streakDays, 5, 'Consecutive Asia/Manila day must increment streak 4 -> 5');
        assert.equal(bobWater.json.sanctuary.community_water_total, 105);
        assert.equal(bobWater.json.sanctuary.tree_stage, 2, 'Crossing 100 community water must advance tree to Stage 2');
        assert.equal(bobWater.json.stageUp, true);

        // Verify computeTreeStage thresholds directly
        assert.equal(computeTreeStage(0).stage, 1);
        assert.equal(computeTreeStage(99).stage, 1);
        assert.equal(computeTreeStage(100).stage, 2);
        assert.equal(computeTreeStage(300).stage, 3);
        assert.equal(computeTreeStage(600).stage, 4);
        assert.equal(computeTreeStage(1000).stage, 5);
        assert.equal(computeTreeStage(1600).stage, 6);
        assert.equal(computeTreeStage(2500).stage, 7);
        assert.equal(computeTreeStage(2500).nextStageWater, null);
    });

    await t.test('3. Daily Rescue Campaign Anti-Cheat, Server-Authoritative Rewards & Lantern Upgrade', async () => {
        // Invalid / out-of-bounds payloads must return 400
        const invalidPayloads = [
            { rescued_count: 13, beacons_lit: 2, duration_sec: 45, map_seed: expectedSeed },
            { rescued_count: -1, beacons_lit: 2, duration_sec: 45, map_seed: expectedSeed },
            { rescued_count: 3, beacons_lit: 7, duration_sec: 45, map_seed: expectedSeed },
            { rescued_count: 3, beacons_lit: 2, duration_sec: 4, map_seed: expectedSeed },
            { rescued_count: 3, beacons_lit: 2, duration_sec: 301, map_seed: expectedSeed },
            { rescued_count: 3, beacons_lit: 2, duration_sec: 45, map_seed: '' },
            { rescued_count: 3, beacons_lit: 2, duration_sec: 45, map_seed: 'bad seed with spaces!' }
        ];
        for (const badBody of invalidPayloads) {
            const badRes = await sandbox.request('/api/ember-haven/rescue/complete', {
                method: 'POST',
                cookie: alice.cookie,
                body: badBody
            });
            assert.equal(badRes.status, 400, `Out-of-bounds payload must return 400: ${JSON.stringify(badBody)}`);
        }

        // Valid full rescue run with spoofed client score/XP/youth_id — server MUST compute authoritative rewards
        const run1 = await sandbox.request('/api/ember-haven/rescue/complete', {
            method: 'POST',
            cookie: alice.cookie,
            body: {
                youth_id: bob.youthId,
                score: 999999,
                sparks_earned: 9999,
                life_points_awarded: 500,
                rescued_count: 7,
                beacons_lit: 3,
                duration_sec: 65,
                map_seed: expectedSeed
            }
        });
        assert.equal(run1.status, 200);
        assert.equal(run1.json.ok, true);
        const expectedRewards = computeRescueRewards({ rescuedCount: 7, beaconsLit: 3, durationSec: 65 });
        assert.equal(run1.json.score, expectedRewards.score, 'Score must be server-authoritative');
        assert.equal(run1.json.sparksEarned, expectedRewards.sparksEarned);
        assert.equal(run1.json.waterEarned, expectedRewards.waterEarned);
        assert.equal(run1.json.lifePointsAwarded, 25, 'Full rescue awards max +25 daily Life Points');
        assert.equal(run1.json.profile.youth_id, alice.youthId);
        assert.equal(run1.json.profile.total_rescued, 7);
        assert.equal(run1.json.profile.lantern_level, computeLanternLevel(expectedRewards.sparksEarned));
        assert.ok(run1.json.profile.lantern_level >= 2, 'Full rescue sparks must upgrade lantern_level to >= 2');
        assert.equal(run1.json.lanternUpgraded, true);
        assert.equal(run1.json.sanctuary.total_rescued, 7);

        // Second rescue run same day: still saves score/sparks/water, but awards ZERO duplicate daily Life Points
        const run2 = await sandbox.request('/api/ember-haven/rescue/complete', {
            method: 'POST',
            cookie: alice.cookie,
            body: {
                rescued_count: 5,
                beacons_lit: 2,
                duration_sec: 70,
                map_seed: expectedSeed
            }
        });
        assert.equal(run2.status, 200);
        assert.equal(run2.json.lifePointsAwarded, 0, 'Daily rescue Life Points must be awarded strictly ONCE per day');
        assert.equal(run2.json.dailyLpAlreadyClaimed, true);
        assert.equal(run2.json.profile.total_rescued, 12);

        const gpAlice = await get(sandbox.db, `SELECT points, arcade_xp, growth_xp FROM gamification_points WHERE youth_id = ?`, [alice.youthId]);
        assert.equal(gpAlice.growth_xp, 15, 'Alice watering LP');
        assert.equal(gpAlice.arcade_xp, 25, 'Alice daily rescue LP capped once/day');
        assert.equal(gpAlice.points, 40);

        const runsDb = await all(sandbox.db, `SELECT * FROM ember_haven_daily_runs WHERE youth_id = ?`, [alice.youthId]);
        assert.equal(runsDb.length, 2);
    });

    await t.test('4. Async Teammate Blessings Guardrails (No Self, No Duplicate Same-Day, Daily Cap 3)', async () => {
        // Self-blessing blocked with 400
        const selfRes = await sandbox.request('/api/ember-haven/bless', {
            method: 'POST',
            cookie: alice.cookie,
            body: { to_youth_id: alice.youthId }
        });
        assert.equal(selfRes.status, 400, 'Self-blessing must be rejected with 400');

        // Nonexistent target returns 404
        const missingRes = await sandbox.request('/api/ember-haven/bless', {
            method: 'POST',
            cookie: alice.cookie,
            body: { to_youth_id: 999999 }
        });
        assert.equal(missingRes.status, 404, 'Unknown teammate must return 404');

        const bobBefore = await get(sandbox.db, `SELECT living_water FROM ember_haven_profiles WHERE youth_id = ?`, [bob.youthId]);
        const aliceBefore = await get(sandbox.db, `SELECT ember_sparks FROM ember_haven_profiles WHERE youth_id = ?`, [alice.youthId]);
        const sancBefore = await get(sandbox.db, `SELECT community_water_total FROM ember_haven_sanctuary WHERE id = 1`);

        // 1st valid blessing: Alice -> Bob
        const b1 = await sandbox.request('/api/ember-haven/bless', {
            method: 'POST',
            cookie: alice.cookie,
            body: { to_youth_id: bob.youthId, kind: 'spark' }
        });
        assert.equal(b1.status, 200);
        assert.equal(b1.json.ok, true);
        assert.equal(b1.json.recipientWaterAdded, 10);
        assert.equal(b1.json.senderSparksAdded, 5);
        assert.equal(b1.json.communityWaterAdded, 10);
        assert.equal(b1.json.sentCountToday, 1);
        assert.equal(b1.json.remainingToday, 2);

        const bobAfter = await get(sandbox.db, `SELECT living_water FROM ember_haven_profiles WHERE youth_id = ?`, [bob.youthId]);
        const aliceAfter = await get(sandbox.db, `SELECT ember_sparks FROM ember_haven_profiles WHERE youth_id = ?`, [alice.youthId]);
        const sancAfter = await get(sandbox.db, `SELECT community_water_total FROM ember_haven_sanctuary WHERE id = 1`);
        assert.equal(bobAfter.living_water, bobBefore.living_water + 10);
        assert.equal(aliceAfter.ember_sparks, aliceBefore.ember_sparks + 5);
        assert.equal(sancAfter.community_water_total, sancBefore.community_water_total + 10);

        // Duplicate same-day blessing to Bob -> 409
        const dupRes = await sandbox.request('/api/ember-haven/bless', {
            method: 'POST',
            cookie: alice.cookie,
            body: { to_youth_id: bob.youthId }
        });
        assert.equal(dupRes.status, 409, 'Double-blessing same teammate on same day must return 409');

        // 2nd & 3rd blessings to Cara & Dan succeed
        const b2 = await sandbox.request('/api/ember-haven/bless', {
            method: 'POST',
            cookie: alice.cookie,
            body: { to_youth_id: cara.youthId }
        });
        assert.equal(b2.status, 200);
        assert.equal(b2.json.sentCountToday, 2);

        const b3 = await sandbox.request('/api/ember-haven/bless', {
            method: 'POST',
            cookie: alice.cookie,
            body: { to_youth_id: dan.youthId }
        });
        assert.equal(b3.status, 200);
        assert.equal(b3.json.sentCountToday, 3);
        assert.equal(b3.json.remainingToday, 0);

        // 4th blessing same day (to Eva) must be blocked by daily cap of 3
        const b4 = await sandbox.request('/api/ember-haven/bless', {
            method: 'POST',
            cookie: alice.cookie,
            body: { to_youth_id: eva.youthId }
        });
        assert.equal(b4.status, 400, '4th blessing on same day must be blocked by daily cap of 3');
        assert.equal(b4.json.code, 'DAILY_BLESSING_CAP_REACHED');

        // Verify Bob sees Alice's received blessing in /state with zero PII
        const bobState = await sandbox.request('/api/ember-haven/state', { cookie: bob.cookie });
        assert.equal(bobState.status, 200);
        assert.equal(bobState.json.blessings.receivedToday.length, 1);
        assert.equal(bobState.json.blessings.receivedToday[0].from_youth_id, alice.youthId);
        assert.equal(bobState.json.blessings.receivedToday[0].from_first_name, 'Alice');
    });

    await t.test('5. 3D Assets HTTP 200, v162 Precache Parity, WebGL Hygiene, Offline Allowlists & XSS/Delegation Contract', async () => {
        // Serve local Three.js & Ember Haven assets via Express with HTTP 200
        for (const assetPath of [
            '/vendor/three/three.module.min.js',
            '/vendor/three/three.core.min.js',
            '/js/ember-haven-3d.js',
            '/css/ember-haven-3d.css'
        ]) {
            const res = await sandbox.request(assetPath);
            assert.equal(res.status, 200, `${assetPath} must serve HTTP 200`);
            assert.ok(res.byteLength > 1000, `${assetPath} must serve non-empty content`);
        }

        const [
            indexHtml,
            swSource,
            engineJs,
            engineCss,
            appJs
        ] = await Promise.all([
            fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8')
        ]);

        // Precache parity & v162 bumps
        assert.ok(swSource.includes("const CACHE_NAME = 'fog-portal-v168';"));
        assert.ok(swSource.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v168';"));
        assert.ok(swSource.includes("'/css/ember-haven-3d.css?v=168'"));
        assert.ok(swSource.includes("'/js/ember-haven-3d.js?v=168'"));
        assert.ok(swSource.includes("'/vendor/three/three.module.min.js'"));
        assert.ok(swSource.includes("'/vendor/three/three.core.min.js'"));
        assert.ok(swSource.includes("'/js/fog-offline-cache.js?v=168'"));
        assert.ok(swSource.includes("'/js/fog-offline-outbox.js?v=168'"));
        assert.ok(swSource.includes("'/js/app.js?v=13.42'"));
        assert.ok(swSource.includes("pathname.startsWith('/vendor/')"));

        assert.ok(indexHtml.includes('fog_sw_reloaded_v168'));
        assert.ok(indexHtml.includes('/css/ember-haven-3d.css?v=168'));
        assert.ok(indexHtml.includes('<script type="module" src="/js/ember-haven-3d.js?v=168"></script>'));
        assert.ok(indexHtml.includes('data-launch-ember-haven="1"'));
        assert.ok(indexHtml.includes('Koinonia 3D'));
        assert.ok(indexHtml.includes('KOINONIA · 3D'));

        const indexAssets = extractIndexLocalAssets(indexHtml);
        const missingFromSw = indexAssets.filter((url) => !swSource.includes(`'${url}'`));
        assert.deepEqual(missingFromSw, [], `100% index.html -> sw.js precache parity (missing: ${missingFromSw.join(', ')})`);

        // 60 FPS WebGL Hygiene & Local Import Only (ZERO external CDN URLs)
        assert.ok(engineJs.includes("import * as THREE from '/vendor/three/three.module.min.js';"));
        assert.equal(/https?:\/\/(?:cdn|unpkg|jsdelivr|cdnjs|fonts\.googleapis)/i.test(engineJs), false, 'Must never reference external CDNs');
        assert.equal(/https?:\/\/(?:cdn|unpkg|jsdelivr|cdnjs|fonts\.googleapis)/i.test(engineCss), false, 'CSS must never reference external CDNs');
        assert.ok(engineJs.includes('new THREE.WebGLRenderer'));
        assert.ok(engineJs.includes("powerPreference: 'high-performance'"));
        assert.ok(engineJs.includes('Math.min(window.devicePixelRatio || 1, 2)'));
        assert.ok(engineJs.includes('THREE.PCFShadowMap'));
        assert.equal(engineJs.includes('PCFSoftShadowMap'), false, 'Must NOT use deprecated PCFSoftShadowMap');
        assert.ok(engineJs.includes('THREE.ACESFilmicToneMapping'));
        assert.ok(engineJs.includes('THREE.InstancedMesh'));
        assert.ok(engineJs.includes('document.hidden'));
        assert.ok(engineJs.includes('this.renderer.dispose()'));
        assert.ok(engineJs.includes('geometry.dispose()'));
        assert.ok(engineJs.includes('mat.dispose()'));
        assert.ok(engineJs.includes('renderWebGLFallback'));
        assert.ok(engineJs.includes('window.EmberHaven3D ='));

        // Warm minimalist tokens, safe-area insets & touch-action: none
        for (const token of ['#FAF8F5', '#FFFFFF', '#EAE3DA', '#EA580C', '#FFF7ED', '#FDBA74', '#C2410C']) {
            assert.ok(engineCss.includes(token), `ember-haven-3d.css must include warm minimalist token ${token}`);
        }
        assert.ok(engineCss.includes('touch-action: none'));
        assert.ok(engineCss.includes('env(safe-area-inset-top'));
        assert.ok(engineCss.includes('env(safe-area-inset-bottom'));

        // XSS & Delegation contract
        assert.ok(engineJs.includes('function escapeHtml('));
        assert.equal(/\bon(?:click|change|input|submit|keydown|pointerdown)\s*=/i.test(engineJs), false, 'ember-haven-3d.js must have ZERO inline handlers');
        assert.ok(appJs.includes('[data-launch-ember-haven]'), 'app.js offline read allowlist must permit launching Ember Haven 3D offline');

        // Offline Cache & Outbox Allowlist verification
        const cacheMod = require(path.join(repositoryRoot, 'public', 'js', 'fog-offline-cache.js'));
        assert.equal(cacheMod.canCache('/api/ember-haven/state', 'GET', alice.youthId), true, 'GET /api/ember-haven/state must be cache-allowlisted');
        assert.equal(cacheMod.canCache('/api/ember-haven/water', 'POST', alice.youthId), false, 'POST must not enter GET cache');

        const outboxMod = require(path.join(repositoryRoot, 'public', 'js', 'fog-offline-outbox.js'));
        for (const postRoute of ['/api/ember-haven/water', '/api/ember-haven/rescue/complete', '/api/ember-haven/bless']) {
            const cls = outboxMod.classifyMutation(postRoute, 'POST', {
                ownerId: alice.youthId,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ test: 1 })
            });
            assert.equal(cls.allowed, true, `Outbox must allowlist POST ${postRoute} (got: ${cls.reason})`);
        }
    });
});
