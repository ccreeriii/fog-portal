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
    ALPHA_MINI_ISLAND_SESSIONS,
    ALPHA_SESSION1_GATES,
    ALPHA_SESSION2_GATES,
    ALPHA_SESSION_GATES_BY_SESSION,
    ALPHA_SESSION_TARGETS_BY_SESSION,
    ALPHA_SESSION1_OTHER_PRIVACY_NOTE,
    isAlphaMiniIslandSession,
    validateAlphaSessionResponse,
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

function createMockThree() {
    const counters = {
        geoCreated: 0,
        geoDisposed: 0,
        matCreated: 0,
        matDisposed: 0,
        renderersCreated: 0,
        renderersDisposed: 0,
        contextLosses: 0,
        vec3Created: 0,
        resizeCalls: 0
    };

    class Vector3 {
        constructor(x = 0, y = 0, z = 0) {
            counters.vec3Created += 1;
            this.x = x; this.y = y; this.z = z;
        }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        setScalar(s) { this.x = s; this.y = s; this.z = s; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        lerp(v, a) {
            this.x += (v.x - this.x) * a;
            this.y += (v.y - this.y) * a;
            this.z += (v.z - this.z) * a;
            return this;
        }
    }
    class Color {
        constructor(hex = 0xffffff) { this.hex = hex; this.r = 1; this.g = 1; this.b = 1; }
        setHex(h) { this.hex = h; return this; }
        copy(c) { this.hex = c.hex; this.r = c.r; this.g = c.g; this.b = c.b; return this; }
        lerp() { return this; }
    }
    class BufferAttribute {
        constructor(arr, itemSize) {
            this.array = arr;
            this.itemSize = itemSize;
            this.count = Math.floor(arr.length / itemSize);
        }
        getY(i) { return this.array[i * this.itemSize + 1] || 0; }
    }
    class Geometry {
        constructor() {
            counters.geoCreated += 1;
            this.attributes = { position: new BufferAttribute(new Float32Array(24), 3) };
        }
        setAttribute(name, attr) { this.attributes[name] = attr; }
        computeVertexNormals() {}
        dispose() { counters.geoDisposed += 1; }
    }
    class Material {
        constructor(opts = {}) {
            counters.matCreated += 1;
            Object.assign(this, opts);
            this.color = new Color(opts.color !== undefined ? opts.color : 0xffffff);
            this.emissive = new Color(opts.emissive !== undefined ? opts.emissive : 0x000000);
        }
        dispose() { counters.matDisposed += 1; }
    }
    class Object3D {
        constructor() {
            this.children = [];
            this.parent = null;
            this.position = new Vector3();
            this.rotation = new Vector3();
            this.scale = new Vector3(1, 1, 1);
            this.userData = {};
            this.visible = true;
            this.matrix = {};
            this.name = '';
        }
        add(...objs) {
            for (const o of objs) {
                if (!o) continue;
                o.parent = this;
                this.children.push(o);
            }
            return this;
        }
        remove(o) {
            const idx = this.children.indexOf(o);
            if (idx >= 0) this.children.splice(idx, 1);
            if (o && o.parent === this) o.parent = null;
            return this;
        }
        traverse(fn) {
            fn(this);
            for (const c of this.children) {
                if (c && typeof c.traverse === 'function') c.traverse(fn);
            }
        }
        lookAt() {}
        updateMatrix() {}
    }
    class Mesh extends Object3D {
        constructor(geo, mat) { super(); this.geometry = geo; this.material = mat; this.isMesh = true; }
    }
    class InstancedMesh extends Mesh {
        constructor(geo, mat, count) {
            super(geo, mat);
            this.count = count;
            this.isInstancedMesh = true;
            this.instanceMatrix = { needsUpdate: false };
            this.instanceColor = { needsUpdate: false };
            this._matrices = new Array(count);
        }
        setMatrixAt(i, m) { this._matrices[i] = m; }
        setColorAt() {}
    }
    class Points extends Mesh {}
    class Sprite extends Mesh {}
    class Group extends Object3D {}
    class Scene extends Object3D {}
    class Light extends Object3D {
        constructor(color, intensity) {
            super();
            this.color = new Color(color);
            this.intensity = intensity;
            this.shadow = { mapSize: { width: 512, height: 512 }, camera: {} };
        }
    }
    class PerspectiveCamera extends Object3D {
        constructor(fov, aspect, near, far) {
            super();
            this.fov = fov; this.aspect = aspect; this.near = near; this.far = far;
        }
        updateProjectionMatrix() {}
    }
    class WebGLRenderer {
        constructor(opts = {}) {
            assert.notEqual(opts.preserveDrawingBuffer, true, 'WebGLRenderer MUST NOT set preserveDrawingBuffer: true');
            counters.renderersCreated += 1;
            this.shadowMap = { enabled: false, type: 0 };
        }
        setPixelRatio(r) { this._dpr = r; }
        setSize(w, h) { counters.resizeCalls += 1; this._w = w; this._h = h; }
        render() {}
        dispose() { counters.renderersDisposed += 1; }
        forceContextLoss() { counters.contextLosses += 1; }
    }
    class CanvasTexture {
        constructor(canvas) { this.canvas = canvas; this.needsUpdate = true; }
        dispose() {}
    }

    const THREE = {
        Vector3, Color, BufferAttribute,
        BufferGeometry: Geometry,
        SphereGeometry: Geometry,
        CircleGeometry: Geometry,
        RingGeometry: Geometry,
        ConeGeometry: Geometry,
        CylinderGeometry: Geometry,
        BoxGeometry: Geometry,
        OctahedronGeometry: Geometry,
        DodecahedronGeometry: Geometry,
        TorusGeometry: Geometry,
        MeshBasicMaterial: Material,
        MeshStandardMaterial: Material,
        PointsMaterial: Material,
        SpriteMaterial: Material,
        Object3D, Mesh, InstancedMesh, Points, Sprite, Group, Scene,
        HemisphereLight: Light, DirectionalLight: Light, PointLight: Light,
        PerspectiveCamera, WebGLRenderer, CanvasTexture,
        FogExp2: class { constructor(c, d) { this.color = new Color(c); this.density = d; } },
        BackSide: 1, DoubleSide: 2, PCFShadowMap: 1, SRGBColorSpace: 'srgb'
    };

    return { THREE, counters };
}

function createMockElement(tagName, doc, canvasLog = null) {
    const attrs = new Map();
    const listeners = new Map();
    const el = {
        tagName: String(tagName || 'DIV').toUpperCase(),
        id: '',
        className: '',
        hidden: false,
        style: {},
        innerHTML: '',
        textContent: '',
        value: '',
        width: 300,
        height: 150,
        children: [],
        parentNode: null,
        setAttribute(k, v) {
            attrs.set(String(k), String(v));
            if (k === 'id') this.id = String(v);
        },
        getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
        appendChild(child) {
            child.parentNode = this;
            this.children.push(child);
            if (child.id && doc) doc._byId.set(child.id, child);
            return child;
        },
        removeChild(child) {
            const idx = this.children.indexOf(child);
            if (idx >= 0) this.children.splice(idx, 1);
            if (child && child.id && doc) doc._byId.delete(child.id);
            child.parentNode = null;
            return child;
        },
        addEventListener(evt, fn) {
            if (!listeners.has(evt)) listeners.set(evt, []);
            listeners.get(evt).push(fn);
        },
        removeEventListener(evt, fn) {
            const list = listeners.get(evt);
            if (!list) return;
            const idx = list.indexOf(fn);
            if (idx >= 0) list.splice(idx, 1);
        },
        dispatchEvent(evt, payload) {
            const list = listeners.get(evt) || [];
            for (const fn of list) fn(payload);
        },
        querySelector(sel) {
            if (sel === '[data-kah-canvas]') return this._canvas || (this._canvas = createMockElement('canvas', doc, canvasLog));
            if (sel === '[data-kah-hud]') return this._hud || (this._hud = createMockElement('div', doc, canvasLog));
            if (sel === '[data-kah-modal]') return this._modal || (this._modal = createMockElement('div', doc, canvasLog));
            if (sel === '[data-kah-other-input]') return this._otherInput || null;
            return null;
        },
        getContext() {
            const self = this;
            return {
                fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
                measureText(txt) {
                    return { width: String(txt || '').length * 16 };
                },
                clearRect() {},
                fillRect() {},
                strokeRect() {},
                fillText(txt, x, y, maxW) {
                    if (canvasLog) {
                        canvasLog.push({
                            text: String(txt),
                            canvasWidth: self.width,
                            canvasHeight: self.height,
                            maxW: maxW === undefined ? null : maxW
                        });
                    }
                },
                beginPath() {}, roundRect() {}, moveTo() {}, lineTo() {},
                quadraticCurveTo() {}, arc() {}, closePath() {}, fill() {}, stroke() {}
            };
        }
    };
    return el;
}

function loadScenicHorizonInVm(THREE) {
    const raw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-scenic-horizon.js'), 'utf8');
    const clean = raw
        .replace(/^import \* as DEFAULT_THREE from .*?;\s*$/m, '')
        .replace(/^export function /gm, 'function ')
        .replace(/^export const /gm, 'const ')
        + '\nmodule.exports = { buildScenicHorizonBackdrop, KoinoniaScenicHorizon };';
    const sb = {
        DEFAULT_THREE: THREE,
        window: {},
        Math, Number, Boolean, String, Array, Object, Set, Float32Array,
        module: { exports: {} },
        exports: {}
    };
    vm.runInNewContext(clean, sb);
    return sb.module.exports;
}

function loadSessionPackInVm(relFile, exportNames) {
    const raw = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', relFile), 'utf8');
    const clean = raw
        .replace(/^export const /gm, 'const ')
        .replace(/^export function /gm, 'function ')
        + `\nmodule.exports = { ${exportNames.join(', ')} };`;
    const sb = { window: {}, module: { exports: {} }, exports: {} };
    vm.runInNewContext(clean, sb);
    return sb.module.exports;
}

function createHubHarness(canvasLog = []) {
    const { THREE, counters } = createMockThree();
    const { buildScenicHorizonBackdrop } = loadScenicHorizonInVm(THREE);

    let blurCalls = 0;
    let scrollCalls = [];

    const doc = {
        _byId: new Map(),
        hidden: false,
        body: null,
        activeElement: {
            blur() { blurCalls += 1; }
        },
        createElement(tag) { return createMockElement(tag, doc, canvasLog); },
        getElementById(id) { return doc._byId.get(id) || null; },
        addEventListener() {},
        removeEventListener() {}
    };
    doc.body = createMockElement('body', doc, canvasLog);

    let avatarDisposeCalls = 0;
    const wrappedAvatar = Object.assign({}, KoinoniaAvatar, {
        buildAvatarParts(T, cfg, opts) { return KoinoniaAvatar.buildAvatarParts(T, cfg, opts); },
        disposeAvatarParts(parts) {
            avatarDisposeCalls += 1;
            return KoinoniaAvatar.disposeAvatarParts(parts);
        }
    });

    const mockWin = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 2,
        KoinoniaAvatar: wrappedAvatar,
        KoinoniaScenicHorizon: { buildScenicHorizonBackdrop },
        scrollTo(x, y) { scrollCalls.push({ x, y }); },
        addEventListener() {},
        removeEventListener() {}
    };

    const rawHub = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-alpha-hub.js'), 'utf8');
    const cleanHub = rawHub
        .replace(/^import \* as THREE from .*?;\s*$/m, '')
        .replace(/^import \{ buildScenicHorizonBackdrop \} from .*?;\s*$/m, '')
        .replace(/^import \{[^}]+\} from '\.\/koinonia-main-map-rig\.js[^']*';\s*$/m, '')
        .replace(/^export function /gm, 'function ')
        .replace(/^export const /gm, 'const ')
        + '\nmodule.exports = { KoinoniaAlphaHub, KoinoniaAlphaHubEngine, buildDynamicSignboardSprite };';

    const sb = {
        THREE,
        buildScenicHorizonBackdrop,
        window: mockWin,
        document: doc,
        localStorage: { getItem: () => null, setItem() {} },
        performance: { now: () => 1000 },
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: () => {},
        setTimeout, clearTimeout,
        Math, Number, Boolean, String, Array, Object, Set, Map, Float32Array,
        module: { exports: {} },
        exports: {}
    };
    vm.runInNewContext(cleanHub, sb);

    return {
        ...sb.module.exports,
        THREE,
        counters,
        doc,
        mockWin,
        getBlurCalls: () => blurCalls,
        getScrollCalls: () => scrollCalls,
        getAvatarDisposeCalls: () => avatarDisposeCalls
    };
}

