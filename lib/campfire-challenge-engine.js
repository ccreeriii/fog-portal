'use strict';

const MIN_CONTROLLERS_PER_TEAM = 3;
const MAX_CONTROLLERS_PER_TEAM = 5;

const ROUND_SETUP = 'setup';
const ROUND_ACTIVE = 'active';
const ROUND_PAUSED = 'paused';
const ROUND_COMPLETED = 'completed';
const ROUND_CANCELLED = 'cancelled';

const ROUND_STATUSES = Object.freeze([
    ROUND_SETUP,
    ROUND_ACTIVE,
    ROUND_PAUSED,
    ROUND_COMPLETED,
    ROUND_CANCELLED
]);

class CampfireChallengeEngineError extends Error {
    constructor(
        message,
        code = 'CAMPFIRE_CHALLENGE_ENGINE_ERROR',
        statusCode = 500
    ) {
        super(message);
        this.name =
            'CampfireChallengeEngineError';
        this.code = code;
        this.statusCode = statusCode;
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
    database,
    sql,
    params = []
) {
    return new Promise(
        (resolve, reject) => {
            database.all(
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
                ? Number(value)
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

function normalizeInteger(
    value,
    minimum,
    maximum
) {
    const number =
        typeof value ===
        'number'
            ? value
            : (
                typeof value ===
                    'string' &&
                /^-?\d+$/.test(
                    value
                )
            )
                ? Number(value)
                : NaN;

    return (
        Number.isSafeInteger(
            number
        ) &&
        number >= minimum &&
        number <= maximum
    )
        ? number
        : null;
}

function normalizeGameKey(
    value
) {
    if (
        typeof value !==
        'string'
    ) {
        return null;
    }

    const gameKey =
        value.trim();

    if (
        gameKey.length < 1 ||
        gameKey.length > 64
    ) {
        return null;
    }

    if (
        !/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(
            gameKey
        )
    ) {
        return null;
    }

    return gameKey;
}

function normalizeDurationMs(
    value
) {
    if (
        value === undefined ||
        value === null ||
        value === ''
    ) {
        return null;
    }

    return normalizeInteger(
        value,
        1000,
        3600000
    );
}

function normalizeEventKey(
    value
) {
    if (
        typeof value !==
        'string'
    ) {
        return null;
    }

    const eventKey =
        value.trim();

    if (
        eventKey.length < 1 ||
        eventKey.length > 120
    ) {
        return null;
    }

    return eventKey;
}

function normalizeActor(
    actor
) {
    return {
        userId:
            normalizePositiveInteger(
                actor &&
                    actor.userId
            ),
        youthId:
            normalizePositiveInteger(
                actor &&
                    actor.youthId
            )
    };
}

function requireManagerActor(
    actor
) {
    const normalized =
        normalizeActor(actor);

    if (!normalized.userId) {
        throw new CampfireChallengeEngineError(
            'A canonical user account is required.',
            'CANONICAL_USER_REQUIRED',
            403
        );
    }

    return normalized;
}

async function ensureCampfireChallengeEngineSchema(
    database
) {
    if (!database) {
        throw new TypeError(
            'A SQLite database is required'
        );
    }

    await run(
        database,
        `CREATE TABLE IF NOT EXISTS
            campfire_challenge_rounds (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                challenge_id INTEGER NOT NULL,
                round_number INTEGER NOT NULL
                    CHECK (round_number > 0),
                game_key TEXT NOT NULL
                    CHECK (
                        length(trim(game_key))
                        BETWEEN 1 AND 64
                    ),
                status TEXT NOT NULL DEFAULT 'setup'
                    CHECK (
                        status IN (
                            'setup',
                            'active',
                            'paused',
                            'completed',
                            'cancelled'
                        )
                    ),
                duration_ms INTEGER
                    CHECK (
                        duration_ms IS NULL
                        OR duration_ms BETWEEN 1000 AND 3600000
                    ),
                started_at_ms INTEGER,
                paused_at_ms INTEGER,
                accumulated_pause_ms INTEGER NOT NULL DEFAULT 0
                    CHECK (accumulated_pause_ms >= 0),
                completed_at_ms INTEGER,
                created_by_user_id INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                UNIQUE (
                    challenge_id,
                    round_number
                ),
                FOREIGN KEY (challenge_id)
                    REFERENCES campfire_challenges(id)
                    ON DELETE CASCADE,
                FOREIGN KEY (created_by_user_id)
                    REFERENCES users(id)
            )`
    );

    await run(
        database,
        `CREATE INDEX IF NOT EXISTS
            idx_campfire_challenge_rounds_challenge
         ON campfire_challenge_rounds (
            challenge_id,
            round_number DESC
         )`
    );

    await run(
        database,
        `CREATE INDEX IF NOT EXISTS
            idx_campfire_challenge_rounds_status
         ON campfire_challenge_rounds (
            status,
            challenge_id
         )`
    );

    await run(
        database,
        `CREATE TABLE IF NOT EXISTS
            campfire_challenge_controller_assignments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                challenge_id INTEGER NOT NULL,
                round_id INTEGER NOT NULL,
                campfire_id INTEGER NOT NULL,
                participant_id INTEGER NOT NULL,
                youth_id INTEGER NOT NULL,
                user_id INTEGER,
                slot_number INTEGER NOT NULL
                    CHECK (
                        slot_number BETWEEN 1 AND 5
                    ),
                assigned_by_user_id INTEGER NOT NULL,
                assigned_at TEXT NOT NULL,
                released_at TEXT,
                last_seen_at_ms INTEGER,
                FOREIGN KEY (challenge_id)
                    REFERENCES campfire_challenges(id)
                    ON DELETE CASCADE,
                FOREIGN KEY (round_id)
                    REFERENCES campfire_challenge_rounds(id)
                    ON DELETE CASCADE,
                FOREIGN KEY (campfire_id)
                    REFERENCES small_groups(id),
                FOREIGN KEY (participant_id)
                    REFERENCES campfire_challenge_participants(id),
                FOREIGN KEY (youth_id)
                    REFERENCES youth(id),
                FOREIGN KEY (user_id)
                    REFERENCES users(id),
                FOREIGN KEY (assigned_by_user_id)
                    REFERENCES users(id)
            )`
    );

    await run(
        database,
        `CREATE UNIQUE INDEX IF NOT EXISTS
            idx_campfire_challenge_controller_active_youth
         ON campfire_challenge_controller_assignments (
            round_id,
            youth_id
         )
         WHERE released_at IS NULL`
    );

    await run(
        database,
        `CREATE UNIQUE INDEX IF NOT EXISTS
            idx_campfire_challenge_controller_active_slot
         ON campfire_challenge_controller_assignments (
            round_id,
            campfire_id,
            slot_number
         )
         WHERE released_at IS NULL`
    );

    await run(
        database,
        `CREATE INDEX IF NOT EXISTS
            idx_campfire_challenge_controller_team
         ON campfire_challenge_controller_assignments (
            round_id,
            campfire_id,
            released_at
         )`
    );

    await run(
        database,
        `CREATE TABLE IF NOT EXISTS
            campfire_challenge_team_scores (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                challenge_id INTEGER NOT NULL,
                round_id INTEGER NOT NULL,
                campfire_id INTEGER NOT NULL,
                score INTEGER NOT NULL DEFAULT 0,
                version INTEGER NOT NULL DEFAULT 0
                    CHECK (version >= 0),
                updated_at TEXT NOT NULL,
                UNIQUE (
                    round_id,
                    campfire_id
                ),
                FOREIGN KEY (challenge_id)
                    REFERENCES campfire_challenges(id)
                    ON DELETE CASCADE,
                FOREIGN KEY (round_id)
                    REFERENCES campfire_challenge_rounds(id)
                    ON DELETE CASCADE,
                FOREIGN KEY (campfire_id)
                    REFERENCES small_groups(id)
            )`
    );

    await run(
        database,
        `CREATE INDEX IF NOT EXISTS
            idx_campfire_challenge_team_scores_challenge
         ON campfire_challenge_team_scores (
            challenge_id,
            round_id,
            campfire_id
         )`
    );

    await run(
        database,
        `CREATE TABLE IF NOT EXISTS
            campfire_challenge_score_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                challenge_id INTEGER NOT NULL,
                round_id INTEGER NOT NULL,
                campfire_id INTEGER NOT NULL,
                controller_assignment_id INTEGER,
                actor_user_id INTEGER,
                actor_youth_id INTEGER,
                event_key TEXT NOT NULL
                    CHECK (
                        length(trim(event_key))
                        BETWEEN 1 AND 120
                    ),
                event_type TEXT NOT NULL
                    CHECK (
                        event_type IN (
                            'controller',
                            'host_adjustment',
                            'system'
                        )
                    ),
                delta INTEGER NOT NULL
                    CHECK (
                        delta BETWEEN -1000000 AND 1000000
                    ),
                resulting_score INTEGER NOT NULL,
                reason TEXT,
                created_at_ms INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                UNIQUE (
                    round_id,
                    event_key
                ),
                FOREIGN KEY (challenge_id)
                    REFERENCES campfire_challenges(id)
                    ON DELETE CASCADE,
                FOREIGN KEY (round_id)
                    REFERENCES campfire_challenge_rounds(id)
                    ON DELETE CASCADE,
                FOREIGN KEY (campfire_id)
                    REFERENCES small_groups(id),
                FOREIGN KEY (controller_assignment_id)
                    REFERENCES campfire_challenge_controller_assignments(id),
                FOREIGN KEY (actor_user_id)
                    REFERENCES users(id),
                FOREIGN KEY (actor_youth_id)
                    REFERENCES youth(id)
            )`
    );

    await run(
        database,
        `CREATE INDEX IF NOT EXISTS
            idx_campfire_challenge_score_events_round
         ON campfire_challenge_score_events (
            round_id,
            id
         )`
    );

    await run(
        database,
        `CREATE INDEX IF NOT EXISTS
            idx_campfire_challenge_score_events_team
         ON campfire_challenge_score_events (
            round_id,
            campfire_id,
            id
         )`
    );
}

function createCampfireChallengeEngineService({
    database,
    now,
    nowMs
}) {
    if (!database) {
        throw new TypeError(
            'A SQLite database is required'
        );
    }

    if (
        typeof now !==
        'function'
    ) {
        throw new TypeError(
            'A timestamp provider is required'
        );
    }

    if (
        typeof nowMs !==
        'function'
    ) {
        throw new TypeError(
            'A millisecond timestamp provider is required'
        );
    }

    let transactionQueue =
        Promise.resolve();

    function serializeTransaction(
        task
    ) {
        const result =
            transactionQueue.then(
                task,
                task
            );

        transactionQueue =
            result.catch(
                () => {}
            );

        return result;
    }

    async function getChallenge(
        challengeId
    ) {
        const id =
            normalizePositiveInteger(
                challengeId
            );

        if (!id) {
            throw new CampfireChallengeEngineError(
                'Invalid Challenge ID.',
                'INVALID_CHALLENGE_ID',
                400
            );
        }

        const challenge =
            await get(
                database,
                `SELECT *
                 FROM campfire_challenges
                 WHERE id = ?`,
                [id]
            );

        if (!challenge) {
            throw new CampfireChallengeEngineError(
                'Challenge not found.',
                'CHALLENGE_NOT_FOUND',
                404
            );
        }

        return challenge;
    }

    async function getRound(
        roundId
    ) {
        const id =
            normalizePositiveInteger(
                roundId
            );

        if (!id) {
            throw new CampfireChallengeEngineError(
                'Invalid round ID.',
                'INVALID_ROUND_ID',
                400
            );
        }

        const round =
            await get(
                database,
                `SELECT *
                 FROM campfire_challenge_rounds
                 WHERE id = ?`,
                [id]
            );

        if (!round) {
            throw new CampfireChallengeEngineError(
                'Round not found.',
                'ROUND_NOT_FOUND',
                404
            );
        }

        return round;
    }

    async function getControllerAssignment(
        assignmentId
    ) {
        const id =
            normalizePositiveInteger(
                assignmentId
            );

        if (!id) {
            throw new CampfireChallengeEngineError(
                'Invalid controller assignment ID.',
                'INVALID_CONTROLLER_ASSIGNMENT_ID',
                400
            );
        }

        const assignment =
            await get(
                database,
                `SELECT *
                 FROM
                    campfire_challenge_controller_assignments
                 WHERE id = ?`,
                [id]
            );

        if (!assignment) {
            throw new CampfireChallengeEngineError(
                'Controller assignment not found.',
                'CONTROLLER_ASSIGNMENT_NOT_FOUND',
                404
            );
        }

        return assignment;
    }

    async function releaseAssignmentAuthority(
        assignment,
        releaseReason
    ) {
        const leaseTable =
            await get(
                database,
                `SELECT 1 AS present
                 FROM sqlite_master
                 WHERE type = 'table'
                   AND name = 'campfire_challenge_controller_leases'`
            );

        if (leaseTable) {
            await run(
                database,
                `UPDATE campfire_challenge_controller_leases
                 SET released_at_ms = ?,
                     released_by_user_id = NULL,
                     release_reason = ?
                 WHERE assignment_id = ?
                   AND released_at_ms IS NULL`,
                [
                    nowMs(),
                    releaseReason,
                    assignment.id
                ]
            );
        }

        await run(
            database,
            `UPDATE campfire_challenge_controller_assignments
             SET released_at = ?
             WHERE id = ?
               AND released_at IS NULL`,
            [
                now(),
                assignment.id
            ]
        );
    }

    async function getChallengeTeams(
        challengeId
    ) {
        return all(
            database,
            `SELECT
                t.campfire_id,
                g.name
             FROM campfire_challenge_teams t
             JOIN small_groups g
               ON g.id = t.campfire_id
             WHERE t.challenge_id = ?
             ORDER BY
                lower(g.name),
                g.id`,
            [challengeId]
        );
    }

    async function createRound(
        challengeId,
        input,
        actor
    ) {
        const manager =
            requireManagerActor(
                actor
            );

        const challenge =
            await getChallenge(
                challengeId
            );

        if (
            challenge.status !==
            'lobby_open'
        ) {
            throw new CampfireChallengeEngineError(
                'A round may only be prepared while the Challenge lobby is open.',
                'LOBBY_NOT_OPEN',
                409
            );
        }

        const gameKey =
            normalizeGameKey(
                input &&
                    input.game_key
            );

        if (!gameKey) {
            throw new CampfireChallengeEngineError(
                'A valid game key is required.',
                'INVALID_GAME_KEY',
                400
            );
        }

        const durationMs =
            normalizeDurationMs(
                input &&
                    input.duration_ms
            );

        if (
            input &&
            input.duration_ms !==
                undefined &&
            input.duration_ms !==
                null &&
            input.duration_ms !==
                '' &&
            durationMs === null
        ) {
            throw new CampfireChallengeEngineError(
                'Round duration must be between 1 second and 60 minutes.',
                'INVALID_ROUND_DURATION',
                400
            );
        }

        return serializeTransaction(
            async () => {
                await run(
                    database,
                    'BEGIN IMMEDIATE'
                );

                try {
                    const existing =
                        await get(
                            database,
                            `SELECT id, status
                             FROM campfire_challenge_rounds
                             WHERE challenge_id = ?
                               AND status IN (
                                    'setup',
                                    'active',
                                    'paused'
                               )
                             ORDER BY
                                round_number DESC
                             LIMIT 1`,
                            [
                                challenge.id
                            ]
                        );

                    if (existing) {
                        throw new CampfireChallengeEngineError(
                            'Finish or cancel the current round before preparing another.',
                            'ROUND_ALREADY_OPEN',
                            409
                        );
                    }

                    const numberRow =
                        await get(
                            database,
                            `SELECT
                                COALESCE(
                                    MAX(round_number),
                                    0
                                ) + 1
                                    AS next_round
                             FROM campfire_challenge_rounds
                             WHERE challenge_id = ?`,
                            [
                                challenge.id
                            ]
                        );

                    const teams =
                        await getChallengeTeams(
                            challenge.id
                        );

                    if (
                        teams.length < 2 ||
                        teams.length > 5
                    ) {
                        throw new CampfireChallengeEngineError(
                            'A Challenge round requires 2–5 participating Campfires.',
                            'INVALID_CHALLENGE_TEAM_COUNT',
                            409
                        );
                    }

                    const timestamp =
                        now();

                    const created =
                        await run(
                            database,
                            `INSERT INTO
                                campfire_challenge_rounds (
                                    challenge_id,
                                    round_number,
                                    game_key,
                                    status,
                                    duration_ms,
                                    created_by_user_id,
                                    created_at,
                                    updated_at
                                )
                             VALUES (
                                ?, ?, ?, ?, ?, ?, ?, ?
                             )`,
                            [
                                challenge.id,
                                Number(
                                    numberRow.next_round
                                ),
                                gameKey,
                                ROUND_SETUP,
                                durationMs,
                                manager.userId,
                                timestamp,
                                timestamp
                            ]
                        );

                    for (
                        const team
                        of teams
                    ) {
                        await run(
                            database,
                            `INSERT INTO
                                campfire_challenge_team_scores (
                                    challenge_id,
                                    round_id,
                                    campfire_id,
                                    score,
                                    version,
                                    updated_at
                                )
                             VALUES (?, ?, ?, 0, 0, ?)`,
                            [
                                challenge.id,
                                created.lastID,
                                team.campfire_id,
                                timestamp
                            ]
                        );
                    }

                    await run(
                        database,
                        `UPDATE
                            campfire_challenges
                         SET updated_at = ?
                         WHERE id = ?`,
                        [
                            timestamp,
                            challenge.id
                        ]
                    );

                    await run(
                        database,
                        'COMMIT'
                    );

                    return getSnapshot(
                        challenge.id
                    );
                } catch (error) {
                    await run(
                        database,
                        'ROLLBACK'
                    ).catch(
                        () => {}
                    );

                    throw error;
                }
            }
        );
    }

    async function assignController(
        roundId,
        input,
        actor
    ) {
        const manager =
            requireManagerActor(
                actor
            );

        const round =
            await getRound(
                roundId
            );

        if (
            round.status !==
            ROUND_SETUP
        ) {
            throw new CampfireChallengeEngineError(
                'Controller assignments may only change before the round starts.',
                'ROUND_ASSIGNMENTS_LOCKED',
                409
            );
        }

        const campfireId =
            normalizePositiveInteger(
                input &&
                    input.campfire_id
            );

        const youthId =
            normalizePositiveInteger(
                input &&
                    input.youth_id
            );

        if (
            !campfireId ||
            !youthId
        ) {
            throw new CampfireChallengeEngineError(
                'A valid Campfire and member are required.',
                'INVALID_CONTROLLER_ASSIGNMENT',
                400
            );
        }

        let slotNumber =
            input &&
            input.slot_number !==
                undefined &&
            input.slot_number !==
                null &&
            input.slot_number !==
                ''
                ? normalizeInteger(
                    input.slot_number,
                    1,
                    MAX_CONTROLLERS_PER_TEAM
                )
                : null;

        if (
            input &&
            input.slot_number !==
                undefined &&
            input.slot_number !==
                null &&
            input.slot_number !==
                '' &&
            slotNumber === null
        ) {
            throw new CampfireChallengeEngineError(
                'Controller slot must be between 1 and 5.',
                'INVALID_CONTROLLER_SLOT',
                400
            );
        }

        return serializeTransaction(
            async () => {
                await run(
                    database,
                    'BEGIN IMMEDIATE'
                );

                try {
                    const team =
                        await get(
                            database,
                            `SELECT
                                t.campfire_id
                             FROM campfire_challenge_teams t
                             WHERE t.challenge_id = ?
                               AND t.campfire_id = ?`,
                            [
                                round.challenge_id,
                                campfireId
                            ]
                        );

                    if (!team) {
                        throw new CampfireChallengeEngineError(
                            'The selected Campfire is not participating in this Challenge.',
                            'CAMPFIRE_NOT_IN_CHALLENGE',
                            400
                        );
                    }

                    const participant =
                        await get(
                            database,
                            `SELECT
                                p.id,
                                p.user_id,
                                p.youth_id,
                                p.campfire_id
                             FROM campfire_challenge_participants p
                             WHERE p.challenge_id = ?
                               AND p.youth_id = ?
                               AND p.campfire_id = ?
                               AND p.left_at IS NULL`,
                            [
                                round.challenge_id,
                                youthId,
                                campfireId
                            ]
                        );

                    if (!participant) {
                        throw new CampfireChallengeEngineError(
                            'Controllers must be active lobby participants representing that Campfire.',
                            'CONTROLLER_NOT_ACTIVE_PARTICIPANT',
                            409
                        );
                    }

                    const existing =
                        await get(
                            database,
                            `SELECT id
                             FROM campfire_challenge_controller_assignments
                             WHERE round_id = ?
                               AND youth_id = ?
                               AND released_at IS NULL`,
                            [
                                round.id,
                                youthId
                            ]
                        );

                    if (existing) {
                        throw new CampfireChallengeEngineError(
                            'This member is already assigned as a controller for this round.',
                            'CONTROLLER_ALREADY_ASSIGNED',
                            409
                        );
                    }

                    const activeAssignments =
                        await all(
                            database,
                            `SELECT
                                slot_number
                             FROM campfire_challenge_controller_assignments
                             WHERE round_id = ?
                               AND campfire_id = ?
                               AND released_at IS NULL
                             ORDER BY slot_number`,
                            [
                                round.id,
                                campfireId
                            ]
                        );

                    if (
                        activeAssignments.length >=
                        MAX_CONTROLLERS_PER_TEAM
                    ) {
                        throw new CampfireChallengeEngineError(
                            'This Campfire already has the maximum of 5 controllers.',
                            'MAX_CONTROLLERS_REACHED',
                            409
                        );
                    }

                    const occupied =
                        new Set(
                            activeAssignments.map(
                                assignment =>
                                    Number(
                                        assignment.slot_number
                                    )
                            )
                        );

                    if (
                        slotNumber === null
                    ) {
                        for (
                            let slot = 1;
                            slot <=
                                MAX_CONTROLLERS_PER_TEAM;
                            slot += 1
                        ) {
                            if (
                                !occupied.has(
                                    slot
                                )
                            ) {
                                slotNumber =
                                    slot;
                                break;
                            }
                        }
                    } else if (
                        occupied.has(
                            slotNumber
                        )
                    ) {
                        throw new CampfireChallengeEngineError(
                            'That controller slot is already occupied.',
                            'CONTROLLER_SLOT_OCCUPIED',
                            409
                        );
                    }

                    const timestamp =
                        now();

                    const created =
                        await run(
                            database,
                            `INSERT INTO
                                campfire_challenge_controller_assignments (
                                    challenge_id,
                                    round_id,
                                    campfire_id,
                                    participant_id,
                                    youth_id,
                                    user_id,
                                    slot_number,
                                    assigned_by_user_id,
                                    assigned_at,
                                    last_seen_at_ms
                                )
                             VALUES (
                                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
                             )`,
                            [
                                round.challenge_id,
                                round.id,
                                campfireId,
                                participant.id,
                                participant.youth_id,
                                participant.user_id,
                                slotNumber,
                                manager.userId,
                                timestamp,
                                nowMs()
                            ]
                        );

                    await run(
                        database,
                        'COMMIT'
                    );

                    return {
                        assignment_id:
                            created.lastID,
                        snapshot:
                            await getSnapshot(
                                round.challenge_id
                            )
                    };
                } catch (error) {
                    await run(
                        database,
                        'ROLLBACK'
                    ).catch(
                        () => {}
                    );

                    throw error;
                }
            }
        );
    }

    async function claimController(
        roundId,
        actor
    ) {
        const normalized =
            normalizeActor(
                actor
            );

        if (
            !normalized.userId ||
            !normalized.youthId
        ) {
            throw new CampfireChallengeEngineError(
                'A linked member account is required to claim a controller slot.',
                'MEMBER_ACCOUNT_REQUIRED',
                403
            );
        }

        const round =
            await getRound(
                roundId
            );

        if (
            round.status !==
            ROUND_SETUP
        ) {
            throw new CampfireChallengeEngineError(
                'Controller slots may only be claimed before the round starts.',
                'ROUND_ASSIGNMENTS_LOCKED',
                409
            );
        }

        return serializeTransaction(
            async () => {
                await run(
                    database,
                    'BEGIN IMMEDIATE'
                );

                try {
                    const participant =
                        await get(
                            database,
                            `SELECT
                                id,
                                challenge_id,
                                youth_id,
                                user_id,
                                campfire_id
                             FROM
                                campfire_challenge_participants
                             WHERE
                                challenge_id = ?
                                AND
                                youth_id = ?
                                AND
                                left_at IS NULL`,
                            [
                                round.challenge_id,
                                normalized.youthId
                            ]
                        );

                    if (!participant) {
                        throw new CampfireChallengeEngineError(
                            'Only an active Challenge participant may claim a controller slot.',
                            'CONTROLLER_NOT_ACTIVE_PARTICIPANT',
                            409
                        );
                    }

                    if (
                        participant.user_id !==
                            null &&
                        participant.user_id !==
                            undefined &&
                        Number(
                            participant.user_id
                        ) !==
                            normalized.userId
                    ) {
                        throw new CampfireChallengeEngineError(
                            'This Challenge participant belongs to another user account.',
                            'CONTROLLER_USER_MISMATCH',
                            403
                        );
                    }

                    const team =
                        await get(
                            database,
                            `SELECT
                                id
                             FROM
                                campfire_challenge_teams
                             WHERE
                                challenge_id = ?
                                AND
                                campfire_id = ?`,
                            [
                                round.challenge_id,
                                participant.campfire_id
                            ]
                        );

                    if (!team) {
                        throw new CampfireChallengeEngineError(
                            'Your Campfire is not participating in this Challenge.',
                            'CAMPFIRE_NOT_IN_CHALLENGE',
                            409
                        );
                    }

                    const existing =
                        await get(
                            database,
                            `SELECT *
                             FROM
                                campfire_challenge_controller_assignments
                             WHERE
                                round_id = ?
                                AND
                                youth_id = ?
                                AND
                                released_at IS NULL`,
                            [
                                round.id,
                                normalized.youthId
                            ]
                        );

                    if (existing) {
                        if (
                            Number(existing.challenge_id) !==
                                Number(participant.challenge_id) ||
                            Number(existing.participant_id) !==
                                Number(participant.id) ||
                            Number(existing.campfire_id) !==
                                Number(participant.campfire_id)
                        ) {
                            await releaseAssignmentAuthority(
                                existing,
                                'campfire_changed'
                            );
                        } else {
                            await run(
                                database,
                                'COMMIT'
                            );

                            return {
                                already_assigned:
                                    true,

                                assignment_id:
                                    existing.id,

                                slot_number:
                                    existing.slot_number,

                                campfire_id:
                                    existing.campfire_id,

                                snapshot:
                                    await getSnapshot(
                                        round.challenge_id
                                    )
                            };
                        }
                    }

                    const assignments =
                        await all(
                            database,
                            `SELECT
                                slot_number
                             FROM
                                campfire_challenge_controller_assignments
                             WHERE
                                round_id = ?
                                AND
                                campfire_id = ?
                                AND
                                released_at IS NULL
                             ORDER BY
                                slot_number`,
                            [
                                round.id,
                                participant.campfire_id
                            ]
                        );

                    if (
                        assignments.length >=
                        MAX_CONTROLLERS_PER_TEAM
                    ) {
                        throw new CampfireChallengeEngineError(
                            'Your Campfire already has the maximum of 5 controllers.',
                            'MAX_CONTROLLERS_REACHED',
                            409
                        );
                    }

                    const occupied =
                        new Set(
                            assignments.map(
                                assignment =>
                                    Number(
                                        assignment.slot_number
                                    )
                            )
                        );

                    let slotNumber =
                        null;

                    for (
                        let slot = 1;
                        slot <=
                            MAX_CONTROLLERS_PER_TEAM;
                        slot += 1
                    ) {
                        if (
                            !occupied.has(
                                slot
                            )
                        ) {
                            slotNumber =
                                slot;

                            break;
                        }
                    }

                    if (!slotNumber) {
                        throw new CampfireChallengeEngineError(
                            'No controller slot is available.',
                            'NO_CONTROLLER_SLOT_AVAILABLE',
                            409
                        );
                    }

                    const timestamp =
                        now();

                    const created =
                        await run(
                            database,
                            `INSERT INTO
                                campfire_challenge_controller_assignments (
                                    challenge_id,
                                    round_id,
                                    campfire_id,
                                    participant_id,
                                    youth_id,
                                    user_id,
                                    slot_number,
                                    assigned_by_user_id,
                                    assigned_at,
                                    last_seen_at_ms
                                )
                             VALUES (
                                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
                             )`,
                            [
                                round.challenge_id,
                                round.id,
                                participant.campfire_id,
                                participant.id,
                                participant.youth_id,
                                normalized.userId,
                                slotNumber,
                                normalized.userId,
                                timestamp,
                                nowMs()
                            ]
                        );

                    await run(
                        database,
                        'COMMIT'
                    );

                    return {
                        already_assigned:
                            false,

                        assignment_id:
                            created.lastID,

                        slot_number:
                            slotNumber,

                        campfire_id:
                            participant.campfire_id,

                        snapshot:
                            await getSnapshot(
                                round.challenge_id
                            )
                    };
                } catch (error) {
                    await run(
                        database,
                        'ROLLBACK'
                    ).catch(
                        () => {}
                    );

                    throw error;
                }
            }
        );
    }

    async function releaseController(
        assignmentId,
        actor
    ) {
        requireManagerActor(
            actor
        );

        const id =
            normalizePositiveInteger(
                assignmentId
            );

        if (!id) {
            throw new CampfireChallengeEngineError(
                'Invalid controller assignment ID.',
                'INVALID_CONTROLLER_ASSIGNMENT_ID',
                400
            );
        }

        return serializeTransaction(
            async () => {
                await run(
                    database,
                    'BEGIN IMMEDIATE'
                );

                try {
                    const assignment =
                        await get(
                            database,
                            `SELECT
                                a.*,
                                r.status AS round_status
                             FROM
                                campfire_challenge_controller_assignments a
                             JOIN
                                campfire_challenge_rounds r
                               ON r.id = a.round_id
                             WHERE a.id = ?
                               AND a.released_at IS NULL`,
                            [id]
                        );

                    if (!assignment) {
                        throw new CampfireChallengeEngineError(
                            'Active controller assignment not found.',
                            'CONTROLLER_ASSIGNMENT_NOT_FOUND',
                            404
                        );
                    }

                    if (
                        assignment.round_status !==
                        ROUND_SETUP
                    ) {
                        throw new CampfireChallengeEngineError(
                            'Controller assignments are locked after the round starts.',
                            'ROUND_ASSIGNMENTS_LOCKED',
                            409
                        );
                    }

                    await run(
                        database,
                        `UPDATE
                            campfire_challenge_controller_assignments
                         SET released_at = ?
                         WHERE id = ?`,
                        [
                            now(),
                            assignment.id
                        ]
                    );

                    await run(
                        database,
                        'COMMIT'
                    );

                    return getSnapshot(
                        assignment.challenge_id
                    );
                } catch (error) {
                    await run(
                        database,
                        'ROLLBACK'
                    ).catch(
                        () => {}
                    );

                    throw error;
                }
            }
        );
    }

    async function releaseOwnController(
        roundId,
        actor
    ) {
        const normalized =
            normalizeActor(
                actor
            );

        if (
            !normalized.userId ||
            !normalized.youthId
        ) {
            throw new CampfireChallengeEngineError(
                'A linked member account is required.',
                'MEMBER_ACCOUNT_REQUIRED',
                403
            );
        }

        const round =
            await getRound(
                roundId
            );

        if (
            round.status !==
            ROUND_SETUP
        ) {
            throw new CampfireChallengeEngineError(
                'Controller assignments are locked after the round starts.',
                'ROUND_ASSIGNMENTS_LOCKED',
                409
            );
        }

        return serializeTransaction(
            async () => {
                await run(
                    database,
                    'BEGIN IMMEDIATE'
                );

                try {
                    const assignment =
                        await get(
                            database,
                            `SELECT *
                             FROM
                                campfire_challenge_controller_assignments
                             WHERE
                                round_id = ?
                                AND
                                youth_id = ?
                                AND
                                released_at IS NULL`,
                            [
                                round.id,
                                normalized.youthId
                            ]
                        );

                    if (!assignment) {
                        await run(
                            database,
                            'COMMIT'
                        );

                        return {
                            released:
                                false,

                            snapshot:
                                await getSnapshot(
                                    round.challenge_id
                                )
                        };
                    }

                    if (
                        assignment.user_id !==
                            null &&
                        assignment.user_id !==
                            undefined &&
                        Number(
                            assignment.user_id
                        ) !==
                            normalized.userId
                    ) {
                        throw new CampfireChallengeEngineError(
                            'This controller assignment belongs to another user account.',
                            'CONTROLLER_IDENTITY_MISMATCH',
                            403
                        );
                    }

                    await run(
                        database,
                        `UPDATE
                            campfire_challenge_controller_assignments
                         SET
                            released_at = ?
                         WHERE id = ?`,
                        [
                            now(),
                            assignment.id
                        ]
                    );

                    await run(
                        database,
                        'COMMIT'
                    );

                    return {
                        released:
                            true,

                        assignment_id:
                            assignment.id,

                        snapshot:
                            await getSnapshot(
                                round.challenge_id
                            )
                    };
                } catch (error) {
                    await run(
                        database,
                        'ROLLBACK'
                    ).catch(
                        () => {}
                    );

                    throw error;
                }
            }
        );
    }

    async function getControllerCounts(
        round
    ) {
        return all(
            database,
            `SELECT
                t.campfire_id,
                g.name,
                COUNT(a.id)
                    AS controller_count
             FROM
                campfire_challenge_teams t
             JOIN
                small_groups g
               ON g.id = t.campfire_id
             LEFT JOIN
                campfire_challenge_controller_assignments a
               ON a.round_id = ?
              AND a.campfire_id =
                    t.campfire_id
              AND a.released_at IS NULL
              AND EXISTS (
                    SELECT 1
                    FROM
                        campfire_challenge_participants p
                    WHERE
                        p.id =
                            a.participant_id
                        AND p.challenge_id =
                            a.challenge_id
                        AND p.youth_id =
                            a.youth_id
                        AND p.campfire_id =
                            a.campfire_id
                        AND
                            p.left_at IS NULL
              )
             WHERE
                t.challenge_id = ?
             GROUP BY
                t.campfire_id,
                g.name
             ORDER BY
                lower(g.name),
                g.id`,
            [
                round.id,
                round.challenge_id
            ]
        );
    }

    async function startRound(
        roundId,
        actor
    ) {
        requireManagerActor(
            actor
        );

        return serializeTransaction(
            async () => {
                await run(
                    database,
                    'BEGIN IMMEDIATE'
                );

                try {
                    const round =
                        await getRound(
                            roundId
                        );

                    if (
                        round.status !==
                        ROUND_SETUP
                    ) {
                        throw new CampfireChallengeEngineError(
                            'Only a setup round may be started.',
                            'ROUND_NOT_STARTABLE',
                            409
                        );
                    }

                    const counts =
                        await getControllerCounts(
                            round
                        );

                    for (
                        const team
                        of counts
                    ) {
                        const count =
                            Number(
                                team.controller_count
                            );

                        if (
                            count <
                                MIN_CONTROLLERS_PER_TEAM ||
                            count >
                                MAX_CONTROLLERS_PER_TEAM
                        ) {
                            throw new CampfireChallengeEngineError(
                                `${team.name} must have 3–5 controllers before the round starts.`,
                                'INVALID_CONTROLLER_COUNT',
                                409
                            );
                        }
                    }

                    const timestamp =
                        now();

                    const startedAtMs =
                        nowMs();

                    await run(
                        database,
                        `UPDATE
                            campfire_challenge_rounds
                         SET
                            status = ?,
                            started_at_ms = ?,
                            paused_at_ms = NULL,
                            accumulated_pause_ms = 0,
                            completed_at_ms = NULL,
                            updated_at = ?
                         WHERE id = ?`,
                        [
                            ROUND_ACTIVE,
                            startedAtMs,
                            timestamp,
                            round.id
                        ]
                    );

                    await run(
                        database,
                        'COMMIT'
                    );

                    return getSnapshot(
                        round.challenge_id
                    );
                } catch (error) {
                    await run(
                        database,
                        'ROLLBACK'
                    ).catch(
                        () => {}
                    );

                    throw error;
                }
            }
        );
    }

    async function pauseRound(
        roundId,
        actor
    ) {
        requireManagerActor(
            actor
        );

        const round =
            await getRound(
                roundId
            );

        if (
            round.status !==
            ROUND_ACTIVE
        ) {
            throw new CampfireChallengeEngineError(
                'Only an active round may be paused.',
                'ROUND_NOT_PAUSABLE',
                409
            );
        }

        await run(
            database,
            `UPDATE
                campfire_challenge_rounds
             SET
                status = ?,
                paused_at_ms = ?,
                updated_at = ?
             WHERE id = ?`,
            [
                ROUND_PAUSED,
                nowMs(),
                now(),
                round.id
            ]
        );

        return getSnapshot(
            round.challenge_id
        );
    }

    async function resumeRound(
        roundId,
        actor
    ) {
        requireManagerActor(
            actor
        );

        const round =
            await getRound(
                roundId
            );

        if (
            round.status !==
            ROUND_PAUSED ||
            !Number.isFinite(
                Number(
                    round.paused_at_ms
                )
            )
        ) {
            throw new CampfireChallengeEngineError(
                'Only a paused round may be resumed.',
                'ROUND_NOT_RESUMABLE',
                409
            );
        }

        const currentMs =
            nowMs();

        const additionalPause =
            Math.max(
                0,
                currentMs -
                    Number(
                        round.paused_at_ms
                    )
            );

        await run(
            database,
            `UPDATE
                campfire_challenge_rounds
             SET
                status = ?,
                accumulated_pause_ms =
                    accumulated_pause_ms + ?,
                paused_at_ms = NULL,
                updated_at = ?
             WHERE id = ?`,
            [
                ROUND_ACTIVE,
                additionalPause,
                now(),
                round.id
            ]
        );

        return getSnapshot(
            round.challenge_id
        );
    }

    async function completeRound(
        roundId,
        actor
    ) {
        requireManagerActor(
            actor
        );

        const round =
            await getRound(
                roundId
            );

        if (
            ![
                ROUND_ACTIVE,
                ROUND_PAUSED
            ].includes(
                round.status
            )
        ) {
            throw new CampfireChallengeEngineError(
                'Only an active or paused round may be completed.',
                'ROUND_NOT_COMPLETABLE',
                409
            );
        }

        const currentMs =
            nowMs();

        let additionalPause = 0;

        if (
            round.status ===
                ROUND_PAUSED &&
            Number.isFinite(
                Number(
                    round.paused_at_ms
                )
            )
        ) {
            additionalPause =
                Math.max(
                    0,
                    currentMs -
                        Number(
                            round.paused_at_ms
                        )
                );
        }

        await run(
            database,
            `UPDATE
                campfire_challenge_rounds
             SET
                status = ?,
                accumulated_pause_ms =
                    accumulated_pause_ms + ?,
                paused_at_ms = NULL,
                completed_at_ms = ?,
                updated_at = ?
             WHERE id = ?`,
            [
                ROUND_COMPLETED,
                additionalPause,
                currentMs,
                now(),
                round.id
            ]
        );

        return getSnapshot(
            round.challenge_id
        );
    }

    async function applyControllerScore(
        roundId,
        input,
        actor
    ) {
        const normalizedActor =
            normalizeActor(
                actor
            );

        if (
            !normalizedActor.youthId
        ) {
            throw new CampfireChallengeEngineError(
                'A linked member account is required to control a game.',
                'MEMBER_ACCOUNT_REQUIRED',
                403
            );
        }

        const assignmentId =
            normalizePositiveInteger(
                input &&
                    input.assignment_id
            );

        const eventKey =
            normalizeEventKey(
                input &&
                    input.event_key
            );

        const delta =
            normalizeInteger(
                input &&
                    input.delta,
                -1000000,
                1000000
            );

        if (
            !assignmentId ||
            !eventKey ||
            delta === null
        ) {
            throw new CampfireChallengeEngineError(
                'Invalid controller score event.',
                'INVALID_SCORE_EVENT',
                400
            );
        }

        return serializeTransaction(
            async () => {
                await run(
                    database,
                    'BEGIN IMMEDIATE'
                );

                try {
                    const round =
                        await getRound(
                            roundId
                        );

                    if (
                        round.status !==
                        ROUND_ACTIVE
                    ) {
                        throw new CampfireChallengeEngineError(
                            'Scores may only change while the round is active.',
                            'ROUND_NOT_ACTIVE',
                            409
                        );
                    }

                    const assignment =
                        await get(
                            database,
                            `SELECT
                                a.*
                             FROM
                                campfire_challenge_controller_assignments a
                             JOIN
                                campfire_challenge_participants p
                               ON p.id =
                                    a.participant_id
                              AND p.left_at IS NULL
                             WHERE
                                a.id = ?
                                AND
                                a.round_id = ?
                                AND
                                a.released_at IS NULL`,
                            [
                                assignmentId,
                                round.id
                            ]
                        );

                    if (!assignment) {
                        throw new CampfireChallengeEngineError(
                            'Active controller assignment not found.',
                            'CONTROLLER_ASSIGNMENT_NOT_FOUND',
                            404
                        );
                    }

                    if (
                        Number(
                            assignment.youth_id
                        ) !==
                        normalizedActor.youthId
                    ) {
                        throw new CampfireChallengeEngineError(
                            'This controller assignment belongs to another member.',
                            'CONTROLLER_IDENTITY_MISMATCH',
                            403
                        );
                    }

                    const duplicate =
                        await get(
                            database,
                            `SELECT
                                id,
                                resulting_score
                             FROM
                                campfire_challenge_score_events
                             WHERE round_id = ?
                               AND event_key = ?`,
                            [
                                round.id,
                                eventKey
                            ]
                        );

                    if (duplicate) {
                        await run(
                            database,
                            'COMMIT'
                        );

                        return {
                            duplicate:
                                true,
                            event_id:
                                duplicate.id,
                            resulting_score:
                                duplicate.resulting_score,
                            snapshot:
                                await getSnapshot(
                                    round.challenge_id
                                )
                        };
                    }

                    const score =
                        await get(
                            database,
                            `SELECT *
                             FROM
                                campfire_challenge_team_scores
                             WHERE round_id = ?
                               AND campfire_id = ?`,
                            [
                                round.id,
                                assignment.campfire_id
                            ]
                        );

                    if (!score) {
                        throw new CampfireChallengeEngineError(
                            'Team score state is missing.',
                            'TEAM_SCORE_STATE_MISSING',
                            500
                        );
                    }

                    const resultingScore =
                        Number(
                            score.score
                        ) +
                        delta;

                    const timestamp =
                        now();

                    const timestampMs =
                        nowMs();

                    await run(
                        database,
                        `UPDATE
                            campfire_challenge_team_scores
                         SET
                            score = ?,
                            version =
                                version + 1,
                            updated_at = ?
                         WHERE id = ?`,
                        [
                            resultingScore,
                            timestamp,
                            score.id
                        ]
                    );

                    const created =
                        await run(
                            database,
                            `INSERT INTO
                                campfire_challenge_score_events (
                                    challenge_id,
                                    round_id,
                                    campfire_id,
                                    controller_assignment_id,
                                    actor_user_id,
                                    actor_youth_id,
                                    event_key,
                                    event_type,
                                    delta,
                                    resulting_score,
                                    created_at_ms,
                                    created_at
                                )
                             VALUES (
                                ?, ?, ?, ?, ?, ?, ?,
                                'controller',
                                ?, ?, ?, ?
                             )`,
                            [
                                round.challenge_id,
                                round.id,
                                assignment.campfire_id,
                                assignment.id,
                                normalizedActor.userId,
                                normalizedActor.youthId,
                                eventKey,
                                delta,
                                resultingScore,
                                timestampMs,
                                timestamp
                            ]
                        );

                    await run(
                        database,
                        `UPDATE
                            campfire_challenge_controller_assignments
                         SET
                            last_seen_at_ms = ?
                         WHERE id = ?`,
                        [
                            timestampMs,
                            assignment.id
                        ]
                    );

                    await run(
                        database,
                        'COMMIT'
                    );

                    return {
                        duplicate:
                            false,
                        event_id:
                            created.lastID,
                        resulting_score:
                            resultingScore,
                        snapshot:
                            await getSnapshot(
                                round.challenge_id
                            )
                    };
                } catch (error) {
                    await run(
                        database,
                        'ROLLBACK'
                    ).catch(
                        () => {}
                    );

                    throw error;
                }
            }
        );
    }

    function decorateRound(
        round
    ) {
        if (!round) {
            return null;
        }

        const startedAt =
            Number(
                round.started_at_ms
            );

        const pauseTotal =
            Number(
                round.accumulated_pause_ms ||
                0
            );

        let elapsedMs = 0;

        if (
            Number.isFinite(
                startedAt
            ) &&
            startedAt > 0
        ) {
            let referenceMs;

            if (
                round.status ===
                    ROUND_PAUSED &&
                Number.isFinite(
                    Number(
                        round.paused_at_ms
                    )
                )
            ) {
                referenceMs =
                    Number(
                        round.paused_at_ms
                    );
            } else if (
                round.status ===
                    ROUND_COMPLETED &&
                Number.isFinite(
                    Number(
                        round.completed_at_ms
                    )
                )
            ) {
                referenceMs =
                    Number(
                        round.completed_at_ms
                    );
            } else {
                referenceMs =
                    nowMs();
            }

            elapsedMs =
                Math.max(
                    0,
                    referenceMs -
                        startedAt -
                        pauseTotal
                );
        }

        const duration =
            round.duration_ms ===
                null ||
            round.duration_ms ===
                undefined
                ? null
                : Number(
                    round.duration_ms
                );

        return {
            ...round,
            elapsed_ms:
                elapsedMs,
            remaining_ms:
                duration === null
                    ? null
                    : Math.max(
                        0,
                        duration -
                            elapsedMs
                    )
        };
    }

    async function getSnapshot(
        challengeId
    ) {
        const challenge =
            await getChallenge(
                challengeId
            );

        const round =
            await get(
                database,
                `SELECT *
                 FROM
                    campfire_challenge_rounds
                 WHERE challenge_id = ?
                 ORDER BY
                    round_number DESC,
                    id DESC
                 LIMIT 1`,
                [
                    challenge.id
                ]
            );

        const teams =
            await all(
                database,
                `SELECT
                    t.campfire_id,
                    g.name,
                    COALESCE(s.score, 0)
                        AS score,
                    COALESCE(s.version, 0)
                        AS score_version,
                    COUNT(a.id)
                        AS controller_count
                 FROM
                    campfire_challenge_teams t
                 JOIN
                    small_groups g
                   ON g.id =
                        t.campfire_id
                 LEFT JOIN
                    campfire_challenge_team_scores s
                   ON s.round_id = ?
                  AND s.campfire_id =
                        t.campfire_id
                 LEFT JOIN
                    campfire_challenge_controller_assignments a
                   ON a.round_id = ?
                  AND a.campfire_id =
                        t.campfire_id
                  AND a.released_at
                        IS NULL
                  AND EXISTS (
                        SELECT 1
                        FROM
                            campfire_challenge_participants p
                        WHERE
                            p.id =
                                a.participant_id
                            AND p.challenge_id =
                                a.challenge_id
                            AND p.youth_id =
                                a.youth_id
                            AND p.campfire_id =
                                a.campfire_id
                            AND
                            p.left_at IS NULL
                  )
                 WHERE
                    t.challenge_id = ?
                 GROUP BY
                    t.campfire_id,
                    g.name,
                    s.score,
                    s.version
                 ORDER BY
                    lower(g.name),
                    g.id`,
                [
                    round
                        ? round.id
                        : -1,
                    round
                        ? round.id
                        : -1,
                    challenge.id
                ]
            );

        const controllers =
            round
                ? await all(
                    database,
                    `SELECT
                        a.id,
                        a.round_id,
                        a.campfire_id,
                        a.participant_id,
                        a.youth_id,
                        a.user_id,
                        a.slot_number,
                        a.assigned_at,
                        a.last_seen_at_ms,
                        y.name,
                        y.profile_picture,
                        g.name
                            AS campfire_name
                     FROM
                        campfire_challenge_controller_assignments a
                     JOIN
                        youth y
                       ON y.id =
                            a.youth_id
                     JOIN
                        small_groups g
                       ON g.id =
                            a.campfire_id
                     WHERE
                        a.round_id = ?
                        AND
                        a.released_at
                            IS NULL
                        AND EXISTS (
                            SELECT 1
                            FROM
                                campfire_challenge_participants p
                            WHERE
                                p.id =
                                    a.participant_id
                                AND p.challenge_id =
                                    a.challenge_id
                                AND p.youth_id =
                                    a.youth_id
                                AND p.campfire_id =
                                    a.campfire_id
                                AND
                                p.left_at IS NULL
                        )
                     ORDER BY
                        lower(g.name),
                        a.slot_number,
                        lower(y.name)`,
                    [
                        round.id
                    ]
                )
                : [];

        return {
            challenge,
            round:
                decorateRound(
                    round
                ),
            teams:
                teams.map(
                    team => ({
                        ...team,
                        score:
                            Number(
                                team.score
                            ),
                        score_version:
                            Number(
                                team.score_version
                            ),
                        controller_count:
                            Number(
                                team.controller_count
                            )
                    })
                ),
            controllers,
            controller_limits: {
                minimum:
                    MIN_CONTROLLERS_PER_TEAM,
                maximum:
                    MAX_CONTROLLERS_PER_TEAM
            },
            generated_at_ms:
                nowMs()
        };
    }

    return Object.freeze({
        createRound,
        claimController,
        assignController,
        releaseController,
        releaseOwnController,
        startRound,
        pauseRound,
        resumeRound,
        completeRound,
        applyControllerScore,
        getSnapshot,
        getRound,
        getControllerAssignment
    });
}

module.exports = Object.freeze({
    MIN_CONTROLLERS_PER_TEAM,
    MAX_CONTROLLERS_PER_TEAM,

    ROUND_SETUP,
    ROUND_ACTIVE,
    ROUND_PAUSED,
    ROUND_COMPLETED,
    ROUND_CANCELLED,
    ROUND_STATUSES,

    CampfireChallengeEngineError,

    normalizePositiveInteger,
    normalizeInteger,
    normalizeGameKey,
    normalizeDurationMs,
    normalizeEventKey,

    ensureCampfireChallengeEngineSchema,
    createCampfireChallengeEngineService
});
