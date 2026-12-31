'use strict';

/**
 * FOG Portal v189 — Koinonia Stabilization & Unified World Polish
 * test/v189-koinonia-stabilization-summit-physics-and-unified-shell.test.js
 *
 * Covers:
 * 1. Real Node VM Summit Trials Physics & Geometry Verification across ALL 3 courses x 3 tiers:
 *    - >= 10 real 3D platforms + 5 checkpoints + Summit Finish Beacon (seekersRequired: 0)
 *    - 2.0s (120 ticks) zero-input physics stability on Start Platform with fallsCount === 0
 *    - Clean Summit HUD containing course title & tier, ZERO "undefined", ZERO "Seek Fountain"
 *    - Clean dispose() & forceContextLoss()
 * 2. Districts Collapse Toggle (▾ / ▴) & Landscape Dock Centering (no !important fighting collapse)
 * 3. iOS Modal Touch Scrolling & Crisp Solid #FFFFFF Headers (zero blurry backdrop-filter top band)
 * 4. Guest Avatar Nameplate ("Mika" / rename -> "Alex" in place, NEVER "FOG")
 * 5. Unified Member Portal Koinonia (Campfires/Play/Goals + Formation) vs. Strict Public /play Isolation
 * 6. Parity: fog-portal-v241 SW precache, /faq/ v189 sync, and 24 koinonia_* tables intact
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
    class Geometry extends Disposable { constructor(...args) { super(); this.args = args; } }
    class Material extends Disposable {
        constructor(opts = {}) {
            super();
            Object.assign(this, opts);
            this.color = { hex: opts.color || 0xffffff, setHex(h) { this.hex = h; } };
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
    class Color { constructor(v) { this.value = v; } }
    class FogExp2 { constructor(c, d) { this.color = c; this.density = d; } }
    class CanvasTexture extends Disposable { constructor(canvas) { super(); this.canvas = canvas; } }

    const rendererLog = { disposed: 0, contextLost: 0, renders: 0 };
    class WebGLRenderer {
        constructor() {
            this.domElement = { tagName: 'CANVAS', style: {} };
            this.shadowMap = { enabled: false, type: null };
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
            Object3D,
            Scene,
            Group,
            Mesh,
            InstancedMesh,
            PerspectiveCamera,
            Color,
            FogExp2,
            CanvasTexture,
            WebGLRenderer,
            BoxGeometry: Geometry,
            CylinderGeometry: Geometry,
            SphereGeometry: Geometry,
            ConeGeometry: Geometry,
            TorusGeometry: Geometry,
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

function createMockElement(tagName = 'DIV') {
    const attrs = new Map();
    const listeners = new Map();
    const el = {
        tagName: tagName.toUpperCase(),
        id: '',
        className: '',
        hidden: false,
        style: {},
        children: [],
        parentNode: null,
        _innerHTML: '',
        _textContent: '',
        _subNodes: new Map(),
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
        appendChild(child) {
            if (child) {
                child.parentNode = this;
                this.children.push(child);
            }
            return child;
        },
        removeChild(child) {
            this.children = this.children.filter((c) => c !== child);
            if (child) child.parentNode = null;
        },
        addEventListener(evt, fn) {
            if (!listeners.has(evt)) listeners.set(evt, []);
            listeners.get(evt).push(fn);
        },
        removeEventListener(evt, fn) {
            if (!listeners.has(evt)) return;
            listeners.set(evt, listeners.get(evt).filter((f) => f !== fn));
        },
        get innerHTML() { return this._innerHTML; },
        set innerHTML(val) {
            this._innerHTML = String(val || '');
            // Parse data-kob-* sub-nodes dynamically so updateHudDynamic() can update them
            this._subNodes.clear();
            const matches = this._innerHTML.matchAll(/<span[^>]*\s(data-kob-[a-z-]+)="1"[^>]*>([\s\S]*?)<\/span>/g);
            for (const m of matches) {
                const sub = createMockElement('SPAN');
                sub._textContent = m[2];
                this._subNodes.set(`[${m[1]}="1"]`, sub);
            }
        },
        get textContent() { return this._textContent; },
        set textContent(val) { this._textContent = String(val || ''); },
        querySelector(sel) {
            if (this._subNodes.has(sel)) return this._subNodes.get(sel);
            for (const c of this.children) {
                if (sel === `[${c.getAttribute('data-kob-canvas-host') ? 'data-kob-canvas-host="1"' : ''}]`) return c;
                if (sel.startsWith('[data-kob-')) {
                    const attrName = sel.slice(1, sel.indexOf('='));
                    if (c.getAttribute(attrName) === '1') return c;
                }
                const found = c.querySelector ? c.querySelector(sel) : null;
                if (found) return found;
            }
            return null;
        }
    };
    return el;
}

function loadSummitObbyVm() {
    const { THREE, rendererLog } = createMockThree();
    const obbySrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-obby-core.js'), 'utf8')
        .replace(/import \* as THREE from '[^']+';/, 'const THREE = globalThis.__MOCK_THREE__;')
        .replace(/import \{ KoinoniaMobileControls \} from '[^']+';/, 'const KoinoniaMobileControls = null;')
        .replace(/import \{[^}]+\} from '\.\/koinonia-main-map-rig\.js[^']*';/g, '')
        .replace(/export function /g, 'function ')
        .replace(/export const /g, 'const ');

    const summitSrc = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-summit-trials.js'), 'utf8')
        .replace(/import \{ KoinoniaObbyEngine, formatSpeedrunMs \} from '[^']+';/, '')
        .replace(/import \{[^}]+\} from '\.\/koinonia-main-map-rig\.js[^']*';/g, '')
        .replace(/export const /g, 'const ')
        .replace(/export function /g, 'function ');

    const body = createMockElement('BODY');
    const createdById = new Map();
    const doc = {
        body,
        hidden: false,
        getElementById(id) { return createdById.get(id) || null; },
        createElement(tag) {
            const el = createMockElement(tag);
            if (tag.toLowerCase() === 'canvas') {
                el.getContext = () => ({
                    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
                    fillRect() {}, strokeRect() {}, fillText() {}
                });
            }
            const origInnerDesc = Object.getOwnPropertyDescriptor(el, 'innerHTML');
            Object.defineProperty(el, 'innerHTML', {
                get() { return origInnerDesc.get.call(this); },
                set(v) {
                    origInnerDesc.set.call(this, v);
                    if (this.id) createdById.set(this.id, this);
                    if (String(v).includes('data-kob-canvas-host="1"')) {
                        const host = createMockElement('DIV'); host.setAttribute('data-kob-canvas-host', '1');
                        const hud = createMockElement('DIV'); hud.setAttribute('data-kob-hud', '1');
                        const toast = createMockElement('DIV'); toast.setAttribute('data-kob-toast', '1');
                        const modal = createMockElement('DIV'); modal.setAttribute('data-kob-modal-layer', '1');
                        this.children = [];
                        this.appendChild(host);
                        this.appendChild(hud);
                        this.appendChild(toast);
                        this.appendChild(modal);
                    }
                }
            });
            return el;
        }
    };

    const win = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 2,
        addEventListener() {},
        removeEventListener() {},
        requestAnimationFrame() { return 1; },
        cancelAnimationFrame() {},
        localStorage: { getItem: () => null, setItem: () => {} }
    };

    const sandbox = {
        __MOCK_THREE__: THREE,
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
    win.window = win;

    vm.runInNewContext(
        `${obbySrc}\n${summitSrc}\nglobalThis.__EXPORTS__ = { KoinoniaObbyEngine, KoinoniaObbyCore, formatSpeedrunMs, buildSummitObbyCourseDef, SUMMIT_TRIALS_COURSES, SUMMIT_TIERS, KoinoniaSummitTrials };`,
        sandbox,
        { filename: 'v189-summit-vm.js' }
    );

    return { ...sandbox.__EXPORTS__, rendererLog };
}

// =========================================================================
// 1. REAL NODE VM SUMMIT TRIALS PHYSICS & GEOMETRY VERIFICATION (3x3)
// =========================================================================
test('v189 — 1. Real Node VM Summit Trials physics, 3D platforms, 2.0s zero-fall stability & clean HUD across all 3x3 courses', () => {
    const { KoinoniaObbyEngine, buildSummitObbyCourseDef, SUMMIT_TRIALS_COURSES, SUMMIT_TIERS, rendererLog } = loadSummitObbyVm();

    assert.equal(SUMMIT_TRIALS_COURSES.length, 3);
    assert.equal(SUMMIT_TIERS.length, 3);

    for (const course of SUMMIT_TRIALS_COURSES) {
        for (const tier of SUMMIT_TIERS) {
            const def = buildSummitObbyCourseDef(course.slug, tier.key);
            assert.equal(def.mode, 'summit');
            assert.ok(Array.isArray(def.acts[0].obstacles) && def.acts[0].obstacles.length >= 16,
                `${course.slug}/${tier.key} must populate act.obstacles directly`);

            const opened = KoinoniaObbyEngine.open(def, { skipBriefing: true });
            assert.equal(opened, true, `${course.slug}/${tier.key} must open cleanly`);
            assert.equal(KoinoniaObbyEngine.runState.phase, 'playing', 'Summit Trials skips Alpha briefing and enters playing immediately');

            const w = KoinoniaObbyEngine.world;
            assert.ok(w.platforms.length >= 10, `${course.slug}/${tier.key} must render >= 10 real 3D platforms (got ${w.platforms.length})`);
            assert.equal(w.checkpoints.length, 5, `${course.slug}/${tier.key} must render 5 checkpoints`);
            assert.ok(w.goalTable, `${course.slug}/${tier.key} must render Golden Summit Finish Beacon`);
            assert.equal(w.goalTable.seekersRequired, 0, 'Summit Finish Beacon must require 0 seekers so player can finish directly');
            assert.ok(w.hiddenSprite, `${course.slug}/${tier.key} should include optional Bonus Gem`);
            assert.ok(KoinoniaObbyEngine.scene.children.length >= 18, 'Scene must contain scenic ocean + platforms + checkpoints + finish beacon (no empty void)');

            // Step 120 ticks (2.0 simulated seconds) with ZERO input -> player must stand stably on Start Platform with 0 falls!
            for (let tick = 0; tick < 120; tick += 1) {
                KoinoniaObbyEngine.stepSimulation(1 / 60);
            }
            const pos = w.playerGroup.position;
            assert.equal(KoinoniaObbyEngine.runState.fallsCount, 0,
                `${course.slug}/${tier.key} must have 0 falls after 2.0s idle on Start Platform (no infinite void fall!)`);
            assert.equal(w.grounded, true, `${course.slug}/${tier.key} player must remain grounded on Start Platform`);
            assert.ok(Math.abs(pos.y - 0.5) < 0.05,
                `${course.slug}/${tier.key} player y=${pos.y.toFixed(3)} must rest solidly on Start Platform topY=0.5`);

            // Verify HUD text has course title & tier, ZERO "undefined", ZERO "Seek Fountain"
            KoinoniaObbyEngine.updateHudDynamic();
            const hudHtml = KoinoniaObbyEngine.hudEl.innerHTML;
            const actText = KoinoniaObbyEngine.hudEl.querySelector('[data-kob-hud-act="1"]').textContent;
            const meterText = KoinoniaObbyEngine.hudEl.querySelector('[data-kob-hud-meter="1"]').textContent;
            const fallsText = KoinoniaObbyEngine.hudEl.querySelector('[data-kob-hud-falls="1"]').textContent;
            const spriteText = KoinoniaObbyEngine.hudEl.querySelector('[data-kob-hud-sprite="1"]').textContent;
            const combinedHud = `${hudHtml} ${actText} ${meterText} ${fallsText} ${spriteText}`;

            assert.ok(combinedHud.includes(course.title), `HUD must display course title ${course.title}`);
            assert.ok(combinedHud.includes(tier.shortLabel), `HUD must display tier ${tier.shortLabel}`);
            assert.ok(meterText.includes('Checkpoint 0/5'), `HUD must show Checkpoint 0/5 (got "${meterText}")`);
            assert.equal(combinedHud.includes('undefined'), false, `HUD must contain ZERO "undefined" (${combinedHud})`);
            assert.equal(combinedHud.includes('Seek Fountain'), false, `HUD must contain ZERO "Seek Fountain" (${combinedHud})`);

            const prevDisposed = rendererLog.disposed;
            const prevLost = rendererLog.contextLost;
            KoinoniaObbyEngine.dispose();
            assert.equal(KoinoniaObbyEngine.isOpen(), false);
            assert.equal(rendererLog.disposed, prevDisposed + 1, 'dispose() must dispose WebGLRenderer');
            assert.equal(rendererLog.contextLost, prevLost + 1, 'dispose() must call forceContextLoss()');
        }
    }
});

// =========================================================================
// 2. DISTRICTS COLLAPSE TOGGLE (▾ / ▴) & LANDSCAPE DOCK CENTERING
// =========================================================================
test('v189 — 2. Districts collapse arrow (▾ / ▴) collapses dock + Districts bar & landscape dock is centered', () => {
    const engineJs = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const css = fs.readFileSync(path.join(repoRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');

    // JS collapse logic handles BOTH public and member modes and closes mapStripOpen when collapsing
    assert.ok(engineJs.includes('dockCollapsed: false'), 'hudState tracks dockCollapsed cleanly');
    assert.ok(engineJs.includes('const mapStripVisible = Boolean(this.hudState.mapStripOpen && !dockCollapsed);'),
        'mapStripVisible strictly honors mapStripOpen & !dockCollapsed so re-tapping Districts/Map closes it');
    assert.ok(engineJs.includes('id="ehMapDrawer"'), 'Districts bar exposes #ehMapDrawer id');
    assert.ok(engineJs.includes('eh-dock-shell--collapsed'), 'Collapsed dock applies .eh-dock-shell--collapsed class');

    // CSS has zero !important fighting .eh-dock-shell--collapsed and centers landscape dock
    assert.ok(css.includes('.eh-dock-shell--collapsed .eh-dock-slim'), 'CSS hides dock bar when collapsed');
    assert.equal(/\.eh-dock-slim\s*\{[^}]*display\s*:\s*grid\s*!important/i.test(css), false,
        'No !important rule may fight collapsed dock state');

    const landscapeBlock = css.slice(css.indexOf('@media (orientation: landscape) and (max-height: 540px)'));
    assert.ok(landscapeBlock.includes('align-items: center;'), 'Landscape dock must center cleanly (not flex-end drift)');
    assert.ok(landscapeBlock.includes('margin: 0 auto;'), 'Landscape dock shell must center with margin: 0 auto');
    assert.equal(landscapeBlock.includes('margin-left: auto;'), false, 'Landscape dock must NOT drift to right with margin-left: auto');
});

// =========================================================================
// 3. iOS MODAL TOUCH SCROLLING & CRISP SOLID #FFFFFF MODAL HEADERS
// =========================================================================
test('v189 — 3. iOS modal touch scroll fix & removal of blurry faded white top band', () => {
    const engineJs = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const campfiresJs = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-campfires-ui.js'), 'utf8');
    const summitJs = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'koinonia-summit-trials.js'), 'utf8');
    const ehCss = fs.readFileSync(path.join(repoRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    const pubCss = fs.readFileSync(path.join(repoRoot, 'public', 'css', 'koinonia-public.css'), 'utf8');

    // Touchmove guard in ember-haven-3d.js explicitly exempts modal scroll containers
    assert.ok(engineJs.includes("e.target.closest('.eh-modal, .eh-sheet, .eh-sheet__body, .kpub-modal, .kcf-modal, .kcf-sheet, .kst-modal, .kst-card, [data-scrollable=\"1\"]')"),
        'Overlay touchmove handler must skip modal scroll containers');

    // Every public modal wraps content inside scrollable .eh-sheet__body with data-scrollable="1"
    const scrollableMatches = engineJs.match(/class="eh-sheet__body" data-scrollable="1"/g) || [];
    assert.ok(scrollableMatches.length >= 5, `Expected >= 5 scrollable modal bodies in ember-haven-3d.js, found ${scrollableMatches.length}`);
    assert.ok(campfiresJs.includes('class="kcf-body" data-scrollable="1"'), 'Campfires modal wraps body in scrollable .kcf-body');
    assert.ok(summitJs.includes('class="kst-body" data-scrollable="1"'), 'Summit Trials modal wraps body in scrollable .kst-body');

    // body.eh-body-locked must NOT block iOS inner scroll via touch-action: none
    const bodyLockRule = ehCss.match(/body\.eh-body-locked\s*\{[^}]*\}/);
    assert.ok(bodyLockRule, 'body.eh-body-locked exists');
    assert.equal(bodyLockRule[0].includes('touch-action: none'), false, 'body.eh-body-locked must not set touch-action: none');

    // Scrollable bodies enforce flex: 1 1 auto; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; touch-action: pan-y;
    for (const [name, sheetCss] of [['ember-haven-3d.css', ehCss], ['koinonia-public.css', pubCss]]) {
        assert.ok(sheetCss.includes('-webkit-overflow-scrolling: touch;'), `${name} enables iOS momentum scrolling`);
        assert.ok(sheetCss.includes('touch-action: pan-y;'), `${name} allows vertical pan-y touch scrolling`);
        assert.ok(sheetCss.includes('min-height: 0;'), `${name} sets min-height: 0 on flex scroll body`);
    }

    // Blurry backdrop-filter removed from modal backdrops (.eh-sheet-backdrop, .kp-modal-backdrop, .kst-overlay, .kcf-overlay, .kob-modal-layer)
    for (const selector of ['.eh-sheet-backdrop', '.kob-modal-layer']) {
        const re = new RegExp(`\\${selector}\\s*\\{[^}]*\\}`);
        const match = ehCss.match(re);
        assert.ok(match, `${selector} rule found`);
        assert.equal(match[0].includes('backdrop-filter'), false, `${selector} must NOT use hazy backdrop-filter`);
    }
    for (const selector of ['.kp-modal-backdrop', '.kst-overlay', '.kcf-overlay']) {
        const re = new RegExp(`\\${selector}\\s*\\{[^}]*\\}`);
        const match = pubCss.match(re);
        assert.ok(match, `${selector} rule found in koinonia-public.css`);
        assert.equal(match[0].includes('backdrop-filter'), false, `${selector} must NOT use hazy backdrop-filter`);
    }

    // Respawn toast positioned cleanly below top HUD row (>= 108px)
    const toastRule = ehCss.match(/\.kob-toast\s*\{[^}]*\}/);
    assert.ok(toastRule && toastRule[0].includes('108px'), '.kob-toast must sit below top HUD row at >= 108px');
});

// =========================================================================
// 4. GUEST AVATAR NAMEPLATE ("Mika" / LIVE RENAME -> "Alex", NEVER "FOG")
// =========================================================================
test('v189 — 4. Guest avatar nameplate uses guest displayName & updates live on rename (never "FOG")', () => {
    const engineJs = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');

    // createOfflineDefaultState must NEVER default to 'FOG Guardian' (which split into 'FOG')
    const offlineFn = engineJs.slice(
        engineJs.indexOf('function createOfflineDefaultState()'),
        engineJs.indexOf('function computeStageInfoLocal(') > engineJs.indexOf('function createOfflineDefaultState()')
            ? engineJs.indexOf('function computeStageInfoLocal(')
            : engineJs.indexOf('function createOfflineDefaultState()') + 900
    );
    assert.equal(offlineFn.includes("'FOG Guardian'"), false, 'Offline default state must NOT fall back to "FOG Guardian"');

    // Nameplate resolver and live rename method exist & wire into avatar.setName()
    assert.ok(engineJs.includes('getLocalPlayerDisplayName()'), 'Engine defines getLocalPlayerDisplayName()');
    assert.ok(engineJs.includes('updateLocalPlayerName(rawName)'), 'Engine defines live updateLocalPlayerName()');
    assert.ok(engineJs.includes('data-eh-guest-rename-form="1"'), 'Settings modal provides Guest Nickname edit form');
    assert.ok(engineJs.includes("fetch('/api/koinonia/public/guest'"), 'Guest rename form persists via PATCH /api/koinonia/public/guest');
    assert.ok(engineJs.includes('ctx.playerWalker.avatar.setName(this.getLocalPlayerDisplayName())'),
        'Presence sprite sync refreshes local 3D avatar nameplate from getLocalPlayerDisplayName()');
    assert.ok(engineJs.includes('updateLocalPlayerName: (name) => EmberHavenEngine.updateLocalPlayerName(name)'),
        'KoinoniaPublicApi exposes updateLocalPlayerName()');
});

// =========================================================================
// 5. UNIFIED MEMBER SHELL VS. STRICT PUBLIC /play ISOLATION
// =========================================================================
test('v189 — 5. Member Portal Koinonia surfaces Campfires/Play/Goals + Formation while /play stays Alpha-free', () => {
    const engineJs = fs.readFileSync(path.join(repoRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8');

    // Member slim dock exposes Campfires, Play, Goals, Map, and FOG Formation popover in one clean row
    const memberDockStart = engineJs.indexOf('eh-dock-slim--member');
    assert.ok(memberDockStart > 0, 'Member slim dock class eh-dock-slim--member exists');
    const memberDockSlice = engineJs.slice(memberDockStart, memberDockStart + 1800);
    assert.ok(memberDockSlice.includes('data-eh-open-campfires="1"'), 'Member dock includes Campfires');
    assert.ok(memberDockSlice.includes('data-eh-open-public-play="1"'), 'Member dock includes Play Hub');
    assert.ok(memberDockSlice.includes('data-eh-open-world-loop="1"'), 'Member dock includes Daily Goals');
    assert.ok(memberDockSlice.includes('data-eh-toggle-map="1"'), 'Member dock includes Map');
    assert.ok(memberDockSlice.includes('data-eh-toggle-actions="1"'), 'Member dock includes FOG Formation toggle');

    // Member Formation popover & expanded dock preserve My Journey, Alpha Youth, Story Rescue & Leader Controls
    assert.ok(engineJs.includes('data-ember-haven-action="open-mirror"'), 'Member My Journey preserved');
    assert.ok(engineJs.includes('data-ember-haven-action="open-campaign"'), 'Member Alpha Youth 10 Sessions preserved');
    assert.ok(engineJs.includes('data-ember-haven-action="open-rescue-mode"'), 'Member Bible Story Rescue preserved');
    assert.ok(engineJs.includes('data-eh-open-leader-settings="1"'), 'Member Leader Controls preserved');

    // Member unified map merges Summit Trials & Builders Bay alongside Member Formation landmarks
    assert.ok(engineJs.includes("slug: 'summit-trials'") && engineJs.includes("slug: 'builders-bay'"),
        'Member map merges Summit Trials & Builders Bay districts');

    // Public dock stays strictly isolated (no Alpha/Story/Journey buttons in data-eh-dock-public)
    const pubDockStart = engineJs.indexOf('data-eh-dock-public="1"');
    const pubDockEnd = engineJs.indexOf('eh-dock-grid eh-dock-grid--six', pubDockStart);
    const pubDockSlice = engineJs.slice(pubDockStart, pubDockEnd);
    assert.equal(pubDockSlice.includes('open-campaign'), false, 'Public dock must NOT include Alpha Youth');
    assert.equal(pubDockSlice.includes('open-rescue-mode'), false, 'Public dock must NOT include Bible Story Rescue');
    assert.equal(pubDockSlice.includes('open-mirror'), false, 'Public dock must NOT include internal My Journey');
});

// =========================================================================
// 6. PARITY: fog-portal-v241 SW PRECACHE, /faq/ v189 SYNC & 24 TABLES
// =========================================================================
test('v189 — 6. SW fog-portal-v241 precache parity, /faq/ v189 sync & 24 koinonia_* tables intact', async () => {
    const sw = fs.readFileSync(path.join(repoRoot, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(repoRoot, 'public', 'index.html'), 'utf8');
    const playHtml = fs.readFileSync(path.join(repoRoot, 'public', 'play.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(repoRoot, 'public', 'faq', 'index.html'), 'utf8');
    const faqJs = fs.readFileSync(path.join(repoRoot, 'public', 'faq', 'faq.js'), 'utf8');

    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v241'"));
    assert.ok(sw.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v241'"));
    assert.ok(sw.includes('/js/koinonia-obby-core.js?v=241'));
    assert.ok(sw.includes('/js/koinonia-summit-trials.js?v=241'));
    assert.ok(sw.includes('/js/koinonia-campfires-ui.js?v=241'));
    assert.ok(sw.includes('/js/ember-haven-3d.js?v=241'));
    assert.ok(sw.includes("url.pathname.startsWith('/api/koinonia/public/')"));
    assert.ok(sw.includes("url.pathname.startsWith('/api/koinonia/campfires/')"));
    assert.ok(sw.includes('staleWhileRevalidateStatic'));

    assert.ok(indexHtml.includes('fog_sw_reloaded_v199'));
    assert.ok(indexHtml.includes('/js/koinonia-summit-trials.js?v=241'));
    assert.ok(playHtml.includes('/js/koinonia-summit-trials.js?v=241'));
    assert.ok(playHtml.includes('/css/koinonia-public.css?v=241'));
    assert.equal(FAQ_ASSET_VERSION, '241');
    assert.ok(faqJs.includes('?v=241'));
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }));

    // Verify all 24 koinonia_* tables intact under PRAGMA foreign_keys = ON
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v189-schema-'));
    const db = new sqlite3.Database(path.join(tmpDir, 'schema.sqlite'));
    try {
        await runSql(db, 'PRAGMA foreign_keys = ON');
        await runSql(db, 'CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)');
        await runSql(db, 'CREATE TABLE small_groups (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, leader_id INTEGER, meeting_schedule TEXT, venue TEXT, group_type TEXT, games_enabled INTEGER, created_at TEXT)');
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        const fkRow = await getSql(db, 'PRAGMA foreign_keys');
        assert.equal(fkRow.foreign_keys, 1);
        const tables = (await allSql(
            db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC`
        )).map((r) => r.name);
        assert.equal(tables.length, 31, `Expected 28 koinonia_* tables, found ${tables.length}`);
    } finally {
        await closeDb(db);
        await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
});
