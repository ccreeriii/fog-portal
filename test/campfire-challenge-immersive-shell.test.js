'use strict';

const assert =
    require(
        'node:assert/strict'
    );

const fs =
    require(
        'node:fs'
    );

const path =
    require(
        'node:path'
    );

const test =
    require(
        'node:test'
    );

const ROOT =
    path.resolve(
        __dirname,
        '..'
    );

const read =
    relative =>
        fs.readFileSync(
            path.join(
                ROOT,
                relative
            ),
            'utf8'
        );

const html =
    read(
        'public/index.html'
    );

const css =
    read(
        'public/css/campfire-challenge-immersive.css'
    );

const js =
    read(
        'public/js/campfire-challenge-immersive.js'
    );

const sw =
    read(
        'public/sw.js'
    );

test(
    'Live Challenge publishes a dedicated immersive shell',
    () => {
        assert.match(
            html,
            /campfire-challenge-immersive\.css\?v=4/
        );

        assert.match(
            html,
            /campfire-challenge-immersive\.js\?v=7/
        );

        assert.match(
            css,
            /position:\s*fixed\s*!important/
        );

        assert.match(
            css,
            /height:\s*100dvh\s*!important/
        );

        assert.match(
            css,
            /campfire-challenge-immersive-active/
        );
    }
);

test(
    'Abort & Reset hidden state is author-CSS hardened',
    () => {
        assert.match(
            css,
            /#campfireChallengeAbortCurrent\[hidden\][\s\S]*?display:\s*none\s*!important/
        );

        assert.match(
            js,
            /function localManagerPermission\(\)[\s\S]*?access_discipleship[\s\S]*?edit_entries/
        );

        assert.match(
            css,
            /campfire-challenge-host-tools-open[\s\S]*?#campfireChallengeAbortCurrent:not\(\[hidden\]\)/
        );
    }
);

test(
    'participants and chat are progressive-disclosure panels',
    () => {
        assert.match(
            js,
            /campfireImmersivePanel[\s\S]*?participants/
        );

        assert.match(
            js,
            /campfireImmersivePanel[\s\S]*?chat/
        );

        assert.match(
            js,
            /setRosterOpen\(\s*false\s*\)/
        );

        assert.match(
            js,
            /setChatOpen\(\s*false\s*\)/
        );

        assert.match(
            css,
            /data-campfire-immersive-panel="participants"/
        );

        assert.match(
            css,
            /data-campfire-immersive-panel="chat"/
        );
    }
);

test(
    'immersive view starts after joining or for an authorized host',
    () => {
        assert.match(
            js,
            /function eligibleForImmersive\(\)[\s\S]*?memberJoined\(\)[\s\S]*?hostAvailable\(\)/
        );

        assert.match(
            js,
            /campfireChallengeMemberControls/
        );

        assert.match(
            js,
            /campfireChallengeJoin/
        );

        assert.match(
            js,
            /MutationObserver/
        );
    }
);

test(
    'Close exits presentation only and does not leave or abort the Challenge',
    () => {
        const start =
            js.indexOf(
                'function exitImmersive('
            );

        const end =
            js.indexOf(
                'function sync()',
                start
            );

        assert.ok(
            start >= 0 &&
            end > start
        );

        const source =
            js.slice(
                start,
                end
            );

        assert.doesNotMatch(
            source,
            /campfireChallengeLeave/
        );

        assert.doesNotMatch(
            source,
            /abortCurrentChallenge/
        );

        assert.doesNotMatch(
            source,
            /requestJson|fetch\s*\(/
        );

        assert.match(
            source,
            /classList\.remove/
        );
    }
);

test(
    'immersive shell offers standard browser Full Screen without replacing projector behavior',
    () => {
        assert.match(
            js,
            /requestFullscreen/
        );

        assert.match(
            js,
            /exitFullscreen/
        );

        assert.match(
            js,
            /fullscreenElement/
        );

        assert.match(
            html,
            /id="campfireChallengeProjectorFullscreen"/
        );
    }
);

test(
    'host controls are presentation-collapsed without changing authoritative host hidden state',
    () => {
        assert.match(
            js,
            /function hostAvailable\(\)[\s\S]*?!host\.hidden[\s\S]*?localManagerPermission\(\)/
        );

        assert.match(
            css,
            /campfire-challenge-immersive-active:not\([\s\S]*?campfire-challenge-host-tools-open[\s\S]*?#campfireChallengeHostConsole:not\(\[hidden\]\)[\s\S]*?display:\s*none/
        );

        assert.match(
            css,
            /#campfireChallengeHostConsole\[hidden\][\s\S]*?display:\s*none/
        );
    }
);

test(
    'Host Tools open state is applied on the body element itself',
    () => {
        assert.match(
            css,
            /body\.campfire-challenge-immersive-active\.campfire-challenge-host-tools-open/
        );

        assert.doesNotMatch(
            css,
            /body\.campfire-challenge-immersive-active\s+\.campfire-challenge-host-tools-open/
        );
    }
);

test(
    'immersive publication advances the service-worker generation',
    () => {
        assert.match(
            sw,
            /const CACHE_NAME = 'fog-portal-v119';/
        );

        assert.doesNotMatch(
            sw,
            /const CACHE_NAME = 'fog-portal-v100';/
        );
    }
);
