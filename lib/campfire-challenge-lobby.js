'use strict';

const SETUP_STATUS = 'setup';
const LOBBY_OPEN_STATUS = 'lobby_open';
const LOBBY_CLOSED_STATUS = 'lobby_closed';

const MAX_MESSAGE_LENGTH = 500;
const PRESENCE_TTL_MS = 60 * 1000;
const MESSAGE_LIMIT = 100;

class CampfireChallengeLobbyError extends Error {
    constructor(
        message,
        code = 'CAMPFIRE_CHALLENGE_LOBBY_ERROR',
        statusCode = 500
    ) {
        super(message);
        this.name = 'CampfireChallengeLobbyError';
        this.code = code;
        this.statusCode = statusCode;
    }
}

function run(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function callback(error) {
            if (error) return reject(error);

            return resolve({
                lastID: this.lastID,
                changes: this.changes
            });
        });
    });
}

function get(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => {
            if (error) return reject(error);
            return resolve(row || null);
        });
    });
}

function all(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => {
            if (error) return reject(error);
            return resolve(rows || []);
        });
    });
}

function normalizePositiveInteger(value) {
    const number =
        typeof value === 'number'
            ? value
            : typeof value === 'string' &&
                /^[1-9]\d*$/.test(value)
              ? Number(value)
              : NaN;

    return Number.isSafeInteger(number) &&
        number > 0
        ? number
        : null;
}

function normalizeReady(value) {
    if (
        value === true ||
        value === 1 ||
        value === '1'
    ) {
        return 1;
    }

    if (
        value === false ||
        value === 0 ||
        value === '0'
    ) {
        return 0;
    }

    return null;
}

function normalizeMessage(value) {
    if (typeof value !== 'string') return null;

    const message = value.trim();

    if (
        message.length < 1 ||
        message.length > MAX_MESSAGE_LENGTH
    ) {
        return null;
    }

    return message;
}

function normalizeActor(actor) {
    return {
        userId:
            normalizePositiveInteger(
                actor && actor.userId
            ),
        youthId:
            normalizePositiveInteger(
                actor && actor.youthId
            )
    };
}

