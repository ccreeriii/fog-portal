'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');

const liveJs = fs.readFileSync(
    path.join(
        root,
        'public/js/campfire-challenge-live.js'
    ),
    'utf8'
);

const liveCss = fs.readFileSync(
    path.join(
        root,
        'public/css/campfire-challenge-live.css'
    ),
    'utf8'
);

const indexHtml = fs.readFileSync(
    path.join(
        root,
        'public/index.html'
    ),
    'utf8'
);

const sw = fs.readFileSync(
    path.join(
        root,
        'public/sw.js'
    ),
    'utf8'
);


function functionSlice(
    source,
    startMarker,
    endMarker
) {
    const start =
        source.indexOf(
            startMarker
        );

    assert.notEqual(
        start,
        -1,
        `missing ${startMarker}`
    );

    const end =
        source.indexOf(
            endMarker,
            start +
                startMarker.length
        );

    assert.notEqual(
        end,
        -1,
        `missing ${endMarker}`
    );

    return source.slice(
        start,
        end
    );
}


test(
    'Abort & Reset is rendered only for the local manager permission set',
    () => {
        const renderAbort =
            functionSlice(
                liveJs,
                'function renderAbortCurrentControl()',
                'function clearAbortedChallengeState('
            );

        assert.match(
            renderAbort,
            /managerPermission\(\)/
        );

        assert.doesNotMatch(
            renderAbort,
            /state\.snapshot\.can_manage/
        );

        const abortAction =
            functionSlice(
                liveJs,
                'async function abortCurrentChallenge()',
                'function renderSnapshot()'
            );

        assert.match(
            abortAction,
            /managerPermission\(\)/
        );

        assert.doesNotMatch(
            abortAction,
            /state\.snapshot\.can_manage/
        );
    }
);


test(
    'winner celebration has a non-destructive dismiss control that stays dismissed for the same presentation',
    () => {
        assert.match(
            liveJs,
            /campfireChallengeMissingFlameWinnerClose/
        );

        assert.match(
            liveJs,
            /Close winner celebration/
        );

        assert.match(
            liveJs,
            /dismissedPresentationKey/
        );

        assert.match(
            liveJs,
            /winner\.hidden\s*=\s*true/
        );

        assert.match(
            liveJs,
            /campfireChallengeProjectorClose/
        );

        assert.doesNotMatch(
            functionSlice(
                liveJs,
                "closeButton?.addEventListener(",
                "surface.appendChild("
            ),
            /abort|reset|requestJson|fetch\(/i
        );
    }
);


test(
    'winner title is forced bright with strong celebration glow',
    () => {
        assert.match(
            liveCss,
            /\.campfire-mission-winner__title\s*\{[\s\S]*color:\s*#FFF8DD\s*!important/
        );

        assert.match(
            liveCss,
            /-webkit-text-fill-color:\s*#FFF8DD/
        );

        assert.match(
            liveCss,
            /\.campfire-mission-winner__title\s*\{[\s\S]*text-shadow:/
        );

        assert.match(
            liveCss,
            /\.campfire-mission-winner__close\s*\{/
        );
    }
);


test(
    'Campfire live UI publication revisions are bumped without cache clearing',
    () => {
        assert.match(
            indexHtml,
            /campfire-challenge-live\.css\?v=8/
        );

        assert.match(
            indexHtml,
            /campfire-challenge-live\.js\?v=12/
        );

        assert.match(
            sw,
            /const CACHE_NAME = 'fog-portal-v110';/
        );
    }
);
