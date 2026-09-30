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

const root = path.join(__dirname, '..');
const source = file => fs.readFileSync(path.join(root, file), 'utf8');
const assignments = (count, campfire = 1) => Array.from({ length: count }, (_, index) => ({
    id: campfire * 100 + index + 1,
    assignment_id: campfire * 100 + index + 1,
    youth_id: campfire * 1000 + index + 1,
    slot_number: index + 1,
    name: `Keeper ${index + 1}`
}));
const teams = (count, keepers = 3) => Array.from({ length: count }, (_, index) => ({
    campfire_id: index + 1,
    name: `Campfire ${index + 1}`,
    playerCount: keepers,
    assignments: assignments(keepers, index + 1)
}));

function dbExec(db, sql) {
    return new Promise((resolve, reject) => db.exec(sql, error => error ? reject(error) : resolve()));
}
function dbGet(db, sql, params = []) {
    return new Promise((resolve, reject) => db.get(sql, params, (error, row) => error ? reject(error) : resolve(row)));
}
function dbRun(db, sql, params = []) {
    return new Promise((resolve, reject) => db.run(sql, params, error => error ? reject(error) : resolve()));
}
function dbClose(db) {
    return new Promise((resolve, reject) => db.close(error => error ? reject(error) : resolve()));
}

test('V2 publishes exactly five canonical roles with useful dependency help', () => {
    assert.deepEqual(mission.ROLES.map(role => role.name), [
        'Flame Bearer', 'Anchor', 'Pathfinder', 'Gatekeeper', 'Relay'
    ]);
    assert.ok(mission.ROLES.every(role => role.ability && role.task && role.depends_on && role.helps && role.action));
});

test('authoritative slot-based role rotation is deterministic and balanced for 3/4/5 Keepers', () => {
    for (const count of [3, 4, 5]) {
        const people = assignments(count);
        const repeated = mission.assignCanonicalRoles(people, 4);
        assert.deepEqual(mission.assignCanonicalRoles(people.slice().reverse(), 4), repeated);
        for (let stage = 1; stage <= 10; stage += 1) {
            const result = mission.assignCanonicalRoles(people, stage);
            assert.equal(Object.values(result).flat().length, 5);
            assert.equal(new Set(Object.values(result).flat()).size, 5);
        }
    }
    const five = assignments(5);
    for (const keeper of five) {
        const experienced = new Set();
        for (let stage = 1; stage <= 5; stage += 1) {
            mission.assignCanonicalRoles(five, stage)[String(keeper.id)].forEach(role => experienced.add(role));
        }
        assert.equal(experienced.size, 5);
    }
    const fourBurden = Array.from({ length: 4 }, (_, index) =>
        Object.entries(mission.assignCanonicalRoles(assignments(4), index + 1)).find(([, roles]) => roles.length === 2)[0]);
    assert.equal(new Set(fourBurden).size, 4);
});

test('ten-stage order and competition-to-cooperation architecture are exact', () => {
    assert.deepEqual(mission.STAGES.map(stage => stage.title), [
        'Reach Together', 'Open the Way', 'Pass the Flame', 'Bridge Builders', 'Campfire Summit',
        'Across the Fire', 'Shared Signals', 'Trade the Light', 'One Bridge', 'One Fire'
    ]);
    for (let stage = 1; stage <= 5; stage += 1) assert.equal(mission.getSharedStage(stage, teams(2)).mode, 'local-help');
    for (let stage = 6; stage <= 10; stage += 1) assert.equal(mission.getSharedStage(stage, teams(2)).mode, 'shared-unity');
    assert.equal(mission.badgeFoundation.requiredFullMissionStages, 10);
    assert.equal(mission.scoring.separateFromLifePoints, true);
});

