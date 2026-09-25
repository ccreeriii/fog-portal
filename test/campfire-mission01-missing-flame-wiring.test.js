'use strict';

const assert =
    require(
        'node:assert/strict'
    );

const fs =
    require(
        'node:fs'
    );

const test =
    require(
        'node:test'
    );

const realtime =
    fs.readFileSync(
        require.resolve(
            '../lib/campfire-challenge-realtime.js'
        ),
        'utf8'
    );

const server =
    fs.readFileSync(
        require.resolve(
            '../server.js'
        ),
        'utf8'
    );

test(
    'realtime requires Mission 01 service and merges Mission state into snapshots',
    () => {
        assert.match(
            realtime,
            /missionService/
        );

        assert.match(
            realtime,
            /getAuthoritativeSnapshot/
        );

        assert.match(
            realtime,
            /missionService\s*\.\s*getPublicState/
        );

        assert.match(
            realtime,
            /mission/
        );
    }
);

test(
    'Missing Flame exposes mission-specific answer/reveal/next socket commands',
    () => {
        assert.match(
            realtime,
            /challenge:mission01:missing-flame:submit/
        );

        assert.match(
            realtime,
            /challenge:mission01:missing-flame:reveal/
        );

        assert.match(
            realtime,
            /challenge:mission01:missing-flame:next/
        );

        assert.match(
            realtime,
            /missionService\s*\.\s*submitChoice/
        );

        assert.match(
            realtime,
            /missionService\s*\.\s*revealCurrentQuestion/
        );

        assert.match(
            realtime,
            /missionService\s*\.\s*advanceQuestion/
        );
    }
);

test(
    'Mission answer submission refreshes controller lease before authoritative evaluation',
    () => {
        const submitIndex =
            realtime.indexOf(
                "'challenge:mission01:missing-flame:submit'"
            );

        const scoreIndex =
            realtime.indexOf(
                "'challenge:score'"
            );

        assert.ok(
            submitIndex >= 0
        );

        assert.ok(
            scoreIndex >
            submitIndex
        );

        const section =
            realtime.slice(
                submitIndex,
                scoreIndex
            );

        assert.match(
            section,
            /refreshLease/
        );

        assert.match(
            section,
            /requireSubscribedAssignment/
        );

        assert.doesNotMatch(
            section,
            /payload\.delta/
        );
    }
);

test(
    'server verifies Mission schema before initializing Challenge realtime',
    () => {
        const schemaIndex =
            server.indexOf(
                '.ensureMissingFlameLiveSchema'
            );

        const realtimeIndex =
            server.indexOf(
                'await initializeCampfireChallengeRealtime()'
            );

        assert.ok(
            schemaIndex >= 0
        );

        assert.ok(
            realtimeIndex >
            schemaIndex
        );
    }
);

test(
    'server injects Mission service into Challenge realtime',
    () => {
        assert.match(
            server,
            /createMissingFlameLiveService/
        );

        assert.match(
            server,
            /missionService:\s*campfireMission01MissingFlame/
        );
    }
);
