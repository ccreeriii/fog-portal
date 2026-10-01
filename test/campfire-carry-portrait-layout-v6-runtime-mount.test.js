const test =
    require('node:test');

const assert =
    require('node:assert/strict');

const fs =
    require('node:fs');

const path =
    require('node:path');

const ROOT =
    path.resolve(
        __dirname,
        '..'
    );

function read(file) {
    return fs.readFileSync(
        path.join(
            ROOT,
            file
        ),
        'utf8'
    );
}

const html =
    read(
        'public/index.html'
    );

const css =
    read(
        'public/css/portal-portrait-polish.css'
    );

const portrait =
    read(
        'public/js/campfire-carry-portrait.js'
    );

const sw =
    read(
        'public/sw.js'
    );

test(
    'V6 portrait assets publish while SW generation stays v119',
    () => {
        assert.match(
            html,
            /portal-portrait-polish\.css\?v=11/
        );

        assert.match(
            html,
            /campfire-carry-portrait\.js\?v=11/
        );

        assert.match(
            sw,
            /portal-portrait-polish\.css\?v=11/
        );

        assert.match(
            sw,
            /campfire-carry-portrait\.js\?v=11/
        );

        assert.match(
            sw,
            /const CACHE_NAME = 'fog-portal-v119';/
        );
    }
);

test(
    'portrait stylesheet is loaded after both immersive game layout sheets',
    () => {
        const portraitIndex =
            html.indexOf(
                '/css/portal-portrait-polish.css?v=11'
            );

        const challengeIndex =
            html.indexOf(
                '/css/campfire-challenge-immersive.css'
            );

        const gameIndex =
            html.indexOf(
                '/css/game-immersive.css'
            );

        assert.ok(
            portraitIndex >
                challengeIndex
        );

        assert.ok(
            portraitIndex >
                gameIndex
        );
    }
);

test(
    'controller remains in original console while Claim or Recover fallback is active',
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
            /if \(!usable\)[\s\S]*consoleNode\.appendChild\([\s\S]*controller/
        );

        assert.match(
            portrait,
            /carry-portrait-controller-fallback/
        );
    }
);

test(
    'usable controller moves the original runtime node into a dedicated portrait mount',
    () => {
        assert.match(
            portrait,
            /campfireCarryPortraitMount/
        );

        assert.match(
            portrait,
            /mount\.appendChild\([\s\S]*controller/
        );

        assert.doesNotMatch(
            portrait,
            /controller\.cloneNode/
        );
    }
);

test(
    'V6 applies final runtime geometry directly to real Carry nodes',
    () => {
        assert.match(
            portrait,
            /function syncPortraitV6Geometry/
        );

        assert.match(
            portrait,
            /campfireCarryFlameControllerCanvas/
        );

        assert.match(
            portrait,
            /setV6Important\([\s\S]*viewport[\s\S]*'height'[\s\S]*sizePx/
        );

        assert.match(
            portrait,
            /setV6Important\([\s\S]*canvas[\s\S]*'height'[\s\S]*'100%'/
        );

        assert.match(
            portrait,
            /setV6Important\([\s\S]*gamepad[\s\S]*'position'[\s\S]*'relative'/
        );
    }
);

test(
    'fallback controller is visually suppressed while Recover Control remains usable',
    () => {
        assert.match(
            css,
            /#campfireCarryFlameController\.carry-portrait-controller-fallback[\s\S]*display:\s*none\s*!important/
        );

        assert.match(
            css,
            /#campfireCarryPortraitMount\[hidden\][\s\S]*display:\s*none\s*!important/
        );
    }
);
