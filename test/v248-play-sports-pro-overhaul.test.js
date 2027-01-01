'use strict';

/**
 * FOG Portal v248 — Play Sports Pro Overhaul
 * test/v248-play-sports-pro-overhaul.test.js
 *
 * Verifies:
 * - Goal 1: 3-Skill Competitive Bar (Skill 1 / Skill 2 / Ulti SS) UI, cooldowns,
 *   2.5s charge acceleration, 0.35s telegraph & WS shot_arc skillSlot/spin/speedScale forwarding
 * - Goal 2: Authentic Short-Form Rules for Beach Tennis (0/15/30/40/DEUCE/AD/Game + tiebreak + double fault),
 *   Coastal Pickleball (Double-Bounce + Kitchen + win-by-2 cap 9), Beach Volley (3-touch Receive->Set->Spike + 4-Hit Fault + rally to 11)
 * - Goal 3: Harder Futsal Penalty Kick (5-kick shootout + Sudden Death, overcharge miss/crossbar risk,
 *   Finesse Curve lateralCurve, adaptive keeper AI, unobstructed scoreboard IGN)
 * - Goal 4: Longer 3-leg 270m Sprint Relay (stamina/cadence, boost strips, hurdles/gusts,
 *   timed Baton Handoff Perfect/Good/Late grading, 3 rival lanes, splits & photo-finish)
 * - Goal 5 & Guardrails: v238 crisp renderer/shadows/surface maps in sports-fest & sports.js,
 *   60-frame Node VM stability + full .dispose(), zero preserveDrawingBuffer: true,
 *   exact 31 koinonia_* tables, exact 3 static ESM imports in obby-core, v189 CSS guardrail intact
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const sqlite3 = require('sqlite3');
const { WebSocket } = require('ws');

const ROOT = path.resolve(__dirname, '..');
const { initEmberHavenSchema } = require(path.join(ROOT, 'lib', 'ember-haven-schema'));
const { initKoinoniaSchema } = require(path.join(ROOT, 'lib', 'koinonia-schema'));
const { createKoinoniaSportsWsServer, SPORTS_WS_PATH, ALLOWED_SKILL_SLOTS } = require(path.join(ROOT, 'lib', 'koinonia-sports-ws'));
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
        lookAt() {}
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
        setAttribute() {}
        rotateZ() {}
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
        updateProjectionMatrix() {}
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
        }
        setPixelRatio(r) { this.pixelRatio = r; }
        setSize(w, h) { this.width = w; this.height = h; }
        render() {}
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
            TorusGeometry: Geometry,
            RingGeometry: Geometry,
            CircleGeometry: Geometry,
            PlaneGeometry: Geometry,
            MeshStandardMaterial: Material,
            MeshBasicMaterial: Material
        }
    };
}

function createMockDom() {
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
            this.clientWidth = 390;
            this.clientHeight = 844;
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

function loadSportsVm() {
    const pbrSrc = stripEsm(readSrc('public/js/koinonia-visual-pbr.js'));
    const sfSrc = stripEsm(readSrc('public/js/koinonia-sports-fest.js'));
    const spSrc = stripEsm(readSrc('public/js/koinonia-sports.js'));
    const { THREE, tracker } = createMockThree();
    const { doc } = createMockDom();
    const win = {
        THREE,
        KoinoniaAvatar,
        devicePixelRatio: 2,
        innerWidth: 390,
        innerHeight: 844,
        location: { protocol: 'https:', host: 'fogmin.site', assign() {} },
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
        fetch: async () => ({ ok: true, json: async () => ({ ok: true, entries: [] }) }),
        navigator: {},
        Math, Date, Number, String, Boolean, Array, Object, Map, Set, WeakMap, Float32Array, JSON, console, encodeURIComponent
    };
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    vm.runInContext(pbrSrc, ctx, { filename: 'koinonia-visual-pbr.js' });
    vm.runInContext(`${sfSrc}\nglobalThis.__KSF__ = KoinoniaSportsFest;\nglobalThis.__KSF_API__ = exportedApi;`, ctx, { filename: 'koinonia-sports-fest.js' });
    vm.runInContext(`${spSrc}\nglobalThis.__KS__ = KoinoniaSportsEngine;`, ctx, { filename: 'koinonia-sports.js' });
    return { KSF: sandbox.__KSF__, KSF_API: sandbox.__KSF_API__, KS: sandbox.__KS__, THREE, tracker, doc };
}

function allSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
    });
}

function closeDb(db) {
    return new Promise((resolve) => db.close(() => resolve()));
}

// =========================================================================
// GOAL 1: 3-SKILL COMPETITIVE BAR + WEBSOCKET shot_arc SKILL FORWARDING
// =========================================================================
test('v248 Goal 1A: 3-Skill Bar (S1 / S2 / Ulti SS) UI, cooldowns, 2.5s rally charge acceleration & 0.35s telegraph across Tennis, Pickleball & Volley', () => {
    const { KSF, KSF_API, THREE, doc } = loadSportsVm();
    assert.ok(KSF_API.SPORTS_SKILL_LOADOUTS['beach-tennis']);
    assert.ok(KSF_API.SPORTS_SKILL_LOADOUTS.pickleball);
    assert.ok(KSF_API.SPORTS_SKILL_LOADOUTS['volley-rally']);

    for (const slug of ['beach-tennis', 'pickleball', 'volley-rally']) {
        KSF.open({ THREE, sportSlug: slug, displayName: 'Nico', muted: true, skipLobby: true });
        const overlay = doc.getElementById('koinoniaSportsFestOverlay');
        assert.ok(overlay.querySelector('[data-ksf-skill-bar="1"]'), `${slug}: must render 3-skill bar`);
        assert.ok(overlay.querySelector('[data-ksf-skill="s1"]'), `${slug}: must render Skill 1`);
        assert.ok(overlay.querySelector('[data-ksf-skill="s2"]'), `${slug}: must render Skill 2`);
        const ultiBtn = overlay.querySelector('[data-ksf-skill="ulti"]');
        assert.ok(ultiBtn && ultiBtn.className.includes('is-ready'), `${slug}: Ulti must glow READY initially`);

        const eng = KSF.engine;
        // Position player & ball in valid hit window
        if (slug === 'beach-tennis') {
            eng.state.bt.direction = 'to_player';
            eng.state.bt.playerX = 0; eng.state.bt.playerZ = 4.9;
            eng.state.bt.targetX = 0; eng.state.bt.targetZ = 4.9;
            eng.state.bt.flightT = 0.72;
        } else if (slug === 'pickleball') {
            eng.state.pb.serveBounceDone = true;
            eng.state.pb.returnBounceDone = true;
            eng.state.pb.direction = 'to_player';
            eng.state.pb.playerX = 0; eng.state.pb.playerZ = 4.1;
            eng.state.pb.targetX = 0; eng.state.pb.targetZ = 4.1;
            eng.state.pb.flightT = 0.85;
        } else {
            eng.state.vr.direction = 'to_player';
            eng.state.vr.playerX = 0; eng.state.vr.playerZ = 4.2;
            eng.state.vr.targetX = 0; eng.state.vr.targetZ = 4.2;
            eng.state.vr.flightT = 0.85;
        }

        // Fire Ulti -> 13s cooldown + 0.35s telegraph glow!
        const resUlti = eng.queueSkill('ulti');
        assert.equal(resUlti.ok, true);
        eng.step(0.016);
        assert.ok(eng.state.skills.ulti.cooldown >= 12.8, `${slug}: Ulti cooldown must engage (~13s)`);
        assert.ok(eng.state.skills.ulti.telegraphTimer > 0.25, `${slug}: Ulti must activate 0.35s telegraph glow`);

        // Attempting Ulti while cooling down must return ok: false
        const blockedUlti = eng.queueSkill('ulti');
        assert.equal(blockedUlti.ok, false, `${slug}: Ulti cannot fire while cooling down`);

        // Clean rally hit accelerates Ulti charge by 2.5s!
        const cdBefore = eng.state.skills.ulti.cooldown;
        eng.accelerateUltiCharge(2.5);
        assert.ok(Math.abs((cdBefore - eng.state.skills.ulti.cooldown) - 2.5) < 0.05, `${slug}: clean rally hit must reduce Ulti cooldown by 2.5s`);

        // Fire Skill 2 -> ~4.5s cooldown!
        if (slug === 'beach-tennis') {
            eng.state.bt.direction = 'to_player';
            eng.state.bt.playerX = 0; eng.state.bt.playerZ = 4.9;
            eng.state.bt.targetX = 0; eng.state.bt.targetZ = 4.9;
            eng.state.bt.flightT = 0.72;
        } else if (slug === 'pickleball') {
            eng.state.pb.direction = 'to_player';
            eng.state.pb.playerX = 0; eng.state.pb.playerZ = 4.1;
            eng.state.pb.targetX = 0; eng.state.pb.targetZ = 4.1;
            eng.state.pb.flightT = 0.85;
        } else {
            eng.state.vr.direction = 'to_player';
            eng.state.vr.playerX = 0; eng.state.vr.playerZ = 4.2;
            eng.state.vr.targetX = 0; eng.state.vr.targetZ = 4.2;
            eng.state.vr.flightT = 0.85;
        }
        const resS2 = eng.queueSkill('s2');
        assert.equal(resS2.ok, true);
        eng.step(0.016);
        assert.ok(eng.state.skills.s2.cooldown >= 4.2, `${slug}: Skill 2 cooldown must engage (~4.5s)`);

        KSF.close();
        assert.equal(eng.state.disposed, true);
    }
});

test('v248 Goal 1B: WebSocket shot_arc validates & forwards skillSlot, clamped spin & speedScale while keeping v221/v224 backward compatibility', async () => {
    assert.ok(ALLOWED_SKILL_SLOTS.has('s1') && ALLOWED_SKILL_SLOTS.has('s2') && ALLOWED_SKILL_SLOTS.has('ulti'));

    const server = http.createServer((_req, res) => { res.statusCode = 404; res.end(); });
    let idx = 0;
    const wsServer = createKoinoniaSportsWsServer({
        httpServer: server,
        db: null,
        resolveKoinoniaActor: async () => {
            idx += 1;
            return {
                mode: 'guest',
                guest: {
                    actorKey: `guest:v248-${idx}`,
                    displayName: `Pro${idx}`,
                    avatar: { robeColor: 'sunrise-gold', hairStyle: 'short', hairColor: 'espresso', skinTone: 'tone-3', accessory: 'none' }
                }
            };
        },
        loadFeatureFlagsFromDb: async () => ({}),
        loadKoinoniaAccessModeFromDb: async () => 'open',
        canAccessFeature: () => true,
        canEnterKoinonia: () => true
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const url = `ws://127.0.0.1:${server.address().port}${SPORTS_WS_PATH}`;

    const connectClient = () => new Promise((resolve, reject) => {
        const ws = new WebSocket(url);
        const queue = [];
        const waiters = [];
        ws.on('message', (raw) => {
            const parsed = JSON.parse(raw.toString('utf8'));
            for (let i = 0; i < waiters.length; i += 1) {
                if (waiters[i].pred(parsed)) {
                    const w = waiters.splice(i, 1)[0];
                    clearTimeout(w.timer);
                    return w.resolve(parsed);
                }
            }
            queue.push(parsed);
        });
        ws.nextMsg = (pred = () => true, timeoutMs = 2500) => {
            const pos = queue.findIndex(pred);
            if (pos >= 0) return Promise.resolve(queue.splice(pos, 1)[0]);
            return new Promise((res, rej) => {
                const timer = setTimeout(() => rej(new Error('WS timeout')), timeoutMs);
                waiters.push({ pred, resolve: res, timer });
            });
        };
        ws.once('open', () => resolve(ws));
        ws.once('error', reject);
    });

    let c1; let c2;
    try {
        c1 = await connectClient();
        c2 = await connectClient();
        await c1.nextMsg((m) => m.type === 'welcome');
        await c2.nextMsg((m) => m.type === 'welcome');

        c1.send(JSON.stringify({ type: 'create_room', sportSlug: 'beach-tennis', mode: '1v1' }));
        const joined = await c1.nextMsg((m) => m.type === 'room_joined');
        c2.send(JSON.stringify({ type: 'join_room', code: joined.code }));
        await c2.nextMsg((m) => m.type === 'room_joined');

        // 1. Valid Ulti shot_arc with out-of-bounds spin & speedScale -> clamped safely!
        c1.send(JSON.stringify({
            type: 'shot_arc',
            shotId: 'ulti-01',
            fromX: 1.0, fromZ: 5.0,
            targetX: -3.2, targetZ: -5.8,
            arcHeight: 3.4, durationMs: 860,
            power: 1.3, hitQuality: 'spin_ace',
            skillSlot: 'ulti',
            spin: 99.9,
            speedScale: 5.0
        }));
        const ultiArc = await c2.nextMsg((m) => m.type === 'shot_arc' && m.shotId === 'ulti-01');
        assert.equal(ultiArc.skillSlot, 'ulti');
        assert.equal(ultiArc.spin, 2.5, 'spin must clamp to max 2.5');
        assert.equal(ultiArc.speedScale, 1.6, 'speedScale must clamp to max 1.6');
        assert.equal(ultiArc.hitQuality, 'spin_ace');

        // 2. Legacy v221/v224 shot_arc without skillSlot/spin/speedScale & spoofed skillSlot -> defaults safely
        await new Promise((r) => setTimeout(r, 180));
        c1.send(JSON.stringify({
            type: 'shot_arc',
            shotId: 'legacy-02',
            fromX: 0, fromZ: 4.5,
            targetX: 1.5, targetZ: -4.5,
            arcHeight: 3.0, durationMs: 1000,
            power: 0.9, hitQuality: 'drive',
            skillSlot: 'hacked_slot',
            speedScale: 0.1
        }));
        const legacyArc = await c2.nextMsg((m) => m.type === 'shot_arc' && m.shotId === 'legacy-02');
        assert.equal(legacyArc.skillSlot, 's1', 'Unknown skillSlot must fall back to s1');
        assert.equal(legacyArc.spin, 0);
        assert.equal(legacyArc.speedScale, 0.6, 'speedScale must clamp to min 0.6');
    } finally {
        if (c1) c1.close();
        if (c2) c2.close();
        await wsServer.close();
        await new Promise((resolve) => server.close(resolve));
    }
});

// =========================================================================
// GOAL 2: AUTHENTIC SHORT-FORM RULES FOR TENNIS, PICKLEBALL & VOLLEYBALL
// =========================================================================
test('v248 Goal 2: Authentic rule engines — Beach Tennis (0/15/30/40/DEUCE/AD/Game/TB/Double Fault), Pickleball (Double-Bounce + Kitchen + win-by-2), Beach Volley (3-touch + 4-Hit Fault + rally 11)', () => {
    const { KSF, KSF_API, THREE } = loadSportsVm();

    // 2A. Beach Tennis Authentic Short-Set Scoring
    const btRules = KSF_API.createBeachTennisRuleState();
    assert.equal(KSF_API.formatBeachTennisScoreboard(btRules), '0-0 · 0-0');
    assert.equal(btRules.serviceCourt, 'deuce');

    KSF_API.awardBeachTennisPoint(btRules, 'player');
    assert.equal(KSF_API.formatBeachTennisScoreboard(btRules), '0-0 · 15-0');
    assert.equal(btRules.serviceCourt, 'ad', 'Service court must alternate to Ad on odd points');

    KSF_API.awardBeachTennisPoint(btRules, 'player');
    KSF_API.awardBeachTennisPoint(btRules, 'player');
    assert.equal(KSF_API.formatBeachTennisScoreboard(btRules), '0-0 · 40-0');

    // Bring to DEUCE -> AD -> GAME
    KSF_API.awardBeachTennisPoint(btRules, 'opponent');
    KSF_API.awardBeachTennisPoint(btRules, 'opponent');
    KSF_API.awardBeachTennisPoint(btRules, 'opponent');
    assert.equal(KSF_API.formatBeachTennisScoreboard(btRules), '0-0 · DEUCE');

    KSF_API.awardBeachTennisPoint(btRules, 'player');
    assert.equal(KSF_API.formatBeachTennisScoreboard(btRules), '0-0 · AD-40');

    const g1 = KSF_API.awardBeachTennisPoint(btRules, 'player');
    assert.equal(g1.gameWonBy, 'player');
    assert.equal(btRules.gamesPlayer, 1);

    // 1st & 2nd serve fault -> DOUBLE FAULT awards point to receiver!
    const f1 = KSF_API.recordBeachTennisServeFault(btRules);
    assert.equal(f1.doubleFault, false);
    assert.equal(f1.callout, 'FAULT — 2nd Serve');
    const f2 = KSF_API.recordBeachTennisServeFault(btRules);
    assert.equal(f2.doubleFault, true);
    assert.equal(f2.callout, 'DOUBLE FAULT!');
    assert.equal(btRules.doubleFaults, 1);

    // Tie at 1-1 Games triggers 5-point Tiebreak!
    const btTb = KSF_API.createBeachTennisRuleState();
    for (let i = 0; i < 4; i += 1) KSF_API.awardBeachTennisPoint(btTb, 'player');
    for (let i = 0; i < 4; i += 1) KSF_API.awardBeachTennisPoint(btTb, 'opponent');
    assert.equal(btTb.tiebreak, true, '1-1 Games must trigger 5-point Tiebreak');
    for (let i = 0; i < 5; i += 1) KSF_API.awardBeachTennisPoint(btTb, 'player');
    assert.equal(btTb.matchWinner, 'player', 'Winning 5-0 Tiebreak wins short-set match');

    // 2B. Coastal Pickleball Double-Bounce Rule & Win-by-2 (cap 9)
    assert.equal(KSF_API.isPickleballMatchWon(7, 6), null, '7-6 must continue (win by 2)');
    assert.equal(KSF_API.isPickleballMatchWon(8, 6), 'player', '8-6 wins by 2');
    assert.equal(KSF_API.isPickleballMatchWon(9, 8), 'player', 'Cap 9 decides match');

    KSF.open({ THREE, sportSlug: 'pickleball', muted: true, skipLobby: true });
    const pbEng = KSF.engine;
    // Standing OUTSIDE Kitchen (z = 4.2) and attempting early volley BEFORE bounce on serve -> Double-Bounce Fault!
    pbEng.state.pb.serveBounceDone = false;
    pbEng.state.pb.returnBounceDone = false;
    pbEng.state.pb.playerX = 0;
    pbEng.state.pb.playerZ = 4.2;
    pbEng.state.pb.direction = 'to_player';
    pbEng.state.pb.targetX = 0;
    pbEng.state.pb.targetZ = 4.2;
    pbEng.state.pb.flightT = 0.55; // before bounceT (0.72)
    pbEng.queueSkill('s1');
    pbEng.step(0.016);
    assert.equal(pbEng.state.pb.doubleBounceFaults, 1, 'Early volley before double-bounce must trigger Double-Bounce Fault');
    assert.ok(pbEng.state.feedbackBanner.includes('Double-Bounce Fault'));
    KSF.close();

    // 2C. Beach Volleyball 3-Touch Receive -> Set -> Jump Spike + 4-Hit Fault + Rally Scoring to 11 (win by 2, cap 13)
    assert.equal(KSF_API.isVolleyMatchWon(11, 10), null, '11-10 must continue (win by 2)');
    assert.equal(KSF_API.isVolleyMatchWon(12, 10), 'player', '12-10 wins by 2');
    assert.equal(KSF_API.isVolleyMatchWon(13, 12), 'player', 'Cap 13 decides match');

    KSF.open({ THREE, sportSlug: 'volley-rally', muted: true, skipLobby: true });
    const vrEng = KSF.engine;
    // Touch 1: High Set activates setSynergyActive
    vrEng.state.vr.direction = 'to_player';
    vrEng.state.vr.sideTouches = 1;
    vrEng.state.vr.playerX = 0; vrEng.state.vr.playerZ = 4.2;
    vrEng.state.vr.targetX = 0; vrEng.state.vr.targetZ = 4.2;
    vrEng.state.vr.flightT = 0.82;
    vrEng.queueSkill('s2');
    vrEng.step(0.016);
    assert.equal(vrEng.state.vr.sideTouches, 2);
    assert.equal(vrEng.state.vr.setSynergyActive, true, 'High Set (touch 2) must activate Set->Spike synergy');

    // Touch 3: Jump Spike chains off Set Synergy!
    vrEng.state.vr.direction = 'to_player';
    vrEng.state.vr.playerX = vrEng.state.vr.targetX;
    vrEng.state.vr.playerZ = vrEng.state.vr.targetZ;
    vrEng.state.vr.flightT = 0.84;
    vrEng.queueSkill('ulti');
    vrEng.step(0.016);
    assert.ok(vrEng.state.feedbackBanner.includes('SYNERGY'), 'Chaining Set -> Jump Spike must grant synergy bonus');

    // Touch 4: 4-Hit Fault!
    vrEng.state.vr.direction = 'to_player';
    vrEng.state.vr.sideTouches = 3;
    vrEng.state.vr.playerX = 0; vrEng.state.vr.playerZ = 4.2;
    vrEng.state.vr.targetX = 0; vrEng.state.vr.targetZ = 4.2;
    vrEng.state.vr.flightT = 0.84;
    vrEng.queueSkill('s1');
    vrEng.step(0.016);
    assert.equal(vrEng.state.vr.fourHitFaults, 1, '4th touch on same side must trigger 4-Hit Fault');
    assert.ok(vrEng.state.feedbackBanner.includes('4-Hit Fault'));
    KSF.close();
});

// =========================================================================
// GOAL 3: HARDER, MORE REALISTIC FUTSAL PENALTY KICK
// =========================================================================
test('v248 Goal 3: 5-Kick Shootout + Sudden Death, Overcharge crossbar risk, Finesse Curve, Adaptive Keeper AI & unobstructed scoreboard IGN', () => {
    const { KSF, THREE, doc } = loadSportsVm();
    KSF.open({ THREE, sportSlug: 'penalty-kick', displayName: 'Mateo', muted: true, skipLobby: true });
    const overlay = doc.getElementById('koinoniaSportsFestOverlay');
    assert.ok(overlay.querySelector('[data-ksf-pk-pips="1"]'), 'Must render 5-kick status pip bar');
    assert.ok(overlay.querySelector('[data-ksf-pk-meter="1"]'), 'Must render oscillating Power/Sweet-Spot meter');
    assert.ok(overlay.querySelector('[data-ksf-ign-pill="1"]'), 'Must keep compact scoreboard IGN pill');

    const eng = KSF.engine;
    assert.equal(eng.state.pk.kicksTotal, 5, 'Default solo Penalty Kick must be 5-Kick Shootout');

    // Finesse Curve (s2) applies genuine lateralCurve
    eng.launchPenaltyKick(2.0, 0.74, { skillSlot: 's2' });
    assert.ok(Math.abs(eng.state.pk.lateralCurve) >= 2.5, 'Finesse Curve must apply strong lateralCurve');
    assert.equal(eng.state.pk.sweetSpotHit, true, 'Power 0.74 must hit Green Sweet-Spot');

    // Reset & test Red Overcharge (>0.94) risk
    eng.state.pk.phase = 'aiming';
    eng.state.pk.ballX = 0; eng.state.pk.ballY = 0.26; eng.state.pk.ballZ = 6.2;
    eng.launchPenaltyKick(2.1, 1.12, { skillSlot: 's1' });
    assert.equal(eng.state.pk.overcharged, true, 'Power > 0.94 on Driven Shot must flag overcharged');

    // Adaptive Keeper AI records repeated aim corner bias
    eng.state.pk.phase = 'aiming';
    eng.launchPenaltyKick(2.2, 0.74, { skillSlot: 's1' });
    assert.ok(eng.state.pk.keeperBiasHistory.filter((z) => z === 'right').length >= 3, 'Keeper AI must track repeated right-corner bias');

    // Sudden Death trigger when tied after 5 kicks!
    eng.state.pk.phase = 'reset';
    eng.state.pk.phaseTimer = 0.9;
    eng.state.pk.kicksTaken = 5;
    eng.state.pk.kicksTotal = 5;
    eng.state.pk.goalsScored = 3;
    eng.state.pk.opponentGoals = 3;
    eng.step(0.05);
    assert.equal(eng.state.pk.suddenDeath, true, 'Tied after 5 kicks must enter Sudden Death');
    assert.equal(eng.state.pk.kicksTotal, 6, 'Sudden Death must extend kicksTotal');

    KSF.close();
    assert.equal(eng.state.disposed, true);
});

// =========================================================================
// GOAL 4: LONGER 3-LEG 270m SPRINT RELAY DASH
// =========================================================================
test('v248 Goal 4: 3-Leg 270m Sprint Relay — stamina/cadence, boost strips, timed Baton Handoff Perfect/Good/Late, 3 rival lanes & splits', () => {
    const { KSF, KSF_API, THREE, doc } = loadSportsVm();
    assert.equal(KSF_API.gradeSprintBatonHandoff(0.5), 'perfect');
    assert.equal(KSF_API.gradeSprintBatonHandoff(0.28), 'good');
    assert.equal(KSF_API.gradeSprintBatonHandoff(0.92), 'late');

    KSF.open({ THREE, sportSlug: 'sprint-relay', displayName: 'Elena', muted: true, skipLobby: true });
    const overlay = doc.getElementById('koinoniaSportsFestOverlay');
    assert.ok(overlay.querySelector('[data-ksf-sr-stamina="1"]'), 'Must render Sprint Relay Stamina bar');
    assert.ok(overlay.querySelector('[data-ksf-sr-handoff="1"]'), 'Must render Timed Baton Handoff bar');

    const eng = KSF.engine;
    assert.equal(eng.state.sr.totalDistance, 270, 'Sprint Relay must span 270m (3 x 90m legs)');
    assert.equal(eng.state.sr.rivals.length, 3, 'Must race against 3 rival lane runners');

    // Wild spam drains stamina while smooth rhythm maintains cadence
    eng.state.elapsedMs = 1000;
    eng.tapStrideRhythm();
    const stamBeforeSpam = eng.state.sr.stamina;
    eng.state.elapsedMs = 1060; // 60ms apart = spam!
    const spamRes = eng.tapStrideRhythm();
    assert.equal(spamRes.quality, 'spam');
    assert.ok(eng.state.sr.stamina < stamBeforeSpam, 'Wild spamming must drain stamina');

    // Approach 90m Leg 1 -> Leg 2 Baton Handoff Zone -> Perfect Pass triggers +18% surge & split!
    eng.state.sr.distance = 86;
    eng.step(0.016);
    assert.equal(eng.state.sr.handoffActive, true, 'Approaching 90m must open Timed Baton Handoff zone');
    const passRes = eng.attemptBatonHandoff(0.5);
    assert.equal(passRes.grade, 'perfect');
    assert.equal(eng.state.sr.handoffsDone, 1);
    assert.equal(eng.state.sr.leg, 2);
    assert.equal(eng.state.sr.splits.length, 1);
    assert.ok(eng.state.sr.boostTimer >= 2.4, 'Perfect Baton Pass must trigger speed surge');

    // Run 60 frames & check rivals advance + rank stays valid 1..4
    for (let i = 0; i < 60; i += 1) {
        eng.step(0.016);
    }
    assert.ok(eng.state.sr.rivals.every((r) => r.dist > 0), 'All 3 rival lane runners must actively race');
    assert.ok(eng.state.sr.rank >= 1 && eng.state.sr.rank <= 4);

    KSF.close();
    assert.equal(eng.state.disposed, true);
});

// =========================================================================
// GOAL 5 & GUARDRAILS: v238 VISUAL UPGRADE, 60-FRAME STABILITY & INVARIANTS
// =========================================================================
test('v248 Goal 5 & Guardrails: v238 crisp renderer/surfaces across all sports + Hoops, 60-frame VM stability, .dispose(), 31 tables, 3 ESM imports, v189 CSS', async () => {
    const sfSrc = readSrc('public/js/koinonia-sports-fest.js');
    const spSrc = readSrc('public/js/koinonia-sports.js');
    const obSrc = readSrc('public/js/koinonia-obby-core.js');
    const cssSrc = readSrc('public/css/ember-haven-3d.css');

    // 1. v238 crisp renderer & surface map integration in both sports modules
    for (const [label, src] of [['koinonia-sports-fest.js', sfSrc], ['koinonia-sports.js', spSrc]]) {
        assert.match(src, /configureCrispRendererAndShadows/, `${label} must integrate configureCrispRendererAndShadows`);
        assert.match(src, /createStorybookSurfaceMaps/, `${label} must integrate createStorybookSurfaceMaps`);
        assert.match(src, /getSunlitAtmospherePalette/, `${label} must integrate Manila time-of-day palettes`);
        assert.match(src, /polygonOffset:\s*true/, `${label} must apply polygonOffset anti-flicker court markings`);
        assert.doesNotMatch(src, /preserveDrawingBuffer\s*:\s*true/, `${label} must NEVER enable preserveDrawingBuffer: true`);
        assert.match(src, /1\.15\s*:\s*1\.5/, `${label} must enforce isEco ? 1.15 : 1.5 DPR cap`);
    }

    // 2. 60-frame Node VM stability + clean .dispose() across all 5 Sports Fest arenas + Free-Throw Hoops
    const { KSF, KS, THREE, tracker } = loadSportsVm();
    for (const slug of ['beach-tennis', 'pickleball', 'volley-rally', 'penalty-kick', 'sprint-relay']) {
        KSF.open({ THREE, sportSlug: slug, graphicsMode: 'standard', displayName: 'Grace', muted: true, skipLobby: true });
        const eng = KSF.engine;
        assert.ok(eng, `${slug} engine mounted`);
        for (let i = 0; i < 60; i += 1) {
            eng.step(0.016);
        }
        KSF.close();
        assert.equal(eng.state.disposed, true, `${slug} must dispose cleanly`);
    }
    KS.open({ publicMode: true, graphicsMode: 'standard', displayName: 'Grace', muted: true });
    for (let i = 0; i < 60; i += 1) {
        KS.stepPhysics(0.016);
    }
    KS.close();
    assert.equal(KS.renderer, null, 'Free-Throw Hoops must dispose renderer on close');
    assert.ok(tracker.renderersDisposed >= 6 && tracker.contextLosses >= 6, 'Every sport arena must dispose renderer & forceContextLoss');

    // 3. Exact 31 koinonia_* SQLite tables
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v248-'));
    const db = new sqlite3.Database(path.join(tmpDir, 'test.sqlite'));
    try {
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        const rows = await allSql(db, "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%' ORDER BY name");
        assert.equal(rows.length, 31, `Expected exact 31 koinonia_* tables, found ${rows.length}`);
    } finally {
        await closeDb(db);
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    // 4. Exact 3 top-level static ESM imports in koinonia-obby-core.js
    const importLines = obSrc.split(/\r?\n/).filter((l) => /^import\s+/.test(l));
    assert.equal(importLines.length, 3, `Expected exact 3 static ESM imports in koinonia-obby-core.js, found ${importLines.length}`);

    // 5. v189 CSS guardrail: no margin-left: auto on .eh-dock* or after landscape media block
    const dockBlocks = cssSrc.match(/\.eh-dock[^{]*\{[^}]*\}/g) || [];
    for (const blk of dockBlocks) {
        assert.doesNotMatch(blk, /margin-left\s*:\s*auto/i, `v189 CSS guardrail violated in ${blk}`);
    }
    const landIdx = cssSrc.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0);
    assert.equal(cssSrc.slice(landIdx).includes('margin-left: auto'), false, 'No margin-left: auto after landscape media query');
});
