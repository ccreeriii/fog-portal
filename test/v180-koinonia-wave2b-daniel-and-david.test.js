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
const FogOfflineOutbox = require('../public/js/fog-offline-outbox.js');

const repositoryRoot = path.resolve(__dirname, '..');

const {
    STORY_CATALOG,
    PLAYABLE_STORIES,
    COMING_SOON_STORIES,
    PLAYABLE_STORY_SLUGS,
    FIVE_LEVEL_STORY_SLUGS,
    EVERGREEN_FEATURED_SLUGS,
    SAMARITAN_LEVELS,
    LOST_SHEEP_LEVELS,
    LOAVES_AND_FISHES_LEVELS,
    EMMAUS_LEVELS,
    SOWER_LEVELS,
    DANIEL_LEVELS,
    DAVID_LEVELS,
    getStoryBySlug,
    getStoryLevel,
    computeLevelScore,
    getFeaturedStorySlug,
    getSeasonalSpotlightSlug
} = require('../lib/koinonia-story-catalog');

const { initEmberHavenSchema } = require('../lib/ember-haven-schema');
const { initKoinoniaSchema } = require('../lib/koinonia-schema');
const { mountKoinoniaRoutes } = require('../routes/koinonia');
const { createIdempotencyMiddleware, initOfflineIdempotencySchema } = require('../lib/offline-idempotency');
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require('../lib/help-faq');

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

test('v180 Wave 2B Dioramas — 1. 35 Unique Diorama Worlds Across All 7 Playable Stories, 0 Locked Stubs, Zero Bethlehem/Christmas Text & 7-Story Evergreen Rotation', () => {
    const expectedPlayable = [
        'good-samaritan',
        'lost-sheep',
        'loaves-and-fishes',
        'road-to-emmaus',
        'parable-of-the-sower',
        'daniels-steady-light',
        'david-smooth-stones'
    ];
    assert.deepEqual([...PLAYABLE_STORY_SLUGS], expectedPlayable);
    assert.deepEqual([...FIVE_LEVEL_STORY_SLUGS], expectedPlayable);
    assert.deepEqual([...EVERGREEN_FEATURED_SLUGS], expectedPlayable);
    assert.equal(PLAYABLE_STORIES.length, 7);
    assert.equal(COMING_SOON_STORIES.length, 0);
    assert.equal(STORY_CATALOG.filter((s) => !s.playable).length, 0);
    assert.equal(SAMARITAN_LEVELS.length, 5);
    assert.equal(LOST_SHEEP_LEVELS.length, 5);
    assert.equal(LOAVES_AND_FISHES_LEVELS.length, 5);
    assert.equal(EMMAUS_LEVELS.length, 5);
    assert.equal(SOWER_LEVELS.length, 5);
    assert.equal(DANIEL_LEVELS.length, 5);
    assert.equal(DAVID_LEVELS.length, 5);

    const expectedDioramasByStory = {
        'good-samaritan': [
            'market_shop_interior',
            'canyon_ambush',
            'forest_bridge',
            'courtyard_wings',
            'inn_interior_finale'
        ],
        'lost-sheep': [
            'sheepfold_yard',
            'hillside_terraces',
            'misty_thicket_search',
            'cliff_cave_alcoves',
            'village_feast_return'
        ],
        'loaves-and-fishes': [
            'lakeside_shore_gathering',
            'hillside_market_supplies',
            'amphitheater_seating',
            'sharing_lanes_courtyard',
            'twelve_baskets_finale'
        ],
        'road-to-emmaus': [
            'emmaus_gate_departure',
            'emmaus_waystone_path',
            'emmaus_scroll_terrace',
            'emmaus_dusk_crossroad',
            'emmaus_hearth_table'
        ],
        'parable-of-the-sower': [
            'sower_field_shed',
            'sower_footpath_edges',
            'sower_rocky_terrace',
            'sower_thorn_patch',
            'sower_harvest_barn'
        ],
        'daniels-steady-light': [
            'daniel_scroll_courtroom',
            'daniel_window_chamber',
            'daniel_palace_courtyard',
            'daniel_stone_den',
            'daniel_dawn_ascent'
        ],
        'david-smooth-stones': [
            'david_pasture_camp',
            'david_armor_tent',
            'david_valley_brook',
            'david_echo_ridge',
            'david_valley_victory'
        ]
    };

    const allDioramaTypes = new Set();
    for (const [slug, expectedList] of Object.entries(expectedDioramasByStory)) {
        const story = getStoryBySlug(slug);
        assert.ok(story, `${slug} must exist`);
        assert.equal(story.playable, true);
        assert.equal(story.archived, false);
        assert.equal(story.comingInWave2, false);
        assert.equal(story.seasonTag, 'all_season');
        assert.equal(story.mode, 'five_level');
        assert.equal(story.levelCount, 5);

        for (let i = 0; i < 5; i += 1) {
            const lv = getStoryLevel(slug, i + 1);
            assert.ok(lv, `${slug} Lv ${i + 1} must resolve`);
            assert.equal(lv.dioramaType, expectedList[i], `${slug} Lv ${i + 1} dioramaType mismatch`);
            allDioramaTypes.add(lv.dioramaType);
            assert.equal(lv.lanternCharges, 3);
            assert.ok(lv.timeLimitSeconds >= 240 && lv.timeLimitSeconds <= 270);
            assert.ok(lv.parSeconds >= 165 && lv.parSeconds <= 220);
            assert.ok(Array.isArray(lv.objectives) && lv.objectives.length === 4, `${slug} Lv ${i + 1} must define 4 sequential objectives`);
            assert.ok(Array.isArray(lv.bonusRelics) && lv.bonusRelics.length >= 2, `${slug} Lv ${i + 1} must define bonusRelics`);
            assert.ok(Array.isArray(lv.hazards) && lv.hazards.length >= 2, `${slug} Lv ${i + 1} must define hazards`);
            assert.ok(lv.hiddenSpritePos && typeof lv.hiddenSpritePos.x === 'number');
            assert.ok(Array.isArray(lv.checkpoints) && lv.checkpoints.length === 3);
            assert.ok(Array.isArray(lv.echoGates) && lv.echoGates.length >= 1);
            assert.ok(lv.skyStart && lv.skyEnd);
        }
    }
    assert.equal(allDioramaTypes.size, 35, 'All 35 levels across all 7 active stories must use 35 genuinely unique dioramaType values');

    // David Lv 1 uses Shepherd's Pasture (zero Bethlehem / Christmas in active catalog, UI, or FAQ!)
    assert.ok(getStoryLevel('david-smooth-stones', 1).title.includes("Shepherd's Pasture"));
    assert.equal(/bethlehem|christmas/i.test(JSON.stringify(STORY_CATALOG)), false, 'Active catalog must never contain Bethlehem or Christmas');
    const hubSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');
    const faqJs = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8');
    assert.equal(/bethlehem|christmas/i.test(hubSrc), false, 'Hub UI must never contain Bethlehem or Christmas');
    assert.equal(/bethlehem|christmas/i.test(faqHtml), false, 'FAQ HTML must never contain Bethlehem or Christmas');
    assert.equal(/bethlehem|christmas/i.test(faqJs), false, 'FAQ JS must never contain Bethlehem or Christmas');

    // David Lv 3 & Lv 5 must define the 5 Virtue Stones (Trust, Calm, Truth, Brave, Humble)
    for (const lvNum of [3, 5]) {
        const lv = getStoryLevel('david-smooth-stones', lvNum);
        assert.deepEqual(
            lv.supplies.map((s) => s.virtue),
            ['Trust', 'Calm', 'Truth', 'Brave', 'Humble'],
            `David Lv ${lvNum} must define 5 Virtue Stones in exact order`
        );
    }

    // Archived Bethlehem metadata remains preserved internally for 403 STORY_ARCHIVED
    const archivedBeth = getStoryBySlug('journey-to-bethlehem');
    assert.ok(archivedBeth && archivedBeth.playable === false && archivedBeth.archived === true);

    // Featured spotlight rotates strictly across ALL 7 evergreen stories and never returns Bethlehem
    const rotated = new Set();
    for (const d of ['2026-01-05', '2026-02-05', '2026-03-05', '2026-04-05', '2026-05-05', '2026-06-05', '2026-07-05', '2026-12-25']) {
        const slug = getFeaturedStorySlug(d);
        assert.equal(getSeasonalSpotlightSlug(d), slug);
        assert.ok(EVERGREEN_FEATURED_SLUGS.includes(slug));
        assert.notEqual(slug, 'journey-to-bethlehem');
        rotated.add(slug);
    }
    assert.equal(rotated.size, 7, 'getFeaturedStorySlug must rotate across all 7 active evergreen stories');

    // Outbox allowlists both daniels-steady-light and david-smooth-stones 5-level endpoints
    if (typeof FogOfflineOutbox.classifyRequest === 'function') {
        for (const slug of ['daniels-steady-light', 'david-smooth-stones']) {
            assert.equal(FogOfflineOutbox.classifyRequest(`/api/koinonia/stories/${slug}/save-checkpoint`, 'POST').allowed, true);
            assert.equal(FogOfflineOutbox.classifyRequest(`/api/koinonia/stories/${slug}/levels/1/complete`, 'POST').allowed, true);
            assert.equal(FogOfflineOutbox.classifyRequest(`/api/koinonia/stories/${slug}/levels/5/complete`, 'POST').allowed, true);
        }
    }
});

