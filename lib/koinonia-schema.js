'use strict';

/**
 * FOG Portal v166 — Koinonia 3D Schema, Dynamic Activity Registry & Screen-Time Helpers
 * lib/koinonia-schema.js
 *
 * Strictly additive SQLite migrations safe under PRAGMA foreign_keys = ON.
 * Zero PII stored in Koinonia tables.
 */

const {
    getManilaDateKey,
    getManilaTimestamp
} = require('./ember-haven-schema');

const SCREENTIME_MIN_LIMIT = 10;
const SCREENTIME_MAX_LIMIT = 180;
const SCREENTIME_DEFAULT_WEEKDAY_MIN = 60;
const SCREENTIME_DEFAULT_WEEKEND_MIN = 75;
const SCREENTIME_MAX_BOOST_MIN = 120;
const SCREENTIME_ALLOWED_MODES = Object.freeze(new Set(['daily', '6h_window']));

const ACTIVITY_GROUP_KEYS = Object.freeze(new Set([
    'gathering',
    'formation',
    'fellowship',
    'service',
    'external'
]));

const EXTERNAL_PARTICIPATION_ROLES = Object.freeze(new Set(['attended', 'served']));
const EXTERNAL_ACTIVITY_DAILY_CAP = 5;
const EXTERNAL_ACTIVITY_WATER_REWARD = 10;
const EXTERNAL_ACTIVITY_SPARKS_REWARD = 10;

const DEFAULT_KOINONIA_ACTIVITY_CATEGORIES = Object.freeze([
    {
        slug: 'saturday_gig',
        name: 'Saturday GiG / Weekly Gathering',
        group_key: 'gathering',
        icon: '🔥',
        is_external: 0,
        sort_order: 1
    },
    {
        slug: 'alpha_youth',
        name: 'Alpha Youth Series & Day',
        group_key: 'formation',
        icon: '🧭',
        is_external: 0,
        sort_order: 2
    },
    {
        slug: 'fire_circle',
        name: 'Fire Circle Small Group',
        group_key: 'fellowship',
        icon: '⭕',
        is_external: 0,
        sort_order: 3
    },
    {
        slug: 'campfire',
        name: 'Campfire / Youth Hangout / Jam Out',
        group_key: 'fellowship',
        icon: '🏕️',
        is_external: 0,
        sort_order: 4
    },
    {
        slug: 'leadership_training',
        name: 'Leadership Training & Core Formation',
        group_key: 'formation',
        icon: '🛡️',
        is_external: 0,
        sort_order: 5
    },
    {
        slug: 'facilitator_training',
        name: 'Facilitators Training / FOG Equip',
        group_key: 'formation',
        icon: '🎓',
        is_external: 0,
        sort_order: 6
    },
    {
        slug: 'sports_fest',
        name: 'Sports Fest / Fit Quest',
        group_key: 'fellowship',
        icon: '🏅',
        is_external: 0,
        sort_order: 7
    },
    {
        slug: 'retreat_camp',
        name: 'Youth Camp / Retreat / Recollection',
        group_key: 'formation',
        icon: '⛰️',
        is_external: 0,
        sort_order: 8
    },
    {
        slug: 'worship_prayer',
        name: 'Worship Night / Prayer Vigil',
        group_key: 'gathering',
        icon: '🎵',
        is_external: 0,
        sort_order: 9
    },
    {
        slug: 'outreach_mission',
        name: 'Parish / School / Community Outreach',
        group_key: 'service',
        icon: '🌊',
        is_external: 0,
        sort_order: 10
    },
    {
        slug: 'charity_service',
        name: 'Mercy & Community Service Drive',
        group_key: 'service',
        icon: '🤝',
        is_external: 0,
        sort_order: 11
    },
    {
        slug: 'external_gathering',
        name: 'External Gathering & Service (e.g. National Youth Congress, Partner Community)',
        group_key: 'external',
        icon: '🌍',
        is_external: 1,
        sort_order: 12
    }
]);

