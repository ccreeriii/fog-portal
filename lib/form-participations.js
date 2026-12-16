'use strict';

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

/**
 * Loads strictly metadata-only form participation badges for a youth member.
 * NEVER selects, parses, or returns answers_json, respondent_name, branch_key, or PII.
 *
 * Returns deduplicated rows per form:
 * [{ form_id, slug, title, submitted_at, submission_count }]
 * ordered by latest submitted_at DESC.
 */
async function loadMemberFormParticipations(db, rawYouthId) {
    const youthId = parsePositiveInt(rawYouthId);
    if (!youthId || !db) return [];

    const existingTables = await dbAll(
        db,
        `SELECT name
         FROM sqlite_master
         WHERE type = 'table'
           AND name IN ('fog_forms', 'fog_form_responses')`
    );
    if (existingTables.length < 2) {
        return [];
    }

    const colRows = await dbAll(db, `PRAGMA table_info(fog_form_responses)`);
    const hasUserIdColumn = colRows.some(
        col => col && typeof col.name === 'string' && col.name.toLowerCase() === 'user_id'
    );

    let linkedUserIds = [];
    if (hasUserIdColumn) {
        const usersTable = await dbGet(
            db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'`
        );
        if (usersTable) {
            const userRows = await dbAll(
                db,
                `SELECT id FROM users WHERE youth_id = ?`,
                [youthId]
            );
            linkedUserIds = userRows
                .map(row => parsePositiveInt(row && row.id))
                .filter(Boolean);
        }
    }

    let rows;
    if (hasUserIdColumn && linkedUserIds.length > 0) {
        const placeholders = linkedUserIds.map(() => '?').join(', ');
        rows = await dbAll(
            db,
            `SELECT
                f.id AS form_id,
                f.slug AS slug,
                f.title AS title,
                MAX(r.submitted_at) AS submitted_at,
                COUNT(*) AS submission_count
             FROM fog_form_responses r
             INNER JOIN fog_forms f ON f.id = r.form_id
             WHERE r.youth_id = ? OR r.user_id IN (${placeholders})
             GROUP BY f.id, f.slug, f.title
             ORDER BY submitted_at DESC, f.id DESC`,
            [youthId, ...linkedUserIds]
        );
    } else {
        rows = await dbAll(
            db,
            `SELECT
                f.id AS form_id,
                f.slug AS slug,
                f.title AS title,
                MAX(r.submitted_at) AS submitted_at,
                COUNT(*) AS submission_count
             FROM fog_form_responses r
             INNER JOIN fog_forms f ON f.id = r.form_id
             WHERE r.youth_id = ?
             GROUP BY f.id, f.slug, f.title
             ORDER BY submitted_at DESC, f.id DESC`,
            [youthId]
        );
    }

    return rows.map(row => ({
        form_id: Number(row.form_id),
        slug: String(row.slug || ''),
        title: String(row.title || 'Untitled Form'),
        submitted_at: row.submitted_at || null,
        submission_count: Number(row.submission_count || 1)
    }));
}

/**
 * Checks whether an EmberCare-scoped caller (Ministry Head or Facilitator)
 * has pastoral care scope over targetYouthId, mirroring routes/embercare.js.
 */
