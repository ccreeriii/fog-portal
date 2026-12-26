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
    FIVE_LEVEL_STORY_SLUGS,
    EVERGREEN_FEATURED_SLUGS,
    SAMARITAN_LEVELS,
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

test('v177 All-Season Story Rescue — 1. Bethlehem Retired, Evergreen Rotation & 5 Unique Good Samaritan Diorama Worlds', () => {
    // Active catalog omits journey-to-bethlehem; all 7 active entries carry seasonTag: 'all_season'
    assert.equal(STORY_CATALOG.some((s) => s.slug === 'journey-to-bethlehem'), false, 'Active catalog must exclude journey-to-bethlehem');
    assert.deepEqual([...PLAYABLE_STORY_SLUGS], ['good-samaritan', 'lost-sheep', 'loaves-and-fishes', 'road-to-emmaus', 'parable-of-the-sower', 'daniels-steady-light', 'david-smooth-stones']);
    assert.deepEqual([...FIVE_LEVEL_STORY_SLUGS], ['good-samaritan', 'lost-sheep', 'loaves-and-fishes', 'road-to-emmaus', 'parable-of-the-sower', 'daniels-steady-light', 'david-smooth-stones']);
    assert.equal(PLAYABLE_STORIES.length, 7);

    for (const s of STORY_CATALOG) {
        assert.equal(s.seasonTag, 'all_season', `${s.slug} must use all_season tag`);
        assert.notEqual(s.seasonTag, 'christmas');
    }

    // Archived metadata remains resolvable internally for 403 STORY_ARCHIVED vs 404 distinction
    const archivedBeth = getStoryBySlug('journey-to-bethlehem');
    assert.ok(archivedBeth, 'Archived journey-to-bethlehem metadata must resolve internally');
    assert.equal(archivedBeth.playable, false);
    assert.equal(archivedBeth.archived, true);
    assert.equal(getStoryBySlug('unknown-slug-xyz'), null);

    // Featured & seasonal spotlight strictly rotate ONLY evergreen slugs across all 12 months (never Bethlehem!)
    for (const dateStr of ['2026-12-25', '2026-12-01', '2027-01-06', '2026-03-15', '2026-05-10', '2026-08-20']) {
        const feat = getFeaturedStorySlug(dateStr);
        const alias = getSeasonalSpotlightSlug(dateStr);
        assert.equal(alias, feat, 'getSeasonalSpotlightSlug must delegate to getFeaturedStorySlug');
        assert.ok(EVERGREEN_FEATURED_SLUGS.includes(feat), `Featured slug for ${dateStr} must be evergreen`);
        assert.notEqual(feat, 'journey-to-bethlehem', `Must NEVER return journey-to-bethlehem for ${dateStr}`);
    }
    assert.equal(getFeaturedStorySlug(), 'good-samaritan', 'Default featured story starts on good-samaritan');

    // Good Samaritan Lv 1–5 have 5 unique dioramaType values, 3 lantern charges, bonusRelics & sequential objectives
    const expectedDioramas = [
        'market_shop_interior',
        'canyon_ambush',
        'forest_bridge',
        'courtyard_wings',
        'inn_interior_finale'
    ];
    assert.equal(SAMARITAN_LEVELS.length, 5);
    const seenTypes = new Set();
    for (let i = 0; i < 5; i += 1) {
        const lv = getStoryLevel('good-samaritan', i + 1);
        assert.ok(lv);
        assert.equal(lv.dioramaType, expectedDioramas[i]);
        seenTypes.add(lv.dioramaType);
        assert.equal(lv.lanternCharges, 3);
        assert.ok(Array.isArray(lv.objectives) && lv.objectives.length >= 3 && lv.objectives.length <= 4, `Lv ${i + 1} must define 3-4 sequential objectives`);
        assert.ok(Array.isArray(lv.bonusRelics) && lv.bonusRelics.length >= 2, `Lv ${i + 1} must define high-risk bonusRelics`);
        assert.ok(lv.hiddenSpritePos && typeof lv.hiddenSpritePos.x === 'number');
        assert.ok(Array.isArray(lv.echoGates) && lv.echoGates.length >= 1);
        assert.ok(Array.isArray(lv.hazards) && lv.hazards.length >= 1);
    }
    assert.equal(seenTypes.size, 5, 'All 5 Good Samaritan levels must have genuinely unique dioramaType values');

    // Zero Bethlehem / christmas text in active Hub UI & FAQ
    const hubSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');
    const faqJs = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8');
    assert.equal(/Bethlehem|journey-to-bethlehem/i.test(hubSrc), false, 'Hub UI must not display Bethlehem cards or spotlight');
    assert.equal(/Bethlehem/i.test(faqHtml), false, 'FAQ HTML must not mention Bethlehem');
    assert.equal(/Bethlehem/i.test(faqJs), false, 'FAQ JS must not mention Bethlehem');
});

