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
    'V10 publication is coherent',
    () => {
        assert.match(
            html,
            /portal-portrait-polish\.css\?v=10/
        );

        assert.match(
            html,
            /campfire-carry-portrait\.js\?v=10/
        );

        assert.match(
            sw,
            /portal-portrait-polish\.css\?v=10/
        );

        assert.match(
            sw,
            /campfire-carry-portrait\.js\?v=10/
        );

        assert.match(
            sw,
            /const CACHE_NAME = 'fog-portal-v119';/
        );
    }
);

test(
    'V10 physically moves the real Mission Note above the real game viewport',
    () => {
        assert.match(
            portrait,
            /function carryPortraitV10DreamLayout/
        );

        assert.match(
            portrait,
            /controller\.insertBefore\(\s*note,\s*viewport\s*\)/
        );

        assert.doesNotMatch(
            portrait,
            /note\.cloneNode/
        );
    }
);

test(
    'V10 physically composes the real member footer without cloning controls',
    () => {
        assert.match(
            portrait,
            /memberControls\.appendChild\(\s*joinStatus\s*\)/
        );

        assert.match(
            portrait,
            /memberControls\.appendChild\(\s*badges\s*\)/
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

test(
    'V10 makes only game viewport height responsive to visible phone height',
    () => {
        assert.match(
            portrait,
            /visualViewport/
        );

        assert.match(
            portrait,
            /const fixedHeight/
        );

        assert.match(
            portrait,
            /const availableHeight/
        );

        assert.match(
            portrait,
            /gameWidth \* 0\.92/
        );

        assert.match(
            portrait,
            /viewport\.style\.setProperty\(\s*'height'/
        );

        assert.match(
            portrait,
            /carryPortraitV10Geometry/
        );
    }
);

test(
    'V10 member footer is a two-column two-row white card',
    () => {
        assert.match(
            css,
            /campfireChallengeMemberControls\.carry-portrait-v10-footer/
        );

        assert.match(
            css,
            /grid-template-columns:[\s\S]*minmax\(0,\s*1fr\)[\s\S]*auto/
        );

        assert.match(
            css,
            /grid-template-rows:[\s\S]*auto[\s\S]*auto/
        );

        assert.match(
            css,
            /background:[\s\S]*#fffdf9\s*!important/
        );
    }
);

test(
    'V10 places join status left and controller status below buttons on right',
    () => {
        assert.match(
            css,
            /#campfireChallengeJoinStatus[\s\S]*grid-column:[\s\S]*1\s*!important[\s\S]*grid-row:[\s\S]*2\s*!important/
        );

        assert.match(
            css,
            /#campfirePortraitMemberBadges[\s\S]*grid-column:[\s\S]*2\s*!important[\s\S]*grid-row:[\s\S]*2\s*!important/
        );

        assert.match(
            css,
            /\.campfire-challenge-member-actions[\s\S]*grid-column:[\s\S]*2\s*!important[\s\S]*grid-row:[\s\S]*1\s*!important/
        );
    }
);

test(
    'V10 prevents the footer from overlaying the game controller',
    () => {
        assert.match(
            css,
            /#campfireChallengeMemberControls\.carry-portrait-v10-footer:not\(\[hidden\]\)[\s\S]*position:\s*static\s*!important/
        );

        assert.match(
            css,
            /#campfireChallengeJoinPanel:not\(\[hidden\]\)[\s\S]*position:\s*static\s*!important/
        );
    }
);

test(
    'V10 keeps game width nearly full while allowing variable height',
    () => {
        assert.match(
            css,
            /carry-flame-viewport--controller[\s\S]*width:\s*calc\(100%\s*-\s*6px\)\s*!important/
        );

        assert.match(
            css,
            /carry-flame-viewport--controller[\s\S]*overflow:[\s\S]*hidden\s*!important/
        );

        assert.match(
            portrait,
            /aspect-ratio'[\s\S]*'auto'/
        );
    }
);
