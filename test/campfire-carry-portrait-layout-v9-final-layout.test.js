import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname =
    path.dirname(
        fileURLToPath(
            import.meta.url
        )
    );

const root =
    path.resolve(
        __dirname,
        '..'
    );

const read =
    file =>
        fs.readFileSync(
            path.join(
                root,
                file
            ),
            'utf8'
        );

const css =
    read(
        'public/css/portal-portrait-polish.css'
    );

const portrait =
    read(
        'public/js/campfire-carry-portrait.js'
    );

const index =
    read(
        'public/index.html'
    );

const sw =
    read(
        'public/sw.js'
    );

test(
    'V9 publication is coherent',
    () => {
        assert.match(
            index,
            /portal-portrait-polish\.css\?v=10/
        );

        assert.match(
            index,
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
            /fog-portal-v119/
        );
    }
);

test(
    'V9 removes the retired 372px geometry cap',
    () => {
        const start =
            portrait.indexOf(
                'function syncPortraitV6Geometry('
            );

        const end =
            portrait.indexOf(
                'function syncControllerStateLocation()',
                start
            );

        assert.ok(
            start >= 0 &&
            end > start
        );

        const geometry =
            portrait.slice(
                start,
                end
            );

        assert.match(
            geometry,
            /mountWidth\s*-\s*6/
        );

        assert.match(
            geometry,
            /screenWidth\s*-\s*6/
        );

        assert.doesNotMatch(
            geometry,
            /^\s*372\s*,?\s*$/m
        );
    }
);

test(
    'V9 removes Challenge parent side padding during gameplay',
    () => {
        assert.match(
            css,
            /#campfireChallengeExperience[\s\S]*padding-left:\s*0\s*!important/
        );

        assert.match(
            css,
            /#campfireChallengeExperience[\s\S]*padding-right:\s*0\s*!important/
        );
    }
);

test(
    'V9 visually places Mission Note above game and controls below game',
    () => {
        assert.match(
            css,
            /#campfireCarryFlameSoulNote[\s\S]*order:\s*2\s*!important/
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
    'V9 tutorial fills the resized viewport',
    () => {
        assert.match(
            css,
            /campfireCarryFlameTutorial[\s\S]*inset:\s*0\s*!important/
        );

        assert.match(
            css,
            /campfireCarryFlameTutorial[\s\S]*width:\s*100%\s*!important/
        );

        assert.match(
            css,
            /campfireCarryFlameTutorial[\s\S]*height:\s*100%\s*!important/
        );
    }
);

test(
    'V9 disables iOS selection callout in Carry UI',
    () => {
        assert.match(
            css,
            /#campfireCarryPortraitMount \*[\s\S]*-webkit-touch-callout:\s*none\s*!important/
        );

        assert.match(
            css,
            /#campfireCarryPortraitMount \*[\s\S]*user-select:\s*none\s*!important/
        );
    }
);

test(
    'V9 moves the real controller badges into the flexible member footer',
    () => {
        assert.match(
            portrait,
            /function carryPortraitV9FinalLayout/
        );

        assert.match(
            portrait,
            /memberControls\.appendChild\(\s*badges\s*\)/
        );

        assert.doesNotMatch(
            portrait,
            /badges\.cloneNode/
        );

        assert.match(
            css,
            /#campfirePortraitMemberBadges[\s\S]*grid-column:\s*2\s*!important/
        );

        assert.match(
            css,
            /#campfirePortraitMemberBadges[\s\S]*grid-row:\s*2\s*!important/
        );
    }
);

test(
    'V9 footer stays normal-flow and auto-height',
    () => {
        assert.match(
            css,
            /#campfireChallengeMemberControls[\s\S]*position:\s*relative\s*!important/
        );

        assert.match(
            css,
            /#campfireChallengeMemberControls[\s\S]*height:\s*auto\s*!important/
        );

        assert.match(
            css,
            /#campfireChallengeMemberControls[\s\S]*max-height:\s*none\s*!important/
        );
    }
);
