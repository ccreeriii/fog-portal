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

const read =
    file =>
        fs.readFileSync(
            path.join(
                ROOT,
                file
            ),
            'utf8'
        );

const portrait =
    read(
        'public/js/campfire-carry-portrait.js'
    );

const css =
    read(
        'public/css/portal-portrait-polish.css'
    );

const html =
    read(
        'public/index.html'
    );

const sw =
    read(
        'public/sw.js'
    );

test(
    'V13 publication is coherent',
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
            /fog-portal-v119/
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
    'controller badges are no longer initially created beside Campfire name',
    () => {
        assert.doesNotMatch(
            portrait,
            /campfire\.insertAdjacentElement\(\s*['"]afterend['"]\s*,\s*badges\s*\)/
        );

        assert.match(
            portrait,
            /memberControls\.appendChild\(\s*badges\s*\)/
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
    'V13 footer is left identity status and right actions badges',
    () => {
        assert.match(
            portrait,
            /grid-template-areas[\s\S]*"identity actions" "status badges"/
        );

        assert.match(
            portrait,
            /'grid-area',[\s\S]*'identity'/
        );

        assert.match(
            portrait,
            /'grid-area',[\s\S]*'actions'/
        );

        assert.match(
            portrait,
            /'grid-area',[\s\S]*'status'/
        );

        assert.match(
            portrait,
            /'grid-area',[\s\S]*'badges'/
        );
    }
);

test(
    'V13 footer receives final fallback CSS',
    () => {
        assert.match(
            css,
            /CARRY PORTRAIT V13 — SOURCE-OF-TRUTH FINAL LAYOUT/
        );

        assert.match(
            css,
            /carry-portrait-v13-footer/
        );

        assert.match(
            css,
            /"identity actions"[\s\S]*"status badges"/
        );
    }
);
