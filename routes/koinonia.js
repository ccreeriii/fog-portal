'use strict';

/**
 * FOG Portal v166 — Koinonia 3D API Routes
 * Real-Life Community Mirror Engine, Dynamic Screen-Time Guardrails & Starry Rest Mode,
 * Dynamic 12+ Activity Category Registry & External Activity Log
 * routes/koinonia.js
 *
 * Security, Pastoral & Privacy Contract:
 * - Auth required (401) on every endpoint via requireAuth.
 * - Server-derived identity ONLY (req.auth.youthId) — strictly self-scoped reads/writes.
 * - ZERO PII in any response (no email, mobile, birthday, address, pass ID, or private journal).
 * - NEVER frames progress as a "holiness score" or spiritual worth grade; Fire Circle belonging
 *   is gently encouraged (honoring exceptions), Ministries are explicitly framed as optional,
 *   and completed Campfires retire into Commemorative Memory Embers.
 * - Defensively checks sqlite_master / PRAGMA table_info before querying optional Portal tables
 *   so partial test sandboxes never crash.
 */

const {
    getManilaDateKey,
    getManilaTimestamp,
    computeLanternLevel
} = require('../lib/ember-haven-schema');

const {
    SCREENTIME_MIN_LIMIT,
    SCREENTIME_MAX_LIMIT,
    SCREENTIME_MAX_BOOST_MIN,
    SCREENTIME_ALLOWED_MODES,
    ACTIVITY_GROUP_KEYS,
    EXTERNAL_PARTICIPATION_ROLES,
    EXTERNAL_ACTIVITY_DAILY_CAP,
    EXTERNAL_ACTIVITY_WATER_REWARD,
    EXTERNAL_ACTIVITY_SPARKS_REWARD,
    computeScreenTimeState
} = require('../lib/koinonia-schema');

const LEADER_MANAGEMENT_PERMISSIONS = Object.freeze([
    'access_shepherd_lead',
    'access_events',
    'edit_entries',
    'access_embercare',
    'access_permissions'
]);

const GROWTH_PHASES = Object.freeze([
    { phaseNumber: 1, name: 'Encounter' },
    { phaseNumber: 2, name: 'Connect & Belong' },
    { phaseNumber: 3, name: 'Step In' },
    { phaseNumber: 4, name: 'Discover Your Gifts' },
    { phaseNumber: 5, name: 'Equip & Form' },
    { phaseNumber: 6, name: 'Serve with Joy' },
    { phaseNumber: 7, name: 'Be Sent' }
]);

const PASTORAL_DISCLAIMER = 'Participation & growth companion — never a holiness score.';
const MINISTRY_OPTIONAL_NOTE = 'Serving in a ministry is an optional calling — everyone belongs first in a Fire Circle.';
const CAMPFIRE_MEMORY_NOTE = 'Completed Campfires gently retire into Commemorative Memory Ember Stones along your island shoreline.';

const SERVICE_ROLE_CATEGORIES = Object.freeze([
    { key: 'host', label: 'Host', icon: '🎤', pattern: /\b(?:host|emcee|mc|moderator|program)\b/i },
    { key: 'facilitator', label: 'Facilitator', icon: '🧭', pattern: /(?:facilitat|small\s*group|campfire|fire\s*circle|shepherd|table\s*lead|discussion)/i },
    { key: 'hospitality', label: 'Welcoming & Hospitality', icon: '🤝', pattern: /(?:welcom|hospitalit|usher|greet|check[\s-]*in|regis|front\s*desk|concierge)/i },
    { key: 'food', label: 'Food & Fellowship', icon: '🍲', pattern: /(?:food|cater|snack|meal|kitchen|refreshment|fellowship)/i },
    { key: 'worship', label: 'Worship & Creative', icon: '🎵', pattern: /(?:worship|music|band|choir|singer|vocal|guitar|keys|drum|creative|decor|art|dance)/i },
    { key: 'tech', label: 'Tech & Media', icon: '🎛️', pattern: /(?:tech|media|sound|audio|av|slide|propresenter|camera|photo|video|stream|light)/i },
    { key: 'crew', label: 'Event Crew', icon: '⚡', pattern: /.*/ }
]);

const OUTREACH_KEYWORD_PATTERN = /(?:outreach|mission|school|parish|mercy|charity|community\s*service|congress|diocesan|inter[\s-]*community)/i;
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SLUG_PATTERN = /^[a-z0-9][a-z0-9_-]{1,48}$/;

const HEARTBEAT_MAX_DELTA_SEC = 65;
const HEARTBEAT_RATE_WINDOW_MS = 60 * 1000;
const HEARTBEAT_RATE_MAX_REQUESTS = 35;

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

function dbAll(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) return reject(err);
            return resolve(rows || []);
        });
    });
}

function createTransactionRunner(db) {
    let queue = Promise.resolve();
    return function withImmediateTransaction(work) {
        const task = async () => {
            await dbRun(db, 'BEGIN IMMEDIATE');
            try {
                const result = await work();
                await dbRun(db, 'COMMIT');
                return result;
            } catch (error) {
                await dbRun(db, 'ROLLBACK').catch(() => {});
                throw error;
            }
        };
        const resultPromise = queue.then(task, task);
        queue = resultPromise.catch(() => {});
        return resultPromise;
    };
}

function setPrivateNoStoreHeaders(res) {
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
}

function parseStrictIntInRange(value, min, max) {
    if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
        return null;
    }
    let num;
    if (typeof value === 'number') {
        if (!Number.isInteger(value) || !Number.isSafeInteger(value)) return null;
        num = value;
    } else if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) {
        num = Number(value.trim());
        if (!Number.isSafeInteger(num)) return null;
    } else {
        return null;
    }
    if (num < min || num > max) return null;
    return num;
}

function parsePositiveInt(value) {
    return parseStrictIntInRange(value, 1, Number.MAX_SAFE_INTEGER);
}

function resolveAuthenticatedYouthId(req) {
    const auth = req && req.auth ? req.auth : null;
    if (!auth) return null;
    return parsePositiveInt(auth.youthId);
}

function canManageKoinoniaSettings(auth) {
    if (!auth || !Array.isArray(auth.permissions)) return false;
    for (let i = 0; i < LEADER_MANAGEMENT_PERMISSIONS.length; i += 1) {
        if (auth.permissions.includes(LEADER_MANAGEMENT_PERMISSIONS[i])) {
            return true;
        }
    }
    return false;
}

function sanitizeText(raw, maxLen) {
    return String(raw == null ? '' : raw)
        .replace(/[<>]/g, '')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLen);
}

function slugifyName(raw) {
    return String(raw == null ? '' : raw)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 48);
}

function extractFirstName(fullName) {
    const trimmed = String(fullName == null ? '' : fullName).trim();
    if (!trimmed) return 'Guardian';
    return trimmed.split(/\s+/)[0] || 'Guardian';
}

function computeDaysBetweenDateKeys(olderDateKey, newerDateKey) {
    if (!DATE_KEY_PATTERN.test(String(olderDateKey || '')) || !DATE_KEY_PATTERN.test(String(newerDateKey || ''))) {
        return null;
    }
    const [oy, om, od] = String(olderDateKey).split('-').map(Number);
    const [ny, nm, nd] = String(newerDateKey).split('-').map(Number);
    const olderMs = Date.UTC(oy, om - 1, od);
    const newerMs = Date.UTC(ny, nm - 1, nd);
    return Math.floor((newerMs - olderMs) / (24 * 60 * 60 * 1000));
}

function extractDateKeyFromTimestamp(raw) {
    const str = String(raw || '').trim();
    const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : null;
}

