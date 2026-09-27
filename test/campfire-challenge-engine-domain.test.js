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

const sqlite3 =
    require('sqlite3');

const {
    MIN_CONTROLLERS_PER_TEAM,
    MAX_CONTROLLERS_PER_TEAM,
    CampfireChallengeEngineError,
    createCampfireChallengeEngineService
} =
    require('../lib/campfire-challenge-engine');

const ROOT =
    path.resolve(
        __dirname,
        '..'
    );

const PHASE1 =
    fs.readFileSync(
        path.join(
            ROOT,
            'migrations',
            '20260925_campfire_challenge_v1.sql'
        ),
        'utf8'
    );

const PHASE2 =
    fs.readFileSync(
        path.join(
            ROOT,
            'migrations',
            '20260925_campfire_challenge_phase2_lobby.sql'
        ),
        'utf8'
    );

const PHASE3 =
    fs.readFileSync(
        path.join(
            ROOT,
            'migrations',
            '20260925_campfire_challenge_phase3_engine.sql'
        ),
        'utf8'
    );

function exec(
    db,
    sql
) {
    return new Promise(
        (resolve, reject) => {
            db.exec(
                sql,
                error =>
                    error
                        ? reject(error)
                        : resolve()
            );
        }
    );
}

function run(
    db,
    sql,
    params = []
) {
    return new Promise(
        (resolve, reject) => {
            db.run(
                sql,
                params,
                function callback(error) {
                    if (error) {
                        reject(error);
                        return;
                    }

                    resolve({
                        lastID:
                            this.lastID,
                        changes:
                            this.changes
                    });
                }
            );
        }
    );
}

function get(
    db,
    sql,
    params = []
) {
    return new Promise(
        (resolve, reject) => {
            db.get(
                sql,
                params,
                (error, row) => {
                    if (error) {
                        reject(error);
                        return;
                    }

                    resolve(
                        row || null
                    );
                }
            );
        }
    );
}

function all(
    db,
    sql,
    params = []
) {
    return new Promise(
        (resolve, reject) => {
            db.all(
                sql,
                params,
                (error, rows) => {
                    if (error) {
                        reject(error);
                        return;
                    }

                    resolve(
                        rows || []
                    );
                }
            );
        }
    );
}

function close(
    db
) {
    return new Promise(
        resolve =>
            db.close(
                () => resolve()
            )
    );
}

