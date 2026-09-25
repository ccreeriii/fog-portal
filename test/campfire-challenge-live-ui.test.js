'use strict';

const assert =
    require('node:assert/strict');

const fs =
    require('node:fs');

const path =
    require('node:path');

const {
    test
} =
    require('node:test');

const ROOT =
    path.resolve(
        __dirname,
        '..'
    );

const html =
    fs.readFileSync(
        path.join(
            ROOT,
            'public',
            'index.html'
        ),
        'utf8'
    );

const live =
    fs.readFileSync(
        path.join(
            ROOT,
            'public',
            'js',
            'campfire-challenge-live.js'
        ),
        'utf8'
    );

const css =
    fs.readFileSync(
        path.join(
            ROOT,
            'public',
            'css',
            'campfire-challenge-live.css'
        ),
        'utf8'
    );

test(
    'Phase 3C1 loads Socket.IO and isolated live assets after the Phase 2 lobby module',
    () => {
        const phase2 =
            html.indexOf(
                '/js/campfire-challenge.js?v=3'
            );

        const socket =
            html.indexOf(
                '/socket.io/socket.io.js'
            );

        const liveClient =
            html.indexOf(
                '/js/campfire-challenge-live.js?v=4'
            );

        assert.ok(
            phase2 >= 0
        );

        assert.ok(
            socket > phase2
        );

        assert.ok(
            liveClient > socket
        );

        assert.match(
            html,
            /\/css\/campfire-challenge-live\.css\?v=4/
        );
    }
);

test(
    'Host Console exposes round lifecycle and authoritative score/controller surfaces',
    () => {
        for (
            const id
            of [
                'campfireChallengeHostConsole',
                'campfireChallengeRoundCreateForm',
                'campfireChallengeRoundTimer',
                'campfireChallengeRoundStart',
                'campfireChallengeRoundPause',
                'campfireChallengeRoundResume',
                'campfireChallengeRoundComplete',
                'campfireChallengeLiveTeams',
                'campfireChallengeLiveControllers'
            ]
        ) {
            assert.match(
                html,
                new RegExp(
                    `id="${id}"`
                )
            );
        }

        assert.match(
            live,
            /challenge:round:create/
        );

        /*
         * Round lifecycle commands intentionally share one
         * authoritative command helper:
         *
         *   challenge:round:${action}
         *
         * Verify both the dynamic transport contract and each
         * permitted UI action rather than requiring four duplicated
         * literal Socket.IO strings in production code.
         */
        assert.match(
            live,
            /`challenge:round:\$\{action\}`/
        );

        for (
            const action
            of [
                'start',
                'pause',
                'resume',
                'complete'
            ]
        ) {
            const pattern =
                new RegExp(
                    `roundCommand\\(\\s*['"]${action}['"]\\s*\\)`
                );

            assert.match(
                live,
                pattern,
                `Missing Host Console round action: ${action}`
            );
        }

        assert.match(
            live,
            /challenge:controller:release/
        );
    }
);

test(
    'Controller Console uses per-tab sessionStorage device identity and secure browser randomness',
    () => {
        assert.match(
            live,
            /sessionStorage/
        );

        assert.doesNotMatch(
            live,
            /localStorage/
        );

        assert.match(
            live,
            /crypto\.randomUUID/
        );

        assert.match(
            live,
            /crypto\.getRandomValues/
        );

        assert.match(
            live,
            /challenge:controller:claim/
        );

        assert.match(
            live,
            /challenge:controller:lease-acquire/
        );

        assert.match(
            live,
            /challenge:controller:lease-refresh/
        );

        assert.match(
            live,
            /challenge:controller:release-self/
        );

        assert.match(
            live,
            /challenge:score/
        );
    }
);

