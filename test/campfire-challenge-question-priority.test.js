'use strict';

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

const test =
    require(
        'node:test'
    );

const ROOT =
    path.resolve(
        __dirname,
        '..'
    );

const read =
    relative =>
        fs.readFileSync(
            path.join(
                ROOT,
                relative
            ),
            'utf8'
        );

const html =
    read(
        'public/index.html'
    );

const css =
    read(
        'public/css/campfire-challenge-immersive.css'
    );

const js =
    read(
        'public/js/campfire-challenge-immersive.js'
    );

const sw =
    read(
        'public/sw.js'
    );

test(
    'normal member Controller Live state activates gameplay mode',
    () => {
        assert.match(
            js,
            /CAMPFIRE_CHALLENGE_QUESTION_PRIORITY_V3/
        );

        assert.match(
            js,
            /\/\\blive\\b\/[\s\S]*?\.test\([\s\S]*?controllerText/
        );
    }
);

test(
    'active gameplay removes redundant controller heading',
    () => {
        assert.match(
            css,
            /#campfireChallengeControllerConsole[\s\S]*?> \.campfire-live-console-heading[\s\S]*?display:\s*none\s*!important/
        );
    }
);

test(
    'controller slot and team state become compact horizontal status',
    () => {
        assert.match(
            css,
            /#campfireChallengeControllerState[\s\S]*?display:\s*flex\s*!important/
        );

        assert.match(
            css,
            /#campfireChallengeControllerState[\s\S]*?justify-content:\s*space-between\s*!important/
        );
    }
);

test(
    'team identity and lobby buttons use a compact horizontal band',
    () => {
        assert.match(
            css,
            /#campfireChallengeMemberControls:not\(\[hidden\]\)[\s\S]*?grid-template-columns:[\s\S]*?minmax\(0,\s*1fr\)[\s\S]*?auto\s*!important/
        );

        assert.match(
            css,
            /#campfireChallengeLeave[\s\S]*?white-space:\s*nowrap\s*!important/
        );

        assert.match(
            css,
            /#campfireChallengeReady[\s\S]*?display:\s*inline-flex\s*!important/
        );
    }
);

test(
    'active team footer has strict compact height budget',
    () => {
        assert.match(
            css,
            /#campfireChallengeJoinPanel:not\(\[hidden\]\)[\s\S]*?max-height:\s*58px\s*!important/
        );
    }
);

test(
    'Missing Flame choices are compacted for one-glance gameplay',
    () => {
        assert.match(
            css,
            /\.campfire-mission-choices[\s\S]*?gap:\s*\.34rem\s*!important/
        );

        assert.match(
            css,
            /\.campfire-mission-choices[\s\S]*?> \*[\s\S]*?min-height:\s*42px\s*!important/
        );
    }
);

test(
    'question-priority assets publish v3 and SW v103',
    () => {
        assert.match(
            html,
            /campfire-challenge-immersive\.css\?v=4/
        );

        assert.match(
            html,
            /campfire-challenge-immersive\.js\?v=6/
        );

        assert.match(
            sw,
            /const CACHE_NAME = 'fog-portal-v115';/
        );
    }
);