function classifyServiceRole(roleName) {
    const clean = String(roleName || '').trim();
    for (let i = 0; i < SERVICE_ROLE_CATEGORIES.length; i += 1) {
        if (SERVICE_ROLE_CATEGORIES[i].pattern.test(clean)) {
            return SERVICE_ROLE_CATEGORIES[i];
        }
    }
    return SERVICE_ROLE_CATEGORIES[SERVICE_ROLE_CATEGORIES.length - 1];
}

function computeLushnessTier(totalEventsAttended) {
    const count = Math.max(0, Number(totalEventsAttended) || 0);
    if (count >= 10) return 5;
    if (count >= 6) return 4;
    if (count >= 3) return 3;
    if (count >= 1) return 2;
    return 1;
}

async function getExistingTableSet(db) {
    const rows = await dbAll(
        db,
        `SELECT name FROM sqlite_master WHERE type = 'table'`
    ).catch(() => []);
    return new Set(rows.map((r) => String(r && r.name || '').toLowerCase()));
}

async function getTableColumnSet(db, tableName) {
    if (!/^[a-z0-9_]+$/i.test(tableName)) return new Set();
    const rows = await dbAll(db, `PRAGMA table_info(${tableName})`).catch(() => []);
    return new Set(rows.map((r) => String(r && r.name || '').toLowerCase()));
}

function serializeCategoryRow(row) {
    return {
        id: Number(row.id),
        slug: String(row.slug),
        name: String(row.name),
        groupKey: String(row.group_key),
        group_key: String(row.group_key),
        icon: String(row.icon || '✨'),
        isExternal: Boolean(Number(row.is_external)),
        is_external: Number(row.is_external) ? 1 : 0,
        isActive: Boolean(Number(row.is_active)),
        sortOrder: Number(row.sort_order) || 0
    };
}

function serializeExternalActivityRow(row) {
    return {
        id: Number(row.id),
        categorySlug: String(row.category_slug),
        category_slug: String(row.category_slug),
        categoryName: row.category_name ? String(row.category_name) : String(row.category_slug),
        categoryIcon: row.category_icon ? String(row.category_icon) : '🌍',
        title: String(row.title),
        organization: String(row.organization),
        activityDate: String(row.activity_date),
        activity_date: String(row.activity_date),
        participationRole: String(row.participation_role || 'attended'),
        participation_role: String(row.participation_role || 'attended'),
        note: row.note ? String(row.note) : '',
        isVerified: Boolean(row.verified_at),
        verifiedAt: row.verified_at ? String(row.verified_at) : null,
        createdAt: row.created_at ? String(row.created_at) : null
    };
}

function serializeScreenTimeSettingsRow(row) {
    const enabled = row && row.enabled !== undefined ? Boolean(Number(row.enabled)) : true;
    const weekdayLimitMin = Number(row && row.weekday_limit_min) || 60;
    const weekendLimitMin = Number(row && row.weekend_limit_min) || 75;
    const specialBoostMin = Number(row && row.special_boost_min) || 0;
    const specialBoostLabel = String((row && row.special_boost_label) || '');
    const specialBoostUntil = row && row.special_boost_until ? String(row.special_boost_until) : null;
    const scheduleMode = String((row && row.schedule_mode) || 'daily');
    return {
        enabled,
        weekdayLimitMin,
        weekday_limit_min: weekdayLimitMin,
        weekendLimitMin,
        weekend_limit_min: weekendLimitMin,
        specialBoostMin,
        special_boost_min: specialBoostMin,
        specialBoostLabel,
        special_boost_label: specialBoostLabel,
        specialBoostUntil,
        special_boost_until: specialBoostUntil,
        scheduleMode,
        schedule_mode: scheduleMode,
        updatedAt: row && row.updated_at ? String(row.updated_at) : null
    };
}

async function ensureScreenTimeSettingsRow(db, nowTs) {
    await dbRun(
        db,
        `INSERT OR IGNORE INTO koinonia_screentime_settings (
            id, enabled, weekday_limit_min, weekend_limit_min,
            special_boost_min, special_boost_label, special_boost_until,
            schedule_mode, updated_by, updated_at
        ) VALUES (1, 1, 60, 75, 0, '', NULL, 'daily', NULL, ?)`,
        [nowTs]
    );
    return dbGet(db, `SELECT * FROM koinonia_screentime_settings WHERE id = 1`);
}

async function ensureEmberHavenProfileRow(db, youthId, nowTs) {
    await dbRun(
        db,
        `INSERT OR IGNORE INTO ember_haven_profiles (
            youth_id, living_water, ember_sparks, streak_days, best_streak,
            last_watered_date, lantern_level, total_rescued, best_rescue_score,
            sanctuary_theme, updated_at
        ) VALUES (?, 0, 0, 0, 0, NULL, 1, 0, 0, 'golden_hour', ?)`,
        [youthId, nowTs]
    );
    return dbGet(db, `SELECT * FROM ember_haven_profiles WHERE youth_id = ?`, [youthId]);
}

