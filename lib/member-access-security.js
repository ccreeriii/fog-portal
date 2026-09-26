'use strict';

const crypto = require('crypto');
const {
    databaseRun,
    databaseGet,
    databaseAll,
    databaseExec,
    withImmediateTransaction
} = require('./email-security');

const MEMBER_ACCESS_CODE_BYTES = 32;
const MEMBER_ACCESS_ACTIVATION_TOKEN_BYTES = 32;
const MEMBER_ACCESS_ACTIVATION_TTL_MS = 15 * 60 * 1000;
const MEMBER_ACCESS_VALUE_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const MEMBER_ACCESS_ACTIVATION_SOURCES = new Set(['member_access', 'legacy_claim']);

function normalizePositiveInteger(value) {
    const normalized = typeof value === 'number'
        ? value
        : typeof value === 'string' && /^[1-9]\d*$/.test(value)
            ? Number(value)
            : NaN;
    return Number.isSafeInteger(normalized) && normalized > 0 ? normalized : null;
}

function normalizeMemberAccessValue(value) {
    if (typeof value !== 'string' || !MEMBER_ACCESS_VALUE_PATTERN.test(value)) return null;
    try {
        const decoded = Buffer.from(value, 'base64url');
        return decoded.length === MEMBER_ACCESS_CODE_BYTES && decoded.toString('base64url') === value
            ? value
            : null;
    } catch (error) {
        return null;
    }
}

function hashMemberAccessActivationToken(rawToken) {
    const normalized = normalizeMemberAccessValue(rawToken);
    if (!normalized) return null;
    return crypto.createHash('sha256')
        .update('koinonia-member-access-activation-v1')
        .update('\0')
        .update(normalized)
        .digest('hex');
}

async function initializeMemberAccessSchema(database) {
    await databaseExec(database, `
        CREATE TABLE IF NOT EXISTS member_access_codes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            youth_id INTEGER NOT NULL,
            access_code TEXT NOT NULL UNIQUE,
            created_at INTEGER NOT NULL,
            created_by_user_id INTEGER NOT NULL,
            revoked_at INTEGER,
            revoked_by_user_id INTEGER
        );
        CREATE INDEX IF NOT EXISTS member_access_codes_youth_idx
            ON member_access_codes(youth_id, created_at DESC);
        CREATE UNIQUE INDEX IF NOT EXISTS member_access_codes_one_active_idx
            ON member_access_codes(youth_id)
            WHERE revoked_at IS NULL;

        CREATE TABLE IF NOT EXISTS member_access_activation_tokens (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            youth_id INTEGER NOT NULL,
            token_hash TEXT NOT NULL UNIQUE,
            source_type TEXT NOT NULL,
            source_id INTEGER NOT NULL,
            created_at INTEGER NOT NULL,
            expires_at INTEGER NOT NULL,
            revoked_at INTEGER,
            used_at INTEGER,
            consumed_by_user_id INTEGER
        );
        CREATE INDEX IF NOT EXISTS member_access_activation_youth_idx
            ON member_access_activation_tokens(youth_id, created_at DESC);
        CREATE UNIQUE INDEX IF NOT EXISTS member_access_activation_one_pending_idx
            ON member_access_activation_tokens(youth_id)
            WHERE used_at IS NULL AND revoked_at IS NULL;
    `);
}