async function setupDatabase({
    applyPhase3 = true
} = {}) {
    const db =
        new sqlite3.Database(
            ':memory:'
        );

    await exec(
        db,
        `
        CREATE TABLE users (
            id INTEGER PRIMARY KEY,
            username TEXT,
            youth_id INTEGER
        );

        CREATE TABLE youth (
            id INTEGER PRIMARY KEY,
            name TEXT,
            profile_picture TEXT
        );

        CREATE TABLE small_groups (
            id INTEGER PRIMARY KEY,
            name TEXT,
            group_type TEXT,
            leader_id INTEGER
        );

        CREATE TABLE point_transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            youth_id INTEGER,
            amount INTEGER
        );

        CREATE TABLE game_score_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            youth_id INTEGER,
            score REAL
        );
        `
    );

    await exec(
        db,
        PHASE1
    );

    await exec(
        db,
        PHASE2
    );

    await run(
        db,
        `INSERT INTO
            point_transactions (
                youth_id,
                amount
            )
         VALUES (?, ?)`,
        [1, 777]
    );

    await run(
        db,
        `INSERT INTO
            game_score_logs (
                youth_id,
                score
            )
         VALUES (?, ?)`,
        [1, 888]
    );

    for (
        let id = 1;
        id <= 12;
        id += 1
    ) {
        await run(
            db,
            `INSERT INTO youth (
                id,
                name
             )
             VALUES (?, ?)`,
            [
                id,
                `Member ${id}`
            ]
        );

        await run(
            db,
            `INSERT INTO users (
                id,
                username,
                youth_id
             )
             VALUES (?, ?, ?)`,
            [
                id,
                `member${id}@example.test`,
                id
            ]
        );
    }

    await run(
        db,
        `INSERT INTO small_groups (
            id,
            name,
            group_type,
            leader_id,
            games_enabled
         )
         VALUES (
            10,
            'Alpha Campfire',
            'campfire',
            1,
            1
         )`
    );

    await run(
        db,
        `INSERT INTO small_groups (
            id,
            name,
            group_type,
            leader_id,
            games_enabled
         )
         VALUES (
            20,
            'Beta Campfire',
            'campfire',
            7,
            1
         )`
    );

    await run(
        db,
        `INSERT INTO
            campfire_challenges (
                id,
                title,
                status,
                created_by_user_id,
                created_by_youth_id,
                host_user_id,
                host_youth_id,
                created_at,
                updated_at
            )
         VALUES (
            1,
            'Phase 3 Test',
            'lobby_open',
            1,
            1,
            1,
            1,
            '2026-09-25 11:00:00',
            '2026-09-25 11:00:00'
         )`
    );

    for (
        const campfireId
        of [10, 20]
    ) {
        await run(
            db,
            `INSERT INTO
                campfire_challenge_teams (
                    challenge_id,
                    campfire_id,
                    created_at
                )
             VALUES (?, ?, ?)`,
            [
                1,
                campfireId,
                '2026-09-25 11:00:00'
            ]
        );
    }

    for (
        let youthId = 1;
        youthId <= 12;
        youthId += 1
    ) {
        const campfireId =
            youthId <= 6
                ? 10
                : 20;

        await run(
            db,
            `INSERT INTO
                campfire_challenge_participants (
                    challenge_id,
                    youth_id,
                    user_id,
                    campfire_id,
                    joined_at,
                    last_seen_at_ms,
                    ready
                )
             VALUES (?, ?, ?, ?, ?, ?, 1)`,
            [
                1,
                youthId,
                youthId,
                campfireId,
                '2026-09-25 11:00:00',
                100000,
            ]
        );
    }

    if (applyPhase3) {
        await exec(
            db,
            PHASE3
        );
    }

    return db;
}

function makeClock() {
    let milliseconds =
        1_000_000;

    return {
        now:
            () =>
                `2026-09-25 11:${String(
                    Math.floor(
                        milliseconds /
                        60000
                    ) %
                    60
                ).padStart(
                    2,
                    '0'
                )}:00`,
        nowMs:
            () =>
                milliseconds,
        advance:
            delta => {
                milliseconds +=
                    delta;
            }
    };
}

function serviceFor(
    db,
    clock
) {
    return createCampfireChallengeEngineService({
        database:
            db,
        now:
            clock.now,
        nowMs:
            clock.nowMs
    });
}

async function prepareRound(
    service
) {
    const snapshot =
        await service.createRound(
            1,
            {
                game_key:
                    'phase3.test',
                duration_ms:
                    120000
            },
            {
                userId:
                    1,
                youthId:
                    1
            }
        );

    return snapshot.round.id;
}

async function assignMinimumControllers(
    service,
    roundId
) {
    const assignments = [];

    for (
        const [
            campfireId,
            youthIds
        ]
        of [
            [10, [1, 2, 3]],
            [20, [7, 8, 9]]
        ]
    ) {
        for (
            const youthId
            of youthIds
        ) {
            const result =
                await service.assignController(
                    roundId,
                    {
                        campfire_id:
                            campfireId,
                        youth_id:
                            youthId
                    },
                    {
                        userId:
                            1,
                        youthId:
                            1
                    }
                );

            assignments.push(
                {
                    campfireId,
                    youthId,
                    assignmentId:
                        result.assignment_id
                }
            );
        }
    }

    return assignments;
}

