'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const sqlite3 = require('sqlite3').verbose();

const mission = require('../lib/campfire-missions/carry-the-flame');
const physics = require('../lib/campfire-missions/carry-the-flame-physics');
const missions = require('../lib/campfire-missions');
const live = require('../lib/campfire-missions/carry-the-flame-live');

function assignments(count = 3, offset = 0) {
    return Array.from({ length: count }, (_, index) => ({
        id: offset + 101 + index,
        youth_id: offset + 1001 + index,
        slot_number: index + 1
    }));
}

function initial(stageNumber = 1, count = 3) {
    const stage = mission.getStage(stageNumber, count);
    return { stage, state: physics.createInitialState(stage, assignments(count)) };
}

function steps(stage, state, count = 1, start = 1000) {
    let current = state;
    let events = [];
    for (let index = 0; index < count; index += 1) {
        const result = physics.simulateStep(stage, current, mission.SIMULATION_STEP_MS, start + ((index + 1) * mission.SIMULATION_STEP_MS));
        current = result.state;
        events = events.concat(result.events);
    }
    return { state: current, events };
}

function mutableStage(stage) {
    return JSON.parse(JSON.stringify(stage));
}

test('Mission identity remains carry-the-flame', () => {
    assert.equal(mission.id, 'carry-the-flame');
    assert.equal(mission.MISSION_ID, 'carry-the-flame');
    assert.equal(missions.getMissionDefinition(mission.id), mission);
});

test('game_key remains mission.carry-the-flame', () => {
    assert.equal(mission.gameKey, 'mission.carry-the-flame');
    assert.equal(mission.MISSION_GAME_KEY, 'mission.carry-the-flame');
    assert.equal(missions.getMissionDefinition(mission.gameKey), mission);
});

test('canonical declaration is preserved', () => {
    assert.equal(mission.canonicalDeclaration, 'Together, we carry the light of Christ.');
});

test('controller policy is exactly 3–5 Keepers', () => {
    assert.equal(mission.representatives.minimumPerCampfire, 3);
    assert.equal(mission.representatives.maximumPerCampfire, 5);
    assert.throws(() => mission.getStage(1, 2), /3–5/);
    assert.throws(() => mission.getStage(1, 6), /3–5/);
});

test('platformer stage timer is 180 seconds', () => {
    assert.equal(mission.STAGE_DURATION_MS, 180000);
});

test('authoritative simulation is fixed at 20 Hz', () => {
    assert.equal(mission.SIMULATION_HZ, 20);
    assert.equal(mission.SIMULATION_STEP_MS, 50);
});

test('the complete ten-stage competition-to-unity journey is published', () => {
    assert.deepEqual(mission.stages.map(stage => stage.title), [
        'Reach Together', 'Open the Way', 'Pass the Flame', 'Bridge Builders',
        'Campfire Summit', 'Across the Fire', 'Shared Signals', 'Trade the Light',
        'One Bridge', 'One Fire'
    ]);
    assert.ok(mission.stages.every(stage => stage.world && stage.platforms && stage.beacon));
});

test('Stage 1 scales to require three-Keeper stacking', () => {
    const stage = mission.getStage(1, 3);
    assert.equal(stage.cooperation.requiredStackHeight, 3);
    assert.equal(stage.playerCount, 3);
});

test('Stage 1 scales to require four-Keeper stacking', () => {
    const stage3 = mission.getStage(1, 3), stage4 = mission.getStage(1, 4);
    assert.equal(stage4.cooperation.requiredStackHeight, 4);
    assert.ok(stage4.flameSpawn.y < stage3.flameSpawn.y);
});

test('Stage 1 scales to require five-Keeper stacking', () => {
    const stage4 = mission.getStage(1, 4), stage5 = mission.getStage(1, 5);
    assert.equal(stage5.cooperation.requiredStackHeight, 5);
    assert.ok(stage5.flameSpawn.y < stage4.flameSpawn.y);
});

test('Stage 2 pressure requirement is N-1 for three players', () => {
    assert.equal(mission.getStage(2, 3).plates[0].requiredKeepers, 2);
});

test('Stage 2 pressure requirement is N-1 for four players', () => {
    assert.equal(mission.getStage(2, 4).plates[0].requiredKeepers, 3);
});

test('Stage 2 pressure requirement is N-1 for five players', () => {
    assert.equal(mission.getStage(2, 5).plates[0].requiredKeepers, 4);
});

test('Stage 3 scales its pressure team and requires all participants', () => {
    assert.equal(mission.getStage(3, 3).plates[0].requiredKeepers, 2);
    assert.equal(mission.getStage(3, 4).plates[0].requiredKeepers, 2);
    assert.equal(mission.getStage(3, 5).plates[0].requiredKeepers, 3);
    assert.equal(mission.getStage(3, 5).cooperation.requiredParticipants, 5);
});

