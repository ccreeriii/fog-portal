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

const portrait =
    fs.readFileSync(
        path.join(
            ROOT,
            'public/js/campfire-carry-portrait.js'
        ),
        'utf8'
    );

const html =
    fs.readFileSync(
        path.join(
            ROOT,
            'public/index.html'
        ),
        'utf8'
    );

const sw =
    fs.readFileSync(
        path.join(
            ROOT,
            'public/sw.js'
        ),
        'utf8'
    );

test(
    'V11 portrait publication is coherent',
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
            /const CACHE_NAME = 'fog-portal-v119';/
        );
    }
);

test(
    'V14 nests Mission Note inside the real player header above the game',
    () => {
        const source =
            require('node:fs')
                .readFileSync(
                    require('node:path').join(
                        __dirname,
                        '..',
                        'public/js/campfire-carry-portrait.js'
                    ),
                    'utf8'
                );

        const strictAssert =
            require('node:assert/strict');

        strictAssert.match(
            source,
            /V14 SOURCE OF TRUTH/
        );

        strictAssert.match(
            source,
            /header\.appendChild\(\s*note\s*\)/
        );

        strictAssert.match(
            source,
            /carry-portrait-v14-header-note/
        );

        strictAssert.match(
            source,
            /carry-portrait-v14-final-layout/
        );
    }
);

test(
    'V14 nests Mission Note inside the real player header above the game',
    () => {
        const source =
            require('node:fs')
                .readFileSync(
                    require('node:path').join(
                        __dirname,
                        '..',
                        'public/js/campfire-carry-portrait.js'
                    ),
                    'utf8'
                );

        const strictAssert =
            require('node:assert/strict');

        strictAssert.match(
            source,
            /V14 SOURCE OF TRUTH/
        );

        strictAssert.match(
            source,
            /header\.appendChild\(\s*note\s*\)/
        );

        strictAssert.match(
            source,
            /carry-portrait-v14-header-note/
        );

        strictAssert.match(
            source,
            /carry-portrait-v14-final-layout/
        );
    }
);

test(
    'Mission Note remains a real node and is never cloned',
    () => {
        assert.doesNotMatch(
            portrait,
            /note\.cloneNode/
        );
    }
);
