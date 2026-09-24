'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

const html = fs.readFileSync(
    path.join(root, 'public/index.html'),
    'utf8'
);

const discipleship = fs.readFileSync(
    path.join(root, 'public/js/v2-discipleship.js'),
    'utf8'
);

test('Edit Group exposes Games eligibility only through Campfire-aware UI', () => {
    assert.ok(
        html.includes('id="editSgGamesEligibilityGroup"')
    );

    assert.ok(
        html.includes('id="editSgGamesEnabled"')
    );

    assert.ok(
        html.includes('Enable this Campfire for Games')
    );

    assert.ok(
        html.includes(
            'V2Discipleship.syncEditSmallGroupGamesVisibility()'
        )
    );
});

test('Edit Group loads and saves canonical games_enabled state', () => {
    assert.ok(
        discipleship.includes(
            'Number(g.games_enabled) === 1'
        )
    );

    assert.ok(
        discipleship.includes(
            "type.value === 'campfire'"
        )
    );

    assert.ok(
        discipleship.includes(
            '/games-enabled'
        )
    );

    assert.ok(
        discipleship.includes(
            'games_enabled:'
        )
    );
});

test('Edit Group does not modify ordinary Campfire membership', () => {
    const start = discipleship.indexOf(
        'saveEditSmallGroupGamesEligibility:'
    );

    const end = discipleship.indexOf(
        'closeEditSmallGroupModal:',
        start
    );

    assert.ok(start >= 0);
    assert.ok(end > start);

    const implementation =
        discipleship.slice(start, end);

    assert.ok(
        !implementation.includes(
            'small_group_members'
        )
    );

    assert.ok(
        !implementation.includes('/join')
    );

    assert.ok(
        !implementation.includes('/members')
    );
});


test('Campfire Edit Group JavaScript uses the current cache-busted asset version', () => {
    const sw = fs.readFileSync(
        path.join(root, 'public/sw.js'),
        'utf8'
    );

    assert.ok(
        html.includes(
            '/js/v2-discipleship.js?v=12.5'
        )
    );

    assert.ok(
        sw.includes(
            '/js/v2-discipleship.js?v=12.5'
        )
    );

    assert.match(
        sw,
        /const CACHE_NAME = 'fog-portal-v\d+';/
    );

    assert.ok(
        !html.includes(
            '/js/v2-discipleship.js?v=12.4'
        )
    );
});
