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
    PLAYABLE_STORY_SLUGS,
    FIVE_LEVEL_STORY_SLUGS,
    EVERGREEN_FEATURED_SLUGS,
    SAMARITAN_LEVELS,
    LOST_SHEEP_LEVELS,
    LOAVES_AND_FISHES_LEVELS,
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

test('v178 Wave 1B Dioramas — 1. 15 Unique Diorama Worlds Across All 3 Wave 1 Stories, Archived Bethlehem & Wave 2 Stubs', () => {
    assert.deepEqual([...PLAYABLE_STORY_SLUGS], ['good-samaritan', 'lost-sheep', 'loaves-and-fishes', 'road-to-emmaus', 'parable-of-the-sower', 'daniels-steady-light', 'david-smooth-stones']);
    assert.deepEqual([...FIVE_LEVEL_STORY_SLUGS], ['good-samaritan', 'lost-sheep', 'loaves-and-fishes', 'road-to-emmaus', 'parable-of-the-sower', 'daniels-steady-light', 'david-smooth-stones']);
    assert.equal(PLAYABLE_STORIES.length, 7);
    assert.equal(SAMARITAN_LEVELS.length, 5);
    assert.equal(LOST_SHEEP_LEVELS.length, 5);
    assert.equal(LOAVES_AND_FISHES_LEVELS.length, 5);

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
        ]
    };

    const allDioramaTypes = new Set();
    for (const [slug, expectedList] of Object.entries(expectedDioramasByStory)) {
        const story = getStoryBySlug(slug);
        assert.ok(story, `${slug} must exist`);
        assert.equal(story.playable, true);
        assert.equal(story.archived, false);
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
    assert.equal(allDioramaTypes.size, 15, 'All 15 Wave 1 levels across the 3 stories must use 15 genuinely unique dioramaType values');

    // Archived Bethlehem remains untouched; 0 locked Wave 2 stubs remain
    const archivedBeth = getStoryBySlug('journey-to-bethlehem');
    assert.ok(archivedBeth && archivedBeth.playable === false && archivedBeth.archived === true);
    const wave2 = STORY_CATALOG.filter((s) => !s.playable);
    assert.equal(wave2.length, 0);

    // Featured spotlight rotates cleanly across all 3 evergreen stories and never returns Bethlehem
    const rotated = new Set();
    for (const d of ['2026-01-05', '2026-02-05', '2026-03-05', '2026-12-25']) {
        const slug = getFeaturedStorySlug(d);
        assert.equal(getSeasonalSpotlightSlug(d), slug);
        assert.ok(EVERGREEN_FEATURED_SLUGS.includes(slug));
        assert.notEqual(slug, 'journey-to-bethlehem');
        rotated.add(slug);
    }
    assert.ok(rotated.size >= 3, 'getFeaturedStorySlug must rotate across evergreen stories');

    // Outbox allowlists both lost-sheep and loaves-and-fishes 5-level endpoints
    if (typeof FogOfflineOutbox.classifyRequest === 'function') {
        for (const slug of ['lost-sheep', 'loaves-and-fishes']) {
            assert.equal(FogOfflineOutbox.classifyRequest(`/api/koinonia/stories/${slug}/save-checkpoint`, 'POST').allowed, true);
            assert.equal(FogOfflineOutbox.classifyRequest(`/api/koinonia/stories/${slug}/levels/1/complete`, 'POST').allowed, true);
            assert.equal(FogOfflineOutbox.classifyRequest(`/api/koinonia/stories/${slug}/levels/5/complete`, 'POST').allowed, true);
        }
    }
});

