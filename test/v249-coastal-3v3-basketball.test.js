'use strict';

/**
 * FOG Portal v249 — Coastal 3v3 Half-Court Basketball
 * test/v249-coastal-3v3-basketball.test.js
 *
 * Covers:
 * - Goal 1: Pure FIBA 3x3 rule helpers (1pt inside arc, 2pt beyond 6.75m arc,
 *   first to 11 wins immediately, 3:00 clock + Overtime +2 ahead, 14s shot clock
 *   violation & rim/rebound reset, Clear-the-Ball arc enforcement, green sweet-spot
 *   gradeShotMeter) + Node VM 60-frame runtime test (Portrait 390x844 & Landscape
 *   1280x720, custom avatar carry-over, showNameTag: false, data-kb3-ign-pill,
 *   data-kb3-skill-bar, context-aware skills, smart AI fill, active multiplayer
 *   exit confirm, zero NaN, and 100% GPU .dispose()).
 * - Goal 2: Real WebSocket test on /ws/koinonia/sports for 'basketball-3v3'
 *   (6-player Team Sun vs. Team Wave split, 7th ROOM_FULL, alphanumeric 4-12 char
 *   Party roomCode, bball_action & host-authoritative bball_state forwarding,
 *   WS_BACKPRESSURE_LIMIT_BYTES = 65536 guard, FREE_TEXT_FORBIDDEN, disconnect
 *   anti-softlock AI takeover), Party Room 'basketball_3v3' create/launch, and
 *   Sports Fest score/leaderboard API + Trophy Hub Game Champions (daily spark cap,
 *   anti-spoof bounds, Matthew 6 Incognito exclusion, zero PII).
 * - Guardrails: index.html -> sw.js 100% precache parity, play.html parity,
 *   exact 31 koinonia_* SQLite tables + coop_chat_audit_logs, exact 3 static ESM
 *   imports in koinonia-obby-core.js, zero preserveDrawingBuffer: true, v189 CSS
 *   guardrail, v194 Play Hub 2x3 equal-card grid intact, and Clean Copy Rule.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const express = require('express');
const sqlite3 = require('sqlite3');
const { WebSocket } = require('ws');

const fsp = fs.promises;
const ROOT = path.resolve(__dirname, '..');

const { initEmberHavenSchema } = require(path.join(ROOT, 'lib', 'ember-haven-schema'));
const { initKoinoniaSchema } = require(path.join(ROOT, 'lib', 'koinonia-schema'));
const { mountKoinoniaRoutes } = require(path.join(ROOT, 'routes', 'koinonia'));
const { mountKoinoniaPublicRoutes } = require(path.join(ROOT, 'routes', 'koinonia-public'));
const {
    createKoinoniaSportsWsServer,
    SPORTS_WS_PATH,
    SPORTS_WS_ALLOWED_SPORTS,
    ALLOWED_BBALL_ACTIONS
} = require(path.join(ROOT, 'lib', 'koinonia-sports-ws'));
const KoinoniaAvatar = require(path.join(ROOT, 'public', 'js', 'koinonia-avatar.js'));

function readSrc(rel) {
    return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function stripEsm(src) {
    return src
        .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
        .replace(/^\s*export\s+default\s+[\s\S]*?;?\s*$/gm, '')
        .replace(/^\s*export\s+\{[^}]*\};?\s*$/gm, '')
        .replace(/\bexport\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/g, '');
}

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
    return new Promise((resolve) => db.close(() => resolve()));
}

function httpJson(baseUrl, method, urlPath, { body = null, headers = {} } = {}) {
    return new Promise((resolve, reject) => {
        const u = new URL(urlPath, baseUrl);
        const payload = body !== null ? JSON.stringify(body) : null;
        const req = http.request({
            method,
            hostname: u.hostname,
            port: u.port,
            path: u.pathname + u.search,
            headers: {
                ...(payload !== null ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
                ...headers
            }
        }, (res) => {
            let raw = '';
            res.setEncoding('utf8');
            res.on('data', (c) => { raw += c; });
            res.on('end', () => {
                let json = null;
                try { json = JSON.parse(raw); } catch (_err) {}
                resolve({ status: res.statusCode, headers: res.headers, text: raw, json });
            });
        });
        req.on('error', reject);
        if (payload !== null) req.write(payload);
        req.end();
    });
}

function createMockThree() {
    const tracker = {
        geoCreated: 0,
        geoDisposed: 0,
        matCreated: 0,
        matDisposed: 0,
        texCreated: 0,
        texDisposed: 0,
        renderersDisposed: 0,
        contextLosses: 0
    };
    class Vector3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        setScalar(s) { this.x = s; this.y = s; this.z = s; return this; }
        multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        clone() { return new Vector3(this.x, this.y, this.z); }
    }
    class Euler {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    }
    class Color {
        constructor(v = 0xffffff) { this.hex = v; this.r = 1; this.g = 1; this.b = 1; }
        setHex(v) { this.hex = v; return this; }
        copy(c) { if (c) this.hex = c.hex; return this; }
        lerp() { return this; }
    }
    class Object3D {
        constructor() {
            this.position = new Vector3();
            this.rotation = new Euler();
            this.scale = new Vector3(1, 1, 1);
            this.children = [];
            this.visible = true;
            this.userData = {};
            this.matrix = {};
            this.shadow = { mapSize: { width: 0, height: 0 }, camera: { updateProjectionMatrix() {} } };
        }
        add(...objs) { for (const o of objs) { if (o) this.children.push(o); } return this; }
        remove(o) { this.children = this.children.filter((c) => c !== o); }
        updateMatrix() {}
        lookAt(x, y, z) { this._lastLookAt = { x, y, z }; }
        traverse(fn) { fn(this); for (const c of this.children) { if (c && c.traverse) c.traverse(fn); } }
    }
    class Scene extends Object3D {}
    class Group extends Object3D {}
    class Geometry {
        constructor() {
            tracker.geoCreated += 1;
            this.disposed = false;
            this.attributes = { position: { count: 4, getY: () => 1 } };
        }
        setAttribute() { return this; }
        rotateX() { return this; }
        rotateY() { return this; }
        rotateZ() { return this; }
        translate() { return this; }
        scale() { return this; }
        computeVertexNormals() { return this; }
        dispose() { if (!this.disposed) { this.disposed = true; tracker.geoDisposed += 1; } }
    }
    class Material {
        constructor(opts = {}) {
            tracker.matCreated += 1;
            Object.assign(this, opts);
            this.color = new Color(opts.color || 0xffffff);
            this.disposed = false;
        }
        dispose() { if (!this.disposed) { this.disposed = true; tracker.matDisposed += 1; } }
    }
    class CanvasTexture {
        constructor() {
            tracker.texCreated += 1;
            this.repeat = { set() {} };
            this.disposed = false;
        }
        dispose() { if (!this.disposed) { this.disposed = true; tracker.texDisposed += 1; } }
    }
    class Mesh extends Object3D { constructor(geo, mat) { super(); this.geometry = geo; this.material = mat; } }
    class InstancedMesh extends Mesh {
        constructor(geo, mat, count) {
            super(geo, mat);
            this.count = count;
            this.instanceMatrix = { needsUpdate: false };
            this.instanceColor = { needsUpdate: false };
        }
        setMatrixAt() {}
        setColorAt() {}
    }
    class PerspectiveCamera extends Object3D {
        constructor(fov, aspect, near, far) { super(); this.fov = fov; this.aspect = aspect; this.near = near; this.far = far; }
        updateProjectionMatrix() { this._projUpdated = true; }
    }
    class WebGLRenderer {
        constructor(opts = {}) {
            this.opts = opts;
            this.domElement = { tagName: 'CANVAS', style: {} };
            this.shadowMap = { enabled: false, type: null };
            this.toneMapping = null;
            this.toneMappingExposure = 1;
            this.outputColorSpace = null;
            this.pixelRatio = 1;
            this.disposed = false;
            this.contextLost = false;
            this.renderCount = 0;
        }
        setPixelRatio(r) { this.pixelRatio = r; }
        setSize(w, h) { this.width = w; this.height = h; }
        render() { this.renderCount += 1; }
        dispose() { if (!this.disposed) { this.disposed = true; tracker.renderersDisposed += 1; } }
        forceContextLoss() { if (!this.contextLost) { this.contextLost = true; tracker.contextLosses += 1; } }
    }
    return {
        tracker,
        THREE: {
            DoubleSide: 2,
            BackSide: 1,
            RepeatWrapping: 1000,
            PCFShadowMap: 1,
            PCFSoftShadowMap: 2,
            ACESFilmicToneMapping: 4,
            SRGBColorSpace: 'srgb',
            Vector3, Euler, Color, Object3D, Scene, Group, Mesh, InstancedMesh, PerspectiveCamera, WebGLRenderer,
            CanvasTexture,
            Points: Mesh,
            PointsMaterial: Material,
            BufferGeometry: Geometry,
            BufferAttribute: class { constructor(a, s) { this.array = a; this.itemSize = s; } },
            FogExp2: class { constructor(c, d) { this.color = new Color(c); this.density = d; } },
            HemisphereLight: Object3D,
            DirectionalLight: Object3D,
            PointLight: Object3D,
            BoxGeometry: Geometry,
            CylinderGeometry: Geometry,
            SphereGeometry: Geometry,
            ConeGeometry: Geometry,
            OctahedronGeometry: Geometry,
            DodecahedronGeometry: Geometry,
            CapsuleGeometry: Geometry,
            TorusGeometry: Geometry,
            RingGeometry: Geometry,
            CircleGeometry: Geometry,
            PlaneGeometry: Geometry,
            MeshStandardMaterial: Material,
            MeshBasicMaterial: Material,
            SpriteMaterial: Material,
            Sprite: Object3D
        }
    };
}

function createMockDom(width = 390, height = 844) {
    const byId = new Map();
    class El {
        constructor(tag = 'DIV') {
            this.tagName = tag.toUpperCase();
            this.id = '';
            this.className = '';
            this.hidden = false;
            this.style = {};
            this.attrs = {};
            this.children = [];
            this.parentNode = null;
            this.clientWidth = width;
            this.clientHeight = height;
            this._innerHTML = '';
            this.textContent = '';
            this.value = '';
            this.listeners = new Map();
            this.classList = {
                add: (...cls) => {
                    const set = new Set(String(this.className || '').split(/\s+/).filter(Boolean));
                    cls.forEach((c) => set.add(c));
                    this.className = Array.from(set).join(' ');
                },
                remove: (...cls) => {
                    const set = new Set(String(this.className || '').split(/\s+/).filter(Boolean));
                    cls.forEach((c) => set.delete(c));
                    this.className = Array.from(set).join(' ');
                },
                toggle: (c, force) => {
                    const has = this.classList.contains(c);
                    const next = force !== undefined ? Boolean(force) : !has;
                    if (next) this.classList.add(c);
                    else this.classList.remove(c);
                    return next;
                },
                contains: (c) => String(this.className || '').split(/\s+/).includes(c)
            };
        }
        setAttribute(k, v) {
            this.attrs[k] = String(v);
            if (k === 'id') { this.id = String(v); byId.set(this.id, this); }
            if (k === 'class') this.className = String(v);
            if (k === 'hidden') this.hidden = true;
        }
        getAttribute(k) { return this.attrs[k] !== undefined ? this.attrs[k] : null; }
        hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); }
        appendChild(c) { c.parentNode = this; this.children.push(c); if (c.id) byId.set(c.id, c); return c; }
        removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parentNode = null; return c; }
        addEventListener(t, fn) { if (!this.listeners.has(t)) this.listeners.set(t, []); this.listeners.get(t).push(fn); }
        removeEventListener(t, fn) { if (this.listeners.has(t)) this.listeners.set(t, this.listeners.get(t).filter((x) => x !== fn)); }
        closest(sel) {
            let cur = this;
            while (cur) {
                if (typeof cur.matches === 'function' && cur.matches(sel)) return cur;
                cur = cur.parentNode;
            }
            return null;
        }
        set innerHTML(html) {
            this._innerHTML = String(html || '');
            this.children = [];
            const stack = [this];
            const re = /<(\/?)([a-zA-Z0-9-]+)([^>]*)>/g;
            let m;
            while ((m = re.exec(this._innerHTML)) !== null) {
                const close = m[1] === '/';
                const tag = m[2].toLowerCase();
                const rest = m[3] || '';
                const selfClose = rest.trim().endsWith('/') || ['input', 'img', 'br', 'hr'].includes(tag);
                if (close) { if (stack.length > 1) stack.pop(); }
                else {
                    const node = new El(tag);
                    const attrRe = /([a-zA-Z0-9_-]+)(?:="([^"]*)")?/g;
                    let am;
                    while ((am = attrRe.exec(rest)) !== null) node.setAttribute(am[1], am[2] !== undefined ? am[2] : '');
                    stack[stack.length - 1].appendChild(node);
                    if (!selfClose) stack.push(node);
                }
            }
        }
        get innerHTML() { return this._innerHTML; }
        matches(sel) {
            const attrEq = sel.match(/^\[([^=\]]+)="([^"]*)"\]$/);
            if (attrEq) return this.getAttribute(attrEq[1]) === attrEq[2];
            const attrHas = sel.match(/^\[([^=\]]+)\]$/);
            if (attrHas) return this.hasAttribute(attrHas[1]);
            return false;
        }
        querySelector(sel) {
            for (const c of this.children) {
                if (c && typeof c.matches === 'function' && c.matches(sel)) return c;
                const d = (c && typeof c.querySelector === 'function') ? c.querySelector(sel) : null;
                if (d) return d;
            }
            return null;
        }
        getBoundingClientRect() { return { left: 0, top: 0, width: 120, height: 120 }; }
    }
    const body = new El('body');
    return {
        doc: {
            body,
            hidden: false,
            createElement: (t) => new El(t),
            getElementById: (id) => byId.get(id) || null,
            addEventListener() {},
            removeEventListener() {}
        }
    };
}

function loadBballVm(width = 390, height = 844) {
    const pbrSrc = stripEsm(readSrc('public/js/koinonia-visual-pbr.js'));
    const rigSrc = stripEsm(readSrc('public/js/koinonia-main-map-rig.js'));
    const bbSrc = stripEsm(readSrc('public/js/koinonia-basketball-3v3.js'));
    const { THREE, tracker } = createMockThree();
    const { doc } = createMockDom(width, height);
    const win = {
        THREE,
        KoinoniaAvatar,
        devicePixelRatio: 2,
        innerWidth: width,
        innerHeight: height,
        location: { protocol: 'https:', host: 'fogmin.site' },
        addEventListener() {},
        removeEventListener() {}
    };
    const sandbox = {
        window: win,
        document: doc,
        DEFAULT_THREE: THREE,
        THREE,
        KoinoniaAvatar,
        buildScenicHorizonBackdrop: () => ({ update() {}, dispose() {} }),
        triggerControlFeedback: () => {},
        updateJoystickVisuals: () => ({ nx: 0, ny: 0 }),
        performance: { now: () => Date.now() },
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: () => {},
        setTimeout, clearTimeout, setInterval, clearInterval,
        fetch: async () => ({ ok: true, json: async () => ({ ok: true }) }),
        navigator: {},
        Math, Date, Number, String, Boolean, Array, Object, Map, Set, WeakMap, Float32Array, JSON, console, encodeURIComponent
    };
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    vm.runInContext(pbrSrc, ctx, { filename: 'koinonia-visual-pbr.js' });
    vm.runInContext(rigSrc, ctx, { filename: 'koinonia-main-map-rig.js' });
    vm.runInContext(`${bbSrc}\nglobalThis.__KB3_API__ = exportedApi;`, ctx, { filename: 'koinonia-basketball-3v3.js' });
    return { API: sandbox.__KB3_API__, THREE, tracker, doc, win };
}

// =========================================================================
// GOAL 1A: PURE FIBA 3x3 HALF-COURT RULE HELPERS
// =========================================================================
test('v249 Goal 1A: Pure FIBA 3x3 rules — 1pt inside / 2pt arc, first to 11, 3:00 clock + Overtime +2, 14s shot clock, Clear-the-Arc & green shot meter', () => {
    const { API } = loadBballVm();

    // 1. Inside arc = 1pt, beyond 6.75m arc = 2pts
    assert.equal(API.isOutsideThreePointArc(0, -1.5), false, 'Paint/mid-range must be inside arc');
    assert.equal(API.isOutsideThreePointArc(0, 3.0), true, 'Top of key beyond 6.75m must be 2pt arc');

    const st = API.createBasketball3v3State({ possessionTeam: 'sun', ballCleared: true });
    assert.equal(st.matchClock, 180);
    assert.equal(st.shotClock, 14);
    assert.equal(st.winTarget, 11);

    const r1 = API.scoreBasketballBasket(st, 'sun', { x: 0, z: -1.5 });
    assert.equal(r1.scored, true);
    assert.equal(r1.points, 1);
    assert.equal(st.scores.sun, 1);
    assert.equal(st.possessionTeam, 'wave', 'Possession flips after made basket');
    assert.equal(st.phase, 'check_ball');

    st.phase = 'live';
    const r2 = API.scoreBasketballBasket(st, 'wave', { x: 0, z: 3.1 });
    assert.equal(r2.scored, true);
    assert.equal(r2.points, 2);
    assert.equal(st.scores.wave, 2);

    // 2. Clear-the-Ball rule: after defensive rebound/steal, shots do NOT count until cleared outside arc
    st.phase = 'live';
    st.ballCleared = false;
    const blocked = API.scoreBasketballBasket(st, 'sun', { x: 0, z: -2.0 });
    assert.equal(blocked.scored, false);
    assert.equal(blocked.reason, 'must_clear_arc');
    assert.equal(API.evaluateClearArc(st, 0, -1.0).cleared, false);
    const cleared = API.evaluateClearArc(st, 0, 3.1);
    assert.equal(cleared.cleared, true);
    assert.equal(cleared.justCleared, true);
    assert.equal(st.ballCleared, true);

    // 3. First to 11 wins immediately
    st.scores.sun = 10;
    st.phase = 'live';
    const winRes = API.scoreBasketballBasket(st, 'sun', { x: 0, z: 3.1 });
    assert.equal(winRes.scored, true);
    assert.equal(st.scores.sun, 12);
    assert.equal(winRes.winnerTeam, 'sun');
    assert.equal(st.phase, 'finished');

    // 4. 14-Second Shot Clock: rim hit resets to 14s; reaching 0 triggers violation & possession flip
    const scState = API.createBasketball3v3State({ possessionTeam: 'sun', ballCleared: true, phase: 'live' });
    API.stepBasketballShotClock(scState, 0.25);
    assert.ok(scState.shotClock < 14);
    API.stepBasketballShotClock(scState, 0.016, { rimHit: true });
    assert.equal(scState.shotClock, 14 - 0.016);

    scState.shotClock = 0.05;
    const viol = API.stepBasketballShotClock(scState, 0.1);
    assert.equal(viol.violation, true);
    assert.equal(scState.possessionTeam, 'wave');
    assert.equal(scState.shotClock, 14);
    assert.equal(scState.lastEvent, 'Shot Clock Violation!');

    // 5. 3:00 Match Clock expiry -> highest score wins; tie triggers Overtime (+2 ahead wins)
    const buzzerWin = API.createBasketball3v3State({ phase: 'live', matchClock: 0.05 });
    buzzerWin.scores.sun = 8;
    buzzerWin.scores.wave = 6;
    const bw = API.stepBasketballShotClock(buzzerWin, 0.1);
    assert.equal(bw.winnerTeam, 'sun');
    assert.equal(buzzerWin.phase, 'finished');

    const otState = API.createBasketball3v3State({ phase: 'live', matchClock: 0.05 });
    otState.scores.sun = 7;
    otState.scores.wave = 7;
    const otStart = API.stepBasketballShotClock(otState, 0.1);
    assert.equal(otStart.overtimeStarted, true);
    assert.equal(otState.overtime, true);
    assert.equal(otStart.winnerTeam, null);

    // +1 in OT does not win yet; +2 ahead wins immediately!
    const ot1 = API.scoreBasketballBasket(otState, 'wave', { x: 0, z: -2.0 });
    assert.equal(ot1.winnerTeam, null);
    assert.equal(otState.scores.wave, 8);
    otState.phase = 'live';
    const ot2 = API.scoreBasketballBasket(otState, 'wave', { x: 0, z: -2.0 });
    assert.equal(ot2.winnerTeam, 'wave');
    assert.equal(otState.phase, 'finished');

    // 6. Green sweet-spot shot meter grading
    const gPerfect = API.gradeShotMeter(0.50, { isContested: false, isUlti: false, distance: 4.5 });
    const gContested = API.gradeShotMeter(0.50, { isContested: true, isUlti: false, distance: 4.5 });
    const gUlti = API.gradeShotMeter(0.50, { isContested: false, isUlti: true, distance: 4.5 });
    const gEarly = API.gradeShotMeter(0.08, { isContested: false, isUlti: false, distance: 4.5 });
    assert.equal(gPerfect.grade, 'perfect');
    assert.equal(gEarly.grade, 'early');
    assert.ok(gUlti.madeProbability >= gPerfect.madeProbability);
    assert.ok(gPerfect.madeProbability > gContested.madeProbability);
    assert.ok(gPerfect.madeProbability > gEarly.madeProbability);
});

// =========================================================================
// GOAL 1B: NODE VM 60-FRAME RUNTIME, PORTRAIT/LANDSCAPE, AVATAR & DISPOSE
// =========================================================================
test('v249 Goal 1B: Node VM 60-frame runtime (Portrait & Landscape), custom avatar carry-over, IGN pill, 3-skill bar, AI fill, exit confirm & 100% dispose()', () => {
    for (const [label, w, h] of [['Portrait 390x844', 390, 844], ['Landscape 1280x720', 1280, 720]]) {
        const { API, THREE, tracker, doc } = loadBballVm(w, h);
        const customAv = { robeColor: 'coral-rose', hairStyle: 'curly', hairColor: 'espresso', skinTone: 'tone-4', accessory: 'lantern' };

        const eng = API.openBasketball3v3({
            THREE,
            avatar: customAv,
            displayName: '<Mika>',
            graphicsMode: 'standard',
            muted: true
        });
        assert.ok(eng, `${label}: engine opened`);
        assert.equal(API.isOpen(), true);

        const overlay = doc.getElementById('koinoniaBasketball3v3Overlay');
        assert.ok(overlay, `${label}: overlay mounted`);

        // Escaped IGN pill + showNameTag: false + custom avatar carry-over
        const ignPill = overlay.querySelector('[data-kb3-ign-pill="1"]');
        assert.ok(ignPill, `${label}: data-kb3-ign-pill present`);
        assert.ok(overlay.innerHTML.includes('&lt;Mika&gt;'), `${label}: IGN strictly HTML-escaped`);
        const localP = eng.state.players[eng.state.localSlot];
        assert.equal(localP.group.userData.showNameTag, false, `${label}: local 3D nameplate hidden`);
        assert.equal(localP.group.userData.appliedAvatarConfig.robeColor, 'coral-rose', `${label}: custom robeColor carried over`);

        // DPR cap (<= 1.5 standard) & zero preserveDrawingBuffer: true
        const ren = eng.getRenderer();
        assert.ok(ren.pixelRatio <= 1.5, `${label}: DPR capped <= 1.5`);
        assert.notEqual(ren.opts && ren.opts.preserveDrawingBuffer, true, `${label}: preserveDrawingBuffer not true`);

        // 3-skill bar + 6 players (3 Sun, 3 Wave, smart AI fill on 5 non-local slots)
        assert.ok(overlay.querySelector('[data-kb3-skill-bar="1"]'), `${label}: 3-skill bar rendered`);
        assert.ok(overlay.querySelector('[data-kb3-skill="s1"]'));
        assert.ok(overlay.querySelector('[data-kb3-skill="s2"]'));
        assert.ok(overlay.querySelector('[data-kb3-skill="ulti"]'));
        assert.equal(eng.state.players.length, 6);
        assert.equal(eng.state.players.filter((p) => p.team === 'sun').length, 3);
        assert.equal(eng.state.players.filter((p) => p.team === 'wave').length, 3);
        assert.equal(eng.state.players.filter((p) => !p.isHuman).length, 5, `${label}: 5 smart AI slots fill solo match`);

        // Step 60 frames (including check-ball -> live transition & skill usage)
        eng.state.input.up = true;
        for (let f = 0; f < 60; f += 1) {
            eng.step(0.016);
        }
        // Trigger Crossover & Pass & Shot meter cleanly
        eng.state.match.phase = 'live';
        eng.state.ball.carrierSlot = eng.state.localSlot;
        assert.equal(eng.triggerSkill('s2').ok, true, `${label}: Crossover fires`);
        assert.ok(eng.state.skills.s2.cooldown > 3.5, `${label}: Crossover enters ~4s CD`);
        assert.equal(eng.triggerSkill('ulti').action, 'aim_shot', `${label}: Ulti opens shot meter`);
        eng.step(0.016);
        assert.equal(eng.releaseShotIfAiming(), true, `${label}: Shot releases cleanly`);

        // Zoom controls
        const z1 = eng.adjustZoom(-0.12);
        assert.ok(z1 < 1.0);
        assert.equal(eng.resetZoom(), 1.0);

        // Zero NaN across all 6 players, ball & camera
        for (const p of eng.state.players) {
            assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z), `${label}: finite player coords`);
        }
        assert.ok(Number.isFinite(eng.state.ball.x) && Number.isFinite(eng.state.ball.y) && Number.isFinite(eng.state.ball.z));
        assert.ok(Number.isFinite(eng.state.camX) && Number.isFinite(eng.state.camY) && Number.isFinite(eng.state.camZ));

        // Active multiplayer exit confirmation modal ("Leave active 3v3 match?")
        API.KoinoniaBasketball3v3.mpState.room = { code: 'BALL77', players: [] };
        API.KoinoniaBasketball3v3.requestClose();
        const exitModal = overlay.querySelector('[data-kb3-exit-modal="1"]');
        assert.equal(exitModal.hidden, false, `${label}: exit confirmation opens during active multiplayer`);
        assert.ok(overlay.innerHTML.includes('Leave active 3v3 match?'));

        // Full GPU dispose() + forceContextLoss()
        API.closeBasketball3v3();
        assert.equal(eng.state.disposed, true);
        assert.equal(tracker.renderersDisposed, 1, `${label}: renderer disposed`);
        assert.equal(tracker.contextLosses, 1, `${label}: forceContextLoss called`);
        assert.equal(tracker.geoDisposed, tracker.geoCreated, `${label}: 100% geometries disposed`);
        assert.equal(tracker.matDisposed, tracker.matCreated, `${label}: 100% materials disposed`);
    }
});

// =========================================================================
// GOAL 2A: REAL WEBSOCKET TEST ON /ws/koinonia/sports FOR 'basketball-3v3'
// =========================================================================
test('v249 Goal 2A: Sports WS supports basketball-3v3 (6P 3v3 split, alphanumeric roomCode, bball_action/bball_state, FREE_TEXT_FORBIDDEN & AI disconnect takeover)', async () => {
    assert.ok(SPORTS_WS_ALLOWED_SPORTS['basketball-3v3']);
    assert.equal(SPORTS_WS_ALLOWED_SPORTS['basketball-3v3'].modes['3v3'].maxPlayers, 6);
    for (const act of ['pass', 'shoot', 'crossover', 'steal', 'block', 'clear_arc', 'basket', 'rebound', 'check_ball']) {
        assert.ok(ALLOWED_BBALL_ACTIONS.has(act), `ALLOWED_BBALL_ACTIONS includes ${act}`);
    }

    const server = http.createServer((_req, res) => { res.statusCode = 404; res.end(); });
    let dbReadsDuringMatch = 0;
    let countReads = false;
    const fakeDb = {
        get(_sql, _params, cb) {
            if (countReads) dbReadsDuringMatch += 1;
            cb(null, null);
        }
    };
    let idx = 0;
    const wsServer = createKoinoniaSportsWsServer({
        httpServer: server,
        db: fakeDb,
        resolveKoinoniaActor: async () => {
            idx += 1;
            return {
                mode: 'guest',
                guest: {
                    actorKey: `guest:bball-${idx}`,
                    displayName: `Baller${idx}`,
                    avatar: { robeColor: 'sunrise-gold', hairStyle: 'short', hairColor: 'espresso', skinTone: 'tone-3', accessory: 'none' }
                }
            };
        },
        loadFeatureFlagsFromDb: async () => ({}),
        loadKoinoniaAccessModeFromDb: async () => 'open',
        canEnterKoinonia: () => true
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const url = `ws://127.0.0.1:${port}${SPORTS_WS_PATH}`;

    const connect = () => new Promise((resolve, reject) => {
        const ws = new WebSocket(url);
        const q = [];
        const w = [];
        ws.on('message', (raw) => {
            const parsed = JSON.parse(raw.toString('utf8'));
            if (w.length > 0) w.shift()(parsed);
            else q.push(parsed);
        });
        ws.on('open', () => resolve({
            ws,
            next: (pred, timeoutMs = 2500) => new Promise((res, rej) => {
                for (let i = 0; i < q.length; i += 1) {
                    if (!pred || pred(q[i])) return res(q.splice(i, 1)[0]);
                }
                const timer = setTimeout(() => rej(new Error('WS timeout')), timeoutMs);
                const pump = (m) => {
                    if (!pred || pred(m)) { clearTimeout(timer); res(m); }
                    else { q.push(m); w.push(pump); }
                };
                w.push(pump);
            }),
            hasType: (t) => q.some((m) => m.type === t)
        }));
        ws.on('error', reject);
    });

    const clients = [];
    try {
        // Connect 7 players: first 6 split 3 Sun / 3 Wave with alphanumeric Party roomCode 'B3V3COURT9'; 7th gets ROOM_FULL
        for (let i = 0; i < 7; i += 1) {
            const c = await connect();
            await c.next((m) => m.type === 'welcome');
            clients.push(c);
        }

        clients[0].ws.send(JSON.stringify({ type: 'create_room', sportSlug: 'basketball-3v3', mode: '3v3', roomCode: 'B3V3COURT9' }));
        const j0 = await clients[0].next((m) => m.type === 'room_joined');
        assert.equal(j0.code, 'B3V3COURT9');
        assert.equal(j0.selfTeam, 'sun');

        for (let i = 1; i < 6; i += 1) {
            clients[i].ws.send(JSON.stringify({ type: 'join_room', code: 'B3V3COURT9' }));
            const ji = await clients[i].next((m) => m.type === 'room_joined');
            assert.equal(ji.selfTeam, i % 2 === 0 ? 'sun' : 'wave');
        }

        clients[6].ws.send(JSON.stringify({ type: 'join_room', code: 'B3V3COURT9' }));
        const fullErr = await clients[6].next((m) => m.type === 'error');
        assert.equal(fullErr.code, 'ROOM_FULL');

        // Start match & test zero-DB bball_action + host-authoritative bball_state
        clients[0].ws.send(JSON.stringify({ type: 'start_match' }));
        await clients[1].next((m) => m.type === 'match_started');

        countReads = true;
        clients[0].ws.send(JSON.stringify({ type: 'bball_action', action: 'basket', team: 'sun', points: 2, x: 0, z: 3.1 }));
        const actMsg = await clients[1].next((m) => m.type === 'bball_action');
        assert.equal(actMsg.action, 'basket');
        assert.equal(actMsg.points, 2);
        assert.equal(actMsg.scores.sun, 2);

        clients[0].ws.send(JSON.stringify({
            type: 'bball_state',
            ball: { x: 1.2, y: 1.5, z: -2.0, vx: 0.4, vy: 0, vz: -1.1 },
            carrierSlot: 2,
            possessionTeam: 'sun',
            ballCleared: true,
            shotClock: 11.4,
            matchClock: 162.5,
            overtime: false,
            phase: 'live',
            scores: { sun: 2, wave: 0 },
            aiSlots: [{ slot: 4, x: 4.1, z: 1.8 }]
        }));
        const stMsg = await clients[1].next((m) => m.type === 'bball_state');
        assert.equal(stMsg.ball.x, 1.2);
        assert.equal(stMsg.shotClock, 11.4);
        assert.equal(stMsg.ballCleared, true);
        assert.equal(clients[0].hasType('bball_state'), false, 'Host does not receive its own bball_state echo');
        assert.equal(dbReadsDuringMatch, 0, 'Zero SQLite reads during basketball match frames');

        // FREE_TEXT_FORBIDDEN on preset_cheer
        clients[1].ws.send(JSON.stringify({ type: 'preset_cheer', cheer: 'custom trash talk' }));
        const ftErr = await clients[1].next((m) => m.type === 'error');
        assert.equal(ftErr.code, 'FREE_TEXT_FORBIDDEN');

        // Disconnect anti-softlock: closing host migrates host & emits aiTakeoverSlot
        clients[0].ws.close();
        const leaveState = await clients[1].next((m) => m.type === 'room_state' && m.leftActorKey === 'guest:bball-1');
        assert.equal(leaveState.aiTakeoverSlot, 0);
        assert.notEqual(leaveState.room.hostActorKey, 'guest:bball-1');
    } finally {
        for (const c of clients) {
            try { c.ws.close(); } catch (_err) {}
        }
        await wsServer.close();
        await new Promise((resolve) => server.close(resolve));
    }
});

// =========================================================================
// GOAL 2B: PARTY ROOM, SCORE API, DAILY SPARK CAP, LEADERBOARD & TROPHY HUB
// =========================================================================
test('v249 Goal 2B: Party Room basketball_3v3, Sports Fest score/leaderboard API, daily spark cap, Incognito exclusion, Trophy Hub & zero PII', async () => {
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v249-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const db = new sqlite3.Database(dbPath);
    await runSql(db, 'PRAGMA foreign_keys = ON');
    await runSql(db, `CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, age INTEGER, birthday TEXT, email TEXT, mobile TEXT, qr_code TEXT, affiliation_type TEXT, created_at TEXT)`);
    await runSql(db, `CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL, permissions TEXT DEFAULT '[]', youth_id INTEGER, created_at TEXT)`);
    await runSql(db, `CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, event_date TEXT, time_start TEXT, venue TEXT)`);
    await runSql(db, `CREATE TABLE attendance (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER, event_id INTEGER, is_walkin INTEGER DEFAULT 0, checked_in_at TEXT, UNIQUE(youth_id, event_id))`);
    await runSql(db, `CREATE TABLE event_roles (id INTEGER PRIMARY KEY AUTOINCREMENT, event_id INTEGER, youth_id INTEGER, role_name TEXT)`);
    await runSql(db, `CREATE TABLE ministries (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)`);
    await runSql(db, `CREATE TABLE ministry_members (id INTEGER PRIMARY KEY AUTOINCREMENT, ministry_id INTEGER, youth_id INTEGER)`);

    await initEmberHavenSchema(db);
    await initKoinoniaSchema(db);

    const yVis = await runSql(db, `INSERT INTO youth (name, age, email, mobile, qr_code) VALUES ('Sofia Reyes', 21, 'sofia@v249.test', '09171112222', 'QR-V1')`);
    const yIncog = await runSql(db, `INSERT INTO youth (name, age, email, mobile, qr_code) VALUES ('Daniel Santos', 22, 'daniel@v249.test', '09173334444', 'QR-V2')`);

    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, incognito_mode, updated_at) VALUES (?, 'Sof', 0, '2026-12-31')`, [yVis.lastID]);
    await runSql(db, `INSERT INTO koinonia_preferences (youth_id, koinonia_alias, incognito_mode, updated_at) VALUES (?, 'Dan', 1, '2026-12-31')`, [yIncog.lastID]);
    await runSql(db, `INSERT INTO ember_haven_profiles (youth_id, ember_sparks, lantern_level, updated_at) VALUES (?, 10, 1, '2026-12-31')`, [yVis.lastID]);
    await runSql(db, `INSERT INTO ember_haven_profiles (youth_id, ember_sparks, lantern_level, updated_at) VALUES (?, 10, 1, '2026-12-31')`, [yIncog.lastID]);

    const memberByToken = new Map([
        ['tok-vis', { userId: 201, youthId: yVis.lastID, username: 'sofia', role: 'member', permissions: [], member: { id: yVis.lastID, name: 'Sofia Reyes' } }],
        ['tok-incog', { userId: 202, youthId: yIncog.lastID, username: 'daniel', role: 'member', permissions: [], member: { id: yIncog.lastID, name: 'Daniel Santos' } }]
    ]);

    const app = express();
    app.use(express.json());
    const loadOptionalAuthorizationContext = async (req) => {
        const rawCookie = String((req && req.headers && req.headers.cookie) || '');
        const m = rawCookie.match(/fog_member_sid=([^;]+)/);
        return m ? (memberByToken.get(m[1]) || null) : null;
    };
    const requireAuth = async (req, res, next) => {
        const auth = await loadOptionalAuthorizationContext(req);
        if (!auth) return res.status(401).json({ ok: false, error: 'Auth required' });
        req.auth = auth;
        return next();
    };
    const kHandle = mountKoinoniaRoutes(app, { db, requireAuth, getManilaTime: () => '2026-12-31 18:00:00' });
    mountKoinoniaPublicRoutes(app, { db, requireAuth, loadOptionalAuthorizationContext, getLiveMemberPresenceEntries: kHandle.getLiveMemberPresenceEntries });

    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    try {
        // 1. Party Room create for basketball_3v3 (maxPlayers: 6)
        const pCreate = await httpJson(baseUrl, 'POST', '/api/koinonia/party/create', {
            headers: { Cookie: 'fog_member_sid=tok-vis', 'X-Idempotency-Key': 'v249-party-1' },
            body: { gameMode: 'basketball_3v3' }
        });
        assert.equal(pCreate.status, 200);
        assert.equal(pCreate.json.ok, true);
        assert.equal(pCreate.json.party.gameMode, 'basketball_3v3');
        assert.equal(pCreate.json.party.maxPlayers, 6);

        // 2. Anti-spoof score bounds rejected (> 300 or negative)
        const spoofRes = await httpJson(baseUrl, 'POST', '/api/koinonia/public/sports/score', {
            headers: { Cookie: 'fog_member_sid=tok-vis' },
            body: { sportSlug: 'basketball-3v3', score: 999 }
        });
        assert.equal(spoofRes.status, 400);
        assert.equal(spoofRes.json.code, 'IMPLAUSIBLE_SCORE');

        // 3. Valid basketball-3v3 submissions + Daily Spark Cap (5 rewarded matches/day, 6th awards 0 sparks)
        for (let i = 1; i <= 6; i += 1) {
            const sub = await httpJson(baseUrl, 'POST', '/api/koinonia/public/sports/score', {
                headers: { Cookie: 'fog_member_sid=tok-vis' },
                body: { sportSlug: 'basketball-3v3', score: 150 + i * 10 }
            });
            assert.equal(sub.status, 200);
            assert.equal(sub.json.ok, true);
            assert.equal(sub.json.sportSlug, 'basketball-3v3');
            if (i <= 5) {
                assert.equal(sub.json.rewards.sparksAwarded, 5, `Match ${i} awards +5 sparks`);
            } else {
                assert.equal(sub.json.rewards.sparksAwarded, 0, '6th match hits daily spark cap');
            }
        }

        // Incognito member posts higher score (280) -> saved personally, EXCLUDED from public leaderboard & Trophy Hub!
        const incogSub = await httpJson(baseUrl, 'POST', '/api/koinonia/public/sports/score', {
            headers: { Cookie: 'fog_member_sid=tok-incog' },
            body: { sportSlug: 'basketball-3v3', score: 280 }
        });
        assert.equal(incogSub.status, 200);

        const lb = await httpJson(baseUrl, 'GET', '/api/koinonia/public/sports/leaderboard?sport=basketball-3v3');
        assert.equal(lb.status, 200);
        assert.equal(lb.json.ok, true);
        assert.equal(lb.json.sportSlug, 'basketball-3v3');
        assert.equal(lb.json.entries.length, 1, 'Incognito player excluded from basketball-3v3 leaderboard');
        assert.equal(lb.json.entries[0].displayName, 'Sof');
        assert.equal(lb.json.entries[0].bestScore, 210);
        assert.equal(lb.text.includes('sofia@v249.test'), false, 'Zero email PII');
        assert.equal(lb.text.includes('09171112222'), false, 'Zero phone PII');
        assert.equal(lb.text.includes('Daniel'), false, 'Incognito name never leaked');

        // 4. Trophy Hub Game Champions -> Sports includes Sof's basketball-3v3 score and excludes Incognito Dan
        const trophy = await httpJson(baseUrl, 'GET', '/api/koinonia/rankings/hub', {
            headers: { Cookie: 'fog_member_sid=tok-vis' }
        });
        assert.equal(trophy.status, 200);
        assert.equal(trophy.json.ok, true);
        const sportsChamps = trophy.json.categories.games.sports;
        assert.ok(sportsChamps.some((e) => (e.ign === 'Sof' || e.displayName === 'Sof') && e.metricValue >= 210), 'Trophy Hub Sports Champions includes basketball-3v3 score');
        assert.equal(sportsChamps.some((e) => e.ign === 'Dan' || e.displayName === 'Dan'), false, 'Trophy Hub excludes Incognito player');
    } finally {
        await new Promise((resolve) => server.close(resolve));
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

// =========================================================================
// GUARDRAILS: PRECACHE PARITY, EXACT 31 TABLES, 3 ESM IMPORTS, CSS & CLEAN COPY
// =========================================================================
test('v249 Guardrails: 100% precache parity, exact 31 koinonia_* tables + coop_chat_audit_logs, 3 obby ESM imports, zero preserveDrawingBuffer, v189 CSS & v194 2x3 Play Hub grid', async () => {
    const indexHtml = readSrc('public/index.html');
    const playHtml = readSrc('public/play.html');
    const swSrc = readSrc('public/sw.js');
    const obbySrc = readSrc('public/js/koinonia-obby-core.js');
    const bballSrc = readSrc('public/js/koinonia-basketball-3v3.js');
    const ehSrc = readSrc('public/js/ember-haven-3d.js');
    const cssSrc = readSrc('public/css/ember-haven-3d.css');
    const wsSrc = readSrc('lib/koinonia-sports-ws.js');

    // 1. Precache parity: koinonia-basketball-3v3.js?v=249 in index.html, play.html & sw.js
    assert.ok(indexHtml.includes('/js/koinonia-basketball-3v3.js?v=249'), 'index.html includes koinonia-basketball-3v3.js?v=249');
    assert.ok(playHtml.includes('/js/koinonia-basketball-3v3.js?v=249'), 'play.html includes koinonia-basketball-3v3.js?v=249');
    assert.ok(swSrc.includes("'/js/koinonia-basketball-3v3.js?v=249'"), 'sw.js precaches /js/koinonia-basketball-3v3.js?v=249');

    // 2. Exact 31 koinonia_* tables + coop_chat_audit_logs
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v249-schema-'));
    const db = new sqlite3.Database(path.join(tmpDir, 'schema.sqlite'));
    await runSql(db, `CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)`);
    await runSql(db, `CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT)`);
    await initEmberHavenSchema(db);
    await initKoinoniaSchema(db);
    const tables = await allSql(db, `SELECT name FROM sqlite_master WHERE type = 'table'`);
    const kTables = tables.map((r) => r.name).filter((n) => n.startsWith('koinonia_'));
    assert.equal(kTables.length, 31, `Expected exact 31 koinonia_* tables, got ${kTables.length}`);
    assert.ok(tables.some((r) => r.name === 'coop_chat_audit_logs'), 'coop_chat_audit_logs preserved');
    await closeDb(db);
    await fsp.rm(tmpDir, { recursive: true, force: true });

    // 3. Exact 3 top-level static ESM imports in koinonia-obby-core.js
    const obbyImports = obbySrc.match(/^\s*import\s+.+?from\s+['"][^'"]+['"];?/gm) || [];
    assert.equal(obbyImports.length, 3, `Expected exact 3 static ESM imports in obby-core, got ${obbyImports.length}`);

    // 4. Zero preserveDrawingBuffer: true & WS backpressure guard
    const codeOnly = bballSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.equal(/preserveDrawingBuffer\s*:\s*true/.test(codeOnly), false, 'Zero preserveDrawingBuffer: true in koinonia-basketball-3v3.js');
    assert.match(wsSrc, /WS_BACKPRESSURE_LIMIT_BYTES\s*=\s*65536/);
    assert.match(bballSrc, /Math\.min\(1,\s*dt \* 14\)/);
    assert.match(bballSrc, /isEco \? 1\.15 : 1\.5/);

    // 5. v189 CSS guardrail (no margin-left: auto after landscape media query or on .eh-dock*)
    const landIdx = cssSrc.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0);
    assert.equal(cssSrc.slice(landIdx).includes('margin-left: auto'), false, 'v189 CSS guardrail preserved');

    // 6. v194 Play Hub 2x3 equal-card grid intact & Clean Copy Rule on Coastal 3v3 Basketball card
    assert.ok(ehSrc.includes("slug: 'basketball-3v3'"), 'Play Sports Hub includes Coastal 3v3 Basketball');
    assert.ok(ehSrc.includes('data-eh-launch-basketball-3v3="1"'), 'Play Solo (3v3) launch wired');
    assert.ok(ehSrc.includes('data-eh-party-basketball-3v3="1"'), 'Play with Friends Party launch wired');
    assert.equal(/Coastal 3v3[^']*3D/i.test(ehSrc), false, 'Clean Copy Rule: no unnecessary 3D label on Coastal 3v3 Basketball');
    assert.equal(/>\s*[^<]*\b3D\b[^<]*</.test(bballSrc), false, 'Clean Copy Rule: no unnecessary 3D label in koinonia-basketball-3v3.js UI copy');
});
