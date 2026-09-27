'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const sqlite3 = require('sqlite3').verbose();

const mission = require('../lib/campfire-missions/carry-the-flame');
const missions = require('../lib/campfire-missions');
const live = require('../lib/campfire-missions/carry-the-flame-live');

function exec(database, sql) {
    return new Promise(
        (resolve, reject) =>
            database.exec(
                sql,
                error => error ? reject(error) : resolve()
            )
    );
}

function run(database, sql, params = []) {
    return new Promise(
        (resolve, reject) =>
            database.run(
                sql,
                params,
                error => error ? reject(error) : resolve()
            )
    );
}

function get(database, sql, params = []) {
    return new Promise(
        (resolve, reject) =>
            database.get(
                sql,
                params,
                (error, row) => error ? reject(error) : resolve(row)
            )
    );
}

function close(database) {
    return new Promise(resolve => database.close(resolve));
}

function assignments() {
    return [
        { id: 101, youth_id: 1001, slot_number: 1 },
        { id: 102, youth_id: 1002, slot_number: 2 },
        { id: 103, youth_id: 1003, slot_number: 3 }
    ];
}

async function fixture() {
    const database = new sqlite3.Database(':memory:');
    let clock = 1000;
    const scoreCalls = [];

    await exec(
        database,
        `PRAGMA foreign_keys = ON;
         CREATE TABLE campfire_challenge_rounds (
            id INTEGER PRIMARY KEY,
            challenge_id INTEGER NOT NULL,
            round_number INTEGER NOT NULL,
            game_key TEXT NOT NULL,
            status TEXT NOT NULL
         );
         CREATE TABLE small_groups (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL
         );
         CREATE TABLE campfire_challenge_teams (
            challenge_id INTEGER NOT NULL,
            campfire_id INTEGER NOT NULL
         );
         CREATE TABLE campfire_challenge_controller_assignments (
            id INTEGER PRIMARY KEY,
            challenge_id INTEGER NOT NULL,
            round_id INTEGER NOT NULL,
            campfire_id INTEGER NOT NULL,
            youth_id INTEGER NOT NULL,
            slot_number INTEGER NOT NULL,
            released_at TEXT
         );
         INSERT INTO campfire_challenge_rounds
            (id, challenge_id, round_number, game_key, status)
         VALUES (10, 5, 2, 'mission.carry-the-flame', 'active');
         INSERT INTO small_groups (id, name)
         VALUES (1, 'Alpha'), (2, 'Bravo');
         INSERT INTO campfire_challenge_teams (challenge_id, campfire_id)
         VALUES (5, 1), (5, 2);
         INSERT INTO campfire_challenge_controller_assignments
            (id, challenge_id, round_id, campfire_id, youth_id, slot_number, released_at)
         VALUES
            (101, 5, 10, 1, 1001, 1, NULL),
            (102, 5, 10, 1, 1002, 2, NULL),
            (103, 5, 10, 1, 1003, 3, NULL),
            (201, 5, 10, 2, 2001, 1, NULL),
            (202, 5, 10, 2, 2002, 2, NULL),
            (203, 5, 10, 2, 2003, 3, NULL);`
    );

    await live.ensureCarryTheFlameSchema(database);

    const engineService = {
        async getControllerAssignment(id) {
            const row = await get(
                database,
                `SELECT * FROM campfire_challenge_controller_assignments
                 WHERE id = ? AND released_at IS NULL`,
                [id]
            );

            if (!row) {
                const error = new Error('not found');
                error.code = 'CONTROLLER_ASSIGNMENT_NOT_FOUND';
                throw error;
            }

            return row;
        },
        async applyControllerScore(roundId, input, actor) {
            scoreCalls.push({ roundId, input, actor });
            return {
                duplicate: scoreCalls.some(
                    (call, index) =>
                        index < scoreCalls.length - 1 &&
                        call.input.event_key === input.event_key
                ),
                resulting_score: input.delta
            };
        }
    };

    const service = live.createCarryTheFlameLiveService({
        database,
        engineService,
        nowMs: () => clock
    });

    const round = {
        id: 10,
        challenge_id: 5,
        round_number: 2,
        game_key: mission.MISSION_GAME_KEY,
        status: 'active'
    };

    const teams = [
        { campfire_id: 1, name: 'Alpha', score: 0, controller_count: 3 },
        { campfire_id: 2, name: 'Bravo', score: 0, controller_count: 3 }
    ];

    return {
        database,
        service,
        round,
        teams,
        scoreCalls,
        setClock(value) {
            clock = value;
        }
    };
}