test('initial state has exactly one recoverable shared Flame', () => {
    const { stage, state } = initial();
    assert.equal(state.flame.bearer_assignment_id, null);
    assert.equal(state.flame.x, stage.flameSpawn.x);
    assert.equal(state.flame.checkpoint_x, stage.flameCheckpoint.x);
    assert.equal(Object.hasOwn(state, 'relayEdges'), false);
});

test('initial Keepers have continuous platform coordinates and velocities', () => {
    const { state } = initial();
    assert.ok(state.keepers.every(keeper => Number.isFinite(keeper.x) && Number.isFinite(keeper.y)));
    assert.ok(state.keepers.every(keeper => keeper.vx === 0 && keeper.vy === 0 && keeper.grounded));
});

test('authoritative horizontal input moves right without client coordinates', () => {
    const { stage, state } = initial();
    const accepted = physics.setInput(state, 101, 'right', true);
    const result = steps(stage, accepted.state, 1);
    assert.equal(accepted.accepted, true);
    assert.ok(result.state.keepers[0].x > state.keepers[0].x);
});

test('left and right together cancel horizontal motion', () => {
    const { stage, state } = initial();
    let next = physics.setInput(state, 101, 'left', true).state;
    next = physics.setInput(next, 101, 'right', true).state;
    const result = steps(stage, next, 1);
    assert.equal(result.state.keepers[0].vx, 0);
});

test('gravity increases downward velocity in open air', () => {
    const { stage, state } = initial();
    state.keepers[0].x = 700;
    state.keepers[0].y = 300;
    state.keepers[0].grounded = false;
    const result = steps(stage, state, 1);
    assert.ok(result.state.keepers[0].vy > 0);
    assert.ok(result.state.keepers[0].y > 300);
});

test('floor collision lands a falling Keeper', () => {
    const { stage, state } = initial();

    state.keepers[0].x = 1000;
    state.keepers[0].y = 700;
    state.keepers[0].vy = 100;
    state.keepers[0].grounded = false;

    const result = steps(stage, state, 10);

    assert.equal(
        Math.round(
            result.state.keepers[0].y
        ),
        stage.floorY -
            physics.PLAYER_HEIGHT
    );

    assert.equal(
        result.state.keepers[0].grounded,
        true
    );
});

test('wall collision blocks horizontal movement', () => {
    const base = initial();
    const stage = mutableStage(base.stage);

    const wallX = 260;

    stage.walls.push({
        id: 'test-wall',
        x: wallX,
        y: 650,
        width: 30,
        height: 170
    });

    let state = base.state;

    state.keepers[0].x = 100;
    state.keepers[0].y =
        stage.floorY -
        state.keepers[0].height;

    state.keepers[0].grounded = true;

    state = physics.setInput(
        state,
        101,
        'right',
        true
    ).state;

    const result = steps(
        stage,
        state,
        20
    );

    assert.ok(
        result.state.keepers[0].x <=
            wallX -
            result.state.keepers[0].width +
            0.01
    );

    assert.equal(
        physics.overlaps(
            result.state.keepers[0],
            stage.walls[0]
        ),
        false
    );
});

test('ceiling collision cancels upward velocity', () => {
    const base = initial();
    const stage = mutableStage(base.stage);
    stage.platforms.push({ id: 'ceiling', x: 60, y: 670, width: 180, height: 25 });
    const state = base.state;
    state.keepers[0].y = 700;
    state.keepers[0].vy = -500;
    state.keepers[0].grounded = false;
    const result = steps(stage, state, 2);
    assert.ok(result.state.keepers[0].y >= 695);
    assert.ok(result.state.keepers[0].vy >= 0);
});

test('jump is accepted from grounded support', () => {
    const { stage, state } = initial();
    const queued = physics.setInput(state, 101, 'jump', true);
    const result = steps(stage, queued.state, 1);
    assert.ok(result.state.keepers[0].vy < 0);
    assert.ok(result.events.some(event => event.type === 'jump'));
});

test('airborne Keeper cannot double jump', () => {
    const { stage, state } = initial();
    state.keepers[0].grounded = false;
    state.keepers[0].vy = -100;
    const queued = physics.setInput(state, 101, 'jump', true);
    const result = steps(stage, queued.state, 1);
    assert.ok(result.state.keepers[0].vy > -100);
    assert.equal(result.events.some(event => event.type === 'jump'), false);
});

