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
    PLAYABLE_STORY_SLUGS,
    SAMARITAN_LEVELS,
    LOST_SHEEP_LEVELS,
    getStoryBySlug,
    getStoryLevel,
    computeLevelScore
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

function countWords(text) {
    return String(text || '').trim().split(/\s+/).filter(Boolean).length;
}

// =========================================================================
// 1. CATALOG VERIFICATION — HARD-MODE PILOT (GOOD SAMARITAN & LOST SHEEP)
// =========================================================================
test('v181 Hard-Mode Pilot — 1. Catalog Hard-Mode Locks, Plain Story Scrolls, Clue Stones, Zero Free-Text & Intact Other Stories', () => {
    const hardSlugs = ['good-samaritan', 'lost-sheep'];
    const otherSlugs = [
        'loaves-and-fishes',
        'road-to-emmaus',
        'parable-of-the-sower',
        'daniels-steady-light',
        'david-smooth-stones'
    ];
    assert.deepEqual([...PLAYABLE_STORY_SLUGS], [...hardSlugs, ...otherSlugs]);
    assert.equal(SAMARITAN_LEVELS.length, 5);
    assert.equal(LOST_SHEEP_LEVELS.length, 5);

    const taglishRe = /\b(kuya|ate|naman|tara|barkada|bayanihan|salamat|kamusta|kumusta|po)\b/i;

    for (const slug of hardSlugs) {
        const story = getStoryBySlug(slug);
        assert.ok(story, `${slug} must exist`);
        assert.equal(story.challengeTier, 'hard_pilot');
        assert.equal(story.lifelinesPerLevel, 2);
        assert.equal(story.wrongGatePenaltySeconds, 10);
        assert.equal(story.wrongGateLockoutMs, 4000);
        assert.equal(story.scrollPeekPenaltySeconds, 10);
        assert.equal(story.hazardSpeedScale, 1.28);
        assert.equal(story.hitInvulnSeconds, 0.85);
        assert.equal(story.mode, 'five_level');
        assert.equal(story.levelCount, 5);
        assert.equal(story.seasonTag, 'all_season');

        const gateTypesSeen = new Set();
        for (let lvNum = 1; lvNum <= 5; lvNum += 1) {
            const lv = getStoryLevel(slug, lvNum);
            assert.ok(lv);
            assert.equal(lv.challengeTier, 'hard_pilot');
            assert.equal(lv.lanternCharges, 3);
            assert.equal(lv.hazardSpeedScale, 1.28);
            assert.equal(lv.hitInvulnSeconds, 0.85);
            assert.ok(lv.parSeconds >= 165 && lv.parSeconds <= 205, `${slug} Lv ${lvNum} parSeconds must be 165..205`);
            assert.ok(lv.timeLimitSeconds >= 240 && lv.timeLimitSeconds <= 270);

            // Plain-English Story Scroll without highlight tags or ALL-CAPS answer giveaways
            assert.ok(lv.storyScroll && lv.storyScroll.ref && lv.storyScroll.title && lv.storyScroll.excerpt);
            assert.equal(/\*\*|<\/?[a-z]+>/i.test(lv.storyScroll.excerpt), false, `${slug} Lv ${lvNum} storyScroll must not contain highlight tags`);
            assert.equal(taglishRe.test(lv.storyScroll.excerpt), false);

            // Exactly 2 Clue Stones tucked off-path
            assert.ok(Array.isArray(lv.clueStones) && lv.clueStones.length === 2, `${slug} Lv ${lvNum} must have 2 clueStones`);
            for (const cs of lv.clueStones) {
                assert.ok(cs.id && typeof cs.x === 'number' && typeof cs.z === 'number' && cs.label && cs.hint);
            }

            // Rich mix of 3 gate types; each level has >= 1 word_bank or letter_cipher; Lv 3-5 has letter_cipher
            assert.ok(Array.isArray(lv.echoGates) && lv.echoGates.length >= 1);
            let hasWordOrCipher = false;
            let hasCipher = false;
            for (const g of lv.echoGates) {
                gateTypesSeen.add(g.gateType);
                assert.ok(['hard_choice', 'word_bank', 'letter_cipher'].includes(g.gateType));
                assert.ok(g.verseRef && g.echoLine && g.clueHint);
                assert.ok(countWords(g.echoLine) <= 14, `${slug} Lv ${lvNum} echoLine <= 14 words`);
                assert.equal(taglishRe.test(g.echoLine), false);

                if (g.gateType === 'hard_choice') {
                    assert.ok(Array.isArray(g.choices) && g.choices.length === 4, `${slug} Lv ${lvNum} hard_choice must have 4 choices`);
                    assert.ok(Number.isInteger(g.correctIndex) && g.correctIndex >= 0 && g.correctIndex < 4);
                } else if (g.gateType === 'word_bank') {
                    hasWordOrCipher = true;
                    assert.ok(g.blankSentence && g.blankSentence.includes('_____'));
                    assert.ok(Array.isArray(g.wordBank) && g.wordBank.length === 8, `${slug} Lv ${lvNum} word_bank must have 8 words`);
                    assert.ok(g.answerWord && g.wordBank[g.correctIndex].toLowerCase() === g.answerWord.toLowerCase());
                    assert.ok(Array.isArray(g.decoyEliminateIndices) && g.decoyEliminateIndices.length === 4);
                    assert.equal(g.decoyEliminateIndices.includes(g.correctIndex), false);
                    assert.ok(new RegExp(`\\b${g.answerWord}\\b`, 'i').test(lv.storyScroll.excerpt), `${slug} Lv ${lvNum} storyScroll must naturally contain "${g.answerWord}"`);
                } else if (g.gateType === 'letter_cipher') {
                    hasWordOrCipher = true;
                    hasCipher = true;
                    assert.ok(/^[A-Z]{6,10}$/.test(g.answerWord), `${slug} Lv ${lvNum} cipher answerWord must be 6-10 uppercase A-Z`);
                    assert.ok(Array.isArray(g.decoyLetters) && g.decoyLetters.length >= 4 && g.decoyLetters.length <= 5);
                    assert.ok(g.cluePrompt);
                    assert.ok(new RegExp(`\\b${g.answerWord}\\b`, 'i').test(lv.storyScroll.excerpt), `${slug} Lv ${lvNum} storyScroll must naturally contain "${g.answerWord}"`);
                    assert.equal(lv.storyScroll.excerpt.includes(g.answerWord), false, `${slug} Lv ${lvNum} storyScroll must NOT capitalize "${g.answerWord}"`);
                }
            }
            assert.equal(hasWordOrCipher, true, `${slug} Lv ${lvNum} must include word_bank or letter_cipher`);
            if (lvNum >= 3) {
                assert.equal(hasCipher, true, `${slug} Lv ${lvNum} must include letter_cipher`);
            }
        }
        assert.deepEqual([...gateTypesSeen].sort(), ['hard_choice', 'letter_cipher', 'word_bank']);
    }

    // Full 7-story Hard-Mode rollout (v228): all other 5 stories also carry hard_pilot & journey-to-bethlehem stays archived
    for (const slug of otherSlugs) {
        const s = getStoryBySlug(slug);
        assert.ok(s && s.playable === true && s.archived === false);
        assert.equal(s.challengeTier, 'hard_pilot');
    }
    const beth = getStoryBySlug('journey-to-bethlehem');
    assert.ok(beth && beth.archived === true && beth.playable === false);

    // Zero free-text <input>/<textarea> anywhere in koinonia-story-rescue.js
    const rescueSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-story-rescue.js'), 'utf8');
    assert.equal(/<input\b|<textarea\b/i.test(rescueSrc), false, 'koinonia-story-rescue.js must contain ZERO <input> or <textarea> tags');

    // Backward-compatible computeLevelScore checks
    const scholarYes = computeLevelScore({
        levelNum: 1, timeLimitSeconds: 240, durationSeconds: 150,
        echoFirstTryCount: 1, echoGateCount: 1, challengeTier: 'hard_pilot',
        lifelinesUsed: 0, scrollPeeks: 0, clueStonesFound: 2
    });
    assert.equal(scholarYes.scholarBonus, 150);
    assert.equal(scholarYes.clueStoneBonus, 70);

    const scholarNoLifeline = computeLevelScore({
        levelNum: 1, timeLimitSeconds: 240, durationSeconds: 150,
        echoFirstTryCount: 1, echoGateCount: 1, challengeTier: 'hard_pilot',
        lifelinesUsed: 1, scrollPeeks: 0, clueStonesFound: 1
    });
    assert.equal(scholarNoLifeline.scholarBonus, 0);
    assert.equal(scholarNoLifeline.clueStoneBonus, 35);

    const scholarNoPeek = computeLevelScore({
        levelNum: 1, timeLimitSeconds: 240, durationSeconds: 150,
        echoFirstTryCount: 1, echoGateCount: 1, challengeTier: 'hard_pilot',
        lifelinesUsed: 0, scrollPeeks: 1, clueStonesFound: 99
    });
    assert.equal(scholarNoPeek.scholarBonus, 0);
    assert.equal(scholarNoPeek.clueStonesFound, 2);
    assert.equal(scholarNoPeek.clueStoneBonus, 70);
});

