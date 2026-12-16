'use strict';

const {
    VALID_CARE_STATUSES,
    VALID_TOUCHPOINT_CHANNELS,
    VALID_ENERGY_LEVELS,
    getManilaTimestampString
} = require('../lib/embercare-roles-schema');

const CARE_STATUS_SET = new Set(VALID_CARE_STATUSES);
const TOUCHPOINT_CHANNEL_SET = new Set(VALID_TOUCHPOINT_CHANNELS);
const ENERGY_LEVEL_SET = new Set(VALID_ENERGY_LEVELS);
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

    function canAccessEmberCare(auth) {
        return Boolean(
            isShepherdLead(auth) ||
            authorizationHasPermission(auth, 'access_facilitator_care')
        );
    }

    function canSubmitLeaderPulse(auth) {
        return Boolean(
            isShepherdLead(auth) ||
            authorizationHasPermission(auth, 'access_facilitator_care') ||
            authorizationHasPermission(auth, 'access_facilitator_trainee')
        );
    }

    async function resolveCallerScope(auth) {
        if (isShepherdLead(auth)) {
            return {
                roleScope: 'lead',
                isLead: true,
                allowedYouthIds: null, // unrestricted flock
                ownedGroupIds: null
            };
        }

        const callerYouthId = parsePositiveInt(auth && auth.youthId);
        if (!callerYouthId) {
            return {
                roleScope: 'facilitator',
                isLead: false,
                allowedYouthIds: new Set(),
                ownedGroupIds: new Set()
            };
        }

        // Fire Circles / small_groups owned by the facilitator OR where they are an approved Admin/co-facilitator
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
                OR sgm.id IS NOT NULL`,
            [callerYouthId, callerYouthId]
        );

        const ownedGroupIds = new Set(
            ownedGroups.map(r => parsePositiveInt(r.id)).filter(Boolean)
        );
        const allowedYouthIds = new Set();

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

        // Explicitly assigned members in embercare_profiles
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

        return {
            roleScope: 'facilitator',
            isLead: false,
            allowedYouthIds,
            ownedGroupIds
        };
    }

    function isYouthInScope(scope, youthId) {
        if (scope.isLead) return true;
        return Boolean(scope.allowedYouthIds && scope.allowedYouthIds.has(youthId));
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

        if (groupIdFilter && !scope.isLead && !scope.ownedGroupIds.has(groupIdFilter)) {
            return {
                role_scope: scope.roleScope,
                as_of_date: todayYmd,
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
                groups: []
            };
        }

        const [
            youthRows,
            attendanceRows,
            profileRows,
            noteStatsRows,
            groupRows,
            groupMemberRows,
            shepherdCandidates
        ] = await Promise.all([
            dbAll(
                db,
                `SELECT id, name, age, birthday, profile_picture
                 FROM youth
                 ORDER BY name ASC`
            ),
            dbAll(
                db,
                `SELECT
                    a.youth_id,
                    a.event_id,
                    a.checked_in_at,
                    e.name AS event_name,
                    COALESCE(NULLIF(TRIM(e.event_date), ''), SUBSTR(a.checked_in_at, 1, 10)) AS eff_date
                 FROM attendance a
                 LEFT JOIN events e ON e.id = a.event_id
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
                `SELECT id, name, leader_id, group_type
                 FROM small_groups
                 ORDER BY name ASC`
            ),
            dbAll(
                db,
                `SELECT sgm.group_id, sgm.youth_id, sg.name AS group_name
                 FROM small_group_members sgm
                 JOIN small_groups sg ON sg.id = sgm.group_id
                 WHERE COALESCE(sgm.status, 'Approved') = 'Approved'`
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
                : Promise.resolve([])
        ]);

        // Map attendance per youth
        const attByYouth = new Map();
        for (const row of attendanceRows) {
            const yid = parsePositiveInt(row.youth_id);
            if (!yid) continue;
            let entry = attByYouth.get(yid);
            if (!entry) {
                entry = {
                    total_attendance: 0,
                    last_event_name: row.event_name || 'Event',
                    last_event_date: row.eff_date || null
                };
                attByYouth.set(yid, entry);
            }
            entry.total_attendance += 1;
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

        // Map groups per youth
        const groupsByYouth = new Map();
        const addGroupToYouth = (yid, groupId, groupName) => {
            if (!yid || !groupId) return;
            let list = groupsByYouth.get(yid);
            if (!list) {
                list = [];
                groupsByYouth.set(yid, list);
            }
            if (!list.some(g => g.id === groupId)) {
                list.push({ id: groupId, name: groupName || `Group #${groupId}` });
            }
        };
        for (const row of groupMemberRows) {
            addGroupToYouth(parsePositiveInt(row.youth_id), parsePositiveInt(row.group_id), row.group_name);
        }
        for (const g of groupRows) {
            addGroupToYouth(parsePositiveInt(g.leader_id), parsePositiveInt(g.id), g.name);
        }

        const callerYouthId = parsePositiveInt(auth && auth.youthId);

        let drift14_27 = 0;
        let drift28_59 = 0;
        let drift60Plus = 0;
        let firstTimers30d = 0;
        let overdueFollowups = 0;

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
                last_event_date: null
            };
            const profile = profileByYouth.get(yid) || null;
            const noteStat = noteStatsByYouth.get(yid) || { note_count: 0, last_note_at: null };
            const memberGroups = groupsByYouth.get(yid) || [];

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

            const baseCard = {
                youth_id: yid,
                name: y.name || 'Unknown Member',
                age_bracket: getAgeBracket(y.age),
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
                groups: memberGroups
            };

            // 1. Attendance Drift Radar (returning members att >= 2, days_absent >= 14)
            if (att.total_attendance >= 2 && daysAbsent !== null && daysAbsent >= 14) {
                if (daysAbsent >= 60) drift60Plus += 1;
                else if (daysAbsent >= 28) drift28_59 += 1;
                else drift14_27 += 1;

                driftRadarAll.push(baseCard);
            }

            // 2. First-Time Visitor Queue (att === 1 within last 30 days)
            if (att.total_attendance === 1 && daysAbsent !== null && daysAbsent >= 0 && daysAbsent <= 30) {
                firstTimers30d += 1;
                firstTimersAll.push({
                    ...baseCard,
                    hot_welcome: daysAbsent <= 14
                });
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
                        birthday_mmdd: upcoming.birthday_mmdd,
                        days_until: upcoming.days_until,
                        turning_age: upcoming.turning_age,
                        care_status: careStatus,
                        groups: memberGroups
                    });
                }
            }
        }

        // Apply optional query filters to drift_radar (while KPIs always reflect full scoped flock)
        const matchesCommonFilters = (item) => {
            if (searchTerm) {
                const hay = [
                    item.name,
                    item.assigned_shepherd_name || '',
                    item.last_event_name || '',
                    ...(item.groups || []).map(g => g.name)
                ].join(' ').toLowerCase();
                if (!hay.includes(searchTerm)) return false;
            }
            if (statusFilter && statusFilter !== 'all' && CARE_STATUS_SET.has(statusFilter)) {
                if (item.care_status !== statusFilter) return false;
            }
            if (groupIdFilter) {
                if (!(item.groups || []).some(g => g.id === groupIdFilter)) return false;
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
                if (groupIdFilter && !(item.groups || []).some(g => g.id === groupIdFilter)) return false;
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
                const isFacPerm = permArr.includes('access_facilitator_care');
                if (isLeadPerm || isFacPerm) {
                    seenShepherdIds.add(yid);
                    shepherds.push({
                        youth_id: yid,
                        name: cand.name || `Leader #${yid}`,
                        role_label: isLeadPerm ? 'Shepherd Lead' : 'Facilitator Care'
                    });
                }
            }
            // Also include Fire Circle owners who may not yet have explicit permissions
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
            }
            shepherds.sort((a, b) => a.name.localeCompare(b.name));
        }

        const visibleGroups = groupRows
            .filter(g => scope.isLead || scope.ownedGroupIds.has(parsePositiveInt(g.id)))
            .map(g => ({ id: parsePositiveInt(g.id), name: g.name }));

        return {
            role_scope: scope.roleScope,
            as_of_date: todayYmd,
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
            groups: visibleGroups
        };
    }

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
                console.error('[EmberCare] GET /api/embercare/dashboard error:', error);
                return res.status(500).json({ success: false, error: 'Unable to load EmberCare dashboard.' });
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
                        error: 'You do not have EmberCare scope for this member.'
                    });
                }

                const memberRow = await dbGet(
                    db,
                    `SELECT id, name, age, birthday, gender, mobile, social_media, email, profile_picture
                     FROM youth
                     WHERE id = ?`,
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
                    memberMinistries,
                    prayerRows,
                    profileRow,
                    noteRows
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
                         WHERE sg.leader_id = ? OR sgm.id IS NOT NULL
                         ORDER BY sg.name ASC`,
                        [youthId, youthId]
                    ),
                    dbAll(
                        db,
                        `SELECT m.id, m.name, mm.role, mm.sub_role
                         FROM ministry_members mm
                         JOIN ministries m ON m.id = mm.ministry_id
                         WHERE mm.youth_id = ?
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
                    )
                ]);

                const scopedPrayers = scope.isLead
                    ? prayerRows
                    : prayerRows
                        .filter(p => p.group_id == null || scope.ownedGroupIds.has(parsePositiveInt(p.group_id)))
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

                const memberSummary = {
                    youth_id: memberRow.id,
                    name: memberRow.name || 'Unknown Member',
                    age_bracket: getAgeBracket(memberRow.age),
                    birthday_mmdd: (() => {
                        const b = parseBirthdayParts(memberRow.birthday);
                        return b ? `${pad2(b.month)}-${pad2(b.day)}` : null;
                    })(),
                    profile_picture: memberRow.profile_picture || null,
                    total_attendance: totalAttendance,
                    last_event_date: lastEventDate,
                    days_absent: daysAbsent,
                    drift_tier: computeDriftTier(daysAbsent),
                    social_media: memberRow.social_media || null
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
                    recent_attendance: recentEvents,
                    groups: memberGroups,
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
                        error: 'You do not have EmberCare scope to log notes for this member.'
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
                        error: 'You do not have EmberCare scope to update this member.'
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

                const lines = [headers.map(neutralizeCsvCell).join(',')];
                for (const row of dataset.drift_radar) {
                    const cells = [
                        row.youth_id,
                        row.name,
                        row.age_bracket,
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
                res.setHeader('Content-Disposition', 'attachment; filename="embercare-drift-radar.csv"');
                return res.send(`\uFEFF${lines.join('\r\n')}`);
            } catch (error) {
                console.error('[EmberCare] GET /api/embercare/export.csv error:', error);
                return res.status(500).json({ success: false, error: 'Unable to export EmberCare CSV.' });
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