test('a Keeper can land on another Keeper', () => {
    const { stage, state } = initial();
    state.keepers[0].x = 500; state.keepers[0].y = 762;
    state.keepers[1].x = 500; state.keepers[1].y = 690; state.keepers[1].vy = 220; state.keepers[1].grounded = false;
    const result = steps(stage, state, 2);
    assert.equal(result.state.keepers[1].support_assignment_id, 101);
    assert.equal(Math.round(result.state.keepers[1].y), Math.round(result.state.keepers[0].y - result.state.keepers[1].height));
});

test('Keeper stacking resolves interpenetration deliberately', () => {
    const { stage, state } = initial();
    state.keepers[0].x = 500; state.keepers[0].y = 762;
    state.keepers[1].x = 500; state.keepers[1].y = 740;
    const result = steps(stage, state, 1);
    assert.equal(physics.overlaps(result.state.keepers[0], result.state.keepers[1]), false);
    assert.equal(result.state.keepers[1].grounded, true);
});

test('stacked Keeper follows a moving support with 96px bodies', () => {
    const { stage, state } = initial();

    const lower = state.keepers[0];
    const upper = state.keepers[1];

    state.keepers[2].x = 900;

    lower.x = 500;
    lower.y =
        stage.floorY -
        lower.height;

    lower.grounded = true;

    upper.x = 500;
    upper.y =
        lower.y -
        upper.height;

    upper.grounded = true;

    upper.support_assignment_id =
        lower.assignment_id;

    state.inputs[
        String(lower.assignment_id)
    ].right = true;

    const beforeGap =
        upper.x -
        lower.x;

    const result =
        steps(
            stage,
            state,
            1
        );

    const movedLower =
        result.state.keepers.find(
            keeper =>
                keeper.assignment_id ===
                lower.assignment_id
        );

    const movedUpper =
        result.state.keepers.find(
            keeper =>
                keeper.assignment_id ===
                upper.assignment_id
        );

    const afterGap =
        movedUpper.x -
        movedLower.x;

    assert.ok(
        Math.abs(
            afterGap -
            beforeGap
        ) < 1
    );

    assert.equal(
        physics.overlaps(
            movedLower,
            movedUpper
        ),
        false
    );
});

test('Keeper standing on teammate counts as grounded jump support', () => {
    const { stage, state } = initial();

    const lower = state.keepers[0];
    const upper = state.keepers[1];

    state.keepers[2].x = 900;

    lower.x = 500;
    lower.y =
        stage.floorY -
        lower.height;

    lower.grounded = true;

    upper.x = 500;
    upper.y =
        lower.y -
        upper.height;

    upper.grounded = true;

    upper.support_assignment_id =
        lower.assignment_id;

    state.inputs[
        String(
            upper.assignment_id
        )
    ].jump_buffered = true;

    const result =
        steps(
            stage,
            state,
            1
        );

    const jumped =
        result.state.keepers.find(
            keeper =>
                keeper.assignment_id ===
                upper.assignment_id
        );

    assert.ok(
        jumped.vy < 0
    );
});

test('touching the free Flame picks it up automatically', () => {
    const { stage, state } = initial();
    state.keepers[0].x = stage.flameSpawn.x - 20;
    state.keepers[0].y = stage.flameSpawn.y - 20;
    state.keepers[0].grounded = false;
    const result = steps(stage, state, 1);
    assert.equal(result.state.flame.bearer_assignment_id, 101);
    assert.ok(result.events.some(event => event.type === 'flame-picked-up'));
});

test('there can only be one Flame Bearer', () => {
    const { stage, state } = initial();
    state.flame.bearer_assignment_id = 101;
    const result = steps(stage, state, 1);
    assert.equal(result.state.keepers.filter(keeper => keeper.assignment_id === result.state.flame.bearer_assignment_id).length, 1);
});

test('nearby bearer can pass Flame to teammate', () => {
    const { stage, state } = initial();
    state.flame.bearer_assignment_id = 101;
    state.keepers[0].x = 100; state.keepers[1].x = 180;
    const result = physics.passFlame(stage, state, 101);
    assert.equal(result.accepted, true);
    assert.equal(result.state.flame.bearer_assignment_id, 102);
});

test('nearest pass recipient wins with controller slot tie-break', () => {
    const { stage, state } = initial();
    state.flame.bearer_assignment_id = 101;
    state.keepers[0].x = 200; state.keepers[1].x = 140; state.keepers[2].x = 260;
    const result = physics.passFlame(stage, state, 101);
    assert.equal(result.recipient_assignment_id, 102);
});