test('v180 Wave 2B Dioramas — 2. Backend API Roundtrip on Daniel & David (Checkpoints, LEVEL_LOCKED, Combo/Relics/Zero-Hit Score, Once-Per-Story +15 LP & Incognito)', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v180-story-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const db = new sqlite3.Database(dbPath);

    try {
        await runSql(db, 'PRAGMA foreign_keys = ON');
        await runSql(db, `CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT, mobile TEXT, address TEXT, unique_pass_id TEXT)`);
        await runSql(db, `CREATE TABLE point_transactions (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER NOT NULL, type TEXT NOT NULL, game_name TEXT NOT NULL, amount INTEGER NOT NULL, created_at TEXT)`);
        await runSql(db, `CREATE TABLE gamification_points (youth_id INTEGER PRIMARY KEY, arcade_xp INTEGER NOT NULL DEFAULT 0, growth_xp INTEGER NOT NULL DEFAULT 0, event_xp INTEGER NOT NULL DEFAULT 0, points INTEGER NOT NULL DEFAULT 0, created_at TEXT)`);

        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        await initOfflineIdempotencySchema(db);

        const u1 = await runSql(db, `INSERT INTO youth (name, email) VALUES (?, ?)`, ['Miriam Cruz', 'miriam@secret.test']);
        const u2 = await runSql(db, `INSERT INTO youth (name, email) VALUES (?, ?)`, ['Gabriel Quiet', 'gabriel@secret.test']);
        const miriamId = u1.lastID;
        const gabrielId = u2.lastID;

        await runSql(
            db,
            `INSERT INTO koinonia_preferences (youth_id, incognito_mode, share_first_name_only) VALUES (?, 1, 1)`,
            [gabrielId]
        );

        const app = express();
        app.use(express.json());
        const requireAuth = (req, res, next) => {
            const id = req.headers['x-test-youth-id'];
            if (!id) return res.status(401).json({ ok: false, error: 'Auth required' });
            req.auth = { youthId: Number(id), userId: Number(id) };
            next();
        };
        const offlineIdempotencyMiddleware = createIdempotencyMiddleware(db);
        mountKoinoniaRoutes(app, {
            db,
            requireAuth,
            offlineIdempotencyMiddleware,
            getManilaTime: () => '2026-12-25 18:30:00'
        });

        const miriamHdr = { 'x-test-youth-id': String(miriamId) };
        const gabrielHdr = { 'x-test-youth-id': String(gabrielId) };

        // Archived Bethlehem still returns 403 STORY_ARCHIVED
        const archRes = await dispatchRequest(app, '/api/koinonia/stories/journey-to-bethlehem/levels/1/complete', {
            method: 'POST',
            headers: miriamHdr,
            body: { durationSeconds: 140 }
        });
        assert.equal(archRes.status, 403);
        assert.equal(archRes.json.error, 'STORY_ARCHIVED');

        // GET /api/koinonia/stories returns 5-level metadata for ALL 7 active stories & maxPlayableStamps = 21
        const catRes = await dispatchRequest(app, '/api/koinonia/stories', { headers: miriamHdr });
        assert.equal(catRes.status, 200);
        assert.equal(catRes.headers['cache-control'], 'no-store, private');
        assert.equal(catRes.json.stampCounts.maxPlayableStamps, 21);
        for (const slug of PLAYABLE_STORY_SLUGS) {
            const item = catRes.json.stories.find((s) => s.slug === slug);
            assert.ok(item && item.mode === 'five_level' && item.levels.length === 5, `${slug} must return 5 enriched levels`);
            assert.ok(catRes.json.checkpointsBySlug[slug]);
            assert.ok(catRes.json.levelProgressBySlug[slug]);
        }

        // Exercise full 5-level roundtrip on BOTH daniels-steady-light and david-smooth-stones
        let expectedTotalLp = 0;
        for (const slug of ['daniels-steady-light', 'david-smooth-stones']) {
            // Level 2 before Level 1 -> 403 LEVEL_LOCKED
            const locked = await dispatchRequest(app, `/api/koinonia/stories/${slug}/levels/2/complete`, {
                method: 'POST',
                headers: miriamHdr,
                body: { durationSeconds: 150 }
            });
            assert.equal(locked.status, 403);
            assert.equal(locked.json.error, 'LEVEL_LOCKED');

            // Sub-30s spoof -> 400 INVALID_RUN_DURATION
            const spoof = await dispatchRequest(app, `/api/koinonia/stories/${slug}/levels/1/complete`, {
                method: 'POST',
                headers: miriamHdr,
                body: { durationSeconds: 14 }
            });
            assert.equal(spoof.status, 400);
            assert.equal(spoof.json.error, 'INVALID_RUN_DURATION');

            // Complete Level 1 with maxCombo=4, bonusRelicsFound=2, zeroHitClear=true, spriteFound=true
            const lv1Meta = getStoryLevel(slug, 1);
            const lv1 = await dispatchRequest(app, `/api/koinonia/stories/${slug}/levels/1/complete`, {
                method: 'POST',
                headers: miriamHdr,
                body: {
                    durationSeconds: 150,
                    spriteFound: true,
                    echoFirstTryCount: lv1Meta.echoGates.length,
                    maxStreak: 5,
                    maxCombo: 4,
                    bonusRelicsFound: 2,
                    zeroHitClear: true
                }
            });
            assert.equal(lv1.status, 200);
            assert.equal(lv1.headers['cache-control'], 'no-store, private');
            assert.equal(lv1.json.nextLevelUnlocked, 2);
            assert.equal(lv1.json.checkpoint.highestUnlockedLevel, 2);
            assert.equal(lv1.json.rewards.lifePoints, 0, `${slug} Lv 1 must NOT award finale LP yet`);

            const expectedScore = computeLevelScore({
                levelNum: 1,
                timeLimitSeconds: lv1Meta.timeLimitSeconds,
                durationSeconds: 150,
                echoFirstTryCount: lv1Meta.echoGates.length,
                maxStreak: 5,
                spriteFound: true,
                echoGateCount: lv1Meta.echoGates.length,
                maxCombo: 4,
                bonusRelicsFound: 2,
                maxBonusRelics: lv1Meta.bonusRelics.length,
                zeroHitClear: true,
                challengeTier: 'hard_pilot'
            });
            assert.equal(lv1.json.scoreBreakdown.totalScore, expectedScore.totalScore);
            assert.equal(lv1.json.scoreBreakdown.comboBonus, 225);
            assert.equal(lv1.json.scoreBreakdown.relicBonus, 120);
            assert.equal(lv1.json.scoreBreakdown.zeroHitBonus, 100);

            // Save mid-level checkpoint clamps currentLevel <= highestUnlockedLevel (2)
            const cpRes = await dispatchRequest(app, `/api/koinonia/stories/${slug}/save-checkpoint`, {
                method: 'POST',
                headers: miriamHdr,
                body: { currentLevel: 5 }
            });
            assert.equal(cpRes.status, 200);
            assert.equal(cpRes.json.checkpoint.currentLevel, 2);
            assert.ok(cpRes.json.ranking && Array.isArray(cpRes.json.ranking.topPlayers));

            // Clear Levels 2..5 -> Level 5 awards strictly once-per-story +15 LP
            for (let lvNum = 2; lvNum <= 5; lvNum += 1) {
                const res = await dispatchRequest(app, `/api/koinonia/stories/${slug}/levels/${lvNum}/complete`, {
                    method: 'POST',
                    headers: miriamHdr,
                    body: {
                        durationSeconds: 165,
                        spriteFound: true,
                        echoFirstTryCount: getStoryLevel(slug, lvNum).echoGates.length,
                        maxStreak: 4,
                        maxCombo: 3,
                        bonusRelicsFound: 1,
                        zeroHitClear: true
                    }
                });
                assert.equal(res.status, 200, `${slug} Lv ${lvNum} must succeed`);
                if (lvNum < 5) {
                    assert.equal(res.json.rewards.lifePoints, 0);
                } else {
                    assert.equal(res.json.rewards.lifePoints, 15, `${slug} Level 5 must grant strictly once-per-story +15 LP`);
                    expectedTotalLp += 15;
                }
            }

            // Replaying Level 5 awards 0 additional LP (zero LP farming!)
            const replay5 = await dispatchRequest(app, `/api/koinonia/stories/${slug}/levels/5/complete`, {
                method: 'POST',
                headers: miriamHdr,
                body: { durationSeconds: 155, spriteFound: false, echoFirstTryCount: 1, maxStreak: 2 }
            });
            assert.equal(replay5.status, 200);
            assert.equal(replay5.json.rewards.lifePoints, 0, `${slug} Lv 5 replay must grant 0 LP`);

            // Matthew 6 Incognito player completes Level 1 -> excluded from public leaderboard
            const incogLv1 = await dispatchRequest(app, `/api/koinonia/stories/${slug}/levels/1/complete`, {
                method: 'POST',
                headers: gabrielHdr,
                body: { durationSeconds: 140, spriteFound: true, echoFirstTryCount: 1, maxStreak: 3, maxCombo: 4, bonusRelicsFound: 2, zeroHitClear: true }
            });
            assert.equal(incogLv1.status, 200);
            assert.equal(incogLv1.json.ranking.callerStanding.isIncognito, true);

            const lbRes = await dispatchRequest(app, `/api/koinonia/stories/${slug}/leaderboard`, { headers: miriamHdr });
            assert.equal(lbRes.status, 200);
            assert.equal(lbRes.headers['cache-control'], 'no-store, private');
            assert.ok(lbRes.json.topPlayers.some((p) => p.displayName === 'Miriam'));
            assert.equal(lbRes.json.topPlayers.some((p) => /Gabriel/i.test(p.displayName)), false, 'Incognito player must be excluded from public leaderboard');
            assert.equal(lbRes.text.includes('secret.test'), false, 'Zero PII email leakage');
            assert.equal(lbRes.text.includes('Cruz'), false, 'Zero last name leakage');
        }

        const gpRow = await getSql(db, `SELECT points FROM gamification_points WHERE youth_id = ?`, [miriamId]);
        assert.equal(gpRow && gpRow.points, expectedTotalLp, 'Miriam must earn strictly +30 LP (+15 Daniel + +15 David)');
    } finally {
        await closeDb(db);
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('v180 Wave 2B Dioramas — 3. Node VM Runtime: All 10 Builders, Prayer Pulse Freeze, Rolling Seal Stone, 5 Virtue Stones + Courage Pulse Barrier Shatter, Non-Teleport Gates & Hub Modals', async () => {
    const realThreeExports = new Set();
    for (const file of ['three.module.min.js', 'three.core.min.js']) {
        const fp = path.join(repositoryRoot, 'public', 'vendor', 'three', file);
        if (!fs.existsSync(fp)) continue;
        const src = fs.readFileSync(fp, 'utf8');
        for (const m of src.matchAll(/export\{([^}]+)\}/g)) {
            for (const part of m[1].split(',')) {
                const seg = part.trim().split(/\s+as\s+/);
                realThreeExports.add((seg[1] || seg[0]).trim());
            }
        }
    }
    assert.ok(realThreeExports.size > 50, 'Vendored Three.js v0.185.1 bundle must be readable');

    class MockEl {
        constructor(tag, docRef) {
            this.tagName = String(tag || 'DIV').toUpperCase();
            this.ownerDocument = docRef;
            this.id = '';
            this.className = '';
            this.style = {};
            this.dataset = {};
            this.attributes = new Map();
            this.children = [];
            this.parentNode = null;
            this.hidden = false;
            this.disabled = false;
            this._innerHTML = '';
            this._textContent = '';
            this.listeners = new Map();
            this.classList = {
                add: (...cls) => {
                    const s = new Set(this.className.split(/\s+/).filter(Boolean));
                    for (const c of cls) s.add(c);
                    this.className = [...s].join(' ');
                },
                remove: (...cls) => {
                    const s = new Set(this.className.split(/\s+/).filter(Boolean));
                    for (const c of cls) s.delete(c);
                    this.className = [...s].join(' ');
                },
                contains: (c) => this.className.split(/\s+/).includes(c)
            };
        }
        setAttribute(k, v) {
            const val = String(v);
            this.attributes.set(k, val);
            if (k === 'id') this.id = val;
            if (k === 'class') this.className = val;
            if (k.startsWith('data-')) {
                const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
                this.dataset[camel] = val;
            }
        }
        getAttribute(k) {
            if (k === 'id') return this.id || null;
            if (k === 'class') return this.className || null;
            return this.attributes.has(k) ? this.attributes.get(k) : null;
        }
        appendChild(ch) {
            ch.parentNode = this;
            this.children.push(ch);
            return ch;
        }
        removeChild(ch) {
            const idx = this.children.indexOf(ch);
            if (idx >= 0) this.children.splice(idx, 1);
            if (ch) ch.parentNode = null;
            return ch;
        }
        remove() {
            if (!this.parentNode) return;
            const idx = this.parentNode.children.indexOf(this);
            if (idx >= 0) this.parentNode.children.splice(idx, 1);
            this.parentNode = null;
        }
        addEventListener(type, fn) {
            if (!this.listeners.has(type)) this.listeners.set(type, new Set());
            this.listeners.get(type).add(fn);
        }
        removeEventListener(type, fn) {
            if (this.listeners.has(type)) this.listeners.get(type).delete(fn);
        }
        dispatchEvent(ev) {
            const e = { preventDefault() {}, stopPropagation() {}, ...ev, target: ev.target || this };
            let cur = this;
            while (cur) {
                const set = cur.listeners.get(e.type);
                if (set) for (const fn of [...set]) fn(e);
                cur = cur.parentNode;
            }
        }
        matches(sel) {
            if (sel.startsWith('#')) return this.id === sel.slice(1);
            if (sel.startsWith('.')) return this.className.split(/\s+/).includes(sel.slice(1));
            const m = String(sel || '').trim().match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
            if (m) {
                const v = this.getAttribute(m[1]);
                return m[2] === undefined ? v !== null : v === m[2];
            }
            return this.tagName === sel.toUpperCase();
        }
        closest(sel) {
            let cur = this;
            while (cur) {
                if (cur.matches && cur.matches(sel)) return cur;
                cur = cur.parentNode;
            }
            return null;
        }
        querySelectorAll(sel) {
            const out = [];
            const walk = (node) => {
                for (const ch of node.children) {
                    if (ch.matches(sel)) out.push(ch);
                    walk(ch);
                }
            };
            walk(this);
            return out;
        }
        querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
        set innerHTML(html) {
            this._innerHTML = String(html || '');
            this._textContent = this._innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            this.children = [];
            const re = /<(div|button|article|span|ol|li)\b([^>]*)>/gi;
            let match;
            while ((match = re.exec(this._innerHTML)) !== null) {
                const attrs = match[2] || '';
                const ch = new MockEl(match[1], this.ownerDocument);
                const attrRe = /([a-zA-Z0-9_-]+)(?:="([^"]*)")?/g;
                let am;
                while ((am = attrRe.exec(attrs)) !== null) {
                    const ak = am[1];
                    const av = am[2] !== undefined ? am[2] : '';
                    if (ak === 'hidden') ch.hidden = true;
                    else if (ak === 'disabled') ch.disabled = true;
                    else ch.setAttribute(ak, av);
                }
                this.appendChild(ch);
            }
        }
        get innerHTML() { return this._innerHTML; }
        set textContent(v) { this._textContent = String(v || ''); }
        get textContent() { return this._textContent; }
    }

    const doc = {
        hidden: false,
        body: null,
        createElement(t) { return new MockEl(t, doc); },
        getElementById(id) { return doc.body.querySelector(`#${id}`); },
        addEventListener() {},
        removeEventListener() {}
    };
    doc.body = new MockEl('BODY', doc);

    let renderersCreated = 0;
    let renderersDisposed = 0;
    let contextLosses = 0;
    let avatarBuilds = 0;
    let avatarDisposes = 0;
    const pixelRatios = [];

    class Vec3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        setScalar(s) { this.x = s; this.y = s; this.z = s; return this; }
        lerp(v, a) { this.x += (v.x - this.x) * a; this.y += (v.y - this.y) * a; this.z += (v.z - this.z) * a; return this; }
    }
    class Col {
        constructor() { this.r = 1; this.g = 1; this.b = 1; }
        set() { return this; }
        setHex() { return this; }
        copy() { return this; }
        lerp() { return this; }
    }
    class Obj3D {
        constructor() {
            this.position = new Vec3();
            this.rotation = new Vec3();
            this.scale = new Vec3(1, 1, 1);
            this.children = [];
            this.parent = null;
            this.visible = true;
            this.userData = {};
            this.matrix = {};
        }
        add(...o) { for (const x of o) { if (!x) continue; x.parent = this; this.children.push(x); } return this; }
        remove(o) { const i = this.children.indexOf(o); if (i >= 0) this.children.splice(i, 1); o.parent = null; }
        traverse(fn) { fn(this); for (const c of this.children) c.traverse(fn); }
        lookAt() {}
        updateMatrix() {}
    }
    class Geo {
        constructor() { this.attributes = { position: { count: 4, getY: () => 1 } }; }
        setAttribute() {}
        dispose() {}
    }
    class Mat {
        constructor(o = {}) { Object.assign(this, o); this.color = new Col(); }
        dispose() {}
    }
    class Mesh extends Obj3D {
        constructor(g, m) { super(); this.geometry = g; this.material = m; }
    }
    class InstancedMesh extends Mesh {
        constructor(g, m, c) { super(g, m); this.count = c; this.instanceMatrix = { needsUpdate: false }; this.instanceColor = { needsUpdate: false }; }
        setMatrixAt() {}
        setColorAt() {}
    }
    class WebGLRenderer {
        constructor(opts = {}) {
            assert.equal(opts.preserveDrawingBuffer, undefined, 'Must never set preserveDrawingBuffer: true');
            renderersCreated += 1;
            this.domElement = doc.createElement('canvas');
            this.shadowMap = {};
        }
        setPixelRatio(r) { pixelRatios.push(r); assert.ok(r <= 2); }
        setSize() {}
        render() {}
        dispose() { renderersDisposed += 1; }
        forceContextLoss() { contextLosses += 1; }
    }

    const baseThree = {
        Vector3: Vec3, Color: Col, Object3D: Obj3D, Group: Obj3D, Scene: Obj3D,
        PerspectiveCamera: class extends Obj3D { updateProjectionMatrix() {} },
        HemisphereLight: Obj3D,
        DirectionalLight: class extends Obj3D { constructor() { super(); this.shadow = { mapSize: {}, camera: {} }; } },
        PointLight: class extends Obj3D { constructor(c, i, d) { super(); this.color = c; this.intensity = i; this.distance = d; } },
        FogExp2: class { constructor(c, d) { this.color = c; this.density = d; } },
        Mesh, InstancedMesh,
        BoxGeometry: Geo, SphereGeometry: Geo, CylinderGeometry: Geo, ConeGeometry: Geo,
        DodecahedronGeometry: Geo, OctahedronGeometry: Geo, TorusGeometry: Geo, RingGeometry: Geo, CircleGeometry: Geo,
        BufferAttribute: class {},
        MeshStandardMaterial: Mat, MeshBasicMaterial: Mat,
        WebGLRenderer, DoubleSide: 2, BackSide: 1, PCFShadowMap: 1, ACESFilmicToneMapping: 4, SRGBColorSpace: 'srgb'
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
    let rafId = 0;
    let nowMs = 1000;
    const mockWin = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 2,
        KoinoniaAvatar: {
            sanitize: (c) => KoinoniaAvatar.sanitize(c),
            buildAvatarParts: (T, cfg, opts) => { avatarBuilds += 1; return KoinoniaAvatar.buildAvatarParts(T, cfg, opts); },
            disposeAvatarParts: (p) => { avatarDisposes += 1; return KoinoniaAvatar.disposeAvatarParts(p); }
        },
        addEventListener() {},
        removeEventListener() {},
        requestAnimationFrame: (cb) => { rafId += 1; rafQueue.set(rafId, cb); return rafId; },
        cancelAnimationFrame: (id) => { rafQueue.delete(id); }
    };

    // 1. Load Modular Wave 1B, 2A & 2B Diorama Packs into VM sandbox
    for (const [fname, globalName] of [
        ['koinonia-story-dioramas-w1b.js', 'KoinoniaStoryDioramasW1B'],
        ['koinonia-story-dioramas-w2a.js', 'KoinoniaStoryDioramasW2A'],
        ['koinonia-story-dioramas-w2b.js', 'KoinoniaStoryDioramasW2B']
    ]) {
        const raw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', fname), 'utf8');
        const cleaned = raw
            .replace(/^import\s+[^\n]+;\s*/gm, '')
            .replace(/export\s+function\s+/g, 'function ')
            .replace(/export\s+const\s+/g, 'const ')
            .replace(new RegExp(`export\\s+default\\s+${globalName}\\s*;`), `module.exports = ${globalName};`);
        const sb = { THREE, ImportedTHREE: THREE, window: mockWin, module: { exports: {} }, exports: {}, Math, Number, String, Array, Object, Boolean, Error };
        sb.globalThis = sb;
        vm.runInNewContext(cleaned, sb, { filename: `${fname}.v180.vm.js` });
    }
    assert.ok(mockWin.KoinoniaStoryDioramasW2B && typeof mockWin.KoinoniaStoryDioramasW2B.buildWave2BDiorama === 'function');

    // 2. Load KoinoniaStoryRescue into VM sandbox
    const rawSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-story-rescue.js'), 'utf8');
    const body = rawSrc
        .slice(rawSrc.indexOf('const STORY_OVERLAY_ID ='))
        .replace(/export\s+const\s+KoinoniaStoryRescue\s*=/, 'const KoinoniaStoryRescue =')
        .replace(/export\s+default\s+KoinoniaStoryRescue\s*;/, 'module.exports = { KoinoniaStoryRescue, KoinoniaStoryRescueEngine };');

    const sandbox = {
        THREE,
        window: mockWin,
        document: doc,
        console: { error() {}, warn() {}, log() {} },
        localStorage: { getItem: () => null, setItem() {} },
        performance: { now: () => nowMs },
        requestAnimationFrame: mockWin.requestAnimationFrame,
        cancelAnimationFrame: mockWin.cancelAnimationFrame,
        fetch: async () => ({
            ok: true,
            json: async () => ({
                ok: true,
                checkpoint: { currentLevel: 1, highestUnlockedLevel: 1, campaignScore: 950, levelsCleared: 1 },
                ranking: {
                    totalPlayers: 2,
                    topPlayers: [
                        { rank: 1, displayName: 'Miriam', levelsCleared: 2, campaignScore: 1920, robeColor: 'ember-orange', isSelf: false },
                        { rank: 2, displayName: 'You', levelsCleared: 1, campaignScore: 950, robeColor: 'sky-blue', isSelf: true }
                    ],
                    callerStanding: { score: 950, levelsCleared: 1, rank: 2, gapToNext: 970, isIncognito: false },
                    disclaimer: 'Story Game Best — celebrates fun, focus & participation, not a holiness score.'
                }
            })
        }),
        module: { exports: {} },
        exports: {},
        Math, Number, String, Array, Object, Set, Map, Date, Float32Array, Boolean, Promise, Error, encodeURIComponent
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(body, sandbox, { filename: 'koinonia-story-rescue.v180.vm.js' });
    const { KoinoniaStoryRescue, KoinoniaStoryRescueEngine } = sandbox.module.exports;

    const stepFrames = (count = 3, dtMs = 45) => {
        for (let i = 0; i < count; i += 1) {
            nowMs += dtMs;
            const entries = [...rafQueue.entries()];
            rafQueue.clear();
            for (const [, cb] of entries) cb(nowMs);
        }
    };

    const expectedWave2BPlan = [
        // Daniel's Steady Light Lv 1..5
        ['daniels-steady-light', 1, 'daniel_scroll_courtroom', 'buildDanielScrollCourtroomDiorama'],
        ['daniels-steady-light', 2, 'daniel_window_chamber', 'buildDanielWindowChamberDiorama'],
        ['daniels-steady-light', 3, 'daniel_palace_courtyard', 'buildDanielPalaceCourtyardDiorama'],
        ['daniels-steady-light', 4, 'daniel_stone_den', 'buildDanielStoneDenDiorama'],
        ['daniels-steady-light', 5, 'daniel_dawn_ascent', 'buildDanielDawnAscentDiorama'],
        // David & the Smooth Stones Lv 1..5
        ['david-smooth-stones', 1, 'david_pasture_camp', 'buildDavidPastureCampDiorama'],
        ['david-smooth-stones', 2, 'david_armor_tent', 'buildDavidArmorTentDiorama'],
        ['david-smooth-stones', 3, 'david_valley_brook', 'buildDavidValleyBrookDiorama'],
        ['david-smooth-stones', 4, 'david_echo_ridge', 'buildDavidEchoRidgeDiorama'],
        ['david-smooth-stones', 5, 'david_valley_victory', 'buildDavidValleyVictoryDiorama']
    ];

    const invokedBuilders = new Set();
    for (const [slug, lvNum, expType, expBuilder] of expectedWave2BPlan) {
        const graphicsMode = lvNum % 2 === 0 ? 'eco' : 'standard';
        const opened = KoinoniaStoryRescue.open(slug, { levelNum: lvNum, allowAnyLevel: true, graphicsMode });
        assert.equal(opened, true, `${slug} Lv ${lvNum} must open cleanly`);
        if (graphicsMode === 'eco') {
            assert.ok(pixelRatios[pixelRatios.length - 1] <= 1.25, 'Eco mode must clamp DPR <= 1.25');
        }

        const world = KoinoniaStoryRescueEngine.world;
        assert.equal(world.dioramaType, expType, `${slug} Lv ${lvNum} dioramaType mismatch`);
        assert.equal(world.dioramaBuilderName, expBuilder, `${slug} Lv ${lvNum} builder mismatch`);
        invokedBuilders.add(expBuilder);

        const ov = doc.getElementById('koinoniaStoryRescueOverlay');
        assert.ok(ov && Number(ov.style.zIndex) === 13300, `${slug} Lv ${lvNum} must stack at z-index 13300`);

        const spark = ov.querySelector('[data-ksr-spark]');
        const beginBtn = spark.querySelector('[data-ksr-begin="1"]');
        beginBtn.dispatchEvent({ type: 'click', target: beginBtn });

        const hud = ov.querySelector('[data-ksr-hud]');
        assert.ok(hud.innerHTML.includes('data-ksr-charges="1"'));
        assert.ok(hud.innerHTML.includes(`Lv ${lvNum}/5`));

        // Signature Wave 2B story touches
        if (slug === 'daniels-steady-light' && lvNum === 2) {
            assert.equal(world.bridgeLevers.length, 2, 'Daniel Lv 2 must spawn 2 light-shutter levers');
            KoinoniaStoryRescueEngine.pullBridgeLever(world.bridgeLevers[0]);
            assert.ok(world.bridgeLevers[0].extra.shutterPivot.rotation.y > 1.0, 'Pulling light-shutter lever must swing shutter open');
        }

        if (slug === 'daniels-steady-light' && lvNum >= 3) {
            assert.ok(world.prayerPulseRing, `Daniel Lv ${lvNum} must spawn Prayer Pulse golden calm ring`);
            assert.equal(KoinoniaStoryRescueEngine.runState.actionLabel, 'Prayer Pulse');
            const lion = world.hazards.find((h) => h.type === 'shadow_lion');
            assert.ok(lion && lion.peaceRing, `Daniel Lv ${lvNum} must spawn prowling shadow-lion with golden peace ring`);
            const p = world.playerGroup.position;
            p.set(lion.baseX, 0, lion.z + 6.0);
            KoinoniaStoryRescueEngine.triggerContextAction();
            assert.ok(lion.freezeTimer > 3.5, `Daniel Lv ${lvNum} Prayer Pulse must freeze shadow-lion calmly`);
            assert.equal(lion.peaceRing.visible, true, `Daniel Lv ${lvNum} frozen shadow-lion must glow inside golden peace ring`);
            const frozenX = lion.group.position.x;
            stepFrames(3);
            assert.equal(lion.group.position.x, frozenX, `Daniel Lv ${lvNum} frozen shadow-lion must stay completely still during peace ring`);
        }

        if (slug === 'daniels-steady-light' && lvNum === 5) {
            assert.equal(world.careStations.length, 3, 'Daniel Lv 5 must spawn 3 sunrise light braziers');
            const sealGate = world.echoGates[1];
            assert.ok(sealGate && sealGate.rollingStonePivot, 'Daniel Lv 5 final Echo Gate must be a physical rolling stone seal');
            const p = world.playerGroup.position;
            p.set(sealGate.x, 0, sealGate.z + 2.4);
            const preZ = p.z;
            const sealRightArg = sealGate.data.gateType === 'letter_cipher' ? sealGate.data.answerWord : sealGate.data.correctIndex;
            assert.equal(KoinoniaStoryRescueEngine.resolveEchoGateChoice(1, sealRightArg), true);
            assert.equal(p.z, preZ, 'Rolling stone Echo Gate must NOT teleport player');
            stepFrames(5);
            assert.ok(sealGate.rollingStonePivot.position.x > 1.5, 'Entrance seal stone must physically roll aside into dawn light');
        }

        if (slug === 'david-smooth-stones' && lvNum === 2) {
            assert.ok(Array.isArray(world.heavyArmorZones) && world.heavyArmorZones.length === 4, 'David Lv 2 must spawn 4 oversized heavy bronze armor slow zones');
        }

        if (slug === 'david-smooth-stones' && (lvNum === 3 || lvNum === 5)) {
            assert.equal(world.collectibles.length, 5, `David Lv ${lvNum} must spawn 5 smooth Virtue Stones`);
            assert.ok(hud.innerHTML.includes('data-ksr-virtue-stones="1"'), `David Lv ${lvNum} HUD must show 0/5 Virtue Stones counter`);
            const p = world.playerGroup.position;
            for (let sIdx = 0; sIdx < world.collectibles.length; sIdx += 1) {
                const st = world.collectibles[sIdx];
                p.set(st.x, 0, st.z);
                stepFrames(1);
            }
            assert.equal(KoinoniaStoryRescueEngine.runState.virtueStonesCollected, 5, `David Lv ${lvNum} must reach 5/5 Virtue Stones`);
            assert.deepEqual(
                Array.from(KoinoniaStoryRescueEngine.runState.virtueStonesLabels),
                ['Trust', 'Calm', 'Truth', 'Brave', 'Humble'],
                `David Lv ${lvNum} must record all 5 virtue labels`
            );
            const virtuePill = hud.querySelector('[data-ksr-virtue-stones]');
            assert.ok(virtuePill && virtuePill.textContent.includes('5/5') && virtuePill.textContent.includes('Humble'), `David Lv ${lvNum} HUD must update to 5/5 · Humble Virtue Stones`);
        }

        if (slug === 'david-smooth-stones' && lvNum === 5) {
            assert.ok(world.fearShadowBarrier && world.couragePulseRing, 'David Lv 5 must spawn fear-shadow barrier & Courage Pulse ring');
            assert.equal(KoinoniaStoryRescueEngine.runState.actionLabel, 'Courage Pulse');
            assert.equal(world.careStations.length, 3, 'David Lv 5 must spawn 3 calm Courage Pulse stations');
            KoinoniaStoryRescueEngine.completeCareStation(world.careStations[0]);
            KoinoniaStoryRescueEngine.completeCareStation(world.careStations[1]);
            assert.equal(world.fearShadowShattered, false);
            KoinoniaStoryRescueEngine.completeCareStation(world.careStations[2]);
            assert.equal(world.fearShadowShattered, true, '3rd Courage Pulse ring must shatter towering fear-shadow barrier in golden light');
            assert.equal(KoinoniaStoryRescueEngine.runState.couragePulseRingsCompleted, 3);
            assert.ok(hud.innerHTML.includes('data-ksr-courage-pulse="1"'));
        }

        // Physical NON-TELEPORT Echo Gate + wrong gate charge/combo/penalty + checkpoint relight verification
        const gate0 = world.echoGates[0];
        assert.ok(gate0 && gate0.blockerActive === true);
        const rs = KoinoniaStoryRescueEngine.runState;
        rs.lanternCharges = 3;
        rs.penaltySec = 0;
        rs.comboMultiplier = 3;
        rs.invulnTimer = 0;
        const p = world.playerGroup.position;
        p.set(gate0.x, 0, gate0.z + 2.4);

        const isHard = KoinoniaStoryRescueEngine.isHardPilotLevel();
        const wrongArg = gate0.data.gateType === 'letter_cipher' ? 'WRONGWORD' : (gate0.data.correctIndex === 0 ? 1 : 0);
        const rightArg = gate0.data.gateType === 'letter_cipher' ? gate0.data.answerWord : gate0.data.correctIndex;
        assert.equal(KoinoniaStoryRescueEngine.resolveEchoGateChoice(0, wrongArg), false);
        assert.equal(rs.lanternCharges, 2, `${slug} Lv ${lvNum} wrong gate must drop charges 3 -> 2`);
        assert.equal(rs.comboMultiplier, 1, `${slug} Lv ${lvNum} wrong gate must reset combo -> 1`);
        assert.equal(rs.penaltySec, isHard ? 10 : 5, `${slug} Lv ${lvNum} wrong gate must add expected penalty`);

        const preX = p.x;
        const preZ = p.z;
        assert.equal(KoinoniaStoryRescueEngine.resolveEchoGateChoice(0, rightArg), true);
        assert.equal(p.x, preX, `${slug} Lv ${lvNum} correct Echo Gate must NOT teleport player X`);
        assert.equal(p.z, preZ, `${slug} Lv ${lvNum} correct Echo Gate must NOT teleport player Z`);
        assert.equal(gate0.blockerActive, false, `${slug} Lv ${lvNum} physical Echo Gate blocker must open`);
        assert.equal(gate0.opening, true);
        stepFrames(4);
        assert.ok(gate0.openProgress > 0.3);

        // Verify checkpoint relight at 0 charges on Lv 1 of each new story
        if (lvNum === 1) {
            world.lastCheckpointPos.set(-1.25, 0, -22.0);
            KoinoniaStoryRescueEngine.applyLanternHit('Shadow A', 0, 0.5);
            assert.equal(rs.lanternCharges, 1);
            KoinoniaStoryRescueEngine.applyLanternHit('Shadow B', 0, 0.5);
            assert.equal(rs.lanternCharges, 3, `${slug} reaching 0 charges must relight 3 charges at checkpoint`);
            assert.equal(p.x, -1.25);
            assert.equal(p.z, -22.0);
        }

        KoinoniaStoryRescue.close();
        assert.equal(KoinoniaStoryRescue.isOpen(), false);
        assert.equal(doc.getElementById('koinoniaStoryRescueOverlay'), null);
    }

    assert.equal(invokedBuilders.size, 10, 'All 10 distinct Wave 2B diorama builders must be executed');
    assert.equal(renderersDisposed, renderersCreated, 'Every WebGLRenderer must be disposed');
    assert.ok(contextLosses >= 10, 'forceContextLoss must be called on every dispose');
    assert.equal(avatarDisposes, avatarBuilds, 'Every KoinoniaAvatar instance must be disposed');

    // 3. Verify Hub #ehStoryTreasuryModal & #ehRescueModeModal render ALL 7 playable stories & omit empty Coming Soon header
    const hubRaw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const hubBody = hubRaw.slice(hubRaw.indexOf('const TREE_STAGE_THRESHOLDS =')) + '\nmodule.exports = { EmberHavenEngine };';
    const noop = () => {};
    const hubSandbox = {
        THREE,
        ALPHA_YOUTH_CHAPTERS_FALLBACK: [],
        buildSanctuaryRelicsGroup: noop, updateSanctuaryRelics: noop, createChapterStage: noop,
        DEFAULT_ARCHIPELAGO_PLACES: [], getDistrictChipLabel: () => '', createArchipelagoWorld: noop,
        syncArchipelagoLandmarks: noop, updateArchipelagoWorld: noop, pickArchipelagoLandmark: noop,
        flyCameraToPlace: noop, updateArchipelagoCamera: noop, CAMERA_MIN_RADIUS: 8, CAMERA_MAX_RADIUS: 28,
        formatAvatarFirstName: (s) => String(s || 'Friend'), buildBurningBushCenterpiece: noop,
        buildCampfireSeatingCircle: noop, CAMPFIRE_SEAT_COUNT: 12, pickCampfireSeat: noop,
        createPilgrimAvatar: noop, createReactionFloatSprite: noop, createPlayerWalkerController: noop,
        previewLocalAvatar: noop, setAvatarPreviewYawOffset: noop, startWalkToPlace: noop,
        startWalkToSeat: noop, startWalkToPoint: noop, stepFreeRoamWalker: noop,
        createOuterCrowdManager: noop, updatePlayerWalk: noop, composeKoinoniaPostcard: noop,
        KoinoniaSports: { isOpen: () => false, close: noop },
        KoinoniaStoryRescue,
        KoinoniaAvatar,
        window: mockWin, document: doc, console: { error: noop, warn: noop, log: noop },
        navigator: { onLine: true }, localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
        performance: { now: () => nowMs }, Intl,
        fetch: async () => ({ ok: false, json: async () => null }),
        setTimeout, clearTimeout,
        requestAnimationFrame: mockWin.requestAnimationFrame, cancelAnimationFrame: mockWin.cancelAnimationFrame,
        module: { exports: {} }, exports: {},
        Math, Number, String, Array, Object, Set, Map, Date, Float32Array, Boolean, Promise, Error, parseInt, isFinite, encodeURIComponent
    };
    hubSandbox.globalThis = hubSandbox;
    vm.runInNewContext(hubBody, hubSandbox, { filename: 'ember-haven-3d.v180.vm.js' });
    const { EmberHavenEngine } = hubSandbox.module.exports;

    EmberHavenEngine.sheetEl = doc.createElement('div');
    doc.body.appendChild(EmberHavenEngine.sheetEl);
    EmberHavenEngine.storyState.checkpointsBySlug = {
        'good-samaritan': { currentLevel: 2, highestUnlockedLevel: 2, campaignScore: 840, levelsCleared: 1 },
        'lost-sheep': { currentLevel: 3, highestUnlockedLevel: 3, campaignScore: 1790, levelsCleared: 2 },
        'loaves-and-fishes': { currentLevel: 4, highestUnlockedLevel: 4, campaignScore: 2650, levelsCleared: 3 },
        'road-to-emmaus': { currentLevel: 3, highestUnlockedLevel: 3, campaignScore: 1810, levelsCleared: 2 },
        'parable-of-the-sower': { currentLevel: 5, highestUnlockedLevel: 5, campaignScore: 3420, levelsCleared: 4 },
        'daniels-steady-light': { currentLevel: 4, highestUnlockedLevel: 4, campaignScore: 2890, levelsCleared: 3 },
        'david-smooth-stones': { currentLevel: 3, highestUnlockedLevel: 3, campaignScore: 1940, levelsCleared: 2 }
    };
    EmberHavenEngine.renderStoryTreasuryModal();
    const treasuryHtml = EmberHavenEngine.sheetEl.innerHTML;
    assert.ok(treasuryHtml.includes('data-eh-story-standings="daniels-steady-light"'));
    assert.ok(treasuryHtml.includes('data-eh-story-standings="david-smooth-stones"'));
    assert.ok(treasuryHtml.includes('data-eh-diorama-type="daniel_scroll_courtroom"'));
    assert.ok(treasuryHtml.includes('data-eh-diorama-type="daniel_dawn_ascent"'));
    assert.ok(treasuryHtml.includes('data-eh-diorama-type="david_pasture_camp"'));
    assert.ok(treasuryHtml.includes('data-eh-diorama-type="david_valley_victory"'));
    assert.equal(treasuryHtml.includes('eh-story-card--locked'), false, 'Empty Coming Soon preview section must be omitted when 0 stubs remain');

    EmberHavenEngine.storyState.featuredStorySlug = 'daniels-steady-light';
    EmberHavenEngine.renderRescueModeModal();
    assert.ok(EmberHavenEngine.sheetEl.innerHTML.includes('35 Unique Worlds'));
    assert.ok(EmberHavenEngine.sheetEl.innerHTML.includes('/21 Stamps'));
    assert.ok(EmberHavenEngine.sheetEl.innerHTML.includes('Daniel&#39;s Steady Light') || EmberHavenEngine.sheetEl.innerHTML.includes("Daniel's Steady Light"));
    assert.ok(EmberHavenEngine.sheetEl.innerHTML.includes('Resume Level 4'));
    assert.ok(EmberHavenEngine.sheetEl.innerHTML.includes('Classic Daily Lantern Rescue'), '90s Quick Rescue card must remain untouched');
});