test(
    'Phase 3 migration adds isolated Challenge engine tables without altering existing game or Life Point ledgers',
    async t => {
        const db =
            await setupDatabase({
                applyPhase3:
                    false
            });

        t.after(
            () => close(db)
        );

        const beforePoints =
            await get(
                db,
                `SELECT
                    COUNT(*) AS count,
                    SUM(amount) AS total
                 FROM point_transactions`
            );

        const beforeScores =
            await get(
                db,
                `SELECT
                    COUNT(*) AS count,
                    SUM(score) AS total
                 FROM game_score_logs`
            );

        await exec(
            db,
            PHASE3
        );

        const tables =
            await all(
                db,
                `SELECT name
                 FROM sqlite_master
                 WHERE type = 'table'
                   AND name IN (
                        'campfire_challenge_rounds',
                        'campfire_challenge_controller_assignments',
                        'campfire_challenge_team_scores',
                        'campfire_challenge_score_events'
                   )
                 ORDER BY name`
            );

        assert.equal(
            tables.length,
            4
        );

        const afterPoints =
            await get(
                db,
                `SELECT
                    COUNT(*) AS count,
                    SUM(amount) AS total
                 FROM point_transactions`
            );

        const afterScores =
            await get(
                db,
                `SELECT
                    COUNT(*) AS count,
                    SUM(score) AS total
                 FROM game_score_logs`
            );

        assert.deepEqual(
            afterPoints,
            beforePoints
        );

        assert.deepEqual(
            afterScores,
            beforeScores
        );
    }
);

test(
    'round creation is server-state only and pre-creates one authoritative score row per participating Campfire',
    async t => {
        const db =
            await setupDatabase();

        t.after(
            () => close(db)
        );

        const clock =
            makeClock();

        const service =
            serviceFor(
                db,
                clock
            );

        const snapshot =
            await service.createRound(
                1,
                {
                    game_key:
                        'mission.sample',
                    duration_ms:
                        90000
                },
                {
                    userId:
                        1,
                    youthId:
                        1
                }
            );

        assert.equal(
            snapshot.round.round_number,
            1
        );

        assert.equal(
            snapshot.round.status,
            'setup'
        );

        assert.equal(
            snapshot.teams.length,
            2
        );

        assert.deepEqual(
            snapshot.teams.map(
                team =>
                    team.score
            ),
            [0, 0]
        );

        assert.deepEqual(
            snapshot.teams.map(
                team =>
                    team.score_version
            ),
            [0, 0]
        );

        const points =
            await get(
                db,
                `SELECT
                    COUNT(*) AS count,
                    SUM(amount) AS total
                 FROM point_transactions`
            );

        assert.equal(
            points.count,
            1
        );

        assert.equal(
            points.total,
            777
        );
    }
);

test(
    'controller assignment uses active Challenge participants, never creates Campfire membership, and caps each team at five',
    async t => {
        const db =
            await setupDatabase();

        t.after(
            () => close(db)
        );

        const clock =
            makeClock();

        const service =
            serviceFor(
                db,
                clock
            );

        const roundId =
            await prepareRound(
                service
            );

        for (
            const youthId
            of [1, 2, 3, 4, 5]
        ) {
            await service.assignController(
                roundId,
                {
                    campfire_id:
                        10,
                    youth_id:
                        youthId
                },
                {
                    userId:
                        1,
                    youthId:
                        1
                }
            );
        }

        await assert.rejects(
            () =>
                service.assignController(
                    roundId,
                    {
                        campfire_id:
                            10,
                        youth_id:
                            6
                    },
                    {
                        userId:
                            1,
                        youthId:
                            1
                    }
                ),
            error =>
                error instanceof
                    CampfireChallengeEngineError &&
                error.code ===
                    'MAX_CONTROLLERS_REACHED'
        );

        await assert.rejects(
            () =>
                service.assignController(
                    roundId,
                    {
                        campfire_id:
                            20,
                        youth_id:
                            1
                    },
                    {
                        userId:
                            1,
                        youthId:
                            1
                    }
                ),
            error =>
                error instanceof
                    CampfireChallengeEngineError &&
                (
                    error.code ===
                        'CONTROLLER_NOT_ACTIVE_PARTICIPANT' ||
                    error.code ===
                        'CONTROLLER_ALREADY_ASSIGNED'
                )
        );

        const assignmentCount =
            await get(
                db,
                `SELECT
                    COUNT(*) AS count
                 FROM
                    campfire_challenge_controller_assignments
                 WHERE
                    round_id = ?
                    AND
                    released_at IS NULL`,
                [roundId]
            );

        assert.equal(
            assignmentCount.count,
            MAX_CONTROLLERS_PER_TEAM
        );

        assert.equal(
            MIN_CONTROLLERS_PER_TEAM,
            3
        );

        assert.equal(
            MAX_CONTROLLERS_PER_TEAM,
            5
        );
    }
);

