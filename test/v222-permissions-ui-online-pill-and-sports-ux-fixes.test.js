'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { FAQ_ASSET_VERSION } = require('../lib/help-faq');

test('v222 — 1. Portal Permissions Modal Has All 3 Koinonia permCheckModal Checkboxes & Top-Left Online Pill', () => {
    const html = fs.readFileSync('public/index.html', 'utf8');
    assert.match(html, /class="permCheckModal"[^>]*value="manage_koinonia_features"/, 'manage_koinonia_features must use permCheckModal');
    assert.match(html, /class="permCheckModal"[^>]*value="moderate_koinonia_igns"/, 'moderate_koinonia_igns must use permCheckModal');
    assert.match(html, /class="permCheckModal"[^>]*value="view_koinonia_online"/, 'view_koinonia_online must use permCheckModal');

    const css = fs.readFileSync('public/css/ember-haven-3d.css', 'utf8');
    const pillIdx = css.indexOf('.eh-leader-online-pill {');
    assert.ok(pillIdx > 0, '.eh-leader-online-pill rule must exist');
    const pillBlock = css.slice(pillIdx, pillIdx + 320);
    assert.match(pillBlock, /left:\s*max\(10px/, 'Green online pill must be positioned top-left under Koinonia logo');
    assert.match(pillBlock, /top:\s*calc\(/, 'Green online pill must sit below top-left Koinonia pill');

    const landIdx = css.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0);
    assert.equal(css.slice(landIdx).includes('margin-left: auto'), false, 'v189 CSS guardrail preserved');
});

test('v222 — 2. Sports Pre-Game Mode/Lobby Pauses Match Before Start, Thumb-Zone Buttons & X Returns to Play Sports Hub', () => {
    const sf = fs.readFileSync('public/js/koinonia-sports-fest.js', 'utf8');
    const eh = fs.readFileSync('public/js/ember-haven-3d.js', 'utf8');
    const css = fs.readFileSync('public/css/ember-haven-3d.css', 'utf8');

    assert.match(sf, /syncEnginePaused\(\)/);
    assert.match(sf, /this\.engine\.setPaused\(Boolean\(this\.uiState\.guideOpen \|\| this\.mpState\.lobbyOpen\)\)/);
    assert.match(sf, /this\.mpState\.preGameWaiting = true;/);
    assert.match(sf, /Play Solo Game/);
    assert.match(sf, /Back to Play Sports/);

    assert.match(eh, /openLobbyFirst:\s*true/);
    const openSportsMatches = (eh.match(/this\.openSportsFestHub\(\{\s*tab:\s*'sports'\s*\}\);/g) || []).length;
    assert.ok(openSportsMatches >= 2, 'Both Sports Fest and Free-Throw Hoops onClose must return to Play Sports Hub');

    assert.match(css, /\.ksf-stage \.kbb-controls/);
    assert.match(css, /\.ksf-stage \.kbb-action-pad \.kmc-btn/);
    assert.match(css, /safe-area-inset-bottom/);
});

test('v222 — 3. Service Worker fog-portal-v233, FAQ & ESM Precache Parity', () => {
    const sw = fs.readFileSync('public/sw.js', 'utf8');
    assert.match(sw, /const CACHE_NAME = 'fog-portal-v233';/);
    assert.equal(FAQ_ASSET_VERSION, '233');
    assert.equal(sw.includes('?v=221'), false, 'Zero stale ?v=221 in sw.js');
    const eh = fs.readFileSync('public/js/ember-haven-3d.js', 'utf8');
    assert.equal(eh.includes('?v=221'), false, 'Zero stale ?v=221 in ember-haven-3d.js');
});
