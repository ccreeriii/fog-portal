'use strict';

const crypto = require('node:crypto');

const BOOKING_ACCESS_PERMISSIONS = Object.freeze([
    'access_bookings',
    'request_bookings',
    'approve_bookings'
]);

const BOOKING_REQUEST_PERMISSIONS = Object.freeze([
    'request_bookings',
    'approve_bookings'
]);

const VALID_BOOKING_STATUSES = new Set(['pending', 'approved', 'rejected', 'cancelled']);
const VALID_VISIBILITIES = new Set(['community', 'internal']);
const VALID_RECURRENCE_RULES = new Set(['none', 'weekly']);
const MAX_RECURRENCE_COUNT = 12;
const MAX_BUFFER_MINUTES = 480;
const MS_PER_MINUTE = 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function dbRun(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function (error) {
            if (error) return reject(error);
            return resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function dbGet(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => {
            if (error) return reject(error);
            return resolve(row || null);
        });
    });
}

function dbAll(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => {
            if (error) return reject(error);
            return resolve(rows || []);
        });
    });
}

function createTransactionRunner(database) {
    let queue = Promise.resolve();

    return function withImmediateTransaction(work) {
        const task = async () => {
            await dbRun(database, 'BEGIN IMMEDIATE');
            try {
                const result = await work();
                await dbRun(database, 'COMMIT');
                return result;
            } catch (error) {
                await dbRun(database, 'ROLLBACK').catch(() => {});
                throw error;
            }
        };

        const resultPromise = queue.then(task, task);
        queue = resultPromise.catch(() => {});
        return resultPromise;
    };
}

class BookingApiError extends Error {
    constructor(statusCode, message, extra = {}) {
        super(message);
        this.name = 'BookingApiError';
        this.statusCode = statusCode;
        this.extra = extra;
    }
}

function parsePositiveInt(value) {
    if (typeof value === 'number') {
        return Number.isSafeInteger(value) && value > 0 ? value : null;
    }
    if (typeof value === 'string' && /^[1-9]\d*$/.test(value.trim())) {
        const parsed = Number(value.trim());
        return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
    }
    return null;
}

function parseNonNegativeInt(value, fallback = 0, max = 100000) {
    if (value === undefined || value === null || value === '') return fallback;
    const num = typeof value === 'number'
        ? value
        : (typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value.trim()) : NaN);
    if (!Number.isSafeInteger(num) || num < 0 || num > max) return null;
    return num;
}

function pad2(n) {
    return String(n).padStart(2, '0');
}

function normalizeBookingDateTime(raw) {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
    if (!match) return null;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = match[6] === undefined ? 0 : Number(match[6]);

    if (
        month < 1 || month > 12 ||
        day < 1 || day > 31 ||
        hour < 0 || hour > 23 ||
        minute < 0 || minute > 59 ||
        second < 0 || second > 59
    ) {
        return null;
    }

    const utc = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));
    if (
        utc.getUTCFullYear() !== year ||
        utc.getUTCMonth() !== month - 1 ||
        utc.getUTCDate() !== day ||
        utc.getUTCHours() !== hour ||
        utc.getUTCMinutes() !== minute
    ) {
        return null;
    }

    return `${year}-${pad2(month)}-${pad2(day)} ${pad2(hour)}:${pad2(minute)}`;
}

function normalizeQueryBoundary(raw, isEnd) {
    if (typeof raw !== 'string' || !raw.trim()) return null;
    const trimmed = raw.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        return normalizeBookingDateTime(`${trimmed} ${isEnd ? '23:59' : '00:00'}`);
    }
    return normalizeBookingDateTime(trimmed);
}

function dateTimeToUtcMs(normalized) {
    const match = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(normalized);
    if (!match) return NaN;
    return Date.UTC(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3]),
        Number(match[4]),
        Number(match[5]),
        0
    );
}

function utcMsToDateTime(ms) {
    const d = new Date(ms);
    return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

function parseBooleanFlag(value, defaultValue) {
    if (value === undefined || value === null) return defaultValue;
    if (typeof value === 'boolean') return value;
    if (value === 1 || value === '1' || value === 'true') return true;
    if (value === 0 || value === '0' || value === 'false') return false;
    return null;
}

function normalizeResourceSelections(body) {
    const rawList = Array.isArray(body.resources)
        ? body.resources
        : (Array.isArray(body.resource_ids) ? body.resource_ids : null);
    if (rawList === null) return { provided: false, items: [] };

    const byId = new Map();
    for (const entry of rawList) {
        let resourceId = null;
        let quantity = 1;
        if (typeof entry === 'number' || typeof entry === 'string') {
            resourceId = parsePositiveInt(entry);
        } else if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
            resourceId = parsePositiveInt(entry.resource_id !== undefined ? entry.resource_id : entry.id);
            if (entry.quantity !== undefined) {
                const parsedQty = parsePositiveInt(entry.quantity);
                if (!parsedQty) {
                    return { error: 'Resource quantity must be a positive integer.' };
                }
                quantity = parsedQty;
            }
        }
        if (!resourceId) {
            return { error: 'Each selected resource must specify a valid positive resource_id.' };
        }
        byId.set(resourceId, { resource_id: resourceId, quantity });
    }
    return { provided: true, items: Array.from(byId.values()) };
}

function generateOccurrences({ startAt, endAt, recurrenceRule = 'none', recurrenceCount = 1 }) {
    const startMs = dateTimeToUtcMs(startAt);
    const endMs = dateTimeToUtcMs(endAt);
    const count = recurrenceRule === 'weekly' ? recurrenceCount : 1;
    const occurrences = [];

    for (let i = 0; i < count; i += 1) {
        const offsetMs = recurrenceRule === 'weekly' ? i * 7 * MS_PER_DAY : 0;
        occurrences.push({
            index: i,
            start_at: utcMsToDateTime(startMs + offsetMs),
            end_at: utcMsToDateTime(endMs + offsetMs)
        });
    }
    return occurrences;
}

async function resolveRelatedSpaceIds(database, targetSpaceId) {
    const spaces = await dbAll(database, 'SELECT id, parent_space_id FROM facility_spaces');
    const parentById = new Map();
    const childrenByParent = new Map();

    for (const space of spaces) {
        parentById.set(space.id, space.parent_space_id || null);
        if (space.parent_space_id != null) {
            if (!childrenByParent.has(space.parent_space_id)) {
                childrenByParent.set(space.parent_space_id, []);
            }
            childrenByParent.get(space.parent_space_id).push(space.id);
        }
    }

    const related = new Set([targetSpaceId]);

    // Walk ancestors upward
    let cursor = parentById.get(targetSpaceId) || null;
    while (cursor != null && !related.has(cursor)) {
        related.add(cursor);
        cursor = parentById.get(cursor) || null;
    }

    // Walk descendants downward
    const queue = [targetSpaceId];
    while (queue.length > 0) {
        const current = queue.shift();
        const children = childrenByParent.get(current) || [];
        for (const childId of children) {
            if (!related.has(childId)) {
                related.add(childId);
                queue.push(childId);
            }
        }
    }

    return Array.from(related);
}