test('distant Flame pass is rejected', () => {
    const { stage, state } = initial();
    state.flame.bearer_assignment_id = 101;
    state.keepers[0].x = 100; state.keepers[1].x = 600; state.keepers[2].x = 800;
    assert.equal(physics.passFlame(stage, state, 101).accepted, false);
});

test('Flame pass through a closed wall is rejected', () => {
    const base = initial();
    const stage = mutableStage(base.stage);
    stage.walls.push({ id: 'pass-wall', x: 150, y: 650, width: 20, height: 170 });
    base.state.flame.bearer_assignment_id = 101;
    base.state.keepers[0].x = 100; base.state.keepers[1].x = 180; base.state.keepers[2].x = 600;
    assert.equal(physics.passFlame(stage, base.state, 101).accepted, false);
});

test('Stage 2 pressure plate activates automatically at N-1', () => {
    const { stage, state } = initial(2, 3);
    state.keepers[0].x = 280; state.keepers[1].x = 350;
    const result = steps(stage, state, 1);
    assert.equal(result.state.plates['team-plate'], true);
});

test('Stage 2 pressure plate stays inactive below N-1', () => {
    const { stage, state } = initial(2, 4);
    state.keepers[0].x = 280; state.keepers[1].x = 350;
    state.keepers[2].x = 80; state.keepers[3].x = 140;
    const result = steps(stage, state, 1);
    assert.equal(result.state.plates['team-plate'], false);
});

test('active pressure plate opens its linked gate', () => {
    const { stage, state } = initial(2, 3);
    state.plates['team-plate'] = true;
    assert.equal(physics.gateIsOpen(state, stage.gates[0]), true);
});

test('far-side switch permanently latches the reunion route', () => {
    const { stage, state } = initial(2, 3);
    state.keepers[2].x = stage.switches[0].x;
    state.keepers[2].y = stage.switches[0].y;
    const result = steps(stage, state, 1);
    assert.equal(result.state.latched_switches['far-latch'], true);
    assert.equal(physics.gateIsOpen(result.state, stage.gates[0]), true);
});

test('gate remains latched when Keepers leave the plate', () => {
    const { stage, state } = initial(2, 3);
    state.latched_switches['far-latch'] = true;
    state.plates['team-plate'] = false;
    assert.equal(physics.gateIsOpen(state, stage.gates[0]), true);
});

test('Stage 3 far-side latch keeps the pressure bridge available for reunion', () => {
    const { stage, state } = initial(3, 3);
    state.keepers[2].x = stage.switches[0].x;
    state.keepers[2].y = stage.switches[0].y;
    const latched = steps(stage, state, 1).state;
    latched.plates['bridge-plate'] = false;
    assert.equal(latched.latched_switches['bridge-latch'], true);
    assert.equal(physics.activePlatform(latched, stage.platforms.find(platform => platform.id === 'bridge')), true);
});

test('Stage 3 Flame arch blocks only the bearer and makes a nearby pass useful', () => {
    const bearerWorld =
        initial(
            3,
            3
        );

    const stage =
        bearerWorld.stage;

    const barrier =
        stage.flameBarriers[0];

    const receiveLedge =
        stage.platforms.find(
            platform =>
                platform.id ===
                'receive-ledge'
        );

    const bearer =
        bearerWorld.state.keepers[0];

    const recipient =
        bearerWorld.state.keepers[1];

    const spare =
        bearerWorld.state.keepers[2];

    bearerWorld.state.flame
        .bearer_assignment_id =
        bearer.assignment_id;

    bearer.x =
        barrier.x -
        bearer.width;

    bearer.y =
        stage.floorY -
        bearer.height;

    bearer.grounded = true;

    recipient.x =
        receiveLedge.x;

    recipient.y =
        receiveLedge.y -
        recipient.height;

    recipient.grounded = true;

    spare.x = 100;
    spare.y =
        stage.floorY -
        spare.height;

    spare.grounded = true;

    bearerWorld.state.inputs[
        String(
            bearer.assignment_id
        )
    ].right = true;

    const blocked =
        steps(
            stage,
            bearerWorld.state,
            8
        ).state;

    const blockedBearer =
        blocked.keepers.find(
            keeper =>
                keeper.assignment_id ===
                bearer.assignment_id
        );

    assert.ok(
        blockedBearer.x +
            blockedBearer.width <=
            barrier.x +
            0.01
    );

    const passed =
        physics.passFlame(
            stage,
            blocked,
            bearer.assignment_id
        );

    assert.equal(
        passed.accepted,
        true
    );

    assert.equal(
        passed.recipient_assignment_id,
        recipient.assignment_id
    );
});

