'use strict';

/**
 * FOG Portal v192 — Koinonia Polish & Variety Upgrade
 * test/v192-play-hub-fixes-live-stage-and-distinct-summit-worlds.test.js
 *
 * Covers:
 * 1. Static ES Module Import/Export Verification across public/js/koinonia-*.js & ember-haven-3d.js
 *    + play.html / index.html script tag checks (?v=192)
 * 2. CRITICAL Real DOM Click-Through Verification (Play Hub -> Play Sports Hub -> All 4 Broken Games):
 *    - openPublicPlayHub() consolidates all 4 sports under 1 "🏅 Play Sports" card (5 clean public cards)
 *    - Delegated click on "🏅 Play Sports" opens Sports Fest Hub showing all 4 sports
 *    - Delegated clicks on Futsal Penalty Kick, Beach Volley Rally, Sprint Relay Dash, and Builders Bay
 *      each invoke their real launcher and mount visible full-screen overlays on document.body!
 * 3. Warm, Parent-Friendly Torchbearers Live Stage:
 *    - "About Torchbearers & Parent Info" transparency panel (Who We Are, What Happens, For Parents)
 *    - Calm optional invitation copy + preserved /play/join?return=/play&event=<id> routing
 * 4. Real Node VM 3D Verification for All 3 Distinct Summit Worlds:
 *    - sky-ridge-run (Alpine Cliff Zig-Zag + Wind Gusts + 2.0s zero-fall stability)
 *    - harbor-crane-gauntlet (Playable Sailboat Regatta + 6 Buoy Gates + live waves + 2.0s sailing)
 *    - starlight-spire-climb (Open-Map Courtyard Explorer + 3 Sky Lantern Switches -> Spire Skybridge)
 *    - Clean dispose() & forceContextLoss() + zero "undefined" HUD across all 3 worlds
 * 5. Parity: fog-portal-v192 SW precache, /faq/ v192 visible sync, and 26 koinonia_* tables intact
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
    return new Promise((resolve) => db.close(() => resolve()));
}

function createMockThree() {
    class Vector3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        clone() { return new Vector3(this.x, this.y, this.z); }
        lerp(v, a) {
            this.x += (v.x - this.x) * a;
            this.y += (v.y - this.y) * a;
            this.z += (v.z - this.z) * a;
            return this;
        }
    }
    class Euler {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    }
    class Color {
        constructor(v = 0xffffff) { this.hex = v; }
        setHex(v) { this.hex = v; return this; }
        copy(c) { this.hex = c.hex; return this; }
        lerp() { return this; }
    }
    class Object3D {
        constructor() {
            this.position = new Vector3();
            this.rotation = new Euler();
            this.scale = new Vector3(1, 1, 1);
            this.children = [];
            this.visible = true;
            this.matrix = {};
            this.userData = {};
        }
        add(...objs) { for (const o of objs) { if (o) this.children.push(o); } return this; }
        remove(o) { this.children = this.children.filter((c) => c !== o); }
        updateMatrix() {}
        lookAt() {}
        traverse(fn) {
            fn(this);
            for (const c of this.children) {
                if (c && typeof c.traverse === 'function') c.traverse(fn);
            }
        }
    }
    class Scene extends Object3D { constructor() { super(); this.background = null; this.fog = null; } }
    class Group extends Object3D {}
    class Disposable {
        constructor() { this.disposed = false; }
        dispose() { this.disposed = true; }
    }
    class Geometry extends Disposable {
        constructor(...args) {
            super();
            this.args = args;
            this.attributes = {
                position: {
                    count: 9,
                    needsUpdate: false,
                    getX: (i) => ((i % 3) - 1) * 10,
                    getY: (i) => (Math.floor(i / 3) - 1) * 10,
                    setZ: () => {}
                }
            };
        }
        setAttribute() {}
        computeVertexNormals() {}
    }
    class Material extends Disposable {
        constructor(opts = {}) {
            super();
            Object.assign(this, opts);
            this.color = new Color(opts.color || 0xffffff);
        }
    }
    class Mesh extends Object3D {
        constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; }
    }
    class InstancedMesh extends Mesh {
        constructor(geometry, material, count) {
            super(geometry, material);
            this.count = count;
            this.instanceMatrix = { needsUpdate: false };
            this._matrices = new Array(count);
        }
        setMatrixAt(i, m) { this._matrices[i] = m; }
    }
    class PerspectiveCamera extends Object3D {
        constructor(fov, aspect, near, far) {
            super();
            this.fov = fov; this.aspect = aspect; this.near = near; this.far = far;
        }
        updateProjectionMatrix() {}
    }
    class FogExp2 { constructor(c, d) { this.color = c; this.density = d; } }
    class CanvasTexture extends Disposable { constructor(canvas) { super(); this.canvas = canvas; } }

    const rendererLog = { disposed: 0, contextLost: 0, renders: 0 };
    class WebGLRenderer {
        constructor(opts = {}) {
            this.opts = opts;
            this.domElement = { tagName: 'CANVAS', style: {} };
            this.shadowMap = { enabled: false, type: null };
            this.width = 0;
            this.height = 0;
        }
        setPixelRatio(r) { this.pixelRatio = r; }
        setSize(w, h) { this.width = w; this.height = h; }
        render() { rendererLog.renders += 1; }
        dispose() { rendererLog.disposed += 1; }
        forceContextLoss() { rendererLog.contextLost += 1; }
    }

    return {
        THREE: {
            Vector3,
            Euler,
            Color,
            Object3D,
            Scene,
            Group,
            Mesh,
            InstancedMesh,
            PerspectiveCamera,
            FogExp2,
            CanvasTexture,
            WebGLRenderer,
            BufferGeometry: Geometry,
            BufferAttribute: class { constructor(arr, itemSize) { this.array = arr; this.itemSize = itemSize; this.count = arr.length / itemSize; } },
            BoxGeometry: Geometry,
            CylinderGeometry: Geometry,
            SphereGeometry: Geometry,
            ConeGeometry: Geometry,
            TorusGeometry: Geometry,
            RingGeometry: Geometry,
            CircleGeometry: Geometry,
            PlaneGeometry: Geometry,
            OctahedronGeometry: Geometry,
            MeshStandardMaterial: Material,
            MeshBasicMaterial: Material,
            HemisphereLight: Object3D,
            DirectionalLight: Object3D,
            DoubleSide: 2,
            PCFSoftShadowMap: 2,
            SRGBColorSpace: 'srgb'
        },
        rendererLog
    };
}

/**
 * Lightweight DOM with real attribute parsing for <button ...>, closest('[attr]'),
 * and bubbling click event dispatch so real delegated handlers execute end-to-end!
 */
