'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const sqlite3 = require('sqlite3').verbose();

const mission = require('../lib/campfire-missions/carry-the-flame');
const physics = require('../lib/campfire-missions/carry-the-flame-physics');
const live = require('../lib/campfire-missions/carry-the-flame-live');

const exec = (db, sql) => new Promise((resolve, reject) => db.exec(sql, error => error ? reject(error) : resolve()));
const run = (db, sql, params = []) => new Promise((resolve, reject) => db.run(sql, params, function callback(error) { error ? reject(error) : resolve(this); }));
const get = (db, sql, params = []) => new Promise((resolve, reject) => db.get(sql, params, (error, row) => error ? reject(error) : resolve(row)));
const all = (db, sql, params = []) => new Promise((resolve, reject) => db.all(sql, params, (error, rows) => error ? reject(error) : resolve(rows)));
const close = db => new Promise(resolve => db.close(resolve));

function teams(stageNumber = 1) {
    return [1, 2].map((campfireId, teamIndex) => ({
        campfire_id: campfireId,
        name: teamIndex ? 'Beta' : 'Alpha',
        playerCount: 3,
        assignments: [1, 2, 3].map(slot => ({
            id: (campfireId * 100) + slot,
            youth_id: (campfireId * 1000) + slot,
            slot_number: slot,
            name: `Keeper ${campfireId}-${slot}`,
            initials: `K${slot}`,
            profile_picture: null
        })),
        stageNumber
    }));
}

function shared(stageNumber) {
    const configured = teams(stageNumber);
    const stage = mission.getSharedStage(stageNumber, configured);
    return { stage, state: physics.createSharedInitialState(stage, configured) };
}

test('Stages 1–3 remain local-first while completed Campfires unlock as helpers', () => {
    for (const stageNumber of [1, 2, 3]) {
        const { stage, state } = shared(stageNumber);
        assert.equal(stage.mode, 'local-help');
        assert.equal(stage.boundaries.length, 1);
        const alpha = state.keepers.find(keeper => keeper.campfire_id === 1);
        assert.equal(physics.keeperCanHelp(state, alpha, 2), false);
        physics.sharedObjective(state, 1).completed = true;
        physics.sharedObjective(state, 1).helper_unlocked = true;
        assert.equal(physics.keeperCanHelp(state, alpha, 2), true);
    }
});

test('shared blueprints remain structural for three Campfires without two-team hard-coding', () => {
    const configured = [...teams(), {
        campfire_id: 3, name: 'Gamma', playerCount: 3,
        assignments: [1, 2, 3].map(slot => ({ id: 300 + slot, youth_id: 3000 + slot, slot_number: slot }))
    }];
    const localStage = mission.getSharedStage(3, configured);
    const unityStage = mission.getSharedStage(4, configured);
    assert.equal(localStage.teams.length, 3);
    assert.equal(localStage.boundaries.length, 2);
    assert.equal(physics.createSharedInitialState(localStage, configured).objectives.length, 3);
    assert.equal(unityStage.teams.length, 3);
    assert.equal(physics.createSharedInitialState(unityStage, configured).keepers.length, 9);
});

test('Stage 2 scales pressure cooperation and records bounded plate/path events', () => {
    for (const count of [3, 4, 5]) {
        const configured =
            [teams()[0], teams()[1]]
                .map(team => ({
                    ...team,

                    playerCount:
                        count,

                    assignments:
                        Array.from(
                            {
                                length:
                                    count
                            },
                            (_, index) => ({
                                id:
                                    team.campfire_id *
                                        100 +
                                    index +
                                    1,

                                youth_id:
                                    team.campfire_id *
                                        1000 +
                                    index +
                                    1,

                                slot_number:
                                    index +
                                    1
                            })
                        )
                }));

        const stage =
            mission.getSharedStage(
                2,
                configured
            );

        const plate =
            stage.plates.find(
                item =>
                    item.campfire_id ===
                    1
            );

        const requiredWidth =
            (
                plate.requiredKeepers *
                physics.PLAYER_WIDTH
            ) +
            (
                Math.max(
                    0,
                    plate.requiredKeepers -
                        1
                ) *
                mission.KEEPER_SPAWN_GAP
            );

        assert.equal(
            plate.requiredKeepers,
            count - 1
        );

        assert.ok(
            plate.width >=
                requiredWidth
        );

        const initialState =
            physics.createSharedInitialState(
                stage,
                configured
            );

        const initialStep =
            physics.simulateSharedStep(
                stage,
                initialState,
                mission.SIMULATION_STEP_MS,
                900
            );

        assert.equal(
            initialStep.state.plates[
                plate.id
            ],
            false
        );
    }

    const {
        stage,
        state
    } = shared(2);

    const plate =
        stage.plates.find(
            item =>
                item.campfire_id ===
                1
        );

    const teamKeepers =
        state.keepers.filter(
            keeper =>
                keeper.campfire_id ===
                1
        );

    teamKeepers.forEach(
        (keeper, index) => {
            keeper.x =
                40 +
                (
                    index *
                    (
                        keeper.width +
                        mission.KEEPER_SPAWN_GAP
                    )
                );

            keeper.y = 300;
            keeper.grounded = false;

            keeper.support_assignment_id =
                null;
        }
    );

    const plateKeepers = [
        teamKeepers.find(
            keeper =>
                keeper.roles.includes(
                    'anchor'
                )
        ),

        teamKeepers.find(
            keeper =>
                !keeper.roles.includes(
                    'anchor'
                )
        )
    ];

    plateKeepers.forEach(
        (keeper, index) => {
            keeper.x =
                plate.x +
                (
                    index *
                    (
                        keeper.width +
                        mission.KEEPER_SPAWN_GAP
                    )
                );

            keeper.y =
                plate.y +
                plate.height -
                keeper.height;

            keeper.grounded = true;
        }
    );

    let result =
        physics.simulateSharedStep(
            stage,
            state,
            mission.SIMULATION_STEP_MS,
            1000
        );

    assert.equal(
        result.state.plates[
            plate.id
        ],
        true
    );

    assert.equal(
        result.events.filter(
            event =>
                event.type ===
                    'plate_assist' &&
                event.campfire_id ===
                    1
        ).length,
        2
    );

    result =
        physics.simulateSharedStep(
            stage,
            result.state,
            mission.SIMULATION_STEP_MS,
            1050
        );

    assert.equal(
        result.events.filter(
            event =>
                event.type ===
                    'plate_assist' &&
                event.campfire_id ===
                    1
        ).length,
        0
    );

    const teamSwitch =
        stage.switches.find(
            item =>
                item.campfire_id ===
                1
        );

    const pathfinder =
        result.state.keepers.find(
            keeper =>
                keeper.campfire_id ===
                    1 &&
                keeper.roles.includes(
                    'pathfinder'
                )
        );

    result =
        physics.applyRoleAction(
            stage,
            result.state,
            pathfinder.assignment_id,
            'reveal'
        );

    const opener =
        result.state.keepers.find(
            keeper =>
                keeper.campfire_id ===
                    1 &&
                keeper.roles.includes(
                    'gatekeeper'
                )
        );

    opener.x =
        teamSwitch.x;

    opener.y =
        stage.floorY -
        opener.height;

    opener.grounded = true;
    opener.safe_x = opener.x;
    opener.safe_y = opener.y;

    result =
        physics.simulateSharedStep(
            stage,
            result.state,
            mission.SIMULATION_STEP_MS,
            1100
        );

    assert.equal(
        result.state.latched_switches[
            teamSwitch.id
        ],
        true
    );

    assert.ok(
        result.events.some(
            event =>
                event.type ===
                'path_opener'
        )
    );

    assert.ok(
        result.events.some(
            event =>
                event.type ===
                'gate_assist'
        )
    );
});