function dbRun(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            return resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function isManilaWeekend(nowDate = new Date()) {
    try {
        const weekday = new Intl.DateTimeFormat('en-US', {
            timeZone: 'Asia/Manila',
            weekday: 'short'
        }).format(nowDate);
        return weekday === 'Sat' || weekday === 'Sun';
    } catch (_err) {
        const day = nowDate.getUTCDay();
        return day === 0 || day === 6;
    }
}

function clampInt(value, min, max, fallback) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(min, Math.min(max, Math.floor(num)));
}

function computeScreenTimeState(settingsRow, usedSeconds, options = {}) {
    const nowDate = options.nowDate instanceof Date ? options.nowDate : new Date();
    const nowMs = nowDate.getTime();
    const playDate = options.playDate || getManilaDateKey(nowDate);
    const isWeekend = typeof options.isWeekend === 'boolean'
        ? options.isWeekend
        : isManilaWeekend(nowDate);

    const enabled = settingsRow && settingsRow.enabled !== undefined
        ? Boolean(Number(settingsRow.enabled))
        : true;
    const weekdayLimitMin = clampInt(
        settingsRow && settingsRow.weekday_limit_min,
        SCREENTIME_MIN_LIMIT,
        SCREENTIME_MAX_LIMIT,
        SCREENTIME_DEFAULT_WEEKDAY_MIN
    );
    const weekendLimitMin = clampInt(
        settingsRow && settingsRow.weekend_limit_min,
        SCREENTIME_MIN_LIMIT,
        SCREENTIME_MAX_LIMIT,
        SCREENTIME_DEFAULT_WEEKEND_MIN
    );
    const specialBoostMin = clampInt(
        settingsRow && settingsRow.special_boost_min,
        0,
        SCREENTIME_MAX_BOOST_MIN,
        0
    );
    const specialBoostLabel = String((settingsRow && settingsRow.special_boost_label) || '').trim().slice(0, 80);
    const specialBoostUntil = settingsRow && settingsRow.special_boost_until
        ? String(settingsRow.special_boost_until).trim()
        : null;
    const rawScheduleMode = String((settingsRow && settingsRow.schedule_mode) || 'daily').trim();
    const scheduleMode = SCREENTIME_ALLOWED_MODES.has(rawScheduleMode) ? rawScheduleMode : 'daily';

    // Special occasion boost is automatically ignored once expired
    let activeBoostMin = 0;
    let activeBoostLabel = '';
    if (specialBoostMin > 0) {
        if (!specialBoostUntil) {
            activeBoostMin = specialBoostMin;
            activeBoostLabel = specialBoostLabel || 'Special Event Boost';
        } else {
            const untilMs = Date.parse(specialBoostUntil);
            if (Number.isFinite(untilMs) && untilMs > nowMs) {
                activeBoostMin = specialBoostMin;
                activeBoostLabel = specialBoostLabel || 'Special Event Boost';
            }
        }
    }

    const baseLimitMin = isWeekend ? weekendLimitMin : weekdayLimitMin;
    const effectiveLimitMin = baseLimitMin + activeBoostMin;
    const effectiveLimitSeconds = effectiveLimitMin * 60;
    const used = Math.max(0, Math.floor(Number(usedSeconds) || 0));
    const remainingSeconds = enabled ? Math.max(0, effectiveLimitSeconds - used) : effectiveLimitSeconds;
    const isRestMode = Boolean(enabled && used >= effectiveLimitSeconds);

    return {
        enabled,
        playDate,
        isWeekend,
        weekdayLimitMin,
        weekendLimitMin,
        baseLimitMin,
        specialBoostMin,
        specialBoostLabel,
        specialBoostUntil,
        activeBoostMin,
        activeBoostLabel,
        effectiveLimitMin,
        usedSeconds: used,
        remainingSeconds,
        remainingMinutes: Math.ceil(remainingSeconds / 60),
        isRestMode,
        scheduleMode,
        canManageSettings: Boolean(options.canManageSettings)
    };
}