async function findConflictsForOccurrence(database, {
    spaceId,
    startAt,
    endAt,
    setupMinutes = 0,
    teardownMinutes = 0,
    excludeBookingId = null
}) {
    const relatedSpaceIds = await resolveRelatedSpaceIds(database, spaceId);
    const placeholders = relatedSpaceIds.map(() => '?').join(', ');

    const effectiveStartMs = dateTimeToUtcMs(startAt) - setupMinutes * MS_PER_MINUTE;
    const effectiveEndMs = dateTimeToUtcMs(endAt) + teardownMinutes * MS_PER_MINUTE;

    const conflicts = [];

    const bookingParams = [...relatedSpaceIds];
    let bookingSql = `
        SELECT id, space_id, title, start_at, end_at, setup_minutes, teardown_minutes, status
        FROM facility_bookings
        WHERE status = 'approved'
          AND space_id IN (${placeholders})
    `;
    if (excludeBookingId != null) {
        bookingSql += ' AND id <> ?';
        bookingParams.push(excludeBookingId);
    }

    const approvedBookings = await dbAll(database, bookingSql, bookingParams);
    for (const existing of approvedBookings) {
        const existingStartMs = dateTimeToUtcMs(existing.start_at) - (Number(existing.setup_minutes) || 0) * MS_PER_MINUTE;
        const existingEndMs = dateTimeToUtcMs(existing.end_at) + (Number(existing.teardown_minutes) || 0) * MS_PER_MINUTE;
        if (effectiveStartMs < existingEndMs && effectiveEndMs > existingStartMs) {
            conflicts.push({
                type: 'booking',
                booking_id: existing.id,
                space_id: existing.space_id,
                title: existing.title,
                start_at: existing.start_at,
                end_at: existing.end_at,
                setup_minutes: Number(existing.setup_minutes) || 0,
                teardown_minutes: Number(existing.teardown_minutes) || 0,
                effective_start_at: utcMsToDateTime(existingStartMs),
                effective_end_at: utcMsToDateTime(existingEndMs)
            });
        }
    }

    const blackouts = await dbAll(
        database,
        `SELECT id, space_id, title, reason, start_at, end_at
         FROM facility_blackouts
         WHERE space_id IS NULL OR space_id IN (${placeholders})`,
        relatedSpaceIds
    );
    for (const blackout of blackouts) {
        const blackoutStartMs = dateTimeToUtcMs(blackout.start_at);
        const blackoutEndMs = dateTimeToUtcMs(blackout.end_at);
        if (effectiveStartMs < blackoutEndMs && effectiveEndMs > blackoutStartMs) {
            conflicts.push({
                type: 'blackout',
                blackout_id: blackout.id,
                space_id: blackout.space_id,
                title: blackout.title,
                reason: blackout.reason || null,
                start_at: blackout.start_at,
                end_at: blackout.end_at
            });
        }
    }

    return {
        effective_start_at: utcMsToDateTime(effectiveStartMs),
        effective_end_at: utcMsToDateTime(effectiveEndMs),
        conflicts
    };
}

async function attachResourcesToBookings(database, bookings) {
    if (!Array.isArray(bookings) || bookings.length === 0) return [];
    const bookingIds = bookings.map(b => b.id);
    const placeholders = bookingIds.map(() => '?').join(', ');

    const rows = await dbAll(
        database,
        `SELECT fbr.booking_id, fbr.resource_id, fbr.quantity,
                fr.slug, fr.name, fr.category
         FROM facility_booking_resources fbr
         JOIN facility_resources fr ON fr.id = fbr.resource_id
         WHERE fbr.booking_id IN (${placeholders})
         ORDER BY fr.id ASC`,
        bookingIds
    );

    const grouped = new Map();
    for (const row of rows) {
        if (!grouped.has(row.booking_id)) grouped.set(row.booking_id, []);
        grouped.get(row.booking_id).push({
            resource_id: row.resource_id,
            id: row.resource_id,
            slug: row.slug,
            name: row.name,
            category: row.category,
            quantity: row.quantity
        });
    }

    return bookings.map(booking => {
        const resources = grouped.get(booking.id) || [];
        return {
            ...booking,
            resources,
            resource_ids: resources.map(r => r.resource_id)
        };
    });
}

async function loadEnrichedBookingById(database, bookingId) {
    const row = await dbGet(
        database,
        `SELECT fb.*,
                fs.name AS space_name,
                fs.location_label AS space_location_label,
                m.name AS ministry_name
         FROM facility_bookings fb
         LEFT JOIN facility_spaces fs ON fs.id = fb.space_id
         LEFT JOIN ministries m ON m.id = fb.ministry_id
         WHERE fb.id = ?`,
        [bookingId]
    );
    if (!row) return null;
    const [enriched] = await attachResourcesToBookings(database, [row]);
    return enriched;
}

function formatEventVenueForSpace(space) {
    if (!space) return 'FOG Ministry Center';
    const name = String(space.name || '').trim();
    const location = String(space.location_label || '').trim();
    if (name && location) return `${name} (${location})`;
    return name || location || 'FOG Ministry Center';
}

