'use strict';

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

function allStatement(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => {
            if (error) return reject(error);
            return resolve(rows || []);
        });
    });
}

const EMBERCARE_PERMISSIONS = Object.freeze([
    'access_shepherd_lead',
    'access_ministry_care',
    'access_facilitator_care',
    'access_facilitator_trainee'
]);

const VALID_CARE_STATUSES = Object.freeze([
    'active',
    'needs_checkin',
    'contacted',
    'busy_school_work',
    'praying',
    'back_active',
    'inactive_moved'
]);

const VALID_TOUCHPOINT_CHANNELS = Object.freeze([
    'messenger',
    'in_person',
    'call_text',
    'home_visit',
    'prayed',
    'other'
]);

const VALID_ENERGY_LEVELS = Object.freeze([
    'energized',
    'steady',
    'stretched',
    'need_rest'
]);

const DEFAULT_EVENT_ROLE_TEMPLATES = Object.freeze([
    {
        name: 'Saturday GIG Standard Crew',
        description: 'Core worship, production, welcome, hospitality, and intercession crew for Saturday GIG gatherings.',
        roles: [
            { role_name: 'Worship Lead', sub_role: 'Seraphs' },
            { role_name: 'Music / Seraphs', sub_role: 'Band & Vocals' },
            { role_name: 'Sound & Tech / Levites', sub_role: 'Audio & Mixer' },
            { role_name: 'Media & Slides', sub_role: 'Lyrics & Visuals' },
            { role_name: 'Ushering & Welcome', sub_role: 'Hospitality & Seating' },
            { role_name: 'Check-In Station', sub_role: 'QR Scan & First-Timers' },
            { role_name: 'Food & Hospitality', sub_role: 'Fellowship & Refreshments' },
            { role_name: 'Intercession / Watchtower', sub_role: 'Pre-Service & Live Prayer' }
        ]
    },
    {
        name: 'Alpha Youth Series Run',
        description: 'Standard host, video tech, Fire Circle facilitators, hospitality, and prayer team for an Alpha Youth session.',
        roles: [
            { role_name: 'Session Host / MC', sub_role: 'Main Session' },
            { role_name: 'Video & Tech', sub_role: 'Episode Playback & Audio' },
            { role_name: 'Fire Circle Facilitator', sub_role: 'Small Group Discussion' },
            { role_name: 'Co-Facilitator', sub_role: 'Small Group Support' },
            { role_name: 'Food & Snacks', sub_role: 'Fellowship Table' },
            { role_name: 'Welcome & Check-In', sub_role: 'Guest Registration' },
            { role_name: 'Intercession', sub_role: 'Watchtower Coverage' }
        ]
    },
    {
        name: 'Youth Hangout Crew',
        description: 'Lightweight coordination, games, music, food, registration, and media team for FOG Youth Hangouts.',
        roles: [
            { role_name: 'Event Coordinator', sub_role: 'Overall Lead' },
            { role_name: 'Games & Icebreakers', sub_role: 'Program & Fun' },
            { role_name: 'Music & Jam', sub_role: 'Acoustic & Worship' },
            { role_name: 'Food & Refreshments', sub_role: 'Snacks & Drinks' },
            { role_name: 'Registration & Check-In', sub_role: 'Attendance & Guests' },
            { role_name: 'Documentation & Photos', sub_role: 'Media & Highlights' }
        ]
    }
]);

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

