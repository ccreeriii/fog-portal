'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const sqlite3 = require('sqlite3').verbose();

const mission = require('../lib/campfire-missions/carry-the-flame');
const physics = require('../lib/campfire-missions/carry-the-flame-physics');
const live = require('../lib/campfire-missions/carry-the-flame-live');

function team(campfireId, name, offset = 0, count = 3) {
    return {
        campfire_id: campfireId,
        name,
        playerCount: count,
        assignments: Array.from({ length: count }, (_, index) => ({
            id: offset + index + 1,
            youth_id: offset + index + 101,
            slot_number: index + 1,
            name: index === 0 ? 'Jeremiah John Creer' : `Keeper ${index + 1}`,
            initials: index === 0 ? 'JJ' : `K${index + 1}`,
            profile_picture: null
        }))
    };
}

function sharedPhysics() {
    const teams = [team(1, 'Alpha', 100), team(2, 'Beta', 200)];
    const stage = mission.getSharedStage(1, teams);
    const state = physics.createSharedInitialState(stage, teams);
    return { teams, stage, state };
}

test('Stage 1 publishes deterministic identity, formation, and accessible team themes', () => {
    assert.equal(mission.stages[0].title, 'Reach Together');
    assert.equal(mission.stages[0].formation.scripture_reference, 'Ecclesiastes 4:9–10');
    assert.equal(mission.initialsForName('Jeremiah John Creer'), 'JJ');
    assert.equal(mission.initialsForName('Celso Creer'), 'CC');
    assert.equal(mission.initialsForName('John'), 'J');
    assert.equal(mission.safeProfilePicture('javascript:alert(1)'), null);
    assert.equal(mission.safeProfilePicture('/uploads/profile.jpg'), '/uploads/profile.jpg');
    assert.equal(mission.badgeFoundation.stageOneAwardsBadge, false);
    const { stage } = sharedPhysics();
    assert.deepEqual(stage.teams.map(item => item.theme.id), ['green', 'blue']);
    assert.ok(stage.teams.every(item => item.theme.symbol));
});

test('one authoritative shared world contains both Campfires, six Keepers, two Flames, and two Beacons', () => {
    const { stage, state } = sharedPhysics();
    assert.equal(stage.shared_world, true);
    assert.equal(stage.teams.length, 2);
    assert.equal(state.version, 3);
    assert.equal(state.keepers.length, 6);
    assert.equal(state.flames.length, 2);
    assert.equal(state.objectives.length, 2);
    assert.deepEqual(new Set(state.keepers.map(item => item.campfire_id)), new Set([1, 2]));
});

test('3–5 Keepers per Campfire remain structurally supported in the shared blueprint', () => {
    for (const count of [3, 4, 5]) {
        const teams = [team(1, 'Alpha', 100, count), team(2, 'Beta', 200, count)];
        const stage = mission.getSharedStage(1, teams);
        const state = physics.createSharedInitialState(stage, teams);
        assert.equal(state.keepers.length, count * 2);
    }
});

test('unfinished Keepers cannot use another Campfire Flame before helper unlock', () => {
    const { state } = sharedPhysics();
    const alpha = state.keepers.find(item => item.campfire_id === 1);
    assert.equal(physics.keeperCanHelp(state, alpha, 2), false);
});

test('lighting one Beacon preserves local completion and unlocks only that Campfire to help', () => {
    const { stage, state } = sharedPhysics();
    const alphaKeeper = state.keepers.find(item => item.campfire_id === 1);
    const alphaObjective = physics.sharedObjective(state, 1);
    physics.sharedFlame(state, 1).bearer_assignment_id = alphaKeeper.assignment_id;
    alphaKeeper.x = alphaObjective.beacon.x;
    alphaKeeper.y = alphaObjective.beacon.y;
    const result = physics.simulateSharedStep(stage, state, mission.SIMULATION_STEP_MS, 5000);
    const completed = physics.sharedObjective(result.state, 1);
    const beta = physics.sharedObjective(result.state, 2);
    assert.equal(completed.completed, true);
    assert.equal(completed.helper_unlocked, true);
    assert.equal(completed.completed_at_ms, 5000);
    assert.equal(beta.completed, false);
    assert.equal(result.state.completed, false);
    assert.equal(physics.keeperCanHelp(result.state, alphaKeeper, 2), true);
    assert.match(result.state.message, /path is now open to help others/i);
});