test('cooperative dependency cycles are reciprocal and orphan-free for 2–5 Campfires', () => {
    for (const count of [2, 3, 4, 5]) {
        for (const stageNumber of [6, 7, 8, 9, 10]) {
            const stage = mission.getSharedStage(stageNumber, teams(count), `s${stageNumber}-v19`);
            assert.equal(stage.dependency_cycle.length, count);
            const ids = stage.teams.map(team => team.campfire_id);
            assert.deepEqual(new Set(stage.dependency_cycle.map(link => link.from_campfire_id)), new Set(ids));
            assert.deepEqual(new Set(stage.dependency_cycle.map(link => link.helps_campfire_id)), new Set(ids));
            assert.ok(stage.dependency_cycle.every(link => link.from_campfire_id !== link.helps_campfire_id));
            assert.equal(stage.cooperation.requiresRoleAssistance, true);
        }
    }
});

test('every stage has twenty bounded validated variants and deterministic geometry', () => {
    for (let stageNumber = 1; stageNumber <= 10; stageNumber += 1) {
        const catalog = mission.VARIANT_CATALOGS[String(stageNumber)];
        assert.equal(catalog.length, 20);
        assert.equal(new Set(catalog.map(item => item.id)).size, 20);
        assert.ok(catalog.every(item => item.validated && Math.abs(item.platform_shift_x) <= 24 && Math.abs(item.flame_shift_x) <= 30));
        const a = mission.getSharedStage(stageNumber, teams(3), catalog[12].id);
        const b = mission.getSharedStage(stageNumber, teams(3), catalog[12].id);
        assert.deepEqual(a, b);
        assert.equal(a.variant_id, catalog[12].id);
    }
});

test('shuffle-bag chooser prevents immediate repeats and exhausts unused variants first', () => {
    const stageNumber = 3;
    const catalog = mission.VARIANT_CATALOGS[String(stageNumber)];
    const history = catalog.slice(0, 19).map((item, index) => ({ variant_id: item.id, uses: 1, last_id: index + 1 }));
    const chosen = live.chooseEligibleVariant(stageNumber, history, catalog[18].id, 77);
    assert.equal(chosen.id, catalog[19].id);
    const allUsed = catalog.map((item, index) => ({ variant_id: item.id, uses: 1, last_id: index + 1 }));
    assert.notEqual(live.chooseEligibleVariant(stageNumber, allUsed, catalog[19].id, 78).id, catalog[19].id);
});

test('role actions are validated from authoritative Keeper roles', () => {
    const stage = mission.getSharedStage(6, teams(2), 's6-v01');
    const state = physics.createSharedInitialState(stage, teams(2));
    const pathfinder = state.keepers.find(keeper => keeper.roles.includes('pathfinder'));
    const nonPathfinder = state.keepers.find(keeper => !keeper.roles.includes('pathfinder'));
    assert.equal(physics.applyRoleAction(stage, state, nonPathfinder.assignment_id, 'reveal').accepted, false);
    const revealed = physics.applyRoleAction(stage, state, pathfinder.assignment_id, 'reveal');
    assert.equal(revealed.accepted, true);
    assert.ok(Object.keys(revealed.state.dependency_help).length > 0);
});

test('Keeper bodies are square, spawn without overlap, and remain stable for 3/4/5 cases', () => {
    assert.equal(physics.PLAYER_WIDTH, physics.PLAYER_HEIGHT);
    assert.equal(physics.PLAYER_WIDTH, 96);
    assert.equal(mission.KEEPER_BODY_SIZE, physics.PLAYER_WIDTH);
    for (const count of [3, 4, 5]) {
        const stage = mission.getStage(1, count);
        let state = physics.createInitialState(stage, assignments(count));
        assert.equal(state.keepers.some((left, index) => state.keepers.some((right, other) => other > index && physics.overlaps(left, right))), false);
        state.keepers.forEach((keeper, index) => { keeper.x = 100 + index * keeper.width; keeper.y = stage.floorY - keeper.height; keeper.grounded = true; });
        state.inputs[String(state.keepers[0].assignment_id)].right = true;
        for (let step = 0; step < 20; step += 1) state = physics.simulateStep(stage, state, 50, 1000 + step * 50).state;
        assert.equal(state.keepers.some((left, index) => state.keepers.some((right, other) => other > index && physics.overlaps(left, right))), false);
    }

    for (let stageNumber = 1; stageNumber <= 10; stageNumber += 1) {
        const stage = mission.getSharedStage(stageNumber, teams(5, 5), `s${stageNumber}-v20`);
        const state = physics.createSharedInitialState(stage, teams(5, 5));
        assert.equal(state.keepers.some((left, index) => state.keepers.some((right, other) => other > index && physics.overlaps(left, right))), false);
        assert.ok(state.keepers.every(keeper => keeper.x >= 0 && keeper.x + keeper.width <= stage.world.width));
    }
});

