'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { Duplex } = require('node:stream');
const test = require('node:test');
const vm = require('node:vm');

const express = require('express');
const sqlite3 = require('sqlite3');
const KoinoniaAvatar = require('../public/js/koinonia-avatar.js');

const repositoryRoot = path.resolve(__dirname, '..');

const {
    STORY_CATALOG,
    PLAYABLE_STORIES,
    PLAYABLE_STORY_SLUGS,
    STORY_PASTORAL_DISCLAIMER,
    STORY_DAILY_REPLAY_CAP,
    STORY_MIN_DURATION_SECONDS,
    STORY_MAX_DURATION_SECONDS,
    getStoryBySlug,
    getSeasonalSpotlightSlug
} = require('../lib/koinonia-story-catalog');

const { initEmberHavenSchema } = require('../lib/ember-haven-schema');
const { initKoinoniaSchema } = require('../lib/koinonia-schema');
const { mountKoinoniaRoutes } = require('../routes/koinonia');
const { createIdempotencyMiddleware, initOfflineIdempotencySchema } = require('../lib/offline-idempotency');
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require('../lib/help-faq');
const FogOfflineCache = require('../public/js/fog-offline-cache.js');
const FogOfflineOutbox = require('../public/js/fog-offline-outbox.js');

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

function closeDb(db) {
    return new Promise((resolve, reject) => {
        db.close((err) => (err ? reject(err) : resolve()));
    });
}

class MockSocket extends Duplex {
    constructor() {
        super({ highWaterMark: 4 * 1024 * 1024 });
        this.remoteAddress = '127.0.0.1';
        this.encrypted = false;
    }
    _read() {}
    _write(_chunk, _enc, cb) { cb(); }
    destroy() { return this; }
}

function dispatchRequest(app, pathname, { method = 'GET', body, headers = {} } = {}) {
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

        let payloadBuf = null;
        if (body !== undefined) {
            payloadBuf = Buffer.from(JSON.stringify(body), 'utf8');
            req.headers['content-type'] = 'application/json';
            req.headers['content-length'] = String(payloadBuf.length);
        }

        const res = new http.ServerResponse(req);
        res.assignSocket(socket);
        const chunks = [];
        const origWrite = res.write.bind(res);
        const origEnd = res.end.bind(res);

        const finish = () => {
            if (settled) return;
            settled = true;
            const buf = Buffer.concat(chunks);
            const text = buf.toString('utf8');
            let json = null;
            try { json = JSON.parse(text); } catch (_e) { json = null; }
            const hdrs = {};
            const raw = typeof res.getHeaders === 'function' ? res.getHeaders() : {};
            for (const [k, v] of Object.entries(raw)) {
                hdrs[k.toLowerCase()] = v;
            }
            resolve({ status: res.statusCode, headers: hdrs, json, text });
        };

        res.write = (chunk, enc, cb) => {
            if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, enc || 'utf8'));
            origWrite(chunk, enc, cb);
            return true;
        };
        res.end = (chunk, enc, cb) => {
            if (chunk && typeof chunk !== 'function') {
                chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, enc || 'utf8'));
            }
            const r = origEnd(chunk, enc, cb);
            finish();
            return r;
        };
        res.once('finish', finish);
        res.once('error', (err) => {
            if (!settled) { settled = true; reject(err); }
        });

        app(req, res, (err) => {
            if (!settled) {
                settled = true;
                if (err) reject(err);
                else resolve({ status: 404, headers: {}, json: null, text: '' });
            }
        });

        setImmediate(() => {
            if (payloadBuf) req.push(payloadBuf);
            req.push(null);
        });
    });
}

function countWords(str) {
    return String(str || '').trim().split(/\s+/).filter(Boolean).length;
}

test('v174 Story Rescue — 1. Catalog Integrity, Seasonal Spotlight & Pastoral English Guardrails', () => {
    assert.equal(STORY_CATALOG.length, 8, 'Catalog must contain exactly 8 stories (4 Wave 1 + 4 Wave 2)');
    assert.equal(PLAYABLE_STORIES.length, 4, 'Wave 1 must have exactly 4 playable stories');

    const expectedPlayable = ['journey-to-bethlehem', 'good-samaritan', 'lost-sheep', 'loaves-and-fishes'];
    assert.deepEqual([...PLAYABLE_STORY_SLUGS], expectedPlayable);

    const wave2 = STORY_CATALOG.filter((s) => !s.playable);
    assert.equal(wave2.length, 4, 'Must include exactly 4 Wave 2 preview stubs');
    assert.deepEqual(
        wave2.map((s) => s.slug),
        ['road-to-emmaus', 'parable-of-the-sower', 'daniels-steady-light', 'david-smooth-stones']
    );
    for (const stub of wave2) {
        assert.equal(stub.comingInWave2, true, `${stub.slug} must be flagged comingInWave2: true`);
    }

    // Seasonal spotlight check
    assert.equal(getSeasonalSpotlightSlug('2026-12-23'), 'journey-to-bethlehem');
    assert.equal(getSeasonalSpotlightSlug('2026-12-01'), 'journey-to-bethlehem');
    assert.equal(getSeasonalSpotlightSlug('2027-01-06'), 'journey-to-bethlehem');
    const julySpotlight = getSeasonalSpotlightSlug('2026-07-15');
    assert.ok(PLAYABLE_STORY_SLUGS.includes(julySpotlight), 'Non-December spotlight must be a playable Wave 1 slug');

    // Pastoral & International English guardrails (<= 8 words micro-cues, <= 14 words sparkHook, zero Taglish)
    const taglishPattern = /\b(kuya|ate|naman|tara|barkada|bayanihan|salamat|kamusta|kumusta|po)\b/i;
    for (const story of STORY_CATALOG) {
        assert.ok(story.title && story.subtitle && story.scriptureRef, `${story.slug} missing core metadata`);
        assert.ok(['christmas', 'lent', 'easter', 'ordinary'].includes(story.seasonTag));
        assert.ok(['escort_mercy', 'search_shepherd', 'gather_multiply'].includes(story.template));
        assert.ok(story.parSeconds >= 120 && story.parSeconds <= 300);
        assert.ok(countWords(story.sparkHook) <= 14, `${story.slug} sparkHook exceeds 14 words: "${story.sparkHook}"`);
        assert.ok(Array.isArray(story.microCues) && story.microCues.length >= 3);
        for (const cue of story.microCues) {
            assert.ok(countWords(cue) <= 8, `${story.slug} microCue exceeds 8 words: "${cue}"`);
            assert.equal(taglishPattern.test(cue), false, `${story.slug} microCue must be 100% International English`);
        }
        assert.ok(Array.isArray(story.zones) && story.zones.length === 3);
        for (const zone of story.zones) {
            assert.ok(countWords(zone.cue) <= 8, `${story.slug} zone cue exceeds 8 words: "${zone.cue}"`);
        }
        assert.ok(story.storyCardEcho && story.catechismEcho);
        assert.ok(Array.isArray(story.fullStorySummary) && story.fullStorySummary.length >= 3);
        assert.ok(story.skyPalette && story.hiddenSpritePos && story.rewards);
        assert.equal(taglishPattern.test(story.sparkHook), false);
        assert.equal(taglishPattern.test(story.storyCardEcho), false);
        assert.equal(taglishPattern.test(story.catechismEcho), false);
    }

    assert.equal(getStoryBySlug('journey-to-bethlehem').template, 'escort_mercy');
    assert.equal(getStoryBySlug('good-samaritan').template, 'escort_mercy');
    assert.equal(getStoryBySlug('lost-sheep').template, 'search_shepherd');
    assert.equal(getStoryBySlug('loaves-and-fishes').template, 'gather_multiply');
    assert.equal(STORY_DAILY_REPLAY_CAP, 3);
    assert.equal(STORY_MIN_DURATION_SECONDS, 25);
    assert.equal(STORY_MAX_DURATION_SECONDS, 1800);
    assert.ok(/never a holiness score/i.test(STORY_PASTORAL_DISCLAIMER));
});

