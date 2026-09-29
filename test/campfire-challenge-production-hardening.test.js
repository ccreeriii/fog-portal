'use strict';

const test =
    require(
        'node:test'
    );

const assert =
    require(
        'node:assert/strict'
    );

const fs =
    require(
        'node:fs'
    );

const path =
    require(
        'node:path'
    );

const ROOT =
    path.resolve(
        __dirname,
        '..'
    );

const lobby =
    fs.readFileSync(
        path.join(
            ROOT,
            'lib',
            'campfire-challenge-lobby.js'
        ),
        'utf8'
    );

const engine =
    fs.readFileSync(
        path.join(
            ROOT,
            'lib',
            'campfire-challenge-engine.js'
        ),
        'utf8'
    );

const html =
    fs.readFileSync(
        path.join(
            ROOT,
            'public',
            'index.html'
        ),
        'utf8'
    );

const live =
    fs.readFileSync(
        path.join(
            ROOT,
            'public',
            'js',
            'campfire-challenge-live.js'
        ),
        'utf8'
    );

const sw =
    fs.readFileSync(
        path.join(
            ROOT,
            'public',
            'sw.js'
        ),
        'utf8'
    );

test(
    'lobby close is guarded while an unfinished round exists',
    () => {
        const start =
            lobby.indexOf(
                'async function closeLobby'
            );

        const end =
            lobby.indexOf(
                'async function joinLobby',
                start
            );

        assert.ok(
            start >= 0
        );

        assert.ok(
            end > start
        );

        const source =
            lobby.slice(
                start,
                end
            );

        assert.match(
            source,
            /campfire_challenge_rounds/
        );

        assert.match(
            source,
            /'setup'[\s\S]*'active'[\s\S]*'paused'/
        );

        assert.match(
            source,
            /ROUND_IN_PROGRESS/
        );

        assert.match(
            source,
            /Complete the current round before closing the lobby/
        );
    }
);

test(
    'round creation still allows only one unfinished round per Challenge',
    () => {
        const start =
            engine.indexOf(
                'async function createRound'
            );

        const end =
            engine.indexOf(
                'async function assignController',
                start
            );

        assert.ok(
            start >= 0
        );

        assert.ok(
            end > start
        );

        const source =
            engine.slice(
                start,
                end
            );

        assert.match(
            source,
            /status IN[\s\S]*'setup'[\s\S]*'active'[\s\S]*'paused'/
        );

        assert.match(
            source,
            /ROUND_ALREADY_OPEN/
        );
    }
);

test(
    'browser controller surface contains no arbitrary raw score-delta controls',
    () => {
        assert.doesNotMatch(
            html,
            /campfireChallengeControllerScorePad/
        );

        assert.doesNotMatch(
            html,
            /data-campfire-score-delta/
        );

        assert.doesNotMatch(
            live,
            /submitScore\s*\(/
        );

        assert.doesNotMatch(
            live,
            /data-campfire-score-delta/
        );

        assert.match(
            engine,
            /async function applyControllerScore/
        );
    }
);

test(
    'Phase 3E uses current live assets and service-worker generation',
    () => {
        assert.match(
            html,
            /campfire-challenge-live\.css\?v=8/
        );

        assert.match(
            html,
            /campfire-challenge-live\.js\?v=13/
        );

        assert.match(
            sw,
            /const CACHE_NAME = 'fog-portal-v113';/
        );

        assert.doesNotMatch(
            sw,
            /fog-portal-v9[6]/
        );
    }
);