test('wall-blocked Keeper chains cannot be penetrated', () => {
    const stage =
        JSON.parse(
            JSON.stringify(
                mission.getStage(
                    1,
                    3
                )
            )
        );

    const wallX =
        100 +
        (
            physics.PLAYER_WIDTH *
            3
        );

    stage.walls.push({
        id: 'test-wall',
        x: wallX,
        y: 700,
        width: 20,
        height: 120
    });

    let state =
        physics.createInitialState(
            stage,
            assignments(3)
        );

    state.keepers.forEach(
        (keeper, index) => {
            keeper.x =
                100 +
                (
                    index *
                    keeper.width
                );

            keeper.y =
                stage.floorY -
                keeper.height;

            keeper.grounded = true;
        }
    );

    state.inputs[
        String(
            state.keepers[0]
                .assignment_id
        )
    ].right = true;

    for (
        let step = 0;
        step < 30;
        step += 1
    ) {
        state =
            physics.simulateStep(
                stage,
                state,
                50,
                1000 +
                    step *
                    50
            ).state;
    }

    assert.deepEqual(
        state.keepers.map(
            keeper =>
                keeper.x
        ),
        [
            100,
            100 +
                physics.PLAYER_WIDTH,
            100 +
                (
                    physics.PLAYER_WIDTH *
                    2
                )
        ]
    );

    assert.ok(
        state.keepers.every(
            keeper =>
                !physics.overlaps(
                    keeper,
                    stage.walls[0]
                )
        )
    );
});

test('vertical Keeper stacking remains grounded support', () => {
    const stage = mission.getStage(1, 3);
    let state = physics.createInitialState(stage, assignments(3));
    const [upper, lower] = state.keepers;
    state.keepers[2].x = 600;
    lower.x = 250; lower.y = stage.floorY - lower.height; lower.grounded = true;
    upper.x = 250; upper.y = lower.y - upper.height; upper.vy = 100; upper.grounded = false;
    state = physics.simulateStep(stage, state, 50, 1000).state;
    assert.equal(state.keepers[0].support_assignment_id, lower.assignment_id);
    assert.equal(state.keepers[0].grounded, true);
});

test('960 impulse preserves proportional jump reach while Stage 1 requires the full Keeper ladder', () => {
    assert.equal(physics.PLAYER_WIDTH, 96);
    assert.equal(physics.PLAYER_HEIGHT, 96);
    assert.equal(physics.JUMP_IMPULSE, 960);
    assert.equal(physics.GRAVITY, 1800);

    const apex =
        (physics.JUMP_IMPULSE * physics.JUMP_IMPULSE) /
        (2 * physics.GRAVITY);

    const bodyHeightRatio =
        apex /
        physics.PLAYER_HEIGHT;

    assert.ok(
        bodyHeightRatio >= 2.60 &&
        bodyHeightRatio <= 2.72,
        `jump apex/body ratio ${bodyHeightRatio} must remain proportional`
    );

    for (const count of [3, 4, 5]) {
        const stage =
            mission.getStage(
                1,
                count
            );

        const ledge =
            stage.platforms.find(
                platform =>
                    platform.id ===
                    'flame-ledge'
            );

        assert.ok(
            ledge,
            `Stage 1 ${count}-Keeper flame ledge missing`
        );

        /*
         * With one fewer Keeper than required in the ladder,
         * the jumper's bottom must remain below the ledge.
         */
        const insufficientStackBottom =
            stage.floorY -
            (
                (count - 2) *
                physics.PLAYER_HEIGHT
            ) -
            apex;

        /*
         * With the full Keeper count participating in the ladder,
         * the top jumper must be able to reach the ledge.
         */
        const fullStackBottom =
            stage.floorY -
            (
                (count - 1) *
                physics.PLAYER_HEIGHT
            ) -
            apex;

        assert.ok(
            insufficientStackBottom >
                ledge.y,
            `${count}-Keeper Stage 1 can be bypassed with only ${count - 1} Keepers`
        );

        assert.ok(
            fullStackBottom <=
                ledge.y,
            `${count}-Keeper full ladder cannot reach its Flame ledge`
        );

        assert.equal(
            stage.cooperation.requiredStackHeight,
            count
        );
    }
});