test('Mission 02 registry identity, declaration, controller policy, and immutable three-stage contract', () => {
    assert.equal(mission.id, 'carry-the-flame');
    assert.equal(mission.gameKey, 'mission.carry-the-flame');
    assert.equal(
        mission.canonicalDeclaration,
        'Together, we carry the light of Christ.'
    );
    assert.equal(missions.getMissionDefinition(mission.id), mission);
    assert.equal(missions.getMissionDefinition(mission.gameKey), mission);
    assert.equal(mission.stages.length, 3);
    assert.deepEqual(
        mission.stages.map(stage => stage.title),
        ['Carry Together', 'Open the Way', 'Light the Beacon']
    );
    assert.deepEqual(mission.representatives, {
        minimumPerCampfire: 3,
        preferredPerCampfire: 5,
        maximumPerCampfire: 5,
        rotateBetweenRounds: true,
        rotationPriority: 'unrepresented-first'
    });
    assert.equal(mission.stageDurationMs, 90000);
    assert.equal(mission.reconnectGraceMs, 10000);
    assert.equal(mission.scoring.separateFromLifePoints, true);
    assert.equal(mission.scoring.clientMayRequestScoreDelta, false);
    assert.ok(Object.isFrozen(mission));
    assert.ok(Object.isFrozen(mission.stages));
    assert.ok(Object.isFrozen(mission.stages[0].walls));
});

test('Mission 02 stage maps are deterministic, original data with required V1 primitives', () => {
    const first = JSON.stringify(mission.STAGES);
    const second = JSON.stringify(
        [1, 2, 3].map(number => mission.getStage(number))
    );

    assert.equal(first, second);
    assert.ok(mission.getStage(1).relayEdges.length >= 1);
    assert.equal(mission.getStage(1).gates.length, 0);
    assert.ok(mission.getStage(2).plates.length >= 2);
    assert.ok(mission.getStage(2).gates.length >= 1);
    assert.ok(mission.getStage(2).relayEdges.length >= 1);
    assert.ok(mission.getStage(3).plates.length >= 2);
    assert.ok(mission.getStage(3).gates.length >= 1);
    assert.ok(mission.getStage(3).relayEdges.length >= 1);
    assert.ok(mission.getStage(3).hazards.length >= 1);
    assert.ok(mission.STAGES.every(stage => stage.beacon));
});

test('grid movement validates walls, gates, Keeper occupancy, and relay gaps', () => {
    const stage = mission.getStage(2);
    const state = mission.createInitialTeamState(stage, assignments());

    const occupied = mission.moveKeeper({
        stage,
        state,
        assignmentId: 101,
        direction: 'up'
    });
    assert.equal(occupied.accepted, true);

    const collisionState = mission.createInitialTeamState(stage, assignments());
    collisionState.keepers[0].x = 3;
    collisionState.keepers[0].y = 3;
    const keeperCollision = mission.moveKeeper({
        stage,
        state: collisionState,
        assignmentId: 101,
        direction: 'right'
    });
    assert.equal(keeperCollision.reason, 'keeper-occupied');

    const wallState = mission.createInitialTeamState(stage, assignments());
    wallState.keepers[0].x = 3;
    wallState.keepers[0].y = 3;
    const wall = mission.moveKeeper({
        stage,
        state: wallState,
        assignmentId: 101,
        direction: 'up'
    });
    assert.equal(wall.reason, 'wall');

    const gateState = mission.createInitialTeamState(stage, assignments());
    gateState.keepers[0].x = 4;
    gateState.keepers[0].y = 3;
    gateState.keepers[2].x = 6;
    gateState.keepers[2].y = 5;
    const gate = mission.moveKeeper({
        stage,
        state: gateState,
        assignmentId: 101,
        direction: 'right'
    });
    assert.equal(gate.reason, 'closed-gate');

    const relayState = mission.createInitialTeamState(stage, assignments());
    relayState.keepers[0].x = 3;
    relayState.keepers[0].y = 3;
    relayState.keepers[2].x = 6;
    relayState.keepers[2].y = 5;
    const relay = mission.moveKeeper({
        stage,
        state: relayState,
        assignmentId: 101,
        direction: 'right'
    });
    assert.equal(relay.reason, 'relay-gap');
});

