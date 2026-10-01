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
            /portal-portrait-polish\.css\?v=15/
        );

        assert.match(
            html,
            /campfire-carry-portrait\.js\?v=16/
        );

        assert.match(
            sw,
            /portal-portrait-polish\.css\?v=15/
        );

        assert.match(
            sw,
            /campfire-carry-portrait\.js\?v=16/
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
                '/css/portal-portrait-polish.css?v=15'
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
    'V14 applies width-preserving height-responsive geometry to real Carry nodes',
    () => {
        const strictAssert =
            require('node:assert/strict');

        const fs =
            require('node:fs');

        const path =
            require('node:path');

        const source =
            fs.readFileSync(
                path.join(
                    __dirname,
                    '..',
                    'public/js/campfire-carry-portrait.js'
                ),
                'utf8'
            );

        strictAssert.match(
            source,
            /function syncPortraitV6Geometry/
        );

        strictAssert.match(
            source,
            /const gameWidth/
        );

        strictAssert.match(
            source,
            /let gameHeight/
        );

        strictAssert.match(
            source,
            /const widthPx/
        );

        strictAssert.match(
            source,
            /const heightPx/
        );

        strictAssert.match(
            source,
            /setV6Important\(\s*viewport,\s*['"]width['"]\s*,\s*widthPx\s*\)/
        );

        strictAssert.match(
            source,
            /setV6Important\(\s*viewport,\s*['"]height['"]\s*,\s*heightPx\s*\)/
        );

        strictAssert.match(
            source,
            /setV6Important\(\s*canvas,\s*['"]width['"]\s*,\s*['"]100%['"]\s*\)/
        );

        strictAssert.match(
            source,
            /setV6Important\(\s*canvas,\s*['"]height['"]\s*,\s*['"]100%['"]\s*\)/
        );

        /*
         * V14 requirement:
         * shorter phones yield GAME HEIGHT only;
         * viewport width remains independently preserved.
         */
        strictAssert.doesNotMatch(
            source,
            /setV6Important\(\s*viewport,\s*['"]height['"]\s*,\s*sizePx\s*\)/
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