test('render reconciliation prevents persistent visual penetration while preserving authoritative stacking', () => {
    const context = {
        window: {}
    };

    vm.runInNewContext(
        source(
            'public/js/campfire-carry-flame.js'
        ),
        context
    );

    const reconcile =
        context.window
            .CampfireCarryFlame
            .reconcileRenderedKeeperPositions;

    const size =
        physics.PLAYER_WIDTH;

    const floorY = 820;

    const lowerY =
        floorY -
        size;

    const upperY =
        lowerY -
        size;

    const sideBySide = [
        {
            assignment_id: 1,
            x: 100,
            y: lowerY,
            width: size,
            height: size
        },
        {
            assignment_id: 2,
            x: 100 + size,
            y: lowerY,
            width: size,
            height: size
        }
    ];

    const sidePositions =
        new Map([
            [
                '1',
                {
                    x: 112,
                    y: lowerY
                }
            ],
            [
                '2',
                {
                    x: 160,
                    y: lowerY
                }
            ]
        ]);

    reconcile(
        sideBySide,
        sidePositions
    );

    assert.ok(
        sidePositions.get('2').x >=
            sidePositions.get('1').x +
            size
    );

    const stacked = [
        {
            assignment_id: 1,
            x: 200,
            y: upperY,
            width: size,
            height: size
        },
        {
            assignment_id: 2,
            x: 200,
            y: lowerY,
            width: size,
            height: size
        }
    ];

    const stackPositions =
        new Map([
            [
                '1',
                {
                    x: 200,
                    y:
                        upperY +
                        24
                }
            ],
            [
                '2',
                {
                    x: 200,
                    y:
                        lowerY -
                        18
                }
            ]
        ]);

    reconcile(
        stacked,
        stackPositions
    );

    assert.ok(
        stackPositions.get('1').y +
            size <=
        stackPositions.get('2').y
    );
});

test('hazards restore Keeper and carried Flame to immutable stage origins only', () => {
    const stage = mission.getSharedStage(3, teams(2), 's3-v01');
    let state = physics.createSharedInitialState(stage, teams(2));
    const keeper = state.keepers[0];
    const otherBefore = { x: state.keepers[1].x, y: state.keepers[1].y };
    const flame = state.flames.find(item => Number(item.campfire_id) === Number(keeper.campfire_id));
    flame.bearer_assignment_id = keeper.assignment_id;
    keeper.safe_x = 500; keeper.safe_y = 500;
    keeper.x = stage.hazards[0].x; keeper.y = stage.hazards[0].y;
    state = physics.simulateSharedStep(stage, state, 50, 1000).state;
    assert.deepEqual([state.keepers[0].x, state.keepers[0].y], [keeper.spawn_x, keeper.spawn_y]);
    assert.deepEqual([state.flames[0].x, state.flames[0].y], [flame.origin_x, flame.origin_y]);
    assert.equal(state.retry_count, 1);
    assert.deepEqual({ x: state.keepers[1].x, y: state.keepers[1].y }, otherBefore);
});