// =========================================================================
// 1. BUGFIX #1 — CUSTOM "OTHER (MY OWN ANSWER)" PROGRESSION (STAGES 1 & 2)
// =========================================================================
test('v184 — 1. Bugfix #1: Answering ALL Stage 1 & Stage 2 Gates Using ONLY Custom "Other" Advances Gates, Ignites Spark, Closes Modal & Unlocks Next Stage', async () => {
    const h = createHubHarness();
    const s1Pack = loadSessionPackInVm('koinonia-alpha-session1.js', ['getSession1HubCampaign']);
    const savedResponses = [];
    const savedCheckpoints = [];

    // Simulate slow/pending network response handler (must NEVER block progression!)
    assert.equal(h.KoinoniaAlphaHub.open(s1Pack.getSession1HubCampaign('pre'), {
        graphicsMode: 'standard',
        onSaveResponses: (payload) => {
            savedResponses.push(payload);
            return new Promise(() => {}); // intentionally pending!
        },
        onStageCheckpoint: (cp) => savedCheckpoints.push(cp)
    }), true);

    h.KoinoniaAlphaHubEngine.beginPlaying();

    // Helper to simulate clicking [data-kah-choice="other"] -> entering custom text -> clicking [data-kah-submit-other]
    const submitOtherViaDelegatedClick = (customText) => {
        // Click "Other (My Own Answer)" option
        h.KoinoniaAlphaHubEngine._boundClick({
            target: {
                closest(sel) {
                    if (sel === '[data-kah-choice]') {
                        return { disabled: false, getAttribute: () => 'other' };
                    }
                    return null;
                }
            }
        });
        assert.equal(h.KoinoniaAlphaHubEngine.runState.gateOtherOpen, true, 'Tapping Other must open private textarea');
        assert.ok(h.KoinoniaAlphaHubEngine.modalEl.innerHTML.includes('data-kah-submit-other="1"'), 'Must render prominent [data-kah-submit-other] Save & Continue button');
        assert.ok(h.KoinoniaAlphaHubEngine.modalEl.innerHTML.includes('Save &amp; Continue →'));

        // Populate mock textarea & click [data-kah-submit-other]
        h.KoinoniaAlphaHubEngine.modalEl._otherInput = { value: customText };
        h.KoinoniaAlphaHubEngine._boundClick({
            target: {
                closest(sel) {
                    if (sel === '[data-kah-submit-other]') return { tagName: 'BUTTON' };
                    return null;
                }
            }
        });
    };

    // --- STAGE 1 (2 Gates: pre_q1, pre_q2) ---
    const st1Node = h.KoinoniaAlphaHubEngine.world.stageNodes.get(1);
    h.KoinoniaAlphaHubEngine.player.group.position.set(st1Node.pedestalX, 0.3, st1Node.pedestalZ);
    h.KoinoniaAlphaHubEngine.stepSimulation(0.02);
    assert.equal(h.KoinoniaAlphaHubEngine.runState.phase, 'gate');
    assert.equal(h.KoinoniaAlphaHubEngine.runState.activeGateIndex, 0);

    // Reject too-short (<2 chars) custom answer without advancing
    submitOtherViaDelegatedClick(' ');
    assert.equal(h.KoinoniaAlphaHubEngine.runState.activeGateIndex, 0, 'Empty/<2-char custom text must not advance');
    assert.ok(h.KoinoniaAlphaHubEngine.runState.gateOtherError.length > 0);

    // Gate 1 of Stage 1 -> valid custom "Other" immediately advances to Gate 2!
    submitOtherViaDelegatedClick('I wonder what gives life real meaning when things get quiet.');
    assert.equal(h.KoinoniaAlphaHubEngine.runState.phase, 'gate');
    assert.equal(h.KoinoniaAlphaHubEngine.runState.activeGateIndex, 1, 'Valid custom Other on Q1 must immediately advance to Q2');
    assert.equal(savedResponses.length, 1);
    assert.equal(savedResponses[0].responses[0].selectedChoiceKey, 'other');

    // Gate 2 (final gate) of Stage 1 -> valid custom "Other" immediately closes modal, ignites Stage 1 Spark & updates HUD!
    const blurBefore = h.getBlurCalls();
    submitOtherViaDelegatedClick('Excited to hear honest perspectives from my friends.');
    assert.equal(h.KoinoniaAlphaHubEngine.runState.phase, 'playing', 'Final gate custom Other must return to playing phase');
    assert.equal(h.KoinoniaAlphaHubEngine.modalEl.hidden, true, 'Gate modal must close cleanly after final gate');
    assert.equal(h.KoinoniaAlphaHubEngine.runState.stageSparkReady, true, 'stageSparkReady must be true');
    assert.equal(h.KoinoniaAlphaHubEngine.runState.carryingSparkStage, 1, 'carryingSparkStage must be 1');
    assert.ok(h.KoinoniaAlphaHubEngine.hudEl.innerHTML.includes('Carry the Stage 1 Spark back to the Center'), 'HUD banner must guide player back to Center');
    assert.equal(st1Node.returnBridgePlat.solid, true, 'Golden express return bridge must unlock');
    assert.ok(h.getBlurCalls() > blurBefore, 'Closing gate modal must blur activeElement');

    // Deposit Stage 1 Spark at Center -> unlocks Stage 2!
    h.KoinoniaAlphaHubEngine.player.group.position.set(0, 0.3, 1.2);
    h.KoinoniaAlphaHubEngine.stepSimulation(0.02);
    assert.equal(h.KoinoniaAlphaHubEngine.runState.activeStageNum, 2, 'Depositing Stage 1 Spark must unlock Stage 2');
    assert.equal(h.KoinoniaAlphaHubEngine.runState.stageSparkReady, false, 'stageSparkReady resets after deposit');
    assert.equal(savedCheckpoints.length, 1);

    // --- STAGE 2 (3 Gates: pre_q3, pre_q4, pre_q5) — ALL via custom "Other" ONLY! ---
    const st2Node = h.KoinoniaAlphaHubEngine.world.stageNodes.get(2);
    h.KoinoniaAlphaHubEngine.player.group.position.set(st2Node.pedestalX, 0.3, st2Node.pedestalZ);
    h.KoinoniaAlphaHubEngine.stepSimulation(0.02);
    assert.equal(h.KoinoniaAlphaHubEngine.runState.phase, 'gate');
    assert.equal(h.KoinoniaAlphaHubEngine.runState.activeGateStageNum, 2);

    submitOtherViaDelegatedClick('Playing guitar with friends late afternoon');
    assert.equal(h.KoinoniaAlphaHubEngine.runState.activeGateIndex, 1);
    submitOtherViaDelegatedClick('Usually fades by the next morning');
    assert.equal(h.KoinoniaAlphaHubEngine.runState.activeGateIndex, 2);
    submitOtherViaDelegatedClick('I take a walk and listen to calm playlists');

    assert.equal(h.KoinoniaAlphaHubEngine.runState.phase, 'playing', 'Stage 2 final gate custom Other must finish Stage 2');
    assert.equal(h.KoinoniaAlphaHubEngine.modalEl.hidden, true);
    assert.equal(h.KoinoniaAlphaHubEngine.runState.stageSparkReady, true);
    assert.equal(h.KoinoniaAlphaHubEngine.runState.carryingSparkStage, 2);
    assert.ok(h.KoinoniaAlphaHubEngine.hudEl.innerHTML.includes('Carry the Stage 2 Spark back to the Center'));
    assert.equal(savedResponses.length, 5, 'All 5 Stage 1+2 custom answers must be saved');

    // Deposit Stage 2 Spark at Center -> unlocks Stage 3!
    h.KoinoniaAlphaHubEngine.player.group.position.set(0, 0.3, 1.0);
    h.KoinoniaAlphaHubEngine.stepSimulation(0.02);
    assert.equal(h.KoinoniaAlphaHubEngine.runState.activeStageNum, 3, 'Depositing Stage 2 Spark must unlock Stage 3');
    assert.equal(h.KoinoniaAlphaHubEngine.world.seatLanterns[0].lit, true);
    assert.equal(h.KoinoniaAlphaHubEngine.world.seatLanterns[1].lit, true);

    h.KoinoniaAlphaHub.close();
});

