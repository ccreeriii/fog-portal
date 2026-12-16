'use strict';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const VALID_PREP_STATUSES = Object.freeze(['published', 'draft', 'archived']);
const VALID_CHECKIN_STATUSES = Object.freeze(['ready', 'need_help']);
const VALID_COVER_ROLES = Object.freeze([
    'lead_facilitator',
    'co_facilitator',
    'host',
    'tech_support'
]);
const VALID_COVER_STATUSES = Object.freeze(['open', 'covered', 'cancelled']);

function runStatement(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function (error) {
            if (error) return reject(error);
            return resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function getStatement(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => {
            if (error) return reject(error);
            return resolve(row || null);
        });
    });
}

function pad2(n) {
    return String(n).padStart(2, '0');
}

function getManilaTimestampString(nowDate = new Date()) {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Manila',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    }).formatToParts(nowDate);
    const map = {};
    for (const p of parts) {
        if (p.type !== 'literal') map[p.type] = p.value;
    }
    const hour = map.hour === '24' ? '00' : map.hour;
    return `${map.year}-${map.month}-${map.day} ${hour}:${map.minute}:${map.second}`;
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
    const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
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

function getNextSaturdayYmd(baseYmd) {
    const parsed = parseYmdDate(baseYmd) || parseYmdDate(getManilaTodayYmd());
    const d = new Date(parsed.utcMs);
    const dow = d.getUTCDay(); // 0=Sun..6=Sat
    const daysUntilSat = (6 - dow + 7) % 7;
    return addDaysYmd(parsed.ymd, daysUntilSat === 0 ? 7 : daysUntilSat);
}

function buildStarterPrepSessions(baseDateYmd) {
    const week1Date = getNextSaturdayYmd(baseDateYmd);
    const week2Date = addDaysYmd(week1Date, 7);

    return [
        {
            series_name: 'Alpha Youth 2027',
            week_number: 1,
            title: 'Life: Is This It?',
            session_date: week1Date,
            episode_link: 'https://alphayouth.org',
            icebreaker: 'High / Low / Unexpected: Share one highlight from your week, one tough moment, and one small thing that surprised you.',
            discussion_questions: [
                'If you could pause life for 24 hours and do anything without stress or cost, what would you do and why?',
                'What are some things people our age chase to feel happy or fulfilled — and do they actually last?',
                'What stood out to you or made you curious from today\'s Alpha Youth episode?',
                'If you could ask God one honest question right now with zero judgment, what would you ask?'
            ],
            facilitator_pairings: [
                {
                    group_name: 'Fire Circle A (SHS & College)',
                    lead_name: 'Assigned Lead Facilitator',
                    co_lead_name: 'Assigned Co-Facilitator'
                },
                {
                    group_name: 'Fire Circle B (JHS & First-Timers)',
                    lead_name: 'Assigned Lead Facilitator',
                    co_lead_name: 'Assigned Co-Facilitator'
                }
            ],
            host_notes: 'Keep the tone warm, unhurried, and zero-pressure. Listen more than you talk — every honest question is welcome, and nobody is forced to speak. Arrive 15 minutes early to greet first-timers by name.',
            status: 'published'
        },
        {
            series_name: 'Alpha Youth 2027',
            week_number: 2,
            title: 'Jesus: Who Is He?',
            session_date: week2Date,
            episode_link: 'https://alphayouth.org',
            icebreaker: 'Two Truths & a Myth: Tell the circle two real facts about yourself and one funny made-up one — let everyone guess!',
            discussion_questions: [
                'Growing up, what was your first impression or picture of who Jesus is?',
                'In the episode, what surprised you most about the way Jesus treated ordinary or overlooked people?',
                'Jesus made bold claims about Himself — how do you personally react when you hear those claims?',
                'What is one quality of Jesus you would love to see more of in our community or your own life?'
            ],
            facilitator_pairings: [
                {
                    group_name: 'Fire Circle A (SHS & College)',
                    lead_name: 'Assigned Lead Facilitator',
                    co_lead_name: 'Assigned Co-Facilitator'
                },
                {
                    group_name: 'Fire Circle B (JHS & First-Timers)',
                    lead_name: 'Assigned Lead Facilitator',
                    co_lead_name: 'Assigned Co-Facilitator'
                }
            ],
            host_notes: 'Welcome back everyone from Week 1 and introduce any new guests warmly. Affirm honest doubts without rushing to give textbook answers — let the circle feel safe and genuinely heard.',
            status: 'published'
        }
    ];
}

const FACILITATOR_HUB_SCHEMA_STATEMENTS = Object.freeze([
    `CREATE TABLE IF NOT EXISTS facilitator_prep_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        series_name TEXT NOT NULL DEFAULT 'Alpha Youth 2027',
        week_number INTEGER NOT NULL DEFAULT 1,
        title TEXT NOT NULL,
        session_date TEXT NOT NULL,
        episode_link TEXT,
        icebreaker TEXT,
        discussion_questions_json TEXT NOT NULL DEFAULT '[]',
        facilitator_pairings_json TEXT NOT NULL DEFAULT '[]',
        host_notes TEXT,
        status TEXT NOT NULL DEFAULT 'published',
        created_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_fhub_prep_date_status
     ON facilitator_prep_sessions (session_date ASC, status, week_number ASC)`,
    `CREATE TABLE IF NOT EXISTS facilitator_prep_checkins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        prep_session_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        youth_id INTEGER,
        facilitator_name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'ready',
        checked_in_at TEXT NOT NULL,
        UNIQUE(prep_session_id, user_id)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_fhub_checkins_prep
     ON facilitator_prep_checkins (prep_session_id, status)`,
    `CREATE TABLE IF NOT EXISTS facilitator_debrief_pulses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        prep_session_id INTEGER,
        small_group_id INTEGER,
        group_label TEXT NOT NULL,
        session_date TEXT NOT NULL,
        author_user_id INTEGER NOT NULL,
        author_youth_id INTEGER,
        author_name TEXT NOT NULL,
        vibe_score INTEGER NOT NULL,
        attendee_count INTEGER,
        highlight_text TEXT NOT NULL,
        prayer_or_support_note TEXT,
        flagged_youth_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_fhub_debriefs_date
     ON facilitator_debrief_pulses (session_date DESC, id DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_fhub_debriefs_author
     ON facilitator_debrief_pulses (author_user_id, created_at DESC)`,
    `CREATE TABLE IF NOT EXISTS facilitator_cover_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        prep_session_id INTEGER,
        small_group_id INTEGER,
        group_label TEXT NOT NULL,
        session_date TEXT NOT NULL,
        role_needed TEXT NOT NULL,
        requester_user_id INTEGER NOT NULL,
        requester_youth_id INTEGER,
        requester_name TEXT NOT NULL,
        reason TEXT,
        status TEXT NOT NULL DEFAULT 'open',
        cover_user_id INTEGER,
        cover_youth_id INTEGER,
        cover_name TEXT,
        covered_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_fhub_covers_status_date
     ON facilitator_cover_requests (status, session_date ASC, id DESC)`
]);

/**
 * Strictly additive, idempotent schema initialization and starter seeding
 * for the Sprint 4B Facilitator Collaboration Hub.
 */
async function initFacilitatorHubSchema(db, options = {}) {
    if (!db || typeof db.run !== 'function') {
        throw new TypeError('A SQLite database instance is required for initFacilitatorHubSchema');
    }

    const nowFn = typeof options.getManilaTime === 'function'
        ? options.getManilaTime
        : () => getManilaTimestampString();

    for (const sql of FACILITATOR_HUB_SCHEMA_STATEMENTS) {
        await runStatement(db, sql);
    }

    const countRow = await getStatement(
        db,
        `SELECT COUNT(*) AS cnt FROM facilitator_prep_sessions`
    );

    if (!countRow || Number(countRow.cnt) === 0) {
        const nowStr = nowFn();
        const todayYmd = getManilaTodayYmd();
        const starters = buildStarterPrepSessions(todayYmd);

        for (const item of starters) {
            await runStatement(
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
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'system-seed', ?, ?)`,
                [
                    item.series_name,
                    item.week_number,
                    item.title,
                    item.session_date,
                    item.episode_link,
                    item.icebreaker,
                    JSON.stringify(item.discussion_questions),
                    JSON.stringify(item.facilitator_pairings),
                    item.host_notes,
                    item.status,
                    nowStr,
                    nowStr
                ]
            );
        }
    }

    return { initialized: true };
}

module.exports = {
    VALID_PREP_STATUSES,
    VALID_CHECKIN_STATUSES,
    VALID_COVER_ROLES,
    VALID_COVER_STATUSES,
    FACILITATOR_HUB_SCHEMA_STATEMENTS,
    getManilaTimestampString,
    getManilaTodayYmd,
    parseYmdDate,
    addDaysYmd,
    buildStarterPrepSessions,
    initFacilitatorHubSchema
};