test('mobile controls are scoped, pointer-owned, and cleanup all movement edges', () => {
    const client = source('public/js/campfire-carry-flame.js');
    const css = source('public/css/campfire-carry-flame.css');
    assert.match(css, /\.carry-flame-gamepad[^}]*-webkit-user-select:\s*none/);
    assert.match(css, /\.carry-flame-gamepad[^}]*-webkit-touch-callout:\s*none/);
    assert.match(css, /\.carry-flame-gamepad[^}]*touch-action:\s*none/);
    assert.match(client, /setPointerCapture\?\.\(event\.pointerId\)/);
    assert.match(client, /\['contextmenu', 'selectstart', 'dragstart'\]/);
    assert.match(client, /pointercancel/);
    assert.match(client, /lostpointercapture/);
    assert.match(client, /visibilitychange/);
    assert.match(client, /pagehide/);
    assert.doesNotMatch(css, /(?:^|\n)\s*(?:html|body|\*)\s*\{[^}]*user-select:\s*none/s);
});

test('Keeper rendering is equal-size rounded-square with a non-geometric YOU marker', () => {
    const client = source('public/js/campfire-carry-flame.js');
    assert.match(client, /const bodyWidth = keeper\.width \* scale/);
    assert.match(client, /const bodyHeight = keeper\.height \* scale/);
    assert.match(client, /roundRect\(x, y, bodyWidth, bodyHeight/);
    assert.match(client, /fillText\('YOU'/);
    assert.doesNotMatch(client, /LOCAL_AVATAR_CSS_PX|REMOTE_AVATAR_CSS_PX/);
    assert.doesNotMatch(client, /ctx\.arc\(centerX, centerY, radius/);
});

test('briefing, role help, role action and quick cooperation UI are permanent accessible controls', () => {
    const client = source('public/js/campfire-carry-flame.js');
    assert.match(client, /campfireCarryFlameRoleHelpButton/);
    assert.match(client, /setAttribute\('role', 'dialog'\)/);
    assert.match(client, /aria-expanded/);
    assert.match(client, /Mission:/);
    assert.match(client, /Success:/);
    assert.match(client, /Your role/);
    assert.match(client, /Need Anchor!/);
    assert.match(client, /Ready here!/);
    assert.match(source('lib/campfire-challenge-realtime.js'), /CARRY_FLAME_SIGNAL_RATE_LIMIT/);
});

test('Chat unread state excludes own/history/visible messages and exposes an accessible count', () => {
    const client = source('public/js/campfire-challenge.js');
    assert.match(client, /chatKnownMessageIds/);
    assert.match(client, /chatUnreadMessageIds/);
    assert.match(client, /challengeId !== state\.chatChallengeId/);
    assert.match(client, /clearChatUnread\(\)/);
    assert.match(client, /Chat, \$\{count\} unread message/);
    assert.match(source('public/js/v10-expansion.js'), /markChatRead/);

    const context = {
        window: {
            addEventListener() {}
        },
        document: {
            addEventListener() {}
        }
    };
    vm.runInNewContext(client, context);
    const evaluate = context.window.CampfireChallengeUI.evaluateChatUnread;
    let result = evaluate(new Set(['1']), new Set(), [
        { id: 1, mine: false, is_deleted: false }
    ], false);
    assert.equal(result.count, 0, 'bootstrap history stays read');
    result = evaluate(result.known, result.unread, [
        { id: 1, mine: false, is_deleted: false },
        { id: 2, mine: false, is_deleted: false }
    ], false);
    assert.equal(result.count, 1);
    result = evaluate(result.known, result.unread, [
        { id: 2, mine: false, is_deleted: false },
        { id: 3, mine: false, is_deleted: false },
        { id: 4, mine: true, is_deleted: false }
    ], false);
    assert.equal(result.count, 2, 'duplicate and own delivery do not increment');
    result = evaluate(result.known, result.unread, [
        { id: 2, mine: false, is_deleted: true }
    ], false);
    assert.equal(result.count, 1, 'deleted unread message is removed');
    result = evaluate(result.known, result.unread, [
        { id: 5, mine: false, is_deleted: false }
    ], true);
    assert.equal(result.count, 0, 'visible Chat marks incoming messages read');

    assert.match(source('lib/campfire-challenge-realtime.js'), /challenge:lobby-message-changed/);
    assert.match(source('public/js/campfire-challenge-live.js'), /campfire-challenge:lobby-message-changed/);
    assert.match(client, /#campfireChallengeImmersiveChat/);
});

test('Challenge CTA copy follows setup, active, paused, resolved, completed, and cancelled state', () => {
    const client = source('public/js/v10-expansion.js');
    const implementation = client.match(
        /campfireChallengeCtaCopy:\s*function\(\s*challenge,\s*round,\s*mission\s*\)\s*\{([^]*?)\n\s*\},\n\n\s*updateCampfireChallengeSummary/
    );
    assert.ok(implementation, 'CTA state mapper must remain directly testable');
    const copy = Function('challenge', 'round', 'mission', implementation[1]);
    assert.equal(copy({ status: 'lobby_open' }, null, null), 'Open Challenge');
    assert.equal(copy({ status: 'lobby_open' }, { status: 'setup' }, { phase: 'prepared' }), 'Open Challenge');
    assert.equal(copy({ status: 'lobby_open' }, { status: 'active' }, { phase: 'active' }), 'Resume Challenge');
    assert.equal(copy({ status: 'lobby_open' }, { status: 'paused' }, { phase: 'active' }), 'Resume Challenge');
    assert.equal(copy({ status: 'lobby_open' }, { status: 'active' }, { phase: 'resolved' }), 'Return to Challenge');
    assert.equal(copy({ status: 'completed' }, { status: 'completed' }, { phase: 'mission-complete' }), 'View Results');
    assert.equal(copy({ status: 'cancelled' }, null, null), null);
});

test('role wording, heading contrast, and compact mobile layout match the playtest repair', () => {
    const client = source('public/js/campfire-carry-flame.js');
    const css = source('public/css/campfire-carry-flame.css');
    assert.match(client, /ROLE PENDING · Claim a controller to receive your role/);
    assert.doesNotMatch(client, /: 'KEEPER'/);
    assert.match(css, /\.carry-flame-tutorial h3[^}]*#FDE68A/);
    assert.match(css, /\.carry-flame-role-help h3[^}]*#FDE68A/);
    assert.match(css, /\.carry-flame-role-help-button[^}]*grid-column:\s*2/);
    assert.match(css, /height:\s*clamp\(11rem, 28dvh, 15\.5rem\)/);
    assert.match(css, /env\(safe-area-inset-bottom\)/);
    assert.match(css, /#campfireChallengeControllerConsole[^}]*\.campfire-live-console-body[^}]*gap:\s*4px/s);
});

test('lifecycle and realtime invariants remain explicit for ten stages', () => {
    const service = source('lib/campfire-missions/carry-the-flame-live.js');
    const realtime = source('lib/campfire-challenge-realtime.js');
    assert.match(service, /Number\(state\.stage_number\) >= 10/);
    assert.match(service, /stage_number = 10/);
    assert.match(service, /completedStages[^]*!== 10/);
    assert.match(service, /stage_total: 10/);
    assert.match(realtime, /const CARRY_SNAPSHOT_INTERVAL_MS = 100/);
    assert.equal(mission.SIMULATION_HZ, 20);
    assert.match(service, /Do NOT write every joystick or Jump edge to SQLite/);
    assert.match(service, /delete sharedPublicState\.identities/);
});

test('accepted 1–5 schema migrates transactionally to 1–10 without losing rows and remains idempotent', async () => {
    const db = new sqlite3.Database(':memory:');
    await dbExec(db, `PRAGMA foreign_keys = ON;
        CREATE TABLE campfire_challenge_rounds (id INTEGER PRIMARY KEY);
        CREATE TABLE small_groups (id INTEGER PRIMARY KEY, name TEXT);
        CREATE TABLE youth (id INTEGER PRIMARY KEY);
        CREATE TABLE campfire_challenge_controller_assignments (id INTEGER PRIMARY KEY, youth_id INTEGER, campfire_id INTEGER, round_id INTEGER);
        INSERT INTO campfire_challenge_rounds VALUES (1);
        INSERT INTO small_groups VALUES (1, 'A');
        INSERT INTO youth VALUES (1);
        INSERT INTO campfire_challenge_controller_assignments VALUES (1, 1, 1, 1);
        CREATE TABLE campfire_challenge_carry_flame_rounds (
            round_id INTEGER PRIMARY KEY, stage_number INTEGER NOT NULL CHECK(stage_number BETWEEN 1 AND 5),
            phase TEXT NOT NULL, stage_started_at_ms INTEGER, paused_at_ms INTEGER,
            accumulated_pause_ms INTEGER NOT NULL DEFAULT 0, stage_resolved_at_ms INTEGER,
            created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL,
            FOREIGN KEY(round_id) REFERENCES campfire_challenge_rounds(id) ON DELETE CASCADE
        );
        CREATE TABLE campfire_challenge_carry_flame_teams (
            round_id INTEGER NOT NULL, stage_number INTEGER NOT NULL CHECK(stage_number BETWEEN 1 AND 5), campfire_id INTEGER NOT NULL,
            state_json TEXT NOT NULL, retry_count INTEGER NOT NULL DEFAULT 0, completed_at_ms INTEGER, elapsed_ms INTEGER,
            stage_score INTEGER NOT NULL DEFAULT 0, updated_at_ms INTEGER NOT NULL, PRIMARY KEY(round_id, stage_number, campfire_id),
            FOREIGN KEY(round_id) REFERENCES campfire_challenge_rounds(id), FOREIGN KEY(campfire_id) REFERENCES small_groups(id)
        );
        CREATE TABLE campfire_challenge_carry_flame_stage_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT, record_key TEXT NOT NULL UNIQUE, round_id INTEGER NOT NULL,
            stage_number INTEGER NOT NULL CHECK(stage_number BETWEEN 1 AND 5), scope TEXT NOT NULL, campfire_id INTEGER,
            elapsed_ms INTEGER NOT NULL, participant_count INTEGER NOT NULL, participating_campfires_json TEXT NOT NULL,
            completed_at_ms INTEGER NOT NULL, FOREIGN KEY(round_id) REFERENCES campfire_challenge_rounds(id),
            FOREIGN KEY(campfire_id) REFERENCES small_groups(id)
        );
        INSERT INTO campfire_challenge_carry_flame_rounds VALUES (1, 5, 'resolved', 1, NULL, 0, 2, 1, 2);
        INSERT INTO campfire_challenge_carry_flame_teams VALUES (1, 5, 1, '{}', 2, 2, 1000, 9000, 2);
        INSERT INTO campfire_challenge_carry_flame_stage_records
            (record_key, round_id, stage_number, scope, campfire_id, elapsed_ms, participant_count, participating_campfires_json, completed_at_ms)
            VALUES ('legacy', 1, 5, 'shared', NULL, 1000, 3, '[1]', 2);`);
    await live.ensureCarryTheFlameSchema(db);
    await live.ensureCarryTheFlameSchema(db);
    for (const table of ['campfire_challenge_carry_flame_rounds', 'campfire_challenge_carry_flame_teams', 'campfire_challenge_carry_flame_stage_records']) {
        const row = await dbGet(db, `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?`, [table]);
        assert.match(row.sql, /BETWEEN 1 AND 10/);
    }
    assert.equal((await dbGet(db, 'SELECT COUNT(*) AS count FROM campfire_challenge_carry_flame_teams')).count, 1);
    assert.equal((await dbGet(db, 'SELECT COUNT(*) AS count FROM campfire_challenge_carry_flame_stage_records')).count, 1);
    await dbRun(db, `INSERT INTO campfire_challenge_carry_flame_stage_variants VALUES (1, 10, 's10-v01', 10001, 3)`);
    assert.equal((await dbGet(db, 'SELECT COUNT(*) AS count FROM campfire_challenge_carry_flame_stage_variants')).count, 1);
    assert.equal((await dbGet(db, 'SELECT COUNT(*) AS count FROM pragma_foreign_key_check')).count, 0);
    await dbClose(db);
});