test(
    'generic controller score controls are live-round-only and do not integrate Life Points',
    () => {
        assert.match(
            html,
            /data-campfire-score-delta="1"/
        );

        assert.match(
            html,
            /data-campfire-score-delta="10"/
        );

        assert.match(
            html,
            /data-campfire-score-delta="-10"/
        );

        assert.match(
            live,
            /round\.status ===\s*'active'/
        );

        assert.doesNotMatch(
            live,
            /point_transactions|gamification_points|game_score_logs|lifePointsAwarded/
        );

        const liveStart =
            html.indexOf(
                'id="campfireChallengeLiveEngine"'
            );

        const liveEnd =
            html.indexOf(
                'id="campfireChallengeJoinPanel"',
                liveStart
            );

        assert.ok(
            liveStart >= 0
        );

        assert.ok(
            liveEnd > liveStart
        );

        const liveMarkup =
            html.slice(
                liveStart,
                liveEnd
            );

        assert.doesNotMatch(
            liveMarkup,
            /Life Points|Life Point|point_transactions|gamification_points|game_score_logs/i
        );
    }
);

test(
    'Phase 3C1 remains separate from canonical Campfire membership mutation',
    () => {
        assert.doesNotMatch(
            live,
            /small_group_members/
        );

        assert.doesNotMatch(
            live,
            /\/api\/small-groups/
        );

        assert.match(
            live,
            /\/api\/campfire-challenges\/lobby\/current/
        );
    }
);

test(
    'Host and controller UI is responsive at the existing 760px Challenge breakpoint',
    () => {
        assert.match(
            css,
            /@media \(max-width: 760px\)/
        );

        assert.match(
            css,
            /\.campfire-live-grid/
        );

        assert.match(
            css,
            /\.campfire-live-score-pad/
        );

        assert.match(
            css,
            /grid-template-columns:\s*1fr/
        );
    }
);

test(
    'Host Console manager capability survives room-wide snapshots that omit per-socket can_manage',
    () => {
        assert.match(
            live,
            /typeof envelope\.can_manage ===\s*'boolean'/
        );

        assert.match(
            live,
            /state\.lobby\.can_manage/
        );

        assert.match(
            live,
            /state\.snapshot\.can_manage/
        );

        assert.doesNotMatch(
            live,
            /envelope\.snapshot\s*\.can_manage\s*\?\?\s*false/
        );
    }
);

test(
    'controller lease heartbeat is distinct from authoritative snapshot broadcasts',
    () => {
        assert.match(
            live,
            /LEASE_REFRESH_INTERVAL_MS/
        );

        assert.match(
            live,
            /challenge:controller:lease-refresh/
        );

        assert.match(
            live,
            /10000/
        );
    }
);


test(
    'Phase 3 live module enforces hidden lifecycle and score controls against author CSS',
    () => {
        assert.match(
            css,
            /\.campfire-live-engine\s+\[hidden\][^}]*display:\s*none\s*!important/s
        );

        assert.match(
            html,
            /id="campfireChallengeRoundStart"[^>]*hidden/
        );

        assert.match(
            html,
            /id="campfireChallengeRoundPause"[^>]*hidden/
        );

        assert.match(
            html,
            /id="campfireChallengeRoundResume"[^>]*hidden/
        );

        assert.match(
            html,
            /id="campfireChallengeRoundComplete"[^>]*hidden/
        );

        assert.match(
            html,
            /id="campfireChallengeControllerScorePad"[^>]*hidden/
        );
    }
);

test(
    'Host Console exposes controller assignment readiness before Start',
    () => {
        assert.match(
            html,
            /id="campfireChallengeRoundReadiness"/
        );

        assert.match(
            live,
            /controller_limits/
        );

        assert.match(
            live,
            /controller_count/
        );

        assert.match(
            live,
            /Need at least \$\{minimum\} controllers per Campfire before Start/
        );

        assert.match(
            live,
            /start\.disabled\s*=/
        );

        assert.match(
            live,
            /campfire-live-readiness--error/
        );
    }
);