// =========================================================================
// 2. BUGFIX #2 — iOS AUTO-ZOOM PREVENTION, SAFE-AREA HUD & CAMERA ZOOM/ORBIT
// =========================================================================
test('v184 — 2. Bugfix #2: iOS 16px Input Rule, 100dvh Safe-Area HUD, Blur/ScrollTo on Close & Interactive Camera Zoom/Orbit', () => {
    const cssText = fs.readFileSync(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    assert.match(cssText, /\.kah-overlay\s*\{[\s\S]*?height:\s*100dvh;/, '.kah-overlay must lock height to 100dvh');
    assert.match(cssText, /\.kah-overlay\s*\{[\s\S]*?z-index:\s*13360;/, '.kah-overlay must preserve z-index: 13360');
    assert.match(cssText, /\.kah-overlay\s+textarea[\s\S]*?font-size:\s*16px\s*!important;/, 'All .kah-overlay inputs/textareas must enforce font-size: 16px !important');
    assert.match(cssText, /\.ksr-overlay\s+textarea[\s\S]*?font-size:\s*16px\s*!important;/, '.ksr-overlay inputs/textareas must enforce 16px');
    assert.match(cssText, /\.kob-overlay\s+textarea[\s\S]*?font-size:\s*16px\s*!important;/, '.kob-overlay inputs/textareas must enforce 16px');
    assert.match(cssText, /#emberHavenOverlay\s+textarea[\s\S]*?font-size:\s*16px\s*!important;/, '#emberHavenOverlay inputs/textareas must enforce 16px');
    assert.match(cssText, /\.kah-controls\s*\{[\s\S]*?env\(safe-area-inset-bottom\)[\s\S]*?env\(safe-area-inset-right\)/, '.kah-controls must honor safe-area-inset-bottom and safe-area-inset-right');

    const h = createHubHarness();
    const s1Pack = loadSessionPackInVm('koinonia-alpha-session1.js', ['getSession1HubCampaign']);
    assert.equal(h.KoinoniaAlphaHub.open(s1Pack.getSession1HubCampaign('pre'), { graphicsMode: 'standard' }), true);

    const eng = h.KoinoniaAlphaHubEngine;
    assert.equal(eng.cameraState.dist, 17.5, 'Default camera distance should frame bridges & horizon (~17.5)');
    assert.equal(eng.cameraState.minDist, 9.5);
    assert.equal(eng.cameraState.maxDist, 36.0);
    assert.ok(eng.cameraState.pitch >= 0.42 && eng.cameraState.pitch <= 0.52);

    // Modal close calls blur(), scrollTo(0, 0), and handleResize()
    const resizeBefore = h.counters.resizeCalls;
    eng.beginPlaying();
    assert.ok(h.getBlurCalls() >= 1, 'beginPlaying/closeModalCleanly must blur activeElement');
    assert.ok(h.getScrollCalls().some((s) => s.x === 0 && s.y === 0), 'closeModalCleanly must call window.scrollTo(0, 0)');
    assert.ok(h.counters.resizeCalls > resizeBefore, 'closeModalCleanly must trigger handleResize()');

    // HUD camera buttons (− / + / 🔭)
    assert.ok(eng.hudEl.innerHTML.includes('data-kah-cam-zoom-out="1"'));
    assert.ok(eng.hudEl.innerHTML.includes('data-kah-cam-zoom-in="1"'));
    assert.ok(eng.hudEl.innerHTML.includes('data-kah-cam-overview="1"'));

    // Zoom in & clamp to minDist (9.5)
    for (let i = 0; i < 10; i += 1) eng.adjustCameraZoom(-5);
    assert.equal(eng.cameraState.dist, 9.5, 'Zoom-in must clamp at minDist = 9.5');

    // Zoom out & clamp to maxDist (36.0)
    for (let i = 0; i < 15; i += 1) eng.adjustCameraZoom(5);
    assert.equal(eng.cameraState.dist, 36.0, 'Zoom-out must clamp at maxDist = 36.0');

    // Mouse-wheel zoom
    eng.setCameraDistance(17.5);
    eng._boundWheel({ deltaY: 120, preventDefault() {} });
    assert.ok(eng.cameraState.dist > 17.5, 'Wheel down must zoom out');
    eng._boundWheel({ deltaY: -120, preventDefault() {} });
    assert.equal(eng.cameraState.dist, 17.5, 'Wheel up must zoom back in');

    // 2-finger pinch zoom
    const beforePinch = eng.cameraState.dist;
    eng.handlePinchZoom(120, 220); // fingers spreading apart -> zoom in
    assert.ok(eng.cameraState.dist < beforePinch, 'Pinch-out must zoom closer');

    // 1-finger orbit
    const yawBefore = eng.cameraState.yaw;
    eng.orbitCamera(0.45, 0.1);
    assert.ok(Math.abs(eng.cameraState.yaw - (yawBefore + 0.45)) < 0.001);

    // 🔭 Overview toggle pulls back to ~30 units and returns cleanly
    assert.equal(eng.toggleCameraOverview(), true);
    assert.equal(eng.cameraState.dist, 30.0, 'Overview pull-back must set distance to 30 units');
    assert.equal(eng.toggleCameraOverview(), false);
    assert.equal(eng.cameraState.dist, 17.5, 'Toggling overview off restores default distance');

    h.KoinoniaAlphaHub.close();
});

// =========================================================================
// 3. BUGFIX #3 — UNCLIPPED DYNAMIC 3D SIGNBOARDS
// =========================================================================
test('v184 — 3. Bugfix #3: Dynamic measureText 3D Signboards Fit Long Stage Titles With Zero Clipping', () => {
    const canvasLog = [];
    const h = createHubHarness(canvasLog);

    const s1Sign = h.buildDynamicSignboardSprite('Stage 2: The Hype Tower', '#F59E0B');
    const s2Sign = h.buildDynamicSignboardSprite('Stage 4: The Storm Boat Deck', '#34D399');

    assert.ok(s1Sign && s2Sign);
    assert.equal(s1Sign.label, 'Stage 2: The Hype Tower');
    assert.equal(s2Sign.label, 'Stage 4: The Storm Boat Deck');
    assert.ok(s1Sign.canvasWidth >= s1Sign.measuredWidth + 48, `Session 1 signboard width (${s1Sign.canvasWidth}) must include >= 48px horizontal padding over text (${s1Sign.measuredWidth})`);
    assert.ok(s2Sign.canvasWidth >= s2Sign.measuredWidth + 48, `Session 2 signboard width (${s2Sign.canvasWidth}) must include >= 48px horizontal padding over text (${s2Sign.measuredWidth})`);
    assert.ok(s2Sign.spriteWidth > s1Sign.spriteWidth, 'Longer title must dynamically widen sprite aspect');

    // Verify exact unclipped strings were drawn to canvas fillText (no .slice(0, 22)!)
    assert.ok(canvasLog.some((c) => c.text === 'Stage 2: The Hype Tower' && c.maxW === null), 'Must draw full unclipped "Stage 2: The Hype Tower"');
    assert.ok(canvasLog.some((c) => c.text === 'Stage 4: The Storm Boat Deck' && c.maxW === null), 'Must draw full unclipped "Stage 4: The Storm Boat Deck"');
});

// =========================================================================
// 4. LUSH STYLIZED-REALISM VISUAL OVERHAUL (ISLANDS, NATURE, LANDMARKS, ECO, ZERO ALLOC & DISPOSE)
// =========================================================================
test('v184 — 4. Lush Visual Overhaul: Sculpted Islands, InstancedMesh Nature, Crafted Landmarks (S1 & S2), Eco Scaling, Zero Per-Frame Alloc & Full Dispose', () => {
    const hStd = createHubHarness();
    const s1Pack = loadSessionPackInVm('koinonia-alpha-session1.js', ['getSession1HubCampaign']);
    const s2Pack = loadSessionPackInVm('koinonia-alpha-session2.js', ['getSession2HubCampaign']);

    // Session 1 Standard Graphics
    assert.equal(hStd.KoinoniaAlphaHub.open(s1Pack.getSession1HubCampaign('pre'), { graphicsMode: 'standard' }), true);
    const w1 = hStd.KoinoniaAlphaHubEngine.world;
    assert.equal(w1.islandFoams.length, 5, 'Center Hub + 4 Stage Islands must have shoreline foam rings');
    assert.ok(w1.treeTrunksInst && w1.treeTrunksInst.isInstancedMesh, 'Trees must use InstancedMesh');
    assert.ok(w1.treeCanopyLowInst && w1.treeCanopyLowInst.isInstancedMesh);
    assert.ok(w1.treeCanopyHighInst && w1.treeCanopyHighInst.isInstancedMesh);
    assert.ok(w1.bushesInst && w1.bushesInst.isInstancedMesh, 'Bushes must use InstancedMesh');
    assert.ok(w1.flowersInst && w1.flowersInst.isInstancedMesh, 'Wildflowers must use InstancedMesh');
    assert.ok(w1.bouldersInst && w1.bouldersInst.isInstancedMesh, 'Boulders must use InstancedMesh');
    assert.ok(w1.fireflyInst && w1.fireflyInst.isInstancedMesh, 'Fireflies must use InstancedMesh');
    assert.ok(w1.scenicHorizon && w1.scenicHorizon.meta.mountainMinRadius <= 110 && w1.scenicHorizon.meta.cloudMinY <= 20, 'Scenic horizon mountains & clouds must be framed visibly');

    const s1Styles = w1.craftedLandmarks.map((l) => l.style);
    for (const reqStyle of ['center_pergola_table', 'archway_courtyard', 'hype_tower_fountain', 'clock_rooftop_pergola', 'starlight_amphitheater']) {
        assert.ok(s1Styles.includes(reqStyle), `Session 1 must build crafted landmark "${reqStyle}"`);
    }

    // Zero per-frame allocations in stepSimulation()
    hStd.KoinoniaAlphaHubEngine.beginPlaying();
    const vecBefore = hStd.counters.vec3Created;
    const geoBefore = hStd.counters.geoCreated;
    const matBefore = hStd.counters.matCreated;
    for (let f = 0; f < 30; f += 1) {
        hStd.KoinoniaAlphaHubEngine.stepSimulation(0.016);
    }
    assert.equal(hStd.counters.vec3Created, vecBefore, 'stepSimulation() must allocate ZERO Vector3 per frame');
    assert.equal(hStd.counters.geoCreated, geoBefore, 'stepSimulation() must allocate ZERO geometries per frame');
    assert.equal(hStd.counters.matCreated, matBefore, 'stepSimulation() must allocate ZERO materials per frame');

    const stdTreeCount = w1.natureStats.treeCount;
    const stdFireflyCount = w1.natureStats.fireflyCount;
    hStd.KoinoniaAlphaHub.close();

    // Session 2 Pre + Post in Eco Graphics -> verifies all 6 Session 2 crafted landmarks & Eco scaling!
    const hEco = createHubHarness();
    assert.equal(hEco.KoinoniaAlphaHub.open(s2Pack.getSession2HubCampaign('pre'), { graphicsMode: 'eco' }), true);
    assert.equal(hEco.KoinoniaAlphaHubEngine.renderer._dpr, 1.25, 'Eco Graphics must clamp DPR <= 1.25');
    const w2Pre = hEco.KoinoniaAlphaHubEngine.world;
    assert.ok(w2Pre.natureStats.treeCount < stdTreeCount, 'Eco Graphics must scale down instanced tree count');
    assert.ok(w2Pre.natureStats.fireflyCount < stdFireflyCount, 'Eco Graphics must scale down firefly count');
    const s2PreStyles = w2Pre.craftedLandmarks.map((l) => l.style);
    for (const reqStyle of ['fame_stage_plaza', 'harbor_compass_pier', 'pressure_hoop_court', 'galilee_storm_boat']) {
        assert.ok(s2PreStyles.includes(reqStyle), `Session 2 Pre must build crafted landmark "${reqStyle}"`);
    }
    hEco.KoinoniaAlphaHub.close();

    assert.equal(hEco.KoinoniaAlphaHub.open(s2Pack.getSession2HubCampaign('after'), { graphicsMode: 'standard' }), true);
    const s2AfterStyles = hEco.KoinoniaAlphaHubEngine.world.craftedLandmarks.map((l) => l.style);
    for (const reqStyle of ['scroll_archives_colonnade', 'pressure_hoop_court', 'galilee_storm_boat', 'true_friend_beach_cove']) {
        assert.ok(s2AfterStyles.includes(reqStyle), `Session 2 Post must build crafted landmark "${reqStyle}"`);
    }
    hEco.KoinoniaAlphaHub.close();

    assert.equal(hEco.counters.renderersDisposed, hEco.counters.renderersCreated);
    assert.ok(hEco.counters.contextLosses >= 2, 'dispose() must call forceContextLoss()');
    assert.ok(hEco.getAvatarDisposeCalls() >= 2, 'dispose() must call KoinoniaAvatar.disposeAvatarParts()');
    assert.ok(hEco.counters.geoDisposed > 0 && hEco.counters.matDisposed > 0);
});

// =========================================================================
// 5. SESSION 2 ("JESUS IS...?") CONTENT, RUNTIME & MULTI-SESSION BACKEND API + v184 PARITY
// =========================================================================
test('v184 — 5. Alpha Session 2 Content, Node VM Pre/Post Run (Romans 8:28 GOOD Lock), Backend API Isolation & fog-portal-v227 Parity', async () => {
    // 5a. Registry & Content Checks (100% International English, 4 Stages, 10 Pre + 10 Post Gates)
    assert.deepEqual(ALPHA_MINI_ISLAND_SESSIONS, [1, 2]);
    assert.equal(isAlphaMiniIslandSession(1), true);
    assert.equal(isAlphaMiniIslandSession(2), true);
    assert.equal(isAlphaMiniIslandSession(3), false);
    assert.ok(ALPHA_SESSION_GATES_BY_SESSION[1] === ALPHA_SESSION1_GATES);
    assert.ok(ALPHA_SESSION_GATES_BY_SESSION[2] === ALPHA_SESSION2_GATES);
    assert.ok(ALPHA_SESSION_TARGETS_BY_SESSION[2].pre.title === 'Who Is He?');
    assert.ok(ALPHA_SESSION_TARGETS_BY_SESSION[2].after.title === 'More Than a Man');

    const ch2 = getChapterBySession(2);
    assert.equal(ch2.miniIslandHub, true);
    assert.deepEqual(ch2.obbyModes, ['pre', 'after']);
    assert.ok(ch2.facilitatorBridge.includes('Who Is He?'));
    assert.ok(ch2.facilitatorBridge.includes('More Than a Man'));

    assert.equal(ALPHA_SESSION2_GATES.pre.length, 10);
    assert.equal(ALPHA_SESSION2_GATES.after.length, 10);
    for (const g of ALPHA_SESSION2_GATES.pre) {
        assert.equal(g.allowOther, true);
        assert.ok(g.choices.some((c) => c.key === 'other'));
    }
    const m6 = ALPHA_SESSION2_GATES.after.find((g) => g.questionId === 's2_after_m6');
    assert.ok(m6 && m6.kind === 'mastery_wordbank' && m6.choices.length === 8 && m6.correctChoiceKey === 'good');
    assert.equal(m6.choices.find((c) => c.key === 'good').label, 'GOOD');

    // Verify 100% International English (zero Taglish markers)
    const s2PackSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'koinonia-alpha-session2.js'), 'utf8');
    assert.equal(/\b(kumusta|barkada|kaibigan|salamat|talaga|sobra|kilig|tara)\b/i.test(s2PackSrc), false, 'Session 2 must be 100% International English');

    // 5b. Node VM Run of Session 2 Post-Session Stage 4 (Romans 8:28 GOOD Lock + Echo Gate -> Completion!)
    const h = createHubHarness();
    const s2Pack = loadSessionPackInVm('koinonia-alpha-session2.js', ['getSession2HubCampaign']);
    const afterCamp = s2Pack.getSession2HubCampaign('after');
    assert.equal(afterCamp.sessionNumber, 2);
    assert.equal(afterCamp.hubTitle, 'Galilean Harbor Table');
    assert.equal(afterCamp.stages.length, 4);

    let completedPayload = null;
    assert.equal(h.KoinoniaAlphaHub.open(afterCamp, {
        checkpoint: { stageNum: 4, elapsedMs: 120000, fallsCount: 0, spriteFound: true },
        onComplete: async (p) => { completedPayload = p; return { ok: true, leaderboard: [] }; }
    }), true);
    h.KoinoniaAlphaHubEngine.beginPlaying();
    const st4Node = h.KoinoniaAlphaHubEngine.world.stageNodes.get(4);
    h.KoinoniaAlphaHubEngine.player.group.position.set(st4Node.pedestalX, 0.3, st4Node.pedestalZ);
    h.KoinoniaAlphaHubEngine.stepSimulation(0.02);
    assert.equal(h.KoinoniaAlphaHubEngine.runState.phase, 'gate');
    assert.equal(h.KoinoniaAlphaHubEngine.getCurrentGateObject().questionId, 's2_after_m6');

    await h.KoinoniaAlphaHubEngine.handleGateChoice('good', null);
    assert.equal(h.KoinoniaAlphaHubEngine.getCurrentGateObject().questionId, 's2_after_e4');
    await h.KoinoniaAlphaHubEngine.handleGateChoice('other', 'Excited to keep exploring in Session 3!');
    assert.equal(h.KoinoniaAlphaHubEngine.runState.stageSparkReady, true);
    assert.equal(h.KoinoniaAlphaHubEngine.runState.carryingSparkStage, 4);

    // Return to Center Galilean Harbor Table -> triggers Session 2 completion!
    h.KoinoniaAlphaHubEngine.player.group.position.set(0, 0.3, 0.8);
    h.KoinoniaAlphaHubEngine.stepSimulation(0.02);
    await new Promise((r) => setImmediate(r));
    assert.ok(completedPayload && completedPayload.sessionNumber === 2 && completedPayload.mode === 'after');
    h.KoinoniaAlphaHub.close();

    // 5c. Full Backend API Roundtrip for Session 2 + Isolation from Session 1 + 404 on Session 3
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v184-api-'));
    const dbPath = path.join(tmpDir, 'api.sqlite');
    const db = new sqlite3.Database(dbPath);
    const activityLogs = [];
    try {
        await runSql(db, 'PRAGMA foreign_keys = ON');
        await runSql(db, `CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT, phone TEXT)`);
        await runSql(db, `CREATE TABLE point_transactions (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER NOT NULL, type TEXT NOT NULL, game_name TEXT NOT NULL, amount INTEGER NOT NULL, created_at TEXT NOT NULL)`);
        await runSql(db, `CREATE TABLE gamification_points (youth_id INTEGER PRIMARY KEY, arcade_xp INTEGER DEFAULT 0, growth_xp INTEGER DEFAULT 0, event_xp INTEGER DEFAULT 0, points INTEGER DEFAULT 0, created_at TEXT NOT NULL)`);
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        await initOfflineIdempotencySchema(db);

        await runSql(db, `INSERT INTO youth (id, name, email, phone) VALUES (1, 'Hannah Reyes', 'hannah@example.com', '09171112222')`);
        await runSql(db, `INSERT INTO youth (id, name, email, phone) VALUES (2, 'Marcus Santos', 'marcus@example.com', '09173334444')`);
        await runSql(db, `INSERT INTO youth (id, name, email, phone) VALUES (3, 'Leader Grace', 'grace@example.com', '09175556666')`);

        const app = express();
        app.use(express.json());
        const requireAuth = (req, res, next) => {
            const yid = Number(req.headers['x-test-youth-id']);
            if (!yid) return res.status(401).json({ ok: false, error: 'Unauthorized' });
            const role = String(req.headers['x-test-role'] || 'youth');
            const perms = req.headers['x-test-perms'] ? String(req.headers['x-test-perms']).split(',') : [];
            req.auth = { youthId: yid, role, permissions: perms };
            return next();
        };
        const idempotencyGuard = createIdempotencyMiddleware({ db });
        mountKoinoniaRoutes(app, {
            db,
            requireAuth,
            offlineIdempotencyMiddleware: idempotencyGuard,
            logActivity: (yid, action, detail) => activityLogs.push({ yid, action, detail })
        });

        // Unsupported Session 3 returns HTTP 404 across all endpoints
        const s3Get = await dispatchRequest(app, '/api/koinonia/alpha-obby/3', { headers: { 'x-test-youth-id': '1' } });
        assert.equal(s3Get.status, 404);
        assert.equal(s3Get.json.code, 'OBBY_SESSION_NOT_FOUND');

        const s3Resp = await dispatchRequest(app, '/api/koinonia/alpha-obby/3/responses', {
            method: 'POST',
            headers: { 'x-test-youth-id': '1', 'x-idempotency-key': 'fog-v184-test-s3-resp-01' },
            body: { mode: 'pre', responses: [{ questionId: 'pre_q1', selectedChoiceKey: 'why_here' }] }
        });
        assert.equal(s3Resp.status, 404);

        // Save Session 1 response for Youth 1 so we can prove 100% Session 1 vs Session 2 isolation!
        const s1Save = await dispatchRequest(app, '/api/koinonia/alpha-obby/1/responses', {
            method: 'POST',
            headers: { 'x-test-youth-id': '1', 'x-idempotency-key': 'fog-v184-test-s1-resp-01' },
            body: { mode: 'pre', responses: [{ questionId: 'pre_q1', selectedChoiceKey: 'other', customAnswerText: 'Session 1 unique secret note' }] }
        });
        assert.equal(s1Save.status, 200);

        // Session 2 checkpoint save
        const s2Cp = await dispatchRequest(app, '/api/koinonia/alpha-obby/2/checkpoint', {
            method: 'POST',
            headers: { 'x-test-youth-id': '1', 'x-idempotency-key': 'fog-v184-test-s2-cp-0001' },
            body: { mode: 'pre', stageNum: 2, elapsedMs: 48000, fallsCount: 1, spriteFound: false }
        });
        assert.equal(s2Cp.status, 200);
        assert.equal(s2Cp.json.checkpoint.sessionNumber, 2);
        assert.equal(s2Cp.json.checkpoint.stageNum, 2);

        // Session 2 private responses (preset + private "Other" custom text, ZERO activity_logs text!)
        const s2Resp = await dispatchRequest(app, '/api/koinonia/alpha-obby/2/responses', {
            method: 'POST',
            headers: { 'x-test-youth-id': '1', 'x-idempotency-key': 'fog-v184-test-s2-resp-01' },
            body: {
                mode: 'pre',
                responses: [
                    { questionId: 's2_pre_q1', selectedChoiceKey: 'other', customAnswerText: 'Session 2 unique honest question about Jesus' },
                    { questionId: 's2_pre_q9', selectedChoiceKey: 'son_of_god' }
                ]
            }
        });
        assert.equal(s2Resp.status, 200);
        assert.equal(s2Resp.headers['cache-control'], 'no-store, private');
        assert.equal(s2Resp.json.sessionNumber, 2);
        assert.equal(activityLogs.length, 0, 'ZERO custom response text may be written to activity_logs');

        // Reject Session 1 questionId posted to Session 2!
        const crossSessReject = await dispatchRequest(app, '/api/koinonia/alpha-obby/2/responses', {
            method: 'POST',
            headers: { 'x-test-youth-id': '1', 'x-idempotency-key': 'fog-v184-test-s2-badq-01' },
            body: { mode: 'pre', responses: [{ questionId: 'pre_q1', selectedChoiceKey: 'why_here' }] }
        });
        assert.equal(crossSessReject.status, 400);

        // GET /api/koinonia/alpha-obby/2 returns ONLY Session 2 checkpoint & responses (ZERO Session 1 leak!)
        const s2Get = await dispatchRequest(app, '/api/koinonia/alpha-obby/2', { headers: { 'x-test-youth-id': '1' } });
        assert.equal(s2Get.status, 200);
        assert.equal(s2Get.json.sessionNumber, 2);
        assert.equal(s2Get.json.checkpoints.pre.stageNum, 2);
        assert.equal(s2Get.json.myResponses.pre.length, 2);
        assert.equal(s2Get.text.includes('Session 1 unique secret note'), false, 'Session 2 GET must never include Session 1 responses');

        // Complete Session 2 (first time -> +15 LP + Still-Waters Boat Relic unlocked!)
        const s2Done1 = await dispatchRequest(app, '/api/koinonia/alpha-obby/2/complete', {
            method: 'POST',
            headers: { 'x-test-youth-id': '1', 'x-idempotency-key': 'fog-v184-test-s2-done-01' },
            body: { mode: 'after', stagesCleared: 4, elapsedMs: 210000, fallsCount: 0, spriteFound: true }
        });
        assert.equal(s2Done1.status, 200);
        assert.equal(s2Done1.json.relicUnlocked, true);
        assert.equal(s2Done1.json.lifePointsAwarded, 15, 'Session 2 first completion must award +15 FOG Life Points');
        assert.equal(s2Done1.json.runResult.medal, 'gold');

        // Replay Session 2 -> strictly 0 additional LP (zero LP inflation!)
        const s2Done2 = await dispatchRequest(app, '/api/ember-haven/alpha-obby/2/complete', {
            method: 'POST',
            headers: { 'x-test-youth-id': '1', 'x-idempotency-key': 'fog-v184-test-s2-done-02' },
            body: { mode: 'pre', stagesCleared: 4, elapsedMs: 195000, fallsCount: 1, spriteFound: false }
        });
        assert.equal(s2Done2.status, 200);
        assert.equal(s2Done2.json.lifePointsAwarded, 0, 'Second Session 2 completion must award 0 LP (once-per-chapter cap)');

        const ch2Row = await getSql(db, `SELECT * FROM ember_haven_chapter_progress WHERE youth_id = 1 AND session_number = 2`);
        assert.ok(ch2Row && Number(ch2Row.relic_unlocked) === 1 && Number(ch2Row.completed_before) === 1 && Number(ch2Row.completed_after) === 1);

        // Ordinary youth gets HTTP 403 on Session 2 leader-insights
        const youthDenied = await dispatchRequest(app, '/api/koinonia/alpha-obby/2/leader-insights', {
            headers: { 'x-test-youth-id': '2', 'x-test-role': 'youth' }
        });
        assert.equal(youthDenied.status, 403);

        // Authorized leader gets HTTP 200 anonymous PII-free Session 2 insights (strictly isolated from Session 1!)
        const leaderS2 = await dispatchRequest(app, '/api/koinonia/alpha-obby/2/leader-insights', {
            headers: { 'x-test-youth-id': '3', 'x-test-role': 'youth', 'x-test-perms': 'access_facilitator_care' }
        });
        assert.equal(leaderS2.status, 200);
        assert.equal(leaderS2.headers['cache-control'], 'no-store, private');
        assert.equal(leaderS2.json.sessionNumber, 2);
        assert.equal(leaderS2.json.pre.totalRespondents, 1);
        assert.equal(leaderS2.json.pre.customNotes.length, 1);
        assert.ok(leaderS2.json.pre.customNotes[0].text.includes('Session 2 unique honest question'));
        assert.equal(leaderS2.text.includes('Session 1 unique secret note'), false, 'Session 2 Leader Insights must be 100% isolated from Session 1');
        assert.equal(/Hannah|Reyes|hannah@|0917/i.test(leaderS2.text), false, 'Leader Insights must contain ZERO youth PII');

        // 5d. SW fog-portal-v227 precache, index.html, ember-haven-3d.js & /faq/ v184 parity
        const swSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
        assert.ok(swSrc.includes("const CACHE_NAME = 'fog-portal-v227';"));
        assert.ok(swSrc.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v201';"));
        assert.ok(swSrc.includes('/js/koinonia-alpha-session2.js?v=227'));
        assert.ok(swSrc.includes('/js/koinonia-alpha-hub.js?v=227'));
        assert.ok(swSrc.includes('staleWhileRevalidateStatic'));

        const indexHtml = fs.readFileSync(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
        assert.ok(indexHtml.includes('fog_sw_reloaded_v199'));
        assert.ok(indexHtml.includes('/js/koinonia-alpha-session2.js?v=227'));
        assert.ok(indexHtml.includes('/js/koinonia-alpha-hub.js?v=227'));

        const eh3dSrc = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
        assert.ok(eh3dSrc.includes('./koinonia-alpha-session2.js?v=227'));
        assert.ok(eh3dSrc.includes('openAlphaMiniIsland('));
        assert.ok(eh3dSrc.includes('Who Is He?'));
        assert.ok(eh3dSrc.includes('More Than a Man'));

        assert.equal(FAQ_ASSET_VERSION, '227');
        const faqHtml = fs.readFileSync(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');
        assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false, role: 'guest' }));
        assert.ok(faqHtml.includes('Synced · v227 / Current Portal Features'));
        assert.ok(faqHtml.includes('Who Is He?'));
        assert.ok(faqHtml.includes('More Than a Man'));
        assert.ok(faqHtml.includes('Galilean Harbor Table'));
    } finally {
        await closeDb(db);
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});