function createInteractiveDom() {
    class MiniEl {
        constructor(tagName = 'DIV') {
            this.tagName = String(tagName || 'DIV').toUpperCase();
            this.id = '';
            this.className = '';
            this.hidden = false;
            this.style = {};
            this.attrs = new Map();
            this.children = [];
            this.parentNode = null;
            this.listeners = new Map();
            this._innerHTML = '';
            this._textContent = '';
            this.clientWidth = 800;
            this.clientHeight = 600;
        }
        setAttribute(k, v) {
            const val = String(v);
            this.attrs.set(k, val);
            if (k === 'id') this.id = val;
            if (k === 'class') this.className = val;
        }
        getAttribute(k) {
            if (k === 'id' && this.id) return this.id;
            if (k === 'class' && this.className) return this.className;
            return this.attrs.has(k) ? this.attrs.get(k) : null;
        }
        appendChild(child) {
            if (child) {
                child.parentNode = this;
                this.children.push(child);
            }
            return child;
        }
        removeChild(child) {
            this.children = this.children.filter((c) => c !== child);
            if (child) child.parentNode = null;
            return child;
        }
        addEventListener(evt, fn) {
            if (!this.listeners.has(evt)) this.listeners.set(evt, []);
            this.listeners.get(evt).push(fn);
        }
        removeEventListener(evt, fn) {
            const list = this.listeners.get(evt);
            if (list) this.listeners.set(evt, list.filter((f) => f !== fn));
        }
        dispatchEvent(evt) {
            const event = { target: this, currentTarget: this, preventDefault() {}, stopPropagation() {}, ...evt };
            let cur = this;
            while (cur) {
                event.currentTarget = cur;
                const list = cur.listeners.get(event.type) || [];
                for (const fn of list) fn(event);
                cur = cur.parentNode;
            }
        }
        matches(sel) {
            const s = String(sel || '').trim();
            if (s.startsWith('#')) return this.id === s.slice(1);
            const attrEq = s.match(/^\[([a-z0-9_-]+)="([^"]*)"\]$/i);
            if (attrEq) return this.getAttribute(attrEq[1]) === attrEq[2];
            const attrHas = s.match(/^\[([a-z0-9_-]+)\]$/i);
            if (attrHas) return this.getAttribute(attrHas[1]) !== null;
            return false;
        }
        closest(sel) {
            let cur = this;
            while (cur) {
                if (typeof cur.matches === 'function' && cur.matches(sel)) return cur;
                cur = cur.parentNode;
            }
            return null;
        }
        get innerHTML() { return this._innerHTML; }
        set innerHTML(val) {
            this._innerHTML = String(val == null ? '' : val);
            this.children = [];
            // Hydrate interactive <button>, <a>, <span>, and <div data-*> elements for real DOM queries & click dispatch
            const tagRegex = /<(button|a|span|div)\s+([^>]*?)>/gi;
            let m;
            while ((m = tagRegex.exec(this._innerHTML)) !== null) {
                const tag = m[1];
                const rawAttrs = m[2];
                if (!/data-|id=/.test(rawAttrs)) continue;
                const node = new MiniEl(tag);
                const attrRegex = /([a-z0-9_-]+)="([^"]*)"/gi;
                let am;
                while ((am = attrRegex.exec(rawAttrs)) !== null) {
                    node.setAttribute(am[1], am[2]);
                }
                if (tag.toLowerCase() === 'span') {
                    const closeIdx = this._innerHTML.indexOf('</span>', tagRegex.lastIndex);
                    if (closeIdx !== -1) {
                        node._textContent = this._innerHTML.slice(tagRegex.lastIndex, closeIdx).replace(/<[^>]+>/g, '');
                    }
                }
                this.appendChild(node);
            }
        }
        get textContent() { return this._textContent; }
        set textContent(v) { this._textContent = String(v == null ? '' : v); }
        querySelector(sel) {
            for (const c of this.children) {
                if (c.matches && c.matches(sel)) return c;
                const deep = c.querySelector ? c.querySelector(sel) : null;
                if (deep) return deep;
            }
            return null;
        }
        querySelectorAll(sel) {
            const out = [];
            for (const c of this.children) {
                if (c.matches && c.matches(sel)) out.push(c);
                if (c.querySelectorAll) out.push(...c.querySelectorAll(sel));
            }
            return out;
        }
        getBoundingClientRect() { return { left: 0, top: 0, width: 120, height: 120 }; }
    }

    const body = new MiniEl('body');
    const docListeners = new Map();
    const doc = {
        body,
        hidden: false,
        addEventListener(evt, fn) {
            if (!docListeners.has(evt)) docListeners.set(evt, []);
            docListeners.get(evt).push(fn);
        },
        removeEventListener(evt, fn) {
            const list = docListeners.get(evt);
            if (list) docListeners.set(evt, list.filter((f) => f !== fn));
        },
        createElement(tag) {
            const el = new MiniEl(tag);
            if (String(tag).toLowerCase() === 'canvas') {
                el.getContext = () => ({
                    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
                    fillRect() {}, strokeRect() {}, fillText() {}
                });
            }
            return el;
        },
        getElementById(id) {
            return body.querySelector(`#${id}`);
        }
    };
    return { doc, body, MiniEl };
}