test('v180 Wave 2B Dioramas — 4. fog-portal-v241 SW Precache Parity, Modular w2b Builder Asset & /faq/ v180 Sync', () => {
    const swSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const indexSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const rescueSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-story-rescue.js'), 'utf8');
    const w2bSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-story-dioramas-w2b.js'), 'utf8');
    const hubSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const cssSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');

    assert.ok(swSrc.includes("const CACHE_NAME = 'fog-portal-v241'"));
    assert.ok(swSrc.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v241'"));
    assert.ok(swSrc.includes("'/js/koinonia-story-dioramas-w1b.js?v=241'"));
    assert.ok(swSrc.includes("'/js/koinonia-story-dioramas-w2a.js?v=241'"));
    assert.ok(swSrc.includes("'/js/koinonia-story-dioramas-w2b.js?v=241'"));
    assert.ok(swSrc.includes("'/js/koinonia-story-rescue.js?v=241'"));
    assert.ok(swSrc.includes("'/js/ember-haven-3d.js?v=241'"));
    assert.ok(swSrc.includes("'/css/ember-haven-3d.css?v=241'"));
    assert.ok(swSrc.includes('staleWhileRevalidateStatic'));

    assert.ok(indexSrc.includes('fog_sw_reloaded_v199'));
    assert.ok(indexSrc.includes('/js/koinonia-story-dioramas-w1b.js?v=241'));
    assert.ok(indexSrc.includes('/js/koinonia-story-dioramas-w2a.js?v=241'));
    assert.ok(indexSrc.includes('/js/koinonia-story-dioramas-w2b.js?v=241'));
    assert.ok(indexSrc.includes('/js/koinonia-story-rescue.js?v=241'));
    assert.ok(rescueSrc.includes("from './koinonia-story-dioramas-w1b.js?v=241'"));
    assert.ok(rescueSrc.includes("from './koinonia-story-dioramas-w2a.js?v=241'"));
    assert.ok(rescueSrc.includes("from './koinonia-story-dioramas-w2b.js?v=241'"));
    assert.ok(hubSrc.includes("from './koinonia-story-rescue.js?v=241'"));
    assert.equal(/https?:\/\/(?:cdn|unpkg|jsdelivr|cdnjs)/i.test(w2bSrc), false, 'Zero external CDNs in Wave 2B builder pack');
    assert.equal(w2bSrc.includes('preserveDrawingBuffer'), false);
    assert.match(cssSrc, /\.ksr-overlay\s*\{[^}]*z-index:\s*13300/);
    assert.ok(cssSrc.includes('.eh-hud--map-open'));

    assert.equal(FAQ_ASSET_VERSION, '241');
    const faqHtmlDisk = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');
    const faqJsDisk = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8');
    assert.equal(faqHtmlDisk, renderFaqPageHtml({ authenticated: false }));
    assert.ok(faqHtmlDisk.includes('Synced · v241'));
    assert.ok(faqHtmlDisk.includes('35 Unique'));
    assert.ok(faqHtmlDisk.includes('Royal Scroll Courtroom'));
    assert.ok(faqHtmlDisk.includes('Elah Sunrise Clearing'));
    assert.ok(faqJsDisk.includes('v193'));
});