function mountKoinoniaRoutes(app, deps = {}) {
    const {
        db,
        requireAuth,
        offlineIdempotencyMiddleware,
        getManilaTime,
        logActivity
    } = deps;

    if (!app || !db || typeof requireAuth !== 'function') {
        throw new TypeError('mountKoinoniaRoutes requires app, db, and requireAuth.');
    }

    const withImmediateTransaction = createTransactionRunner(db);
    const idempotencyGuard = typeof offlineIdempotencyMiddleware === 'function'
        ? offlineIdempotencyMiddleware
        : (_req, _res, next) => next();

    const getNowTs = () => (typeof getManilaTime === 'function' ? getManilaTime() : getManilaTimestamp());
    const heartbeatRateBuckets = new Map();

    function checkHeartbeatRateLimit(youthId) {
        const nowMs = Date.now();
        let timestamps = heartbeatRateBuckets.get(youthId);
        if (!Array.isArray(timestamps)) {
            timestamps = [];
        }
        const cutoff = nowMs - HEARTBEAT_RATE_WINDOW_MS;
        const recent = timestamps.filter((ts) => ts >= cutoff);
        if (recent.length >= HEARTBEAT_RATE_MAX_REQUESTS) {
            heartbeatRateBuckets.set(youthId, recent);
            return false;
        }
        recent.push(nowMs);
        heartbeatRateBuckets.set(youthId, recent);
        if (heartbeatRateBuckets.size > 2000) {
            for (const [k, list] of heartbeatRateBuckets.entries()) {
                if (!list.length || list[list.length - 1] < cutoff) {
                    heartbeatRateBuckets.delete(k);
                }
            }
        }
        return true;
    }

    async function loadScreenTimeForMember(youthId, auth, nowTs) {
        const dateKey = getManilaDateKey();
        const settingsRow = await ensureScreenTimeSettingsRow(db, nowTs);
        const playRow = await dbGet(
            db,
            `SELECT active_seconds, last_heartbeat_at FROM koinonia_daily_playtime WHERE youth_id = ? AND play_date = ?`,
            [youthId, dateKey]
        );
        const usedSeconds = Number(playRow && playRow.active_seconds) || 0;
        const screenTime = computeScreenTimeState(settingsRow, usedSeconds, {
            playDate: dateKey,
            canManageSettings: canManageKoinoniaSettings(auth)
        });
        return { settingsRow, screenTime };
    }

    // -----------------------------------------------------------------------
    // GET /api/koinonia/mirror — Real-Life Community Mirror Engine (Self-Scoped, ZERO PII)
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/mirror', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to view your Koinonia Mirror.'
                });
            }

            const nowTs = getNowTs();
            const dateKey = getManilaDateKey();
            const tableSet = await getExistingTableSet(db);

            // 1. Identity (strictly non-PII columns ONLY)
            const youthCols = await getTableColumnSet(db, 'youth');
            const hasAccountTier = youthCols.has('account_tier');
            const memberRow = await dbGet(
                db,
                hasAccountTier
                    ? `SELECT id, name, account_tier FROM youth WHERE id = ?`
                    : `SELECT id, name FROM youth WHERE id = ?`,
                [youthId]
            );
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const displayName = String(memberRow.name || 'FOG Guardian').trim() || 'FOG Guardian';
            const firstName = extractFirstName(displayName);
            const accountTier = hasAccountTier && memberRow.account_tier
                ? String(memberRow.account_tier)
                : 'Member';

            let lifePoints = 0;
            if (tableSet.has('gamification_points')) {
                const lpRow = await dbGet(
                    db,
                    `SELECT COALESCE(points, 0) AS points FROM gamification_points WHERE youth_id = ?`,
                    [youthId]
                ).catch(() => null);
                lifePoints = Number(lpRow && lpRow.points) || 0;
            }

            // 2. Attendance, Pre-Registrations, Early Bird Seal, Sites & Outreach
            let totalEventsAttended = 0;
            let preRegCount = 0;
            let preRegAttendedCount = 0;
            let uniqueSitesAttended = 0;
            let eventOutreachCount = 0;

            if (tableSet.has('attendance')) {
                const attCountRow = await dbGet(
                    db,
                    `SELECT COUNT(DISTINCT event_id) AS cnt FROM attendance WHERE youth_id = ?`,
                    [youthId]
                ).catch(() => null);
                totalEventsAttended = Number(attCountRow && attCountRow.cnt) || 0;

                if (tableSet.has('events')) {
                    const eventCols = await getTableColumnSet(db, 'events');
                    const hasSiteId = eventCols.has('site_id');
                    const attendedEvents = await dbAll(
                        db,
                        hasSiteId
                            ? `SELECT DISTINCT e.id, e.name, e.venue, e.site_id
                               FROM attendance a
                               JOIN events e ON e.id = a.event_id
                               WHERE a.youth_id = ?`
                            : `SELECT DISTINCT e.id, e.name, e.venue
                               FROM attendance a
                               JOIN events e ON e.id = a.event_id
                               WHERE a.youth_id = ?`,
                        [youthId]
                    ).catch(() => []);

                    const siteIds = new Set();
                    for (let i = 0; i < attendedEvents.length; i += 1) {
                        const ev = attendedEvents[i];
                        if (hasSiteId && ev.site_id != null && Number(ev.site_id) > 0) {
                            siteIds.add(Number(ev.site_id));
                        }
                        const combined = `${ev.name || ''} ${ev.venue || ''}`;
                        if (OUTREACH_KEYWORD_PATTERN.test(combined)) {
                            eventOutreachCount += 1;
                        }
                    }
                    uniqueSitesAttended = siteIds.size;
                }
            }

            if (tableSet.has('pre_registrations')) {
                const prRow = await dbGet(
                    db,
                    `SELECT COUNT(DISTINCT event_id) AS cnt FROM pre_registrations WHERE youth_id = ?`,
                    [youthId]
                ).catch(() => null);
                preRegCount = Number(prRow && prRow.cnt) || 0;

                if (tableSet.has('attendance')) {
                    const prAttRow = await dbGet(
                        db,
                        `SELECT COUNT(DISTINCT pr.event_id) AS cnt
                         FROM pre_registrations pr
                         JOIN attendance a ON a.event_id = pr.event_id AND a.youth_id = pr.youth_id
                         WHERE pr.youth_id = ?`,
                        [youthId]
                    ).catch(() => null);
                    preRegAttendedCount = Number(prAttRow && prAttRow.cnt) || 0;
                }
            }

            const preRegRate = totalEventsAttended > 0
                ? Math.min(100, Math.round((preRegAttendedCount / totalEventsAttended) * 100))
                : 0;
            const earlyBirdSeal = Boolean(preRegCount >= 2 || preRegRate >= 50);
            const lushnessTier = computeLushnessTier(totalEventsAttended);

            // 3. Fire Circle Belonging vs. Active/Retired Campfires
            const fireCircleMap = new Map();
            const activeCampfires = [];
            const pastCampfireMemories = [];

            const groupMemberTable = tableSet.has('small_group_members')
                ? 'small_group_members'
                : (tableSet.has('group_members') ? 'group_members' : null);

            if (tableSet.has('small_groups')) {
                const sgCols = await getTableColumnSet(db, 'small_groups');
                const hasGroupType = sgCols.has('group_type');
                const hasCoLeader = sgCols.has('co_leader_id');
                const hasCreatedAt = sgCols.has('created_at');

                const typeSelect = hasGroupType ? 'g.group_type' : `'fire_circle' AS group_type`;
                const coLeaderWhere = hasCoLeader ? ' OR g.co_leader_id = ?' : '';
                const coLeaderParams = hasCoLeader ? [youthId] : [];
                const createdSelect = hasCreatedAt ? 'g.created_at' : 'NULL AS created_at';

                // Direct leadership rows
                const ledGroups = await dbAll(
                    db,
                    `SELECT g.id, g.name, ${typeSelect}, g.leader_id,
                            ${hasCoLeader ? 'g.co_leader_id' : 'NULL AS co_leader_id'},
                            ${createdSelect}
                     FROM small_groups g
                     WHERE g.leader_id = ?${coLeaderWhere}`,
                    [youthId, ...coLeaderParams]
                ).catch(() => []);

                // Member rows
                let memberGroups = [];
                if (groupMemberTable) {
                    const gmCols = await getTableColumnSet(db, groupMemberTable);
                    const hasStatus = gmCols.has('status');
                    const hasRole = gmCols.has('role');
                    const statusFilter = hasStatus
                        ? `AND (m.status IS NULL OR LOWER(m.status) IN ('approved', 'active'))`
                        : '';
                    const roleSelect = hasRole ? `COALESCE(m.role, 'Member') AS member_role` : `'Member' AS member_role`;
                    memberGroups = await dbAll(
                        db,
                        `SELECT g.id, g.name, ${typeSelect}, g.leader_id,
                                ${hasCoLeader ? 'g.co_leader_id' : 'NULL AS co_leader_id'},
                                ${createdSelect}, ${roleSelect}
                         FROM ${groupMemberTable} m
                         JOIN small_groups g ON g.id = m.group_id
                         WHERE m.youth_id = ? ${statusFilter}`,
                        [youthId]
                    ).catch(() => []);
                }

                const combinedGroups = new Map();
                for (let i = 0; i < memberGroups.length; i += 1) {
                    const g = memberGroups[i];
                    combinedGroups.set(Number(g.id), {
                        id: Number(g.id),
                        name: String(g.name || 'Small Group').trim(),
                        groupType: String(g.group_type || '').trim().toLowerCase(),
                        role: String(g.member_role || 'Member').trim() || 'Member',
                        createdAt: g.created_at || null
                    });
                }
                for (let i = 0; i < ledGroups.length; i += 1) {
                    const g = ledGroups[i];
                    const role = Number(g.leader_id) === youthId ? 'Leader' : 'Co-Leader';
                    combinedGroups.set(Number(g.id), {
                        id: Number(g.id),
                        name: String(g.name || 'Small Group').trim(),
                        groupType: String(g.group_type || '').trim().toLowerCase(),
                        role,
                        createdAt: g.created_at || null
                    });
                }

                for (const grp of combinedGroups.values()) {
                    const isFireCircle = grp.groupType === 'fire_circle'
                        || grp.groupType === 'fire circle'
                        || grp.groupType === 'core'
                        || grp.groupType === 'discipleship'
                        || (!grp.groupType && /fire\s*circle/i.test(grp.name));
                    if (isFireCircle) {
                        fireCircleMap.set(grp.id, {
                            id: grp.id,
                            name: grp.name,
                            role: grp.role
                        });
                    } else if (grp.groupType === 'campfire' || /campfire/i.test(grp.name)) {
                        const createdKey = extractDateKeyFromTimestamp(grp.createdAt);
                        const ageDays = createdKey ? computeDaysBetweenDateKeys(createdKey, dateKey) : 0;
                        const entry = {
                            id: `sg-${grp.id}`,
                            title: grp.name,
                            date: createdKey || dateKey,
                            role: grp.role,
                            source: 'small_group'
                        };
                        if (ageDays !== null && ageDays > 21) {
                            pastCampfireMemories.push({
                                ...entry,
                                memoryStoneLabel: `Memory Ember · ${grp.name}`
                            });
                        } else {
                            activeCampfires.push(entry);
                        }
                    }
                }
            }

            // EmberCare Campfire Sessions (recent <= 21 days vs retired > 21 days Memory Ember Stones)
            if (tableSet.has('embercare_campfire_sessions')) {
                const cfSessionCols = await getTableColumnSet(db, 'embercare_campfire_sessions');
                const hasCoFac = cfSessionCols.has('co_facilitator_youth_id');
                const hasMembersTable = tableSet.has('embercare_campfire_members');

                let cfRows = [];
                if (hasMembersTable) {
                    cfRows = await dbAll(
                        db,
                        `SELECT DISTINCT s.id, s.title, s.session_date, s.facilitator_youth_id,
                                ${hasCoFac ? 's.co_facilitator_youth_id' : 'NULL AS co_facilitator_youth_id'}
                         FROM embercare_campfire_sessions s
                         LEFT JOIN embercare_campfire_members cm ON cm.session_id = s.id AND cm.youth_id = ?
                         WHERE cm.youth_id = ?
                            OR s.facilitator_youth_id = ?
                            ${hasCoFac ? 'OR s.co_facilitator_youth_id = ?' : ''}
                         ORDER BY s.session_date DESC, s.id DESC
                         LIMIT 50`,
                        hasCoFac ? [youthId, youthId, youthId, youthId] : [youthId, youthId, youthId]
                    ).catch(() => []);
                } else {
                    cfRows = await dbAll(
                        db,
                        `SELECT id, title, session_date, facilitator_youth_id,
                                ${hasCoFac ? 'co_facilitator_youth_id' : 'NULL AS co_facilitator_youth_id'}
                         FROM embercare_campfire_sessions
                         WHERE facilitator_youth_id = ?
                            ${hasCoFac ? 'OR co_facilitator_youth_id = ?' : ''}
                         ORDER BY session_date DESC, id DESC
                         LIMIT 50`,
                        hasCoFac ? [youthId, youthId] : [youthId]
                    ).catch(() => []);
                }

                for (let i = 0; i < cfRows.length; i += 1) {
                    const row = cfRows[i];
                    const sessionDateKey = extractDateKeyFromTimestamp(row.session_date);
                    const ageDays = sessionDateKey ? computeDaysBetweenDateKeys(sessionDateKey, dateKey) : 0;
                    const role = Number(row.facilitator_youth_id) === youthId
                        ? 'Facilitator'
                        : (Number(row.co_facilitator_youth_id) === youthId ? 'Co-Facilitator' : 'Participant');
                    const title = String(row.title || 'Campfire Circle').trim();
                    const item = {
                        id: `cf-${row.id}`,
                        title,
                        date: sessionDateKey || String(row.session_date || ''),
                        role,
                        source: 'campfire_session'
                    };
                    if (ageDays !== null && ageDays > 21) {
                        pastCampfireMemories.push({
                            ...item,
                            memoryStoneLabel: `Memory Ember · ${title}`
                        });
                    } else {
                        activeCampfires.push(item);
                    }
                }
            }

            const fireCircleGroups = Array.from(fireCircleMap.values());
            const hasFireCircle = fireCircleGroups.length > 0;
            const fireCircle = {
                hasFireCircle,
                groups: fireCircleGroups,
                isGoalMet: hasFireCircle,
                guidanceCopy: hasFireCircle
                    ? 'You are rooted in a Fire Circle — your community hearth glows warmly on your island.'
                    : 'A Fire Circle is our shared home for lasting friendship and accompaniment. Whenever you are ready—honoring your season and schedule—we would love to welcome you into one.'
            };

            const campfires = {
                activeCampfires,
                pastCampfireMemories,
                memoryNote: CAMPFIRE_MEMORY_NOTE
            };

            // 4. Ministries (Explicitly Optional Calling — ZERO restricted_notes or private intent)
            const activeMinistries = [];
            if (tableSet.has('ministry_members') && tableSet.has('ministries')) {
                const mmCols = await getTableColumnSet(db, 'ministry_members');
                const hasStatusCol = mmCols.has('status');
                const hasSubRoleCol = mmCols.has('sub_role');
                const minRows = await dbAll(
                    db,
                    `SELECT m.name AS ministry_name,
                            mm.role,
                            ${hasSubRoleCol ? 'mm.sub_role' : 'NULL AS sub_role'},
                            ${hasStatusCol ? 'mm.status' : 'NULL AS status'}
                     FROM ministry_members mm
                     JOIN ministries m ON m.id = mm.ministry_id
                     WHERE mm.youth_id = ?
                     ORDER BY m.name ASC`,
                    [youthId]
                ).catch(() => []);

                for (let i = 0; i < minRows.length; i += 1) {
                    const row = minRows[i];
                    const roleStr = String(row.role || 'Member').trim();
                    const subRoleStr = String(row.sub_role || '').trim();
                    const explicitStatus = String(row.status || '').trim();
                    const isProb = /probation|trial|discern/i.test(`${explicitStatus} ${roleStr} ${subRoleStr}`);
                    const statusLabel = explicitStatus || (isProb ? 'Probation' : 'Active');
                    activeMinistries.push({
                        name: String(row.ministry_name || 'Ministry').trim(),
                        role: roleStr || 'Member',
                        status: statusLabel
                    });
                }
            }

            const isProbation = activeMinistries.some((m) => /probation|trial|discern/i.test(`${m.status} ${m.role}`));
            const isActiveServant = activeMinistries.some((m) => !/probation|trial|discern|pending|inactive/i.test(`${m.status} ${m.role}`));
            const ministries = {
                isOptionalNote: MINISTRY_OPTIONAL_NOTE,
                activeMinistries,
                isProbation,
                isActiveServant
            };

            // 5. Event Service Roles (aggregated visual badges)
            let totalShiftsServed = 0;
            const badgeCounts = new Map();
            if (tableSet.has('event_roles')) {
                const roleRows = await dbAll(
                    db,
                    `SELECT role_name FROM event_roles WHERE youth_id = ?`,
                    [youthId]
                ).catch(() => []);
                totalShiftsServed = roleRows.length;
                for (let i = 0; i < roleRows.length; i += 1) {
                    const cat = classifyServiceRole(roleRows[i].role_name);
                    const prev = badgeCounts.get(cat.key) || { key: cat.key, label: cat.label, icon: cat.icon, count: 0 };
                    prev.count += 1;
                    badgeCounts.set(cat.key, prev);
                }
            }
            const serviceRoles = {
                totalShiftsServed,
                badges: Array.from(badgeCounts.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
            };

            // 6. FOG Equip Training
            let completedModules = 0;
            let isCertifiedFacilitator = false;

            const equipProgressTable = tableSet.has('equip_module_progress')
                ? 'equip_module_progress'
                : (tableSet.has('fog_equip_progress') ? 'fog_equip_progress' : null);
            if (equipProgressTable) {
                const epCols = await getTableColumnSet(db, equipProgressTable);
                const completeFilter = epCols.has('completed_at')
                    ? `completed_at IS NOT NULL`
                    : (epCols.has('completed') ? `completed = 1` : '1 = 1');
                const epRow = await dbGet(
                    db,
                    `SELECT COUNT(*) AS cnt FROM ${equipProgressTable} WHERE youth_id = ? AND ${completeFilter}`,
                    [youthId]
                ).catch(() => null);
                completedModules = Number(epRow && epRow.cnt) || 0;
            }

            const equipEnrollTable = tableSet.has('equip_enrollments')
                ? 'equip_enrollments'
                : (tableSet.has('fog_equip_enrollments') ? 'fog_equip_enrollments' : null);
            if (equipEnrollTable) {
                const eeCols = await getTableColumnSet(db, equipEnrollTable);
                const certParts = [];
                if (eeCols.has('certified_at')) certParts.push(`certified_at IS NOT NULL`);
                if (eeCols.has('status')) certParts.push(`LOWER(status) = 'certified'`);
                if (certParts.length > 0) {
                    const certRow = await dbGet(
                        db,
                        `SELECT COUNT(*) AS cnt FROM ${equipEnrollTable} WHERE youth_id = ? AND (${certParts.join(' OR ')})`,
                        [youthId]
                    ).catch(() => null);
                    isCertifiedFacilitator = Number(certRow && certRow.cnt) > 0;
                }
            }

            const equipTraining = {
                completedModules,
                isCertifiedFacilitator
            };

            // 7. External Activities (self-scoped) & Dynamic Categories
            const categoryRows = await dbAll(
                db,
                `SELECT id, slug, name, group_key, icon, is_external, is_active, sort_order
                 FROM koinonia_activity_categories
                 WHERE is_active = 1
                 ORDER BY sort_order ASC, id ASC`
            );
            const categories = categoryRows.map(serializeCategoryRow);

            const externalRows = await dbAll(
                db,
                `SELECT ea.id, ea.category_slug, ea.title, ea.organization, ea.activity_date,
                        ea.participation_role, ea.note, ea.verified_at, ea.created_at,
                        c.name AS category_name, c.icon AS category_icon
                 FROM koinonia_external_activities ea
                 LEFT JOIN koinonia_activity_categories c ON c.slug = ea.category_slug
                 WHERE ea.youth_id = ?
                 ORDER BY ea.activity_date DESC, ea.id DESC
                 LIMIT 50`,
                [youthId]
            );
            const externalItems = externalRows.map(serializeExternalActivityRow);
            const externalServedCount = externalItems.filter((item) => item.participationRole === 'served').length;
            const externalVerifiedCount = externalItems.filter((item) => item.isVerified).length;

            const outreachCount = eventOutreachCount + externalItems.length;

            const attendance = {
                totalEventsAttended,
                preRegCount,
                preRegAttendedCount,
                preRegRate,
                earlyBirdSeal,
                lushnessTier,
                uniqueSitesAttended,
                outreachCount
            };

            const externalActivities = {
                totalCount: externalItems.length,
                servedCount: externalServedCount,
                attendedCount: externalItems.length - externalServedCount,
                verifiedCount: externalVerifiedCount,
                items: externalItems
            };

            // 8. Derived 7-Phase Growth Milestone (Encouragement only — NEVER a holiness score)
            let derivedPhase = 1;
            if (hasFireCircle || totalEventsAttended >= 2 || activeCampfires.length + pastCampfireMemories.length >= 1) {
                derivedPhase = Math.max(derivedPhase, 2);
            }
            if (earlyBirdSeal || totalEventsAttended >= 4 || /committed/i.test(accountTier)) {
                derivedPhase = Math.max(derivedPhase, 3);
            }
            if (totalShiftsServed >= 1 || activeMinistries.length >= 1) {
                derivedPhase = Math.max(derivedPhase, 4);
            }
            if (completedModules >= 1 || isCertifiedFacilitator) {
                derivedPhase = Math.max(derivedPhase, 5);
            }
            if (isActiveServant || totalShiftsServed >= 3) {
                derivedPhase = Math.max(derivedPhase, 6);
            }
            if (outreachCount >= 1 || externalServedCount >= 1 || (isCertifiedFacilitator && hasFireCircle)) {
                derivedPhase = Math.max(derivedPhase, 7);
            }

            // Also respect completed phases in growth_phase_progress if table exists
            if (tableSet.has('growth_phase_progress') && tableSet.has('growth_journey_phases')) {
                const gpRow = await dbGet(
                    db,
                    `SELECT COUNT(*) AS completed_cnt
                     FROM growth_phase_progress
                     WHERE youth_id = ? AND LOWER(COALESCE(status, '')) = 'completed'`,
                    [youthId]
                ).catch(() => null);
                const completedPhases = Number(gpRow && gpRow.completed_cnt) || 0;
                if (completedPhases > 0) {
                    derivedPhase = Math.max(derivedPhase, Math.min(7, completedPhases + 1));
                }
            }

            const phaseInfo = GROWTH_PHASES[Math.max(0, Math.min(6, derivedPhase - 1))];
            const growthJourney = {
                phaseNumber: phaseInfo.phaseNumber,
                phaseName: phaseInfo.name,
                phases: GROWTH_PHASES,
                pastoralDisclaimer: PASTORAL_DISCLAIMER
            };

            // 9. Actionable "How to Grow & Unlock" Next Steps (2–4 items)
            const nextSteps = [];
            if (!hasFireCircle) {
                nextSteps.push({
                    id: 'join_fire_circle',
                    title: 'Join or Connect with a Fire Circle',
                    description: 'Find a warm small group for lasting friendship and light up your island Fire Circle Hearth.',
                    icon: '⭕',
                    targetTab: 'groups',
                    actionLabel: 'Explore Groups'
                });
            }
            if (!earlyBirdSeal) {
                nextSteps.push({
                    id: 'prereg_gathering',
                    title: 'Pre-Register for Next Gathering (Early Bird Seal)',
                    description: 'Pre-register ahead of time to help hospitality teams prepare and raise your golden Early Bird Pennant.',
                    icon: '📅',
                    targetTab: 'events',
                    actionLabel: 'Browse Events'
                });
            }
            nextSteps.push({
                id: 'alpha_journey',
                title: 'Explore Alpha Youth 10-Session Companion',
                description: 'Play pressure-free 3D story chapters before or after sessions to illuminate your Sanctuary Relic ring.',
                icon: '🧭',
                targetTab: 'alpha_journey',
                actionLabel: 'Open 10-Session Journey'
            });
            if (completedModules === 0 && nextSteps.length < 4) {
                nextSteps.push({
                    id: 'fog_equip',
                    title: 'Start a FOG Equip Formation Module',
                    description: 'Build confidence through self-paced leadership and facilitator training at your own rhythm.',
                    icon: '🎓',
                    targetTab: 'fog_equip',
                    actionLabel: 'Open FOG Equip'
                });
            }
            if (nextSteps.length < 4) {
                nextSteps.push({
                    id: 'external_log',
                    title: 'Log an External Youth Event or Service',
                    description: 'Joined National Youth Congress or served with a partner community? Log it to light your Outreach Beacon.',
                    icon: '🌍',
                    targetTab: 'external_log',
                    actionLabel: 'Log Activity'
                });
            }

            // 10. Screen-Time State
            const { screenTime } = await loadScreenTimeForMember(youthId, req.auth, nowTs);

            return res.status(200).json({
                ok: true,
                dateKey,
                identity: {
                    firstName,
                    displayName,
                    accountTier,
                    lifePoints
                },
                growthJourney,
                attendance,
                fireCircle,
                campfires,
                ministries,
                serviceRoles,
                equipTraining,
                externalActivities,
                nextSteps: nextSteps.slice(0, 4),
                screenTime,
                categories
            });
        } catch (err) {
            console.error('[KOINONIA] GET /mirror failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Koinonia community mirror.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/koinonia/playtime/heartbeat — Active-Play Screen-Time Tracker
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/playtime/heartbeat', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({ ok: false, error: 'A linked FOG member profile is required.' });
            }

            if (!checkHeartbeatRateLimit(youthId)) {
                return res.status(429).json({
                    ok: false,
                    error: 'Too many playtime heartbeats — please pause a moment before syncing again.'
                });
            }

            const body = (req.body && typeof req.body === 'object') ? req.body : {};
            const rawDelta = body.deltaSeconds !== undefined ? body.deltaSeconds : body.delta_seconds;
            const parsedDelta = Number(rawDelta);
            const isReadOnly = Boolean(body.readOnly === true || body.mode === 'rest');
            const clampedDelta = isReadOnly || !Number.isFinite(parsedDelta)
                ? 0
                : Math.max(0, Math.min(HEARTBEAT_MAX_DELTA_SEC, Math.floor(parsedDelta)));

            const nowTs = getNowTs();
            const dateKey = getManilaDateKey();

            const result = await withImmediateTransaction(async () => {
                const settingsRow = await ensureScreenTimeSettingsRow(db, nowTs);
                const existing = await dbGet(
                    db,
                    `SELECT active_seconds FROM koinonia_daily_playtime WHERE youth_id = ? AND play_date = ?`,
                    [youthId, dateKey]
                );
                const currentUsed = Number(existing && existing.active_seconds) || 0;
                const beforeState = computeScreenTimeState(settingsRow, currentUsed, {
                    playDate: dateKey,
                    canManageSettings: canManageKoinoniaSettings(req.auth)
                });

                // Never increment playtime while already in Starry Rest Mode or read-only mode
                if (beforeState.isRestMode || clampedDelta <= 0) {
                    return {
                        creditedSeconds: 0,
                        alreadyInRestMode: beforeState.isRestMode,
                        screenTime: beforeState
                    };
                }

                const nextUsed = currentUsed + clampedDelta;
                await dbRun(
                    db,
                    `INSERT INTO koinonia_daily_playtime (youth_id, play_date, active_seconds, last_heartbeat_at, updated_at)
                     VALUES (?, ?, ?, ?, ?)
                     ON CONFLICT(youth_id, play_date) DO UPDATE SET
                        active_seconds = excluded.active_seconds,
                        last_heartbeat_at = excluded.last_heartbeat_at,
                        updated_at = excluded.updated_at`,
                    [youthId, dateKey, nextUsed, nowTs, nowTs]
                );

                const afterState = computeScreenTimeState(settingsRow, nextUsed, {
                    playDate: dateKey,
                    canManageSettings: canManageKoinoniaSettings(req.auth)
                });

                return {
                    creditedSeconds: clampedDelta,
                    alreadyInRestMode: false,
                    screenTime: afterState
                };
            });

            return res.status(200).json({
                ok: true,
                creditedSeconds: result.creditedSeconds,
                alreadyInRestMode: result.alreadyInRestMode,
                screenTime: result.screenTime
            });
        } catch (err) {
            console.error('[KOINONIA] POST /playtime/heartbeat failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to update playtime.' });
        }
    });

    // -----------------------------------------------------------------------
    // GET /api/koinonia/settings/screentime
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/settings/screentime', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({ ok: false, error: 'A linked FOG member profile is required.' });
            }
            const nowTs = getNowTs();
            const { settingsRow, screenTime } = await loadScreenTimeForMember(youthId, req.auth, nowTs);
            return res.status(200).json({
                ok: true,
                settings: serializeScreenTimeSettingsRow(settingsRow),
                screenTime
            });
        } catch (err) {
            console.error('[KOINONIA] GET /settings/screentime failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load screen-time settings.' });
        }
    });

    // -----------------------------------------------------------------------
    // PUT /api/koinonia/settings/screentime (Leader / Admin RBAC)
    // -----------------------------------------------------------------------
    app.put('/api/koinonia/settings/screentime', requireAuth, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!canManageKoinoniaSettings(req.auth)) {
                return res.status(403).json({
                    ok: false,
                    error: 'Only authorized leaders and admins can update Koinonia screen-time settings.'
                });
            }

            const body = (req.body && typeof req.body === 'object') ? req.body : {};
            const nowTs = getNowTs();
            const currentRow = await ensureScreenTimeSettingsRow(db, nowTs);
            const current = serializeScreenTimeSettingsRow(currentRow);

            let nextEnabled = current.enabled;
            if (body.enabled !== undefined) {
                if (typeof body.enabled === 'boolean') {
                    nextEnabled = body.enabled;
                } else if (body.enabled === 0 || body.enabled === 1 || body.enabled === '0' || body.enabled === '1') {
                    nextEnabled = Number(body.enabled) === 1;
                } else {
                    return res.status(400).json({ ok: false, error: 'enabled must be a boolean or 0/1.' });
                }
            }

            let nextWeekdayMin = current.weekdayLimitMin;
            const rawWeekday = body.weekdayLimitMin !== undefined ? body.weekdayLimitMin : body.weekday_limit_min;
            if (rawWeekday !== undefined) {
                const parsed = parseStrictIntInRange(rawWeekday, SCREENTIME_MIN_LIMIT, SCREENTIME_MAX_LIMIT);
                if (parsed === null) {
                    return res.status(400).json({
                        ok: false,
                        error: `weekday_limit_min must be an integer between ${SCREENTIME_MIN_LIMIT} and ${SCREENTIME_MAX_LIMIT}.`
                    });
                }
                nextWeekdayMin = parsed;
            }

            let nextWeekendMin = current.weekendLimitMin;
            const rawWeekend = body.weekendLimitMin !== undefined ? body.weekendLimitMin : body.weekend_limit_min;
            if (rawWeekend !== undefined) {
                const parsed = parseStrictIntInRange(rawWeekend, SCREENTIME_MIN_LIMIT, SCREENTIME_MAX_LIMIT);
                if (parsed === null) {
                    return res.status(400).json({
                        ok: false,
                        error: `weekend_limit_min must be an integer between ${SCREENTIME_MIN_LIMIT} and ${SCREENTIME_MAX_LIMIT}.`
                    });
                }
                nextWeekendMin = parsed;
            }

            let nextBoostMin = current.specialBoostMin;
            const rawBoost = body.specialBoostMin !== undefined ? body.specialBoostMin : body.special_boost_min;
            if (rawBoost !== undefined) {
                const parsed = parseStrictIntInRange(rawBoost, 0, SCREENTIME_MAX_BOOST_MIN);
                if (parsed === null) {
                    return res.status(400).json({
                        ok: false,
                        error: `special_boost_min must be an integer between 0 and ${SCREENTIME_MAX_BOOST_MIN}.`
                    });
                }
                nextBoostMin = parsed;
            }

            const rawBoostLabel = body.specialBoostLabel !== undefined ? body.specialBoostLabel : body.special_boost_label;
            const nextBoostLabel = rawBoostLabel !== undefined
                ? sanitizeText(rawBoostLabel, 80)
                : current.specialBoostLabel;

            let nextBoostUntil = current.specialBoostUntil;
            const rawBoostUntil = body.specialBoostUntil !== undefined ? body.specialBoostUntil : body.special_boost_until;
            const rawBoostHours = body.specialBoostHours !== undefined ? body.specialBoostHours : body.special_boost_hours;
            if (rawBoostUntil !== undefined) {
                if (rawBoostUntil === null || String(rawBoostUntil).trim() === '') {
                    nextBoostUntil = null;
                } else {
                    const isoCandidate = String(rawBoostUntil).trim();
                    const parsedMs = Date.parse(isoCandidate);
                    if (!Number.isFinite(parsedMs)) {
                        return res.status(400).json({ ok: false, error: 'special_boost_until must be a valid ISO timestamp.' });
                    }
                    nextBoostUntil = new Date(parsedMs).toISOString();
                }
            } else if (rawBoostHours !== undefined) {
                const hrs = parseStrictIntInRange(rawBoostHours, 0, 168);
                if (hrs === null) {
                    return res.status(400).json({ ok: false, error: 'specialBoostHours must be between 0 and 168.' });
                }
                nextBoostUntil = hrs > 0 ? new Date(Date.now() + hrs * 3600 * 1000).toISOString() : null;
            }

            if (nextBoostMin === 0) {
                nextBoostUntil = null;
            }

            let nextScheduleMode = current.scheduleMode;
            const rawMode = body.scheduleMode !== undefined ? body.scheduleMode : body.schedule_mode;
            if (rawMode !== undefined) {
                const cleanMode = String(rawMode || '').trim();
                if (!SCREENTIME_ALLOWED_MODES.has(cleanMode)) {
                    return res.status(400).json({ ok: false, error: 'schedule_mode must be "daily" or "6h_window".' });
                }
                nextScheduleMode = cleanMode;
            }

            const updatedBy = parsePositiveInt(req.auth && (req.auth.userId || req.auth.youthId));
            await dbRun(
                db,
                `UPDATE koinonia_screentime_settings
                 SET enabled = ?,
                     weekday_limit_min = ?,
                     weekend_limit_min = ?,
                     special_boost_min = ?,
                     special_boost_label = ?,
                     special_boost_until = ?,
                     schedule_mode = ?,
                     updated_by = ?,
                     updated_at = ?
                 WHERE id = 1`,
                [
                    nextEnabled ? 1 : 0,
                    nextWeekdayMin,
                    nextWeekendMin,
                    nextBoostMin,
                    nextBoostLabel,
                    nextBoostUntil,
                    nextScheduleMode,
                    updatedBy,
                    nowTs
                ]
            );

            const youthId = resolveAuthenticatedYouthId(req) || 0;
            const { settingsRow, screenTime } = await loadScreenTimeForMember(youthId, req.auth, nowTs);
            const settings = serializeScreenTimeSettingsRow(settingsRow);

            if (typeof logActivity === 'function') {
                const actor = (req.auth && req.auth.username) || `user:${updatedBy || 0}`;
                logActivity(
                    actor,
                    'KOINONIA_SCREENTIME_SETTINGS',
                    `Updated Koinonia screen-time: enabled=${settings.enabled}, weekday=${settings.weekdayLimitMin}m, weekend=${settings.weekendLimitMin}m, boost=+${settings.specialBoostMin}m`
                );
            }

            return res.status(200).json({
                ok: true,
                settings,
                screenTime
            });
        } catch (err) {
            console.error('[KOINONIA] PUT /settings/screentime failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to update screen-time settings.' });
        }
    });

    // -----------------------------------------------------------------------
    // GET /api/koinonia/activities/categories
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/activities/categories', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const rows = await dbAll(
                db,
                `SELECT id, slug, name, group_key, icon, is_external, is_active, sort_order
                 FROM koinonia_activity_categories
                 WHERE is_active = 1
                 ORDER BY sort_order ASC, id ASC`
            );
            return res.status(200).json({
                ok: true,
                categories: rows.map(serializeCategoryRow),
                canManageCategories: canManageKoinoniaSettings(req.auth)
            });
        } catch (err) {
            console.error('[KOINONIA] GET /activities/categories failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load activity categories.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/koinonia/activities/categories (Leader / Admin RBAC)
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/activities/categories', requireAuth, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!canManageKoinoniaSettings(req.auth)) {
                return res.status(403).json({
                    ok: false,
                    error: 'Only authorized leaders and admins can add activity categories.'
                });
            }

            const body = (req.body && typeof req.body === 'object') ? req.body : {};
            const name = sanitizeText(body.name, 80);
            if (name.length < 2) {
                return res.status(400).json({ ok: false, error: 'Category name must be at least 2 characters.' });
            }

            const rawSlug = body.slug !== undefined && String(body.slug).trim() !== ''
                ? String(body.slug).trim().toLowerCase()
                : slugifyName(name);
            if (!SLUG_PATTERN.test(rawSlug)) {
                return res.status(400).json({
                    ok: false,
                    error: 'Category slug must be 2-49 lowercase alphanumeric, underscore, or hyphen characters.'
                });
            }

            const groupKey = String(body.groupKey !== undefined ? body.groupKey : (body.group_key || 'fellowship')).trim().toLowerCase();
            if (!ACTIVITY_GROUP_KEYS.has(groupKey)) {
                return res.status(400).json({
                    ok: false,
                    error: 'group_key must be one of gathering, formation, fellowship, service, or external.'
                });
            }

            const icon = sanitizeText(body.icon || '✨', 12) || '✨';
            const rawExternal = body.isExternal !== undefined ? body.isExternal : body.is_external;
            const isExternal = rawExternal !== undefined
                ? (rawExternal === true || rawExternal === 1 || rawExternal === '1' ? 1 : 0)
                : (groupKey === 'external' ? 1 : 0);

            const existing = await dbGet(
                db,
                `SELECT id FROM koinonia_activity_categories WHERE slug = ?`,
                [rawSlug]
            );
            if (existing) {
                return res.status(409).json({ ok: false, error: 'An activity category with this slug already exists.' });
            }

            const maxRow = await dbGet(
                db,
                `SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM koinonia_activity_categories`
            );
            const sortOrder = (Number(maxRow && maxRow.max_sort) || 0) + 1;
            const createdBy = parsePositiveInt(req.auth && (req.auth.userId || req.auth.youthId));
            const nowTs = getNowTs();

            const insertRes = await dbRun(
                db,
                `INSERT INTO koinonia_activity_categories (
                    slug, name, group_key, icon, is_external, is_active, sort_order, created_by, created_at
                ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`,
                [rawSlug, name, groupKey, icon, isExternal, sortOrder, createdBy, nowTs]
            );

            const createdRow = await dbGet(
                db,
                `SELECT id, slug, name, group_key, icon, is_external, is_active, sort_order
                 FROM koinonia_activity_categories
                 WHERE id = ?`,
                [insertRes.lastID]
            );

            if (typeof logActivity === 'function') {
                const actor = (req.auth && req.auth.username) || `user:${createdBy || 0}`;
                logActivity(actor, 'KOINONIA_CATEGORY_CREATE', `Added Koinonia activity category "${name}" (${rawSlug})`);
            }

            return res.status(201).json({
                ok: true,
                category: serializeCategoryRow(createdRow)
            });
        } catch (err) {
            console.error('[KOINONIA] POST /activities/categories failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to create activity category.' });
        }
    });

    // -----------------------------------------------------------------------
    // GET /api/koinonia/activities/external (Self-Scoped)
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/activities/external', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({ ok: false, error: 'A linked FOG member profile is required.' });
            }

            const dateKey = getManilaDateKey();
            const rows = await dbAll(
                db,
                `SELECT ea.id, ea.category_slug, ea.title, ea.organization, ea.activity_date,
                        ea.participation_role, ea.note, ea.verified_at, ea.created_at,
                        c.name AS category_name, c.icon AS category_icon
                 FROM koinonia_external_activities ea
                 LEFT JOIN koinonia_activity_categories c ON c.slug = ea.category_slug
                 WHERE ea.youth_id = ?
                 ORDER BY ea.activity_date DESC, ea.id DESC
                 LIMIT 50`,
                [youthId]
            );

            const todayCountRow = await dbGet(
                db,
                `SELECT COUNT(*) AS cnt
                 FROM koinonia_external_activities
                 WHERE youth_id = ? AND substr(created_at, 1, 10) = ?`,
                [youthId, dateKey]
            );
            const dailyLogCount = Number(todayCountRow && todayCountRow.cnt) || 0;

            return res.status(200).json({
                ok: true,
                activities: rows.map(serializeExternalActivityRow),
                dailyLogCount,
                dailyCap: EXTERNAL_ACTIVITY_DAILY_CAP,
                remainingToday: Math.max(0, EXTERNAL_ACTIVITY_DAILY_CAP - dailyLogCount)
            });
        } catch (err) {
            console.error('[KOINONIA] GET /activities/external failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load external activities.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/koinonia/activities/external (Self-Scoped, Idempotent, 5/day Cap)
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/activities/external', requireAuth, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({ ok: false, error: 'A linked FOG member profile is required.' });
            }

            const body = (req.body && typeof req.body === 'object') ? req.body : {};
            const categorySlug = String(
                body.categorySlug !== undefined ? body.categorySlug : (body.category_slug || 'external_gathering')
            ).trim().toLowerCase();
            const title = sanitizeText(body.title, 120);
            const organization = sanitizeText(body.organization, 120);
            const dateKey = getManilaDateKey();
            const rawDate = body.activityDate !== undefined ? body.activityDate : body.activity_date;
            const activityDate = rawDate !== undefined && String(rawDate).trim() !== ''
                ? String(rawDate).trim()
                : dateKey;
            const participationRole = String(
                body.participationRole !== undefined ? body.participationRole : (body.participation_role || 'attended')
            ).trim().toLowerCase();
            const note = sanitizeText(body.note, 240);

            if (title.length < 2) {
                return res.status(400).json({ ok: false, error: 'Activity title must be between 2 and 120 characters.' });
            }
            if (organization.length < 2) {
                return res.status(400).json({ ok: false, error: 'Organization or host community must be between 2 and 120 characters.' });
            }
            if (!DATE_KEY_PATTERN.test(activityDate)) {
                return res.status(400).json({ ok: false, error: 'activity_date must use YYYY-MM-DD format.' });
            }
            if (!EXTERNAL_PARTICIPATION_ROLES.has(participationRole)) {
                return res.status(400).json({ ok: false, error: 'participation_role must be "attended" or "served".' });
            }

            const catRow = await dbGet(
                db,
                `SELECT slug, name, icon FROM koinonia_activity_categories WHERE slug = ? AND is_active = 1`,
                [categorySlug]
            );
            if (!catRow) {
                return res.status(400).json({ ok: false, error: 'Please select a valid active activity category.' });
            }

            const nowTs = getNowTs();

            const result = await withImmediateTransaction(async () => {
                const todayCountRow = await dbGet(
                    db,
                    `SELECT COUNT(*) AS cnt
                     FROM koinonia_external_activities
                     WHERE youth_id = ? AND substr(created_at, 1, 10) = ?`,
                    [youthId, dateKey]
                );
                const todayCount = Number(todayCountRow && todayCountRow.cnt) || 0;
                if (todayCount >= EXTERNAL_ACTIVITY_DAILY_CAP) {
                    return { capped: true, todayCount };
                }

                const ins = await dbRun(
                    db,
                    `INSERT INTO koinonia_external_activities (
                        youth_id, category_slug, title, organization, activity_date,
                        participation_role, note, verified_by, verified_at, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)`,
                    [youthId, catRow.slug, title, organization, activityDate, participationRole, note || null, nowTs]
                );

                // Award +10 Living Water & +10 Ember Sparks WITHOUT inflating daily Life Points caps
                const profile = await ensureEmberHavenProfileRow(db, youthId, nowTs);
                const nextWater = (Number(profile && profile.living_water) || 0) + EXTERNAL_ACTIVITY_WATER_REWARD;
                const nextSparks = (Number(profile && profile.ember_sparks) || 0) + EXTERNAL_ACTIVITY_SPARKS_REWARD;
                const nextLantern = computeLanternLevel(nextSparks);

                await dbRun(
                    db,
                    `UPDATE ember_haven_profiles
                     SET living_water = ?,
                         ember_sparks = ?,
                         lantern_level = ?,
                         updated_at = ?
                     WHERE youth_id = ?`,
                    [nextWater, nextSparks, nextLantern, nowTs, youthId]
                );

                const createdRow = await dbGet(
                    db,
                    `SELECT ea.id, ea.category_slug, ea.title, ea.organization, ea.activity_date,
                            ea.participation_role, ea.note, ea.verified_at, ea.created_at,
                            c.name AS category_name, c.icon AS category_icon
                     FROM koinonia_external_activities ea
                     LEFT JOIN koinonia_activity_categories c ON c.slug = ea.category_slug
                     WHERE ea.id = ?`,
                    [ins.lastID]
                );

                return {
                    capped: false,
                    todayCount: todayCount + 1,
                    activity: serializeExternalActivityRow(createdRow),
                    profileTotals: {
                        livingWater: nextWater,
                        emberSparks: nextSparks,
                        lanternLevel: nextLantern
                    }
                };
            });

            if (result.capped) {
                return res.status(429).json({
                    ok: false,
                    error: `You can log up to ${EXTERNAL_ACTIVITY_DAILY_CAP} external activities per day.`
                });
            }

            return res.status(201).json({
                ok: true,
                activity: result.activity,
                rewards: {
                    livingWater: EXTERNAL_ACTIVITY_WATER_REWARD,
                    emberSparks: EXTERNAL_ACTIVITY_SPARKS_REWARD,
                    lifePoints: 0
                },
                profileTotals: result.profileTotals,
                dailyLogCount: result.todayCount,
                dailyCap: EXTERNAL_ACTIVITY_DAILY_CAP,
                remainingToday: Math.max(0, EXTERNAL_ACTIVITY_DAILY_CAP - result.todayCount)
            });
        } catch (err) {
            console.error('[KOINONIA] POST /activities/external failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to log external activity.' });
        }
    });

    // -----------------------------------------------------------------------
    // PUT /api/koinonia/activities/external/:id/verify (Leader / Admin RBAC)
    // -----------------------------------------------------------------------
    app.put('/api/koinonia/activities/external/:id/verify', requireAuth, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!canManageKoinoniaSettings(req.auth)) {
                return res.status(403).json({
                    ok: false,
                    error: 'Only authorized leaders and admins can verify external activities.'
                });
            }

            const activityId = parsePositiveInt(req.params && req.params.id);
            if (!activityId) {
                return res.status(400).json({ ok: false, error: 'Invalid external activity ID.' });
            }

            const existing = await dbGet(
                db,
                `SELECT id FROM koinonia_external_activities WHERE id = ?`,
                [activityId]
            );
            if (!existing) {
                return res.status(404).json({ ok: false, error: 'External activity record not found.' });
            }

            const verifiedBy = parsePositiveInt(req.auth && (req.auth.userId || req.auth.youthId));
            const nowTs = getNowTs();

            await dbRun(
                db,
                `UPDATE koinonia_external_activities
                 SET verified_by = ?, verified_at = ?
                 WHERE id = ?`,
                [verifiedBy, nowTs, activityId]
            );

            const updatedRow = await dbGet(
                db,
                `SELECT ea.id, ea.category_slug, ea.title, ea.organization, ea.activity_date,
                        ea.participation_role, ea.note, ea.verified_at, ea.created_at,
                        c.name AS category_name, c.icon AS category_icon
                 FROM koinonia_external_activities ea
                 LEFT JOIN koinonia_activity_categories c ON c.slug = ea.category_slug
                 WHERE ea.id = ?`,
                [activityId]
            );

            if (typeof logActivity === 'function') {
                const actor = (req.auth && req.auth.username) || `user:${verifiedBy || 0}`;
                logActivity(actor, 'KOINONIA_EXTERNAL_VERIFY', `Verified external activity #${activityId}`);
            }

            return res.status(200).json({
                ok: true,
                activity: serializeExternalActivityRow(updatedRow)
            });
        } catch (err) {
            console.error('[KOINONIA] PUT /activities/external/:id/verify failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to verify external activity.' });
        }
    });
}

module.exports = {
    mountKoinoniaRoutes,
    PASTORAL_DISCLAIMER,
    MINISTRY_OPTIONAL_NOTE,
    CAMPFIRE_MEMORY_NOTE
};
