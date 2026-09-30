'use strict';

const crypto =
    require('node:crypto');

const CONTROLLER_LEASE_TTL_MS =
    30 * 1000;

const MIN_DEVICE_ID_LENGTH =
    16;

const MAX_DEVICE_ID_LENGTH =
    128;

const LEASABLE_ROUND_STATUSES =
    Object.freeze([
        'setup',
        'active',
        'paused'
    ]);

class CampfireChallengeDeviceLeaseError
    extends Error {
    constructor(
        message,
        code =
            'CAMPFIRE_CHALLENGE_DEVICE_LEASE_ERROR',
        statusCode = 500
    ) {
        super(message);

        this.name =
            'CampfireChallengeDeviceLeaseError';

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

function normalizeDeviceId(
    value
) {
    if (
        typeof value !==
        'string'
    ) {
        return null;
    }

    const deviceId =
        value.trim();

    if (
        deviceId.length <
            MIN_DEVICE_ID_LENGTH ||
        deviceId.length >
            MAX_DEVICE_ID_LENGTH
    ) {
        return null;
    }

    if (
        !/^[A-Za-z0-9._:-]+$/.test(
            deviceId
        )
    ) {
        return null;
    }

    return deviceId;
}

function normalizeLeaseToken(
    value
) {
    if (
        typeof value !==
        'string'
    ) {
        return null;
    }

    const token =
        value.trim();

    if (
        token.length < 32 ||
        token.length > 256
    ) {
        return null;
    }

    if (
        !/^[A-Za-z0-9_-]+$/.test(
            token
        )
    ) {
        return null;
    }

    return token;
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

function generateLeaseToken() {
    return crypto
        .randomBytes(
            32
        )
        .toString(
            'base64url'
        );
}

function hashLeaseToken(
    token
) {
    return crypto
        .createHash(
            'sha256'
        )
        .update(
            token,
            'utf8'
        )
        .digest(
            'hex'
        );
}

function tokenMatches(
    token,
    storedHash
) {
    const tokenHash =
        hashLeaseToken(
            token
        );

    if (
        typeof storedHash !==
            'string' ||
        storedHash.length !==
            tokenHash.length
    ) {
        return false;
    }

    return crypto
        .timingSafeEqual(
            Buffer.from(
                tokenHash,
                'utf8'
            ),
            Buffer.from(
                storedHash,
                'utf8'
            )
        );
}

function sanitizeLease(
    row,
    currentMs
) {
    if (!row) {
        return null;
    }

    const active =
        row.released_at_ms ===
            null &&
        Number(
            row.expires_at_ms
        ) >
            currentMs;

    return {
        id:
            Number(
                row.id
            ),

        assignment_id:
            Number(
                row.assignment_id
            ),

        challenge_id:
            Number(
                row.challenge_id
            ),

        round_id:
            Number(
                row.round_id
            ),

        youth_id:
            Number(
                row.youth_id
            ),

        user_id:
            row.user_id ===
                null
                ? null
                : Number(
                    row.user_id
                ),

        generation:
            Number(
                row.generation
            ),

        acquired_at_ms:
            Number(
                row.acquired_at_ms
            ),

        last_seen_at_ms:
            Number(
                row.last_seen_at_ms
            ),

        expires_at_ms:
            Number(
                row.expires_at_ms
            ),

        released_at_ms:
            row.released_at_ms ===
                null
                ? null
                : Number(
                    row.released_at_ms
                ),

        active
    };
}

async function ensureCampfireChallengeDeviceLeaseSchema(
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
            campfire_challenge_controller_leases (
                id INTEGER PRIMARY KEY AUTOINCREMENT,

                assignment_id INTEGER NOT NULL UNIQUE,
                challenge_id INTEGER NOT NULL,
                round_id INTEGER NOT NULL,

                youth_id INTEGER NOT NULL,
                user_id INTEGER,

                device_id TEXT NOT NULL
                    CHECK (
                        length(trim(device_id))
                        BETWEEN 16 AND 128
                    ),

                token_hash TEXT NOT NULL
                    CHECK (
                        length(token_hash) = 64
                    ),

                generation INTEGER NOT NULL DEFAULT 1
                    CHECK (
                        generation >= 1
                    ),

                acquired_at_ms INTEGER NOT NULL,
                last_seen_at_ms INTEGER NOT NULL,
                expires_at_ms INTEGER NOT NULL,

                released_at_ms INTEGER,
                released_by_user_id INTEGER,

                release_reason TEXT
                    CHECK (
                        release_reason IS NULL
                        OR length(release_reason)
                            BETWEEN 1 AND 64
                    ),

                FOREIGN KEY (assignment_id)
                    REFERENCES
                        campfire_challenge_controller_assignments(id)
                    ON DELETE CASCADE,

                FOREIGN KEY (challenge_id)
                    REFERENCES campfire_challenges(id)
                    ON DELETE CASCADE,

                FOREIGN KEY (round_id)
                    REFERENCES campfire_challenge_rounds(id)
                    ON DELETE CASCADE,

                FOREIGN KEY (youth_id)
                    REFERENCES youth(id),

                FOREIGN KEY (user_id)
                    REFERENCES users(id),

                FOREIGN KEY (released_by_user_id)
                    REFERENCES users(id)
            )`
    );

    await run(
        database,
        `CREATE INDEX IF NOT EXISTS
            idx_campfire_challenge_controller_leases_round
         ON campfire_challenge_controller_leases (
            challenge_id,
            round_id
         )`
    );

    await run(
        database,
        `CREATE INDEX IF NOT EXISTS
            idx_campfire_challenge_controller_leases_expiry
         ON campfire_challenge_controller_leases (
            expires_at_ms,
            released_at_ms
         )`
    );
}

function createCampfireChallengeDeviceLeaseService({
    database,
    nowMs =
        () => Date.now(),

    ttlMs =
        CONTROLLER_LEASE_TTL_MS
}) {
    if (!database) {
        throw new TypeError(
            'A SQLite database is required'
        );
    }

    if (
        typeof nowMs !==
        'function'
    ) {
        throw new TypeError(
            'A millisecond clock is required'
        );
    }

    if (
        !Number.isSafeInteger(
            ttlMs
        ) ||
        ttlMs < 5000 ||
        ttlMs > 120000
    ) {
        throw new TypeError(
            'Controller lease TTL must be between 5 and 120 seconds.'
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

    async function requireAssignmentAccess(
        assignmentId,
        actor
    ) {
        const id =
            normalizePositiveInteger(
                assignmentId
            );

        if (!id) {
            throw new CampfireChallengeDeviceLeaseError(
                'Invalid controller assignment ID.',
                'INVALID_CONTROLLER_ASSIGNMENT_ID',
                400
            );
        }

        const normalized =
            normalizeActor(
                actor
            );

        if (
            !normalized.userId ||
            !normalized.youthId
        ) {
            throw new CampfireChallengeDeviceLeaseError(
                'A linked member account is required.',
                'MEMBER_ACCOUNT_REQUIRED',
                403
            );
        }

        const assignment =
            await get(
                database,
                `SELECT
                    a.*,
                    r.status
                        AS round_status
                 FROM
                    campfire_challenge_controller_assignments a
                 JOIN
                    campfire_challenge_participants p
                   ON p.id =
                        a.participant_id
                  AND p.challenge_id =
                        a.challenge_id
                  AND p.youth_id =
                        a.youth_id
                  AND p.campfire_id =
                        a.campfire_id
                  AND p.left_at IS NULL
                 JOIN
                    campfire_challenge_rounds r
                   ON r.id =
                        a.round_id
                  AND r.challenge_id =
                        a.challenge_id
                 WHERE
                    a.id = ?
                    AND
                    a.released_at
                        IS NULL`,
                [
                    id
                ]
            );

        if (!assignment) {
            throw new CampfireChallengeDeviceLeaseError(
                'The controller assignment is no longer active.',
                'CONTROLLER_ASSIGNMENT_NOT_ACTIVE',
                409
            );
        }

        if (
            Number(
                assignment.youth_id
            ) !==
            normalized.youthId
        ) {
            throw new CampfireChallengeDeviceLeaseError(
                'This controller assignment belongs to another member.',
                'CONTROLLER_IDENTITY_MISMATCH',
                403
            );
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
            throw new CampfireChallengeDeviceLeaseError(
                'This controller assignment belongs to another user account.',
                'CONTROLLER_USER_MISMATCH',
                403
            );
        }

        if (
            !LEASABLE_ROUND_STATUSES
                .includes(
                    assignment.round_status
                )
        ) {
            throw new CampfireChallengeDeviceLeaseError(
                'This round no longer accepts controller device leases.',
                'ROUND_NOT_LEASABLE',
                409
            );
        }

        return {
            assignment,
            actor:
                normalized
        };
    }

    async function requireAssignmentOwnership(
        assignmentId,
        actor
    ) {
        const id =
            normalizePositiveInteger(
                assignmentId
            );

        const normalized =
            normalizeActor(
                actor
            );

        if (!id) {
            throw new CampfireChallengeDeviceLeaseError(
                'Invalid controller assignment ID.',
                'INVALID_CONTROLLER_ASSIGNMENT_ID',
                400
            );
        }

        if (
            !normalized.userId ||
            !normalized.youthId
        ) {
            throw new CampfireChallengeDeviceLeaseError(
                'A linked member account is required.',
                'MEMBER_ACCOUNT_REQUIRED',
                403
            );
        }

        const assignment =
            await get(
                database,
                `SELECT
                    a.*,
                    r.status AS round_status,
                    p.campfire_id AS participant_campfire_id,
                    p.left_at AS participant_left_at
                 FROM campfire_challenge_controller_assignments a
                 JOIN campfire_challenge_rounds r
                   ON r.id = a.round_id
                  AND r.challenge_id = a.challenge_id
                 JOIN campfire_challenge_participants p
                   ON p.id = a.participant_id
                  AND p.challenge_id = a.challenge_id
                  AND p.youth_id = a.youth_id
                 WHERE a.id = ?
                   AND a.released_at IS NULL`,
                [id]
            );

        if (!assignment) {
            throw new CampfireChallengeDeviceLeaseError(
                'The controller assignment is no longer active.',
                'CONTROLLER_ASSIGNMENT_NOT_ACTIVE',
                409
            );
        }

        if (
            Number(assignment.youth_id) !==
                normalized.youthId ||
            (
                assignment.user_id !== null &&
                assignment.user_id !== undefined &&
                Number(assignment.user_id) !==
                    normalized.userId
            )
        ) {
            throw new CampfireChallengeDeviceLeaseError(
                'This controller assignment belongs to another member.',
                'CONTROLLER_IDENTITY_MISMATCH',
                403
            );
        }

        return {
            assignment,
            actor: normalized
        };
    }

    async function readLease(
        assignmentId
    ) {
        return get(
            database,
            `SELECT *
             FROM
                campfire_challenge_controller_leases
             WHERE
                assignment_id = ?`,
            [
                assignmentId
            ]
        );
    }

    function requireDeviceId(
        input
    ) {
        const deviceId =
            normalizeDeviceId(
                input &&
                    input.device_id
            );

        if (!deviceId) {
            throw new CampfireChallengeDeviceLeaseError(
                'A valid controller device ID is required.',
                'INVALID_CONTROLLER_DEVICE_ID',
                400
            );
        }

        return deviceId;
    }

    function requireToken(
        input
    ) {
        const token =
            normalizeLeaseToken(
                input &&
                    input.lease_token
            );

        if (!token) {
            throw new CampfireChallengeDeviceLeaseError(
                'A valid controller lease token is required.',
                'CONTROLLER_LEASE_TOKEN_REQUIRED',
                409
            );
        }

        return token;
    }

    async function acquireLease(
        assignmentId,
        actor,
        input
    ) {
        const deviceId =
            requireDeviceId(
                input
            );

        const suppliedToken =
            normalizeLeaseToken(
                input &&
                    input.lease_token
            );

        return serializeTransaction(
            async () => {
                await run(
                    database,
                    'BEGIN IMMEDIATE'
                );

                try {
                    const access =
                        await requireAssignmentAccess(
                            assignmentId,
                            actor
                        );

                    const assignment =
                        access.assignment;

                    const currentMs =
                        nowMs();

                    const existing =
                        await readLease(
                            assignment.id
                        );

                    const existingActive =
                        existing &&
                        existing.released_at_ms ===
                            null &&
                        Number(
                            existing.expires_at_ms
                        ) >
                            currentMs;

                    if (existingActive) {
                        if (
                            existing.device_id !==
                            deviceId
                        ) {
                            throw new CampfireChallengeDeviceLeaseError(
                                'This controller is currently active on another device.',
                                'CONTROLLER_DEVICE_IN_USE',
                                409
                            );
                        }

                        if (!suppliedToken) {
                            throw new CampfireChallengeDeviceLeaseError(
                                'The existing controller lease token is required to reconnect.',
                                'CONTROLLER_LEASE_TOKEN_REQUIRED',
                                409
                            );
                        }

                        if (
                            !tokenMatches(
                                suppliedToken,
                                existing.token_hash
                            )
                        ) {
                            throw new CampfireChallengeDeviceLeaseError(
                                'The controller lease token is invalid.',
                                'CONTROLLER_LEASE_TOKEN_INVALID',
                                403
                            );
                        }

                        const nextExpiry =
                            currentMs +
                            ttlMs;

                        await run(
                            database,
                            `UPDATE
                                campfire_challenge_controller_leases
                             SET
                                last_seen_at_ms = ?,
                                expires_at_ms = ?
                             WHERE
                                id = ?`,
                            [
                                currentMs,
                                nextExpiry,
                                existing.id
                            ]
                        );

                        await run(
                            database,
                            'COMMIT'
                        );

                        return {
                            lease:
                                sanitizeLease(
                                    {
                                        ...existing,
                                        last_seen_at_ms:
                                            currentMs,
                                        expires_at_ms:
                                            nextExpiry
                                    },
                                    currentMs
                                ),

                            lease_token:
                                suppliedToken,

                            resumed:
                                true
                        };
                    }

                    const leaseToken =
                        generateLeaseToken();

                    const tokenHash =
                        hashLeaseToken(
                            leaseToken
                        );

                    const generation =
                        existing
                            ? Number(
                                existing.generation
                            ) + 1
                            : 1;

                    const expiresAt =
                        currentMs +
                        ttlMs;

                    if (existing) {
                        await run(
                            database,
                            `UPDATE
                                campfire_challenge_controller_leases
                             SET
                                challenge_id = ?,
                                round_id = ?,
                                youth_id = ?,
                                user_id = ?,
                                device_id = ?,
                                token_hash = ?,
                                generation = ?,
                                acquired_at_ms = ?,
                                last_seen_at_ms = ?,
                                expires_at_ms = ?,
                                released_at_ms = NULL,
                                released_by_user_id = NULL,
                                release_reason = NULL
                             WHERE
                                id = ?`,
                            [
                                assignment.challenge_id,
                                assignment.round_id,
                                assignment.youth_id,
                                assignment.user_id,
                                deviceId,
                                tokenHash,
                                generation,
                                currentMs,
                                currentMs,
                                expiresAt,
                                existing.id
                            ]
                        );
                    } else {
                        await run(
                            database,
                            `INSERT INTO
                                campfire_challenge_controller_leases (
                                    assignment_id,
                                    challenge_id,
                                    round_id,
                                    youth_id,
                                    user_id,
                                    device_id,
                                    token_hash,
                                    generation,
                                    acquired_at_ms,
                                    last_seen_at_ms,
                                    expires_at_ms
                                )
                             VALUES (
                                ?, ?, ?, ?, ?, ?, ?,
                                ?, ?, ?, ?
                             )`,
                            [
                                assignment.id,
                                assignment.challenge_id,
                                assignment.round_id,
                                assignment.youth_id,
                                assignment.user_id,
                                deviceId,
                                tokenHash,
                                generation,
                                currentMs,
                                currentMs,
                                expiresAt
                            ]
                        );
                    }

                    await run(
                        database,
                        'COMMIT'
                    );

                    const lease =
                        await readLease(
                            assignment.id
                        );

                    return {
                        lease:
                            sanitizeLease(
                                lease,
                                currentMs
                            ),

                        lease_token:
                            leaseToken,

                        resumed:
                            false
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

    async function assertLease(
        assignmentId,
        actor,
        input
    ) {
        const deviceId =
            requireDeviceId(
                input
            );

        const token =
            requireToken(
                input
            );

        const access =
            await requireAssignmentAccess(
                assignmentId,
                actor
            );

        const currentMs =
            nowMs();

        const lease =
            await readLease(
                access.assignment.id
            );

        if (
            !lease ||
            lease.released_at_ms !==
                null
        ) {
            throw new CampfireChallengeDeviceLeaseError(
                'No active controller device lease exists.',
                'CONTROLLER_LEASE_NOT_ACTIVE',
                409
            );
        }

        if (
            Number(
                lease.expires_at_ms
            ) <=
            currentMs
        ) {
            throw new CampfireChallengeDeviceLeaseError(
                'The controller device lease has expired.',
                'CONTROLLER_LEASE_EXPIRED',
                409
            );
        }

        if (
            lease.device_id !==
            deviceId
        ) {
            throw new CampfireChallengeDeviceLeaseError(
                'This controller is leased to another device.',
                'CONTROLLER_DEVICE_MISMATCH',
                403
            );
        }

        if (
            !tokenMatches(
                token,
                lease.token_hash
            )
        ) {
            throw new CampfireChallengeDeviceLeaseError(
                'The controller lease token is invalid.',
                'CONTROLLER_LEASE_TOKEN_INVALID',
                403
            );
        }

        return sanitizeLease(
            lease,
            currentMs
        );
    }

    async function refreshLease(
        assignmentId,
        actor,
        input
    ) {
        return serializeTransaction(
            async () => {
                await run(
                    database,
                    'BEGIN IMMEDIATE'
                );

                try {
                    const lease =
                        await assertLease(
                            assignmentId,
                            actor,
                            input
                        );

                    const currentMs =
                        nowMs();

                    const expiresAt =
                        currentMs +
                        ttlMs;

                    await run(
                        database,
                        `UPDATE
                            campfire_challenge_controller_leases
                         SET
                            last_seen_at_ms = ?,
                            expires_at_ms = ?
                         WHERE
                            assignment_id = ?`,
                        [
                            currentMs,
                            expiresAt,
                            lease.assignment_id
                        ]
                    );

                    await run(
                        database,
                        'COMMIT'
                    );

                    return {
                        ...lease,

                        last_seen_at_ms:
                            currentMs,

                        expires_at_ms:
                            expiresAt,

                        active:
                            true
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

    async function releaseOwnLease(
        assignmentId,
        actor,
        input
    ) {
        return serializeTransaction(
            async () => {
                await run(
                    database,
                    'BEGIN IMMEDIATE'
                );

                try {
                    const access =
                        await requireAssignmentOwnership(
                            assignmentId,
                            actor
                        );

                    const assignmentMismatch =
                        access.assignment.participant_left_at !== null ||
                        Number(access.assignment.campfire_id) !==
                            Number(access.assignment.participant_campfire_id);

                    if (
                        access.assignment.round_status !== 'setup' &&
                        !assignmentMismatch
                    ) {
                        throw new CampfireChallengeDeviceLeaseError(
                            'Controller assignments are locked after the round starts.',
                            'ROUND_ASSIGNMENTS_LOCKED',
                            409
                        );
                    }

                    const lease =
                        await readLease(
                            access.assignment.id
                        );

                    if (
                        !lease ||
                        lease.released_at_ms !==
                            null
                    ) {
                        await run(
                            database,
                            'COMMIT'
                        );

                        return {
                            released:
                                false
                        };
                    }

                    const deviceId =
                        requireDeviceId(
                            input
                        );

                    const token =
                        requireToken(
                            input
                        );

                    if (
                        lease.device_id !==
                        deviceId
                    ) {
                        throw new CampfireChallengeDeviceLeaseError(
                            'This controller is leased to another device.',
                            'CONTROLLER_DEVICE_MISMATCH',
                            403
                        );
                    }

                    if (
                        !tokenMatches(
                            token,
                            lease.token_hash
                        )
                    ) {
                        throw new CampfireChallengeDeviceLeaseError(
                            'The controller lease token is invalid.',
                            'CONTROLLER_LEASE_TOKEN_INVALID',
                            403
                        );
                    }

                    const currentMs =
                        nowMs();

                    await run(
                        database,
                        `UPDATE
                            campfire_challenge_controller_leases
                         SET
                            released_at_ms = ?,
                            released_by_user_id = ?,
                            release_reason =
                                'member_release'
                         WHERE
                            id = ?`,
                        [
                            currentMs,
                            access.actor.userId,
                            lease.id
                        ]
                    );

                    await run(
                        database,
                        `UPDATE campfire_challenge_controller_assignments
                         SET released_at = ?
                         WHERE id = ?
                           AND released_at IS NULL`,
                        [
                            new Date(currentMs).toISOString(),
                            access.assignment.id
                        ]
                    );

                    await run(
                        database,
                        'COMMIT'
                    );

                    return {
                        released:
                            true,

                        assignment_released:
                            true,

                        assignment_id:
                            lease.assignment_id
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

    async function forceReleaseLease(
        assignmentId,
        actor
    ) {
        const id =
            normalizePositiveInteger(
                assignmentId
            );

        if (!id) {
            throw new CampfireChallengeDeviceLeaseError(
                'Invalid controller assignment ID.',
                'INVALID_CONTROLLER_ASSIGNMENT_ID',
                400
            );
        }

        const manager =
            normalizeActor(
                actor
            );

        if (!manager.userId) {
            throw new CampfireChallengeDeviceLeaseError(
                'A canonical manager account is required.',
                'CANONICAL_USER_REQUIRED',
                403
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
                            `SELECT id
                             FROM
                                campfire_challenge_controller_assignments
                             WHERE
                                id = ?`,
                            [
                                id
                            ]
                        );

                    if (!assignment) {
                        throw new CampfireChallengeDeviceLeaseError(
                            'Controller assignment not found.',
                            'CONTROLLER_ASSIGNMENT_NOT_FOUND',
                            404
                        );
                    }

                    const lease =
                        await readLease(
                            id
                        );

                    if (
                        !lease ||
                        lease.released_at_ms !==
                            null
                    ) {
                        await run(
                            database,
                            'COMMIT'
                        );

                        return {
                            released:
                                false
                        };
                    }

                    const currentMs =
                        nowMs();

                    await run(
                        database,
                        `UPDATE
                            campfire_challenge_controller_leases
                         SET
                            released_at_ms = ?,
                            released_by_user_id = ?,
                            release_reason =
                                'manager_force_release'
                         WHERE
                            id = ?`,
                        [
                            currentMs,
                            manager.userId,
                            lease.id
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
                            id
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

    async function assertRoundLeasesReady(
        roundId
    ) {
        const id =
            normalizePositiveInteger(
                roundId
            );

        if (!id) {
            throw new CampfireChallengeDeviceLeaseError(
                'Invalid round ID.',
                'INVALID_ROUND_ID',
                400
            );
        }

        const currentMs =
            nowMs();

        const invalid =
            await get(
                database,
                `SELECT
                    a.id AS assignment_id,
                    a.youth_id,
                    a.campfire_id
                 FROM campfire_challenge_controller_assignments a
                 JOIN campfire_challenge_rounds r
                   ON r.id = a.round_id
                 LEFT JOIN campfire_challenge_participants p
                   ON p.id = a.participant_id
                  AND p.challenge_id = a.challenge_id
                  AND p.youth_id = a.youth_id
                  AND p.campfire_id = a.campfire_id
                  AND p.left_at IS NULL
                 WHERE a.round_id = ?
                   AND a.challenge_id = r.challenge_id
                   AND a.released_at IS NULL
                   AND p.id IS NULL
                 ORDER BY a.campfire_id, a.slot_number
                 LIMIT 1`,
                [id]
            );

        if (invalid) {
            throw new CampfireChallengeDeviceLeaseError(
                `Controller assignment ${invalid.assignment_id} no longer matches the participant's current Campfire. Release or reclaim that controller before starting.`,
                'CONTROLLER_ASSIGNMENT_MISMATCH',
                409
            );
        }

        const missing =
            await get(
                database,
                `SELECT
                    a.id
                        AS assignment_id,
                    a.youth_id,
                    a.campfire_id
                 FROM
                    campfire_challenge_controller_assignments a
                 JOIN
                    campfire_challenge_participants p
                   ON p.id =
                        a.participant_id
                  AND p.challenge_id =
                        a.challenge_id
                  AND p.youth_id =
                        a.youth_id
                  AND p.campfire_id =
                        a.campfire_id
                  AND p.left_at IS NULL
                 JOIN
                    campfire_challenge_rounds r
                   ON r.id = a.round_id
                  AND r.challenge_id = a.challenge_id
                 LEFT JOIN
                    campfire_challenge_controller_leases l
                   ON l.assignment_id =
                        a.id
                 WHERE
                    a.round_id = ?
                    AND
                    a.released_at IS NULL
                    AND (
                        l.id IS NULL
                        OR
                        l.released_at_ms
                            IS NOT NULL
                        OR
                        l.expires_at_ms <= ?
                    )
                 ORDER BY
                    a.campfire_id,
                    a.slot_number
                 LIMIT 1`,
                [
                    id,
                    currentMs
                ]
            );

        if (missing) {
            throw new CampfireChallengeDeviceLeaseError(
                'Every assigned controller must have an active device lease before the round starts.',
                'CONTROLLER_DEVICE_LEASES_NOT_READY',
                409
            );
        }

        return true;
    }

    async function getLeaseState(
        assignmentId
    ) {
        const id =
            normalizePositiveInteger(
                assignmentId
            );

        if (!id) {
            throw new CampfireChallengeDeviceLeaseError(
                'Invalid controller assignment ID.',
                'INVALID_CONTROLLER_ASSIGNMENT_ID',
                400
            );
        }

        const lease =
            await readLease(
                id
            );

        return sanitizeLease(
            lease,
            nowMs()
        );
    }

    return Object.freeze({
        acquireLease,
        assertLease,
        refreshLease,
        releaseOwnLease,
        forceReleaseLease,
        assertRoundLeasesReady,
        getLeaseState
    });
}

module.exports = Object.freeze({
    CONTROLLER_LEASE_TTL_MS,
    MIN_DEVICE_ID_LENGTH,
    MAX_DEVICE_ID_LENGTH,
    LEASABLE_ROUND_STATUSES,

    CampfireChallengeDeviceLeaseError,

    normalizePositiveInteger,
    normalizeDeviceId,
    normalizeLeaseToken,
    hashLeaseToken,

    ensureCampfireChallengeDeviceLeaseSchema,
    createCampfireChallengeDeviceLeaseService
});
