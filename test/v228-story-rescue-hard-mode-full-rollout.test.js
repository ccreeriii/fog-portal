'use strict';

/**
 * FOG Portal v228 — Full 7-Story / 35-Diorama Hard-Mode Story Rescue Rollout
 * (Loaves & Fishes, Road to Emmaus, Parable of the Sower, Daniel's Steady Light,
 * David & the Smooth Stones joining Good Samaritan & Lost Sheep) + Client Sync,
 * Hub Badges, Backend Scholar Bonus API, Exact 31 Tables & fog-portal-v240 Parity
 * test/v228-story-rescue-hard-mode-full-rollout.test.js
 */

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

const ROOT = path.resolve(__dirname, '..');

const {
    STORY_CATALOG,
    PLAYABLE_STORIES,
    PLAYABLE_STORY_SLUGS,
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

function allSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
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
// 1. ALL-7-STORIES / 35-DIORAMAS CATALOG INTEGRITY PROOF
// =========================================================================
test('v228 Full Hard-Mode Rollout — 1. All-7-Stories / 35-Dioramas Catalog Integrity, 70 Clue Stones, Plain Story Scrolls, Balanced Gates & Zero Free-Text', () => {
    const expectedSlugs = [
        'good-samaritan',
        'lost-sheep',
        'loaves-and-fishes',
        'road-to-emmaus',
        'parable-of-the-sower',
        'daniels-steady-light',
        'david-smooth-stones'
    ];
    assert.deepEqual([...PLAYABLE_STORY_SLUGS], expectedSlugs);
    assert.equal(PLAYABLE_STORIES.length, 7);
    assert.equal(/bethlehem|christmas/i.test(JSON.stringify(STORY_CATALOG)), false, 'Active catalog must never contain Bethlehem or Christmas');

    const taglishRe = /\b(kuya|ate|naman|tara|barkada|bayanihan|salamat|kamusta|kumusta|po)\b/i;
    const dioramaTypes = new Set();
    let totalLevels = 0;
    let totalClueStones = 0;
    const globalGateCounts = { hard_choice: 0, word_bank: 0, letter_cipher: 0 };

    for (const slug of expectedSlugs) {
        const story = getStoryBySlug(slug);
        assert.ok(story, `${slug} must exist`);
        assert.equal(story.playable, true);
        assert.equal(story.archived, false);
        assert.equal(story.mode, 'five_level');
        assert.equal(story.levelCount, 5);
        assert.equal(story.seasonTag, 'all_season');
        assert.equal(story.challengeTier, 'hard_pilot');
        assert.equal(story.lifelinesPerLevel, 2);
        assert.equal(story.wrongGatePenaltySeconds, 10);
        assert.equal(story.wrongGateLockoutMs, 4000);
        assert.equal(story.scrollPeekPenaltySeconds, 10);
        assert.equal(story.hazardSpeedScale, 1.28);
        assert.equal(story.hitInvulnSeconds, 0.85);

        const storyGateTypes = new Set();
        for (let lvNum = 1; lvNum <= 5; lvNum += 1) {
            totalLevels += 1;
            const lv = getStoryLevel(slug, lvNum);
            assert.ok(lv, `${slug} Lv ${lvNum} must exist`);
            dioramaTypes.add(lv.dioramaType);
            assert.equal(lv.challengeTier, 'hard_pilot');
            assert.equal(lv.lanternCharges, 3);
            assert.equal(lv.lifelinesPerLevel, 2);
            assert.equal(lv.wrongGatePenaltySeconds, 10);
            assert.equal(lv.wrongGateLockoutMs, 4000);
            assert.equal(lv.scrollPeekPenaltySeconds, 10);
            assert.equal(lv.hazardSpeedScale, 1.28);
            assert.equal(lv.hitInvulnSeconds, 0.85);
            assert.ok(lv.parSeconds >= 165 && lv.parSeconds <= 205, `${slug} Lv ${lvNum} parSeconds must be 165..205`);

            // Plain-English Story Scroll without HTML or markdown highlight tags
            assert.ok(lv.storyScroll && lv.storyScroll.ref && lv.storyScroll.title && lv.storyScroll.excerpt);
            assert.equal(/\*\*|<\/?[a-z]+>/i.test(lv.storyScroll.excerpt), false, `${slug} Lv ${lvNum} storyScroll must have zero HTML/bold tags`);
            assert.equal(taglishRe.test(lv.storyScroll.excerpt), false, `${slug} Lv ${lvNum} storyScroll must be 100% International English`);

            // Exactly 2 Clue Stones placed cleanly inside walkable off-path bounds without overlaps
            assert.ok(Array.isArray(lv.clueStones) && lv.clueStones.length === 2, `${slug} Lv ${lvNum} must have 2 clueStones`);
            totalClueStones += lv.clueStones.length;
            const csIds = new Set();
            for (const cs of lv.clueStones) {
                assert.ok(cs.id && !csIds.has(cs.id) && cs.label && cs.hint);
                csIds.add(cs.id);
                assert.ok(typeof cs.x === 'number' && Math.abs(cs.x) >= 5 && Math.abs(cs.x) <= 10.5, `${cs.id} must be off-path within walkable bounds`);
                assert.ok(typeof cs.z === 'number' && cs.z < -10 && cs.z > -(lv.trailLengthUnits || 152), `${cs.id} z must be within trail length`);
                for (const group of [lv.supplies || [], lv.bonusRelics || [], lv.careStations || []]) {
                    for (const pt of group) {
                        assert.ok(Math.hypot(cs.x - pt.x, cs.z - pt.z) >= 1.5, `${cs.id} must not overlap ${pt.id || pt.key}`);
                    }
                }
                for (const bl of (lv.bridgeLevers || [])) {
                    assert.ok(Math.hypot(cs.x - bl.leverX, cs.z - bl.leverZ) >= 1.5, `${cs.id} must not overlap lever ${bl.id}`);
                }
            }

            // Echo Gates: balanced 3 types, >=1 word_bank or letter_cipher per level, Lv 3-5 has letter_cipher
            assert.ok(Array.isArray(lv.echoGates) && lv.echoGates.length >= 1);
            let hasWordOrCipher = false;
            let hasCipher = false;
            for (const g of lv.echoGates) {
                storyGateTypes.add(g.gateType);
                globalGateCounts[g.gateType] = (globalGateCounts[g.gateType] || 0) + 1;
                assert.ok(['hard_choice', 'word_bank', 'letter_cipher'].includes(g.gateType));
                assert.ok(g.verseRef && g.echoLine && g.clueHint);
                assert.ok(countWords(g.echoLine) <= 14, `${g.id} echoLine must be <= 14 words`);
                assert.equal(taglishRe.test(g.echoLine), false);
                assert.equal(g.freeText, undefined, `${g.id} must never define free-text fields`);

                if (g.gateType === 'hard_choice') {
                    assert.ok(Array.isArray(g.choices) && g.choices.length === 4, `${g.id} hard_choice must have 4 choices`);
                    assert.ok(Number.isInteger(g.correctIndex) && g.correctIndex >= 0 && g.correctIndex < 4);
                } else if (g.gateType === 'word_bank') {
                    hasWordOrCipher = true;
                    assert.ok(g.blankSentence && g.blankSentence.includes('_____'), `${g.id} word_bank must include _____ blank`);
                    assert.ok(Array.isArray(g.wordBank) && g.wordBank.length === 8, `${g.id} word_bank must have 8 words`);
                    assert.equal(g.wordBank[g.correctIndex].toLowerCase(), g.answerWord.toLowerCase());
                    assert.ok(Array.isArray(g.decoyEliminateIndices) && g.decoyEliminateIndices.length === 4);
                    assert.equal(new Set(g.decoyEliminateIndices).size, 4);
                    assert.equal(g.decoyEliminateIndices.includes(g.correctIndex), false);
                    assert.ok(new RegExp(`\\b${g.answerWord}\\b`, 'i').test(lv.storyScroll.excerpt), `${g.id} answerWord "${g.answerWord}" must appear naturally in storyScroll`);
                } else if (g.gateType === 'letter_cipher') {
                    hasWordOrCipher = true;
                    hasCipher = true;
                    assert.ok(/^[A-Z]{5,10}$/.test(g.answerWord), `${g.id} cipher answerWord "${g.answerWord}" must be 5-10 uppercase A-Z`);
                    assert.ok(Array.isArray(g.decoyLetters) && g.decoyLetters.length >= 4 && g.decoyLetters.length <= 5);
                    for (const dl of g.decoyLetters) {
                        assert.ok(/^[A-Z]$/.test(dl), `${g.id} decoyLetter "${dl}" must be single uppercase A-Z`);
                    }
                    assert.ok(g.cluePrompt);
                    assert.ok(new RegExp(`\\b${g.answerWord}\\b`, 'i').test(lv.storyScroll.excerpt), `${g.id} cipher "${g.answerWord}" must appear naturally in storyScroll`);
                    assert.equal(lv.storyScroll.excerpt.includes(g.answerWord), false, `${g.id} storyScroll must NOT capitalize "${g.answerWord}"`);
                }
            }
            assert.equal(hasWordOrCipher, true, `${slug} Lv ${lvNum} must include word_bank or letter_cipher`);
            if (lvNum >= 3) {
                assert.equal(hasCipher, true, `${slug} Lv ${lvNum} must include letter_cipher`);
            }
        }
        assert.deepEqual([...storyGateTypes].sort(), ['hard_choice', 'letter_cipher', 'word_bank'], `${slug} must include all 3 Hard-Mode gate types`);
    }

    assert.equal(totalLevels, 35, 'All 7 stories must total 35 levels');
    assert.equal(dioramaTypes.size, 35, 'All 35 dioramas must retain distinct dioramaType identifiers');
    assert.equal(totalClueStones, 70, 'All 35 levels must total 70 Clue Stones');
    assert.ok(globalGateCounts.hard_choice >= 14 && globalGateCounts.word_bank >= 20 && globalGateCounts.letter_cipher >= 25);

    // Archived journey-to-bethlehem strictly untouched
    const beth = getStoryBySlug('journey-to-bethlehem');
    assert.ok(beth && beth.archived === true && beth.playable === false);

    // Zero <input> / <textarea> anywhere in koinonia-story-rescue.js
    const rescueSrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-story-rescue.js'), 'utf8');
    assert.equal(/<input\b|<textarea\b/i.test(rescueSrc), false, 'koinonia-story-rescue.js must contain ZERO <input> or <textarea>');
});

// =========================================================================
// 2. NODE VM RUNTIME VERIFICATION ACROSS ALL 5 NEWLY UPGRADED STORIES
// =========================================================================
test('v228 Full Hard-Mode Rollout — 2. Node VM Runtime Across All 5 Upgraded Stories: Zero Free-Text, Cipher/WordBank/HardChoice Unlock (Zero Teleport), Lifelines, Scroll, Clue Stones, Signature Mechanics, Hub Badges & Dispose', async () => {
    const matchesSel = (node, sel) => {
        if (sel.startsWith('#')) return node.id === sel.slice(1);
        const m = String(sel).match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
        if (m) {
            if (!node.hasAttribute(m[1])) return false;
            return m[2] === undefined || node.getAttribute(m[1]) === m[2];
        }
        return false;
    };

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
                return this.querySelectorAll(sel)[0] || null;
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
                return matches;
            }
        };
        Object.defineProperty(el, 'innerHTML', {
            get() { return this._innerHTML; },
            set(v) {
                this._innerHTML = String(v || '');
                this._textContent = this._innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                this.children = [];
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

    class Vec3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        setScalar(s) { this.x = s; this.y = s; this.z = s; return this; }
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
            this.userData = {};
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
        constructor(geo, mat, count) { super(geo, mat); this.count = count; this.instanceMatrix = { needsUpdate: false }; this.instanceColor = { needsUpdate: false }; }
        setMatrixAt() {}
        setColorAt() {}
    }
    class Geo {
        constructor() { this.attributes = { position: { count: 4, getY: () => 0 } }; }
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
    let avatarBuilds = 0;
    let avatarDisposes = 0;
    const THREE = {
        Vector3: Vec3, Color, Object3D: Obj3D, Group: Obj3D,
        Scene: class extends Obj3D { constructor() { super(); this.fog = null; this.background = null; } },
        PerspectiveCamera: class extends Obj3D { updateProjectionMatrix() {} },
        FogExp2: class { constructor(c, d) { this.color = new Color(c); this.density = d; } },
        AmbientLight: Obj3D, HemisphereLight: Obj3D,
        DirectionalLight: class extends Obj3D { constructor() { super(); this.shadow = { mapSize: { set() {} }, camera: {} }; } },
        PointLight: class extends Obj3D { constructor(c, i, d) { super(); this.color = c; this.intensity = i; this.distance = d; } },
        Mesh, InstancedMesh,
        BoxGeometry: Geo, SphereGeometry: Geo, CylinderGeometry: Geo, ConeGeometry: Geo,
        OctahedronGeometry: Geo, DodecahedronGeometry: Geo, TorusGeometry: Geo, RingGeometry: Geo, PlaneGeometry: Geo, CircleGeometry: Geo,
        MeshStandardMaterial: Mat, MeshBasicMaterial: Mat,
        CanvasTexture: class { dispose() {} },
        Float32BufferAttribute: class { constructor(arr, size) { this.array = arr; this.itemSize = size; } },
        BufferAttribute: class { constructor(arr, size) { this.array = arr; this.itemSize = size; } },
        DoubleSide: 2, BackSide: 1, SRGBColorSpace: 'srgb', PCFSoftShadowMap: 1, PCFShadowMap: 1, ACESFilmicToneMapping: 4,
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
        requestAnimationFrame() { return 1; },
        cancelAnimationFrame() {}
    };

    // Load all 3 modular diorama packs (w1b, w2a, w2b)
    const loadDioramaPack = (fileName, exportFnName) => {
        const raw = fs.readFileSync(path.join(ROOT, 'public', 'js', fileName), 'utf8');
        const cleaned = raw
            .replace(/^import .*$/gm, '')
            .replace(/^export default .*$/gm, '')
            .replace(/export\s+function\s+/g, 'function ')
            .replace(/export\s+const\s+/g, 'const ')
            .replace(/export\s+\{[\s\S]*?\};/g, '')
            + `\nmodule.exports = { ${exportFnName} };`;
        const sb = { module: { exports: {} }, exports: {}, ImportedTHREE: THREE, THREE, window: mockWin, Math };
        vm.runInNewContext(cleaned, sb);
        return sb.module.exports[exportFnName];
    };
    const buildWave1BDiorama = loadDioramaPack('koinonia-story-dioramas-w1b.js', 'buildWave1BDiorama');
    const buildWave2ADiorama = loadDioramaPack('koinonia-story-dioramas-w2a.js', 'buildWave2ADiorama');
    const buildWave2BDiorama = loadDioramaPack('koinonia-story-dioramas-w2b.js', 'buildWave2BDiorama');

    // Load koinonia-story-rescue.js in VM
    const rescueRaw = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-story-rescue.js'), 'utf8');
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
        importedBuildWave2ADiorama: buildWave2ADiorama,
        importedBuildWave2BDiorama: buildWave2BDiorama,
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

    const solveActiveCipher = (answerWord) => {
        const rs = KoinoniaStoryRescueEngine.runState;
        for (let idx = 0; idx < answerWord.length; idx += 1) {
            if (rs.gateModal.typedSlots[idx] !== null) continue;
            const needed = answerWord[idx];
            const tile = rs.gateModal.tilePool.find((t) => !t.used && t.letter === needed);
            assert.ok(tile, `Missing cipher tile for ${needed}`);
            assert.equal(KoinoniaStoryRescueEngine.handleCipherTileTap(tile.tileId), true);
        }
        return KoinoniaStoryRescueEngine.handleCipherSubmit();
    };

    const targetLevels = [
        { slug: 'loaves-and-fishes', levelNum: 5 },
        { slug: 'road-to-emmaus', levelNum: 4 },
        { slug: 'parable-of-the-sower', levelNum: 3 },
        { slug: 'daniels-steady-light', levelNum: 5 },
        { slug: 'david-smooth-stones', levelNum: 5 }
    ];

    for (const { slug, levelNum } of targetLevels) {
        assert.equal(KoinoniaStoryRescue.open(slug, { levelNum, allowAnyLevel: true }), true, `${slug} Lv ${levelNum} must mount cleanly`);
        const ov = doc.getElementById('koinoniaStoryRescueOverlay');
        assert.ok(ov && Number(ov.style.zIndex) === 13300, `${slug} Lv ${levelNum} overlay z-index must stay 13300`);
        const spark = ov.querySelector('[data-ksr-spark]');
        assert.ok(spark.innerHTML.includes('🧠 Hard Challenge'), `${slug} Lv ${levelNum} spark card must show Hard Challenge badge`);

        KoinoniaStoryRescueEngine.beginPlaying();
        const rs = KoinoniaStoryRescueEngine.runState;
        const world = KoinoniaStoryRescueEngine.world;
        assert.equal(rs.maxLifelines, 2);
        assert.equal(rs.lifelinesRemaining, 2);
        assert.equal(world.clueStones.length, 2, `${slug} Lv ${levelNum} must spawn 2 3D Clue Stones`);

        // Collect both Clue Stones -> HUD updates 🔍 0/2 -> 2/2
        const hud = ov.querySelector('[data-ksr-hud]');
        assert.ok(hud.innerHTML.includes('🔍 0/2'), `${slug} Lv ${levelNum} HUD must start at 🔍 0/2`);
        for (const cs of world.clueStones) {
            world.playerGroup.position.set(cs.x, 0, cs.z);
            advanceSim(0.1, 2);
        }
        assert.equal(rs.clueStonesFound, 2);
        assert.ok(hud.querySelector('[data-ksr-clue-stones]').textContent.includes('🔍 2/2'));

        // Exercise signature mechanics per story
        if (slug === 'loaves-and-fishes' && levelNum === 5) {
            assert.ok(world.basketCarryGroup, 'Loaves Lv 5 basketCarryGroup intact');
            assert.equal(world.careStations.length, 3);
            for (const st of world.careStations) KoinoniaStoryRescueEngine.completeCareStation(st);
            assert.equal(rs.leftoverBasketsCount, 12, 'Loaves Lv 5 12-basket counter intact');
        } else if (slug === 'road-to-emmaus' && levelNum === 4) {
            assert.ok(world.emmausCompanionGroup, 'Emmaus Lv 4 companion intact');
        } else if (slug === 'parable-of-the-sower' && levelNum === 3) {
            assert.equal(world.bridgeLevers.length, 2);
            assert.equal(world.growthStagePlots.length, 2);
            KoinoniaStoryRescueEngine.pullBridgeLever(world.bridgeLevers[0]);
            assert.equal(world.growthStagePlots[0].sproutGroup.visible, true, 'Sower Lv 3 growth stage sprout intact');
        } else if (slug === 'daniels-steady-light' && levelNum === 5) {
            assert.ok(world.prayerPulseRing, 'Daniel Lv 5 Prayer Pulse intact');
            const lion = world.hazards.find((h) => h.type === 'shadow_lion');
            assert.ok(lion);
            world.playerGroup.position.set(lion.baseX, 0, lion.z + 5.0);
            KoinoniaStoryRescueEngine.triggerContextAction();
            assert.ok(lion.freezeTimer > 3.5, 'Daniel Lv 5 Prayer Pulse freeze intact');
            assert.ok(world.echoGates[1].rollingStonePivot, 'Daniel Lv 5 rolling seal stone intact');
        } else if (slug === 'david-smooth-stones' && levelNum === 5) {
            assert.equal(world.collectibles.length, 5, 'David Lv 5 5 Virtue Stones intact');
            assert.ok(world.fearShadowBarrier && world.couragePulseRing, 'David Lv 5 Courage Pulse barrier intact');
            for (const st of world.careStations) KoinoniaStoryRescueEngine.completeCareStation(st);
            assert.equal(world.fearShadowShattered, true, 'David Lv 5 Courage Pulse shatters fear-shadow barrier');
        }

        // Open and solve EVERY Echo Gate on the level via Hard-Mode modal (zero <input>/<textarea>, Lifeline, Scroll, Zero Teleport!)
        let scrollTestedThisLevel = false;
        let lifelineTestedThisLevel = false;
        for (let gIdx = 0; gIdx < world.echoGates.length; gIdx += 1) {
            const gate = world.echoGates[gIdx];
            world.playerGroup.position.set(gate.x, 0, gate.z + 1.8);
            const preX = world.playerGroup.position.x;
            const preZ = world.playerGroup.position.z;

            assert.equal(KoinoniaStoryRescueEngine.openGateChallengeModal(gIdx), true);
            const modal = ov.querySelector('[data-ksr-gate-modal]');
            assert.equal(modal.hidden, false);
            assert.equal(/<input\b|<textarea\b/i.test(modal.innerHTML), false, `${slug} Lv ${levelNum} gate ${gIdx} must have ZERO <input>/<textarea>`);
            assert.ok(modal.innerHTML.includes('data-ksr-gate-clue-banner="1"'), 'Collected Clue Stones must surface hint banner');

            if (!scrollTestedThisLevel) {
                const penBefore = rs.penaltySec;
                assert.equal(KoinoniaStoryRescueEngine.toggleGateStoryScroll(), true);
                assert.equal(rs.penaltySec, penBefore + 10, `${slug} Lv ${levelNum} Story Scroll must cost -10s`);
                assert.ok(modal.innerHTML.includes('data-ksr-story-scroll-panel="1"'));
                scrollTestedThisLevel = true;
            }
            if (!lifelineTestedThisLevel) {
                const lifeBefore = rs.lifelinesRemaining;
                assert.equal(KoinoniaStoryRescueEngine.useGateLifeline(), true);
                assert.equal(rs.lifelinesRemaining, lifeBefore - 1);
                lifelineTestedThisLevel = true;
            }

            if (gate.data.gateType === 'hard_choice') {
                assert.equal(KoinoniaStoryRescueEngine.handleGateHardChoice(gate.data.correctIndex), true);
            } else if (gate.data.gateType === 'word_bank') {
                assert.equal(KoinoniaStoryRescueEngine.handleGateWordBank(gate.data.correctIndex), true);
            } else if (gate.data.gateType === 'letter_cipher') {
                assert.equal(solveActiveCipher(gate.data.answerWord), true);
            }

            assert.equal(rs.gateModalOpen, false);
            assert.equal(gate.cleared, true);
            assert.equal(gate.blockerActive, false, `${slug} Lv ${levelNum} gate ${gIdx} physical blocker must open`);
            assert.equal(world.playerGroup.position.x, preX, `${slug} Lv ${levelNum} gate ${gIdx} must not teleport player X`);
            assert.equal(world.playerGroup.position.z, preZ, `${slug} Lv ${levelNum} gate ${gIdx} must not teleport player Z`);

            if (slug === 'daniels-steady-light' && levelNum === 5 && gIdx === 1) {
                advanceSim(1.0, 10);
                assert.ok(gate.rollingStonePivot.position.x > 1.5, 'Daniel Lv 5 rolling stone must physically roll aside after cipher unlock');
            }
        }

        KoinoniaStoryRescue.close();
        assert.equal(KoinoniaStoryRescue.isOpen(), false);
        assert.equal(doc.getElementById('koinoniaStoryRescueOverlay'), null);
    }

    assert.equal(renderersDisposed, renderersCreated, 'Every WebGLRenderer must be disposed');
    assert.ok(contextLosses >= 5, 'dispose() must invoke forceContextLoss() on all 5 mounted worlds');
    assert.equal(avatarDisposes, avatarBuilds, 'Every KoinoniaAvatar instance must be disposed');

    // Verify Hub #ehRescueModeModal & #ehStoryTreasuryModal show 🧠 Hard Challenge on ALL 7 playable stories
    const hubRaw = fs.readFileSync(path.join(ROOT, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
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

    EmberHavenEngine.storyState.featuredStorySlug = 'david-smooth-stones';
    EmberHavenEngine.renderRescueModeModal();
    assert.ok(EmberHavenEngine.sheetEl.innerHTML.includes('🧠 Hard Challenge'), '#ehRescueModeModal must show Hard Challenge badge on David spotlight');

    EmberHavenEngine.renderStoryTreasuryModal();
    const badgeMatches = EmberHavenEngine.sheetEl.innerHTML.match(/data-eh-hard-challenge-badge="1"/g) || [];
    assert.equal(badgeMatches.length, 7, '#ehStoryTreasuryModal must display 🧠 Hard Challenge on all 7 playable stories');
});

// =========================================================================
// 3. BACKEND SCHOLAR BONUS API (WAVE 1B & WAVE 2), 31 TABLES & v228 PARITY
// =========================================================================
test('v228 Full Hard-Mode Rollout — 3. Backend Scholar Bonus API on Loaves & David, Anti-Spoof Clamping, 403 Archived, Exact 31 Tables, CSS Guardrail & fog-portal-v240 Parity', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v228-api-'));
    const db = new sqlite3.Database(path.join(tmpDir, 'v228.sqlite'));

    try {
        await runSql(db, 'PRAGMA foreign_keys = ON');
        await runSql(db, `CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT)`);
        await runSql(db, `CREATE TABLE gamification_points (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER UNIQUE NOT NULL, points INTEGER DEFAULT 0, updated_at TEXT)`);
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        await initOfflineIdempotencySchema(db);

        // Exact 31 koinonia_* SQLite tables (ZERO new tables!)
        const tables = await allSql(db, "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC");
        assert.equal(tables.length, 31, `Expected exact 31 koinonia_* tables, found ${tables.length}`);

        const u1 = await runSql(db, `INSERT INTO youth (name, email) VALUES (?, ?)`, ['Samuel Mendoza', 'samuel@test.local']);
        const u2 = await runSql(db, `INSERT INTO youth (name, email) VALUES (?, ?)`, ['Ruth Hidden', 'ruth@test.local']);
        const samId = u1.lastID;
        const ruthId = u2.lastID;
        await runSql(db, `INSERT INTO gamification_points (youth_id, points) VALUES (?, 0), (?, 0)`, [samId, ruthId]);
        await runSql(db, `INSERT INTO koinonia_preferences (youth_id, incognito_mode, share_first_name_only) VALUES (?, 1, 1)`, [ruthId]);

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
            getManilaTime: () => '2026-12-30 18:30:00'
        });

        const samHdr = { 'x-test-youth-id': String(samId) };
        const ruthHdr = { 'x-test-youth-id': String(ruthId) };

        // 3a. GET /api/koinonia/stories reports challengeTier: 'hard_pilot' on ALL 7 playable stories
        const listRes = await dispatchRequest(app, '/api/koinonia/stories', { headers: samHdr });
        assert.equal(listRes.status, 200);
        assert.equal(listRes.json.stories.length, 7);
        for (const st of listRes.json.stories) {
            assert.equal(st.challengeTier, 'hard_pilot', `${st.slug} must expose challengeTier: hard_pilot`);
            assert.equal(st.lifelinesPerLevel, 2);
            assert.equal(st.levels.length, 5);
            for (const lv of st.levels) {
                assert.ok(lv.storyScroll && lv.storyScroll.excerpt);
                assert.equal(lv.clueStones.length, 2);
            }
        }

        // 3b. POST /api/koinonia/stories/:slug/levels/1/complete for loaves-and-fishes & david-smooth-stones
        for (const slug of ['loaves-and-fishes', 'david-smooth-stones']) {
            // Clean Scholar run with spoofed clueStonesFound: 99 -> clamped to 2 (+70) + scholarBonus (+150)
            const cleanRes = await dispatchRequest(app, `/api/koinonia/stories/${slug}/levels/1/complete`, {
                method: 'POST',
                headers: { ...samHdr, 'x-idempotency-key': `v228-${slug}-clean-01` },
                body: {
                    durationSeconds: 145,
                    spriteFound: true,
                    echoFirstTryCount: 1,
                    lifelinesUsed: 0,
                    scrollPeeks: 0,
                    clueStonesFound: 99,
                    hitsTaken: 0
                }
            });
            assert.equal(cleanRes.status, 200);
            assert.equal(cleanRes.json.scoreBreakdown.scholarBonus, 150, `${slug} Lv 1 must award +150 Scholar Bonus`);
            assert.equal(cleanRes.json.scoreBreakdown.clueStonesFound, 2, `${slug} Lv 1 must clamp spoofed clueStonesFound to 2`);
            assert.equal(cleanRes.json.scoreBreakdown.clueStoneBonus, 70, `${slug} Lv 1 must award +70 clueStoneBonus`);

            // Replay with lifelineUsed=1 -> scholarBonus === 0
            const lifeRes = await dispatchRequest(app, `/api/koinonia/stories/${slug}/levels/1/complete`, {
                method: 'POST',
                headers: { ...samHdr, 'x-idempotency-key': `v228-${slug}-life-02` },
                body: {
                    durationSeconds: 150,
                    echoFirstTryCount: 1,
                    lifelinesUsed: 1,
                    scrollPeeks: 0,
                    clueStonesFound: 1
                }
            });
            assert.equal(lifeRes.status, 200);
            assert.equal(lifeRes.json.scoreBreakdown.scholarBonus, 0);
            assert.equal(lifeRes.json.scoreBreakdown.clueStoneBonus, 35);

            // Matthew 6 Incognito player clears faster -> still excluded from public standings
            const incogRes = await dispatchRequest(app, `/api/koinonia/stories/${slug}/levels/1/complete`, {
                method: 'POST',
                headers: { ...ruthHdr, 'x-idempotency-key': `v228-${slug}-ruth-03` },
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

            const lbRes = await dispatchRequest(app, `/api/koinonia/stories/${slug}/leaderboard`, { headers: samHdr });
            assert.equal(lbRes.status, 200);
            assert.equal(lbRes.json.totalPlayers, 1);
            assert.equal(lbRes.json.topPlayers[0].displayName, 'Samuel');
            assert.equal(JSON.stringify(lbRes.json).includes('Ruth'), false);
        }

        // 3c. journey-to-bethlehem strictly 403 STORY_ARCHIVED
        const archRes = await dispatchRequest(app, '/api/koinonia/stories/journey-to-bethlehem/levels/1/complete', {
            method: 'POST',
            headers: { ...samHdr, 'x-idempotency-key': 'v228-arch-beth-01' },
            body: { durationSeconds: 120 }
        });
        assert.equal(archRes.status, 403);
        assert.equal(archRes.json.error, 'STORY_ARCHIVED');
    } finally {
        await closeDb(db);
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    // 3d. fog-portal-v240 SW parity, FAQ sync, zero stale ?v=227 & v189 CSS guardrail
    const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const playHtml = fs.readFileSync(path.join(ROOT, 'public', 'play.html'), 'utf8');
    const playJoinHtml = fs.readFileSync(path.join(ROOT, 'public', 'play-join.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'index.html'), 'utf8');
    const faqJs = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'faq.js'), 'utf8');
    const ehCss = fs.readFileSync(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8');

    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v240';"), 'SW must use fog-portal-v240');
    assert.ok(sw.includes("'/js/koinonia-story-rescue.js?v=240'"));
    assert.equal(sw.includes('?v=227'), false, 'SW must have zero stale ?v=227 refs');
    assert.equal(indexHtml.includes('?v=227'), false, 'index.html must have zero stale ?v=227 refs');
    assert.equal(playHtml.includes('?v=227'), false, 'play.html must have zero stale ?v=227 refs');
    assert.equal(playJoinHtml.includes('?v=227'), false, 'play-join.html must have zero stale ?v=227 refs');

    const jsDir = path.join(ROOT, 'public', 'js');
    for (const f of fs.readdirSync(jsDir).filter((n) => n.endsWith('.js'))) {
        const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
        assert.equal(src.includes('?v=227'), false, `public/js/${f} must not contain stale ?v=227`);
    }

    assert.equal(FAQ_ASSET_VERSION, '240');
    assert.ok(faqJs.includes('?v=240'));
    assert.ok(faqHtml.includes('Synced · v240'));
    assert.ok(faqHtml.includes('All 7 Playable Stories · 35 Dioramas'));
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must stay byte-synced with renderFaqPageHtml()');

    // v189 CSS guardrail intact
    const landIdx = ehCss.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0);
    assert.equal(ehCss.slice(landIdx).includes('margin-left: auto'), false, 'v189 CSS guardrail: zero margin-left: auto after landscape media query');

    // Direct computeLevelScore sanity
    const sc = computeLevelScore({
        levelNum: 5, timeLimitSeconds: 270, durationSeconds: 180,
        echoFirstTryCount: 2, echoGateCount: 2, challengeTier: 'hard_pilot',
        lifelinesUsed: 0, scrollPeeks: 0, clueStonesFound: 2
    });
    assert.equal(sc.scholarBonus, 150);
    assert.equal(sc.clueStoneBonus, 70);
});