test('v174 Story Rescue — 2. SQLite Migration, Authenticated APIs, Stamps, Anti-Cheat, Daily Cap & Idempotency', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v174-story-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const db = new sqlite3.Database(dbPath);

    try {
        await runSql(db, 'PRAGMA foreign_keys = ON');
        await runSql(
            db,
            `CREATE TABLE youth (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT,
                mobile TEXT,
                address TEXT,
                unique_pass_id TEXT
            )`
        );
        await runSql(
            db,
            `CREATE TABLE point_transactions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                youth_id INTEGER NOT NULL,
                type TEXT NOT NULL,
                game_name TEXT NOT NULL,
                amount INTEGER NOT NULL,
                created_at TEXT
            )`
        );
        await runSql(
            db,
            `CREATE TABLE gamification_points (
                youth_id INTEGER PRIMARY KEY,
                arcade_xp INTEGER NOT NULL DEFAULT 0,
                growth_xp INTEGER NOT NULL DEFAULT 0,
                event_xp INTEGER NOT NULL DEFAULT 0,
                points INTEGER NOT NULL DEFAULT 0,
                created_at TEXT
            )`
        );

        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        await initOfflineIdempotencySchema(db);

        // Verify additive tables exist
        const tables = await new Promise((resolve, reject) => {
            db.all(`SELECT name FROM sqlite_master WHERE type = 'table'`, [], (err, rows) => (
                err ? reject(err) : resolve(rows.map((r) => r.name))
            ));
        });
        assert.ok(tables.includes('koinonia_story_progress'), 'koinonia_story_progress table must exist');
        assert.ok(tables.includes('koinonia_story_runs'), 'koinonia_story_runs table must exist');

        const pii = {
            email: 'alice.secret@example.test',
            mobile: '+639179998888',
            address: '123 Hidden Sanctuary St',
            passId: 'PASS-SECRET-9991'
        };
        const inserted = await runSql(
            db,
            `INSERT INTO youth (name, email, mobile, address, unique_pass_id) VALUES (?, ?, ?, ?, ?)`,
            ['Alice Santos', pii.email, pii.mobile, pii.address, pii.passId]
        );
        const aliceId = inserted.lastID;

        const app = express();
        app.use(express.json());

        const requireAuth = (req, res, next) => {
            const authHeader = req.headers['x-test-youth-id'];
            if (!authHeader) {
                return res.status(401).json({ ok: false, error: 'Authentication required' });
            }
            req.auth = { youthId: Number(authHeader), userId: Number(authHeader) };
            next();
        };

        const offlineIdempotencyMiddleware = createIdempotencyMiddleware(db);

        mountKoinoniaRoutes(app, {
            db,
            requireAuth,
            offlineIdempotencyMiddleware,
            getManilaTime: () => '2026-12-23 20:00:00'
        });

        // 2a. Unauthenticated requests -> 401
        const unauthGet = await dispatchRequest(app, '/api/koinonia/stories');
        assert.equal(unauthGet.status, 401);
        const unauthPost = await dispatchRequest(app, '/api/koinonia/stories/journey-to-bethlehem/complete', {
            method: 'POST',
            body: { durationSeconds: 120, spriteFound: false, completedBeatCount: 3 }
        });
        assert.equal(unauthPost.status, 401);

        // 2b. Authenticated GET /api/koinonia/stories + alias + Cache-Control + ZERO PII
        const authHdr = { 'x-test-youth-id': String(aliceId) };
        const getRes = await dispatchRequest(app, '/api/koinonia/stories', { headers: authHdr });
        assert.equal(getRes.status, 200);
        assert.match(String(getRes.headers['cache-control'] || ''), /no-store/i);
        assert.match(String(getRes.headers['cache-control'] || ''), /private/i);
        assert.equal(getRes.json.ok, true);
        assert.equal(getRes.json.stories.length, 8);
        assert.equal(getRes.json.dailyRewardedReplaysRemaining, 3);
        assert.equal(getRes.json.dailyReplayCap, 3);
        assert.ok(/never a holiness score/i.test(getRes.json.disclaimer));
        assert.equal(getRes.json.unlockedBronzeCount, 0);

        const serializedGet = JSON.stringify(getRes.json);
        for (const token of Object.values(pii)) {
            assert.equal(serializedGet.includes(token), false, `GET /stories must NEVER leak PII "${token}"`);
        }

        const aliasGet = await dispatchRequest(app, '/api/ember-haven/stories', { headers: authHdr });
        assert.equal(aliasGet.status, 200);
        assert.equal(aliasGet.json.stories.length, 8);

        // 2c. Validation: 404 unknown, 403 Wave 2 locked, 400 sub-25s spoof, 400 free-text, 400 incomplete beats
        const notFound = await dispatchRequest(app, '/api/koinonia/stories/nonexistent-story/complete', {
            method: 'POST',
            headers: authHdr,
            body: { durationSeconds: 100, spriteFound: false, completedBeatCount: 3 }
        });
        assert.equal(notFound.status, 404);

        const lockedWave2 = await dispatchRequest(app, '/api/koinonia/stories/road-to-emmaus/complete', {
            method: 'POST',
            headers: authHdr,
            body: { durationSeconds: 100, spriteFound: false, completedBeatCount: 3 }
        });
        assert.equal(lockedWave2.status, 403);
        assert.equal(lockedWave2.json.error, 'STORY_LOCKED_WAVE2');

        const spoofShort = await dispatchRequest(app, '/api/koinonia/stories/journey-to-bethlehem/complete', {
            method: 'POST',
            headers: authHdr,
            body: { durationSeconds: 12, spriteFound: true, completedBeatCount: 3 }
        });
        assert.equal(spoofShort.status, 400);
        assert.equal(spoofShort.json.error, 'INVALID_RUN_DURATION');

        const freeTextAttempt = await dispatchRequest(app, '/api/koinonia/stories/journey-to-bethlehem/complete', {
            method: 'POST',
            headers: authHdr,
            body: { durationSeconds: 120, spriteFound: false, completedBeatCount: 3, message: 'hello world' }
        });
        assert.equal(freeTextAttempt.status, 400);
        assert.equal(freeTextAttempt.json.error, 'INVALID_STORY_PAYLOAD');

        const incompleteBeats = await dispatchRequest(app, '/api/koinonia/stories/journey-to-bethlehem/complete', {
            method: 'POST',
            headers: authHdr,
            body: { durationSeconds: 120, spriteFound: false, completedBeatCount: 2 }
        });
        assert.equal(incompleteBeats.status, 400);
        assert.equal(incompleteBeats.json.error, 'INCOMPLETE_STORY_BEATS');

        // 2d. First-ever completion of Journey to Bethlehem with Sprite + Under Par -> Bronze, Silver, Gold + 15 LP
        const idemKey1 = 'story-idem-bethlehem-first-1';
        const firstRun = await dispatchRequest(app, '/api/koinonia/stories/journey-to-bethlehem/complete', {
            method: 'POST',
            headers: { ...authHdr, 'x-idempotency-key': idemKey1 },
            body: { durationSeconds: 145, spriteFound: true, completedBeatCount: 3 }
        });
        assert.equal(firstRun.status, 200);
        assert.equal(firstRun.json.isFirstCompletion, true);
        assert.equal(firstRun.json.stamps.bronze, true);
        assert.equal(firstRun.json.stamps.silver, true);
        assert.equal(firstRun.json.stamps.gold, true);
        assert.equal(firstRun.json.rewards.livingWater, 20);
        assert.equal(firstRun.json.rewards.baseEmberSparks, 15);
        assert.equal(firstRun.json.rewards.silverBonusSparks, 10);
        assert.equal(firstRun.json.rewards.goldBonusSparks, 10);
        assert.equal(firstRun.json.rewards.emberSparks, 35);
        assert.equal(firstRun.json.rewards.lifePoints, 15);
        assert.equal(firstRun.json.dailyRewardedReplaysRemaining, 3, 'First completion does not consume replay cap');
        assert.ok(firstRun.json.storyCard && firstRun.json.storyCard.catechismEcho);

        // 2e. Idempotent replay with same X-Idempotency-Key -> zero double award!
        const dupRun = await dispatchRequest(app, '/api/koinonia/stories/journey-to-bethlehem/complete', {
            method: 'POST',
            headers: { ...authHdr, 'x-idempotency-key': idemKey1 },
            body: { durationSeconds: 145, spriteFound: true, completedBeatCount: 3 }
        });
        assert.equal(dupRun.status, 200);
        const progAfterDup = await getSql(
            db,
            `SELECT * FROM koinonia_story_progress WHERE youth_id = ? AND story_slug = ?`,
            [aliceId, 'journey-to-bethlehem']
        );
        assert.equal(progAfterDup.completions, 1, 'Idempotent retry must not increment completions');
        const gp1 = await getSql(db, `SELECT points, growth_xp FROM gamification_points WHERE youth_id = ?`, [aliceId]);
        assert.equal(gp1.points, 15, 'Strictly +15 LP awarded once');

        // 2f. Replays 1, 2, 3 -> +10 Water, +10 Sparks, 0 LP; Replay 4 -> 0 Water, 0 Sparks, 0 LP (cap 3/day)
        for (let r = 1; r <= 3; r += 1) {
            const rep = await dispatchRequest(app, '/api/ember-haven/stories/journey-to-bethlehem/complete', {
                method: 'POST',
                headers: { ...authHdr, 'x-idempotency-key': `story-idem-bethlehem-replay-${r}` },
                body: { durationSeconds: 160 - r * 5, spriteFound: true, completedBeatCount: 3 }
            });
            assert.equal(rep.status, 200);
            assert.equal(rep.json.isFirstCompletion, false);
            assert.equal(rep.json.rewards.livingWater, 10);
            assert.equal(rep.json.rewards.emberSparks, 10, 'No duplicate Silver/Gold spark bonus on replay');
            assert.equal(rep.json.rewards.lifePoints, 0, 'Zero LP on replay');
            assert.equal(rep.json.dailyRewardedReplaysRemaining, 3 - r);
        }

        const rep4 = await dispatchRequest(app, '/api/koinonia/stories/journey-to-bethlehem/complete', {
            method: 'POST',
            headers: { ...authHdr, 'x-idempotency-key': 'story-idem-bethlehem-replay-4' },
            body: { durationSeconds: 130, spriteFound: true, completedBeatCount: 3 }
        });
        assert.equal(rep4.status, 200);
        assert.equal(rep4.json.rewards.dailyReplayCapReached, true);
        assert.equal(rep4.json.rewards.livingWater, 0);
        assert.equal(rep4.json.rewards.emberSparks, 0);
        assert.equal(rep4.json.rewards.lifePoints, 0);
        assert.equal(rep4.json.progress.completions, 5);
        assert.equal(rep4.json.progress.bestSeconds, 130);

        // 2g. Second distinct story (lost-sheep): first-time completion still earns strictly once-per-story +15 LP!
        const sheep1 = await dispatchRequest(app, '/api/koinonia/stories/lost-sheep/complete', {
            method: 'POST',
            headers: { ...authHdr, 'x-idempotency-key': 'story-idem-lost-sheep-first-1' },
            body: { durationSeconds: 220, spriteFound: false, completedBeatCount: 3 }
        });
        assert.equal(sheep1.status, 200);
        assert.equal(sheep1.json.isFirstCompletion, true);
        assert.equal(sheep1.json.stamps.bronze, true);
        assert.equal(sheep1.json.stamps.silver, false);
        assert.equal(sheep1.json.stamps.gold, false);
        assert.equal(sheep1.json.rewards.livingWater, 20);
        assert.equal(sheep1.json.rewards.emberSparks, 15);
        assert.equal(sheep1.json.rewards.lifePoints, 15);

        const gp2 = await getSql(db, `SELECT points FROM gamification_points WHERE youth_id = ?`, [aliceId]);
        assert.equal(gp2.points, 30, 'Total LP = 15 (Bethlehem) + 15 (Lost Sheep)');

        // Verify GET /stories now reflects unlocked stamp counts
        const getAfter = await dispatchRequest(app, '/api/koinonia/stories', { headers: authHdr });
        assert.equal(getAfter.json.unlockedBronzeCount, 2);
        assert.equal(getAfter.json.unlockedSilverCount, 1);
        assert.equal(getAfter.json.unlockedGoldCount, 1);
        assert.equal(getAfter.json.dailyRewardedReplaysRemaining, 0);
    } finally {
        await closeDb(db);
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('v174 Story Rescue — 3. Offline Allowlists, 3D Engine Hygiene, Hub Parity, SW v174 SWR & FAQ Sync', () => {
    // 3a. Offline Read Cache & Outbox allowlists
    const cacheCheck = FogOfflineCache.classifyRequest('/api/koinonia/stories', 'GET', 42);
    assert.equal(cacheCheck.allowed, true, 'GET /api/koinonia/stories must be allowlisted in FogOfflineCache');
    const cacheAliasCheck = FogOfflineCache.classifyRequest('/api/ember-haven/stories', 'GET', 42);
    assert.equal(cacheAliasCheck.allowed, true, 'GET /api/ember-haven/stories alias must be allowlisted');

    const outboxSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'fog-offline-outbox.js'), 'utf8');
    assert.ok(outboxSrc.includes("id: 'koinonia-story-complete'"), 'FogOfflineOutbox must allowlist Story Rescue completions');
    if (typeof FogOfflineOutbox.classifyRequest === 'function') {
        const outCheck = FogOfflineOutbox.classifyRequest('/api/koinonia/stories/journey-to-bethlehem/complete', 'POST');
        assert.equal(outCheck.allowed, true, 'POST /api/koinonia/stories/:slug/complete must be allowlisted in outbox');
    }

    // 3b. 3D Story Rescue Engine hygiene
    const storyEngineSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-story-rescue.js'), 'utf8');
    assert.ok(storyEngineSrc.includes("from '/vendor/three/three.module.min.js'"), 'Must use vendored Three.js only');
    assert.equal(/https?:\/\/(?:cdn|unpkg|jsdelivr|cdnjs)/i.test(storyEngineSrc), false, 'Zero external CDN URLs allowed');
    assert.equal(storyEngineSrc.includes('preserveDrawingBuffer: true'), false, 'Must NEVER enable preserveDrawingBuffer: true');
    assert.ok(storyEngineSrc.includes('window.KoinoniaAvatar'), 'Must reuse window.KoinoniaAvatar');
    assert.ok(storyEngineSrc.includes('buildAvatarParts'), 'Must call buildAvatarParts');
    assert.ok(storyEngineSrc.includes('disposeAvatarParts'), 'Must call disposeAvatarParts on teardown');
    assert.ok(storyEngineSrc.includes("savedAvatarConfig.accessory === 'guitar'"), 'Must honor guitar back clearance & lantern mirror');
    assert.ok(storyEngineSrc.includes('InstancedMesh'), 'Must use InstancedMesh for props/sheep/crowds');
    assert.ok(storyEngineSrc.includes('dispose()'), 'Must expose full dispose() lifecycle');
    assert.equal(/<textarea\b|<input\b/i.test(storyEngineSrc), false, 'Zero unrestricted free-text inputs allowed');

    // 3c. Koinonia Hub integration & 5-icon topbar guardrail
    const hubSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    assert.ok(hubSrc.includes("from './koinonia-story-rescue.js?v=176'"), 'Hub must import koinonia-story-rescue.js?v=176');
    assert.ok(hubSrc.includes('id="ehRescueModeModal"'), 'Hub must render #ehRescueModeModal chooser');
    assert.ok(hubSrc.includes('id="ehStoryTreasuryModal"'), 'Hub must render #ehStoryTreasuryModal album');
    assert.ok(hubSrc.includes('enterDailyRescue()'), 'Existing 90s Daily Lantern Rescue must stay intact');

    // Verify sanctuary topbar strictly remains at 5 icon buttons
    const topbarStart = hubSrc.indexOf('<div class="eh-topbar__actions">', hubSrc.indexOf('eh-brand-pill--trigger'));
    const topbarEnd = hubSrc.indexOf('</div>', topbarStart);
    const topbarButtons = (hubSrc.slice(topbarStart, topbarEnd).match(/<button\b/g) || []).length;
    assert.equal(topbarButtons, 5, 'Koinonia top bar must stay strictly at 5 icons');

    // 3d. SW v174 + SWR + precache parity & index.html
    const swSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const indexSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    assert.ok(swSrc.includes("const CACHE_NAME = 'fog-portal-v176'"), 'SW must bump CACHE_NAME to fog-portal-v176');
    assert.ok(swSrc.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v176'"), 'SW must bump MEDIA_CACHE_NAME to fog-portal-media-v176');
    assert.ok(swSrc.includes("'/js/koinonia-story-rescue.js?v=176'"), 'SW must precache koinonia-story-rescue.js?v=176');
    assert.ok(swSrc.includes('staleWhileRevalidateStatic'), 'SW must preserve v173 stale-while-revalidate caching for /js/* and /css/*');
    assert.ok(swSrc.includes('isRuntimeJsOrCssPath'), 'SW must preserve isRuntimeJsOrCssPath SWR routing');
    assert.ok(indexSrc.includes('fog_sw_reloaded_v176'), 'index.html must bump reload guard to v174');
    assert.ok(indexSrc.includes('<script type="module" src="/js/koinonia-story-rescue.js?v=176"></script>'), 'index.html must link koinonia-story-rescue.js?v=176');

    // 3e. /faq/ v174 sync
    assert.equal(FAQ_ASSET_VERSION, '176');
    const faqHtmlDisk = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');
    const faqJsDisk = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8');
    assert.equal(faqHtmlDisk, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must match lib/help-faq.js render output');
    assert.ok(faqHtmlDisk.includes('Story Rescue') && faqHtmlDisk.includes('Story Treasury'), 'FAQ HTML must document Story Rescue & Story Treasury');
    assert.ok(faqHtmlDisk.includes('/css/fog-faq.css?v=176') && faqHtmlDisk.includes('/js/fog-faq.js?v=176'));
    assert.ok(faqJsDisk.includes('v176') && faqJsDisk.includes('Story Rescue'));
});

// ============================================================================
// 4. Real End-to-End Node VM Runtime Test: Delegated Click -> Module Load ->
//    KoinoniaStoryRescue.open() -> Spark Intro & Goal Box -> 3D Loop (All 4
//    Wave 1 Slugs, Three.js v0.185.1 checks) -> Clean Dispose & Error Toast
// ============================================================================
function createStoryRuntimeDom() {
    class MockElement {
        constructor(tagName, ownerDocument) {
            this.tagName = String(tagName || 'DIV').toUpperCase();
            this.ownerDocument = ownerDocument;
            this.id = '';
            this.className = '';
            this.hidden = false;
            this.disabled = false;
            this.style = {};
            this.attributes = new Map();
            this.children = [];
            this.parentNode = null;
            this.listeners = new Map();
            this._innerHTML = '';
            this._textContent = '';
            const self = this;
            this.classList = {
                add(...cls) {
                    const set = new Set(self.className.split(/\s+/).filter(Boolean));
                    for (const c of cls) if (c) set.add(c);
                    self.className = [...set].join(' ');
                },
                remove(...cls) {
                    const set = new Set(self.className.split(/\s+/).filter(Boolean));
                    for (const c of cls) set.delete(c);
                    self.className = [...set].join(' ');
                },
                toggle(c, force) {
                    const set = new Set(self.className.split(/\s+/).filter(Boolean));
                    const want = force === undefined ? !set.has(c) : Boolean(force);
                    if (want) set.add(c);
                    else set.delete(c);
                    self.className = [...set].join(' ');
                    return want;
                },
                contains(c) {
                    return self.className.split(/\s+/).includes(c);
                }
            };
        }

        get innerHTML() {
            return this._innerHTML;
        }

        set innerHTML(html) {
            this._innerHTML = String(html == null ? '' : html);
            this._textContent = this._innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            this.children = [];
            // Parse key interactive & diagnostic elements from rendered HTML for real selector/click fidelity
            const tagRe = /<(div|button|article|span|ol|p|h2|h3|h4)\b([^>]*)>/gi;
            let m;
            while ((m = tagRe.exec(this._innerHTML)) !== null) {
                const child = new MockElement(m[1], this.ownerDocument);
                const attrStr = m[2] || '';
                const attrRe = /([a-zA-Z0-9_-]+)(?:="([^"]*)")?/g;
                let am;
                while ((am = attrRe.exec(attrStr)) !== null) {
                    const name = am[1];
                    const val = am[2] !== undefined ? am[2] : '';
                    if (name === 'id') child.id = val;
                    else if (name === 'class') child.className = val;
                    else if (name === 'hidden') child.hidden = true;
                    else if (name === 'disabled') child.disabled = true;
                    child.attributes.set(name, val);
                }
                child.parentNode = this;
                this.children.push(child);
            }
        }

        get textContent() {
            return this._textContent;
        }

        set textContent(val) {
            this._textContent = String(val == null ? '' : val);
            this._innerHTML = this._textContent;
        }

        setAttribute(name, value) {
            const val = String(value);
            this.attributes.set(name, val);
            if (name === 'id') this.id = val;
            if (name === 'class') this.className = val;
        }

        getAttribute(name) {
            if (name === 'id' && this.id) return this.id;
            if (name === 'class' && this.className) return this.className;
            return this.attributes.has(name) ? this.attributes.get(name) : null;
        }

        hasAttribute(name) {
            return this.attributes.has(name) || (name === 'id' && Boolean(this.id));
        }

        appendChild(child) {
            if (!child) return child;
            if (child.parentNode && child.parentNode !== this) {
                child.parentNode.removeChild(child);
            }
            child.parentNode = this;
            this.children.push(child);
            return child;
        }

        removeChild(child) {
            const idx = this.children.indexOf(child);
            if (idx >= 0) {
                this.children.splice(idx, 1);
                child.parentNode = null;
            }
            return child;
        }

        addEventListener(type, fn) {
            if (!this.listeners.has(type)) this.listeners.set(type, new Set());
            this.listeners.get(type).add(fn);
        }

        removeEventListener(type, fn) {
            const set = this.listeners.get(type);
            if (set) set.delete(fn);
        }

        dispatchEvent(event) {
            const evt = event || {};
            if (!evt.target) evt.target = this;
            if (typeof evt.preventDefault !== 'function') evt.preventDefault = () => {};
            let cur = this;
            while (cur) {
                const set = cur.listeners.get(evt.type);
                if (set) {
                    for (const fn of [...set]) {
                        fn(evt);
                    }
                }
                cur = cur.parentNode;
            }
        }

        matches(selector) {
            const sel = String(selector || '').trim();
            if (!sel) return false;
            if (sel.startsWith('#')) {
                return this.id === sel.slice(1);
            }
            if (sel.startsWith('.')) {
                const cls = sel.slice(1);
                return this.className.split(/\s+/).includes(cls);
            }
            const attrMatch = sel.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
            if (attrMatch) {
                const key = attrMatch[1];
                const expected = attrMatch[2];
                if (!this.attributes.has(key)) return false;
                return expected === undefined ? true : this.attributes.get(key) === expected;
            }
            return this.tagName === sel.toUpperCase();
        }

        closest(selector) {
            let cur = this;
            while (cur) {
                if (typeof cur.matches === 'function' && cur.matches(selector)) return cur;
                cur = cur.parentNode;
            }
            return null;
        }

        querySelector(selector) {
            const all = this.querySelectorAll(selector);
            return all.length > 0 ? all[0] : null;
        }

        querySelectorAll(selector) {
            const results = [];
            const visit = (node) => {
                for (let i = 0; i < node.children.length; i += 1) {
                    const ch = node.children[i];
                    if (ch.matches(selector)) results.push(ch);
                    visit(ch);
                }
            };
            visit(this);
            return results;
        }

        getBoundingClientRect() {
            return { left: 20, top: 600, width: 108, height: 108 };
        }
    }

    const docListeners = new Map();
    const document = {
        hidden: false,
        activeElement: null,
        body: null,
        createElement(tag) {
            return new MockElement(tag, document);
        },
        getElementById(id) {
            return document.body ? document.body.querySelector(`#${id}`) : null;
        },
        querySelector(sel) {
            return document.body ? document.body.querySelector(sel) : null;
        },
        addEventListener(type, fn) {
            if (!docListeners.has(type)) docListeners.set(type, new Set());
            docListeners.get(type).add(fn);
        },
        removeEventListener(type, fn) {
            const set = docListeners.get(type);
            if (set) set.delete(fn);
        },
        dispatchEvent(evt) {
            const set = docListeners.get(evt.type);
            if (set) {
                for (const fn of [...set]) fn(evt);
            }
        }
    };
    document.body = new MockElement('BODY', document);
    document.body.classList = {
        _set: new Set(),
        add(c) { this._set.add(c); },
        remove(c) { this._set.delete(c); },
        contains(c) { return this._set.has(c); }
    };

    return { document, MockElement };
}

function createStrictThreeMock(realThreeExports, mockDocument, options = {}) {
    const stats = {
        renderersCreated: 0,
        renderersDisposed: 0,
        contextLossesForced: 0,
        rendererOptions: [],
        pixelRatios: [],
        renderCalls: 0,
        geometriesCreated: 0,
        geometriesDisposed: 0,
        materialsCreated: 0,
        materialsDisposed: 0
    };

    function assertExported(sym) {
        if (!realThreeExports.has(sym)) {
            throw new Error(`Three.js v0.185.1 compatibility error: "${sym}" is not exported`);
        }
    }

    class Vector3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        setScalar(s) { this.x = s; this.y = s; this.z = s; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        lerp(v, a) {
            this.x += (v.x - this.x) * a;
            this.y += (v.y - this.y) * a;
            this.z += (v.z - this.z) * a;
            return this;
        }
    }

    class Color {
        constructor(v) { this.r = 0.5; this.g = 0.5; this.b = 0.5; this.value = v; }
        copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; }
        lerp(c, t) {
            this.r += (c.r - this.r) * t;
            this.g += (c.g - this.g) * t;
            this.b += (c.b - this.b) * t;
            return this;
        }
        setHex(hex) { this.value = hex; return this; }
        set(v) { this.value = v; return this; }
    }

    class BufferAttribute {
        constructor(array, itemSize) {
            this.array = array;
            this.itemSize = itemSize;
            this.count = Math.floor(array.length / itemSize);
        }
        getY(i) { return this.array[i * this.itemSize + 1] || 0; }
    }

    class BaseGeometry {
        constructor(type) {
            this.type = type;
            this.disposed = false;
            this.attributes = {
                position: new BufferAttribute(new Float32Array([0, 1, 0, 1, 0, 0, 0, -1, 0]), 3)
            };
            stats.geometriesCreated += 1;
        }
        setAttribute(name, attr) { this.attributes[name] = attr; }
        dispose() {
            if (!this.disposed) {
                this.disposed = true;
                stats.geometriesDisposed += 1;
            }
        }
    }

    class BaseMaterial {
        constructor(params = {}) {
            Object.assign(this, params);
            this.color = params.color instanceof Color ? params.color : new Color(params.color);
            this.disposed = false;
            stats.materialsCreated += 1;
        }
        dispose() {
            if (!this.disposed) {
                this.disposed = true;
                stats.materialsDisposed += 1;
            }
        }
    }

    class Object3D {
        constructor() {
            this.name = '';
            this.position = new Vector3();
            this.rotation = new Vector3();
            this.scale = new Vector3(1, 1, 1);
            this.children = [];
            this.parent = null;
            this.visible = true;
            this.userData = {};
            this.matrix = {};
        }
        add(child) {
            if (!child) return this;
            if (child.parent) child.parent.remove(child);
            child.parent = this;
            this.children.push(child);
            return this;
        }
        remove(child) {
            const idx = this.children.indexOf(child);
            if (idx >= 0) {
                this.children.splice(idx, 1);
                child.parent = null;
            }
            return this;
        }
        traverse(cb) {
            cb(this);
            for (let i = 0; i < this.children.length; i += 1) {
                if (this.children[i] && typeof this.children[i].traverse === 'function') {
                    this.children[i].traverse(cb);
                }
            }
        }
        updateMatrix() {}
        lookAt() {}
    }

    class Group extends Object3D {}
    class Scene extends Object3D {}
    class PerspectiveCamera extends Object3D {
        constructor(fov, aspect, near, far) {
            super();
            this.fov = fov;
            this.aspect = aspect;
            this.near = near;
            this.far = far;
        }
        updateProjectionMatrix() {}
    }
    class Mesh extends Object3D {
        constructor(geometry, material) {
            super();
            this.geometry = geometry;
            this.material = material;
        }
    }
    class InstancedMesh extends Mesh {
        constructor(geometry, material, count) {
            super(geometry, material);
            this.count = count;
            this.instanceMatrix = { needsUpdate: false };
            this.instanceColor = { needsUpdate: false };
            this._matrices = [];
            this._colors = [];
        }
        setMatrixAt(i, m) { this._matrices[i] = m; }
        setColorAt(i, c) { this._colors[i] = c; }
    }
    class HemisphereLight extends Object3D {}
    class DirectionalLight extends Object3D {
        constructor() {
            super();
            this.shadow = {
                mapSize: { width: 512, height: 512 },
                camera: { near: 1, far: 50, left: -10, right: 10, top: 10, bottom: -10 }
            };
        }
    }
    class PointLight extends Object3D {}
    class FogExp2 {
        constructor(color, density) { this.color = color; this.density = density; }
    }

    class WebGLRenderer {
        constructor(params = {}) {
            if (options.failRenderer && options.failRenderer()) {
                throw new Error('Simulated WebGL context creation failure');
            }
            stats.renderersCreated += 1;
            stats.rendererOptions.push(params);
            this.domElement = mockDocument.createElement('canvas');
            this.shadowMap = { enabled: false, type: null };
            this.toneMapping = null;
            this.toneMappingExposure = 1;
            this.outputColorSpace = null;
        }
        setPixelRatio(r) { stats.pixelRatios.push(r); }
        setSize(w, h) { this._size = { w, h }; }
        render() { stats.renderCalls += 1; }
        dispose() { stats.renderersDisposed += 1; }
        forceContextLoss() { stats.contextLossesForced += 1; }
    }

    const base = {
        REVISION: '185',
        Scene,
        PerspectiveCamera,
        WebGLRenderer,
        Vector3,
        Color,
        BufferAttribute,
        Object3D,
        Group,
        Mesh,
        InstancedMesh,
        MeshBasicMaterial: BaseMaterial,
        MeshStandardMaterial: BaseMaterial,
        HemisphereLight,
        DirectionalLight,
        PointLight,
        FogExp2,
        SphereGeometry: class extends BaseGeometry { constructor() { super('SphereGeometry'); } },
        ConeGeometry: class extends BaseGeometry { constructor() { super('ConeGeometry'); } },
        CylinderGeometry: class extends BaseGeometry { constructor() { super('CylinderGeometry'); } },
        BoxGeometry: class extends BaseGeometry { constructor() { super('BoxGeometry'); } },
        CircleGeometry: class extends BaseGeometry { constructor() { super('CircleGeometry'); } },
        OctahedronGeometry: class extends BaseGeometry { constructor() { super('OctahedronGeometry'); } },
        DodecahedronGeometry: class extends BaseGeometry { constructor() { super('DodecahedronGeometry'); } },
        RingGeometry: class extends BaseGeometry { constructor() { super('RingGeometry'); } },
        TorusGeometry: class extends BaseGeometry { constructor() { super('TorusGeometry'); } },
        BackSide: 1,
        DoubleSide: 2,
        PCFShadowMap: 1,
        ACESFilmicToneMapping: 4,
        SRGBColorSpace: 'srgb'
    };

    const THREE = new Proxy(base, {
        get(target, prop) {
            if (typeof prop === 'string' && prop !== 'then' && prop !== '__esModule') {
                assertExported(prop);
                if (!(prop in target)) {
                    throw new Error(`Mock THREE missing handler for "${prop}"`);
                }
            }
            return target[prop];
        }
    });

    return { THREE, stats };
}

