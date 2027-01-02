'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');

function makeVec3(x = 0, y = 0, z = 0) {
    return {
        x, y, z,
        set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; return this; },
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; },
        lerp(v, a) { this.x += (v.x - this.x) * a; this.y += (v.y - this.y) * a; this.z += (v.z - this.z) * a; return this; },
        clone() { return makeVec3(this.x, this.y, this.z); }
    };
}

test('v206 - Obby/Summit/Campaigns Follow+Orbit Camera, Universal Light-Mode HUD & Minimalist Modals', async (t) => {
    const obSrc = fs.readFileSync(path.join(root, 'public/js/koinonia-obby-core.js'), 'utf8').replace(/\r\n/g, '\n');
    const rigSrc = fs.readFileSync(path.join(root, 'public/js/koinonia-main-map-rig.js'), 'utf8').replace(/\r\n/g, '\n');
    const dbSrc = fs.readFileSync(path.join(root, 'public/js/koinonia-dawnbreak-3d.js'), 'utf8');
    const ehSrc = fs.readFileSync(path.join(root, 'public/js/ember-haven-3d.js'), 'utf8');
    const stSrc = fs.readFileSync(path.join(root, 'public/js/koinonia-summit-trials.js'), 'utf8');
    const cpSrc = fs.readFileSync(path.join(root, 'public/js/koinonia-campaigns.js'), 'utf8');
    const css = fs.readFileSync(path.join(root, 'public/css/ember-haven-3d.css'), 'utf8');
    const sw = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');

    await t.test('1. Node VM: Obby/Summit/Campaigns camera follows moving world.pos, rotates 360 deg & preserves pinch zoom', () => {
        const mockThree = { Vector3: function(x, y, z) { return makeVec3(x, y, z); }, Color: function() {}, MathUtils: { clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)) } };
        const sandbox = {
            console, Math, Date, Number, String, Boolean, Array, Object, Set, Map, Float32Array,
            performance: { now: () => Date.now() },
            setTimeout, clearTimeout, requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
            THREE: mockThree, DEFAULT_THREE: mockThree,
            window: { innerWidth: 390, innerHeight: 844, addEventListener() {}, removeEventListener() {} },
            document: { getElementById: () => null, createElement: () => ({ style: {}, setAttribute() {}, addEventListener() {}, removeEventListener() {} }) }
        };
        sandbox.globalThis = sandbox;
        const cleanRig = rigSrc
            .replace(/^import\s+[\s\S]*?;\s*$/gm, '')
            .replace(/^export\s+default\s+[\s\S]*?;\s*$/gm, '')
            .replace(/^export\s+\{[\s\S]*?\};\s*$/gm, '')
            .replace(/\bexport\s+(?=(?:async\s+)?function|const|let|var|class)/g, '');
        vm.runInNewContext(cleanRig + '\nwindow.__RIG__ = { createMainMapCameraRig };', sandbox);
        const rig = sandbox.window.__RIG__.createMainMapCameraRig({ azimuth: 0, elevation: 0.52, radius: 12.2, minRadius: 5.8, maxRadius: 28 });
        const cam = { position: makeVec3(), fov: 58, aspect: 0.5, lookTarget: makeVec3(), lookAt(x, y, z) { this.lookTarget.set(x, y, z); }, updateProjectionMatrix() {} };
        const mockEngine = {
            camera: cam,
            cameraRig: rig,
            cameraZoomScale: 1.0,
            _lastRigTargetRadius: null,
            world: { pos: { x: 14, y: 2, z: -22 }, summitFormat: 'alpine-zigzag' },
            canvasHostEl: { clientWidth: 390, clientHeight: 844 }
        };
        const mRes = obSrc.match(/_resolvePlayerPos\(\)\s*\{[\s\S]*?^    \},/m);
        const mApp = obSrc.match(/applyFollowCamera\(dt = 0\.016, immediate = false\)\s*\{[\s\S]*?^    \},/m);
        assert.ok(mRes && mApp, 'Expected _resolvePlayerPos and applyFollowCamera methods');
        const helperCode = 'const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)); const SCRATCH_CAM_TARGET = { set() {} }; const SCRATCH_CAM_DESIRED = { copy() { return this; }, lerp() { return this; } }; const SCRATCH_LOOK = { set() {} }; ({ ' + mRes[0] + '\n' + mApp[0] + ' })';
        const fns = vm.runInNewContext(helperCode, sandbox);
        Object.assign(mockEngine, fns);
        mockEngine.applyFollowCamera(0.016, true);
        assert.ok(Math.abs(cam.lookTarget.x - 14) < 0.05 && Math.abs(cam.lookTarget.z - (-22)) < 0.05, 'Camera must follow world.pos (14, -22), not stuck at origin');
        const beforeX = cam.position.x;
        rig.rotateBy(1.1, 0.12);
        mockEngine.applyFollowCamera(0.016, true);
        assert.ok(Math.abs(cam.position.x - beforeX) > 3.0, '1-finger orbit rotation must visibly swing camera around player');
        const beforeR = rig.state.targetRadius;
        rig.zoomBy(4.0);
        mockEngine.applyFollowCamera(0.016, true);
        assert.ok(rig.state.targetRadius > beforeR + 1.0, 'Pinch/wheel zoom radius must persist across follow-camera updates');
    });

    await t.test('2. Universal Main-Map Light-Mode HUD & compact 2-line Dawnbreak corner card', () => {
        assert.ok(dbSrc.includes('data-kdb-hud-expand="1"') && dbSrc.includes('data-kdb-hud-extra="1"'));
        assert.ok(css.includes('v206 — Universal Main-Map Light-Mode HUD'));
        assert.ok(css.includes('background: rgba(255, 253, 249, 0.94);'));
        assert.ok(css.includes('.kob-pill,') && css.includes('.kob-icon-btn,'));
        assert.ok(css.includes('.kdb-hud-extra[hidden],'));
    });

    await t.test('3. Minimalist modals (3-zone Dawnbreak, 2-step Summit Trials, trimmed Campaigns) & v206 parity', () => {
        assert.ok(ehSrc.includes('data-eh-db-more-toggle="1"') && ehSrc.includes('data-eh-db-more-panel="1"'));
        assert.ok(ehSrc.includes('eh-db-details-fold'));
        assert.ok(stSrc.includes("step: 'courses'") && stSrc.includes('data-kst-back-courses="1"') && stSrc.includes('data-kst-toggle-board="1"'));
        assert.ok(cpSrc.includes('eh-db-details-fold'));
        assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v257'"));
    });
});