function createMemberAccessStore({
    database,
    now = () => Date.now(),
    randomBytes = crypto.randomBytes
} = {}) {
    if (!database || typeof now !== 'function' || typeof randomBytes !== 'function') {
        throw new TypeError('database, now, and randomBytes are required');
    }

    const transactionDatabase = Object.freeze({
        run: (sql, params = []) => databaseRun(database, sql, params),
        get: (sql, params = []) => databaseGet(database, sql, params),
        all: (sql, params = []) => databaseAll(database, sql, params)
    });

    function createRandomValue(byteCount) {
        const value = randomBytes(byteCount);
        if (!Buffer.isBuffer(value) || value.length !== byteCount) {
            throw new TypeError(`randomBytes must return exactly ${byteCount} bytes`);
        }
        return value.toString('base64url');
    }

    function serializeAccessRecord(record) {
        if (!record) return null;
        return Object.freeze({
            id: record.id,
            youthId: record.youth_id,
            accessCode: record.access_code,
            createdAt: record.created_at,
            createdByUserId: record.created_by_user_id,
            revokedAt: record.revoked_at,
            revokedByUserId: record.revoked_by_user_id,
            status: record.revoked_at === null ? 'active' : 'revoked'
        });
    }

    async function issueAccess({ youthId, createdByUserId, rotate = false, validate = null } = {}) {
        const normalizedYouthId = normalizePositiveInteger(youthId);
        const normalizedActorId = normalizePositiveInteger(createdByUserId);
        if (!normalizedYouthId || !normalizedActorId) {
            throw new TypeError('Valid youthId and createdByUserId are required');
        }
        if (typeof rotate !== 'boolean') throw new TypeError('rotate must be a boolean');

        return withImmediateTransaction(database, async () => {
            if (validate !== null) {
                if (typeof validate !== 'function') throw new TypeError('Access validation must be a function');
                await validate(Object.freeze({
                    youthId: normalizedYouthId,
                    createdByUserId: normalizedActorId
                }), transactionDatabase);
            }

            const existing = await databaseGet(
                database,
                `SELECT id, youth_id, access_code, created_at, created_by_user_id,
                        revoked_at, revoked_by_user_id
                 FROM member_access_codes
                 WHERE youth_id = ? AND revoked_at IS NULL`,
                [normalizedYouthId]
            );
            if (existing && !rotate) {
                return Object.freeze({ ...serializeAccessRecord(existing), created: false, rotated: false });
            }

            const changedAt = Math.trunc(now());
            if (existing) {
                await databaseRun(
                    database,
                    `UPDATE member_access_codes
                     SET revoked_at = ?, revoked_by_user_id = ?
                     WHERE id = ? AND revoked_at IS NULL`,
                    [changedAt, normalizedActorId, existing.id]
                );
                await databaseRun(
                    database,
                    `UPDATE member_access_activation_tokens
                     SET revoked_at = ?
                     WHERE youth_id = ? AND source_type = 'member_access'
                       AND used_at IS NULL AND revoked_at IS NULL`,
                    [changedAt, normalizedYouthId]
                );
            }

            const accessCode = createRandomValue(MEMBER_ACCESS_CODE_BYTES);
            const inserted = await databaseRun(
                database,
                `INSERT INTO member_access_codes
                    (youth_id, access_code, created_at, created_by_user_id)
                 VALUES (?, ?, ?, ?)`,
                [normalizedYouthId, accessCode, changedAt, normalizedActorId]
            );
            return Object.freeze({
                id: inserted.lastID,
                youthId: normalizedYouthId,
                accessCode,
                createdAt: changedAt,
                createdByUserId: normalizedActorId,
                revokedAt: null,
                revokedByUserId: null,
                status: 'active',
                created: true,
                rotated: Boolean(existing)
            });
        });
    }

    async function getActiveByCode(rawCode) {
        const accessCode = normalizeMemberAccessValue(rawCode);
        if (!accessCode) return null;
        const record = await databaseGet(
            database,
            `SELECT id, youth_id, access_code, created_at, created_by_user_id,
                    revoked_at, revoked_by_user_id
             FROM member_access_codes
             WHERE access_code = ? AND revoked_at IS NULL`,
            [accessCode]
        );
        return serializeAccessRecord(record);
    }

    async function getStatus(youthId) {
        const normalizedYouthId = normalizePositiveInteger(youthId);
        if (!normalizedYouthId) throw new TypeError('A valid youthId is required');
        const record = await databaseGet(
            database,
            `SELECT id, youth_id, access_code, created_at, created_by_user_id,
                    revoked_at, revoked_by_user_id
             FROM member_access_codes
             WHERE youth_id = ? ORDER BY id DESC LIMIT 1`,
            [normalizedYouthId]
        );
        return serializeAccessRecord(record);
    }

    async function revokeAccess({ youthId, revokedByUserId } = {}) {
        const normalizedYouthId = normalizePositiveInteger(youthId);
        const normalizedActorId = normalizePositiveInteger(revokedByUserId);
        if (!normalizedYouthId || !normalizedActorId) {
            throw new TypeError('Valid youthId and revokedByUserId are required');
        }
        return withImmediateTransaction(database, async () => {
            const revokedAt = Math.trunc(now());
            const result = await databaseRun(
                database,
                `UPDATE member_access_codes
                 SET revoked_at = ?, revoked_by_user_id = ?
                 WHERE youth_id = ? AND revoked_at IS NULL`,
                [revokedAt, normalizedActorId, normalizedYouthId]
            );
            await databaseRun(
                database,
                `UPDATE member_access_activation_tokens
                 SET revoked_at = ?
                 WHERE youth_id = ? AND source_type = 'member_access'
                   AND used_at IS NULL AND revoked_at IS NULL`,
                [revokedAt, normalizedYouthId]
            );
            return Object.freeze({ revoked: result.changes > 0, revokedAt });
        });
    }

    async function issueActivation({ youthId, sourceType, sourceId } = {}) {
        const normalizedYouthId = normalizePositiveInteger(youthId);
        const normalizedSourceId = normalizePositiveInteger(sourceId);
        if (!normalizedYouthId || !normalizedSourceId || !MEMBER_ACCESS_ACTIVATION_SOURCES.has(sourceType)) {
            throw new TypeError('Valid activation source is required');
        }

        const rawToken = createRandomValue(MEMBER_ACCESS_ACTIVATION_TOKEN_BYTES);
        const tokenHash = hashMemberAccessActivationToken(rawToken);
        return withImmediateTransaction(database, async () => {
            const source = sourceType === 'member_access'
                ? await databaseGet(
                    database,
                    `SELECT id FROM member_access_codes
                     WHERE id = ? AND youth_id = ? AND revoked_at IS NULL`,
                    [normalizedSourceId, normalizedYouthId]
                )
                : await databaseGet(
                    database,
                    `SELECT id FROM account_claim_tokens
                     WHERE id = ? AND youth_id = ? AND revoked_at IS NULL AND used_at IS NULL`,
                    [normalizedSourceId, normalizedYouthId]
                );
            if (!source) return null;

            const createdAt = Math.trunc(now());
            const expiresAt = createdAt + MEMBER_ACCESS_ACTIVATION_TTL_MS;
            await databaseRun(
                database,
                `UPDATE member_access_activation_tokens
                 SET revoked_at = ?
                 WHERE youth_id = ? AND used_at IS NULL AND revoked_at IS NULL`,
                [createdAt, normalizedYouthId]
            );
            const inserted = await databaseRun(
                database,
                `INSERT INTO member_access_activation_tokens
                    (youth_id, token_hash, source_type, source_id, created_at, expires_at)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [normalizedYouthId, tokenHash, sourceType, normalizedSourceId, createdAt, expiresAt]
            );
            return Object.freeze({
                id: inserted.lastID,
                youthId: normalizedYouthId,
                rawToken,
                createdAt,
                expiresAt,
                sourceType,
                sourceId: normalizedSourceId
            });
        });
    }

    async function getUsableActivation(rawToken) {
        const tokenHash = hashMemberAccessActivationToken(rawToken);
        if (!tokenHash) return null;
        const record = await databaseGet(
            database,
            `SELECT id, youth_id, source_type, source_id, created_at, expires_at
             FROM member_access_activation_tokens
             WHERE token_hash = ? AND used_at IS NULL AND revoked_at IS NULL
               AND expires_at > ?`,
            [tokenHash, Math.trunc(now())]
        );
        return record ? Object.freeze({
            id: record.id,
            youthId: record.youth_id,
            sourceType: record.source_type,
            sourceId: record.source_id,
            createdAt: record.created_at,
            expiresAt: record.expires_at
        }) : null;
    }

    async function consumeActivationWithMutation({ rawToken, consumedByUserId } = {}, mutation) {
        if (typeof mutation !== 'function') throw new TypeError('A database mutation callback is required');
        const tokenHash = hashMemberAccessActivationToken(rawToken);
        const normalizedConsumerId = normalizePositiveInteger(consumedByUserId);
        if (!tokenHash || !normalizedConsumerId) return null;

        return withImmediateTransaction(database, async () => {
            const consumedAt = Math.trunc(now());
            const record = await databaseGet(
                database,
                `SELECT id, youth_id, source_type, source_id, created_at, expires_at
                 FROM member_access_activation_tokens
                 WHERE token_hash = ? AND used_at IS NULL AND revoked_at IS NULL
                   AND expires_at > ?`,
                [tokenHash, consumedAt]
            );
            if (!record) return null;
            const activation = Object.freeze({
                id: record.id,
                youthId: record.youth_id,
                sourceType: record.source_type,
                sourceId: record.source_id,
                createdAt: record.created_at,
                expiresAt: record.expires_at
            });
            const mutationResult = await mutation(activation, transactionDatabase);
            const consumed = await databaseRun(
                database,
                `UPDATE member_access_activation_tokens
                 SET used_at = ?, consumed_by_user_id = ?
                 WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ?`,
                [consumedAt, normalizedConsumerId, activation.id, consumedAt]
            );
            if (consumed.changes !== 1) {
                throw Object.assign(new Error('Member access activation consumption failed'), {
                    code: 'MEMBER_ACCESS_ACTIVATION_CONFLICT'
                });
            }
            return Object.freeze({
                id: activation.id,
                youthId: activation.youthId,
                usedAt: consumedAt,
                consumedByUserId: normalizedConsumerId,
                mutationResult
            });
        });
    }

    return Object.freeze({
        issueAccess,
        getActiveByCode,
        getStatus,
        revokeAccess,
        issueActivation,
        getUsableActivation,
        consumeActivationWithMutation
    });
}

module.exports = {
    MEMBER_ACCESS_CODE_BYTES,
    MEMBER_ACCESS_ACTIVATION_TTL_MS,
    normalizeMemberAccessValue,
    hashMemberAccessActivationToken,
    initializeMemberAccessSchema,
    createMemberAccessStore
};
