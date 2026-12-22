'use strict';

/**
 * FOG Portal v160 — Phase 3 2027 Outreach Non-PII Offline Check-In Pack API
 * routes/offline-checkin-pack.js
 *
 * Strict Privacy, Security & Integrity Contract:
 * - ZERO PII: returns ONLY minimal non-PII member fields
 *   (`id`, `full_name`, `qr_code`, `affiliation_type`, `home_site_id`).
 *   NEVER returns email, mobile, phone, birthday, age, address, parents_name,
 *   social_media, password, profile_picture, or pastoral notes.
 * - Strict RBAC: authenticated leaders authorized for Check-In
 *   (`access_checkin`, `access_attendance`, `access_events`, or Super Admin).
 *   Unauthenticated -> 401; ordinary member without Check-In permission -> 403.
 * - Strict 24-hour TTL (`expiresAt = generatedAt + 24h`) and non-cacheable
 *   security headers (`Cache-Control: no-store, private`, `X-Content-Type-Options: nosniff`).
 * - Clean non-PII audit log entry (`OFFLINE_CHECKIN_PACK_DOWNLOAD`).
 */

const OFFLINE_CHECKIN_PACK_TTL_MS = 24 * 60 * 60 * 1000;

function dbRun(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function dbGet(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) return reject(err);
            resolve(row || null);
        });
    });
}

function dbAll(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) return reject(err);
            resolve(rows || []);
        });
    });
}

function parsePositiveIntId(rawValue) {
    const str = String(rawValue == null ? '' : rawValue).trim();
    if (!/^[1-9]\d*$/.test(str)) return null;
    const num = Number(str);
    return Number.isSafeInteger(num) && num > 0 ? num : null;
}

function canAccessOfflineCheckinPack(auth, helpers = {}) {
    if (!auth) return false;
    const { isStrongAdmin, authorizationHasPermission } = helpers;

    if (typeof isStrongAdmin === 'function' && isStrongAdmin(auth)) {
        return true;
    }

    const allowedPermissions = ['access_checkin', 'access_attendance', 'access_events'];
    if (typeof authorizationHasPermission === 'function') {
        return allowedPermissions.some((perm) => Boolean(authorizationHasPermission(auth, perm)));
    }

    const perms = Array.isArray(auth.permissions) ? auth.permissions : [];
    return allowedPermissions.some((perm) => perms.includes(perm));
}

function serializeMinimalMember(row) {
    if (!row) return null;
    const id = parsePositiveIntId(row.id);
    if (!id) return null;
    const homeSiteId = row.home_site_id == null || row.home_site_id === ''
        ? null
        : parsePositiveIntId(row.home_site_id);

    // Explicit 5-key allowlist — ZERO PII ever leaves this boundary.
    return {
        id,
        full_name: String(row.name == null ? '' : row.name).trim(),
        qr_code: row.qr_code == null ? '' : String(row.qr_code).trim(),
        affiliation_type: row.affiliation_type == null || String(row.affiliation_type).trim() === ''
            ? null
            : String(row.affiliation_type).trim(),
        home_site_id: homeSiteId
    };
}

function serializeMinimalEvent(row) {
    if (!row) return null;
    const siteId = row.site_id == null || row.site_id === ''
        ? null
        : parsePositiveIntId(row.site_id);
    return {
        id: Number(row.id),
        name: String(row.name || '').trim(),
        event_date: String(row.event_date || '').trim(),
        time_start: String(row.time_start || '').trim(),
        venue: String(row.venue || '').trim(),
        site_id: siteId,
        site_other: row.site_other == null ? '' : String(row.site_other).trim()
    };
}

function serializeMinimalSite(row) {
    if (!row) return null;
    const id = parsePositiveIntId(row.id);
    if (!id) return null;
    return {
        id,
        name: String(row.name || '').trim(),
        area: String(row.area || '').trim()
    };
}