test('v178 Wave 1B Dioramas — 2. Backend API Roundtrip on Lost Sheep & Loaves & Fishes (Checkpoints, LEVEL_LOCKED, Combo/Relics/Zero-Hit Score, Once-Per-Story +15 LP & Incognito)', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v178-story-'));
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

        const u1 = await runSql(db, `INSERT INTO youth (name, email) VALUES (?, ?)`, ['Claire Villanueva', 'claire@secret.test']);
        const u2 = await runSql(db, `INSERT INTO youth (name, email) VALUES (?, ?)`, ['Noah Hidden', 'noah@secret.test']);
        const claireId = u1.lastID;
        const noahId = u2.lastID;

        await runSql(
            db,
            `INSERT INTO koinonia_preferences (youth_id, incognito_mode, share_first_name_only) VALUES (?, 1, 1)`,
            [noahId]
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

        const claireHdr = { 'x-test-youth-id': String(claireId) };
        const noahHdr = { 'x-test-youth-id': String(noahId) };

        // Archived Bethlehem still returns 403 STORY_ARCHIVED
        const archRes = await dispatchRequest(app, '/api/koinonia/stories/journey-to-bethlehem/levels/1/complete', {
            method: 'POST',
            headers: claireHdr,
            body: { durationSeconds: 140 }
        });
        assert.equal(archRes.status, 403);
        assert.equal(archRes.json.error, 'STORY_ARCHIVED');

        // GET /api/koinonia/stories returns 5-level metadata for all 3 playable Wave 1 stories
        const catRes = await dispatchRequest(app, '/api/koinonia/stories', { headers: claireHdr });
        assert.equal(catRes.status, 200);
        for (const slug of ['good-samaritan', 'lost-sheep', 'loaves-and-fishes']) {
            const item = catRes.json.stories.find((s) => s.slug === slug);
            assert.ok(item && item.mode === 'five_level' && item.levels.length === 5, `${slug} must return 5 enriched levels`);
            assert.ok(catRes.json.checkpointsBySlug[slug]);
            assert.ok(catRes.json.levelProgressBySlug[slug]);
        }

        // Exercise full 5-level roundtrip on BOTH lost-sheep and loaves-and-fishes
        let expectedTotalLp = 0;
        for (const slug of ['lost-sheep', 'loaves-and-fishes']) {
            // Level 2 before Level 1 -> 403 LEVEL_LOCKED
            const locked = await dispatchRequest(app, `/api/koinonia/stories/${slug}/levels/2/complete`, {
                method: 'POST',
                headers: claireHdr,
                body: { durationSeconds: 150 }
            });
            assert.equal(locked.status, 403);
            assert.equal(locked.json.error, 'LEVEL_LOCKED');

            // Sub-30s -> 400 INVALID_RUN_DURATION
            const tooFast = await dispatchRequest(app, `/api/koinonia/stories/${slug}/levels/1/complete`, {
                method: 'POST',
                headers: claireHdr,
                body: { durationSeconds: 12 }
            });
            assert.equal(tooFast.status, 400);
            assert.equal(tooFast.json.error, 'INVALID_RUN_DURATION');

            // Level 1 complete -> unlocks Level 2 + server-authoritative score clamping
            const lv1 = await dispatchRequest(app, `/api/koinonia/stories/${slug}/levels/1/complete`, {
                method: 'POST',
                headers: { ...claireHdr, 'x-idempotency-key': `v178-${slug}-claire-lv1` },
                body: {
                    durationSeconds: 155,
                    spriteFound: true,
                    echoFirstTryCount: 9,
                    maxStreak: 6,
                    maxCombo: 99,
                    bonusRelicsFound: 99,
                    hitsTaken: 0
                }
            });
            assert.equal(lv1.status, 200);
            assert.equal(lv1.json.nextLevelUnlocked, 2);
            assert.equal(lv1.json.checkpoint.highestUnlockedLevel, 2);
            assert.equal(lv1.json.scoreBreakdown.maxCombo, 4);
            assert.equal(lv1.json.scoreBreakdown.bonusRelicsFound, 2);
            assert.equal(lv1.json.scoreBreakdown.zeroHitBonus, 100);
            assert.equal(lv1.json.rewards.lifePoints, 0);

            const expScore = computeLevelScore({
                levelNum: 1,
                timeLimitSeconds: 240,
                durationSeconds: 155,
                echoFirstTryCount: 1,
                maxStreak: 6,
                spriteFound: true,
                echoGateCount: 1,
                maxCombo: 4,
                bonusRelicsFound: 2,
                maxBonusRelics: 2,
                zeroHitClear: true,
                challengeTier: slug === 'lost-sheep' ? 'hard_pilot' : null
            });
            assert.equal(lv1.json.scoreBreakdown.totalScore, expScore.totalScore);

            // Save checkpoint clamps currentLevel <= highestUnlockedLevel (2)
            const cpRes = await dispatchRequest(app, `/api/koinonia/stories/${slug}/save-checkpoint`, {
                method: 'POST',
                headers: { ...claireHdr, 'x-idempotency-key': `v178-${slug}-cp` },
                body: { currentLevel: 5, secondsLeft: 180 }
            });
            assert.equal(cpRes.status, 200);
            assert.equal(cpRes.json.checkpoint.currentLevel, 2);
            assert.equal(cpRes.json.checkpoint.lastSavedSecondsLeft, 180);

            // Complete Levels 2..5 -> strictly +15 LP once on Level 5
            for (let lvNum = 2; lvNum <= 5; lvNum += 1) {
                const lvRes = await dispatchRequest(app, `/api/koinonia/stories/${slug}/levels/${lvNum}/complete`, {
                    method: 'POST',
                    headers: { ...claireHdr, 'x-idempotency-key': `v178-${slug}-claire-lv${lvNum}` },
                    body: { durationSeconds: 180, spriteFound: lvNum === 5, echoFirstTryCount: 1, maxCombo: 3, bonusRelicsFound: 2, hitsTaken: 0 }
                });
                assert.equal(lvRes.status, 200);
                if (lvNum < 5) {
                    assert.equal(lvRes.json.rewards.lifePoints, 0);
                } else {
                    assert.equal(lvRes.json.rewards.lifePoints, 15);
                    expectedTotalLp += 15;
                }
            }

            // Replay Level 5 -> 0 extra LP
            const replay5 = await dispatchRequest(app, `/api/koinonia/stories/${slug}/levels/5/complete`, {
                method: 'POST',
                headers: { ...claireHdr, 'x-idempotency-key': `v178-${slug}-claire-lv5-rep` },
                body: { durationSeconds: 175, spriteFound: true, echoFirstTryCount: 1, maxCombo: 4, bonusRelicsFound: 3, hitsTaken: 0 }
            });
            assert.equal(replay5.status, 200);
            assert.equal(replay5.json.rewards.lifePoints, 0);

            // Incognito player clears Level 1 in 95s -> excluded from public leaderboard & bestSeconds
            await dispatchRequest(app, `/api/koinonia/stories/${slug}/levels/1/complete`, {
                method: 'POST',
                headers: { ...noahHdr, 'x-idempotency-key': `v178-${slug}-noah-lv1` },
                body: { durationSeconds: 95, spriteFound: true, echoFirstTryCount: 1, maxCombo: 4, bonusRelicsFound: 2, hitsTaken: 0 }
            });

            const lb = await dispatchRequest(app, `/api/koinonia/stories/${slug}/leaderboard`, { headers: claireHdr });
            assert.equal(lb.status, 200);
            assert.equal(lb.json.totalPlayers, 1, `${slug} leaderboard must exclude Matthew 6 incognito player`);
            assert.equal(lb.json.topPlayers[0].displayName, 'Claire');
            assert.equal(JSON.stringify(lb.json).includes('Noah'), false);
            assert.equal(JSON.stringify(lb.json).includes('claire@secret.test'), false);
        }

        const gp = await getSql(db, `SELECT points FROM gamification_points WHERE youth_id = ?`, [claireId]);
        assert.equal(gp.points, expectedTotalLp, 'Total LP must equal 30 (+15 Lost Sheep + 15 Loaves & Fishes)');
    } finally {
        await closeDb(db);
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('v178 Wave 1B Dioramas — 3. Node VM Runtime Execution of All 10 New Diorama Builders, Non-Teleport Physical Echo Gates, Signature Touches, Hub 5-Level Modals & Clean Dispose', async () => {
    const threeModuleUrl = new URL('../public/vendor/three/three.module.min.js', `file://${__filename.replace(/\\/g, '/')}`);
    const realThree = await import(threeModuleUrl.href);
    const realThreeExports = new Set(Object.keys(realThree));

    class MockEl {
        constructor(tag, doc) {
            this.tagName = String(tag || 'DIV').toUpperCase();
            this.ownerDocument = doc;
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
        }
        setAttribute(k, v) {
            const key = String(k);
            const val = String(v);
            this.attributes.set(key, val);
            if (key === 'id') this.id = val;
            if (key === 'class') this.className = val;
        }
        getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
        appendChild(ch) { ch.parentNode = this; this.children.push(ch); return ch; }
        removeChild(ch) {
            const idx = this.children.indexOf(ch);
            if (idx >= 0) this.children.splice(idx, 1);
            ch.parentNode = null;
            return ch;
        }
        addEventListener(t, fn) {
            if (!this.listeners.has(t)) this.listeners.set(t, new Set());
            this.listeners.get(t).add(fn);
        }
        removeEventListener(t, fn) {
            const set = this.listeners.get(t);
            if (set) set.delete(fn);
        }
        dispatchEvent(ev) {
            const e = ev || {};
            if (!e.target) e.target = this;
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
        HemisphereLight: Obj3D, DirectionalLight: class extends Obj3D { constructor() { super(); this.shadow = { mapSize: {}, camera: {} }; } }, PointLight: Obj3D,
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

    // 1. Load modular Wave 1B Diorama Builder Pack into VM sandbox (attaches window.KoinoniaStoryDioramasW1B)
    const w1bRaw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-story-dioramas-w1b.js'), 'utf8');
    const w1bBody = w1bRaw
        .replace(/^import\s+[^\n]+;\s*/gm, '')
        .replace(/export\s+function\s+/g, 'function ')
        .replace(/export\s+const\s+/g, 'const ')
        .replace(/export\s+default\s+KoinoniaStoryDioramasW1B\s*;/, 'module.exports = KoinoniaStoryDioramasW1B;');

    const w1bSandbox = {
        THREE,
        ImportedTHREE: THREE,
        window: mockWin,
        module: { exports: {} },
        exports: {},
        Math, Number, String, Array, Object, Boolean, Error
    };
    w1bSandbox.globalThis = w1bSandbox;
    vm.runInNewContext(w1bBody, w1bSandbox, { filename: 'koinonia-story-dioramas-w1b.v178.vm.js' });
    assert.ok(mockWin.KoinoniaStoryDioramasW1B && typeof mockWin.KoinoniaStoryDioramasW1B.buildWave1BDiorama === 'function');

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
                checkpoint: { currentLevel: 1, highestUnlockedLevel: 1, campaignScore: 910, levelsCleared: 1 },
                ranking: {
                    totalPlayers: 2,
                    topPlayers: [
                        { rank: 1, displayName: 'Claire', levelsCleared: 2, campaignScore: 1850, robeColor: 'ember-orange', isSelf: false },
                        { rank: 2, displayName: 'You', levelsCleared: 1, campaignScore: 910, robeColor: 'sky-blue', isSelf: true }
                    ],
                    callerStanding: { score: 910, levelsCleared: 1, rank: 2, gapToNext: 940, isIncognito: false },
                    disclaimer: 'Story Game Best — celebrates fun, focus & participation, not a holiness score.'
                }
            })
        }),
        module: { exports: {} },
        exports: {},
        Math, Number, String, Array, Object, Set, Map, Date, Float32Array, Boolean, Promise, Error, encodeURIComponent
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(body, sandbox, { filename: 'koinonia-story-rescue.v178.vm.js' });
    const { KoinoniaStoryRescue, KoinoniaStoryRescueEngine } = sandbox.module.exports;

    const stepFrames = (count = 3, dtMs = 45) => {
        for (let i = 0; i < count; i += 1) {
            nowMs += dtMs;
            const entries = [...rafQueue.entries()];
            rafQueue.clear();
            for (const [, cb] of entries) cb(nowMs);
        }
    };

    const expectedWave1BPlan = [
        // Lost Sheep Lv 1..5
        ['lost-sheep', 1, 'sheepfold_yard', 'buildSheepfoldYardDiorama'],
        ['lost-sheep', 2, 'hillside_terraces', 'buildHillsideTerracesDiorama'],
        ['lost-sheep', 3, 'misty_thicket_search', 'buildMistyThicketSearchDiorama'],
        ['lost-sheep', 4, 'cliff_cave_alcoves', 'buildCliffCaveAlcovesDiorama'],
        ['lost-sheep', 5, 'village_feast_return', 'buildVillageFeastReturnDiorama'],
        // Loaves & Fishes Lv 1..5
        ['loaves-and-fishes', 1, 'lakeside_shore_gathering', 'buildLakesideShoreDiorama'],
        ['loaves-and-fishes', 2, 'hillside_market_supplies', 'buildHillsideMarketSuppliesDiorama'],
        ['loaves-and-fishes', 3, 'amphitheater_seating', 'buildAmphitheaterSeatingDiorama'],
        ['loaves-and-fishes', 4, 'sharing_lanes_courtyard', 'buildSharingLanesCourtyardDiorama'],
        ['loaves-and-fishes', 5, 'twelve_baskets_finale', 'buildTwelveBasketsFinaleDiorama']
    ];

    const invokedBuilders = new Set();
    for (const [slug, lvNum, expType, expBuilder] of expectedWave1BPlan) {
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

        // Verify signature Wave 1B story touches
        if (slug === 'lost-sheep' && (lvNum === 3 || lvNum === 4)) {
            assert.ok(world.bleatBeaconRing && world.bleatBeaconOrigin, `${slug} Lv ${lvNum} must spawn pulsing golden bleat beacon`);
            assert.ok(hud.innerHTML.includes('data-ksr-bleat-beacon="1"'), `${slug} Lv ${lvNum} HUD must display Bleat indicator`);
        }
        if (slug === 'lost-sheep' && lvNum === 2) {
            assert.equal(world.bridgeLevers.length, 1, 'Lost Sheep Lv 2 must spawn 1 pasture terrace lever');
            KoinoniaStoryRescueEngine.pullBridgeLever(world.bridgeLevers[0]);
            assert.equal(world.bridgeLevers[0].blockerActive, false);
        }
        if (slug === 'lost-sheep' && lvNum === 5) {
            assert.ok(world.companionLambGroup, 'Lost Sheep Lv 5 must spawn gentle companion lamb');
            assert.equal(world.careStations.length, 3, 'Lost Sheep Lv 5 must spawn 3 celebration braziers');
            const p = world.playerGroup.position;
            p.set(2.5, 0, -24.0);
            stepFrames(4);
            assert.ok(world.companionLambGroup.position.z < 4.0, 'Companion lamb must gently follow behind player');
            KoinoniaStoryRescueEngine.completeCareStation(world.careStations[0]);
            assert.equal(world.careStations[0].extra.flame.visible, true, 'Lighting celebration brazier must ignite flame');
        }
        if (slug === 'loaves-and-fishes' && lvNum === 3) {
            assert.equal(world.bridgeLevers.length, 2, 'Loaves & Fishes Lv 3 must spawn 2 divider levers');
        }
        if (slug === 'loaves-and-fishes' && lvNum === 4) {
            assert.ok(world.basketCarryGroup, 'Loaves & Fishes Lv 4 must attach 3D basket carry indicator');
            assert.ok(hud.innerHTML.includes('data-ksr-basket-carry="1"'), 'Loaves & Fishes Lv 4 HUD must render basket carry indicator');
        }
        if (slug === 'loaves-and-fishes' && lvNum === 5) {
            assert.ok(world.basketCarryGroup, 'Loaves & Fishes Lv 5 must attach 3D basket carry indicator');
            assert.equal(world.careStations.length, 3, 'Loaves & Fishes Lv 5 must group 12 leftover baskets into 3 brisk clusters');
            assert.ok(hud.innerHTML.includes('🧺 0/12'), 'Loaves & Fishes Lv 5 HUD must start at 0/12 leftover baskets');
            KoinoniaStoryRescueEngine.completeCareStation(world.careStations[0]);
            assert.equal(KoinoniaStoryRescueEngine.runState.leftoverBasketsCount, 4);
            KoinoniaStoryRescueEngine.completeCareStation(world.careStations[1]);
            KoinoniaStoryRescueEngine.completeCareStation(world.careStations[2]);
            assert.equal(KoinoniaStoryRescueEngine.runState.leftoverBasketsCount, 12);
            assert.ok(hud.querySelector('[data-ksr-twelve-baskets="1"]').textContent.includes('12/12'));
        }

        // Physical NON-TELEPORT Echo Gate + wrong gate charge/combo/penalty + checkpoint relight verification
        const gate0 = world.echoGates[0];
        assert.ok(gate0 && gate0.blockerActive === true);
        const rs = KoinoniaStoryRescueEngine.runState;
        rs.comboMultiplier = 3;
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
            KoinoniaStoryRescueEngine.applyLanternHit('Gust A', 0, 0.5);
            assert.equal(rs.lanternCharges, 1);
            KoinoniaStoryRescueEngine.applyLanternHit('Gust B', 0, 0.5);
            assert.equal(rs.lanternCharges, 3, `${slug} reaching 0 charges must relight 3 charges at checkpoint`);
            assert.equal(p.x, -1.25);
            assert.equal(p.z, -22.0);
        }

        KoinoniaStoryRescue.close();
        assert.equal(KoinoniaStoryRescue.isOpen(), false);
        assert.equal(doc.getElementById('koinoniaStoryRescueOverlay'), null);
    }

    assert.equal(invokedBuilders.size, 10, 'All 10 distinct Wave 1B diorama builders must be executed');
    assert.equal(renderersDisposed, renderersCreated, 'Every WebGLRenderer must be disposed');
    assert.ok(contextLosses >= 10, 'forceContextLoss must be called on every dispose');
    assert.equal(avatarDisposes, avatarBuilds, 'Every KoinoniaAvatar instance must be disposed');

    // 3. Verify Hub #ehStoryTreasuryModal & #ehRescueModeModal render 5-level diorama chips & Standings across all 3 Wave 1 stories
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
    vm.runInNewContext(hubBody, hubSandbox, { filename: 'ember-haven-3d.v178.vm.js' });
    const { EmberHavenEngine } = hubSandbox.module.exports;

    EmberHavenEngine.sheetEl = doc.createElement('div');
    doc.body.appendChild(EmberHavenEngine.sheetEl);
    EmberHavenEngine.storyState.checkpointsBySlug = {
        'good-samaritan': { currentLevel: 2, highestUnlockedLevel: 2, campaignScore: 840, levelsCleared: 1 },
        'lost-sheep': { currentLevel: 3, highestUnlockedLevel: 3, campaignScore: 1790, levelsCleared: 2 },
        'loaves-and-fishes': { currentLevel: 4, highestUnlockedLevel: 4, campaignScore: 2650, levelsCleared: 3 }
    };
    EmberHavenEngine.renderStoryTreasuryModal();
    const treasuryHtml = EmberHavenEngine.sheetEl.innerHTML;
    assert.ok(treasuryHtml.includes('Resume Level 2') && treasuryHtml.includes('Resume Level 3') && treasuryHtml.includes('Resume Level 4'));
    assert.ok(treasuryHtml.includes('data-eh-story-standings="lost-sheep"'));
    assert.ok(treasuryHtml.includes('data-eh-story-standings="loaves-and-fishes"'));
    assert.ok(treasuryHtml.includes('data-eh-diorama-type="sheepfold_yard"'));
    assert.ok(treasuryHtml.includes('data-eh-diorama-type="twelve_baskets_finale"'));

    // Rotated spotlight in #ehRescueModeModal renders 5-level chips & Resume Level for lost-sheep too
    EmberHavenEngine.storyState.featuredStorySlug = 'lost-sheep';
    EmberHavenEngine.renderRescueModeModal();
    assert.ok(EmberHavenEngine.sheetEl.innerHTML.includes('The Lost Sheep'));
    assert.ok(EmberHavenEngine.sheetEl.innerHTML.includes('Resume Level 3'));
    assert.ok(EmberHavenEngine.sheetEl.innerHTML.includes('Classic Daily Lantern Rescue'), '90s Quick Rescue card must remain untouched');
});

