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
    'ensureSoulNote owns the authoritative mobile placement',
    () => {
        const start =
            portrait.indexOf(
                'function ensureSoulNote()'
            );

        const end =
            portrait.indexOf(
                'function sync()',
                start
            );

        assert.ok(
            start >= 0 &&
            end > start
        );

        const block =
            portrait.slice(
                start,
                end
            );

        assert.match(
            block,
            /CARRY PORTRAIT V11 — AUTHORITATIVE NOTE ORDER/
        );

        assert.match(
            block,
            /controller\.insertBefore\(\s*note,\s*viewport\s*\)/
        );
    }
);

test(
    'mobile order is pinned Header Mission Game Controls Signals',
    () => {
        const start =
            portrait.indexOf(
                'CARRY PORTRAIT V11 — AUTHORITATIVE NOTE ORDER'
            );

        const end =
            portrait.indexOf(
                'syncSoulNoteCopy();',
                start
            );

        const block =
            portrait.slice(
                start,
                end
            );

        assert.match(
            block,
            /setPortraitV11Order\(\s*portraitV11Header,\s*'1'\s*\)/
        );

        assert.match(
            block,
            /setPortraitV11Order\(\s*note,\s*'2'\s*\)/
        );

        assert.match(
            block,
            /setPortraitV11Order\(\s*viewport,\s*'3'\s*\)/
        );

        assert.match(
            block,
            /setPortraitV11Order\(\s*portraitV11Gamepad,\s*'4'\s*\)/
        );

        assert.match(
            block,
            /setPortraitV11Order\(\s*portraitV11Signals,\s*'5'\s*\)/
        );

        assert.match(
            block,
            /node\.style\.setProperty\(\s*'order',\s*value,\s*'important'\s*\)/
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
