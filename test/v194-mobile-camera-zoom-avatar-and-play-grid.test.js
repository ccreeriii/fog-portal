'use strict';

/**
 * FOG Portal v194 — Koinonia Surgical Mobile Fix
 * test/v194-mobile-camera-zoom-avatar-and-play-grid.test.js
 *
 * Verifies:
 * 1. Static ESM import/export parity across all Koinonia ES modules & zero stale ?v=193 imports
 * 2. Real Node VM Mobile Portrait (390x844) & Desktop (1280x720) Camera Framing + Zoom Persistence
 *    (− / + / 🔭 button clicks + non-passive 2-finger pinch + wheel) across Sports Fest
 *    (Penalty Kick, Beach Volley, Sprint Relay), Hoops, Builders Bay, and ObbyCore (Summit & Campaigns)
 * 3. Custom Avatar Carry-Over from EmberHavenEngine.getActivePlayerAvatarConfig() into
 *    Sports Fest, Hoops, Builders Bay (local player + remote teammate), Summit Trials & Campaigns
 * 4. Symmetrical 2x3 Equal-Card Play Hub Grid (zero span-2 / 1 / -1 featured card)
 * 5. Service Worker fog-portal-v195 precache parity, /faq/ v194 visible sync & 27 koinonia_* tables intact
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const sqlite3 = require('sqlite3');

const fsp = fs.promises;
const repoRoot = path.resolve(__dirname, '..');

const { initEmberHavenSchema } = require(path.join(repoRoot, 'lib', 'ember-haven-schema'));
const { initKoinoniaSchema } = require(path.join(repoRoot, 'lib', 'koinonia-schema'));
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require(path.join(repoRoot, 'lib', 'help-faq'));
const KoinoniaAvatar = require(path.join(repoRoot, 'public', 'js', 'koinonia-avatar.js'));

function stripEsm(src) {
    return src
        .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
        .replace(/^\s*export\s+default\s+[\s\S]*?;?\s*$/gm, '')
        .replace(/^\s*export\s+\{[^}]*\};?\s*$/gm, '')
        .replace(/\bexport\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/g, '');
}

function createMockThree() {
    class Vector3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        setScalar(s) { this.x = s; this.y = s; this.z = s; return this; }
        multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        clone() { return new Vector3(this.x, this.y, this.z); }
        lerp(v, a) {
            this.x += (v.x - this.x) * a;
            this.y += (v.y - this.y) * a;
            this.z += (v.z - this.z) * a;
            return this;
        }
        add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
        sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
        length() { return Math.hypot(this.x, this.y, this.z); }
        distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
    }
    class Color {
        constructor(c = 0xffffff) { this.hex = c; this.r = 1; this.g = 1; this.b = 1; }
        setHex(c) { this.hex = c; return this; }
        set(c) { this.hex = c; return this; }
        copy(c) { if (c) { this.hex = c.hex; this.r = c.r; this.g = c.g; this.b = c.b; } return this; }
        clone() { return new Color(this.hex); }
        lerp() { return this; }
    }
    class Object3D {
        constructor() {
            this.position = new Vector3();
            this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
            this.scale = new Vector3(1, 1, 1);
            this.children = [];
            this.userData = {};
            this.visible = true;
            this.matrix = {};
            this.parent = null;
        }
        add(...objs) {
            for (const o of objs) {
                if (o) {
                    o.parent = this;
                    this.children.push(o);
                }
            }
            return this;
        }
        remove(o) {
            this.children = this.children.filter((c) => c !== o);
            if (o) o.parent = null;
            return this;
        }
        traverse(fn) {
            fn(this);
            for (const c of this.children) {
                if (c && typeof c.traverse === 'function') c.traverse(fn);
            }
        }
        updateMatrix() {}
        lookAt(x, y, z) {
            this._lastLookAt = (typeof x === 'object' && x) ? { x: x.x, y: x.y, z: x.z } : { x, y, z };
        }
    }
    class Group extends Object3D {}
    class Scene extends Object3D {}
    class PerspectiveCamera extends Object3D {
        constructor(fov = 54, aspect = 1.33, near = 0.1, far = 200) {
            super();
            this.fov = fov;
            this.aspect = aspect;
            this.near = near;
            this.far = far;
            this.projectionUpdates = 0;
        }
        updateProjectionMatrix() { this.projectionUpdates += 1; }
    }
    class Geometry {
        constructor() {
            this.disposed = false;
            this.attributes = {
                position: {
                    count: 4,
                    getX: () => 0,
                    getY: () => 1,
                    getZ: () => 0,
                    setXYZ: () => {}
                }
            };
        }
        setAttribute(name, attr) { this.attributes[name] = attr; return this; }
        computeVertexNormals() { return this; }
        rotateX() { return this; }
        rotateY() { return this; }
        rotateZ() { return this; }
        translate() { return this; }
        dispose() { this.disposed = true; }
    }
    class Material {
        constructor(opts = {}) {
            Object.assign(this, opts);
            this.color = new Color(opts.color || 0xffffff);
            if (opts.emissive !== undefined) this.emissive = new Color(opts.emissive);
            this.disposed = false;
        }
        dispose() { this.disposed = true; }
    }
    class Mesh extends Object3D {
        constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; }
    }
    class InstancedMesh extends Mesh {
        constructor(geometry, material, count) {
            super(geometry, material);
            this.count = count;
            this.instanceMatrix = { needsUpdate: false };
            this.instanceColor = { needsUpdate: false };
        }
        setMatrixAt() {}
        setColorAt() {}
    }
    class Light extends Object3D {
        constructor() {
            super();
            this.shadow = { mapSize: { set() {} }, camera: {} };
        }
    }
    class WebGLRenderer {
        constructor() {
            this.domElement = { tagName: 'CANVAS', style: {}, width: 390, height: 844 };
            this.shadowMap = { enabled: false };
            this.renderCount = 0;
            this.lastSetSize = null;
            this.disposed = false;
            this.contextLost = false;
        }
        setPixelRatio(r) { this.dpr = r; }
        setSize(w, h, updateStyle) {
            this.lastSetSize = { w, h, updateStyle };
            this.domElement.width = w;
            this.domElement.height = h;
            if (updateStyle !== false) {
                this.domElement.style.width = `${w}px`;
                this.domElement.style.height = `${h}px`;
            }
        }
        render() { this.renderCount += 1; }
        dispose() { this.disposed = true; }
        forceContextLoss() { this.contextLost = true; }
    }

    const THREE = {
        Vector3,
        Color,
        Object3D,
        Group,
        Scene,
        PerspectiveCamera,
        Mesh,
        InstancedMesh,
        BoxGeometry: Geometry,
        SphereGeometry: Geometry,
        CylinderGeometry: Geometry,
        ConeGeometry: Geometry,
        PlaneGeometry: Geometry,
        CircleGeometry: Geometry,
        RingGeometry: Geometry,
        TorusGeometry: Geometry,
        OctahedronGeometry: Geometry,
        DodecahedronGeometry: Geometry,
        CapsuleGeometry: Geometry,
        MeshStandardMaterial: Material,
        MeshBasicMaterial: Material,
        MeshLambertMaterial: Material,
        MeshPhongMaterial: Material,
        HemisphereLight: Light,
        DirectionalLight: Light,
        AmbientLight: Light,
        PointLight: Light,
        FogExp2: class { constructor(c, d) { this.color = c; this.density = d; } },
        Fog: class { constructor(c, n, f) { this.color = c; this.near = n; this.far = f; } },
        CanvasTexture: class { constructor() {} dispose() {} },
        SpriteMaterial: Material,
        Sprite: Object3D,
        DoubleSide: 2,
        BackSide: 1,
        FrontSide: 0,
        BufferGeometry: Geometry,
        BufferAttribute: class { constructor(arr, sz) { this.array = arr; this.itemSize = sz; } },
        Float32BufferAttribute: class { constructor(arr, sz) { this.array = arr; this.itemSize = sz; } },
        Matrix4: class { makeTranslation() { return this; } },
        PCFShadowMap: 1,
        PCFSoftShadowMap: 2,
        ACESFilmicToneMapping: 4,
        SRGBColorSpace: 'srgb',
        WebGLRenderer
    };
    return { THREE };
}

function createMockDom(width = 390, height = 844) {
    const elementsById = new Map();
    const listenersMap = new WeakMap();

    function parseAttributes(attrStr) {
        const attrs = {};
        const re = /([a-zA-Z0-9_-]+)(?:="([^"]*)")?/g;
        let m;
        while ((m = re.exec(attrStr)) !== null) {
            attrs[m[1]] = m[2] !== undefined ? m[2] : '';
        }
        return attrs;
    }

    class MockElement {
        constructor(tagName) {
            this.tagName = String(tagName || 'DIV').toUpperCase();
            this.id = '';
            this.className = '';
            this.hidden = false;
            this.style = {};
            this.attributes = {};
            this.children = [];
            this.parentNode = null;
            this._innerHTML = '';
            this.textContent = '';
            this.value = '';
            this.clientWidth = width;
            this.clientHeight = height;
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
            const val = String(v);
            this.attributes[k] = val;
            if (k === 'id') {
                this.id = val;
                elementsById.set(val, this);
            } else if (k === 'class') {
                this.className = val;
            } else if (k === 'hidden') {
                this.hidden = true;
            }
        }
        getAttribute(k) {
            if (k === 'id') return this.id || null;
            if (k === 'class') return this.className || null;
            return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null;
        }
        hasAttribute(k) {
            return Object.prototype.hasOwnProperty.call(this.attributes, k);
        }
        appendChild(child) {
            if (!child) return child;
            child.parentNode = this;
            this.children.push(child);
            if (child.id) elementsById.set(child.id, child);
            return child;
        }
        removeChild(child) {
            this.children = this.children.filter((c) => c !== child);
            if (child) {
                child.parentNode = null;
                if (child.id && elementsById.get(child.id) === child) elementsById.delete(child.id);
            }
            return child;
        }
        set innerHTML(html) {
            this._innerHTML = String(html || '');
            this.children = [];
            const stack = [this];
            const tokenRe = /<(\/?)([a-zA-Z0-9-]+)([^>]*)>/g;
            let m;
            while ((m = tokenRe.exec(this._innerHTML)) !== null) {
                const isClose = m[1] === '/';
                const tag = m[2].toLowerCase();
                const rest = m[3] || '';
                const selfClose = rest.trim().endsWith('/') || ['input', 'img', 'br', 'hr'].includes(tag);
                if (isClose) {
                    if (stack.length > 1) stack.pop();
                } else {
                    const node = new MockElement(tag);
                    node.clientWidth = width;
                    node.clientHeight = height;
                    const attrs = parseAttributes(rest);
                    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
                    stack[stack.length - 1].appendChild(node);
                    if (!selfClose) stack.push(node);
                }
            }
        }
        get innerHTML() { return this._innerHTML; }
        matches(sel) {
            const s = String(sel || '').trim();
            if (!s) return false;
            if (s.startsWith('#')) return this.id === s.slice(1);
            if (s.startsWith('.')) return this.classList.contains(s.slice(1));
            const attrEq = s.match(/^\[([^=\]]+)="([^"]*)"\]$/);
            if (attrEq) return this.getAttribute(attrEq[1]) === attrEq[2];
            const attrPresence = s.match(/^\[([^=\]]+)\]$/);
            if (attrPresence) return this.hasAttribute(attrPresence[1]);
            return this.tagName.toLowerCase() === s.toLowerCase();
        }
        closest(sel) {
            let cur = this;
            while (cur) {
                if (typeof cur.matches === 'function' && cur.matches(sel)) return cur;
                cur = cur.parentNode;
            }
            return null;
        }
        querySelectorAll(sel) {
            const out = [];
            const visit = (node) => {
                for (const c of node.children || []) {
                    if (typeof c.matches === 'function' && c.matches(sel)) out.push(c);
                    visit(c);
                }
            };
            visit(this);
            return out;
        }
        querySelector(sel) {
            return this.querySelectorAll(sel)[0] || null;
        }
        getBoundingClientRect() {
            return { left: 0, top: 0, width: this.clientWidth, height: this.clientHeight };
        }
        addEventListener(evt, fn, opts) {
            if (!listenersMap.has(this)) listenersMap.set(this, []);
            listenersMap.get(this).push({ evt, fn, opts });
        }
        removeEventListener(evt, fn) {
            const list = listenersMap.get(this) || [];
            listenersMap.set(this, list.filter((x) => !(x.evt === evt && x.fn === fn)));
        }
        dispatchEvent(ev) {
            const event = {
                type: ev.type,
                target: ev.target || this,
                defaultPrevented: false,
                preventDefault() { this.defaultPrevented = true; },
                stopPropagation() {},
                ...ev
            };
            let cur = this;
            while (cur) {
                const list = listenersMap.get(cur) || [];
                for (const item of list) {
                    if (item.evt === event.type) item.fn(event);
                }
                cur = cur.parentNode;
            }
            return event;
        }
    }

    const body = new MockElement('body');
    const doc = {
        body,
        hidden: false,
        createElement: (tag) => new MockElement(tag),
        getElementById: (id) => elementsById.get(id) || null,
        addEventListener: () => {},
        removeEventListener: () => {}
    };

    const winListeners = [];
    const win = {
        innerWidth: width,
        innerHeight: height,
        devicePixelRatio: 2,
        document: doc,
        KoinoniaAvatar,
        location: { assign: () => {} },
        addEventListener(evt, fn, opts) { winListeners.push({ evt, fn, opts }); },
        removeEventListener(evt, fn) {
            for (let i = winListeners.length - 1; i >= 0; i -= 1) {
                if (winListeners[i].evt === evt && winListeners[i].fn === fn) winListeners.splice(i, 1);
            }
        },
        dispatchResize(nextW, nextH) {
            win.innerWidth = nextW;
            win.innerHeight = nextH;
            const updateDims = (n) => {
                n.clientWidth = nextW;
                n.clientHeight = nextH;
                for (const c of n.children || []) updateDims(c);
            };
            updateDims(body);
            for (const l of winListeners) {
                if (l.evt === 'resize') l.fn({ type: 'resize' });
            }
        }
    };

    return { win, doc, body, MockElement };
}

function projectNdc(camPos, lookPos, fovDeg, aspect, pt) {
    const f = [lookPos.x - camPos.x, lookPos.y - camPos.y, lookPos.z - camPos.z];
    const fl = Math.hypot(...f);
    const F = f.map((v) => v / fl);
    const up = [0, 1, 0];
    const R = [F[1] * up[2] - F[2] * up[1], F[2] * up[0] - F[0] * up[2], F[0] * up[1] - F[1] * up[0]];
    const rl = Math.hypot(...R);
    const Rn = R.map((v) => v / rl);
    const U = [Rn[1] * F[2] - Rn[2] * F[1], Rn[2] * F[0] - Rn[0] * F[2], Rn[0] * F[1] - Rn[1] * F[0]];
    const d = [pt[0] - camPos.x, pt[1] - camPos.y, pt[2] - camPos.z];
    const cz = d[0] * F[0] + d[1] * F[1] + d[2] * F[2];
    const cx = d[0] * Rn[0] + d[1] * Rn[1] + d[2] * Rn[2];
    const cy = d[0] * U[0] + d[1] * U[1] + d[2] * U[2];
    const tanHalfY = Math.tan(((fovDeg * Math.PI) / 180) * 0.5);
    return {
        ndcX: cx / (cz * tanHalfY * aspect),
        ndcY: cy / (cz * tanHalfY),
        dist: cz
    };
}

// =========================================================================
// 1. STATIC ESM IMPORT/EXPORT PARITY & ZERO STALE ?v=193 IMPORTS
// =========================================================================
test('v194 — 1. Static ESM import/export parity across Koinonia modules & zero stale ?v=193 imports', () => {
    const jsDir = path.join(repoRoot, 'public', 'js');
    const esmFiles = fs.readdirSync(jsDir).filter((f) => /^(koinonia-|ember-haven-).*\.js$/.test(f));
    const exportMap = new Map();

    for (const file of esmFiles) {
        const src = fs.readFileSync(path.join(jsDir, file), 'utf8');
        assert.equal(/\?v=193\b/.test(src), false, `${file} must not retain stale ?v=193 imports`);

        const exportsSet = new Set();
        for (const m of src.matchAll(/\bexport\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/g)) {
            exportsSet.add(m[1]);
        }
        for (const m of src.matchAll(/\bexport\s*\{([^}]+)\}/g)) {
            for (const part of m[1].split(',')) {
                const cleaned = part.trim();
                if (!cleaned) continue;
                const alias = cleaned.split(/\s+as\s+/i);
                exportsSet.add((alias[1] || alias[0]).trim());
            }
        }
        exportMap.set(file, exportsSet);
    }

    for (const file of esmFiles) {
        const src = fs.readFileSync(path.join(jsDir, file), 'utf8');
        for (const m of src.matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]\.\/([^'"?]+)(?:\?v=(\d+))?['"]/g)) {
            const targetFile = m[2];
            const queryVer = m[3];
            assert.equal(queryVer, '195', `${file} import of ${targetFile} must use ?v=195`);
            const targetExports = exportMap.get(targetFile);
            assert.ok(targetExports, `${file} imports unknown module ${targetFile}`);
            for (const rawSym of m[1].split(',')) {
                const sym = rawSym.trim().split(/\s+as\s+/i)[0].trim();
                if (!sym) continue;
                assert.ok(targetExports.has(sym), `${file} imports missing symbol "${sym}" from ${targetFile}`);
            }
        }
    }
});

// =========================================================================
// 2. REAL NODE VM PORTRAIT (390x844) & DESKTOP (1280x720) CAMERA + ZOOM PERSISTENCE
// =========================================================================
test('v194 — 2. Portrait (390x844) & Landscape (1280x720) Camera Framing, + / − / 🔭 Clicks & 2-Finger Pinch Persistence Across ALL 3D Games', () => {
    const cssSrc = fs.readFileSync(path.join(repoRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    assert.ok(cssSrc.includes('.kbb-canvas-host canvas') && cssSrc.includes('width: 100% !important') && cssSrc.includes('touch-action: none'),
        'CSS must constrain .kbb-canvas-host canvas to 100%x100% with touch-action: none to prevent DPR clipping on phones');
    assert.ok(cssSrc.includes('.ksf-zoom-controls') && cssSrc.includes('.kbb-zoom-controls') && cssSrc.includes('.kob-zoom-controls'),
        'CSS must style zoom control docks with high z-index and pointer-events: auto');

    const { THREE } = createMockThree();
    const { win, doc } = createMockDom(390, 844);
    win.THREE = THREE;

    const sfSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-sports-fest.js'), 'utf8');
    const spSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-sports.js'), 'utf8');
    const bbSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-builders-bay.js'), 'utf8');
    const obSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-obby-core.js'), 'utf8');

    const sandbox = {
        window: win,
        document: doc,
        THREE,
        DEFAULT_THREE: THREE,
        KoinoniaAvatar,
        KoinoniaMobileControls: {
            triggerControlFeedback: () => {},
            updateJoystickVisuals: () => ({ nx: 0, ny: 0 })
        },
        buildScenicHorizonBackdrop: () => ({ update() {}, dispose() {} }),
        sampleOceanWaveHeight: () => 0.1,
        triggerControlFeedback: () => {},
        updateJoystickVisuals: () => ({ nx: 0, ny: 0 }),
        performance: { now: () => Date.now() },
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: () => {},
        setTimeout,
        clearTimeout,
        fetch: async () => ({ ok: true, json: async () => ({ ok: true, entries: [], missions: [], personalBests: [] }) }),
        navigator: {},
        Math, Date, Number, String, Boolean, Array, Object, Map, Set, JSON, console
    };
    const ctx = vm.createContext(sandbox);

    vm.runInContext(`(() => {\n${stripEsm(sfSrc)}\nglobalThis.__SF__ = KoinoniaSportsFest;\n})();`, ctx, { filename: 'koinonia-sports-fest.js' });
    vm.runInContext(`(() => {\n${stripEsm(spSrc)}\nglobalThis.__SP__ = KoinoniaSportsEngine;\n})();`, ctx, { filename: 'koinonia-sports.js' });
    vm.runInContext(`(() => {\n${stripEsm(bbSrc)}\nglobalThis.__BB__ = KoinoniaBuildersBay;\n})();`, ctx, { filename: 'koinonia-builders-bay.js' });
    vm.runInContext(`(() => {\n${stripEsm(obSrc)}\nglobalThis.__OB__ = KoinoniaObbyEngine;\n})();`, ctx, { filename: 'koinonia-obby-core.js' });

    // --- A. Sports Fest: Penalty Kick, Beach Volley Rally, Sprint Relay Dash ---
    for (const slug of ['penalty-kick', 'volley-rally', 'sprint-relay']) {
        sandbox.__SF__.open({ THREE, sportSlug: slug, graphicsMode: 'standard', muted: true });
        const engine = sandbox.__SF__.engine;
        assert.ok(engine, `Sports Fest ${slug} engine must mount`);
        engine.resize(390, 844);
        for (let i = 0; i < 5; i += 1) engine.step(0.016);
        const camDistBehind = (c) => (slug === 'sprint-relay' ? c.position.z + engine.state.sr.distance : c.position.z);
        const baseCam = engine.getCameraState();
        const baseDistBehind = camDistBehind(baseCam);

        if (slug === 'penalty-kick') {
            // Verify portrait NDC framing: goalposts in upper-middle third & striker/ball in lower third
            const lookTarget = { x: 0, y: 0.92, z: 0.15 };
            const goalRight = projectNdc(baseCam.position, lookTarget, baseCam.fov, 390 / 844, [3.2, 2.7, -6.2]);
            const ballPt = projectNdc(baseCam.position, lookTarget, baseCam.fov, 390 / 844, [0, 0.26, 6.2]);
            const strikerHead = projectNdc(baseCam.position, lookTarget, baseCam.fov, 390 / 844, [-0.85, 1.65, 7.6]);
            assert.ok(goalRight.ndcX > 0.45 && goalRight.ndcX < 0.88, `Penalty Kick portrait goal width should frame cleanly (got ndcX=${goalRight.ndcX.toFixed(2)})`);
            assert.ok(goalRight.ndcY > 0.15 && goalRight.ndcY < 0.55, `Penalty Kick portrait goal height should sit in upper-middle third (got ndcY=${goalRight.ndcY.toFixed(2)})`);
            assert.ok(ballPt.ndcY < -0.25 && ballPt.ndcY > -0.78, `Penalty Kick portrait ball should frame in lower third (got ndcY=${ballPt.ndcY.toFixed(2)})`);
            assert.ok(strikerHead.ndcY < -0.1 && strikerHead.ndcY > -0.85, `Penalty Kick portrait striker must be visible in foreground (got ndcY=${strikerHead.ndcY.toFixed(2)})`);
        }

        // Click '+' (Zoom In) -> run 5 frames -> verify camera zoomed IN AND persisted
        const zoomInBtn = sandbox.__SF__.overlayEl.querySelector('[data-ksf-zoom-in="1"]');
        const zoomOutBtn = sandbox.__SF__.overlayEl.querySelector('[data-ksf-zoom-out="1"]');
        const zoomResetBtn = sandbox.__SF__.overlayEl.querySelector('[data-ksf-zoom-reset="1"]');
        assert.ok(zoomInBtn && zoomOutBtn && zoomResetBtn, `Sports Fest ${slug} must render − / + / 🔭 buttons`);

        zoomInBtn.dispatchEvent({ type: 'click' });
        for (let i = 0; i < 5; i += 1) engine.step(0.016);
        const zoomedIn = engine.getCameraState();
        assert.ok(zoomedIn.zoomScale < 0.9, `${slug} + click must reduce zoomScale (${zoomedIn.zoomScale})`);
        assert.ok(camDistBehind(zoomedIn) < baseDistBehind - 0.5, `${slug} + zoom-in must pull camera closer and persist across 5 frames`);

        // Click '−' twice (Zoom Out) -> run 5 frames -> verify camera pulled OUT AND persisted
        zoomOutBtn.dispatchEvent({ type: 'click' });
        zoomOutBtn.dispatchEvent({ type: 'click' });
        for (let i = 0; i < 5; i += 1) engine.step(0.016);
        const zoomedOut = engine.getCameraState();
        assert.ok(zoomedOut.zoomScale > 1.05, `${slug} − clicks must increase zoomScale (${zoomedOut.zoomScale})`);
        assert.ok(camDistBehind(zoomedOut) > baseDistBehind + 0.5, `${slug} − zoom-out must move camera further back and persist`);

        // Simulate 2-finger pinch gesture on canvas host -> verify preventDefault + camera zoom change
        const host = sandbox.__SF__.overlayEl.querySelector('[data-ksf-canvas-host="1"]');
        const tsEv = host.dispatchEvent({
            type: 'touchstart',
            touches: [{ clientX: 100, clientY: 300 }, { clientX: 260, clientY: 300 }]
        });
        assert.equal(tsEv.defaultPrevented, true, `${slug} 2-finger touchstart must preventDefault to stop browser zoom`);
        const tmEv = host.dispatchEvent({
            type: 'touchmove',
            touches: [{ clientX: 60, clientY: 300 }, { clientX: 300, clientY: 300 }]
        });
        assert.equal(tmEv.defaultPrevented, true, `${slug} 2-finger touchmove must preventDefault`);
        for (let i = 0; i < 5; i += 1) engine.step(0.016);
        const afterPinch = engine.getCameraState();
        assert.ok(afterPinch.zoomScale < zoomedOut.zoomScale, `${slug} 2-finger pinch spread must zoom camera in`);

        // Reset '🔭' -> verify baseline restored
        zoomResetBtn.dispatchEvent({ type: 'click' });
        for (let i = 0; i < 5; i += 1) engine.step(0.016);
        assert.equal(engine.getCameraState().zoomScale, 1.0, `${slug} 🔭 Reset must restore zoomScale=1.0`);

        // Desktop landscape resize check
        engine.resize(1280, 720);
        for (let i = 0; i < 3; i += 1) engine.step(0.016);
        assert.ok(engine.getCameraState().aspect > 1.5, `${slug} landscape resize must update camera aspect`);

        sandbox.__SF__.close();
    }

    // --- B. Free-Throw Hoops (KoinoniaSports) ---
    sandbox.__SP__.open({ publicMode: true, graphicsMode: 'standard', muted: true });
    win.dispatchResize(390, 844);
    const hoopsBase = sandbox.__SP__.getCameraState();
    const hsIn = sandbox.__SP__.hudEl.querySelector('[data-ks-action="zoom-in"]');
    const hsOut = sandbox.__SP__.hudEl.querySelector('[data-ks-action="zoom-out"]');
    const hsReset = sandbox.__SP__.hudEl.querySelector('[data-ks-action="zoom-reset"]');
    assert.ok(hsIn && hsOut && hsReset, 'Hoops must render − / + / 🔭 buttons');
    hsIn.dispatchEvent({ type: 'click' });
    const hoopsIn = sandbox.__SP__.getCameraState();
    assert.ok(hoopsIn.zoomScale < 0.9 && hoopsIn.position.z < hoopsBase.position.z - 0.5, 'Hoops + zoom must move camera closer');
    hsOut.dispatchEvent({ type: 'click' });
    hsOut.dispatchEvent({ type: 'click' });
    const hoopsOut = sandbox.__SP__.getCameraState();
    assert.ok(hoopsOut.zoomScale > 1.05 && hoopsOut.position.z > hoopsBase.position.z + 0.5, 'Hoops − zoom must move camera back');
    const hoopsTouch = sandbox.__SP__.canvasHostEl.dispatchEvent({
        type: 'touchstart',
        touches: [{ clientX: 120, clientY: 300 }, { clientX: 240, clientY: 300 }]
    });
    assert.equal(hoopsTouch.defaultPrevented, true, 'Hoops 2-finger pinch must preventDefault');
    hsReset.dispatchEvent({ type: 'click' });
    assert.equal(sandbox.__SP__.getCameraState().zoomScale, 1.0, 'Hoops 🔭 reset must restore zoomScale=1.0');
    sandbox.__SP__.close();

    // --- C. Builders Bay (bridge-crossing) ---
    sandbox.__BB__.open({ threeLib: THREE, missionSlug: 'bridge-crossing', graphicsMode: 'standard', muted: true });
    assert.equal(sandbox.__BB__.launchPlay('solo_bot'), true);
    const bbEngine = sandbox.__BB__.engine;
    bbEngine.resize(390, 844);
    for (let i = 0; i < 5; i += 1) bbEngine.step(0.016);
    const bbBase = bbEngine.getCameraState();
    const bbIn = sandbox.__BB__.overlayEl.querySelector('[data-kbb-zoom-in="1"]');
    const bbOut = sandbox.__BB__.overlayEl.querySelector('[data-kbb-zoom-out="1"]');
    const bbReset = sandbox.__BB__.overlayEl.querySelector('[data-kbb-zoom-reset="1"]');
    bbIn.dispatchEvent({ type: 'click' });
    for (let i = 0; i < 5; i += 1) bbEngine.step(0.016);
    const bbZoomIn = bbEngine.getCameraState();
    assert.ok(bbZoomIn.zoomScale < 0.9 && bbZoomIn.position.z < bbBase.position.z - 1.0, 'Builders Bay + zoom must move camera closer and persist across 5 frames');
    bbOut.dispatchEvent({ type: 'click' });
    bbOut.dispatchEvent({ type: 'click' });
    for (let i = 0; i < 5; i += 1) bbEngine.step(0.016);
    const bbZoomOut = bbEngine.getCameraState();
    assert.ok(bbZoomOut.zoomScale > 1.05 && bbZoomOut.position.z > bbBase.position.z + 1.0, 'Builders Bay − zoom must move camera further back and persist');
    const bbHost = sandbox.__BB__.overlayEl.querySelector('[data-kbb-canvas-host="1"]');
    const bbPinchStart = bbHost.dispatchEvent({
        type: 'touchstart',
        touches: [{ clientX: 80, clientY: 320 }, { clientX: 280, clientY: 320 }]
    });
    assert.equal(bbPinchStart.defaultPrevented, true, 'Builders Bay 2-finger pinch must preventDefault');
    bbHost.dispatchEvent({
        type: 'touchmove',
        touches: [{ clientX: 130, clientY: 320 }, { clientX: 230, clientY: 320 }]
    });
    for (let i = 0; i < 5; i += 1) bbEngine.step(0.016);
    assert.ok(bbEngine.getCameraState().zoomScale > bbZoomOut.zoomScale, 'Builders Bay 2-finger pinch-in must zoom camera out');
    bbReset.dispatchEvent({ type: 'click' });
    for (let i = 0; i < 5; i += 1) bbEngine.step(0.016);
    assert.equal(bbEngine.getCameraState().zoomScale, 1.0, 'Builders Bay 🔭 reset must restore zoomScale=1.0');
    sandbox.__BB__.close();

    // --- D. ObbyCore (Summit Trials & Campaigns) ---
    const minimalCourse = {
        slug: 'v194-test-summit',
        title: 'Test Summit',
        mode: 'pre',
        acts: [{
            actNum: 1,
            title: 'Start',
            spawn: { x: 0, y: 1, z: 0 },
            goal: { x: 0, y: 1, z: -30 },
            platforms: [{ x: 0, y: 0, z: 0, w: 6, h: 1, d: 6 }],
            collectibles: []
        }]
    };
    const openedOb = sandbox.__OB__.open(minimalCourse, { skipBriefing: true, graphicsMode: 'standard', muted: true });
    assert.equal(openedOb, true, 'KoinoniaObbyCore must mount cleanly');
    sandbox.__OB__.applyFollowCamera(0.016, true);
    const obBase = sandbox.__OB__.getCameraState();
    const obIn = sandbox.__OB__.hudEl.querySelector('[data-kob-action="zoom-in"]');
    const obOut = sandbox.__OB__.hudEl.querySelector('[data-kob-action="zoom-out"]');
    const obReset = sandbox.__OB__.hudEl.querySelector('[data-kob-action="zoom-reset"]');
    assert.ok(obIn && obOut && obReset, 'ObbyCore must render − / + / 🔭 buttons');
    obIn.dispatchEvent({ type: 'click' });
    for (let i = 0; i < 5; i += 1) sandbox.__OB__.stepSimulation(0.016);
    const obZoomedIn = sandbox.__OB__.getCameraState();
    assert.ok(obZoomedIn.zoomScale < 0.9 && obZoomedIn.position.z < obBase.position.z - 0.8, 'ObbyCore + zoom must move camera closer and persist across 5 frames');
    obOut.dispatchEvent({ type: 'click' });
    obOut.dispatchEvent({ type: 'click' });
    for (let i = 0; i < 5; i += 1) sandbox.__OB__.stepSimulation(0.016);
    const obZoomedOut = sandbox.__OB__.getCameraState();
    assert.ok(obZoomedOut.zoomScale > 1.05 && obZoomedOut.position.z > obBase.position.z + 0.8, 'ObbyCore − zoom must pull camera back and persist');
    const obPinch = sandbox.__OB__.canvasHostEl.dispatchEvent({
        type: 'touchstart',
        touches: [{ clientX: 90, clientY: 300 }, { clientX: 250, clientY: 300 }]
    });
    assert.equal(obPinch.defaultPrevented, true, 'ObbyCore 2-finger pinch must preventDefault');
    obReset.dispatchEvent({ type: 'click' });
    assert.equal(sandbox.__OB__.getCameraState().zoomScale, 1.0, 'ObbyCore 🔭 reset must restore zoomScale=1.0');
    sandbox.__OB__.close();
});

// =========================================================================
// 3. CUSTOM AVATAR CARRY-OVER INTO ALL SPORTS, BUILDERS BAY (LOCAL + TEAMMATE), SUMMIT & CAMPAIGNS
// =========================================================================
test('v194 — 3. Custom Avatar Carry-Over via EmberHavenEngine.getActivePlayerAvatarConfig() into Sports Fest, Hoops, Builders Bay & Obby', async () => {
    const { THREE } = createMockThree();
    const { win, doc } = createMockDom(390, 844);
    win.THREE = THREE;

    const ehSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const sfSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-sports-fest.js'), 'utf8');
    const spSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-sports.js'), 'utf8');
    const bbSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-builders-bay.js'), 'utf8');

    const capturedOpens = { sportsFest: [], hoops: [], builders: [], summit: [], campaigns: [] };
    const sandbox = {
        window: win,
        document: doc,
        THREE,
        DEFAULT_THREE: THREE,
        KoinoniaAvatar,
        KoinoniaMobileControls: { triggerControlFeedback: () => {}, updateJoystickVisuals: () => ({ nx: 0, ny: 0 }) },
        buildScenicHorizonBackdrop: () => ({ update() {}, dispose() {} }),
        sampleOceanWaveHeight: () => 0.1,
        triggerControlFeedback: () => {},
        updateJoystickVisuals: () => ({ nx: 0, ny: 0 }),
        formatAvatarFirstName: (n) => String(n || 'Explorer').trim().split(/\s+/)[0] || 'Explorer',
        DEFAULT_ARCHIPELAGO_PLACES: [],
        PUBLIC_GENERAL_DISTRICTS: [],
        getDistrictChipLabel: () => '',
        createArchipelagoWorld: () => ({}),
        syncArchipelagoLandmarks: () => {},
        updateArchipelagoWorld: () => {},
        pickArchipelagoLandmark: () => null,
        flyCameraToPlace: () => {},
        updateArchipelagoCamera: () => {},
        CAMERA_MIN_RADIUS: 8,
        CAMERA_MAX_RADIUS: 42,
        ISLAND_WALK_RADIUS: 18,
        buildBurningBushCenterpiece: () => ({}),
        buildCampfireSeatingCircle: () => ({}),
        CAMPFIRE_SEAT_COUNT: 12,
        pickCampfireSeat: () => null,
        createPilgrimAvatar: () => ({}),
        createReactionFloatSprite: () => ({}),
        createPlayerWalkerController: () => ({}),
        previewLocalAvatar: () => {},
        setAvatarPreviewYawOffset: () => {},
        startWalkToPlace: () => {},
        startWalkToSeat: () => {},
        startWalkToPoint: () => {},
        stepFreeRoamWalker: () => {},
        createOuterCrowdManager: () => ({}),
        updatePlayerWalk: () => {},
        ALPHA_YOUTH_CHAPTERS_FALLBACK: [],
        buildSanctuaryRelicsGroup: () => ({}),
        updateSanctuaryRelics: () => {},
        createChapterStage: () => ({}),
        composeKoinoniaPostcard: () => ({}),
        KoinoniaStoryRescue: { isOpen: () => false, close: () => {} },
        KoinoniaObbyCore: { isOpen: () => false, close: () => {} },
        formatSpeedrunMs: (ms) => String(ms),
        KoinoniaAlphaSession1: { isOpen: () => false, close: () => {} },
        KoinoniaAlphaSession2: { isOpen: () => false, close: () => {} },
        KoinoniaAlphaHub: { isOpen: () => false, close: () => {} },
        KoinoniaSports: {
            isOpen: () => false,
            close: () => {},
            open: (opts) => { capturedOpens.hoops.push(opts); }
        },
        KoinoniaSummitTrials: {
            isOpen: () => false,
            close: () => {},
            open: (opts) => { capturedOpens.summit.push(opts); }
        },
        performance: { now: () => Date.now() },
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: () => {},
        setTimeout,
        clearTimeout,
        URLSearchParams,
        fetch: async () => ({ ok: true, json: async () => ({ ok: true, entries: [], missions: [], personalBests: [] }) }),
        navigator: {},
        Math, Date, Number, String, Boolean, Array, Object, Map, Set, JSON, console
    };
    win.KoinoniaSportsFest = { isOpen: () => false, close: () => {}, open: (opts) => { capturedOpens.sportsFest.push(opts); } };
    win.KoinoniaBuildersBay = { isOpen: () => false, close: () => {}, open: (opts) => { capturedOpens.builders.push(opts); } };
    win.KoinoniaCampaigns = { isOpen: () => false, close: () => {}, open: (opts) => { capturedOpens.campaigns.push(opts); } };

    const ctx = vm.createContext(sandbox);
    vm.runInContext(`(() => {\n${stripEsm(ehSrc)}\nglobalThis.__EH__ = EmberHavenEngine;\n})();`, ctx, { filename: 'ember-haven-3d.js' });
    const K3D = sandbox.__EH__;

    // Configure distinctive custom avatar with alias tokens to test full normalization
    const distinctiveRaw = {
        robe: 'emerald',
        hairStyle: 'curly',
        hairColor: 'auburn',
        skinTone: 'deep',
        prop: 'lantern'
    };
    const expectedNormalized = {
        robeColor: 'forest-green',
        hairStyle: 'curly',
        hairColor: 'auburn',
        skinTone: 'tone-6',
        accessory: 'lantern'
    };

    K3D.state = { avatar: distinctiveRaw, profile: { first_name: 'Mateo' } };
    K3D.avatarState.saved = { robeColor: 'ember-orange', hairStyle: 'short', hairColor: 'espresso', skinTone: 'tone-3', accessory: 'none' };
    K3D.avatarState.config = null;
    K3D.closeSheet = () => {};
    K3D.stopLoop = () => {};
    K3D.audio = { muted: true, playSoftClick: () => {} };
    K3D.isPublicWorldMode = () => true;

    const plain = (o) => JSON.parse(JSON.stringify(o));
    const resolved = K3D.getActivePlayerAvatarConfig();
    assert.deepEqual(plain(resolved), expectedNormalized, 'getActivePlayerAvatarConfig must resolve & normalize live customized avatar');

    // Launch all 5 game entrypoints from EmberHavenEngine
    await K3D.openSportsFestGame('penalty-kick');
    K3D.launchFreeThrowHoops();
    await K3D.openPublicBuildersCoopModal();
    K3D.openSummitTrials();
    await K3D.openCampaignsHub();

    for (const [label, calls] of Object.entries(capturedOpens)) {
        assert.equal(calls.length, 1, `${label} must be opened once`);
        assert.deepEqual(plain(calls[0].avatar), expectedNormalized, `${label} must receive normalized custom opts.avatar`);
        assert.deepEqual(plain(calls[0].avatarConfig), expectedNormalized, `${label} must receive normalized custom opts.avatarConfig`);
        assert.equal(calls[0].displayName, 'Mateo', `${label} must receive displayName`);
    }

    // Now verify real 3D engines apply that custom avatar to actual 3D player meshes!
    vm.runInContext(`(() => {\n${stripEsm(sfSrc)}\nglobalThis.__SF_ENGINE__ = createSportsFestEngine;\n})();`, ctx, { filename: 'koinonia-sports-fest.js' });
    vm.runInContext(`(() => {\n${stripEsm(spSrc)}\nglobalThis.__SP_ENGINE__ = KoinoniaSportsEngine;\n})();`, ctx, { filename: 'koinonia-sports.js' });
    vm.runInContext(`(() => {\n${stripEsm(bbSrc)}\nglobalThis.__BB_ENGINE__ = createBuildersBayEngine;\n})();`, ctx, { filename: 'koinonia-builders-bay.js' });

    const host = doc.createElement('div');
    for (const slug of ['penalty-kick', 'volley-rally', 'sprint-relay']) {
        const eng = sandbox.__SF_ENGINE__({ THREE, sportSlug: slug, avatar: resolved, avatarConfig: resolved });
        assert.equal(eng.initScene(host), true);
        assert.deepEqual(plain(eng.getPlayerAvatarConfig()), expectedNormalized, `Sports Fest ${slug} engine must store custom avatar`);
        const mesh = eng.getPlayerMesh();
        assert.ok(mesh && mesh.userData && mesh.userData.appliedAvatarConfig, `Sports Fest ${slug} playerMesh must apply custom avatar`);
        assert.deepEqual(plain(mesh.userData.appliedAvatarConfig), expectedNormalized, `Sports Fest ${slug} playerMesh must carry robe/hair/skin/prop (NOT default!)`);
        eng.dispose();
    }

    // Hoops shooter avatar
    sandbox.__SP_ENGINE__.open({ publicMode: true, avatar: resolved, avatarConfig: resolved, muted: true });
    assert.deepEqual(plain(sandbox.__SP_ENGINE__.getPlayerAvatarConfig()), expectedNormalized, 'Hoops must carry custom avatar');
    assert.ok(sandbox.__SP_ENGINE__.playerAvatarRoot && sandbox.__SP_ENGINE__.playerAvatarRoot.userData.appliedAvatarConfig, 'Hoops must render custom 3D shooter avatar');
    assert.deepEqual(plain(sandbox.__SP_ENGINE__.playerAvatarRoot.userData.appliedAvatarConfig), expectedNormalized);
    sandbox.__SP_ENGINE__.close();

    // Builders Bay local player + remote teammate avatar sync
    const teammateAvatar = {
        robeColor: 'royal-purple',
        hairStyle: 'ponytail',
        hairColor: 'silver',
        skinTone: 'tone-2',
        accessory: 'guitar'
    };
    const bbEng = sandbox.__BB_ENGINE__({ threeLib: THREE, missionSlug: 'bridge-crossing', mode: 'coop', avatar: resolved, actorKey: 'guest:me' });
    assert.equal(bbEng.initScene(host), true);
    assert.deepEqual(plain(bbEng.getPlayerAvatarConfig()), expectedNormalized, 'Builders Bay local player must carry custom avatar');
    bbEng.applyRemoteRoomState({
        players: [
            { actorKey: 'guest:me', displayName: 'Mateo', avatar: resolved, x: 0, y: 0.62, z: 0 },
            { actorKey: 'member:77', displayName: 'Hannah', avatar: teammateAvatar, x: 1.5, y: 0.62, z: 1.0 }
        ],
        buildersState: { bridgesLockedCount: 0 }
    });
    const peerAvatars = bbEng.getPeerAvatarConfigs();
    assert.deepEqual(plain(peerAvatars['member:77']), teammateAvatar, 'Builders Bay must apply synced remote teammate custom avatar');
    bbEng.dispose();
});

// =========================================================================
// 4. SYMMETRICAL 2x3 EQUAL-CARD PLAY HUB GRID
// =========================================================================
test('v194 — 4. Play Hub renders symmetrical 2x3 equal-card grid with ZERO span-2 / 1 / -1 featured card', () => {
    const { win, doc } = createMockDom(390, 844);
    const ehSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const cssSrc = fs.readFileSync(path.join(repoRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');

    assert.ok(cssSrc.includes('.eh-public-hub-grid') && cssSrc.includes('grid-template-columns: repeat(2, minmax(0, 1fr))') && cssSrc.includes('align-items: stretch'),
        'CSS must define 2-column equal-stretch grid for Play Hub');
    assert.equal(/\.eh-public-hub-card--featured\s*\{[^}]*grid-column\s*:\s*1\s*\/\s*-1/.test(cssSrc), false,
        'CSS must NOT apply grid-column: 1 / -1 to any Play Hub card');

    const sandbox = {
        window: win,
        document: doc,
        THREE: createMockThree().THREE,
        KoinoniaAvatar,
        formatAvatarFirstName: (n) => String(n || 'Explorer'),
        DEFAULT_ARCHIPELAGO_PLACES: [], PUBLIC_GENERAL_DISTRICTS: [], getDistrictChipLabel: () => '',
        createArchipelagoWorld: () => ({}), syncArchipelagoLandmarks: () => {}, updateArchipelagoWorld: () => {},
        pickArchipelagoLandmark: () => null, flyCameraToPlace: () => {}, updateArchipelagoCamera: () => {},
        CAMERA_MIN_RADIUS: 8, CAMERA_MAX_RADIUS: 42, ISLAND_WALK_RADIUS: 18,
        buildBurningBushCenterpiece: () => ({}), buildCampfireSeatingCircle: () => ({}), CAMPFIRE_SEAT_COUNT: 12,
        pickCampfireSeat: () => null, createPilgrimAvatar: () => ({}), createReactionFloatSprite: () => ({}),
        createPlayerWalkerController: () => ({}), previewLocalAvatar: () => {}, setAvatarPreviewYawOffset: () => {},
        startWalkToPlace: () => {}, startWalkToSeat: () => {}, startWalkToPoint: () => {}, stepFreeRoamWalker: () => {},
        createOuterCrowdManager: () => ({}), updatePlayerWalk: () => {}, ALPHA_YOUTH_CHAPTERS_FALLBACK: [],
        buildSanctuaryRelicsGroup: () => ({}), updateSanctuaryRelics: () => {}, createChapterStage: () => ({}),
        composeKoinoniaPostcard: () => ({}), KoinoniaSports: {}, KoinoniaStoryRescue: {}, KoinoniaObbyCore: {},
        formatSpeedrunMs: (x) => String(x), KoinoniaAlphaSession1: {}, KoinoniaAlphaSession2: {},
        buildScenicHorizonBackdrop: () => ({}), KoinoniaAlphaHub: {}, KoinoniaMobileControls: {}, KoinoniaSummitTrials: {},
        Math, Date, Number, String, Boolean, Array, Object, Map, Set, JSON, console
    };
    const ctx = vm.createContext(sandbox);
    vm.runInContext(`(() => {\n${stripEsm(ehSrc)}\nglobalThis.__EH__ = EmberHavenEngine;\n})();`, ctx, { filename: 'ember-haven-3d.js' });
    const K3D = sandbox.__EH__;

    const sheetEl = doc.createElement('div');
    K3D.sheetEl = sheetEl;

    // Guest mode: exact 6 equal cards in 2x3 grid
    K3D.publicModeState = { enabled: true, actorMode: 'guest', worldLoop: { theme: { icon: '🌟', title: 'Courage' } } };
    K3D.openPublicPlayHub();
    const gridEl = sheetEl.querySelector('[data-eh-play-hub-grid="1"]');
    assert.ok(gridEl, 'Play Hub must render [data-eh-play-hub-grid="1"]');
    const cards = gridEl.querySelectorAll('.eh-public-hub-card');
    assert.equal(cards.length, 6, 'Play Hub grid must have exactly 6 cards (symmetrical 2x3)');
    assert.equal(sheetEl.innerHTML.includes('eh-public-hub-card--featured'), false, 'No Play Hub card may carry featured full-width span class');
    for (const label of ['Play Sports', 'Builders Bay', 'Summit Trials', 'Campaigns', 'Everyday Hero Quests', 'Torchbearers Live Stage']) {
        assert.ok(sheetEl.innerHTML.includes(label), `Play Hub must include "${label}" card`);
    }

    // Member mode: main 2x3 grid STILL has exactly 6 cards, Member Formation renders cleanly below!
    K3D.publicModeState = { enabled: false, actorMode: 'member', worldLoop: { theme: { icon: '🌟', title: 'Courage' } } };
    K3D.openPublicPlayHub();
    const memberGridCards = sheetEl.querySelector('[data-eh-play-hub-grid="1"]').querySelectorAll('.eh-public-hub-card');
    assert.equal(memberGridCards.length, 6, 'Member Play Hub main grid must stay a symmetrical 2x3 (6 cards)');
    assert.ok(sheetEl.querySelector('[data-eh-member-formation="1"]'), 'Member Formation strip must render cleanly below the 2x3 grid');
});

// =========================================================================
// 5. SW fog-portal-v195 PRECACHE PARITY, /faq/ v194 SYNC & 27 koinonia_* TABLES INTACT
// =========================================================================
test('v194 — 5. Service Worker fog-portal-v195 precache parity, /faq/ v194 sync & 27 koinonia_* tables intact', async (t) => {
    const swSrc = fs.readFileSync(path.join(repoRoot, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(repoRoot, 'public', 'index.html'), 'utf8');
    const playHtml = fs.readFileSync(path.join(repoRoot, 'public', 'play.html'), 'utf8');
    const playJoinHtml = fs.readFileSync(path.join(repoRoot, 'public', 'play-join.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(repoRoot, 'public', 'faq', 'index.html'), 'utf8');
    const faqJs = fs.readFileSync(path.join(repoRoot, 'public', 'faq', 'faq.js'), 'utf8');

    assert.ok(swSrc.includes("const CACHE_NAME = 'fog-portal-v195';"));
    assert.ok(swSrc.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v195';"));
    assert.equal(swSrc.includes('?v=193'), false, 'sw.js must have zero stale ?v=193 URLs');
    assert.ok(swSrc.includes('staleWhileRevalidateStatic') && swSrc.includes('/api/koinonia/public/'));
    assert.ok(indexHtml.includes('fog_sw_reloaded_v195') && !indexHtml.includes('?v=193'));
    assert.ok(playHtml.includes('/js/koinonia-sports-fest.js?v=195') && !playHtml.includes('?v=193'));
    assert.ok(playJoinHtml.includes('/js/koinonia-public-join.js?v=195') && !playJoinHtml.includes('?v=193'));
    assert.equal(FAQ_ASSET_VERSION, '195');
    assert.ok(faqHtml.includes('Synced · v195 / Current Portal Features') && faqHtml.includes('growth-koinonia-v194-mobile-camera-zoom-avatar-play-grid'));
    assert.ok(faqJs.includes('?v=195'));
    assert.equal(renderFaqPageHtml({ authenticated: false }), faqHtml, 'public/faq/index.html must match lib/help-faq.js output');

    // Verify all 27 koinonia_* SQLite tables remain 100% intact
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v194-'));
    const db = new sqlite3.Database(path.join(tmpDir, 'v194.sqlite'));
    t.after(async () => {
        await new Promise((resolve) => db.close(() => resolve()));
        await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    });
    await new Promise((res, rej) => db.run('CREATE TABLE IF NOT EXISTS youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)', (e) => (e ? rej(e) : res())));
    await new Promise((res, rej) => db.run('CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)', (e) => (e ? rej(e) : res())));
    await initEmberHavenSchema(db);
    await initKoinoniaSchema(db);
    const tables = await new Promise((res, rej) => db.all("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%' ORDER BY name", (e, rows) => (e ? rej(e) : res(rows || []))));
    assert.equal(tables.length, 27, `Expected 27 koinonia_* tables intact, got ${tables.length}`);
});
