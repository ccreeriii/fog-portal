'use strict';

/**
 * FOG Portal v162 — Ember Haven 3D Schema & Server-Authoritative Economy Helpers
 * lib/ember-haven-schema.js
 *
 * Additive-only SQLite migrations safe under PRAGMA foreign_keys = ON.
 * Zero PII stored in sanctuary/profile/run/blessing tables.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const TREE_STAGE_THRESHOLDS = Object.freeze([0, 100, 300, 600, 1000, 1600, 2500]);
const TREE_STAGE_NAMES = Object.freeze([
    'Tender Sprout',
    'Morning Sapling',
    'Living Vine',
    'Lantern Bough',
    'Golden Canopy',
    'Radiant Grove',
    'Eternal Sanctuary'
]);

const LANTERN_LEVEL_THRESHOLDS = Object.freeze([0, 40, 120, 260, 500]);

const DAILY_WATER_PERSONAL = 25;
const DAILY_WATER_COMMUNITY = 25;
const DAILY_WATER_LIFE_POINTS = 15;
const DAILY_RESCUE_MAX_LIFE_POINTS = 25;

const BLESSING_DAILY_CAP = 3;
const BLESSING_RECIPIENT_WATER = 10;
const BLESSING_SENDER_SPARKS = 5;
const BLESSING_COMMUNITY_WATER = 10;

const CHAPTER_COMPLETION_WATER = 20;
const CHAPTER_COMPLETION_SPARKS = 15;
const CHAPTER_SPRITE_BONUS_SPARKS = 10;
const CHAPTER_COMPLETION_LIFE_POINTS = 15;

function dbRun(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            return resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function pad2(n) {
    return String(n).padStart(2, '0');
}

function getManilaDateKey(nowDate = new Date()) {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Manila',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(nowDate);
    const map = {};
    for (let i = 0; i < parts.length; i += 1) {
        if (parts[i].type !== 'literal') map[parts[i].type] = parts[i].value;
    }
    return `${map.year}-${map.month}-${map.day}`;
}

function getManilaTimestamp(nowDate = new Date()) {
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
    for (let i = 0; i < parts.length; i += 1) {
        if (parts[i].type !== 'literal') map[parts[i].type] = parts[i].value;
    }
    const hour = map.hour === '24' ? '00' : map.hour;
    return `${map.year}-${map.month}-${map.day} ${hour}:${map.minute}:${map.second}`;
}

function getYesterdayDateKey(dateKey) {
    const match = String(dateKey || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const utcMs = Date.UTC(year, month - 1, day) - MS_PER_DAY;
    const prev = new Date(utcMs);
    return `${prev.getUTCFullYear()}-${pad2(prev.getUTCMonth() + 1)}-${pad2(prev.getUTCDate())}`;
}

function getDailySeed(dateKey) {
    const clean = /^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ''))
        ? String(dateKey)
        : getManilaDateKey();
    return `fog-${clean}`;
}

function computeTreeStage(communityWaterTotal) {
    const water = Math.max(0, Math.floor(Number(communityWaterTotal) || 0));
    let stageIndex = 0;
    for (let i = 0; i < TREE_STAGE_THRESHOLDS.length; i += 1) {
        if (water >= TREE_STAGE_THRESHOLDS[i]) {
            stageIndex = i;
        }
    }
    const stage = stageIndex + 1; // 1..7
    const currentStageFloor = TREE_STAGE_THRESHOLDS[stageIndex];
    const nextStageWater = stageIndex + 1 < TREE_STAGE_THRESHOLDS.length
        ? TREE_STAGE_THRESHOLDS[stageIndex + 1]
        : null;
    let stageProgressPct = 100;
    if (nextStageWater !== null && nextStageWater > currentStageFloor) {
        stageProgressPct = Math.max(
            0,
            Math.min(100, Math.round(((water - currentStageFloor) / (nextStageWater - currentStageFloor)) * 100))
        );
    }
    return {
        stage,
        stageName: TREE_STAGE_NAMES[stageIndex] || TREE_STAGE_NAMES[0],
        currentStageFloor,
        nextStageWater,
        stageProgressPct
    };
}

function computeLanternLevel(emberSparks) {
    const sparks = Math.max(0, Math.floor(Number(emberSparks) || 0));
    let level = 1;
    for (let i = 0; i < LANTERN_LEVEL_THRESHOLDS.length; i += 1) {
        if (sparks >= LANTERN_LEVEL_THRESHOLDS[i]) {
            level = i + 1;
        }
    }
    return Math.min(5, Math.max(1, level));
}

function computeRescueRewards({ rescuedCount, beaconsLit, durationSec }) {
    const rescued = Math.max(0, Math.min(12, Math.floor(Number(rescuedCount) || 0)));
    const beacons = Math.max(0, Math.min(6, Math.floor(Number(beaconsLit) || 0)));
    const duration = Math.max(5, Math.min(300, Math.floor(Number(durationSec) || 5)));

    const baseScore = rescued * 150 + beacons * 120;
    const speedBonus = rescued > 0 ? Math.max(0, Math.round((120 - Math.min(duration, 120)) * 2)) : 0;
    const fullRescueBonus = rescued >= 7 ? 300 : 0;
    const allBeaconsBonus = beacons >= 3 ? 150 : 0;
    const score = baseScore + speedBonus + fullRescueBonus + allBeaconsBonus;

    const sparksEarned = rescued * 6 + beacons * 8 + (rescued >= 7 ? 12 : 0);
    const waterEarned = (rescued === 0 && beacons === 0)
        ? 5
        : (10 + rescued * 3 + beacons * 5);

    const eligibleLifePoints = (rescued > 0 || beacons > 0)
        ? Math.min(DAILY_RESCUE_MAX_LIFE_POINTS, Math.max(5, rescued * 3 + beacons * 2))
        : 0;

    return {
        score,
        sparksEarned,
        waterEarned,
        eligibleLifePoints
    };
}

async function initEmberHavenSchema(db, options = {}) {
    if (!db || typeof db.run !== 'function') {
        throw new TypeError('A valid SQLite database instance is required for initEmberHavenSchema.');
    }

    const nowTs = typeof options.getManilaTime === 'function'
        ? options.getManilaTime()
        : getManilaTimestamp();

    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS ember_haven_sanctuary (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            community_water_total INTEGER NOT NULL DEFAULT 0,
            community_sparks_total INTEGER NOT NULL DEFAULT 0,
            tree_stage INTEGER NOT NULL DEFAULT 1,
            total_rescued INTEGER NOT NULL DEFAULT 0,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`
    );

    await dbRun(
        db,
        `INSERT OR IGNORE INTO ember_haven_sanctuary (
            id, community_water_total, community_sparks_total, tree_stage, total_rescued, updated_at
        ) VALUES (1, 0, 0, 1, 0, ?)`,
        [nowTs]
    );

    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS ember_haven_profiles (
            youth_id INTEGER PRIMARY KEY,
            living_water INTEGER NOT NULL DEFAULT 0,
            ember_sparks INTEGER NOT NULL DEFAULT 0,
            streak_days INTEGER NOT NULL DEFAULT 0,
            best_streak INTEGER NOT NULL DEFAULT 0,
            last_watered_date TEXT,
            lantern_level INTEGER NOT NULL DEFAULT 1,
            total_rescued INTEGER NOT NULL DEFAULT 0,
            best_rescue_score INTEGER NOT NULL DEFAULT 0,
            sanctuary_theme TEXT NOT NULL DEFAULT 'golden_hour',
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS ember_haven_daily_runs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            youth_id INTEGER NOT NULL,
            run_date TEXT NOT NULL,
            mode TEXT NOT NULL DEFAULT 'solo_daily',
            map_seed TEXT NOT NULL,
            rescued_count INTEGER NOT NULL,
            beacons_lit INTEGER NOT NULL,
            duration_sec INTEGER NOT NULL,
            score INTEGER NOT NULL,
            sparks_earned INTEGER NOT NULL,
            water_earned INTEGER NOT NULL,
            life_points_awarded INTEGER NOT NULL DEFAULT 0,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_ember_haven_daily_runs_youth_date
         ON ember_haven_daily_runs (youth_id, run_date)`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_ember_haven_daily_runs_date_score
         ON ember_haven_daily_runs (run_date, score DESC)`
    );

    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS ember_haven_blessings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            from_youth_id INTEGER NOT NULL,
            to_youth_id INTEGER NOT NULL,
            blessing_date TEXT NOT NULL,
            kind TEXT NOT NULL DEFAULT 'spark',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(from_youth_id, to_youth_id, blessing_date),
            FOREIGN KEY (from_youth_id) REFERENCES youth(id) ON DELETE CASCADE,
            FOREIGN KEY (to_youth_id) REFERENCES youth(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_ember_haven_blessings_from_date
         ON ember_haven_blessings (from_youth_id, blessing_date)`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_ember_haven_blessings_to_date
         ON ember_haven_blessings (to_youth_id, blessing_date)`
    );

    // v164: Alpha Youth 10-Session Companion Campaign Settings & Per-Chapter Progress
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS ember_haven_campaign_settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            unlocked_up_to INTEGER NOT NULL DEFAULT 10 CHECK (unlocked_up_to >= 1 AND unlocked_up_to <= 10),
            open_all INTEGER NOT NULL DEFAULT 1 CHECK (open_all IN (0, 1)),
            season_label TEXT DEFAULT 'Alpha Youth Series',
            updated_by INTEGER,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`
    );

    await dbRun(
        db,
        `INSERT OR IGNORE INTO ember_haven_campaign_settings (
            id, unlocked_up_to, open_all, season_label, updated_by, updated_at
        ) VALUES (1, 10, 1, 'Alpha Youth Series', NULL, ?)`,
        [nowTs]
    );

    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS ember_haven_chapter_progress (
            youth_id INTEGER NOT NULL,
            session_number INTEGER NOT NULL CHECK (session_number >= 1 AND session_number <= 10),
            mode_played TEXT NOT NULL DEFAULT 'before',
            completed_before INTEGER NOT NULL DEFAULT 0,
            completed_after INTEGER NOT NULL DEFAULT 0,
            relic_unlocked INTEGER NOT NULL DEFAULT 0,
            sprite_found INTEGER NOT NULL DEFAULT 0,
            best_score INTEGER NOT NULL DEFAULT 0,
            life_points_awarded INTEGER NOT NULL DEFAULT 0,
            reflection_note TEXT,
            completed_at TEXT,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (youth_id, session_number),
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_ember_haven_chapter_progress_youth
         ON ember_haven_chapter_progress (youth_id, relic_unlocked)`
    );
}

module.exports = {
    TREE_STAGE_THRESHOLDS,
    TREE_STAGE_NAMES,
    LANTERN_LEVEL_THRESHOLDS,
    DAILY_WATER_PERSONAL,
    DAILY_WATER_COMMUNITY,
    DAILY_WATER_LIFE_POINTS,
    DAILY_RESCUE_MAX_LIFE_POINTS,
    BLESSING_DAILY_CAP,
    BLESSING_RECIPIENT_WATER,
    BLESSING_SENDER_SPARKS,
    BLESSING_COMMUNITY_WATER,
    CHAPTER_COMPLETION_WATER,
    CHAPTER_COMPLETION_SPARKS,
    CHAPTER_SPRITE_BONUS_SPARKS,
    CHAPTER_COMPLETION_LIFE_POINTS,
    getManilaDateKey,
    getManilaTimestamp,
    getYesterdayDateKey,
    getDailySeed,
    computeTreeStage,
    computeLanternLevel,
    computeRescueRewards,
    initEmberHavenSchema
};