async function ensureCampfireChallengeLobbySchema(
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
            campfire_challenge_participants (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                challenge_id INTEGER NOT NULL,
                youth_id INTEGER NOT NULL,
                user_id INTEGER,
                campfire_id INTEGER NOT NULL,
                joined_at TEXT NOT NULL,
                last_seen_at_ms INTEGER NOT NULL,
                ready INTEGER NOT NULL DEFAULT 0
                    CHECK (ready IN (0, 1)),
                ready_at TEXT,
                left_at TEXT,
                UNIQUE (challenge_id, youth_id),
                FOREIGN KEY (challenge_id)
                    REFERENCES campfire_challenges(id)
                    ON DELETE CASCADE,
                FOREIGN KEY (youth_id)
                    REFERENCES youth(id),
                FOREIGN KEY (user_id)
                    REFERENCES users(id),
                FOREIGN KEY (campfire_id)
                    REFERENCES small_groups(id)
            )`
    );

    await run(
        database,
        `CREATE INDEX IF NOT EXISTS
            idx_campfire_challenge_participants_active
         ON campfire_challenge_participants (
            challenge_id,
            left_at,
            campfire_id,
            youth_id
         )`
    );

    await run(
        database,
        `CREATE INDEX IF NOT EXISTS
            idx_campfire_challenge_participants_youth
         ON campfire_challenge_participants (
            youth_id,
            challenge_id
         )`
    );

    await run(
        database,
        `CREATE TABLE IF NOT EXISTS
            campfire_challenge_lobby_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                challenge_id INTEGER NOT NULL,
                youth_id INTEGER,
                user_id INTEGER,
                message TEXT NOT NULL,
                reactions TEXT NOT NULL DEFAULT '{}',
                created_at TEXT NOT NULL,
                updated_at TEXT,
                deleted_at TEXT,
                deleted_by_user_id INTEGER,
                deletion_kind TEXT
                    CHECK (
                        deletion_kind IS NULL
                        OR deletion_kind IN (
                            'author',
                            'moderator'
                        )
                    ),
                FOREIGN KEY (challenge_id)
                    REFERENCES campfire_challenges(id)
                    ON DELETE CASCADE,
                FOREIGN KEY (youth_id)
                    REFERENCES youth(id),
                FOREIGN KEY (user_id)
                    REFERENCES users(id),
                FOREIGN KEY (deleted_by_user_id)
                    REFERENCES users(id)
            )`
    );


    // CAMPFIRE_CHALLENGE_CHAT_REACTIONS_V1
    // Existing databases predate lobby-message reactions.
    const lobbyMessageColumns =
        await all(
            database,
            `PRAGMA table_info(
                campfire_challenge_lobby_messages
            )`
        );

    if (
        !lobbyMessageColumns.some(
            column =>
                String(column.name) ===
                'reactions'
        )
    ) {
        await run(
            database,
            `ALTER TABLE
                campfire_challenge_lobby_messages
             ADD COLUMN reactions
                TEXT NOT NULL DEFAULT '{}'`
        );
    }

    await run(
        database,
        `CREATE INDEX IF NOT EXISTS
            idx_campfire_challenge_lobby_messages_thread
         ON campfire_challenge_lobby_messages (
            challenge_id,
            id
         )`
    );
}

function createCampfireChallengeLobbyService({
    database,
    now = () => new Date().toISOString(),
    nowMs = () => Date.now()
}) {
    if (!database) {
        throw new TypeError(
            'A SQLite database is required'
        );
    }

    if (typeof now !== 'function') {
        throw new TypeError(
            'A timestamp provider is required'
        );
    }

    if (typeof nowMs !== 'function') {
        throw new TypeError(
            'A millisecond clock is required'
        );
    }

    let transactionQueue = Promise.resolve();

    function serializeTransaction(task) {
        const result =
            transactionQueue.then(task, task);

        transactionQueue =
            result.catch(() => {});

        return result;
    }

    async function getChallenge(challengeId) {
        const id =
            normalizePositiveInteger(challengeId);

        if (!id) {
            throw new CampfireChallengeLobbyError(
                'Invalid Challenge ID.',
                'INVALID_CHALLENGE_ID',
                400
            );
        }

        const challenge = await get(
            database,
            `SELECT
                id,
                title,
                status,
                created_by_user_id,
                created_by_youth_id,
                host_user_id,
                host_youth_id,
                created_at,
                updated_at
             FROM campfire_challenges
             WHERE id = ?`,
            [id]
        );

        if (!challenge) {
            throw new CampfireChallengeLobbyError(
                'Challenge not found.',
                'CHALLENGE_NOT_FOUND',
                404
            );
        }

        return challenge;
    }

    async function getTeams(challengeId) {
        return all(
            database,
            `SELECT
                t.campfire_id,
                g.name,
                g.logo,
                g.leader_id,
                g.games_enabled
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

    async function getEligibleCampfires(
        challengeId,
        youthId
    ) {
        if (!youthId) return [];

        return all(
            database,
            `SELECT DISTINCT
                g.id,
                g.name,
                g.logo,
                g.leader_id
             FROM campfire_challenge_teams t
             JOIN small_groups g
               ON g.id = t.campfire_id
             JOIN small_group_members m
               ON m.group_id = g.id
             WHERE t.challenge_id = ?
               AND g.group_type = 'campfire'
               AND m.youth_id = ?
               AND m.status = 'Approved'
             ORDER BY
                lower(g.name),
                g.id`,
            [
                challengeId,
                youthId
            ]
        );
    }

    async function getActiveParticipant(
        challengeId,
        youthId
    ) {
        if (!youthId) return null;

        return get(
            database,
            `SELECT *
             FROM campfire_challenge_participants
             WHERE challenge_id = ?
               AND youth_id = ?
               AND left_at IS NULL`,
            [
                challengeId,
                youthId
            ]
        );
    }

    async function getParticipant(
        challengeId,
        youthId
    ) {
        if (!youthId) return null;

        return get(
            database,
            `SELECT *
             FROM campfire_challenge_participants
             WHERE challenge_id = ?
               AND youth_id = ?`,
            [
                challengeId,
                youthId
            ]
        );
    }

    /*
     * A participant representation and an active controller are one
     * authority boundary. Keep cleanup in the same SQLite transaction as a
     * Campfire switch/leave so no old-Campfire assignment can survive the
     * participant update. Older databases may not have reached the engine or
     * lease migrations yet, so this helper remains schema-tolerant.
     */
    async function releaseParticipantControllers(
        participant,
        releaseReason
    ) {
        if (!participant) return;

        const assignmentTable =
            await get(
                database,
                `SELECT 1 AS present
                 FROM sqlite_master
                 WHERE type = 'table'
                   AND name = 'campfire_challenge_controller_assignments'`
            );

        if (!assignmentTable) return;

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
                 WHERE released_at_ms IS NULL
                   AND assignment_id IN (
                        SELECT id
                        FROM campfire_challenge_controller_assignments
                        WHERE challenge_id = ?
                          AND participant_id = ?
                          AND youth_id = ?
                          AND released_at IS NULL
                   )`,
                [
                    nowMs(),
                    releaseReason,
                    participant.challenge_id,
                    participant.id,
                    participant.youth_id
                ]
            );
        }

        await run(
            database,
            `UPDATE campfire_challenge_controller_assignments
             SET released_at = ?
             WHERE challenge_id = ?
               AND participant_id = ?
               AND youth_id = ?
               AND released_at IS NULL`,
            [
                now(),
                participant.challenge_id,
                participant.id,
                participant.youth_id
            ]
        );
    }

    async function requireLobbyOpen(
        challengeId
    ) {
        const challenge =
            await getChallenge(challengeId);

        if (
            challenge.status !==
            LOBBY_OPEN_STATUS
        ) {
            throw new CampfireChallengeLobbyError(
                'This Challenge lobby is not open.',
                'LOBBY_NOT_OPEN',
                409
            );
        }

        return challenge;
    }

    async function requireViewAccess(
        challengeId,
        actor,
        isManager
    ) {
        const normalized =
            normalizeActor(actor);

        const challenge =
            await getChallenge(challengeId);

        if (isManager) {
            return {
                challenge,
                actor: normalized,
                eligibleCampfires: []
            };
        }

        if (!normalized.youthId) {
            throw new CampfireChallengeLobbyError(
                'A linked member account is required.',
                'MEMBER_ACCOUNT_REQUIRED',
                403
            );
        }

        const eligibleCampfires =
            await getEligibleCampfires(
                challenge.id,
                normalized.youthId
            );

        if (
            eligibleCampfires.length === 0
        ) {
            throw new CampfireChallengeLobbyError(
                'Your Campfire is not participating in this Challenge.',
                'NOT_ELIGIBLE_FOR_CHALLENGE',
                403
            );
        }

        return {
            challenge,
            actor: normalized,
            eligibleCampfires
        };
    }

    async function listParticipants(
        challengeId
    ) {
        const rows = await all(
            database,
            `SELECT
                p.id,
                p.challenge_id,
                p.youth_id,
                p.user_id,
                p.campfire_id,
                p.joined_at,
                p.last_seen_at_ms,
                p.ready,
                p.ready_at,
                p.left_at,
                y.name,
                y.profile_picture,
                g.name AS campfire_name
             FROM campfire_challenge_participants p
             JOIN youth y
               ON y.id = p.youth_id
             JOIN small_groups g
               ON g.id = p.campfire_id
             WHERE p.challenge_id = ?
               AND p.left_at IS NULL
             ORDER BY
                lower(g.name),
                lower(y.name),
                p.id`,
            [challengeId]
        );

        const currentMs = nowMs();

        return rows.map(row => ({
            ...row,
            ready:
                Number(row.ready) === 1,
            online:
                Number.isFinite(
                    Number(row.last_seen_at_ms)
                ) &&
                currentMs -
                    Number(row.last_seen_at_ms) <=
                    PRESENCE_TTL_MS
        }));
    }

    async function listMessages(
        challengeId,
        actor
    ) {
        const normalized =
            normalizeActor(actor);

        const rows = await all(
            database,
            `SELECT
                m.id,
                m.challenge_id,
                m.youth_id,
                m.user_id,
                m.message,
                m.reactions,
                m.created_at,
                m.updated_at,
                m.deleted_at,
                m.deleted_by_user_id,
                m.deletion_kind,
                y.profile_picture AS profile_picture,
                COALESCE(
                    NULLIF(TRIM(y.name), ''),
                    NULLIF(TRIM(u.username), ''),
                    'Leader'
                ) AS sender_name
             FROM (
                SELECT *
                FROM campfire_challenge_lobby_messages
                WHERE challenge_id = ?
                ORDER BY id DESC
                LIMIT ?
             ) m
             LEFT JOIN youth y
               ON y.id = m.youth_id
             LEFT JOIN users u
               ON u.id = m.user_id
             ORDER BY m.id ASC`,
            [
                challengeId,
                MESSAGE_LIMIT
            ]
        );

        return rows.map(row => {
            const mine =
                (
                    normalized.youthId &&
                    Number(row.youth_id) ===
                        normalized.youthId
                ) ||
                (
                    normalized.userId &&
                    Number(row.user_id) ===
                        normalized.userId
                );

            return {
                ...row,
                is_deleted:
                    Boolean(row.deleted_at),
                mine:
                    Boolean(mine),
                message:
                    row.deleted_at
                        ? ''
                        : row.message
            };
        });
    }

    async function getLobbySnapshot(
        challengeId,
        actor,
        isManager = false
    ) {
        const access =
            await requireViewAccess(
                challengeId,
                actor,
                isManager
            );

        const normalized =
            access.actor;

        const eligibleCampfires =
            isManager &&
            normalized.youthId
                ? await getEligibleCampfires(
                    access.challenge.id,
                    normalized.youthId
                )
                : access.eligibleCampfires;

        const [
            teams,
            participants,
            messages,
            me
        ] = await Promise.all([
            getTeams(
                access.challenge.id
            ),
            listParticipants(
                access.challenge.id
            ),
            listMessages(
                access.challenge.id,
                normalized
            ),
            getActiveParticipant(
                access.challenge.id,
                normalized.youthId
            )
        ]);

        const decoratedTeams =
            teams.map(team => {
                const joined =
                    participants.filter(
                        participant =>
                            Number(
                                participant.campfire_id
                            ) ===
                            Number(
                                team.campfire_id
                            )
                    );

                return {
                    ...team,
                    joined_count:
                        joined.length,
                    ready_count:
                        joined.filter(
                            participant =>
                                participant.ready
                        ).length,
                    online_count:
                        joined.filter(
                            participant =>
                                participant.online
                        ).length
                };
            });

        return {
            challenge:
                access.challenge,
            teams:
                decoratedTeams,
            eligible_campfires:
                eligibleCampfires,
            me:
                me
                    ? {
                        ...me,
                        ready:
                            Number(me.ready) ===
                            1,
                        online:
                            nowMs() -
                                Number(
                                    me.last_seen_at_ms
                                ) <=
                            PRESENCE_TTL_MS
                    }
                    : null,
            participants,
            messages,
            can_manage:
                Boolean(isManager),
            presence_ttl_ms:
                PRESENCE_TTL_MS
        };
    }

    async function getCurrentLobby(
        actor,
        isManager = false
    ) {
        const normalized =
            normalizeActor(actor);

        let challenge = null;

        if (isManager) {
            challenge = await get(
                database,
                `SELECT *
                 FROM campfire_challenges
                 WHERE status = ?
                 ORDER BY
                    updated_at DESC,
                    id DESC
                 LIMIT 1`,
                [LOBBY_OPEN_STATUS]
            );
        } else {
            if (!normalized.youthId) {
                throw new CampfireChallengeLobbyError(
                    'A linked member account is required.',
                    'MEMBER_ACCOUNT_REQUIRED',
                    403
                );
            }

            challenge = await get(
                database,
                `SELECT DISTINCT
                    c.*
                 FROM campfire_challenges c
                 JOIN campfire_challenge_teams t
                   ON t.challenge_id = c.id
                 JOIN small_group_members m
                   ON m.group_id = t.campfire_id
                 WHERE c.status = ?
                   AND m.youth_id = ?
                   AND m.status = 'Approved'
                 ORDER BY
                    c.updated_at DESC,
                    c.id DESC
                 LIMIT 1`,
                [
                    LOBBY_OPEN_STATUS,
                    normalized.youthId
                ]
            );
        }

        if (!challenge) {
            return null;
        }

        return getLobbySnapshot(
            challenge.id,
            normalized,
            isManager
        );
    }

    async function openLobby(
        challengeId,
        actor
    ) {
        const normalized =
            normalizeActor(actor);

        if (!normalized.userId) {
            throw new CampfireChallengeLobbyError(
                'Opening a lobby requires a canonical user account.',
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
                    const challenge =
                        await getChallenge(
                            challengeId
                        );

                    if (
                        ![
                            SETUP_STATUS,
                            LOBBY_CLOSED_STATUS
                        ].includes(
                            challenge.status
                        )
                    ) {
                        throw new CampfireChallengeLobbyError(
                            'Only setup or closed Challenge lobbies may be opened.',
                            'LOBBY_CANNOT_OPEN',
                            409
                        );
                    }

                    const otherOpen =
                        await get(
                            database,
                            `SELECT id
                             FROM campfire_challenges
                             WHERE status = ?
                               AND id <> ?
                             LIMIT 1`,
                            [
                                LOBBY_OPEN_STATUS,
                                challenge.id
                            ]
                        );

                    if (otherOpen) {
                        throw new CampfireChallengeLobbyError(
                            'Another Campfire Challenge lobby is already open.',
                            'ANOTHER_LOBBY_ALREADY_OPEN',
                            409
                        );
                    }

                    const timestamp =
                        now();

                    await run(
                        database,
                        `UPDATE campfire_challenges
                         SET status = ?,
                             host_user_id = ?,
                             host_youth_id = ?,
                             updated_at = ?
                         WHERE id = ?`,
                        [
                            LOBBY_OPEN_STATUS,
                            normalized.userId,
                            normalized.youthId,
                            timestamp,
                            challenge.id
                        ]
                    );

                    await run(
                        database,
                        'COMMIT'
                    );

                    return getLobbySnapshot(
                        challenge.id,
                        normalized,
                        true
                    );
                } catch (error) {
                    await run(
                        database,
                        'ROLLBACK'
                    ).catch(() => {});

                    throw error;
                }
            }
        );
    }

    async function closeLobby(
        challengeId,
        actor
    ) {
        const normalized =
            normalizeActor(actor);

        if (!normalized.userId) {
            throw new CampfireChallengeLobbyError(
                'Closing a lobby requires a canonical user account.',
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
                    const challenge =
                        await getChallenge(
                            challengeId
                        );

                    if (
                        challenge.status !==
                        LOBBY_OPEN_STATUS
                    ) {
                        throw new CampfireChallengeLobbyError(
                            'Only an open lobby may be closed.',
                            'LOBBY_NOT_OPEN',
                            409
                        );
                    }

                    const engineTable =
                        await get(
                            database,
                            `SELECT name
                             FROM sqlite_master
                             WHERE type = 'table'
                               AND name =
                                'campfire_challenge_rounds'`
                        );

                    if (engineTable) {
                        const unfinishedRound =
                            await get(
                                database,
                                `SELECT
                                    id,
                                    round_number,
                                    status
                                 FROM
                                    campfire_challenge_rounds
                                 WHERE challenge_id = ?
                                   AND status IN (
                                        'setup',
                                        'active',
                                        'paused'
                                   )
                                 ORDER BY
                                    round_number DESC,
                                    id DESC
                                 LIMIT 1`,
                                [
                                    challenge.id
                                ]
                            );

                        if (unfinishedRound) {
                            throw new CampfireChallengeLobbyError(
                                `Round ${unfinishedRound.round_number} is still ${unfinishedRound.status}. Complete the current round before closing the lobby.`,
                                'ROUND_IN_PROGRESS',
                                409
                            );
                        }
                    }

                    const timestamp =
                        now();

                    await run(
                        database,
                        `UPDATE campfire_challenges
                         SET status = ?,
                             updated_at = ?
                         WHERE id = ?`,
                        [
                            LOBBY_CLOSED_STATUS,
                            timestamp,
                            challenge.id
                        ]
                    );

                    await run(
                        database,
                        `UPDATE campfire_challenge_participants
                         SET ready = 0,
                             ready_at = NULL,
                             left_at = ?
                         WHERE challenge_id = ?
                           AND left_at IS NULL`,
                        [
                            timestamp,
                            challenge.id
                        ]
                    );

                    await run(
                        database,
                        'COMMIT'
                    );

                    return getLobbySnapshot(
                        challenge.id,
                        normalized,
                        true
                    );
                } catch (error) {
                    await run(
                        database,
                        'ROLLBACK'
                    ).catch(() => {});

                    throw error;
                }
            }
        );
    }

    async function joinLobby(
        challengeId,
        actor,
        campfireId
    ) {
        const normalized =
            normalizeActor(actor);

        if (!normalized.youthId) {
            throw new CampfireChallengeLobbyError(
                'A linked member account is required to join.',
                'MEMBER_ACCOUNT_REQUIRED',
                403
            );
        }

        const selectedCampfireId =
            normalizePositiveInteger(
                campfireId
            );

        if (!selectedCampfireId) {
            throw new CampfireChallengeLobbyError(
                'Select a participating Campfire.',
                'INVALID_CAMPFIRE_ID',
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
                    const challenge =
                        await requireLobbyOpen(
                            challengeId
                        );

                    const eligible =
                        await getEligibleCampfires(
                            challenge.id,
                            normalized.youthId
                        );

                    if (
                        !eligible.some(
                            campfire =>
                                Number(
                                    campfire.id
                                ) ===
                                selectedCampfireId
                        )
                    ) {
                        throw new CampfireChallengeLobbyError(
                            'You may only join through an approved participating Campfire.',
                            'CAMPFIRE_JOIN_FORBIDDEN',
                            403
                        );
                    }

                    const existing =
                        await getParticipant(
                            challenge.id,
                            normalized.youthId
                        );

                    if (
                        existing &&
                        Number(
                            existing.campfire_id
                        ) !==
                            selectedCampfireId
                    ) {
                        await releaseParticipantControllers(
                            existing,
                            'campfire_changed'
                        );
                    }

                    const timestamp =
                        now();

                    const currentMs =
                        nowMs();

                    await run(
                        database,
                        `INSERT INTO
                            campfire_challenge_participants (
                                challenge_id,
                                youth_id,
                                user_id,
                                campfire_id,
                                joined_at,
                                last_seen_at_ms,
                                ready,
                                ready_at,
                                left_at
                            )
                         VALUES (
                            ?, ?, ?, ?, ?, ?, 0, NULL, NULL
                         )
                         ON CONFLICT (
                            challenge_id,
                            youth_id
                         )
                         DO UPDATE SET
                            user_id =
                                excluded.user_id,
                            campfire_id =
                                excluded.campfire_id,
                            joined_at =
                                excluded.joined_at,
                            last_seen_at_ms =
                                excluded.last_seen_at_ms,
                            ready = 0,
                            ready_at = NULL,
                            left_at = NULL`,
                        [
                            challenge.id,
                            normalized.youthId,
                            normalized.userId,
                            selectedCampfireId,
                            timestamp,
                            currentMs
                        ]
                    );

                    await run(
                        database,
                        'COMMIT'
                    );

                    return getLobbySnapshot(
                        challenge.id,
                        normalized,
                        false
                    );
                } catch (error) {
                    await run(
                        database,
                        'ROLLBACK'
                    ).catch(() => {});

                    throw error;
                }
            }
        );
    }

    async function leaveLobby(
        challengeId,
        actor
    ) {
        const normalized =
            normalizeActor(actor);

        if (!normalized.youthId) {
            throw new CampfireChallengeLobbyError(
                'A linked member account is required.',
                'MEMBER_ACCOUNT_REQUIRED',
                403
            );
        }

        await serializeTransaction(
            async () => {
                await run(
                    database,
                    'BEGIN IMMEDIATE'
                );

                try {
                    await requireLobbyOpen(
                        challengeId
                    );

                    const participant =
                        await getActiveParticipant(
                            challengeId,
                            normalized.youthId
                        );

                    if (!participant) {
                        throw new CampfireChallengeLobbyError(
                            'You are not currently joined to this lobby.',
                            'NOT_JOINED',
                            409
                        );
                    }

                    await releaseParticipantControllers(
                        participant,
                        'participant_left'
                    );

                    await run(
                        database,
                        `UPDATE campfire_challenge_participants
                         SET ready = 0,
                             ready_at = NULL,
                             left_at = ?
                         WHERE id = ?
                           AND left_at IS NULL`,
                        [
                            now(),
                            participant.id
                        ]
                    );

                    await run(
                        database,
                        'COMMIT'
                    );
                } catch (error) {
                    await run(
                        database,
                        'ROLLBACK'
                    ).catch(() => {});

                    throw error;
                }
            }
        );

        return getLobbySnapshot(
            challengeId,
            normalized,
            false
        );
    }

    async function setReady(
        challengeId,
        actor,
        value
    ) {
        const normalized =
            normalizeActor(actor);

        const ready =
            normalizeReady(value);

        if (!normalized.youthId) {
            throw new CampfireChallengeLobbyError(
                'A linked member account is required.',
                'MEMBER_ACCOUNT_REQUIRED',
                403
            );
        }

        if (ready === null) {
            throw new CampfireChallengeLobbyError(
                'Ready state must be true or false.',
                'INVALID_READY_STATE',
                400
            );
        }

        await requireLobbyOpen(
            challengeId
        );

        const timestamp =
            now();

        const result = await run(
            database,
            `UPDATE campfire_challenge_participants
             SET ready = ?,
                 ready_at = ?,
                 last_seen_at_ms = ?
             WHERE challenge_id = ?
               AND youth_id = ?
               AND left_at IS NULL`,
            [
                ready,
                ready
                    ? timestamp
                    : null,
                nowMs(),
                challengeId,
                normalized.youthId
            ]
        );

        if (
            Number(result.changes) !== 1
        ) {
            throw new CampfireChallengeLobbyError(
                'Join the lobby before changing Ready state.',
                'NOT_JOINED',
                409
            );
        }

        return getLobbySnapshot(
            challengeId,
            normalized,
            false
        );
    }

    async function heartbeat(
        challengeId,
        actor
    ) {
        const normalized =
            normalizeActor(actor);

        if (!normalized.youthId) {
            throw new CampfireChallengeLobbyError(
                'A linked member account is required.',
                'MEMBER_ACCOUNT_REQUIRED',
                403
            );
        }

        await requireLobbyOpen(
            challengeId
        );

        const result = await run(
            database,
            `UPDATE campfire_challenge_participants
             SET last_seen_at_ms = ?
             WHERE challenge_id = ?
               AND youth_id = ?
               AND left_at IS NULL`,
            [
                nowMs(),
                challengeId,
                normalized.youthId
            ]
        );

        if (
            Number(result.changes) !== 1
        ) {
            throw new CampfireChallengeLobbyError(
                'Join the lobby before sending presence.',
                'NOT_JOINED',
                409
            );
        }

        return {
            success: true
        };
    }

    async function requireChatActor(
        challengeId,
        actor,
        isManager
    ) {
        const normalized =
            normalizeActor(actor);

        await requireLobbyOpen(
            challengeId
        );

        if (isManager) {
            if (
                !normalized.userId &&
                !normalized.youthId
            ) {
                throw new CampfireChallengeLobbyError(
                    'Authentication required.',
                    'AUTH_REQUIRED',
                    401
                );
            }

            return normalized;
        }

        if (!normalized.youthId) {
            throw new CampfireChallengeLobbyError(
                'A linked member account is required.',
                'MEMBER_ACCOUNT_REQUIRED',
                403
            );
        }

        const participant =
            await getActiveParticipant(
                challengeId,
                normalized.youthId
            );

        if (!participant) {
            throw new CampfireChallengeLobbyError(
                'Join the lobby before using lobby chat.',
                'NOT_JOINED',
                409
            );
        }

        return normalized;
    }

    async function sendMessage(
        challengeId,
        actor,
        value,
        isManager = false
    ) {
        const normalized =
            await requireChatActor(
                challengeId,
                actor,
                isManager
            );

        const message =
            normalizeMessage(value);

        if (!message) {
            throw new CampfireChallengeLobbyError(
                `Lobby messages must be 1–${MAX_MESSAGE_LENGTH} characters.`,
                'INVALID_MESSAGE',
                400
            );
        }

        const result = await run(
            database,
            `INSERT INTO
                campfire_challenge_lobby_messages (
                    challenge_id,
                    youth_id,
                    user_id,
                    message,
                    created_at
                )
             VALUES (?, ?, ?, ?, ?)`,
            [
                challengeId,
                normalized.youthId,
                normalized.userId,
                message,
                now()
            ]
        );

        return {
            id: result.lastID
        };
    }


    const CAMPFIRE_CHALLENGE_CHAT_REACTIONS =
        new Set(
            [
            "❤️",
            "👍",
            "😂",
            "🙏",
            "🔥"
        ]
        );

    function parseChallengeReactions(value) {
        if (
            value &&
            typeof value === 'object' &&
            !Array.isArray(value)
        ) {
            return value;
        }

        if (typeof value !== 'string') {
            return {};
        }

        try {
            const parsed = JSON.parse(value);

            return (
                parsed &&
                typeof parsed === 'object' &&
                !Array.isArray(parsed)
            )
                ? parsed
                : {};
        } catch (error) {
            return {};
        }
    }

    async function toggleReaction(
        challengeId,
        actor,
        rawMessageId,
        rawEmoji
    ) {
        const normalized =
            normalizeActor(actor);

        const messageId =
            normalizePositiveInteger(
                rawMessageId
            );

        const emoji =
            typeof rawEmoji === 'string'
                ? rawEmoji.trim()
                : '';

        if (!messageId) {
            throw new CampfireChallengeLobbyError(
                'Invalid lobby message.',
                'INVALID_MESSAGE_ID',
                400
            );
        }

        if (
            !CAMPFIRE_CHALLENGE_CHAT_REACTIONS.has(
                emoji
            )
        ) {
            throw new CampfireChallengeLobbyError(
                'Unsupported reaction.',
                'INVALID_REACTION',
                400
            );
        }

        if (!normalized.youthId) {
            throw new CampfireChallengeLobbyError(
                'A linked member account is required to react.',
                'MEMBER_ACCOUNT_REQUIRED',
                403
            );
        }

        return serializeTransaction(
            async () => {
                const challenge =
                    await requireLobbyOpen(
                        challengeId
                    );

                const participant =
                    await getActiveParticipant(
                        challenge.id,
                        normalized.youthId
                    );

                if (!participant) {
                    throw new CampfireChallengeLobbyError(
                        'Join this Challenge before reacting.',
                        'LOBBY_JOIN_REQUIRED',
                        403
                    );
                }

                const row =
                    await get(
                        database,
                        `SELECT
                            id,
                            reactions,
                            deleted_at
                         FROM
                            campfire_challenge_lobby_messages
                         WHERE id = ?
                           AND challenge_id = ?`,
                        [
                            messageId,
                            challenge.id
                        ]
                    );

                if (!row) {
                    throw new CampfireChallengeLobbyError(
                        'Lobby message not found.',
                        'MESSAGE_NOT_FOUND',
                        404
                    );
                }

                if (row.deleted_at) {
                    throw new CampfireChallengeLobbyError(
                        'Deleted messages cannot receive reactions.',
                        'MESSAGE_DELETED',
                        409
                    );
                }

                const reactions =
                    parseChallengeReactions(
                        row.reactions
                    );

                const actorKey =
                    `youth:${normalized.youthId}`;

                let removedSameReaction =
                    false;

                Object.keys(reactions).forEach(
                    key => {
                        if (
                            !Array.isArray(
                                reactions[key]
                            )
                        ) {
                            reactions[key] = [];
                        }

                        const index =
                            reactions[key]
                                .indexOf(
                                    actorKey
                                );

                        if (index >= 0) {
                            reactions[key].splice(
                                index,
                                1
                            );

                            if (key === emoji) {
                                removedSameReaction =
                                    true;
                            }
                        }
                    }
                );

                if (!removedSameReaction) {
                    if (
                        !Array.isArray(
                            reactions[emoji]
                        )
                    ) {
                        reactions[emoji] = [];
                    }

                    reactions[emoji].push(
                        actorKey
                    );
                }

                Object.keys(reactions).forEach(
                    key => {
                        if (
                            !Array.isArray(
                                reactions[key]
                            ) ||
                            reactions[key].length === 0
                        ) {
                            delete reactions[key];
                        }
                    }
                );

                await run(
                    database,
                    `UPDATE
                        campfire_challenge_lobby_messages
                     SET reactions = ?
                     WHERE id = ?
                       AND challenge_id = ?
                       AND deleted_at IS NULL`,
                    [
                        JSON.stringify(
                            reactions
                        ),
                        messageId,
                        challenge.id
                    ]
                );

                return {
                    id:
                        messageId,
                    reactions
                };
            }
        );
    }

    async function editMessage(
        challengeId,
        messageId,
        actor,
        value
    ) {
        const normalized =
            normalizeActor(actor);

        await requireLobbyOpen(
            challengeId
        );

        const id =
            normalizePositiveInteger(
                messageId
            );

        if (!id) {
            throw new CampfireChallengeLobbyError(
                'Invalid lobby message ID.',
                'INVALID_MESSAGE_ID',
                400
            );
        }

        const message =
            normalizeMessage(value);

        if (!message) {
            throw new CampfireChallengeLobbyError(
                `Lobby messages must be 1–${MAX_MESSAGE_LENGTH} characters.`,
                'INVALID_MESSAGE',
                400
            );
        }

        const row = await get(
            database,
            `SELECT *
             FROM campfire_challenge_lobby_messages
             WHERE id = ?
               AND challenge_id = ?`,
            [
                id,
                challengeId
            ]
        );

        if (!row) {
            throw new CampfireChallengeLobbyError(
                'Lobby message not found.',
                'MESSAGE_NOT_FOUND',
                404
            );
        }

        if (row.deleted_at) {
            throw new CampfireChallengeLobbyError(
                'Deleted lobby messages cannot be edited.',
                'MESSAGE_DELETED',
                409
            );
        }

        const owns =
            (
                normalized.youthId &&
                Number(row.youth_id) ===
                    normalized.youthId
            ) ||
            (
                normalized.userId &&
                Number(row.user_id) ===
                    normalized.userId
            );

        if (!owns) {
            throw new CampfireChallengeLobbyError(
                'You can edit only your own lobby messages.',
                'MESSAGE_EDIT_FORBIDDEN',
                403
            );
        }

        await run(
            database,
            `UPDATE campfire_challenge_lobby_messages
             SET message = ?,
                 updated_at = ?
             WHERE id = ?
               AND challenge_id = ?
               AND deleted_at IS NULL`,
            [
                message,
                now(),
                id,
                challengeId
            ]
        );

        return {
            id
        };
    }

    async function deleteMessage(
        challengeId,
        messageId,
        actor,
        isManager = false
    ) {
        const normalized =
            normalizeActor(actor);

        const id =
            normalizePositiveInteger(
                messageId
            );

        if (!id) {
            throw new CampfireChallengeLobbyError(
                'Invalid lobby message ID.',
                'INVALID_MESSAGE_ID',
                400
            );
        }

        const row = await get(
            database,
            `SELECT *
             FROM campfire_challenge_lobby_messages
             WHERE id = ?
               AND challenge_id = ?`,
            [
                id,
                challengeId
            ]
        );

        if (!row) {
            throw new CampfireChallengeLobbyError(
                'Lobby message not found.',
                'MESSAGE_NOT_FOUND',
                404
            );
        }

        if (row.deleted_at) {
            throw new CampfireChallengeLobbyError(
                'Lobby message is already deleted.',
                'MESSAGE_ALREADY_DELETED',
                409
            );
        }

        const owns =
            (
                normalized.youthId &&
                Number(row.youth_id) ===
                    normalized.youthId
            ) ||
            (
                normalized.userId &&
                Number(row.user_id) ===
                    normalized.userId
            );

        if (
            !owns &&
            !isManager
        ) {
            throw new CampfireChallengeLobbyError(
                'You can delete only your own lobby messages.',
                'MESSAGE_DELETE_FORBIDDEN',
                403
            );
        }

        await run(
            database,
            `UPDATE campfire_challenge_lobby_messages
             SET message = '',
                 deleted_at = ?,
                 deleted_by_user_id = ?,
                 deletion_kind = ?
             WHERE id = ?
               AND challenge_id = ?
               AND deleted_at IS NULL`,
            [
                now(),
                normalized.userId,
                owns
                    ? 'author'
                    : 'moderator',
                id,
                challengeId
            ]
        );

        return {
            id,
            deletion_kind:
                owns
                    ? 'author'
                    : 'moderator'
        };
    }

    return Object.freeze({
        openLobby,
        closeLobby,
        getCurrentLobby,
        getLobbySnapshot,
        joinLobby,
        leaveLobby,
        setReady,
        heartbeat,
        sendMessage,
        toggleReaction,
        editMessage,
        deleteMessage
    });
}

module.exports = {
    CampfireChallengeLobbyError,
    LOBBY_OPEN_STATUS,
    LOBBY_CLOSED_STATUS,
    PRESENCE_TTL_MS,
    MAX_MESSAGE_LENGTH,
    ensureCampfireChallengeLobbySchema,
    createCampfireChallengeLobbyService
};
