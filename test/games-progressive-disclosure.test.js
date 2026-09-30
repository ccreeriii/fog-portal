'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const html = read('public/index.html');
const games = read('public/js/v10-expansion.js');
const challenge = read('public/js/campfire-challenge.js');
const live = read('public/js/campfire-challenge-live.js');
const carry = read('public/js/campfire-carry-flame.js');
const realtime = read('lib/campfire-challenge-realtime.js');
const css = read('public/css/games-phase2.css');
const sw = read('public/sw.js');

function uiNode() {
    const attributes = new Map();
    return {
        hidden: false,
        textContent: '',
        dataset: {},
        classList: {
            contains: () => false,
            toggle() {}
        },
        setAttribute(name, value) {
            attributes.set(name, String(value));
        },
        getAttribute(name) {
            return attributes.get(name);
        },
        focus() {},
        scrollIntoView() {}
    };
}

test('Games discovery defaults to three compact destinations with details hidden', () => {
    assert.match(html, /id="arcadePremiumFeatureTitle"[^>]*>\s*Choose Your Challenge/);
    assert.match(html, /id="gamesLanding"/);
    assert.match(html, /<strong>Faith Quest<\/strong>/);
    assert.match(html, /<strong>FOG Arcade<\/strong>/);
    assert.match(html, /<strong>Campfire Challenges<\/strong>/);
    assert.doesNotMatch(
        html.match(/id="gamesLanding"[\s\S]*?<\/div>\s*<section id="gamesChallengePanel"/)?.[0] || '',
        />\s*Live Challenges\s*</
    );
    for (const id of [
        'gamesChallengePanel',
        'gamesFaithQuestPanel',
        'gamesArcadePanel'
    ]) {
        assert.match(html, new RegExp(`id="${id}"[^>]*\\shidden`));
    }
    assert.match(games, /switchGamesSegment\('landing'\)/);
    assert.match(css, /grid-template-columns:\s*repeat\(3, minmax\(0, 1fr\)\)/);
    assert.match(css, /@media \(max-width: 620px\)[\s\S]*?grid-template-columns:\s*1fr/);
});

test('Campfire Challenges exposes mission selection before the selected experience', () => {
    assert.match(html, /id="campfireChallengeMissionSelection"/);
    assert.match(html, /Mission 01[\s\S]*?The Missing Flame/);
    assert.match(html, /Mission 02[\s\S]*?Carry the Flame/);
    assert.match(html, /id="campfireChallengeExperience"[^>]*\shidden/);
    assert.match(html, /← Back to Games/);
    assert.match(html, /← Campfire Challenges/);
    assert.match(games, /selectCampfireMission:\s*function/);
    assert.match(games, /showCampfireChallenges:\s*function/);
});

test('Games navigation and active-summary state transition behavior is functional', () => {
    const ids = [
        'gamesLanding',
        'gamesChallengePanel',
        'gamesFaithQuestPanel',
        'gamesArcadePanel',
        'gamesSegmentChallenges',
        'gamesSegmentFaith',
        'gamesSegmentArcade',
        'campfireChallengeMissionSelection',
        'campfireChallengeExperience',
        'campfireChallengeSelectedMissionNumber',
        'campfireChallengeSelectedMissionTitle',
        'campfireChallengeActiveSummary',
        'campfireChallengeActiveSummaryState',
        'campfireChallengeActiveSummaryTitle',
        'campfireChallengeActiveSummaryMeta',
        'campfireChallengeResume',
        'campfireChallengeOpenGameView'
    ];
    const nodes = Object.fromEntries(ids.map(id => [id, uiNode()]));
    let lobbyLoads = 0;
    const root = {
        location: { origin: 'https://community.example.test' },
        CampfireChallengeUI: {
            load() {
                lobbyLoads += 1;
            }
        },
        CampfireChallengeImmersive: { sync() {} }
    };
    const document = {
        getElementById: id => nodes[id] || null,
        querySelector: () => null,
        querySelectorAll: () => [],
        createElement: () => uiNode(),
        head: { appendChild() {} },
        addEventListener() {}
    };

    vm.runInNewContext(games, {
        window: root,
        document,
        URL,
        Map,
        Set,
        Object,
        String,
        Number,
        Boolean,
        Array,
        Math,
        Date,
        Promise,
        console,
        setTimeout() {}
    });

    const ui = root.V10Expansion;
    ui.loadEconomyStatus = () => {};
    ui.filterGrowthGames = () => {};

    ui.switchGamesSegment('landing');
    assert.equal(nodes.gamesLanding.hidden, false);
    assert.equal(nodes.gamesChallengePanel.hidden, true);

    ui.switchGamesSegment('challenge');
    assert.equal(nodes.gamesLanding.hidden, true);
    assert.equal(nodes.gamesChallengePanel.hidden, false);
    assert.equal(nodes.campfireChallengeMissionSelection.hidden, false);
    assert.equal(nodes.campfireChallengeExperience.hidden, true);
    assert.equal(lobbyLoads, 1);

    ui.selectCampfireMission('mission.carry-the-flame');
    assert.equal(nodes.campfireChallengeMissionSelection.hidden, true);
    assert.equal(nodes.campfireChallengeExperience.hidden, false);
    assert.equal(nodes.campfireChallengeSelectedMissionNumber.textContent, 'Mission 02');
    assert.equal(nodes.campfireChallengeSelectedMissionTitle.textContent, 'Carry the Flame');

    ui.updateCampfireChallengeSummary({
        lobby: {
            challenge: { title: 'Autumn Challenge', status: 'lobby_open' },
            teams: [{ campfire_id: 1 }, { campfire_id: 2 }],
            participants: [{ online: true }, { online: false }],
            me: { youth_id: 1001 }
        },
        snapshot: {
            challenge: { title: 'Autumn Challenge', status: 'lobby_open' },
            round: { game_key: 'mission.carry-the-flame', status: 'paused' },
            mission: {
                game_key: 'mission.carry-the-flame',
                stage_number: 5,
                stage_total: 5,
                phase: 'resolved',
                can_retry_stage: true,
                can_complete_round: false
            },
            teams: [{ campfire_id: 1 }, { campfire_id: 2 }]
        }
    });

    assert.equal(nodes.campfireChallengeActiveSummary.hidden, false);
    assert.equal(nodes.campfireChallengeActiveSummaryState.textContent, 'Stage ready to retry');
    assert.equal(nodes.campfireChallengeActiveSummaryTitle.textContent, 'Carry the Flame');
    assert.equal(nodes.campfireChallengeActiveSummaryMeta.textContent, 'Stage 5/5 · 1 online · 2 Campfires');
    assert.equal(nodes.campfireChallengeResume.textContent, 'Return to Challenge');
    assert.equal(nodes.campfireChallengeOpenGameView.hidden, false);
});

