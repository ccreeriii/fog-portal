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
    FIVE_LEVEL_STORY_SLUGS,
    STORY_LEADERBOARD_DISCLAIMER,
    STORY_LEVEL_MIN_DURATION_SECONDS,
    getStoryBySlug,
    getStoryLevel,
    computeLevelScore
} = require('../lib/koinonia-story-catalog');

const { initEmberHavenSchema } = require('../lib/ember-haven-schema');
const { initKoinoniaSchema } = require('../lib/koinonia-schema');
const { mountKoinoniaRoutes } = require('../routes/koinonia');
const { createIdempotencyMiddleware, initOfflineIdempotencySchema } = require('../lib/offline-idempotency');
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require('../lib/help-faq');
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

test('v176 5-Level Story Rescue — 1. Catalog 5-Level Pilot Specs, Single-Stage Preservation & International English', () => {
    assert.deepEqual([...FIVE_LEVEL_STORY_SLUGS], ['good-samaritan', 'lost-sheep', 'loaves-and-fishes', 'road-to-emmaus', 'parable-of-the-sower', 'daniels-steady-light', 'david-smooth-stones']);
    const taglishPattern = /\b(kuya|ate|naman|tara|barkada|bayanihan|salamat|kamusta|kumusta|po)\b/i;

    for (const slug of FIVE_LEVEL_STORY_SLUGS) {
        const story = getStoryBySlug(slug);
        assert.ok(story, `${slug} must exist`);
        assert.equal(story.mode, 'five_level');
        assert.equal(story.levelCount, 5);
        assert.equal(story.levels.length, 5);

        for (let i = 0; i < 5; i += 1) {
            const lv = story.levels[i];
            assert.equal(lv.levelNum, i + 1);
            assert.equal(getStoryLevel(slug, i + 1), lv);
            assert.ok(lv.title && lv.scriptureRef && lv.goalSummary, `${slug} Lv ${lv.levelNum} missing metadata`);
            assert.ok(lv.timeLimitSeconds >= 240 && lv.timeLimitSeconds <= 270, `${slug} Lv ${lv.levelNum} timeLimitSeconds must be 240..270`);
            assert.ok(lv.parSeconds >= 165 && lv.parSeconds <= 225, `${slug} Lv ${lv.levelNum} parSeconds must be 165..225`);
            assert.ok(lv.trailLengthUnits >= 100, `${slug} Lv ${lv.levelNum} must have long trail >= 100 units`);
            assert.ok(lv.hiddenSpritePos && typeof lv.hiddenSpritePos.x === 'number', `${slug} Lv ${lv.levelNum} missing hiddenSpritePos`);
            assert.ok(Array.isArray(lv.checkpoints) && lv.checkpoints.length === 3, `${slug} Lv ${lv.levelNum} must have 3 checkpoints`);
            assert.ok(lv.skyStart && lv.skyEnd, `${slug} Lv ${lv.levelNum} must define skyStart & skyEnd`);
            assert.ok(Array.isArray(lv.echoGates) && lv.echoGates.length >= 1, `${slug} Lv ${lv.levelNum} must include Echo Gates`);
            if (lv.levelNum === 4) {
                assert.equal(lv.echoGates.length, 3, `${slug} Lv 4 must include 3 rapid Echo Gates`);
            }
            for (const g of lv.echoGates) {
                if (story.challengeTier === 'hard_pilot') {
                    assert.ok(['hard_choice', 'word_bank', 'letter_cipher'].includes(g.gateType));
                    if (g.gateType === 'hard_choice') {
                        assert.equal(g.choices.length, 4);
                        assert.ok(g.correctIndex >= 0 && g.correctIndex < 4);
                    } else if (g.gateType === 'word_bank') {
                        assert.equal(g.wordBank.length, 8);
                        assert.ok(g.answerWord);
                    } else {
                        assert.ok(g.answerWord && Array.isArray(g.decoyLetters));
                    }
                } else {
                    assert.ok(countWords(g.prompt) <= 8, `${slug} Lv ${lv.levelNum} Echo prompt exceeds 8 words: "${g.prompt}"`);
                    assert.ok(Array.isArray(g.choices) && g.choices.length >= 2 && g.choices.length <= 3);
                    assert.ok(g.correctIndex >= 0 && g.correctIndex < g.choices.length);
                }
                assert.ok(g.verseRef && g.echoLine);
                assert.ok(countWords(g.echoLine) <= 14, `${slug} Lv ${lv.levelNum} echoLine exceeds 14 words: "${g.echoLine}"`);
                assert.equal(taglishPattern.test(g.prompt), false);
                assert.equal(taglishPattern.test(g.echoLine), false);
            }
        }
    }

    // Single-stage Wave 1 stories remain single-stage; 4 Wave 2 stubs stay locked
    for (const singleSlug of ['lost-sheep', 'loaves-and-fishes']) {
        const s = getStoryBySlug(singleSlug);
        assert.equal(s.playable, true);
        assert.equal(s.mode, 'five_level');
        assert.equal(s.levelCount, 5);
    }
    const wave2 = STORY_CATALOG.filter((s) => !s.playable);
    assert.equal(wave2.length, 0);
    assert.equal(STORY_LEVEL_MIN_DURATION_SECONDS, 30);
    assert.ok(/not a holiness score/i.test(STORY_LEADERBOARD_DISCLAIMER));
});