test('hazard fall respawns only the affected Keeper', () => {
    const { stage, state } = initial(3, 3);
    const otherX = state.keepers[1].x;
    state.keepers[0].x = 700; state.keepers[0].y = 830;
    const result = steps(stage, state, 1);
    assert.equal(result.state.keepers[0].respawning_until_ms !== null, true);
    assert.equal(result.state.keepers[1].x, otherX);
});

test('one fall increments retry exactly once', () => {
    const { stage, state } = initial(3, 3);
    state.keepers[0].x = 700; state.keepers[0].y = 830;
    const first = steps(stage, state, 1);
    const second = steps(stage, first.state, 3, 1100);
    assert.equal(first.state.retry_count, 1);
    assert.equal(second.state.retry_count, 1);
});

test('bearer fall returns Flame to original stage spawn', () => {
    const { stage, state } = initial(3, 3);
    state.flame.bearer_assignment_id = 101;
    state.keepers[0].x = 700; state.keepers[0].y = 830;
    const result = steps(stage, state, 1);
    assert.equal(result.state.flame.bearer_assignment_id, null);
    assert.equal(result.state.flame.x, state.flame.origin_x);
});

test('non-bearer cannot light the Beacon', () => {
    const { stage, state } = initial();
    state.flame.bearer_assignment_id = 101;
    state.keepers[1].x = stage.beacon.x; state.keepers[1].y = stage.beacon.y;
    const result = steps(stage, state, 1);
    assert.equal(result.state.beacon_lit, false);
});

test('Flame Bearer touching Beacon lights it', () => {
    const { stage, state } = initial();
    state.flame.bearer_assignment_id = 101;
    state.keepers[0].x = stage.beacon.x; state.keepers[0].y = stage.beacon.y;
    const result = steps(stage, state, 1);
    assert.equal(result.state.beacon_lit, true);
    assert.equal(result.state.exit_open, true);
});

test('Beacon does not itself finish the stage', () => {
    const { stage, state } = initial();
    state.flame.bearer_assignment_id = 101;
    state.keepers[0].x = stage.beacon.x; state.keepers[0].y = stage.beacon.y;
    const result = steps(stage, state, 1);
    assert.equal(result.state.completed, false);
});

test('Exit remains locked before Beacon is lit', () => {
    const { stage, state } = initial();
    state.keepers[0].x = stage.exit.x; state.keepers[0].y = stage.exit.y;
    const result = steps(stage, state, 1);
    assert.equal(result.state.keepers[0].exited, false);
});

test('Exit opens after Beacon is lit', () => {
    const { stage, state } = initial();
    state.beacon_lit = true; state.exit_open = true;
    state.keepers[0].x = stage.exit.x; state.keepers[0].y = stage.exit.y;
    const result = steps(stage, state, 1);
    assert.equal(result.state.keepers[0].exited, true);
});

test('individual Keeper exits are tracked independently', () => {
    const { stage, state } = initial();
    state.beacon_lit = true; state.exit_open = true;
    state.keepers[0].x = stage.exit.x; state.keepers[0].y = stage.exit.y;
    const result = steps(stage, state, 1);
    assert.equal(result.state.keepers[0].exited, true);
    assert.equal(result.state.keepers[1].exited, false);
});

test('stage only completes when all required Keepers exit', () => {
    const { stage, state } = initial();
    state.beacon_lit = true; state.exit_open = true;
    let current = state;
    let events = [];
    for (const assignmentId of state.keepers.map(keeper => keeper.assignment_id)) {
        const keeper = current.keepers.find(item => item.assignment_id === assignmentId);
        keeper.x = stage.exit.x; keeper.y = stage.exit.y;
        const result = steps(stage, current, 1);
        current = result.state; events = events.concat(result.events);
    }
    assert.equal(current.completed, true);
    assert.ok(events.some(event => event.type === 'stage-completed'));
});

test('completed stage scoring uses server formula', () => {
    assert.equal(mission.calculateStageScore({ remainingMs: 179999, retryCount: 1 }), 11540);
});

test('completed stage score floors at 9000', () => {
    assert.equal(mission.calculateStageScore({ remainingMs: 0, retryCount: 99 }), 9000);
});

test('unfinished stage scores zero', () => {
    assert.equal(mission.calculateStageScore({ remainingMs: 100000, retryCount: 0, completed: false }), 0);
});

test('ranking uses score then retries then elapsed time', () => {
    const ranked = mission.rankResults([
        { campfire_id: 1, total_score: 100, total_retries: 2, total_elapsed_ms: 20 },
        { campfire_id: 2, total_score: 100, total_retries: 1, total_elapsed_ms: 30 },
        { campfire_id: 3, total_score: 100, total_retries: 1, total_elapsed_ms: 10 }
    ]);
    assert.deepEqual(ranked.map(item => item.campfire_id), [3, 2, 1]);
});

