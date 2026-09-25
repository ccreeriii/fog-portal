'use strict';

const crypto =
    require(
        'node:crypto'
    );

const mission =
    require(
        './i-am-a-child-of-god'
    );

const MISSION_ID =
    mission.id;

const MISSION_GAME_KEY =
    mission.gameKey;

const ROUND_KEY =
    'missing-flame';

const PULSE_DURATION_MS =
    5000;

const CORRECT_FIRST_ATTEMPT_POINTS =
    mission
        .scoring
        .firstAttemptCorrect;

class MissingFlameError extends Error {
    constructor(
        message,
        code =
            'MISSING_FLAME_ERROR',
        statusCode = 400
    ) {
        super(message);

        this.name =
            'MissingFlameError';

        this.code =
            code;

        this.statusCode =
            statusCode;
    }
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

function normalizeNonNegativeInteger(
    value
) {
    const number =
        typeof value ===
        'number'
            ? value
            : (
                typeof value ===
                    'string' &&
                /^\d+$/.test(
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
        number >= 0
    )
        ? number
        : null;
}

function normalizeQuestionIndex(
    value
) {
    const index =
        normalizeNonNegativeInteger(
            value
        );

    if (
        index === null ||
        index >=
            mission
                .sourceChallenges
                .length
    ) {
        throw new MissingFlameError(
            'Invalid Missing Flame question.',
            'INVALID_MISSING_FLAME_QUESTION',
            400
        );
    }

    return index;
}

function normalizeChoiceIndex(
    value,
    choiceCount
) {
    const index =
        normalizeNonNegativeInteger(
            value
        );

    if (
        index === null ||
        index >= choiceCount
    ) {
        throw new MissingFlameError(
            'Invalid Missing Flame answer choice.',
            'INVALID_MISSING_FLAME_CHOICE',
            400
        );
    }

    return index;
}

function normalizeSeed(
    seed
) {
    const value =
        String(
            seed === undefined ||
            seed === null
                ? ''
                : seed
        ).trim();

    if (
        value.length < 1 ||
        value.length > 256
    ) {
        throw new MissingFlameError(
            'A valid Missing Flame variant seed is required.',
            'INVALID_MISSING_FLAME_SEED',
            400
        );
    }

    return value;
}

function hashRank(
    seed,
    questionIndex,
    sourceIndex,
    value
) {
    return crypto
        .createHash(
            'sha256'
        )
        .update(
            [
                MISSION_ID,
                ROUND_KEY,
                seed,
                questionIndex,
                sourceIndex,
                value
            ].join(
                '|'
            )
        )
        .digest(
            'hex'
        );
}

function questionId(
    questionIndex
) {
    return (
        'missing-flame-' +
        String(
            questionIndex + 1
        ).padStart(
            2,
            '0'
        )
    );
}

function getSourceChallenge(
    questionIndex
) {
    const index =
        normalizeQuestionIndex(
            questionIndex
        );

    return {
        index,
        challenge:
            mission
                .sourceChallenges[
                    index
                ]
    };
}

function getQuestionSpec({
    questionIndex,
    seed
}) {
    const {
        index,
        challenge
    } =
        getSourceChallenge(
            questionIndex
        );

    const normalizedSeed =
        normalizeSeed(
            seed
        );

    if (
        !Array.isArray(
            challenge.choices
        ) ||
        challenge.choices.length < 2
    ) {
        throw new MissingFlameError(
            'Missing Flame source choices are unavailable.',
            'INVALID_MISSING_FLAME_SOURCE',
            500
        );
    }

    const decorated =
        challenge
            .choices
            .map(
                (
                    choice,
                    sourceIndex
                ) => ({
                    value:
                        String(
                            choice
                        ),

                    sourceIndex,

                    rank:
                        hashRank(
                            normalizedSeed,
                            index,
                            sourceIndex,
                            String(
                                choice
                            )
                        )
                })
            )
            .sort(
                (
                    left,
                    right
                ) => {
                    const ranked =
                        left.rank.localeCompare(
                            right.rank
                        );

                    if (ranked !== 0) {
                        return ranked;
                    }

                    return (
                        left.sourceIndex -
                        right.sourceIndex
                    );
                }
            );

    const choices =
        decorated.map(
            item =>
                item.value
        );

    const correctChoiceIndex =
        choices.findIndex(
            choice =>
                choice ===
                challenge.answer
        );

    if (
        correctChoiceIndex < 0
    ) {
        throw new MissingFlameError(
            'The canonical answer is not present in the choices.',
            'INVALID_MISSING_FLAME_SOURCE',
            500
        );
    }

    const stage =
        mission
            .stages[
                challenge.stage
            ];

    if (!stage) {
        throw new MissingFlameError(
            'The canonical declaration stage is unavailable.',
            'INVALID_MISSING_FLAME_SOURCE',
            500
        );
    }

    return Object.freeze({
        id:
            questionId(
                index
            ),

        mission_id:
            MISSION_ID,

        game_key:
            MISSION_GAME_KEY,

        round_key:
            ROUND_KEY,

        question_index:
            index,

        question_number:
            index + 1,

        question_total:
            mission
                .sourceChallenges
                .length,

        stage_index:
            challenge.stage,

        stage_title:
            stage.title,

        stage_refrain:
            stage.refrain,

        prompt:
            challenge.prompt,

        choices:
            Object.freeze([
                ...choices
            ]),

        correct_choice_index:
            correctChoiceIndex,

        answer:
            challenge.answer,

        statement:
            challenge.statement,

        reference:
            challenge.reference || ''
    });
}

function buildPublicQuestion({
    questionIndex,
    seed,
    revealed = false
}) {
    const spec =
        getQuestionSpec({
            questionIndex,
            seed
        });

    const payload = {
        id:
            spec.id,

        round_key:
            spec.round_key,

        question_index:
            spec.question_index,

        question_number:
            spec.question_number,

        question_total:
            spec.question_total,

        stage_index:
            spec.stage_index,

        stage_title:
            spec.stage_title,

        stage_refrain:
            spec.stage_refrain,

        prompt:
            spec.prompt,

        choices: [
            ...spec.choices
        ],

        revealed:
            Boolean(
                revealed
            )
    };

    if (revealed) {
        payload.correct_choice_index =
            spec.correct_choice_index;

        payload.answer =
            spec.answer;

        payload.statement =
            spec.statement;

        payload.reference =
            spec.reference;
    }

    return Object.freeze(
        payload
    );
}

function getPulseState({
    pulseStartedAtMs,
    nowMs,
    durationMs =
        PULSE_DURATION_MS
}) {
    const startedAt =
        normalizeNonNegativeInteger(
            pulseStartedAtMs
        );

    const current =
        normalizeNonNegativeInteger(
            nowMs
        );

    const duration =
        normalizePositiveInteger(
            durationMs
        );

    if (
        startedAt === null ||
        current === null ||
        !duration
    ) {
        throw new MissingFlameError(
            'Invalid Campfire Pulse timing.',
            'INVALID_CAMPFIRE_PULSE_TIME',
            400
        );
    }

    const elapsed =
        Math.max(
            0,
            current -
                startedAt
        );

    const remaining =
        Math.max(
            0,
            duration -
                elapsed
        );

    return Object.freeze({
        duration_ms:
            duration,

        started_at_ms:
            startedAt,

        answer_opens_at_ms:
            startedAt +
            duration,

        elapsed_ms:
            elapsed,

        remaining_ms:
            remaining,

        phase:
            remaining > 0
                ? 'pulse'
                : 'answering',

        answer_open:
            remaining === 0
    });
}

function evaluateChoice({
    questionIndex,
    seed,
    choiceIndex
}) {
    const spec =
        getQuestionSpec({
            questionIndex,
            seed
        });

    const submittedChoiceIndex =
        normalizeChoiceIndex(
            choiceIndex,
            spec.choices.length
        );

    const correct =
        submittedChoiceIndex ===
        spec.correct_choice_index;

    return Object.freeze({
        question_id:
            spec.id,

        question_index:
            spec.question_index,

        submitted_choice_index:
            submittedChoiceIndex,

        correct_choice_index:
            spec.correct_choice_index,

        correct,

        points_awarded:
            correct
                ? CORRECT_FIRST_ATTEMPT_POINTS
                : 0,

        answer:
            spec.answer,

        statement:
            spec.statement,

        reference:
            spec.reference
    });
}

function createScoreEventKey({
    roundId,
    questionIndex,
    campfireId
}) {
    const round =
        normalizePositiveInteger(
            roundId
        );

    const campfire =
        normalizePositiveInteger(
            campfireId
        );

    const question =
        normalizeQuestionIndex(
            questionIndex
        );

    if (
        !round ||
        !campfire
    ) {
        throw new MissingFlameError(
            'Invalid Missing Flame scoring context.',
            'INVALID_MISSING_FLAME_SCORE_CONTEXT',
            400
        );
    }

    return [
        'mission01',
        'missing-flame',
        `r${round}`,
        `q${question + 1}`,
        `c${campfire}`
    ].join(
        ':'
    );
}

function buildVariantSeed({
    roundId,
    roundNumber,
    challengeId
}) {
    const round =
        normalizePositiveInteger(
            roundId
        );

    const number =
        normalizePositiveInteger(
            roundNumber
        );

    const challenge =
        normalizePositiveInteger(
            challengeId
        );

    if (
        !round ||
        !number ||
        !challenge
    ) {
        throw new MissingFlameError(
            'Invalid Missing Flame round seed context.',
            'INVALID_MISSING_FLAME_ROUND_CONTEXT',
            400
        );
    }

    return crypto
        .createHash(
            'sha256'
        )
        .update(
            [
                MISSION_ID,
                ROUND_KEY,
                challenge,
                round,
                number
            ].join(
                '|'
            )
        )
        .digest(
            'hex'
        );
}

function assertMissionRound(
    round
) {
    if (
        !round ||
        typeof round !==
            'object'
    ) {
        throw new MissingFlameError(
            'Missing Flame requires a Challenge round.',
            'MISSING_FLAME_ROUND_REQUIRED',
            400
        );
    }

    if (
        round.game_key !==
        MISSION_GAME_KEY
    ) {
        throw new MissingFlameError(
            'This round is not Mission 01.',
            'MISSION_GAME_KEY_MISMATCH',
            409
        );
    }

    return true;
}

function getQuestionCount() {
    return mission
        .sourceChallenges
        .length;
}

module.exports =
    Object.freeze({
        MISSION_ID,
        MISSION_GAME_KEY,
        ROUND_KEY,
        PULSE_DURATION_MS,
        CORRECT_FIRST_ATTEMPT_POINTS,

        MissingFlameError,

        getQuestionCount,
        getQuestionSpec,
        buildPublicQuestion,
        getPulseState,
        evaluateChoice,
        createScoreEventKey,
        buildVariantSeed,
        assertMissionRound
    });