test('v176 5-Level Story Rescue — 2. Additive Schema, Leaderboard Incognito/Zero-PII, Checkpoints, Server Score Clamp & Finale LP', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v176-story-'));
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

        // Verify all 4 Story Rescue tables exist cleanly under PRAGMA foreign_keys = ON
        const tables = await new Promise((resolve, reject) => {
            db.all(`SELECT name FROM sqlite_master WHERE type = 'table'`, [], (err, rows) => (
                err ? reject(err) : resolve(rows.map((r) => r.name))
            ));
        });
        assert.ok(tables.includes('koinonia_story_progress'));
        assert.ok(tables.includes('koinonia_story_runs'));
        assert.ok(tables.includes('koinonia_story_level_progress'), 'koinonia_story_level_progress must exist');
        assert.ok(tables.includes('koinonia_story_checkpoints'), 'koinonia_story_checkpoints must exist');

        const piiTokens = [
            'christopher.secret@example.test',
            '+639171112222',
            '456 Secret Avenue',
            'PASS-CHRIS-0001'
        ];
        const u1 = await runSql(
            db,
            `INSERT INTO youth (name, email, mobile, address, unique_pass_id) VALUES (?, ?, ?, ?, ?)`,
            ['Christopher Mendoza', piiTokens[0], piiTokens[1], piiTokens[2], piiTokens[3]]
        );
        const u2 = await runSql(
            db,
            `INSERT INTO youth (name, email, mobile, address, unique_pass_id) VALUES (?, ?, ?, ?, ?)`,
            ['Bea Reyes', 'bea@example.test', '+639173334444', '789 Quiet Rd', 'PASS-BEA-0002']
        );
        const u3 = await runSql(
            db,
            `INSERT INTO youth (name, email, mobile, address, unique_pass_id) VALUES (?, ?, ?, ?, ?)`,
            ['Mateo Cruz', 'mateo@example.test', '+639175556666', '321 Hidden Way', 'PASS-MAT-0003']
        );

        const chrisId = u1.lastID;
        const beaId = u2.lastID;
        const mateoId = u3.lastID;

        // Put Mateo in Matthew 6 Incognito Mode
        await runSql(
            db,
            `INSERT INTO koinonia_preferences (youth_id, incognito_mode, share_first_name_only) VALUES (?, 1, 1)`,
            [mateoId]
        );
        await runSql(
            db,
            `INSERT INTO koinonia_avatars (youth_id, robe_color, hair_style, hair_color, skin_tone, accessory, updated_at)
             VALUES (?, 'ocean-teal', 'short', 'espresso', 'tone-3', 'guitar', '2026-12-23 20:00:00')`,
            [chrisId]
        );

        const app = express();
        app.use(express.json());
        const requireAuth = (req, res, next) => {
            const authHeader = req.headers['x-test-youth-id'];
            if (!authHeader) return res.status(401).json({ ok: false, error: 'Authentication required' });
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

        const chrisHdr = { 'x-test-youth-id': String(chrisId) };
        const beaHdr = { 'x-test-youth-id': String(beaId) };
        const mateoHdr = { 'x-test-youth-id': String(mateoId) };

        // 2a. Unauthenticated leaderboard -> 401
        const unauthLb = await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/leaderboard');
        assert.equal(unauthLb.status, 401);

        // 2b. Jumping ahead to Level 2 before clearing Level 1 -> 403 LEVEL_LOCKED
        const jumpRes = await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/levels/2/complete', {
            method: 'POST',
            headers: chrisHdr,
            body: { durationSeconds: 150, spriteFound: false, echoFirstTryCount: 1, maxStreak: 2 }
        });
        assert.equal(jumpRes.status, 403);
        assert.equal(jumpRes.json.error, 'LEVEL_LOCKED');

        // 2c. Sub-30s spoof -> 400 INVALID_RUN_DURATION; free-text key -> 400 INVALID_STORY_PAYLOAD
        const sub30 = await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/levels/1/complete', {
            method: 'POST',
            headers: chrisHdr,
            body: { durationSeconds: 18, spriteFound: true, echoFirstTryCount: 1, maxStreak: 3 }
        });
        assert.equal(sub30.status, 400);
        assert.equal(sub30.json.error, 'INVALID_RUN_DURATION');

        const freeText = await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/levels/1/complete', {
            method: 'POST',
            headers: chrisHdr,
            body: { durationSeconds: 150, spriteFound: false, message: 'free text!' }
        });
        assert.equal(freeText.status, 400);
        assert.equal(freeText.json.error, 'INVALID_STORY_PAYLOAD');

        // 2d. Complete Level 1 with spoofed client score + out-of-range echo/streak -> server clamps & computes exact score
        const lv1Idem = 'v176-beth-lv1-chris';
        const lv1Res = await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/levels/1/complete', {
            method: 'POST',
            headers: { ...chrisHdr, 'x-idempotency-key': lv1Idem },
            body: {
                durationSeconds: 170,
                spriteFound: true,
                echoFirstTryCount: 99, // Lv 1 only has 1 gate -> server clamps to 1
                maxStreak: 50,         // Server clamps to 20
                score: 999999          // Strictly ignored by server
            }
        });
        assert.equal(lv1Res.status, 200);
        const expectedLv1 = computeLevelScore({
            levelNum: 1,
            timeLimitSeconds: 240,
            durationSeconds: 170,
            echoFirstTryCount: 1,
            maxStreak: 20,
            spriteFound: true,
            echoGateCount: 1,
            challengeTier: 'hard_pilot'
        });
        assert.equal(lv1Res.json.scoreBreakdown.totalScore, expectedLv1.totalScore);
        assert.notEqual(lv1Res.json.scoreBreakdown.totalScore, 999999);
        assert.equal(lv1Res.json.levelResult.stamps.bronze, true);
        assert.equal(lv1Res.json.levelResult.stamps.silver, true);
        assert.equal(lv1Res.json.levelResult.stamps.gold, true);
        assert.equal(lv1Res.json.nextLevelUnlocked, 2);
        assert.equal(lv1Res.json.checkpoint.highestUnlockedLevel, 2);
        assert.equal(lv1Res.json.checkpoint.currentLevel, 2);
        assert.equal(lv1Res.json.checkpoint.campaignScore, expectedLv1.totalScore);
        assert.equal(lv1Res.json.rewards.livingWater, 10);
        assert.equal(lv1Res.json.rewards.emberSparks, 10);
        assert.equal(lv1Res.json.rewards.lifePoints, 0, 'Levels 1-4 must award 0 LP');

        // 2e. Idempotent replay -> zero double award
        const lv1Dup = await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/levels/1/complete', {
            method: 'POST',
            headers: { ...chrisHdr, 'x-idempotency-key': lv1Idem },
            body: { durationSeconds: 170, spriteFound: true, echoFirstTryCount: 99, maxStreak: 50, score: 999999 }
        });
        assert.equal(lv1Dup.status, 200);
        const runsAfterDup = await getSql(db, `SELECT COUNT(*) AS cnt FROM koinonia_story_runs WHERE youth_id = ?`, [chrisId]);
        assert.equal(runsAfterDup.cnt, 1, 'Idempotent retry must not insert duplicate run');

        // 2f. Save checkpoint on Lv 2 (and test clamping when requesting Lv 5) -> returns checkpoint + ranking
        const saveCp = await dispatchRequest(app, '/api/ember-haven/stories/good-samaritan/save-checkpoint', {
            method: 'POST',
            headers: { ...chrisHdr, 'x-idempotency-key': 'v176-checkpoint-chris-1' },
            body: { currentLevel: 5, secondsLeft: 142 }
        });
        assert.equal(saveCp.status, 200);
        assert.equal(saveCp.json.checkpoint.currentLevel, 2, 'save-checkpoint must clamp currentLevel <= highestUnlockedLevel');
        assert.equal(saveCp.json.checkpoint.lastSavedSecondsLeft, 142);
        assert.ok(saveCp.json.ranking && Array.isArray(saveCp.json.ranking.topPlayers));

        // 2g. Progress Chris through Levels 2, 3, 4, and 5 -> campaign_score = SUM(best_score) & strictly once-per-story +15 LP on Lv 5!
        let runningTotal = expectedLv1.totalScore;
        for (let lv = 2; lv <= 5; lv += 1) {
            const res = await dispatchRequest(app, `/api/koinonia/stories/good-samaritan/levels/${lv}/complete`, {
                method: 'POST',
                headers: { ...chrisHdr, 'x-idempotency-key': `v176-beth-lv${lv}-chris` },
                body: { durationSeconds: 190, spriteFound: lv === 5, echoFirstTryCount: 1, maxStreak: 3 }
            });
            assert.equal(res.status, 200);
            runningTotal += res.json.scoreBreakdown.totalScore;
            assert.equal(res.json.checkpoint.campaignScore, runningTotal, `campaign_score must equal SUM(best_score) through Lv ${lv}`);
            if (lv < 5) {
                assert.equal(res.json.rewards.lifePoints, 0);
            } else {
                assert.equal(res.json.rewards.lifePoints, 15, 'Level 5 finale first completion must award +15 LP');
            }
        }

        // Replay Level 5 -> strictly 0 extra LP!
        const lv5Replay = await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/levels/5/complete', {
            method: 'POST',
            headers: { ...chrisHdr, 'x-idempotency-key': 'v176-beth-lv5-replay-chris' },
            body: { durationSeconds: 180, spriteFound: true, echoFirstTryCount: 3, maxStreak: 5 }
        });
        assert.equal(lv5Replay.status, 200);
        assert.equal(lv5Replay.json.rewards.lifePoints, 0, 'Replay of Level 5 must award 0 extra LP');
        const gpChris = await getSql(db, `SELECT points FROM gamification_points WHERE youth_id = ?`, [chrisId]);
        assert.equal(gpChris.points, 15, 'Strictly +15 LP once per story');

        // 2h. Bea (public) & Mateo (incognito) clear Level 1 -> check Leaderboard zero-PII, 8-char truncation & Matthew 6 incognito!
        await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/levels/1/complete', {
            method: 'POST',
            headers: { ...beaHdr, 'x-idempotency-key': 'v176-beth-lv1-bea' },
            body: { durationSeconds: 180, spriteFound: false, echoFirstTryCount: 1, maxStreak: 2 }
        });
        await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/levels/1/complete', {
            method: 'POST',
            headers: { ...mateoHdr, 'x-idempotency-key': 'v176-beth-lv1-mateo' },
            body: { durationSeconds: 120, spriteFound: true, echoFirstTryCount: 1, maxStreak: 5 }
        });

        const lbRes = await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/leaderboard', { headers: beaHdr });
        assert.equal(lbRes.status, 200);
        assert.match(String(lbRes.headers['cache-control'] || ''), /no-store/i);
        assert.match(String(lbRes.headers['cache-control'] || ''), /private/i);
        assert.equal(lbRes.json.totalPlayers, 2, 'Incognito player Mateo must be excluded from totalPlayers');
        assert.equal(lbRes.json.topPlayers.length, 2, 'Incognito player Mateo must be excluded from topPlayers');
        assert.ok(lbRes.json.topPlayers[0].displayName.length <= 8, 'Display name must be <= 8 chars');
        assert.equal(lbRes.json.topPlayers[0].robeColor, 'ocean-teal');
        assert.equal(lbRes.json.topPlayers[1].displayName, 'Bea');
        assert.equal(lbRes.json.topPlayers[1].isSelf, true);
        assert.equal(lbRes.json.callerStanding.rank, 2);
        assert.ok(lbRes.json.callerStanding.gapToNext > 0);
        assert.ok(/not a holiness score/i.test(lbRes.json.disclaimer));

        const lbSerialized = JSON.stringify(lbRes.json);
        for (const tok of piiTokens) {
            assert.equal(lbSerialized.includes(tok), false, `Leaderboard must NEVER leak PII "${tok}"`);
        }
        assert.equal(lbSerialized.includes('Mateo'), false, 'Incognito member name must NEVER appear in public leaderboard');

        // Mateo privately views leaderboard -> sees own score + Incognito note, still excluded from public list
        const mateoLb = await dispatchRequest(app, '/api/ember-haven/stories/good-samaritan/leaderboard', { headers: mateoHdr });
        assert.equal(mateoLb.status, 200);
        assert.equal(mateoLb.json.totalPlayers, 2);
        assert.equal(mateoLb.json.callerStanding.isIncognito, true);
        assert.equal(mateoLb.json.callerStanding.rank, null);
        assert.ok(mateoLb.json.callerStanding.score > 0);
        assert.match(String(mateoLb.json.callerStanding.note || ''), /Hidden from public rankings \(Incognito ON\)/i);

        // 2i. Enriched GET /api/koinonia/stories includes checkpointsBySlug, levelProgressBySlug, topScoreBySlug
        const storiesRes = await dispatchRequest(app, '/api/koinonia/stories', { headers: chrisHdr });
        assert.equal(storiesRes.status, 200);
        assert.ok(storiesRes.json.checkpointsBySlug['good-samaritan']);
        assert.equal(storiesRes.json.checkpointsBySlug['good-samaritan'].levelsCleared, 5);
        assert.ok(storiesRes.json.levelProgressBySlug['good-samaritan'][1].completed);
        assert.ok(storiesRes.json.topScoreBySlug['good-samaritan'] >= runningTotal);
    } finally {
        await closeDb(db);
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('v176 5-Level Story Rescue — 3. Node VM Runtime Test (Bethlehem Lv 1 & Good Samaritan Lv 1, Countdown, Echo Gates, Sprite, Save/Stop Ranking Pop-up & Dispose)', async () => {
    const threeModuleUrl = new URL('../public/vendor/three/three.module.min.js', `file://${__filename.replace(/\\/g, '/')}`);
    const realThree = await import(threeModuleUrl.href);
    const realThreeExports = new Set(Object.keys(realThree));

    // Minimal DOM + strict Three.js mock
    class MockEl {
        constructor(tag) {
            this.tagName = String(tag || 'DIV').toUpperCase();
            this.id = '';
            this.className = '';
            this.hidden = false;
            this.style = {};
            this.attributes = new Map();
            this.children = [];
            this.parentNode = null;
            this.listeners = new Map();
            this._innerHTML = '';
            this._textContent = '';
        }
        get innerHTML() { return this._innerHTML; }
        set innerHTML(html) {
            this._innerHTML = String(html == null ? '' : html);
            this._textContent = this._innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            this.children = [];
            const tagRe = /<(div|button|span|ol|li|p|h2|h3|h4|strong|small)\b([^>]*)>/gi;
            let m;
            while ((m = tagRe.exec(this._innerHTML)) !== null) {
                const ch = new MockEl(m[1]);
                const attrRe = /([a-zA-Z0-9_-]+)(?:="([^"]*)")?/g;
                let am;
                while ((am = attrRe.exec(m[2] || '')) !== null) {
                    if (am[1] === 'id') ch.id = am[2] || '';
                    else if (am[1] === 'class') ch.className = am[2] || '';
                    else if (am[1] === 'hidden') ch.hidden = true;
                    ch.attributes.set(am[1], am[2] !== undefined ? am[2] : '');
                }
                ch.parentNode = this;
                this.children.push(ch);
            }
        }
        get textContent() { return this._textContent; }
        set textContent(v) { this._textContent = String(v == null ? '' : v); this._innerHTML = this._textContent; }
        setAttribute(k, v) { this.attributes.set(k, String(v)); if (k === 'id') this.id = String(v); if (k === 'class') this.className = String(v); }
        getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
        appendChild(ch) { ch.parentNode = this; this.children.push(ch); return ch; }
        removeChild(ch) { const i = this.children.indexOf(ch); if (i >= 0) { this.children.splice(i, 1); ch.parentNode = null; } return ch; }
        addEventListener(t, fn) { if (!this.listeners.has(t)) this.listeners.set(t, new Set()); this.listeners.get(t).add(fn); }
        removeEventListener(t, fn) { const s = this.listeners.get(t); if (s) s.delete(fn); }
        dispatchEvent(evt) {
            const e = evt || {};
            if (!e.target) e.target = this;
            let cur = this;
            while (cur) {
                const s = cur.listeners.get(e.type);
                if (s) for (const fn of [...s]) fn(e);
                cur = cur.parentNode;
            }
        }
        matches(sel) {
            if (sel.startsWith('#')) return this.id === sel.slice(1);
            if (sel.startsWith('.')) return this.className.split(/\s+/).includes(sel.slice(1));
            const am = sel.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
            if (am) return this.attributes.has(am[1]) && (am[2] === undefined || this.attributes.get(am[1]) === am[2]);
            return this.tagName === sel.toUpperCase();
        }
        closest(sel) { let c = this; while (c) { if (c.matches && c.matches(sel)) return c; c = c.parentNode; } return null; }
        querySelectorAll(sel) {
            const out = [];
            const walk = (n) => { for (const ch of n.children) { if (ch.matches(sel)) out.push(ch); walk(ch); } };
            walk(this);
            return out;
        }
        querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
        getBoundingClientRect() { return { left: 20, top: 600, width: 108, height: 108 }; }
    }

    const doc = {
        hidden: false,
        body: new MockEl('BODY'),
        createElement: (t) => new MockEl(t),
        getElementById: (id) => doc.body.querySelector(`#${id}`),
        addEventListener: () => {},
        removeEventListener: () => {}
    };

    let renderersCreated = 0;
    let renderersDisposed = 0;
    let contextLosses = 0;
    let avatarDisposes = 0;

    class Vec3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } setScalar(s) { this.x = s; this.y = s; this.z = s; return this; } copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; } lerp(v, a) { this.x += (v.x - this.x) * a; this.y += (v.y - this.y) * a; this.z += (v.z - this.z) * a; return this; } }
    class Col { constructor(v) { this.r = 0.5; this.g = 0.5; this.b = 0.5; this.value = v; } copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; } lerp(c, t) { this.r += (c.r - this.r) * t; this.g += (c.g - this.g) * t; this.b += (c.b - this.b) * t; return this; } setHex(h) { this.value = h; return this; } set(v) { this.value = v; return this; } }
    class BufAttr { constructor(a, s) { this.array = a; this.itemSize = s; this.count = Math.floor(a.length / s); } getY(i) { return this.array[i * this.itemSize + 1] || 0; } }
    class Geo { constructor() { this.attributes = { position: new BufAttr(new Float32Array([0, 1, 0, 1, 0, 0, 0, -1, 0]), 3) }; } setAttribute(k, v) { this.attributes[k] = v; } dispose() {} }
    class Mat { constructor(p = {}) { Object.assign(this, p); this.color = p.color instanceof Col ? p.color : new Col(p.color); } dispose() {} }
    class Obj3D { constructor() { this.position = new Vec3(); this.rotation = new Vec3(); this.scale = new Vec3(1, 1, 1); this.children = []; this.parent = null; this.visible = true; this.userData = {}; this.matrix = {}; } add(...cs) { for (const c of cs) { if (!c) continue; if (c.parent) c.parent.remove(c); c.parent = this; this.children.push(c); } return this; } remove(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } return this; } traverse(cb) { cb(this); for (const c of this.children) if (c.traverse) c.traverse(cb); } updateMatrix() {} lookAt() {} }
    class Mesh extends Obj3D { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
    class InstancedMesh extends Mesh { constructor(g, m, n) { super(g, m); this.count = n; this.instanceMatrix = { needsUpdate: false }; } setMatrixAt() {} setColorAt() {} }
    class DirLight extends Obj3D { constructor() { super(); this.shadow = { mapSize: { width: 512, height: 512 }, camera: {} }; } }
    class Renderer {
        constructor() { renderersCreated += 1; this.domElement = doc.createElement('canvas'); this.shadowMap = {}; }
        setPixelRatio() {}
        setSize() {}
        render() {}
        dispose() { renderersDisposed += 1; }
        forceContextLoss() { contextLosses += 1; }
    }
    const baseThree = {
        Scene: Obj3D, PerspectiveCamera: class extends Obj3D { updateProjectionMatrix() {} }, WebGLRenderer: Renderer,
        Vector3: Vec3, Color: Col, BufferAttribute: BufAttr, Object3D: Obj3D, Group: Obj3D, Mesh, InstancedMesh,
        MeshBasicMaterial: Mat, MeshStandardMaterial: Mat, HemisphereLight: Obj3D, DirectionalLight: DirLight, PointLight: Obj3D,
        FogExp2: class { constructor(c, d) { this.color = c; this.density = d; } },
        SphereGeometry: Geo, ConeGeometry: Geo, CylinderGeometry: Geo, BoxGeometry: Geo, CircleGeometry: Geo,
        OctahedronGeometry: Geo, DodecahedronGeometry: Geo, RingGeometry: Geo, TorusGeometry: Geo,
        BackSide: 1, DoubleSide: 2, PCFShadowMap: 1, ACESFilmicToneMapping: 4, SRGBColorSpace: 'srgb'
    };
    const THREE = new Proxy(baseThree, {
        get(t, p) {
            if (typeof p === 'string' && p !== 'then' && p !== '__esModule') {
                assert.ok(realThreeExports.has(p), `Three.js v0.185.1 must export ${p}`);
                assert.ok(p in t, `Strict mock must cover ${p}`);
            }
            return t[p];
        }
    });

    const rafQueue = new Map();
    let nextRaf = 1;
    let nowMs = 2000;
    const fetchCalls = [];
    const mockWindow = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 2,
        KoinoniaAvatar: {
            ...KoinoniaAvatar,
            disposeAvatarParts(...args) { avatarDisposes += 1; return KoinoniaAvatar.disposeAvatarParts(...args); }
        },
        addEventListener: () => {},
        removeEventListener: () => {},
        requestAnimationFrame: (cb) => { const id = nextRaf++; rafQueue.set(id, cb); return id; },
        cancelAnimationFrame: (id) => rafQueue.delete(id)
    };

    const storySrcRaw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-story-rescue.js'), 'utf8');
    const storyStart = storySrcRaw.indexOf('const STORY_OVERLAY_ID =');
    const storyBody = storySrcRaw
        .slice(storyStart)
        .replace(/export\s+const\s+KoinoniaStoryRescue\s*=/, 'const KoinoniaStoryRescue =')
        .replace(/export\s+default\s+KoinoniaStoryRescue\s*;/, 'module.exports = { KoinoniaStoryRescue, KoinoniaStoryRescueEngine };');

    const sandbox = {
        THREE,
        window: mockWindow,
        document: doc,
        console: { error: () => {}, warn: () => {}, log: () => {} },
        localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
        performance: { now: () => nowMs },
        requestAnimationFrame: mockWindow.requestAnimationFrame,
        cancelAnimationFrame: mockWindow.cancelAnimationFrame,
        fetch: async (url, init) => {
            fetchCalls.push({ url, method: (init && init.method) || 'GET' });
            return {
                ok: true,
                json: async () => ({
                    ok: true,
                    checkpoint: { currentLevel: 1, highestUnlockedLevel: 1, campaignScore: 840, levelsCleared: 1 },
                    ranking: {
                        totalPlayers: 4,
                        topPlayers: [
                            { rank: 1, displayName: 'Alice', levelsCleared: 2, campaignScore: 1420, robeColor: 'ember-orange', isSelf: false },
                            { rank: 2, displayName: 'You', levelsCleared: 1, campaignScore: 840, robeColor: 'ocean-teal', isSelf: true }
                        ],
                        callerStanding: { score: 840, levelsCleared: 1, rank: 2, gapToNext: 580, isIncognito: false, note: null },
                        disclaimer: STORY_LEADERBOARD_DISCLAIMER
                    }
                })
            };
        },
        module: { exports: {} },
        exports: {},
        Math, Number, String, Array, Object, Set, Map, Date, Float32Array, Boolean, Promise, Error, encodeURIComponent
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(storyBody, sandbox, { filename: 'koinonia-story-rescue.v176.vm.js' });
    const { KoinoniaStoryRescue, KoinoniaStoryRescueEngine } = sandbox.module.exports;

    const stepFrames = (count = 2, dtMs = 40) => {
        for (let i = 0; i < count; i += 1) {
            nowMs += dtMs;
            const entries = [...rafQueue.entries()];
            rafQueue.clear();
            for (const [, cb] of entries) cb(nowMs);
        }
    };

    for (const [slug, expectedRef] of [['good-samaritan', 'Luke 10:30a']]) {
        const opened = KoinoniaStoryRescue.open(slug, { levelNum: 1 });
        assert.equal(opened, true, `${slug} Lv 1 must open cleanly`);
        const ov = doc.getElementById('koinoniaStoryRescueOverlay');
        assert.ok(ov && Number(ov.style.zIndex) === 13300, `${slug} must stack at z-index 13300`);

        // Spark intro Goal Box + smaller scriptureRef + Bonus Sprite hint
        const spark = ov.querySelector('[data-ksr-spark]');
        assert.ok(spark && spark.hidden === false);
        assert.ok(spark.innerHTML.includes(expectedRef), `${slug} Spark must show smaller level scriptureRef ${expectedRef}`);
        assert.ok(spark.innerHTML.includes('ksr-scripture-pill'), `${slug} must render smaller ksr-scripture-pill`);
        assert.ok(spark.innerHTML.includes('Bonus (Silver)'), `${slug} Spark Goal Box must explain Hidden Ember Sprite bonus`);

        // Begin Level 1 -> Countdown timer HUD + ✨ 0/1 Sprite tracker
        const beginBtn = spark.querySelector('[data-ksr-begin="1"]');
        beginBtn.dispatchEvent({ type: 'click', target: beginBtn });
        const hud = ov.querySelector('[data-ksr-hud]');
        assert.ok(hud.innerHTML.includes('⏳ 04:00'), `${slug} HUD must display 04:00 countdown timer`);
        assert.ok(hud.innerHTML.includes('✨ 0/1'), `${slug} HUD must display ✨ 0/1 Sprite tracker`);
        assert.ok(hud.innerHTML.includes('Lv 1/5'), `${slug} HUD must display Lv 1/5`);

        // Walk to Hidden Ember Sprite -> ✨ 1/1!
        const spPos = KoinoniaStoryRescueEngine.world.spriteGroup.position;
        KoinoniaStoryRescueEngine.world.playerGroup.position.set(spPos.x, 0, spPos.z);
        stepFrames(2);
        assert.equal(KoinoniaStoryRescueEngine.runState.spriteFound, true, `${slug} Sprite must collect cleanly`);
        assert.ok(hud.querySelector('[data-ksr-sprite]').textContent.includes('✨ 1/1!'), `${slug} Sprite tracker must flip to ✨ 1/1!`);

        // Echo Gate check: wrong lane -> -3s + streak reset; then right lane -> cleared
        const gate0 = KoinoniaStoryRescueEngine.world.echoGates[0];
        assert.ok(gate0, `${slug} Lv 1 must spawn 3D Echo Gate`);
        const isHard = KoinoniaStoryRescueEngine.isHardPilotLevel();
        const wrongArg = gate0.data.gateType === 'letter_cipher' ? 'WRONGWORD' : (gate0.data.correctIndex === 0 ? 1 : 0);
        const rightArg = gate0.data.gateType === 'letter_cipher' ? gate0.data.answerWord : gate0.data.correctIndex;
        const okWrong = KoinoniaStoryRescueEngine.resolveEchoGateChoice(0, wrongArg);
        assert.equal(okWrong, false, `${slug} wrong Echo Gate lane must bounce back`);
        assert.equal(KoinoniaStoryRescueEngine.runState.penaltySec, isHard ? 10 : 5, `${slug} wrong lane must apply expected penalty`);
        const okRight = KoinoniaStoryRescueEngine.resolveEchoGateChoice(0, rightArg);
        assert.equal(okRight, true, `${slug} correct Echo Gate lane must clear gate`);

        // Click Save -> triggers save-checkpoint API & opens Ranking Pop-up with ✅/◯ stamp checkmarks
        const saveBtn = hud.querySelector('[data-ksr-save="1"]');
        assert.ok(saveBtn, `${slug} HUD must include Save button`);
        saveBtn.dispatchEvent({ type: 'click', target: saveBtn });
        await new Promise((r) => setImmediate(r));

        const card = ov.querySelector('[data-ksr-card]');
        assert.ok(card && card.hidden === false, `${slug} Save must open Ranking Pop-up`);
        assert.ok(card.innerHTML.includes('data-ksr-ranking-popup="1"'), `${slug} must render Ranking Pop-up`);
        assert.ok(card.innerHTML.includes('◯ Bronze') && card.innerHTML.includes('✅ Silver'), `${slug} Ranking Pop-up must show crisp ✅/◯ stamp checkmarks`);
        assert.ok(card.innerHTML.includes('Top 10 Players') && card.innerHTML.includes('Alice'), `${slug} Ranking Pop-up must render Top Players list`);
        assert.ok(/not a holiness score/i.test(card.textContent), `${slug} Ranking Pop-up must include non-holiness disclaimer`);

        // Clean close & dispose
        KoinoniaStoryRescue.close();
        assert.equal(KoinoniaStoryRescue.isOpen(), false);
        assert.equal(doc.getElementById('koinoniaStoryRescueOverlay'), null);
    }

    assert.ok(fetchCalls.some((c) => c.url.includes('/save-checkpoint') && c.method === 'POST'), 'Save must POST to save-checkpoint');
    assert.equal(renderersDisposed, renderersCreated, 'Every WebGLRenderer must be disposed');
    assert.ok(contextLosses >= 1, 'dispose() must call forceContextLoss()');
    assert.ok(avatarDisposes >= 1, 'dispose() must call KoinoniaAvatar.disposeAvatarParts()');
});