test('pressure plates open linked gates and ACTION passes only across an authoritative relay edge', () => {
    const stage = mission.getStage(2);
    const state = mission.createInitialTeamState(stage, assignments());
    state.keepers[0].x = 3;
    state.keepers[0].y = 3;
    state.flame.x = 3;
    state.flame.y = 3;
    state.keepers[1].x = 2;
    state.keepers[1].y = 1;
    state.keepers[2].x = 4;
    state.keepers[2].y = 3;
    state.keepers.push({
        assignment_id: 104,
        youth_id: 1004,
        slot_number: 4,
        x: 2,
        y: 5,
        safe_x: 2,
        safe_y: 5,
        disconnected_at_ms: null
    });

    assert.equal(mission.isGateOpen(stage, state, stage.gates[0]), true);

    const pass = mission.performAction({
        stage,
        state,
        assignmentId: 101
    });
    assert.equal(pass.accepted, true);
    assert.equal(pass.reason, 'flame-passed');
    assert.equal(pass.state.flame.bearer_assignment_id, 103);

    const invalid = mission.performAction({
        stage,
        state: pass.state,
        assignmentId: 102
    });
    assert.equal(invalid.accepted, false);
    assert.equal(invalid.reason, 'nothing-to-action');
});

test('hazard movement is detected and Beacon completion requires stage conditions', () => {
    const stage = mission.getStage(3);
    const state = mission.createInitialTeamState(stage, assignments());
    state.keepers[0].x = 6;
    state.keepers[0].y = 3;
    state.flame.x = 6;
    state.flame.y = 3;
    const hazard = mission.moveKeeper({
        stage,
        state,
        assignmentId: 101,
        direction: 'up'
    });
    assert.equal(hazard.hazard, true);
    assert.equal(hazard.reason, 'hazard');

    const beaconState = mission.createInitialTeamState(stage, assignments());
    beaconState.keepers[0].x = 8;
    beaconState.keepers[0].y = 3;
    beaconState.flame.x = 8;
    beaconState.flame.y = 3;
    const blockedCompletion = mission.moveKeeper({
        stage,
        state: beaconState,
        assignmentId: 101,
        direction: 'right'
    });
    assert.equal(blockedCompletion.completed, false);
});

test('stage scoring applies server time, retry penalties, a 9000 floor, and deterministic ties', () => {
    assert.equal(
        mission.calculateStageScore({ remainingMs: 45555, retryCount: 2 }),
        9950
    );
    assert.equal(
        mission.calculateStageScore({ remainingMs: 0, retryCount: 99 }),
        9000
    );

    const ranked = mission.rankResults([
        { campfire_id: 1, total_score: 30000, total_retries: 2, total_elapsed_ms: 100000 },
        { campfire_id: 2, total_score: 30000, total_retries: 1, total_elapsed_ms: 120000 },
        { campfire_id: 3, total_score: 30000, total_retries: 1, total_elapsed_ms: 120000 }
    ]);
    assert.equal(ranked[0].campfire_id, 2);
    assert.equal(ranked[0].rank, 1);
    assert.equal(ranked[1].campfire_id, 3);
    assert.equal(ranked[1].rank, 1);
    assert.equal(ranked[1].tied, true);
});

test('Mission 02 schema initialization is deterministic and idempotent', async () => {
    const context = await fixture();
    try {
        await live.ensureCarryTheFlameSchema(context.database);
        const tables = await new Promise(
            (resolve, reject) =>
                context.database.all(
                    `SELECT name FROM sqlite_master
                     WHERE type = 'table'
                       AND name LIKE 'campfire_challenge_carry_flame_%'
                     ORDER BY name`,
                    (error, rows) => error ? reject(error) : resolve(rows)
                )
        );
        assert.deepEqual(
            tables.map(row => row.name),
            [
                'campfire_challenge_carry_flame_commands',
                'campfire_challenge_carry_flame_rounds',
                'campfire_challenge_carry_flame_teams'
            ]
        );
    } finally {
        await close(context.database);
    }
});

test('live service starts one global stage and produces authoritative team snapshots', async () => {
    const context = await fixture();
    try {
        const started = await context.service.startStage(context.round);
        assert.equal(started.stage_number, 1);
        assert.equal(started.phase, 'active');
        assert.equal(started.deadline_at_ms, 91000);

        const snapshot = await context.service.getPublicState(
            context.round,
            context.teams
        );
        assert.equal(snapshot.stage_number, 1);
        assert.equal(snapshot.timer.remaining_ms, 90000);
        assert.equal(snapshot.teams.length, 2);
        assert.equal(snapshot.teams[0].state.keepers.length, 3);
        assert.equal(snapshot.teams[0].state.flame.bearer_assignment_id, 101);
    } finally {
        await close(context.database);
    }
});