test('unlocked helper can carry the unfinished Campfire Flame and all Beacons are required', () => {
    const { stage, state } = sharedPhysics();
    const alphaKeeper = state.keepers.find(item => item.campfire_id === 1);
    const alphaObjective = physics.sharedObjective(state, 1);
    const betaObjective = physics.sharedObjective(state, 2);
    alphaObjective.completed = true;
    alphaObjective.helper_unlocked = true;
    alphaObjective.completed_at_ms = 4000;
    const betaFlame = physics.sharedFlame(state, 2);
    alphaKeeper.x = betaFlame.x - alphaKeeper.width / 2;
    alphaKeeper.y = betaFlame.y - alphaKeeper.height / 2;
    let result = physics.simulateSharedStep(stage, state, mission.SIMULATION_STEP_MS, 5000);
    assert.equal(physics.sharedFlame(result.state, 2).bearer_assignment_id, alphaKeeper.assignment_id);
    assert.ok(result.events.some(event => event.type === 'flame_pickup' && event.cross_campfire));
    const helper = result.state.keepers.find(item => item.assignment_id === alphaKeeper.assignment_id);
    helper.x = betaObjective.beacon.x;
    helper.y = betaObjective.beacon.y;
    result = physics.simulateSharedStep(stage, result.state, mission.SIMULATION_STEP_MS, 6000);
    assert.equal(result.state.completed, true);
    assert.equal(result.state.completed_at_ms, 6000);
    assert.match(result.state.message, /ALL CAMPFIRES/i);
});

function exec(database, sql) { return new Promise((resolve, reject) => database.exec(sql, error => error ? reject(error) : resolve())); }
function run(database, sql, params = []) { return new Promise((resolve, reject) => database.run(sql, params, error => error ? reject(error) : resolve())); }
function get(database, sql, params = []) { return new Promise((resolve, reject) => database.get(sql, params, (error, row) => error ? reject(error) : resolve(row))); }
function close(database) { return new Promise(resolve => database.close(resolve)); }

async function fixture() {
    const database = new sqlite3.Database(':memory:');
    let clock = 1000;
    let scoreCalls = 0;
    await exec(database, `
        PRAGMA foreign_keys = ON;
        CREATE TABLE campfire_challenge_rounds (id INTEGER PRIMARY KEY, challenge_id INTEGER NOT NULL, round_number INTEGER NOT NULL, game_key TEXT NOT NULL, status TEXT NOT NULL);
        CREATE TABLE small_groups (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
        CREATE TABLE youth (id INTEGER PRIMARY KEY, name TEXT NOT NULL, profile_picture TEXT);
        CREATE TABLE campfire_challenge_teams (challenge_id INTEGER NOT NULL, campfire_id INTEGER NOT NULL);
        CREATE TABLE campfire_challenge_controller_assignments (id INTEGER PRIMARY KEY, challenge_id INTEGER NOT NULL, round_id INTEGER NOT NULL, campfire_id INTEGER NOT NULL, youth_id INTEGER NOT NULL, slot_number INTEGER NOT NULL, released_at TEXT);
        INSERT INTO campfire_challenge_rounds VALUES (10, 5, 1, 'mission.carry-the-flame', 'active');
        INSERT INTO small_groups VALUES (1, 'Alpha'), (2, 'Beta');
        INSERT INTO campfire_challenge_teams VALUES (5, 1), (5, 2);
        INSERT INTO youth VALUES
            (1001, 'Jeremiah John Creer', '/avatars/1001.jpg'), (1002, 'Celso Creer', NULL), (1003, 'John', 'javascript:bad'),
            (2001, 'Jeremiah James Cruz', NULL), (2002, 'Beta Two', NULL), (2003, 'Beta Three', NULL);
        INSERT INTO campfire_challenge_controller_assignments VALUES
            (101, 5, 10, 1, 1001, 1, NULL), (102, 5, 10, 1, 1002, 2, NULL), (103, 5, 10, 1, 1003, 3, NULL),
            (201, 5, 10, 2, 2001, 1, NULL), (202, 5, 10, 2, 2002, 2, NULL), (203, 5, 10, 2, 2003, 3, NULL);
    `);
    await live.ensureCarryTheFlameSchema(database);
    const engineService = {
        async getControllerAssignment(id) { return get(database, 'SELECT * FROM campfire_challenge_controller_assignments WHERE id = ?', [id]); },
        async applyControllerScore() { scoreCalls += 1; throw new Error('Stage 1 must not award Life Points.'); }
    };
    const service = live.createCarryTheFlameLiveService({ database, engineService, nowMs: () => clock });
    const round = { id: 10, challenge_id: 5, game_key: mission.MISSION_GAME_KEY, status: 'active' };
    const teams = [
        { campfire_id: 1, name: 'Alpha', score: 0, controller_count: 3 },
        { campfire_id: 2, name: 'Beta', score: 0, controller_count: 3 }
    ];
    return { database, service, round, teams, setClock(value) { clock = value; }, scoreCalls: () => scoreCalls };
}

