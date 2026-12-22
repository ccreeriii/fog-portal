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
    TOTAL_ALPHA_SESSIONS,
    ALPHA_YOUTH_CHAPTERS,
    getChapterBySession
} = require('../lib/alpha-youth-campaign');

const {
    CHAPTER_COMPLETION_WATER,
    CHAPTER_COMPLETION_SPARKS,
    CHAPTER_SPRITE_BONUS_SPARKS,
    CHAPTER_COMPLETION_LIFE_POINTS
} = require('../lib/ember-haven-schema');

const {
    FAQ_ASSET_VERSION,
    FAQ_SECTIONS,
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
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v165-alpha-wave-b-'));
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
            ['public', 'js', 'facilitator-hub.js'],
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
        async function createMemberSession({ name, username, permissions = [], facilitatorStatus = null }) {
            seq += 1;
            const qrCode = `FOG-SECRET-PASS-V165-${username.toUpperCase()}-${seq}`;
            const email = `${username}@secret-pii-v165.test`;
            const mobile = `09178882${String(100 + seq)}`;
            const birthday = '2004-08-21';
            const parentsName = `Private Guardian ${seq}`;
            const socialMedia = `@private_v165_${seq}`;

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
                    'super-secret-hash-v165',
                    'data:image/png;base64,iVBORw0KGgo=',
                    '2026-07-01 09:00:00'
                ]
            );
            const youthId = yRes.lastID;

            const uRes = await run(
                application.db,
                `INSERT INTO users (username, password, permissions, youth_id, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                [username, 'hashed-user-pass-v165', JSON.stringify(permissions), youthId, '2026-07-01 09:00:00']
            );
            const userId = uRes.lastID;

            if (facilitatorStatus) {
                await run(
                    application.db,
                    `INSERT INTO youth_ministry_assignments (youth_id, ministry_name, role_name, status, created_at)
                     VALUES (?, 'Small Group Discipleship', 'Facilitator', ?, '2026-07-01 09:00:00')`,
                    [youthId, facilitatorStatus]
                ).catch(() => {});
            }

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `sess-v165-${username}-${Date.now()}-${seq}`;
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
                piiTokens: [email, mobile, birthday, parentsName, socialMedia, qrCode, 'super-secret-hash-v165']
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

test('v165 Ember Haven 3D: Alpha Youth 10-Session Companion (Wave B — 10/10 Chapters, Co-Op Armor, Game Bridge & /faq/ v165)', async (t) => {
    const sandbox = await createSharedIsolatedApp();
    t.after(async () => {
        await sandbox.cleanup();
    });

    const p1 = await sandbox.createMemberSession({ name: 'Noah Bennett', username: 'noah_v165', permissions: [] });
    const p2 = await sandbox.createMemberSession({ name: 'Maya Lin', username: 'maya_v165', permissions: [] });
    const p3 = await sandbox.createMemberSession({ name: 'Lucas Carter', username: 'lucas_v165', permissions: [] });
    const p4 = await sandbox.createMemberSession({ name: 'Chloe Rivera', username: 'chloe_v165', permissions: [] });
    const p5 = await sandbox.createMemberSession({ name: 'Ethan Park', username: 'ethan_v165', permissions: [] });

    const facilitator = await sandbox.createMemberSession({
        name: 'Rachel Cruz',
        username: 'rachel_fac_v165',
        permissions: ['access_facilitator_care']
    });
    const shepherdLead = await sandbox.createMemberSession({
        name: 'Daniel Brooks',
        username: 'daniel_lead_v165',
        permissions: ['access_shepherd_lead', 'access_facilitator_care']
    });

    await t.test('1. All 10/10 Chapters Playable, Sessions 6–10 Complete Cleanly, All 10 Relics Unlocked, Strict Once-Per-Chapter LP Cap & Compassionate Notes', async () => {
        assert.equal(TOTAL_ALPHA_SESSIONS, 10);
        assert.equal(ALPHA_YOUTH_CHAPTERS.length, 10);

        const campRes = await sandbox.request('/api/ember-haven/campaign', { cookie: p1.cookie });
        assert.equal(campRes.status, 200);
        assert.equal(campRes.json.ok, true);
        assert.equal(campRes.json.chapters.length, 10);

        for (const ch of campRes.json.chapters) {
            assert.equal(ch.playable, true, `Session ${ch.sessionNumber} must be playable in v165 Wave B`);
            assert.equal(ch.comingInWaveB, false, `Session ${ch.sessionNumber} comingInWaveB must be false`);
            assert.equal(ch.isPlayableNow, true);
            assert.equal(ch.status, 'available');
        }

        // Verify exact Wave B relics, Alpha Youth Day double-chapter, safeguarding notes & 100% International English
        const expectedWaveBRelics = {
            6: { key: 'wind_sail_spire', name: 'Wind-Sail Spire', objectives: 9 },
            7: { key: 'overflowing_spring', name: 'Overflowing Spring', objectives: 3 },
            8: { key: 'shield_of_faith_brazier', name: 'Shield of Faith Brazier', objectives: 6 },
            9: { key: 'sunset_olive_tree', name: 'Sunset Olive Tree', objectives: 6 },
            10: { key: 'community_lighthouse', name: 'Community Lighthouse', objectives: 5 }
        };

        for (const [sessStr, spec] of Object.entries(expectedWaveBRelics)) {
            const ch = getChapterBySession(Number(sessStr));
            assert.equal(ch.relicKey, spec.key);
            assert.equal(ch.relicName, spec.name);
            assert.equal(ch.stageConfig.objectiveCount, spec.objectives);
        }

        assert.equal(getChapterBySession(6).weekLabel, 'Alpha Youth Day · Week 5');
        assert.equal(getChapterBySession(7).weekLabel, 'Alpha Youth Day · Week 5');
        assert.match(getChapterBySession(7).keepInMindNote, /Come, Holy Spirit/i, 'Session 7 must include open "Come, Holy Spirit" reminder');
        assert.match(getChapterBySession(7).keepInMindNote, /zero pressure/i, 'Session 7 must emphasize zero-pressure ethos');
        assert.match(getChapterBySession(9).keepInMindNote, /unanswered prayer/i, 'Session 9 must include compassionate unanswered-prayer guidance');
        assert.match(getChapterBySession(9).keepInMindNote, /leader|mentor/i, 'Session 9 must point youth to a trusted leader or mentor');

        // 100% International English check (zero Taglish)
        const catalogJson = JSON.stringify(ALPHA_YOUTH_CHAPTERS);
        const taglishPattern = /\b(?:kaibigan|tara|barkada|besh|lodi|kuya|ate|salamat|kamusta|kumusta|naman|talaga|grabe|kilig|chika|kwento|kuwento|ayos|galing|astig|sana|po|opo|kabataan|panginoon|diyos)\b/i;
        assert.equal(taglishPattern.test(catalogJson), false, 'All 10 sessions must be 100% International English (zero Taglish)');

        // Complete all 10 sessions cleanly and verify all 10 Sanctuary Relics unlock + exact LP total (10 * 15 = 150)
        for (const ch of ALPHA_YOUTH_CHAPTERS) {
            const compRes = await sandbox.request(`/api/ember-haven/campaign/chapters/${ch.sessionNumber}/complete`, {
                method: 'POST',
                cookie: p1.cookie,
                body: {
                    playMode: ch.sessionNumber % 2 === 0 ? 'after' : 'before',
                    objectivesCompleted: ch.stageConfig.objectiveCount,
                    totalObjectives: ch.stageConfig.objectiveCount,
                    durationSec: 55 + ch.sessionNumber,
                    spriteFound: ch.sessionNumber >= 6
                }
            });
            assert.equal(compRes.status, 200, `Session ${ch.sessionNumber} completion must succeed`);
            assert.equal(compRes.json.ok, true);
            assert.equal(compRes.json.relicUnlocked, true);
            assert.equal(compRes.json.relicKey, ch.relicKey);
            assert.equal(compRes.json.lifePointsAwarded, CHAPTER_COMPLETION_LIFE_POINTS);
            assert.equal(compRes.json.waterAwarded, CHAPTER_COMPLETION_WATER);
            const expectedSparks = CHAPTER_COMPLETION_SPARKS + (ch.sessionNumber >= 6 ? CHAPTER_SPRITE_BONUS_SPARKS : 0);
            assert.equal(compRes.json.sparksAwarded, expectedSparks);
        }

        // Replay Session 6 & Session 10 -> strictly 0 repeat Life Points
        for (const replaySess of [6, 10]) {
            const ch = getChapterBySession(replaySess);
            const replayRes = await sandbox.request(`/api/ember-haven/campaign/chapters/${replaySess}/complete`, {
                method: 'POST',
                cookie: p1.cookie,
                body: {
                    playMode: 'before',
                    objectivesCompleted: ch.stageConfig.objectiveCount,
                    totalObjectives: ch.stageConfig.objectiveCount,
                    durationSec: 45,
                    spriteFound: true
                }
            });
            assert.equal(replayRes.status, 200);
            assert.equal(replayRes.json.lifePointsAwarded, 0, `Replay of Session ${replaySess} MUST award 0 repeat Life Points`);
            assert.equal(replayRes.json.alreadyAwardedLifePoints, true);
        }

        const finalCamp = await sandbox.request('/api/ember-haven/campaign', { cookie: p1.cookie });
        assert.equal(finalCamp.status, 200);
        assert.equal(finalCamp.json.completedCount, 10, 'All 10/10 chapters completed');
        assert.equal(finalCamp.json.unlockedRelics.length, 10, 'All 10 Sanctuary Relics unlocked');
        assert.equal(finalCamp.json.spritesFoundCount, 5);

        const pts = await get(sandbox.db, 'SELECT points, growth_xp FROM gamification_points WHERE youth_id = ?', [p1.youthId]);
        assert.equal(pts.points, 150, '10 chapters * 15 LP with replays strictly capped at 150 LP');
        assert.equal(pts.growth_xp, 150);

        // Zero PII leak check
        for (const token of p1.piiTokens) {
            assert.equal(finalCamp.text.includes(token), false, `Campaign response must never leak PII (${token})`);
        }
    });

    await t.test('2. Co-Op Room Creation With chapterSession: 8 Preserves 4-Player Cap, Host Auth, Atomic Armor Sync & Zero PII', async () => {
        // Unauthenticated -> 401
        const unauthCreate = await sandbox.request('/api/ember-haven/coop/rooms', {
            method: 'POST',
            body: { chapterSession: 8 }
        });
        assert.equal(unauthCreate.status, 401);

        // Unsupported chapterSession -> 400
        const badChapter = await sandbox.request('/api/ember-haven/coop/rooms', {
            method: 'POST',
            cookie: p1.cookie,
            body: { chapterSession: 3 }
        });
        assert.equal(badChapter.status, 400);
        assert.equal(badChapter.json.code, 'UNSUPPORTED_COOP_CHAPTER');

        // Create Session 8 Co-Op Armor room
        const created = await sandbox.request('/api/ember-haven/coop/rooms', {
            method: 'POST',
            cookie: p1.cookie,
            body: { chapterSession: 8 }
        });
        assert.equal(created.status, 201);
        assert.equal(created.json.ok, true);
        assert.equal(created.json.room.chapterSession, 8);
        assert.equal(created.json.room.mode, 'chapter_8_armor');
        assert.equal(created.json.room.maxPlayers, 4);
        assert.equal(created.json.room.hostYouthId, p1.youthId);
        assert.deepEqual(created.json.room.armorCollected, [false, false, false, false, false, false]);

        const code = created.json.code;

        // Players 2, 3, 4 join cleanly (filling 4-player cap)
        for (const member of [p2, p3, p4]) {
            const jRes = await sandbox.request(`/api/ember-haven/coop/rooms/${code}/join`, {
                method: 'POST',
                cookie: member.cookie,
                body: {}
            });
            assert.equal(jRes.status, 200);
            assert.equal(jRes.json.room.chapterSession, 8);
        }

        // 5th player rejected with 409 ROOM_FULL
        const p5Join = await sandbox.request(`/api/ember-haven/coop/rooms/${code}/join`, {
            method: 'POST',
            cookie: p5.cookie,
            body: {}
        });
        assert.equal(p5Join.status, 409);
        assert.equal(p5Join.json.code, 'ROOM_FULL');

        // Non-host start -> 403 HOST_ONLY
        const nonHostStart = await sandbox.request(`/api/ember-haven/coop/rooms/${code}/start`, {
            method: 'POST',
            cookie: p2.cookie,
            body: {}
        });
        assert.equal(nonHostStart.status, 403);
        assert.equal(nonHostStart.json.code, 'HOST_ONLY');

        // Host starts Co-Op Session 8 Armor stage
        const started = await sandbox.request(`/api/ember-haven/coop/rooms/${code}/start`, {
            method: 'POST',
            cookie: p1.cookie,
            body: {}
        });
        assert.equal(started.status, 200);
        assert.equal(started.json.room.status, 'running');
        assert.equal(started.json.room.chapterSession, 8);

        // Atomic collect_armor & shield_pulse sync across teammates
        const armor0 = await sandbox.request(`/api/ember-haven/coop/rooms/${code}/sync`, {
            method: 'POST',
            cookie: p1.cookie,
            body: { x: -10.5, z: 4.2, rotY: 0.4, action: { type: 'collect_armor', index: 0 } }
        });
        assert.equal(armor0.status, 200);
        assert.equal(armor0.json.applied, true);
        assert.equal(armor0.json.room.armorCollectedCount, 1);

        // Duplicate collect_armor by teammate is idempotently ignored
        const armor0Dup = await sandbox.request(`/api/ember-haven/coop/rooms/${code}/sync`, {
            method: 'POST',
            cookie: p2.cookie,
            body: { x: -10.2, z: 4.1, rotY: 0.2, action: { type: 'collect_armor', index: 0 } }
        });
        assert.equal(armor0Dup.status, 200);
        assert.equal(armor0Dup.json.applied, false);
        assert.equal(armor0Dup.json.room.armorCollectedCount, 1);

        // Shield pulse sync increments arrowsDeflected cleanly
        const pulseSync = await sandbox.request(`/api/ember-haven/coop/rooms/${code}/sync`, {
            method: 'POST',
            cookie: p2.cookie,
            body: { x: 1.5, z: 2.0, rotY: 0.1, pulseActive: true, action: { type: 'shield_pulse', deflectedCount: 3 } }
        });
        assert.equal(pulseSync.status, 200);
        assert.equal(pulseSync.json.applied, true);
        assert.equal(pulseSync.json.room.arrowsDeflected, 3);

        // ZERO PII across Co-Op room payload
        const roomPayloadStr = JSON.stringify(pulseSync.json);
        for (const member of [p1, p2, p3, p4]) {
            for (const token of member.piiTokens) {
                assert.equal(roomPayloadStr.includes(token), false, `Co-Op Session 8 room must NEVER leak PII (${token})`);
            }
        }
        const keys = collectObjectKeys(pulseSync.json);
        for (const forbidden of ['email', 'mobile', 'birthday', 'parents_name', 'qr_code', 'password']) {
            assert.equal(keys.has(forbidden), false, `Co-Op payload must NOT expose key "${forbidden}"`);
        }

        // Leader pacing check: locking below Session 8 blocks creating a Session 8 Co-Op room
        await sandbox.request('/api/ember-haven/campaign/settings', {
            method: 'PUT',
            cookie: shepherdLead.cookie,
            body: { openAll: false, unlockedUpTo: 5 }
        });
        const lockedCoop = await sandbox.request('/api/ember-haven/coop/rooms', {
            method: 'POST',
            cookie: p5.cookie,
            body: { chapterSession: 8 }
        });
        assert.equal(lockedCoop.status, 403);
        assert.equal(lockedCoop.json.code, 'CHAPTER_LOCKED');

        // Restore openAll=true
        await sandbox.request('/api/ember-haven/campaign/settings', {
            method: 'PUT',
            cookie: shepherdLead.cookie,
            body: { openAll: true, unlockedUpTo: 10 }
        });
    });

    await t.test('3. Facilitator Hub GET /api/facilitator-hub/prep Returns Matching gameBridge, Preserves RBAC & Zero private_journals Queries', async () => {
        // Unauthenticated -> 401
        const unauthPrep = await sandbox.request('/api/facilitator-hub/prep');
        assert.equal(unauthPrep.status, 401);

        // Ordinary youth -> 403
        const youthPrep = await sandbox.request('/api/facilitator-hub/prep', { cookie: p1.cookie });
        assert.equal(youthPrep.status, 403);

        // Shepherd Lead creates published Week 6 prep card + draft Week 8 prep card
        const createW6 = await sandbox.request('/api/facilitator-hub/prep', {
            method: 'POST',
            cookie: shepherdLead.cookie,
            body: {
                series_name: 'Alpha Youth Series',
                week_number: 6,
                title: 'Alpha Youth Day — Holy Spirit',
                session_date: '2026-08-15',
                icebreaker: 'Share a moment you felt unexpectedly encouraged.',
                discussion_questions: ['What stands out to you about the Holy Spirit?'],
                status: 'published'
            }
        });
        assert.equal(createW6.status, 201);
        assert.ok(createW6.json.prep_session.gameBridge, 'POST /prep response must include gameBridge');
        assert.equal(createW6.json.prep_session.gameBridge.sessionNumber, 6);
        assert.equal(createW6.json.prep_session.gameBridge.sessionTitle, 'Who Is the Holy Spirit?');
        assert.equal(createW6.json.prep_session.gameBridge.stageSubtitle, 'Winds of the 9 Fruits');

        const createW8Draft = await sandbox.request('/api/facilitator-hub/prep', {
            method: 'POST',
            cookie: shepherdLead.cookie,
            body: {
                series_name: 'Alpha Youth Series',
                week_number: 8,
                title: 'Stand Strong Night',
                session_date: '2026-08-29',
                icebreaker: 'What helps you stay grounded under pressure?',
                status: 'draft'
            }
        });
        assert.equal(createW8Draft.status, 201);
        assert.equal(createW8Draft.json.prep_session.gameBridge.sessionNumber, 8);
        assert.equal(createW8Draft.json.prep_session.gameBridge.coopSupported, true);

        // Facilitator GET /api/facilitator-hub/prep sees published Week 6 ONLY (not draft Week 8)
        const facPrep = await sandbox.request('/api/facilitator-hub/prep', { cookie: facilitator.cookie });
        assert.equal(facPrep.status, 200);
        assert.equal(facPrep.json.success, true);
        assert.ok(Array.isArray(facPrep.json.prep_sessions));
        const facWeek6 = facPrep.json.prep_sessions.find((s) => s.week_number === 6);
        assert.ok(facWeek6, 'Facilitator must see published Week 6 prep card');
        assert.equal(facPrep.json.prep_sessions.some((s) => s.status === 'draft'), false, 'Facilitator must NOT see draft prep cards');
        assert.ok(facWeek6.gameBridge, 'Week 6 prep card must carry matching gameBridge object');
        assert.equal(facWeek6.gameBridge.sessionNumber, 6);
        assert.equal(facWeek6.gameBridge.sessionTitle, getChapterBySession(6).title);
        assert.equal(facWeek6.gameBridge.facilitatorBridge, getChapterBySession(6).facilitatorBridge);
        assert.ok(facWeek6.gameBridge.discussionSpark.length > 10);

        // Shepherd Lead sees BOTH published Week 6 and draft Week 8
        const leadPrep = await sandbox.request('/api/facilitator-hub/prep', { cookie: shepherdLead.cookie });
        assert.equal(leadPrep.status, 200);
        assert.ok(leadPrep.json.prep_sessions.some((s) => s.week_number === 6));
        assert.ok(leadPrep.json.prep_sessions.some((s) => s.week_number === 8 && s.status === 'draft'));

        // Zero private_journals queries & UI Game Bridge wiring check
        const [fhubRouteSrc, fhubClientSrc] = await Promise.all([
            fsp.readFile(path.join(repositoryRoot, 'routes', 'facilitator-hub.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'facilitator-hub.js'), 'utf8')
        ]);
        assert.equal(/private_journals/i.test(fhubRouteSrc), false, 'routes/facilitator-hub.js must NEVER query private_journals');
        assert.ok(fhubClientSrc.includes('🎮 3D Game Bridge (Ember Haven)'), 'Facilitator Hub UI must render 3D Game Bridge box');
        assert.ok(fhubClientSrc.includes('data-fhub-game-bridge="1"'), 'Facilitator Hub UI must mark Game Bridge box cleanly');
        assert.ok(fhubClientSrc.includes('prep.gameBridge.facilitatorBridge'), 'Copy Prep Brief must include 1-line Game Bridge');
        assert.equal(/\bon(?:click|change|input|submit|keydown|pointerdown|error)\s*=/i.test(fhubClientSrc), false, 'Zero inline handlers in facilitator-hub.js');
    });

    await t.test('4. /faq/ v165 Sync, Contact Support Security, fog-portal-v169 Precache Parity, WebGL Dispose & Zero Inline Handlers', async () => {
        assert.equal(FAQ_ASSET_VERSION, '169', 'FAQ_ASSET_VERSION must be 165');
        assert.equal(FAQ_SECTIONS.length, 10, 'All 10 canonical FAQ sections must remain intact');

        const faqRes = await sandbox.request('/faq/', { cookie: p1.cookie });
        assert.equal(faqRes.status, 200);
        assert.ok(faqRes.text.includes('v169 / Current Portal Features'), '/faq/ must display v165 release pill');
        assert.ok(faqRes.text.includes('/css/fog-faq.css?v=169'));
        assert.ok(faqRes.text.includes('/js/fog-faq.js?v=169'));

        const requiredFaqPhrases = [
            'Alpha Youth 10-Session 3D Companion',
            'Before Session',
            'After Session',
            '10 Sanctuary Relics',
            'Hidden Ember Sprite',
            'Leader Pacing Control',
            'Co-Op Armor Mode',
            '3D Game Bridge (Ember Haven)',
            'Come, Holy Spirit',
            'unanswered-prayer',
            'FlameKeep',
            'Sites',
            'Using the Portal Offline',
            'Outreach Offline Check-In Pack'
        ];
        for (const phrase of requiredFaqPhrases) {
            assert.ok(
                faqRes.text.toLowerCase().includes(phrase.toLowerCase()),
                `/faq/ HTML must include "${phrase}"`
            );
        }

        // Preserved Wave 1 Contact Support security (unauthenticated POST -> 401)
        const unauthSupport = await sandbox.request('/api/help/contact-support', {
            method: 'POST',
            body: { category: 'Technical Problem', message: 'Unauthenticated v165 probe.' }
        });
        assert.equal(unauthSupport.status, 401, 'Unauthenticated POST /api/help/contact-support must return 401');

        const [
            indexHtml,
            swSource,
            engineJs,
            chaptersJs,
            engineCss,
            staticFaqHtml,
            faqShim
        ] = await Promise.all([
            fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'ember-haven-chapters.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8')
        ]);

        // Byte-for-byte /faq/index.html sync
        assert.equal(
            staticFaqHtml,
            renderFaqPageHtml({ authenticated: false }),
            'public/faq/index.html must match renderFaqPageHtml({ authenticated: false }) byte-for-byte'
        );
        assert.ok(faqShim.includes('/js/fog-faq.js?v=169'));

        // fog-portal-v169 cache-busting & 100% index.html -> sw.js precache parity
        assert.ok(swSource.includes("const CACHE_NAME = 'fog-portal-v169';"));
        assert.ok(swSource.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v169';"));
        assert.ok(swSource.includes("'/js/ember-haven-chapters.js?v=169'"));
        assert.ok(swSource.includes("'/js/ember-haven-3d.js?v=169'"));
        assert.ok(swSource.includes("'/css/ember-haven-3d.css?v=169'"));
        assert.ok(swSource.includes("'/js/facilitator-hub.js?v=165'"));
        assert.ok(swSource.includes("'/css/fog-faq.css?v=169'"));
        assert.ok(swSource.includes("'/js/fog-faq.js?v=169'"));

        assert.ok(indexHtml.includes('fog_sw_reloaded_v169'));
        assert.ok(indexHtml.includes('/css/ember-haven-3d.css?v=169'));
        assert.ok(indexHtml.includes('/js/facilitator-hub.js?v=165'));
        assert.ok(indexHtml.includes('<script type="module" src="/js/ember-haven-3d.js?v=169"></script>'));
        assert.ok(engineJs.includes("from './ember-haven-chapters.js?v=169'"));

        const indexAssets = extractIndexLocalAssets(indexHtml);
        const missingFromSw = indexAssets.filter((url) => !swSource.includes(`'${url}'`));
        assert.deepEqual(missingFromSw, [], `100% index.html -> sw.js precache parity (missing: ${missingFromSw.join(', ')})`);

        // All 10 Relics + Chapters 6-10 + Finale celebration & WebGL hygiene
        const allTenRelics = [
            'welcome_lantern_table',
            'still_waters_boat',
            'bridge_of_grace',
            'friendship_hearth',
            'dawn_chime_arch',
            'wind_sail_spire',
            'overflowing_spring',
            'shield_of_faith_brazier',
            'sunset_olive_tree',
            'community_lighthouse'
        ];
        for (const relicKey of allTenRelics) {
            assert.ok(chaptersJs.includes(relicKey), `ember-haven-chapters.js must build 3D relic "${relicKey}"`);
        }
        for (const fnName of [
            'buildChapter6WindsOfFruits',
            'buildChapter7AskSearchKnock',
            'buildChapter8StandStrong',
            'buildChapter9AtSunset',
            'buildChapter10PeopleNotBuilding'
        ]) {
            assert.ok(chaptersJs.includes(`function ${fnName}(`), `ember-haven-chapters.js must define ${fnName}`);
        }
        assert.ok(chaptersJs.includes("from '/vendor/three/three.module.min.js'"));
        assert.ok(chaptersJs.includes('THREE.InstancedMesh'));
        assert.ok(chaptersJs.includes('dispose()'));
        assert.ok(engineJs.includes('this.renderer.dispose()'));
        assert.ok(engineJs.includes('THREE.PCFShadowMap'));
        assert.ok(engineJs.includes('Math.min(window.devicePixelRatio || 1, 2)'));
        assert.ok(engineJs.includes('function escapeHtml('));
        assert.ok(engineJs.includes('/img/logo.png'));
        assert.ok(engineJs.includes('Alpha Youth 10/10 Companion Complete'));
        assert.ok(engineJs.includes('Copy Celebration Reflection'));
        assert.ok(engineJs.includes('data-eh-coop-create-ch8="1"'));
        assert.ok(engineJs.includes('data-eh-fruit-pick='));

        // Zero inline dynamic handlers & zero external CDNs
        assert.equal(/\bon(?:click|change|input|submit|keydown|pointerdown|error)\s*=/i.test(engineJs), false, 'Zero inline handlers in ember-haven-3d.js');
        assert.equal(/\bon(?:click|change|input|submit|keydown|pointerdown|error)\s*=/i.test(chaptersJs), false, 'Zero inline handlers in ember-haven-chapters.js');
        assert.equal(/\bon(?:click|change|input|submit|keydown|pointerdown|error)\s*=/i.test(staticFaqHtml), false, 'Zero inline handlers in public/faq/index.html');
        assert.equal(/https?:\/\/(?:cdn|unpkg|jsdelivr|cdnjs|fonts\.googleapis)/i.test(chaptersJs), false, 'Zero external CDNs in ember-haven-chapters.js');
        assert.equal(/https?:\/\/(?:cdn|unpkg|jsdelivr|cdnjs|fonts\.googleapis)/i.test(engineJs), false, 'Zero external CDNs in ember-haven-3d.js');

        // Warm minimalist CSS tokens preserved
        for (const token of ['#FAF8F5', '#FFFFFF', '#EAE3DA', '#EA580C', '#FFF7ED']) {
            assert.ok(engineCss.includes(token), `ember-haven-3d.css must preserve warm minimalist token ${token}`);
        }
    });
});
