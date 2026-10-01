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
            /fog-portal-v119/
        );
    }
);

test(
    'V12 physically enforces Header Mission Game Controls Signals',
    () => {
        assert.match(
            portrait,
            /carry-portrait-v12-final-layout/
        );

        assert.match(
            portrait,
            /header\.insertAdjacentElement\(\s*'afterend',\s*note\s*\)/
        );

        assert.match(
            portrait,
            /note\.insertAdjacentElement\(\s*'afterend',\s*viewport\s*\)/
        );

        assert.match(
            portrait,
            /viewport\.insertAdjacentElement\(\s*'afterend',\s*gamepad\s*\)/
        );

        assert.match(
            css,
            /campfireCarryFlameSoulNote[\s\S]*order:\s*2\s*!important/
        );

        assert.match(
            css,
            /carry-flame-viewport--controller[\s\S]*order:\s*3\s*!important/
        );

        assert.match(
            css,
            /carry-flame-gamepad[\s\S]*order:\s*4\s*!important/
        );
    }
);

test(
    'V12 has no desktop branch that restores Mission Note below game',
    () => {
        const marker =
            portrait.indexOf(
                'CARRY PORTRAIT V12 — FINAL UNIVERSAL NOTE ORDER'
            );

        assert.ok(
            marker >= 0
        );

        const end =
            portrait.indexOf(
                'syncSoulNoteCopy();',
                marker
            );

        const block =
            portrait.slice(
                marker,
                end
            );

        assert.doesNotMatch(
            block,
            /portraitV11Mobile/
        );

        assert.doesNotMatch(
            block,
            /viewport\.insertAdjacentElement\(\s*'afterend',\s*note/
        );
    }
);

test(
    'V12 footer uses exact left and right column contract',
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
    'V12 footer keeps Ready and Leave Lobby horizontal',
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
    'V12 moves existing nodes and does not clone gameplay/footer controls',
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