function stripEsm(src) {
    return src
        .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
        .replace(/^\s*export\s+const\s+/gm, 'const ')
        .replace(/^\s*export\s+function\s+/gm, 'function ')
        .replace(/^\s*export\s+\{[\s\S]*?\};?\s*$/gm, '')
        .replace(/^\s*export\s+default\s+[\s\S]*?;?\s*$/gm, '');
}

// =========================================================================
// 1. STATIC ES MODULE IMPORT/EXPORT INTEGRITY + HTML SCRIPT TAG CHECKS
// =========================================================================
test('v192 — 1. Zero broken ES module named imports across Koinonia JS + play.html/index.html load v192 scripts', () => {
    const playHtml = fs.readFileSync(path.join(repoRoot, 'public', 'play.html'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(repoRoot, 'public', 'index.html'), 'utf8');
    assert.ok(playHtml.includes('/js/koinonia-sports-fest.js?v=192'), 'play.html must load koinonia-sports-fest.js?v=192');
    assert.ok(playHtml.includes('/js/koinonia-builders-bay.js?v=192'), 'play.html must load koinonia-builders-bay.js?v=192');
    assert.ok(indexHtml.includes('/js/koinonia-sports-fest.js?v=192'), 'index.html must load koinonia-sports-fest.js?v=192');
    assert.ok(indexHtml.includes('/js/koinonia-builders-bay.js?v=192'), 'index.html must load koinonia-builders-bay.js?v=192');

    // Audit EVERY named import between local ES modules in public/js/koinonia-*.js and ember-haven-3d.js
    const jsDir = path.join(repoRoot, 'public', 'js');
    const files = fs.readdirSync(jsDir).filter((f) => /^(koinonia-|ember-haven-)/.test(f) && f.endsWith('.js'));
    const exportMap = new Map();

    for (const f of files) {
        const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
        const names = new Set();
        for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/g)) {
            names.add(m[1]);
        }
        for (const m of src.matchAll(/export\s*\{([^}]+)\}/g)) {
            for (const part of m[1].split(',')) {
                const seg = part.trim();
                if (!seg) continue;
                const asMatch = seg.match(/\bas\s+([A-Za-z0-9_$]+)$/);
                names.add(asMatch ? asMatch[1] : seg);
            }
        }
        exportMap.set(f, names);
    }

    for (const f of files) {
        const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
        for (const m of src.matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]\.\/([^'"?]+)(?:\?[^'"]*)?['"]/g)) {
            const targetFile = m[2];
            const targetExports = exportMap.get(targetFile);
            assert.ok(targetExports, `${f} imports from missing local module ${targetFile}`);
            for (const spec of m[1].split(',')) {
                const cleaned = spec.trim();
                if (!cleaned) continue;
                const origName = cleaned.split(/\s+as\s+/)[0].trim();
                assert.ok(
                    targetExports.has(origName),
                    `BROKEN ESM IMPORT: ${f} imports "${origName}" from ./${targetFile}, which only exports: ${Array.from(targetExports).join(', ')}`
                );
            }
        }
    }
});

