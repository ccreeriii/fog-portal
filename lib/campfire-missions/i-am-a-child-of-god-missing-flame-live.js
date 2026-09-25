'use strict';

/* PHASE 4B2C ANSWER WINDOW */
const MISSING_FLAME_ANSWER_WINDOW_MS = 30 * 1000;

const MissingFlame =
    require(
        './i-am-a-child-of-god-missing-flame'
    );

const ROUND_ACTIVE =
    'active';

const ROUND_PAUSED =
    'paused';

class MissingFlameLiveError
    extends Error {
    constructor(
        message,
        code =
            'MISSING_FLAME_LIVE_ERROR',
        statusCode = 400
    ) {
        super(message);

        this.name =
            'MissingFlameLiveError';

        this.code =
            code;

        this.statusCode =
            statusCode;
    }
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
    database,
    sql,
    params = []
) {
    return new Promise(
        (resolve, reject) => {
            database.get(
                sql,
                params,
                (
                    error,
                    row
                ) => {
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
    database,
    sql,
    params = []
) {
    return new Promise(
        (resolve, reject) => {
            database.all(
                sql,
                params,
                (
                    error,
                    rows
                ) => {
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

function exec(
    database,
    sql
) {
    return new Promise(
        (resolve, reject) => {
            database.exec(
                sql,
                error => {
                    if (error) {
                        reject(error);
                        return;
                    }

                    resolve();
                }
            );
        }
    );
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS
    campfire_challenge_missing_flame_state (
        round_id INTEGER PRIMARY KEY,

        question_index INTEGER NOT NULL
            DEFAULT 0
            CHECK (
                question_index BETWEEN 0 AND 9
            ),

        variant_seed TEXT NOT NULL
            CHECK (
                length(variant_seed) = 64
            ),

        pulse_started_at_ms INTEGER NOT NULL
            CHECK (
                pulse_started_at_ms >= 0
            ),

        revealed_at_ms INTEGER
            CHECK (
                revealed_at_ms IS NULL
                OR revealed_at_ms >= 0
            ),

        created_at_ms INTEGER NOT NULL
            CHECK (
                created_at_ms >= 0
            ),

        updated_at_ms INTEGER NOT NULL
            CHECK (
                updated_at_ms >= 0
            ),

        FOREIGN KEY (
            round_id
        )
        REFERENCES
            campfire_challenge_rounds (
                id
            )
        ON DELETE CASCADE
    );

CREATE TABLE IF NOT EXISTS
    campfire_challenge_missing_flame_answers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,

        round_id INTEGER NOT NULL,

        question_index INTEGER NOT NULL
            CHECK (
                question_index BETWEEN 0 AND 9
            ),

        campfire_id INTEGER NOT NULL,

        assignment_id INTEGER NOT NULL,

        youth_id INTEGER NOT NULL,

        choice_index INTEGER NOT NULL
            CHECK (
                choice_index >= 0
            ),

        correct INTEGER NOT NULL
            CHECK (
                correct IN (
                    0,
                    1
                )
            ),

        points_awarded INTEGER NOT NULL
            CHECK (
                points_awarded >= 0
            ),

        submitted_at_ms INTEGER NOT NULL
            CHECK (
                submitted_at_ms >= 0
            ),

        FOREIGN KEY (
            round_id
        )
        REFERENCES
            campfire_challenge_rounds (
                id
            )
        ON DELETE CASCADE,

        FOREIGN KEY (
            campfire_id
        )
        REFERENCES
            small_groups (
                id
            ),

        FOREIGN KEY (
            assignment_id
        )
        REFERENCES
            campfire_challenge_controller_assignments (
                id
            ),

        FOREIGN KEY (
            youth_id
        )
        REFERENCES
            youth (
                id
            ),

        UNIQUE (
            round_id,
            question_index,
            campfire_id
        )
    );

CREATE INDEX IF NOT EXISTS
    idx_missing_flame_answers_round_question
ON
    campfire_challenge_missing_flame_answers (
        round_id,
        question_index,
        campfire_id
    );
`;

async function ensureMissingFlameLiveSchema(
    database
) {
    if (
        !database ||
        typeof database.exec !==
            'function'
    ) {
        throw new TypeError(
            'A SQLite database is required.'
        );
    }

    await exec(
        database,
        SCHEMA_SQL
    );
}

function normalizePositiveInteger(
    value
) {
    const number =
        typeof value ===
            'number'
            ? value
            : (
                typeof value ===
                    'string' &&
                /^[1-9]\d*$/.test(
                    value
                )
            )
                ? Number(
                    value
                )
                : NaN;

    return (
        Number.isSafeInteger(
            number
        ) &&
        number > 0
    )
        ? number
        : null;
}

function assertRound(
    round,
    {
        allowPaused = false
    } = {}
) {
    if (
        !round ||
        !normalizePositiveInteger(
            round.id
        )
    ) {
        throw new MissingFlameLiveError(
            'A valid Challenge round is required.',
            'MISSING_FLAME_ROUND_REQUIRED',
            400
        );
    }

    MissingFlame
        .assertMissionRound(
            round
        );

    const allowed =
        allowPaused
            ? [
                ROUND_ACTIVE,
                ROUND_PAUSED
            ]
            : [
                ROUND_ACTIVE
            ];

    if (
        !allowed.includes(
            round.status
        )
    ) {
        throw new MissingFlameLiveError(
            'Missing Flame actions require an active round.',
            'MISSING_FLAME_ROUND_NOT_ACTIVE',
            409
        );
    }

    return round;
}

function createMissingFlameLiveService({
    database,
    engineService,
    nowMs =
        () => Date.now()
}) {
    if (
        !database ||
        typeof database.run !==
            'function'
    ) {
        throw new TypeError(
            'A SQLite database is required.'
        );
    }

    if (
        !engineService ||
        typeof engineService
            .getControllerAssignment !==
            'function' ||
        typeof engineService
            .applyControllerScore !==
            'function'
    ) {
        throw new TypeError(
            'An authoritative Challenge engine service is required.'
        );
    }

    if (
        typeof nowMs !==
            'function'
    ) {
        throw new TypeError(
            'A clock function is required.'
        );
    }

    let mutationTail =
        Promise.resolve();

    function serializeMutation(
        operation
    ) {
        const result =
            mutationTail.then(
                operation,
                operation
            );

        mutationTail =
            result.catch(
                () => {}
            );

        return result;
    }

    async function getState(
        roundId
    ) {
        return get(
            database,
            `SELECT *
             FROM
                campfire_challenge_missing_flame_state
             WHERE
                round_id = ?`,
            [
                roundId
            ]
        );
    }

    async function ensureStarted(
        round
    ) {
        assertRound(
            round
        );

        let state =
            await getState(
                round.id
            );

        if (state) {
            return state;
        }

        const timestamp =
            Number(
                nowMs()
            );

        const seed =
            MissingFlame
                .buildVariantSeed({
                    roundId:
                        round.id,

                    roundNumber:
                        round.round_number,

                    challengeId:
                        round.challenge_id
                });

        await run(
            database,
            `INSERT OR IGNORE INTO
                campfire_challenge_missing_flame_state (
                    round_id,
                    question_index,
                    variant_seed,
                    pulse_started_at_ms,
                    revealed_at_ms,
                    created_at_ms,
                    updated_at_ms
                )
             VALUES (
                ?, 0, ?, ?, NULL, ?, ?
             )`,
            [
                round.id,
                seed,
                timestamp,
                timestamp,
                timestamp
            ]
        );

        state =
            await getState(
                round.id
            );

        if (!state) {
            throw new MissingFlameLiveError(
                'Unable to initialize Missing Flame.',
                'MISSING_FLAME_STATE_MISSING',
                500
            );
        }

        return state;
    }

    async function getCurrentAnswers(
        roundId,
        questionIndex
    ) {
        return all(
            database,
            `SELECT
                id,
                round_id,
                question_index,
                campfire_id,
                assignment_id,
                youth_id,
                choice_index,
                correct,
                points_awarded,
                submitted_at_ms
             FROM
                campfire_challenge_missing_flame_answers
             WHERE
                round_id = ?
                AND question_index = ?
             ORDER BY
                campfire_id`,
            [
                roundId,
                questionIndex
            ]
        );
    }

    async function countTeams(
        challengeId
    ) {
        const row =
            await get(
                database,
                `SELECT
                    COUNT(*) AS total
                 FROM
                    campfire_challenge_teams
                 WHERE
                    challenge_id = ?`,
                [
                    challengeId
                ]
            );

        return Number(
            row &&
            row.total
                ? row.total
                : 0
        );
    }

    async function revealIfAllAnswered(
        round,
        state
    ) {
        const teamCount =
            await countTeams(
                round.challenge_id
            );

        if (teamCount < 1) {
            return false;
        }

        const row =
            await get(
                database,
                `SELECT
                    COUNT(*) AS total
                 FROM
                    campfire_challenge_missing_flame_answers
                 WHERE
                    round_id = ?
                    AND question_index = ?`,
                [
                    round.id,
                    state.question_index
                ]
            );

        const answeredCount =
            Number(
                row &&
                row.total
                    ? row.total
                    : 0
            );

        if (
            answeredCount <
            teamCount
        ) {
            return false;
        }

        const timestamp =
            Number(
                nowMs()
            );

        await run(
            database,
            `UPDATE
                campfire_challenge_missing_flame_state
             SET
                revealed_at_ms =
                    COALESCE(
                        revealed_at_ms,
                        ?
                    ),
                updated_at_ms = ?
             WHERE
                round_id = ?`,
            [
                timestamp,
                timestamp,
                round.id
            ]
        );

        return true;
    }

    async function getPublicState(
        round,
        teams = []
    ) {
        if (
            !round ||
            round.game_key !==
                MissingFlame
                    .MISSION_GAME_KEY
        ) {
            return null;
        }

        let state =
            await getState(
                round.id
            );

        if (
            !state &&
            round.status ===
                ROUND_ACTIVE
        ) {
            state =
                await ensureStarted(
                    round
                );
        }

        if (!state) {
            return Object.freeze({
                mission_id:
                    MissingFlame
                        .MISSION_ID,

                round_key:
                    MissingFlame
                        .ROUND_KEY,

                title:
                    'Missing Flame',

                phase:
                    'awaiting-start',

                question:
                    null,

                teams:
                    Array.isArray(
                        teams
                    )
                        ? teams.map(
                            team => ({
                                campfire_id:
                                    Number(
                                        team.campfire_id
                                    ),

                                name:
                                    team.name ||
                                    'Campfire',

                                answered:
                                    false
                            })
                        )
                        : []
            });
        }

        const revealed =
            state.revealed_at_ms !==
                null &&
            state.revealed_at_ms !==
                undefined;

        const pulse =
            MissingFlame
                .getPulseState({
                    pulseStartedAtMs:
                        state
                            .pulse_started_at_ms,

                    nowMs:
                        Number(
                            nowMs()
                        )
                });

        const answers =
            await getCurrentAnswers(
                round.id,
                state.question_index
            );

        const byCampfire =
            new Map(
                answers.map(
                    answer => [
                        Number(
                            answer
                                .campfire_id
                        ),
                        answer
                    ]
                )
            );

        const teamState =
            (
                Array.isArray(
                    teams
                )
                    ? teams
                    : []
            ).map(
                team => {
                    const answer =
                        byCampfire.get(
                            Number(
                                team
                                    .campfire_id
                            )
                        );

                    const publicTeam = {
                        campfire_id:
                            Number(
                                team
                                    .campfire_id
                            ),

                        name:
                            team.name ||
                            'Campfire',

                        answered:
                            Boolean(
                                answer
                            )
                    };

                    if (answer) {
                        publicTeam.responder_youth_id =
                            Number(
                                answer.youth_id
                            );
                    }

                    if (
                        revealed &&
                        answer
                    ) {
                        publicTeam.correct =
                            Boolean(
                                answer.correct
                            );

                        publicTeam.choice_index =
                            Number(
                                answer
                                    .choice_index
                            );

                        publicTeam.points_awarded =
                            Number(
                                answer
                                    .points_awarded
                            );
                    }

                    return publicTeam;
                }
            );

        const allTeamsAnswered =
            teamState.length > 0 &&
            teamState.every(
                team =>
                    team.answered
            );

        const questionIndex =
            Number(
                state.question_index
            );

        const lastQuestion =
            questionIndex ===
            MissingFlame
                .getQuestionCount() -
                1;

        const generatedAtMs =
            Number(
                nowMs()
            );

        const answerStartedAtMs =
            Number(
                state.pulse_started_at_ms
            ) +
            5000;

        const answerDeadlineAtMs =
            answerStartedAtMs +
            MISSING_FLAME_ANSWER_WINDOW_MS;

        const answerRemainingMs =
            revealed
                ? 0
                : Math.max(
                    0,
                    answerDeadlineAtMs -
                        generatedAtMs
                );

        return Object.freeze({
            mission_id:
                MissingFlame
                    .MISSION_ID,

            round_key:
                MissingFlame
                    .ROUND_KEY,

            title:
                'Missing Flame',

            phase:
                revealed
                    ? 'revealed'
                    : pulse.phase,

            question:
                MissingFlame
                    .buildPublicQuestion({
                        questionIndex,

                        seed:
                            state
                                .variant_seed,

                        revealed
                    }),

            pulse,

            answer_timing:
                Object.freeze({
                    window_ms:
                        MISSING_FLAME_ANSWER_WINDOW_MS,

                    started_at_ms:
                        answerStartedAtMs,

                    deadline_at_ms:
                        answerDeadlineAtMs,

                    remaining_ms:
                        answerRemainingMs,

                    expired:
                        !revealed &&
                        answerRemainingMs <=
                            0
                }),

            answer_open:
                !revealed &&
                pulse.answer_open &&
                answerRemainingMs >
                    0,

            all_teams_answered:
                allTeamsAnswered,

            teams:
                teamState,

            revealed_at_ms:
                revealed
                    ? Number(
                        state
                            .revealed_at_ms
                    )
                    : null,

            can_advance:
                revealed &&
                !lastQuestion,

            final_question:
                lastQuestion,

            ready_to_complete:
                revealed &&
                lastQuestion,

            generated_at_ms:
                generatedAtMs
        });
    }

    async function submitChoice(
        round,
        input,
        actor
    ) {
        return serializeMutation(
            async () => {
                assertRound(
                    round
                );

                const youthId =
                    normalizePositiveInteger(
                        actor &&
                        actor.youthId
                    );

                const assignmentId =
                    normalizePositiveInteger(
                        input &&
                        input.assignment_id
                    );

                if (
                    !youthId ||
                    !assignmentId
                ) {
                    throw new MissingFlameLiveError(
                        'A valid controller assignment is required.',
                        'MISSING_FLAME_CONTROLLER_REQUIRED',
                        403
                    );
                }

                const state =
                    await ensureStarted(
                        round
                    );

                if (
                    state.revealed_at_ms !==
                        null &&
                    state.revealed_at_ms !==
                        undefined
                ) {
                    throw new MissingFlameLiveError(
                        'This Missing Flame question has already been revealed.',
                        'MISSING_FLAME_ALREADY_REVEALED',
                        409
                    );
                }

                const pulse =
                    MissingFlame
                        .getPulseState({
                            pulseStartedAtMs:
                                state
                                    .pulse_started_at_ms,

                            nowMs:
                                Number(
                                    nowMs()
                                )
                        });

                if (
                    !pulse.answer_open
                ) {
                    throw new MissingFlameLiveError(
                        'Campfire Pulse is still active. Discuss with your Campfire first.',
                        'CAMPFIRE_PULSE_ACTIVE',
                        409
                    );
                }

                const assignment =
                    await engineService
                        .getControllerAssignment(
                            assignmentId
                        );

                if (
                    Number(
                        assignment.round_id
                    ) !==
                    Number(
                        round.id
                    )
                ) {
                    throw new MissingFlameLiveError(
                        'Controller assignment belongs to another round.',
                        'MISSING_FLAME_ASSIGNMENT_MISMATCH',
                        403
                    );
                }

                if (
                    Number(
                        assignment.youth_id
                    ) !==
                    youthId
                ) {
                    throw new MissingFlameLiveError(
                        'This controller assignment belongs to another member.',
                        'MISSING_FLAME_CONTROLLER_IDENTITY_MISMATCH',
                        403
                    );
                }

                const campfireId =
                    normalizePositiveInteger(
                        assignment
                            .campfire_id
                    );

                if (!campfireId) {
                    throw new MissingFlameLiveError(
                        'Controller Campfire is unavailable.',
                        'MISSING_FLAME_CAMPFIRE_REQUIRED',
                        409
                    );
                }

                const existing =
                    await get(
                        database,
                        `SELECT *
                         FROM
                            campfire_challenge_missing_flame_answers
                         WHERE
                            round_id = ?
                            AND question_index = ?
                            AND campfire_id = ?`,
                        [
                            round.id,
                            state.question_index,
                            campfireId
                        ]
                    );

                if (existing) {
                    return {
                        duplicate:
                            true,

                        correct:
                            Boolean(
                                existing.correct
                            ),

                        points_awarded:
                            Number(
                                existing
                                    .points_awarded
                            ),

                        question_index:
                            Number(
                                existing
                                    .question_index
                            ),

                        campfire_id:
                            campfireId
                    };
                }

                const answerDeadlineAtMs =
                    Number(
                        state.pulse_started_at_ms
                    ) +
                    5000 +
                    MISSING_FLAME_ANSWER_WINDOW_MS;

                if (
                    Number(
                        nowMs()
                    ) >=
                    answerDeadlineAtMs
                ) {
                    throw new MissingFlameLiveError(
                        'The 30-second Missing Flame answer window has ended.',
                        'MISSING_FLAME_ANSWER_WINDOW_EXPIRED',
                        409
                    );
                }

                const evaluation =
                    MissingFlame
                        .evaluateChoice({
                            questionIndex:
                                state
                                    .question_index,

                            seed:
                                state
                                    .variant_seed,

                            choiceIndex:
                                input &&
                                input.choice_index
                        });

                if (
                    evaluation
                        .points_awarded >
                    0
                ) {
                    await engineService
                        .applyControllerScore(
                            round.id,
                            {
                                assignment_id:
                                    assignmentId,

                                event_key:
                                    MissingFlame
                                        .createScoreEventKey({
                                            roundId:
                                                round.id,

                                            questionIndex:
                                                state
                                                    .question_index,

                                            campfireId
                                        }),

                                delta:
                                    evaluation
                                        .points_awarded
                            },
                            actor
                        );
                }

                await run(
                    database,
                    `INSERT INTO
                        campfire_challenge_missing_flame_answers (
                            round_id,
                            question_index,
                            campfire_id,
                            assignment_id,
                            youth_id,
                            choice_index,
                            correct,
                            points_awarded,
                            submitted_at_ms
                        )
                     VALUES (
                        ?, ?, ?, ?, ?, ?, ?, ?, ?
                     )`,
                    [
                        round.id,
                        state.question_index,
                        campfireId,
                        assignmentId,
                        youthId,
                        evaluation
                            .submitted_choice_index,
                        evaluation.correct
                            ? 1
                            : 0,
                        evaluation
                            .points_awarded,
                        Number(
                            nowMs()
                        )
                    ]
                );

                const autoRevealed =
                    await revealIfAllAnswered(
                        round,
                        state
                    );

                return {
                    duplicate:
                        false,

                    correct:
                        evaluation
                            .correct,

                    points_awarded:
                        evaluation
                            .points_awarded,

                    question_index:
                        state
                            .question_index,

                    campfire_id:
                        campfireId,

                    auto_revealed:
                        autoRevealed
                };
            }
        );
    }

    async function revealCurrentQuestion(
        round
    ) {
        return serializeMutation(
            async () => {
                assertRound(
                    round,
                    {
                        allowPaused:
                            true
                    }
                );

                const state =
                    await getState(
                        round.id
                    );

                if (!state) {
                    throw new MissingFlameLiveError(
                        'Missing Flame has not started.',
                        'MISSING_FLAME_NOT_STARTED',
                        409
                    );
                }

                if (
                    state.revealed_at_ms !==
                        null &&
                    state.revealed_at_ms !==
                        undefined
                ) {
                    return {
                        already_revealed:
                            true,

                        question_index:
                            Number(
                                state
                                    .question_index
                            )
                    };
                }

                const timestamp =
                    Number(
                        nowMs()
                    );

                await run(
                    database,
                    `UPDATE
                        campfire_challenge_missing_flame_state
                     SET
                        revealed_at_ms = ?,
                        updated_at_ms = ?
                     WHERE
                        round_id = ?`,
                    [
                        timestamp,
                        timestamp,
                        round.id
                    ]
                );

                return {
                    already_revealed:
                        false,

                    question_index:
                        Number(
                            state
                                .question_index
                        )
                };
            }
        );
    }

    async function advanceQuestion(
        round
    ) {
        return serializeMutation(
            async () => {
                assertRound(
                    round
                );

                const state =
                    await getState(
                        round.id
                    );

                if (!state) {
                    throw new MissingFlameLiveError(
                        'Missing Flame has not started.',
                        'MISSING_FLAME_NOT_STARTED',
                        409
                    );
                }

                if (
                    state.revealed_at_ms ===
                        null ||
                    state.revealed_at_ms ===
                        undefined
                ) {
                    throw new MissingFlameLiveError(
                        'Reveal the current question before advancing.',
                        'MISSING_FLAME_REVEAL_REQUIRED',
                        409
                    );
                }

                const current =
                    Number(
                        state.question_index
                    );

                const next =
                    current + 1;

                if (
                    next >=
                    MissingFlame
                        .getQuestionCount()
                ) {
                    throw new MissingFlameLiveError(
                        'Missing Flame is complete. Complete the Challenge round.',
                        'MISSING_FLAME_COMPLETE',
                        409
                    );
                }

                const timestamp =
                    Number(
                        nowMs()
                    );

                await run(
                    database,
                    `UPDATE
                        campfire_challenge_missing_flame_state
                     SET
                        question_index = ?,
                        pulse_started_at_ms = ?,
                        revealed_at_ms = NULL,
                        updated_at_ms = ?
                     WHERE
                        round_id = ?`,
                    [
                        next,
                        timestamp,
                        timestamp,
                        round.id
                    ]
                );

                return {
                    question_index:
                        next,

                    question_number:
                        next + 1
                };
            }
        );
    }

    return Object.freeze({
        getPublicState,
        submitChoice,
        revealCurrentQuestion,
        advanceQuestion
    });
}

module.exports =
    Object.freeze({
        SCHEMA_SQL,
        MissingFlameLiveError,
        ensureMissingFlameLiveSchema,
        createMissingFlameLiveService
    });
