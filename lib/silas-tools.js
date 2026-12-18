'use strict';

const {
    computeEventAttendanceStats,
    EVENT_ROSTER_WITH_HISTORY_SQL
} = require('./event-attendance-stats');

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const WELL_KNOWN_BRANCH_LABELS = Object.freeze({
    new_facilitator: 'Brand-New / First-Time Facilitator',
    returning_facilitator: 'Returning / Experienced Facilitator',
    general: 'General'
});

const TOOL_LABELS = Object.freeze({
    get_event_turnout_stats: 'Event Turnout Stats',
    get_embercare_drift_summary: 'FlameKeep Drift & Care',
    get_forms_analytics_summary: 'FOG Forms Analytics',
    get_equip_training_progress: 'FOG Equip Training',
    get_iec_center_schedule: 'IEC Center Schedule',
    get_portal_help_guide: 'Portal Help Guide'
});

const PORTAL_HELP_TOPICS = Object.freeze([
    {
        id: 'quick_login_pass',
        keywords: ['pass', 'quick login', 'quick-login', 'login', 'pin', '4-digit', 'unlock', 'session'],
        title: 'Quick-Login Pass & 4-Digit PIN',
        summary: [
            'Returning members can sign in quickly using their Quick-Login Pass persistent device session without re-typing long passwords.',
            'Sensitive administrative tools can be protected with a 4-Digit PIN unlock cookie, while member learning in FOG Equip runs with zero PIN friction.'
        ].join(' ')
    },
    {
        id: 'event_stats',
        keywords: ['event', 'turnout', 'attendance', 'walk-in', 'walkin', 'prereg', 'pre-reg', 'first timer', 'additive', 'stats'],
        title: 'Additive Event Attendance & Turnout Stats',
        summary: [
            'Event metrics follow the strict additive invariant: Total Arrived = Pre-Reg\'d Arrived + Returning Walk-Ins + New Walk-Ins.',
            'First-Timers are identified chronologically (no earlier attendance row for another event), and Turnout % = (Pre-Reg\'d Arrived / Total Pre-Registered) capped safely between 0% and 100%.'
        ].join(' ')
    },
    {
        id: 'fog_forms',
        keywords: ['form', 'forms', 'studio', 'branch', 'signup', 'sign-up', 'facilitator signup', '2027', 'slug', 'survey'],
        title: 'FOG Forms Studio v2',
        summary: [
            'Leaders can build branching forms (such as the 2027 Alpha Youth Facilitator Sign-Up with Brand-New vs. Returning Facilitator paths), share short /form/:slug links, and inspect human-readable branch breakdowns and choice analytics.'
        ].join(' ')
    },
    {
        id: 'embercare',
        keywords: ['flamekeep', 'flame keep', 'embercare', 'ember', 'drift', 'radar', 'campfire', 'shepherd', 'pastoral', 'follow-up', 'followup', 'birthday', 'care', 'visiting', 'guest'],
        title: 'FlameKeep Pastoral Care & Campfire Logging',
        summary: [
            'FlameKeep tracks attendance drift tiers (14-27 days yellow, 28-59 days orange, 60+ days red), First-Timers within 30 days, overdue follow-ups, and upcoming birthdays — while excluding visiting guests from other communities by default (with a 1-tap toggle to show them) and supporting Home Site & Event Site filtering.',
            'Facilitators can log dynamic Campfire sessions directly, while multi-scope RBAC strictly isolates visibility: Shepherd Leads see the full flock, Ministry Care Heads see their own ministry, and Facilitator Care sees only their Fire Circles, Campfire sessions, and assigned follow-ups.'
        ].join(' ')
    },
    {
        id: 'event_roles',
        keywords: ['role', 'roles', 'template', 'copy', 'csv', 'bulk', 'usher', 'assign', 'easy event'],
        title: 'Easy Event Roles (Templates, Copy & Bulk CSV)',
        summary: [
            'Event leads can apply saved Role Templates, copy role rosters from a previous event in one click, or bulk import role assignments via CSV with validation.'
        ].join(' ')
    },
    {
        id: 'fog_equip',
        keywords: ['equip', 'training', 'lms', 'video', 'anti-skip', 'quiz', 'course', 'module', 'certificate', 'promote', 'trainee'],
        title: 'FOG Equip Facilitator Training Mini-LMS',
        summary: [
            'FOG Equip hosts Brand-New and Returning Facilitator tracks with reading guides, YouTube/private MP4 videos, anti-skip watch-percentage verification, and mastery quizzes (>=75% or 2/3 to pass).',
            'Completing modules awards Growth XP, certifies trainees, and lets leaders promote completed trainees to Facilitator Care from the Admin Completion Matrix.'
        ].join(' ')
    },
    {
        id: 'iec_bookings',
        keywords: ['iec', 'booking', 'bookings', 'center', 'facility', 'calendar', 'ics', 'room', 'schedule', 'venue'],
        title: 'IEC Center Bookings & Unified Calendar',
        summary: [
            'Ministries can request spaces and equipment at the FOG Ministry Center (IEC / IC3), check conflict/blackout windows, get approvals from booking approvers, link approved bookings to community events, and subscribe via ICS calendar feeds.'
        ].join(' ')
    },
    {
        id: 'privacy_journals',
        keywords: ['journal', 'journals', 'private', 'e2ee', 'encrypt', 'encrypted', 'privacy', 'secret', 'diary'],
        title: 'Private Spiritual Journals (Zero-Knowledge E2EE)',
        summary: [
            'Private Spiritual Journals are strictly end-to-end encrypted (E2EE) with each member\'s personal key.',
            'Neither Silas AI, pastors, shepherds, nor Super Admins can read, search, or access private journal entries.'
        ].join(' ')
    }
]);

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