async function createLinkedEventRow(database, booking, space, createdAt) {
    const eventDate = booking.start_at.slice(0, 10);
    const timeStart = booking.start_at.slice(11, 16);
    const venue = formatEventVenueForSpace(space);
    const inserted = await dbRun(
        database,
        `INSERT INTO events (name, event_date, time_start, venue, event_points, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [booking.title, eventDate, timeStart, venue, 10, createdAt]
    );
    return inserted.lastID;
}

function mountBookingsCalendarRoutes(app, deps) {
    const {
        db,
        authorizeRequest,
        requireAuth,
        authorizationHasPermission,
        isStrongAdmin,
        getCanonicalAuditActor,
        getCanonicalDisplayActor,
        getManilaTime,
        logActivity,
        pushToUser
    } = deps;

    const withImmediateTransaction = createTransactionRunner(db);

    const canAccessBookings = auth => Boolean(
        isStrongAdmin(auth) ||
        BOOKING_ACCESS_PERMISSIONS.some(perm => authorizationHasPermission(auth, perm))
    );
    const canRequestBookings = auth => Boolean(
        isStrongAdmin(auth) ||
        BOOKING_REQUEST_PERMISSIONS.some(perm => authorizationHasPermission(auth, perm))
    );
    const canApproveBookings = auth => Boolean(
        isStrongAdmin(auth) ||
        authorizationHasPermission(auth, 'approve_bookings')
    );

    const requireBookingAccess = (req, res, next) =>
        authorizeRequest(req, res, next, canAccessBookings);
    const requireBookingRequest = (req, res, next) =>
        authorizeRequest(req, res, next, canRequestBookings);
    const requireBookingApprove = (req, res, next) =>
        authorizeRequest(req, res, next, canApproveBookings);

    function safeNotifyUserByYouthId(youthId, title, message, urlPath = '/') {
        if (typeof pushToUser !== 'function' || !youthId) return;
        try {
            pushToUser(youthId, title, message, urlPath);
        } catch {
            // Best-effort only; never fail booking operations on push error.
        }
    }

    function notifyApproversBestEffort(excludeYouthId, title, message) {
        if (typeof pushToUser !== 'function') return;
        dbAll(db, 'SELECT youth_id, permissions FROM users WHERE youth_id IS NOT NULL')
            .then(users => {
                for (const user of users) {
                    if (!user.youth_id || user.youth_id === excludeYouthId) continue;
                    let perms = [];
                    try {
                        const parsed = JSON.parse(user.permissions || '[]');
                        if (Array.isArray(parsed)) perms = parsed;
                    } catch {
                        perms = [];
                    }
                    if (perms.includes('approve_bookings')) {
                        safeNotifyUserByYouthId(user.youth_id, title, message, '/');
                    }
                }
            })
            .catch(() => {});
    }

    function notifyRequesterBestEffort(requestedByUserId, title, message) {
        if (typeof pushToUser !== 'function' || !requestedByUserId) return;
        dbGet(db, 'SELECT youth_id FROM users WHERE id = ?', [requestedByUserId])
            .then(user => {
                if (user && user.youth_id) {
                    safeNotifyUserByYouthId(user.youth_id, title, message, '/');
                }
            })
            .catch(() => {});
    }

    // ---------------------------------------------------------
    // GET /api/bookings/meta
    // ---------------------------------------------------------
    app.get('/api/bookings/meta', requireBookingAccess, async (req, res) => {
        try {
            const [spaces, resources, ministries] = await Promise.all([
                dbAll(
                    db,
                    `SELECT id, slug, name, location_label, parent_space_id, capacity, is_active, created_at
                     FROM facility_spaces
                     WHERE is_active = 1
                     ORDER BY id ASC`
                ),
                dbAll(
                    db,
                    `SELECT id, slug, name, category, quantity, is_active, created_at
                     FROM facility_resources
                     WHERE is_active = 1
                     ORDER BY id ASC`
                ),
                dbAll(
                    db,
                    `SELECT id, name
                     FROM ministries
                     ORDER BY name ASC`
                )
            ]);

            return res.json({
                spaces,
                resources,
                ministries,
                capabilities: {
                    canAccess: canAccessBookings(req.auth),
                    canRequest: canRequestBookings(req.auth),
                    canApprove: canApproveBookings(req.auth)
                }
            });
        } catch (error) {
            console.error('[BOOKINGS] Failed to load booking metadata:', error.message);
            return res.status(500).json({ error: 'Unable to load booking metadata.' });
        }
    });

    // ---------------------------------------------------------
    // GET /api/bookings/blackouts
    // ---------------------------------------------------------
    app.get('/api/bookings/blackouts', requireBookingAccess, async (req, res) => {
        try {
            const conditions = [];
            const params = [];

            if (req.query.start) {
                const startBound = normalizeQueryBoundary(String(req.query.start), false);
                if (!startBound) return res.status(400).json({ error: 'Invalid start date filter.' });
                conditions.push('fb.end_at >= ?');
                params.push(startBound);
            }
            if (req.query.end) {
                const endBound = normalizeQueryBoundary(String(req.query.end), true);
                if (!endBound) return res.status(400).json({ error: 'Invalid end date filter.' });
                conditions.push('fb.start_at <= ?');
                params.push(endBound);
            }
            if (req.query.space_id !== undefined && req.query.space_id !== '') {
                const spaceId = parsePositiveInt(req.query.space_id);
                if (!spaceId) return res.status(400).json({ error: 'Invalid space_id filter.' });
                conditions.push('(fb.space_id IS NULL OR fb.space_id = ?)');
                params.push(spaceId);
            }

            const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
            const blackouts = await dbAll(
                db,
                `SELECT fb.*, fs.name AS space_name
                 FROM facility_blackouts fb
                 LEFT JOIN facility_spaces fs ON fs.id = fb.space_id
                 ${whereClause}
                 ORDER BY fb.start_at ASC, fb.id ASC`,
                params
            );
            return res.json({ blackouts });
        } catch (error) {
            console.error('[BOOKINGS] Failed to load blackouts:', error.message);
            return res.status(500).json({ error: 'Unable to load facility blackouts.' });
        }
    });

    // ---------------------------------------------------------
    // POST /api/bookings/blackouts
    // ---------------------------------------------------------
    app.post('/api/bookings/blackouts', requireBookingApprove, async (req, res) => {
        try {
            const body = req.body || {};
            const title = typeof body.title === 'string' ? body.title.trim() : '';
            const reason = typeof body.reason === 'string' ? body.reason.trim() : null;
            const startAt = normalizeBookingDateTime(body.start_at);
            const endAt = normalizeBookingDateTime(body.end_at);

            if (!title || title.length > 200) {
                return res.status(400).json({ error: 'Blackout title is required (max 200 characters).' });
            }
            if (!startAt || !endAt || dateTimeToUtcMs(startAt) >= dateTimeToUtcMs(endAt)) {
                return res.status(400).json({ error: 'Valid start_at and end_at are required, with start_at before end_at.' });
            }

            let spaceId = null;
            if (body.space_id !== undefined && body.space_id !== null && body.space_id !== '') {
                spaceId = parsePositiveInt(body.space_id);
                if (!spaceId) return res.status(400).json({ error: 'Invalid space_id.' });
                const space = await dbGet(db, 'SELECT id FROM facility_spaces WHERE id = ?', [spaceId]);
                if (!space) return res.status(404).json({ error: 'Facility space not found.' });
            }

            const now = getManilaTime();
            const createdByUserId = req.auth.userId;
            if (!createdByUserId) {
                return res.status(403).json({ error: 'Canonical user account is required.' });
            }

            const inserted = await dbRun(
                db,
                `INSERT INTO facility_blackouts (space_id, title, reason, start_at, end_at, created_by_user_id, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [spaceId, title, reason, startAt, endAt, createdByUserId, now]
            );
            const blackout = await dbGet(
                db,
                `SELECT fb.*, fs.name AS space_name
                 FROM facility_blackouts fb
                 LEFT JOIN facility_spaces fs ON fs.id = fb.space_id
                 WHERE fb.id = ?`,
                [inserted.lastID]
            );

            const actor = getCanonicalAuditActor(req) || 'System';
            logActivity(
                actor,
                'BOOKING_BLACKOUT_CREATED',
                `Created blackout #${blackout.id} "${title}" (${startAt} to ${endAt})`
            );

            return res.status(201).json({ success: true, blackout });
        } catch (error) {
            console.error('[BOOKINGS] Failed to create blackout:', error.message);
            return res.status(500).json({ error: 'Unable to create facility blackout.' });
        }
    });

    // ---------------------------------------------------------
    // DELETE /api/bookings/blackouts/:id
    // ---------------------------------------------------------
    app.delete('/api/bookings/blackouts/:id', requireBookingApprove, async (req, res) => {
        try {
            const blackoutId = parsePositiveInt(req.params.id);
            if (!blackoutId) return res.status(400).json({ error: 'Invalid blackout ID.' });

            const existing = await dbGet(db, 'SELECT id, title FROM facility_blackouts WHERE id = ?', [blackoutId]);
            if (!existing) return res.status(404).json({ error: 'Facility blackout not found.' });

            await dbRun(db, 'DELETE FROM facility_blackouts WHERE id = ?', [blackoutId]);

            const actor = getCanonicalAuditActor(req) || 'System';
            logActivity(actor, 'BOOKING_BLACKOUT_DELETED', `Deleted blackout #${blackoutId} "${existing.title}"`);

            return res.json({ success: true, deleted: blackoutId });
        } catch (error) {
            console.error('[BOOKINGS] Failed to delete blackout:', error.message);
            return res.status(500).json({ error: 'Unable to delete facility blackout.' });
        }
    });

    // ---------------------------------------------------------
    // POST /api/bookings/preview-recurring
    // ---------------------------------------------------------
    app.post('/api/bookings/preview-recurring', requireBookingRequest, async (req, res) => {
        try {
            const body = req.body || {};
            const startAt = normalizeBookingDateTime(body.start_at);
            const endAt = normalizeBookingDateTime(body.end_at);
            if (!startAt || !endAt || dateTimeToUtcMs(startAt) >= dateTimeToUtcMs(endAt)) {
                return res.status(400).json({ error: 'Valid start_at and end_at are required, with start_at before end_at.' });
            }

            let spaceId = parsePositiveInt(body.space_id);
            if (!spaceId) {
                const defaultSpace = await dbGet(
                    db,
                    'SELECT id FROM facility_spaces WHERE is_active = 1 ORDER BY id ASC LIMIT 1'
                );
                if (!defaultSpace) return res.status(400).json({ error: 'No active facility space is configured.' });
                spaceId = defaultSpace.id;
            } else {
                const space = await dbGet(db, 'SELECT id FROM facility_spaces WHERE id = ? AND is_active = 1', [spaceId]);
                if (!space) return res.status(404).json({ error: 'Active facility space not found.' });
            }

            const setupMinutes = parseNonNegativeInt(body.setup_minutes, 0, MAX_BUFFER_MINUTES);
            const teardownMinutes = parseNonNegativeInt(body.teardown_minutes, 0, MAX_BUFFER_MINUTES);
            if (setupMinutes === null || teardownMinutes === null) {
                return res.status(400).json({ error: `setup_minutes and teardown_minutes must be integers between 0 and ${MAX_BUFFER_MINUTES}.` });
            }

            const recurrenceRule = typeof body.recurrence_rule === 'string' && body.recurrence_rule.trim()
                ? body.recurrence_rule.trim().toLowerCase()
                : 'none';
            if (!VALID_RECURRENCE_RULES.has(recurrenceRule)) {
                return res.status(400).json({ error: 'recurrence_rule must be "none" or "weekly".' });
            }

            const recurrenceCountRaw = body.recurrence_count === undefined ? 1 : parsePositiveInt(body.recurrence_count);
            if (!recurrenceCountRaw || recurrenceCountRaw > MAX_RECURRENCE_COUNT) {
                return res.status(400).json({ error: `recurrence_count must be an integer between 1 and ${MAX_RECURRENCE_COUNT}.` });
            }
            const recurrenceCount = recurrenceRule === 'weekly' ? recurrenceCountRaw : 1;

            const excludeBookingId = body.exclude_booking_id !== undefined && body.exclude_booking_id !== null
                ? parsePositiveInt(body.exclude_booking_id)
                : null;

            const rawOccurrences = generateOccurrences({ startAt, endAt, recurrenceRule, recurrenceCount });
            const occurrences = [];
            let conflictCount = 0;

            for (const occ of rawOccurrences) {
                const check = await findConflictsForOccurrence(db, {
                    spaceId,
                    startAt: occ.start_at,
                    endAt: occ.end_at,
                    setupMinutes,
                    teardownMinutes,
                    excludeBookingId
                });
                const available = check.conflicts.length === 0;
                if (!available) conflictCount += 1;
                occurrences.push({
                    index: occ.index,
                    start_at: occ.start_at,
                    end_at: occ.end_at,
                    effective_start_at: check.effective_start_at,
                    effective_end_at: check.effective_end_at,
                    available,
                    conflicts: check.conflicts
                });
            }

            return res.json({
                space_id: spaceId,
                recurrence_rule: recurrenceRule,
                recurrence_count: recurrenceCount,
                has_conflicts: conflictCount > 0,
                conflict_count: conflictCount,
                available_count: occurrences.length - conflictCount,
                occurrences
            });
        } catch (error) {
            console.error('[BOOKINGS] Failed to preview recurring booking:', error.message);
            return res.status(500).json({ error: 'Unable to preview booking availability.' });
        }
    });

    // ---------------------------------------------------------
    // GET /api/bookings
    // ---------------------------------------------------------
    app.get('/api/bookings', requireBookingAccess, async (req, res) => {
        try {
            const isApprover = canApproveBookings(req.auth);
            const callerUserId = req.auth.userId;
            const conditions = [];
            const params = [];

            if (req.query.start) {
                const startBound = normalizeQueryBoundary(String(req.query.start), false);
                if (!startBound) return res.status(400).json({ error: 'Invalid start filter.' });
                conditions.push('fb.end_at >= ?');
                params.push(startBound);
            }
            if (req.query.end) {
                const endBound = normalizeQueryBoundary(String(req.query.end), true);
                if (!endBound) return res.status(400).json({ error: 'Invalid end filter.' });
                conditions.push('fb.start_at <= ?');
                params.push(endBound);
            }
            if (req.query.status) {
                const status = String(req.query.status).trim().toLowerCase();
                if (!VALID_BOOKING_STATUSES.has(status)) {
                    return res.status(400).json({ error: 'Invalid status filter.' });
                }
                conditions.push('fb.status = ?');
                params.push(status);
            }
            if (req.query.space_id !== undefined && req.query.space_id !== '') {
                const spaceId = parsePositiveInt(req.query.space_id);
                if (!spaceId) return res.status(400).json({ error: 'Invalid space_id filter.' });
                conditions.push('fb.space_id = ?');
                params.push(spaceId);
            }

            const mineOnly = String(req.query.mine || '') === '1' || String(req.query.mine || '').toLowerCase() === 'true';
            if (mineOnly) {
                conditions.push('fb.requested_by_user_id = ?');
                params.push(callerUserId);
            } else if (!isApprover) {
                conditions.push("(fb.status = 'approved' OR fb.requested_by_user_id = ?)");
                params.push(callerUserId);
            }

            const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
            const rows = await dbAll(
                db,
                `SELECT fb.*,
                        fs.name AS space_name,
                        fs.location_label AS space_location_label,
                        m.name AS ministry_name
                 FROM facility_bookings fb
                 LEFT JOIN facility_spaces fs ON fs.id = fb.space_id
                 LEFT JOIN ministries m ON m.id = fb.ministry_id
                 ${whereClause}
                 ORDER BY fb.start_at ASC, fb.id ASC`,
                params
            );

            const bookings = await attachResourcesToBookings(db, rows);
            return res.json({ bookings });
        } catch (error) {
            console.error('[BOOKINGS] Failed to load bookings:', error.message);
            return res.status(500).json({ error: 'Unable to load facility bookings.' });
        }
    });

    // ---------------------------------------------------------
    // POST /api/bookings
    // ---------------------------------------------------------
    app.post('/api/bookings', requireBookingRequest, async (req, res) => {
        try {
            const body = req.body || {};
            const callerUserId = req.auth.userId;
            if (!callerUserId) {
                return res.status(403).json({ error: 'Canonical user account is required to submit a booking.' });
            }

            const title = typeof body.title === 'string' ? body.title.trim() : '';
            const purpose = typeof body.purpose === 'string' ? body.purpose.trim() : null;
            if (!title || title.length > 200) {
                return res.status(400).json({ error: 'Booking title is required (max 200 characters).' });
            }

            const startAt = normalizeBookingDateTime(body.start_at);
            const endAt = normalizeBookingDateTime(body.end_at);
            if (!startAt || !endAt || dateTimeToUtcMs(startAt) >= dateTimeToUtcMs(endAt)) {
                return res.status(400).json({ error: 'Valid start_at and end_at are required, with start_at before end_at.' });
            }

            if (body.house_rules_accepted !== true) {
                return res.status(400).json({ error: 'You must accept the center house rules before submitting a booking.' });
            }

            const spaceId = parsePositiveInt(body.space_id);
            if (!spaceId) {
                return res.status(400).json({ error: 'A valid space_id is required.' });
            }

            const setupMinutes = parseNonNegativeInt(body.setup_minutes, 0, MAX_BUFFER_MINUTES);
            const teardownMinutes = parseNonNegativeInt(body.teardown_minutes, 0, MAX_BUFFER_MINUTES);
            const expectedAttendees = parseNonNegativeInt(body.expected_attendees, 0, 10000);
            if (setupMinutes === null || teardownMinutes === null) {
                return res.status(400).json({ error: `setup_minutes and teardown_minutes must be integers between 0 and ${MAX_BUFFER_MINUTES}.` });
            }
            if (expectedAttendees === null) {
                return res.status(400).json({ error: 'expected_attendees must be a non-negative integer.' });
            }

            const visibility = body.visibility === undefined || body.visibility === null || body.visibility === ''
                ? 'community'
                : String(body.visibility).trim().toLowerCase();
            if (!VALID_VISIBILITIES.has(visibility)) {
                return res.status(400).json({ error: 'visibility must be "community" or "internal".' });
            }

            const createLinkedEvent = parseBooleanFlag(body.create_linked_event, true);
            if (createLinkedEvent === null) {
                return res.status(400).json({ error: 'create_linked_event must be a boolean.' });
            }

            let ministryId = null;
            if (body.ministry_id !== undefined && body.ministry_id !== null && body.ministry_id !== '') {
                ministryId = parsePositiveInt(body.ministry_id);
                if (!ministryId) return res.status(400).json({ error: 'Invalid ministry_id.' });
            }

            let picYouthId = null;
            if (body.pic_youth_id !== undefined && body.pic_youth_id !== null && body.pic_youth_id !== '') {
                picYouthId = parsePositiveInt(body.pic_youth_id);
                if (!picYouthId) return res.status(400).json({ error: 'Invalid pic_youth_id.' });
            }
            let picName = typeof body.pic_name === 'string' && body.pic_name.trim()
                ? body.pic_name.trim().slice(0, 150)
                : null;

            const resourceSelection = normalizeResourceSelections(body);
            if (resourceSelection.error) {
                return res.status(400).json({ error: resourceSelection.error });
            }

            const recurrenceRule = typeof body.recurrence_rule === 'string' && body.recurrence_rule.trim()
                ? body.recurrence_rule.trim().toLowerCase()
                : 'none';
            if (!VALID_RECURRENCE_RULES.has(recurrenceRule)) {
                return res.status(400).json({ error: 'recurrence_rule must be "none" or "weekly".' });
            }

            const recurrenceCountRaw = body.recurrence_count === undefined ? 1 : parsePositiveInt(body.recurrence_count);
            if (!recurrenceCountRaw || recurrenceCountRaw > MAX_RECURRENCE_COUNT) {
                return res.status(400).json({ error: `recurrence_count must be an integer between 1 and ${MAX_RECURRENCE_COUNT}.` });
            }
            const recurrenceCount = recurrenceRule === 'weekly' ? recurrenceCountRaw : 1;
            const skipConflicts = body.skip_conflicts === true;

            const callerCanApprove = canApproveBookings(req.auth);
            const effectiveStatus = callerCanApprove && body.auto_approve === true ? 'approved' : 'pending';
            const reviewNotes = effectiveStatus === 'approved' && typeof body.review_notes === 'string'
                ? body.review_notes.trim().slice(0, 500)
                : null;

            const rawOccurrences = generateOccurrences({ startAt, endAt, recurrenceRule, recurrenceCount });

            // Validate internal self-overlap within a multi-week series (e.g. duration > 7 days)
            for (let i = 1; i < rawOccurrences.length; i += 1) {
                const prevEnd = dateTimeToUtcMs(rawOccurrences[i - 1].end_at) + teardownMinutes * MS_PER_MINUTE;
                const currStart = dateTimeToUtcMs(rawOccurrences[i].start_at) - setupMinutes * MS_PER_MINUTE;
                if (currStart < prevEnd) {
                    return res.status(400).json({ error: 'Recurring booking duration and buffers overlap the next occurrence.' });
                }
            }

            const now = getManilaTime();
            const result = await withImmediateTransaction(async () => {
                const space = await dbGet(
                    db,
                    'SELECT id, slug, name, location_label FROM facility_spaces WHERE id = ? AND is_active = 1',
                    [spaceId]
                );
                if (!space) {
                    throw new BookingApiError(404, 'Active facility space not found.');
                }

                if (ministryId !== null) {
                    const ministry = await dbGet(db, 'SELECT id FROM ministries WHERE id = ?', [ministryId]);
                    if (!ministry) throw new BookingApiError(404, 'Ministry not found.');
                }

                if (picYouthId !== null) {
                    const picRow = await dbGet(db, 'SELECT id, name FROM youth WHERE id = ?', [picYouthId]);
                    if (!picRow) throw new BookingApiError(404, 'Selected Person-in-Charge was not found.');
                    if (!picName) picName = picRow.name;
                } else if (!picName) {
                    picName = getCanonicalDisplayActor(req) || null;
                }

                if (resourceSelection.items.length > 0) {
                    const resourceIds = resourceSelection.items.map(r => r.resource_id);
                    const placeholders = resourceIds.map(() => '?').join(', ');
                    const validResources = await dbAll(
                        db,
                        `SELECT id FROM facility_resources WHERE is_active = 1 AND id IN (${placeholders})`,
                        resourceIds
                    );
                    if (validResources.length !== resourceIds.length) {
                        throw new BookingApiError(400, 'One or more selected facility resources are invalid or inactive.');
                    }
                }

                const acceptedOccurrences = [];
                const skippedOccurrences = [];
                for (const occ of rawOccurrences) {
                    const check = await findConflictsForOccurrence(db, {
                        spaceId,
                        startAt: occ.start_at,
                        endAt: occ.end_at,
                        setupMinutes,
                        teardownMinutes
                    });
                    if (check.conflicts.length > 0) {
                        skippedOccurrences.push({
                            index: occ.index,
                            start_at: occ.start_at,
                            end_at: occ.end_at,
                            conflicts: check.conflicts
                        });
                    } else {
                        acceptedOccurrences.push(occ);
                    }
                }

                if (skippedOccurrences.length > 0 && !skipConflicts) {
                    throw new BookingApiError(
                        409,
                        'Booking time conflicts with an existing approved booking or center blackout.',
                        { conflicts: skippedOccurrences }
                    );
                }
                if (acceptedOccurrences.length === 0) {
                    throw new BookingApiError(
                        409,
                        'All requested occurrences conflict with existing approved bookings or center blackouts.',
                        { conflicts: skippedOccurrences }
                    );
                }

                const seriesId = recurrenceCount > 1 ? crypto.randomUUID() : null;
                const createdIds = [];

                for (const occ of acceptedOccurrences) {
                    const inserted = await dbRun(
                        db,
                        `INSERT INTO facility_bookings (
                            space_id, event_id, ministry_id, series_id, title, purpose,
                            start_at, end_at, setup_minutes, teardown_minutes, expected_attendees,
                            pic_youth_id, pic_name, requested_by_user_id, status, visibility,
                            create_linked_event, house_rules_accepted,
                            reviewed_by_user_id, reviewed_at, review_notes, created_at, updated_at
                        ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`,
                        [
                            spaceId,
                            ministryId,
                            seriesId,
                            title,
                            purpose,
                            occ.start_at,
                            occ.end_at,
                            setupMinutes,
                            teardownMinutes,
                            expectedAttendees,
                            picYouthId,
                            picName,
                            callerUserId,
                            effectiveStatus,
                            visibility,
                            createLinkedEvent ? 1 : 0,
                            effectiveStatus === 'approved' ? callerUserId : null,
                            effectiveStatus === 'approved' ? now : null,
                            reviewNotes,
                            now,
                            now
                        ]
                    );
                    const bookingId = inserted.lastID;

                    for (const resItem of resourceSelection.items) {
                        await dbRun(
                            db,
                            `INSERT INTO facility_booking_resources (booking_id, resource_id, quantity)
                             VALUES (?, ?, ?)`,
                            [bookingId, resItem.resource_id, resItem.quantity]
                        );
                    }

                    if (effectiveStatus === 'approved' && createLinkedEvent) {
                        const eventId = await createLinkedEventRow(
                            db,
                            { title, start_at: occ.start_at },
                            space,
                            now
                        );
                        await dbRun(
                            db,
                            'UPDATE facility_bookings SET event_id = ? WHERE id = ?',
                            [eventId, bookingId]
                        );
                    }

                    createdIds.push(bookingId);
                }

                const createdBookings = [];
                for (const id of createdIds) {
                    createdBookings.push(await loadEnrichedBookingById(db, id));
                }

                return {
                    bookings: createdBookings,
                    skippedOccurrences,
                    seriesId
                };
            });

            const actor = getCanonicalAuditActor(req) || 'System';
            const summaryIds = result.bookings.map(b => `#${b.id}`).join(', ');
            logActivity(
                actor,
                effectiveStatus === 'approved' ? 'BOOKING_CREATED_AUTO_APPROVED' : 'BOOKING_REQUESTED',
                `Created booking ${summaryIds} "${title}" (${effectiveStatus})`
            );

            if (effectiveStatus === 'pending') {
                notifyApproversBestEffort(
                    req.auth.youthId,
                    '🏢 New Center Booking Request',
                    `${getCanonicalDisplayActor(req) || 'A leader'} requested "${title}" (${startAt}).`
                );
            }

            return res.status(201).json({
                success: true,
                booking: result.bookings[0],
                bookings: result.bookings,
                skipped_occurrences: result.skippedOccurrences
            });
        } catch (error) {
            if (error instanceof BookingApiError) {
                return res.status(error.statusCode).json({
                    success: false,
                    error: error.message,
                    ...error.extra
                });
            }
            console.error('[BOOKINGS] Failed to create booking:', error.message);
            return res.status(500).json({ error: 'Unable to submit booking request.' });
        }
    });

    // ---------------------------------------------------------
    // PUT /api/bookings/:id
    // ---------------------------------------------------------
    app.put('/api/bookings/:id', requireAuth, async (req, res) => {
        try {
            const bookingId = parsePositiveInt(req.params.id);
            if (!bookingId) return res.status(400).json({ error: 'Invalid booking ID.' });

            const callerCanApprove = canApproveBookings(req.auth);
            const callerUserId = req.auth.userId;
            const body = req.body || {};
            const now = getManilaTime();
            const currentMinute = now.slice(0, 16);

            const updated = await withImmediateTransaction(async () => {
                const existing = await dbGet(db, 'SELECT * FROM facility_bookings WHERE id = ?', [bookingId]);
                if (!existing) throw new BookingApiError(404, 'Booking not found.');

                const isOwner = callerUserId != null && existing.requested_by_user_id === callerUserId;
                if (!callerCanApprove && !isOwner) {
                    throw new BookingApiError(403, 'Forbidden');
                }
                if (!callerCanApprove) {
                    if (existing.status === 'cancelled' || existing.status === 'rejected') {
                        throw new BookingApiError(403, 'Closed bookings cannot be edited by the requester.');
                    }
                    if (existing.status === 'approved' && existing.end_at < currentMinute) {
                        throw new BookingApiError(403, 'Past bookings cannot be edited.');
                    }
                }

                const title = body.title !== undefined
                    ? (typeof body.title === 'string' ? body.title.trim() : '')
                    : existing.title;
                if (!title || title.length > 200) {
                    throw new BookingApiError(400, 'Booking title is required (max 200 characters).');
                }

                const purpose = body.purpose !== undefined
                    ? (typeof body.purpose === 'string' ? body.purpose.trim() : null)
                    : existing.purpose;

                const spaceId = body.space_id !== undefined
                    ? parsePositiveInt(body.space_id)
                    : existing.space_id;
                if (!spaceId) throw new BookingApiError(400, 'A valid space_id is required.');

                const space = await dbGet(
                    db,
                    'SELECT id, slug, name, location_label FROM facility_spaces WHERE id = ? AND is_active = 1',
                    [spaceId]
                );
                if (!space) throw new BookingApiError(404, 'Active facility space not found.');

                const startAt = body.start_at !== undefined
                    ? normalizeBookingDateTime(body.start_at)
                    : existing.start_at;
                const endAt = body.end_at !== undefined
                    ? normalizeBookingDateTime(body.end_at)
                    : existing.end_at;
                if (!startAt || !endAt || dateTimeToUtcMs(startAt) >= dateTimeToUtcMs(endAt)) {
                    throw new BookingApiError(400, 'Valid start_at and end_at are required, with start_at before end_at.');
                }

                const setupMinutes = body.setup_minutes !== undefined
                    ? parseNonNegativeInt(body.setup_minutes, 0, MAX_BUFFER_MINUTES)
                    : existing.setup_minutes;
                const teardownMinutes = body.teardown_minutes !== undefined
                    ? parseNonNegativeInt(body.teardown_minutes, 0, MAX_BUFFER_MINUTES)
                    : existing.teardown_minutes;
                const expectedAttendees = body.expected_attendees !== undefined
                    ? parseNonNegativeInt(body.expected_attendees, 0, 10000)
                    : existing.expected_attendees;
                if (setupMinutes === null || teardownMinutes === null) {
                    throw new BookingApiError(400, `setup_minutes and teardown_minutes must be integers between 0 and ${MAX_BUFFER_MINUTES}.`);
                }
                if (expectedAttendees === null) {
                    throw new BookingApiError(400, 'expected_attendees must be a non-negative integer.');
                }

                const visibility = body.visibility !== undefined
                    ? String(body.visibility || '').trim().toLowerCase()
                    : existing.visibility;
                if (!VALID_VISIBILITIES.has(visibility)) {
                    throw new BookingApiError(400, 'visibility must be "community" or "internal".');
                }

                const createLinkedEvent = body.create_linked_event !== undefined
                    ? parseBooleanFlag(body.create_linked_event, Boolean(existing.create_linked_event))
                    : Boolean(existing.create_linked_event);
                if (createLinkedEvent === null) {
                    throw new BookingApiError(400, 'create_linked_event must be a boolean.');
                }

                let ministryId = existing.ministry_id;
                if (body.ministry_id !== undefined) {
                    if (body.ministry_id === null || body.ministry_id === '') {
                        ministryId = null;
                    } else {
                        ministryId = parsePositiveInt(body.ministry_id);
                        if (!ministryId) throw new BookingApiError(400, 'Invalid ministry_id.');
                        const ministry = await dbGet(db, 'SELECT id FROM ministries WHERE id = ?', [ministryId]);
                        if (!ministry) throw new BookingApiError(404, 'Ministry not found.');
                    }
                }

                let picYouthId = existing.pic_youth_id;
                let picName = existing.pic_name;
                if (body.pic_youth_id !== undefined) {
                    if (body.pic_youth_id === null || body.pic_youth_id === '') {
                        picYouthId = null;
                    } else {
                        picYouthId = parsePositiveInt(body.pic_youth_id);
                        if (!picYouthId) throw new BookingApiError(400, 'Invalid pic_youth_id.');
                        const picRow = await dbGet(db, 'SELECT id, name FROM youth WHERE id = ?', [picYouthId]);
                        if (!picRow) throw new BookingApiError(404, 'Selected Person-in-Charge was not found.');
                        if (body.pic_name === undefined) picName = picRow.name;
                    }
                }
                if (body.pic_name !== undefined) {
                    picName = typeof body.pic_name === 'string' && body.pic_name.trim()
                        ? body.pic_name.trim().slice(0, 150)
                        : null;
                }

                const resourceSelection = normalizeResourceSelections(body);
                if (resourceSelection.error) {
                    throw new BookingApiError(400, resourceSelection.error);
                }
                if (resourceSelection.provided && resourceSelection.items.length > 0) {
                    const resourceIds = resourceSelection.items.map(r => r.resource_id);
                    const placeholders = resourceIds.map(() => '?').join(', ');
                    const validResources = await dbAll(
                        db,
                        `SELECT id FROM facility_resources WHERE is_active = 1 AND id IN (${placeholders})`,
                        resourceIds
                    );
                    if (validResources.length !== resourceIds.length) {
                        throw new BookingApiError(400, 'One or more selected facility resources are invalid or inactive.');
                    }
                }

                const scheduleChanged =
                    spaceId !== existing.space_id ||
                    startAt !== existing.start_at ||
                    endAt !== existing.end_at ||
                    setupMinutes !== existing.setup_minutes ||
                    teardownMinutes !== existing.teardown_minutes;

                if (scheduleChanged || existing.status === 'approved') {
                    const check = await findConflictsForOccurrence(db, {
                        spaceId,
                        startAt,
                        endAt,
                        setupMinutes,
                        teardownMinutes,
                        excludeBookingId: bookingId
                    });
                    if (check.conflicts.length > 0) {
                        throw new BookingApiError(
                            409,
                            'Updated booking time conflicts with an existing approved booking or center blackout.',
                            { conflicts: check.conflicts }
                        );
                    }
                }

                await dbRun(
                    db,
                    `UPDATE facility_bookings
                     SET space_id = ?, ministry_id = ?, title = ?, purpose = ?,
                         start_at = ?, end_at = ?, setup_minutes = ?, teardown_minutes = ?,
                         expected_attendees = ?, pic_youth_id = ?, pic_name = ?,
                         visibility = ?, create_linked_event = ?, updated_at = ?
                     WHERE id = ?`,
                    [
                        spaceId,
                        ministryId,
                        title,
                        purpose,
                        startAt,
                        endAt,
                        setupMinutes,
                        teardownMinutes,
                        expectedAttendees,
                        picYouthId,
                        picName,
                        visibility,
                        createLinkedEvent ? 1 : 0,
                        now,
                        bookingId
                    ]
                );

                if (resourceSelection.provided) {
                    await dbRun(db, 'DELETE FROM facility_booking_resources WHERE booking_id = ?', [bookingId]);
                    for (const resItem of resourceSelection.items) {
                        await dbRun(
                            db,
                            `INSERT INTO facility_booking_resources (booking_id, resource_id, quantity)
                             VALUES (?, ?, ?)`,
                            [bookingId, resItem.resource_id, resItem.quantity]
                        );
                    }
                }

                if (existing.event_id) {
                    await dbRun(
                        db,
                        `UPDATE events SET name = ?, event_date = ?, time_start = ?, venue = ? WHERE id = ?`,
                        [title, startAt.slice(0, 10), startAt.slice(11, 16), formatEventVenueForSpace(space), existing.event_id]
                    );
                }

                return loadEnrichedBookingById(db, bookingId);
            });

            const actor = getCanonicalAuditActor(req) || 'System';
            logActivity(actor, 'BOOKING_UPDATED', `Updated booking #${bookingId} "${updated.title}"`);

            return res.json({ success: true, booking: updated });
        } catch (error) {
            if (error instanceof BookingApiError) {
                return res.status(error.statusCode).json({
                    success: false,
                    error: error.message,
                    ...error.extra
                });
            }
            console.error('[BOOKINGS] Failed to update booking:', error.message);
            return res.status(500).json({ error: 'Unable to update booking.' });
        }
    });

    // ---------------------------------------------------------
    // POST /api/bookings/:id/cancel
    // ---------------------------------------------------------
    app.post('/api/bookings/:id/cancel', requireAuth, async (req, res) => {
        try {
            const bookingId = parsePositiveInt(req.params.id);
            if (!bookingId) return res.status(400).json({ error: 'Invalid booking ID.' });

            const callerCanApprove = canApproveBookings(req.auth);
            const callerUserId = req.auth.userId;
            const now = getManilaTime();
            const currentMinute = now.slice(0, 16);
            const cancelNote = req.body && typeof req.body.reason === 'string' && req.body.reason.trim()
                ? req.body.reason.trim().slice(0, 500)
                : null;

            const cancelled = await withImmediateTransaction(async () => {
                const existing = await dbGet(db, 'SELECT * FROM facility_bookings WHERE id = ?', [bookingId]);
                if (!existing) throw new BookingApiError(404, 'Booking not found.');

                const isOwner = callerUserId != null && existing.requested_by_user_id === callerUserId;
                if (!callerCanApprove && !isOwner) {
                    throw new BookingApiError(403, 'Forbidden');
                }
                if (!callerCanApprove && existing.status !== 'pending' && existing.end_at < currentMinute) {
                    throw new BookingApiError(403, 'Past bookings cannot be cancelled.');
                }

                await dbRun(
                    db,
                    `UPDATE facility_bookings
                     SET status = 'cancelled',
                         review_notes = COALESCE(?, review_notes),
                         updated_at = ?
                     WHERE id = ?`,
                    [cancelNote, now, bookingId]
                );

                return loadEnrichedBookingById(db, bookingId);
            });

            const actor = getCanonicalAuditActor(req) || 'System';
            logActivity(actor, 'BOOKING_CANCELLED', `Cancelled booking #${bookingId} "${cancelled.title}"`);

            return res.json({ success: true, booking: cancelled });
        } catch (error) {
            if (error instanceof BookingApiError) {
                return res.status(error.statusCode).json({
                    success: false,
                    error: error.message,
                    ...error.extra
                });
            }
            console.error('[BOOKINGS] Failed to cancel booking:', error.message);
            return res.status(500).json({ error: 'Unable to cancel booking.' });
        }
    });

    // ---------------------------------------------------------
    // POST /api/bookings/:id/review
    // ---------------------------------------------------------
    app.post('/api/bookings/:id/review', requireBookingApprove, async (req, res) => {
        try {
            const bookingId = parsePositiveInt(req.params.id);
            if (!bookingId) return res.status(400).json({ error: 'Invalid booking ID.' });

            const body = req.body || {};
            const decision = typeof body.decision === 'string' ? body.decision.trim().toLowerCase() : '';
            if (decision !== 'approved' && decision !== 'rejected') {
                return res.status(400).json({ error: 'decision must be "approved" or "rejected".' });
            }
            const reviewNotes = typeof body.review_notes === 'string' && body.review_notes.trim()
                ? body.review_notes.trim().slice(0, 500)
                : null;

            const reviewerUserId = req.auth.userId;
            if (!reviewerUserId) {
                return res.status(403).json({ error: 'Canonical reviewer account is required.' });
            }
            const now = getManilaTime();

            const reviewed = await withImmediateTransaction(async () => {
                const existing = await dbGet(db, 'SELECT * FROM facility_bookings WHERE id = ?', [bookingId]);
                if (!existing) throw new BookingApiError(404, 'Booking not found.');
                if (existing.status === 'cancelled') {
                    throw new BookingApiError(409, 'Cancelled bookings cannot be reviewed.');
                }

                let linkedEventId = existing.event_id || null;

                if (decision === 'approved') {
                    const check = await findConflictsForOccurrence(db, {
                        spaceId: existing.space_id,
                        startAt: existing.start_at,
                        endAt: existing.end_at,
                        setupMinutes: Number(existing.setup_minutes) || 0,
                        teardownMinutes: Number(existing.teardown_minutes) || 0,
                        excludeBookingId: bookingId
                    });
                    if (check.conflicts.length > 0) {
                        throw new BookingApiError(
                            409,
                            'Cannot approve: booking conflicts with an existing approved booking or center blackout.',
                            { conflicts: check.conflicts }
                        );
                    }

                    if (Number(existing.create_linked_event) === 1 && linkedEventId === null) {
                        const space = await dbGet(
                            db,
                            'SELECT id, name, location_label FROM facility_spaces WHERE id = ?',
                            [existing.space_id]
                        );
                        linkedEventId = await createLinkedEventRow(db, existing, space, now);
                    }

                    await dbRun(
                        db,
                        `UPDATE facility_bookings
                         SET status = 'approved',
                             event_id = ?,
                             reviewed_by_user_id = ?,
                             reviewed_at = ?,
                             review_notes = ?,
                             updated_at = ?
                         WHERE id = ?`,
                        [linkedEventId, reviewerUserId, now, reviewNotes, now, bookingId]
                    );
                } else {
                    await dbRun(
                        db,
                        `UPDATE facility_bookings
                         SET status = 'rejected',
                             reviewed_by_user_id = ?,
                             reviewed_at = ?,
                             review_notes = ?,
                             updated_at = ?
                         WHERE id = ?`,
                        [reviewerUserId, now, reviewNotes, now, bookingId]
                    );
                }

                return loadEnrichedBookingById(db, bookingId);
            });

            const actor = getCanonicalAuditActor(req) || 'System';
            logActivity(
                actor,
                decision === 'approved' ? 'BOOKING_APPROVED' : 'BOOKING_REJECTED',
                `${decision === 'approved' ? 'Approved' : 'Rejected'} booking #${bookingId} "${reviewed.title}"${reviewed.event_id ? ` (Event #${reviewed.event_id})` : ''}`
            );

            notifyRequesterBestEffort(
                reviewed.requested_by_user_id,
                decision === 'approved' ? '✅ Center Booking Approved' : '❌ Center Booking Update',
                decision === 'approved'
                    ? `Your booking "${reviewed.title}" (${reviewed.start_at}) has been approved.`
                    : `Your booking "${reviewed.title}" (${reviewed.start_at}) was not approved.${reviewNotes ? ` Note: ${reviewNotes}` : ''}`
            );

            return res.json({
                success: true,
                booking: reviewed,
                event_id: reviewed.event_id || null
            });
        } catch (error) {
            if (error instanceof BookingApiError) {
                return res.status(error.statusCode).json({
                    success: false,
                    error: error.message,
                    ...error.extra
                });
            }
            console.error('[BOOKINGS] Failed to review booking:', error.message);
            return res.status(500).json({ error: 'Unable to review booking.' });
        }
    });
}

module.exports = Object.freeze({
    mountBookingsCalendarRoutes,
    normalizeBookingDateTime,
    findConflictsForOccurrence,
    resolveRelatedSpaceIds
});
