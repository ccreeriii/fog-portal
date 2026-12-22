'use strict';

const crypto = require('node:crypto');

const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9._:-]{16,128}$/;
const MUTATING_METHODS = Object.freeze(new Set(['POST', 'PUT', 'PATCH', 'DELETE']));
const DEFAULT_TTL_DAYS = 7;
const DEFAULT_MAX_RESPONSE_BYTES = 512 * 1024;
const PRUNE_EVERY_N_WRITES = 20;

function dbRun(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            return resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function dbGet(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) return reject(err);
            return resolve(row || null);
        });
    });
}

async function initOfflineIdempotencySchema(db) {
    if (!db || typeof db.run !== 'function') {
        throw new TypeError('A valid SQLite database instance is required.');
    }

    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS offline_idempotency_keys (
            idempotency_key TEXT NOT NULL,
            actor_key TEXT NOT NULL,
            method TEXT NOT NULL,
            path TEXT NOT NULL,
            request_hash TEXT NOT NULL,
            status_code INTEGER NOT NULL,
            response_json TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            expires_at TEXT NOT NULL,
            PRIMARY KEY (idempotency_key, actor_key, method, path)
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_offline_idempotency_keys_expires_at
         ON offline_idempotency_keys (expires_at)`
    );
}

function canonicalizeJsonValue(value, depth = 0) {
    if (depth > 32) return null;
    if (value === null || value === undefined) return null;
    if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') {
        return value;
    }
    if (Array.isArray(value)) {
        return value.map((item) => canonicalizeJsonValue(item, depth + 1));
    }
    if (typeof value === 'object') {
        if (typeof value.toJSON === 'function') {
            return canonicalizeJsonValue(value.toJSON(), depth + 1);
        }
        const sorted = {};
        const keys = Object.keys(value).sort();
        for (let i = 0; i < keys.length; i += 1) {
            const key = keys[i];
            const child = value[key];
            if (child === undefined || typeof child === 'function' || typeof child === 'symbol') {
                continue;
            }
            sorted[key] = canonicalizeJsonValue(child, depth + 1);
        }
        return sorted;
    }
    return String(value);
}

function computeRequestHash(body) {
    const normalized = body === undefined || body === null ? {} : canonicalizeJsonValue(body);
    const serialized = JSON.stringify(normalized);
    return crypto.createHash('sha256').update(serialized || '', 'utf8').digest('hex');
}

function validateIdempotencyKey(rawHeader) {
    if (rawHeader === undefined || rawHeader === null) {
        return { present: false, valid: true, key: null };
    }
    if (typeof rawHeader !== 'string') {
        return { present: true, valid: false, key: null };
    }
    const trimmed = rawHeader.trim();
    if (!trimmed) {
        return { present: false, valid: true, key: null };
    }
    if (!IDEMPOTENCY_KEY_REGEX.test(trimmed)) {
        return { present: true, valid: false, key: null };
    }
    return { present: true, valid: true, key: trimmed };
}

function normalizeRoutePath(req) {
    const combined = `${req && req.baseUrl ? req.baseUrl : ''}${req && req.path ? req.path : ''}`;
    const rawPath = (combined || (req && req.originalUrl) || '/').split('?')[0];
    if (rawPath.length > 1 && rawPath.endsWith('/')) {
        return rawPath.slice(0, -1);
    }
    return rawPath;
}

function deriveAuthenticatedActorKey(auth) {
    if (!auth || typeof auth !== 'object') return null;
    const youthId = Number(auth.youthId);
    if (Number.isSafeInteger(youthId) && youthId > 0) {
        return `youth:${youthId}`;
    }
    const userId = Number(auth.userId);
    if (Number.isSafeInteger(userId) && userId > 0) {
        return `admin:${userId}`;
    }
    return null;
}

async function deriveActorKey(req, requestHash, options = {}) {
    let auth = req && req.auth ? req.auth : null;
    if (!auth && typeof options.loadOptionalAuth === 'function') {
        try {
            const loaded = await options.loadOptionalAuth(req);
            auth = (req && req.auth) || loaded || null;
        } catch (_err) {
            auth = null;
        }
    }

    const authedKey = deriveAuthenticatedActorKey(auth);
    if (authedKey) {
        return authedKey;
    }

    if (options.allowPublicActor === true && typeof requestHash === 'string' && requestHash.length > 0) {
        return `public:${requestHash}`;
    }

    return null;
}

function createIdempotencyMiddleware(dbOrGetter, options = {}) {
    const ttlDays = Number.isFinite(Number(options.ttlDays)) && Number(options.ttlDays) > 0
        ? Number(options.ttlDays)
        : DEFAULT_TTL_DAYS;
    const ttlMs = Math.round(ttlDays * 24 * 60 * 60 * 1000);
    const maxResponseBytes = Number.isFinite(Number(options.maxResponseBytes)) && Number(options.maxResponseBytes) > 0
        ? Number(options.maxResponseBytes)
        : DEFAULT_MAX_RESPONSE_BYTES;
    const allowPublicActor = options.allowPublicActor === true;
    const loadOptionalAuth = typeof options.loadOptionalAuth === 'function' ? options.loadOptionalAuth : null;

    const inFlight = new Map();
    let writesSincePrune = 0;

    return async function offlineIdempotencyGuard(req, res, next) {
        const method = String((req && req.method) || 'GET').toUpperCase();
        if (!MUTATING_METHODS.has(method)) {
            return next();
        }

        const rawHeader = typeof req.get === 'function'
            ? req.get('X-Idempotency-Key')
            : (req && req.headers ? req.headers['x-idempotency-key'] : undefined);
        const keyCheck = validateIdempotencyKey(rawHeader);
        if (!keyCheck.present) {
            return next();
        }
        if (!keyCheck.valid) {
            return res.status(400).json({
                success: false,
                error: 'Invalid X-Idempotency-Key header format.'
            });
        }

        const db = typeof dbOrGetter === 'function' ? dbOrGetter() : dbOrGetter;
        if (!db || typeof db.get !== 'function' || typeof db.run !== 'function') {
            return next();
        }

        const idempotencyKey = keyCheck.key;
        const normalizedPath = normalizeRoutePath(req);
        const requestHash = computeRequestHash(req.body);
        const actorKey = await deriveActorKey(req, requestHash, {
            allowPublicActor,
            loadOptionalAuth
        });

        if (!actorKey) {
            return next();
        }

        const lockKey = `${idempotencyKey}\u0000${actorKey}\u0000${method}\u0000${normalizedPath}`;
        if (inFlight.has(lockKey)) {
            return res.status(409).json({
                success: false,
                error: 'A request with this idempotency key is already in progress.'
            });
        }

        inFlight.set(lockKey, Date.now());
        let lockReleased = false;
        const releaseLock = () => {
            if (!lockReleased) {
                lockReleased = true;
                inFlight.delete(lockKey);
            }
        };

        res.once('finish', releaseLock);
        res.once('close', releaseLock);

        try {
            const nowIso = new Date().toISOString();
            const existing = await dbGet(
                db,
                `SELECT request_hash, status_code, response_json, expires_at
                 FROM offline_idempotency_keys
                 WHERE idempotency_key = ?
                   AND actor_key = ?
                   AND method = ?
                   AND path = ?
                 LIMIT 1`,
                [idempotencyKey, actorKey, method, normalizedPath]
            );

            if (existing) {
                const isUnexpired = typeof existing.expires_at === 'string' && existing.expires_at > nowIso;
                if (isUnexpired) {
                    releaseLock();
                    if (existing.request_hash !== requestHash) {
                        return res.status(409).json({
                            success: false,
                            error: 'Idempotency key reuse with different payload'
                        });
                    }
                    res.setHeader('X-Idempotency-Replayed', '1');
                    res.setHeader('Content-Type', 'application/json; charset=utf-8');
                    return res.status(Number(existing.status_code) || 200).send(existing.response_json);
                }

                // Expired entry — remove before proceeding
                await dbRun(
                    db,
                    `DELETE FROM offline_idempotency_keys
                     WHERE idempotency_key = ?
                       AND actor_key = ?
                       AND method = ?
                       AND path = ?`,
                    [idempotencyKey, actorKey, method, normalizedPath]
                ).catch(() => null);
            }
        } catch (_lookupErr) {
            releaseLock();
            return next();
        }

        const originalJson = res.json.bind(res);
        const originalSend = res.send.bind(res);
        let intercepted = false;
        let passingThrough = false;

        function persistAndSend(serializedJson, sendCallback) {
            const statusCode = Number(res.statusCode) || 200;
            const shouldCache = (
                statusCode >= 200 &&
                statusCode < 300 &&
                typeof serializedJson === 'string' &&
                serializedJson.length > 0 &&
                Buffer.byteLength(serializedJson, 'utf8') <= maxResponseBytes
            );

            if (!shouldCache) {
                releaseLock();
                passingThrough = true;
                if (!res.headersSent) {
                    return sendCallback();
                }
                return res;
            }

            const createdAtIso = new Date().toISOString();
            const expiresAtIso = new Date(Date.now() + ttlMs).toISOString();

            dbRun(
                db,
                `INSERT OR REPLACE INTO offline_idempotency_keys (
                    idempotency_key,
                    actor_key,
                    method,
                    path,
                    request_hash,
                    status_code,
                    response_json,
                    created_at,
                    expires_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    idempotencyKey,
                    actorKey,
                    method,
                    normalizedPath,
                    requestHash,
                    statusCode,
                    serializedJson,
                    createdAtIso,
                    expiresAtIso
                ]
            )
                .then(() => {
                    writesSincePrune += 1;
                    if (writesSincePrune >= PRUNE_EVERY_N_WRITES) {
                        writesSincePrune = 0;
                        void dbRun(
                            db,
                            `DELETE FROM offline_idempotency_keys WHERE expires_at <= ?`,
                            [createdAtIso]
                        ).catch(() => null);
                    }
                })
                .catch(() => null)
                .finally(() => {
                    releaseLock();
                    passingThrough = true;
                    if (!res.headersSent) {
                        sendCallback();
                    }
                });

            return res;
        }

        res.json = function idempotentJson(body) {
            if (passingThrough || intercepted) {
                return originalJson(body);
            }
            intercepted = true;
            let serialized = null;
            try {
                serialized = JSON.stringify(body);
            } catch (_err) {
                serialized = null;
            }
            return persistAndSend(serialized, () => originalJson(body));
        };

        res.send = function idempotentSend(body) {
            if (passingThrough || intercepted) {
                return originalSend(body);
            }
            intercepted = true;
            let serialized = null;
            if (body !== null && typeof body === 'object' && !Buffer.isBuffer(body)) {
                try {
                    serialized = JSON.stringify(body);
                } catch (_err) {
                    serialized = null;
                }
            } else if (typeof body === 'string') {
                const trimmed = body.trim();
                if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
                    try {
                        JSON.parse(trimmed);
                        serialized = body;
                    } catch (_err) {
                        serialized = null;
                    }
                }
            } else if (Buffer.isBuffer(body)) {
                const asText = body.toString('utf8').trim();
                if (asText.startsWith('{') || asText.startsWith('[')) {
                    try {
                        JSON.parse(asText);
                        serialized = asText;
                    } catch (_err) {
                        serialized = null;
                    }
                }
            }
            return persistAndSend(serialized, () => originalSend(body));
        };

        return next();
    };
}

module.exports = {
    IDEMPOTENCY_KEY_REGEX,
    MUTATING_METHODS,
    initOfflineIdempotencySchema,
    canonicalizeJsonValue,
    computeRequestHash,
    validateIdempotencyKey,
    normalizeRoutePath,
    deriveAuthenticatedActorKey,
    deriveActorKey,
    createIdempotencyMiddleware
};