test('v178 Wave 1B Dioramas — 4. fog-portal-v194 SW Precache Parity, Modular Builder Asset & /faq/ v179 Sync', () => {
    const swSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const indexSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const rescueSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-story-rescue.js'), 'utf8');
    const w1bSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-story-dioramas-w1b.js'), 'utf8');
    const hubSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const cssSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');

    assert.ok(swSrc.includes("const CACHE_NAME = 'fog-portal-v194'"));
    assert.ok(swSrc.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v194'"));
    assert.ok(swSrc.includes("'/js/koinonia-story-dioramas-w1b.js?v=194'"));
    assert.ok(swSrc.includes("'/js/koinonia-story-rescue.js?v=194'"));
    assert.ok(swSrc.includes("'/js/ember-haven-3d.js?v=194'"));
    assert.ok(swSrc.includes("'/css/ember-haven-3d.css?v=194'"));
    assert.ok(swSrc.includes('staleWhileRevalidateStatic'));

    assert.ok(indexSrc.includes('fog_sw_reloaded_v194'));
    assert.ok(indexSrc.includes('/js/koinonia-story-dioramas-w1b.js?v=194'));
    assert.ok(indexSrc.includes('/js/koinonia-story-rescue.js?v=194'));
    assert.ok(rescueSrc.includes("from './koinonia-story-dioramas-w1b.js?v=194'"));
    assert.ok(hubSrc.includes("from './koinonia-story-rescue.js?v=194'"));
    assert.equal(/https?:\/\/(?:cdn|unpkg|jsdelivr|cdnjs)/i.test(w1bSrc), false, 'Zero external CDNs in Wave 1B builder pack');
    assert.equal(w1bSrc.includes('preserveDrawingBuffer'), false);
    assert.match(cssSrc, /\.ksr-overlay\s*\{[^}]*z-index:\s*13300/);
    assert.ok(cssSrc.includes('.eh-hud--map-open'));

    assert.equal(FAQ_ASSET_VERSION, '194');
    const faqHtmlDisk = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');
    const faqJsDisk = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8');
    assert.equal(faqHtmlDisk, renderFaqPageHtml({ authenticated: false }));
    assert.ok(faqHtmlDisk.includes('Synced · v194'));
    assert.ok(faqHtmlDisk.includes('35 Unique'));
    assert.ok(faqHtmlDisk.includes('Morning Sheepfold &amp; Gatehouse'));
    assert.ok(faqHtmlDisk.includes('Galilean Shore &amp; Fishing Pier'));
    assert.ok(faqJsDisk.includes('v193'));
});
