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
    'V14 publication is coherent',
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
    'Mission Note is physically nested in player header',
    () => {
        assert.match(
            portrait,
            /V14 SOURCE OF TRUTH/
        );

        assert.match(
            portrait,
            /header\.appendChild\(\s*note\s*\)/
        );

        assert.match(
            portrait,
            /carry-portrait-v14-header-note/
        );

        assert.match(
            css,
            /carry-portrait-v14-header-note[\s\S]*grid-column:[\s\S]*1 \/ -1/
        );
    }
);

test(
    'V14 controller top-level order is Header Game Controls Signals',
    () => {
        assert.match(
            portrait,
            /controller\.append\(\s*header,\s*viewport,\s*gamepad,\s*signals\s*\)/
        );

        assert.match(
            portrait,
            /\[header,\s*'1'\]/
        );

        assert.match(
            portrait,
            /\[viewport,\s*'2'\]/
        );

        assert.match(
            portrait,
            /\[gamepad,\s*'3'\]/
        );

        assert.match(
            portrait,
            /\[signals,\s*'4'\]/
        );
    }
);

test(
    'V14 phone geometry yields only game height',
    () => {
        assert.match(
            portrait,
            /const gameWidth/
        );

        assert.match(
            portrait,
            /let gameHeight/
        );

        assert.match(
            portrait,
            /outerHeight\(\s*memberControls\s*\)/
        );

        assert.match(
            portrait,
            /'height',\s*heightPx/
        );

        assert.match(
            portrait,
            /'width',\s*widthPx/
        );
    }
);

test(
    'V14 footer uses left identity-status and right actions-badges grid',
    () => {
        assert.match(
            portrait,
            /carry-portrait-v14-footer/
        );

        assert.match(
            portrait,
            /"identity actions" "status badges"/
        );

        assert.match(
            css,
            /"identity actions"[\s\S]*"status badges"/
        );
    }
);

test(
    'V14 disables iOS long-press selection in active game view',
    () => {
        assert.match(
            css,
            /-webkit-touch-callout:\s*none\s*!important/
        );

        assert.match(
            css,
            /-webkit-user-select:\s*none\s*!important/
        );

        assert.match(
            portrait,
            /__carryPortraitLongPressGuardV14/
        );

        assert.match(
            portrait,
            /'contextmenu'/
        );

        assert.match(
            portrait,
            /'selectstart'/
        );

        assert.match(
            portrait,
            /'dragstart'/
        );
    }
);