test('Stage 3 requires useful passing and bounds same-location pass farming', () => {
    const { stage, state } = shared(3);
    const flame = physics.sharedFlame(state, 1);
    const [first, second] = state.keepers.filter(keeper => keeper.campfire_id === 1);
    first.x = 1000; first.y = 700; second.x = 1050; second.y = 700;
    flame.bearer_assignment_id = first.assignment_id;
    let pass = physics.passSharedFlame(stage, state, first.assignment_id, 1000);
    assert.equal(pass.event.type, 'flame_handoff');
    pass = physics.passSharedFlame(stage, pass.state, second.assignment_id, 1100);
    assert.equal(pass.accepted, true);
    assert.equal(pass.event, null);
    pass = physics.passSharedFlame(stage, pass.state, first.assignment_id, 1200);
    assert.equal(pass.accepted, true);
    assert.equal(pass.event, null);
    pass = physics.passSharedFlame(stage, pass.state, second.assignment_id, 7000);
    assert.equal(pass.event.type, 'flame_handoff');
});

function deliverUnityStage(stageNumber) {
    const { stage, state } = shared(stageNumber);
    const objective = state.objectives[0];
    for (const item of stage.switches || []) state.latched_switches[item.id] = true;
    for (const link of stage.dependency_cycle || []) state.dependency_help[String(link.helps_campfire_id)] = link.from_campfire_id;
    for (const flame of state.flames) {
        if (['handoff', 'combined'].includes(flame.mechanic)) {
            state.handoff_contexts[flame.flame_id] = { x: 100, y: 100, at_ms: 1, assignment_id: state.keepers[0].assignment_id };
        }
    }
    let current = state;
    const delivered = [];
    for (let index = 0; index < current.flames.length; index += 1) {
        const keeper = current.keepers[index % current.keepers.length];
        const flame = current.flames[index];
        flame.bearer_assignment_id = keeper.assignment_id;
        keeper.x = objective.beacon.x;
        keeper.y = objective.beacon.y;
        const result = physics.simulateSharedStep(stage, current, mission.SIMULATION_STEP_MS, 2000 + index * 50);
        current = result.state;
        delivered.push(current.objectives[0].delivered_flames);
    }
    return { stage, state: current, delivered };
}

test('Stage 6 removes ownership barriers and completes only when every Campfire Flame is delivered', () => {
    const { stage, state, delivered } = deliverUnityStage(6);
    assert.equal(stage.mode, 'shared-unity');
    assert.equal(stage.boundaries.length, 0);
    assert.equal(state.flames.length, 2);
    assert.deepEqual(delivered, [1, 2]);
    assert.equal(state.completed, true);
    assert.equal(physics.keeperCanHelp(state, state.keepers[0], null), true);
});

test('Stage 10 completes only after every distinct Campfire Flame is delivered', () => {
    const { stage, state, delivered } = deliverUnityStage(10);
    assert.equal(stage.mode, 'shared-unity');
    assert.equal(state.flames.length, 2);
    assert.deepEqual(delivered, [1, 2]);
    assert.equal(state.objectives[0].required_flames, 2);
    assert.equal(state.completed, true);
});

test('relay and combined Flames cannot bypass their learned teamwork requirements', () => {
    const relayWorld = shared(8);
    const combinedWorld = shared(10);
    const relay = relayWorld.state.flames[0];
    const combined = combinedWorld.state.flames[0];
    assert.equal(physics.sharedFlameRequirementsMet(relayWorld.stage, relayWorld.state, relay), false);
    assert.equal(physics.sharedFlameRequirementsMet(combinedWorld.stage, combinedWorld.state, combined), false);
    relayWorld.state.handoff_contexts[relay.flame_id] = { at_ms: 1 };
    const relayLink = relayWorld.stage.dependency_cycle.find(link => link.helps_campfire_id === relay.campfire_id);
    relayWorld.state.dependency_help[String(relay.campfire_id)] = relayLink.from_campfire_id;
    assert.equal(physics.sharedFlameRequirementsMet(relayWorld.stage, relayWorld.state, relay), true);
    combinedWorld.state.handoff_contexts[combined.flame_id] = { at_ms: 1 };
    const combinedLink = combinedWorld.stage.dependency_cycle.find(link => link.helps_campfire_id === combined.campfire_id);
    combinedWorld.state.dependency_help[String(combined.campfire_id)] = combinedLink.from_campfire_id;
    for (const item of combinedWorld.stage.switches) combinedWorld.state.latched_switches[item.id] = true;
    assert.equal(physics.sharedFlameRequirementsMet(combinedWorld.stage, combinedWorld.state, combined), true);
});

async function createOldSchemaDatabase() {
    const db = new sqlite3.Database(':memory:');
    await exec(db, `
        PRAGMA foreign_keys = ON;
        CREATE TABLE campfire_challenge_rounds (id INTEGER PRIMARY KEY);
        CREATE TABLE small_groups (id INTEGER PRIMARY KEY, name TEXT);
        CREATE TABLE youth (id INTEGER PRIMARY KEY, name TEXT, profile_picture TEXT);
        CREATE TABLE campfire_challenge_controller_assignments (id INTEGER PRIMARY KEY);
        INSERT INTO campfire_challenge_rounds VALUES (10);
        INSERT INTO small_groups VALUES (1, 'Alpha');
        CREATE TABLE campfire_challenge_carry_flame_rounds (
            round_id INTEGER PRIMARY KEY,
            stage_number INTEGER NOT NULL DEFAULT 1 CHECK (stage_number BETWEEN 1 AND 3),
            phase TEXT NOT NULL DEFAULT 'prepared' CHECK (phase IN ('prepared','active','resolved','mission-complete')),
            stage_started_at_ms INTEGER, paused_at_ms INTEGER,
            accumulated_pause_ms INTEGER NOT NULL DEFAULT 0 CHECK (accumulated_pause_ms >= 0),
            stage_resolved_at_ms INTEGER, created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL,
            FOREIGN KEY (round_id) REFERENCES campfire_challenge_rounds(id) ON DELETE CASCADE
        );
        CREATE TABLE campfire_challenge_carry_flame_teams (
            round_id INTEGER NOT NULL, stage_number INTEGER NOT NULL CHECK (stage_number BETWEEN 1 AND 3),
            campfire_id INTEGER NOT NULL, state_json TEXT NOT NULL,
            retry_count INTEGER NOT NULL DEFAULT 0, completed_at_ms INTEGER, elapsed_ms INTEGER,
            stage_score INTEGER NOT NULL DEFAULT 0, updated_at_ms INTEGER NOT NULL,
            PRIMARY KEY (round_id, stage_number, campfire_id),
            FOREIGN KEY (round_id) REFERENCES campfire_challenge_rounds(id) ON DELETE CASCADE,
            FOREIGN KEY (campfire_id) REFERENCES small_groups(id)
        );
        INSERT INTO campfire_challenge_carry_flame_rounds VALUES (10, 3, 'resolved', 100, NULL, 0, 200, 50, 200);
        INSERT INTO campfire_challenge_carry_flame_teams VALUES (10, 3, 1, '{"historical":true}', 2, 200, 100, 0, 200);
    `);
    return db;
}

