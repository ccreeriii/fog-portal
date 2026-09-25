'use strict';

const assert =
    require(
        'node:assert/strict'
    );

const test =
    require(
        'node:test'
    );

const sqlite3 =
    require(
        'sqlite3'
    ).verbose();

const MissingFlame =
    require(
        '../lib/campfire-missions/i-am-a-child-of-god-missing-flame'
    );

const MissingFlameLive =
    require(
        '../lib/campfire-missions/i-am-a-child-of-god-missing-flame-live'
    );

function exec(
    database,
    sql
) {
    return new Promise(
        (resolve, reject) => {
            database.exec(
                sql,
                error =>
                    error
                        ? reject(
                            error
                        )
                        : resolve()
            );
        }
    );
}

function run(
    database,
    sql,
    params = []
) {
    return new Promise(
        (resolve, reject) => {
            database.run(
                sql,
                params,
                error =>
                    error
                        ? reject(
                            error
                        )
                        : resolve()
            );
        }
    );
}

function close(
    database
) {
    return new Promise(
        resolve =>
            database.close(
                () => resolve()
            )
    );
}

async function fixture() {
    const database =
        new sqlite3.Database(
            ':memory:'
        );

    await exec(
        database,
        `
        PRAGMA foreign_keys = ON;

        CREATE TABLE
            campfire_challenge_rounds (
                id INTEGER PRIMARY KEY,
                challenge_id INTEGER NOT NULL,
                round_number INTEGER NOT NULL,
                game_key TEXT NOT NULL,
                status TEXT NOT NULL
            );

        CREATE TABLE
            small_groups (
                id INTEGER PRIMARY KEY,
                name TEXT NOT NULL
            );

        CREATE TABLE
            youth (
                id INTEGER PRIMARY KEY,
                name TEXT NOT NULL
            );

        CREATE TABLE
            campfire_challenge_controller_assignments (
                id INTEGER PRIMARY KEY,
                round_id INTEGER NOT NULL,
                campfire_id INTEGER NOT NULL,
                youth_id INTEGER NOT NULL
            );

        CREATE TABLE
            campfire_challenge_teams (
                challenge_id INTEGER NOT NULL,
                campfire_id INTEGER NOT NULL
            );
        `
    );

    await MissingFlameLive
        .ensureMissingFlameLiveSchema(
            database
        );

    await run(
        database,
        `INSERT INTO
            campfire_challenge_rounds (
                id,
                challenge_id,
                round_number,
                game_key,
                status
            )
         VALUES (
            10,
            3,
            1,
            ?,
            'active'
         )`,
        [
            MissingFlame
                .MISSION_GAME_KEY
        ]
    );

    await exec(
        database,
        `
        INSERT INTO
            small_groups (
                id,
                name
            )
        VALUES
            (1, 'Alpha'),
            (2, 'Bravo');

        INSERT INTO
            youth (
                id,
                name
            )
        VALUES
            (101, 'One'),
            (201, 'Two');

        INSERT INTO
            campfire_challenge_controller_assignments (
                id,
                round_id,
                campfire_id,
                youth_id
            )
        VALUES
            (1001, 10, 1, 101),
            (2001, 10, 2, 201);

        INSERT INTO
            campfire_challenge_teams (
                challenge_id,
                campfire_id
            )
        VALUES
            (3, 1),
            (3, 2);
        `
    );

    const assignments =
        new Map([
            [
                1001,
                {
                    id:
                        1001,

                    round_id:
                        10,

                    challenge_id:
                        3,

                    campfire_id:
                        1,

                    youth_id:
                        101
                }
            ],
            [
                2001,
                {
                    id:
                        2001,

                    round_id:
                        10,

                    challenge_id:
                        3,

                    campfire_id:
                        2,

                    youth_id:
                        201
                }
            ]
        ]);

    const scoreCalls = [];

    const engineService = {
        async getControllerAssignment(
            id
        ) {
            return assignments.get(
                Number(
                    id
                )
            );
        },

        async applyControllerScore(
            roundId,
            input,
            actor
        ) {
            scoreCalls.push({
                roundId,
                input,
                actor
            });

            return {
                duplicate:
                    false,

                event_id:
                    scoreCalls.length,

                resulting_score:
                    input.delta
            };
        }
    };

    let clock =
        100000;

    const service =
        MissingFlameLive
            .createMissingFlameLiveService({
                database,
                engineService,
                nowMs:
                    () => clock
            });

    const round = {
        id:
            10,

        challenge_id:
            3,

        round_number:
            1,

        game_key:
            MissingFlame
                .MISSION_GAME_KEY,

        status:
            'active'
    };

    const teams = [
        {
            campfire_id:
                1,

            name:
                'Alpha'
        },
        {
            campfire_id:
                2,

            name:
                'Bravo'
        }
    ];

    return {
        database,
        service,
        round,
        teams,
        scoreCalls,

        setClock(
            value
        ) {
            clock =
                value;
        }
    };
}

test(
    'live Missing Flame starts with a five-second Pulse and hides answers',
    async () => {
        const ctx =
            await fixture();

        try {
            const snapshot =
                await ctx.service
                    .getPublicState(
                        ctx.round,
                        ctx.teams
                    );

            assert.equal(
                snapshot.phase,
                'pulse'
            );

            assert.equal(
                snapshot.answer_open,
                false
            );

            assert.equal(
                snapshot.pulse
                    .remaining_ms,
                5000
            );

            assert.equal(
                snapshot.question
                    .revealed,
                false
            );

            assert.equal(
                Object.hasOwn(
                    snapshot.question,
                    'answer'
                ),
                false
            );

            assert.deepEqual(
                snapshot.teams.map(
                    team =>
                        team.answered
                ),
                [
                    false,
                    false
                ]
            );
        } finally {
            await close(
                ctx.database
            );
        }
    }
);

