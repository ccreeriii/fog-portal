const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

function source(relativePath) {
    return fs.readFileSync(
        path.join(root, relativePath),
        'utf8'
    );
}

const html =
    source('public/index.html');

const sw =
    source('public/sw.js');

const css =
    source(
        'public/css/portal-portrait-polish.css'
    );

const portrait =
    source(
        'public/js/campfire-carry-portrait.js'
    );

const mission =
    source(
        'lib/campfire-missions/carry-the-flame.js'
    );

const physics =
    source(
        'lib/campfire-missions/carry-the-flame-physics.js'
    );

test(
    'portrait screenshot layout V2 is published coherently',
    () => {
        assert.match(
            html,
            /portal-portrait-polish\.css\?v=14/
        );

        assert.match(
            html,
            /campfire-carry-portrait\.js\?v=14/
        );

        assert.match(
            sw,
            /portal-portrait-polish\.css\?v=14/
        );

        assert.match(
            sw,
            /campfire-carry-portrait\.js\?v=14/
        );

        assert.match(
            sw,
            /const CACHE_NAME = 'fog-portal-v119'/
        );
    }
);

test(
    'duplicate mission prompt is removed from the game surface',
    () => {
        assert.match(
            css,
            /campfireCarryFlamePrompt[\s\S]*display:\s*none/
        );

        assert.match(
            portrait,
            /campfireCarryFlamePrompt/
        );

        assert.match(
            portrait,
            /prompt\.hidden\s*=\s*true/
        );
    }
);

test(
    'successful controller identity moves to the compact member footer',
    () => {
        assert.match(
            portrait,
            /campfireChallengeControllerStateTitle/
        );

        assert.match(
            portrait,
            /campfirePortraitLiveBadge/
        );

        assert.match(
            portrait,
            /campfirePortraitControllerBadge/
        );

        assert.match(
            portrait,
            /carry-portrait-has-controller/
        );

        assert.match(
            css,
            /carry-portrait-has-controller[\s\S]*campfireChallengeControllerConsole[\s\S]*display:\s*none/
        );
    }
);

test(
    'claim and recover remain available until a usable controller lease is active',
    () => {
        assert.match(
            html,
            /id="campfireChallengeControllerClaim"/
        );

        assert.match(
            html,
            /id="campfireChallengeControllerRecover"/
        );

        assert.match(
            portrait,
            /controllerGameplayReady/
        );

        assert.match(
            portrait,
            /hasUsableController/
        );

        assert.match(
            portrait,
            /controllerGameplayReady\(\)[\s\S]*fallbackVisible[\s\S]*hasUsableController[\s\S]*carry-portrait-has-controller/
        );

        assert.match(
            css,
            /body\.carry-portrait-has-controller[\s\S]*#campfireChallengeControllerConsole[\s\S]*display:\s*none/
        );
    }
);

test(
    'legacy portrait contract follows the V6 real-node runtime mount without cloning it',
    () => {
        assert.match(
            portrait,
            /function ensurePortraitMount\(\)/
        );

        assert.match(
            portrait,
            /const usable\s*=\s*controllerGameplayReady\(\)/
        );

        assert.match(
            portrait,
            /mount\.appendChild\(\s*controller\s*\)/
        );

        assert.match(
            portrait,
            /consoleNode\.appendChild\(\s*controller\s*\)/
        );

        assert.doesNotMatch(
            portrait,
            /cloneNode\s*\(/
        );
    }
);

test(
    'mobile control order is Move, contextual action, Jump',
    () => {
        assert.match(
            portrait,
            /campfireCarryFlameJump/
        );

        assert.match(
            portrait,
            /actions\.insertAdjacentElement\(\s*'afterend',\s*jump/
        );

        assert.match(
            css,
            /carry-flame-dpad[\s\S]*grid-column:\s*1/
        );

        assert.match(
            css,
            /carry-flame-action-pad[\s\S]*grid-column:\s*2/
        );

        assert.match(
            css,
            /campfireCarryFlameJump[\s\S]*grid-column:\s*3/
        );
    }
);

test(
    'legacy Mission Note source remains available while V12 owns final placement',
    () => {
        assert.match(
            css,
            /carry-flame-viewport--controller[\s\S]*aspect-ratio:\s*1\s*\/\s*1/
        );

        assert.match(
            css,
            /carry-flame-soul-note/
        );

        assert.match(
            portrait,
            /1 Thessalonians 5:11/
        );
    }
);

test(
    'accepted gameplay authority remains unchanged',
    () => {
        assert.match(
            mission,
            /const KEEPER_BODY_SIZE = 96;/
        );

        assert.match(
            physics,
            /const PLAYER_WIDTH = 96;/
        );

        assert.match(
            physics,
            /const PLAYER_HEIGHT = 96;/
        );

        assert.match(
            physics,
            /const JUMP_IMPULSE = 960;/
        );

        assert.match(
            physics,
            /const GRAVITY = 1800;/
        );

        assert.match(
            physics,
            /const PASS_RANGE = 267;/
        );
    }
);
