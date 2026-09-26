'use strict';

const MIN_CHALLENGE_TEAMS = 2;
const MAX_CHALLENGE_TEAMS = 5;
const MIN_CHALLENGE_TITLE_LENGTH = 3;
const MAX_CHALLENGE_TITLE_LENGTH = 120;
const SETUP_STATUS = 'setup';
const CANCELLED_STATUS = 'cancelled';
const COMPLETED_STATUS = 'completed';

class CampfireChallengeError extends Error {
    constructor(message, code = 'CAMPFIRE_CHALLENGE_ERROR', statusCode = 500) {
        super(message);
        this.name = 'CampfireChallengeError';
        this.code = code;
        this.statusCode = statusCode;
    }
}

function run(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function callback(error) {
            if (error) return reject(error);
            return resolve({ lastID: this.lastID, changes: this.changes });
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

function quoteIdentifier(value) {
    return `"${String(value).replaceAll('"', '""')}"`;
}

function normalizePositiveInteger(value) {
    const number = typeof value === 'number'
        ? value
        : typeof value === 'string' && /^[1-9]\d*$/.test(value)
            ? Number(value)
            : NaN;
    return Number.isSafeInteger(number) && number > 0 ? number : null;
}

function normalizeGamesEnabled(value) {
    if (value === 0 || value === 1) return value;
    return null;
}

function normalizeChallengeTitle(value) {
    if (typeof value !== 'string') return null;
    const title = value.trim();
    if (
        title.length < MIN_CHALLENGE_TITLE_LENGTH ||
        title.length > MAX_CHALLENGE_TITLE_LENGTH
    ) {
        return null;
    }
    return title;
}

function normalizeCampfireIds(value) {
    if (!Array.isArray(value)) {
        throw new CampfireChallengeError(
            'Campfire selections must be provided as a list.',
            'INVALID_CAMPFIRE_SELECTION',
            400
        );
    }
    if (value.length < MIN_CHALLENGE_TEAMS) {
        throw new CampfireChallengeError(
            `Select at least ${MIN_CHALLENGE_TEAMS} Campfires.`,
            'TOO_FEW_CAMPFIRES',
            400
        );
    }
    if (value.length > MAX_CHALLENGE_TEAMS) {
        throw new CampfireChallengeError(
            `Select no more than ${MAX_CHALLENGE_TEAMS} Campfires.`,
            'TOO_MANY_CAMPFIRES',
            400
        );
    }

    const ids = value.map(normalizePositiveInteger);
    if (ids.some(id => id === null)) {
        throw new CampfireChallengeError(
            'Each selected Campfire must have a valid ID.',
            'INVALID_CAMPFIRE_ID',
            400
        );
    }
    if (new Set(ids).size !== ids.length) {
        throw new CampfireChallengeError(
            'A Campfire may only be selected once.',
            'DUPLICATE_CAMPFIRE',
            400
        );
    }
    return ids;
}

async function ensureCampfireChallengeSchema(database) {
    if (!database) throw new TypeError('A SQLite database is required');

    const columns = await all(database, 'PRAGMA table_info(small_groups)');
    if (columns.length === 0) {
        throw new Error('required table is missing: small_groups');
    }
    if (!columns.some(column => column.name === 'games_enabled')) {
        await run(
            database,
            `ALTER TABLE ${quoteIdentifier('small_groups')}
             ADD COLUMN games_enabled INTEGER NOT NULL DEFAULT 0
                 CHECK (games_enabled IN (0, 1))`
        );
    }

    await run(database, `CREATE TABLE IF NOT EXISTS campfire_challenges (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL
            CHECK (length(trim(title)) BETWEEN 3 AND 120),
        status TEXT NOT NULL DEFAULT 'setup'
            CHECK (length(trim(status)) BETWEEN 1 AND 32),
        created_by_user_id INTEGER NOT NULL,
        created_by_youth_id INTEGER,
        host_user_id INTEGER NOT NULL,
        host_youth_id INTEGER,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (created_by_user_id) REFERENCES users(id),
        FOREIGN KEY (created_by_youth_id) REFERENCES youth(id),
        FOREIGN KEY (host_user_id) REFERENCES users(id),
        FOREIGN KEY (host_youth_id) REFERENCES youth(id)
    )`);

    await run(database, `CREATE TABLE IF NOT EXISTS campfire_challenge_teams (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        challenge_id INTEGER NOT NULL,
        campfire_id INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE (challenge_id, campfire_id),
        FOREIGN KEY (challenge_id) REFERENCES campfire_challenges(id) ON DELETE CASCADE,
        FOREIGN KEY (campfire_id) REFERENCES small_groups(id)
    )`);

    await run(database, `CREATE INDEX IF NOT EXISTS idx_campfire_challenges_status_updated
        ON campfire_challenges (status, updated_at DESC, id DESC)`);
    await run(database, `CREATE INDEX IF NOT EXISTS idx_campfire_challenge_teams_campfire
        ON campfire_challenge_teams (campfire_id, challenge_id)`);
}

function createCampfireChallengeService({ database, now, nowMs = () => Date.now() }) {
    if (!database) throw new TypeError('A SQLite database is required');
    if (typeof now !== 'function') throw new TypeError('A timestamp provider is required');
    if (typeof nowMs !== 'function') throw new TypeError('A millisecond timestamp provider is required');

    let transactionQueue = Promise.resolve();
    const serializeTransaction = task => {
        const result = transactionQueue.then(task, task);
        transactionQueue = result.catch(() => {});
        return result;
    };

    async function validateEligibleCampfires(ids) {
        const placeholders = ids.map(() => '?').join(', ');
        const rows = await all(
            database,
            `SELECT id, name, group_type, games_enabled
               FROM small_groups
              WHERE id IN (${placeholders})`,
            ids
        );
        const byId = new Map(rows.map(row => [Number(row.id), row]));

        for (const id of ids) {
            const group = byId.get(id);
            if (!group) {
                throw new CampfireChallengeError(
                    `Selected group ${id} does not exist.`,
                    'CAMPFIRE_NOT_FOUND',
                    400
                );
            }
            if (group.group_type !== 'campfire') {
                throw new CampfireChallengeError(
                    `Selected group ${id} is not a Campfire.`,
                    'GROUP_IS_NOT_CAMPFIRE',
                    400
                );
            }
            if (Number(group.games_enabled) !== 1) {
                throw new CampfireChallengeError(
                    `Selected Campfire ${id} is not enabled for Games.`,
                    'CAMPFIRE_GAMES_DISABLED',
                    400
                );
            }
        }
        return ids.map(id => byId.get(id));
    }

    async function getChallenge(challengeId) {
        const id = normalizePositiveInteger(challengeId);
        if (!id) {
            throw new CampfireChallengeError('Invalid Challenge ID.', 'INVALID_CHALLENGE_ID', 400);
        }
        const challenge = await get(
            database,
            `SELECT c.id, c.title, c.status,
                    c.created_by_user_id, c.created_by_youth_id,
                    c.host_user_id, c.host_youth_id,
                    c.created_at, c.updated_at,
                    u.username AS created_by_username
               FROM campfire_challenges c
               LEFT JOIN users u ON u.id = c.created_by_user_id
              WHERE c.id = ?`,
            [id]
        );
        if (!challenge) {
            throw new CampfireChallengeError('Challenge not found.', 'CHALLENGE_NOT_FOUND', 404);
        }
        const teams = await all(
            database,
            `SELECT t.id, t.campfire_id, t.created_at,
                    g.name, g.logo, g.leader_id,
                    (SELECT COUNT(*)
                       FROM small_group_members m
                      WHERE m.group_id = g.id
                        AND m.status = 'Approved') AS member_count
               FROM campfire_challenge_teams t
               JOIN small_groups g ON g.id = t.campfire_id
              WHERE t.challenge_id = ?
              ORDER BY lower(g.name), g.id`,
            [id]
        );
        return { ...challenge, teams };
    }

    async function listChallenges() {
        const rows = await all(
            database,
            `SELECT c.id, c.title, c.status,
                    c.created_by_user_id, c.created_by_youth_id,
                    c.host_user_id, c.host_youth_id,
                    c.created_at, c.updated_at,
                    u.username AS created_by_username,
                    COUNT(t.id) AS team_count
               FROM campfire_challenges c
               LEFT JOIN users u ON u.id = c.created_by_user_id
               LEFT JOIN campfire_challenge_teams t ON t.challenge_id = c.id
              WHERE c.status <> ?
              GROUP BY c.id
              ORDER BY c.updated_at DESC, c.id DESC`,
            [CANCELLED_STATUS]
        );
        return rows;
    }

    async function listEligibleCampfires() {
        return all(
            database,
            `SELECT g.id, g.name, g.logo, g.leader_id,
                    y.name AS leader_name,
                    (SELECT COUNT(*)
                       FROM small_group_members m
                      WHERE m.group_id = g.id
                        AND m.status = 'Approved') AS member_count
               FROM small_groups g
               LEFT JOIN youth y ON y.id = g.leader_id
              WHERE g.group_type = 'campfire'
                AND g.games_enabled = 1
              ORDER BY lower(g.name), g.id`
        );
    }

    async function setCampfireGamesEnabled(groupId, value) {
        const id = normalizePositiveInteger(groupId);
        const gamesEnabled = normalizeGamesEnabled(value);
        if (!id) {
            throw new CampfireChallengeError('Invalid group ID.', 'INVALID_GROUP_ID', 400);
        }
        if (gamesEnabled === null) {
            throw new CampfireChallengeError(
                'games_enabled must be 0 or 1.',
                'INVALID_GAMES_ENABLED',
                400
            );
        }

        const group = await get(
            database,
            'SELECT id, group_type FROM small_groups WHERE id = ?',
            [id]
        );
        if (!group) {
            throw new CampfireChallengeError('Group not found.', 'GROUP_NOT_FOUND', 404);
        }
        if (group.group_type !== 'campfire') {
            throw new CampfireChallengeError(
                'Fire Circles cannot be enabled for Games.',
                'FIRE_CIRCLE_GAMES_FORBIDDEN',
                400
            );
        }

        await run(database, 'UPDATE small_groups SET games_enabled = ? WHERE id = ?', [gamesEnabled, id]);
        return { id, games_enabled: gamesEnabled };
    }

    function validateChallengeInput(input) {
        const title = normalizeChallengeTitle(input && input.title);
        if (!title) {
            throw new CampfireChallengeError(
                `Challenge title must be ${MIN_CHALLENGE_TITLE_LENGTH}–${MAX_CHALLENGE_TITLE_LENGTH} characters.`,
                'INVALID_CHALLENGE_TITLE',
                400
            );
        }
        return {
            title,
            campfireIds: normalizeCampfireIds(input && input.campfire_ids)
        };
    }

    async function createChallenge(input, actor) {
        const fields = validateChallengeInput(input);
        const userId = normalizePositiveInteger(actor && actor.userId);
        const youthId = normalizePositiveInteger(actor && actor.youthId);
        if (!userId) {
            throw new CampfireChallengeError(
                'Challenge creation requires a canonical user account.',
                'CANONICAL_USER_REQUIRED',
                403
            );
        }

        return serializeTransaction(async () => {
            await run(database, 'BEGIN IMMEDIATE');
            try {
                await validateEligibleCampfires(fields.campfireIds);
                const timestamp = now();
                const created = await run(
                    database,
                    `INSERT INTO campfire_challenges (
                        title, status,
                        created_by_user_id, created_by_youth_id,
                        host_user_id, host_youth_id,
                        created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                    [fields.title, SETUP_STATUS, userId, youthId, userId, youthId, timestamp, timestamp]
                );
                for (const campfireId of fields.campfireIds) {
                    await run(
                        database,
                        `INSERT INTO campfire_challenge_teams
                            (challenge_id, campfire_id, created_at)
                         VALUES (?, ?, ?)`,
                        [created.lastID, campfireId, timestamp]
                    );
                }
                await run(database, 'COMMIT');
                return getChallenge(created.lastID);
            } catch (error) {
                await run(database, 'ROLLBACK').catch(() => {});
                throw error;
            }
        });
    }

    async function updateChallenge(challengeId, input) {
        const id = normalizePositiveInteger(challengeId);
        if (!id) {
            throw new CampfireChallengeError('Invalid Challenge ID.', 'INVALID_CHALLENGE_ID', 400);
        }
        const fields = validateChallengeInput(input);

        return serializeTransaction(async () => {
            await run(database, 'BEGIN IMMEDIATE');
            try {
                const current = await get(
                    database,
                    'SELECT id, status FROM campfire_challenges WHERE id = ?',
                    [id]
                );
                if (!current) {
                    throw new CampfireChallengeError('Challenge not found.', 'CHALLENGE_NOT_FOUND', 404);
                }
                if (current.status !== SETUP_STATUS) {
                    throw new CampfireChallengeError(
                        'Only setup Challenges may be edited.',
                        'CHALLENGE_NOT_EDITABLE',
                        409
                    );
                }
                await validateEligibleCampfires(fields.campfireIds);
                const timestamp = now();
                await run(
                    database,
                    'UPDATE campfire_challenges SET title = ?, updated_at = ? WHERE id = ?',
                    [fields.title, timestamp, id]
                );
                await run(database, 'DELETE FROM campfire_challenge_teams WHERE challenge_id = ?', [id]);
                for (const campfireId of fields.campfireIds) {
                    await run(
                        database,
                        `INSERT INTO campfire_challenge_teams
                            (challenge_id, campfire_id, created_at)
                         VALUES (?, ?, ?)`,
                        [id, campfireId, timestamp]
                    );
                }
                await run(database, 'COMMIT');
                return getChallenge(id);
            } catch (error) {
                await run(database, 'ROLLBACK').catch(() => {});
                throw error;
            }
        });
    }

    async function abortChallenge(challengeId, actor) {
        const id = normalizePositiveInteger(challengeId);
        const userId = normalizePositiveInteger(actor && actor.userId);
        if (!id) {
            throw new CampfireChallengeError('Invalid Challenge ID.', 'INVALID_CHALLENGE_ID', 400);
        }
        if (!userId) {
            throw new CampfireChallengeError(
                'Challenge abort requires a canonical user account.',
                'CANONICAL_USER_REQUIRED',
                403
            );
        }

        return serializeTransaction(async () => {
            await run(database, 'BEGIN IMMEDIATE');
            try {
                const current = await get(
                    database,
                    'SELECT id, status FROM campfire_challenges WHERE id = ?',
                    [id]
                );
                if (!current) {
                    throw new CampfireChallengeError('Challenge not found.', 'CHALLENGE_NOT_FOUND', 404);
                }
                if (current.status === COMPLETED_STATUS) {
                    throw new CampfireChallengeError(
                        'A completed Challenge cannot be aborted.',
                        'CHALLENGE_ALREADY_COMPLETED',
                        409
                    );
                }
                if (current.status === CANCELLED_STATUS) {
                    await run(database, 'COMMIT');
                    return {
                        challenge: await getChallenge(id),
                        already_cancelled: true,
                        cleanup: {
                            rounds_cancelled: 0,
                            controller_assignments_released: 0,
                            device_leases_released: 0,
                            participants_ended: 0
                        }
                    };
                }

                const timestamp = now();
                const timestampMs = Math.trunc(nowMs());
                const rounds = await run(
                    database,
                    `UPDATE campfire_challenge_rounds
                     SET status = 'cancelled',
                         completed_at_ms = COALESCE(completed_at_ms, ?),
                         updated_at = ?
                     WHERE challenge_id = ?
                       AND status IN ('setup', 'active', 'paused')`,
                    [timestampMs, timestamp, id]
                );
                const assignments = await run(
                    database,
                    `UPDATE campfire_challenge_controller_assignments
                     SET released_at = ?
                     WHERE challenge_id = ? AND released_at IS NULL`,
                    [timestamp, id]
                );
                const leases = await run(
                    database,
                    `UPDATE campfire_challenge_controller_leases
                     SET released_at_ms = ?,
                         released_by_user_id = ?,
                         release_reason = 'challenge_aborted'
                     WHERE challenge_id = ? AND released_at_ms IS NULL`,
                    [timestampMs, userId, id]
                );
                const participants = await run(
                    database,
                    `UPDATE campfire_challenge_participants
                     SET ready = 0,
                         ready_at = NULL,
                         left_at = COALESCE(left_at, ?)
                     WHERE challenge_id = ? AND left_at IS NULL`,
                    [timestamp, id]
                );
                const challenge = await run(
                    database,
                    `UPDATE campfire_challenges
                     SET status = ?, updated_at = ?
                     WHERE id = ? AND status <> ?`,
                    [CANCELLED_STATUS, timestamp, id, CANCELLED_STATUS]
                );
                if (challenge.changes !== 1) {
                    throw new CampfireChallengeError(
                        'Challenge state changed before it could be aborted.',
                        'CHALLENGE_ABORT_CONFLICT',
                        409
                    );
                }
                await run(database, 'COMMIT');
                return {
                    challenge: await getChallenge(id),
                    already_cancelled: false,
                    cleanup: {
                        rounds_cancelled: rounds.changes,
                        controller_assignments_released: assignments.changes,
                        device_leases_released: leases.changes,
                        participants_ended: participants.changes
                    }
                };
            } catch (error) {
                await run(database, 'ROLLBACK').catch(() => {});
                throw error;
            }
        });
    }

    return Object.freeze({
        listEligibleCampfires,
        setCampfireGamesEnabled,
        createChallenge,
        updateChallenge,
        abortChallenge,
        listChallenges,
        getChallenge
    });
}

module.exports = Object.freeze({
    MIN_CHALLENGE_TEAMS,
    MAX_CHALLENGE_TEAMS,
    MIN_CHALLENGE_TITLE_LENGTH,
    MAX_CHALLENGE_TITLE_LENGTH,
    SETUP_STATUS,
    CANCELLED_STATUS,
    CampfireChallengeError,
    normalizeGamesEnabled,
    normalizeChallengeTitle,
    normalizeCampfireIds,
    ensureCampfireChallengeSchema,
    createCampfireChallengeService
});