test('controller commands validate identity, stage, stale sequence, duplicate delivery, movement, pass, and completion scoring', async () => {
    const context = await fixture();
    try {
        await context.service.startStage(context.round);
        let sequence = 0;
        const actor1 = { youthId: 1001, userId: 5001 };
        const actor2 = { youthId: 1002, userId: 5002 };

        async function move(assignmentId, actor, direction) {
            sequence += 1;
            return context.service.move(
                context.round,
                {
                    assignment_id: assignmentId,
                    stage_number: 1,
                    direction,
                    command_id: `command-${assignmentId}-${sequence}`,
                    command_sequence: sequence
                },
                actor
            );
        }

        await move(101, actor1, 'right');
        await move(101, actor1, 'right');
        await move(101, actor1, 'right');
        await move(101, actor1, 'up');

        sequence += 1;
        const passInput = {
            assignment_id: 101,
            stage_number: 1,
            command_id: `command-pass-${sequence}`,
            command_sequence: sequence
        };
        const passed = await context.service.action(
            context.round,
            passInput,
            actor1
        );
        assert.equal(passed.reason, 'flame-passed');

        const duplicate = await context.service.action(
            context.round,
            passInput,
            actor1
        );
        assert.equal(duplicate.duplicate, true);

        await assert.rejects(
            () => context.service.move(
                context.round,
                {
                    assignment_id: 101,
                    stage_number: 1,
                    direction: 'left',
                    command_id: 'stale-command-999',
                    command_sequence: 1
                },
                actor1
            ),
            error => error.code === 'CARRY_FLAME_STALE_COMMAND'
        );

        await assert.rejects(
            () => context.service.move(
                context.round,
                {
                    assignment_id: 101,
                    stage_number: 1,
                    direction: 'left',
                    command_id: 'wrong-identity-999',
                    command_sequence: 999
                },
                { youthId: 2001, userId: 6001 }
            ),
            error => error.code === 'CARRY_FLAME_CONTROLLER_IDENTITY_MISMATCH'
        );

        context.setClock(11000);
        await move(102, actor2, 'down');
        await move(102, actor2, 'right');
        const completed = await move(102, actor2, 'right');
        assert.equal(completed.completed, true);
        assert.equal(completed.stage_score, 10800);
        assert.equal(context.scoreCalls.length, 1);
        assert.match(
            context.scoreCalls[0].input.event_key,
            /carry-flame:10:stage:1:campfire:1/
        );
    } finally {
        await close(context.database);
    }
});

test('global timer resolves unfinished Campfires at zero without awarding score', async () => {
    const context = await fixture();
    try {
        await context.service.startStage(context.round);
        context.setClock(92000);
        const snapshot = await context.service.getPublicState(
            context.round,
            context.teams
        );
        assert.equal(snapshot.phase, 'resolved');
        assert.equal(snapshot.timer.remaining_ms, 0);
        assert.ok(snapshot.teams.every(team => team.stage_score === 0));
        assert.equal(context.scoreCalls.length, 0);
    } finally {
        await close(context.database);
    }
});

test('disconnect freezes a Keeper, reconnect resumes control, and expired bearer grace safely drops the Flame', async () => {
    const context = await fixture();
    try {
        await context.service.startStage(context.round);
        const disconnected = await context.service.markDisconnected(
            context.round,
            { youthId: 1001 }
        );
        assert.equal(disconnected.marked, true);
        assert.equal(disconnected.grace_expires_at_ms, 11000);

        context.setClock(12000);
        let snapshot = await context.service.getPublicState(
            context.round,
            context.teams
        );
        assert.equal(
            snapshot.teams[0].state.flame.bearer_assignment_id,
            null
        );
        assert.deepEqual(
            {
                x: snapshot.teams[0].state.flame.x,
                y: snapshot.teams[0].state.flame.y
            },
            { x: 1, y: 3 }
        );

        const recovered = await context.service.action(
            context.round,
            {
                assignment_id: 101,
                stage_number: 1,
                command_id: 'recover-command-1',
                command_sequence: 1
            },
            { youthId: 1001, userId: 5001 }
        );
        assert.equal(recovered.reason, 'flame-recovered');

        snapshot = await context.service.getPublicState(
            context.round,
            context.teams
        );
        assert.equal(
            snapshot.teams[0].state.keepers[0].disconnected_at_ms,
            null
        );
    } finally {
        await close(context.database);
    }
});

