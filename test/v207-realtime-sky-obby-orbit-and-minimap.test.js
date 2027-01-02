'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');

test('v207 - Summit/Campaigns Persistent 360 Orbit + Pitch + Mini-Map, Real-Time Manila Sky & Main-Map Scenic Horizon', async (t) => {
    const rigSrc = fs.readFileSync(path.join(root, 'public/js/koinonia-main-map-rig.js'), 'utf8').replace(/\r\n/g, '\n');
    const horSrc = fs.readFileSync(path.join(root, 'public/js/koinonia-scenic-horizon.js'), 'utf8');
    const obSrc = fs.readFileSync(path.join(root, 'public/js/koinonia-obby-core.js'), 'utf8');
    const dbSrc = fs.readFileSync(path.join(root, 'public/js/koinonia-dawnbreak-3d.js'), 'utf8');
    const css = fs.readFileSync(path.join(root, 'public/css/ember-haven-3d.css'), 'utf8');
    const sw = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');

    await t.test('1. Node VM: getManilaTimeOfDayPalette returns Morning / Daylight / Sunset / Starry Night by Manila hour', () => {
        const mockThree = { Vector3: function() { return { set() { return this; }, copy() { return this; } }; }, Color: function() {}, MathUtils: { clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)) } };
        const sandbox = {
            console, Math, Date, Intl, Number, String, Boolean, Array, Object, Set, Map, Float32Array,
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
        vm.runInNewContext(cleanRig + '\nwindow.__RIG__ = { getManilaTimeOfDayPalette };', sandbox);
        const getPal = sandbox.window.__RIG__.getManilaTimeOfDayPalette;
        // UTC+8 offsets: 23:00Z = 07:00 Manila (morning), 04:00Z = 12:00 Manila (day), 09:30Z = 17:30 Manila (sunset), 13:00Z = 21:00 Manila (night)
        const pMorn = getPal(new Date('2026-12-28T23:00:00Z'));
        const pDay = getPal(new Date('2026-12-28T04:00:00Z'));
        const pSun = getPal(new Date('2026-12-28T09:30:00Z'));
        const pNight = getPal(new Date('2026-12-28T13:00:00Z'));
        assert.equal(pMorn.phase, 'morning'); assert.equal(pMorn.isNight, false);
        assert.equal(pDay.phase, 'day'); assert.equal(pDay.isNight, false);
        assert.equal(pSun.phase, 'sunset'); assert.equal(pSun.isNight, false);
        assert.equal(pNight.phase, 'night'); assert.equal(pNight.isNight, true);
    });

    await t.test('2. Obby/Summit/Campaigns keeps cameraRig alive across loadAct, widens pitch & mounts corner Mini-Map + Scenic Horizon', () => {
        assert.ok(obSrc.includes('disposeSceneResources({ keepCameraRig = false } = {})'));
        assert.ok(obSrc.includes('this.disposeSceneResources({ keepCameraRig: true });'));
        assert.ok(obSrc.includes('minElevation: 0.16') && obSrc.includes('maxElevation: 1.38'));
        assert.ok(obSrc.includes('data-kob-action="toggle-minimap"'));
        assert.ok(obSrc.includes('data-kob-minimap-canvas="1"'));
        assert.ok(obSrc.includes('renderMiniMap()') && obSrc.includes('toggleMiniMap('));
        assert.ok(obSrc.includes('this.horizonHandle = _buildHorizon('));
        assert.ok(css.includes('.kob-minimap-wrap') && css.includes('.kbb-zoom-btn.is-active'));
    });

    await t.test('3. Dawnbreak & Scenic Horizon wire real-time Manila sky + Harbor Port Main-Map trim & v207 parity', () => {
        assert.ok(horSrc.includes('resolveHorizonTimePhase') && horSrc.includes("activeTimePhase === 'day'"));
        assert.ok(dbSrc.includes('getManilaTimeOfDayPalette') && dbSrc.includes('this._rtSkyPalette ='));
        assert.ok(dbSrc.includes('flowerPalette'));
        assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v252'"));
    });
});
