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
    ALPHA_YOUTH_CHAPTERS,
    getChapterBySession
} = require('../lib/alpha-youth-campaign');

const {
    CHAPTER_COMPLETION_WATER,
    CHAPTER_COMPLETION_SPARKS,
    CHAPTER_SPRITE_BONUS_SPARKS,
    CHAPTER_COMPLETION_LIFE_POINTS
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
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v164-alpha-youth-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'img'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'vendor', 'three'), { recursive: true });

        const staticCopies = [
            ['public', 'index.html'],
            ['public', 'sw.js'],
            ['public', 'img', 'logo.png'],
            ['public', 'css', 'ember-haven-3d.css'],
            ['public', 'js', 'ember-haven-3d.js'],
            ['public', 'js', 'ember-haven-chapters.js'],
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
        async function createMemberSession({ name, username, permissions = [] }) {
            seq += 1;
            const qrCode = `FOG-SECRET-PASS-V164-${username.toUpperCase()}-${seq}`;
            const email = `${username}@secret-pii-v164.test`;
            const mobile = `09175551${String(100 + seq)}`;
            const birthday = '2005-04-12';
            const parentsName = `Private Parent ${seq}`;
            const socialMedia = `@private_handle_${seq}`;

            const yRes = await run(
                application.db,
                `INSERT INTO youth (name, age, email, mobile, social_media, birthday, parents_name, qr_code, password, profile_picture, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    name,
                    19,
                    email,
                    mobile,
                    socialMedia,
                    birthday,
                    parentsName,
                    qrCode,
                    'super-secret-hash-v164',
                    'data:image/png;base64,iVBORw0KGgo=',
                    '2026-07-01 09:00:00'
                ]
            );
            const youthId = yRes.lastID;

            const uRes = await run(
                application.db,
                `INSERT INTO users (username, password, permissions, youth_id, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                [username, 'hashed-user-pass', JSON.stringify(permissions), youthId, '2026-07-01 09:00:00']
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `sess-v164-${username}-${Date.now()}-${seq}`;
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
                piiTokens: [email, mobile, birthday, parentsName, socialMedia, qrCode, 'super-secret-hash-v164']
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

test('v164 Ember Haven 3D: Alpha Youth 10-Session Companion (Wave A)', async (t) => {
    const sandbox = await createSharedIsolatedApp();
    t.after(async () => {
        await sandbox.cleanup();
    });

    const youthMember = await sandbox.createMemberSession({
        name: 'Hannah Reed',
        username: 'hannah_v164',
        permissions: []
    });
    const shepherdLead = await sandbox.createMemberSession({
        name: 'Daniel Brooks',
        username: 'daniel_lead_v164',
        permissions: ['access_shepherd_lead']
    });
    const eventsAdmin = await sandbox.createMemberSession({
        name: 'Grace Turner',
        username: 'grace_admin_v164',
        permissions: ['access_events', 'edit_entries']
    });

    await t.test('1. GET /api/ember-haven/campaign — Auth (401), 10 International English Sessions, Zero PII & Zero Taglish', async () => {
        const unauthRes = await sandbox.request('/api/ember-haven/campaign');
        assert.equal(unauthRes.status, 401, 'Unauthenticated GET /api/ember-haven/campaign must return 401');

        const res = await sandbox.request('/api/ember-haven/campaign', { cookie: youthMember.cookie });
        assert.equal(res.status, 200);
        assert.equal(res.json.ok, true);
        assert.equal(res.json.canManagePacing, false, 'Ordinary youth must NOT have canManagePacing');
        assert.equal(res.json.settings.openAll, true, 'Default campaign setting must be openAll=true');
        assert.equal(res.json.settings.unlockedUpTo, 10);
        assert.equal(res.json.chapters.length, 10, 'Must return all 10 Alpha Youth sessions');
        assert.equal(res.json.completedCount, 0);
        assert.equal(res.json.spritesFoundCount, 0);
        assert.deepEqual(res.json.unlockedRelics, []);

        // Sessions 1-5 playable in Wave A; Sessions 6-10 marked comingInWaveB
        for (const ch of res.json.chapters) {
            if (ch.sessionNumber <= 5) {
                assert.equal(ch.playable, true, `Session ${ch.sessionNumber} must be playable in Wave A`);
                assert.equal(ch.comingInWaveB, false);
                assert.equal(ch.isPlayableNow, true);
                assert.equal(ch.status, 'available');
            } else {
                assert.equal(ch.playable, false, `Session ${ch.sessionNumber} must wait for Wave B`);
                assert.equal(ch.comingInWaveB, true);
                assert.equal(ch.isPlayableNow, false);
                assert.equal(ch.status, 'coming_soon');
            }
            assert.ok(ch.relicKey && ch.relicName, `Session ${ch.sessionNumber} must define relicKey & relicName`);
            assert.ok(ch.keyVerseRef && ch.keyVerseText, `Session ${ch.sessionNumber} must define keyVerse`);
            assert.ok(ch.beforePrompt && ch.afterPrompt, `Session ${ch.sessionNumber} must define before/after prompts`);
            assert.ok(ch.keepInMindNote, `Session ${ch.sessionNumber} must define keepInMindNote`);
            assert.ok(ch.stageConfig && ch.stageConfig.spriteCoord, `Session ${ch.sessionNumber} must define spriteCoord`);
        }

        // Alpha Youth Day · Week 5 on Sessions 6 & 7
        assert.equal(getChapterBySession(6).weekLabel, 'Alpha Youth Day · Week 5');
        assert.equal(getChapterBySession(7).weekLabel, 'Alpha Youth Day · Week 5');

        // Zero Taglish / regional slang & Session 3 zero-pressure ethos + Session 1 zero church jargon
        const catalogJson = JSON.stringify(ALPHA_YOUTH_CHAPTERS);
        const taglishPattern = /\b(?:kaibigan|tara|barkada|besh|lodi|kuya|ate|salamat|kamusta|kumusta|naman|talaga|grabe|kilig|chika|kwento|kuwento|ayos|galing|astig|sana|po|opo|kabataan|panginoon|diyos)\b/i;
        assert.equal(taglishPattern.test(catalogJson), false, 'Catalog must be 100% International English (zero Taglish)');

        const s1Text = JSON.stringify(getChapterBySession(1));
        assert.equal(/\b(?:sanctification|atonement|liturgy|ecclesiology|soteriology|tithe|repentance|denomination)\b/i.test(s1Text), false, 'Session 1 must contain zero church jargon');
        assert.match(getChapterBySession(3).keepInMindNote, /no pressure/i, 'Session 3 must explicitly honor zero-pressure ethos');

        // Zero PII leak check
        const rawPayload = res.text;
        for (const token of youthMember.piiTokens) {
            assert.equal(rawPayload.includes(token), false, `Campaign response must NEVER expose PII token (${token})`);
        }
        const keys = collectObjectKeys(res.json);
        for (const forbidden of ['email', 'mobile', 'birthday', 'parents_name', 'qr_code', 'password', 'updated_by']) {
            assert.equal(keys.has(forbidden), false, `Campaign response must NOT contain key "${forbidden}"`);
        }

        // Verify GET /api/ember-haven/state exposes unlockedRelics & campaignSummary
        const stateRes = await sandbox.request('/api/ember-haven/state', { cookie: youthMember.cookie });
        assert.equal(stateRes.status, 200);
        assert.ok(Array.isArray(stateRes.json.unlockedRelics), 'GET /state must include unlockedRelics array');
        assert.equal(stateRes.json.campaignSummary.totalSessions, 10);
    });

    await t.test('2. POST /api/ember-haven/campaign/chapters/:session/complete — Rewards, Relics, Sprite Bonus, Anti-Farming & Idempotency', async () => {
        // Unauthenticated -> 401
        const unauthComplete = await sandbox.request('/api/ember-haven/campaign/chapters/1/complete', {
            method: 'POST',
            body: { playMode: 'before', objectivesCompleted: 5, totalObjectives: 5, durationSec: 60, spriteFound: false }
        });
        assert.equal(unauthComplete.status, 401);

        // Bounds validation -> 400
        const badSession = await sandbox.request('/api/ember-haven/campaign/chapters/99/complete', {
            method: 'POST',
            cookie: youthMember.cookie,
            body: { playMode: 'before', objectivesCompleted: 5, totalObjectives: 5, durationSec: 60, spriteFound: false }
        });
        assert.equal(badSession.status, 400);

        const badMode = await sandbox.request('/api/ember-haven/campaign/chapters/1/complete', {
            method: 'POST',
            cookie: youthMember.cookie,
            body: { playMode: 'during', objectivesCompleted: 5, totalObjectives: 5, durationSec: 60, spriteFound: false }
        });
        assert.equal(badMode.status, 400);

        const incompleteObj = await sandbox.request('/api/ember-haven/campaign/chapters/1/complete', {
            method: 'POST',
            cookie: youthMember.cookie,
            body: { playMode: 'before', objectivesCompleted: 3, totalObjectives: 5, durationSec: 60, spriteFound: false }
        });
        assert.equal(incompleteObj.status, 400, 'Incomplete chapter objectives must be rejected with 400');

        // Unplayable Wave B session -> 403
        const waveBRes = await sandbox.request('/api/ember-haven/campaign/chapters/6/complete', {
            method: 'POST',
            cookie: youthMember.cookie,
            body: { playMode: 'before', objectivesCompleted: 4, totalObjectives: 4, durationSec: 60, spriteFound: false }
        });
        assert.equal(waveBRes.status, 403);
        assert.equal(waveBRes.json.code, 'CHAPTER_COMING_SOON');

        // First completion of Session 1 (Before mode, without sprite) -> +20 Water, +15 Sparks, +15 LP, Relic Unlocked
        const firstCh1 = await sandbox.request('/api/ember-haven/campaign/chapters/1/complete', {
            method: 'POST',
            cookie: youthMember.cookie,
            body: { playMode: 'before', objectivesCompleted: 5, totalObjectives: 5, durationSec: 72, spriteFound: false }
        });
        assert.equal(firstCh1.status, 200);
        assert.equal(firstCh1.json.ok, true);
        assert.equal(firstCh1.json.firstCompletion, true);
        assert.equal(firstCh1.json.relicUnlocked, true);
        assert.equal(firstCh1.json.relicKey, 'welcome_lantern_table');
        assert.equal(firstCh1.json.relicName, 'Welcome Lantern Table');
        assert.equal(firstCh1.json.spriteFound, false);
        assert.equal(firstCh1.json.waterAwarded, CHAPTER_COMPLETION_WATER);
        assert.equal(firstCh1.json.sparksAwarded, CHAPTER_COMPLETION_SPARKS);
        assert.equal(firstCh1.json.spriteBonusSparks, 0);
        assert.equal(firstCh1.json.lifePointsAwarded, CHAPTER_COMPLETION_LIFE_POINTS);
        assert.equal(firstCh1.json.progress.completedBefore, true);
        assert.equal(firstCh1.json.progress.completedAfter, false);

        // Verify LP landed in gamification_points & point_transactions
        const pts1 = await get(sandbox.db, 'SELECT points, growth_xp FROM gamification_points WHERE youth_id = ?', [youthMember.youthId]);
        assert.equal(pts1.points, 15);
        assert.equal(pts1.growth_xp, 15);

        // Verify GET /state immediately shows Welcome Lantern Table in unlockedRelics
        const stateAfter1 = await sandbox.request('/api/ember-haven/state', { cookie: youthMember.cookie });
        assert.equal(stateAfter1.status, 200);
        assert.equal(stateAfter1.json.unlockedRelics.length, 1);
        assert.equal(stateAfter1.json.unlockedRelics[0].relicKey, 'welcome_lantern_table');

        // Replay Session 1 in After mode WITH Hidden Ember Sprite -> +10 Sprite Bonus, STRICTLY 0 repeat Life Points!
        const afterCh1 = await sandbox.request('/api/ember-haven/campaign/chapters/1/complete', {
            method: 'POST',
            cookie: youthMember.cookie,
            body: { playMode: 'after', objectivesCompleted: 5, totalObjectives: 5, durationSec: 55, spriteFound: true }
        });
        assert.equal(afterCh1.status, 200);
        assert.equal(afterCh1.json.firstCompletion, false);
        assert.equal(afterCh1.json.spriteFound, true);
        assert.equal(afterCh1.json.spriteNewlyFound, true);
        assert.equal(afterCh1.json.spriteBonusSparks, CHAPTER_SPRITE_BONUS_SPARKS);
        assert.equal(afterCh1.json.lifePointsAwarded, 0, 'Repeat chapter completion MUST award 0 Life Points (strict once-per-chapter cap)');
        assert.equal(afterCh1.json.alreadyAwardedLifePoints, true);
        assert.equal(afterCh1.json.progress.completedBefore, true);
        assert.equal(afterCh1.json.progress.completedAfter, true);

        // Third replay of Session 1 (already completed both modes & found sprite) -> 0 water, 0 sparks, 0 LP (zero farming!)
        const farmProbe = await sandbox.request('/api/ember-haven/campaign/chapters/1/complete', {
            method: 'POST',
            cookie: youthMember.cookie,
            body: { playMode: 'before', objectivesCompleted: 5, totalObjectives: 5, durationSec: 40, spriteFound: true }
        });
        assert.equal(farmProbe.status, 200);
        assert.equal(farmProbe.json.waterAwarded, 0);
        assert.equal(farmProbe.json.sparksAwarded, 0);
        assert.equal(farmProbe.json.spriteBonusSparks, 0);
        assert.equal(farmProbe.json.lifePointsAwarded, 0);

        const txRowsCh1 = await all(
            sandbox.db,
            `SELECT * FROM point_transactions WHERE youth_id = ? AND game_name = 'Ember Haven Alpha Chapter 1'`,
            [youthMember.youthId]
        );
        assert.equal(txRowsCh1.length, 1, 'Strictly ONE Life Points transaction per chapter');

        // Offline Idempotency Replay on Session 2 (with Hidden Ember Sprite found on first run -> +25 Sparks, +20 Water, +15 LP)
        const idemKey = `v164-ch2-idem-${Date.now()}`;
        const ch2First = await sandbox.request('/api/ember-haven/campaign/chapters/2/complete', {
            method: 'POST',
            cookie: youthMember.cookie,
            headers: { 'X-Idempotency-Key': idemKey },
            body: { playMode: 'before', objectivesCompleted: 4, totalObjectives: 4, durationSec: 65, spriteFound: true }
        });
        assert.equal(ch2First.status, 200);
        assert.equal(ch2First.json.relicKey, 'still_waters_boat');
        assert.equal(ch2First.json.sparksAwarded, CHAPTER_COMPLETION_SPARKS + CHAPTER_SPRITE_BONUS_SPARKS);
        assert.equal(ch2First.json.lifePointsAwarded, CHAPTER_COMPLETION_LIFE_POINTS);

        const ch2Replay = await sandbox.request('/api/ember-haven/campaign/chapters/2/complete', {
            method: 'POST',
            cookie: youthMember.cookie,
            headers: { 'X-Idempotency-Key': idemKey },
            body: { playMode: 'before', objectivesCompleted: 4, totalObjectives: 4, durationSec: 65, spriteFound: true }
        });
        assert.equal(ch2Replay.status, 200);
        assert.equal(ch2Replay.json.relicKey, 'still_waters_boat');

        const ptsAfter2 = await get(sandbox.db, 'SELECT points FROM gamification_points WHERE youth_id = ?', [youthMember.youthId]);
        assert.equal(ptsAfter2.points, 30, 'Session 1 (+15) + Session 2 (+15) with idempotent replay must total exactly 30 LP');
    });

    await t.test('3. PUT /api/ember-haven/campaign/settings — Leader/Admin RBAC (403 Ordinary Youth) & Week-Unlock Enforcement', async () => {
        // Unauthenticated -> 401
        const unauthPut = await sandbox.request('/api/ember-haven/campaign/settings', {
            method: 'PUT',
            body: { openAll: false, unlockedUpTo: 3 }
        });
        assert.equal(unauthPut.status, 401);

        // Ordinary youth -> 403
        const youthPut = await sandbox.request('/api/ember-haven/campaign/settings', {
            method: 'PUT',
            cookie: youthMember.cookie,
            body: { openAll: false, unlockedUpTo: 3 }
        });
        assert.equal(youthPut.status, 403, 'Ordinary youth MUST receive 403 when updating campaign pacing');

        // Shepherd Lead sees canManagePacing=true and can lock pacing up to Session 3
        const leadCamp = await sandbox.request('/api/ember-haven/campaign', { cookie: shepherdLead.cookie });
        assert.equal(leadCamp.status, 200);
        assert.equal(leadCamp.json.canManagePacing, true);

        const badBounds = await sandbox.request('/api/ember-haven/campaign/settings', {
            method: 'PUT',
            cookie: shepherdLead.cookie,
            body: { openAll: false, unlockedUpTo: 15 }
        });
        assert.equal(badBounds.status, 400);

        const lockRes = await sandbox.request('/api/ember-haven/campaign/settings', {
            method: 'PUT',
            cookie: shepherdLead.cookie,
            body: { openAll: false, unlockedUpTo: 3, seasonLabel: 'Autumn Alpha Youth 2026' }
        });
        assert.equal(lockRes.status, 200);
        assert.equal(lockRes.json.ok, true);
        assert.equal(lockRes.json.settings.openAll, false);
        assert.equal(lockRes.json.settings.unlockedUpTo, 3);
        assert.equal(lockRes.json.settings.seasonLabel, 'Autumn Alpha Youth 2026');

        // Campaign view reflects Session 4 locked while Session 3 remains open
        const lockedView = await sandbox.request('/api/ember-haven/campaign', { cookie: youthMember.cookie });
        assert.equal(lockedView.status, 200);
        const ch3 = lockedView.json.chapters.find((c) => c.sessionNumber === 3);
        const ch4 = lockedView.json.chapters.find((c) => c.sessionNumber === 4);
        assert.equal(ch3.lockedByLeader, false);
        assert.equal(ch3.isPlayableNow, true);
        assert.equal(ch4.lockedByLeader, true);
        assert.equal(ch4.isPlayableNow, false);
        assert.equal(ch4.status, 'locked');

        // Attempting to complete locked Session 4 -> 403 CHAPTER_LOCKED
        const blockedCh4 = await sandbox.request('/api/ember-haven/campaign/chapters/4/complete', {
            method: 'POST',
            cookie: youthMember.cookie,
            body: { playMode: 'before', objectivesCompleted: 5, totalObjectives: 5, durationSec: 80, spriteFound: false }
        });
        assert.equal(blockedCh4.status, 403, 'Locked Session 4 MUST reject completion with 403');
        assert.equal(blockedCh4.json.code, 'CHAPTER_LOCKED');

        // Session 3 (<= unlockedUpTo) still completes cleanly
        const okCh3 = await sandbox.request('/api/ember-haven/campaign/chapters/3/complete', {
            method: 'POST',
            cookie: youthMember.cookie,
            body: { playMode: 'before', objectivesCompleted: 4, totalObjectives: 4, durationSec: 90, spriteFound: true }
        });
        assert.equal(okCh3.status, 200);
        assert.equal(okCh3.json.relicKey, 'bridge_of_grace');

        // Events/Entries Admin can restore openAll=true, unlocking Session 4 again
        const reopenRes = await sandbox.request('/api/ember-haven/campaign/settings', {
            method: 'PUT',
            cookie: eventsAdmin.cookie,
            body: { openAll: true, unlockedUpTo: 10, seasonLabel: 'Alpha Youth Series' }
        });
        assert.equal(reopenRes.status, 200);
        assert.equal(reopenRes.json.settings.openAll, true);

        const okCh4 = await sandbox.request('/api/ember-haven/campaign/chapters/4/complete', {
            method: 'POST',
            cookie: youthMember.cookie,
            body: { playMode: 'after', objectivesCompleted: 5, totalObjectives: 5, durationSec: 88, spriteFound: false }
        });
        assert.equal(okCh4.status, 200);
        assert.equal(okCh4.json.relicKey, 'friendship_hearth');
    });

    await t.test('4. Static Assets (HTTP 200), fog-portal-v164 Precache Parity, Offline Allowlists & 60 FPS WebGL Hygiene', async () => {
        for (const assetPath of [
            '/js/ember-haven-chapters.js',
            '/js/ember-haven-3d.js',
            '/css/ember-haven-3d.css',
            '/js/fog-offline-cache.js',
            '/js/fog-offline-outbox.js',
            '/img/logo.png'
        ]) {
            const res = await sandbox.request(assetPath);
            assert.equal(res.status, 200, `${assetPath} must serve HTTP 200`);
            assert.ok(res.byteLength > 200, `${assetPath} must be non-empty`);
        }

        const [
            indexHtml,
            swSource,
            engineJs,
            chaptersJs,
            engineCss,
            offlineCacheJs,
            offlineOutboxJs
        ] = await Promise.all([
            fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'ember-haven-chapters.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-offline-cache.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-offline-outbox.js'), 'utf8')
        ]);

        // v164 Cache-Busting & 100% index.html -> sw.js Precache Parity
        assert.ok(swSource.includes("const CACHE_NAME = 'fog-portal-v164';"));
        assert.ok(swSource.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v164';"));
        assert.ok(swSource.includes("'/js/ember-haven-chapters.js?v=164'"));
        assert.ok(swSource.includes("'/js/ember-haven-3d.js?v=164'"));
        assert.ok(swSource.includes("'/css/ember-haven-3d.css?v=164'"));
        assert.ok(swSource.includes("'/js/fog-offline-cache.js?v=164'"));
        assert.ok(swSource.includes("'/js/fog-offline-outbox.js?v=164'"));
        assert.ok(indexHtml.includes('fog_sw_reloaded_v164'));
        assert.ok(indexHtml.includes('/css/ember-haven-3d.css?v=164'));
        assert.ok(indexHtml.includes('<script type="module" src="/js/ember-haven-3d.js?v=164"></script>'));
        assert.ok(indexHtml.includes('/js/fog-offline-cache.js?v=164'));
        assert.ok(indexHtml.includes('/js/fog-offline-outbox.js?v=164'));

        const indexAssets = extractIndexLocalAssets(indexHtml);
        const missingFromSw = indexAssets.filter((url) => !swSource.includes(`'${url}'`));
        assert.deepEqual(missingFromSw, [], `100% index.html -> sw.js precache parity (missing: ${missingFromSw.join(', ')})`);

        // Offline Cache & Outbox allowlists
        assert.ok(offlineCacheJs.includes("'/api/ember-haven/campaign'"), 'fog-offline-cache.js must allowlist GET /api/ember-haven/campaign');
        assert.ok(offlineOutboxJs.includes("id: 'ember-haven-chapter-complete'"), 'fog-offline-outbox.js must allowlist chapter completion POST');
        assert.equal(offlineOutboxJs.includes('/api/ember-haven/campaign/settings'), false, 'Leader pacing PUT must remain online-only');

        // Modular import, Campaign UI, Relics, 60 FPS WebGL Hygiene & Zero Inline Handlers
        assert.ok(engineJs.includes("from './ember-haven-chapters.js?v=164'"), 'ember-haven-3d.js must import ./ember-haven-chapters.js?v=164');
        assert.ok(engineJs.includes('id="ehCampaignModal"'), 'Must render #ehCampaignModal');
        assert.ok(engineJs.includes('10-Session Journey'), 'Must display 10-Session Journey trigger & header');
        assert.ok(engineJs.includes('Copy Question for Group'), 'Must provide 1-tap Copy Question for Group button');
        assert.ok(engineJs.includes('data-eh-leader-pacing="1"'), 'Must render Leader Pacing Bar when authorized');
        assert.ok(engineJs.includes('THREE.PCFShadowMap'));
        assert.ok(engineJs.includes('THREE.ACESFilmicToneMapping'));
        assert.ok(engineJs.includes('THREE.InstancedMesh'));
        assert.ok(engineJs.includes('function escapeHtml('));
        assert.ok(engineJs.includes('this.renderer.dispose()'));
        assert.equal(/\bon(?:click|change|input|submit|keydown|pointerdown|error)\s*=/i.test(engineJs), false, 'ZERO inline dynamic handlers in ember-haven-3d.js');

        // Chapters module checks
        assert.ok(chaptersJs.includes("from '/vendor/three/three.module.min.js'"), 'Chapters module must import local Three.js ONLY');
        assert.ok(chaptersJs.includes('THREE.InstancedMesh'), 'Chapters module must use THREE.InstancedMesh');
        assert.ok(chaptersJs.includes('dispose()'), 'Chapters module must implement dispose()');
        assert.ok(chaptersJs.includes('buildSanctuaryRelicsGroup'), 'Chapters module must export 3D Sanctuary Relics builder');
        assert.ok(chaptersJs.includes('createHiddenEmberSprite'), 'Chapters module must include Hidden Ember Sprite Easter egg');
        for (const relicKey of ['welcome_lantern_table', 'still_waters_boat', 'bridge_of_grace', 'friendship_hearth', 'dawn_chime_arch']) {
            assert.ok(chaptersJs.includes(relicKey), `Chapters module must build 3D relic "${relicKey}"`);
        }
        assert.equal(/https?:\/\/(?:cdn|unpkg|jsdelivr|cdnjs|fonts\.googleapis)/i.test(chaptersJs), false, 'Zero external CDNs in ember-haven-chapters.js');
        assert.equal(/\bon(?:click|change|input|submit|keydown|pointerdown|error)\s*=/i.test(chaptersJs), false, 'ZERO inline dynamic handlers in ember-haven-chapters.js');

        // Warm minimalist CSS tokens & iOS scroll-safe styles
        for (const token of ['#FAF8F5', '#FFFFFF', '#EAE3DA', '#EA580C', '#FFF7ED']) {
            assert.ok(engineCss.includes(token), `ember-haven-3d.css must preserve warm minimalist token ${token}`);
        }
        assert.ok(engineCss.includes('.eh-campaign-leader-bar'));
        assert.ok(engineCss.includes('.eh-chapter-card'));
    });
});