test(
    'controller submission is blocked while Campfire Pulse is active',
    async () => {
        const ctx =
            await fixture();

        try {
            await ctx.service
                .getPublicState(
                    ctx.round,
                    ctx.teams
                );

            await assert.rejects(
                ctx.service
                    .submitChoice(
                        ctx.round,
                        {
                            assignment_id:
                                1001,

                            choice_index:
                                0
                        },
                        {
                            youthId:
                                101
                        }
                    ),
                error =>
                    error &&
                    error.code ===
                        'CAMPFIRE_PULSE_ACTIVE'
            );

            assert.equal(
                ctx.scoreCalls.length,
                0
            );
        } finally {
            await close(
                ctx.database
            );
        }
    }
);

test(
    'one official answer per Campfire is persisted and correct answer is server-scored',
    async () => {
        const ctx =
            await fixture();

        try {
            const initial =
                await ctx.service
                    .getPublicState(
                        ctx.round,
                        ctx.teams
                    );

            ctx.setClock(
                105000
            );

            const spec =
                MissingFlame
                    .getQuestionSpec({
                        questionIndex:
                            0,

                        seed:
                            initial.question
                                ? MissingFlame
                                    .buildVariantSeed({
                                        roundId:
                                            ctx.round.id,

                                        roundNumber:
                                            ctx.round
                                                .round_number,

                                        challengeId:
                                            ctx.round
                                                .challenge_id
                                    })
                                : 'unused'
                    });

            const first =
                await ctx.service
                    .submitChoice(
                        ctx.round,
                        {
                            assignment_id:
                                1001,

                            choice_index:
                                spec
                                    .correct_choice_index
                        },
                        {
                            youthId:
                                101
                        }
                    );

            assert.equal(
                first.duplicate,
                false
            );

            assert.equal(
                first.correct,
                true
            );

            assert.equal(
                first.points_awarded,
                100
            );

            assert.equal(
                ctx.scoreCalls.length,
                1
            );

            assert.equal(
                ctx.scoreCalls[0]
                    .input
                    .delta,
                100
            );

            const duplicate =
                await ctx.service
                    .submitChoice(
                        ctx.round,
                        {
                            assignment_id:
                                1001,

                            choice_index:
                                spec
                                    .correct_choice_index
                        },
                        {
                            youthId:
                                101
                        }
                    );

            assert.equal(
                duplicate.duplicate,
                true
            );

            assert.equal(
                ctx.scoreCalls.length,
                1
            );
        } finally {
            await close(
                ctx.database
            );
        }
    }
);

test(
    'question automatically reveals when every Campfire has answered',
    async () => {
        const ctx =
            await fixture();

        try {
            const initial =
                await ctx.service
                    .getPublicState(
                        ctx.round,
                        ctx.teams
                    );

            ctx.setClock(
                105000
            );

            const seed =
                MissingFlame
                    .buildVariantSeed({
                        roundId:
                            ctx.round.id,

                        roundNumber:
                            ctx.round
                                .round_number,

                        challengeId:
                            ctx.round
                                .challenge_id
                    });

            const spec =
                MissingFlame
                    .getQuestionSpec({
                        questionIndex:
                            0,

                        seed
                    });

            await ctx.service
                .submitChoice(
                    ctx.round,
                    {
                        assignment_id:
                            1001,

                        choice_index:
                            spec
                                .correct_choice_index
                    },
                    {
                        youthId:
                            101
                    }
                );

            const wrong =
                spec.correct_choice_index ===
                    0
                    ? 1
                    : 0;

            const second =
                await ctx.service
                    .submitChoice(
                        ctx.round,
                        {
                            assignment_id:
                                2001,

                            choice_index:
                                wrong
                        },
                        {
                            youthId:
                                201
                        }
                    );

            assert.equal(
                second.auto_revealed,
                true
            );

            const revealed =
                await ctx.service
                    .getPublicState(
                        ctx.round,
                        ctx.teams
                    );

            assert.equal(
                revealed.phase,
                'revealed'
            );

            assert.equal(
                revealed.question
                    .revealed,
                true
            );

            assert.equal(
                revealed.question
                    .answer,
                spec.answer
            );

            assert.equal(
                revealed
                    .all_teams_answered,
                true
            );

            assert.equal(
                revealed
                    .can_advance,
                true
            );
        } finally {
            await close(
                ctx.database
            );
        }
    }
);

test(
    'host can reveal early and advance to a fresh Pulse',
    async () => {
        const ctx =
            await fixture();

        try {
            await ctx.service
                .getPublicState(
                    ctx.round,
                    ctx.teams
                );

            ctx.setClock(
                103000
            );

            const reveal =
                await ctx.service
                    .revealCurrentQuestion(
                        ctx.round
                    );

            assert.equal(
                reveal.already_revealed,
                false
            );

            const revealed =
                await ctx.service
                    .getPublicState(
                        ctx.round,
                        ctx.teams
                    );

            assert.equal(
                revealed.phase,
                'revealed'
            );

            ctx.setClock(
                110000
            );

            const next =
                await ctx.service
                    .advanceQuestion(
                        ctx.round
                    );

            assert.equal(
                next.question_number,
                2
            );

            const fresh =
                await ctx.service
                    .getPublicState(
                        ctx.round,
                        ctx.teams
                    );

            assert.equal(
                fresh.phase,
                'pulse'
            );

            assert.equal(
                fresh.question
                    .question_number,
                2
            );

            assert.equal(
                fresh.pulse
                    .remaining_ms,
                5000
            );

            assert.equal(
                fresh.teams.every(
                    team =>
                        !team.answered
                ),
                true
            );
        } finally {
            await close(
                ctx.database
            );
        }
    }
);
