'use strict';

const crypto = require('node:crypto');
const { buildIcsCalendar } = require('../lib/ics-builder');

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
const VALID_MILESTONE_CATEGORIES = new Set(['liturgical', 'community', 'prayer', 'alpha']);
const VALID_CALENDAR_LAYERS = new Set(['events', 'bookings', 'blackouts', 'milestones', 'my_schedule', 'birthdays']);
const VALID_ICS_SCOPES = new Set(['all', 'events', 'bookings', 'mine']);
const WEEKDAY_LABELS = Object.freeze(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
const CANONICAL_BOOKING_MINISTRIES = Object.freeze([
    'General/No Specific Ministry',
    'Seraphs',
    'JOY',
    'Shepherds',
    'Watchtower',
    'Levites',
    'VOW',
    'Bezalel',
    'MHYH',
    'Lighthouse',
    'Genesis',
    'Torchbearers',
    'Others/External'
]);
const DEFAULT_BOOKING_MINISTRY_LABEL = CANONICAL_BOOKING_MINISTRIES[0];
const NON_DIRECTORY_MINISTRY_LABELS = new Set([
    'general/no specific ministry',
    'others/external'
]);
const CANONICAL_MINISTRY_BY_LOWER = new Map(
    CANONICAL_BOOKING_MINISTRIES.map(label => [label.toLowerCase(), label])
);
const DEFAULT_CENTER_VENUE_LABEL = 'FOG Ministry Center — IEC / IC3 Convention Center';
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

const BIRTHDAY_MONTH_NAMES = Object.freeze({
    jan: 1, january: 1,
    feb: 2, february: 2,
    mar: 3, march: 3,
    apr: 4, april: 4,
    may: 5,
    jun: 6, june: 6,
    jul: 7, july: 7,
    aug: 8, august: 8,
    sep: 9, sept: 9, september: 9,
    oct: 10, october: 10,
    nov: 11, november: 11,
    dec: 12, december: 12
});

function isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function isValidBirthdayMonthDay(month, day) {
    if (!Number.isInteger(month) || !Number.isInteger(day)) return false;
    if (month < 1 || month > 12 || day < 1) return false;
    // Validate against leap year 2000 so Feb 29 is valid while Feb 30 / Apr 31 are rejected.
    const check = new Date(Date.UTC(2000, month - 1, day));
    return check.getUTCMonth() === month - 1 && check.getUTCDate() === day;
}

function parseBirthdayMonthDay(rawBirthday) {
    if (typeof rawBirthday !== 'string') return null;
    const trimmed = rawBirthday.trim();
    if (!trimmed) return null;

    // 1. ISO YYYY-MM-DD or YYYY/MM/DD (never retains birth year)
    let m = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:$|[\sT])/);
    if (m) {
        const month = Number(m[2]);
        const day = Number(m[3]);
        return isValidBirthdayMonthDay(month, day) ? { month, day } : null;
    }

    // 2. MM/DD/YYYY or MM-DD-YYYY
    m = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (m) {
        const month = Number(m[1]);
        const day = Number(m[2]);
        return isValidBirthdayMonthDay(month, day) ? { month, day } : null;
    }

    // 3. MM-DD or MM/DD (no year)
    m = trimmed.match(/^(\d{1,2})[-/](\d{1,2})$/);
    if (m) {
        const month = Number(m[1]);
        const day = Number(m[2]);
        return isValidBirthdayMonthDay(month, day) ? { month, day } : null;
    }

    // 4. Month-name strings (e.g. "Jan 5, 2006", "February 29", "5 Jan 2006") — timezone-independent
    m = trimmed.match(/^([A-Za-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:[\s,]+\d{4})?$/);
    if (m) {
        const month = BIRTHDAY_MONTH_NAMES[m[1].toLowerCase()];
        const day = Number(m[2]);
        if (month && isValidBirthdayMonthDay(month, day)) return { month, day };
    }
    m = trimmed.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)\.?(?:[\s,]+\d{4})?$/);
    if (m) {
        const month = BIRTHDAY_MONTH_NAMES[m[2].toLowerCase()];
        const day = Number(m[1]);
        if (month && isValidBirthdayMonthDay(month, day)) return { month, day };
    }

    return null;
}

function projectBirthdayDatesInRange(month, day, startDate, endDate) {
    if (!isValidBirthdayMonthDay(month, day)) return [];
    const startYear = Number(String(startDate).slice(0, 4));
    const endYear = Number(String(endDate).slice(0, 4));
    if (!Number.isInteger(startYear) || !Number.isInteger(endYear) || startYear > endYear) {
        return [];
    }
    const clampedEndYear = Math.min(endYear, startYear + 10);
    const projected = [];
    for (let year = startYear; year <= clampedEndYear; year += 1) {
        const projectedDay = (month === 2 && day === 29 && !isLeapYear(year)) ? 28 : day;
        const check = new Date(Date.UTC(year, month - 1, projectedDay));
        if (
            check.getUTCFullYear() !== year ||
            check.getUTCMonth() !== month - 1 ||
            check.getUTCDate() !== projectedDay
        ) {
            continue;
        }
        const ymd = `${year}-${pad2(month)}-${pad2(projectedDay)}`;
        if (ymd >= startDate && ymd <= endDate) {
            projected.push(ymd);
        }
    }
    return projected;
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
        SELECT fb.id, fb.space_id, fb.title, fb.start_at, fb.end_at,
               fb.setup_minutes, fb.teardown_minutes, fb.status,
               fb.pic_name,
               fs.name AS space_name,
               COALESCE(NULLIF(TRIM(fb.ministry_label), ''), m.name, '${DEFAULT_BOOKING_MINISTRY_LABEL}') AS ministry_name,
               y.name AS requester_name
        FROM facility_bookings fb
        LEFT JOIN facility_spaces fs ON fs.id = fb.space_id
        LEFT JOIN ministries m ON m.id = fb.ministry_id
        LEFT JOIN users u ON u.id = fb.requested_by_user_id
        LEFT JOIN youth y ON y.id = u.youth_id
        WHERE fb.status = 'approved'
          AND fb.space_id IN (${placeholders})
    `;
    if (excludeBookingId != null) {
        bookingSql += ' AND fb.id <> ?';
        bookingParams.push(excludeBookingId);
    }

    const approvedBookings = await dbAll(database, bookingSql, bookingParams);
    for (const existing of approvedBookings) {
        const setupMins = Number(existing.setup_minutes) || 0;
        const teardownMins = Number(existing.teardown_minutes) || 0;
        const existingStartMs = dateTimeToUtcMs(existing.start_at) - setupMins * MS_PER_MINUTE;
        const existingEndMs = dateTimeToUtcMs(existing.end_at) + teardownMins * MS_PER_MINUTE;
        if (effectiveStartMs < existingEndMs && effectiveEndMs > existingStartMs) {
            const safePicName = (existing.pic_name && String(existing.pic_name).trim()) ||
                (existing.requester_name && String(existing.requester_name).trim()) ||
                'Ministry Leader';
            conflicts.push({
                type: 'booking',
                booking_id: existing.id,
                space_id: existing.space_id,
                space_name: existing.space_name || 'FOG Ministry Center',
                title: existing.title,
                start_at: existing.start_at,
                end_at: existing.end_at,
                setup_minutes: setupMins,
                teardown_minutes: teardownMins,
                buffer_applied: setupMins > 0 || teardownMins > 0 || setupMinutes > 0 || teardownMinutes > 0,
                pic_name: safePicName,
                ministry_name: existing.ministry_name || DEFAULT_BOOKING_MINISTRY_LABEL,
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
                COALESCE(NULLIF(TRIM(fb.ministry_label), ''), m.name, '${DEFAULT_BOOKING_MINISTRY_LABEL}') AS ministry_name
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

function ministryLabelToKey(label) {
    return String(label || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
}

async function buildCanonicalMinistryOptions(database) {
    const directoryRows = await dbAll(database, 'SELECT id, name FROM ministries ORDER BY id ASC');
    const byLowerName = new Map();
    for (const row of directoryRows) {
        if (row && row.name) {
            const lower = String(row.name).trim().toLowerCase();
            if (!byLowerName.has(lower)) {
                byLowerName.set(lower, row.id);
            }
        }
    }

    return CANONICAL_BOOKING_MINISTRIES.map(label => {
        const lower = label.toLowerCase();
        const ministryId = NON_DIRECTORY_MINISTRY_LABELS.has(lower)
            ? null
            : (byLowerName.get(lower) || null);
        return {
            key: ministryLabelToKey(label),
            label,
            ministry_id: ministryId
        };
    });
}

async function resolveBookingMinistry(database, {
    rawLabel,
    rawMinistryId,
    fallbackLabel = DEFAULT_BOOKING_MINISTRY_LABEL,
    fallbackMinistryId = null
}) {
    const labelProvided = rawLabel !== undefined && rawLabel !== null && String(rawLabel).trim() !== '';
    const idProvided = rawMinistryId !== undefined && rawMinistryId !== null && rawMinistryId !== '';

    if (labelProvided) {
        const canonical = CANONICAL_MINISTRY_BY_LOWER.get(String(rawLabel).trim().toLowerCase());
        if (!canonical) {
            throw new BookingApiError(400, 'Invalid ministry_label. Select one of the 13 canonical ministries.');
        }
        const lower = canonical.toLowerCase();
        if (NON_DIRECTORY_MINISTRY_LABELS.has(lower)) {
            return { ministryLabel: canonical, ministryId: null };
        }
        const matched = await dbGet(
            database,
            'SELECT id FROM ministries WHERE LOWER(TRIM(name)) = ? LIMIT 1',
            [lower]
        );
        return {
            ministryLabel: canonical,
            ministryId: matched ? matched.id : null
        };
    }

    if (idProvided) {
        const parsedId = parsePositiveInt(rawMinistryId);
        if (!parsedId) throw new BookingApiError(400, 'Invalid ministry_id.');
        const row = await dbGet(database, 'SELECT id, name FROM ministries WHERE id = ?', [parsedId]);
        if (!row) throw new BookingApiError(404, 'Ministry not found.');
        const matchedCanonical = row.name
            ? CANONICAL_MINISTRY_BY_LOWER.get(String(row.name).trim().toLowerCase())
            : null;
        return {
            ministryLabel: matchedCanonical || (row.name ? String(row.name).trim() : DEFAULT_BOOKING_MINISTRY_LABEL),
            ministryId: row.id
        };
    }

    if (rawLabel === null || rawLabel === '' || rawMinistryId === null || rawMinistryId === '') {
        return {
            ministryLabel: DEFAULT_BOOKING_MINISTRY_LABEL,
            ministryId: null
        };
    }

    return {
        ministryLabel: fallbackLabel || DEFAULT_BOOKING_MINISTRY_LABEL,
        ministryId: fallbackMinistryId
    };
}

async function validateLinkableEventId(database, eventId, excludeBookingId = null) {
    const evt = await dbGet(database, 'SELECT id, name, event_date, time_start, venue FROM events WHERE id = ?', [eventId]);
    if (!evt) {
        throw new BookingApiError(404, 'Selected Portal Event was not found.');
    }
    const params = [eventId];
    let sql = `
        SELECT id, title, status
        FROM facility_bookings
        WHERE event_id = ?
          AND status IN ('pending', 'approved')
    `;
    if (excludeBookingId != null) {
        sql += ' AND id <> ?';
        params.push(excludeBookingId);
    }
    const conflict = await dbGet(database, sql, params);
    if (conflict) {
        throw new BookingApiError(
            409,
            `Portal Event #${eventId} is already linked to active booking #${conflict.id} ("${conflict.title}").`
        );
    }
    return evt;
}