// =========================================================================
// 2. BACKEND API TEST — SCHOLAR BONUS, CLUE STONE CLAMPING, 400/403 & INCOGNITO
// =========================================================================
test('v181 Hard-Mode Pilot — 2. Backend API Scholar Bonus, Clamping, Validation 400, Archived 403 & Matthew 6 Incognito', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v181-api-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const db = new sqlite3.Database(dbPath);

    try {
        await runSql(db, `
            CREATE TABLE youth (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT,
                ministry_role TEXT DEFAULT 'Member',
                status TEXT DEFAULT 'Active',
                is_active INTEGER DEFAULT 1
            )
        `);
        await runSql(db, `
            CREATE TABLE gamification_points (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                youth_id INTEGER UNIQUE NOT NULL,
                points INTEGER DEFAULT 0,
                updated_at TEXT
            )
        `);
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        await initOfflineIdempotencySchema(db);

        const m1 = await runSql(db, `INSERT INTO youth (name, email) VALUES (?, ?)`, ['Daniel Reyes', 'daniel@test.local']);
        const m2 = await runSql(db, `INSERT INTO youth (name, email) VALUES (?, ?)`, ['Miriam Cruz', 'miriam@test.local']);
        const danielId = m1.lastID;
        const miriamId = m2.lastID;
        await runSql(db, `INSERT INTO gamification_points (youth_id, points) VALUES (?, 0), (?, 0)`, [danielId, miriamId]);
        // Miriam turns on Matthew 6 Incognito Mode
        await runSql(db, `
            INSERT INTO koinonia_preferences (youth_id, incognito_mode, share_first_name_only)
            VALUES (?, 1, 1)
        `, [miriamId]);

        const app = express();
        app.use(express.json());
        const requireAuth = (req, res, next) => {
            const rawId = Number(req.headers['x-test-youth-id']);
            if (!rawId) return res.status(401).json({ ok: false, error: 'AUTH_REQUIRED' });
            req.auth = { youthId: rawId, userId: rawId };
            req.user = { id: rawId, youth_id: rawId, role: 'Member' };
            next();
        };
        const offlineIdempotencyMiddleware = createIdempotencyMiddleware(db);
        mountKoinoniaRoutes(app, {
            db,
            requireAuth,
            offlineIdempotencyMiddleware,
            getManilaTime: () => '2026-12-26 10:30:00'
        });

        const danielHdr = { 'x-test-youth-id': String(danielId) };
        const miriamHdr = { 'x-test-youth-id': String(miriamId) };

        // 2a. GET /api/koinonia/stories includes Hard-Mode metadata & Cache-Control: no-store, private
        const storiesRes = await dispatchRequest(app, '/api/koinonia/stories', { headers: danielHdr });
        assert.equal(storiesRes.status, 200);
        assert.ok(String(storiesRes.headers['cache-control'] || '').includes('no-store'));
        assert.ok(String(storiesRes.headers['cache-control'] || '').includes('private'));
        const sam = storiesRes.json.stories.find((s) => s.slug === 'good-samaritan');
        const sheep = storiesRes.json.stories.find((s) => s.slug === 'lost-sheep');
        const loaves = storiesRes.json.stories.find((s) => s.slug === 'loaves-and-fishes');
        assert.equal(sam.challengeTier, 'hard_pilot');
        assert.equal(sam.lifelinesPerLevel, 2);
        assert.ok(sam.levels[0].storyScroll && sam.levels[0].clueStones.length === 2);
        assert.equal(sheep.challengeTier, 'hard_pilot');
        assert.ok(sheep.levels[4].storyScroll && sheep.levels[4].clueStones.length === 2);
        assert.equal(loaves.challengeTier, 'hard_pilot');

        // 2b. Archived journey-to-bethlehem strictly returns 403 STORY_ARCHIVED
        const archRes = await dispatchRequest(app, '/api/koinonia/stories/journey-to-bethlehem/levels/1/complete', {
            method: 'POST',
            headers: { ...danielHdr, 'x-idempotency-key': 'v181-arch-000001' },
            body: { durationSeconds: 120 }
        });
        assert.equal(archRes.status, 403);
        assert.equal(archRes.json.error, 'STORY_ARCHIVED');

        // 2c. Validation rejects negative/non-numeric/free-text fields with 400
        for (const [idx, badBody] of [
            { durationSeconds: 140, lifelinesUsed: -1 },
            { durationSeconds: 140, scrollPeeks: 'oops' },
            { durationSeconds: 140, clueStonesFound: -3 },
            { durationSeconds: 140, note: 'free text blocked' }
        ].entries()) {
            const badRes = await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/levels/1/complete', {
                method: 'POST',
                headers: { ...danielHdr, 'x-idempotency-key': `v181-bad-payload-00${idx}` },
                body: badBody
            });
            assert.equal(badRes.status, 400);
            assert.equal(badRes.json.error, 'INVALID_STORY_PAYLOAD');
        }

        // 2d. Clean Scholar Run (0 lifelines, 0 peeks, all gates 1st try) + spoofed clueStonesFound: 99 -> clamped to 2 (+70) & scholarBonus (+150)
        const scholarRes = await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/levels/1/complete', {
            method: 'POST',
            headers: { ...danielHdr, 'x-idempotency-key': 'v181-sam-lv1-scholar' },
            body: {
                durationSeconds: 150,
                spriteFound: true,
                echoFirstTryCount: 1,
                lifelinesUsed: 0,
                scrollPeeks: 0,
                clueStonesFound: 99,
                hitsTaken: 0
            }
        });
        assert.equal(scholarRes.status, 200);
        assert.equal(scholarRes.json.scoreBreakdown.scholarBonus, 150);
        assert.equal(scholarRes.json.scoreBreakdown.clueStonesFound, 2);
        assert.equal(scholarRes.json.scoreBreakdown.clueStoneBonus, 70);

        // 2e. Run with lifeline used on Lv 2 -> scholarBonus === 0!
        const lifelineRes = await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/levels/2/complete', {
            method: 'POST',
            headers: { ...danielHdr, 'x-idempotency-key': 'v181-sam-lv2-life' },
            body: {
                durationSeconds: 165,
                echoFirstTryCount: 2,
                lifelinesUsed: 1,
                scrollPeeks: 0,
                clueStonesFound: 1
            }
        });
        assert.equal(lifelineRes.status, 200);
        assert.equal(lifelineRes.json.scoreBreakdown.scholarBonus, 0);
        assert.equal(lifelineRes.json.scoreBreakdown.lifelinesUsed, 1);
        assert.equal(lifelineRes.json.scoreBreakdown.clueStoneBonus, 35);

        // 2f. Backward-compatible /api/ember-haven alias on lost-sheep with scrollPeeks: 1 -> scholarBonus === 0!
        const aliasPeekRes = await dispatchRequest(app, '/api/ember-haven/stories/lost-sheep/levels/1/complete', {
            method: 'POST',
            headers: { ...danielHdr, 'x-idempotency-key': 'v181-sheep-lv1-peek' },
            body: {
                durationSeconds: 155,
                echoFirstTryCount: 1,
                lifelinesUsed: 0,
                scrollPeeks: 1,
                clueStonesFound: 2
            }
        });
        assert.equal(aliasPeekRes.status, 200);
        assert.equal(aliasPeekRes.json.scoreBreakdown.scholarBonus, 0);
        assert.equal(aliasPeekRes.json.scoreBreakdown.clueStoneBonus, 70);

        // 2g. Upgraded story (loaves-and-fishes, v228 full Hard-Mode rollout) awards Scholar Bonus (+150) and Clue Stone Bonus (+70)
        const loavesHardRes = await dispatchRequest(app, '/api/koinonia/stories/loaves-and-fishes/levels/1/complete', {
            method: 'POST',
            headers: { ...danielHdr, 'x-idempotency-key': 'v181-loaves-lv1-0001' },
            body: {
                durationSeconds: 150,
                echoFirstTryCount: 1,
                lifelinesUsed: 0,
                scrollPeeks: 0,
                clueStonesFound: 2
            }
        });
        assert.equal(loavesHardRes.status, 200);
        assert.equal(loavesHardRes.json.scoreBreakdown.scholarBonus, 150);
        assert.equal(loavesHardRes.json.scoreBreakdown.clueStoneBonus, 70);

        // 2h. Matthew 6 Incognito player clears Good Samaritan Lv 1 faster -> excluded from public standings!
        const incogRes = await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/levels/1/complete', {
            method: 'POST',
            headers: { ...miriamHdr, 'x-idempotency-key': 'v181-miriam-incog-0001' },
            body: {
                durationSeconds: 95,
                spriteFound: true,
                echoFirstTryCount: 1,
                lifelinesUsed: 0,
                scrollPeeks: 0,
                clueStonesFound: 2,
                hitsTaken: 0
            }
        });
        assert.equal(incogRes.status, 200);
        assert.equal(incogRes.json.scoreBreakdown.scholarBonus, 150);

        const lbRes = await dispatchRequest(app, '/api/koinonia/stories/good-samaritan/leaderboard', { headers: danielHdr });
        assert.equal(lbRes.status, 200);
        assert.equal(lbRes.json.totalPlayers, 1);
        assert.equal(lbRes.json.topPlayers[0].displayName, 'Daniel');
        assert.equal(JSON.stringify(lbRes.json).includes('Miriam'), false);
    } finally {
        await closeDb(db);
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

// =========================================================================
// 3. NODE VM RUNTIME TEST — GATE MODALS, CIPHER, WORD BANK, HARD CHOICE,
//    LIFELINES, STORY SCROLL, 4S LOCKOUT, CLUE STONES, HUB BADGES & DISPOSE
// =========================================================================
test('v181 Hard-Mode Pilot — 3. Node VM Runtime: Letter Cipher, Word Bank, Hard Choice, Scroll, Lifelines, Lockout, Clue Stones, Hub Badges & Dispose', async () => {
    const createMockElement = (tag, doc) => {
        const el = {
            tagName: String(tag || 'DIV').toUpperCase(),
            id: '',
            className: '',
            hidden: false,
            style: {},
            attrs: {},
            children: [],
            parentNode: null,
            listeners: {},
            _innerHTML: '',
            _textContent: '',
            setAttribute(k, v) {
                this.attrs[String(k)] = String(v);
                if (k === 'id') this.id = String(v);
            },
            getAttribute(k) {
                return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
            },
            hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); },
            addEventListener(type, fn) {
                if (!this.listeners[type]) this.listeners[type] = [];
                this.listeners[type].push(fn);
            },
            removeEventListener(type, fn) {
                if (!this.listeners[type]) return;
                this.listeners[type] = this.listeners[type].filter((f) => f !== fn);
            },
            dispatchEvent(evt) {
                const list = this.listeners[evt.type] || [];
                for (const fn of list) fn(evt);
            },
            appendChild(child) {
                child.parentNode = this;
                this.children.push(child);
                return child;
            },
            removeChild(child) {
                this.children = this.children.filter((c) => c !== child);
                child.parentNode = null;
                return child;
            },
            closest(sel) {
                const m = String(sel).match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
                if (m && this.hasAttribute(m[1]) && (!m[2] || this.getAttribute(m[1]) === m[2])) return this;
                return null;
            },
            querySelector(sel) {
                const found = this.querySelectorAll(sel);
                return found[0] || null;
            },
            querySelectorAll(sel) {
                const matches = [];
                const visit = (node) => {
                    for (const ch of node.children) {
                        if (matchesSel(ch, sel)) matches.push(ch);
                        visit(ch);
                    }
                };
                visit(this);
                if (matches.length === 0 && this._innerHTML) {
                    const attrMatch = String(sel).match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
                    if (attrMatch) {
                        const attrName = attrMatch[1];
                        const attrVal = attrMatch[2];
                        const re = new RegExp(`<([a-z0-9-]+)([^>]*?\\b${attrName}(?:="([^"]*)")?[^>]*)>`, 'gi');
                        let m;
                        while ((m = re.exec(this._innerHTML)) !== null) {
                            const tagStr = m[1];
                            const fullAttrs = m[2] || '';
                            const val = m[3] !== undefined ? m[3] : '';
                            if (attrVal !== undefined && val !== attrVal) continue;
                            const virtual = createMockElement(tagStr, doc);
                            const allAttrRe = /([a-z0-9-]+)(?:="([^"]*)")?/gi;
                            let am;
                            while ((am = allAttrRe.exec(fullAttrs)) !== null) {
                                virtual.setAttribute(am[1], am[2] !== undefined ? am[2] : '');
                            }
                            virtual.disabled = /\bdisabled\b/i.test(fullAttrs);
                            virtual.parentNode = this;
                            virtual.dispatchEvent = (evt) => {
                                const top = doc.getElementById('koinoniaStoryRescueOverlay') || this;
                                top.dispatchEvent({ ...evt, target: virtual });
                            };
                            matches.push(virtual);
                        }
                    }
                }
                return matches;
            }
        };
        Object.defineProperty(el, 'innerHTML', {
            get() { return this._innerHTML; },
            set(v) {
                this._innerHTML = String(v || '');
                this._textContent = this._innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                this.children = [];
                // Materialize direct child containers & HUD pills with data-ksr-* attributes
                const divRe = /<(div|span)([^>]*?)(data-ksr-[a-z0-9-]+)="1"([^>]*)>([\s\S]*?)<\/\1>/g;
                let dm;
                while ((dm = divRe.exec(this._innerHTML)) !== null) {
                    const child = createMockElement(dm[1], doc);
                    const attrs = `${dm[2]} ${dm[4]}`;
                    const clsM = attrs.match(/class="([^"]+)"/);
                    if (clsM) child.className = clsM[1];
                    child.setAttribute(dm[3], '1');
                    child.hidden = /\bhidden\b/.test(attrs);
                    child._textContent = dm[5].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                    child.parentNode = this;
                    this.children.push(child);
                }
            }
        });
        Object.defineProperty(el, 'textContent', {
            get() { return this._textContent; },
            set(v) { this._textContent = String(v || ''); }
        });
        return el;
    };

    const matchesSel = (node, sel) => {
        if (sel.startsWith('#')) return node.id === sel.slice(1);
        const m = String(sel).match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
        if (m) {
            if (!node.hasAttribute(m[1])) return false;
            return m[2] === undefined || node.getAttribute(m[1]) === m[2];
        }
        return false;
    };

    const doc = {
        hidden: false,
        body: null,
        listeners: {},
        createElement(tag) { return createMockElement(tag, doc); },
        getElementById(id) {
            const find = (n) => {
                if (n.id === id) return n;
                for (const c of n.children) {
                    const f = find(c);
                    if (f) return f;
                }
                return null;
            };
            return find(doc.body);
        },
        addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); },
        removeEventListener(t, fn) { if (this.listeners[t]) this.listeners[t] = this.listeners[t].filter((f) => f !== fn); }
    };
    doc.body = createMockElement('body', doc);

    // Lightweight Three.js mock tracking renderer dispose & forceContextLoss
    class Vec3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        lerp(v, a) { this.x += (v.x - this.x) * a; this.y += (v.y - this.y) * a; this.z += (v.z - this.z) * a; return this; }
    }
    class Color {
        constructor(c = 0) { this.hex = c; this.r = 0.5; this.g = 0.5; this.b = 0.5; }
        set(c) { this.hex = c; return this; }
        setHex(c) { this.hex = c; return this; }
        copy(o) { this.hex = o.hex; return this; }
        lerp() { return this; }
        clone() { return new Color(this.hex); }
    }
    class Obj3D {
        constructor() {
            this.position = new Vec3();
            this.rotation = new Vec3();
            this.scale = new Vec3(1, 1, 1);
            this.children = [];
            this.visible = true;
            this.matrix = {};
        }
        add(...objs) { for (const o of objs) { if (o) this.children.push(o); } return this; }
        traverse(fn) { fn(this); for (const c of this.children) if (c && c.traverse) c.traverse(fn); }
        lookAt() {}
        updateMatrix() {}
    }
    class Mesh extends Obj3D {
        constructor(geo, mat) { super(); this.geometry = geo || { dispose() {} }; this.material = mat || { dispose() {} }; }
    }
    class InstancedMesh extends Mesh {
        constructor(geo, mat, count) { super(geo, mat); this.count = count; this.instanceMatrix = { needsUpdate: false }; }
        setMatrixAt() {}
        setColorAt() {}
    }
    class Geo {
        constructor() {
            this.attributes = { position: { count: 4, getY: () => 0 } };
        }
        setAttribute() {}
        dispose() {}
    }
    class Mat {
        constructor(opts = {}) { Object.assign(this, opts); this.color = new Color(opts.color || 0xffffff); }
        dispose() {}
    }
    let renderersCreated = 0;
    let renderersDisposed = 0;
    let contextLosses = 0;
    const THREE = {
        Vector3: Vec3,
        Color,
        Object3D: Obj3D,
        Group: Obj3D,
        Scene: class extends Obj3D { constructor() { super(); this.fog = null; this.background = null; } },
        PerspectiveCamera: class extends Obj3D { updateProjectionMatrix() {} },
        FogExp2: class { constructor(c, d) { this.color = new Color(c); this.density = d; } },
        AmbientLight: Obj3D,
        HemisphereLight: Obj3D,
        DirectionalLight: class extends Obj3D {
            constructor() {
                super();
                this.shadow = { mapSize: { set() {} }, camera: {} };
            }
        },
        PointLight: Obj3D,
        Mesh,
        InstancedMesh,
        BoxGeometry: Geo,
        SphereGeometry: Geo,
        CylinderGeometry: Geo,
        ConeGeometry: Geo,
        OctahedronGeometry: Geo,
        DodecahedronGeometry: Geo,
        TorusGeometry: Geo,
        RingGeometry: Geo,
        PlaneGeometry: Geo,
        CircleGeometry: Geo,
        MeshStandardMaterial: Mat,
        MeshBasicMaterial: Mat,
        CanvasTexture: class { dispose() {} },
        Float32BufferAttribute: class { constructor(arr, size) { this.array = arr; this.itemSize = size; } },
        BufferAttribute: class { constructor(arr, size) { this.array = arr; this.itemSize = size; } },
        DoubleSide: 2,
        BackSide: 1,
        SRGBColorSpace: 'srgb',
        PCFSoftShadowMap: 1,
        WebGLRenderer: class {
            constructor() {
                renderersCreated += 1;
                this.domElement = createMockElement('canvas', doc);
                this.shadowMap = { enabled: false, type: 0 };
            }
            setPixelRatio() {}
            setSize() {}
            render() {}
            dispose() { renderersDisposed += 1; }
            forceContextLoss() { contextLosses += 1; }
        }
    };

    let nowMs = 1000;
    let rafCb = null;
    const mockWin = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 2,
        KoinoniaAvatar: {
            buildAvatarParts: () => new Obj3D(),
            disposeAvatarParts: () => {}
        },
        addEventListener() {},
        removeEventListener() {},
        requestAnimationFrame(cb) { rafCb = cb; return 1; },
        cancelAnimationFrame() { rafCb = null; }
    };

    // Load W1B diorama pack so Lost Sheep renders natively too
    const w1bRaw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-story-dioramas-w1b.js'), 'utf8');
    const w1bClean = w1bRaw
        .replace(/^import .*$/gm, '')
        .replace(/^export default .*$/gm, '')
        .replace(/export\s+function\s+/g, 'function ')
        .replace(/export\s+const\s+/g, 'const ')
        .replace(/export\s+\{[\s\S]*?\};/g, '')
        + '\nmodule.exports = { buildWave1BDiorama };';
    const w1bSandbox = { module: { exports: {} }, exports: {}, ImportedTHREE: THREE, THREE, window: mockWin, Math };
    vm.runInNewContext(w1bClean, w1bSandbox);
    const { buildWave1BDiorama } = w1bSandbox.module.exports;

    // Load koinonia-story-rescue.js in VM
    const rescueRaw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-story-rescue.js'), 'utf8');
    const rescueClean = rescueRaw
        .replace(/^import .*$/gm, '')
        .replace(/^export default .*$/gm, '')
        .replace(/export\s+const\s+/g, 'const ')
        .replace(/export\s+\{[\s\S]*?\};/g, '')
        + '\nmodule.exports = { KoinoniaStoryRescue, KoinoniaStoryRescueEngine };';
    const rescueSandbox = {
        module: { exports: {} },
        exports: {},
        THREE,
        importedBuildWave1BDiorama: buildWave1BDiorama,
        importedBuildWave2ADiorama: null,
        importedBuildWave2BDiorama: null,
        window: mockWin,
        document: doc,
        localStorage: { getItem: () => null, setItem() {} },
        performance: { now: () => nowMs },
        requestAnimationFrame: mockWin.requestAnimationFrame,
        cancelAnimationFrame: mockWin.cancelAnimationFrame,
        fetch: async () => ({ ok: true, json: async () => ({ ok: true }) }),
        console: { error() {}, warn() {}, log() {} },
        Math, Date, Number, String, Array, Object, Set, Map, JSON, RegExp, Error, Promise
    };
    vm.runInNewContext(rescueClean, rescueSandbox);
    const { KoinoniaStoryRescue, KoinoniaStoryRescueEngine } = rescueSandbox.module.exports;

    const advanceSim = (seconds, steps = 10) => {
        const dt = seconds / steps;
        for (let i = 0; i < steps; i += 1) {
            nowMs += dt * 1000;
            KoinoniaStoryRescueEngine.updateSimulation(dt, nowMs / 1000);
        }
    };

    // -----------------------------------------------------------------
    // 3a. Good Samaritan Lv 1: Letter-Tile Cipher (JERICHO), Clue Stones,
    //     4s Lockout, Lifeline (2 locked gold letters), Story Scroll (-10s),
    //     Zero Free-Text Inputs & Zero-Teleport Physical Gate Open!
    // -----------------------------------------------------------------
    assert.equal(KoinoniaStoryRescue.open('good-samaritan', { levelNum: 1, allowAnyLevel: true }), true);
    const ov1 = doc.getElementById('koinoniaStoryRescueOverlay');
    assert.ok(ov1 && Number(ov1.style.zIndex) === 13300, '.ksr-overlay must enforce z-index 13300');
    const spark1 = ov1.querySelector('[data-ksr-spark]');
    assert.ok(spark1.innerHTML.includes('🧠 Hard Challenge'), 'Spark card must display Hard Challenge badge');
    assert.ok(spark1.innerHTML.includes('Scholar Bonus (+150)'), 'Spark card must mention Scholar Bonus');
    assert.ok(spark1.innerHTML.includes('Lifelines'), 'Spark card must mention Lifelines');

    // Begin playing
    KoinoniaStoryRescueEngine.beginPlaying();
    const rs1 = KoinoniaStoryRescueEngine.runState;
    const world1 = KoinoniaStoryRescueEngine.world;
    assert.equal(rs1.maxLifelines, 2);
    assert.equal(rs1.lifelinesRemaining, 2);
    assert.equal(world1.clueStones.length, 2, 'Lv 1 must spawn 2 3D Clue Stones');
    // Verify 1.28x tighter hazard speed
    const specH0 = getStoryLevel('good-samaritan', 1).hazards[0];
    assert.ok(Math.abs(world1.hazards[0].speed - specH0.speed * 1.28) < 0.001, 'Hazard speed must be scaled 1.28x');

    // Collect both 3D Clue Stones -> HUD updates 🔍 0/2 -> 2/2
    const hud1 = ov1.querySelector('[data-ksr-hud]');
    assert.ok(hud1.innerHTML.includes('🔍 0/2'));
    for (const cs of world1.clueStones) {
        world1.playerGroup.position.set(cs.x, 0, cs.z);
        advanceSim(0.1, 2);
    }
    assert.equal(rs1.clueStonesFound, 2);
    assert.ok(hud1.querySelector('[data-ksr-clue-stones]').textContent.includes('🔍 2/2'));

    // Approach Gate 0 (letter_cipher JERICHO) & open modal
    const gate0 = world1.echoGates[0];
    world1.playerGroup.position.set(gate0.x, 0, gate0.z + 1.5);
    assert.equal(KoinoniaStoryRescueEngine.openGateChallengeModal(0), true);
    const modal1 = ov1.querySelector('[data-ksr-gate-modal]');
    assert.equal(modal1.hidden, false);
    assert.equal(/<input\b|<textarea\b/i.test(modal1.innerHTML), false, 'Gate modal must have ZERO <input>/<textarea> elements!');
    assert.ok(modal1.innerHTML.includes('data-ksr-gate-clue-banner="1"'), 'Collected Clue Stones must surface hint banner inside gate modal');

    // Tap 7 tiles to form a wrong word & submit -> -1 charge, -10s, 4000ms lockout, combo -> 1
    rs1.comboMultiplier = 3;
    const wrongTiles = rs1.gateModal.tilePool.slice(0, 7);
    // Ensure wrong spelling (if accidentally JERICHO, reverse first two)
    if (wrongTiles.map((t) => t.letter).join('') === 'JERICHO') {
        const tmp = wrongTiles[0]; wrongTiles[0] = wrongTiles[1]; wrongTiles[1] = tmp;
    }
    for (const t of wrongTiles) {
        KoinoniaStoryRescueEngine.handleCipherTileTap(t.tileId);
    }
    const wrongSubmit = KoinoniaStoryRescueEngine.handleCipherSubmit();
    assert.equal(wrongSubmit, false);
    assert.equal(rs1.lanternCharges, 2, 'Wrong cipher must cost -1 Lantern Charge');
    assert.equal(rs1.penaltySec, 10, 'Wrong cipher must apply -10s penalty');
    assert.equal(rs1.comboMultiplier, 1, 'Wrong cipher must reset combo to x1');
    assert.equal(rs1.gateModal.lockoutMs, 4000, 'Wrong cipher must trigger 4000ms anti-spam lockout');
    assert.ok(modal1.innerHTML.includes('data-ksr-gate-lockout="1"'), 'Lockout banner must render');
    assert.equal(KoinoniaStoryRescueEngine.handleCipherTileTap(rs1.gateModal.tilePool[0].tileId), false, 'Taps must be blocked during 4s lockout');

    // Advance 4.1s -> lockout finishes & countdown kept ticking!
    const elapsedBeforeLockout = rs1.elapsedSec;
    advanceSim(4.1, 10);
    assert.equal(rs1.gateModal.lockoutMs, 0);
    assert.ok(rs1.elapsedSec > elapsedBeforeLockout + 3.9, 'Countdown clock must keep ticking during gate modal!');

    // Tap 💡 Lifeline -> locks 2 exact letters in gold & decrements lifelines (2 -> 1)
    assert.equal(KoinoniaStoryRescueEngine.useGateLifeline(), true);
    assert.equal(rs1.lifelinesRemaining, 1);
    assert.equal(rs1.lifelinesUsed, 1);
    const lockedCount = Object.keys(rs1.gateModal.lockedSlots).length;
    assert.equal(lockedCount, 2, 'Lifeline on letter_cipher must lock 2 exact letters in gold');
    // Tap Clear -> locked gold letters stay pinned!
    KoinoniaStoryRescueEngine.handleCipherClear();
    assert.equal(rs1.gateModal.typedSlots.filter((s) => s && s.locked).length, 2, 'Clear must never erase gold locked letters');

    // Tap 📖 Story Scroll -> displays plain-English excerpt & deducts -10s once per gate
    const penBeforeScroll = rs1.penaltySec;
    assert.equal(KoinoniaStoryRescueEngine.toggleGateStoryScroll(), true);
    assert.equal(rs1.scrollPeeks, 1);
    assert.equal(rs1.penaltySec, penBeforeScroll + 10);
    assert.ok(modal1.innerHTML.includes('data-ksr-story-scroll-panel="1"'));
    assert.ok(modal1.innerHTML.includes('from Jerusalem to Jericho'), 'Story Scroll must render plain-English passage excerpt');

    // Tap remaining exact letters for JERICHO & submit -> unlocks with ZERO player teleport!
    const targetWord = 'JERICHO';
    for (let idx = 0; idx < targetWord.length; idx += 1) {
        if (rs1.gateModal.typedSlots[idx] !== null) continue;
        const needed = targetWord[idx];
        const tile = rs1.gateModal.tilePool.find((t) => !t.used && t.letter === needed);
        assert.ok(tile, `Missing tile for letter ${needed}`);
        assert.equal(KoinoniaStoryRescueEngine.handleCipherTileTap(tile.tileId), true);
    }
    const preX = world1.playerGroup.position.x;
    const preZ = world1.playerGroup.position.z;
    assert.equal(KoinoniaStoryRescueEngine.handleCipherSubmit(), true);
    assert.equal(rs1.gateModalOpen, false, 'Correct cipher must close gate modal');
    assert.equal(gate0.cleared, true);
    assert.equal(gate0.blockerActive, false, 'Physical gate blocker must open');
    assert.equal(gate0.opening, true);
    assert.equal(world1.playerGroup.position.x, preX, 'Zero player X teleporting');
    assert.equal(world1.playerGroup.position.z, preZ, 'Zero player Z teleporting');

    KoinoniaStoryRescue.close();

    // -----------------------------------------------------------------
    // 3b. Good Samaritan Lv 2: hard_choice (4 choices -> lifeline 50/50 + reshuffle)
    //     & word_bank (8 words -> lifeline narrows 8 -> 4)
    // -----------------------------------------------------------------
    assert.equal(KoinoniaStoryRescue.open('good-samaritan', { levelNum: 2, allowAnyLevel: true }), true);
    KoinoniaStoryRescueEngine.beginPlaying();
    const rs2 = KoinoniaStoryRescueEngine.runState;
    const world2 = KoinoniaStoryRescueEngine.world;

    // Gate 0: hard_choice (4 choices)
    KoinoniaStoryRescueEngine.openGateChallengeModal(0);
    assert.equal(rs2.gateModal.gateType, 'hard_choice');
    const orderBefore = rs2.gateModal.choiceOrder.join(',');
    const wrongChoiceIdx = world2.echoGates[0].data.correctIndex === 0 ? 1 : 0;
    assert.equal(KoinoniaStoryRescueEngine.handleGateHardChoice(wrongChoiceIdx), false);
    assert.equal(rs2.gateModal.lockoutMs, 4000);
    advanceSim(4.1, 10);
    assert.equal(rs2.gateModal.lockoutMs, 0);
    assert.notEqual(rs2.gateModal.choiceOrder.join(','), orderBefore, 'Wrong pick must reshuffle 4-choice order after lockout');

    assert.equal(KoinoniaStoryRescueEngine.useGateLifeline(), true);
    assert.equal(rs2.gateModal.eliminatedIndices.size, 2, 'Lifeline on hard_choice must eliminate 2 wrong choices (50/50)');
    assert.equal(rs2.gateModal.eliminatedIndices.has(world2.echoGates[0].data.correctIndex), false);
    assert.equal(KoinoniaStoryRescueEngine.handleGateHardChoice(world2.echoGates[0].data.correctIndex), true);
    assert.equal(world2.echoGates[0].blockerActive, false);

    // Gate 1: word_bank (8 words -> lifeline cuts 8 -> 4)
    KoinoniaStoryRescueEngine.openGateChallengeModal(1);
    assert.equal(rs2.gateModal.gateType, 'word_bank');
    assert.equal(rs2.gateModal.choiceOrder.length, 8);
    assert.equal(KoinoniaStoryRescueEngine.useGateLifeline(), true);
    assert.equal(rs2.gateModal.eliminatedIndices.size, 4, 'Lifeline on word_bank must eliminate 4 decoy words (8 -> 4)');
    assert.equal(rs2.gateModal.eliminatedIndices.has(world2.echoGates[1].data.correctIndex), false);
    assert.equal(KoinoniaStoryRescueEngine.handleGateWordBank(world2.echoGates[1].data.correctIndex), true);
    assert.equal(world2.echoGates[1].blockerActive, false);

    KoinoniaStoryRescue.close();

    // -----------------------------------------------------------------
    // 3c. Lost Sheep Lv 5: Clue Stones + 0-charge checkpoint relight closes gate modal cleanly
    // -----------------------------------------------------------------
    assert.equal(KoinoniaStoryRescue.open('lost-sheep', { levelNum: 5, allowAnyLevel: true }), true);
    KoinoniaStoryRescueEngine.beginPlaying();
    const rsSheep = KoinoniaStoryRescueEngine.runState;
    const worldSheep = KoinoniaStoryRescueEngine.world;
    assert.equal(worldSheep.clueStones.length, 2);
    worldSheep.lastCheckpointPos.set(0, 0, -38);
    KoinoniaStoryRescueEngine.openGateChallengeModal(0);
    rsSheep.lanternCharges = 1;
    // Wrong attempt drops charges 1 -> 0 -> closes gate modal cleanly & restores 3 charges at checkpoint!
    KoinoniaStoryRescueEngine.handleGateWrongAttempt(worldSheep.echoGates[0], rsSheep.gateModal, 'Wrong cipher');
    assert.equal(rsSheep.gateModalOpen, false, 'Reaching 0 Lantern Charges must close gate modal cleanly');
    assert.equal(rsSheep.lanternCharges, 3, 'Checkpoint relight must restore 3 Lantern Charges');
    assert.equal(rsSheep.invulnTimer, 0.85, 'Hard-Mode pilot must apply 0.85s hitInvulnSeconds');
    assert.equal(worldSheep.playerGroup.position.z, -38);

    KoinoniaStoryRescue.close();
    assert.equal(KoinoniaStoryRescue.isOpen(), false);
    assert.equal(doc.getElementById('koinoniaStoryRescueOverlay'), null);
    assert.equal(renderersDisposed, renderersCreated, 'Every WebGLRenderer must be disposed');
    assert.ok(contextLosses >= 3, 'dispose() must invoke forceContextLoss()');

    // -----------------------------------------------------------------
    // 3d. Hub #ehRescueModeModal & #ehStoryTreasuryModal show 🧠 Hard Challenge
    //     ONLY on Good Samaritan & Lost Sheep
    // -----------------------------------------------------------------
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
        module: { exports: {} }, exports: {}
    };
    vm.runInNewContext(hubBody, hubSandbox);
    const { EmberHavenEngine } = hubSandbox.module.exports;
    EmberHavenEngine.sheetEl = createMockElement('div', doc);
    EmberHavenEngine.renderRescueModeModal();
    assert.ok(EmberHavenEngine.sheetEl.innerHTML.includes('🧠 Hard Challenge'), '#ehRescueModeModal must show Hard Challenge badge on Good Samaritan spotlight');
    EmberHavenEngine.renderStoryTreasuryModal();
    const badgeMatches = EmberHavenEngine.sheetEl.innerHTML.match(/data-eh-hard-challenge-badge="1"/g) || [];
    assert.equal(badgeMatches.length, 7, '#ehStoryTreasuryModal must show Hard Challenge badge on all 7 playable stories');
});