test('active Challenge summary is state-derived and offers the appropriate return action', () => {
    assert.match(html, /id="campfireChallengeActiveSummary"[^>]*\shidden/);
    assert.match(html, /id="campfireChallengeResume"[\s\S]*?>Resume Challenge</);
    assert.match(games, /updateCampfireChallengeSummary:\s*function/);
    assert.match(games, /snapshot\?\.mission/);
    assert.match(games, /participants\.filter\([\s\S]*?participant\.online/);
    assert.match(games, /mission\?\.stage_number/);
    assert.match(challenge, /updateCampfireChallengeSummary\(\{[\s\S]*?lobby:/);
    assert.match(live, /updateCampfireChallengeSummary\(\{[\s\S]*?snapshot:/);
});

test('secondary lobby information and manager controls use accessible disclosure', () => {
    assert.match(html, /Who's Online ·[\s\S]*?campfireChallengeOnlineSummary/);
    assert.match(html, /Participants ·[\s\S]*?campfireChallengeParticipantCount/);
    assert.match(html, /data-games-disclosure="participants" data-collapsed="true"/);
    assert.match(html, /aria-controls="campfireChallengeRoster"/);
    assert.match(html, />View Campfires</);
    assert.match(html, /data-games-disclosure="host" data-collapsed="true"[^>]*\shidden/);
    assert.match(html, /id="campfireChallengeHostTitle">Host Controls</);
    assert.match(html, /id="campfireChallengeHostDisclosure"[^>]*aria-expanded="false"/);
    assert.match(live, /state\.snapshot[\s\S]*?\.can_manage/);
    assert.match(games, /setAttribute\([\s\S]*?'aria-expanded'/);
});

test('danger and game-view actions preserve their existing authoritative paths', () => {
    assert.match(html, /class="campfire-danger-zone"[\s\S]*?id="campfireChallengeAbortCurrent"[\s\S]*?>Abort &amp; Reset</);
    assert.match(html, /id="campfireChallengeOpenGameView"[\s\S]*?>Open Game View</);
    assert.match(live, /managerPermission\(\)[\s\S]*?campfireChallengeAbortCurrent/);
    assert.match(carry, /campfireCarryFlameRetry:\s*Boolean\(mission\?\.can_retry_stage\)/);
    assert.match(carry, /campfireCarryFlameComplete:\s*Boolean\(mission\?\.can_complete_round\)/);
    assert.match(carry, /campfireCarryFlameRetry', 'Retry Stage', 'retry-stage'/);
    assert.match(carry, /campfireCarryFlameComplete', 'Complete Mission', 'complete'/);
});

test('Faith Quest, FOG Arcade, and internal Challenge contracts remain wired', () => {
    assert.match(html, /id="growthGamesGrid"/);
    assert.match(html, /id="growthActiveGameArea"/);
    assert.match(html, /id="arcadeGridItems"/);
    assert.match(html, /id="arcadeLeaderboardView"/);
    assert.match(games, /filterGrowthGames\('indiv'\)/);
    assert.match(games, /loadFeaturedGames\(\)/);
    assert.match(carry, /send\(`\$\{EVENT_PREFIX\}input`/);
    assert.match(realtime, /challenge:mission02:carry-flame:input/);
    assert.match(live, /challenge:snapshot/);
    assert.match(carry, /const EVENT_PREFIX = 'challenge:mission02:carry-flame:'/);
});

test('Games redesign publication versions are coherent', () => {
    assert.match(html, /games-phase2\.css\?v=20260929c1/);
    assert.match(html, /v10-expansion\.js\?v=20260930c1/);
    assert.match(html, /campfire-challenge\.js\?v=8/);
    assert.match(html, /campfire-challenge-live\.js\?v=15/);
    assert.match(html, /campfire-challenge-immersive\.js\?v=6/);
    assert.match(sw, /const CACHE_NAME = 'fog-portal-v116';/);
    assert.match(sw, /games-phase2\.css\?v=20260929c1/);
    assert.match(sw, /v10-expansion\.js\?v=20260930c1/);
});
