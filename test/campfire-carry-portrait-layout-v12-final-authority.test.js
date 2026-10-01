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
    'V12 publication is coherent',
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
    'V14 placement is universal and never restores Mission Note below game',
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

        const start =
            source.indexOf(
                'function ensureSoulNote()'
            );

        const end =
            source.indexOf(
                'function sync()',
                start
            );

        strictAssert.ok(
            start >= 0
        );

        strictAssert.ok(
            end > start
        );

        const block =
            source.slice(
                start,
                end
            );

        strictAssert.match(
            block,
            /V14 SOURCE OF TRUTH/
        );

        strictAssert.match(
            block,
            /header\.appendChild\(\s*note\s*\)/
        );

        strictAssert.doesNotMatch(
            block,
            /viewport\.insertAdjacentElement\(\s*['"]afterend['"]\s*,\s*note\s*\)/
        );
    }
);

test(
    'V13 footer uses exact left and right column contract',
    () => {
        assert.match(
            portrait,
            /memberControls\.appendChild\(\s*joinStatus\s*\)/
        );

        assert.match(
            portrait,
            /memberControls\.appendChild\(\s*badges\s*\)/
        );

        assert.match(
            css,
            /grid-template-areas:[\s\S]*"identity actions"[\s\S]*"status badges"/
        );

        assert.match(
            css,
            /campfire-challenge-member-actions[\s\S]*grid-area:[\s\S]*actions/
        );

        assert.match(
            css,
            /campfireChallengeJoinStatus[\s\S]*grid-area:[\s\S]*status/
        );

        assert.match(
            css,
            /campfirePortraitMemberBadges[\s\S]*grid-area:[\s\S]*badges/
        );
    }
);

test(
    'V13 footer keeps Ready and Leave Lobby horizontal',
    () => {
        assert.match(
            css,
            /\.campfire-challenge-member-actions[\s\S]*flex-flow:[\s\S]*row nowrap/
        );

        assert.match(
            css,
            /campfireChallengeReady[\s\S]*white-space:[\s\S]*nowrap/
        );
    }
);

test(
    'V13 moves existing nodes and does not clone gameplay/footer controls',
    () => {
        assert.doesNotMatch(
            portrait,
            /note\.cloneNode/
        );

        assert.doesNotMatch(
            portrait,
            /joinStatus\.cloneNode/
        );

        assert.doesNotMatch(
            portrait,
            /badges\.cloneNode/
        );
    }
);
