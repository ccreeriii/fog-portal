'use strict';

const {
    VALID_CARE_STATUSES,
    VALID_TOUCHPOINT_CHANNELS,
    VALID_ENERGY_LEVELS,
    getManilaTimestampString
} = require('../lib/embercare-roles-schema');
const { loadMemberFormParticipations } = require('../lib/form-participations');

const CARE_STATUS_SET = new Set(VALID_CARE_STATUSES);
const TOUCHPOINT_CHANNEL_SET = new Set(VALID_TOUCHPOINT_CHANNELS);
const ENERGY_LEVEL_SET = new Set(VALID_ENERGY_LEVELS);
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const VALID_SCOPE_SOURCES = Object.freeze([
    'all',
    'fire_circle',
    'campfire',
    'ministry',
    'assigned'
]);
const SCOPE_SOURCE_SET = new Set(VALID_SCOPE_SOURCES);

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

function safeParseJson(raw, fallback = null) {
    if (typeof raw !== 'string') return fallback;
    try {
        return JSON.parse(raw);
    } catch {
        return fallback;
    }
}

function pad2(n) {
    return String(n).padStart(2, '0');
}

function isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function getManilaTodayYmd(nowDate = new Date()) {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Manila',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(nowDate);
    const map = {};
    for (const p of parts) {
        if (p.type !== 'literal') map[p.type] = p.value;
    }
    return `${map.year}-${map.month}-${map.day}`;
}

function parseYmdDate(raw) {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const check = new Date(Date.UTC(year, month - 1, day));
    if (
        check.getUTCFullYear() !== year ||
        check.getUTCMonth() !== month - 1 ||
        check.getUTCDate() !== day
    ) {
        return null;
    }
    return {
        year,
        month,
        day,
        ymd: `${year}-${pad2(month)}-${pad2(day)}`,
        utcMs: Date.UTC(year, month - 1, day)
    };
}

function addDaysYmd(ymd, deltaDays) {
    const parsed = parseYmdDate(ymd);
    if (!parsed) return null;
    const target = new Date(parsed.utcMs + deltaDays * MS_PER_DAY);
    return `${target.getUTCFullYear()}-${pad2(target.getUTCMonth() + 1)}-${pad2(target.getUTCDate())}`;
}

function computeDaysAbsent(lastEventDateStr, todayYmd) {
    const lastParsed = parseYmdDate(lastEventDateStr);
    const todayParsed = parseYmdDate(todayYmd);
    if (!lastParsed || !todayParsed) return null;
    const diff = Math.floor((todayParsed.utcMs - lastParsed.utcMs) / MS_PER_DAY);
    return diff < 0 ? 0 : diff;
}

function computeDriftTier(daysAbsent) {
    if (daysAbsent == null || daysAbsent < 14) return 'active';
    if (daysAbsent >= 60) return 'red';
    if (daysAbsent >= 28) return 'orange';
    return 'yellow';
}

function parseBirthdayParts(rawBirthday) {
    if (typeof rawBirthday !== 'string') return null;
    const trimmed = rawBirthday.trim();
    if (!trimmed) return null;

    // 1. ISO YYYY-MM-DD (or YYYY/MM/DD)
    let m = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (m) {
        const year = Number(m[1]);
        const month = Number(m[2]);
        const day = Number(m[3]);
        if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
            return { birthYear: year >= 1900 && year <= 2100 ? year : null, month, day };
        }
    }

    // 2. MM/DD/YYYY or MM-DD-YYYY
    m = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (m) {
        const month = Number(m[1]);
        const day = Number(m[2]);
        const year = Number(m[3]);
        if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
            return { birthYear: year >= 1900 && year <= 2100 ? year : null, month, day };
        }
    }

    // 3. MM-DD or MM/DD (no year)
    m = trimmed.match(/^(\d{1,2})[-/](\d{1,2})$/);
    if (m) {
        const month = Number(m[1]);
        const day = Number(m[2]);
        if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
            return { birthYear: null, month, day };
        }
    }

    // 4. Natural date string fallback (e.g. "Jan 5, 2006")
    const parsedTs = Date.parse(trimmed);
    if (Number.isFinite(parsedTs)) {
        const d = new Date(parsedTs);
        const year = d.getUTCFullYear();
        return {
            birthYear: year >= 1900 && year <= 2100 ? year : null,
            month: d.getUTCMonth() + 1,
            day: d.getUTCDate()
        };
    }

    return null;
}

function computeUpcomingBirthday(rawBirthday, todayYmd, maxWindowDays = 14) {
    const today = parseYmdDate(todayYmd);
    const bday = parseBirthdayParts(rawBirthday);
    if (!today || !bday) return null;

    const candidateYears = [today.year, today.year + 1];
    let best = null;

    for (const cy of candidateYears) {
        let candDay = bday.day;
        if (bday.month === 2 && bday.day === 29 && !isLeapYear(cy)) {
            candDay = 28;
        }
        const check = new Date(Date.UTC(cy, bday.month - 1, candDay));
        if (check.getUTCMonth() !== bday.month - 1) continue;
        const delta = Math.round((check.getTime() - today.utcMs) / MS_PER_DAY);
        if (delta >= 0 && delta <= maxWindowDays) {
            if (!best || delta < best.days_until) {
                const turningAge =
                    bday.birthYear !== null && cy >= bday.birthYear && cy - bday.birthYear <= 120
                        ? cy - bday.birthYear
                        : null;
                best = {
                    birthday_mmdd: `${pad2(bday.month)}-${pad2(bday.day)}`,
                    days_until: delta,
                    turning_age: turningAge
                };
            }
        }
    }

    return best;
}

function getAgeBracket(ageVal) {
    const age = Number(ageVal);
    if (!Number.isFinite(age) || age <= 0) return 'Unspecified';
    if (age <= 12) return 'Mini (≤12)';
    if (age <= 15) return 'Junior High (13–15)';
    if (age <= 18) return 'Senior High (16–18)';
    if (age <= 22) return 'College / YA (19–22)';
    return 'Young Adult (23+)';
}