// =========================================================================
// 4. SW fog-portal-v234, SWR PRESERVATION & /faq/ v181 PARITY
// =========================================================================
test('v181 Hard-Mode Pilot — 4. SW fog-portal-v234, SWR Preservation, index.html & FAQ v181 Parity', () => {
    const swSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    assert.ok(swSrc.includes("const CACHE_NAME = 'fog-portal-v234';"));
    assert.ok(swSrc.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v234';"));
    assert.ok(swSrc.includes('/js/koinonia-story-rescue.js?v=234'));
    assert.ok(swSrc.includes('/css/ember-haven-3d.css?v=234'));
    assert.ok(swSrc.includes('staleWhileRevalidateStatic'), 'SW must preserve staleWhileRevalidateStatic');

    const indexHtml = fs.readFileSync(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    assert.ok(indexHtml.includes('fog_sw_reloaded_v199'));
    assert.ok(indexHtml.includes('/js/koinonia-story-rescue.js?v=234'));
    assert.ok(indexHtml.includes('/css/ember-haven-3d.css?v=234'));

    assert.equal(FAQ_ASSET_VERSION, '234');
    const faqHtml = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false, role: 'guest' }));
    assert.ok(faqHtml.includes('v234 / Current Portal Features'));
    assert.ok(faqHtml.includes('Hard-Mode Story Challenge Pilot'));
    assert.ok(faqHtml.includes('Letter-Tile Scripture Ciphers'));
    assert.ok(faqHtml.includes('Scholar Bonus (+150 pts)'));

    const faqShim = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8');
    assert.ok(faqShim.includes('/js/fog-faq.js?v=234'));
});