test('legacy SQLite schema migrates transactionally to 1–10, preserves rows/FKs, and is idempotent', async () => {
    const db = await createOldSchemaDatabase();
    assert.equal((await live.migrateCarryTheFlameToFiveStages(db)).migrated, true);
    assert.equal((await live.migrateCarryTheFlameToFiveStages(db)).migrated, false);
    await live.ensureCarryTheFlameSchema(db);
    const historical = await get(db, 'SELECT * FROM campfire_challenge_carry_flame_teams WHERE round_id = 10 AND stage_number = 3');
    assert.equal(JSON.parse(historical.state_json).historical, true);
    await run(db, "UPDATE campfire_challenge_carry_flame_rounds SET stage_number = 5, phase = 'prepared' WHERE round_id = 10");
    await run(db, "INSERT INTO campfire_challenge_carry_flame_teams VALUES (10, 5, 1, '{}', 0, NULL, NULL, 0, 300)");
    assert.deepEqual(await all(db, 'PRAGMA foreign_key_check'), []);
    const schema = await get(db, "SELECT sql FROM sqlite_master WHERE name = 'campfire_challenge_carry_flame_rounds'");
    assert.match(schema.sql, /BETWEEN 1 AND 10/);
    assert.ok(await get(db, "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_carry_flame_teams_round_stage'"));
    await live.ensureCarryTheFlameSchema(db);
    assert.equal((await get(db, 'SELECT COUNT(*) AS count FROM campfire_challenge_carry_flame_teams')).count, 2);
    await close(db);
});


test('migration preserves an unchanged pre-existing unrelated FK violation baseline', async () => {
    const db = await createOldSchemaDatabase();

    await exec(db, `
        PRAGMA foreign_keys = OFF;

        CREATE TABLE unrelated_parent (
            id INTEGER PRIMARY KEY
        );

        CREATE TABLE unrelated_child (
            id INTEGER PRIMARY KEY,
            parent_id INTEGER NOT NULL,
            FOREIGN KEY (parent_id)
                REFERENCES unrelated_parent(id)
        );

        INSERT INTO unrelated_child (
            id,
            parent_id
        ) VALUES (
            1,
            999
        );

        PRAGMA foreign_keys = ON;
    `);

    const baseline = await all(
        db,
        'PRAGMA foreign_key_check'
    );

    assert.equal(
        baseline.some(row =>
            row.table === 'unrelated_child'
        ),
        true
    );

    const first =
        await live.migrateCarryTheFlameToFiveStages(db);

    assert.equal(first.migrated, true);

    const after = await all(
        db,
        'PRAGMA foreign_key_check'
    );

    const normalize = rows => rows
        .map(row => ({
            table: String(row.table || ''),
            rowid:
                row.rowid === null ||
                row.rowid === undefined
                    ? null
                    : Number(row.rowid),
            parent: String(row.parent || ''),
            fkid: Number(row.fkid)
        }))
        .sort((left, right) =>
            JSON.stringify(left).localeCompare(
                JSON.stringify(right)
            )
        );

    assert.deepEqual(
        normalize(after),
        normalize(baseline)
    );

    const historical = await get(
        db,
        `SELECT *
         FROM campfire_challenge_carry_flame_teams
         WHERE round_id = 10
           AND stage_number = 3`
    );

    assert.equal(
        JSON.parse(historical.state_json).historical,
        true
    );

    await run(
        db,
        `UPDATE campfire_challenge_carry_flame_rounds
         SET stage_number = 5,
             phase = 'prepared'
         WHERE round_id = 10`
    );

    const second =
        await live.migrateCarryTheFlameToFiveStages(db);

    assert.equal(second.migrated, false);

    assert.deepEqual(
        normalize(
            await all(
                db,
                'PRAGMA foreign_key_check'
            )
        ),
        normalize(baseline)
    );

    await close(db);
});

async function fullMissionFixture() {
    const db = new sqlite3.Database(':memory:');
    let clock = 1000;
    let scoreCalls = 0;
    await exec(db, `
        PRAGMA foreign_keys = ON;
        CREATE TABLE campfire_challenge_rounds (id INTEGER PRIMARY KEY, challenge_id INTEGER, round_number INTEGER, game_key TEXT, status TEXT);
        CREATE TABLE small_groups (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
        CREATE TABLE youth (id INTEGER PRIMARY KEY, name TEXT NOT NULL, profile_picture TEXT);
        CREATE TABLE campfire_challenge_teams (challenge_id INTEGER, campfire_id INTEGER);
        CREATE TABLE campfire_challenge_controller_assignments (
            id INTEGER PRIMARY KEY, challenge_id INTEGER, round_id INTEGER, campfire_id INTEGER,
            youth_id INTEGER, slot_number INTEGER, released_at TEXT
        );
        INSERT INTO campfire_challenge_rounds VALUES (10, 5, 1, 'mission.carry-the-flame', 'active');
        INSERT INTO small_groups VALUES (1, 'Alpha'), (2, 'Beta');
        INSERT INTO campfire_challenge_teams VALUES (5, 1), (5, 2);
        INSERT INTO youth VALUES
            (1001,'A One',NULL),(1002,'A Two',NULL),(1003,'A Three',NULL),
            (2001,'B One',NULL),(2002,'B Two',NULL),(2003,'B Three',NULL);
        INSERT INTO campfire_challenge_controller_assignments VALUES
            (101,5,10,1,1001,1,NULL),(102,5,10,1,1002,2,NULL),(103,5,10,1,1003,3,NULL),
            (201,5,10,2,2001,1,NULL),(202,5,10,2,2002,2,NULL),(203,5,10,2,2003,3,NULL);
    `);
    await live.ensureCarryTheFlameSchema(db);
    const engineService = {
        getControllerAssignment: id => get(db, 'SELECT * FROM campfire_challenge_controller_assignments WHERE id = ?', [id]),
        applyControllerScore: async () => { scoreCalls += 1; }
    };
    const round = { id: 10, challenge_id: 5, game_key: mission.MISSION_GAME_KEY, status: 'active' };
    const snapshotTeams = [
        { campfire_id: 1, name: 'Alpha', score: 0, controller_count: 3 },
        { campfire_id: 2, name: 'Beta', score: 0, controller_count: 3 }
    ];
    return {
        db, engineService, round, snapshotTeams,
        now: () => clock,
        advance: amount => { clock += amount; },
        scoreCalls: () => scoreCalls
    };
}

