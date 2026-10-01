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
            /portal-portrait-polish\.css\?v=12/
        );

        assert.match(
            html,
            /campfire-carry-portrait\.js\?v=12/
        );

        assert.match(
            sw,
            /portal-portrait-polish\.css\?v=12/
        );

        assert.match(
            sw,
            /campfire-carry-portrait\.js\?v=12/
        );

        assert.match(
            sw,
            /const CACHE_NAME = 'fog-portal-v119';/
        );
    }
);

test(
    'V12 ensureSoulNote owns the authoritative universal placement',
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
            /CARRY PORTRAIT V12 — FINAL UNIVERSAL NOTE ORDER/
        );

        strictAssert.match(
            source,
            /note\.parentElement !== controller/
        );

        strictAssert.match(
            source,
            /portraitV12Header[\s\S]*?insertAdjacentElement\(\s*'afterend',\s*note\s*\)/
        );

        strictAssert.match(
            source,
            /note\.insertAdjacentElement\(\s*'afterend',\s*viewport\s*\)/
        );

        strictAssert.match(
            source,
            /viewport\.insertAdjacentElement\(\s*'afterend',\s*portraitV12Gamepad\s*\)/
        );
    }
);

test(
    'V12 order is pinned Header Mission Game Controls Signals',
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
            /\[portraitV12Header,\s*'1'\]/
        );

        strictAssert.match(
            source,
            /\[note,\s*'2'\]/
        );

        strictAssert.match(
            source,
            /\[viewport,\s*'3'\]/
        );

        strictAssert.match(
            source,
            /\[portraitV12Gamepad,\s*'4'\]/
        );

        strictAssert.match(
            source,
            /\[portraitV12Signals,\s*'5'\]/
        );

        strictAssert.match(
            source,
            /node\.style\.setProperty\(\s*'order',\s*order,\s*'important'\s*\)/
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