async function hasEmberCareScopeForYouth(db, auth, rawTargetYouthId, { authorizationHasPermission }) {
    const targetYouthId = parsePositiveInt(rawTargetYouthId);
    if (!db || !auth || !targetYouthId) return false;

    const callerUserId = parsePositiveInt(auth.userId);
    const callerYouthId = parsePositiveInt(auth.youthId);
    const hasMinistryPerm = Boolean(authorizationHasPermission(auth, 'access_ministry_care'));
    const hasFacilitatorPerm = Boolean(authorizationHasPermission(auth, 'access_facilitator_care'));

    const existingTables = new Set(
        (await dbAll(
            db,
            `SELECT name
             FROM sqlite_master
             WHERE type = 'table'
               AND name IN (
                   'small_groups',
                   'small_group_members',
                   'embercare_campfire_sessions',
                   'embercare_campfire_members',
                   'embercare_ministry_scopes',
                   'embercare_profiles',
                   'ministry_members'
               )`
        )).map(r => r.name)
    );

    // 1. Ministry Head scope (access_ministry_care): explicit overrides UNION own active ministries
    if (hasMinistryPerm && existingTables.has('ministry_members')) {
        const allowedMinistryIds = new Set();
        if (callerUserId && existingTables.has('embercare_ministry_scopes')) {
            const overrideRows = await dbAll(
                db,
                `SELECT ministry_id FROM embercare_ministry_scopes WHERE user_id = ?`,
                [callerUserId]
            );
            for (const row of overrideRows) {
                const mid = parsePositiveInt(row.ministry_id);
                if (mid) allowedMinistryIds.add(mid);
            }
        }
        if (callerYouthId) {
            const ownRows = await dbAll(
                db,
                `SELECT ministry_id
                 FROM ministry_members
                 WHERE youth_id = ?
                   AND LOWER(COALESCE(role, '')) != 'applicant'`,
                [callerYouthId]
            );
            for (const row of ownRows) {
                const mid = parsePositiveInt(row.ministry_id);
                if (mid) allowedMinistryIds.add(mid);
            }
        }
        if (allowedMinistryIds.size > 0) {
            const ids = Array.from(allowedMinistryIds);
            const placeholders = ids.map(() => '?').join(', ');
            const match = await dbGet(
                db,
                `SELECT 1 AS ok
                 FROM ministry_members
                 WHERE youth_id = ?
                   AND ministry_id IN (${placeholders})
                   AND LOWER(COALESCE(role, '')) != 'applicant'
                 LIMIT 1`,
                [targetYouthId, ...ids]
            );
            if (match) return true;
        }
    }

    // 2. Facilitator / Dynamic Fire Circle & Campfire / Assigned Shepherd scope
    if (callerYouthId) {
        let isFacilitator = hasFacilitatorPerm;

        if (existingTables.has('small_groups') && existingTables.has('small_group_members')) {
            const ownedGroups = await dbAll(
                db,
                `SELECT DISTINCT sg.id
                 FROM small_groups sg
                 LEFT JOIN small_group_members sgm
                   ON sgm.group_id = sg.id
                  AND sgm.youth_id = ?
                  AND COALESCE(sgm.status, 'Approved') = 'Approved'
                  AND COALESCE(sgm.role, 'Member') = 'Admin'
                 WHERE sg.leader_id = ?
                    OR sg.co_leader_id = ?
                    OR sgm.id IS NOT NULL`,
                [callerYouthId, callerYouthId, callerYouthId]
            );
            const groupIds = ownedGroups.map(r => parsePositiveInt(r.id)).filter(Boolean);
            if (groupIds.length > 0) {
                isFacilitator = true;
                const placeholders = groupIds.map(() => '?').join(', ');
                const memberMatch = await dbGet(
                    db,
                    `SELECT 1 AS ok
                     FROM small_group_members
                     WHERE youth_id = ?
                       AND group_id IN (${placeholders})
                       AND COALESCE(status, 'Approved') = 'Approved'
                     LIMIT 1`,
                    [targetYouthId, ...groupIds]
                );
                if (memberMatch) return true;
            }
        }

        if (
            existingTables.has('embercare_campfire_sessions') &&
            existingTables.has('embercare_campfire_members')
        ) {
            const cfSessions = await dbAll(
                db,
                `SELECT id
                 FROM embercare_campfire_sessions
                 WHERE facilitator_youth_id = ?
                    OR co_facilitator_youth_id = ?`,
                [callerYouthId, callerYouthId]
            );
            const sessionIds = cfSessions.map(r => parsePositiveInt(r.id)).filter(Boolean);
            if (sessionIds.length > 0) {
                isFacilitator = true;
                const placeholders = sessionIds.map(() => '?').join(', ');
                const cfMatch = await dbGet(
                    db,
                    `SELECT 1 AS ok
                     FROM embercare_campfire_members
                     WHERE youth_id = ?
                       AND session_id IN (${placeholders})
                     LIMIT 1`,
                    [targetYouthId, ...sessionIds]
                );
                if (cfMatch) return true;
            }
        }

        if (isFacilitator && existingTables.has('embercare_profiles')) {
            const assignedMatch = await dbGet(
                db,
                `SELECT 1 AS ok
                 FROM embercare_profiles
                 WHERE youth_id = ?
                   AND assigned_shepherd_youth_id = ?
                 LIMIT 1`,
                [targetYouthId, callerYouthId]
            );
            if (assignedMatch) return true;
        }
    }

    return false;
}

module.exports = {
    loadMemberFormParticipations,
    hasEmberCareScopeForYouth
};