function serviceForFixture(fx) {
    return live.createCarryTheFlameLiveService({ database: fx.db, engineService: fx.engineService, nowMs: fx.now });
}

function markAllFlamesDelivered(state, completedAtMs) {
    state.flames.forEach(flame => {
        flame.delivered = true;
        flame.bearer_assignment_id = null;
    });
    state.objectives.forEach(objective => {
        objective.completed = true;
        objective.beacon_lit = true;
        objective.helper_unlocked = true;
        objective.delivered_flames = objective.required_flames;
        objective.completed_at_ms = completedAtMs;
    });
    state.completed = true;
    state.completed_at_ms = completedAtMs;
    return state;
}

async function progressToPreparedStage(fx, targetStage) {
    let service = serviceForFixture(fx);
    await service.getPublicState(fx.round, fx.snapshotTeams);
    for (let stageNumber = 1; stageNumber < targetStage; stageNumber += 1) {
        await service.startStage(fx.round);
        const row = await get(fx.db, `SELECT state_json FROM campfire_challenge_carry_flame_teams
            WHERE round_id = 10 AND stage_number = ? LIMIT 1`, [stageNumber]);
        const state = markAllFlamesDelivered(JSON.parse(row.state_json), fx.now() + 1000);
        await run(fx.db, `UPDATE campfire_challenge_carry_flame_teams SET state_json = ?
            WHERE round_id = 10 AND stage_number = ?`, [JSON.stringify(state), stageNumber]);
        fx.advance(1000);
        service = serviceForFixture(fx);
        await service.getPublicState(fx.round, fx.snapshotTeams);
        await service.tickActive();
        assert.equal((await service.getPublicState(fx.round, fx.snapshotTeams)).phase, 'resolved');
        await service.nextStage(fx.round);
        service = serviceForFixture(fx);
        await service.getPublicState(fx.round, fx.snapshotTeams);
    }
    return service;
}

function setPartialUnityProgress(state, deliveredCount) {
    state.flames.forEach((flame, index) => {
        flame.delivered = index < deliveredCount;
        flame.bearer_assignment_id = null;
    });
    const objective = state.objectives[0];
    objective.delivered_flames = deliveredCount;
    objective.completed = false;
    objective.beacon_lit = false;
    objective.completed_at_ms = null;
    state.completed = false;
    state.completed_at_ms = null;
    return state;
}

test('Stages 4 and 5 start active, keep controllers usable, and do not resolve on their first tick', async () => {
    for (const stageNumber of [4, 5]) {
        const fx = await fullMissionFixture();
        const service = await progressToPreparedStage(fx, stageNumber);
        const started = await service.startStage(fx.round);
        assert.equal(started.phase, 'active');
        let snapshot = await service.getPublicState(fx.round, fx.snapshotTeams);
        assert.equal(snapshot.phase, 'active');
        assert.equal(snapshot.timer.started_at_ms, fx.now());
        assert.equal(snapshot.timer.remaining_ms, mission.STAGE_DURATION_MS);
        assert.equal(snapshot.flames_delivered, 0);
        assert.equal(snapshot.world.state.completed, false);
        assert.equal(snapshot.world.state.objectives[0].completed, false);
        assert.equal((await get(fx.db, `SELECT COUNT(*) AS count FROM campfire_challenge_carry_flame_teams
            WHERE round_id = 10 AND stage_number = ? AND completed_at_ms IS NOT NULL`, [stageNumber])).count, 0);

        const input = service.realtimeInput(fx.round, {
            id: 101, round_id: 10, challenge_id: 5, campfire_id: 1, youth_id: 1001
        }, {
            stage_number: stageNumber, command_id: `unity-start-${stageNumber}`, command_sequence: 1,
            control: 'right', pressed: true
        }, { youthId: 1001 });
        assert.equal(input.accepted, true);
        fx.advance(50);
        await service.tickActive();
        snapshot = await service.getPublicState(fx.round, fx.snapshotTeams);
        assert.equal(snapshot.phase, 'active');
        assert.equal(snapshot.timer.remaining_ms, mission.STAGE_DURATION_MS - 50);
        assert.equal((await get(fx.db, `SELECT COUNT(*) AS count FROM campfire_challenge_carry_flame_teams
            WHERE round_id = 10 AND stage_number = ? AND completed_at_ms IS NOT NULL`, [stageNumber])).count, 0);
        await close(fx.db);
    }
});

test('partial shared-unity progress remains active until every distinct Flame is delivered', async () => {
    for (const stageNumber of [6, 10]) {
        const fx = await fullMissionFixture();
        let service = await progressToPreparedStage(fx, stageNumber);
        await service.startStage(fx.round);
        const required = 2;
        for (let delivered = 1; delivered < required; delivered += 1) {
            const row = await get(fx.db, `SELECT state_json FROM campfire_challenge_carry_flame_teams
                WHERE round_id = 10 AND stage_number = ? LIMIT 1`, [stageNumber]);
            const state = setPartialUnityProgress(JSON.parse(row.state_json), delivered);
            await run(fx.db, `UPDATE campfire_challenge_carry_flame_teams SET state_json = ?
                WHERE round_id = 10 AND stage_number = ?`, [JSON.stringify(state), stageNumber]);
            fx.advance(50);
            service = serviceForFixture(fx);
            let snapshot = await service.getPublicState(fx.round, fx.snapshotTeams);
            await service.tickActive();
            snapshot = await service.getPublicState(fx.round, fx.snapshotTeams);
            assert.equal(snapshot.phase, 'active', `Stage ${stageNumber} resolved at ${delivered}/${required}`);
            assert.equal(snapshot.flames_delivered, delivered);
            assert.equal((await get(fx.db, `SELECT COUNT(*) AS count FROM campfire_challenge_carry_flame_teams
                WHERE round_id = 10 AND stage_number = ? AND completed_at_ms IS NOT NULL`, [stageNumber])).count, 0);
        }
        await close(fx.db);
    }
});

test('shared-unity resolution distrusts premature row stamps while authoritative state is incomplete', async () => {
    const fx = await fullMissionFixture();
    let service = await progressToPreparedStage(fx, 6);
    await service.startStage(fx.round);
    await run(fx.db, `UPDATE campfire_challenge_carry_flame_teams
        SET completed_at_ms = ?, elapsed_ms = 3 WHERE round_id = 10 AND stage_number = 6`, [fx.now() + 3]);
    fx.advance(50);
    service = serviceForFixture(fx);
    await service.getPublicState(fx.round, fx.snapshotTeams);
    await service.tickActive();
    const snapshot = await service.getPublicState(fx.round, fx.snapshotTeams);
    assert.equal(snapshot.phase, 'active');
    assert.equal(snapshot.world.state.completed, false);
    assert.equal(snapshot.flames_delivered, 0);
    await close(fx.db);
});