async function initKoinoniaSchema(db, options = {}) {
    if (!db || typeof db.run !== 'function') {
        throw new TypeError('A valid SQLite database instance is required for initKoinoniaSchema.');
    }

    const nowTs = typeof options.getManilaTime === 'function'
        ? options.getManilaTime()
        : getManilaTimestamp();

    // 1. Dynamic Leader-Configurable Screen-Time Guardrails (singleton id = 1)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_screentime_settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
            weekday_limit_min INTEGER NOT NULL DEFAULT 60 CHECK (weekday_limit_min >= 10 AND weekday_limit_min <= 180),
            weekend_limit_min INTEGER NOT NULL DEFAULT 75 CHECK (weekend_limit_min >= 10 AND weekend_limit_min <= 180),
            special_boost_min INTEGER NOT NULL DEFAULT 0 CHECK (special_boost_min >= 0 AND special_boost_min <= 120),
            special_boost_label TEXT DEFAULT '',
            special_boost_until TEXT,
            schedule_mode TEXT NOT NULL DEFAULT 'daily' CHECK (schedule_mode IN ('daily', '6h_window')),
            updated_by INTEGER,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`
    );

    await dbRun(
        db,
        `INSERT OR IGNORE INTO koinonia_screentime_settings (
            id, enabled, weekday_limit_min, weekend_limit_min,
            special_boost_min, special_boost_label, special_boost_until,
            schedule_mode, updated_by, updated_at
        ) VALUES (1, 1, 60, 75, 0, '', NULL, 'daily', NULL, ?)`,
        [nowTs]
    );

    // 2. Daily Playtime Ledger (Asia/Manila date-keyed per member)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_daily_playtime (
            youth_id INTEGER NOT NULL,
            play_date TEXT NOT NULL,
            active_seconds INTEGER NOT NULL DEFAULT 0,
            last_heartbeat_at TEXT,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (youth_id, play_date),
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_daily_playtime_date
         ON koinonia_daily_playtime (play_date)`
    );

    // 3. Dynamic 12-Category Community Activity Registry
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_activity_categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            slug TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            group_key TEXT NOT NULL CHECK (group_key IN ('gathering', 'formation', 'fellowship', 'service', 'external')),
            icon TEXT NOT NULL,
            is_external INTEGER NOT NULL DEFAULT 0 CHECK (is_external IN (0, 1)),
            is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_by INTEGER,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_activity_categories_active
         ON koinonia_activity_categories (is_active, sort_order, id)`
    );

    for (let i = 0; i < DEFAULT_KOINONIA_ACTIVITY_CATEGORIES.length; i += 1) {
        const cat = DEFAULT_KOINONIA_ACTIVITY_CATEGORIES[i];
        await dbRun(
            db,
            `INSERT OR IGNORE INTO koinonia_activity_categories (
                slug, name, group_key, icon, is_external, is_active, sort_order, created_by, created_at
            ) VALUES (?, ?, ?, ?, ?, 1, ?, NULL, ?)`,
            [cat.slug, cat.name, cat.group_key, cat.icon, cat.is_external, cat.sort_order, nowTs]
        );
    }

    // 4. External Activities & Inter-Community Service Log
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_external_activities (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            youth_id INTEGER NOT NULL,
            category_slug TEXT NOT NULL,
            title TEXT NOT NULL,
            organization TEXT NOT NULL,
            activity_date TEXT NOT NULL,
            participation_role TEXT NOT NULL DEFAULT 'attended' CHECK (participation_role IN ('attended', 'served')),
            note TEXT,
            verified_by INTEGER,
            verified_at TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_external_activities_youth_date
         ON koinonia_external_activities (youth_id, activity_date DESC, id DESC)`
    );
}

module.exports = {
    SCREENTIME_MIN_LIMIT,
    SCREENTIME_MAX_LIMIT,
    SCREENTIME_DEFAULT_WEEKDAY_MIN,
    SCREENTIME_DEFAULT_WEEKEND_MIN,
    SCREENTIME_MAX_BOOST_MIN,
    SCREENTIME_ALLOWED_MODES,
    ACTIVITY_GROUP_KEYS,
    EXTERNAL_PARTICIPATION_ROLES,
    EXTERNAL_ACTIVITY_DAILY_CAP,
    EXTERNAL_ACTIVITY_WATER_REWARD,
    EXTERNAL_ACTIVITY_SPARKS_REWARD,
    DEFAULT_KOINONIA_ACTIVITY_CATEGORIES,
    isManilaWeekend,
    computeScreenTimeState,
    initKoinoniaSchema
};