test(
    'round start requires three controllers per participating Campfire',
    async t => {
        const db =
            await setupDatabase();

        t.after(
            () => close(db)
        );

        const clock =
            makeClock();

        const service =
            serviceFor(
                db,
                clock
            );

        const roundId =
            await prepareRound(
                service
            );

        await service.assignController(
            roundId,
            {
                campfire_id:
                    10,
                youth_id:
                    1
            },
            {
                userId:
                    1,
                youthId:
                    1
            }
        );

        await assert.rejects(
            () =>
                service.startRound(
                    roundId,
                    {
                        userId:
                            1,
                        youthId:
                            1
                    }
                ),
            error =>
                error instanceof
                    CampfireChallengeEngineError &&
                error.code ===
                    'INVALID_CONTROLLER_COUNT'
        );

        await service.assignController(
            roundId,
            {
                campfire_id:
                    10,
                youth_id:
                    2
            },
            {
                userId:
                    1,
                youthId:
                    1
            }
        );

        await service.assignController(
            roundId,
            {
                campfire_id:
                    10,
                youth_id:
                    3
            },
            {
                userId:
                    1,
                youthId:
                    1
            }
        );

        for (
            const youthId
            of [7, 8, 9]
        ) {
            await service.assignController(
                roundId,
                {
                    campfire_id:
                        20,
                    youth_id:
                        youthId
                },
                {
                    userId:
                        1,
                    youthId:
                        1
                }
            );
        }

        const started =
            await service.startRound(
                roundId,
                {
                    userId:
                        1,
                    youthId:
                        1
                }
            );

        assert.equal(
            started.round.status,
            'active'
        );

        assert.equal(
            started.round.started_at_ms,
            clock.nowMs()
        );
    }
);