test('exact ranking tie remains a tie', () => {
    const ranked = mission.rankResults([
        { campfire_id: 1, total_score: 100, total_retries: 1, total_elapsed_ms: 10 },
        { campfire_id: 2, total_score: 100, total_retries: 1, total_elapsed_ms: 10 }
    ]);
    assert.equal(ranked[0].rank, 1); assert.equal(ranked[1].rank, 1);
    assert.equal(ranked[0].tied, true); assert.equal(ranked[1].tied, true);
});

test('disconnect grace expiry removes impossible exit requirement and recovers Flame', () => {
    const { state } = initial();
    state.keepers[0].disconnected_at_ms = 1000;
    state.flame.bearer_assignment_id = 101;
    const result = physics.expireDisconnects(state, 11000, mission.RECONNECT_GRACE_MS);
    assert.equal(result.changed, true);
    assert.equal(result.state.keepers[0].required_for_exit, false);
    assert.equal(result.state.flame.bearer_assignment_id, null);
});

function dbExec(database, sql) {
    return new Promise((resolve, reject) => database.exec(sql, error => error ? reject(error) : resolve()));
}
function dbRun(database, sql, params = []) {
    return new Promise((resolve, reject) => database.run(sql, params, error => error ? reject(error) : resolve()));
}
function dbGet(database, sql, params = []) {
    return new Promise((resolve, reject) => database.get(sql, params, (error, row) => error ? reject(error) : resolve(row)));
}
function dbClose(database) { return new Promise(resolve => database.close(resolve)); }

async function fixture() {
    const database = new sqlite3.Database(':memory:');
    let clock = 1000;
    const scoreCalls = [];
    await dbExec(database, `
        PRAGMA foreign_keys = ON;
        CREATE TABLE campfire_challenge_rounds (id INTEGER PRIMARY KEY, challenge_id INTEGER NOT NULL, round_number INTEGER NOT NULL, game_key TEXT NOT NULL, status TEXT NOT NULL);
        CREATE TABLE small_groups (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
        CREATE TABLE campfire_challenge_teams (challenge_id INTEGER NOT NULL, campfire_id INTEGER NOT NULL);
        CREATE TABLE campfire_challenge_controller_assignments (id INTEGER PRIMARY KEY, challenge_id INTEGER NOT NULL, round_id INTEGER NOT NULL, campfire_id INTEGER NOT NULL, youth_id INTEGER NOT NULL, slot_number INTEGER NOT NULL, released_at TEXT);
        INSERT INTO campfire_challenge_rounds VALUES (10, 5, 2, 'mission.carry-the-flame', 'active');
        INSERT INTO small_groups VALUES (1, 'Alpha');
        INSERT INTO campfire_challenge_teams VALUES (5, 1);
        INSERT INTO campfire_challenge_controller_assignments VALUES
            (101, 5, 10, 1, 1001, 1, NULL), (102, 5, 10, 1, 1002, 2, NULL), (103, 5, 10, 1, 1003, 3, NULL);
    `);
    await live.ensureCarryTheFlameSchema(database);
    const engineService = {
        async getControllerAssignment(id) {
            const row = await dbGet(database, 'SELECT * FROM campfire_challenge_controller_assignments WHERE id = ? AND released_at IS NULL', [id]);
            if (!row) throw new Error('not found');
            return row;
        },
        async applyControllerScore(roundId, input, actor) {
            scoreCalls.push({ roundId, input, actor });
            return { duplicate: scoreCalls.slice(0, -1).some(call => call.input.event_key === input.event_key), resulting_score: input.delta };
        }
    };
    const service = live.createCarryTheFlameLiveService({ database, engineService, nowMs: () => clock });
    const round = { id: 10, challenge_id: 5, round_number: 2, game_key: mission.MISSION_GAME_KEY, status: 'active' };
    const teams = [{ campfire_id: 1, name: 'Alpha', score: 0, controller_count: 3 }];
    return { database, engineService, service, round, teams, scoreCalls, setClock(value) { clock = value; }, getClock() { return clock; } };
}

test('schema includes cooperation, journey records, mission completion, and participant membership', async () => {
    const fx = await fixture();
    const rows = await new Promise((resolve, reject) => fx.database.all("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'campfire_challenge_carry_flame_%' ORDER BY name", (error, value) => error ? reject(error) : resolve(value)));
    assert.deepEqual(rows.map(row => row.name), [
        'campfire_challenge_carry_flame_commands',
        'campfire_challenge_carry_flame_completion_participants',
        'campfire_challenge_carry_flame_contributions',
        'campfire_challenge_carry_flame_mission_completions',
        'campfire_challenge_carry_flame_rounds',
        'campfire_challenge_carry_flame_stage_records',
        'campfire_challenge_carry_flame_stage_variants',
        'campfire_challenge_carry_flame_teams',
        'campfire_challenge_carry_flame_variant_history'
    ]);
    await dbClose(fx.database);
});

