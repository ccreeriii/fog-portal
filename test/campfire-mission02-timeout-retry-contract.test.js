'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');

const live = fs.readFileSync(
    path.join(
        root,
        'lib/campfire-missions/carry-the-flame-live.js'
    ),
    'utf8'
);

const realtime = fs.readFileSync(
    path.join(
        root,
        'lib/campfire-challenge-realtime.js'
    ),
    'utf8'
);

const client = fs.readFileSync(
    path.join(
        root,
        'public/js/campfire-carry-flame.js'
    ),
    'utf8'
);

const physics = fs.readFileSync(
    path.join(
        root,
        'lib/campfire-missions/carry-the-flame-physics.js'
    ),
    'utf8'
);

test(
    'timeout exposes Retry Stage instead of progression',
    () => {
        assert.match(
            live,
            /async function retryStage\(round\)/
        );

        assert.match(
            live,
            /can_retry_stage:\s*currentStageTimedOut/
        );

        assert.match(
            live,
            /resolution_reason:[\s\S]*'timeout'/
        );

        assert.match(
            live,
            /CARRY_FLAME_RETRY_UNAVAILABLE/
        );
    }
);

test(
    'Next Stage requires authoritative completion',
    () => {
        assert.match(
            live,
            /currentStageIsAuthoritativelyComplete/
        );

        assert.match(
            live,
            /CARRY_FLAME_NEXT_STAGE_UNAVAILABLE/
        );

        assert.match(
            live,
            /can_next_stage:[\s\S]*currentStageComplete/
        );
    }
);

test(
    'retry rebuilds current stage and clears only current attempt completion data',
    () => {
        assert.match(
            live,
            /Physics\.createSharedInitialState/
        );

        assert.match(
            live,
            /completed_at_ms = NULL/
        );

        assert.match(
            live,
            /elapsed_ms = NULL/
        );

        assert.match(
            live,
            /stage_score = 0/
        );

        assert.match(
            live,
            /DELETE FROM campfire_challenge_carry_flame_stage_records/
        );

        assert.match(
            live,
            /DELETE FROM campfire_challenge_carry_flame_contributions/
        );

        assert.match(
            live,
            /stage_resolved_at_ms = NULL/
        );
    }
);

test(
    'Retry Stage is manager-routed and authoritative',
    () => {
        assert.match(
            realtime,
            /challenge:mission02:carry-flame:retry-stage/
        );

        assert.match(
            realtime,
            /requireManager\(socket\)/
        );

        assert.match(
            realtime,
            /carryTheFlameService\.retryStage/
        );

        assert.match(
            client,
            /campfireCarryFlameRetry', 'Retry Stage', 'retry-stage'/
        );

        assert.match(
            client,
            /campfireCarryFlameRetry:\s*Boolean\(mission\?\.can_retry_stage\)/
        );

        assert.match(
            client,
            /Time is up\. Waiting for the host to retry the stage\./
        );
    }
);

test(
    'accepted Carry invariants remain intact',
    () => {
        assert.match(
            physics,
            /const JUMP_IMPULSE = 710;/
        );

        assert.match(
            live,
            /function realtimeInput/
        );

        assert.match(
            live,
            /sharedUnityIsAuthoritativelyComplete/
        );

        assert.doesNotMatch(
            live,
            /life_points|point_transactions|awardLife/i
        );
    }
);