test(
    'controller score events are authoritative, identity-bound, idempotent, and separate from Life Points',
    async t => {
        const db =
            await setupDatabase();

        t.after(
            () => close(db)
        );

        const clock =
            makeClock();

        const service =
            serviceFor(
                db,
                clock
            );

        const roundId =
            await prepareRound(
                service
            );

        const assignments =
            await assignMinimumControllers(
                service,
                roundId
            );

        await service.startRound(
            roundId,
            {
                userId:
                    1,
                youthId:
                    1
            }
        );

        const controller =
            assignments.find(
                item =>
                    item.youthId ===
                    1
            );

        const first =
            await service.applyControllerScore(
                roundId,
                {
                    assignment_id:
                        controller.assignmentId,
                    event_key:
                        'device-a:event-1',
                    delta:
                        25
                },
                {
                    userId:
                        1,
                    youthId:
                        1
                }
            );

        assert.equal(
            first.duplicate,
            false
        );

        assert.equal(
            first.resulting_score,
            25
        );

        const duplicate =
            await service.applyControllerScore(
                roundId,
                {
                    assignment_id:
                        controller.assignmentId,
                    event_key:
                        'device-a:event-1',
                    delta:
                        25
                },
                {
                    userId:
                        1,
                    youthId:
                        1
                }
            );

        assert.equal(
            duplicate.duplicate,
            true
        );

        assert.equal(
            duplicate.resulting_score,
            25
        );

        await assert.rejects(
            () =>
                service.applyControllerScore(
                    roundId,
                    {
                        assignment_id:
                            controller.assignmentId,
                        event_key:
                            'device-b:event-1',
                        delta:
                            10
                    },
                    {
                        userId:
                            2,
                        youthId:
                            2
                    }
                ),
            error =>
                error instanceof
                    CampfireChallengeEngineError &&
                error.code ===
                    'CONTROLLER_IDENTITY_MISMATCH'
        );

        const score =
            await get(
                db,
                `SELECT
                    score,
                    version
                 FROM
                    campfire_challenge_team_scores
                 WHERE
                    round_id = ?
                    AND
                    campfire_id = 10`,
                [roundId]
            );

        assert.equal(
            score.score,
            25
        );

        assert.equal(
            score.version,
            1
        );

        const events =
            await get(
                db,
                `SELECT
                    COUNT(*) AS count
                 FROM
                    campfire_challenge_score_events
                 WHERE round_id = ?`,
                [roundId]
            );

        assert.equal(
            events.count,
            1
        );

        const points =
            await get(
                db,
                `SELECT
                    COUNT(*) AS count,
                    SUM(amount) AS total
                 FROM
                    point_transactions`
            );

        const ordinaryGameScores =
            await get(
                db,
                `SELECT
                    COUNT(*) AS count,
                    SUM(score) AS total
                 FROM
                    game_score_logs`
            );

        assert.deepEqual(
            points,
            {
                count:
                    1,
                total:
                    777
            }
        );

        assert.deepEqual(
            ordinaryGameScores,
            {
                count:
                    1,
                total:
                    888
            }
        );
    }
);

test(
    'pause resume and completion preserve authoritative elapsed time and block scoring outside active play',
    async t => {
        const db =
            await setupDatabase();

        t.after(
            () => close(db)
        );

        const clock =
            makeClock();

        const service =
            serviceFor(
                db,
                clock
            );

        const roundId =
            await prepareRound(
                service
            );

        const assignments =
            await assignMinimumControllers(
                service,
                roundId
            );

        await service.startRound(
            roundId,
            {
                userId:
                    1,
                youthId:
                    1
            }
        );

        clock.advance(
            10000
        );

        const paused =
            await service.pauseRound(
                roundId,
                {
                    userId:
                        1,
                    youthId:
                        1
                }
            );

        assert.equal(
            paused.round.status,
            'paused'
        );

        assert.equal(
            paused.round.elapsed_ms,
            10000
        );

        const controller =
            assignments[0];

        await assert.rejects(
            () =>
                service.applyControllerScore(
                    roundId,
                    {
                        assignment_id:
                            controller.assignmentId,
                        event_key:
                            'paused-event',
                        delta:
                            5
                    },
                    {
                        userId:
                            controller.youthId,
                        youthId:
                            controller.youthId
                    }
                ),
            error =>
                error instanceof
                    CampfireChallengeEngineError &&
                error.code ===
                    'ROUND_NOT_ACTIVE'
        );

        clock.advance(
            5000
        );

        const resumed =
            await service.resumeRound(
                roundId,
                {
                    userId:
                        1,
                    youthId:
                        1
                }
            );

        assert.equal(
            resumed.round.status,
            'active'
        );

        assert.equal(
            resumed.round.elapsed_ms,
            10000
        );

        clock.advance(
            7000
        );

        const completed =
            await service.completeRound(
                roundId,
                {
                    userId:
                        1,
                    youthId:
                        1
                }
            );

        assert.equal(
            completed.round.status,
            'completed'
        );

        assert.equal(
            completed.round.elapsed_ms,
            17000
        );

        await assert.rejects(
            () =>
                service.applyControllerScore(
                    roundId,
                    {
                        assignment_id:
                            controller.assignmentId,
                        event_key:
                            'completed-event',
                        delta:
                            5
                    },
                    {
                        userId:
                            controller.youthId,
                        youthId:
                            controller.youthId
                    }
                ),
            error =>
                error instanceof
                    CampfireChallengeEngineError &&
                error.code ===
                    'ROUND_NOT_ACTIVE'
        );
    }
);