test('live Stage 1 publishes safe identity metadata and keeps movement out of history/telemetry', async () => {
    const fx = await fixture();
    await fx.service.getPublicState(fx.round, fx.teams);
    await fx.service.startStage(fx.round);
    let snapshot = await fx.service.getPublicState(fx.round, fx.teams);
    assert.equal(snapshot.shared_world, true);
    assert.equal(snapshot.world.state.keepers.length, 6);
    assert.equal(snapshot.world.state.flames.length, 2);
    assert.equal(snapshot.identity_metadata['101'].initials, 'JJ');
    assert.equal(snapshot.identity_metadata['201'].initials, 'JJ');
    assert.equal(snapshot.identity_metadata['101'].keeper_number, snapshot.identity_metadata['201'].keeper_number);
    assert.notEqual(snapshot.identity_metadata['101'].theme.id, snapshot.identity_metadata['201'].theme.id);
    assert.equal(snapshot.identity_metadata['103'].profile_picture, null);
    await fx.service.input(fx.round, { assignment_id: 101, stage_number: 1, command_id: 'movement-0001', command_sequence: 1, control: 'right', pressed: true }, { youthId: 1001 });
    fx.setClock(1050);
    await fx.service.tickActive();
    const commands = await get(fx.database, "SELECT COUNT(*) AS count FROM campfire_challenge_carry_flame_commands WHERE command_type = 'move'");
    const contributions = await get(fx.database, 'SELECT COUNT(*) AS count FROM campfire_challenge_carry_flame_contributions');
    assert.equal(commands.count, 0);
    assert.equal(contributions.count, 0);
    snapshot = await fx.service.getPublicState(fx.round, fx.teams);
    assert.equal(snapshot.results.length, 0);
    assert.equal(snapshot.badge_eligible, false);
    assert.equal(snapshot.teams.some(item => item.stage_score > 0), false);
    assert.equal(fx.scoreCalls(), 0);
    await close(fx.database);
});

test('realtimeInput retains a synchronous in-memory authority path', async () => {
    const fx = await fixture();
    await fx.service.getPublicState(fx.round, fx.teams);
    await fx.service.startStage(fx.round);
    const result = fx.service.realtimeInput(fx.round, {
        id: 101, round_id: 10, challenge_id: 5, campfire_id: 1, youth_id: 1001
    }, {
        stage_number: 1, command_id: 'realtime-0001', command_sequence: 1, control: 'left', pressed: true
    }, { youthId: 1001 });
    assert.equal(result.accepted, true);
    assert.equal(typeof result.then, 'undefined');
    const rows = await get(fx.database, 'SELECT COUNT(*) AS count FROM campfire_challenge_carry_flame_commands');
    assert.equal(rows.count, 0);
    await close(fx.database);
});

