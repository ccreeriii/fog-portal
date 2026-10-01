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
    'V15 publication is coherent',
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
    'V15 preserves the accepted V14 upper Carry layout',
    () => {
        assert.match(
            portrait,
            /V14 SOURCE OF TRUTH/
        );

        assert.match(
            portrait,
            /carry-portrait-v14-header-note/
        );

        assert.match(
            portrait,
            /carry-portrait-v14-final-layout/
        );
    }
);

test(
    'V15 footer presents full controller status as one visual line',
    () => {
        assert.match(
            portrait,
            /carry-portrait-v15-controller-status/
        );

        assert.match(
            portrait,
            /controllerBadge\.textContent[\s\S]*slotText/
        );

        assert.match(
            portrait,
            /liveBadge\.textContent[\s\S]*['"]Live['"]/
        );

        assert.match(
            css,
            /carry-portrait-v15-controller-status/
        );

        assert.match(
            css,
            /grid-area:[\s\S]*badges/
        );

        assert.match(
            css,
            /white-space:[\s\S]*nowrap/
        );
    }
);

test(
    'V15 keeps footer as left identity-status and right controls-status',
    () => {
        assert.match(
            css,
            /"identity actions"[\s\S]*"status badges"/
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
    'V15 removes separate pill styling from Live and Controller',
    () => {
        assert.match(
            css,
            /campfirePortraitLiveBadge:not\(\[hidden\]\)[\s\S]*background:[\s\S]*none\s*!important/
        );

        assert.match(
            css,
            /campfirePortraitControllerBadge:not\(\[hidden\]\)[\s\S]*background:[\s\S]*none\s*!important/
        );
    }
);

test(
    'V15 disables selection and callout across entire Open Game View',
    () => {
        assert.match(
            portrait,
            /campfire-challenge-immersive-active/
        );

        assert.match(
            portrait,
            /selectionchange/
        );

        assert.match(
            portrait,
            /removeAllRanges/
        );

        assert.match(
            portrait,
            /contextmenu/
        );

        assert.match(
            css,
            /body\.campfire-challenge-immersive-active/
        );

        assert.match(
            css,
            /-webkit-touch-callout:[\s\S]*none\s*!important/
        );

        assert.match(
            css,
            /-webkit-user-select:[\s\S]*none\s*!important/
        );

        assert.match(
            css,
            /touch-action:[\s\S]*none\s*!important/
        );
    }
);
