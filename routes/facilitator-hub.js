'use strict';

const {
    VALID_PREP_STATUSES,
    VALID_CHECKIN_STATUSES,
    VALID_COVER_ROLES,
    getManilaTimestampString,
    getManilaTodayYmd,
    parseYmdDate,
    addDaysYmd
} = require('../lib/facilitator-hub-schema');

const {
    ALPHA_YOUTH_CHAPTERS,
    getChapterBySession
} = require('../lib/alpha-youth-campaign');

const PREP_STATUS_SET = new Set(VALID_PREP_STATUSES);
const CHECKIN_STATUS_SET = new Set(VALID_CHECKIN_STATUSES);
const COVER_ROLE_SET = new Set(VALID_COVER_ROLES);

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

function parseNonNegativeInt(value, maxVal = 500) {
    if (value === null || value === undefined || value === '') return null;
    let parsed = null;
    if (typeof value === 'number') {
        if (!Number.isSafeInteger(value)) return NaN;
        parsed = value;
    } else if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
        parsed = Number(value.trim());
    } else {
        return NaN;
    }
    if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > maxVal) {
        return NaN;
    }
    return parsed;
}

function safeParseJsonArray(raw) {
    if (typeof raw !== 'string') return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function trimString(value, maxLen) {
    if (value === null || value === undefined) return '';
    return String(value).trim().slice(0, maxLen);
}

function validateSafeHttpUrl(rawUrl) {
    if (rawUrl === null || rawUrl === undefined || String(rawUrl).trim() === '') {
        return { valid: true, url: null };
    }
    const str = String(rawUrl).trim();
    if (str.length > 500) {
        return { valid: false, error: 'Episode link must be 500 characters or fewer.' };
    }
    try {
        const parsed = new URL(str);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            return { valid: false, error: 'Episode link must start with http:// or https://.' };
        }
        return { valid: true, url: parsed.toString() };
    } catch {
        return { valid: false, error: 'Episode link must be a valid http:// or https:// URL.' };
    }
}

function normalizeDiscussionQuestions(raw) {
    if (raw === undefined || raw === null) return [];
    let list = [];
    if (Array.isArray(raw)) {
        list = raw;
    } else if (typeof raw === 'string') {
        list = raw.split(/\r?\n/);
    } else {
        return null;
    }
    const cleaned = [];
    for (const item of list) {
        if (item === null || item === undefined) continue;
        const text = String(item).trim().slice(0, 400);
        if (!text) continue;
        cleaned.push(text);
        if (cleaned.length >= 20) break;
    }
    return cleaned;
}

function normalizeFacilitatorPairings(raw) {
    if (raw === undefined || raw === null) return [];
    if (!Array.isArray(raw)) return null;
    const cleaned = [];
    for (const item of raw) {
        if (!item || typeof item !== 'object') continue;
        const groupName = trimString(item.group_name, 100);
        const leadName = trimString(item.lead_name, 100);
        const coLeadName = trimString(item.co_lead_name, 100);
        const leadYouthId = parsePositiveInt(item.lead_youth_id);
        const coLeadYouthId = parsePositiveInt(item.co_lead_youth_id);
        if (!groupName && !leadName) continue;
        const entry = {
            group_name: groupName || 'Fire Circle',
            lead_name: leadName || 'TBA'
        };
        if (leadYouthId) entry.lead_youth_id = leadYouthId;
        if (coLeadName) entry.co_lead_name = coLeadName;
        if (coLeadYouthId) entry.co_lead_youth_id = coLeadYouthId;
        cleaned.push(entry);
        if (cleaned.length >= 30) break;
    }
    return cleaned;
}

