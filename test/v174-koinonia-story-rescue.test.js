'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { Duplex } = require('node:stream');
const test = require('node:test');

const express = require('express');
const sqlite3 = require('sqlite3');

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
    assert.ok(hubSrc.includes("from './koinonia-story-rescue.js?v=174'"), 'Hub must import koinonia-story-rescue.js?v=174');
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
    assert.ok(swSrc.includes("const CACHE_NAME = 'fog-portal-v174'"), 'SW must bump CACHE_NAME to fog-portal-v174');
    assert.ok(swSrc.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v174'"), 'SW must bump MEDIA_CACHE_NAME to fog-portal-media-v174');
    assert.ok(swSrc.includes("'/js/koinonia-story-rescue.js?v=174'"), 'SW must precache koinonia-story-rescue.js?v=174');
    assert.ok(swSrc.includes('staleWhileRevalidateStatic'), 'SW must preserve v173 stale-while-revalidate caching for /js/* and /css/*');
    assert.ok(swSrc.includes('isRuntimeJsOrCssPath'), 'SW must preserve isRuntimeJsOrCssPath SWR routing');
    assert.ok(indexSrc.includes('fog_sw_reloaded_v174'), 'index.html must bump reload guard to v174');
    assert.ok(indexSrc.includes('<script type="module" src="/js/koinonia-story-rescue.js?v=174"></script>'), 'index.html must link koinonia-story-rescue.js?v=174');

    // 3e. /faq/ v174 sync
    assert.equal(FAQ_ASSET_VERSION, '174');
    const faqHtmlDisk = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');
    const faqJsDisk = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8');
    assert.equal(faqHtmlDisk, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must match lib/help-faq.js render output');
    assert.ok(faqHtmlDisk.includes('Story Rescue') && faqHtmlDisk.includes('Story Treasury'), 'FAQ HTML must document Story Rescue & Story Treasury');
    assert.ok(faqHtmlDisk.includes('/css/fog-faq.css?v=174') && faqHtmlDisk.includes('/js/fog-faq.js?v=174'));
    assert.ok(faqJsDisk.includes('v174') && faqJsDisk.includes('Story Rescue'));
});
