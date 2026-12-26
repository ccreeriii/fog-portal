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
    ALPHA_YOUTH_CHAPTERS,
    ALPHA_SESSION1_BIG_QUESTIONS,
    ALPHA_SESSION1_OBBY_TARGETS,
    getAlphaSession1BigQuestion,
    getChapterBySession
} = require('../lib/alpha-youth-campaign');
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
            const text = Buffer.concat(chunks).toString('utf8');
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

function loadSession1PackInVm() {
    const raw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-alpha-session1.js'), 'utf8');
    const clean = raw
        .replace(/^export const /gm, 'const ')
        .replace(/^export function /gm, 'function ')
        + '\nmodule.exports = { ALPHA_SESSION1_BIG_QUESTIONS, SESSION1_PRE_COURSE, SESSION1_AFTER_COURSE, getSession1Course, KoinoniaAlphaSession1 };';
    const sb = { window: {}, module: { exports: {} }, exports: {} };
    vm.runInNewContext(clean, sb);
    return sb.module.exports;
}

// =========================================================================
// 1. ADDITIVE SQLITE SCHEMA UNDER PRAGMA foreign_keys = ON (16 koinonia_* TABLES)
// =========================================================================
test('v182 Alpha Session 1 Obby — 1. Additive SQLite Tables Under PRAGMA foreign_keys = ON (16 koinonia_* Tables)', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v182-schema-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const db = new sqlite3.Database(dbPath);
    try {
        await runSql(db, 'PRAGMA foreign_keys = ON');
        await runSql(db, `CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)`);
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        // Re-running initKoinoniaSchema must be cleanly idempotent
        await initKoinoniaSchema(db);

        const koinoniaTables = (await allSql(
            db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC`
        )).map((r) => r.name);

        assert.ok(koinoniaTables.includes('koinonia_alpha_obby_checkpoints'), 'koinonia_alpha_obby_checkpoints must exist');
        assert.ok(koinoniaTables.includes('koinonia_alpha_obby_runs'), 'koinonia_alpha_obby_runs must exist');
        assert.ok(koinoniaTables.length >= 16, `Expected 16 koinonia_* tables (14 -> 16), got ${koinoniaTables.length}: ${koinoniaTables.join(', ')}`);

        // Verify CHECK constraint rejects invalid mode
        await runSql(db, `INSERT INTO youth (id, name) VALUES (1, 'Hannah Reyes')`);
        await assert.rejects(
            () => runSql(
                db,
                `INSERT INTO koinonia_alpha_obby_checkpoints (youth_id, session_number, mode, act_num, elapsed_ms, falls_count, sprite_found, updated_at)
                 VALUES (1, 1, 'invalid', 1, 1000, 0, 0, '2026-12-26 10:00:00')`
            ),
            /CHECK constraint/i
        );
    } finally {
        await closeDb(db);
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

// =========================================================================
// 2. COURSE INTEGRITY, FACILITATOR HUB BRIDGE & 100% INTERNATIONAL ENGLISH
// =========================================================================
test('v182 Alpha Session 1 Obby — 2. Course Integrity, 6 Whitelisted Big Questions, Facilitator Bridge & International English', () => {
    const pack = loadSession1PackInVm();
    const pre = pack.getSession1Course('pre');
    const after = pack.getSession1Course('after');

    assert.equal(pre.title, 'The Leaking Bucket');
    assert.equal(pre.mode, 'pre');
    assert.equal(pre.goldTargetMs, 420000);
    assert.equal(pre.silverTargetMs, 560000);
    assert.equal(pre.acts.length, 4);

    assert.equal(after.title, 'Life to the Full');
    assert.equal(after.mode, 'after');
    assert.equal(after.goldTargetMs, 450000);
    assert.equal(after.silverTargetMs, 600000);
    assert.equal(after.acts.length, 4);

    // Check required obstacle types across Pre-Session
    const preTypes = new Set(pre.acts.flatMap((a) => a.obstacles.map((o) => o.type)));
    for (const reqType of ['solid', 'moving', 'crumbling', 'bounce', 'sweeper', 'spotlight_debuff', 'clear_pad', 'vanishing', 'checkpoint', 'collectible', 'hidden_sprite', 'question_pad']) {
        assert.ok(preTypes.has(reqType), `Pre-Session must include obstacle type "${reqType}"`);
    }
    const preQPads = pre.acts[3].obstacles.filter((o) => o.type === 'question_pad');
    assert.equal(preQPads.length, 6, 'Pre-Session Act 4 must have exactly 6 Big Question Sky-Pads');
    const expectedKeys = ['why_am_i_here', 'does_happiness_last', 'why_bad_things', 'how_to_stay_real', 'life_after_death', 'does_god_care'];
    assert.deepEqual(Array.from(preQPads.map((p) => p.questionKey)), expectedKeys);
    assert.deepEqual(ALPHA_SESSION1_BIG_QUESTIONS.map((q) => q.key), expectedKeys);
    assert.equal(getAlphaSession1BigQuestion('why_am_i_here').key, 'why_am_i_here');
    assert.equal(getAlphaSession1BigQuestion('free text custom'), null);

    // Check required obstacle types across After-Session
    const afterTypes = new Set(after.acts.flatMap((a) => a.obstacles.map((o) => o.type)));
    for (const reqType of ['solid', 'moving', 'crumbling', 'bounce', 'sweeper', 'vanishing', 'truth_lanes', 'checkpoint', 'collectible', 'hidden_sprite', 'goal_table']) {
        assert.ok(afterTypes.has(reqType), `After-Session must include obstacle type "${reqType}"`);
    }
    const truthSpans = after.acts[2].obstacles.filter((o) => o.type === 'truth_lanes');
    assert.equal(truthSpans.length, 3, 'After-Session Act 3 must have 3 Truth-Jump Lane spans');
    for (const span of truthSpans) {
        assert.equal(span.lanes.length, 3);
        assert.equal(span.lanes.filter((l) => l.isTruth).length, 1);
    }
    const seekers = after.acts[3].obstacles.filter((o) => o.type === 'collectible' && o.orbKind === 'seeker');
    assert.equal(seekers.length, 4, 'After-Session Act 4 must have 4 stranded Seekers');

    // 100% International English check (zero Taglish)
    const taglishRe = /\b(kuya|ate|naman|tara|barkada|bayanihan|salamat|kamusta|kumusta|po)\b/i;
    const allText = JSON.stringify({ pre, after, s1: getChapterBySession(1) });
    assert.equal(taglishRe.test(allText), false, 'Session 1 obby text must be 100% International English');

    // Session 1 metadata + Facilitator Hub Week 1 gameBridge compatibility + Sessions 2-10 intact
    const s1 = getChapterBySession(1);
    assert.deepEqual([...s1.obbyModes], ['pre', 'after']);
    assert.ok(s1.facilitatorBridge.includes('The Leaking Bucket'), 'Week 1 facilitatorBridge must reference The Leaking Bucket');
    assert.ok(s1.facilitatorBridge.includes('Life to the Full'), 'Week 1 facilitatorBridge must reference Life to the Full');
    assert.equal(ALPHA_YOUTH_CHAPTERS.length, 10);
    assert.equal(getChapterBySession(2).title, 'Jesus Is...?');
    assert.equal(getChapterBySession(8).coopSupported, true);
    assert.equal(ALPHA_SESSION1_OBBY_TARGETS.pre.goldTargetMs, 420000);
    assert.equal(ALPHA_SESSION1_OBBY_TARGETS.after.goldTargetMs, 450000);
});

// =========================================================================
// 3. NODE VM RUNTIME TEST OF koinonia-obby-core.js (BOTH MODES) & HUB UI
// =========================================================================
test('v182 Alpha Session 1 Obby — 3. VM Runtime Physics (Jump/Coyote/Dash/Carry/Crumble/Mask/Truth-Lanes/Save&Exit/Dispose) & Hub UI', async () => {
    const createMockElement = (tag, doc) => {
        const attrs = new Map();
        const listeners = {};
        const el = {
            tagName: String(tag || 'div').toUpperCase(),
            id: '',
            className: '',
            hidden: false,
            style: {},
            children: [],
            parentNode: null,
            _innerHTML: '',
            _textContent: '',
            setAttribute(k, v) {
                attrs.set(k, String(v));
                if (k === 'id') this.id = String(v);
                if (k === 'class') this.className = String(v);
            },
            getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
            hasAttribute(k) { return attrs.has(k); },
            appendChild(child) { child.parentNode = this; this.children.push(child); return child; },
            removeChild(child) { this.children = this.children.filter((c) => c !== child); child.parentNode = null; },
            addEventListener(t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
            removeEventListener(t, fn) { if (listeners[t]) listeners[t] = listeners[t].filter((f) => f !== fn); },
            dispatchEvent(evt) {
                const list = listeners[evt.type] || [];
                for (const fn of list) fn(evt);
            },
            getBoundingClientRect() { return { left: 20, top: 680, width: 118, height: 118 }; },
            getContext() {
                return {
                    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
                    fillRect() {}, strokeRect() {}, fillText() {}
                };
            },
            closest(sel) {
                let cur = this;
                while (cur) {
                    if (matchesSel(cur, sel)) return cur;
                    cur = cur.parentNode;
                }
                return null;
            },
            querySelector(sel) {
                for (const c of this.children) {
                    if (matchesSel(c, sel)) return c;
                    const deep = c.querySelector(sel);
                    if (deep) return deep;
                }
                return null;
            }
        };
        Object.defineProperty(el, 'innerHTML', {
            get() { return this._innerHTML; },
            set(v) {
                this._innerHTML = String(v || '');
                this._textContent = this._innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                this.children = [];
                const tagRe = /<(div|span|button)([^>]*?)(data-kob-[a-z0-9-]+)="([^"]*)"([^>]*)>/g;
                let m;
                while ((m = tagRe.exec(this._innerHTML)) !== null) {
                    const child = createMockElement(m[1], doc);
                    child.setAttribute(m[3], m[4]);
                    const fullAttrs = `${m[2]} ${m[5]}`;
                    const cls = fullAttrs.match(/class="([^"]+)"/);
                    if (cls) child.className = cls[1];
                    child.hidden = /\bhidden\b/.test(fullAttrs);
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
        addEventListener() {},
        removeEventListener() {},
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
        }
    };
    doc.body = createMockElement('body', doc);

    class Vec3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        lerp(v, a) { this.x += (v.x - this.x) * a; this.y += (v.y - this.y) * a; this.z += (v.z - this.z) * a; return this; }
    }
    class Color {
        constructor(c = 0) { this.hex = c; }
        setHex(c) { this.hex = c; return this; }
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
        add(...objs) { for (const o of objs) if (o) this.children.push(o); return this; }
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
    }
    class Geo { dispose() {} }
    class Mat { constructor(opts = {}) { Object.assign(this, opts); this.color = new Color(opts.color || 0xffffff); } dispose() {} }

    let renderersCreated = 0;
    let renderersDisposed = 0;
    let contextLosses = 0;
    let lastRendererOpts = null;
    let lastPixelRatio = null;
    let avatarBuildCalls = 0;
    let avatarDisposeCalls = 0;

    const THREE = {
        Vector3: Vec3,
        Color,
        Object3D: Obj3D,
        Group: Obj3D,
        Scene: class extends Obj3D {},
        PerspectiveCamera: class extends Obj3D { updateProjectionMatrix() {} },
        FogExp2: class { constructor(c, d) { this.color = new Color(c); this.density = d; } },
        HemisphereLight: Obj3D,
        DirectionalLight: Obj3D,
        Mesh,
        InstancedMesh,
        BoxGeometry: Geo,
        SphereGeometry: Geo,
        CylinderGeometry: Geo,
        OctahedronGeometry: Geo,
        TorusGeometry: Geo,
        PlaneGeometry: Geo,
        CircleGeometry: Geo,
        MeshStandardMaterial: Mat,
        MeshBasicMaterial: Mat,
        CanvasTexture: class { dispose() {} },
        DoubleSide: 2,
        SRGBColorSpace: 'srgb',
        PCFSoftShadowMap: 1,
        WebGLRenderer: class {
            constructor(opts) {
                renderersCreated += 1;
                lastRendererOpts = opts || {};
                this.domElement = createMockElement('canvas', doc);
                this.shadowMap = { enabled: false, type: 0 };
            }
            setPixelRatio(r) { lastPixelRatio = r; }
            setSize() {}
            render() {}
            dispose() { renderersDisposed += 1; }
            forceContextLoss() { contextLosses += 1; }
        }
    };

    const mockWin = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 3,
        KoinoniaAvatar: {
            buildAvatarParts: () => { avatarBuildCalls += 1; return { root: new Obj3D() }; },
            disposeAvatarParts: () => { avatarDisposeCalls += 1; }
        },
        addEventListener() {},
        removeEventListener() {},
        requestAnimationFrame() { return 1; },
        cancelAnimationFrame() {}
    };

    const coreRaw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-obby-core.js'), 'utf8');
    const coreClean = coreRaw
        .replace(/^import .*$/gm, '')
        .replace(/^export const /gm, 'const ')
        .replace(/^export function /gm, 'function ')
        + '\nmodule.exports = { KoinoniaObbyCore, KoinoniaObbyEngine, formatSpeedrunMs };';
    const sb = {
        THREE,
        window: mockWin,
        document: doc,
        localStorage: { getItem: () => null, setItem() {} },
        performance: { now: () => 1000 },
        setTimeout,
        clearTimeout,
        console: { log() {}, warn() {}, error() {} },
        module: { exports: {} },
        exports: {}
    };
    vm.runInNewContext(coreClean, sb);
    const { KoinoniaObbyCore, KoinoniaObbyEngine } = sb.module.exports;
    const pack = loadSession1PackInVm();

    // -----------------------------------------------------------------
    // 3a. Pre-Session ("The Leaking Bucket") runtime tests
    // -----------------------------------------------------------------
    let savedExitPayload = null;
    assert.equal(KoinoniaObbyCore.open(pack.getSession1Course('pre'), {
        graphicsMode: 'eco',
        avatarConfig: { robeColor: 'ember-orange', accessory: 'guitar' },
        onSaveExit: (p) => { savedExitPayload = p; }
    }), true);

    assert.equal(lastRendererOpts.preserveDrawingBuffer, undefined, 'Must NOT set preserveDrawingBuffer: true');
    assert.ok(lastPixelRatio <= 1.25, `Eco mode DPR must be <= 1.25, got ${lastPixelRatio}`);
    assert.ok(avatarBuildCalls >= 1, 'Must reuse KoinoniaAvatar.buildAvatarParts');

    // Zero <input> or <textarea> anywhere in overlay
    const overlayHtml = KoinoniaObbyEngine.overlayEl.innerHTML
        + (KoinoniaObbyEngine.hudEl ? KoinoniaObbyEngine.hudEl.innerHTML : '')
        + (KoinoniaObbyEngine.modalEl ? KoinoniaObbyEngine.modalEl.innerHTML : '');
    assert.equal(/<(input|textarea)\b/i.test(overlayHtml), false, 'Obby overlay must contain ZERO <input> or <textarea>');

    KoinoniaObbyEngine.beginPlaying();

    // Jump + Gravity + Coyote Time
    const w1 = KoinoniaObbyEngine.world;
    w1.grounded = false;
    w1.coyoteTimer = 0.10; // within 0.13s coyote window!
    assert.equal(KoinoniaObbyEngine.requestJump(), true, 'Jump must succeed within 0.13s coyote time');
    assert.ok(w1.vel.y > 10, 'Jump must impart strong upward velocity');
    const vyBefore = w1.vel.y;
    KoinoniaObbyEngine.stepSimulation(0.05);
    assert.ok(w1.vel.y < vyBefore, 'Gravity must pull player downward');

    // Air-Dash + 2.5s Cooldown
    assert.equal(KoinoniaObbyEngine.requestDash(), true, 'Air-Dash must trigger');
    assert.equal(w1.dashCooldown, 2.5, 'Dash cooldown must start at 2.5s');
    assert.equal(KoinoniaObbyEngine.requestDash(), false, 'Dash must be blocked during cooldown');

    // Moving platform carry test
    const movingPlat = w1.platforms.find((p) => p.type === 'moving');
    assert.ok(movingPlat, 'Act 1 must have a moving platform');
    w1.grounded = true;
    w1.standingPlatform = movingPlat;
    w1.vel.set(0, 0, 0);
    w1.dashTimer = 0;
    w1.playerGroup.position.set(movingPlat.x, movingPlat.y + movingPlat.h * 0.5, movingPlat.z);
    const pxBefore = w1.playerGroup.position.x;
    KoinoniaObbyEngine.stepSimulation(0.04);
    const platDeltaX = movingPlat.x - movingPlat.prevX;
    assert.ok(Math.abs((w1.playerGroup.position.x - pxBefore) - platDeltaX) < 0.05, 'Player must be carried cleanly by moving platform delta');

    // Act 2: Crumbling tile drops after 1.4s + Hype Orb duplicate-category no-refill
    KoinoniaObbyEngine.loadAct(2);
    const w2 = KoinoniaObbyEngine.world;
    const crumbPlat = w2.platforms.find((p) => p.type === 'crumbling');
    assert.ok(crumbPlat, 'Act 2 must have crumbling tiles');
    w2.playerGroup.position.set(crumbPlat.x, crumbPlat.y + crumbPlat.h * 0.5 + 0.05, crumbPlat.z);
    w2.vel.set(0, -1, 0);
    KoinoniaObbyEngine.stepSimulation(0.02);
    assert.equal(crumbPlat.crumbleState, 'shaking', 'Landing on crumbling tile must trigger shaking');
    for (let i = 0; i < 35; i += 1) KoinoniaObbyEngine.stepSimulation(0.045);
    assert.equal(crumbPlat.crumbleState, 'dropped', 'Crumbling tile must drop after 1.4s');
    assert.equal(crumbPlat.solid, false);

    // Act 3: Fit-In Mask spotlight debuff + Drop-the-Mask clear pad
    KoinoniaObbyEngine.loadAct(3);
    const w3 = KoinoniaObbyEngine.world;
    const spot = w3.spotlights[0];
    w3.playerGroup.position.set(spot.x, spot.y, spot.z);
    KoinoniaObbyEngine.stepSimulation(0.02);
    assert.equal(KoinoniaObbyEngine.runState.maskDebuffActive, true, 'Entering spotlight must snap Fit-In Mask debuff onto player');
    w3.grounded = true;
    KoinoniaObbyEngine.requestJump();
    assert.ok(w3.vel.y < 8.5, 'Fit-In Mask debuff must reduce jump height');
    const clearPad = w3.clearPads[0];
    w3.playerGroup.position.set(clearPad.x, clearPad.y + 0.2, clearPad.z);
    KoinoniaObbyEngine.stepSimulation(0.02);
    assert.equal(KoinoniaObbyEngine.runState.maskDebuffActive, false, 'Passing Drop-the-Mask pad must clear debuff');

    // Save & Exit callback
    await KoinoniaObbyEngine.handleSaveAndExit();
    assert.ok(savedExitPayload && savedExitPayload.mode === 'pre' && savedExitPayload.actNum === 3, 'Save & Exit must pass active Act checkpoint');
    assert.equal(KoinoniaObbyCore.isOpen(), false);

    // -----------------------------------------------------------------
    // 3b. After-Session ("Life to the Full") — Truth-Jump Lanes (solid vs 0.4s crumble)
    // -----------------------------------------------------------------
    assert.equal(KoinoniaObbyCore.open(pack.getSession1Course('after'), { graphicsMode: 'standard' }), true);
    KoinoniaObbyEngine.beginPlaying();
    KoinoniaObbyEngine.loadAct(3);
    const wa3 = KoinoniaObbyEngine.world;
    const trueLane = wa3.truthLanes.find((l) => l.isTruth);
    const falseLane = wa3.truthLanes.find((l) => !l.isTruth);
    assert.ok(trueLane && falseLane);

    // Landing on matching truth lane locks it solid & boosts combo
    wa3.playerGroup.position.set(trueLane.x, trueLane.y + trueLane.h * 0.5 + 0.05, trueLane.z);
    wa3.vel.set(0, -1, 0);
    KoinoniaObbyEngine.stepSimulation(0.02);
    assert.equal(trueLane.locked, true, 'Truth lane must lock solid on landing');
    assert.equal(KoinoniaObbyEngine.runState.combo, 1);
    assert.equal(KoinoniaObbyEngine.modalEl.hidden, true, 'Truth lane must have ZERO modal interruption');

    // Landing on wrong lane crumbles in 0.4s with ZERO modal interruption
    wa3.playerGroup.position.set(falseLane.x, falseLane.y + falseLane.h * 0.5 + 0.05, falseLane.z);
    wa3.vel.set(0, -1, 0);
    KoinoniaObbyEngine.stepSimulation(0.02);
    assert.equal(falseLane.crumbleState, 'shaking');
    for (let i = 0; i < 12; i += 1) KoinoniaObbyEngine.stepSimulation(0.04);
    assert.equal(falseLane.crumbleState, 'dropped', 'Wrong truth lane must crumble in 0.4s');
    assert.equal(falseLane.solid, false);
    assert.equal(KoinoniaObbyEngine.modalEl.hidden, true, 'Wrong lane crumble must never open a modal');

    KoinoniaObbyCore.close();
    assert.equal(KoinoniaObbyCore.isOpen(), false);
    assert.equal(doc.getElementById('koinoniaObbyOverlay'), null);
    assert.equal(renderersDisposed, renderersCreated, 'Every WebGLRenderer must be disposed');
    assert.ok(contextLosses >= 2, 'dispose() must invoke forceContextLoss()');
    assert.ok(avatarDisposeCalls >= 2, 'dispose() must invoke KoinoniaAvatar.disposeAvatarParts');

    // Verify CSS .kob-overlay z-index: 13350
    const cssText = fs.readFileSync(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    assert.match(cssText, /\.kob-overlay\s*\{[\s\S]*?z-index:\s*13350;/, '.kob-overlay must have z-index: 13350');

    // Verify Session 1 Hub rendering in ember-haven-3d.js
    const hubRaw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const hubBody = hubRaw.slice(hubRaw.indexOf('const TREE_STAGE_THRESHOLDS =')) + '\nmodule.exports = { EmberHavenEngine };';
    const noop = () => {};
    const hubSandbox = {
        THREE,
        ALPHA_YOUTH_CHAPTERS_FALLBACK: ALPHA_YOUTH_CHAPTERS,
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
        KoinoniaStoryRescue: { isOpen: () => false, close: noop },
        KoinoniaObbyCore,
        formatSpeedrunMs: KoinoniaObbyCore.formatSpeedrunMs,
        KoinoniaAlphaSession1: pack.KoinoniaAlphaSession1,
        KoinoniaAvatar,
        window: mockWin, document: doc, console: { error: noop, warn: noop, log: noop },
        navigator: { onLine: true }, localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
        performance: { now: () => 1000 }, Intl,
        fetch: async () => ({ ok: false, json: async () => null }),
        module: { exports: {} }, exports: {}
    };
    vm.runInNewContext(hubBody, hubSandbox);
    const { EmberHavenEngine } = hubSandbox.module.exports;
    EmberHavenEngine.sheetEl = createMockElement('div', doc);
    EmberHavenEngine.campaignState.selectedSession = 1;
    EmberHavenEngine.alphaObbyState.session1 = {
        checkpoints: { pre: { actNum: 3, elapsedMs: 185000 }, after: null },
        personalBest: { pre: null, after: { bestMs: 410000, medal: 'gold', zeroFallCleared: true } },
        leaderboards: { pre: [], after: [] },
        callerStanding: { pre: null, after: null }
    };
    EmberHavenEngine.renderCampaignModal();
    assert.ok(EmberHavenEngine.sheetEl.innerHTML.includes('Pre-Session: Welcome to the Conversation (4 Stages)'));
    assert.ok(EmberHavenEngine.sheetEl.innerHTML.includes('Post-Session: Life to the Full (4 Stages)'));
    assert.ok(EmberHavenEngine.sheetEl.innerHTML.includes('Resume Stage 3/4'));
    assert.ok(EmberHavenEngine.sheetEl.innerHTML.includes('Session 1 Standings'));
});

// =========================================================================
// 4. BACKEND API ROUNDTRIP (AUTH, VALIDATION, MEDALS, INCOGNITO, ONCE-ONLY +15 LP)
// =========================================================================
test('v182 Alpha Session 1 Obby — 4. Backend API Roundtrip, Validation, Medals, Matthew 6 Incognito & Once-Only +15 LP', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v182-api-'));
    const dbPath = path.join(tmpDir, 'api.sqlite');
    const db = new sqlite3.Database(dbPath);
    try {
        await runSql(db, 'PRAGMA foreign_keys = ON');
        await runSql(db, `CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)`);
        await runSql(db, `CREATE TABLE point_transactions (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER NOT NULL, type TEXT NOT NULL, game_name TEXT NOT NULL, amount INTEGER NOT NULL, created_at TEXT NOT NULL)`);
        await runSql(db, `CREATE TABLE gamification_points (youth_id INTEGER PRIMARY KEY, arcade_xp INTEGER DEFAULT 0, growth_xp INTEGER DEFAULT 0, event_xp INTEGER DEFAULT 0, points INTEGER DEFAULT 0, created_at TEXT)`);
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        await initOfflineIdempotencySchema(db);

        await runSql(db, `INSERT INTO youth (id, name) VALUES (1, 'Christopher Santos')`);
        await runSql(db, `INSERT INTO youth (id, name) VALUES (2, 'Miriam Bautista')`);
        await runSql(db, `INSERT INTO koinonia_preferences (youth_id, incognito_mode, share_first_name_only) VALUES (2, 1, 1)`);

        const app = express();
        app.use(express.json());
        const requireAuth = (req, res, next) => {
            const rawId = req.headers['x-test-youth-id'];
            if (!rawId) return res.status(401).json({ ok: false, error: 'Auth required' });
            req.auth = { youthId: Number(rawId), role: 'member' };
            next();
        };
        const offlineIdempotencyMiddleware = createIdempotencyMiddleware(db);
        mountKoinoniaRoutes(app, { db, requireAuth, offlineIdempotencyMiddleware });

        // 401 unauth
        const unauth = await dispatchRequest(app, '/api/koinonia/alpha-obby/1');
        assert.equal(unauth.status, 401);

        // 404 for unsupported Mini-Island session (Session 3+)
        const s3 = await dispatchRequest(app, '/api/koinonia/alpha-obby/3', { headers: { 'x-test-youth-id': '1' } });
        assert.equal(s3.status, 404);

        // Reject free-text chosenQuestionKey on checkpoint (HTTP 400)
        const badCpQ = await dispatchRequest(app, '/api/koinonia/alpha-obby/1/checkpoint', {
            method: 'POST',
            headers: { 'x-test-youth-id': '1' },
            body: { mode: 'pre', actNum: 2, elapsedMs: 120000, fallsCount: 1, spriteFound: false, chosenQuestionKey: 'My custom free-text question!' }
        });
        assert.equal(badCpQ.status, 400);
        assert.equal(badCpQ.json.code, 'INVALID_QUESTION_KEY');

        // Save Act 3 checkpoint cleanly via /api/ember-haven/alpha-obby/1/checkpoint alias
        const goodCp = await dispatchRequest(app, '/api/ember-haven/alpha-obby/1/checkpoint', {
            method: 'POST',
            headers: { 'x-test-youth-id': '1', 'x-idempotency-key': 'fog-v182-test-checkpoint-0001' },
            body: { mode: 'pre', actNum: 3, elapsedMs: 195000, fallsCount: 0, spriteFound: true }
        });
        assert.equal(goodCp.status, 200);
        assert.equal(goodCp.json.checkpoint.actNum, 3);
        assert.match(String(goodCp.headers['cache-control'] || ''), /no-store/);

        // Reject implausibly fast completion (< 60s) with 400 INVALID_RUN_DURATION
        const tooFast = await dispatchRequest(app, '/api/koinonia/alpha-obby/1/complete', {
            method: 'POST',
            headers: { 'x-test-youth-id': '1' },
            body: { mode: 'pre', actsCleared: 4, elapsedMs: 15000, fallsCount: 0, spriteFound: false, chosenQuestionKey: 'why_am_i_here' }
        });
        assert.equal(tooFast.status, 400);
        assert.equal(tooFast.json.code, 'INVALID_RUN_DURATION');

        // Reject free-text chosenQuestionKey on complete (HTTP 400)
        const badDoneQ = await dispatchRequest(app, '/api/koinonia/alpha-obby/1/complete', {
            method: 'POST',
            headers: { 'x-test-youth-id': '1' },
            body: { mode: 'pre', actsCleared: 4, elapsedMs: 390000, fallsCount: 0, spriteFound: false, chosenQuestionKey: 'unlisted_free_text' }
        });
        assert.equal(badDoneQ.status, 400);
        assert.equal(badDoneQ.json.code, 'INVALID_QUESTION_KEY');

        // Youth 1 completes Pre-Session in 390,000ms (Gold <= 420,000ms) with 0 falls (Zero-Fall Crown!)
        const preDone = await dispatchRequest(app, '/api/koinonia/alpha-obby/1/complete', {
            method: 'POST',
            headers: { 'x-test-youth-id': '1', 'x-idempotency-key': 'fog-v182-test-complete-0001' },
            body: { mode: 'pre', actsCleared: 4, elapsedMs: 390000, fallsCount: 0, spriteFound: true, chosenQuestionKey: 'why_am_i_here' }
        });
        assert.equal(preDone.status, 200);
        assert.equal(preDone.json.runResult.medal, 'gold');
        assert.equal(preDone.json.runResult.zeroFallCleared, true);
        assert.equal(preDone.json.relicUnlocked, true);
        assert.equal(preDone.json.lifePointsAwarded, 15, 'First Session 1 completion must award +15 FOG Life Points');
        assert.equal(preDone.json.leaderboard.length, 1);
        assert.ok(preDone.json.leaderboard[0].displayName.length <= 8, 'Leaderboard name must be max 8-char first name');

        // Active checkpoint must be cleared after completion
        const afterGet = await dispatchRequest(app, '/api/ember-haven/alpha-obby/1', {
            headers: { 'x-test-youth-id': '1' }
        });
        assert.equal(afterGet.status, 200);
        assert.equal(afterGet.json.checkpoints.pre, null, 'Finished mode checkpoint must be cleared');
        assert.equal(afterGet.json.personalBest.pre.medal, 'gold');

        // Youth 1 completes After-Session in 510,000ms (Silver <= 600,000ms) -> strictly 0 additional LP!
        const afterDone = await dispatchRequest(app, '/api/ember-haven/alpha-obby/1/complete', {
            method: 'POST',
            headers: { 'x-test-youth-id': '1', 'x-idempotency-key': 'fog-v182-test-complete-0002' },
            body: { mode: 'after', actsCleared: 4, elapsedMs: 510000, fallsCount: 3, spriteFound: false }
        });
        assert.equal(afterDone.status, 200);
        assert.equal(afterDone.json.runResult.medal, 'silver');
        assert.equal(afterDone.json.runResult.zeroFallCleared, false);
        assert.equal(afterDone.json.lifePointsAwarded, 0, 'Second completion of Session 1 must award 0 additional LP (strictly once per chapter)');

        const lpRow = await getSql(db, `SELECT SUM(amount) AS total FROM point_transactions WHERE youth_id = 1`);
        assert.equal(Number(lpRow.total), 15, 'Total LP awarded for Session 1 must remain strictly 15');

        // Youth 2 (Matthew 6 Incognito ON) completes Pre-Session faster (360,000ms) -> hidden from public leaderboard, sees private standing note!
        const incogDone = await dispatchRequest(app, '/api/koinonia/alpha-obby/1/complete', {
            method: 'POST',
            headers: { 'x-test-youth-id': '2', 'x-idempotency-key': 'fog-v182-test-complete-0003' },
            body: { mode: 'pre', actsCleared: 4, elapsedMs: 360000, fallsCount: 0, spriteFound: false, chosenQuestionKey: 'how_to_stay_real' }
        });
        assert.equal(incogDone.status, 200);
        assert.equal(incogDone.json.leaderboard.length, 1, 'Incognito player must be excluded from public Top 15');
        assert.equal(incogDone.json.leaderboard.some((r) => /Miriam/i.test(r.displayName)), false);
        assert.equal(incogDone.json.callerStanding.isIncognito, true);
        assert.equal(incogDone.json.callerStanding.bestMs, 360000);
        assert.equal(incogDone.json.callerStanding.note, 'Hidden from public rankings (Incognito ON)');
    } finally {
        await closeDb(db);
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

// =========================================================================
// 5. SW fog-portal-v184, OFFLINE ALLOWLISTS, index.html & /faq/ v182 PARITY
// =========================================================================
test('v182 Alpha Session 1 Obby — 5. SW fog-portal-v184 Precache, Offline Allowlists, index.html & FAQ v182 Parity', () => {
    const swSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    assert.ok(swSrc.includes("const CACHE_NAME = 'fog-portal-v184';"));
    assert.ok(swSrc.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v184';"));
    assert.ok(swSrc.includes('/js/koinonia-obby-core.js?v=184'));
    assert.ok(swSrc.includes('/js/koinonia-alpha-session1.js?v=184'));
    assert.ok(swSrc.includes('staleWhileRevalidateStatic'), 'SW must preserve staleWhileRevalidateStatic');

    const indexHtml = fs.readFileSync(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    assert.ok(indexHtml.includes('fog_sw_reloaded_v184'));
    assert.ok(indexHtml.includes('/js/koinonia-obby-core.js?v=184'));
    assert.ok(indexHtml.includes('/js/koinonia-alpha-session1.js?v=184'));
    assert.ok(indexHtml.includes('/css/ember-haven-3d.css?v=184'));

    const cacheSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'fog-offline-cache.js'), 'utf8');
    assert.ok(cacheSrc.includes('alpha-obby'), 'fog-offline-cache.js must allowlist GET /api/koinonia/alpha-obby/');
    const outboxSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'fog-offline-outbox.js'), 'utf8');
    assert.ok(outboxSrc.includes('koinonia-alpha-obby-checkpoint'), 'fog-offline-outbox.js must allowlist POST .../checkpoint');
    assert.ok(outboxSrc.includes('koinonia-alpha-obby-complete'), 'fog-offline-outbox.js must allowlist POST .../complete');

    assert.equal(FAQ_ASSET_VERSION, '184');
    const faqHtml = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false, role: 'guest' }));
    assert.ok(faqHtml.includes('Synced · v184 / Current Portal Features'));
    assert.ok(faqHtml.includes('Welcome to the Conversation'));
    assert.ok(faqHtml.includes('Life to the Full'));

    const faqShim = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8');
    assert.ok(faqShim.includes('/js/fog-faq.js?v=184'));
});
