'use strict';

const assert =
    require(
        'node:assert/strict'
    );

const fs =
    require(
        'node:fs'
    );

const test =
    require(
        'node:test'
    );

const live =
    fs.readFileSync(
        require.resolve(
            '../public/js/campfire-challenge-live.js'
        ),
        'utf8'
    );

const css =
    fs.readFileSync(
        require.resolve(
            '../public/css/campfire-challenge-live.css'
        ),
        'utf8'
    );

const html =
    fs.readFileSync(
        require.resolve(
            '../public/index.html'
        ),
        'utf8'
    );

const sw =
    fs.readFileSync(
        require.resolve(
            '../public/sw.js'
        ),
        'utf8'
    );

test(
    'Missing Flame controller UI supports Campfire Pulse, finger voting and answer locking',
    () => {
        assert.match(
            live,
            /MISSING FLAME — MISSION 01 LIVE UI/
        );

        assert.match(
            live,
            /CAMPFIRE PULSE/
        );

        assert.match(
            live,
            /raise 1–4 fingers/i
        );

        assert.match(
            live,
            /campfireChallengeMissingFlameControllerChoices/
        );

        assert.match(
            live,
            /ANSWER LOCKED/
        );

        assert.match(
            live,
            /one official answer per Campfire/i
        );
    }
);

test(
    'Missing Flame controller submits only the selected choice through the mission-specific event',
    () => {
        const start =
            live.indexOf(
                'async function submitMissingFlameChoice'
            );

        const end =
            live.indexOf(
                'async function revealMissingFlameQuestion',
                start
            );

        assert.ok(
            start >= 0
        );

        assert.ok(
            end > start
        );

        const section =
            live.slice(
                start,
                end
            );

        assert.match(
            section,
            /challenge:mission01:missing-flame:submit/
        );

        assert.match(
            section,
            /choice_index/
        );

        assert.match(
            section,
            /currentLeasePayload/
        );

        assert.doesNotMatch(
            section,
            /payload\.delta/
        );

        assert.doesNotMatch(
            section,
            /points_awarded/
        );

        assert.doesNotMatch(
            section,
            /response\.correct/
        );
    }
);

test(
    'Host has direct Missing Flame preparation, reveal and next-flame controls',
    () => {
        assert.match(
            live,
            /Prepare Missing Flame/
        );

        assert.match(
            live,
            /challenge:round:create/
        );

        assert.match(
            live,
            /mission\.i-am-a-child-of-god/
        );

        assert.match(
            live,
            /challenge:mission01:missing-flame:reveal/
        );

        assert.match(
            live,
            /challenge:mission01:missing-flame:next/
        );

        assert.match(
            live,
            /Reveal Now/
        );

        assert.match(
            live,
            /Next Flame/
        );
    }
);

test(
    'Projector keeps non-controller Campfire members involved',
    () => {
        assert.match(
            live,
            /RAISE 1–4 FINGERS/
        );

        assert.match(
            live,
            /TALK WITH YOUR TEAM/
        );

        assert.match(
            live,
            /ALL CAMPFIRES LOCKED/
        );

        assert.match(
            live,
            /SAY IT TOGETHER/
        );

        assert.match(
            live,
            /question\.statement/
        );

        assert.match(
            live,
            /question\.reference/
        );

        assert.match(
            live,
            /Thinking…/
        );

        assert.match(
            live,
            /🔒 Locked/
        );
    }
);

test(
    'Missing Flame live UI refreshes during the existing 250ms timer loop',
    () => {
        assert.match(
            live,
            /renderTimer\(\);\s*renderMissingFlameLive\(\);/
        );

        assert.match(
            live,
            /missingFlamePulseRemainingMs/
        );
    }
);

test(
    'Missing Flame UI has dedicated controller and projector presentation styles',
    () => {
        assert.match(
            css,
            /\.campfire-mission-choice/
        );

        assert.match(
            css,
            /\.campfire-mission-projector/
        );

        assert.match(
            css,
            /\.campfire-mission-projector__teams/
        );

        assert.match(
            css,
            /\.campfire-mission-projector__reveal/
        );
    }
);

test(
    'live assets and service worker use current publication revisions',
    () => {
        assert.match(
            html,
            /campfire-challenge-live\.css\?v=8/
        );

        assert.match(
            html,
            /campfire-challenge-live\.js\?v=11/
        );

        assert.doesNotMatch(
            html,
            /campfire-challenge-live\.(?:css|js)\?v=5/
        );

        assert.match(
            sw,
            /fog-portal-v108/
        );

        assert.doesNotMatch(
            sw,
            /fog-portal-v97/
        );
    }
);
