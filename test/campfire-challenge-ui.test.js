'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
const challengeUi = fs.readFileSync(path.join(root, 'public', 'js', 'campfire-challenge.js'), 'utf8');
const groupsUi = fs.readFileSync(path.join(root, 'public', 'js', 'groups-campfire-refinement.js'), 'utf8');
const gamesUi = fs.readFileSync(path.join(root, 'public', 'js', 'v10-expansion.js'), 'utf8');

test('Games landing presents three intentional destinations before detailed content', () => {
    assert.match(html, /id="gamesLanding"/);
    assert.match(html, /id="gamesSegmentChallenges"(?![^>]*\shidden\b)[^>]*>/);
    assert.match(html, /id="gamesSegmentFaith"/);
    assert.match(html, /<strong>Faith Quest<\/strong>/);
    assert.match(html, /id="gamesSegmentArcade"/);
    assert.match(html, /<strong>FOG Arcade<\/strong>/);
    assert.match(html, /<strong>Campfire Challenges<\/strong>/);
    assert.match(html, /id="gamesChallengePanel"[^>]+hidden/);
    assert.match(html, /id="gamesFaithQuestPanel"[^>]+hidden/);
    assert.match(html, /id="gamesArcadePanel"[^>]+hidden/);
    assert.match(gamesUi, /this\.switchGamesSegment\('landing'\)/);
    assert.match(gamesUi, /segment === 'challenge'/);
    assert.match(challengeUi, /hasPerm\('access_discipleship'\)/);
});

test('Challenge setup UI enforces 2–5 selection and renders only server-supplied eligible Campfires', () => {
    assert.match(html, /Choose 2–5/);
    assert.match(html, /id="campfireChallengeSelectedCount"/);
    assert.match(challengeUi, /selected\.length\s*<\s*2\s*\|\|\s*selected\.length\s*>\s*5/);
    assert.match(challengeUi, /selected\.length >= 5/);
    assert.match(challengeUi, /state\.eligibleCampfires\.forEach/);
    assert.match(challengeUi, /\/api\/admin\/campfire-challenges\/eligible-campfires/);
    assert.doesNotMatch(challengeUi, /fire_circle/);
});

test('Campfire Games toggle is manager-scoped and explicitly excludes Fire Circles in the UI', () => {
    assert.match(html, /Enable this Campfire for Games/);
    assert.match(html, /does not change|same purpose and membership/);
    assert.match(groupsUi, /canManageGames:[\s\S]*isOwner[\s\S]*isGroupAdmin[\s\S]*platformEdit/);
    assert.match(groupsUi, /state\.groupType ===[\s\S]*'campfire'/);
    assert.match(groupsUi, /\/api\/small-groups\/\$\{groupId\}\/games-enabled/);
});

test('Phase 1 UI contains no realtime, controller, scoring, or Life Point implementation', () => {
    assert.doesNotMatch(challengeUi, /WebSocket|EventSource|socket\.io|controller assignment|score submission/i);
    assert.doesNotMatch(challengeUi, /point_transactions|gamification_points|game_score_logs/);
    assert.match(html, /No live Challenge is open right now/);
});


test('Campfire Challenges navigation uses the current cache-busted V10 asset', () => {
    const sw = fs.readFileSync(
        path.join(root, 'public/sw.js'),
        'utf8'
    );

    const v10 = fs.readFileSync(
        path.join(root, 'public/js/v10-expansion.js'),
        'utf8'
    );

    assert.ok(
        html.includes(
            '/js/v10-expansion.js?v=20260930c1'
        )
    );

    assert.match(
        sw,
        /const CACHE_NAME = 'fog-portal-v\d+';/
    );

    assert.ok(
        v10.includes(
            "const challenge = segment === 'challenge'"
        )
    );

    assert.ok(
        v10.includes(
            "window.CampfireChallengeUI.load()"
        )
    );

    assert.ok(
        !html.includes(
            '/js/v10-expansion.js?v=20260922c3'
        )
    );
});


test('Campfire Challenge setup visual states remain readable and hide edit-only controls', () => {
    const css = fs.readFileSync(
        path.join(root, 'public/css/campfire-challenge.css'),
        'utf8'
    );

    assert.ok(
        html.includes(
            '/css/campfire-challenge.css?v=5'
        )
    );

    assert.ok(
        css.includes(
            '#campfireChallengeCancelEdit[hidden]'
        )
    );

    assert.ok(
        css.includes(
            'display: none !important;'
        )
    );

    assert.ok(
        css.includes(
            '.campfire-challenge-header h2'
        )
    );

    assert.ok(
        css.includes(
            '.campfire-challenge-header .games-section-kicker'
        )
    );

    assert.ok(
        css.includes(
            '.campfire-challenge-header > div > p:not(.games-section-kicker)'
        )
    );

    assert.ok(
        !html.includes(
            '/css/campfire-challenge.css?v=2'
        )
    );
});


test('Campfire Challenges is visible without reload and management remains permission-gated', () => {
    const challengeJs = fs.readFileSync(
        path.join(root, 'public/js/campfire-challenge.js'),
        'utf8'
    );

    const challengeCss = fs.readFileSync(
        path.join(root, 'public/css/campfire-challenge.css'),
        'utf8'
    );

    const gamesCss = fs.readFileSync(
        path.join(root, 'public/css/games-phase2.css'),
        'utf8'
    );

    const liveButton = html.match(
        /<button[^>]+id="gamesSegmentChallenges"[^>]*>/
    );

    assert.ok(liveButton);

    assert.ok(
        !/\shidden(?:\s|>)/.test(liveButton[0])
    );

    assert.ok(
        html.includes(
            'id="campfireChallengeLobby"'
        )
    );

    assert.ok(
        html.includes(
            'id="campfireChallengeAdminSetup"'
        )
    );

    assert.ok(
        html.includes(
            'No live Challenge is open right now'
        )
    );

    assert.ok(
        !challengeJs.includes(
            'button.hidden = !canAccess()'
        )
    );

    assert.match(
        challengeJs,
        /if\s*\(button\)\s*\{\s*button\.hidden\s*=\s*false;\s*\}/
    );

    assert.match(
        challengeJs,
        /const\s+canManage\s*=\s*\(\)\s*=>\s*canCreate\(\)\s*\|\|\s*canEdit\(\)\s*;/
    );

    assert.match(
        challengeJs,
        /adminSetup\.hidden\s*=\s*!canManage\(\)\s*;/
    );

    assert.ok(
        challengeJs.includes(
            'if (!canManage()) return;'
        )
    );

    assert.ok(
        challengeCss.includes(
            '#campfireChallengeAdminSetup[hidden]'
        )
    );

    assert.ok(
        gamesCss.includes(
            'grid-template-columns: repeat(3, minmax(0, 1fr))'
        )
    );

    assert.ok(
        html.includes(
            '/css/games-phase2.css?v=20260929c1'
        )
    );

    assert.ok(
        html.includes(
            '/css/campfire-challenge.css?v=5'
        )
    );

    assert.ok(
        html.includes(
            '/js/campfire-challenge.js?v=8'
        )
    );
});