async function initializeEmberCareAndRolesSchema(database, options = {}) {
    if (!database) {
        throw new Error('Database instance is required for initializeEmberCareAndRolesSchema.');
    }

    const nowFn = typeof options.getManilaTime === 'function'
        ? options.getManilaTime
        : () => getManilaTimestampString();

    await runStatement(
        database,
        `CREATE TABLE IF NOT EXISTS embercare_profiles (
            youth_id INTEGER PRIMARY KEY,
            care_status TEXT DEFAULT 'active',
            assigned_shepherd_youth_id INTEGER,
            next_checkin_date TEXT,
            tags_json TEXT DEFAULT '[]',
            updated_by TEXT,
            updated_at TEXT NOT NULL
        )`
    );

    await runStatement(
        database,
        `CREATE TABLE IF NOT EXISTS embercare_notes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            youth_id INTEGER NOT NULL,
            author_user_id INTEGER,
            author_youth_id INTEGER,
            author_name TEXT NOT NULL,
            channel TEXT NOT NULL,
            note_text TEXT NOT NULL,
            status_after TEXT,
            next_checkin_date TEXT,
            is_restricted INTEGER DEFAULT 0,
            created_at TEXT NOT NULL
        )`
    );

    await runStatement(
        database,
        `CREATE TABLE IF NOT EXISTS embercare_leader_pulses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            youth_id INTEGER,
            leader_name TEXT NOT NULL,
            energy_level TEXT NOT NULL,
            note TEXT,
            created_at TEXT NOT NULL
        )`
    );

    await runStatement(
        database,
        `CREATE TABLE IF NOT EXISTS event_role_templates (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            description TEXT,
            roles_json TEXT NOT NULL,
            created_by TEXT,
            created_at TEXT NOT NULL
        )`
    );

    await runStatement(
        database,
        `CREATE TABLE IF NOT EXISTS embercare_campfire_sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            event_id INTEGER,
            session_date TEXT NOT NULL,
            facilitator_youth_id INTEGER NOT NULL,
            co_facilitator_youth_id INTEGER,
            notes TEXT,
            created_by TEXT,
            created_at TEXT NOT NULL
        )`
    );

    await runStatement(
        database,
        `CREATE TABLE IF NOT EXISTS embercare_campfire_members (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id INTEGER NOT NULL,
            youth_id INTEGER NOT NULL,
            UNIQUE(session_id, youth_id)
        )`
    );

    await runStatement(
        database,
        `CREATE TABLE IF NOT EXISTS embercare_ministry_scopes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            ministry_id INTEGER NOT NULL,
            UNIQUE(user_id, ministry_id)
        )`
    );

    // Guarded additive columns on small_groups (Fire Circle vs Campfire + Co-Leader)
    const smallGroupCols = await allStatement(database, `PRAGMA table_info(small_groups)`).catch(() => []);
    if (Array.isArray(smallGroupCols) && smallGroupCols.length > 0) {
        const colSet = new Set(smallGroupCols.map(c => String(c && c.name || '').toLowerCase()));
        if (!colSet.has('group_type')) {
            try {
                await runStatement(database, `ALTER TABLE small_groups ADD COLUMN group_type TEXT DEFAULT 'fire_circle'`);
            } catch (err) {
                if (!/duplicate column name/i.test(String(err && err.message))) throw err;
            }
        }
        if (!colSet.has('co_leader_id')) {
            try {
                await runStatement(database, `ALTER TABLE small_groups ADD COLUMN co_leader_id INTEGER`);
            } catch (err) {
                if (!/duplicate column name/i.test(String(err && err.message))) throw err;
            }
        }
    }

    await runStatement(
        database,
        `CREATE INDEX IF NOT EXISTS idx_embercare_notes_youth_created
         ON embercare_notes (youth_id, created_at DESC, id DESC)`
    );
    await runStatement(
        database,
        `CREATE INDEX IF NOT EXISTS idx_embercare_profiles_status
         ON embercare_profiles (care_status)`
    );
    await runStatement(
        database,
        `CREATE INDEX IF NOT EXISTS idx_embercare_profiles_shepherd
         ON embercare_profiles (assigned_shepherd_youth_id)`
    );
    await runStatement(
        database,
        `CREATE INDEX IF NOT EXISTS idx_embercare_pulses_created
         ON embercare_leader_pulses (created_at DESC, id DESC)`
    );
    await runStatement(
        database,
        `CREATE INDEX IF NOT EXISTS idx_ec_campfire_sessions_fac
         ON embercare_campfire_sessions (facilitator_youth_id, session_date DESC)`
    );
    await runStatement(
        database,
        `CREATE INDEX IF NOT EXISTS idx_ec_campfire_sessions_cofac
         ON embercare_campfire_sessions (co_facilitator_youth_id, session_date DESC)`
    );
    await runStatement(
        database,
        `CREATE INDEX IF NOT EXISTS idx_ec_campfire_members_session
         ON embercare_campfire_members (session_id)`
    );
    await runStatement(
        database,
        `CREATE INDEX IF NOT EXISTS idx_ec_campfire_members_youth
         ON embercare_campfire_members (youth_id)`
    );
    await runStatement(
        database,
        `CREATE INDEX IF NOT EXISTS idx_ec_ministry_scopes_user
         ON embercare_ministry_scopes (user_id)`
    );

    const existingCountRow = await getStatement(
        database,
        `SELECT COUNT(*) AS cnt FROM event_role_templates`
    );
    const existingCount = existingCountRow ? Number(existingCountRow.cnt || 0) : 0;
    let seededTemplates = 0;

    if (existingCount === 0) {
        const createdAt = nowFn();
        for (const tpl of DEFAULT_EVENT_ROLE_TEMPLATES) {
            const res = await runStatement(
                database,
                `INSERT OR IGNORE INTO event_role_templates
                    (name, description, roles_json, created_by, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                [
                    tpl.name,
                    tpl.description,
                    JSON.stringify(tpl.roles),
                    'System',
                    createdAt
                ]
            );
            if (res && res.changes > 0) seededTemplates += 1;
        }
    }

    return {
        seededTemplates
    };
}

module.exports = {
    EMBERCARE_PERMISSIONS,
    VALID_CARE_STATUSES,
    VALID_TOUCHPOINT_CHANNELS,
    VALID_ENERGY_LEVELS,
    DEFAULT_EVENT_ROLE_TEMPLATES,
    getManilaTimestampString,
    initializeEmberCareAndRolesSchema
};