test('genuine Stage 6–10 shared-unity completion resolves once and preserves Complete Mission', async () => {
    const fx = await fullMissionFixture();
    let service = await progressToPreparedStage(fx, 6);
    for (const stageNumber of [6, 7, 8, 9, 10]) {
        await service.startStage(fx.round);
        const delivered = deliverUnityStage(stageNumber);
        assert.equal(delivered.state.completed, true);
        assert.equal(delivered.state.flames.filter(flame => flame.delivered).length, delivered.state.objectives[0].required_flames);
        delivered.state.completed_at_ms = fx.now() + 1000;
        delivered.state.objectives[0].completed_at_ms = delivered.state.completed_at_ms;
        await run(fx.db, `UPDATE campfire_challenge_carry_flame_teams SET state_json = ?
            WHERE round_id = 10 AND stage_number = ?`, [JSON.stringify(delivered.state), stageNumber]);
        fx.advance(1000);
        service = serviceForFixture(fx);
        await service.getPublicState(fx.round, fx.snapshotTeams);
        await service.tickActive();
        let snapshot = await service.getPublicState(fx.round, fx.snapshotTeams);
        assert.equal(snapshot.phase, 'resolved');
        assert.equal(snapshot.flames_delivered, delivered.state.objectives[0].required_flames);
        assert.equal((await get(fx.db, `SELECT COUNT(*) AS count FROM campfire_challenge_carry_flame_teams
            WHERE round_id = 10 AND stage_number = ? AND completed_at_ms IS NOT NULL`, [stageNumber])).count, 2);
        assert.equal((await get(fx.db, `SELECT COUNT(*) AS count FROM campfire_challenge_carry_flame_stage_records
            WHERE round_id = 10 AND stage_number = ? AND scope = 'shared'`, [stageNumber])).count, 1);
        await service.tickActive();
        assert.equal((await get(fx.db, `SELECT COUNT(*) AS count FROM campfire_challenge_carry_flame_stage_records
            WHERE round_id = 10 AND stage_number = ? AND scope = 'shared'`, [stageNumber])).count, 1);
        if (stageNumber < 10) {
            await service.nextStage(fx.round);
            service = serviceForFixture(fx);
            await service.getPublicState(fx.round, fx.snapshotTeams);
        } else {
            assert.equal(snapshot.can_complete_round, true);
        }
    }
    const completion = await service.completeMission(fx.round);
    assert.equal(completion.participant_count, 6);
    assert.equal(fx.scoreCalls(), 0);
    await close(fx.db);
});

test('tuned authoritative jump gains the required apex without bypassing high-Flame cooperation', () => {
    const oldApex = (830 ** 2) / (2 * physics.GRAVITY);
    const tunedApex = (physics.JUMP_IMPULSE ** 2) / (2 * physics.GRAVITY);

    const bodyScale =
        physics.PLAYER_HEIGHT /
        72;

    const apexScale =
        tunedApex /
        oldApex;

    assert.equal(
        physics.JUMP_IMPULSE,
        960
    );

    assert.ok(
        Math.abs(
            apexScale -
            bodyScale
        ) < 0.02
    );

    const openStage = mission.getSharedStage(4, teams(4));
    let openState = physics.createSharedInitialState(openStage, teams(4));
    const openJumper = openState.keepers.find(keeper => keeper.campfire_id === 1);
    openState.keepers.forEach((keeper, index) => {
        keeper.x = keeper === openJumper ? 100 : 1800 + index * 80;
        keeper.y = openStage.floorY - keeper.height;
        keeper.safe_x = keeper.x;
        keeper.safe_y = keeper.y;
    });
    openState.inputs[String(openJumper.assignment_id)].jump_buffered = true;
    const openStartY = openJumper.y;
    let openMinimumY = openStartY;
    for (let step = 0; step < 60; step += 1) {
        openState = physics.simulateSharedStep(
            openStage, openState, mission.SIMULATION_STEP_MS, 1000 + step * mission.SIMULATION_STEP_MS
        ).state;
        openMinimumY = Math.min(openMinimumY,
            openState.keepers.find(keeper => keeper.assignment_id === openJumper.assignment_id).y);
    }
    assert.ok(openStartY - openMinimumY > oldApex);

    for (const stageNumber of [1]) {
        const configured = teams(stageNumber);
        const stage = mission.getSharedStage(stageNumber, configured);
        let state = physics.createSharedInitialState(stage, configured);
        const highFlame = state.flames.find(flame => flame.flame_id.includes('high-flame') ||
            (stageNumber === 1 && flame.campfire_id === 1));
        const jumper = state.keepers.find(keeper => keeper.campfire_id === 1);
        for (const keeper of state.keepers) {
            keeper.x = keeper === jumper ? highFlame.x - keeper.width / 2 : stage.world.width - 80 - keeper.assignment_id % 20;
            keeper.y = stage.floorY - keeper.height;
            keeper.safe_x = keeper.x;
            keeper.safe_y = keeper.y;
        }
        state.inputs[String(jumper.assignment_id)].jump_buffered = true;
        for (let step = 0; step < 60; step += 1) {
            const result = physics.simulateSharedStep(stage, state, mission.SIMULATION_STEP_MS, 1000 + step * mission.SIMULATION_STEP_MS);
            state = result.state;
        }
        assert.equal(state.flames.find(flame => flame.flame_id === highFlame.flame_id).bearer_assignment_id, null,
            `Stage ${stageNumber} high Flame was reachable by a solo jump`);
    }

    for (const stageNumber of [2, 3]) {
        const configured = teams(stageNumber);
        const stage = mission.getSharedStage(stageNumber, configured);
        let state = physics.createSharedInitialState(stage, configured);
        const jumper = state.keepers.find(keeper => keeper.campfire_id === 1);
        const obstacle = stageNumber === 2
            ? stage.gates.find(gate => gate.campfire_id === 1)
            : stage.flameBarriers.find(barrier => barrier.campfire_id === 1);
        jumper.x = obstacle.x - jumper.width - 2;
        jumper.y = stage.floorY - jumper.height;
        jumper.safe_x = jumper.x;
        jumper.safe_y = jumper.y;
        state.inputs[String(jumper.assignment_id)].right = true;
        state.inputs[String(jumper.assignment_id)].jump_buffered = true;
        if (stageNumber === 3) physics.sharedFlame(state, 1).bearer_assignment_id = jumper.assignment_id;
        for (let step = 0; step < 60; step += 1) {
            state = physics.simulateSharedStep(
                stage, state, mission.SIMULATION_STEP_MS, 3000 + step * mission.SIMULATION_STEP_MS
            ).state;
        }
        const finalJumper = state.keepers.find(keeper => keeper.assignment_id === jumper.assignment_id);
        assert.ok(finalJumper.x + finalJumper.width <= obstacle.x + 2,
            `Stage ${stageNumber} cooperative obstacle was bypassed by a solo jump`);
    }
});