test('pre-start public state is READY with no active 00:00', async () => {
    const fx = await fixture();
    const snapshot = await fx.service.getPublicState(fx.round, fx.teams);
    assert.equal(snapshot.phase, 'prepared');
    assert.equal(snapshot.timer.label, 'READY');
    assert.equal(snapshot.timer.started_at_ms, null);
    assert.equal(snapshot.timer.remaining_ms, 180000);
    await dbClose(fx.database);
});

test('host start initializes scaled authoritative world', async () => {
    const fx = await fixture();
    await fx.service.getPublicState(fx.round, fx.teams);
    const started = await fx.service.startStage(fx.round);
    const snapshot = await fx.service.getPublicState(fx.round, fx.teams);
    assert.equal(started.deadline_at_ms, 181000);
    assert.equal(snapshot.phase, 'active');
    assert.equal(snapshot.teams[0].state.version, 5);
    assert.equal(snapshot.teams[0].stage.playerCount, 3);
    await dbClose(fx.database);
});

test('live input is server-authoritative and ignores supplied positions', async () => {
    const fx = await fixture();
    await fx.service.getPublicState(fx.round, fx.teams); await fx.service.startStage(fx.round);
    const before = await fx.service.getPublicState(fx.round, fx.teams);
    await fx.service.input(fx.round, { assignment_id: 101, stage_number: 1, command_id: 'input-right-0001', command_sequence: 1, control: 'right', pressed: true, x: 9999, y: 9999 }, { youthId: 1001 });
    fx.setClock(1050); await fx.service.tickActive();
    const after = await fx.service.getPublicState(fx.round, fx.teams);
    assert.ok(after.teams[0].state.keepers[0].x > before.teams[0].state.keepers[0].x);
    assert.ok(after.teams[0].state.keepers[0].x < 9999);
    await dbClose(fx.database);
});

test('stale input sequence is rejected', async () => {
    const fx = await fixture();
    await fx.service.getPublicState(fx.round, fx.teams); await fx.service.startStage(fx.round);
    const payload = { assignment_id: 101, stage_number: 1, command_id: 'input-right-0001', command_sequence: 2, control: 'right', pressed: true };
    await fx.service.input(fx.round, payload, { youthId: 1001 });
    await assert.rejects(() => fx.service.input(fx.round, { ...payload, command_id: 'input-right-0002', command_sequence: 1 }, { youthId: 1001 }), error => error.code === 'CARRY_FLAME_STALE_COMMAND');
    await dbClose(fx.database);
});

test('duplicate command ID is idempotent', async () => {
    const fx = await fixture();
    await fx.service.getPublicState(fx.round, fx.teams); await fx.service.startStage(fx.round);
    const payload = { assignment_id: 101, stage_number: 1, command_id: 'input-right-0001', command_sequence: 1, control: 'right', pressed: true };
    assert.equal((await fx.service.input(fx.round, payload, { youthId: 1001 })).duplicate, false);
    assert.equal((await fx.service.input(fx.round, payload, { youthId: 1001 })).duplicate, true);
    await dbClose(fx.database);
});

test('Campfire identity mismatch is rejected', async () => {
    const fx = await fixture();
    await fx.service.getPublicState(fx.round, fx.teams); await fx.service.startStage(fx.round);
    await assert.rejects(() => fx.service.input({ ...fx.round, challenge_id: 99 }, { assignment_id: 101, stage_number: 1, command_id: 'wrong-round-0001', command_sequence: 1, control: 'right', pressed: true }, { youthId: 1001 }), error => error.code === 'CARRY_FLAME_ASSIGNMENT_MISMATCH');
    await dbClose(fx.database);
});

test('controller member identity mismatch is rejected', async () => {
    const fx = await fixture();
    await fx.service.getPublicState(fx.round, fx.teams); await fx.service.startStage(fx.round);
    await assert.rejects(() => fx.service.input(fx.round, { assignment_id: 101, stage_number: 1, command_id: 'wrong-user-0001', command_sequence: 1, control: 'right', pressed: true }, { youthId: 9999 }), error => error.code === 'CARRY_FLAME_CONTROLLER_IDENTITY_MISMATCH');
    await dbClose(fx.database);
});

