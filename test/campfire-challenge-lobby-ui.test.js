'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root =
    path.resolve(__dirname, '..');

const html =
    fs.readFileSync(
        path.join(
            root,
            'public/index.html'
        ),
        'utf8'
    );

const js =
    fs.readFileSync(
        path.join(
            root,
            'public/js/campfire-challenge.js'
        ),
        'utf8'
    );

const css =
    fs.readFileSync(
        path.join(
            root,
            'public/css/campfire-challenge.css'
        ),
        'utf8'
    );

const sw =
    fs.readFileSync(
        path.join(
            root,
            'public/sw.js'
        ),
        'utf8'
    );

test(
    'Phase 2B exposes real member lobby controls',
    () => {
        for (const id of [
            'campfireChallengeLobbyActive',
            'campfireChallengeJoinCampfire',
            'campfireChallengeJoin',
            'campfireChallengeMemberControls',
            'campfireChallengeReady',
            'campfireChallengeLeave',
            'campfireChallengeRoster',
            'campfireChallengeOnlineCount',
            'campfireChallengeChatMessages',
            'campfireChallengeChatForm',
            'campfireChallengeChatInput'
        ]) {
            assert.ok(
                html.includes(
                    `id="${id}"`
                ),
                id
            );
        }

        assert.doesNotMatch(
            html,
            /Phase 2 will show real lobby participants and presence here/
        );

        assert.doesNotMatch(
            html,
            /Phase 2 will add moderated live lobby chat/
        );
    }
);

test(
    'Phase 2B consumes the Phase 2 lobby API without creating parallel membership',
    () => {
        assert.match(
            js,
            /\/api\/campfire-challenges\/lobby\/current/
        );

        assert.match(
            js,
            /\/lobby\/join/
        );

        assert.match(
            js,
            /\/lobby\/leave/
        );

        assert.match(
            js,
            /\/lobby\/ready/
        );

        assert.match(
            js,
            /\/lobby\/heartbeat/
        );

        assert.match(
            js,
            /\/lobby\/messages/
        );

        assert.match(
            js,
            /\/api\/admin\/campfire-challenges\/\$\{challenge\.id\}\/lobby\/\$\{action\}/
        );

        assert.doesNotMatch(
            js,
            /small_group_members/
        );
    }
);

test(
    'Phase 2B polling is visibility-scoped and uses heartbeat presence',
    () => {
        assert.match(
            js,
            /const POLL_INTERVAL_MS = 5000/
        );

        assert.match(
            js,
            /const HEARTBEAT_INTERVAL_MS = 20000/
        );

        assert.match(
            js,
            /challengePanelVisible\(\)/
        );

        assert.match(
            js,
            /root\.setInterval/
        );

        assert.match(
            js,
            /document\.visibilityState/
        );

        assert.doesNotMatch(
            js,
            /WebSocket|EventSource|socket\.io/i
        );
    }
);

test(
    'Phase 2B supports team choice, Ready state and moderated chat',
    () => {
        assert.match(
            js,
            /eligible_campfires/
        );

        assert.match(
            js,
            /message\.mine/
        );

        assert.match(
            js,
            /lobby\.can_manage/
        );

        assert.match(
            js,
            /Message removed by a lobby moderator/
        );

        assert.match(
            js,
            /I'm Ready/
        );

        assert.match(
            js,
            /campfireChallengeLeave/
        );
    }
);

test(
    'Phase 2B assets are cache-busted',
    () => {
        assert.ok(
            html.includes(
                '/css/campfire-challenge.css?v=5'
            )
        );

        assert.ok(
            html.includes(
                '/js/campfire-challenge.js?v=5'
            )
        );

        assert.match(
            sw,
            /const CACHE_NAME = 'fog-portal-v111';/
        );

        assert.ok(
            css.includes(
                'Campfire Challenge Phase 2B — interactive lobby'
            )
        );
    }
);