test('host progresses 1→10 without skipping, freezes competition after Stage 5, awards only after Stage 10, and never awards Life Points', async () => {
    const fx = await fullMissionFixture();
    let service = live.createCarryTheFlameLiveService({ database: fx.db, engineService: fx.engineService, nowMs: fx.now });
    await service.getPublicState(fx.round, fx.snapshotTeams);
    await assert.rejects(() => service.nextStage(fx.round), error => error.code === 'CARRY_FLAME_NEXT_STAGE_UNAVAILABLE');
    let frozenResults = null;
    for (let stageNumber = 1; stageNumber <= 10; stageNumber += 1) {
        await service.startStage(fx.round);
        const row = await get(fx.db, 'SELECT state_json FROM campfire_challenge_carry_flame_teams WHERE round_id = 10 AND stage_number = ? LIMIT 1', [stageNumber]);
        const state = JSON.parse(row.state_json);
        state.completed = true;
        state.completed_at_ms = fx.now() + 1000;
        state.objectives.forEach(objective => {
            objective.completed = true;
            objective.beacon_lit = true;
            objective.helper_unlocked = true;
            objective.delivered_flames = objective.required_flames;
            objective.completed_at_ms = state.completed_at_ms;
        });
        state.flames.forEach(flame => {
            flame.delivered = true;
            flame.bearer_assignment_id = null;
        });
        await run(fx.db, 'UPDATE campfire_challenge_carry_flame_teams SET state_json = ? WHERE round_id = 10 AND stage_number = ?', [JSON.stringify(state), stageNumber]);
        fx.advance(1000);
        service = live.createCarryTheFlameLiveService({ database: fx.db, engineService: fx.engineService, nowMs: fx.now });
        await service.getPublicState(fx.round, fx.snapshotTeams);
        await service.tickActive();
        const snapshot = await service.getPublicState(fx.round, fx.snapshotTeams);
        assert.equal(snapshot.phase, 'resolved');
        assert.equal(snapshot.stage_number, stageNumber);
        assert.equal(snapshot.results.length, stageNumber < 5 ? 0 : 2);
        if (stageNumber === 5) frozenResults = snapshot.results;
        if (stageNumber > 5) assert.deepEqual(snapshot.results, frozenResults);
        assert.equal(snapshot.can_next_stage, stageNumber < 10);
        assert.equal(snapshot.can_complete_round, stageNumber === 10);
        const badgeCount = await get(fx.db, 'SELECT COUNT(*) AS count FROM campfire_game_member_badges');
        assert.equal(badgeCount.count, 0);
        if (stageNumber < 10) {
            await service.nextStage(fx.round);
            service = live.createCarryTheFlameLiveService({ database: fx.db, engineService: fx.engineService, nowMs: fx.now });
        }
    }
    await assert.rejects(() => service.nextStage(fx.round), error => error.code === 'CARRY_FLAME_NEXT_STAGE_UNAVAILABLE');
    const completion = await service.completeMission(fx.round);
    assert.equal(completion.participant_count, 6);
    assert.equal((await get(fx.db, 'SELECT COUNT(*) AS count FROM campfire_challenge_carry_flame_stage_records WHERE scope = \'shared\'')).count, 10);
    assert.equal((await get(fx.db, 'SELECT COUNT(*) AS count FROM campfire_challenge_carry_flame_stage_records WHERE scope = \'campfire\'')).count, 10);
    assert.equal((await get(fx.db, 'SELECT COUNT(*) AS count FROM campfire_challenge_carry_flame_mission_completions')).count, 1);
    assert.equal((await get(fx.db, 'SELECT COUNT(*) AS count FROM campfire_challenge_carry_flame_completion_participants')).count, 6);
    assert.equal((await get(fx.db, 'SELECT COUNT(*) AS count FROM campfire_game_member_badges')).count, 6);
    assert.equal(fx.scoreCalls(), 0);
    await close(fx.db);
});


test('timed-out Stage 4 blocks progression and retryStage rebuilds the same stage with command-sequence safety', async () => {
    const fx = await fullMissionFixture();

    let service = live.createCarryTheFlameLiveService({
        database: fx.db,
        engineService: fx.engineService,
        nowMs: fx.now
    });

    // Ensure the mission lifecycle row exists, then position this
    // isolated fixture directly at a prepared Stage 4.
    await service.getPublicState(
        fx.round,
        fx.snapshotTeams
    );

    await run(
        fx.db,
        `UPDATE campfire_challenge_carry_flame_rounds
         SET stage_number = 4,
             phase = 'prepared',
             stage_started_at_ms = NULL,
             paused_at_ms = NULL,
             accumulated_pause_ms = 0,
             stage_resolved_at_ms = NULL,
             updated_at_ms = ?
         WHERE round_id = 10`,
        [fx.now()]
    );

    service = live.createCarryTheFlameLiveService({
        database: fx.db,
        engineService: fx.engineService,
        nowMs: fx.now
    });

    await service.startStage(fx.round);

    let snapshot = await service.getPublicState(
        fx.round,
        fx.snapshotTeams
    );

    assert.equal(snapshot.stage_number, 4);
    assert.equal(snapshot.phase, 'active');

    // Establish persisted controller sequence history before timeout.
    const firstInput = await service.input(
        fx.round,
        {
            assignment_id: 101,
            stage_number: 4,
            command_id: 'retry-stage4-before-timeout-0001',
            command_sequence: 1,
            control: 'right',
            pressed: true
        },
        { youthId: 1001 }
    );

    assert.equal(firstInput.accepted, true);

    fx.advance(
        Number(mission.STAGE_DURATION_MS || 180000) + 50
    );

    await service.tickActive();

    snapshot = await service.getPublicState(
        fx.round,
        fx.snapshotTeams
    );

    assert.equal(snapshot.stage_number, 4);
    assert.equal(snapshot.phase, 'resolved');
    assert.equal(snapshot.resolution_reason, 'timeout');
    assert.equal(snapshot.can_retry_stage, true);
    assert.equal(snapshot.can_next_stage, false);
    assert.equal(snapshot.can_complete_round, false);

    await assert.rejects(
        () => service.nextStage(fx.round),
        error =>
            error.code ===
            'CARRY_FLAME_NEXT_STAGE_UNAVAILABLE'
    );

    const retry = await service.retryStage(
        fx.round
    );

    assert.equal(retry.retried, true);
    assert.equal(retry.stage_number, 4);
    assert.equal(retry.phase, 'active');
    assert.equal(retry.retry_count, 1);

    const roundState = await get(
        fx.db,
        `SELECT
            stage_number,
            phase,
            stage_started_at_ms,
            paused_at_ms,
            accumulated_pause_ms,
            stage_resolved_at_ms
         FROM campfire_challenge_carry_flame_rounds
         WHERE round_id = 10`
    );

    assert.equal(roundState.stage_number, 4);
    assert.equal(roundState.phase, 'active');
    assert.equal(
        Number(roundState.stage_started_at_ms),
        Number(fx.now())
    );
    assert.equal(roundState.paused_at_ms, null);
    assert.equal(
        Number(roundState.accumulated_pause_ms),
        0
    );
    assert.equal(
        roundState.stage_resolved_at_ms,
        null
    );

    const teamRow = await get(
        fx.db,
        `SELECT
            state_json,
            retry_count,
            completed_at_ms,
            elapsed_ms,
            stage_score
         FROM campfire_challenge_carry_flame_teams
         WHERE round_id = 10
           AND stage_number = 4
           AND campfire_id = 1`
    );

    assert.equal(
        Number(teamRow.retry_count),
        1
    );
    assert.equal(teamRow.completed_at_ms, null);
    assert.equal(teamRow.elapsed_ms, null);
    assert.equal(Number(teamRow.stage_score), 0);

    const freshState =
        JSON.parse(teamRow.state_json);

    assert.equal(
        freshState.completed,
        false
    );

    assert.equal(
        Number(
            freshState.objectives?.[0]
                ?.delivered_flames || 0
        ),
        0
    );

    assert.equal(
        Boolean(
            freshState.objectives?.[0]
                ?.beacon_lit
        ),
        false
    );

    const currentStageRecords = await get(
        fx.db,
        `SELECT COUNT(*) AS count
         FROM campfire_challenge_carry_flame_stage_records
         WHERE round_id = 10
           AND stage_number = 4`
    );

    assert.equal(
        Number(currentStageRecords.count),
        0
    );

    snapshot = await service.getPublicState(
        fx.round,
        fx.snapshotTeams
    );

    assert.equal(snapshot.phase, 'active');
    assert.equal(snapshot.stage_number, 4);
    assert.equal(snapshot.can_retry_stage, false);
    assert.ok(
        Number(snapshot.timer.remaining_ms) >
        Number(mission.STAGE_DURATION_MS || 180000) -
            1000
    );

    await assert.rejects(
        () => service.retryStage(fx.round),
        error =>
            error.code ===
            'CARRY_FLAME_RETRY_UNAVAILABLE'
    );

    /*
     * Retry must preserve the live server's authoritative command
     * sequence. A browser/controller refresh has an empty local
     * sequence cache, so it relies on keeper.last_command_sequence
     * from the authoritative snapshot before sending its next input.
     *
     * A complete server-process restart intentionally starts a new
     * realtime movement sequence epoch because continuous movement
     * is DB-free by design. That is not the Retry Stage contract.
     */

    await assert.rejects(
        () => service.input(
            fx.round,
            {
                assignment_id: 101,
                stage_number: 4,
                command_id:
                    'retry-stage4-stale-after-retry-0002',
                command_sequence: 1,
                control: 'right',
                pressed: true
            },
            { youthId: 1001 }
        ),
        error =>
            error.code ===
            'CARRY_FLAME_STALE_COMMAND'
    );

    const refreshedSnapshot =
        await service.getPublicState(
            fx.round,
            fx.snapshotTeams
        );

    const refreshedKeeper =
        refreshedSnapshot.teams
            .flatMap(
                team =>
                    Array.isArray(team.state?.keepers)
                        ? team.state.keepers
                        : []
            )
            .find(
                keeper =>
                    Number(keeper.assignment_id) === 101
            );

    assert.ok(
        refreshedKeeper,
        'Keeper 101 must remain present after Retry Stage.'
    );

    assert.equal(
        Number(
            refreshedKeeper.last_command_sequence
        ),
        1,
        'Authoritative snapshot must preserve the latest live sequence for a refreshed controller.'
    );

    const nextInput = await service.input(
        fx.round,
        {
            assignment_id: 101,
            stage_number: 4,
            command_id:
                'retry-stage4-fresh-after-refresh-0003',
            command_sequence: 2,
            control: 'right',
            pressed: true
        },
        { youthId: 1001 }
    );

    assert.equal(nextInput.accepted, true);
});