test('reconnect within grace restores the same Keeper', async () => {
    const fx = await fixture();
    await fx.service.getPublicState(fx.round, fx.teams); await fx.service.startStage(fx.round);
    await fx.service.markDisconnected(fx.round, { youthId: 1001 });
    fx.setClock(5000);
    await fx.service.input(fx.round, { assignment_id: 101, stage_number: 1, command_id: 'reconnect-0001', command_sequence: 1, control: 'left', pressed: false }, { youthId: 1001 });
    const snapshot = await fx.service.getPublicState(fx.round, fx.teams);
    assert.equal(snapshot.teams[0].state.keepers[0].disconnected_at_ms, null);
    assert.equal(snapshot.teams[0].state.keepers[0].assignment_id, 101);
    await dbClose(fx.database);
});

test('disconnect grace expiry safely removes abandoned Keeper requirement', async () => {
    const fx = await fixture();
    await fx.service.getPublicState(fx.round, fx.teams); await fx.service.startStage(fx.round);
    await fx.service.markDisconnected(fx.round, { youthId: 1001 });
    fx.setClock(11001); await fx.service.tickActive();
    const snapshot = await fx.service.getPublicState(fx.round, fx.teams);
    assert.equal(snapshot.teams[0].state.keepers[0].disconnected_expired, true);
    assert.equal(snapshot.teams[0].state.keepers[0].required_for_exit, false);
    await dbClose(fx.database);
});

test('authoritative snapshot hides input state and publishes simulation contract', async () => {
    const fx = await fixture();
    await fx.service.getPublicState(fx.round, fx.teams); await fx.service.startStage(fx.round);
    const snapshot = await fx.service.getPublicState(fx.round, fx.teams);
    assert.equal(snapshot.simulation_hz, 20);
    assert.equal(Object.hasOwn(snapshot.teams[0].state, 'inputs'), false);
    assert.ok(Object.hasOwn(snapshot.teams[0].state.keepers[0], 'last_command_sequence'));
    await dbClose(fx.database);
});

test('physics frames do not write a DB checkpoint every tick', async () => {
    const fx = await fixture();
    await fx.service.getPublicState(fx.round, fx.teams); await fx.service.startStage(fx.round);
    const before = await dbGet(fx.database, 'SELECT updated_at_ms FROM campfire_challenge_carry_flame_teams WHERE round_id = 10 AND campfire_id = 1');
    fx.setClock(1050); await fx.service.tickActive();
    const after = await dbGet(fx.database, 'SELECT updated_at_ms FROM campfire_challenge_carry_flame_teams WHERE round_id = 10 AND campfire_id = 1');
    assert.equal(after.updated_at_ms, before.updated_at_ms);
    await dbClose(fx.database);
});

test('timer expiry resolves unfinished team at zero', async () => {
    const fx = await fixture();
    await fx.service.getPublicState(fx.round, fx.teams); await fx.service.startStage(fx.round);
    fx.setClock(181001); await fx.service.tickActive();
    const snapshot = await fx.service.getPublicState(fx.round, fx.teams);
    assert.equal(snapshot.phase, 'resolved');
    assert.equal(snapshot.teams[0].stage_score, 0);
    await dbClose(fx.database);
});

test('Stage 1 completion persists one mission-local score without awarding Life Points', async () => {
    const fx = await fixture();
    await fx.service.getPublicState(fx.round, fx.teams); await fx.service.startStage(fx.round);
    const row = await dbGet(fx.database, 'SELECT state_json FROM campfire_challenge_carry_flame_teams WHERE round_id = 10 AND campfire_id = 1');
    const state = JSON.parse(row.state_json);
    state.completed = true; state.completed_at_ms = 1100;
    state.objectives.forEach(objective => {
        objective.beacon_lit = true; objective.completed = true; objective.helper_unlocked = true; objective.completed_at_ms = 1100;
    });
    await dbRun(fx.database, 'UPDATE campfire_challenge_carry_flame_teams SET state_json = ? WHERE round_id = 10 AND campfire_id = 1', [JSON.stringify(state)]);
    const fresh = live.createCarryTheFlameLiveService({ database: fx.database, engineService: fx.engineService, nowMs: () => fx.getClock() });
    await fresh.getPublicState(fx.round, fx.teams);
    await fresh.tickActive(); await fresh.tickActive();
    assert.equal(fx.scoreCalls.length, 0);
    const persisted = await dbGet(fx.database, 'SELECT completed_at_ms, stage_score FROM campfire_challenge_carry_flame_teams WHERE round_id = 10 AND campfire_id = 1');
    assert.ok(persisted.completed_at_ms);
    assert.ok(persisted.stage_score > 0);
    await dbClose(fx.database);
});