test('host progression enforces resolution, pause accounting, exactly three stages, completion, and tied final results', async () => {
    const context = await fixture();
    try {
        await context.service.startStage(context.round);
        await assert.rejects(
            () => context.service.nextStage(context.round),
            error => error.code === 'CARRY_FLAME_NEXT_STAGE_UNAVAILABLE'
        );

        context.setClock(11000);
        await context.service.pauseStage(context.round);
        context.setClock(21000);
        await context.service.resumeStage({
            ...context.round,
            status: 'paused'
        });
        context.setClock(101000);
        let snapshot = await context.service.getPublicState(
            context.round,
            context.teams
        );
        assert.equal(snapshot.phase, 'resolved');
        assert.equal(snapshot.timer.elapsed_ms, 90000);

        let next = await context.service.nextStage(context.round);
        assert.equal(next.stage_number, 2);
        await context.service.startStage(context.round);
        context.setClock(191000);
        snapshot = await context.service.getPublicState(
            context.round,
            context.teams
        );
        assert.equal(snapshot.stage_number, 2);
        assert.equal(snapshot.phase, 'resolved');

        next = await context.service.nextStage(context.round);
        assert.equal(next.stage_number, 3);
        await context.service.startStage(context.round);
        context.setClock(281000);
        snapshot = await context.service.getPublicState(
            context.round,
            context.teams
        );
        assert.equal(snapshot.stage_number, 3);
        assert.equal(snapshot.can_complete_round, true);

        await context.service.completeMission(context.round);
        snapshot = await context.service.getPublicState(
            { ...context.round, status: 'completed' },
            context.teams
        );
        assert.equal(snapshot.phase, 'mission-complete');
        assert.equal(snapshot.results.length, 2);
        assert.equal(snapshot.results[0].rank, 1);
        assert.equal(snapshot.results[1].rank, 1);
        assert.equal(snapshot.results[0].tied, true);
        assert.equal(snapshot.results[1].tied, true);
        assert.ok(snapshot.results.every(result => result.total_score === 0));
    } finally {
        await close(context.database);
    }
});

test('authoritative Stage 3 hazard resets only the affected Campfire and increments its retry count', async () => {
    const context = await fixture();
    try {
        await context.service.startStage(context.round);
        context.setClock(92000);
        await context.service.getPublicState(context.round, context.teams);
        await context.service.nextStage(context.round);
        await context.service.startStage(context.round);
        context.setClock(183000);
        await context.service.getPublicState(context.round, context.teams);
        await context.service.nextStage(context.round);
        await context.service.startStage(context.round);

        const row = await get(
            context.database,
            `SELECT state_json
             FROM campfire_challenge_carry_flame_teams
             WHERE round_id = 10
               AND stage_number = 3
               AND campfire_id = 1`
        );
        const state = JSON.parse(row.state_json);
        state.keepers[0].x = 6;
        state.keepers[0].y = 3;
        state.keepers[0].safe_x = 6;
        state.keepers[0].safe_y = 3;
        state.flame = {
            bearer_assignment_id: 101,
            x: 6,
            y: 3
        };
        await run(
            context.database,
            `UPDATE campfire_challenge_carry_flame_teams
             SET state_json = ?
             WHERE round_id = 10
               AND stage_number = 3
               AND campfire_id = 1`,
            [JSON.stringify(state)]
        );

        const result = await context.service.move(
            context.round,
            {
                assignment_id: 101,
                stage_number: 3,
                direction: 'up',
                command_id: 'stage3-hazard-command-1',
                command_sequence: 1
            },
            { youthId: 1001, userId: 5001 }
        );
        assert.equal(result.reason, 'hazard');
        assert.equal(result.retry_count, 1);

        const snapshot = await context.service.getPublicState(
            context.round,
            context.teams
        );
        const alpha = snapshot.teams.find(team => team.campfire_id === 1);
        const bravo = snapshot.teams.find(team => team.campfire_id === 2);
        assert.equal(alpha.retry_count, 1);
        assert.equal(alpha.state.keepers[0].x, 1);
        assert.equal(alpha.state.keepers[0].y, 3);
        assert.equal(bravo.retry_count, 0);
    } finally {
        await close(context.database);
    }
});