test('server persists local and overall elapsed times, cooperative events, and no score award', async () => {
    const fx = await fixture();
    await fx.service.getPublicState(fx.round, fx.teams);
    await fx.service.startStage(fx.round);
    let row = await get(fx.database, 'SELECT state_json FROM campfire_challenge_carry_flame_teams WHERE round_id = 10 LIMIT 1');
    let state = JSON.parse(row.state_json);
    let objective = physics.sharedObjective(state, 1);
    let keeper = state.keepers.find(item => item.campfire_id === 1);
    physics.sharedFlame(state, 1).bearer_assignment_id = keeper.assignment_id;
    keeper.x = objective.beacon.x; keeper.y = objective.beacon.y;
    await run(fx.database, 'UPDATE campfire_challenge_carry_flame_teams SET state_json = ? WHERE round_id = 10', [JSON.stringify(state)]);
    fx.setClock(51000);
    let liveClock = 51000;
    let service = live.createCarryTheFlameLiveService({
        database: fx.database,
        engineService: { getControllerAssignment: id => get(fx.database, 'SELECT * FROM campfire_challenge_controller_assignments WHERE id = ?', [id]), applyControllerScore: async () => { throw new Error('no score'); } },
        nowMs: () => liveClock
    });
    await service.getPublicState(fx.round, fx.teams); liveClock = 51050; await service.tickActive();
    const alpha = await get(fx.database, 'SELECT elapsed_ms FROM campfire_challenge_carry_flame_teams WHERE campfire_id = 1');
    assert.equal(alpha.elapsed_ms, 50050);
    row = await get(fx.database, 'SELECT state_json FROM campfire_challenge_carry_flame_teams WHERE round_id = 10 LIMIT 1');
    state = JSON.parse(row.state_json);
    objective = physics.sharedObjective(state, 2);
    keeper = state.keepers.find(item => item.campfire_id === 1);
    physics.sharedFlame(state, 2).bearer_assignment_id = keeper.assignment_id;
    keeper.x = objective.beacon.x; keeper.y = objective.beacon.y;
    await run(fx.database, 'UPDATE campfire_challenge_carry_flame_teams SET state_json = ? WHERE round_id = 10', [JSON.stringify(state)]);
    liveClock = 71000;
    service = live.createCarryTheFlameLiveService({
        database: fx.database,
        engineService: { getControllerAssignment: id => get(fx.database, 'SELECT * FROM campfire_challenge_controller_assignments WHERE id = ?', [id]), applyControllerScore: async () => { throw new Error('no score'); } },
        nowMs: () => liveClock
    });
    await service.getPublicState(fx.round, fx.teams); liveClock = 71050; await service.tickActive();
    const snapshot = await service.getPublicState(fx.round, fx.teams);
    assert.equal(snapshot.phase, 'resolved');
    assert.equal(snapshot.stage_total, 1);
    assert.equal(snapshot.can_next_stage, false);
    assert.equal(snapshot.can_complete_round, true);
    assert.equal(snapshot.overall_stage_elapsed_ms, 70050);
    assert.equal(snapshot.campfires_lit, 2);
    assert.equal(snapshot.outcome, 'all-campfires-lit');
    assert.equal(snapshot.results.length, 0);
    assert.ok(snapshot.contributions.some(item => item.beacon_contributions > 0));
    const eventCount = await get(fx.database, "SELECT COUNT(*) AS count FROM campfire_challenge_carry_flame_contributions WHERE event_type = 'beacon_delivery'");
    assert.equal(eventCount.count, 2);
    assert.equal(fx.scoreCalls(), 0);
    await service.completeMission(fx.round);
    const completedRound = await service.getPublicState(fx.round, fx.teams);
    assert.equal(completedRound.phase, 'mission-complete');
    assert.equal(completedRound.results.length, 0);
    await close(fx.database);
});

test('contribution event keys bound repeated identical assist contexts', async () => {
    const fx = await fixture();
    await fx.service.getPublicState(fx.round, fx.teams); await fx.service.startStage(fx.round);
    const key = '10:1:stack_assist:101:stack:101:102';
    const params = [key, 10, 1, 1, 101, 1001, 'stack_assist', 102, 1, '{}', 2000];
    const sql = `INSERT OR IGNORE INTO campfire_challenge_carry_flame_contributions
        (event_key, round_id, stage_number, campfire_id, assignment_id, youth_id, event_type, target_assignment_id, target_campfire_id, metadata_json, created_at_ms)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    await run(fx.database, sql, params); await run(fx.database, sql, params);
    const count = await get(fx.database, 'SELECT COUNT(*) AS count FROM campfire_challenge_carry_flame_contributions WHERE event_key = ?', [key]);
    assert.equal(count.count, 1);
    await close(fx.database);
});