async function hasTable(db, tableName) {
    const row = await dbGet(
        db,
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`,
        [tableName]
    );
    return Boolean(row);
}

async function tableHasColumn(db, tableName, columnName) {
    const cols = await dbAll(db, `PRAGMA table_info(${tableName})`).catch(() => []);
    return cols.some(c => String(c && c.name || '').toLowerCase() === columnName.toLowerCase());
}

/**
 * Resolves Facilitator Hub access, role tier, EmberCare care scope, and groups
 * strictly using Fire Circle leadership, Campfire facilitation, assigned follow-ups,
 * and RBAC permissions. Zero access to restricted notes or personal journals.
 */
async function resolveHubAccess(db, reqUser, perms = [], isSuperAdmin = false) {
    const permList = Array.isArray(perms) ? perms : [];
    const permSet = new Set(permList.map(p => String(p || '').trim()));

    const callerUserId = parsePositiveInt(reqUser && (reqUser.userId !== undefined ? reqUser.userId : reqUser.user_id));
    const callerYouthId = parsePositiveInt(reqUser && (reqUser.youthId !== undefined ? reqUser.youthId : reqUser.youth_id));

    const isLead = Boolean(isSuperAdmin || permSet.has('access_shepherd_lead'));
    const hasFacilitatorCarePerm = permSet.has('access_facilitator_care');
    const hasTraineePerm = permSet.has('access_facilitator_trainee');

    const hasSmallGroupsTable = await hasTable(db, 'small_groups');
    const hasCoLeaderCol = hasSmallGroupsTable
        ? await tableHasColumn(db, 'small_groups', 'co_leader_id')
        : false;
    const hasGroupTypeCol = hasSmallGroupsTable
        ? await tableHasColumn(db, 'small_groups', 'group_type')
        : false;
    const hasCampfireSessionsTable = await hasTable(db, 'embercare_campfire_sessions');

    let ownedGroups = [];
    let facilitatedCampfires = [];

    if (callerYouthId && hasSmallGroupsTable) {
        const groupTypeSelect = hasGroupTypeCol ? `COALESCE(group_type, 'fire_circle') AS group_type` : `'fire_circle' AS group_type`;
        ownedGroups = await dbAll(
            db,
            hasCoLeaderCol
                ? `SELECT id, name, ${groupTypeSelect}
                   FROM small_groups
                   WHERE leader_id = ? OR co_leader_id = ?
                   ORDER BY name ASC`
                : `SELECT id, name, ${groupTypeSelect}
                   FROM small_groups
                   WHERE leader_id = ?
                   ORDER BY name ASC`,
            hasCoLeaderCol ? [callerYouthId, callerYouthId] : [callerYouthId]
        );
    }

    if (callerYouthId && hasCampfireSessionsTable) {
        facilitatedCampfires = await dbAll(
            db,
            `SELECT id, title, session_date
             FROM embercare_campfire_sessions
             WHERE facilitator_youth_id = ? OR co_facilitator_youth_id = ?
             ORDER BY session_date DESC, id DESC`,
            [callerYouthId, callerYouthId]
        );
    }

    const isGroupLeader = ownedGroups.length > 0;
    const isCampfireFacilitator = facilitatedCampfires.length > 0;

    const allowed = Boolean(
        isLead ||
        hasFacilitatorCarePerm ||
        hasTraineePerm ||
        isGroupLeader ||
        isCampfireFacilitator
    );

    const hasCareScope = Boolean(
        isLead ||
        hasFacilitatorCarePerm ||
        isGroupLeader ||
        isCampfireFacilitator
    );

    const isTraineeOnly = Boolean(allowed && !hasCareScope && hasTraineePerm);

    if (!allowed) {
        return {
            allowed: false,
            isLead: false,
            hasCareScope: false,
            isTraineeOnly: false,
            scopedYouthIds: new Set(),
            groups: []
        };
    }

    if (isLead) {
        let allGroups = [];
        if (hasSmallGroupsTable) {
            const groupTypeSelect = hasGroupTypeCol ? `COALESCE(group_type, 'fire_circle') AS group_type` : `'fire_circle' AS group_type`;
            allGroups = await dbAll(
                db,
                `SELECT id, name, ${groupTypeSelect}
                 FROM small_groups
                 ORDER BY name ASC`
            );
        }
        return {
            allowed: true,
            isLead: true,
            hasCareScope: true,
            isTraineeOnly: false,
            scopedYouthIds: null, // unrestricted flock for Shepherd Leads & Super Admin
            groups: allGroups.map(g => ({
                id: g.id,
                name: g.name,
                group_type: g.group_type || 'fire_circle'
            }))
        };
    }

    if (isTraineeOnly) {
        let memberGroups = [];
        if (callerYouthId && hasSmallGroupsTable && await hasTable(db, 'small_group_members')) {
            const groupTypeSelect = hasGroupTypeCol ? `COALESCE(sg.group_type, 'fire_circle') AS group_type` : `'fire_circle' AS group_type`;
            memberGroups = await dbAll(
                db,
                `SELECT DISTINCT sg.id, sg.name, ${groupTypeSelect}
                 FROM small_groups sg
                 JOIN small_group_members sgm ON sgm.group_id = sg.id
                 WHERE sgm.youth_id = ?
                   AND COALESCE(sgm.status, 'Approved') = 'Approved'
                 ORDER BY sg.name ASC`,
                [callerYouthId]
            );
        }
        return {
            allowed: true,
            isLead: false,
            hasCareScope: false,
            isTraineeOnly: true,
            scopedYouthIds: new Set(),
            groups: memberGroups.map(g => ({
                id: g.id,
                name: g.name,
                group_type: g.group_type || 'fire_circle'
            }))
        };
    }

    // Active Facilitator / Fire Circle Leader / Campfire Leader care scope
    const scopedYouthIds = new Set();

    if (ownedGroups.length > 0 && await hasTable(db, 'small_group_members')) {
        const groupIds = ownedGroups.map(g => g.id);
        const placeholders = groupIds.map(() => '?').join(', ');
        const groupMembers = await dbAll(
            db,
            `SELECT DISTINCT youth_id
             FROM small_group_members
             WHERE group_id IN (${placeholders})
               AND COALESCE(status, 'Approved') = 'Approved'`,
            groupIds
        );
        for (const row of groupMembers) {
            const yid = parsePositiveInt(row.youth_id);
            if (yid) scopedYouthIds.add(yid);
        }
    }

    if (facilitatedCampfires.length > 0 && await hasTable(db, 'embercare_campfire_members')) {
        const sessionIds = facilitatedCampfires.map(s => s.id);
        const placeholders = sessionIds.map(() => '?').join(', ');
        const cfMembers = await dbAll(
            db,
            `SELECT DISTINCT youth_id
             FROM embercare_campfire_members
             WHERE session_id IN (${placeholders})`,
            sessionIds
        );
        for (const row of cfMembers) {
            const yid = parsePositiveInt(row.youth_id);
            if (yid) scopedYouthIds.add(yid);
        }
    }

    if (callerYouthId && await hasTable(db, 'embercare_profiles')) {
        const assignedRows = await dbAll(
            db,
            `SELECT youth_id
             FROM embercare_profiles
             WHERE assigned_shepherd_youth_id = ?`,
            [callerYouthId]
        );
        for (const row of assignedRows) {
            const yid = parsePositiveInt(row.youth_id);
            if (yid) scopedYouthIds.add(yid);
        }
    }

    return {
        allowed: true,
        isLead: false,
        hasCareScope: true,
        isTraineeOnly: false,
        scopedYouthIds,
        groups: ownedGroups.map(g => ({
            id: g.id,
            name: g.name,
            group_type: g.group_type || 'fire_circle'
        }))
    };
}

function buildGameBridgeForWeek(weekNumber) {
    const num = Number(weekNumber);
    if (!Number.isInteger(num) || num < 1 || num > ALPHA_YOUTH_CHAPTERS.length) return null;
    const chapter = getChapterBySession(num);
    if (!chapter) return null;
    const sparks = Array.isArray(chapter.discussionSparks) ? chapter.discussionSparks : [];
    return {
        sessionNumber: chapter.sessionNumber,
        weekLabel: chapter.weekLabel,
        sessionTitle: chapter.title,
        stageSubtitle: chapter.subtitle,
        relicKey: chapter.relicKey,
        relicName: chapter.relicName,
        keyVerseRef: chapter.keyVerseRef,
        facilitatorBridge: chapter.facilitatorBridge,
        discussionSpark: sparks[0] || chapter.afterPrompt || chapter.beforePrompt || '',
        coopSupported: Boolean(chapter.coopSupported)
    };
}

function hydratePrepRow(row, checkinsForPrep = [], callerUserId = null) {
    if (!row) return null;
    const readyNames = [];
    const needHelpNames = [];
    let myReadyStatus = null;

    for (const c of checkinsForPrep) {
        if (c.status === 'ready') readyNames.push(c.facilitator_name);
        else if (c.status === 'need_help') needHelpNames.push(c.facilitator_name);
        if (callerUserId && Number(c.user_id) === Number(callerUserId)) {
            myReadyStatus = c.status;
        }
    }

    const weekNumber = Number(row.week_number || 1);

    return {
        id: row.id,
        series_name: row.series_name,
        week_number: weekNumber,
        title: row.title,
        session_date: row.session_date,
        episode_link: row.episode_link || null,
        icebreaker: row.icebreaker || '',
        discussion_questions: safeParseJsonArray(row.discussion_questions_json),
        facilitator_pairings: safeParseJsonArray(row.facilitator_pairings_json),
        host_notes: row.host_notes || '',
        status: row.status || 'published',
        created_by: row.created_by || null,
        created_at: row.created_at,
        updated_at: row.updated_at,
        gameBridge: buildGameBridgeForWeek(weekNumber),
        my_ready_status: myReadyStatus,
        ready_count: readyNames.length,
        need_help_count: needHelpNames.length,
        ready_names: readyNames,
        need_help_names: needHelpNames,
        checkins: checkinsForPrep.map(c => ({
            user_id: c.user_id,
            youth_id: c.youth_id,
            facilitator_name: c.facilitator_name,
            status: c.status,
            checked_in_at: c.checked_in_at
        }))
    };
}

function hydrateDebriefRow(row) {
    if (!row) return null;
    const flagged = safeParseJsonArray(row.flagged_youth_json);
    return {
        id: row.id,
        prep_session_id: row.prep_session_id || null,
        small_group_id: row.small_group_id || null,
        group_label: row.group_label,
        session_date: row.session_date,
        author_user_id: row.author_user_id,
        author_youth_id: row.author_youth_id || null,
        author_name: row.author_name,
        vibe_score: Number(row.vibe_score || 3),
        attendee_count: row.attendee_count === null || row.attendee_count === undefined ? null : Number(row.attendee_count),
        highlight_text: row.highlight_text,
        prayer_or_support_note: row.prayer_or_support_note || '',
        flagged_youth: flagged,
        created_at: row.created_at
    };
}

function computeDebriefSummary(debriefs) {
    const totalCount = debriefs.length;
    if (totalCount === 0) {
        return {
            total_count: 0,
            avg_vibe: null,
            flagged_youth_count: 0,
            unique_groups_count: 0
        };
    }
    let vibeSum = 0;
    let flaggedCount = 0;
    const groupSet = new Set();
    for (const d of debriefs) {
        vibeSum += Number(d.vibe_score || 0);
        if (Array.isArray(d.flagged_youth)) flaggedCount += d.flagged_youth.length;
        if (d.group_label) groupSet.add(String(d.group_label).trim().toLowerCase());
    }
    return {
        total_count: totalCount,
        avg_vibe: Math.round((vibeSum / totalCount) * 10) / 10,
        flagged_youth_count: flaggedCount,
        unique_groups_count: groupSet.size
    };
}

function registerFacilitatorHubRoutes(app, deps) {
    const {
        db,
        requireAuth,
        authorizeRequest,
        getUserPermissions,
        isSuperAdminUser,
        isStrongAdmin,
        getCanonicalDisplayActor,
        getCanonicalAuditActor,
        getManilaTime,
        logActivity,
        pushToUser,
        offlineIdempotencyMiddleware
    } = deps;

    const idempotencyGuard = typeof offlineIdempotencyMiddleware === 'function'
        ? offlineIdempotencyMiddleware
        : ((req, res, next) => next());

    const withImmediateTransaction = createTransactionRunner(db);
    const manilaNowFn = typeof getManilaTime === 'function'
        ? getManilaTime
        : () => getManilaTimestampString();
    const checkSuperAdmin = typeof isSuperAdminUser === 'function'
        ? isSuperAdminUser
        : (typeof isStrongAdmin === 'function' ? isStrongAdmin : () => false);
    const readPermissions = typeof getUserPermissions === 'function'
        ? getUserPermissions
        : (auth => (auth && Array.isArray(auth.permissions) ? auth.permissions : []));
    const authMiddleware = typeof requireAuth === 'function'
        ? requireAuth
        : ((req, res, next) => authorizeRequest(req, res, next));

    function setSafeJsonHeaders(res) {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
    }

    function getEffectiveUserId(auth) {
        const uid = parsePositiveInt(auth && auth.userId);
        if (uid) return uid;
        const yid = parsePositiveInt(auth && auth.youthId);
        return yid ? -yid : 0;
    }

    function getDisplayName(req) {
        if (typeof getCanonicalDisplayActor === 'function') {
            const label = getCanonicalDisplayActor(req);
            if (label && String(label).trim()) return String(label).trim();
        }
        const auth = req && req.auth;
        if (auth && auth.member && auth.member.name) return String(auth.member.name).trim();
        if (auth && auth.username) return String(auth.username).trim();
        return 'Facilitator';
    }

    function getAuditActor(req) {
        if (typeof getCanonicalAuditActor === 'function') {
            const actor = getCanonicalAuditActor(req);
            if (actor) return actor;
        }
        return getDisplayName(req);
    }

    function safeLogActivity(actor, action, metadataObj) {
        if (typeof logActivity !== 'function') return;
        try {
            logActivity(actor, action, JSON.stringify(metadataObj));
        } catch {
            // Best-effort metadata-only logging
        }
    }

    function safePushToUser(youthId, title, message, urlPath = '/') {
        if (typeof pushToUser !== 'function') return;
        const targetId = parsePositiveInt(youthId);
        if (!targetId) return;
        try {
            pushToUser(targetId, title, message, urlPath);
        } catch {
            // Optional push notifications should never break API requests
        }
    }

    async function requireHubMember(req, res, next) {
        setSafeJsonHeaders(res);
        try {
            const auth = req.auth;
            if (!auth) {
                return res.status(401).json({ success: false, error: 'Authentication required.' });
            }
            const perms = readPermissions(auth);
            const isSuper = Boolean(checkSuperAdmin(auth));
            const access = await resolveHubAccess(db, auth, perms, isSuper);
            if (!access.allowed) {
                return res.status(403).json({
                    success: false,
                    error: 'Facilitator Hub access is restricted to Shepherd Leads, Facilitators, Trainees, and Fire Circle / Campfire Leaders.'
                });
            }
            req.hubAccess = access;
            return next();
        } catch (err) {
            return res.status(500).json({ success: false, error: 'Unable to verify Facilitator Hub access.' });
        }
    }

    function requireHubLead(req, res, next) {
        if (!req.hubAccess || !req.hubAccess.isLead) {
            return res.status(403).json({
                success: false,
                error: 'Shepherd Lead or Super Admin access is required for this action.'
            });
        }
        return next();
    }

    async function loadCheckinsMap(prepIds) {
        const map = new Map();
        if (!Array.isArray(prepIds) || prepIds.length === 0) return map;
        const placeholders = prepIds.map(() => '?').join(', ');
        const rows = await dbAll(
            db,
            `SELECT prep_session_id, user_id, youth_id, facilitator_name, status, checked_in_at
             FROM facilitator_prep_checkins
             WHERE prep_session_id IN (${placeholders})
             ORDER BY checked_in_at ASC, id ASC`,
            prepIds
        );
        for (const r of rows) {
            if (!map.has(r.prep_session_id)) map.set(r.prep_session_id, []);
            map.get(r.prep_session_id).push(r);
        }
        return map;
    }

    async function loadCallerBlockoutsMap(youthId) {
        const map = new Map();
        const yid = parsePositiveInt(youthId);
        if (!yid) return map;
        if (!(await hasTable(db, 'blockout_dates'))) return map;
        const rows = await dbAll(
            db,
            `SELECT block_date, reason
             FROM blockout_dates
             WHERE youth_id = ?`,
            [yid]
        );
        for (const r of rows) {
            if (r && r.block_date) {
                map.set(String(r.block_date).trim(), r.reason || null);
            }
        }
        return map;
    }

    function decorateCoverRow(row, callerUserId, access, blockoutMap) {
        const hasConflict = Boolean(blockoutMap && blockoutMap.has(row.session_date));
        const blockoutReason = hasConflict ? (blockoutMap.get(row.session_date) || null) : null;
        const isMine = Number(row.requester_user_id) === Number(callerUserId);
        const claimedByMe = row.cover_user_id !== null && row.cover_user_id !== undefined
            && Number(row.cover_user_id) === Number(callerUserId);
        const roleAllowedForClaim = row.role_needed !== 'lead_facilitator' || Boolean(access.isLead || access.hasCareScope);
        const canClaim = row.status === 'open' && !isMine && roleAllowedForClaim;

        return {
            id: row.id,
            prep_session_id: row.prep_session_id || null,
            small_group_id: row.small_group_id || null,
            group_label: row.group_label,
            session_date: row.session_date,
            role_needed: row.role_needed,
            requester_user_id: row.requester_user_id,
            requester_youth_id: row.requester_youth_id || null,
            requester_name: row.requester_name,
            reason: row.reason || '',
            status: row.status,
            cover_user_id: row.cover_user_id || null,
            cover_youth_id: row.cover_youth_id || null,
            cover_name: row.cover_name || null,
            covered_at: row.covered_at || null,
            created_at: row.created_at,
            updated_at: row.updated_at,
            has_blockout_conflict: hasConflict,
            blockout_reason: blockoutReason,
            is_mine: isMine,
            claimed_by_me: claimedByMe,
            can_claim: canClaim
        };
    }

    // ----------------------------------------------------------------------
    // 1. OVERVIEW
    // ----------------------------------------------------------------------
    app.get('/api/facilitator-hub/overview', authMiddleware, requireHubMember, async (req, res) => {
        try {
            const access = req.hubAccess;
            const callerUserId = getEffectiveUserId(req.auth);
            const callerYouthId = parsePositiveInt(req.auth && req.auth.youthId);
            const todayYmd = getManilaTodayYmd();

            // Prep cards (Leads see all statuses; facilitators/trainees see published only)
            const prepRows = await dbAll(
                db,
                access.isLead
                    ? `SELECT *
                       FROM facilitator_prep_sessions
                       ORDER BY
                           CASE status WHEN 'published' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END ASC,
                           session_date ASC,
                           week_number ASC,
                           id ASC`
                    : `SELECT *
                       FROM facilitator_prep_sessions
                       WHERE status = 'published'
                       ORDER BY session_date ASC, week_number ASC, id ASC`
            );
            const checkinsMap = await loadCheckinsMap(prepRows.map(r => r.id));
            const prepSessions = prepRows.map(r => hydratePrepRow(r, checkinsMap.get(r.id) || [], callerUserId));

            // Recent debrief pulses
            const debriefRows = await dbAll(
                db,
                access.isLead
                    ? `SELECT *
                       FROM facilitator_debrief_pulses
                       ORDER BY session_date DESC, id DESC
                       LIMIT 50`
                    : `SELECT *
                       FROM facilitator_debrief_pulses
                       WHERE author_user_id = ?
                       ORDER BY session_date DESC, id DESC
                       LIMIT 50`,
                access.isLead ? [] : [callerUserId]
            );
            const debriefs = debriefRows.map(hydrateDebriefRow);
            const debriefSummary = computeDebriefSummary(debriefs);

            // Open & recent cover requests
            const coverRows = await dbAll(
                db,
                `SELECT *
                 FROM facilitator_cover_requests
                 ORDER BY
                     CASE status WHEN 'open' THEN 0 WHEN 'covered' THEN 1 ELSE 2 END ASC,
                     CASE WHEN status = 'open' THEN session_date ELSE NULL END ASC,
                     updated_at DESC,
                     id DESC
                 LIMIT 50`
            );
            const blockoutMap = await loadCallerBlockoutsMap(callerYouthId);
            const coverRequests = coverRows.map(r => decorateCoverRow(r, callerUserId, access, blockoutMap));

            // Scoped selectable youth (strictly { youth_id, name } — ZERO PII)
            let selectableYouth = [];
            if (access.isLead) {
                const rows = await dbAll(
                    db,
                    `SELECT id AS youth_id, name
                     FROM youth
                     WHERE LOWER(TRIM(COALESCE(name, ''))) <> 'fire of god ministries'
                     ORDER BY name ASC`
                );
                selectableYouth = rows.map(r => ({ youth_id: r.youth_id, name: r.name }));
            } else if (access.hasCareScope && access.scopedYouthIds && access.scopedYouthIds.size > 0) {
                const ids = Array.from(access.scopedYouthIds);
                const placeholders = ids.map(() => '?').join(', ');
                const rows = await dbAll(
                    db,
                    `SELECT id AS youth_id, name
                     FROM youth
                     WHERE id IN (${placeholders})
                     ORDER BY name ASC`,
                    ids
                );
                selectableYouth = rows.map(r => ({ youth_id: r.youth_id, name: r.name }));
            }

            return res.json({
                success: true,
                today_manila: todayYmd,
                access: {
                    allowed: true,
                    isLead: access.isLead,
                    hasCareScope: access.hasCareScope,
                    isTraineeOnly: access.isTraineeOnly,
                    user_id: callerUserId,
                    youth_id: callerYouthId,
                    display_name: getDisplayName(req)
                },
                prep_sessions: prepSessions,
                debriefs,
                debrief_summary: debriefSummary,
                cover_requests: coverRequests,
                groups: access.groups,
                selectable_youth: selectableYouth
            });
        } catch (err) {
            return res.status(500).json({ success: false, error: 'Failed to load Facilitator Hub overview.' });
        }
    });

    // ----------------------------------------------------------------------
    // 2. WEEKLY PREP CARD CRUD, 3D GAME BRIDGE & READINESS CHECK-IN
    // ----------------------------------------------------------------------
    app.get('/api/facilitator-hub/prep', authMiddleware, requireHubMember, async (req, res) => {
        try {
            const access = req.hubAccess;
            const callerUserId = getEffectiveUserId(req.auth);
            const todayYmd = getManilaTodayYmd();

            const prepRows = await dbAll(
                db,
                access.isLead
                    ? `SELECT *
                       FROM facilitator_prep_sessions
                       ORDER BY
                           CASE status WHEN 'published' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END ASC,
                           session_date ASC,
                           week_number ASC,
                           id ASC`
                    : `SELECT *
                       FROM facilitator_prep_sessions
                       WHERE status = 'published'
                       ORDER BY session_date ASC, week_number ASC, id ASC`
            );
            const checkinsMap = await loadCheckinsMap(prepRows.map(r => r.id));
            const prepSessions = prepRows.map(r => hydratePrepRow(r, checkinsMap.get(r.id) || [], callerUserId));

            return res.json({
                success: true,
                today_manila: todayYmd,
                prep_sessions: prepSessions
            });
        } catch (err) {
            return res.status(500).json({ success: false, error: 'Failed to load Weekly Prep Cards.' });
        }
    });

    app.post('/api/facilitator-hub/prep', authMiddleware, requireHubMember, requireHubLead, async (req, res) => {
        try {
            const body = req.body || {};
            const seriesName = trimString(body.series_name, 100) || 'Alpha Youth 2027';
            const weekNumRaw = body.week_number === undefined || body.week_number === null || body.week_number === ''
                ? 1
                : Number(body.week_number);
            if (!Number.isSafeInteger(weekNumRaw) || weekNumRaw < 1 || weekNumRaw > 100) {
                return res.status(400).json({ success: false, error: 'Week number must be an integer between 1 and 100.' });
            }

            const title = trimString(body.title, 160);
            if (!title) {
                return res.status(400).json({ success: false, error: 'Session title is required.' });
            }

            const parsedDate = parseYmdDate(body.session_date);
            if (!parsedDate) {
                return res.status(400).json({ success: false, error: 'A valid session_date (YYYY-MM-DD) is required.' });
            }

            const linkCheck = validateSafeHttpUrl(body.episode_link);
            if (!linkCheck.valid) {
                return res.status(400).json({ success: false, error: linkCheck.error });
            }

            const questions = normalizeDiscussionQuestions(body.discussion_questions);
            if (questions === null) {
                return res.status(400).json({ success: false, error: 'discussion_questions must be an array of strings.' });
            }

            const pairings = normalizeFacilitatorPairings(body.facilitator_pairings);
            if (pairings === null) {
                return res.status(400).json({ success: false, error: 'facilitator_pairings must be an array.' });
            }

            const status = body.status ? String(body.status).trim() : 'published';
            if (!PREP_STATUS_SET.has(status)) {
                return res.status(400).json({ success: false, error: 'Invalid status. Use published, draft, or archived.' });
            }

            const icebreaker = trimString(body.icebreaker, 1000);
            const hostNotes = trimString(body.host_notes, 2000);
            const nowStr = manilaNowFn();
            const auditActor = getAuditActor(req);

            const insertRes = await dbRun(
                db,
                `INSERT INTO facilitator_prep_sessions (
                    series_name,
                    week_number,
                    title,
                    session_date,
                    episode_link,
                    icebreaker,
                    discussion_questions_json,
                    facilitator_pairings_json,
                    host_notes,
                    status,
                    created_by,
                    created_at,
                    updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    seriesName,
                    weekNumRaw,
                    title,
                    parsedDate.ymd,
                    linkCheck.url,
                    icebreaker,
                    JSON.stringify(questions),
                    JSON.stringify(pairings),
                    hostNotes,
                    status,
                    auditActor,
                    nowStr,
                    nowStr
                ]
            );

            const savedRow = await dbGet(
                db,
                `SELECT * FROM facilitator_prep_sessions WHERE id = ?`,
                [insertRes.lastID]
            );

            safeLogActivity(auditActor, 'FACILITATOR_PREP_CREATED', {
                prep_id: insertRes.lastID,
                week_number: weekNumRaw,
                session_date: parsedDate.ymd,
                status
            });

            return res.status(201).json({
                success: true,
                prep_session: hydratePrepRow(savedRow, [], getEffectiveUserId(req.auth))
            });
        } catch (err) {
            return res.status(500).json({ success: false, error: 'Failed to create Prep Card.' });
        }
    });

    app.put('/api/facilitator-hub/prep/:id', authMiddleware, requireHubMember, requireHubLead, async (req, res) => {
        try {
            const prepId = parsePositiveInt(req.params.id);
            if (!prepId) {
                return res.status(400).json({ success: false, error: 'Invalid Prep Card ID.' });
            }

            const existing = await dbGet(
                db,
                `SELECT * FROM facilitator_prep_sessions WHERE id = ?`,
                [prepId]
            );
            if (!existing) {
                return res.status(404).json({ success: false, error: 'Prep Card not found.' });
            }

            const body = req.body || {};

            const seriesName = body.series_name !== undefined
                ? (trimString(body.series_name, 100) || existing.series_name)
                : existing.series_name;

            let weekNumber = Number(existing.week_number || 1);
            if (body.week_number !== undefined) {
                const parsedWeek = Number(body.week_number);
                if (!Number.isSafeInteger(parsedWeek) || parsedWeek < 1 || parsedWeek > 100) {
                    return res.status(400).json({ success: false, error: 'Week number must be an integer between 1 and 100.' });
                }
                weekNumber = parsedWeek;
            }

            let title = existing.title;
            if (body.title !== undefined) {
                title = trimString(body.title, 160);
                if (!title) {
                    return res.status(400).json({ success: false, error: 'Session title cannot be empty.' });
                }
            }

            let sessionDate = existing.session_date;
            if (body.session_date !== undefined) {
                const parsedDate = parseYmdDate(body.session_date);
                if (!parsedDate) {
                    return res.status(400).json({ success: false, error: 'A valid session_date (YYYY-MM-DD) is required.' });
                }
                sessionDate = parsedDate.ymd;
            }

            let episodeLink = existing.episode_link;
            if (body.episode_link !== undefined) {
                const linkCheck = validateSafeHttpUrl(body.episode_link);
                if (!linkCheck.valid) {
                    return res.status(400).json({ success: false, error: linkCheck.error });
                }
                episodeLink = linkCheck.url;
            }

            const icebreaker = body.icebreaker !== undefined
                ? trimString(body.icebreaker, 1000)
                : (existing.icebreaker || '');

            let discussionQuestionsJson = existing.discussion_questions_json;
            if (body.discussion_questions !== undefined) {
                const questions = normalizeDiscussionQuestions(body.discussion_questions);
                if (questions === null) {
                    return res.status(400).json({ success: false, error: 'discussion_questions must be an array of strings.' });
                }
                discussionQuestionsJson = JSON.stringify(questions);
            }

            let facilitatorPairingsJson = existing.facilitator_pairings_json;
            if (body.facilitator_pairings !== undefined) {
                const pairings = normalizeFacilitatorPairings(body.facilitator_pairings);
                if (pairings === null) {
                    return res.status(400).json({ success: false, error: 'facilitator_pairings must be an array.' });
                }
                facilitatorPairingsJson = JSON.stringify(pairings);
            }

            const hostNotes = body.host_notes !== undefined
                ? trimString(body.host_notes, 2000)
                : (existing.host_notes || '');

            let status = existing.status;
            if (body.status !== undefined) {
                const nextStatus = String(body.status).trim();
                if (!PREP_STATUS_SET.has(nextStatus)) {
                    return res.status(400).json({ success: false, error: 'Invalid status. Use published, draft, or archived.' });
                }
                status = nextStatus;
            }

            const nowStr = manilaNowFn();
            await dbRun(
                db,
                `UPDATE facilitator_prep_sessions
                    SET series_name = ?,
                        week_number = ?,
                        title = ?,
                        session_date = ?,
                        episode_link = ?,
                        icebreaker = ?,
                        discussion_questions_json = ?,
                        facilitator_pairings_json = ?,
                        host_notes = ?,
                        status = ?,
                        updated_at = ?
                  WHERE id = ?`,
                [
                    seriesName,
                    weekNumber,
                    title,
                    sessionDate,
                    episodeLink,
                    icebreaker,
                    discussionQuestionsJson,
                    facilitatorPairingsJson,
                    hostNotes,
                    status,
                    nowStr,
                    prepId
                ]
            );

            const updatedRow = await dbGet(
                db,
                `SELECT * FROM facilitator_prep_sessions WHERE id = ?`,
                [prepId]
            );
            const checkinsMap = await loadCheckinsMap([prepId]);

            safeLogActivity(getAuditActor(req), 'FACILITATOR_PREP_UPDATED', {
                prep_id: prepId,
                week_number: weekNumber,
                session_date: sessionDate,
                status
            });

            return res.json({
                success: true,
                prep_session: hydratePrepRow(updatedRow, checkinsMap.get(prepId) || [], getEffectiveUserId(req.auth))
            });
        } catch (err) {
            return res.status(500).json({ success: false, error: 'Failed to update Prep Card.' });
        }
    });

    app.delete('/api/facilitator-hub/prep/:id', authMiddleware, requireHubMember, requireHubLead, async (req, res) => {
        try {
            const prepId = parsePositiveInt(req.params.id);
            if (!prepId) {
                return res.status(400).json({ success: false, error: 'Invalid Prep Card ID.' });
            }

            const deleted = await withImmediateTransaction(async () => {
                const existing = await dbGet(
                    db,
                    `SELECT id FROM facilitator_prep_sessions WHERE id = ?`,
                    [prepId]
                );
                if (!existing) return false;
                await dbRun(
                    db,
                    `DELETE FROM facilitator_prep_checkins WHERE prep_session_id = ?`,
                    [prepId]
                );
                await dbRun(
                    db,
                    `DELETE FROM facilitator_prep_sessions WHERE id = ?`,
                    [prepId]
                );
                return true;
            });

            if (!deleted) {
                return res.status(404).json({ success: false, error: 'Prep Card not found.' });
            }

            safeLogActivity(getAuditActor(req), 'FACILITATOR_PREP_DELETED', { prep_id: prepId });

            return res.json({ success: true, deleted_id: prepId });
        } catch (err) {
            return res.status(500).json({ success: false, error: 'Failed to delete Prep Card.' });
        }
    });

    app.post('/api/facilitator-hub/prep/:id/ready', authMiddleware, requireHubMember, idempotencyGuard, async (req, res) => {
        try {
            const prepId = parsePositiveInt(req.params.id);
            if (!prepId) {
                return res.status(400).json({ success: false, error: 'Invalid Prep Card ID.' });
            }

            const prepRow = await dbGet(
                db,
                `SELECT id, status FROM facilitator_prep_sessions WHERE id = ?`,
                [prepId]
            );
            if (!prepRow || (!req.hubAccess.isLead && prepRow.status !== 'published')) {
                return res.status(404).json({ success: false, error: 'Prep Card not found.' });
            }

            const body = req.body || {};
            const status = body.status === undefined || body.status === null || body.status === ''
                ? 'ready'
                : String(body.status).trim();
            if (!CHECKIN_STATUS_SET.has(status)) {
                return res.status(400).json({ success: false, error: 'Invalid status. Use ready or need_help.' });
            }

            const callerUserId = getEffectiveUserId(req.auth);
            const callerYouthId = parsePositiveInt(req.auth && req.auth.youthId);
            const facilitatorName = getDisplayName(req);
            const nowStr = manilaNowFn();

            await dbRun(
                db,
                `INSERT INTO facilitator_prep_checkins (
                    prep_session_id,
                    user_id,
                    youth_id,
                    facilitator_name,
                    status,
                    checked_in_at
                ) VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(prep_session_id, user_id) DO UPDATE SET
                    youth_id = excluded.youth_id,
                    facilitator_name = excluded.facilitator_name,
                    status = excluded.status,
                    checked_in_at = excluded.checked_in_at`,
                [prepId, callerUserId, callerYouthId, facilitatorName, status, nowStr]
            );

            const checkinsMap = await loadCheckinsMap([prepId]);
            const checkins = checkinsMap.get(prepId) || [];
            const readyNames = checkins.filter(c => c.status === 'ready').map(c => c.facilitator_name);
            const needHelpNames = checkins.filter(c => c.status === 'need_help').map(c => c.facilitator_name);

            return res.json({
                success: true,
                prep_session_id: prepId,
                my_ready_status: status,
                ready_count: readyNames.length,
                need_help_count: needHelpNames.length,
                ready_names: readyNames,
                need_help_names: needHelpNames,
                checkins: checkins.map(c => ({
                    user_id: c.user_id,
                    youth_id: c.youth_id,
                    facilitator_name: c.facilitator_name,
                    status: c.status,
                    checked_in_at: c.checked_in_at
                }))
            });
        } catch (err) {
            return res.status(500).json({ success: false, error: 'Failed to update readiness check-in.' });
        }
    });

    // ----------------------------------------------------------------------
    // 3. 30-SECOND POST-SESSION DEBRIEF PULSE + EMBERCARE BRIDGE
    // ----------------------------------------------------------------------
    app.post('/api/facilitator-hub/debriefs', authMiddleware, requireHubMember, idempotencyGuard, async (req, res) => {
        try {
            const access = req.hubAccess;
            const body = req.body || {};

            const groupLabel = trimString(body.group_label, 120);
            if (!groupLabel) {
                return res.status(400).json({ success: false, error: 'Group / Fire Circle label is required.' });
            }

            const parsedDate = parseYmdDate(body.session_date);
            if (!parsedDate) {
                return res.status(400).json({ success: false, error: 'A valid session_date (YYYY-MM-DD) is required.' });
            }

            const vibeRaw = body.vibe_score;
            let vibeScore = null;
            if (typeof vibeRaw === 'number' && Number.isInteger(vibeRaw)) {
                vibeScore = vibeRaw;
            } else if (typeof vibeRaw === 'string' && /^[1-5]$/.test(vibeRaw.trim())) {
                vibeScore = Number(vibeRaw.trim());
            }
            if (!vibeScore || vibeScore < 1 || vibeScore > 5) {
                return res.status(400).json({ success: false, error: 'vibe_score must be an integer between 1 and 5.' });
            }

            const highlightRaw = body.highlight_text === null || body.highlight_text === undefined
                ? ''
                : String(body.highlight_text).trim();
            if (!highlightRaw) {
                return res.status(400).json({ success: false, error: 'highlight_text is required.' });
            }
            if (highlightRaw.length > 600) {
                return res.status(400).json({ success: false, error: 'highlight_text must be 600 characters or fewer.' });
            }

            const attendeeCount = parseNonNegativeInt(body.attendee_count, 500);
            if (Number.isNaN(attendeeCount)) {
                return res.status(400).json({ success: false, error: 'attendee_count must be an integer between 0 and 500.' });
            }

            const rawSupportNote = body.prayer_or_support_note !== undefined && body.prayer_or_support_note !== null
                ? String(body.prayer_or_support_note).trim()
                : (body.followup_notes !== undefined && body.followup_notes !== null
                    ? String(body.followup_notes).trim()
                    : '');
            if (rawSupportNote.length > 500) {
                return res.status(400).json({ success: false, error: 'prayer_or_support_note must be 500 characters or fewer.' });
            }

            const prepSessionId = parsePositiveInt(body.prep_session_id);
            const smallGroupId = parsePositiveInt(body.small_group_id);

            // Normalize flagged youth from either flagged_youth ([{ youth_id, reason }]) or flagged_youth_ids ([id])
            let rawFlagged = [];
            if (body.flagged_youth !== undefined && body.flagged_youth !== null) {
                if (!Array.isArray(body.flagged_youth)) {
                    return res.status(400).json({ success: false, error: 'flagged_youth must be an array.' });
                }
                rawFlagged = rawFlagged.concat(body.flagged_youth);
            }
            if (body.flagged_youth_ids !== undefined && body.flagged_youth_ids !== null) {
                if (!Array.isArray(body.flagged_youth_ids)) {
                    return res.status(400).json({ success: false, error: 'flagged_youth_ids must be an array.' });
                }
                for (const entry of body.flagged_youth_ids) {
                    if (entry && typeof entry === 'object') {
                        rawFlagged.push(entry);
                    } else {
                        rawFlagged.push({ youth_id: entry, reason: '' });
                    }
                }
            }

            const dedupedFlags = [];
            const seenYouthIds = new Set();
            for (const item of rawFlagged) {
                const yid = parsePositiveInt(item && typeof item === 'object' ? item.youth_id : item);
                if (!yid) {
                    return res.status(400).json({ success: false, error: 'Each flagged youth entry must include a valid youth_id.' });
                }
                if (seenYouthIds.has(yid)) continue;
                seenYouthIds.add(yid);
                const reason = trimString(
                    item && typeof item === 'object' ? item.reason : '',
                    240
                ) || 'Flagged during post-session debrief for follow-up';
                dedupedFlags.push({ youth_id: yid, reason });
            }

            if (dedupedFlags.length > 5) {
                return res.status(400).json({ success: false, error: 'You can flag at most 5 youth per debrief pulse.' });
            }

            // STRICT EMBERCARE BRIDGE SCOPING
            const youthNameById = new Map();
            if (dedupedFlags.length > 0) {
                if (!access.hasCareScope || access.isTraineeOnly) {
                    return res.status(403).json({
                        success: false,
                        error: 'Trainees cannot directly create FlameKeep follow-up records. Please use the support note field for Shepherd Leads to review.'
                    });
                }

                if (!access.isLead) {
                    for (const flag of dedupedFlags) {
                        if (!access.scopedYouthIds || !access.scopedYouthIds.has(flag.youth_id)) {
                            return res.status(403).json({
                                success: false,
                                error: 'One or more flagged youth are outside your FlameKeep care scope.'
                            });
                        }
                    }
                }

                const ids = dedupedFlags.map(f => f.youth_id);
                const placeholders = ids.map(() => '?').join(', ');
                const youthRows = await dbAll(
                    db,
                    `SELECT id, name FROM youth WHERE id IN (${placeholders})`,
                    ids
                );
                for (const yr of youthRows) {
                    youthNameById.set(Number(yr.id), yr.name);
                }
                for (const flag of dedupedFlags) {
                    if (!youthNameById.has(flag.youth_id)) {
                        return res.status(400).json({
                            success: false,
                            error: `Youth record ${flag.youth_id} was not found.`
                        });
                    }
                }
            }

            const callerUserId = getEffectiveUserId(req.auth);
            const callerYouthId = parsePositiveInt(req.auth && req.auth.youthId);
            const authorName = getDisplayName(req);
            const auditActor = getAuditActor(req);
            const nowStr = manilaNowFn();
            const todayYmd = getManilaTodayYmd();
            const plus3Ymd = addDaysYmd(todayYmd, 3);

            const savedDebrief = await withImmediateTransaction(async () => {
                const flaggedSaved = [];

                for (const flag of dedupedFlags) {
                    const yName = youthNameById.get(flag.youth_id) || `Youth #${flag.youth_id}`;
                    const existingProfile = await dbGet(
                        db,
                        `SELECT youth_id, care_status, assigned_shepherd_youth_id, next_checkin_date, tags_json
                         FROM embercare_profiles
                         WHERE youth_id = ?`,
                        [flag.youth_id]
                    );

                    const currentNext = existingProfile && existingProfile.next_checkin_date
                        ? String(existingProfile.next_checkin_date).trim()
                        : '';
                    const finalNextCheckin = (!currentNext || currentNext < todayYmd)
                        ? plus3Ymd
                        : currentNext;
                    const finalShepherd = existingProfile ? existingProfile.assigned_shepherd_youth_id : null;
                    const finalTagsJson = existingProfile ? (existingProfile.tags_json || '[]') : '[]';

                    await dbRun(
                        db,
                        `INSERT INTO embercare_profiles
                            (youth_id, care_status, assigned_shepherd_youth_id, next_checkin_date, tags_json, updated_by, updated_at)
                         VALUES (?, 'needs_checkin', ?, ?, ?, ?, ?)
                         ON CONFLICT(youth_id) DO UPDATE SET
                            care_status = 'needs_checkin',
                            next_checkin_date = excluded.next_checkin_date,
                            updated_by = excluded.updated_by,
                            updated_at = excluded.updated_at`,
                        [
                            flag.youth_id,
                            finalShepherd,
                            finalNextCheckin,
                            finalTagsJson,
                            auditActor,
                            nowStr
                        ]
                    );

                    const noteText = `[Debrief Pulse · ${groupLabel}] ${flag.reason}`.slice(0, 1000);
                    await dbRun(
                        db,
                        `INSERT INTO embercare_notes
                            (youth_id, author_user_id, author_youth_id, author_name, channel, note_text,
                             status_after, next_checkin_date, is_restricted, created_at)
                         VALUES (?, ?, ?, ?, 'in_person', ?, 'needs_checkin', ?, 0, ?)`,
                        [
                            flag.youth_id,
                            callerUserId,
                            callerYouthId,
                            authorName,
                            noteText,
                            finalNextCheckin,
                            nowStr
                        ]
                    );

                    flaggedSaved.push({
                        youth_id: flag.youth_id,
                        name: yName,
                        reason: flag.reason,
                        synced_to_embercare: true
                    });
                }

                const insertRes = await dbRun(
                    db,
                    `INSERT INTO facilitator_debrief_pulses (
                        prep_session_id,
                        small_group_id,
                        group_label,
                        session_date,
                        author_user_id,
                        author_youth_id,
                        author_name,
                        vibe_score,
                        attendee_count,
                        highlight_text,
                        prayer_or_support_note,
                        flagged_youth_json,
                        created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        prepSessionId,
                        smallGroupId,
                        groupLabel,
                        parsedDate.ymd,
                        callerUserId,
                        callerYouthId,
                        authorName,
                        vibeScore,
                        attendeeCount,
                        highlightRaw,
                        rawSupportNote || null,
                        JSON.stringify(flaggedSaved),
                        nowStr
                    ]
                );

                return dbGet(
                    db,
                    `SELECT * FROM facilitator_debrief_pulses WHERE id = ?`,
                    [insertRes.lastID]
                );
            });

            // Metadata-only audit log: NEVER leak debrief text or note content
            safeLogActivity(auditActor, 'FACILITATOR_DEBRIEF_SUBMITTED', {
                debrief_id: savedDebrief.id,
                session_date: parsedDate.ymd,
                vibe_score: vibeScore,
                flagged_count: dedupedFlags.length
            });

            return res.status(201).json({
                success: true,
                debrief: hydrateDebriefRow(savedDebrief)
            });
        } catch (err) {
            return res.status(500).json({ success: false, error: 'Failed to submit Debrief Pulse.' });
        }
    });

    app.get('/api/facilitator-hub/debriefs', authMiddleware, requireHubMember, async (req, res) => {
        try {
            const access = req.hubAccess;
            const callerUserId = getEffectiveUserId(req.auth);
            const groupFilter = trimString(req.query && req.query.group, 120);
            const rawLimit = parsePositiveInt(req.query && req.query.limit);
            const limit = rawLimit ? Math.min(rawLimit, 100) : 50;

            const conditions = [];
            const params = [];

            if (!access.isLead) {
                conditions.push('author_user_id = ?');
                params.push(callerUserId);
            }
            if (groupFilter) {
                conditions.push('LOWER(group_label) LIKE ?');
                params.push(`%${groupFilter.toLowerCase()}%`);
            }

            const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
            params.push(limit);

            const rows = await dbAll(
                db,
                `SELECT *
                 FROM facilitator_debrief_pulses
                 ${whereClause}
                 ORDER BY session_date DESC, id DESC
                 LIMIT ?`,
                params
            );

            const debriefs = rows.map(hydrateDebriefRow);
            const summary = computeDebriefSummary(debriefs);

            return res.json({
                success: true,
                is_lead: access.isLead,
                debriefs,
                summary
            });
        } catch (err) {
            return res.status(500).json({ success: false, error: 'Failed to load debrief pulses.' });
        }
    });

    // ----------------------------------------------------------------------
    // 4. 1-TAP SUBSTITUTE / COVER REQUEST BOARD
    // ----------------------------------------------------------------------
    app.post('/api/facilitator-hub/covers', authMiddleware, requireHubMember, async (req, res) => {
        try {
            const body = req.body || {};
            const groupLabel = trimString(body.group_label, 120);
            if (!groupLabel) {
                return res.status(400).json({ success: false, error: 'Group / Fire Circle label is required.' });
            }

            const parsedDate = parseYmdDate(body.session_date);
            if (!parsedDate) {
                return res.status(400).json({ success: false, error: 'A valid session_date (YYYY-MM-DD) is required.' });
            }

            const roleNeeded = trimString(body.role_needed, 40);
            if (!COVER_ROLE_SET.has(roleNeeded)) {
                return res.status(400).json({
                    success: false,
                    error: 'role_needed must be lead_facilitator, co_facilitator, host, or tech_support.'
                });
            }

            const reason = trimString(body.reason, 300);
            const prepSessionId = parsePositiveInt(body.prep_session_id);
            const smallGroupId = parsePositiveInt(body.small_group_id);
            const callerUserId = getEffectiveUserId(req.auth);
            const callerYouthId = parsePositiveInt(req.auth && req.auth.youthId);
            const requesterName = getDisplayName(req);
            const nowStr = manilaNowFn();

            const insertRes = await dbRun(
                db,
                `INSERT INTO facilitator_cover_requests (
                    prep_session_id,
                    small_group_id,
                    group_label,
                    session_date,
                    role_needed,
                    requester_user_id,
                    requester_youth_id,
                    requester_name,
                    reason,
                    status,
                    created_at,
                    updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
                [
                    prepSessionId,
                    smallGroupId,
                    groupLabel,
                    parsedDate.ymd,
                    roleNeeded,
                    callerUserId,
                    callerYouthId,
                    requesterName,
                    reason || null,
                    nowStr,
                    nowStr
                ]
            );

            const savedRow = await dbGet(
                db,
                `SELECT * FROM facilitator_cover_requests WHERE id = ?`,
                [insertRes.lastID]
            );
            const blockoutMap = await loadCallerBlockoutsMap(callerYouthId);

            safeLogActivity(getAuditActor(req), 'FACILITATOR_COVER_REQUESTED', {
                cover_id: insertRes.lastID,
                session_date: parsedDate.ymd,
                role_needed: roleNeeded
            });

            return res.status(201).json({
                success: true,
                cover_request: decorateCoverRow(savedRow, callerUserId, req.hubAccess, blockoutMap)
            });
        } catch (err) {
            return res.status(500).json({ success: false, error: 'Failed to create Cover Request.' });
        }
    });

    app.post('/api/facilitator-hub/covers/:id/claim', authMiddleware, requireHubMember, async (req, res) => {
        try {
            const coverId = parsePositiveInt(req.params.id);
            if (!coverId) {
                return res.status(400).json({ success: false, error: 'Invalid Cover Request ID.' });
            }

            const access = req.hubAccess;
            const body = req.body || {};
            const callerUserId = getEffectiveUserId(req.auth);
            const callerYouthId = parsePositiveInt(req.auth && req.auth.youthId);

            const existing = await dbGet(
                db,
                `SELECT * FROM facilitator_cover_requests WHERE id = ?`,
                [coverId]
            );
            if (!existing) {
                return res.status(404).json({ success: false, error: 'Cover request not found.' });
            }

            // Role RBAC: Trainees cannot claim lead_facilitator slots
            if (existing.role_needed === 'lead_facilitator' && !(access.isLead || access.hasCareScope)) {
                return res.status(403).json({
                    success: false,
                    error: 'Trainees may claim Co-Facilitator, Host, or Tech Support slots, but Lead Facilitator slots require an active Facilitator or Shepherd Lead.'
                });
            }

            // Determine claimer (self vs Lead assigning another facilitator)
            let coverUserId = callerUserId;
            let coverYouthId = callerYouthId;
            let coverName = getDisplayName(req);
            let isLeadAssigningOther = false;

            const assignYouthId = parsePositiveInt(body.assign_youth_id);
            const assignUserId = parsePositiveInt(body.assign_user_id);
            if (access.isLead && (assignYouthId || assignUserId)) {
                const targetUser = assignUserId
                    ? await dbGet(
                        db,
                        `SELECT u.id AS user_id, u.youth_id, COALESCE(y.name, u.username) AS display_name
                         FROM users u
                         LEFT JOIN youth y ON y.id = u.youth_id
                         WHERE u.id = ?`,
                        [assignUserId]
                    )
                    : await dbGet(
                        db,
                        `SELECT u.id AS user_id, y.id AS youth_id, y.name AS display_name
                         FROM youth y
                         LEFT JOIN users u ON u.youth_id = y.id
                         WHERE y.id = ?`,
                        [assignYouthId]
                    );
                if (!targetUser) {
                    return res.status(404).json({ success: false, error: 'Assigned substitute was not found.' });
                }
                coverUserId = parsePositiveInt(targetUser.user_id) || (-Number(targetUser.youth_id));
                coverYouthId = parsePositiveInt(targetUser.youth_id);
                coverName = String(targetUser.display_name || 'Assigned Facilitator').trim();
                isLeadAssigningOther = Number(coverUserId) !== Number(existing.requester_user_id);
            }

            // Prevent self-claiming own request unless Lead assigning someone else
            if (!isLeadAssigningOther && Number(existing.requester_user_id) === Number(callerUserId)) {
                return res.status(400).json({
                    success: false,
                    error: 'You cannot claim your own cover request.'
                });
            }

            if (existing.status !== 'open') {
                return res.status(409).json({
                    success: false,
                    error: 'This cover request was already claimed or closed'
                });
            }

            // Check blockout_dates for target claimer on session_date
            let blockoutConflict = null;
            if (coverYouthId && await hasTable(db, 'blockout_dates')) {
                blockoutConflict = await dbGet(
                    db,
                    `SELECT reason FROM blockout_dates WHERE youth_id = ? AND block_date = ? LIMIT 1`,
                    [coverYouthId, existing.session_date]
                );
            }

            if (blockoutConflict && body.confirm_blockout_override !== true) {
                return res.status(409).json({
                    success: false,
                    error: 'You have a blockout date on this day',
                    blockout_conflict: true,
                    blockout_reason: blockoutConflict.reason || null
                });
            }

            const nowStr = manilaNowFn();
            const updateRes = await dbRun(
                db,
                `UPDATE facilitator_cover_requests
                    SET status = 'covered',
                        cover_user_id = ?,
                        cover_youth_id = ?,
                        cover_name = ?,
                        covered_at = ?,
                        updated_at = ?
                  WHERE id = ? AND status = 'open'`,
                [coverUserId, coverYouthId, coverName, nowStr, nowStr, coverId]
            );

            if (!updateRes || updateRes.changes === 0) {
                return res.status(409).json({
                    success: false,
                    error: 'This cover request was already claimed or closed'
                });
            }

            const updatedRow = await dbGet(
                db,
                `SELECT * FROM facilitator_cover_requests WHERE id = ?`,
                [coverId]
            );
            const blockoutMap = await loadCallerBlockoutsMap(callerYouthId);

            safeLogActivity(getAuditActor(req), 'FACILITATOR_COVER_CLAIMED', {
                cover_id: coverId,
                session_date: existing.session_date,
                role_needed: existing.role_needed,
                blockout_override: Boolean(blockoutConflict && body.confirm_blockout_override === true)
            });

            if (existing.requester_youth_id) {
                safePushToUser(
                    existing.requester_youth_id,
                    '🤝 Cover Claimed!',
                    `${coverName} stepped in to cover ${existing.group_label} on ${existing.session_date}.`,
                    '/'
                );
            }

            return res.json({
                success: true,
                cover_request: decorateCoverRow(updatedRow, callerUserId, access, blockoutMap)
            });
        } catch (err) {
            return res.status(500).json({ success: false, error: 'Failed to claim cover request.' });
        }
    });

    app.post('/api/facilitator-hub/covers/:id/cancel', authMiddleware, requireHubMember, async (req, res) => {
        try {
            const coverId = parsePositiveInt(req.params.id);
            if (!coverId) {
                return res.status(400).json({ success: false, error: 'Invalid Cover Request ID.' });
            }

            const access = req.hubAccess;
            const callerUserId = getEffectiveUserId(req.auth);
            const callerYouthId = parsePositiveInt(req.auth && req.auth.youthId);

            const existing = await dbGet(
                db,
                `SELECT * FROM facilitator_cover_requests WHERE id = ?`,
                [coverId]
            );
            if (!existing) {
                return res.status(404).json({ success: false, error: 'Cover request not found.' });
            }

            const canCancel = access.isLead || Number(existing.requester_user_id) === Number(callerUserId);
            if (!canCancel) {
                return res.status(403).json({
                    success: false,
                    error: 'Only the requester or a Shepherd Lead can cancel this cover request.'
                });
            }

            if (existing.status === 'cancelled') {
                return res.status(409).json({ success: false, error: 'This cover request is already cancelled.' });
            }

            const nowStr = manilaNowFn();
            await dbRun(
                db,
                `UPDATE facilitator_cover_requests
                    SET status = 'cancelled',
                        updated_at = ?
                  WHERE id = ?`,
                [nowStr, coverId]
            );

            const updatedRow = await dbGet(
                db,
                `SELECT * FROM facilitator_cover_requests WHERE id = ?`,
                [coverId]
            );
            const blockoutMap = await loadCallerBlockoutsMap(callerYouthId);

            safeLogActivity(getAuditActor(req), 'FACILITATOR_COVER_CANCELLED', {
                cover_id: coverId,
                session_date: existing.session_date,
                role_needed: existing.role_needed
            });

            return res.json({
                success: true,
                cover_request: decorateCoverRow(updatedRow, callerUserId, access, blockoutMap)
            });
        } catch (err) {
            return res.status(500).json({ success: false, error: 'Failed to cancel cover request.' });
        }
    });

    app.post('/api/facilitator-hub/covers/:id/reopen', authMiddleware, requireHubMember, async (req, res) => {
        try {
            const coverId = parsePositiveInt(req.params.id);
            if (!coverId) {
                return res.status(400).json({ success: false, error: 'Invalid Cover Request ID.' });
            }

            const access = req.hubAccess;
            const callerUserId = getEffectiveUserId(req.auth);
            const callerYouthId = parsePositiveInt(req.auth && req.auth.youthId);

            const existing = await dbGet(
                db,
                `SELECT * FROM facilitator_cover_requests WHERE id = ?`,
                [coverId]
            );
            if (!existing) {
                return res.status(404).json({ success: false, error: 'Cover request not found.' });
            }

            const isRequester = Number(existing.requester_user_id) === Number(callerUserId);
            const isClaimer = existing.cover_user_id !== null && existing.cover_user_id !== undefined
                && Number(existing.cover_user_id) === Number(callerUserId);
            if (!(access.isLead || isRequester || isClaimer)) {
                return res.status(403).json({
                    success: false,
                    error: 'Only the substitute who claimed this slot, the requester, or a Shepherd Lead can reopen it.'
                });
            }

            if (existing.status !== 'covered') {
                return res.status(409).json({
                    success: false,
                    error: 'Only covered requests can be reopened.'
                });
            }

            const nowStr = manilaNowFn();
            const updateRes = await dbRun(
                db,
                `UPDATE facilitator_cover_requests
                    SET status = 'open',
                        cover_user_id = NULL,
                        cover_youth_id = NULL,
                        cover_name = NULL,
                        covered_at = NULL,
                        updated_at = ?
                  WHERE id = ? AND status = 'covered'`,
                [nowStr, coverId]
            );

            if (!updateRes || updateRes.changes === 0) {
                return res.status(409).json({
                    success: false,
                    error: 'Cover request status changed; unable to reopen.'
                });
            }

            const updatedRow = await dbGet(
                db,
                `SELECT * FROM facilitator_cover_requests WHERE id = ?`,
                [coverId]
            );
            const blockoutMap = await loadCallerBlockoutsMap(callerYouthId);

            safeLogActivity(getAuditActor(req), 'FACILITATOR_COVER_REOPENED', {
                cover_id: coverId,
                session_date: existing.session_date,
                role_needed: existing.role_needed
            });

            if (isClaimer && existing.requester_youth_id && Number(existing.requester_youth_id) !== Number(callerYouthId)) {
                safePushToUser(
                    existing.requester_youth_id,
                    '🔄 Cover Slot Reopened',
                    `${getDisplayName(req)} released the cover slot for ${existing.group_label} (${existing.session_date}). It is open on the board again.`,
                    '/'
                );
            }

            return res.json({
                success: true,
                cover_request: decorateCoverRow(updatedRow, callerUserId, access, blockoutMap)
            });
        } catch (err) {
            return res.status(500).json({ success: false, error: 'Failed to reopen cover request.' });
        }
    });
}

module.exports = {
    resolveHubAccess,
    registerFacilitatorHubRoutes
};