test('v174 Story Rescue — 4. End-to-End Node VM Runtime Launch Chain, z-index Stacking, Goal UX, All 4 Wave 1 Slugs & Error Toast', async () => {
    // 4a. Verify real CSS overlay stacking order (.ksr-overlay strictly above .eh-overlay)
    const cssSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    const ehZMatch = cssSrc.match(/\.eh-overlay\s*\{[^}]*z-index\s*:\s*(\d+)/);
    const ksZMatch = cssSrc.match(/\.ks-overlay\s*\{[^}]*z-index\s*:\s*(\d+)/);
    const ksrZMatch = cssSrc.match(/\.ksr-overlay\s*\{[^}]*z-index\s*:\s*(\d+)/);
    assert.ok(ehZMatch && ksZMatch && ksrZMatch, 'CSS must define z-index for .eh-overlay, .ks-overlay, and .ksr-overlay');
    const ehZ = Number(ehZMatch[1]);
    const ksrZ = Number(ksrZMatch[1]);
    assert.ok(
        ksrZ > ehZ,
        `.ksr-overlay z-index (${ksrZ}) MUST be strictly higher than .eh-overlay (${ehZ}) so Story Rescue mounts visibly above Burning Bush`
    );
    const ksrBlock = cssSrc.match(/\.ksr-overlay\s*\{([^}]*)\}/);
    assert.ok(ksrBlock && !/display\s*:\s*none/i.test(ksrBlock[1]), '.ksr-overlay must not default to display: none');

    // 4b. Inspect genuine vendored Three.js v0.185.1 exports for strict runtime compatibility checks
    const threeModuleUrl = new URL('../public/vendor/three/three.module.min.js', `file://${__filename.replace(/\\/g, '/')}`);
    const realThree = await import(threeModuleUrl.href);
    assert.equal(String(realThree.REVISION), '185', 'Vendored Three.js must be r185 (v0.185.1)');
    const realThreeExports = new Set(Object.keys(realThree));

    // 4c. Boot shared DOM + strict Three.js mock + real KoinoniaAvatar + real Story Rescue + real EmberHavenEngine
    const { document } = createStoryRuntimeDom();
    let failNextRenderer = false;
    const { THREE, stats } = createStrictThreeMock(realThreeExports, document, {
        failRenderer: () => failNextRenderer
    });

    let avatarBuilds = 0;
    let avatarDisposes = 0;
    const trackedAvatar = {
        ...KoinoniaAvatar,
        buildAvatarParts(...args) {
            avatarBuilds += 1;
            return KoinoniaAvatar.buildAvatarParts(...args);
        },
        disposeAvatarParts(...args) {
            avatarDisposes += 1;
            return KoinoniaAvatar.disposeAvatarParts(...args);
        }
    };

    const windowListeners = new Map();
    const rafQueue = new Map();
    let nextRafId = 1;
    let nowMs = 1000;
    const errorLogs = [];

    const mockWindow = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 3, // Forces DPR clamp verification (<= 2 standard, <= 1.25 eco)
        KoinoniaAvatar: trackedAvatar,
        addEventListener(type, fn) {
            if (!windowListeners.has(type)) windowListeners.set(type, new Set());
            windowListeners.get(type).add(fn);
        },
        removeEventListener(type, fn) {
            const set = windowListeners.get(type);
            if (set) set.delete(fn);
        },
        dispatchEvent(evt) {
            const set = windowListeners.get(evt.type);
            if (set) {
                for (const fn of [...set]) fn(evt);
            }
        },
        requestAnimationFrame(cb) {
            const id = nextRafId++;
            rafQueue.set(id, cb);
            return id;
        },
        cancelAnimationFrame(id) {
            rafQueue.delete(id);
        }
    };

    const stepRafFrames = (count = 3, dtMs = 32) => {
        for (let f = 0; f < count; f += 1) {
            nowMs += dtMs;
            const entries = [...rafQueue.entries()];
            rafQueue.clear();
            for (const [, cb] of entries) {
                cb(nowMs);
            }
        }
    };

    const mockConsole = {
        error: (...args) => errorLogs.push(args),
        warn: () => {},
        log: () => {}
    };

    // Load real public/js/koinonia-story-rescue.js into VM
    const storySrcRaw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-story-rescue.js'), 'utf8');
    const storyStart = storySrcRaw.indexOf('const STORY_OVERLAY_ID =');
    assert.ok(storyStart > 0, 'koinonia-story-rescue.js must declare STORY_OVERLAY_ID');
    const storyBody = storySrcRaw
        .slice(storyStart)
        .replace(/export\s+const\s+KoinoniaStoryRescue\s*=/, 'const KoinoniaStoryRescue =')
        .replace(/export\s+default\s+KoinoniaStoryRescue\s*;/, 'module.exports = { KoinoniaStoryRescue, KoinoniaStoryRescueEngine };');

    const storySandbox = {
        THREE,
        window: mockWindow,
        document,
        console: mockConsole,
        localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
        performance: { now: () => nowMs },
        requestAnimationFrame: mockWindow.requestAnimationFrame,
        cancelAnimationFrame: mockWindow.cancelAnimationFrame,
        fetch: async () => ({ ok: true, json: async () => ({ ok: true }) }),
        module: { exports: {} },
        exports: {},
        Math, Number, String, Array, Object, Set, Map, Date, Float32Array, Boolean, Promise, Error, encodeURIComponent
    };
    storySandbox.globalThis = storySandbox;
    vm.runInNewContext(storyBody, storySandbox, { filename: 'koinonia-story-rescue.vm.js' });
    const { KoinoniaStoryRescue, KoinoniaStoryRescueEngine } = storySandbox.module.exports;
    assert.equal(typeof KoinoniaStoryRescue.open, 'function');
    assert.equal(mockWindow.KoinoniaStoryRescue, KoinoniaStoryRescue);

    // Load real public/js/ember-haven-3d.js wired directly to the real KoinoniaStoryRescue module
    const hubSrcRaw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const hubStart = hubSrcRaw.indexOf('const TREE_STAGE_THRESHOLDS =');
    assert.ok(hubStart > 0, 'ember-haven-3d.js must declare TREE_STAGE_THRESHOLDS');
    const hubBody = hubSrcRaw.slice(hubStart) + '\nmodule.exports = { EmberHavenEngine };';

    const noop = () => {};
    const hubSandbox = {
        THREE,
        ALPHA_YOUTH_CHAPTERS_FALLBACK: [],
        buildSanctuaryRelicsGroup: noop,
        updateSanctuaryRelics: noop,
        createChapterStage: noop,
        DEFAULT_ARCHIPELAGO_PLACES: [],
        getDistrictChipLabel: (p) => (p && p.name) || '',
        createArchipelagoWorld: noop,
        syncArchipelagoLandmarks: noop,
        updateArchipelagoWorld: noop,
        pickArchipelagoLandmark: noop,
        flyCameraToPlace: noop,
        updateArchipelagoCamera: noop,
        CAMERA_MIN_RADIUS: 8,
        CAMERA_MAX_RADIUS: 28,
        formatAvatarFirstName: (s) => String(s || 'Friend'),
        buildBurningBushCenterpiece: noop,
        buildCampfireSeatingCircle: noop,
        CAMPFIRE_SEAT_COUNT: 12,
        pickCampfireSeat: noop,
        createPilgrimAvatar: noop,
        createReactionFloatSprite: noop,
        createPlayerWalkerController: noop,
        previewLocalAvatar: noop,
        setAvatarPreviewYawOffset: noop,
        startWalkToPlace: noop,
        startWalkToSeat: noop,
        startWalkToPoint: noop,
        stepFreeRoamWalker: noop,
        createOuterCrowdManager: noop,
        updatePlayerWalk: noop,
        composeKoinoniaPostcard: noop,
        KoinoniaSports: { isOpen: () => false, close: noop },
        KoinoniaStoryRescue,
        KoinoniaAvatar: trackedAvatar,
        window: mockWindow,
        document,
        console: mockConsole,
        navigator: { onLine: true },
        localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
        performance: { now: () => nowMs },
        Intl,
        fetch: async () => ({ ok: false, json: async () => null }),
        setTimeout,
        clearTimeout,
        requestAnimationFrame: mockWindow.requestAnimationFrame,
        cancelAnimationFrame: mockWindow.cancelAnimationFrame,
        module: { exports: {} },
        exports: {},
        Math, Number, String, Array, Object, Set, Map, Date, Float32Array, Boolean, Promise, Error, parseInt, isFinite, encodeURIComponent
    };
    hubSandbox.globalThis = hubSandbox;
    vm.runInNewContext(hubBody, hubSandbox, { filename: 'ember-haven-3d.vm.js' });
    const { EmberHavenEngine } = hubSandbox.module.exports;

    // Initialize Sanctuary state, overlay & delegated listeners (mimicking open Koinonia session)
    EmberHavenEngine.isOpenFlag = true;
    EmberHavenEngine.mode = 'sanctuary';
    EmberHavenEngine.webglAvailable = true;
    EmberHavenEngine.state = {
        profile: { streak_days: 3, ember_sparks: 45, lantern_level: 2 },
        sanctuary: { tree_stage: 3, community_water_total: 420, next_stage_water: 600, stage_progress_pct: 70 },
        blessings: { remainingToday: 3, receivedToday: [] },
        wateredToday: false,
        unlockedRelics: []
    };
    EmberHavenEngine.avatarState.saved = {
        robeColor: 'ocean-teal',
        hairStyle: 'cap',
        hairColor: 'espresso',
        skinTone: 'tone-3',
        accessory: 'guitar'
    };
    EmberHavenEngine.ensureOverlayDOM();
    EmberHavenEngine.overlayEl.hidden = false;
    EmberHavenEngine.renderHUD();
    assert.ok(EmberHavenEngine.hudEl.querySelector('[data-eh-toast-region]'), 'Sanctuary HUD must render toast region');
    EmberHavenEngine.bindGlobalListeners();
    EmberHavenEngine.startLoop();
    assert.ok(EmberHavenEngine.rafId !== null, 'Sanctuary loop must be active before launch');

    // 4d. Click "Play Journey to Bethlehem" inside #ehRescueModeModal (using pre-fetch partial storyState!)
    EmberHavenEngine.openRescueModeModal();
    const bethBtn = EmberHavenEngine.sheetEl.querySelector('[data-eh-story-play="journey-to-bethlehem"]');
    assert.ok(bethBtn, '#ehRescueModeModal must render Play Journey to Bethlehem button');
    bethBtn.dispatchEvent({ type: 'click', target: bethBtn });

    assert.equal(KoinoniaStoryRescue.isOpen(), true, 'Clicking Play Journey to Bethlehem must open Story Rescue');
    assert.equal(EmberHavenEngine.sheetEl.hidden, true, 'Chooser modal must close cleanly');
    assert.equal(EmberHavenEngine.rafId, null, 'Sanctuary rAF loop must pause while Story Rescue runs');

    const ksrOverlay = document.getElementById('koinoniaStoryRescueOverlay');
    assert.ok(ksrOverlay, 'Story Rescue overlay must mount in document.body');
    assert.equal(ksrOverlay.hidden, false, 'Story Rescue overlay must be visible (not hidden)');
    assert.notEqual(ksrOverlay.style.display, 'none', 'Story Rescue overlay must not be display: none');
    assert.ok(
        Number(ksrOverlay.style.zIndex) > ehZ,
        `Runtime inline zIndex (${ksrOverlay.style.zIndex}) must exceed Sanctuary .eh-overlay (${ehZ})`
    );
    assert.ok(avatarBuilds >= 1, 'Story Rescue must reuse window.KoinoniaAvatar.buildAvatarParts');
    assert.equal(stats.rendererOptions[stats.rendererOptions.length - 1].preserveDrawingBuffer, undefined, 'Must never set preserveDrawingBuffer');
    assert.ok(stats.pixelRatios[stats.pixelRatios.length - 1] <= 2, 'Standard DPR must clamp <= 2');

    // Verify Spark Intro + Goal Box + Begin Journey are visibly rendered
    const sparkEl = ksrOverlay.querySelector('[data-ksr-spark]');
    assert.ok(sparkEl && sparkEl.hidden === false, 'Spark Intro must be visible on Frame 1');
    assert.ok(sparkEl.innerHTML.includes('Journey to Bethlehem'), 'Spark Intro must display story title');
    assert.ok(sparkEl.innerHTML.includes('Luke 2:1–7'), 'Spark Intro must display scripture reference');
    assert.ok(sparkEl.querySelector('[data-ksr-goal-box="1"]'), 'Spark Intro must display explicit Goal Box');
    assert.ok(/Goal:/i.test(sparkEl.textContent), 'Goal Box must state Goal clearly');
    const beginBtn = sparkEl.querySelector('[data-ksr-begin="1"]');
    assert.ok(beginBtn, 'Spark Intro must expose Begin Journey button');

    // Step frames during Spark Intro (proves missing hiddenSpritePos on pre-fetch storyState does NOT throw!)
    stepRafFrames(3);
    assert.ok(KoinoniaStoryRescueEngine.world.targetBeaconGroup, 'Scene must include bright vertical golden beacon pillar');
    assert.equal(KoinoniaStoryRescueEngine.world.pathRings.length, 3, 'Scene must include glowing path rings');

    // Click Begin Journey -> enter playable 3D loop
    beginBtn.dispatchEvent({ type: 'click', target: beginBtn });
    assert.equal(sparkEl.hidden, true, 'Spark Intro must hide once journey begins');
    const hudEl = ksrOverlay.querySelector('[data-ksr-hud]');
    const objectivePill = hudEl.querySelector('[data-ksr-objective="1"]');
    assert.ok(objectivePill, 'In-game HUD must show persistent Objective Pill');
    assert.ok(/Step 1\/3/.test(hudEl.textContent), 'Objective Pill must show Step 1/3');
    stepRafFrames(4);
    assert.ok(stats.renderCalls >= 5, '3D renderer must actively render frames in playable loop');

    // Press Escape -> must close ONLY Story Rescue, NEVER all of Koinonia
    mockWindow.dispatchEvent({ type: 'keydown', code: 'Escape', preventDefault: noop });
    assert.equal(KoinoniaStoryRescue.isOpen(), false, 'Escape must close Story Rescue');
    assert.equal(EmberHavenEngine.isOpenFlag, true, 'Escape inside Story Rescue must NOT close Koinonia Sanctuary');
    assert.equal(document.getElementById('koinoniaStoryRescueOverlay'), null, 'Overlay must be removed on close/dispose');
    assert.ok(EmberHavenEngine.rafId !== null, 'Sanctuary loop must resume after Story Rescue closes');
    assert.ok(stats.contextLossesForced >= 1, 'disposeRenderer must forceContextLoss to release mobile WebGL context');
    assert.ok(avatarDisposes >= 1, 'dispose must call KoinoniaAvatar.disposeAvatarParts');

    // 4e. Click Good Samaritan inside #ehStoryTreasuryModal through real delegated handler
    EmberHavenEngine.renderStoryTreasuryModal();
    const samBtn = EmberHavenEngine.sheetEl.querySelector('[data-eh-story-play="good-samaritan"]');
    assert.ok(samBtn, '#ehStoryTreasuryModal must render Good Samaritan play button');
    samBtn.dispatchEvent({ type: 'click', target: samBtn });
    assert.equal(KoinoniaStoryRescue.isOpen(), true, 'Clicking Good Samaritan must open Story Rescue');
    const samOverlay = document.getElementById('koinoniaStoryRescueOverlay');
    assert.ok(samOverlay && samOverlay.querySelector('[data-ksr-spark]').innerHTML.includes('The Good Samaritan'));
    assert.ok(samOverlay.querySelector('[data-ksr-goal-box="1"]'), 'Good Samaritan must display Goal Box');
    const samBegin = samOverlay.querySelector('[data-ksr-begin="1"]');
    samBegin.dispatchEvent({ type: 'click', target: samBegin });
    assert.ok(/Step 1\/3/.test(samOverlay.querySelector('[data-ksr-hud]').textContent), 'Good Samaritan HUD must show Step 1/3');
    stepRafFrames(3);
    const samClose = samOverlay.querySelector('[data-ksr-close="1"]');
    samClose.dispatchEvent({ type: 'click', target: samClose });
    // v176: Stopping a 5-level story mid-run opens the Ranking Pop-up; closing from the pop-up exits cleanly
    const samPopup = samOverlay.querySelector('[data-ksr-card]');
    assert.ok(samPopup && samPopup.hidden === false, 'Stopping Good Samaritan mid-level must show Ranking Pop-up');
    const samPopupClose = samPopup.querySelector('[data-ksr-close="1"]');
    assert.ok(samPopupClose, 'Ranking Pop-up must include close button');
    samPopupClose.dispatchEvent({ type: 'click', target: samPopupClose });
    assert.equal(KoinoniaStoryRescue.isOpen(), false, 'Close button must exit Good Samaritan cleanly');
    assert.ok(EmberHavenEngine.rafId !== null, 'Sanctuary loop must restore after closing Good Samaritan');

    // 4f. Verify ALL 4 Wave 1 slugs survive Spark -> playable 3D loop -> context action -> clean dispose (with Eco DPR <= 1.25 check)
    EmberHavenEngine.uiPrefs.graphicsMode = 'eco';
    const expectedActionLabels = {
        'journey-to-bethlehem': 'Guide',
        'good-samaritan': 'Guide',
        'lost-sheep': 'Listen',
        'loaves-and-fishes': 'Share'
    };
    for (const slug of ['journey-to-bethlehem', 'good-samaritan', 'lost-sheep', 'loaves-and-fishes']) {
        EmberHavenEngine.launchStoryRescue(slug);
        assert.equal(KoinoniaStoryRescue.isOpen(), true, `${slug} must open cleanly`);
        assert.ok(stats.pixelRatios[stats.pixelRatios.length - 1] <= 1.25, `${slug} Eco mode must clamp DPR <= 1.25`);
        const ov = document.getElementById('koinoniaStoryRescueOverlay');
        assert.ok(ov && ov.hidden === false, `${slug} overlay must be mounted and visible`);
        assert.ok(ov.querySelector('[data-ksr-goal-box="1"]'), `${slug} Spark Intro must show Goal Box`);
        const bBtn = ov.querySelector('[data-ksr-begin="1"]');
        bBtn.dispatchEvent({ type: 'click', target: bBtn });
        const hud = ov.querySelector('[data-ksr-hud]');
        assert.ok(hud.querySelector('[data-ksr-objective="1"]'), `${slug} must show live Objective Pill`);
        assert.ok(
            hud.textContent.includes(expectedActionLabels[slug]),
            `${slug} must render contextual action "${expectedActionLabels[slug]}"`
        );
        const actionBtn = hud.querySelector('[data-ksr-action="1"]');
        assert.ok(actionBtn, `${slug} must render contextual action button`);
        actionBtn.dispatchEvent({ type: 'click', target: actionBtn });
        stepRafFrames(4);
        KoinoniaStoryRescue.close();
        assert.equal(KoinoniaStoryRescue.isOpen(), false, `${slug} must close cleanly`);
        assert.equal(document.getElementById('koinoniaStoryRescueOverlay'), null, `${slug} must remove overlay on dispose`);
        assert.ok(EmberHavenEngine.rafId !== null, `${slug} close must restore Sanctuary rAF loop`);
    }

    // 4g. Forced open() failure must log console.error('[StoryRescue]', err), restore Sanctuary loop & show visible error toast!
    errorLogs.length = 0;
    failNextRenderer = true;
    EmberHavenEngine.openRescueModeModal();
    const failBtn = EmberHavenEngine.sheetEl.querySelector('[data-eh-story-play="journey-to-bethlehem"]');
    failBtn.dispatchEvent({ type: 'click', target: failBtn });
    failNextRenderer = false;

    assert.equal(KoinoniaStoryRescue.isOpen(), false, 'Failed open() must not leave Story Rescue marked open');
    assert.equal(document.getElementById('koinoniaStoryRescueOverlay'), null, 'Failed open() must cleanly dispose half-mounted overlay');
    assert.ok(EmberHavenEngine.rafId !== null, 'Failed open() must resume Sanctuary loop instead of freezing Burning Bush');
    assert.ok(
        errorLogs.some((entry) => entry[0] === '[StoryRescue]'),
        'Failed open() must log console.error("[StoryRescue]", err)'
    );
    const toastRegion = EmberHavenEngine.hudEl.querySelector('[data-eh-toast-region]');
    assert.ok(
        toastRegion && /Could not start Story Rescue/i.test(toastRegion.innerHTML),
        'Failed open() must display a visible error toast in Koinonia instead of silently failing'
    );

    // Final cleanup
    EmberHavenEngine.close();
    assert.equal(stats.renderersDisposed, stats.renderersCreated, 'Every created WebGLRenderer must be disposed');
});