async function hasTable(database, tableName) {
    const row = await dbGet(
        database,
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`,
        [tableName]
    );
    return Boolean(row);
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
    if (daysAbsent >= 60) return '60_plus';
    if (daysAbsent >= 28) return '28_59';
    return '14_27';
}

function parseBirthdayParts(rawBirthday) {
    if (typeof rawBirthday !== 'string') return null;
    const trimmed = rawBirthday.trim();
    if (!trimmed) return null;

    let m = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (m) {
        const year = Number(m[1]);
        const month = Number(m[2]);
        const day = Number(m[3]);
        if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
            return { birthYear: year >= 1900 && year <= 2100 ? year : null, month, day };
        }
    }

    m = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (m) {
        const month = Number(m[1]);
        const day = Number(m[2]);
        const year = Number(m[3]);
        if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
            return { birthYear: year >= 1900 && year <= 2100 ? year : null, month, day };
        }
    }

    m = trimmed.match(/^(\d{1,2})[-/](\d{1,2})$/);
    if (m) {
        const month = Number(m[1]);
        const day = Number(m[2]);
        if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
            return { birthYear: null, month, day };
        }
    }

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

function resolveIsSuperAdmin(ctx) {
    if (!ctx) return false;
    if (typeof ctx.isSuperAdmin === 'function') return Boolean(ctx.isSuperAdmin(ctx.user));
    return Boolean(ctx.isSuperAdmin);
}

function resolveHasPerm(ctx, perm) {
    if (!ctx) return false;
    if (resolveIsSuperAdmin(ctx)) return true;
    if (typeof ctx.hasPerm === 'function') return Boolean(ctx.hasPerm(perm));
    const perms = ctx.user && Array.isArray(ctx.user.permissions) ? ctx.user.permissions : [];
    return perms.includes(perm);
}

function resolveUserId(ctx) {
    const u = ctx && ctx.user;
    if (!u || typeof u !== 'object') return null;
    return parsePositiveInt(u.userId ?? u.user_id ?? u.id);
}

function resolveYouthId(ctx) {
    const u = ctx && ctx.user;
    if (!u || typeof u !== 'object') return null;
    return parsePositiveInt(u.youthId ?? u.youth_id ?? (u.member && u.member.id));
}

function normalizeFormOption(opt) {
    if (typeof opt === 'string') {
        const t = opt.trim();
        return t ? { value: t, label: t } : null;
    }
    if (opt && typeof opt === 'object') {
        const value = typeof opt.value === 'string' && opt.value.trim()
            ? opt.value.trim()
            : (typeof opt.label === 'string' && opt.label.trim() ? opt.label.trim() : '');
        if (!value) return null;
        const label = typeof opt.label === 'string' && opt.label.trim() ? opt.label.trim() : value;
        return { value, label };
    }
    return null;
}

function humanizeBranchKey(key) {
    if (!key) return 'General';
    if (WELL_KNOWN_BRANCH_LABELS[key]) return WELL_KNOWN_BRANCH_LABELS[key];
    return String(key)
        .replace(/[_-]+/g, ' ')
        .replace(/\b\w/g, ch => ch.toUpperCase())
        .trim();
}

function buildBranchLabelMap(schema) {
    const map = new Map();
    const sections = Array.isArray(schema && schema.sections) ? schema.sections : [];
    const allQuestions = [];
    for (const sec of sections) {
        if (sec && Array.isArray(sec.questions)) {
            for (const q of sec.questions) {
                if (q && typeof q === 'object') allQuestions.push(q);
            }
        }
    }

    if (schema && schema.branchQuestionId) {
        const branchQ = allQuestions.find(q => q.id === schema.branchQuestionId);
        if (branchQ && Array.isArray(branchQ.options)) {
            for (const rawOpt of branchQ.options) {
                const norm = normalizeFormOption(rawOpt);
                if (norm) map.set(norm.value, norm.label);
            }
        }
    }
    for (const q of allQuestions) {
        if ((q.type === 'radio' || q.type === 'dropdown') && Array.isArray(q.options)) {
            for (const rawOpt of q.options) {
                const norm = normalizeFormOption(rawOpt);
                if (norm && (rawOpt && (rawOpt.goToSectionId || rawOpt.nextSection)) && !map.has(norm.value)) {
                    map.set(norm.value, norm.label);
                }
            }
        }
    }
    return { map, allQuestions };
}

// =============================================================================
// WHITELISTED READ-ONLY TOOL IMPLEMENTATIONS (ZERO ACCESS TO E2EE JOURNALS)
// =============================================================================

async function runGetEventTurnoutStats(args, ctx) {
    const db = ctx.db;
    const rawLimit = Number(args && args.limit);
    const limit = Number.isFinite(rawLimit)
        ? Math.max(1, Math.min(15, Math.floor(rawLimit)))
        : 5;
    const search = typeof (args && args.search) === 'string'
        ? args.search.trim().slice(0, 100)
        : '';

    let events;
    if (search) {
        const like = `%${search.toLowerCase()}%`;
        events = await dbAll(
            db,
            `SELECT id, name, event_date, time_start, venue
             FROM events
             WHERE LOWER(COALESCE(name, '')) LIKE ?
                OR LOWER(COALESCE(venue, '')) LIKE ?
             ORDER BY COALESCE(NULLIF(TRIM(event_date), ''), SUBSTR(COALESCE(created_at, ''), 1, 10)) DESC, id DESC
             LIMIT ?`,
            [like, like, limit]
        );
    } else {
        events = await dbAll(
            db,
            `SELECT id, name, event_date, time_start, venue
             FROM events
             ORDER BY COALESCE(NULLIF(TRIM(event_date), ''), SUBSTR(COALESCE(created_at, ''), 1, 10)) DESC, id DESC
             LIMIT ?`,
            [limit]
        );
    }

    const eventStats = [];
    let totalArrivedSum = 0;
    let turnoutRatesSum = 0;
    let turnoutRatesCount = 0;

    for (const evt of events) {
        const [rosterRows, preRegRows] = await Promise.all([
            dbAll(db, EVENT_ROSTER_WITH_HISTORY_SQL, [evt.id]),
            dbAll(db, `SELECT DISTINCT youth_id FROM pre_registrations WHERE event_id = ?`, [evt.id])
        ]);

        const stats = computeEventAttendanceStats(rosterRows, preRegRows);
        totalArrivedSum += stats.arrived_count;
        if (stats.turnout_rate !== null) {
            turnoutRatesSum += stats.turnout_rate;
            turnoutRatesCount += 1;
        }

        eventStats.push({
            event_id: Number(evt.id),
            name: evt.name || 'Untitled Event',
            event_date: evt.event_date || null,
            venue: evt.venue || null,
            arrived_count: stats.arrived_count,
            prereg_total: stats.prereg_total,
            prereg_arrived: stats.prereg_arrived,
            walkin_returning_count: stats.walkin_returning_count,
            new_walkin_count: stats.new_walkin_count,
            first_timer_count: stats.first_timer_count,
            turnout_rate: stats.turnout_rate
        });
    }

    return {
        allowed: true,
        search: search || null,
        events_count: eventStats.length,
        total_arrived_across_events: totalArrivedSum,
        avg_turnout_rate: turnoutRatesCount > 0
            ? Math.round((turnoutRatesSum / turnoutRatesCount) * 10) / 10
            : null,
        events: eventStats
    };
}

async function resolveEmberCareAllowedYouthIds(ctx) {
    const db = ctx.db;
    const isSuperAdmin = resolveIsSuperAdmin(ctx);
    const isLead = isSuperAdmin || resolveHasPerm(ctx, 'access_shepherd_lead');
    if (isLead) {
        return {
            scopeMode: 'full_flock',
            isLead: true,
            allowedYouthIds: null
        };
    }

    const hasMinistryCare = resolveHasPerm(ctx, 'access_ministry_care');
    const hasFacilitatorCare = resolveHasPerm(ctx, 'access_facilitator_care');
    const callerUserId = resolveUserId(ctx);
    const callerYouthId = resolveYouthId(ctx);
    const allowedYouthIds = new Set();

    // 1. Ministry Care Head: strictly scoped to caller's ministries (+ explicit embercare_ministry_scopes)
    if (hasMinistryCare) {
        const allowedMinistryIds = new Set();
        if (callerUserId && await hasTable(db, 'embercare_ministry_scopes')) {
            const overrideRows = await dbAll(
                db,
                `SELECT ministry_id FROM embercare_ministry_scopes WHERE user_id = ?`,
                [callerUserId]
            );
            for (const r of overrideRows) {
                const mid = parsePositiveInt(r.ministry_id);
                if (mid) allowedMinistryIds.add(mid);
            }
        }
        if (callerYouthId && await hasTable(db, 'ministry_members')) {
            const ownMinistryRows = await dbAll(
                db,
                `SELECT ministry_id
                 FROM ministry_members
                 WHERE youth_id = ?
                   AND LOWER(COALESCE(role, '')) != 'applicant'`,
                [callerYouthId]
            );
            for (const r of ownMinistryRows) {
                const mid = parsePositiveInt(r.ministry_id);
                if (mid) allowedMinistryIds.add(mid);
            }
        }

        if (allowedMinistryIds.size > 0 && await hasTable(db, 'ministry_members')) {
            const ids = Array.from(allowedMinistryIds);
            const placeholders = ids.map(() => '?').join(', ');
            const members = await dbAll(
                db,
                `SELECT DISTINCT youth_id
                 FROM ministry_members
                 WHERE ministry_id IN (${placeholders})
                   AND LOWER(COALESCE(role, '')) != 'applicant'`,
                ids
            );
            for (const m of members) {
                const yid = parsePositiveInt(m.youth_id);
                if (yid) allowedYouthIds.add(yid);
            }
        }
    }

    // 2. Facilitator Care: strictly scoped to fixed Fire Circles, dynamic Campfire sessions, and assigned follow-ups
    if (hasFacilitatorCare && callerYouthId) {
        if (await hasTable(db, 'small_groups') && await hasTable(db, 'small_group_members')) {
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
            const gids = ownedGroups.map(r => parsePositiveInt(r.id)).filter(Boolean);
            if (gids.length > 0) {
                const placeholders = gids.map(() => '?').join(', ');
                const members = await dbAll(
                    db,
                    `SELECT DISTINCT youth_id
                     FROM small_group_members
                     WHERE group_id IN (${placeholders})
                       AND COALESCE(status, 'Approved') = 'Approved'`,
                    gids
                );
                for (const m of members) {
                    const yid = parsePositiveInt(m.youth_id);
                    if (yid) allowedYouthIds.add(yid);
                }
            }
        }

        if (await hasTable(db, 'embercare_campfire_sessions') && await hasTable(db, 'embercare_campfire_members')) {
            const cfSessions = await dbAll(
                db,
                `SELECT id
                 FROM embercare_campfire_sessions
                 WHERE facilitator_youth_id = ?
                    OR co_facilitator_youth_id = ?`,
                [callerYouthId, callerYouthId]
            );
            const sids = cfSessions.map(r => parsePositiveInt(r.id)).filter(Boolean);
            if (sids.length > 0) {
                const placeholders = sids.map(() => '?').join(', ');
                const cfMembers = await dbAll(
                    db,
                    `SELECT DISTINCT youth_id
                     FROM embercare_campfire_members
                     WHERE session_id IN (${placeholders})`,
                    sids
                );
                for (const m of cfMembers) {
                    const yid = parsePositiveInt(m.youth_id);
                    if (yid) allowedYouthIds.add(yid);
                }
            }
        }

        if (await hasTable(db, 'embercare_profiles')) {
            const assigned = await dbAll(
                db,
                `SELECT youth_id
                 FROM embercare_profiles
                 WHERE assigned_shepherd_youth_id = ?`,
                [callerYouthId]
            );
            for (const row of assigned) {
                const yid = parsePositiveInt(row.youth_id);
                if (yid) allowedYouthIds.add(yid);
            }
        }
    }

    const scopeMode = hasMinistryCare && hasFacilitatorCare
        ? 'ministry_and_facilitator'
        : hasMinistryCare
            ? 'ministry_only'
            : 'facilitator_only';

    return {
        scopeMode,
        isLead: false,
        allowedYouthIds
    };
}

async function runGetEmbercareDriftSummary(args, ctx) {
    const db = ctx.db;
    const rawTier = typeof (args && args.tier) === 'string' ? args.tier.trim().toLowerCase() : 'all';
    const tier = ['all', '14_27', '28_59', '60_plus'].includes(rawTier) ? rawTier : 'all';
    const includeBirthdays = Boolean(args && args.includeBirthdays);
    const includeFirstTimers = Boolean(args && args.includeFirstTimers);
    const includeVisitingGuests = Boolean(args && args.includeVisitingGuests);

    const canSeeDirectoryPii = resolveIsSuperAdmin(ctx) || resolveHasPerm(ctx, 'access_directory');
    const scope = await resolveEmberCareAllowedYouthIds(ctx);
    const todayYmd = getManilaTodayYmd(typeof ctx.getNow === 'function' ? ctx.getNow() : new Date());

    const hasProfiles = await hasTable(db, 'embercare_profiles');
    const hasNotes = await hasTable(db, 'embercare_notes');

    // Never select PII columns (email, mobile, address, parents_name) unless caller holds access_directory / Super Admin
    const youthSql = canSeeDirectoryPii
        ? `SELECT id, name, birthday, email, mobile, affiliation_type FROM youth ORDER BY name ASC`
        : `SELECT id, name, birthday, affiliation_type FROM youth ORDER BY name ASC`;

    const [youthRows, attendanceRows, profileRows, noteRows] = await Promise.all([
        dbAll(db, youthSql),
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
        hasProfiles
            ? dbAll(
                db,
                `SELECT
                    p.youth_id,
                    p.care_status,
                    p.next_checkin_date,
                    sy.name AS assigned_shepherd_name
                 FROM embercare_profiles p
                 LEFT JOIN youth sy ON sy.id = p.assigned_shepherd_youth_id`
            )
            : Promise.resolve([]),
        hasNotes
            ? dbAll(
                db,
                scope.isLead
                    ? `SELECT youth_id, COUNT(*) AS note_count, MAX(created_at) AS last_note_at
                       FROM embercare_notes
                       GROUP BY youth_id`
                    : `SELECT youth_id, COUNT(*) AS note_count, MAX(created_at) AS last_note_at
                       FROM embercare_notes
                       WHERE COALESCE(is_restricted, 0) = 0
                       GROUP BY youth_id`
            )
            : Promise.resolve([])
    ]);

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

    const profileByYouth = new Map();
    for (const p of profileRows) {
        const yid = parsePositiveInt(p.youth_id);
        if (yid) profileByYouth.set(yid, p);
    }

    const noteByYouth = new Map();
    for (const n of noteRows) {
        const yid = parsePositiveInt(n.youth_id);
        if (yid) {
            noteByYouth.set(yid, {
                note_count: Number(n.note_count || 0),
                last_note_at: n.last_note_at || null
            });
        }
    }

    let drift14_27 = 0;
    let drift28_59 = 0;
    let drift60Plus = 0;
    const driftingMembers = [];
    const firstTimers = [];
    const upcomingBirthdays = [];

    for (const y of youthRows) {
        const yid = parsePositiveInt(y.id);
        if (!yid) continue;
        if (!scope.isLead && (!scope.allowedYouthIds || !scope.allowedYouthIds.has(yid))) continue;

        const att = attByYouth.get(yid) || {
            total_attendance: 0,
            last_event_name: null,
            last_event_date: null
        };
        const profile = profileByYouth.get(yid) || null;
        const noteStat = noteByYouth.get(yid) || { note_count: 0, last_note_at: null };
        const daysAbsent = att.last_event_date ? computeDaysAbsent(att.last_event_date, todayYmd) : null;
        const memberTier = computeDriftTier(daysAbsent);
        const careStatus = (profile && profile.care_status) ? profile.care_status : 'active';
        const isVisitingGuest = String(y.affiliation_type || '').trim() === 'guest_other_community';

        // Drift radar: returning members (attendance >= 2) absent >= 14 days (excludes visiting guests by default)
        if ((!isVisitingGuest || includeVisitingGuests) && att.total_attendance >= 2 && daysAbsent !== null && daysAbsent >= 14) {
            if (memberTier === '60_plus') drift60Plus += 1;
            else if (memberTier === '28_59') drift28_59 += 1;
            else if (memberTier === '14_27') drift14_27 += 1;

            if (tier === 'all' || tier === memberTier) {
                const entry = {
                    name: y.name || 'Unknown Member',
                    days_absent: daysAbsent,
                    drift_tier: memberTier,
                    last_event_name: att.last_event_name,
                    last_event_date: att.last_event_date,
                    care_status: careStatus,
                    assigned_shepherd_name: profile ? (profile.assigned_shepherd_name || null) : null,
                    note_count: noteStat.note_count
                };
                if (canSeeDirectoryPii) {
                    if (y.email) entry.email = y.email;
                    if (y.mobile) entry.mobile = y.mobile;
                }
                driftingMembers.push(entry);
            }
        }

        if (includeFirstTimers && (!isVisitingGuest || includeVisitingGuests) && att.total_attendance === 1 && daysAbsent !== null && daysAbsent >= 0 && daysAbsent <= 30) {
            const ftEntry = {
                name: y.name || 'Unknown Member',
                days_since_visit: daysAbsent,
                last_event_name: att.last_event_name,
                last_event_date: att.last_event_date,
                care_status: careStatus
            };
            if (canSeeDirectoryPii) {
                if (y.email) ftEntry.email = y.email;
                if (y.mobile) ftEntry.mobile = y.mobile;
            }
            firstTimers.push(ftEntry);
        }

        if (includeBirthdays && y.birthday) {
            const upcoming = computeUpcomingBirthday(y.birthday, todayYmd, 14);
            if (upcoming) {
                const bEntry = {
                    name: y.name || 'Unknown Member',
                    days_until: upcoming.days_until
                };
                if (canSeeDirectoryPii) {
                    bEntry.birthday_mmdd = upcoming.birthday_mmdd;
                    bEntry.turning_age = upcoming.turning_age;
                }
                upcomingBirthdays.push(bEntry);
            }
        }
    }

    driftingMembers.sort((a, b) => (b.days_absent - a.days_absent) || a.name.localeCompare(b.name));
    firstTimers.sort((a, b) => (a.days_since_visit - b.days_since_visit) || a.name.localeCompare(b.name));
    upcomingBirthdays.sort((a, b) => (a.days_until - b.days_until) || a.name.localeCompare(b.name));

    const result = {
        allowed: true,
        as_of_date: todayYmd,
        scope: scope.scopeMode,
        tier_filter: tier,
        restricted_notes_included: scope.isLead,
        directory_pii_included: canSeeDirectoryPii,
        counts: {
            drift_14_27: drift14_27,
            drift_28_59: drift28_59,
            drift_60_plus: drift60Plus,
            total_drifting: drift14_27 + drift28_59 + drift60Plus
        },
        drifting_members: driftingMembers.slice(0, 15)
    };

    if (includeFirstTimers) {
        result.first_timers_30d_count = firstTimers.length;
        result.first_timers = firstTimers.slice(0, 15);
    }
    if (includeBirthdays) {
        result.upcoming_birthdays_14d_count = upcomingBirthdays.length;
        result.upcoming_birthdays = upcomingBirthdays.slice(0, 15);
    }

    return result;
}

async function runGetFormsAnalyticsSummary(args, ctx) {
    const db = ctx.db;
    if (!(await hasTable(db, 'fog_forms')) || !(await hasTable(db, 'fog_form_responses'))) {
        return { allowed: true, forms_count: 0, forms: [] };
    }

    const rawSlug = typeof (args && args.slug) === 'string' ? args.slug.trim().toLowerCase().slice(0, 100) : '';
    let forms = [];
    if (rawSlug) {
        const exact = await dbAll(
            db,
            `SELECT id, slug, title, status, schema_json, updated_at
             FROM fog_forms
             WHERE LOWER(slug) = ?
             LIMIT 1`,
            [rawSlug]
        );
        if (exact.length > 0) {
            forms = exact;
        } else {
            const like = `%${rawSlug}%`;
            forms = await dbAll(
                db,
                `SELECT id, slug, title, status, schema_json, updated_at
                 FROM fog_forms
                 WHERE LOWER(slug) LIKE ? OR LOWER(title) LIKE ?
                 ORDER BY updated_at DESC, id DESC
                 LIMIT 5`,
                [like, like]
            );
        }
    } else {
        forms = await dbAll(
            db,
            `SELECT id, slug, title, status, schema_json, updated_at
             FROM fog_forms
             WHERE status = 'active'
             ORDER BY updated_at DESC, id DESC
             LIMIT 10`
        );
    }

    const summaries = [];
    for (const form of forms) {
        const schema = safeParseJson(form.schema_json, {}) || {};
        const { map: branchLabelMap, allQuestions } = buildBranchLabelMap(schema);
        const responses = await dbAll(
            db,
            `SELECT id, branch_key, answers_json, submitted_at
             FROM fog_form_responses
             WHERE form_id = ?
             ORDER BY submitted_at DESC, id DESC`,
            [form.id]
        );

        const totalResponses = responses.length;
        const branchCounts = new Map();
        for (const [k] of branchLabelMap) branchCounts.set(k, 0);

        const parsedAnswersList = [];
        for (const row of responses) {
            const bk = (typeof row.branch_key === 'string' && row.branch_key.trim()) ? row.branch_key.trim() : 'general';
            branchCounts.set(bk, (branchCounts.get(bk) || 0) + 1);
            const ans = safeParseJson(row.answers_json, {}) || {};
            parsedAnswersList.push(ans);
        }

        const branchBreakdown = Array.from(branchCounts.entries())
            .filter(([key, count]) => key !== 'general' || count > 0 || branchCounts.size === 1)
            .map(([key, count]) => ({
                key,
                label: key === 'general'
                    ? 'General'
                    : (branchLabelMap.get(key) || humanizeBranchKey(key)),
                count,
                percentage: totalResponses > 0 ? Math.round((count / totalResponses) * 1000) / 10 : 0
            }));

        // Aggregate top choices for non-PII choice questions (never aggregate email/phone fields)
        const choiceTallies = [];
        for (const q of allQuestions) {
            if (!['radio', 'checkbox', 'dropdown', 'scale', 'rating'].includes(q.type)) continue;
            const optionLabelMap = new Map();
            if (Array.isArray(q.options)) {
                for (const rawOpt of q.options) {
                    const norm = normalizeFormOption(rawOpt);
                    if (norm) optionLabelMap.set(norm.value, norm.label);
                }
            }
            const counts = new Map();
            let answered = 0;
            for (const ans of parsedAnswersList) {
                const val = ans[q.id];
                if (Array.isArray(val)) {
                    if (val.length > 0) answered += 1;
                    for (const item of val) {
                        const k = String(item || '').trim();
                        if (!k) continue;
                        counts.set(k, (counts.get(k) || 0) + 1);
                    }
                } else if (val != null && String(val).trim() !== '') {
                    answered += 1;
                    const k = String(val).trim();
                    counts.set(k, (counts.get(k) || 0) + 1);
                }
            }
            if (answered === 0 && counts.size === 0) continue;
            const topOptions = Array.from(counts.entries())
                .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
                .slice(0, 5)
                .map(([value, count]) => ({
                    label: optionLabelMap.get(value) || value,
                    count
                }));
            choiceTallies.push({
                question_label: q.label || q.id,
                answered_count: answered,
                top_choices: topOptions
            });
            if (choiceTallies.length >= 6) break;
        }

        summaries.push({
            slug: form.slug,
            title: form.title,
            status: form.status,
            total_responses: totalResponses,
            branch_breakdown: branchBreakdown,
            top_choice_tallies: choiceTallies
        });
    }

    return {
        allowed: true,
        slug_filter: rawSlug || null,
        forms_count: summaries.length,
        forms: summaries
    };
}

async function runGetEquipTrainingProgress(args, ctx) {
    const db = ctx.db;
    const requiredTables = ['equip_courses', 'equip_modules', 'equip_enrollments', 'equip_module_progress'];
    for (const tbl of requiredTables) {
        if (!(await hasTable(db, tbl))) {
            return {
                allowed: true,
                track_filter: 'all',
                enrolled_count: 0,
                completed_count: 0,
                in_progress_count: 0,
                not_started_count: 0,
                pending_facilitator_approval_count: 0,
                trainees: []
            };
        }
    }

    const rawTrack = typeof (args && args.track) === 'string' ? args.track.trim().toLowerCase() : 'all';
    let trackTypeFilter = null;
    let normalizedTrack = 'all';
    if (rawTrack === 'brand_new' || rawTrack === 'new_facilitator') {
        trackTypeFilter = 'new_facilitator';
        normalizedTrack = 'brand_new';
    } else if (rawTrack === 'returning' || rawTrack === 'returning_facilitator') {
        trackTypeFilter = 'returning_facilitator';
        normalizedTrack = 'returning';
    }

    const [moduleCounts, enrollments, progressRows] = await Promise.all([
        dbAll(db, `SELECT course_id, COUNT(*) AS total_modules FROM equip_modules GROUP BY course_id`),
        trackTypeFilter
            ? dbAll(
                db,
                `SELECT
                    e.id AS enrollment_id,
                    e.course_id,
                    e.youth_id,
                    e.status,
                    e.certified_at,
                    e.promoted_to_care_at,
                    e.updated_at,
                    c.title AS course_title,
                    c.track_type,
                    y.name AS youth_name,
                    u.permissions AS user_permissions
                 FROM equip_enrollments e
                 JOIN equip_courses c ON c.id = e.course_id
                 JOIN youth y ON y.id = e.youth_id
                 LEFT JOIN users u ON u.youth_id = e.youth_id
                 WHERE c.track_type = ?
                 ORDER BY e.updated_at DESC, e.id DESC`,
                [trackTypeFilter]
            )
            : dbAll(
                db,
                `SELECT
                    e.id AS enrollment_id,
                    e.course_id,
                    e.youth_id,
                    e.status,
                    e.certified_at,
                    e.promoted_to_care_at,
                    e.updated_at,
                    c.title AS course_title,
                    c.track_type,
                    y.name AS youth_name,
                    u.permissions AS user_permissions
                 FROM equip_enrollments e
                 JOIN equip_courses c ON c.id = e.course_id
                 JOIN youth y ON y.id = e.youth_id
                 LEFT JOIN users u ON u.youth_id = e.youth_id
                 ORDER BY e.updated_at DESC, e.id DESC`
            ),
        dbAll(
            db,
            `SELECT
                course_id,
                youth_id,
                SUM(CASE WHEN completed_at IS NOT NULL THEN 1 ELSE 0 END) AS modules_completed,
                SUM(CASE WHEN COALESCE(quiz_passed, 0) = 1 THEN 1 ELSE 0 END) AS quizzes_passed,
                SUM(COALESCE(quiz_attempts, 0)) AS quiz_attempts
             FROM equip_module_progress
             GROUP BY course_id, youth_id`
        )
    ]);

    const totalModulesByCourse = new Map(
        moduleCounts.map(r => [Number(r.course_id), Number(r.total_modules || 0)])
    );
    const progMap = new Map();
    for (const r of progressRows) {
        progMap.set(`${r.course_id}:${r.youth_id}`, {
            modules_completed: Number(r.modules_completed || 0),
            quizzes_passed: Number(r.quizzes_passed || 0),
            quiz_attempts: Number(r.quiz_attempts || 0)
        });
    }

    const seenEnrollmentIds = new Set();
    let enrolledCount = 0;
    let completedCount = 0;
    let inProgressCount = 0;
    let notStartedCount = 0;
    let pendingApprovalCount = 0;
    const trainees = [];

    for (const row of enrollments) {
        if (seenEnrollmentIds.has(row.enrollment_id)) continue;
        seenEnrollmentIds.add(row.enrollment_id);

        enrolledCount += 1;
        const totalModules = totalModulesByCourse.get(Number(row.course_id)) || 0;
        const prog = progMap.get(`${row.course_id}:${row.youth_id}`) || {
            modules_completed: 0,
            quizzes_passed: 0,
            quiz_attempts: 0
        };
        const isCompleted = row.status === 'completed' || Boolean(row.certified_at);
        const isInProgress = !isCompleted && (row.status === 'in_progress' || prog.modules_completed > 0 || prog.quiz_attempts > 0);

        if (isCompleted) completedCount += 1;
        else if (isInProgress) inProgressCount += 1;
        else notStartedCount += 1;

        const perms = safeParseJson(row.user_permissions, []);
        const hasFacilitatorCare = Array.isArray(perms) && perms.includes('access_facilitator_care');
        const pendingApproval = Boolean(isCompleted && !row.promoted_to_care_at && !hasFacilitatorCare);
        if (pendingApproval) pendingApprovalCount += 1;

        let quizStatus = 'Not attempted';
        if (totalModules > 0 && prog.quizzes_passed >= totalModules) {
            quizStatus = `Passed all (${prog.quizzes_passed}/${totalModules})`;
        } else if (prog.quizzes_passed > 0) {
            quizStatus = `${prog.quizzes_passed}/${totalModules || prog.quizzes_passed} passed`;
        } else if (prog.quiz_attempts > 0) {
            quizStatus = `In review (${prog.quiz_attempts} attempt${prog.quiz_attempts === 1 ? '' : 's'})`;
        }

        if (trainees.length < 20) {
            trainees.push({
                name: row.youth_name || 'Member',
                track: row.track_type === 'new_facilitator'
                    ? 'brand_new'
                    : (row.track_type === 'returning_facilitator' ? 'returning' : (row.track_type || 'general')),
                course_title: row.course_title || 'FOG Equip Course',
                status: isCompleted ? 'completed' : (isInProgress ? 'in_progress' : 'enrolled'),
                modules_completed: isCompleted && totalModules > 0 ? totalModules : prog.modules_completed,
                total_modules: totalModules,
                quiz_status: quizStatus,
                pending_facilitator_approval: pendingApproval
            });
        }
    }

    return {
        allowed: true,
        track_filter: normalizedTrack,
        enrolled_count: enrolledCount,
        completed_count: completedCount,
        in_progress_count: inProgressCount,
        not_started_count: notStartedCount,
        pending_facilitator_approval_count: pendingApprovalCount,
        trainees
    };
}

async function runGetIecCenterSchedule(args, ctx) {
    const db = ctx.db;
    const rawDays = Number(args && args.daysAhead);
    const daysAhead = Number.isFinite(rawDays)
        ? Math.max(1, Math.min(60, Math.floor(rawDays)))
        : 14;
    const todayYmd = getManilaTodayYmd(typeof ctx.getNow === 'function' ? ctx.getNow() : new Date());
    const endYmd = addDaysYmd(todayYmd, daysAhead) || todayYmd;

    const canSeePending = resolveIsSuperAdmin(ctx) || resolveHasPerm(ctx, 'approve_bookings');
    const hasBookings = await hasTable(db, 'facility_bookings') && await hasTable(db, 'facility_spaces');

    const [bookingRows, eventRows] = await Promise.all([
        hasBookings
            ? dbAll(
                db,
                canSeePending
                    ? `SELECT
                        b.id,
                        b.title,
                        b.ministry_label,
                        b.start_at,
                        b.end_at,
                        b.status,
                        b.expected_attendees,
                        b.visibility,
                        s.name AS space_name
                       FROM facility_bookings b
                       LEFT JOIN facility_spaces s ON s.id = b.space_id
                       WHERE b.status IN ('approved', 'pending')
                         AND SUBSTR(b.start_at, 1, 10) >= ?
                         AND SUBSTR(b.start_at, 1, 10) <= ?
                       ORDER BY b.start_at ASC, b.id ASC
                       LIMIT 30`
                    : `SELECT
                        b.id,
                        b.title,
                        b.ministry_label,
                        b.start_at,
                        b.end_at,
                        b.status,
                        b.expected_attendees,
                        b.visibility,
                        s.name AS space_name
                       FROM facility_bookings b
                       LEFT JOIN facility_spaces s ON s.id = b.space_id
                       WHERE b.status = 'approved'
                         AND SUBSTR(b.start_at, 1, 10) >= ?
                         AND SUBSTR(b.start_at, 1, 10) <= ?
                       ORDER BY b.start_at ASC, b.id ASC
                       LIMIT 30`,
                [todayYmd, endYmd]
            )
            : Promise.resolve([]),
        dbAll(
            db,
            `SELECT id, name, event_date, time_start, venue
             FROM events
             WHERE TRIM(COALESCE(event_date, '')) >= ?
               AND TRIM(COALESCE(event_date, '')) <= ?
             ORDER BY event_date ASC, COALESCE(time_start, '') ASC, id ASC
             LIMIT 30`,
            [todayYmd, endYmd]
        )
    ]);

    const bookings = bookingRows.map(b => ({
        booking_id: Number(b.id),
        title: b.title || 'IEC Booking',
        space_name: b.space_name || 'FOG Ministry Center',
        ministry: b.ministry_label || 'General/No Specific Ministry',
        start_at: b.start_at,
        end_at: b.end_at,
        status: b.status,
        expected_attendees: Number(b.expected_attendees || 0)
    }));

    const upcomingEvents = eventRows.map(e => ({
        event_id: Number(e.id),
        name: e.name || 'Community Event',
        event_date: e.event_date,
        time_start: e.time_start || null,
        venue: e.venue || null
    }));

    return {
        allowed: true,
        days_ahead: daysAhead,
        from_date: todayYmd,
        to_date: endYmd,
        includes_pending: canSeePending,
        approved_bookings_count: bookings.filter(b => b.status === 'approved').length,
        pending_bookings_count: canSeePending ? bookings.filter(b => b.status === 'pending').length : 0,
        bookings,
        upcoming_events: upcomingEvents
    };
}

async function runGetPortalHelpGuide(args) {
    const rawTopic = typeof (args && args.topic) === 'string' ? args.topic.trim().toLowerCase() : '';
    let matched = PORTAL_HELP_TOPICS;

    if (rawTopic) {
        const scored = PORTAL_HELP_TOPICS
            .map(item => {
                let score = 0;
                if (item.id === rawTopic) score += 10;
                if (item.title.toLowerCase().includes(rawTopic)) score += 6;
                for (const kw of item.keywords) {
                    if (rawTopic.includes(kw) || kw.includes(rawTopic)) score += 3;
                }
                return { item, score };
            })
            .filter(x => x.score > 0)
            .sort((a, b) => b.score - a.score);

        if (scored.length > 0) {
            matched = scored.slice(0, 3).map(x => x.item);
        }
    }

    return {
        allowed: true,
        topic_query: rawTopic || 'all',
        guides: matched.map(item => ({
            id: item.id,
            title: item.title,
            summary: item.summary
        }))
    };
}

// =============================================================================
// REGISTRY WITH GEMINI FUNCTION DECLARATIONS & STRICT RBAC AUTHORIZERS
// =============================================================================

const SILAS_TOOLS = Object.freeze([
    {
        name: 'get_event_turnout_stats',
        authorize: (ctx) => Boolean(
            resolveIsSuperAdmin(ctx) ||
            resolveHasPerm(ctx, 'access_events') ||
            resolveHasPerm(ctx, 'access_analytics') ||
            resolveHasPerm(ctx, 'access_attendance')
        ),
        declaration: {
            name: 'get_event_turnout_stats',
            description: 'Get additive non-PII event attendance and turnout statistics (Pre-Reg Arrived, Returning Walk-Ins, New Walk-Ins, First-Timers, and capped Turnout %) for the latest or matching FOG events.',
            parameters: {
                type: 'OBJECT',
                properties: {
                    search: {
                        type: 'STRING',
                        description: 'Optional event name or venue search keyword.'
                    },
                    limit: {
                        type: 'INTEGER',
                        description: 'Maximum number of recent events to return (default 5, max 15).'
                    }
                }
            }
        },
        handler: runGetEventTurnoutStats
    },
    {
        name: 'get_embercare_drift_summary',
        authorize: (ctx) => Boolean(
            resolveIsSuperAdmin(ctx) ||
            resolveHasPerm(ctx, 'access_shepherd_lead') ||
            resolveHasPerm(ctx, 'access_ministry_care') ||
            resolveHasPerm(ctx, 'access_facilitator_care')
        ),
        declaration: {
            name: 'get_embercare_drift_summary',
            description: 'Get RBAC-scoped FlameKeep pastoral drift radar counts (14-27d, 28-59d, 60+d absent), top drifting member summaries, and optional first-timers or upcoming birthdays within the caller\'s authorized flock scope.',
            parameters: {
                type: 'OBJECT',
                properties: {
                    tier: {
                        type: 'STRING',
                        description: 'Optional drift tier filter: all, 14_27, 28_59, or 60_plus.',
                        enum: ['all', '14_27', '28_59', '60_plus']
                    },
                    includeBirthdays: {
                        type: 'BOOLEAN',
                        description: 'Set true to include upcoming birthdays in the next 14 days.'
                    },
                    includeFirstTimers: {
                        type: 'BOOLEAN',
                        description: 'Set true to include recent first-time visitors from the last 30 days.'
                    }
                }
            }
        },
        handler: runGetEmbercareDriftSummary
    },
    {
        name: 'get_forms_analytics_summary',
        authorize: (ctx) => Boolean(
            resolveIsSuperAdmin(ctx) ||
            resolveHasPerm(ctx, 'access_forms') ||
            resolveHasPerm(ctx, 'access_events') ||
            resolveHasPerm(ctx, 'access_shepherd_lead')
        ),
        declaration: {
            name: 'get_forms_analytics_summary',
            description: 'Summarize active FOG Forms (or a specific form slug such as 2027-facilitator-signup), including total response counts, human-readable branch breakdown (e.g., Brand-New vs Returning Facilitator), and top choice tallies.',
            parameters: {
                type: 'OBJECT',
                properties: {
                    slug: {
                        type: 'STRING',
                        description: 'Optional form slug or title keyword (e.g. 2027-facilitator-signup).'
                    }
                }
            }
        },
        handler: runGetFormsAnalyticsSummary
    },
    {
        name: 'get_equip_training_progress',
        authorize: (ctx) => Boolean(
            resolveIsSuperAdmin(ctx) ||
            resolveHasPerm(ctx, 'access_shepherd_lead') ||
            resolveHasPerm(ctx, 'access_permissions') ||
            resolveHasPerm(ctx, 'manage_permissions') ||
            resolveHasPerm(ctx, 'access_equip_admin')
        ),
        declaration: {
            name: 'get_equip_training_progress',
            description: 'Summarize FOG Equip facilitator training enrollment, completion, in-progress, pending facilitator approval counts, and up to 20 trainee progress summaries.',
            parameters: {
                type: 'OBJECT',
                properties: {
                    track: {
                        type: 'STRING',
                        description: 'Optional training track filter: all, brand_new, or returning.',
                        enum: ['all', 'brand_new', 'returning']
                    }
                }
            }
        },
        handler: runGetEquipTrainingProgress
    },
    {
        name: 'get_iec_center_schedule',
        authorize: (ctx) => Boolean(
            resolveIsSuperAdmin(ctx) ||
            resolveHasPerm(ctx, 'access_bookings') ||
            resolveHasPerm(ctx, 'access_events') ||
            resolveHasPerm(ctx, 'approve_bookings')
        ),
        declaration: {
            name: 'get_iec_center_schedule',
            description: 'Get upcoming FOG Ministry Center (IEC) approved bookings (plus pending bookings if the caller is an approver) and upcoming community events.',
            parameters: {
                type: 'OBJECT',
                properties: {
                    daysAhead: {
                        type: 'INTEGER',
                        description: 'Number of days ahead to inspect (default 14, max 60).'
                    }
                }
            }
        },
        handler: runGetIecCenterSchedule
    },
    {
        name: 'get_portal_help_guide',
        authorize: (ctx) => Boolean(
            resolveIsSuperAdmin(ctx) ||
            resolveHasPerm(ctx, 'access_ai')
        ),
        declaration: {
            name: 'get_portal_help_guide',
            description: 'Get accurate how-to guidance for FOG Portal workflows including Quick-Login Pass, 4-Digit PIN, Additive Event Stats, FOG Forms Studio v2, FlameKeep & Campfire logging, Easy Event Roles, FOG Equip anti-skip video & quizzes, IEC Center bookings, and E2EE Private Journals.',
            parameters: {
                type: 'OBJECT',
                properties: {
                    topic: {
                        type: 'STRING',
                        description: 'Optional topic keyword (e.g. fog_equip, flamekeep, quick_login_pass, fog_forms, event_stats, event_roles, iec_bookings, privacy_journals).'
                    }
                }
            }
        },
        handler: runGetPortalHelpGuide
    }
]);

const TOOL_BY_NAME = new Map(SILAS_TOOLS.map(t => [t.name, t]));

function isToolAuthorized(toolName, ctx) {
    const spec = TOOL_BY_NAME.get(toolName);
    if (!spec) return false;
    return Boolean(spec.authorize(ctx));
}

function getAuthorizedToolNames(ctx) {
    return SILAS_TOOLS
        .filter(spec => spec.authorize(ctx))
        .map(spec => spec.name);
}

function getAuthorizedToolDeclarations(ctx) {
    return SILAS_TOOLS
        .filter(spec => spec.authorize(ctx))
        .map(spec => spec.declaration);
}

async function executeTool(toolName, args, ctx) {
    const spec = TOOL_BY_NAME.get(toolName);
    if (!spec) {
        return { allowed: false, error: 'Forbidden' };
    }
    if (!spec.authorize(ctx)) {
        return { allowed: false, error: 'Forbidden' };
    }
    const safeArgs = args && typeof args === 'object' ? args : {};
    return spec.handler(safeArgs, ctx);
}

module.exports = {
    TOOL_LABELS,
    PORTAL_HELP_TOPICS,
    SILAS_TOOLS,
    isToolAuthorized,
    getAuthorizedToolNames,
    getAuthorizedToolDeclarations,
    executeTool
};