// =========================================================================
// 2. CRITICAL REAL DOM CLICK-THROUGH: PLAY HUB -> SPORTS HUB -> ALL 4 GAMES
// =========================================================================
test('v192 — 2. Real DOM click-through: Play Hub -> Play Sports Hub -> Penalty Kick, Volley Rally, Sprint Relay & Builders Bay', async () => {
    const { doc } = createInteractiveDom();
    const { THREE } = createMockThree();

    const winListeners = new Map();
    const win = {
        THREE,
        devicePixelRatio: 2,
        innerWidth: 390,
        innerHeight: 844,
        addEventListener(t, fn) {
            if (!winListeners.has(t)) winListeners.set(t, []);
            winListeners.get(t).push(fn);
        },
        removeEventListener(t, fn) {
            const arr = winListeners.get(t);
            if (arr) winListeners.set(t, arr.filter((f) => f !== fn));
        },
        location: { assign() {} },
        localStorage: { getItem: () => null, setItem: () => {} }
    };
    win.window = win;

    const sandbox = {
        window: win,
        document: doc,
        DEFAULT_THREE: THREE,
        THREE,
        buildScenicHorizonBackdrop: () => ({ update() {}, dispose() {} }),
        sampleOceanWaveHeight: () => 0.1,
        triggerControlFeedback: () => {},
        updateJoystickVisuals: () => ({ nx: 0, ny: 0 }),
        KoinoniaMobileControls: null,
        KoinoniaSummitTrials: { open() {}, close() {}, isOpen: () => false },
        KoinoniaSports: { open() {}, close() {}, isOpen: () => false },
        KoinoniaStoryRescue: { open() {}, close() {}, isOpen: () => false },
        KoinoniaObbyCore: { open() {}, close() {}, dispose() {}, isOpen: () => false },
        formatSpeedrunMs: (ms) => String(ms),
        KoinoniaAlphaSession1: {},
        KoinoniaAlphaSession2: {},
        KoinoniaAlphaHub: { open() {}, close() {}, isOpen: () => false },
        ALPHA_YOUTH_CHAPTERS_FALLBACK: [],
        buildSanctuaryRelicsGroup: () => ({}),
        updateSanctuaryRelics: () => {},
        createChapterStage: () => ({}),
        DEFAULT_ARCHIPELAGO_PLACES: [],
        PUBLIC_GENERAL_DISTRICTS: [],
        getDistrictChipLabel: () => '',
        createArchipelagoWorld: () => ({}),
        syncArchipelagoLandmarks: () => {},
        updateArchipelagoWorld: () => {},
        pickArchipelagoLandmark: () => null,
        flyCameraToPlace: () => {},
        updateArchipelagoCamera: () => {},
        CAMERA_MIN_RADIUS: 18,
        CAMERA_MAX_RADIUS: 75,
        ISLAND_WALK_RADIUS: 34,
        formatAvatarFirstName: (s) => String(s || 'Friend').slice(0, 8),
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
        composeKoinoniaPostcard: async () => null,
        fetch: async () => ({ ok: true, json: async () => ({ ok: true, entries: [], personalBests: {} }) }),
        navigator: { clipboard: { writeText: async () => {} } },
        performance: { now: () => Date.now() },
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: () => {},
        setTimeout: () => 0,
        clearTimeout: () => {},
        setInterval: () => 0,
        clearInterval: () => {},
        URLSearchParams,
        encodeURIComponent,
        Math, Date, Number, String, Boolean, Array, Object, Map, Set, JSON, console
    };
    sandbox.globalThis = sandbox;

    // Load real koinonia-sports-fest.js & koinonia-builders-bay.js in isolated ES module IIFE scopes on the shared window
    const sfSrc = `(() => {\n${stripEsm(fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-sports-fest.js'), 'utf8'))}\n})();`;
    const bbSrc = `(() => {\n${stripEsm(fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-builders-bay.js'), 'utf8'))}\n})();`;
    const ctx = vm.createContext(sandbox);
    vm.runInContext(sfSrc, ctx, { filename: 'koinonia-sports-fest.js' });
    vm.runInContext(bbSrc, ctx, { filename: 'koinonia-builders-bay.js' });

    assert.ok(win.KoinoniaSportsFest && typeof win.KoinoniaSportsFest.open === 'function');
    assert.ok(win.KoinoniaBuildersBay && typeof win.KoinoniaBuildersBay.open === 'function');

    // Spy on real launchers while still executing their real open() implementation
    const sportsOpened = [];
    const origSfOpen = win.KoinoniaSportsFest.open;
    win.KoinoniaSportsFest.open = (opts) => {
        sportsOpened.push(opts && opts.sportSlug);
        return origSfOpen({ ...opts, THREE });
    };
    let buildersOpenedCount = 0;
    const origBbOpen = win.KoinoniaBuildersBay.open;
    win.KoinoniaBuildersBay.open = (opts) => {
        buildersOpenedCount += 1;
        return origBbOpen(opts);
    };

    // Load ember-haven-3d.js cleanly into its own module scope on the same shared window
    const ehSrc = `(() => {\n${stripEsm(fs.readFileSync(path.join(repoRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8'))}\nglobalThis.__EH_ENGINE__ = EmberHavenEngine;\n})();`;
    vm.runInContext(ehSrc, ctx, { filename: 'ember-haven-3d.js' });
    const K3D = sandbox.__EH_ENGINE__;
    assert.ok(K3D && typeof K3D.openPublicPlayHub === 'function', 'EmberHavenEngine must be loaded');
    assert.ok(win.Koinonia3D && win.EmberHaven3D && win.Koinonia, 'window.Koinonia / Koinonia3D / EmberHaven3D must be attached');

    // Mount overlayEl + sheetEl + hudEl & bind real delegated click listeners
    const overlayEl = doc.createElement('div');
    overlayEl.id = 'emberHavenOverlay';
    const sheetEl = doc.createElement('div');
    sheetEl.setAttribute('data-eh-sheet', '1');
    const hudEl = doc.createElement('div');
    hudEl.setAttribute('data-eh-hud', '1');
    const canvasHostEl = doc.createElement('div');
    canvasHostEl.setAttribute('data-eh-canvas-host', '1');
    overlayEl.appendChild(canvasHostEl);
    overlayEl.appendChild(hudEl);
    overlayEl.appendChild(sheetEl);
    doc.body.appendChild(overlayEl);

    K3D.overlayEl = overlayEl;
    K3D.canvasHostEl = canvasHostEl;
    K3D.sheetEl = sheetEl;
    K3D.hudEl = hudEl;
    K3D.isOpenFlag = true;
    K3D.publicModeState = { enabled: true, actorMode: 'guest', worldLoop: { theme: { icon: '🌟', title: 'Kindness' } } };
    K3D.audio = { muted: true, playSoftClick() {} };
    K3D.stopLoop = () => {};
    K3D.startLoop = () => {};
    K3D.renderHUD = () => {};
    K3D.bindGlobalListeners();

    // Step A: Open Play Hub -> verify 1 consolidated "🏅 Play Sports" card (5 clean cards, NOT 8!)
    K3D.openPublicPlayHub();
    assert.equal(sheetEl.hidden, false);
    assert.ok(sheetEl.innerHTML.includes('Play Sports'), 'Play Hub must show unified "Play Sports" card');
    assert.equal(sheetEl.querySelectorAll('[data-eh-launch-sport]').length, 0, 'Play Hub must consolidate sports under Play Sports instead of separate top-level cards');
    const playSportsBtn = sheetEl.querySelector('[data-eh-open-sports-hub="1"]');
    assert.ok(playSportsBtn, 'Play Hub must have delegated [data-eh-open-sports-hub="1"] card');

    // Step B: Dispatch real delegated click on "🏅 Play Sports" -> assert Sports Fest Hub renders all 4 sports
    playSportsBtn.dispatchEvent({ type: 'click' });
    assert.ok(sheetEl.innerHTML.includes('Free-Throw Hoops'), 'Sports Hub must list Free-Throw Hoops');
    assert.ok(sheetEl.innerHTML.includes('Futsal Penalty Kick'), 'Sports Hub must list Futsal Penalty Kick');
    assert.ok(sheetEl.innerHTML.includes('Beach Volley Rally'), 'Sports Hub must list Beach Volley Rally');
    assert.ok(sheetEl.innerHTML.includes('Sprint Relay Dash'), 'Sports Hub must list Sprint Relay Dash');
    assert.ok(sheetEl.querySelector('[data-eh-open-public-play="1"]'), 'Sports Hub must have Back to Play button');

    // Step C: Dispatch real delegated clicks on Futsal Penalty Kick, Beach Volley Rally, Sprint Relay Dash
    for (const slug of ['penalty-kick', 'volley-rally', 'sprint-relay']) {
        K3D.openSportsFestHub({ tab: 'sports' });
        const btn = sheetEl.querySelector(`[data-eh-launch-sport="${slug}"]`);
        assert.ok(btn, `Sports Hub must render Play button for ${slug}`);
        btn.dispatchEvent({ type: 'click' });
        await new Promise((r) => setTimeout(r, 10));
        assert.ok(sportsOpened.includes(slug), `Clicking ${slug} must invoke KoinoniaSportsFest.open('${slug}')`);
        const sfOverlay = doc.getElementById('koinoniaSportsFestOverlay');
        assert.ok(sfOverlay && sfOverlay.parentNode === doc.body, `${slug}: #koinoniaSportsFestOverlay must mount visibly under document.body`);
        assert.equal(sfOverlay.hidden, false);
        assert.equal(sfOverlay.style.display, 'flex');
        assert.equal(sfOverlay.style.zIndex, '13380');
        win.KoinoniaSportsFest.close();
    }

    // Step D: Re-open Play Hub & dispatch real delegated click on "⚓ Builders Bay (2–4P Co-Op)"
    K3D.openPublicPlayHub();
    const buildersBtn = sheetEl.querySelector('[data-eh-open-public-coop="1"]');
    assert.ok(buildersBtn, 'Play Hub must render Builders Bay card');
    buildersBtn.dispatchEvent({ type: 'click' });
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(buildersOpenedCount, 1, 'Clicking Builders Bay must invoke KoinoniaBuildersBay.open()');
    const bbOverlay = doc.getElementById('koinoniaBuildersBayOverlay');
    assert.ok(bbOverlay && bbOverlay.parentNode === doc.body, '#koinoniaBuildersBayOverlay must mount visibly under document.body');
    assert.equal(bbOverlay.hidden, false);
    assert.equal(bbOverlay.style.display, 'flex');
    assert.equal(bbOverlay.style.zIndex, '13375');
    win.KoinoniaBuildersBay.close();

    // =========================================================================
    // 3. WARM, PARENT-FRIENDLY TORCHBEARERS LIVE STAGE
    // =========================================================================
    K3D.renderLiveStageModal({
        hasUpcomingEvents: true,
        fetchedAtMs: Date.now(),
        featuredEvent: {
            id: 77,
            title: 'Torchbearers Saturday Hangout',
            eventDate: '2027-01-16',
            eventTime: '3:00 PM',
            locationLabel: 'Fire of God Ministries · Cebu City',
            categoryTag: 'Weekly Gathering',
            descriptionShort: 'Music, group games, snacks & warm community.',
            countdownSeconds: 3600
        },
        events: []
    });
    const stageHtml = sheetEl.innerHTML;
    assert.ok(stageHtml.includes('About Torchbearers &amp; Parent Info'), 'Live Stage must include About Torchbearers & Parent Info panel');
    assert.ok(stageHtml.includes('Who We Are'), 'Live Stage must explain Who We Are');
    assert.ok(stageHtml.includes('What Happens at Gatherings'), 'Live Stage must explain What Happens at Gatherings');
    assert.ok(stageHtml.includes('For Parents &amp; Guardians'), 'Live Stage must include For Parents & Guardians transparency section');
    assert.ok(stageHtml.includes('no pressure'), 'Live Stage intro must emphasize no pressure');
    assert.ok(stageHtml.includes('Interested? Learn How to Join &amp; Save Progress (Optional)'), 'Guest Live Stage CTA must be calm & clearly optional');
    assert.ok(stageHtml.includes('Free · Optional · Bring a friend or parent'), 'Guest CTA must carry subtle free/optional parent-friendly note');
    assert.equal(stageHtml.includes('Get Your VIP Pass'), false, 'Aggressive VIP Pass copy must be replaced');
    assert.ok(stageHtml.includes('/play/join?return=/play&amp;event=77') || stageHtml.includes('/play/join?return=/play&event=77'), 'Must preserve /play/join?return=/play&event= routing');

    K3D.unbindGlobalListeners();
});