test('timed-out Stage 5 blocks Complete Mission and retryStage restarts Stage 5 without awards', async () => {
    const fx = await fullMissionFixture();

    let service = live.createCarryTheFlameLiveService({
        database: fx.db,
        engineService: fx.engineService,
        nowMs: fx.now
    });

    await service.getPublicState(
        fx.round,
        fx.snapshotTeams
    );

    await run(
        fx.db,
        `UPDATE campfire_challenge_carry_flame_rounds
         SET stage_number = 5,
             phase = 'prepared',
             stage_started_at_ms = NULL,
             paused_at_ms = NULL,
             accumulated_pause_ms = 0,
             stage_resolved_at_ms = NULL,
             updated_at_ms = ?
         WHERE round_id = 10`,
        [fx.now()]
    );

    service = live.createCarryTheFlameLiveService({
        database: fx.db,
        engineService: fx.engineService,
        nowMs: fx.now
    });

    await service.startStage(fx.round);

    fx.advance(
        Number(mission.STAGE_DURATION_MS || 180000) + 50
    );

    await service.tickActive();

    let snapshot = await service.getPublicState(
        fx.round,
        fx.snapshotTeams
    );

    assert.equal(snapshot.stage_number, 5);
    assert.equal(snapshot.phase, 'resolved');
    assert.equal(snapshot.resolution_reason, 'timeout');
    assert.equal(snapshot.can_retry_stage, true);
    assert.equal(snapshot.can_next_stage, false);
    assert.equal(snapshot.can_complete_round, false);

    await assert.rejects(
        () => service.completeMission(fx.round),
        error =>
            error.code ===
            'CARRY_FLAME_COMPLETE_UNAVAILABLE'
    );

    const completionsBefore = await get(
        fx.db,
        `SELECT COUNT(*) AS count
         FROM campfire_challenge_carry_flame_mission_completions`
    );

    const badgesBefore = await get(
        fx.db,
        `SELECT COUNT(*) AS count
         FROM campfire_game_member_badges`
    );

    assert.equal(
        Number(completionsBefore.count),
        0
    );
    assert.equal(
        Number(badgesBefore.count),
        0
    );

    const retry =
        await service.retryStage(fx.round);

    assert.equal(retry.retried, true);
    assert.equal(retry.stage_number, 5);
    assert.equal(retry.phase, 'active');
    assert.equal(retry.retry_count, 1);

    snapshot = await service.getPublicState(
        fx.round,
        fx.snapshotTeams
    );

    assert.equal(snapshot.stage_number, 5);
    assert.equal(snapshot.phase, 'active');
    assert.equal(snapshot.can_retry_stage, false);
    assert.equal(snapshot.can_next_stage, false);
    assert.equal(snapshot.can_complete_round, false);

    const completionsAfter = await get(
        fx.db,
        `SELECT COUNT(*) AS count
         FROM campfire_challenge_carry_flame_mission_completions`
    );

    const badgesAfter = await get(
        fx.db,
        `SELECT COUNT(*) AS count
         FROM campfire_game_member_badges`
    );

    assert.equal(
        Number(completionsAfter.count),
        0
    );
    assert.equal(
        Number(badgesAfter.count),
        0
    );
});