test(
    'member self-claim uses the active Challenge participant Campfire and self-release is idempotent',
    async t => {
        const db =
            await setupDatabase();

        t.after(
            () => close(db)
        );

        const clock =
            makeClock();

        const service =
            serviceFor(
                db,
                clock
            );

        const roundId =
            await prepareRound(
                service
            );

        const claimed =
            await service.claimController(
                roundId,
                {
                    userId:
                        2,
                    youthId:
                        2
                }
            );

        assert.equal(
            claimed.already_assigned,
            false
        );

        assert.equal(
            claimed.campfire_id,
            10
        );

        assert.equal(
            claimed.slot_number,
            1
        );

        const duplicateClaim =
            await service.claimController(
                roundId,
                {
                    userId:
                        2,
                    youthId:
                        2
                }
            );

        assert.equal(
            duplicateClaim.already_assigned,
            true
        );

        assert.equal(
            duplicateClaim.assignment_id,
            claimed.assignment_id
        );

        const released =
            await service.releaseOwnController(
                roundId,
                {
                    userId:
                        2,
                    youthId:
                        2
                }
            );

        assert.equal(
            released.released,
            true
        );

        const repeated =
            await service.releaseOwnController(
                roundId,
                {
                    userId:
                        2,
                    youthId:
                        2
                }
            );

        assert.equal(
            repeated.released,
            false
        );
    }
);

test(
    'controller scoring requires the same identity even for duplicate event keys and requires an active lobby participant',
    async t => {
        const db =
            await setupDatabase();

        t.after(
            () => close(db)
        );

        const clock =
            makeClock();

        const service =
            serviceFor(
                db,
                clock
            );

        const roundId =
            await prepareRound(
                service
            );

        const assignments =
            await assignMinimumControllers(
                service,
                roundId
            );

        await service.startRound(
            roundId,
            {
                userId:
                    1,
                youthId:
                    1
            }
        );

        const controller =
            assignments.find(
                item =>
                    item.youthId ===
                    1
            );

        const first =
            await service.applyControllerScore(
                roundId,
                {
                    assignment_id:
                        controller.assignmentId,

                    event_key:
                        'identity-test:event-1',

                    delta:
                        10
                },
                {
                    userId:
                        1,
                    youthId:
                        1
                }
            );

        assert.equal(
            first.resulting_score,
            10
        );

        await assert.rejects(
            () =>
                service.applyControllerScore(
                    roundId,
                    {
                        assignment_id:
                            controller.assignmentId,

                        event_key:
                            'identity-test:event-1',

                        delta:
                            10
                    },
                    {
                        userId:
                            2,
                        youthId:
                            2
                    }
                ),
            error =>
                error instanceof
                    CampfireChallengeEngineError &&
                error.code ===
                    'CONTROLLER_IDENTITY_MISMATCH'
        );

        await run(
            db,
            `UPDATE
                campfire_challenge_participants
             SET
                left_at =
                    '2026-09-25 12:00:00'
             WHERE
                challenge_id = 1
                AND
                youth_id = 1`
        );

        await assert.rejects(
            () =>
                service.applyControllerScore(
                    roundId,
                    {
                        assignment_id:
                            controller.assignmentId,

                        event_key:
                            'identity-test:event-2',

                        delta:
                            10
                    },
                    {
                        userId:
                            1,
                        youthId:
                            1
                    }
                ),
            error =>
                error instanceof
                    CampfireChallengeEngineError &&
                error.code ===
                    'CONTROLLER_ASSIGNMENT_NOT_FOUND'
        );

        const score =
            await get(
                db,
                `SELECT score
                 FROM
                    campfire_challenge_team_scores
                 WHERE
                    round_id = ?
                    AND
                    campfire_id = 10`,
                [
                    roundId
                ]
            );

        assert.equal(
            score.score,
            10
        );
    }
);
