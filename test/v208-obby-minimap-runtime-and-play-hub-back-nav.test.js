'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');

test('v208 - Obby/Summit/Campaigns Live Mini-Map Runtime & Universal Back-to-Play-Hub Navigation', async (t) => {
    const obSrc = fs.readFileSync(path.join(root, 'public/js/koinonia-obby-core.js'), 'utf8').replace(/\r\n/g, '\n');
    const stSrc = fs.readFileSync(path.join(root, 'public/js/koinonia-summit-trials.js'), 'utf8');
    const cpSrc = fs.readFileSync(path.join(root, 'public/js/koinonia-campaigns.js'), 'utf8');
    const bbSrc = fs.readFileSync(path.join(root, 'public/js/koinonia-builders-bay.js'), 'utf8');
    const ehSrc = fs.readFileSync(path.join(root, 'public/js/ember-haven-3d.js'), 'utf8');
    const css = fs.readFileSync(path.join(root, 'public/css/ember-haven-3d.css'), 'utf8');
    const sw = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');

    await t.test('1. Node VM: toggleMiniMap() & renderMiniMap() exist, unhide overlay & draw platforms/checkpoints/player', () => {
        const mRes = obSrc.match(/_resolvePlayerPos\(\)\s*\{[\s\S]*?^    \},/m);
        const mTog = obSrc.match(/toggleMiniMap\(forceState\)\s*\{[\s\S]*?^    \},/m);
        const mRen = obSrc.match(/renderMiniMap\(\)\s*\{[\s\S]*?^    \},/m);
        assert.ok(mRes && mTog && mRen, 'Expected _resolvePlayerPos, toggleMiniMap & renderMiniMap definitions on KoinoniaObbyEngine');
        const drawCalls = { fillRect: 0, arc: 0, fill: 0, clearRect: 0 };
        const mockCtx = {
            clearRect() { drawCalls.clearRect += 1; },
            fillRect() { drawCalls.fillRect += 1; },
            beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, stroke() {}, save() {}, restore() {}, translate() {}, rotate() {},
            arc() { drawCalls.arc += 1; },
            fill() { drawCalls.fill += 1; }
        };
        const mockWrap = { hidden: true };
        const mockBtn = { active: false, classList: { toggle(cls, v) { if (cls === 'is-active') mockBtn.active = Boolean(v); } } };
        const mockCanvas = { width: 144, height: 144, getContext(k) { return k === '2d' ? mockCtx : null; } };
        const mockEngine = {
            miniMapOpen: false,
            hudEl: {
                querySelector(sel) {
                    if (sel.includes('data-kob-minimap-wrap')) return mockWrap;
                    if (sel.includes('toggle-minimap')) return mockBtn;
                    if (sel.includes('data-kob-minimap-canvas')) return mockCanvas;
                    return null;
                }
            },
            world: {
                pos: { x: 2, y: 1, z: -8 },
                facingYaw: Math.PI,
                platforms: [{ x: 0, z: 0, w: 6, d: 6 }, { x: 2, z: -12, w: 5, d: 5 }],
                checkpoints: [{ def: { x: 2, z: -12, isGoal: false }, reached: false }, { def: { x: 4, z: -30, isGoal: true }, reached: false }],
                buoyGates: [{ x: 3, z: -18, passed: false }],
                lanternSwitches: [{ x: -4, z: -22, lit: false }],
                portalPos: { x: 4, z: -30 }
            }
        };
        const fns = vm.runInNewContext('({ ' + mRes[0] + '\n' + mTog[0] + '\n' + mRen[0] + ' })', { Math, Number, Array, Boolean, NaN });
        Object.assign(mockEngine, fns);
        const opened = mockEngine.toggleMiniMap();
        assert.equal(opened, true);
        assert.equal(mockWrap.hidden, false, 'Mini-map container must unhide on toggle');
        assert.equal(mockBtn.active, true, 'Mini-map button must toggle is-active');
        assert.ok(drawCalls.fillRect >= 3, 'Must draw ocean backdrop + course platforms');
        assert.ok(drawCalls.arc >= 5, 'Must draw checkpoints, buoy gates, lantern switches & finish portal');
        assert.equal(mockEngine.toggleMiniMap(), false);
        assert.equal(mockWrap.hidden, true, 'Second tap must hide mini-map cleanly');
    });

    await t.test('2. Universal Back-to-Play-Hub buttons across Summit Trials, Campaigns, Builders Bay & all Play Hub modals', () => {
        assert.ok(stSrc.includes('data-kst-back-play-hub="1"') && stSrc.includes('onReturnPlayHub'));
        assert.ok(cpSrc.includes('data-kcp-back-play-hub="1"') && cpSrc.includes('onReturnPlayHub'));
        assert.ok(bbSrc.includes('data-kbb-back-play-hub="1"') && bbSrc.includes('onReturnPlayHub'));
        assert.ok(ehSrc.includes('data-eh-dawnbreak-back-hub="1"'));
        assert.ok(ehSrc.includes('data-eh-sports-back-hub="1"'));
        assert.ok(ehSrc.includes('data-eh-quests-back-hub="1"'));
        assert.ok(ehSrc.includes('data-eh-livestage-back-hub="1"'));
        assert.ok(ehSrc.includes('data-eh-alpha-back-hub="1"'));
        assert.ok(ehSrc.includes('data-eh-rescue-back-hub="1"'));
    });

    await t.test('3. Unobstructed Mini-Map CSS (right: 58px; z-index: 26) & fog-portal-v250 parity', () => {
        assert.ok(css.includes('right: 58px;') && css.includes('z-index: 26;') && css.includes('.kst-head-nav'));
        assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v250'"));
    });
});