test('client keeps screen-space avatars readable, caches identity, and resets render state by world version', () => {
    const client = fs.readFileSync(path.join(__dirname, '../public/js/campfire-carry-flame.js'), 'utf8');
    assert.match(client, /const bodyWidth = keeper\.width \* scale/);
    assert.match(client, /const bodyHeight = keeper\.height \* scale/);
    assert.match(client, /ctx\.roundRect\(x, y, bodyWidth, bodyHeight/);
    assert.doesNotMatch(client, /ctx\.arc\(/);
    assert.match(client, /identityCache:\s*new Map/);
    assert.match(client, /const hasStaticIdentityPayload\s*=/);
    assert.match(client, /if \(!hasStaticIdentityPayload\) return;/);
    assert.match(client, /const sameVersionComplete\s*=/);
    assert.match(client, /Object\.prototype\.hasOwnProperty\.call/);
    assert.match(client, /avatar\.textContent = identity\?\.initials \|\| '\?'/);
    assert.match(client, /avatar\.classList\.toggle\('carry-flame-avatar--fallback', !avatar\.style\.backgroundImage\)/);
    assert.match(client, /mission\.world_version !== local\.worldVersion/);
    assert.match(client, /local\.renderKeepers\.clear\(\)/);
    assert.match(client, /image\.addEventListener\('error'/);
    assert.equal(physics.PLAYER_WIDTH, 96);
    assert.equal(physics.PLAYER_HEIGHT, 96);
});

test('lightweight Carry snapshots preserve identity and a same-version full snapshot repairs fallback identity', () => {
    const source = fs.readFileSync(
        path.join(__dirname, '../public/js/campfire-carry-flame.js'),
        'utf8'
    ).replace(
        `root.CampfireCarryFlame = Object.freeze({
        render,
        receiveQuickSignal,
        reconcileRenderedKeeperPositions
    });`,
        `root.CampfireCarryFlame = Object.freeze({
            render,
            __test: { local, refreshIdentityCache }
        });`
    );

    class TestImage {
        constructor() {
            this.complete = true;
            this.naturalWidth = 48;
        }

        addEventListener() {}

        set src(value) {
            this.currentSrc = value;
        }
    }

    const root = {
        location: { origin: 'https://community.example.test' }
    };

    vm.runInNewContext(source, {
        window: root,
        document: {},
        Image: TestImage,
        URL,
        Map,
        Set,
        Object,
        String,
        Number,
        Boolean,
        Array,
        Math,
        Date,
        Promise,
        console
    });

    const harness = root.CampfireCarryFlame.__test;
    const mission = {
        game_key: 'mission.carry-the-flame',
        identity_version: 'identity-stable'
    };
    const fullControllers = [
        {
            id: 101,
            youth_id: 1001,
            campfire_id: 1,
            slot_number: 1,
            name: 'Alex Rivera',
            profile_picture: '/avatars/alex.jpg'
        },
        {
            id: 102,
            youth_id: 1002,
            campfire_id: 1,
            slot_number: 2,
            name: 'Jordan Lee',
            profile_picture: 'javascript:alert(1)'
        }
    ];

    harness.local.context = {
        snapshot: { mission, controllers: fullControllers }
    };
    harness.refreshIdentityCache(mission);

    assert.deepEqual(
        { ...harness.local.identityCache.get('101') },
        {
            assignment_id: 101,
            youth_id: 1001,
            campfire_id: 1,
            keeper_number: 1,
            name: 'Alex Rivera',
            initials: 'AR',
            profile_picture: '/avatars/alex.jpg'
        }
    );
    assert.equal(
        harness.local.identityCache.get('102').profile_picture,
        null
    );
    assert.equal(
        harness.local.identityCache.get('102').initials,
        'JL'
    );

    const preservedIdentity = harness.local.identityCache.get('101');
    harness.local.context.snapshot.controllers = fullControllers.map(
        ({ name, profile_picture, campfire_name, ...dynamic }) => dynamic
    );
    harness.refreshIdentityCache(mission);
    assert.equal(
        harness.local.identityCache.get('101'),
        preservedIdentity,
        'a dynamic-only snapshot must not rebuild or wipe cached identity'
    );

    harness.local.identityCache = new Map([
        ['101', {
            assignment_id: 101,
            keeper_number: 1,
            name: 'Keeper 1',
            initials: 'K1',
            profile_picture: null
        }]
    ]);
    harness.local.identityVersion = mission.identity_version;
    harness.local.context.snapshot.controllers = fullControllers;
    harness.refreshIdentityCache(mission);

    assert.equal(
        harness.local.identityCache.get('101').name,
        'Alex Rivera'
    );
    assert.equal(
        harness.local.identityCache.get('101').profile_picture,
        '/avatars/alex.jpg'
    );
});

test('10 Hz Carry broadcasts strip static avatar bytes while retaining the V5 hot path', () => {
    const realtime = fs.readFileSync(path.join(__dirname, '../lib/campfire-challenge-realtime.js'), 'utf8');
    const inputStart = realtime.indexOf("'challenge:mission02:carry-flame:input'");
    const inputEnd = realtime.indexOf("'challenge:mission02:carry-flame:pass-flame'", inputStart);
    const hotPath = realtime.slice(inputStart, inputEnd);
    assert.match(realtime, /lightweightCarry:\s*true/);
    assert.match(realtime, /const \{ name, profile_picture, campfire_name, \.\.\.dynamic \}/);
    assert.match(hotPath, /realtimeInput/);
    assert.doesNotMatch(hotPath, /runMutation/);
    assert.doesNotMatch(hotPath, /recordContribution/);
    assert.doesNotMatch(hotPath, /\b(?:SELECT|INSERT|UPDATE|DELETE)\b/);
});


test('real-device polish supports stored profile photos, helper controls, proportional view, and frame-rate-independent smoothing', () => {
    const client = fs.readFileSync(
        path.join(
            __dirname,
            '../public/js/campfire-carry-flame.js'
        ),
        'utf8'
    );

    assert.match(client, /const bodyWidth = keeper\.width \* scale/);
    assert.match(client, /const bodyHeight = keeper\.height \* scale/);
    assert.match(client, /ctx\.roundRect\(x, y, bodyWidth, bodyHeight/);

    assert.match(
        client,
        /CONTROLLER_WORLD_VIEW_WIDTH\s*=\s*720/
    );

    assert.match(
        client,
        /CONTROLLER_VERTICAL_HEADROOM\s*=\s*48/
    );

    assert.match(
        client,
        /PREDICTED_JUMP_IMPULSE\s*=\s*960/
    );

    assert.match(
        client,
        /CONTROLLER_FLAME_CSS_PX\s*=\s*30/
    );

    assert.match(
        client,
        /CONTROLLER_BEACON_MIN_WIDTH_CSS_PX\s*=\s*34/
    );

    assert.match(
        client,
        /LOCAL_RECONCILIATION_MS\s*=\s*80/
    );

    assert.match(
        client,
        /data:image\\\/\(\?:png\|jpe\?g\|webp\|gif\);base64/
    );

    assert.doesNotMatch(
        client,
        /!ownTeam\(mission\)\?\.completed/
    );

    assert.match(
        client,
        /mission\?\.phase === 'active'/
    );

    assert.match(
        client,
        /local\.context\?\.assignment/
    );

    assert.match(
        client,
        /local\.context\?\.leasePayload/
    );

    assert.match(
        client,
        /Waiting for the host to start the stage\./
    );

    assert.match(
        client,
        /Stage complete\. Waiting for the host to choose Next Stage\./
    );

    assert.match(
        client,
        /Stage paused\. Waiting for the host to resume\./
    );

    assert.match(
        client,
        /CONTROLLER_WORLD_VIEW_WIDTH/
    );

    assert.match(
        client,
        /flameCssPx/
    );

    assert.match(
        client,
        /beaconWidth/
    );

    assert.match(
        client,
        /LOCAL_RECONCILIATION_MS/
    );
});