function isEmptyOrGenericVenue(venue) {
    const v = String(venue || '').trim().toLowerCase();
    return !v || v === 'no location' || v === 'tbd' || v === 'tba' || v === 'iec';
}

async function ensureEventVenueForCenter(database, eventId, space) {
    if (!eventId) return;
    const evt = await dbGet(database, 'SELECT id, venue FROM events WHERE id = ?', [eventId]);
    if (!evt) return;
    if (isEmptyOrGenericVenue(evt.venue)) {
        const venueLabel = space && space.name && space.location_label
            ? `${space.name} — ${space.location_label}`
            : DEFAULT_CENTER_VENUE_LABEL;
        await dbRun(database, 'UPDATE events SET venue = ? WHERE id = ?', [venueLabel, eventId]);
    }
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
    const canManageMilestones = auth => Boolean(
        canApproveBookings(auth) ||
        (authorizationHasPermission(auth, 'access_events') && authorizationHasPermission(auth, 'edit_entries'))
    );
    const canViewInsights = auth => Boolean(
        canApproveBookings(auth) ||
        authorizationHasPermission(auth, 'access_analytics')
    );

    const requireBookingAccess = (req, res, next) =>
        authorizeRequest(req, res, next, canAccessBookings);
    const requireBookingRequest = (req, res, next) =>
        authorizeRequest(req, res, next, canRequestBookings);
    const requireBookingApprove = (req, res, next) =>
        authorizeRequest(req, res, next, canApproveBookings);
    const requireMilestoneManage = (req, res, next) =>
        authorizeRequest(req, res, next, canManageMilestones);
    const requireBookingInsights = (req, res, next) =>
        authorizeRequest(req, res, next, canViewInsights);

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

    function normalizeDateOnly(raw) {
        if (typeof raw !== 'string') return null;
        const trimmed = raw.trim();
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
        if (!match) return null;
        const year = Number(match[1]);
        const month = Number(match[2]);
        const day = Number(match[3]);
        if (month < 1 || month > 12 || day < 1 || day > 31) return null;
        const utc = new Date(Date.UTC(year, month - 1, day));
        if (
            utc.getUTCFullYear() !== year ||
            utc.getUTCMonth() !== month - 1 ||
            utc.getUTCDate() !== day
        ) {
            return null;
        }
        return `${year}-${pad2(month)}-${pad2(day)}`;
    }

    function getCurrentManilaMonthRange() {
        const manilaToday = String(getManilaTime() || '').slice(0, 10);
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(manilaToday);
        const year = match ? Number(match[1]) : new Date().getUTCFullYear();
        const month = match ? Number(match[2]) : (new Date().getUTCMonth() + 1);
        const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
        return {
            start: `${year}-${pad2(month)}-01`,
            end: `${year}-${pad2(month)}-${pad2(lastDay)}`
        };
    }

    function shiftDateDays(dateStr, deltaDays) {
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
        if (!match) return dateStr;
        const shifted = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + deltaDays));
        return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
    }

    function normalizeEventTime(rawTime) {
        if (typeof rawTime !== 'string') return null;
        const trimmed = rawTime.trim();
        if (!trimmed) return null;

        const match24 = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(trimmed);
        if (match24) {
            const hour = Number(match24[1]);
            const minute = Number(match24[2]);
            if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
                return `${pad2(hour)}:${pad2(minute)}`;
            }
            return null;
        }

        const match12 = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(trimmed);
        if (match12) {
            let hour = Number(match12[1]);
            const minute = Number(match12[2]);
            const meridiem = match12[3].toUpperCase();
            if (hour < 1 || hour > 12 || minute < 0 || minute > 59) return null;
            if (meridiem === 'AM') {
                if (hour === 12) hour = 0;
            } else if (hour !== 12) {
                hour += 12;
            }
            return `${pad2(hour)}:${pad2(minute)}`;
        }

        return null;
    }

    function buildEventSchedule(eventDate, rawTime, linkedBooking) {
        if (linkedBooking && linkedBooking.start_at && linkedBooking.end_at) {
            return {
                startAt: linkedBooking.start_at,
                endAt: linkedBooking.end_at,
                allDay: false
            };
        }
        const hhmm = normalizeEventTime(rawTime);
        if (hhmm) {
            const startAt = `${eventDate} ${hhmm}`;
            const endAt = utcMsToDateTime(dateTimeToUtcMs(startAt) + 120 * MS_PER_MINUTE);
            return { startAt, endAt, allDay: false };
        }
        return { startAt: eventDate, endAt: eventDate, allDay: true };
    }

    function parsePermissionList(rawPermissions) {
        if (Array.isArray(rawPermissions)) return rawPermissions;
        if (typeof rawPermissions !== 'string' || !rawPermissions.trim()) return [];
        try {
            const parsed = JSON.parse(rawPermissions);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }

    async function loadUnifiedCalendarItems({
        startDate,
        endDate,
        layers,
        spaceId = null,
        siteFilter = null,
        mineOnly = false,
        userId = null,
        youthId = null,
        canAccessBookingsFlag = false,
        canApproveBookingsFlag = false
    }) {
        const items = [];
        const startBound = `${startDate} 00:00`;
        const endBound = `${endDate} 23:59`;

        // (a) Community Events layer
        if (layers.has('events')) {
            const eventConditions = ['e.event_date >= ?', 'e.event_date <= ?'];
            const eventParams = [startDate, endDate];
            if (siteFilter === 'other') {
                eventConditions.push('e.site_id IS NULL');
            } else if (typeof siteFilter === 'number' && Number.isSafeInteger(siteFilter) && siteFilter > 0) {
                eventConditions.push('e.site_id = ?');
                eventParams.push(siteFilter);
            }
            const eventRows = await dbAll(
                db,
                `SELECT e.id, e.name, e.event_date, e.time_start, e.venue, e.event_points,
                        e.site_id, e.site_other,
                        s.name AS site_name, s.area AS site_area, s.category AS site_category
                 FROM events e
                 LEFT JOIN sites s ON s.id = e.site_id
                 WHERE ${eventConditions.join(' AND ')}
                 ORDER BY e.event_date ASC, e.time_start ASC, e.id ASC`,
                eventParams
            );

            const linkedByEventId = new Map();
            if (eventRows.length > 0) {
                const eventIds = eventRows.map(e => e.id);
                const placeholders = eventIds.map(() => '?').join(', ');
                const linkedBookings = await dbAll(
                    db,
                    `SELECT fb.id, fb.event_id, fb.space_id, fb.start_at, fb.end_at, fb.status,
                            fs.name AS space_name
                     FROM facility_bookings fb
                     LEFT JOIN facility_spaces fs ON fs.id = fb.space_id
                     WHERE fb.event_id IN (${placeholders})
                       AND fb.status IN ('approved', 'pending')
                     ORDER BY CASE WHEN fb.status = 'approved' THEN 0 ELSE 1 END, fb.id ASC`,
                    eventIds
                );
                for (const lb of linkedBookings) {
                    if (!linkedByEventId.has(lb.event_id)) {
                        linkedByEventId.set(lb.event_id, lb);
                    }
                }
            }

            const seenEventIds = new Set();
            for (const evt of eventRows) {
                const evtId = Number(evt.id);
                if (!evtId || seenEventIds.has(evtId)) continue;
                seenEventIds.add(evtId);
                const linked = linkedByEventId.get(evt.id) || null;
                const schedule = buildEventSchedule(evt.event_date, evt.time_start, linked);
                const evtSiteId = evt.site_id ? Number(evt.site_id) : null;
                items.push({
                    id: `event-${evtId}`,
                    sourceType: 'event',
                    title: evt.name || 'Community Event',
                    startAt: schedule.startAt,
                    endAt: schedule.endAt,
                    allDay: schedule.allDay,
                    location: evt.venue || null,
                    siteId: evtSiteId,
                    siteName: evt.site_name || null,
                    siteArea: evt.site_area || null,
                    siteOther: evt.site_other || null,
                    status: 'scheduled',
                    colorToken: 'event',
                    linkedEventId: evtId,
                    linkedBookingId: linked ? Number(linked.id) : null,
                    spaceId: linked ? linked.space_id : null,
                    spaceName: linked ? (linked.space_name || null) : null,
                    ministryId: null,
                    ministryName: null,
                    picName: null,
                    resources: [],
                    meta: {
                        eventId: evtId,
                        eventPoints: Number(evt.event_points) || 0,
                        timeStart: evt.time_start || null,
                        siteId: evtSiteId,
                        siteName: evt.site_name || null,
                        siteArea: evt.site_area || null,
                        siteOther: evt.site_other || null
                    }
                });
            }
        }

        // (b) Facility Bookings layer (strictly gated by booking permissions)
        if (layers.has('bookings') && canAccessBookingsFlag) {
            const conditions = [
                'fb.start_at <= ?',
                'fb.end_at >= ?',
                "fb.status <> 'cancelled'"
            ];
            const params = [endBound, startBound];

            if (spaceId !== null) {
                conditions.push('fb.space_id = ?');
                params.push(spaceId);
            }
            if (mineOnly) {
                conditions.push('fb.requested_by_user_id = ?');
                params.push(userId);
            } else if (!canApproveBookingsFlag) {
                conditions.push("(fb.status = 'approved' OR fb.requested_by_user_id = ?)");
                params.push(userId);
            }

            const bookingRows = await dbAll(
                db,
                `SELECT fb.*,
                        fs.name AS space_name,
                        fs.location_label AS space_location_label,
                        COALESCE(NULLIF(TRIM(fb.ministry_label), ''), m.name, '${DEFAULT_BOOKING_MINISTRY_LABEL}') AS ministry_name
                 FROM facility_bookings fb
                 LEFT JOIN facility_spaces fs ON fs.id = fb.space_id
                 LEFT JOIN ministries m ON m.id = fb.ministry_id
                 WHERE ${conditions.join(' AND ')}
                 ORDER BY fb.start_at ASC, fb.id ASC`,
                params
            );
            const enrichedBookings = await attachResourcesToBookings(db, bookingRows);

            const seenBookingIds = new Set();
            for (const b of enrichedBookings) {
                const bId = Number(b.id);
                if (!bId || seenBookingIds.has(bId)) continue;
                seenBookingIds.add(bId);
                items.push({
                    id: `booking-${bId}`,
                    sourceType: 'booking',
                    title: b.title,
                    startAt: b.start_at,
                    endAt: b.end_at,
                    allDay: false,
                    location: formatEventVenueForSpace({
                        name: b.space_name,
                        location_label: b.space_location_label
                    }),
                    status: b.status,
                    colorToken: `booking-${b.status}`,
                    linkedEventId: b.event_id ? Number(b.event_id) : null,
                    linkedBookingId: bId,
                    spaceId: b.space_id,
                    spaceName: b.space_name || null,
                    ministryId: b.ministry_id || null,
                    ministryName: b.ministry_name || null,
                    picName: b.pic_name || null,
                    resources: b.resources,
                    meta: {
                        bookingId: bId,
                        purpose: b.purpose || null,
                        setupMinutes: Number(b.setup_minutes) || 0,
                        teardownMinutes: Number(b.teardown_minutes) || 0,
                        expectedAttendees: Number(b.expected_attendees) || 0,
                        requestedByUserId: b.requested_by_user_id,
                        seriesId: b.series_id || null,
                        visibility: b.visibility || 'community',
                        reviewNotes: b.review_notes || null
                    }
                });
            }
        }

        // (c) Facility Blackouts layer (gated by booking permissions)
        if (layers.has('blackouts') && canAccessBookingsFlag) {
            const conditions = ['fb.start_at <= ?', 'fb.end_at >= ?'];
            const params = [endBound, startBound];
            if (spaceId !== null) {
                conditions.push('(fb.space_id IS NULL OR fb.space_id = ?)');
                params.push(spaceId);
            }

            const blackoutRows = await dbAll(
                db,
                `SELECT fb.*, fs.name AS space_name, fs.location_label AS space_location_label
                 FROM facility_blackouts fb
                 LEFT JOIN facility_spaces fs ON fs.id = fb.space_id
                 WHERE ${conditions.join(' AND ')}
                 ORDER BY fb.start_at ASC, fb.id ASC`,
                params
            );

            for (const blk of blackoutRows) {
                items.push({
                    id: `blackout-${blk.id}`,
                    sourceType: 'blackout',
                    title: blk.title,
                    startAt: blk.start_at,
                    endAt: blk.end_at,
                    allDay: false,
                    location: blk.space_name
                        ? formatEventVenueForSpace({ name: blk.space_name, location_label: blk.space_location_label })
                        : 'Entire Center',
                    status: 'blackout',
                    colorToken: 'blackout',
                    linkedEventId: null,
                    linkedBookingId: null,
                    spaceId: blk.space_id || null,
                    spaceName: blk.space_name || 'Entire Center',
                    ministryId: null,
                    ministryName: null,
                    picName: null,
                    resources: [],
                    meta: {
                        blackoutId: blk.id,
                        reason: blk.reason || null
                    }
                });
            }
        }

        // (d) Liturgical & Community Milestones layer (all authenticated members)
        if (layers.has('milestones')) {
            const milestoneRows = await dbAll(
                db,
                `SELECT id, title, category, start_date, end_date, notes, created_by_user_id, created_at
                 FROM calendar_milestones
                 WHERE start_date <= ? AND COALESCE(end_date, start_date) >= ?
                 ORDER BY start_date ASC, id ASC`,
                [endDate, startDate]
            );

            for (const m of milestoneRows) {
                items.push({
                    id: `milestone-${m.id}`,
                    sourceType: 'milestone',
                    title: m.title,
                    startAt: m.start_date,
                    endAt: m.end_date || m.start_date,
                    allDay: true,
                    location: null,
                    status: m.category,
                    colorToken: `milestone-${m.category}`,
                    linkedEventId: null,
                    linkedBookingId: null,
                    spaceId: null,
                    spaceName: null,
                    ministryId: null,
                    ministryName: null,
                    picName: null,
                    resources: [],
                    meta: {
                        milestoneId: m.id,
                        category: m.category,
                        notes: m.notes || null
                    }
                });
            }
        }

        // (e) Personal Schedule overlay (strictly scoped to caller's canonical youth_id)
        if (layers.has('my_schedule') && youthId != null) {
            const servingRows = await dbAll(
                db,
                `SELECT er.id, er.event_id, er.role_name, er.sub_role, er.status,
                        e.name AS event_name, e.event_date, e.time_start, e.venue
                 FROM event_roles er
                 JOIN events e ON e.id = er.event_id
                 WHERE er.youth_id = ?
                   AND e.event_date >= ?
                   AND e.event_date <= ?
                 ORDER BY e.event_date ASC, er.id ASC`,
                [youthId, startDate, endDate]
            );

            for (const s of servingRows) {
                const schedule = buildEventSchedule(s.event_date, s.time_start, null);
                items.push({
                    id: `serving-${s.id}`,
                    sourceType: 'serving',
                    title: `${s.event_name || 'Event'} (${s.role_name || 'Serving'})`,
                    startAt: schedule.startAt,
                    endAt: schedule.endAt,
                    allDay: schedule.allDay,
                    location: s.venue || null,
                    status: s.status || 'Pending',
                    colorToken: 'serving',
                    linkedEventId: s.event_id,
                    linkedBookingId: null,
                    spaceId: null,
                    spaceName: null,
                    ministryId: null,
                    ministryName: null,
                    picName: null,
                    resources: [],
                    meta: {
                        mappingId: s.id,
                        roleName: s.role_name || null,
                        subRole: s.sub_role || null,
                        eventName: s.event_name || null
                    }
                });
            }

            const preregRows = await dbAll(
                db,
                `SELECT pr.id, pr.event_id, pr.created_at,
                        e.name AS event_name, e.event_date, e.time_start, e.venue
                 FROM pre_registrations pr
                 JOIN events e ON e.id = pr.event_id
                 WHERE pr.youth_id = ?
                   AND e.event_date >= ?
                   AND e.event_date <= ?
                 ORDER BY e.event_date ASC, e.time_start ASC, e.id ASC`,
                [youthId, startDate, endDate]
            );

            for (const pr of preregRows) {
                const schedule = buildEventSchedule(pr.event_date, pr.time_start, null);
                items.push({
                    id: `preregistered-${pr.event_id}`,
                    sourceType: 'preregistered',
                    title: pr.event_name || 'Community Event',
                    startAt: schedule.startAt,
                    endAt: schedule.endAt,
                    allDay: schedule.allDay,
                    location: pr.venue || null,
                    status: 'Pre-Registered',
                    colorToken: 'preregistered',
                    linkedEventId: pr.event_id,
                    linkedBookingId: null,
                    spaceId: null,
                    spaceName: null,
                    ministryId: null,
                    ministryName: null,
                    picName: null,
                    resources: [],
                    meta: {
                        eventId: pr.event_id,
                        preregistrationId: pr.id,
                        registeredAt: pr.created_at || null
                    }
                });
            }

            const personalBlockouts = await dbAll(
                db,
                `SELECT id, block_date, reason, created_at
                 FROM blockout_dates
                 WHERE youth_id = ?
                   AND block_date >= ?
                   AND block_date <= ?
                 ORDER BY block_date ASC, id ASC`,
                [youthId, startDate, endDate]
            );

            for (const pb of personalBlockouts) {
                items.push({
                    id: `personal-blockout-${pb.id}`,
                    sourceType: 'personal_blockout',
                    title: pb.reason ? `Personal Blockout: ${pb.reason}` : 'Personal Blockout',
                    startAt: pb.block_date,
                    endAt: pb.block_date,
                    allDay: true,
                    location: null,
                    status: 'blocked',
                    colorToken: 'personal-blockout',
                    linkedEventId: null,
                    linkedBookingId: null,
                    spaceId: null,
                    spaceName: null,
                    ministryId: null,
                    ministryName: null,
                    picName: null,
                    resources: [],
                    meta: {
                        blockoutId: pb.id,
                        reason: pb.reason || null
                    }
                });
            }
        }

        // (f) Community Birthdays layer (all authenticated members; strictly non-PII)
        if (layers.has('birthdays')) {
            let memberBirthdayRows = [];
            try {
                memberBirthdayRows = await dbAll(
                    db,
                    `SELECT y.id, y.name, y.birthday
                     FROM youth y
                     LEFT JOIN birthday_celebration_preferences p ON p.youth_id = y.id
                     WHERE y.birthday IS NOT NULL
                       AND TRIM(y.birthday) <> ''
                       AND COALESCE(p.celebration_enabled, 1) = 1
                     ORDER BY y.name COLLATE NOCASE ASC, y.id ASC`
                );
            } catch (err) {
                if (err && /no such table:\s*birthday_celebration_preferences/i.test(String(err.message || ''))) {
                    memberBirthdayRows = await dbAll(
                        db,
                        `SELECT id, name, birthday
                         FROM youth
                         WHERE birthday IS NOT NULL
                           AND TRIM(birthday) <> ''
                         ORDER BY name COLLATE NOCASE ASC, id ASC`
                    );
                } else {
                    throw err;
                }
            }

            for (const member of memberBirthdayRows) {
                const youthIdNum = Number(member.id);
                if (!Number.isSafeInteger(youthIdNum) || youthIdNum <= 0) continue;
                const parsed = parseBirthdayMonthDay(member.birthday);
                if (!parsed) continue;
                const fullName = String(member.name || 'Community Member').trim() || 'Community Member';
                const projectedDates = projectBirthdayDatesInRange(parsed.month, parsed.day, startDate, endDate);
                for (const ymd of projectedDates) {
                    items.push({
                        id: `bday-${youthIdNum}-${ymd}`,
                        layer: 'birthdays',
                        type: 'birthday',
                        category: 'birthday',
                        sourceType: 'birthday',
                        youth_id: youthIdNum,
                        member_name: fullName,
                        title: `${fullName}'s Birthday`,
                        date: ymd,
                        start_date: ymd,
                        end_date: ymd,
                        startAt: ymd,
                        endAt: ymd,
                        all_day: true,
                        allDay: true,
                        location: null,
                        status: 'birthday',
                        colorToken: 'birthday',
                        linkedEventId: null,
                        linkedBookingId: null,
                        spaceId: null,
                        spaceName: null,
                        ministryId: null,
                        ministryName: null,
                        picName: null,
                        resources: [],
                        meta: {
                            youthId: youthIdNum
                        }
                    });
                }
            }
        }

        items.sort((a, b) => {
            if (a.startAt !== b.startAt) return a.startAt < b.startAt ? -1 : 1;
            if (a.sourceType !== b.sourceType) return a.sourceType < b.sourceType ? -1 : 1;
            return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
        });

        return items;
    }

    // ---------------------------------------------------------
    // GET /api/bookings/insights (must precede /api/bookings/:id)
    // ---------------------------------------------------------
    app.get('/api/bookings/insights', requireBookingInsights, async (req, res) => {
        try {
            const defaultRange = getCurrentManilaMonthRange();
            const startDate = req.query.start ? normalizeDateOnly(String(req.query.start)) : defaultRange.start;
            const endDate = req.query.end ? normalizeDateOnly(String(req.query.end)) : defaultRange.end;
            if (!startDate || !endDate || startDate > endDate) {
                return res.status(400).json({ error: 'Valid start and end dates (YYYY-MM-DD) are required, with start <= end.' });
            }

            const startBound = `${startDate} 00:00`;
            const endBound = `${endDate} 23:59`;

            const [approvedRows, pendingRow] = await Promise.all([
                dbAll(
                    db,
                    `SELECT fb.id AS booking_id,
                            fb.event_id,
                            fb.ministry_id,
                            fb.ministry_label,
                            fb.title,
                            fb.start_at,
                            fb.end_at,
                            fb.expected_attendees,
                            COALESCE(NULLIF(TRIM(fb.ministry_label), ''), m.name, '${DEFAULT_BOOKING_MINISTRY_LABEL}') AS ministry_name,
                            COALESCE(att.actual_checkins, 0) AS actual_checkins
                     FROM facility_bookings fb
                     LEFT JOIN ministries m ON m.id = fb.ministry_id
                     LEFT JOIN events e ON e.id = fb.event_id
                     LEFT JOIN (
                         SELECT event_id, COUNT(DISTINCT youth_id) AS actual_checkins
                         FROM attendance
                         GROUP BY event_id
                     ) att ON att.event_id = e.id
                     WHERE fb.status = 'approved'
                       AND fb.start_at >= ?
                       AND fb.start_at <= ?
                     ORDER BY fb.start_at DESC, fb.id DESC`,
                    [startBound, endBound]
                ),
                dbGet(db, "SELECT COUNT(*) AS cnt FROM facility_bookings WHERE status = 'pending'")
            ]);

            const round2 = value => Math.round(value * 100) / 100;
            let totalBookedHours = 0;
            let linkedEventsCount = 0;
            let totalExpectedAttendees = 0;
            let linkedExpectedAttendees = 0;
            let totalActualCheckins = 0;

            const ministryMap = new Map();
            const weekdayBuckets = WEEKDAY_LABELS.map((day, dayIndex) => ({
                dayIndex,
                day,
                bookingsCount: 0,
                bookedHours: 0
            }));
            const linkedComparison = [];

            for (const row of approvedRows) {
                const startMs = dateTimeToUtcMs(row.start_at);
                const endMs = dateTimeToUtcMs(row.end_at);
                const hours = Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs
                    ? (endMs - startMs) / (60 * MS_PER_MINUTE)
                    : 0;
                const expected = Number(row.expected_attendees) || 0;
                const actual = row.event_id != null ? (Number(row.actual_checkins) || 0) : 0;

                totalBookedHours += hours;
                totalExpectedAttendees += expected;

                if (row.event_id != null) {
                    linkedEventsCount += 1;
                    linkedExpectedAttendees += expected;
                    totalActualCheckins += actual;
                    linkedComparison.push({
                        bookingId: row.booking_id,
                        eventId: row.event_id,
                        title: row.title,
                        startAt: row.start_at,
                        ministryName: row.ministry_name || 'General / Unassigned',
                        expectedAttendees: expected,
                        actualCheckins: actual,
                        variance: actual - expected
                    });
                }

                const resolvedMinName = row.ministry_name || DEFAULT_BOOKING_MINISTRY_LABEL;
                const minKey = resolvedMinName.toLowerCase();
                if (!ministryMap.has(minKey)) {
                    ministryMap.set(minKey, {
                        ministryId: row.ministry_id != null ? row.ministry_id : null,
                        ministryName: resolvedMinName,
                        bookingsCount: 0,
                        bookedHours: 0,
                        expectedAttendees: 0,
                        actualCheckins: 0
                    });
                }
                const minBucket = ministryMap.get(minKey);
                minBucket.bookingsCount += 1;
                minBucket.bookedHours += hours;
                minBucket.expectedAttendees += expected;
                minBucket.actualCheckins += actual;

                if (Number.isFinite(startMs)) {
                    const weekdayIdx = new Date(startMs).getUTCDay();
                    weekdayBuckets[weekdayIdx].bookingsCount += 1;
                    weekdayBuckets[weekdayIdx].bookedHours += hours;
                }
            }

            const byMinistry = Array.from(ministryMap.values())
                .map(entry => ({
                    ...entry,
                    bookedHours: round2(entry.bookedHours)
                }))
                .sort((a, b) => (b.bookingsCount - a.bookingsCount) || (b.bookedHours - a.bookedHours));

            const byWeekday = weekdayBuckets.map(entry => ({
                ...entry,
                bookedHours: round2(entry.bookedHours)
            }));

            const turnoutDenominator = linkedExpectedAttendees > 0 ? linkedExpectedAttendees : totalExpectedAttendees;
            const turnoutRatePct = turnoutDenominator > 0
                ? Math.min(100, Math.round((totalActualCheckins / turnoutDenominator) * 1000) / 10)
                : 0;

            return res.json({
                range: { start: startDate, end: endDate },
                summary: {
                    totalBookings: approvedRows.length,
                    totalBookedHours: round2(totalBookedHours),
                    linkedEventsCount,
                    totalExpectedAttendees,
                    totalActualCheckins,
                    turnoutRatePct,
                    pendingCount: pendingRow ? Number(pendingRow.cnt) || 0 : 0
                },
                byMinistry,
                byWeekday,
                linkedComparison
            });
        } catch (error) {
            console.error('[BOOKINGS] Failed to load booking insights:', error.message);
            return res.status(500).json({ error: 'Unable to load booking utilization insights.' });
        }
    });

    // ---------------------------------------------------------
    // GET /api/bookings/meta
    // ---------------------------------------------------------
    app.get('/api/bookings/meta', requireBookingAccess, async (req, res) => {
        try {
            const [spaces, resources, ministries, linkableEvents] = await Promise.all([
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
                buildCanonicalMinistryOptions(db),
                dbAll(
                    db,
                    `SELECT e.id, e.name, e.event_date, e.time_start, e.venue
                     FROM events e
                     WHERE e.event_date >= date('now', '-14 days')
                       AND NOT EXISTS (
                           SELECT 1
                           FROM facility_bookings fb
                           WHERE fb.event_id = e.id
                             AND fb.status IN ('pending', 'approved')
                       )
                     ORDER BY e.event_date ASC, e.time_start ASC, e.id ASC`
                )
            ]);

            return res.json({
                spaces,
                resources,
                ministries,
                linkableEvents,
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
                        COALESCE(NULLIF(TRIM(fb.ministry_label), ''), m.name, '${DEFAULT_BOOKING_MINISTRY_LABEL}') AS ministry_name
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

            const createLinkedEventRaw = parseBooleanFlag(body.create_linked_event, true);
            if (createLinkedEventRaw === null) {
                return res.status(400).json({ error: 'create_linked_event must be a boolean.' });
            }

            let requestedEventId = null;
            if (body.event_id !== undefined && body.event_id !== null && body.event_id !== '') {
                requestedEventId = parsePositiveInt(body.event_id);
                if (!requestedEventId) return res.status(400).json({ error: 'Invalid event_id.' });
            }
            const createLinkedEvent = requestedEventId !== null ? false : createLinkedEventRaw;

            let picYouthId = null;
            if (body.pic_youth_id !== undefined && body.pic_youth_id !== null && body.pic_youth_id !== '') {
                picYouthId = parsePositiveInt(body.pic_youth_id);
                if (!picYouthId) return res.status(400).json({ error: 'Invalid pic_youth_id.' });
            }
            let picName = typeof body.pic_name === 'string' && body.pic_name.trim()
                ? body.pic_name.trim().slice(0, 150)
                : null;

            if (picYouthId === null && !picName) {
                return res.status(400).json({ error: 'Person-in-Charge (PIC) is required.' });
            }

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
            if (requestedEventId !== null && recurrenceCount > 1) {
                return res.status(400).json({ error: 'Cannot link a single Portal Event to multiple recurring booking occurrences.' });
            }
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

                const resolvedMinistry = await resolveBookingMinistry(db, {
                    rawLabel: body.ministry_label,
                    rawMinistryId: body.ministry_id
                });
                const ministryId = resolvedMinistry.ministryId;
                const ministryLabel = resolvedMinistry.ministryLabel;

                if (requestedEventId !== null) {
                    await validateLinkableEventId(db, requestedEventId, null);
                }

                if (picYouthId !== null) {
                    const picRow = await dbGet(db, 'SELECT id, name FROM youth WHERE id = ?', [picYouthId]);
                    if (!picRow) throw new BookingApiError(404, 'Selected Person-in-Charge was not found.');
                    if (!picName) picName = picRow.name;
                }
                if (!picName) {
                    throw new BookingApiError(400, 'Person-in-Charge (PIC) is required.');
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
                            space_id, event_id, ministry_id, ministry_label, series_id, title, purpose,
                            start_at, end_at, setup_minutes, teardown_minutes, expected_attendees,
                            pic_youth_id, pic_name, requested_by_user_id, status, visibility,
                            create_linked_event, house_rules_accepted,
                            reviewed_by_user_id, reviewed_at, review_notes, created_at, updated_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`,
                        [
                            spaceId,
                            requestedEventId,
                            ministryId,
                            ministryLabel,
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

                    if (effectiveStatus === 'approved') {
                        if (requestedEventId !== null) {
                            await ensureEventVenueForCenter(db, requestedEventId, space);
                        } else if (createLinkedEvent) {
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

                let linkedEventId = existing.event_id;
                if (body.event_id !== undefined) {
                    if (body.event_id === null || body.event_id === '') {
                        linkedEventId = null;
                    } else {
                        const parsedEventId = parsePositiveInt(body.event_id);
                        if (!parsedEventId) throw new BookingApiError(400, 'Invalid event_id.');
                        await validateLinkableEventId(db, parsedEventId, bookingId);
                        linkedEventId = parsedEventId;
                    }
                }

                const createLinkedEventRaw = body.create_linked_event !== undefined
                    ? parseBooleanFlag(body.create_linked_event, Boolean(existing.create_linked_event))
                    : Boolean(existing.create_linked_event);
                if (createLinkedEventRaw === null) {
                    throw new BookingApiError(400, 'create_linked_event must be a boolean.');
                }
                const createLinkedEvent = linkedEventId !== null ? false : createLinkedEventRaw;

                const resolvedMinistry = await resolveBookingMinistry(db, {
                    rawLabel: body.ministry_label,
                    rawMinistryId: body.ministry_id,
                    fallbackLabel: existing.ministry_label || DEFAULT_BOOKING_MINISTRY_LABEL,
                    fallbackMinistryId: existing.ministry_id
                });
                const ministryId = resolvedMinistry.ministryId;
                const ministryLabel = resolvedMinistry.ministryLabel;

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
                if (picYouthId === null && !picName) {
                    throw new BookingApiError(400, 'Person-in-Charge (PIC) is required.');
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
                     SET space_id = ?, event_id = ?, ministry_id = ?, ministry_label = ?, title = ?, purpose = ?,
                         start_at = ?, end_at = ?, setup_minutes = ?, teardown_minutes = ?,
                         expected_attendees = ?, pic_youth_id = ?, pic_name = ?,
                         visibility = ?, create_linked_event = ?, updated_at = ?
                     WHERE id = ?`,
                    [
                        spaceId,
                        linkedEventId,
                        ministryId,
                        ministryLabel,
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

                    const space = await dbGet(
                        db,
                        'SELECT id, name, location_label FROM facility_spaces WHERE id = ?',
                        [existing.space_id]
                    );
                    if (linkedEventId !== null) {
                        await ensureEventVenueForCenter(db, linkedEventId, space);
                    } else if (Number(existing.create_linked_event) === 1) {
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

    // =========================================================
    // WAVE 2B: UNIFIED CALENDAR FEED, MILESTONES & ICAL (.ics)
    // =========================================================

    // ---------------------------------------------------------
    // GET /api/calendar/feed
    // ---------------------------------------------------------
    app.get('/api/calendar/feed', requireAuth, async (req, res) => {
        try {
            const defaultRange = getCurrentManilaMonthRange();
            const startDate = req.query.start ? normalizeDateOnly(String(req.query.start)) : defaultRange.start;
            const endDate = req.query.end ? normalizeDateOnly(String(req.query.end)) : defaultRange.end;
            if (!startDate || !endDate || startDate > endDate) {
                return res.status(400).json({ error: 'Valid start and end dates (YYYY-MM-DD) are required, with start <= end.' });
            }

            let layers;
            if (req.query.layers !== undefined && String(req.query.layers).trim() !== '') {
                const requested = String(req.query.layers)
                    .split(',')
                    .map(s => s.trim().toLowerCase())
                    .filter(Boolean);
                const invalid = requested.find(l => !VALID_CALENDAR_LAYERS.has(l));
                if (invalid) {
                    return res.status(400).json({ error: `Unknown calendar layer: ${invalid}` });
                }
                layers = new Set(requested);
            } else {
                layers = new Set(VALID_CALENDAR_LAYERS);
            }

            let spaceId = null;
            if (req.query.space_id !== undefined && req.query.space_id !== '') {
                spaceId = parsePositiveInt(req.query.space_id);
                if (!spaceId) return res.status(400).json({ error: 'Invalid space_id filter.' });
            }
            let siteFilter = null;
            if (req.query.site_id !== undefined && String(req.query.site_id).trim() !== '' && String(req.query.site_id).trim().toLowerCase() !== 'all') {
                const rawSite = String(req.query.site_id).trim().toLowerCase();
                if (rawSite === 'other') {
                    siteFilter = 'other';
                } else {
                    const parsedSite = parsePositiveInt(rawSite);
                    if (!parsedSite) return res.status(400).json({ error: 'Invalid site_id filter.' });
                    siteFilter = parsedSite;
                }
            }
            const mineOnly = String(req.query.mine || '') === '1' || String(req.query.mine || '').toLowerCase() === 'true';

            const capabilities = {
                canAccessBookings: canAccessBookings(req.auth),
                canRequestBookings: canRequestBookings(req.auth),
                canApproveBookings: canApproveBookings(req.auth),
                canManageMilestones: canManageMilestones(req.auth),
                canViewInsights: canViewInsights(req.auth)
            };

            const [spaces, sites, pendingRow, preregIdRows, items] = await Promise.all([
                dbAll(
                    db,
                    `SELECT id, slug, name, location_label, parent_space_id, capacity, is_active
                     FROM facility_spaces
                     WHERE is_active = 1
                     ORDER BY id ASC`
                ),
                dbAll(
                    db,
                    `SELECT id, name, category, area, is_default_hub
                     FROM sites
                     WHERE is_active = 1
                     ORDER BY is_default_hub DESC, sort_order ASC, name ASC`
                ).catch(() => []),
                capabilities.canApproveBookings
                    ? dbGet(db, "SELECT COUNT(*) AS cnt FROM facility_bookings WHERE status = 'pending'")
                    : Promise.resolve({ cnt: 0 }),
                req.auth.youthId != null
                    ? dbAll(db, 'SELECT event_id FROM pre_registrations WHERE youth_id = ?', [req.auth.youthId])
                    : Promise.resolve([]),
                loadUnifiedCalendarItems({
                    startDate,
                    endDate,
                    layers,
                    spaceId,
                    siteFilter,
                    mineOnly,
                    userId: req.auth.userId,
                    youthId: req.auth.youthId,
                    canAccessBookingsFlag: capabilities.canAccessBookings,
                    canApproveBookingsFlag: capabilities.canApproveBookings
                })
            ]);

            return res.json({
                range: { start: startDate, end: endDate },
                capabilities,
                pendingApprovalCount: pendingRow ? Number(pendingRow.cnt) || 0 : 0,
                myPreregisteredEventIds: preregIdRows.map(r => Number(r.event_id)).filter(Boolean),
                spaces,
                sites,
                items
            });
        } catch (error) {
            console.error('[CALENDAR] Failed to build unified feed:', error.message);
            return res.status(500).json({ error: 'Unable to load calendar feed.' });
        }
    });

    // ---------------------------------------------------------
    // POST /api/calendar/events/:eventId/self-preregister
    // ---------------------------------------------------------
    app.post('/api/calendar/events/:eventId/self-preregister', requireAuth, async (req, res) => {
        try {
            const eventId = parsePositiveInt(req.params.eventId);
            if (!eventId) {
                return res.status(400).json({ error: 'Invalid event ID.' });
            }
            const youthId = req.auth && req.auth.youthId ? Number(req.auth.youthId) : null;
            if (!youthId) {
                return res.status(400).json({ error: 'A linked member profile is required to pre-register.' });
            }

            const eventRow = await dbGet(
                db,
                'SELECT id, name, event_date, time_start, venue FROM events WHERE id = ?',
                [eventId]
            );
            if (!eventRow) {
                return res.status(404).json({ error: 'Event not found.' });
            }

            const existing = await dbGet(
                db,
                'SELECT id FROM pre_registrations WHERE youth_id = ? AND event_id = ?',
                [youthId, eventId]
            );

            let alreadyRegistered = Boolean(existing);
            if (!alreadyRegistered) {
                const now = getManilaTime();
                await dbRun(
                    db,
                    'INSERT OR IGNORE INTO pre_registrations (youth_id, event_id, created_at) VALUES (?, ?, ?)',
                    [youthId, eventId, now]
                );
                const actor = getCanonicalAuditActor(req) || 'System';
                logActivity(
                    actor,
                    'EVENT_SELF_PREREGISTERED',
                    `Self pre-registered Youth ID ${youthId} for Event #${eventId} "${eventRow.name}"`
                );
            }

            return res.json({
                success: true,
                alreadyRegistered,
                event: {
                    id: eventRow.id,
                    name: eventRow.name,
                    event_date: eventRow.event_date,
                    time_start: eventRow.time_start || null,
                    venue: eventRow.venue || null
                },
                sharePath: `/?event=${eventRow.id}`
            });
        } catch (error) {
            console.error('[CALENDAR] Self pre-registration failed:', error.message);
            return res.status(500).json({ error: 'Unable to complete pre-registration.' });
        }
    });

    // ---------------------------------------------------------
    // GET /api/calendar/milestones
    // ---------------------------------------------------------
    app.get('/api/calendar/milestones', requireAuth, async (req, res) => {
        try {
            const conditions = [];
            const params = [];

            if (req.query.start) {
                const startDate = normalizeDateOnly(String(req.query.start));
                if (!startDate) return res.status(400).json({ error: 'Invalid start date.' });
                conditions.push('COALESCE(end_date, start_date) >= ?');
                params.push(startDate);
            }
            if (req.query.end) {
                const endDate = normalizeDateOnly(String(req.query.end));
                if (!endDate) return res.status(400).json({ error: 'Invalid end date.' });
                conditions.push('start_date <= ?');
                params.push(endDate);
            }
            if (req.query.category) {
                const category = String(req.query.category).trim().toLowerCase();
                if (!VALID_MILESTONE_CATEGORIES.has(category)) {
                    return res.status(400).json({ error: 'Invalid milestone category.' });
                }
                conditions.push('category = ?');
                params.push(category);
            }

            const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
            const milestones = await dbAll(
                db,
                `SELECT id, title, category, start_date, end_date, notes, created_by_user_id, created_at
                 FROM calendar_milestones
                 ${whereClause}
                 ORDER BY start_date ASC, id ASC`,
                params
            );
            return res.json({ milestones });
        } catch (error) {
            console.error('[CALENDAR] Failed to load milestones:', error.message);
            return res.status(500).json({ error: 'Unable to load calendar milestones.' });
        }
    });

    // ---------------------------------------------------------
    // POST /api/calendar/milestones
    // ---------------------------------------------------------
    app.post('/api/calendar/milestones', requireMilestoneManage, async (req, res) => {
        try {
            const body = req.body || {};
            const title = typeof body.title === 'string' ? body.title.trim() : '';
            const category = typeof body.category === 'string' ? body.category.trim().toLowerCase() : '';
            const startDate = normalizeDateOnly(body.start_date);
            const endDate = body.end_date === undefined || body.end_date === null || body.end_date === ''
                ? startDate
                : normalizeDateOnly(body.end_date);
            const notes = typeof body.notes === 'string' && body.notes.trim()
                ? body.notes.trim().slice(0, 1000)
                : null;

            if (!title || title.length > 200) {
                return res.status(400).json({ error: 'Milestone title is required (max 200 characters).' });
            }
            if (!VALID_MILESTONE_CATEGORIES.has(category)) {
                return res.status(400).json({ error: 'category must be one of liturgical, community, prayer, or alpha.' });
            }
            if (!startDate || !endDate || endDate < startDate) {
                return res.status(400).json({ error: 'Valid start_date and optional end_date (YYYY-MM-DD, end_date >= start_date) are required.' });
            }

            const createdByUserId = req.auth.userId || null;
            const now = getManilaTime();
            const inserted = await dbRun(
                db,
                `INSERT INTO calendar_milestones (title, category, start_date, end_date, notes, created_by_user_id, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [title, category, startDate, endDate, notes, createdByUserId, now]
            );
            const milestone = await dbGet(
                db,
                `SELECT id, title, category, start_date, end_date, notes, created_by_user_id, created_at
                 FROM calendar_milestones
                 WHERE id = ?`,
                [inserted.lastID]
            );

            const actor = getCanonicalAuditActor(req) || 'System';
            logActivity(
                actor,
                'CALENDAR_MILESTONE_CREATED',
                `Created ${category} milestone #${milestone.id} "${title}" (${startDate}${endDate !== startDate ? ` to ${endDate}` : ''})`
            );

            return res.status(201).json({ success: true, milestone });
        } catch (error) {
            console.error('[CALENDAR] Failed to create milestone:', error.message);
            return res.status(500).json({ error: 'Unable to create calendar milestone.' });
        }
    });

    // ---------------------------------------------------------
    // DELETE /api/calendar/milestones/:id
    // ---------------------------------------------------------
    app.delete('/api/calendar/milestones/:id', requireMilestoneManage, async (req, res) => {
        try {
            const milestoneId = parsePositiveInt(req.params.id);
            if (!milestoneId) return res.status(400).json({ error: 'Invalid milestone ID.' });

            const existing = await dbGet(
                db,
                'SELECT id, title FROM calendar_milestones WHERE id = ?',
                [milestoneId]
            );
            if (!existing) return res.status(404).json({ error: 'Calendar milestone not found.' });

            await dbRun(db, 'DELETE FROM calendar_milestones WHERE id = ?', [milestoneId]);

            const actor = getCanonicalAuditActor(req) || 'System';
            logActivity(actor, 'CALENDAR_MILESTONE_DELETED', `Deleted milestone #${milestoneId} "${existing.title}"`);

            return res.json({ success: true, deleted: milestoneId });
        } catch (error) {
            console.error('[CALENDAR] Failed to delete milestone:', error.message);
            return res.status(500).json({ error: 'Unable to delete calendar milestone.' });
        }
    });

    // ---------------------------------------------------------
    // GET /api/calendar/subscription
    // ---------------------------------------------------------
    app.get('/api/calendar/subscription', requireAuth, async (req, res) => {
        try {
            const userId = req.auth.userId;
            if (!userId) {
                return res.status(403).json({ error: 'Canonical user account is required for calendar subscriptions.' });
            }

            let row = await dbGet(
                db,
                'SELECT id, user_id, token, created_at, rotated_at FROM calendar_subscriptions WHERE user_id = ?',
                [userId]
            );
            if (!row) {
                const token = crypto.randomBytes(32).toString('hex');
                const now = getManilaTime();
                await dbRun(
                    db,
                    `INSERT OR IGNORE INTO calendar_subscriptions (user_id, token, created_at, rotated_at)
                     VALUES (?, ?, ?, NULL)`,
                    [userId, token, now]
                );
                row = await dbGet(
                    db,
                    'SELECT id, user_id, token, created_at, rotated_at FROM calendar_subscriptions WHERE user_id = ?',
                    [userId]
                );
            }

            return res.json({
                token: row.token,
                feedPath: `/api/calendar/ics/${row.token}.ics`,
                createdAt: row.created_at,
                rotatedAt: row.rotated_at || null
            });
        } catch (error) {
            console.error('[CALENDAR] Failed to provision subscription token:', error.message);
            return res.status(500).json({ error: 'Unable to load calendar subscription.' });
        }
    });

    // ---------------------------------------------------------
    // POST /api/calendar/subscription/rotate
    // ---------------------------------------------------------
    app.post('/api/calendar/subscription/rotate', requireAuth, async (req, res) => {
        try {
            const userId = req.auth.userId;
            if (!userId) {
                return res.status(403).json({ error: 'Canonical user account is required for calendar subscriptions.' });
            }

            const newToken = crypto.randomBytes(32).toString('hex');
            const now = getManilaTime();

            const existing = await dbGet(
                db,
                'SELECT id FROM calendar_subscriptions WHERE user_id = ?',
                [userId]
            );
            if (existing) {
                await dbRun(
                    db,
                    'UPDATE calendar_subscriptions SET token = ?, rotated_at = ? WHERE user_id = ?',
                    [newToken, now, userId]
                );
            } else {
                await dbRun(
                    db,
                    `INSERT INTO calendar_subscriptions (user_id, token, created_at, rotated_at)
                     VALUES (?, ?, ?, ?)`,
                    [userId, newToken, now, now]
                );
            }

            const row = await dbGet(
                db,
                'SELECT id, user_id, token, created_at, rotated_at FROM calendar_subscriptions WHERE user_id = ?',
                [userId]
            );

            const actor = getCanonicalAuditActor(req) || 'System';
            logActivity(actor, 'CALENDAR_SUBSCRIPTION_ROTATED', `Rotated iCal subscription token for User ID ${userId}`);

            return res.json({
                token: row.token,
                feedPath: `/api/calendar/ics/${row.token}.ics`,
                createdAt: row.created_at,
                rotatedAt: row.rotated_at || null
            });
        } catch (error) {
            console.error('[CALENDAR] Failed to rotate subscription token:', error.message);
            return res.status(500).json({ error: 'Unable to rotate calendar subscription token.' });
        }
    });

    // ---------------------------------------------------------
    // GET /api/calendar/ics/:token.ics
    // ---------------------------------------------------------
    app.get('/api/calendar/ics/:token.ics', async (req, res) => {
        try {
            const rawToken = typeof req.params.token === 'string' ? req.params.token.trim() : '';
            if (!/^[a-f0-9]{64}$/i.test(rawToken)) {
                return res.status(404).type('text/plain; charset=utf-8').send('Calendar subscription not found.');
            }

            const sub = await dbGet(
                db,
                'SELECT id, user_id, token FROM calendar_subscriptions WHERE token = ?',
                [rawToken]
            );
            if (!sub) {
                return res.status(404).type('text/plain; charset=utf-8').send('Calendar subscription not found.');
            }

            const user = await dbGet(
                db,
                'SELECT id, username, permissions, youth_id FROM users WHERE id = ?',
                [sub.user_id]
            );
            if (!user) {
                return res.status(404).type('text/plain; charset=utf-8').send('Calendar subscription not found.');
            }

            // Re-evaluate permissions live from DB so revoked permissions immediately stop exposing bookings.
            const livePermissions = parsePermissionList(user.permissions);
            const liveAuth = {
                userId: user.id,
                youthId: user.youth_id != null ? user.youth_id : null,
                username: user.username,
                permissions: livePermissions
            };
            const liveCanAccessBookings = canAccessBookings(liveAuth);
            const liveCanApproveBookings = canApproveBookings(liveAuth);

            const scope = typeof req.query.scope === 'string' && req.query.scope.trim()
                ? req.query.scope.trim().toLowerCase()
                : 'all';
            if (!VALID_ICS_SCOPES.has(scope)) {
                return res.status(400).type('text/plain; charset=utf-8').send('Invalid scope parameter.');
            }

            const todayManila = String(getManilaTime() || '').slice(0, 10);
            const startDate = shiftDateDays(todayManila, -30);
            const endDate = shiftDateDays(todayManila, 365);

            let layers;
            let mineOnly = false;
            if (scope === 'events') {
                layers = new Set(['events', 'milestones']);
            } else if (scope === 'bookings') {
                layers = new Set(['bookings', 'blackouts']);
            } else if (scope === 'mine') {
                layers = new Set(['my_schedule', 'bookings']);
                mineOnly = true;
            } else {
                layers = new Set(['events', 'bookings', 'blackouts', 'milestones', 'my_schedule']);
            }

            const items = await loadUnifiedCalendarItems({
                startDate,
                endDate,
                layers,
                spaceId: null,
                mineOnly,
                userId: user.id,
                youthId: user.youth_id != null ? user.youth_id : null,
                canAccessBookingsFlag: liveCanAccessBookings,
                canApproveBookingsFlag: liveCanApproveBookings
            });

            // Deduplicate approved booking + linked event pairs so subscribers don't receive double entries.
            const coveredEventIds = new Set();
            for (const item of items) {
                if (item.sourceType === 'booking' && item.status === 'approved' && item.linkedEventId != null) {
                    coveredEventIds.add(item.linkedEventId);
                }
            }

            const icsEvents = [];
            for (const item of items) {
                if (item.sourceType === 'event' && item.linkedEventId != null && coveredEventIds.has(item.linkedEventId)) {
                    continue;
                }
                if (item.sourceType === 'booking' && item.status === 'rejected') {
                    continue;
                }

                let summary = item.title;
                let descriptionParts = [];
                let icsStatus = 'CONFIRMED';

                if (item.sourceType === 'booking') {
                    if (item.status === 'pending') {
                        summary = `[Pending] ${item.title}`;
                        icsStatus = 'TENTATIVE';
                    }
                    if (item.ministryName) descriptionParts.push(`Ministry: ${item.ministryName}`);
                    if (item.picName) descriptionParts.push(`PIC: ${item.picName}`);
                    if (item.resources && item.resources.length > 0) {
                        descriptionParts.push(`Equipment: ${item.resources.map(r => r.name).join(', ')}`);
                    }
                    if (item.meta && item.meta.purpose) descriptionParts.push(item.meta.purpose);
                } else if (item.sourceType === 'blackout') {
                    summary = `[Center Blackout] ${item.title}`;
                    if (item.meta && item.meta.reason) descriptionParts.push(item.meta.reason);
                } else if (item.sourceType === 'milestone') {
                    const catLabel = item.meta && item.meta.category
                        ? item.meta.category.charAt(0).toUpperCase() + item.meta.category.slice(1)
                        : 'Milestone';
                    summary = `[${catLabel}] ${item.title}`;
                    if (item.meta && item.meta.notes) descriptionParts.push(item.meta.notes);
                } else if (item.sourceType === 'serving') {
                    const roleLabel = item.meta && item.meta.roleName ? item.meta.roleName : 'Serving';
                    const subLabel = item.meta && item.meta.subRole ? ` - ${item.meta.subRole}` : '';
                    summary = `[Serving: ${roleLabel}${subLabel}] ${item.meta && item.meta.eventName ? item.meta.eventName : item.title}`;
                    if (item.status && String(item.status).toLowerCase() === 'pending') icsStatus = 'TENTATIVE';
                } else if (item.sourceType === 'personal_blockout') {
                    summary = item.title;
                    if (item.meta && item.meta.reason) descriptionParts.push(`Reason: ${item.meta.reason}`);
                }

                icsEvents.push({
                    uid: `${item.id}@fog-portal.local`,
                    startAt: item.startAt,
                    endAt: item.endAt,
                    allDay: item.allDay,
                    summary,
                    location: item.location || '',
                    description: descriptionParts.join('\n'),
                    status: icsStatus,
                    category: item.sourceType
                });
            }

            const payload = buildIcsCalendar({
                calName: 'FOG Ministries Portal',
                prodId: '-//Fire of God Ministries//Community Portal//EN',
                timezone: 'Asia/Manila',
                events: icsEvents
            });

            res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
            res.setHeader('Cache-Control', 'private, no-store');
            return res.status(200).send(payload);
        } catch (error) {
            console.error('[CALENDAR] Failed to generate iCal feed:', error.message);
            return res.status(500).type('text/plain; charset=utf-8').send('Unable to generate calendar feed.');
        }
    });
}

module.exports = Object.freeze({
    mountBookingsCalendarRoutes,
    normalizeBookingDateTime,
    findConflictsForOccurrence,
    resolveRelatedSpaceIds
});