function neutralizeCsvCell(value) {
    let str = value == null ? '' : String(value);
    if (/^[\s]*[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
    }
    if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

function sanitizeTags(rawTags) {
    if (!Array.isArray(rawTags)) return [];
    const seen = new Set();
    const clean = [];
    for (const item of rawTags) {
        if (typeof item !== 'string') continue;
        const trimmed = item.trim().slice(0, 40);
        if (!trimmed) continue;
        const lower = trimmed.toLowerCase();
        if (seen.has(lower)) continue;
        seen.add(lower);
        clean.push(trimmed);
        if (clean.length >= 10) break;
    }
    return clean;
}

function mountEmberCareRoutes(app, deps) {
    const {
        db,
        authorizeRequest,
        authorizationHasPermission,
        isStrongAdmin,
        getCanonicalAuditActor,
        getCanonicalDisplayActor,
        getManilaTime,
        logActivity,
        getNow
    } = deps;

    const withImmediateTransaction = createTransactionRunner(db);
    const nowDateFn = typeof getNow === 'function' ? getNow : () => new Date();
    const manilaTimestampFn = typeof getManilaTime === 'function'
        ? getManilaTime
        : () => getManilaTimestampString(nowDateFn());

    function isShepherdLead(auth) {
        return Boolean(
            isStrongAdmin(auth) ||
            authorizationHasPermission(auth, 'access_shepherd_lead')
        );
    }

    function canLogCampfireSession(auth) {
        return Boolean(
            isShepherdLead(auth) ||
            authorizationHasPermission(auth, 'access_facilitator_care')
        );
    }

    async function hasDynamicFacilitationScope(youthId) {
        const yid = parsePositiveInt(youthId);
        if (!yid) return false;
        const sgRow = await dbGet(
            db,
            `SELECT id
             FROM small_groups
             WHERE leader_id = ? OR co_leader_id = ?
             LIMIT 1`,
            [yid, yid]
        );
        if (sgRow) return true;
        const cfRow = await dbGet(
            db,
            `SELECT id
             FROM embercare_campfire_sessions
             WHERE facilitator_youth_id = ? OR co_facilitator_youth_id = ?
             LIMIT 1`,
            [yid, yid]
        );
        return Boolean(cfRow);
    }

    async function canAccessEmberCare(auth) {
        if (isShepherdLead(auth)) return true;
        if (authorizationHasPermission(auth, 'access_ministry_care')) return true;
        if (authorizationHasPermission(auth, 'access_facilitator_care')) return true;
        return hasDynamicFacilitationScope(auth && auth.youthId);
    }

    async function canSubmitLeaderPulse(auth) {
        if (
            isShepherdLead(auth) ||
            authorizationHasPermission(auth, 'access_ministry_care') ||
            authorizationHasPermission(auth, 'access_facilitator_care') ||
            authorizationHasPermission(auth, 'access_facilitator_trainee')
        ) {
            return true;
        }
        return hasDynamicFacilitationScope(auth && auth.youthId);
    }

    async function resolveCallerScope(auth) {
        if (isShepherdLead(auth)) {
            return {
                roleScope: 'lead',
                isLead: true,
                isMinistryHead: false,
                isFacilitator: false,
                canLogCampfire: true,
                allowedYouthIds: null, // unrestricted flock
                ownedGroupIds: null,
                facilitatedCampfireSessionIds: null,
                allowedMinistryIds: null
            };
        }

        const callerUserId = parsePositiveInt(auth && auth.userId);
        const callerYouthId = parsePositiveInt(auth && auth.youthId);
        const hasMinistryPerm = Boolean(authorizationHasPermission(auth, 'access_ministry_care'));
        const hasFacilitatorPerm = Boolean(authorizationHasPermission(auth, 'access_facilitator_care'));

        const ownedGroupIds = new Set();
        const facilitatedCampfireSessionIds = new Set();
        const allowedMinistryIds = new Set();
        const allowedYouthIds = new Set();

        // 1. Fixed Fire Circles & Campfire small_groups (leader_id, co_leader_id, or approved Admin)
        if (callerYouthId) {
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
            for (const row of ownedGroups) {
                const gid = parsePositiveInt(row.id);
                if (gid) ownedGroupIds.add(gid);
            }

            // 2. Dynamic Campfire sessions facilitated or co-facilitated by caller
            const cfSessions = await dbAll(
                db,
                `SELECT id
                 FROM embercare_campfire_sessions
                 WHERE facilitator_youth_id = ?
                    OR co_facilitator_youth_id = ?`,
                [callerYouthId, callerYouthId]
            );
            for (const row of cfSessions) {
                const sid = parsePositiveInt(row.id);
                if (sid) facilitatedCampfireSessionIds.add(sid);
            }
        }

        // 3. Ministry Head scopes (access_ministry_care): explicit overrides UNION own ministry_members
        if (hasMinistryPerm) {
            if (callerUserId) {
                const overrideRows = await dbAll(
                    db,
                    `SELECT ministry_id
                     FROM embercare_ministry_scopes
                     WHERE user_id = ?`,
                    [callerUserId]
                );
                for (const row of overrideRows) {
                    const mid = parsePositiveInt(row.ministry_id);
                    if (mid) allowedMinistryIds.add(mid);
                }
            }
            if (callerYouthId) {
                const myMinistryRows = await dbAll(
                    db,
                    `SELECT ministry_id
                     FROM ministry_members
                     WHERE youth_id = ?
                       AND LOWER(COALESCE(role, '')) != 'applicant'`,
                    [callerYouthId]
                );
                for (const row of myMinistryRows) {
                    const mid = parsePositiveInt(row.ministry_id);
                    if (mid) allowedMinistryIds.add(mid);
                }
            }
        }

        const isMinistryHead = hasMinistryPerm;
        const isFacilitator = Boolean(
            hasFacilitatorPerm ||
            ownedGroupIds.size > 0 ||
            facilitatedCampfireSessionIds.size > 0
        );

        // Resolve allowed youth IDs cleanly as union of caller's active scopes
        if (ownedGroupIds.size > 0) {
            const placeholders = Array.from(ownedGroupIds).map(() => '?').join(', ');
            const groupMembers = await dbAll(
                db,
                `SELECT DISTINCT youth_id
                 FROM small_group_members
                 WHERE group_id IN (${placeholders})
                   AND COALESCE(status, 'Approved') = 'Approved'`,
                Array.from(ownedGroupIds)
            );
            for (const row of groupMembers) {
                const yid = parsePositiveInt(row.youth_id);
                if (yid) allowedYouthIds.add(yid);
            }
        }

        if (facilitatedCampfireSessionIds.size > 0) {
            const placeholders = Array.from(facilitatedCampfireSessionIds).map(() => '?').join(', ');
            const cfMembers = await dbAll(
                db,
                `SELECT DISTINCT youth_id
                 FROM embercare_campfire_members
                 WHERE session_id IN (${placeholders})`,
                Array.from(facilitatedCampfireSessionIds)
            );
            for (const row of cfMembers) {
                const yid = parsePositiveInt(row.youth_id);
                if (yid) allowedYouthIds.add(yid);
            }
        }

        if (allowedMinistryIds.size > 0) {
            const placeholders = Array.from(allowedMinistryIds).map(() => '?').join(', ');
            const minMembers = await dbAll(
                db,
                `SELECT DISTINCT youth_id
                 FROM ministry_members
                 WHERE ministry_id IN (${placeholders})
                   AND LOWER(COALESCE(role, '')) != 'applicant'`,
                Array.from(allowedMinistryIds)
            );
            for (const row of minMembers) {
                const yid = parsePositiveInt(row.youth_id);
                if (yid) allowedYouthIds.add(yid);
            }
        }

        if (isFacilitator && callerYouthId) {
            const assignedProfiles = await dbAll(
                db,
                `SELECT youth_id
                 FROM embercare_profiles
                 WHERE assigned_shepherd_youth_id = ?`,
                [callerYouthId]
            );
            for (const row of assignedProfiles) {
                const yid = parsePositiveInt(row.youth_id);
                if (yid) allowedYouthIds.add(yid);
            }
        }

        const roleScope = isMinistryHead && isFacilitator
            ? 'multi'
            : isMinistryHead
                ? 'ministry'
                : 'facilitator';

        return {
            roleScope,
            isLead: false,
            isMinistryHead,
            isFacilitator,
            canLogCampfire: hasFacilitatorPerm,
            allowedYouthIds,
            ownedGroupIds,
            facilitatedCampfireSessionIds,
            allowedMinistryIds
        };
    }

    function isYouthInScope(scope, youthId) {
        if (scope.isLead) return true;
        return Boolean(scope.allowedYouthIds && scope.allowedYouthIds.has(youthId));
    }

    async function loadEquipTrainingMap(singleYouthId = null) {
        const trainingByYouth = new Map();
        const tables = await dbAll(
            db,
            `SELECT name
             FROM sqlite_master
             WHERE type = 'table'
               AND name IN ('equip_courses', 'equip_modules', 'equip_enrollments', 'equip_module_progress')`
        );
        if (tables.length < 4) {
            return trainingByYouth;
        }

        const [moduleCountRows, completedRows, enrollmentRows] = await Promise.all([
            dbAll(
                db,
                `SELECT course_id, COUNT(*) AS total_modules
                 FROM equip_modules
                 GROUP BY course_id`
            ),
            singleYouthId
                ? dbAll(
                    db,
                    `SELECT course_id, youth_id, COUNT(*) AS completed_modules
                     FROM equip_module_progress
                     WHERE completed_at IS NOT NULL
                       AND youth_id = ?
                     GROUP BY course_id, youth_id`,
                    [singleYouthId]
                )
                : dbAll(
                    db,
                    `SELECT course_id, youth_id, COUNT(*) AS completed_modules
                     FROM equip_module_progress
                     WHERE completed_at IS NOT NULL
                     GROUP BY course_id, youth_id`
                ),
            singleYouthId
                ? dbAll(
                    db,
                    `SELECT
                        e.id,
                        e.course_id,
                        e.youth_id,
                        e.status,
                        e.certified_at,
                        e.updated_at,
                        c.title AS course_title,
                        c.track_type
                     FROM equip_enrollments e
                     JOIN equip_courses c ON c.id = e.course_id
                     WHERE e.youth_id = ?
                     ORDER BY
                        CASE WHEN c.track_type IN ('new_facilitator', 'returning_facilitator') THEN 0 ELSE 1 END ASC,
                        CASE WHEN e.certified_at IS NOT NULL OR e.status = 'completed' THEN 0
                             WHEN e.status = 'in_progress' THEN 1
                             ELSE 2 END ASC,
                        e.updated_at DESC,
                        e.id DESC`,
                    [singleYouthId]
                )
                : dbAll(
                    db,
                    `SELECT
                        e.id,
                        e.course_id,
                        e.youth_id,
                        e.status,
                        e.certified_at,
                        e.updated_at,
                        c.title AS course_title,
                        c.track_type
                     FROM equip_enrollments e
                     JOIN equip_courses c ON c.id = e.course_id
                     ORDER BY
                        CASE WHEN c.track_type IN ('new_facilitator', 'returning_facilitator') THEN 0 ELSE 1 END ASC,
                        CASE WHEN e.certified_at IS NOT NULL OR e.status = 'completed' THEN 0
                             WHEN e.status = 'in_progress' THEN 1
                             ELSE 2 END ASC,
                        e.updated_at DESC,
                        e.id DESC`
                )
        ]);

        const totalByCourse = new Map();
        for (const row of moduleCountRows) {
            const cid = parsePositiveInt(row.course_id);
            if (cid) totalByCourse.set(cid, Number(row.total_modules || 0));
        }

        const doneByPair = new Map();
        for (const row of completedRows) {
            const cid = parsePositiveInt(row.course_id);
            const yid = parsePositiveInt(row.youth_id);
            if (cid && yid) doneByPair.set(`${cid}:${yid}`, Number(row.completed_modules || 0));
        }

        for (const row of enrollmentRows) {
            const yid = parsePositiveInt(row.youth_id);
            const cid = parsePositiveInt(row.course_id);
            if (!yid || !cid || trainingByYouth.has(yid)) continue;

            const totalModules = totalByCourse.get(cid) || 0;
            const rawDone = doneByPair.get(`${cid}:${yid}`) || 0;
            const modulesCompleted = totalModules > 0 ? Math.min(totalModules, rawDone) : rawDone;
            const isCompleted = row.status === 'completed' || Boolean(row.certified_at);
            const completionPct = isCompleted
                ? 100
                : (totalModules > 0 ? Math.min(100, Math.round((modulesCompleted / totalModules) * 100)) : 0);

            trainingByYouth.set(yid, {
                enrolled: true,
                course_id: cid,
                course_title: row.course_title || 'FOG Equip Track',
                track_type: row.track_type || 'general',
                status: isCompleted ? 'completed' : (row.status || 'enrolled'),
                modules_completed: isCompleted && totalModules > 0 ? totalModules : modulesCompleted,
                total_modules: totalModules,
                completion_pct: completionPct,
                certified_at: row.certified_at || null
            });
        }

        return trainingByYouth;
    }

    function buildScopeSourcesForMember({
        scope,
        callerYouthId,
        groups = [],
        campfireSessions = [],
        ministries = [],
        assignedShepherdId = null,
        assignedShepherdName = null
    }) {
        const sources = [];
        const seen = new Set();
        const pushUnique = (item) => {
            const key = `${item.type}|${String(item.label || '').toLowerCase()}|${item.date || ''}`;
            if (seen.has(key)) return;
            seen.add(key);
            sources.push(item);
        };

        for (const g of groups) {
            const gid = parsePositiveInt(g.id);
            if (!gid) continue;
            if (!scope.isLead && !(scope.ownedGroupIds && scope.ownedGroupIds.has(gid))) continue;
            const gType = String(g.group_type || '').trim().toLowerCase() === 'campfire'
                ? 'campfire'
                : 'fire_circle';
            pushUnique({
                type: gType,
                label: g.name || `Group #${gid}`
            });
        }

        for (const cf of campfireSessions) {
            const sid = parsePositiveInt(cf.session_id || cf.id);
            if (!sid) continue;
            if (!scope.isLead && !(scope.facilitatedCampfireSessionIds && scope.facilitatedCampfireSessionIds.has(sid))) {
                continue;
            }
            pushUnique({
                type: 'campfire',
                label: cf.title || `Campfire #${sid}`,
                date: cf.session_date || undefined
            });
        }

        for (const mi of ministries) {
            const mid = parsePositiveInt(mi.ministry_id || mi.id);
            if (!mid) continue;
            if (!scope.isLead && !(scope.allowedMinistryIds && scope.allowedMinistryIds.has(mid))) {
                continue;
            }
            pushUnique({
                type: 'ministry',
                label: mi.name || mi.ministry_name || `Ministry #${mid}`
            });
        }

        if (assignedShepherdId) {
            if (scope.isLead) {
                pushUnique({
                    type: 'assigned',
                    label: assignedShepherdName ? `Assigned: ${assignedShepherdName}` : 'Assigned'
                });
            } else if (callerYouthId && assignedShepherdId === callerYouthId) {
                pushUnique({
                    type: 'assigned',
                    label: 'Assigned'
                });
            }
        }

        return sources;
    }

    async function buildDashboardDataset(auth, query = {}) {
        const scope = await resolveCallerScope(auth);
        const todayYmd = getManilaTodayYmd(nowDateFn());
        const plus7Ymd = addDaysYmd(todayYmd, 7);

        const windowFilter = typeof query.window === 'string'
            ? query.window.trim().toLowerCase()
            : '14';
        const searchTerm = typeof query.search === 'string'
            ? query.search.trim().toLowerCase()
            : '';
        const statusFilter = typeof query.status === 'string'
            ? query.status.trim().toLowerCase()
            : '';
        const groupIdFilter = parsePositiveInt(query.group_id);
        const rawSourceFilter = typeof query.source === 'string'
            ? query.source.trim().toLowerCase()
            : 'all';
        const sourceFilter = SCOPE_SOURCE_SET.has(rawSourceFilter) ? rawSourceFilter : 'all';

        const rawIncludeGuests = query.include_visiting_guests;
        const includeVisitingGuestsFlag = (
            rawIncludeGuests === true ||
            rawIncludeGuests === 1 ||
            String(rawIncludeGuests || '').trim().toLowerCase() === '1' ||
            String(rawIncludeGuests || '').trim().toLowerCase() === 'true'
        );

        const rawAffiliationFilter = typeof query.affiliation_type === 'string'
            ? query.affiliation_type.trim().toLowerCase()
            : '';
        const validAffiliations = new Set(['fog_member', 'exploring', 'guest_other_community', 'unspecified']);
        const affiliationFilter = validAffiliations.has(rawAffiliationFilter) ? rawAffiliationFilter : '';
        const effectiveIncludeVisitingGuests = includeVisitingGuestsFlag || affiliationFilter === 'guest_other_community';

        const rawHomeSiteFilter = typeof query.home_site_id === 'string'
            ? query.home_site_id.trim().toLowerCase()
            : (query.home_site_id != null ? String(query.home_site_id).trim().toLowerCase() : '');
        const homeSiteIdNum = parsePositiveInt(rawHomeSiteFilter);
        const homeSiteFilterMode = homeSiteIdNum
            ? 'id'
            : (rawHomeSiteFilter === 'other' || rawHomeSiteFilter === 'unspecified' ? rawHomeSiteFilter : '');

        const rawAttendedSiteFilter = typeof query.attended_site_id === 'string'
            ? query.attended_site_id.trim().toLowerCase()
            : (query.attended_site_id != null ? String(query.attended_site_id).trim().toLowerCase() : '');
        const attendedSiteIdNum = parsePositiveInt(rawAttendedSiteFilter);
        const attendedSiteFilterMode = attendedSiteIdNum
            ? 'id'
            : (rawAttendedSiteFilter === 'other' ? 'other' : '');

        const scopeMeta = {
            is_lead: scope.isLead,
            is_ministry_head: scope.isMinistryHead,
            is_facilitator: scope.isFacilitator
        };

        if (groupIdFilter && !scope.isLead && !(scope.ownedGroupIds && scope.ownedGroupIds.has(groupIdFilter))) {
            return {
                role_scope: scope.roleScope,
                scopes: scopeMeta,
                can_log_campfire: scope.canLogCampfire,
                as_of_date: todayYmd,
                include_visiting_guests: effectiveIncludeVisitingGuests,
                excluded_visiting_guests_count: 0,
                excluded_visiting_guests_drift: 0,
                excluded_visiting_guests_first_timers: 0,
                kpis: {
                    drift_14_27: 0,
                    drift_28_59: 0,
                    drift_60_plus: 0,
                    first_timers_30d: 0,
                    overdue_followups: 0,
                    upcoming_birthdays: 0
                },
                drift_radar: [],
                first_timers: [],
                follow_ups: [],
                upcoming_birthdays: [],
                shepherds: [],
                groups: [],
                ministries: [],
                sites: []
            };
        }

        const [
            youthRows,
            attendanceRows,
            profileRows,
            noteStatsRows,
            groupRows,
            groupMemberRows,
            campfireMemberRows,
            ministryRows,
            ministryMemberRows,
            shepherdCandidates,
            equipTrainingByYouth,
            activeSites
        ] = await Promise.all([
            dbAll(
                db,
                `SELECT y.id, y.name, y.age, y.birthday, y.profile_picture,
                        y.affiliation_type, y.home_community_name,
                        y.home_site_id, y.home_site_other,
                        hs.name AS home_site_name, hs.area AS home_site_area
                 FROM youth y
                 LEFT JOIN sites hs ON hs.id = y.home_site_id
                 ORDER BY y.name ASC`
            ),
            dbAll(
                db,
                `SELECT
                    a.youth_id,
                    a.event_id,
                    a.checked_in_at,
                    e.name AS event_name,
                    e.site_id AS event_site_id,
                    e.site_other AS event_site_other,
                    es.name AS event_site_name,
                    COALESCE(NULLIF(TRIM(e.event_date), ''), SUBSTR(a.checked_in_at, 1, 10)) AS eff_date
                 FROM attendance a
                 LEFT JOIN events e ON e.id = a.event_id
                 LEFT JOIN sites es ON es.id = e.site_id
                 ORDER BY eff_date DESC, a.checked_in_at DESC, a.id DESC`
            ),
            dbAll(
                db,
                `SELECT
                    p.youth_id,
                    p.care_status,
                    p.assigned_shepherd_youth_id,
                    p.next_checkin_date,
                    p.tags_json,
                    p.updated_by,
                    p.updated_at,
                    sy.name AS assigned_shepherd_name
                 FROM embercare_profiles p
                 LEFT JOIN youth sy ON sy.id = p.assigned_shepherd_youth_id`
            ),
            dbAll(
                db,
                scope.isLead
                    ? `SELECT youth_id, COUNT(*) AS note_count, MAX(created_at) AS last_note_at
                       FROM embercare_notes
                       GROUP BY youth_id`
                    : `SELECT youth_id, COUNT(*) AS note_count, MAX(created_at) AS last_note_at
                       FROM embercare_notes
                       WHERE COALESCE(is_restricted, 0) = 0
                       GROUP BY youth_id`
            ),
            dbAll(
                db,
                `SELECT id, name, leader_id, co_leader_id, group_type
                 FROM small_groups
                 ORDER BY name ASC`
            ),
            dbAll(
                db,
                `SELECT sgm.group_id, sgm.youth_id, sg.name AS group_name, sg.group_type
                 FROM small_group_members sgm
                 JOIN small_groups sg ON sg.id = sgm.group_id
                 WHERE COALESCE(sgm.status, 'Approved') = 'Approved'`
            ),
            dbAll(
                db,
                `SELECT cm.session_id, cm.youth_id, cs.title, cs.session_date, cs.facilitator_youth_id, cs.co_facilitator_youth_id
                 FROM embercare_campfire_members cm
                 JOIN embercare_campfire_sessions cs ON cs.id = cm.session_id
                 ORDER BY cs.session_date DESC, cs.id DESC`
            ),
            dbAll(
                db,
                `SELECT id, name
                 FROM ministries
                 ORDER BY name ASC`
            ),
            dbAll(
                db,
                `SELECT mm.ministry_id, mm.youth_id, m.name AS ministry_name
                 FROM ministry_members mm
                 JOIN ministries m ON m.id = mm.ministry_id
                 WHERE LOWER(COALESCE(mm.role, '')) != 'applicant'`
            ),
            scope.isLead
                ? dbAll(
                    db,
                    `SELECT u.youth_id, u.permissions, y.name
                     FROM users u
                     JOIN youth y ON y.id = u.youth_id
                     WHERE u.youth_id IS NOT NULL
                     ORDER BY y.name ASC`
                )
                : Promise.resolve([]),
            loadEquipTrainingMap(null),
            dbAll(
                db,
                `SELECT id, name, category, area, is_default_hub
                 FROM sites
                 WHERE is_active = 1
                 ORDER BY is_default_hub DESC, sort_order ASC, name ASC`
            ).catch(() => [])
        ]);

        // Map attendance per youth
        const attByYouth = new Map();
        for (const row of attendanceRows) {
            const yid = parsePositiveInt(row.youth_id);
            if (!yid) continue;
            const evSiteId = parsePositiveInt(row.event_site_id);
            let entry = attByYouth.get(yid);
            if (!entry) {
                entry = {
                    total_attendance: 0,
                    last_event_name: row.event_name || 'Event',
                    last_event_date: row.eff_date || null,
                    last_event_site_id: evSiteId,
                    last_event_site_name: row.event_site_name || row.event_site_other || null,
                    attended_site_ids: new Set(),
                    has_other_site_attendance: false
                };
                attByYouth.set(yid, entry);
            }
            entry.total_attendance += 1;
            if (evSiteId) {
                entry.attended_site_ids.add(evSiteId);
            } else {
                entry.has_other_site_attendance = true;
            }
        }

        // Map profiles per youth
        const profileByYouth = new Map();
        for (const row of profileRows) {
            const yid = parsePositiveInt(row.youth_id);
            if (yid) profileByYouth.set(yid, row);
        }

        // Map note stats per youth (already stripped of restricted notes for facilitators)
        const noteStatsByYouth = new Map();
        for (const row of noteStatsRows) {
            const yid = parsePositiveInt(row.youth_id);
            if (yid) {
                noteStatsByYouth.set(yid, {
                    note_count: Number(row.note_count || 0),
                    last_note_at: row.last_note_at || null
                });
            }
        }

        // Map groups, campfires, and ministries per youth
        const groupsByYouth = new Map();
        const addGroupToYouth = (yid, groupId, groupName, groupType) => {
            if (!yid || !groupId) return;
            let list = groupsByYouth.get(yid);
            if (!list) {
                list = [];
                groupsByYouth.set(yid, list);
            }
            if (!list.some(g => g.id === groupId)) {
                list.push({
                    id: groupId,
                    name: groupName || `Group #${groupId}`,
                    group_type: groupType || 'fire_circle'
                });
            }
        };
        for (const row of groupMemberRows) {
            addGroupToYouth(parsePositiveInt(row.youth_id), parsePositiveInt(row.group_id), row.group_name, row.group_type);
        }
        for (const g of groupRows) {
            addGroupToYouth(parsePositiveInt(g.leader_id), parsePositiveInt(g.id), g.name, g.group_type);
            addGroupToYouth(parsePositiveInt(g.co_leader_id), parsePositiveInt(g.id), g.name, g.group_type);
        }

        const campfiresByYouth = new Map();
        for (const row of campfireMemberRows) {
            const yid = parsePositiveInt(row.youth_id);
            const sid = parsePositiveInt(row.session_id);
            if (!yid || !sid) continue;
            let list = campfiresByYouth.get(yid);
            if (!list) {
                list = [];
                campfiresByYouth.set(yid, list);
            }
            list.push({
                session_id: sid,
                title: row.title,
                session_date: row.session_date
            });
        }

        const ministriesByYouth = new Map();
        for (const row of ministryMemberRows) {
            const yid = parsePositiveInt(row.youth_id);
            const mid = parsePositiveInt(row.ministry_id);
            if (!yid || !mid) continue;
            let list = ministriesByYouth.get(yid);
            if (!list) {
                list = [];
                ministriesByYouth.set(yid, list);
            }
            if (!list.some(m => m.ministry_id === mid)) {
                list.push({
                    ministry_id: mid,
                    name: row.ministry_name || `Ministry #${mid}`
                });
            }
        }

        const callerYouthId = parsePositiveInt(auth && auth.youthId);

        let drift14_27 = 0;
        let drift28_59 = 0;
        let drift60Plus = 0;
        let firstTimers30d = 0;
        let overdueFollowups = 0;
        let excludedVisitingGuestsDrift = 0;
        let excludedVisitingGuestsFirstTimers = 0;
        const excludedVisitingGuestIds = new Set();

        const driftRadarAll = [];
        const firstTimersAll = [];
        const followUpsAll = [];
        const upcomingBirthdaysAll = [];

        for (const y of youthRows) {
            const yid = parsePositiveInt(y.id);
            if (!yid) continue;
            if (!isYouthInScope(scope, yid)) continue;

            const att = attByYouth.get(yid) || {
                total_attendance: 0,
                last_event_name: null,
                last_event_date: null,
                last_event_site_id: null,
                last_event_site_name: null,
                attended_site_ids: new Set(),
                has_other_site_attendance: false
            };
            const profile = profileByYouth.get(yid) || null;
            const noteStat = noteStatsByYouth.get(yid) || { note_count: 0, last_note_at: null };
            const memberGroups = groupsByYouth.get(yid) || [];
            const memberCampfires = campfiresByYouth.get(yid) || [];
            const memberMinistries = ministriesByYouth.get(yid) || [];
            const equipTraining = equipTrainingByYouth.get(yid) || null;

            const affiliationType = y.affiliation_type ? String(y.affiliation_type).trim() : null;
            const isVisitingGuest = affiliationType === 'guest_other_community';
            const homeSiteId = parsePositiveInt(y.home_site_id);
            const homeSiteOther = y.home_site_other ? String(y.home_site_other).trim() : null;
            const homeSiteName = y.home_site_name || homeSiteOther || null;

            const daysAbsent = att.last_event_date
                ? computeDaysAbsent(att.last_event_date, todayYmd)
                : null;
            const driftTier = computeDriftTier(daysAbsent);
            const careStatus = profile && CARE_STATUS_SET.has(profile.care_status)
                ? profile.care_status
                : 'active';
            const assignedShepherdId = profile ? parsePositiveInt(profile.assigned_shepherd_youth_id) : null;
            const assignedShepherdName = profile && profile.assigned_shepherd_name
                ? profile.assigned_shepherd_name
                : null;
            const nextCheckinDate = profile && profile.next_checkin_date
                ? String(profile.next_checkin_date).trim()
                : null;
            const tags = profile ? sanitizeTags(safeParseJson(profile.tags_json, [])) : [];
            const scopeSources = buildScopeSourcesForMember({
                scope,
                callerYouthId,
                groups: memberGroups,
                campfireSessions: memberCampfires,
                ministries: memberMinistries,
                assignedShepherdId,
                assignedShepherdName
            });

            const baseCard = {
                youth_id: yid,
                name: y.name || 'Unknown Member',
                age_bracket: getAgeBracket(y.age),
                affiliation_type: affiliationType,
                home_community_name: y.home_community_name || null,
                home_site_id: homeSiteId,
                home_site_other: homeSiteOther,
                home_site_name: homeSiteName,
                home_site_area: y.home_site_area || null,
                last_event_site_id: att.last_event_site_id || null,
                last_event_site_name: att.last_event_site_name || null,
                attended_site_ids: Array.from(att.attended_site_ids),
                total_attendance: att.total_attendance,
                last_event_name: att.last_event_name,
                last_event_date: att.last_event_date,
                days_absent: daysAbsent,
                drift_tier: driftTier,
                care_status: careStatus,
                assigned_shepherd_youth_id: assignedShepherdId,
                assigned_shepherd_name: assignedShepherdName,
                next_checkin_date: nextCheckinDate,
                tags,
                last_note_at: noteStat.last_note_at,
                note_count: noteStat.note_count,
                groups: memberGroups.map(g => ({ id: g.id, name: g.name, group_type: g.group_type })),
                scope_sources: scopeSources,
                equip_training: equipTraining
            };

            // 1. Attendance Drift Radar (returning members att >= 2, days_absent >= 14)
            //    Excludes visiting guests from other communities by default unless include_visiting_guests=1.
            //    Keeps 'exploring' (No Community Yet / Exploring) INCLUDED.
            if (att.total_attendance >= 2 && daysAbsent !== null && daysAbsent >= 14) {
                if (isVisitingGuest && !effectiveIncludeVisitingGuests) {
                    excludedVisitingGuestsDrift += 1;
                    excludedVisitingGuestIds.add(yid);
                } else {
                    if (daysAbsent >= 60) drift60Plus += 1;
                    else if (daysAbsent >= 28) drift28_59 += 1;
                    else drift14_27 += 1;

                    driftRadarAll.push(baseCard);
                }
            }

            // 2. First-Time Visitor Queue (att === 1 within last 30 days)
            //    Excludes visiting guests from other communities by default unless include_visiting_guests=1.
            //    Keeps 'exploring' INCLUDED.
            if (att.total_attendance === 1 && daysAbsent !== null && daysAbsent >= 0 && daysAbsent <= 30) {
                if (isVisitingGuest && !effectiveIncludeVisitingGuests) {
                    excludedVisitingGuestsFirstTimers += 1;
                    excludedVisitingGuestIds.add(yid);
                } else {
                    firstTimers30d += 1;
                    firstTimersAll.push({
                        ...baseCard,
                        hot_welcome: daysAbsent <= 14
                    });
                }
            }

            // 3. My Follow-Ups / Action Center
            const hasDueOrOverdueDate = Boolean(nextCheckinDate && nextCheckinDate <= plus7Ymd);
            const isOverdue = Boolean(nextCheckinDate && nextCheckinDate < todayYmd);
            const isDueToday = Boolean(nextCheckinDate && nextCheckinDate === todayYmd);
            const needsCheckin = careStatus === 'needs_checkin';

            if (hasDueOrOverdueDate || needsCheckin) {
                const isMine = callerYouthId !== null && assignedShepherdId === callerYouthId;
                const isUnassigned = assignedShepherdId === null;
                const includeInFollowUps = scope.isLead
                    ? (isMine || isUnassigned || isOverdue || isDueToday || needsCheckin)
                    : (isMine || isUnassigned);

                if (includeInFollowUps) {
                    if (isOverdue || isDueToday || (needsCheckin && (!nextCheckinDate || nextCheckinDate <= todayYmd))) {
                        overdueFollowups += 1;
                    }
                    followUpsAll.push({
                        ...baseCard,
                        is_overdue: isOverdue,
                        is_due_today: isDueToday
                    });
                }
            }

            // 4. Upcoming Birthdays (Next 14 Days)
            if (y.birthday) {
                const upcoming = computeUpcomingBirthday(y.birthday, todayYmd, 14);
                if (upcoming) {
                    upcomingBirthdaysAll.push({
                        youth_id: yid,
                        name: y.name || 'Unknown Member',
                        affiliation_type: affiliationType,
                        home_site_id: homeSiteId,
                        home_site_other: homeSiteOther,
                        home_site_name: homeSiteName,
                        attended_site_ids: Array.from(att.attended_site_ids),
                        birthday_mmdd: upcoming.birthday_mmdd,
                        days_until: upcoming.days_until,
                        turning_age: upcoming.turning_age,
                        care_status: careStatus,
                        groups: memberGroups.map(g => ({ id: g.id, name: g.name, group_type: g.group_type })),
                        scope_sources: scopeSources,
                        equip_training: equipTraining
                    });
                }
            }
        }

        // Apply optional query filters to drift_radar, first_timers, follow_ups (while KPIs reflect scoped flock)
        const matchesSiteAndAffiliationFilters = (item) => {
            if (homeSiteFilterMode === 'id') {
                if (item.home_site_id !== homeSiteIdNum) return false;
            } else if (homeSiteFilterMode === 'other') {
                if (item.home_site_id || !item.home_site_other) return false;
            } else if (homeSiteFilterMode === 'unspecified') {
                if (item.home_site_id || item.home_site_other) return false;
            }

            if (attendedSiteFilterMode === 'id') {
                const attendedIds = Array.isArray(item.attended_site_ids) ? item.attended_site_ids : [];
                if (!attendedIds.includes(attendedSiteIdNum)) return false;
            } else if (attendedSiteFilterMode === 'other') {
                const attInfo = attByYouth.get(item.youth_id);
                if (!attInfo || !attInfo.has_other_site_attendance) return false;
            }

            if (affiliationFilter) {
                if (affiliationFilter === 'unspecified') {
                    if (item.affiliation_type) return false;
                } else if (item.affiliation_type !== affiliationFilter) {
                    return false;
                }
            }
            return true;
        };

        const matchesCommonFilters = (item) => {
            if (!matchesSiteAndAffiliationFilters(item)) return false;
            if (searchTerm) {
                const hay = [
                    item.name,
                    item.assigned_shepherd_name || '',
                    item.last_event_name || '',
                    item.home_site_name || '',
                    item.home_community_name || '',
                    ...(item.groups || []).map(g => g.name),
                    ...(item.scope_sources || []).map(s => s.label)
                ].join(' ').toLowerCase();
                if (!hay.includes(searchTerm)) return false;
            }
            if (statusFilter && statusFilter !== 'all' && CARE_STATUS_SET.has(statusFilter)) {
                if (item.care_status !== statusFilter) return false;
            }
            if (groupIdFilter) {
                if (!(item.groups || []).some(g => g.id === groupIdFilter)) return false;
            }
            if (sourceFilter && sourceFilter !== 'all') {
                if (!(item.scope_sources || []).some(s => s.type === sourceFilter)) return false;
            }
            return true;
        };

        const minDaysWindow = windowFilter === '60'
            ? 60
            : windowFilter === '28'
                ? 28
                : 14;

        const driftRadar = driftRadarAll
            .filter(item => item.days_absent >= minDaysWindow && matchesCommonFilters(item))
            .sort((a, b) => {
                const aOverdue = Boolean(a.next_checkin_date && a.next_checkin_date <= todayYmd) ? 1 : 0;
                const bOverdue = Boolean(b.next_checkin_date && b.next_checkin_date <= todayYmd) ? 1 : 0;
                if (aOverdue !== bOverdue) return bOverdue - aOverdue;
                if (b.days_absent !== a.days_absent) return b.days_absent - a.days_absent;
                return a.name.localeCompare(b.name);
            });

        const firstTimers = firstTimersAll
            .filter(matchesCommonFilters)
            .sort((a, b) => {
                if (a.hot_welcome !== b.hot_welcome) return a.hot_welcome ? -1 : 1;
                if (a.days_absent !== b.days_absent) return a.days_absent - b.days_absent;
                return a.name.localeCompare(b.name);
            });

        const followUps = followUpsAll
            .filter(matchesCommonFilters)
            .sort((a, b) => {
                if (a.is_overdue !== b.is_overdue) return a.is_overdue ? -1 : 1;
                if (a.is_due_today !== b.is_due_today) return a.is_due_today ? -1 : 1;
                const aDate = a.next_checkin_date || '9999-12-31';
                const bDate = b.next_checkin_date || '9999-12-31';
                if (aDate !== bDate) return aDate.localeCompare(bDate);
                return (b.days_absent || 0) - (a.days_absent || 0);
            });

        const upcomingBirthdays = upcomingBirthdaysAll
            .filter(item => {
                if (!matchesSiteAndAffiliationFilters(item)) return false;
                if (groupIdFilter && !(item.groups || []).some(g => g.id === groupIdFilter)) return false;
                if (sourceFilter && sourceFilter !== 'all' && !(item.scope_sources || []).some(s => s.type === sourceFilter)) return false;
                if (searchTerm && !item.name.toLowerCase().includes(searchTerm)) return false;
                return true;
            })
            .sort((a, b) => {
                if (a.days_until !== b.days_until) return a.days_until - b.days_until;
                return a.name.localeCompare(b.name);
            });

        // Build assignable shepherds list for Leads
        const shepherds = [];
        if (scope.isLead) {
            const seenShepherdIds = new Set();
            for (const cand of shepherdCandidates) {
                const yid = parsePositiveInt(cand.youth_id);
                if (!yid || seenShepherdIds.has(yid)) continue;
                const perms = safeParseJson(cand.permissions, []);
                const permArr = Array.isArray(perms) ? perms : [];
                const isLeadPerm = permArr.includes('access_shepherd_lead');
                const isMinPerm = permArr.includes('access_ministry_care');
                const isFacPerm = permArr.includes('access_facilitator_care');
                if (isLeadPerm || isMinPerm || isFacPerm) {
                    seenShepherdIds.add(yid);
                    shepherds.push({
                        youth_id: yid,
                        name: cand.name || `Leader #${yid}`,
                        role_label: isLeadPerm
                            ? 'Shepherd Lead'
                            : isMinPerm
                                ? 'Ministry Head'
                                : 'Facilitator Care'
                    });
                }
            }
            // Also include Fire Circle owners & co-leaders who may not yet have explicit permissions
            const youthNameById = new Map(youthRows.map(y => [parsePositiveInt(y.id), y.name]));
            for (const g of groupRows) {
                const lid = parsePositiveInt(g.leader_id);
                if (lid && !seenShepherdIds.has(lid) && youthNameById.has(lid)) {
                    seenShepherdIds.add(lid);
                    shepherds.push({
                        youth_id: lid,
                        name: youthNameById.get(lid),
                        role_label: 'Fire Circle Leader'
                    });
                }
                const colid = parsePositiveInt(g.co_leader_id);
                if (colid && !seenShepherdIds.has(colid) && youthNameById.has(colid)) {
                    seenShepherdIds.add(colid);
                    shepherds.push({
                        youth_id: colid,
                        name: youthNameById.get(colid),
                        role_label: 'Fire Circle Co-Leader'
                    });
                }
            }
            shepherds.sort((a, b) => a.name.localeCompare(b.name));
        }

        const visibleGroups = groupRows
            .filter(g => scope.isLead || (scope.ownedGroupIds && scope.ownedGroupIds.has(parsePositiveInt(g.id))))
            .map(g => ({ id: parsePositiveInt(g.id), name: g.name, group_type: g.group_type || 'fire_circle' }));

        const visibleMinistries = ministryRows
            .filter(m => scope.isLead || (scope.allowedMinistryIds && scope.allowedMinistryIds.has(parsePositiveInt(m.id))))
            .map(m => ({ id: parsePositiveInt(m.id), name: m.name }));

        return {
            role_scope: scope.roleScope,
            scopes: scopeMeta,
            can_log_campfire: scope.canLogCampfire,
            as_of_date: todayYmd,
            include_visiting_guests: effectiveIncludeVisitingGuests,
            excluded_visiting_guests_count: excludedVisitingGuestIds.size,
            excluded_visiting_guests_drift: excludedVisitingGuestsDrift,
            excluded_visiting_guests_first_timers: excludedVisitingGuestsFirstTimers,
            kpis: {
                drift_14_27: drift14_27,
                drift_28_59: drift28_59,
                drift_60_plus: drift60Plus,
                first_timers_30d: firstTimers30d,
                overdue_followups: overdueFollowups,
                upcoming_birthdays: upcomingBirthdaysAll.length
            },
            drift_radar: driftRadar,
            first_timers: firstTimers,
            follow_ups: followUps,
            upcoming_birthdays: upcomingBirthdays,
            shepherds,
            groups: visibleGroups,
            ministries: visibleMinistries,
            sites: (activeSites || []).map(s => ({
                id: parsePositiveInt(s.id),
                name: s.name,
                category: s.category || 'outreach_site',
                area: s.area || '',
                is_default_hub: Boolean(Number(s.is_default_hub))
            }))
        };
    }

    // 0. GET /api/embercare/access (Lightweight capability check for sidebar auto-visibility)
    app.get(
        '/api/embercare/access',
        (req, res, next) => authorizeRequest(req, res, next),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const allowed = await canAccessEmberCare(req.auth);
                if (!allowed) {
                    return res.json({
                        success: true,
                        can_access: false,
                        role_scope: null,
                        is_lead: false,
                        can_log_campfire: false
                    });
                }
                const scope = await resolveCallerScope(req.auth);
                return res.json({
                    success: true,
                    can_access: true,
                    role_scope: scope.roleScope,
                    is_lead: scope.isLead,
                    can_log_campfire: scope.canLogCampfire
                });
            } catch (error) {
                console.error('[FlameKeep] GET /api/embercare/access error:', error);
                return res.status(500).json({ success: false, error: 'Unable to check FlameKeep access.' });
            }
        }
    );

    // 1. GET /api/embercare/dashboard
    app.get(
        '/api/embercare/dashboard',
        (req, res, next) => authorizeRequest(req, res, next, canAccessEmberCare),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const data = await buildDashboardDataset(req.auth, req.query || {});
                return res.json({ success: true, ...data });
            } catch (error) {
                console.error('[FlameKeep] GET /api/embercare/dashboard error:', error);
                return res.status(500).json({ success: false, error: 'Unable to load FlameKeep dashboard.' });
            }
        }
    );

    // 2. GET /api/embercare/member/:youthId
    app.get(
        '/api/embercare/member/:youthId',
        (req, res, next) => authorizeRequest(req, res, next, canAccessEmberCare),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const youthId = parsePositiveInt(req.params.youthId);
                if (!youthId) {
                    return res.status(400).json({ success: false, error: 'Invalid member ID.' });
                }

                const scope = await resolveCallerScope(req.auth);
                if (!isYouthInScope(scope, youthId)) {
                    return res.status(403).json({
                        success: false,
                        error: 'You do not have FlameKeep scope for this member.'
                    });
                }

                const memberRow = await dbGet(
                    db,
                    `SELECT y.id, y.name, y.age, y.birthday, y.gender, y.mobile, y.social_media, y.email, y.profile_picture,
                            y.affiliation_type, y.home_community_name, y.home_site_id, y.home_site_other,
                            hs.name AS home_site_name, hs.area AS home_site_area
                     FROM youth y
                     LEFT JOIN sites hs ON hs.id = y.home_site_id
                     WHERE y.id = ?`,
                    [youthId]
                );
                if (!memberRow) {
                    return res.status(404).json({ success: false, error: 'Member not found.' });
                }

                const todayYmd = getManilaTodayYmd(nowDateFn());
                const canSeeExtendedContact = Boolean(
                    scope.isLead || authorizationHasPermission(req.auth, 'access_directory')
                );

                const [
                    attSummary,
                    recentEvents,
                    memberGroups,
                    memberCampfires,
                    memberMinistries,
                    prayerRows,
                    profileRow,
                    noteRows,
                    equipTrainingMap,
                    formsResponded
                ] = await Promise.all([
                    dbGet(
                        db,
                        `SELECT
                            COUNT(*) AS total_attendance,
                            MAX(COALESCE(NULLIF(TRIM(e.event_date), ''), SUBSTR(a.checked_in_at, 1, 10))) AS last_event_date
                         FROM attendance a
                         LEFT JOIN events e ON e.id = a.event_id
                         WHERE a.youth_id = ?`,
                        [youthId]
                    ),
                    dbAll(
                        db,
                        `SELECT
                            e.id AS event_id,
                            e.name AS event_name,
                            e.event_date,
                            a.checked_in_at,
                            a.is_walkin
                         FROM attendance a
                         LEFT JOIN events e ON e.id = a.event_id
                         WHERE a.youth_id = ?
                         ORDER BY COALESCE(NULLIF(TRIM(e.event_date), ''), SUBSTR(a.checked_in_at, 1, 10)) DESC,
                                  a.checked_in_at DESC
                         LIMIT 5`,
                        [youthId]
                    ),
                    dbAll(
                        db,
                        `SELECT DISTINCT sg.id, sg.name, sg.group_type
                         FROM small_groups sg
                         LEFT JOIN small_group_members sgm
                           ON sgm.group_id = sg.id
                          AND sgm.youth_id = ?
                          AND COALESCE(sgm.status, 'Approved') = 'Approved'
                         WHERE sg.leader_id = ? OR sg.co_leader_id = ? OR sgm.id IS NOT NULL
                         ORDER BY sg.name ASC`,
                        [youthId, youthId, youthId]
                    ),
                    dbAll(
                        db,
                        `SELECT cs.id AS session_id, cs.title, cs.session_date, cs.facilitator_youth_id, fy.name AS facilitator_name
                         FROM embercare_campfire_members cm
                         JOIN embercare_campfire_sessions cs ON cs.id = cm.session_id
                         LEFT JOIN youth fy ON fy.id = cs.facilitator_youth_id
                         WHERE cm.youth_id = ?
                         ORDER BY cs.session_date DESC, cs.id DESC`,
                        [youthId]
                    ),
                    dbAll(
                        db,
                        `SELECT m.id, m.name, mm.role, mm.sub_role
                         FROM ministry_members mm
                         JOIN ministries m ON m.id = mm.ministry_id
                         WHERE mm.youth_id = ?
                           AND LOWER(COALESCE(mm.role, '')) != 'applicant'
                         ORDER BY m.name ASC`,
                        [youthId]
                    ),
                    // Non-anonymous community/group prayer requests only (never E2EE personal journals)
                    scope.isLead
                        ? dbAll(
                            db,
                            `SELECT id, title, request, status, group_id, is_answered, created_at
                             FROM prayer_requests
                             WHERE youth_id = ?
                               AND COALESCE(is_anonymous, 0) = 0
                             ORDER BY created_at DESC
                             LIMIT 5`,
                            [youthId]
                        )
                        : dbAll(
                            db,
                            `SELECT id, title, request, status, group_id, is_answered, created_at
                             FROM prayer_requests
                             WHERE youth_id = ?
                               AND COALESCE(is_anonymous, 0) = 0
                             ORDER BY created_at DESC
                             LIMIT 10`,
                            [youthId]
                        ),
                    dbGet(
                        db,
                        `SELECT
                            p.youth_id,
                            p.care_status,
                            p.assigned_shepherd_youth_id,
                            p.next_checkin_date,
                            p.tags_json,
                            p.updated_by,
                            p.updated_at,
                            sy.name AS assigned_shepherd_name
                         FROM embercare_profiles p
                         LEFT JOIN youth sy ON sy.id = p.assigned_shepherd_youth_id
                         WHERE p.youth_id = ?`,
                        [youthId]
                    ),
                    // STRICT SAFEGUARDING: Strip restricted pastoral notes for anyone without access_shepherd_lead
                    dbAll(
                        db,
                        scope.isLead
                            ? `SELECT id, youth_id, author_user_id, author_youth_id, author_name,
                                      channel, note_text, status_after, next_checkin_date,
                                      is_restricted, created_at
                               FROM embercare_notes
                               WHERE youth_id = ?
                               ORDER BY created_at DESC, id DESC`
                            : `SELECT id, youth_id, author_user_id, author_youth_id, author_name,
                                      channel, note_text, status_after, next_checkin_date,
                                      is_restricted, created_at
                               FROM embercare_notes
                               WHERE youth_id = ?
                                 AND COALESCE(is_restricted, 0) = 0
                               ORDER BY created_at DESC, id DESC`,
                        [youthId]
                    ),
                    loadEquipTrainingMap(youthId),
                    loadMemberFormParticipations(db, youthId)
                ]);

                const scopedCampfires = scope.isLead
                    ? memberCampfires
                    : memberCampfires.filter(cf => scope.facilitatedCampfireSessionIds && scope.facilitatedCampfireSessionIds.has(parsePositiveInt(cf.session_id)));

                const scopedPrayers = scope.isLead
                    ? prayerRows
                    : prayerRows
                        .filter(p => p.group_id == null || (scope.ownedGroupIds && scope.ownedGroupIds.has(parsePositiveInt(p.group_id))))
                        .slice(0, 5);

                // Double-enforce restricted note stripping in memory as defense-in-depth
                const safeNotes = scope.isLead
                    ? noteRows.map(n => ({ ...n, is_restricted: Number(n.is_restricted || 0) === 1 ? 1 : 0 }))
                    : noteRows
                        .filter(n => Number(n.is_restricted || 0) === 0)
                        .map(n => ({ ...n, is_restricted: 0 }));

                const totalAttendance = attSummary ? Number(attSummary.total_attendance || 0) : 0;
                const lastEventDate = attSummary && attSummary.last_event_date ? attSummary.last_event_date : null;
                const daysAbsent = lastEventDate ? computeDaysAbsent(lastEventDate, todayYmd) : null;
                const equipTraining = equipTrainingMap.get(youthId) || null;
                const callerYouthId = parsePositiveInt(req.auth && req.auth.youthId);
                const scopeSources = buildScopeSourcesForMember({
                    scope,
                    callerYouthId,
                    groups: memberGroups,
                    campfireSessions: scopedCampfires,
                    ministries: memberMinistries,
                    assignedShepherdId: profileRow ? parsePositiveInt(profileRow.assigned_shepherd_youth_id) : null,
                    assignedShepherdName: profileRow ? profileRow.assigned_shepherd_name : null
                });

                const memberSummary = {
                    youth_id: memberRow.id,
                    name: memberRow.name || 'Unknown Member',
                    age_bracket: getAgeBracket(memberRow.age),
                    affiliation_type: memberRow.affiliation_type || null,
                    home_community_name: memberRow.home_community_name || null,
                    home_site_id: parsePositiveInt(memberRow.home_site_id),
                    home_site_other: memberRow.home_site_other || null,
                    home_site_name: memberRow.home_site_name || memberRow.home_site_other || null,
                    home_site_area: memberRow.home_site_area || null,
                    birthday_mmdd: (() => {
                        const b = parseBirthdayParts(memberRow.birthday);
                        return b ? `${pad2(b.month)}-${pad2(b.day)}` : null;
                    })(),
                    profile_picture: memberRow.profile_picture || null,
                    total_attendance: totalAttendance,
                    last_event_date: lastEventDate,
                    days_absent: daysAbsent,
                    drift_tier: computeDriftTier(daysAbsent),
                    social_media: memberRow.social_media || null,
                    scope_sources: scopeSources,
                    equip_training: equipTraining,
                    forms_responded: formsResponded
                };

                if (canSeeExtendedContact) {
                    memberSummary.mobile = memberRow.mobile || null;
                    memberSummary.email = memberRow.email || null;
                }

                const profile = profileRow
                    ? {
                        youth_id: memberRow.id,
                        care_status: CARE_STATUS_SET.has(profileRow.care_status) ? profileRow.care_status : 'active',
                        assigned_shepherd_youth_id: parsePositiveInt(profileRow.assigned_shepherd_youth_id),
                        assigned_shepherd_name: profileRow.assigned_shepherd_name || null,
                        next_checkin_date: profileRow.next_checkin_date || null,
                        tags: sanitizeTags(safeParseJson(profileRow.tags_json, [])),
                        updated_by: profileRow.updated_by || null,
                        updated_at: profileRow.updated_at || null
                    }
                    : {
                        youth_id: memberRow.id,
                        care_status: 'active',
                        assigned_shepherd_youth_id: null,
                        assigned_shepherd_name: null,
                        next_checkin_date: null,
                        tags: [],
                        updated_by: null,
                        updated_at: null
                    };

                return res.json({
                    success: true,
                    role_scope: scope.roleScope,
                    can_assign_shepherd: scope.isLead,
                    can_create_restricted: scope.isLead,
                    member: memberSummary,
                    scope_sources: scopeSources,
                    equip_training: equipTraining,
                    forms_responded: formsResponded,
                    recent_attendance: recentEvents,
                    groups: memberGroups,
                    campfires: scopedCampfires,
                    ministries: memberMinistries,
                    prayer_requests: scopedPrayers,
                    profile,
                    notes: safeNotes
                });
            } catch (error) {
                console.error('[EmberCare] GET /api/embercare/member/:youthId error:', error);
                return res.status(500).json({ success: false, error: 'Unable to load member care profile.' });
            }
        }
    );

    // 3. POST /api/embercare/member/:youthId/notes
    app.post(
        '/api/embercare/member/:youthId/notes',
        (req, res, next) => authorizeRequest(req, res, next, canAccessEmberCare),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const youthId = parsePositiveInt(req.params.youthId);
                if (!youthId) {
                    return res.status(400).json({ success: false, error: 'Invalid member ID.' });
                }

                const scope = await resolveCallerScope(req.auth);
                if (!isYouthInScope(scope, youthId)) {
                    return res.status(403).json({
                        success: false,
                        error: 'You do not have FlameKeep scope to log notes for this member.'
                    });
                }

                const memberExists = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
                if (!memberExists) {
                    return res.status(404).json({ success: false, error: 'Member not found.' });
                }

                const body = req.body && typeof req.body === 'object' ? req.body : {};
                const channel = typeof body.channel === 'string' ? body.channel.trim().toLowerCase() : '';
                if (!TOUCHPOINT_CHANNEL_SET.has(channel)) {
                    return res.status(400).json({
                        success: false,
                        error: `Invalid touchpoint channel. Allowed: ${VALID_TOUCHPOINT_CHANNELS.join(', ')}.`
                    });
                }

                const noteText = typeof body.note_text === 'string' ? body.note_text.trim() : '';
                if (!noteText || noteText.length > 2000) {
                    return res.status(400).json({
                        success: false,
                        error: 'Note text is required and must be 2000 characters or fewer.'
                    });
                }

                let statusAfter = null;
                if (typeof body.status_after === 'string' && body.status_after.trim()) {
                    const candidateStatus = body.status_after.trim().toLowerCase();
                    if (!CARE_STATUS_SET.has(candidateStatus)) {
                        return res.status(400).json({ success: false, error: 'Invalid care_status value.' });
                    }
                    statusAfter = candidateStatus;
                }

                let nextCheckinDate = undefined;
                if (body.next_checkin_date !== undefined) {
                    if (body.next_checkin_date === null || body.next_checkin_date === '') {
                        nextCheckinDate = null;
                    } else {
                        const parsed = parseYmdDate(String(body.next_checkin_date));
                        if (!parsed) {
                            return res.status(400).json({
                                success: false,
                                error: 'next_checkin_date must be a valid YYYY-MM-DD date.'
                            });
                        }
                        nextCheckinDate = parsed.ymd;
                    }
                }

                // STRICT SAFEGUARDING: Only Shepherd Lead / Superadmin can create restricted pastoral notes
                const isRestricted = scope.isLead && (body.is_restricted === true || body.is_restricted === 1 || body.is_restricted === '1')
                    ? 1
                    : 0;

                const nowStr = manilaTimestampFn();
                const authorName = getCanonicalDisplayActor(req) || 'Authorized Leader';
                const auditActor = getCanonicalAuditActor(req) || authorName;
                const authorUserId = parsePositiveInt(req.auth && req.auth.userId);
                const authorYouthId = parsePositiveInt(req.auth && req.auth.youthId);

                const result = await withImmediateTransaction(async () => {
                    const insertRes = await dbRun(
                        db,
                        `INSERT INTO embercare_notes
                            (youth_id, author_user_id, author_youth_id, author_name, channel, note_text,
                             status_after, next_checkin_date, is_restricted, created_at)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [
                            youthId,
                            authorUserId,
                            authorYouthId,
                            authorName,
                            channel,
                            noteText,
                            statusAfter,
                            nextCheckinDate === undefined ? null : nextCheckinDate,
                            isRestricted,
                            nowStr
                        ]
                    );

                    const existingProfile = await dbGet(
                        db,
                        `SELECT youth_id, care_status, assigned_shepherd_youth_id, next_checkin_date, tags_json
                         FROM embercare_profiles
                         WHERE youth_id = ?`,
                        [youthId]
                    );

                    const finalStatus = statusAfter || (existingProfile ? existingProfile.care_status : 'contacted');
                    const finalNextCheckin = nextCheckinDate !== undefined
                        ? nextCheckinDate
                        : (existingProfile ? existingProfile.next_checkin_date : null);
                    const finalShepherd = existingProfile ? existingProfile.assigned_shepherd_youth_id : null;
                    const finalTagsJson = existingProfile ? (existingProfile.tags_json || '[]') : '[]';

                    await dbRun(
                        db,
                        `INSERT INTO embercare_profiles
                            (youth_id, care_status, assigned_shepherd_youth_id, next_checkin_date, tags_json, updated_by, updated_at)
                         VALUES (?, ?, ?, ?, ?, ?, ?)
                         ON CONFLICT(youth_id) DO UPDATE SET
                            care_status = excluded.care_status,
                            next_checkin_date = excluded.next_checkin_date,
                            updated_by = excluded.updated_by,
                            updated_at = excluded.updated_at`,
                        [
                            youthId,
                            finalStatus,
                            finalShepherd,
                            finalNextCheckin,
                            finalTagsJson,
                            auditActor,
                            nowStr
                        ]
                    );

                    const savedNote = await dbGet(
                        db,
                        `SELECT * FROM embercare_notes WHERE id = ?`,
                        [insertRes.lastID]
                    );
                    const savedProfile = await dbGet(
                        db,
                        `SELECT p.*, sy.name AS assigned_shepherd_name
                         FROM embercare_profiles p
                         LEFT JOIN youth sy ON sy.id = p.assigned_shepherd_youth_id
                         WHERE p.youth_id = ?`,
                        [youthId]
                    );

                    return { savedNote, savedProfile };
                });

                // Never include note body text in activity_logs
                if (typeof logActivity === 'function') {
                    logActivity(
                        auditActor,
                        'EMBERCARE_NOTE_ADDED',
                        `Logged ${channel} touchpoint for member #${youthId}${isRestricted ? ' [restricted]' : ''}`
                    );
                }

                return res.status(201).json({
                    success: true,
                    note: result.savedNote,
                    profile: result.savedProfile
                        ? {
                            ...result.savedProfile,
                            tags: sanitizeTags(safeParseJson(result.savedProfile.tags_json, []))
                        }
                        : null
                });
            } catch (error) {
                console.error('[EmberCare] POST /api/embercare/member/:youthId/notes error:', error);
                return res.status(500).json({ success: false, error: 'Unable to save care touchpoint.' });
            }
        }
    );

    // 4. PUT /api/embercare/member/:youthId/profile
    app.put(
        '/api/embercare/member/:youthId/profile',
        (req, res, next) => authorizeRequest(req, res, next, canAccessEmberCare),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const youthId = parsePositiveInt(req.params.youthId);
                if (!youthId) {
                    return res.status(400).json({ success: false, error: 'Invalid member ID.' });
                }

                const scope = await resolveCallerScope(req.auth);
                if (!isYouthInScope(scope, youthId)) {
                    return res.status(403).json({
                        success: false,
                        error: 'You do not have FlameKeep scope to update this member.'
                    });
                }

                const memberExists = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
                if (!memberExists) {
                    return res.status(404).json({ success: false, error: 'Member not found.' });
                }

                const body = req.body && typeof req.body === 'object' ? req.body : {};
                const hasShepherdField = Object.prototype.hasOwnProperty.call(body, 'assigned_shepherd_youth_id');

                if (hasShepherdField && !scope.isLead) {
                    return res.status(403).json({
                        success: false,
                        error: 'Only Shepherd Leads can reassign follow-up owners.'
                    });
                }

                let nextCareStatus = undefined;
                if (body.care_status !== undefined) {
                    const candidate = typeof body.care_status === 'string' ? body.care_status.trim().toLowerCase() : '';
                    if (!CARE_STATUS_SET.has(candidate)) {
                        return res.status(400).json({ success: false, error: 'Invalid care_status value.' });
                    }
                    nextCareStatus = candidate;
                }

                let nextCheckinDate = undefined;
                if (body.next_checkin_date !== undefined) {
                    if (body.next_checkin_date === null || body.next_checkin_date === '') {
                        nextCheckinDate = null;
                    } else {
                        const parsed = parseYmdDate(String(body.next_checkin_date));
                        if (!parsed) {
                            return res.status(400).json({
                                success: false,
                                error: 'next_checkin_date must be a valid YYYY-MM-DD date.'
                            });
                        }
                        nextCheckinDate = parsed.ymd;
                    }
                }

                let nextShepherdId = undefined;
                if (hasShepherdField) {
                    if (body.assigned_shepherd_youth_id === null || body.assigned_shepherd_youth_id === '') {
                        nextShepherdId = null;
                    } else {
                        const parsedShepherd = parsePositiveInt(body.assigned_shepherd_youth_id);
                        if (!parsedShepherd) {
                            return res.status(400).json({ success: false, error: 'Invalid assigned_shepherd_youth_id.' });
                        }
                        const shepherdExists = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [parsedShepherd]);
                        if (!shepherdExists) {
                            return res.status(404).json({ success: false, error: 'Assigned shepherd not found.' });
                        }
                        nextShepherdId = parsedShepherd;
                    }
                }

                let nextTagsJson = undefined;
                if (body.tags !== undefined) {
                    nextTagsJson = JSON.stringify(sanitizeTags(body.tags));
                }

                const nowStr = manilaTimestampFn();
                const auditActor = getCanonicalAuditActor(req) || getCanonicalDisplayActor(req) || 'Authorized Leader';

                const savedProfile = await withImmediateTransaction(async () => {
                    const existing = await dbGet(
                        db,
                        `SELECT * FROM embercare_profiles WHERE youth_id = ?`,
                        [youthId]
                    );

                    const finalStatus = nextCareStatus !== undefined
                        ? nextCareStatus
                        : (existing ? existing.care_status : 'active');
                    const finalShepherd = nextShepherdId !== undefined
                        ? nextShepherdId
                        : (existing ? existing.assigned_shepherd_youth_id : null);
                    const finalNextCheckin = nextCheckinDate !== undefined
                        ? nextCheckinDate
                        : (existing ? existing.next_checkin_date : null);
                    const finalTags = nextTagsJson !== undefined
                        ? nextTagsJson
                        : (existing ? (existing.tags_json || '[]') : '[]');

                    await dbRun(
                        db,
                        `INSERT INTO embercare_profiles
                            (youth_id, care_status, assigned_shepherd_youth_id, next_checkin_date, tags_json, updated_by, updated_at)
                         VALUES (?, ?, ?, ?, ?, ?, ?)
                         ON CONFLICT(youth_id) DO UPDATE SET
                            care_status = excluded.care_status,
                            assigned_shepherd_youth_id = excluded.assigned_shepherd_youth_id,
                            next_checkin_date = excluded.next_checkin_date,
                            tags_json = excluded.tags_json,
                            updated_by = excluded.updated_by,
                            updated_at = excluded.updated_at`,
                        [youthId, finalStatus, finalShepherd, finalNextCheckin, finalTags, auditActor, nowStr]
                    );

                    return dbGet(
                        db,
                        `SELECT p.*, sy.name AS assigned_shepherd_name
                         FROM embercare_profiles p
                         LEFT JOIN youth sy ON sy.id = p.assigned_shepherd_youth_id
                         WHERE p.youth_id = ?`,
                        [youthId]
                    );
                });

                if (typeof logActivity === 'function') {
                    logActivity(
                        auditActor,
                        'EMBERCARE_PROFILE_UPDATED',
                        `Updated EmberCare profile for member #${youthId} (status=${savedProfile.care_status})`
                    );
                }

                return res.json({
                    success: true,
                    profile: {
                        youth_id: savedProfile.youth_id,
                        care_status: savedProfile.care_status,
                        assigned_shepherd_youth_id: parsePositiveInt(savedProfile.assigned_shepherd_youth_id),
                        assigned_shepherd_name: savedProfile.assigned_shepherd_name || null,
                        next_checkin_date: savedProfile.next_checkin_date || null,
                        tags: sanitizeTags(safeParseJson(savedProfile.tags_json, [])),
                        updated_by: savedProfile.updated_by || null,
                        updated_at: savedProfile.updated_at || null
                    }
                });
            } catch (error) {
                console.error('[EmberCare] PUT /api/embercare/member/:youthId/profile error:', error);
                return res.status(500).json({ success: false, error: 'Unable to update care profile.' });
            }
        }
    );

    // 5. POST /api/embercare/pulse
    app.post(
        '/api/embercare/pulse',
        (req, res, next) => authorizeRequest(req, res, next, canSubmitLeaderPulse),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const body = req.body && typeof req.body === 'object' ? req.body : {};
                const energyLevel = typeof body.energy_level === 'string'
                    ? body.energy_level.trim().toLowerCase()
                    : '';
                if (!ENERGY_LEVEL_SET.has(energyLevel)) {
                    return res.status(400).json({
                        success: false,
                        error: `Invalid energy_level. Allowed: ${VALID_ENERGY_LEVELS.join(', ')}.`
                    });
                }

                const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : '';
                const nowStr = manilaTimestampFn();
                const userId = parsePositiveInt(req.auth && req.auth.userId) || 0;
                const youthId = parsePositiveInt(req.auth && req.auth.youthId);
                const leaderName = getCanonicalDisplayActor(req) || 'FOG Leader';

                const insertRes = await dbRun(
                    db,
                    `INSERT INTO embercare_leader_pulses
                        (user_id, youth_id, leader_name, energy_level, note, created_at)
                     VALUES (?, ?, ?, ?, ?, ?)`,
                    [userId, youthId, leaderName, energyLevel, note || null, nowStr]
                );

                const savedPulse = await dbGet(
                    db,
                    `SELECT * FROM embercare_leader_pulses WHERE id = ?`,
                    [insertRes.lastID]
                );

                return res.status(201).json({
                    success: true,
                    pulse: savedPulse
                });
            } catch (error) {
                console.error('[EmberCare] POST /api/embercare/pulse error:', error);
                return res.status(500).json({ success: false, error: 'Unable to save leader pulse.' });
            }
        }
    );

    // 6. GET /api/embercare/pulses (Shepherd Lead / Superadmin only)
    app.get(
        '/api/embercare/pulses',
        (req, res, next) => authorizeRequest(req, res, next, isShepherdLead),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const pulses = await dbAll(
                    db,
                    `SELECT id, user_id, youth_id, leader_name, energy_level, note, created_at
                     FROM embercare_leader_pulses
                     ORDER BY created_at DESC, id DESC
                     LIMIT 60`
                );

                const latestMap = new Map();
                for (const p of pulses) {
                    const key = p.youth_id ? `y:${p.youth_id}` : `u:${p.user_id}:${p.leader_name}`;
                    if (!latestMap.has(key)) latestMap.set(key, p);
                }

                const latestByLeader = Array.from(latestMap.values());
                const needsSupportCount = latestByLeader.filter(
                    p => p.energy_level === 'stretched' || p.energy_level === 'need_rest'
                ).length;

                return res.json({
                    success: true,
                    pulses,
                    latest_by_leader: latestByLeader,
                    needs_support_count: needsSupportCount
                });
            } catch (error) {
                console.error('[EmberCare] GET /api/embercare/pulses error:', error);
                return res.status(500).json({ success: false, error: 'Unable to load leader pulses.' });
            }
        }
    );

    // 7. GET /api/embercare/export.csv (Shepherd Lead / Superadmin only; zero restricted note text)
    app.get(
        '/api/embercare/export.csv',
        (req, res, next) => authorizeRequest(req, res, next, isShepherdLead),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const dataset = await buildDashboardDataset(req.auth, req.query || {});
                const headers = [
                    'Youth ID',
                    'Member Name',
                    'Age Bracket',
                    'Community Status',
                    'Home Site',
                    'Total Attendance',
                    'Last Event',
                    'Last Event Date',
                    'Days Absent',
                    'Drift Tier',
                    'Care Status',
                    'Assigned Shepherd',
                    'Next Check-In Date',
                    'Fire Circles'
                ];

                const formatAffilCsv = (t) => {
                    if (t === 'fog_member') return 'FOG Member / Regular';
                    if (t === 'exploring') return 'No Community Yet / Exploring';
                    if (t === 'guest_other_community') return 'Guest — Another Community';
                    return 'Unspecified';
                };

                const lines = [headers.map(neutralizeCsvCell).join(',')];
                for (const row of dataset.drift_radar) {
                    const cells = [
                        row.youth_id,
                        row.name,
                        row.age_bracket,
                        formatAffilCsv(row.affiliation_type),
                        row.home_site_name || '',
                        row.total_attendance,
                        row.last_event_name || '',
                        row.last_event_date || '',
                        row.days_absent == null ? '' : row.days_absent,
                        row.drift_tier,
                        row.care_status,
                        row.assigned_shepherd_name || '',
                        row.next_checkin_date || '',
                        (row.groups || []).map(g => g.name).join('; ')
                    ];
                    lines.push(cells.map(neutralizeCsvCell).join(','));
                }

                res.setHeader('Content-Type', 'text/csv; charset=utf-8');
                res.setHeader('Content-Disposition', 'attachment; filename="flamekeep-drift-radar.csv"');
                return res.send(`\uFEFF${lines.join('\r\n')}`);
            } catch (error) {
                console.error('[FlameKeep] GET /api/embercare/export.csv error:', error);
                return res.status(500).json({ success: false, error: 'Unable to export FlameKeep CSV.' });
            }
        }
    );

    // 8. GET /api/embercare/campfires (Recent Campfire sessions: all for Leads, own facilitated for Facilitators)
    app.get(
        '/api/embercare/campfires',
        (req, res, next) => authorizeRequest(req, res, next, canAccessEmberCare),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const scope = await resolveCallerScope(req.auth);
                const callerYouthId = parsePositiveInt(req.auth && req.auth.youthId);

                const sessionRows = scope.isLead
                    ? await dbAll(
                        db,
                        `SELECT
                            s.id,
                            s.title,
                            s.event_id,
                            s.session_date,
                            s.facilitator_youth_id,
                            s.co_facilitator_youth_id,
                            s.notes,
                            s.created_by,
                            s.created_at,
                            fy.name AS facilitator_name,
                            cfy.name AS co_facilitator_name,
                            e.name AS event_name
                         FROM embercare_campfire_sessions s
                         LEFT JOIN youth fy ON fy.id = s.facilitator_youth_id
                         LEFT JOIN youth cfy ON cfy.id = s.co_facilitator_youth_id
                         LEFT JOIN events e ON e.id = s.event_id
                         ORDER BY s.session_date DESC, s.id DESC
                         LIMIT 100`
                    )
                    : callerYouthId
                        ? await dbAll(
                            db,
                            `SELECT
                                s.id,
                                s.title,
                                s.event_id,
                                s.session_date,
                                s.facilitator_youth_id,
                                s.co_facilitator_youth_id,
                                s.notes,
                                s.created_by,
                                s.created_at,
                                fy.name AS facilitator_name,
                                cfy.name AS co_facilitator_name,
                                e.name AS event_name
                             FROM embercare_campfire_sessions s
                             LEFT JOIN youth fy ON fy.id = s.facilitator_youth_id
                             LEFT JOIN youth cfy ON cfy.id = s.co_facilitator_youth_id
                             LEFT JOIN events e ON e.id = s.event_id
                             WHERE s.facilitator_youth_id = ?
                                OR s.co_facilitator_youth_id = ?
                             ORDER BY s.session_date DESC, s.id DESC
                             LIMIT 100`,
                            [callerYouthId, callerYouthId]
                        )
                        : [];

                const sessionIds = sessionRows.map(r => parsePositiveInt(r.id)).filter(Boolean);
                const participantsBySession = new Map();
                if (sessionIds.length > 0) {
                    const placeholders = sessionIds.map(() => '?').join(', ');
                    const partRows = await dbAll(
                        db,
                        `SELECT cm.session_id, cm.youth_id, y.name
                         FROM embercare_campfire_members cm
                         JOIN youth y ON y.id = cm.youth_id
                         WHERE cm.session_id IN (${placeholders})
                         ORDER BY y.name ASC`,
                        sessionIds
                    );
                    for (const row of partRows) {
                        const sid = parsePositiveInt(row.session_id);
                        const yid = parsePositiveInt(row.youth_id);
                        if (!sid || !yid) continue;
                        let arr = participantsBySession.get(sid);
                        if (!arr) {
                            arr = [];
                            participantsBySession.set(sid, arr);
                        }
                        arr.push({ youth_id: yid, name: row.name || `Member #${yid}` });
                    }
                }

                const sessions = sessionRows.map(s => {
                    const participants = participantsBySession.get(parsePositiveInt(s.id)) || [];
                    return {
                        id: parsePositiveInt(s.id),
                        title: s.title,
                        event_id: parsePositiveInt(s.event_id),
                        event_name: s.event_name || null,
                        session_date: s.session_date,
                        facilitator_youth_id: parsePositiveInt(s.facilitator_youth_id),
                        facilitator_name: s.facilitator_name || null,
                        co_facilitator_youth_id: parsePositiveInt(s.co_facilitator_youth_id),
                        co_facilitator_name: s.co_facilitator_name || null,
                        notes: s.notes || null,
                        participant_count: participants.length,
                        participants,
                        created_by: s.created_by || null,
                        created_at: s.created_at
                    };
                });

                const canLog = canLogCampfireSession(req.auth);
                let members = [];
                let recentEvents = [];
                if (canLog) {
                    [members, recentEvents] = await Promise.all([
                        dbAll(db, `SELECT id, name FROM youth ORDER BY name ASC`),
                        dbAll(
                            db,
                            `SELECT id, name, event_date
                             FROM events
                             ORDER BY event_date DESC, id DESC
                             LIMIT 40`
                        )
                    ]);
                }

                return res.json({
                    success: true,
                    role_scope: scope.roleScope,
                    can_log_campfire: canLog,
                    today_date: getManilaTodayYmd(nowDateFn()),
                    caller_youth_id: callerYouthId,
                    sessions,
                    members,
                    recent_events: recentEvents
                });
            } catch (error) {
                console.error('[EmberCare] GET /api/embercare/campfires error:', error);
                return res.status(500).json({ success: false, error: 'Unable to load Campfire sessions.' });
            }
        }
    );

    // 9. POST /api/embercare/campfires (Log a dynamic Campfire session atomically)
    app.post(
        '/api/embercare/campfires',
        (req, res, next) => authorizeRequest(req, res, next, canLogCampfireSession),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const body = req.body && typeof req.body === 'object' ? req.body : {};
                const isLead = isShepherdLead(req.auth);
                const callerYouthId = parsePositiveInt(req.auth && req.auth.youthId);

                const title = typeof body.title === 'string' ? body.title.trim().slice(0, 160) : '';
                if (!title) {
                    return res.status(400).json({ success: false, error: 'Campfire title is required.' });
                }

                let sessionDate = getManilaTodayYmd(nowDateFn());
                if (body.session_date !== undefined && body.session_date !== null && String(body.session_date).trim() !== '') {
                    const parsed = parseYmdDate(String(body.session_date));
                    if (!parsed) {
                        return res.status(400).json({
                            success: false,
                            error: 'session_date must be a valid YYYY-MM-DD date.'
                        });
                    }
                    sessionDate = parsed.ymd;
                }

                let eventId = null;
                if (body.event_id !== undefined && body.event_id !== null && String(body.event_id).trim() !== '') {
                    const parsedEventId = parsePositiveInt(body.event_id);
                    if (!parsedEventId) {
                        return res.status(400).json({ success: false, error: 'Invalid event_id.' });
                    }
                    const evRow = await dbGet(db, `SELECT id FROM events WHERE id = ?`, [parsedEventId]);
                    if (!evRow) {
                        return res.status(404).json({ success: false, error: 'Linked event not found.' });
                    }
                    eventId = parsedEventId;
                }

                const facilitatorYouthId = isLead
                    ? (parsePositiveInt(body.facilitator_youth_id) || callerYouthId)
                    : callerYouthId;
                if (!facilitatorYouthId) {
                    return res.status(400).json({
                        success: false,
                        error: 'A valid facilitator member profile is required.'
                    });
                }
                const facRow = await dbGet(db, `SELECT id, name FROM youth WHERE id = ?`, [facilitatorYouthId]);
                if (!facRow) {
                    return res.status(404).json({ success: false, error: 'Facilitator member not found.' });
                }

                let coFacilitatorYouthId = null;
                if (
                    body.co_facilitator_youth_id !== undefined &&
                    body.co_facilitator_youth_id !== null &&
                    String(body.co_facilitator_youth_id).trim() !== ''
                ) {
                    const parsedCoFac = parsePositiveInt(body.co_facilitator_youth_id);
                    if (!parsedCoFac) {
                        return res.status(400).json({ success: false, error: 'Invalid co_facilitator_youth_id.' });
                    }
                    if (parsedCoFac !== facilitatorYouthId) {
                        const coFacRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [parsedCoFac]);
                        if (!coFacRow) {
                            return res.status(404).json({ success: false, error: 'Co-facilitator member not found.' });
                        }
                        coFacilitatorYouthId = parsedCoFac;
                    }
                }

                const rawParticipants = Array.isArray(body.participant_youth_ids)
                    ? body.participant_youth_ids
                    : [];
                const requestedParticipantIds = Array.from(
                    new Set(rawParticipants.map(parsePositiveInt).filter(Boolean))
                );
                if (requestedParticipantIds.length === 0) {
                    return res.status(400).json({
                        success: false,
                        error: 'Select at least one participant for this Campfire session.'
                    });
                }

                const placeholders = requestedParticipantIds.map(() => '?').join(', ');
                const existingYouthRows = await dbAll(
                    db,
                    `SELECT id, name FROM youth WHERE id IN (${placeholders}) ORDER BY name ASC`,
                    requestedParticipantIds
                );
                if (existingYouthRows.length === 0) {
                    return res.status(400).json({
                        success: false,
                        error: 'No valid participant member profiles were found.'
                    });
                }

                const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 1000) : '';
                const nowStr = manilaTimestampFn();
                const auditActor = getCanonicalAuditActor(req) || getCanonicalDisplayActor(req) || 'Authorized Leader';

                const createdSession = await withImmediateTransaction(async () => {
                    const insertRes = await dbRun(
                        db,
                        `INSERT INTO embercare_campfire_sessions
                            (title, event_id, session_date, facilitator_youth_id, co_facilitator_youth_id, notes, created_by, created_at)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                        [
                            title,
                            eventId,
                            sessionDate,
                            facilitatorYouthId,
                            coFacilitatorYouthId,
                            notes || null,
                            auditActor,
                            nowStr
                        ]
                    );
                    const sessionId = insertRes.lastID;
                    for (const yRow of existingYouthRows) {
                        await dbRun(
                            db,
                            `INSERT OR IGNORE INTO embercare_campfire_members (session_id, youth_id)
                             VALUES (?, ?)`,
                            [sessionId, yRow.id]
                        );
                    }
                    return {
                        id: sessionId,
                        title,
                        event_id: eventId,
                        session_date: sessionDate,
                        facilitator_youth_id: facilitatorYouthId,
                        facilitator_name: facRow.name,
                        co_facilitator_youth_id: coFacilitatorYouthId,
                        notes: notes || null,
                        participant_count: existingYouthRows.length,
                        participants: existingYouthRows.map(y => ({ youth_id: y.id, name: y.name })),
                        created_by: auditActor,
                        created_at: nowStr
                    };
                });

                if (typeof logActivity === 'function') {
                    logActivity(
                        auditActor,
                        'EMBERCARE_CAMPFIRE_LOGGED',
                        `Logged Campfire session #${createdSession.id} (${createdSession.participant_count} participants)`
                    );
                }

                return res.status(201).json({
                    success: true,
                    session: createdSession
                });
            } catch (error) {
                console.error('[EmberCare] POST /api/embercare/campfires error:', error);
                return res.status(500).json({ success: false, error: 'Unable to log Campfire session.' });
            }
        }
    );
}

module.exports = {
    getManilaTodayYmd,
    parseYmdDate,
    computeDaysAbsent,
    computeDriftTier,
    computeUpcomingBirthday,
    neutralizeCsvCell,
    mountEmberCareRoutes
};