test('v177 All-Season Story Rescue — 2. Backend 403 STORY_ARCHIVED, SQLite Historical Preservation, Combo/Relic/Zero-Hit Scoring & Incognito', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v177-story-'));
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

        const u1 = await runSql(db, `INSERT INTO youth (name) VALUES (?)`, ['Hannah Santos']);
        const u2 = await runSql(db, `INSERT INTO youth (name) VALUES (?)`, ['Lucas Incognito']);
        const hannahId = u1.lastID;
        const lucasId = u2.lastID;

        // Seed a historical journey-to-bethlehem row to verify SQLite backward-safety (NEVER dropped/deleted!)
        await runSql(
            db,
            `INSERT INTO koinonia_story_progress (youth_id, story_slug, completions, bronze_unlocked, silver_unlocked, gold_unlocked, best_seconds, last_played_at)
             VALUES (?, 'journey-to-bethlehem', 2, 1, 1, 1, 140, '2025-12-25 18:00:00')`,
            [hannahId]
        );
        await runSql(
            db,
            `INSERT INTO koinonia_preferences (youth_id, incognito_mode, share_first_name_only) VALUES (?, 1, 1)`,
            [lucasId]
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
            getManilaTime: () => '2026-12-25 15:00:00'
        });

        const hannahHdr = { 'x-test-youth-id': String(hannahId) };
        const lucasHdr = { 'x-test-youth-id': String(lucasId) };

        // 2a. GET /stories on Dec 25 omits journey-to-bethlehem & features evergreen rotation + level diorama metadata
        const catalogRes = await dispatchRequest(app, '/api/koinonia/stories', { headers: hannahHdr });
        assert.equal(catalogRes.status, 200);
        assert.match(String(catalogRes.headers['cache-control'] || ''), /no-store/i);
        assert.equal(catalogRes.json.stories.some((s) => s.slug === 'journey-to-bethlehem'), false);
        const expectedDec25Featured = getFeaturedStorySlug('2026-12-25');
        assert.ok(EVERGREEN_FEATURED_SLUGS.includes(expectedDec25Featured));
        assert.notEqual(expectedDec25Featured, 'journey-to-bethlehem');
        assert.equal(catalogRes.json.featuredStorySlug, expectedDec25Featured);
        assert.equal(catalogRes.json.seasonalSpotlightSlug, expectedDec25Featured);
        const sam = catalogRes.json.stories.find((s) => s.slug === 'good-samaritan');
        assert.ok(sam && Array.isArray(sam.levels) && sam.levels.length === 5);
        assert.equal(sam.levels[0].dioramaType, 'market_shop_interior');
        assert.equal(sam.levels[0].lanternCharges, 3);
        assert.ok(Array.isArray(sam.levels[0].objectives) && sam.levels[0].objectives.length === 4);

        // 2b. Archived journey-to-bethlehem rejects complete / level complete / save-checkpoint with 403 STORY_ARCHIVED
        for (const ep of [
            { url: '/api/koinonia/stories/journey-to-bethlehem/complete', body: { durationSeconds: 120, completedBeatCount: 3 } },
            { url: '/api/koinonia/stories/journey-to-bethlehem/levels/1/complete', body: { durationSeconds: 120 } },
            { url: '/api/koinonia/stories/journey-to-bethlehem/save-checkpoint', body: { currentLevel: 1 } }
        ]) {
            const res = await dispatchRequest(app, ep.url, { method: 'POST', headers: hannahHdr, body: ep.body });
            assert.equal(res.status, 403, `${ep.url} must return 403`);
            assert.equal(res.json.error, 'STORY_ARCHIVED', `${ep.url} must return STORY_ARCHIVED`);
        }

        // Unknown slug still returns 404 STORY_NOT_FOUND
        const unknownRes = await dispatchRequest(app, '/api/koinonia/stories/not-a-story/complete', {
            method: 'POST',
            headers: hannahHdr,
            body: { durationSeconds: 120, completedBeatCount: 3 }
        });
        assert.equal(unknownRes.status, 404);
        assert.equal(unknownRes.json.error, 'STORY_NOT_FOUND');

        // Verify historical SQLite row for journey-to-bethlehem is untouched!
        const histRow = await getSql(db, `SELECT completions FROM koinonia_story_progress WHERE youth_id = ? AND story_slug = 'journey-to-bethlehem'`, [hannahId]);
        assert.equal(histRow && histRow.completions, 2, 'Historical SQLite rows must remain intact');

        // 2c. LEVEL_LOCKED & INVALID_RUN_DURATION checks on good-samaritan
        const lockedRes = await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/levels/2/complete', {
            method: 'POST',
            headers: hannahHdr,
            body: { durationSeconds: 150 }
        });
        assert.equal(lockedRes.status, 403);
        assert.equal(lockedRes.json.error, 'LEVEL_LOCKED');

        const badDur = await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/levels/1/complete', {
            method: 'POST',
            headers: hannahHdr,
            body: { durationSeconds: 10 }
        });
        assert.equal(badDur.status, 400);
        assert.equal(badDur.json.error, 'INVALID_RUN_DURATION');

        // 2d. Server-authoritative score clamping for maxCombo (1..4), bonusRelicsFound (0..2 on Lv 1) & zeroHitClear (+100)
        const lv1Res = await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/levels/1/complete', {
            method: 'POST',
            headers: { ...hannahHdr, 'x-idempotency-key': 'v177-hannah-lv1-0001' },
            body: {
                durationSeconds: 160,
                spriteFound: true,
                echoFirstTryCount: 1,
                maxStreak: 4,
                maxCombo: 99,           // clamped to 4
                bonusRelicsFound: 50,   // Lv 1 has 2 bonusRelics -> clamped to 2
                hitsTaken: 0            // zeroHitClear = true (+100)
            }
        });
        assert.equal(lv1Res.status, 200);
        const expected = computeLevelScore({
            levelNum: 1,
            timeLimitSeconds: 240,
            durationSeconds: 160,
            echoFirstTryCount: 1,
            maxStreak: 4,
            spriteFound: true,
            echoGateCount: 1,
            maxCombo: 4,
            bonusRelicsFound: 2,
            maxBonusRelics: 2,
            zeroHitClear: true,
            challengeTier: 'hard_pilot'
        });
        assert.equal(lv1Res.json.scoreBreakdown.maxCombo, 4);
        assert.equal(lv1Res.json.scoreBreakdown.comboBonus, 225);
        assert.equal(lv1Res.json.scoreBreakdown.bonusRelicsFound, 2);
        assert.equal(lv1Res.json.scoreBreakdown.relicBonus, 120);
        assert.equal(lv1Res.json.scoreBreakdown.zeroHitBonus, 100);
        assert.equal(lv1Res.json.scoreBreakdown.totalScore, expected.totalScore);

        // 2e. Incognito player clears Lv 1 faster (90s) -> excluded from public leaderboard & leader bestSeconds!
        await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/levels/1/complete', {
            method: 'POST',
            headers: { ...lucasHdr, 'x-idempotency-key': 'v177-lucas-lv1-0001' },
            body: { durationSeconds: 90, spriteFound: true, echoFirstTryCount: 1, maxCombo: 4, bonusRelicsFound: 2, hitsTaken: 0 }
        });

        const lbRes = await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/leaderboard', { headers: hannahHdr });
        assert.equal(lbRes.status, 200);
        assert.equal(lbRes.json.totalPlayers, 1, 'Incognito player must be excluded from leaderboard');
        assert.equal(lbRes.json.topPlayers[0].displayName, 'Hannah');

        const afterCat = await dispatchRequest(app, '/api/koinonia/stories', { headers: hannahHdr });
        const samAfter = afterCat.json.stories.find((s) => s.slug === 'good-samaritan');
        assert.equal(samAfter.levels[0].bestSeconds, 160, 'Leader bestSeconds must exclude incognito player (160s, not 90s)');
    } finally {
        await closeDb(db);
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('v177 All-Season Story Rescue — 3. Node VM Runtime Test Across All 5 Good Samaritan Diorama Worlds, Physical Non-Teleport Echo Gates, 3 Lantern Charges, Checkpoint Reset & Dispose', async () => {
    class MockEl {
        constructor(tag, doc) {
            this.tagName = String(tag || 'DIV').toUpperCase();
            this.ownerDocument = doc;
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
        setAttribute(k, v) {
            const key = String(k);
            const val = String(v);
            this.attributes.set(key, val);
            if (key === 'id') this.id = val;
            if (key === 'class') this.className = val;
        }
        getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
        appendChild(ch) {
            ch.parentNode = this;
            this.children.push(ch);
            return ch;
        }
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
            let cur = this;
            while (cur) {
                const set = cur.listeners.get(ev.type);
                if (set) for (const fn of set) fn(ev);
                cur = cur.parentNode;
            }
        }
        matches(sel) {
            const m = String(sel || '').trim().match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
            if (m) {
                const v = this.getAttribute(m[1]);
                return m[2] === undefined ? v !== null : v === m[2];
            }
            if (sel.startsWith('#')) return this.id === sel.slice(1);
            return false;
        }
        closest(sel) {
            let cur = this;
            while (cur) {
                if (cur.matches(sel)) return cur;
                cur = cur.parentNode;
            }
            return null;
        }
        querySelector(sel) {
            for (const ch of this.children) {
                if (ch.matches(sel)) return ch;
                const d = ch.querySelector(sel);
                if (d) return d;
            }
            return null;
        }
        set innerHTML(html) {
            this._innerHTML = String(html || '');
            this._textContent = this._innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            this.children = [];
            const re = /<(div|button|span|ol|li)\b([^>]*)>/gi;
            let match;
            while ((match = re.exec(this._innerHTML)) !== null) {
                const attrs = match[2] || '';
                if (!/data-ksr-/.test(attrs)) continue;
                const ch = new MockEl(match[1], this.ownerDocument);
                const attrRe = /([a-zA-Z0-9_-]+)="([^"]*)"/g;
                let am;
                while ((am = attrRe.exec(attrs)) !== null) ch.setAttribute(am[1], am[2]);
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

    class Vec3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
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
            this.scale.setScalar = (s) => this.scale.set(s, s, s);
            this.children = [];
            this.parent = null;
            this.visible = true;
            this.userData = {};
            this.matrix = {};
        }
        add(...o) { for (const x of o) { x.parent = this; this.children.push(x); } return this; }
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
        setPixelRatio(r) { assert.ok(r <= 2); }
        setSize() {}
        render() {}
        dispose() { renderersDisposed += 1; }
        forceContextLoss() { contextLosses += 1; }
    }

    const THREE = {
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

    const rawSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-story-rescue.js'), 'utf8');
    const body = rawSrc
        .slice(rawSrc.indexOf('const STORY_OVERLAY_ID ='))
        .replace(/export\s+const\s+KoinoniaStoryRescue\s*=/, 'const KoinoniaStoryRescue =')
        .replace(/export\s+default\s+KoinoniaStoryRescue\s*;/, 'module.exports = { KoinoniaStoryRescue, KoinoniaStoryRescueEngine };');

    const sandbox = {
        THREE, window: mockWin, document: doc,
        console: { error() {}, warn() {}, log() {} },
        localStorage: { getItem: () => null, setItem() {} },
        performance: { now: () => nowMs },
        requestAnimationFrame: mockWin.requestAnimationFrame,
        cancelAnimationFrame: mockWin.cancelAnimationFrame,
        fetch: async () => ({
            ok: true,
            json: async () => ({
                ok: true,
                checkpoint: { currentLevel: 1, highestUnlockedLevel: 1, campaignScore: 850, levelsCleared: 1 },
                ranking: {
                    totalPlayers: 2,
                    topPlayers: [
                        { rank: 1, displayName: 'Hannah', levelsCleared: 1, campaignScore: 950, robeColor: 'ember-orange', isSelf: false },
                        { rank: 2, displayName: 'Grace', levelsCleared: 1, campaignScore: 850, robeColor: 'sky-blue', isSelf: true }
                    ],
                    callerStanding: { score: 850, levelsCleared: 1, rank: 2, gapToNext: 100, isIncognito: false },
                    disclaimer: 'Story Game Best — celebrates fun, focus & participation, not a holiness score.'
                }
            })
        }),
        module: { exports: {} },
        exports: {},
        Math, Number, String, Array, Object, Set, Map, Date, Float32Array, Boolean, Promise, Error, encodeURIComponent
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(body, sandbox, { filename: 'koinonia-story-rescue.v177.vm.js' });
    const { KoinoniaStoryRescue, KoinoniaStoryRescueEngine } = sandbox.module.exports;

    const stepFrames = (count = 3, dtMs = 45) => {
        for (let i = 0; i < count; i += 1) {
            nowMs += dtMs;
            const entries = [...rafQueue.entries()];
            rafQueue.clear();
            for (const [, cb] of entries) cb(nowMs);
        }
    };

    // Archived journey-to-bethlehem must refuse to open
    assert.equal(KoinoniaStoryRescue.open('journey-to-bethlehem'), false, 'Archived journey-to-bethlehem must return false on open()');

    // Run through ALL 5 Good Samaritan levels and verify unique diorama builders + physical non-teleport Echo Gates + Lantern Charges + Checkpoint Reset!
    const expectedBuilders = [
        ['market_shop_interior', 'buildMarketShopDiorama'],
        ['canyon_ambush', 'buildCanyonAmbushDiorama'],
        ['forest_bridge', 'buildForestBridgeDiorama'],
        ['courtyard_wings', 'buildCourtyardWingsDiorama'],
        ['inn_interior_finale', 'buildInnInteriorDiorama']
    ];

    const invokedBuilders = new Set();
    for (let lvNum = 1; lvNum <= 5; lvNum += 1) {
        const opened = KoinoniaStoryRescue.open('good-samaritan', { levelNum: lvNum, allowAnyLevel: true });
        assert.equal(opened, true, `Good Samaritan Lv ${lvNum} must open cleanly`);

        const [expType, expBuilder] = expectedBuilders[lvNum - 1];
        assert.equal(KoinoniaStoryRescueEngine.world.dioramaType, expType, `Lv ${lvNum} dioramaType mismatch`);
        assert.equal(KoinoniaStoryRescueEngine.world.dioramaBuilderName, expBuilder, `Lv ${lvNum} builder mismatch`);
        invokedBuilders.add(expBuilder);

        const ov = doc.getElementById('koinoniaStoryRescueOverlay');
        assert.ok(ov && Number(ov.style.zIndex) === 13300, `Lv ${lvNum} must stack at z-index 13300`);

        // Spark intro -> Begin -> verify competitive HUD (Lantern Charges, Combo, Gold Split, Bonus Relics, Sprite, Timer)
        const spark = ov.querySelector('[data-ksr-spark]');
        assert.ok(spark && spark.innerHTML.includes('Lantern Charges'));
        const beginBtn = spark.querySelector('[data-ksr-begin="1"]');
        beginBtn.dispatchEvent({ type: 'click', target: beginBtn });

        const hud = ov.querySelector('[data-ksr-hud]');
        assert.ok(hud.innerHTML.includes('data-ksr-charges="1"'), `Lv ${lvNum} HUD must show 3 Lantern Charge pips`);
        assert.ok(hud.innerHTML.includes('Gold ≤'), `Lv ${lvNum} HUD must show Gold split target`);
        assert.ok(hud.innerHTML.includes('data-ksr-relics="1"'), `Lv ${lvNum} HUD must show Bonus Relics counter`);

        // Level-specific interactive verification
        if (lvNum === 3) {
            assert.equal(KoinoniaStoryRescueEngine.world.bridgeLevers.length, 2, 'Lv 3 must spawn 2 interactive wooden bridge levers');
            const lever0 = KoinoniaStoryRescueEngine.world.bridgeLevers[0];
            assert.equal(lever0.blockerActive, true);
            KoinoniaStoryRescueEngine.pullBridgeLever(lever0);
            assert.equal(lever0.pulled, true);
            assert.equal(lever0.blockerActive, false);
        }
        if (lvNum === 5) {
            assert.equal(KoinoniaStoryRescueEngine.world.careStations.length, 4, 'Lv 5 Inn must spawn 4 sequential care stations');
        }

        // Physical NON-TELEPORT Echo Gate verification!
        const gate0 = KoinoniaStoryRescueEngine.world.echoGates[0];
        assert.ok(gate0 && gate0.blockerActive === true, `Lv ${lvNum} Echo Gate 0 must start physically closed`);

        // Place player in front of the gate and test WRONG gate first -> -1 Lantern Charge (3 -> 2), -5s, Combo -> x1!
        const rs = KoinoniaStoryRescueEngine.runState;
        rs.comboMultiplier = 3;
        const p = KoinoniaStoryRescueEngine.world.playerGroup.position;
        p.set(gate0.x, 0, gate0.z + 2.5);

        const wrongArg = gate0.data.gateType === 'letter_cipher' ? 'WRONGWORD' : (gate0.data.correctIndex === 0 ? 1 : 0);
        const rightArg = gate0.data.gateType === 'letter_cipher' ? gate0.data.answerWord : gate0.data.correctIndex;
        const wrongOk = KoinoniaStoryRescueEngine.resolveEchoGateChoice(0, wrongArg);
        assert.equal(wrongOk, false);
        assert.equal(rs.lanternCharges, 2, `Lv ${lvNum} wrong gate must decrement Lantern Charges 3 -> 2`);
        assert.equal(rs.comboMultiplier, 1, `Lv ${lvNum} wrong gate must reset Combo -> 1`);
        assert.equal(rs.penaltySec, 10, `Lv ${lvNum} wrong gate must apply -10s Hard-Mode penalty`);

        // Test CORRECT Echo Gate -> ZERO player position snap/teleport! Gate physically opens instead!
        const beforeX = p.x;
        const beforeZ = p.z;
        const rightOk = KoinoniaStoryRescueEngine.resolveEchoGateChoice(0, rightArg);
        assert.equal(rightOk, true);
        assert.equal(p.x, beforeX, `Lv ${lvNum} correct Echo Gate must NOT teleport player X`);
        assert.equal(p.z, beforeZ, `Lv ${lvNum} correct Echo Gate must NOT teleport player Z`);
        assert.equal(gate0.blockerActive, false, `Lv ${lvNum} correct Echo Gate must open physical collision blocker`);
        assert.equal(gate0.opening, true, `Lv ${lvNum} correct Echo Gate must animate physical door/drawbridge open`);
        stepFrames(5);
        assert.ok(gate0.openProgress > 0.3, `Lv ${lvNum} Echo Gate physical openProgress must advance smoothly`);

        // On Lv 1, drain remaining 2 Lantern Charges -> verify checkpoint restart (3 charges restored, elapsed clock keeps running!)
        if (lvNum === 1) {
            KoinoniaStoryRescueEngine.world.lastCheckpointPos.set(1.5, 0, -20.0);
            const elapsedBefore = rs.elapsedSec;
            KoinoniaStoryRescueEngine.applyLanternHit('Gust 1', 0, 0.5);
            assert.equal(rs.lanternCharges, 1);
            KoinoniaStoryRescueEngine.applyLanternHit('Gust 2', 0, 0.5);
            assert.equal(rs.lanternCharges, 3, 'Reaching 0 charges must restore 3 Lantern Charges at checkpoint');
            assert.equal(rs.comboMultiplier, 1, 'Checkpoint reset must keep combo at 1');
            assert.equal(p.x, 1.5);
            assert.equal(p.z, -20.0);
            assert.ok(rs.elapsedSec >= elapsedBefore, 'Elapsed clock must keep running across checkpoint resets');

            // Save button opens Ranking Pop-up with Top 10 Players & gap to next rank
            const saveBtn = hud.querySelector('[data-ksr-save="1"]');
            saveBtn.dispatchEvent({ type: 'click', target: saveBtn });
            await new Promise((r) => setImmediate(r));
            const card = ov.querySelector('[data-ksr-card]');
            assert.ok(card && card.hidden === false && card.innerHTML.includes('data-ksr-ranking-popup="1"'));
            assert.ok(card.innerHTML.includes('100 pts to next rank'));
        }

        KoinoniaStoryRescue.close();
        assert.equal(KoinoniaStoryRescue.isOpen(), false);
        assert.equal(doc.getElementById('koinoniaStoryRescueOverlay'), null);
    }

    assert.equal(invokedBuilders.size, 5, 'All 5 distinct diorama builders must be invoked across Lv 1..5');
    assert.equal(renderersDisposed, renderersCreated, 'Every WebGLRenderer must be disposed');
    assert.ok(contextLosses >= 5, 'forceContextLoss must be called on every dispose');
    assert.ok(avatarBuilds >= 5 && avatarDisposes >= 5, 'KoinoniaAvatar build & dispose must stay paired');
});

test('v177 All-Season Story Rescue — 4. SW fog-portal-v194 Precache, SWR Preservation & /faq/ v179 Sync', () => {
    const swSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const indexSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const hubSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const cssSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');

    assert.ok(swSrc.includes("const CACHE_NAME = 'fog-portal-v194'"));
    assert.ok(swSrc.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v194'"));
    assert.ok(swSrc.includes("'/js/koinonia-story-rescue.js?v=194'"));
    assert.ok(swSrc.includes("'/js/ember-haven-3d.js?v=194'"));
    assert.ok(swSrc.includes("'/css/ember-haven-3d.css?v=194'"));
    assert.ok(swSrc.includes('staleWhileRevalidateStatic'), 'SW must keep staleWhileRevalidateStatic intact');
    assert.ok(indexSrc.includes('fog_sw_reloaded_v194'));
    assert.ok(indexSrc.includes('/js/koinonia-story-rescue.js?v=194'));
    assert.ok(hubSrc.includes("from './koinonia-story-rescue.js?v=194'"));
    assert.match(cssSrc, /\.ksr-overlay\s*\{[^}]*z-index:\s*13300/);
    assert.ok(cssSrc.includes('.eh-hud--map-open'));

    assert.equal(FAQ_ASSET_VERSION, '194');
    const faqHtmlDisk = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');
    const faqJsDisk = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8');
    assert.equal(faqHtmlDisk, renderFaqPageHtml({ authenticated: false }));
    assert.ok(faqHtmlDisk.includes('Synced · v194'));
    assert.ok(faqHtmlDisk.includes('Jerusalem Market &amp; Herbalist Shop'));
    assert.ok(faqHtmlDisk.includes('3 Lantern Charges'));
    assert.ok(faqHtmlDisk.includes('Physical Non-Teleport Echo Gates'));
    assert.ok(faqJsDisk.includes('v193'));
});