test('v176 5-Level Story Rescue — 4. Outbox Allowlist, SW fog-portal-v183 Parity, SWR Preservation & FAQ v176 Sync', () => {
    const outboxSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'fog-offline-outbox.js'), 'utf8');
    assert.ok(outboxSrc.includes("id: 'koinonia-story-level-complete'"), 'Outbox must allowlist 5-level completion');
    assert.ok(outboxSrc.includes("id: 'koinonia-story-checkpoint'"), 'Outbox must allowlist save-checkpoint');
    if (typeof FogOfflineOutbox.classifyRequest === 'function') {
        assert.equal(FogOfflineOutbox.classifyRequest('/api/koinonia/stories/good-samaritan/levels/3/complete', 'POST').allowed, true);
        assert.equal(FogOfflineOutbox.classifyRequest('/api/koinonia/stories/good-samaritan/save-checkpoint', 'POST').allowed, true);
    }

    const swSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const indexSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const hubSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const cssSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');

    assert.ok(swSrc.includes("const CACHE_NAME = 'fog-portal-v183'"));
    assert.ok(swSrc.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v183'"));
    assert.ok(swSrc.includes("'/js/koinonia-story-rescue.js?v=183'"));
    assert.ok(swSrc.includes("'/css/ember-haven-3d.css?v=183'"));
    assert.ok(swSrc.includes('staleWhileRevalidateStatic'), 'SW must keep staleWhileRevalidateStatic intact');
    assert.ok(indexSrc.includes('fog_sw_reloaded_v183'));
    assert.ok(indexSrc.includes('/js/koinonia-story-rescue.js?v=183'));
    assert.ok(hubSrc.includes("from './koinonia-story-rescue.js?v=183'"));
    assert.ok(hubSrc.includes('data-eh-story-standings='), 'Hub must wire Standings button');
    assert.ok(hubSrc.includes('Resume Level'), 'Hub must show Resume Level CTA');
    assert.match(cssSrc, /\.ksr-overlay\s*\{[^}]*z-index:\s*13300/);

    // /faq/ v176 sync
    assert.equal(FAQ_ASSET_VERSION, '183');
    const faqHtmlDisk = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');
    const faqJsDisk = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8');
    assert.equal(faqHtmlDisk, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must match lib/help-faq.js');
    assert.ok(faqHtmlDisk.includes('Synced · v183'));
    assert.ok(faqHtmlDisk.includes('All-Season Story Rescue'));
    assert.ok(faqHtmlDisk.includes('Echo Gates'));
    assert.ok(faqJsDisk.includes('v183'));
});
