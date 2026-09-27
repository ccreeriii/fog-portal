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
    'UX polish publishes immersive v2 and SW v102',
    () => {
        assert.match(
            html,
            /campfire-challenge-immersive\.css\?v=4/
        );

        assert.match(
            html,
            /campfire-challenge-immersive\.js\?v=4/
        );

        assert.match(
            sw,
            /const CACHE_NAME = 'fog-portal-v107';/
        );
    }
);

test(
    'Open Game View is a persistent body-level CTA',
    () => {
        assert.match(
            js,
            /Open Game View/
        );

        assert.match(
            js,
            /document\.body\.appendChild\(\s*button\s*\)/
        );

        assert.match(
            css,
            /campfire-challenge-immersive-reopen:not\(\[hidden\]\)[\s\S]*?position:\s*fixed\s*!important/
        );
    }
);

test(
    'Participants and Chat include obvious internal Minimize controls',
    () => {
        assert.match(
            js,
            /campfireChallengeParticipantsMinimize/
        );

        assert.match(
            js,
            /campfireChallengeChatMinimize/
        );

        assert.match(
            css,
            /\.campfire-challenge-panel-minimize/
        );
    }
);

test(
    'Participants and Chat use overlay drawers',
    () => {
        assert.match(
            css,
            /data-campfire-immersive-panel="participants"[\s\S]*?position:\s*fixed\s*!important/
        );

        assert.match(
            css,
            /data-campfire-immersive-panel="chat"[\s\S]*?data-collapsed="false"/
        );
    }
);

test(
    'active gameplay automatically closes secondary panels',
    () => {
        assert.match(
            js,
            /function detectGameplayActive\(\)/
        );

        assert.match(
            js,
            /function setGameplayActive\([\s\S]*?setRosterOpen\(\s*false\s*\)[\s\S]*?setChatOpen\(\s*false\s*\)[\s\S]*?setHostToolsOpen\(\s*false\s*\)/
        );
    }
);

test(
    'active gameplay gives the game engine available height',
    () => {
        assert.match(
            css,
            /campfire-challenge-gameplay-active[\s\S]*?#campfireChallengeLiveEngine:not\(\[hidden\]\)[\s\S]*?flex:[\s\S]*?1 1 auto\s*!important/
        );

        assert.match(
            css,
            /campfire-challenge-gameplay-active[\s\S]*?#campfireChallengeLiveEngine:not\(\[hidden\]\)[\s\S]*?max-height:[\s\S]*?none\s*!important/
        );
    }
);

test(
    'member representation area becomes compact during gameplay',
    () => {
        assert.match(
            css,
            /campfire-challenge-gameplay-active[\s\S]*?#campfireChallengeJoinPanel:not\(\[hidden\]\)[\s\S]*?max-height:[\s\S]*?88px\s*!important/
        );

        assert.match(
            css,
            /campfire-challenge-gameplay-active[\s\S]*?#campfireChallengeReady[\s\S]*?display:[\s\S]*?none\s*!important/
        );
    }
);

test(
    'roster contrast is explicitly readable',
    () => {
        assert.match(
            css,
            /#campfireChallengeRoster strong[\s\S]*?color:[\s\S]*?#172033\s*!important/
        );

        assert.match(
            css,
            /#campfireChallengeRoster p,[\s\S]*?#475569\s*!important/
        );

        assert.match(
            css,
            /#campfireChallengeRoster \*[\s\S]*?opacity:[\s\S]*?1\s*!important/
        );
    }
);

test(
    'normal-user Abort hidden hardening remains intact',
    () => {
        assert.match(
            css,
            /#campfireChallengeAbortCurrent\[hidden\][\s\S]*?display:\s*none\s*!important/
        );
    }
);