// =========================================================================
// 4. REAL NODE VM 3D VERIFICATION FOR ALL 3 DISTINCT SUMMIT TRIAL WORLDS
// =========================================================================
function loadSummitVm() {
    const { THREE, rendererLog } = createMockThree();
    const obbySrc = stripEsm(fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-obby-core.js'), 'utf8'));
    const summitSrc = stripEsm(fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-summit-trials.js'), 'utf8'));
    const { doc } = createInteractiveDom();

    const win = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 2,
        addEventListener() {},
        removeEventListener() {},
        requestAnimationFrame() { return 1; },
        cancelAnimationFrame() {},
        localStorage: { getItem: () => null, setItem: () => {} },
        KoinoniaScenicHorizon: {
            sampleOceanWaveHeight(x, z, t, opts) {
                const amp = (opts && opts.amplitude) || 0.36;
                return Math.sin(x * 0.056 + z * 0.036 + t * 1.08) * (amp * 0.55);
            }
        }
    };
    win.window = win;

    const sandbox = {
        THREE,
        KoinoniaMobileControls: null,
        window: win,
        document: doc,
        performance: { now: () => 1000 },
        localStorage: win.localStorage,
        Math, Number, String, Boolean, Array, Object, Set, Map, Date,
        setTimeout: () => 0,
        clearTimeout: () => {},
        console
    };
    sandbox.globalThis = sandbox;

    vm.runInNewContext(
        `${obbySrc}\n${summitSrc}\nglobalThis.__OUT__ = { KoinoniaObbyEngine, buildSummitObbyCourseDef, SUMMIT_TRIALS_COURSES, SUMMIT_TIERS };`,
        sandbox,
        { filename: 'v192-summit-worlds-vm.js' }
    );
    return { ...sandbox.__OUT__, rendererLog };
}

test('v192 — 4. All 3 distinct playable Summit Trial worlds (Alpine Zig-Zag, Sailboat Regatta, Open-Map Courtyard)', () => {
    const { KoinoniaObbyEngine, buildSummitObbyCourseDef, rendererLog } = loadSummitVm();

    // 4A. WORLD 1: sky-ridge-run (Alpine Cliff Zig-Zag Switchbacks + Wind Gust Corridors)
    const alpineDef = buildSummitObbyCourseDef('sky-ridge-run', 'skilled');
    assert.equal(alpineDef.summitFormat, 'alpine-zigzag');
    assert.equal(KoinoniaObbyEngine.open(alpineDef, { skipBriefing: true }), true);
    const w1 = KoinoniaObbyEngine.world;
    const xs = w1.platforms.map((p) => p.x);
    assert.ok(Math.min(...xs) <= -10 && Math.max(...xs) >= 10, `Alpine zig-zag must sweep widely across X (min=${Math.min(...xs)}, max=${Math.max(...xs)})`);
    assert.ok(w1.windZones.length >= 2, 'Alpine course must include Wind Gust Corridors');
    for (let i = 0; i < 120; i += 1) KoinoniaObbyEngine.stepSimulation(1 / 60);
    assert.equal(KoinoniaObbyEngine.runState.fallsCount, 0, 'Alpine Start Platform must hold player with 0 falls over 2.0s');
    assert.equal(KoinoniaObbyEngine.hudEl.innerHTML.includes('undefined'), false);
    const d1 = rendererLog.disposed;
    const c1 = rendererLog.contextLost;
    KoinoniaObbyEngine.dispose();
    assert.equal(rendererLog.disposed, d1 + 1);
    assert.equal(rendererLog.contextLost, c1 + 1);

    // 4B. WORLD 2: harbor-crane-gauntlet (⛵ Harbor Wave Regatta — Playable Wooden Sailboat!)
    const regattaDef = buildSummitObbyCourseDef('harbor-crane-gauntlet', 'skilled');
    assert.equal(regattaDef.summitFormat, 'sail-regatta');
    assert.ok(regattaDef.title.includes('Harbor Wave Regatta'));
    assert.equal(KoinoniaObbyEngine.open(regattaDef, { skipBriefing: true }), true);
    const w2 = KoinoniaObbyEngine.world;
    assert.ok(w2.sailboatGroup, 'Harbor Wave Regatta must attach playable Wooden Sailboat mesh');
    assert.equal(w2.buoyGates.length, 6, 'Harbor Wave Regatta must place 6 Coastal Buoy Gates');
    assert.ok(w2.windRings.length >= 4, 'Harbor Wave Regatta must place Golden Wind Rings');
    assert.ok(w2.regattaOceanMesh, 'Harbor Wave Regatta must render live animated rolling ocean mesh');

    // Steer forward + right with Wind-Gust Boost over 2.0s (120 ticks) -> advances smoothly over waves with 0 falls!
    KoinoniaObbyEngine.input.joyX = 0.45;
    KoinoniaObbyEngine.input.joyY = -0.9;
    KoinoniaObbyEngine.requestDash();
    for (let i = 0; i < 120; i += 1) KoinoniaObbyEngine.stepSimulation(1 / 60);
    assert.equal(KoinoniaObbyEngine.runState.fallsCount, 0, 'Sailboat Regatta must stay afloat over live waves with 0 void falls');
    assert.ok(w2.playerGroup.position.z < -10, `Sailboat must sail smoothly forward across bay (z=${w2.playerGroup.position.z.toFixed(2)})`);
    assert.ok(w2.playerGroup.position.x > 4, `Sailboat steering must turn across bay (x=${w2.playerGroup.position.x.toFixed(2)})`);
    KoinoniaObbyEngine.updateHudDynamic();
    assert.equal(KoinoniaObbyEngine.hudEl.innerHTML.includes('undefined'), false);
    const d2 = rendererLog.disposed;
    const c2 = rendererLog.contextLost;
    KoinoniaObbyEngine.dispose();
    assert.equal(rendererLog.disposed, d2 + 1);
    assert.equal(rendererLog.contextLost, c2 + 1);

    // 4C. WORLD 3: starlight-spire-climb (🏮 Starlight Courtyard — Open-Map Multi-Route Explorer)
    const courtDef = buildSummitObbyCourseDef('starlight-spire-climb', 'skilled');
    assert.equal(courtDef.summitFormat, 'courtyard-explorer');
    assert.ok(courtDef.title.includes('Starlight Courtyard'));
    assert.equal(KoinoniaObbyEngine.open(courtDef, { skipBriefing: true }), true);
    const w3 = KoinoniaObbyEngine.world;
    const startPlaza = w3.platforms.find((p) => p.id === 'start');
    assert.ok(startPlaza && startPlaza.w >= 14 && startPlaza.d >= 14, 'Starlight Courtyard must start on wide open-roam plaza');
    assert.equal(w3.lanternSwitches.length, 3, 'Starlight Courtyard must have 3 Sky Lantern Switches');
    const spireBridges = w3.platforms.filter((p) => p.isSpireBridge);
    assert.ok(spireBridges.length >= 2 && spireBridges.every((b) => !b.solid), 'Spire Skybridge starts locked before 3 lanterns are lit');

    // 2.0s idle stability on Starlight Fountain Plaza
    for (let i = 0; i < 120; i += 1) KoinoniaObbyEngine.stepSimulation(1 / 60);
    assert.equal(KoinoniaObbyEngine.runState.fallsCount, 0, 'Starlight Courtyard plaza must hold player with 0 falls over 2.0s');

    // Light all 3 Sky Lantern Switches in non-linear order (East -> West -> North) -> progresses 0/3 -> 3/3 & raises Skybridge!
    assert.equal(KoinoniaObbyEngine.runState.lanternsLit, 0);
    KoinoniaObbyEngine.activateLanternSwitch(w3.lanternSwitches[1]); // East
    assert.equal(KoinoniaObbyEngine.runState.lanternsLit, 1);
    KoinoniaObbyEngine.activateLanternSwitch(w3.lanternSwitches[0]); // West
    assert.equal(KoinoniaObbyEngine.runState.lanternsLit, 2);
    KoinoniaObbyEngine.activateLanternSwitch(w3.lanternSwitches[2]); // North
    assert.equal(KoinoniaObbyEngine.runState.lanternsLit, 3);
    assert.ok(spireBridges.every((b) => b.solid && b.mesh.visible), 'Lighting 3/3 Sky Lanterns must raise & solidify Starlight Spire Skybridge');
    const meterNode = KoinoniaObbyEngine.hudEl.querySelector('[data-kob-hud-meter="1"]');
    assert.ok(meterNode && meterNode.textContent.includes('3/3'), `HUD must reflect 3/3 lanterns lit (got "${meterNode && meterNode.textContent}")`);
    assert.equal(KoinoniaObbyEngine.hudEl.innerHTML.includes('undefined'), false);
    const d3 = rendererLog.disposed;
    const c3 = rendererLog.contextLost;
    KoinoniaObbyEngine.dispose();
    assert.equal(rendererLog.disposed, d3 + 1);
    assert.equal(rendererLog.contextLost, c3 + 1);
});

// =========================================================================
// 5. PARITY: fog-portal-v192 SW PRECACHE, /faq/ v192 SYNC & 26 TABLES
// =========================================================================
test('v192 — 5. Service Worker fog-portal-v192 precache, /faq/ v192 sync, and 26 koinonia_* tables intact', async () => {
    const sw = fs.readFileSync(path.join(repoRoot, 'public', 'sw.js'), 'utf8');
    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v192'"));
    assert.ok(sw.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v192'"));
    assert.ok(sw.includes("'/js/koinonia-sports-fest.js?v=192'"));
    assert.ok(sw.includes("'/js/koinonia-builders-bay.js?v=192'"));
    assert.ok(sw.includes('staleWhileRevalidateStatic'));

    assert.equal(FAQ_ASSET_VERSION, '192');
    const faqHtml = fs.readFileSync(path.join(repoRoot, 'public', 'faq', 'index.html'), 'utf8');
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }));
    assert.ok(faqHtml.includes('v192'));
    assert.ok(faqHtml.includes('Play Sports') && faqHtml.includes('Harbor Wave Regatta') && faqHtml.includes('About Torchbearers'));

    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v192-'));
    const db = new sqlite3.Database(path.join(tmpDir, 'test.sqlite'));
    try {
        await runSql(db, 'PRAGMA foreign_keys = ON');
        await runSql(db, 'PRAGMA journal_mode = WAL');
        await runSql(db, `CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)`);
        await runSql(db, `CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL, youth_id INTEGER)`);
        await runSql(db, `CREATE TABLE small_groups (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)`);
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);

        const fkRow = await getSql(db, 'PRAGMA foreign_keys');
        assert.equal(Number(fkRow.foreign_keys), 1);
        const tables = (await allSql(db, `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%'`)).map((r) => r.name);
        assert.equal(tables.length, 26, `Expected 26 koinonia_* tables, found ${tables.length}`);
    } finally {
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});