function mountOfflineCheckinPackRoutes(app, deps) {
    const {
        db,
        authorizeRequest,
        authorizationHasPermission,
        isStrongAdmin,
        getCanonicalAuditActor,
        getManilaTime
    } = deps;

    const authHelpers = { isStrongAdmin, authorizationHasPermission };

    const requireCheckinPackAccess = (req, res, next) =>
        authorizeRequest(req, res, next, (auth) => canAccessOfflineCheckinPack(auth, authHelpers));

    const resolveActor = (req) => {
        if (typeof getCanonicalAuditActor === 'function') {
            return getCanonicalAuditActor(req) || (req.auth && req.auth.username) || 'leader';
        }
        return (req.auth && req.auth.username) || 'leader';
    };

    const resolveNow = () => (typeof getManilaTime === 'function' ? getManilaTime() : new Date().toISOString());

    app.get('/api/events/:id/offline-checkin-pack', requireCheckinPackAccess, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store, private');
        res.setHeader('X-Content-Type-Options', 'nosniff');

        const eventId = parsePositiveIntId(req.params && req.params.id);
        if (!eventId) {
            return res.status(400).json({
                ok: false,
                error: 'Invalid event ID.'
            });
        }

        try {
            const eventRow = await dbGet(
                db,
                `SELECT id, name, event_date, time_start, venue, site_id, site_other
                 FROM events
                 WHERE id = ?
                 LIMIT 1`,
                [eventId]
            );

            if (!eventRow) {
                return res.status(404).json({
                    ok: false,
                    error: 'Event not found.'
                });
            }

            const [memberRows, preRegRows, attendanceRows, siteRows] = await Promise.all([
                dbAll(
                    db,
                    `SELECT id, name, qr_code, affiliation_type, home_site_id
                     FROM youth
                     ORDER BY name COLLATE NOCASE ASC, id ASC`
                ),
                dbAll(
                    db,
                    `SELECT DISTINCT youth_id
                     FROM pre_registrations
                     WHERE event_id = ?
                     ORDER BY youth_id ASC`,
                    [eventId]
                ),
                dbAll(
                    db,
                    `SELECT DISTINCT youth_id
                     FROM attendance
                     WHERE event_id = ?
                     ORDER BY youth_id ASC`,
                    [eventId]
                ),
                dbAll(
                    db,
                    `SELECT id, name, area
                     FROM sites
                     WHERE is_active = 1
                     ORDER BY is_default_hub DESC, sort_order ASC, name COLLATE NOCASE ASC`
                ).catch(() => [])
            ]);

            const members = memberRows
                .map(serializeMinimalMember)
                .filter(Boolean);

            const preRegisteredIds = preRegRows
                .map((r) => parsePositiveIntId(r && r.youth_id))
                .filter(Boolean);

            const checkedInIds = attendanceRows
                .map((r) => parsePositiveIntId(r && r.youth_id))
                .filter(Boolean);

            const sites = siteRows
                .map(serializeMinimalSite)
                .filter(Boolean);

            const nowMs = Date.now();
            const generatedAt = new Date(nowMs).toISOString();
            const expiresAt = new Date(nowMs + OFFLINE_CHECKIN_PACK_TTL_MS).toISOString();

            const actor = resolveActor(req);
            const auditDetails = `Downloaded non-PII offline check-in pack for event_id=${eventId} (${members.length} members)`;

            // Await audit log insert directly so the non-PII audit trail is durably committed before response.
            await dbRun(
                db,
                `INSERT INTO activity_logs (username, action, details, created_at)
                 VALUES (?, ?, ?, ?)`,
                [actor || 'System', 'OFFLINE_CHECKIN_PACK_DOWNLOAD', auditDetails, resolveNow()]
            );

            return res.json({
                ok: true,
                event: serializeMinimalEvent(eventRow),
                members,
                preRegisteredIds,
                checkedInIds,
                sites,
                memberCount: members.length,
                generatedAt,
                expiresAt
            });
        } catch (err) {
            console.error('[OfflineCheckinPack] Failed to build offline check-in pack:', err && err.message ? err.message : err);
            return res.status(500).json({
                ok: false,
                error: 'Unable to prepare offline check-in pack.'
            });
        }
    });
}

module.exports = {
    OFFLINE_CHECKIN_PACK_TTL_MS,
    canAccessOfflineCheckinPack,
    mountOfflineCheckinPackRoutes,
    parsePositiveIntId,
    serializeMinimalEvent,
    serializeMinimalMember,
    serializeMinimalSite
};
