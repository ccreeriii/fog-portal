'use strict';

const assert =
    require(
        'node:assert/strict'
    );

const test =
    require(
        'node:test'
    );

const mission =
    require(
        '../lib/campfire-missions/i-am-a-child-of-god'
    );

const MissingFlame =
    require(
        '../lib/campfire-missions/i-am-a-child-of-god-missing-flame'
    );

test(
    'Missing Flame is bound to Mission 01 and its canonical source',
    () => {
        assert.equal(
            MissingFlame
                .MISSION_ID,
            mission.id
        );

        assert.equal(
            MissingFlame
                .MISSION_GAME_KEY,
            mission.gameKey
        );

        assert.equal(
            MissingFlame
                .ROUND_KEY,
            'missing-flame'
        );

        assert.equal(
            MissingFlame
                .getQuestionCount(),
            10
        );
    }
);

test(
    'Missing Flame creates a deterministic shuffled question from canonical content',
    () => {
        const first =
            MissingFlame
                .getQuestionSpec({
                    questionIndex:
                        0,

                    seed:
                        'round-seed-alpha'
                });

        const second =
            MissingFlame
                .getQuestionSpec({
                    questionIndex:
                        0,

                    seed:
                        'round-seed-alpha'
                });

        assert.deepEqual(
            first,
            second
        );

        assert.equal(
            first.prompt,
            mission
                .sourceChallenges[0]
                .prompt
        );

        assert.equal(
            first.answer,
            mission
                .sourceChallenges[0]
                .answer
        );

        assert.equal(
            first.stage_title,
            mission
                .stages[
                    mission
                        .sourceChallenges[0]
                        .stage
                ]
                .title
        );

        assert.deepEqual(
            [
                ...first.choices
            ].sort(),
            [
                ...mission
                    .sourceChallenges[0]
                    .choices
            ].sort()
        );

        assert.equal(
            first
                .choices[
                    first
                        .correct_choice_index
                ],
            first.answer
        );
    }
);

test(
    'unrevealed public payload never exposes the canonical answer',
    () => {
        const question =
            MissingFlame
                .buildPublicQuestion({
                    questionIndex:
                        1,

                    seed:
                        'safe-public-seed',

                    revealed:
                        false
                });

        assert.equal(
            question.revealed,
            false
        );

        assert.equal(
            Object.hasOwn(
                question,
                'correct_choice_index'
            ),
            false
        );

        assert.equal(
            Object.hasOwn(
                question,
                'answer'
            ),
            false
        );

        assert.equal(
            Object.hasOwn(
                question,
                'statement'
            ),
            false
        );

        assert.equal(
            Object.hasOwn(
                question,
                'reference'
            ),
            false
        );
    }
);

test(
    'revealed payload exposes the exact canonical statement and reference',
    () => {
        const source =
            mission
                .sourceChallenges[1];

        const question =
            MissingFlame
                .buildPublicQuestion({
                    questionIndex:
                        1,

                    seed:
                        'safe-public-seed',

                    revealed:
                        true
                });

        assert.equal(
            question.revealed,
            true
        );

        assert.equal(
            question.answer,
            source.answer
        );

        assert.equal(
            question.statement,
            source.statement
        );

        assert.equal(
            question.reference,
            source.reference
        );

        assert.equal(
            question
                .choices[
                    question
                        .correct_choice_index
                ],
            source.answer
        );
    }
);

test(
    'Campfire Pulse keeps answers closed for five seconds',
    () => {
        const startedAt =
            1_000_000;

        const during =
            MissingFlame
                .getPulseState({
                    pulseStartedAtMs:
                        startedAt,

                    nowMs:
                        startedAt +
                        3200
                });

        assert.equal(
            during.phase,
            'pulse'
        );

        assert.equal(
            during.answer_open,
            false
        );

        assert.equal(
            during.remaining_ms,
            1800
        );

        const open =
            MissingFlame
                .getPulseState({
                    pulseStartedAtMs:
                        startedAt,

                    nowMs:
                        startedAt +
                        MissingFlame
                            .PULSE_DURATION_MS
                });

        assert.equal(
            open.phase,
            'answering'
        );

        assert.equal(
            open.answer_open,
            true
        );

        assert.equal(
            open.remaining_ms,
            0
        );
    }
);

test(
    'server evaluation awards points only for the authoritative correct choice',
    () => {
        const spec =
            MissingFlame
                .getQuestionSpec({
                    questionIndex:
                        2,

                    seed:
                        'authoritative-score-seed'
                });

        const correct =
            MissingFlame
                .evaluateChoice({
                    questionIndex:
                        2,

                    seed:
                        'authoritative-score-seed',

                    choiceIndex:
                        spec
                            .correct_choice_index
                });

        assert.equal(
            correct.correct,
            true
        );

        assert.equal(
            correct.points_awarded,
            100
        );

        const wrongIndex =
            spec.correct_choice_index ===
                0
                ? 1
                : 0;

        const wrong =
            MissingFlame
                .evaluateChoice({
                    questionIndex:
                        2,

                    seed:
                        'authoritative-score-seed',

                    choiceIndex:
                        wrongIndex
                });

        assert.equal(
            wrong.correct,
            false
        );

        assert.equal(
            wrong.points_awarded,
            0
        );
    }
);

test(
    'Missing Flame score event keys are stable per round question and Campfire',
    () => {
        assert.equal(
            MissingFlame
                .createScoreEventKey({
                    roundId:
                        41,

                    questionIndex:
                        3,

                    campfireId:
                        9
                }),
            'mission01:missing-flame:r41:q4:c9'
        );

        assert.notEqual(
            MissingFlame
                .createScoreEventKey({
                    roundId:
                        41,

                    questionIndex:
                        4,

                    campfireId:
                        9
                }),
            MissingFlame
                .createScoreEventKey({
                    roundId:
                        41,

                    questionIndex:
                        3,

                    campfireId:
                        9
                })
        );
    }
);

test(
    'variant seed is deterministic from authoritative round identity',
    () => {
        const first =
            MissingFlame
                .buildVariantSeed({
                    challengeId:
                        7,

                    roundId:
                        22,

                    roundNumber:
                        1
                });

        const second =
            MissingFlame
                .buildVariantSeed({
                    challengeId:
                        7,

                    roundId:
                        22,

                    roundNumber:
                        1
                });

        assert.equal(
            first,
            second
        );

        assert.match(
            first,
            /^[a-f0-9]{64}$/
        );
    }
);

test(
    'Mission 01 round assertion rejects unrelated game keys',
    () => {
        assert.equal(
            MissingFlame
                .assertMissionRound({
                    game_key:
                        mission.gameKey
                }),
            true
        );

        assert.throws(
            () =>
                MissingFlame
                    .assertMissionRound({
                        game_key:
                            'live.scoreboard'
                    }),
            error =>
                error &&
                error.code ===
                    'MISSION_GAME_KEY_MISMATCH'
        );
    }
);

test(
    'invalid question and choice input is rejected instead of guessed',
    () => {
        assert.throws(
            () =>
                MissingFlame
                    .getQuestionSpec({
                        questionIndex:
                            999,

                        seed:
                            'test'
                    }),
            error =>
                error &&
                error.code ===
                    'INVALID_MISSING_FLAME_QUESTION'
        );

        assert.throws(
            () =>
                MissingFlame
                    .evaluateChoice({
                        questionIndex:
                            0,

                        seed:
                            'test',

                        choiceIndex:
                            99
                    }),
            error =>
                error &&
                error.code ===
                    'INVALID_MISSING_FLAME_CHOICE'
        );
    }
);
