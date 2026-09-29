'use strict';

const fs =
    require('node:fs');

const path =
    require('node:path');

const test =
    require('node:test');

const assert =
    require('node:assert/strict');

const root =
    path.resolve(
        __dirname,
        '..'
    );

function read(relativePath) {
    return fs.readFileSync(
        path.join(
            root,
            relativePath
        ),
        'utf8'
    );
}

test(
    'Reusable Member Access QR supports activation, claimed, signed-in and review routing',
    () => {
        const html =
            read(
                'public/claim/index.html'
            );

        const js =
            read(
                'public/js/claim.js'
            );

        assert.match(
            html,
            /id="memberAccessResolved"/
        );

        assert.match(
            html,
            /id="memberAccessSignIn"/
        );

        assert.match(
            html,
            /id="memberAccessRecovery"/
        );

        assert.match(
            html,
            /id="memberAccessContinue"/
        );

        assert.match(
            html,
            /\/js\/claim\.js\?v=2/
        );

        assert.match(
            js,
            /\^#access=/
        );

        assert.match(
            js,
            /\/api\/member-access\/preview/
        );

        assert.match(
            js,
            /access_code/
        );

        assert.match(
            js,
            /preview\.state ===\s*'activation'/
        );

        assert.match(
            js,
            /preview\.state ===\s*'claimed'/
        );

        assert.match(
            js,
            /preview\.state ===\s*'signed_in'/
        );

        assert.match(
            js,
            /preview\.state ===\s*'admin_review'/
        );

        assert.match(
            js,
            /preview\.activation_token/
        );

        assert.match(
            js,
            /\/api\/account-claim\/activate-password/
        );

        assert.match(
            js,
            /\/api\/account-claim\/activate-google/
        );
    }
);

test(
    'Challenge management exposes confirmed Abort & Reset and returns to a reusable host state',
    () => {
        const js =
            read(
                'public/js/campfire-challenge.js'
            );

        assert.match(
            js,
            /EVENT_READINESS_ABORT_RESET_20260927/
        );

        assert.match(
            js,
            /Abort & Reset/
        );

        assert.match(
            js,
            /window\.confirm/
        );

        assert.match(
            js,
            /\/api\/admin\/campfire-challenges\/\$\{challenge\.id\}\/abort/
        );

        assert.match(
            js,
            /resetForm\(\)/
        );

        assert.match(
            js,
            /loadChallenges\(\)/
        );

        assert.match(
            js,
            /loadLobby\(\{/
        );

        assert.match(
            js,
            /Campfire membership and Life Points will not be changed/
        );
    }
);

test(
    'Live Host Console exposes authoritative Abort & Reset and handles server abort broadcast',
    () => {
        const html =
            read(
                'public/index.html'
            );

        const live =
            read(
                'public/js/campfire-challenge-live.js'
            );

        assert.match(
            html,
            /id="campfireChallengeAbortCurrent"/
        );

        assert.match(
            html,
            /Abort &amp; Reset/
        );

        assert.match(
            html,
            /\/js\/app\.js\?v=13\.11/
        );

        assert.match(
            html,
            /\/js\/campfire-challenge\.js\?v=6/
        );

        assert.match(
            html,
            /\/js\/campfire-challenge-live\.js\?v=13/
        );

        assert.match(
            live,
            /EVENT_READINESS_LIVE_ABORT_20260927/
        );

        assert.match(
            live,
            /state\.snapshot\s*&&\s*state\.snapshot\.can_manage/
        );

        assert.match(
            live,
            /\/api\/admin\/campfire-challenges\/\$\{challengeId\}\/abort/
        );

        assert.match(
            live,
            /'challenge:aborted'/
        );

        assert.match(
            live,
            /clearAbortedChallengeState/
        );

        assert.match(
            live,
            /removeItem\(\s*leaseStorageKey/
        );

        assert.match(
            live,
            /disconnectSocket\(\)/
        );

        assert.match(
            live,
            /discoverLobby\(\{/
        );
    }
);
