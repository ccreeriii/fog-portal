'use strict';

/**
 * FOG Portal v162–v163 — Ember Haven 3D API Routes (Sanctuary, Rescue, Blessings, Presence & 2–4P Co-Op)
 * routes/ember-haven.js
 *
 * Security, Privacy & Integrity Contract:
 * - Auth required (401) on every endpoint via requireAuth.
 * - Server-derived identity ONLY (req.auth.youthId) — NEVER trusts client-supplied
 *   youth_id, score, sparks, water, or Life Points values.
 * - ZERO PII: exposes strictly public display names (full_name / first_name),
 *   sanctuary level, streak, lantern level, sparks, rescued counts, and co-op 3D pose.
 * - Offline idempotency guard (offlineIdempotencyMiddleware) on solo mutating endpoints.
 * - Server-enforced Asia/Manila daily caps on watering LP (+15 once/day), rescue LP
 *   (up to +25 once/day across solo AND co-op), and teammate blessings (max 3/day).
 */

const {
    DAILY_WATER_PERSONAL,
    DAILY_WATER_COMMUNITY,
    DAILY_WATER_LIFE_POINTS,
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
    computeRescueRewards
} = require('../lib/ember-haven-schema');

const {
    TOTAL_ALPHA_SESSIONS,
    ALPHA_YOUTH_CHAPTERS,
    getChapterBySession
} = require('../lib/alpha-youth-campaign');

const {
    createEmberHavenCoopManager,
    serializeRoom
} = require('../lib/ember-haven-coop');
const { batchHydrateLeaderboardAvatars } = require('../lib/koinonia-unlocks');

const MAP_SEED_REGEX = /^[A-Za-z0-9._-]{3,64}$/;
const ALLOWED_BLESSING_KINDS = Object.freeze(new Set(['spark', 'light', 'prayer']));
const ALLOWED_RUN_MODES = Object.freeze(new Set(['solo_daily']));
const ALLOWED_CHAPTER_PLAY_MODES = Object.freeze(new Set(['before', 'after']));

const GAME_NAME_WATERING = 'Ember Haven Sanctuary Watering';
const GAME_NAME_RESCUE = 'Ember Haven 3D Rescue';
const GAME_NAME_CHAPTER_PREFIX = 'Ember Haven Alpha Chapter';

const CAMPAIGN_PACING_PERMISSIONS = Object.freeze([
    'access_shepherd_lead',
    'access_events',
    'edit_entries',
    'access_embercare',
    'access_permissions'
]);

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

function extractFirstName(fullName) {
    const trimmed = String(fullName == null ? '' : fullName).trim();
    if (!trimmed) return 'Guardian';
    return trimmed.split(/\s+/)[0] || 'Guardian';
}

function setPrivateNoStoreHeaders(res) {
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
}

function resolveAuthenticatedYouthId(req) {
    const auth = req && req.auth ? req.auth : null;
    if (!auth) return null;
    return parsePositiveInt(auth.youthId);
}

function canManageCampaignPacing(auth) {
    if (!auth || !Array.isArray(auth.permissions)) return false;
    for (let i = 0; i < CAMPAIGN_PACING_PERMISSIONS.length; i += 1) {
        if (auth.permissions.includes(CAMPAIGN_PACING_PERMISSIONS[i])) {
            return true;
        }
    }
    return false;
}

function sanitizeCampaignSeasonLabel(raw) {
    const cleaned = String(raw == null ? '' : raw)
        .replace(/[<>]/g, '')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80);
    return cleaned || 'Alpha Youth Series';
}

function sanitizeReflectionNote(raw) {
    if (raw === null || raw === undefined) return null;
    const cleaned = String(raw)
        .replace(/[<>]/g, '')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 280);
    return cleaned || null;
}

function serializeCampaignSettings(row) {
    const unlockedRaw = Number(row && row.unlocked_up_to);
    const unlockedUpTo = Number.isInteger(unlockedRaw)
        ? Math.max(1, Math.min(TOTAL_ALPHA_SESSIONS, unlockedRaw))
        : TOTAL_ALPHA_SESSIONS;
    const openAll = row && row.open_all !== undefined ? Boolean(Number(row.open_all)) : true;
    const seasonLabel = sanitizeCampaignSeasonLabel(row && row.season_label);
    return {
        unlockedUpTo,
        unlocked_up_to: unlockedUpTo,
        openAll,
        open_all: openAll ? 1 : 0,
        seasonLabel,
        season_label: seasonLabel,
        updatedAt: row && row.updated_at ? String(row.updated_at) : null
    };
}

function serializeChapterProgressRow(row) {
    if (!row) {
        return {
            modePlayed: null,
            completedBefore: false,
            completedAfter: false,
            relicUnlocked: false,
            spriteFound: false,
            bestScore: 0,
            lifePointsAwarded: 0,
            completedAt: null,
            updatedAt: null
        };
    }
    return {
        modePlayed: row.mode_played ? String(row.mode_played) : 'before',
        completedBefore: Boolean(Number(row.completed_before)),
        completedAfter: Boolean(Number(row.completed_after)),
        relicUnlocked: Boolean(Number(row.relic_unlocked)),
        spriteFound: Boolean(Number(row.sprite_found)),
        bestScore: Math.max(0, Number(row.best_score) || 0),
        lifePointsAwarded: Math.max(0, Number(row.life_points_awarded) || 0),
        completedAt: row.completed_at ? String(row.completed_at) : null,
        updatedAt: row.updated_at ? String(row.updated_at) : null
    };
}

async function ensureCampaignSettingsRow(db, nowTs) {
    await dbRun(
        db,
        `INSERT OR IGNORE INTO ember_haven_campaign_settings (
            id, unlocked_up_to, open_all, season_label, updated_by, updated_at
        ) VALUES (1, 10, 1, 'Alpha Youth Series', NULL, ?)`,
        [nowTs]
    );
    return dbGet(db, `SELECT id, unlocked_up_to, open_all, season_label, updated_at FROM ember_haven_campaign_settings WHERE id = 1`);
}

async function loadUnlockedRelicsForYouth(db, youthId) {
    const rows = await dbAll(
        db,
        `SELECT session_number, relic_unlocked, sprite_found, completed_at
         FROM ember_haven_chapter_progress
         WHERE youth_id = ? AND relic_unlocked = 1
         ORDER BY session_number ASC`,
        [youthId]
    );
    const relics = [];
    for (let i = 0; i < rows.length; i += 1) {
        const ch = getChapterBySession(rows[i].session_number);
        if (!ch) continue;
        relics.push({
            sessionNumber: ch.sessionNumber,
            relicKey: ch.relicKey,
            relicName: ch.relicName,
            title: ch.title,
            subtitle: ch.subtitle,
            spriteFound: Boolean(Number(rows[i].sprite_found)),
            completedAt: rows[i].completed_at ? String(rows[i].completed_at) : null
        });
    }
    return relics;
}

function serializeSanctuary(row) {
    const waterTotal = Math.max(0, Number(row && row.community_water_total) || 0);
    const sparksTotal = Math.max(0, Number(row && row.community_sparks_total) || 0);
    const totalRescued = Math.max(0, Number(row && row.total_rescued) || 0);
    const stageInfo = computeTreeStage(waterTotal);
    return {
        id: 1,
        community_water_total: waterTotal,
        community_sparks_total: sparksTotal,
        tree_stage: stageInfo.stage,
        treeStage: stageInfo.stage,
        stage_name: stageInfo.stageName,
        stageName: stageInfo.stageName,
        stage_floor_water: stageInfo.currentStageFloor,
        next_stage_water: stageInfo.nextStageWater,
        nextStageWater: stageInfo.nextStageWater,
        stage_progress_pct: stageInfo.stageProgressPct,
        total_rescued: totalRescued,
        updated_at: row && row.updated_at ? String(row.updated_at) : null
    };
}

function serializeProfile(row, memberName) {
    const fullName = String(memberName || (row && row.full_name) || 'FOG Guardian').trim() || 'FOG Guardian';
    return {
        youth_id: Number(row.youth_id),
        display_name: fullName,
        full_name: fullName,
        first_name: extractFirstName(fullName),
        living_water: Math.max(0, Number(row.living_water) || 0),
        ember_sparks: Math.max(0, Number(row.ember_sparks) || 0),
        streak_days: Math.max(0, Number(row.streak_days) || 0),
        best_streak: Math.max(0, Number(row.best_streak) || 0),
        last_watered_date: row.last_watered_date ? String(row.last_watered_date) : null,
        lantern_level: computeLanternLevel(row.ember_sparks),
        total_rescued: Math.max(0, Number(row.total_rescued) || 0),
        best_rescue_score: Math.max(0, Number(row.best_rescue_score) || 0),
        sanctuary_theme: row.sanctuary_theme ? String(row.sanctuary_theme) : 'golden_hour',
        updated_at: row.updated_at ? String(row.updated_at) : null
    };
}

function serializeGuardianLeaderboardRow(row, index, avatarMap = null) {
    const fullName = String(row && row.name ? row.name : 'FOG Guardian').trim() || 'FOG Guardian';
    const yId = Number(row.youth_id);
    return {
        rank: index + 1,
        youth_id: yId,
        display_name: fullName,
        full_name: fullName,
        first_name: extractFirstName(fullName),
        streak_days: Math.max(0, Number(row.streak_days) || 0),
        total_rescued: Math.max(0, Number(row.total_rescued) || 0),
        lantern_level: computeLanternLevel(row.ember_sparks),
        ember_sparks: Math.max(0, Number(row.ember_sparks) || 0),
        living_water: Math.max(0, Number(row.living_water) || 0),
        best_rescue_score: Math.max(0, Number(row.best_rescue_score) || 0),
        avatar: avatarMap && typeof avatarMap.get === 'function' ? (avatarMap.get(yId) || null) : null
    };
}

function serializeTeammateRow(row, blessedTodaySet) {
    const id = Number(row.id);
    const fullName = String(row && row.name ? row.name : 'Teammate').trim() || 'Teammate';
    return {
        youth_id: id,
        display_name: fullName,
        full_name: fullName,
        first_name: extractFirstName(fullName),
        lantern_level: computeLanternLevel(row.ember_sparks),
        streak_days: Math.max(0, Number(row.streak_days) || 0),
        ember_sparks: Math.max(0, Number(row.ember_sparks) || 0),
        blessed_today: blessedTodaySet.has(id)
    };
}

function serializeBlessingRow(row) {
    const fromFull = String(row.from_name || 'FOG Guardian').trim() || 'FOG Guardian';
    const toFull = String(row.to_name || 'FOG Guardian').trim() || 'FOG Guardian';
    return {
        id: Number(row.id),
        from_youth_id: Number(row.from_youth_id),
        from_display_name: fromFull,
        from_first_name: extractFirstName(fromFull),
        to_youth_id: Number(row.to_youth_id),
        to_display_name: toFull,
        to_first_name: extractFirstName(toFull),
        kind: String(row.kind || 'spark'),
        blessing_date: String(row.blessing_date || ''),
        created_at: row.created_at ? String(row.created_at) : null
    };
}

async function ensureSanctuaryRow(db, nowTs) {
    await dbRun(
        db,
        `INSERT OR IGNORE INTO ember_haven_sanctuary (
            id, community_water_total, community_sparks_total, tree_stage, total_rescued, updated_at
        ) VALUES (1, 0, 0, 1, 0, ?)`,
        [nowTs]
    );
    return dbGet(db, `SELECT * FROM ember_haven_sanctuary WHERE id = 1`);
}

async function ensureProfileRow(db, youthId, nowTs) {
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

async function awardLifePointsAtomic(db, { youthId, type, gameName, amount, nowTs }) {
    const amt = Math.max(0, Math.floor(Number(amount) || 0));
    if (amt <= 0) return 0;

    await dbRun(
        db,
        `INSERT INTO point_transactions (youth_id, type, game_name, amount, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        [youthId, type, gameName, amt, nowTs]
    );

    const totals = await dbGet(
        db,
        `SELECT
            COALESCE(SUM(CASE WHEN type = 'arcade' THEN amount ELSE 0 END), 0) AS arc,
            COALESCE(SUM(CASE WHEN type = 'growth' THEN amount ELSE 0 END), 0) AS gro,
            COALESCE(SUM(CASE WHEN type = 'event' THEN amount ELSE 0 END), 0) AS eve
         FROM point_transactions
         WHERE youth_id = ?`,
        [youthId]
    );

    const arcade = Number(totals && totals.arc) || 0;
    const growth = Number(totals && totals.gro) || 0;
    const event = Number(totals && totals.eve) || 0;
    const overall = arcade + growth + event;

    await dbRun(
        db,
        `INSERT INTO gamification_points (youth_id, arcade_xp, growth_xp, event_xp, points, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(youth_id) DO UPDATE SET
            arcade_xp = excluded.arcade_xp,
            growth_xp = excluded.growth_xp,
            event_xp = excluded.event_xp,
            points = excluded.points`,
        [youthId, arcade, growth, event, overall, nowTs]
    );

    return amt;
}

function mountEmberHavenRoutes(app, deps = {}) {
    const {
        db,
        requireAuth,
        offlineIdempotencyMiddleware,
        getManilaTime,
        logActivity,
        coopManager: injectedCoopManager
    } = deps;

    if (!app || !db || typeof requireAuth !== 'function') {
        throw new TypeError('mountEmberHavenRoutes requires app, db, and requireAuth.');
    }

    const coopManager = injectedCoopManager || createEmberHavenCoopManager();
    if (app.locals && typeof app.locals === 'object') {
        app.locals.emberHavenCoop = coopManager;
    }

    const withImmediateTransaction = createTransactionRunner(db);
    const idempotencyGuard = typeof offlineIdempotencyMiddleware === 'function'
        ? offlineIdempotencyMiddleware
        : (_req, _res, next) => next();

    const getNowTs = () => (typeof getManilaTime === 'function' ? getManilaTime() : getManilaTimestamp());

    async function loadMemberRow(youthId) {
        return dbGet(db, `SELECT id, name FROM youth WHERE id = ?`, [youthId]);
    }

    async function hasKoinoniaPreferencesTable() {
        const row = await dbGet(
            db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'koinonia_preferences'`
        ).catch(() => null);
        return Boolean(row && row.name);
    }

    async function isMemberIncognito(youthId) {
        if (!(await hasKoinoniaPreferencesTable())) return false;
        const row = await dbGet(
            db,
            `SELECT incognito_mode FROM koinonia_preferences WHERE youth_id = ?`,
            [youthId]
        ).catch(() => null);
        return Boolean(row && Number(row.incognito_mode) === 1);
    }

    async function loadMemberWithLantern(youthId) {
        const memberRow = await loadMemberRow(youthId);
        if (!memberRow) return null;
        const profRow = await dbGet(
            db,
            `SELECT ember_sparks FROM ember_haven_profiles WHERE youth_id = ?`,
            [youthId]
        );
        const fullName = String(memberRow.name || 'FOG Guardian').trim() || 'FOG Guardian';
        return {
            youthId,
            displayName: fullName,
            firstName: extractFirstName(fullName),
            lanternLevel: computeLanternLevel(profRow ? profRow.ember_sparks : 0)
        };
    }

    // -----------------------------------------------------------------------
    // GET /api/ember-haven/state
    // -----------------------------------------------------------------------
    app.get('/api/ember-haven/state', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to enter Ember Haven.'
                });
            }

            const memberRow = await loadMemberRow(youthId);
            if (!memberRow) {
                return res.status(404).json({
                    ok: false,
                    error: 'Member profile not found.'
                });
            }

            const nowTs = getNowTs();
            const dateKey = getManilaDateKey();
            const dailySeed = getDailySeed(dateKey);

            const sanctuaryRow = await ensureSanctuaryRow(db, nowTs);
            const profileRow = await ensureProfileRow(db, youthId, nowTs);

            const todayRunSummary = await dbGet(
                db,
                `SELECT
                    COUNT(*) AS run_count,
                    COALESCE(MAX(score), 0) AS best_score,
                    COALESCE(MAX(life_points_awarded), 0) AS lp_claimed
                 FROM ember_haven_daily_runs
                 WHERE youth_id = ? AND run_date = ?`,
                [youthId, dateKey]
            );

            const hasPrefsTable = await hasKoinoniaPreferencesTable();

            const leaderboardRows = await dbAll(
                db,
                hasPrefsTable
                    ? `SELECT
                            p.youth_id,
                            y.name,
                            p.streak_days,
                            p.total_rescued,
                            p.ember_sparks,
                            p.living_water,
                            p.best_rescue_score
                       FROM ember_haven_profiles p
                       JOIN youth y ON y.id = p.youth_id
                       LEFT JOIN koinonia_preferences kp ON kp.youth_id = p.youth_id
                       WHERE COALESCE(kp.incognito_mode, 0) = 0
                       ORDER BY p.total_rescued DESC, p.streak_days DESC, p.ember_sparks DESC, p.living_water DESC, p.youth_id ASC
                       LIMIT 10`
                    : `SELECT
                            p.youth_id,
                            y.name,
                            p.streak_days,
                            p.total_rescued,
                            p.ember_sparks,
                            p.living_water,
                            p.best_rescue_score
                       FROM ember_haven_profiles p
                       JOIN youth y ON y.id = p.youth_id
                       ORDER BY p.total_rescued DESC, p.streak_days DESC, p.ember_sparks DESC, p.living_water DESC, p.youth_id ASC
                       LIMIT 10`
            );

            const sentTodayRows = await dbAll(
                db,
                `SELECT
                    b.id,
                    b.from_youth_id,
                    yf.name AS from_name,
                    b.to_youth_id,
                    yt.name AS to_name,
                    b.kind,
                    b.blessing_date,
                    b.created_at
                 FROM ember_haven_blessings b
                 JOIN youth yf ON yf.id = b.from_youth_id
                 JOIN youth yt ON yt.id = b.to_youth_id
                 WHERE b.from_youth_id = ? AND b.blessing_date = ?
                 ORDER BY b.id DESC
                 LIMIT 10`,
                [youthId, dateKey]
            );

            const receivedTodayRows = await dbAll(
                db,
                `SELECT
                    b.id,
                    b.from_youth_id,
                    yf.name AS from_name,
                    b.to_youth_id,
                    yt.name AS to_name,
                    b.kind,
                    b.blessing_date,
                    b.created_at
                 FROM ember_haven_blessings b
                 JOIN youth yf ON yf.id = b.from_youth_id
                 JOIN youth yt ON yt.id = b.to_youth_id
                 WHERE b.to_youth_id = ? AND b.blessing_date = ?
                 ORDER BY b.id DESC
                 LIMIT 10`,
                [youthId, dateKey]
            );

            const blessedTodaySet = new Set(sentTodayRows.map((row) => Number(row.to_youth_id)));

            // Select up to 12 active non-incognito teammates (excluding self), strictly non-PII columns ONLY.
            const teammateRows = await dbAll(
                db,
                hasPrefsTable
                    ? `SELECT
                            y.id,
                            y.name,
                            COALESCE(p.ember_sparks, 0) AS ember_sparks,
                            COALESCE(p.streak_days, 0) AS streak_days
                       FROM youth y
                       LEFT JOIN ember_haven_profiles p ON p.youth_id = y.id
                       LEFT JOIN koinonia_preferences kp ON kp.youth_id = y.id
                       WHERE y.id != ? AND COALESCE(kp.incognito_mode, 0) = 0
                       ORDER BY
                            CASE WHEN EXISTS (
                                SELECT 1 FROM ember_haven_blessings b
                                WHERE b.from_youth_id = ? AND b.to_youth_id = y.id AND b.blessing_date = ?
                            ) THEN 1 ELSE 0 END ASC,
                            CASE WHEN p.updated_at IS NOT NULL THEN 0 ELSE 1 END ASC,
                            p.updated_at DESC,
                            y.id DESC
                       LIMIT 12`
                    : `SELECT
                            y.id,
                            y.name,
                            COALESCE(p.ember_sparks, 0) AS ember_sparks,
                            COALESCE(p.streak_days, 0) AS streak_days
                       FROM youth y
                       LEFT JOIN ember_haven_profiles p ON p.youth_id = y.id
                       WHERE y.id != ?
                       ORDER BY
                            CASE WHEN EXISTS (
                                SELECT 1 FROM ember_haven_blessings b
                                WHERE b.from_youth_id = ? AND b.to_youth_id = y.id AND b.blessing_date = ?
                            ) THEN 1 ELSE 0 END ASC,
                            CASE WHEN p.updated_at IS NOT NULL THEN 0 ELSE 1 END ASC,
                            p.updated_at DESC,
                            y.id DESC
                       LIMIT 12`,
                [youthId, youthId, dateKey]
            );

            const pointsRow = await dbGet(
                db,
                `SELECT COALESCE(points, 0) AS points FROM gamification_points WHERE youth_id = ?`,
                [youthId]
            );

            const campaignSettingsRow = await ensureCampaignSettingsRow(db, nowTs);
            const campaignSettings = serializeCampaignSettings(campaignSettingsRow);
            const unlockedRelics = await loadUnlockedRelicsForYouth(db, youthId);
            const spriteCountRow = await dbGet(
                db,
                `SELECT COUNT(*) AS cnt FROM ember_haven_chapter_progress WHERE youth_id = ? AND sprite_found = 1`,
                [youthId]
            );

            const sentCountToday = sentTodayRows.length;
            const guardianAvatarMap = await batchHydrateLeaderboardAvatars(
                db,
                leaderboardRows.map((r) => r.youth_id)
            ).catch(() => new Map());

            return res.status(200).json({
                ok: true,
                dateKey,
                dailySeed,
                wateredToday: profileRow.last_watered_date === dateKey,
                rescuedToday: Number(todayRunSummary && todayRunSummary.run_count) > 0,
                rescueLpClaimedToday: Number(todayRunSummary && todayRunSummary.lp_claimed) > 0,
                todayBestRescueScore: Number(todayRunSummary && todayRunSummary.best_score) || 0,
                lifePoints: Number(pointsRow && pointsRow.points) || 0,
                profile: serializeProfile(profileRow, memberRow.name),
                sanctuary: serializeSanctuary(sanctuaryRow),
                unlockedRelics,
                campaignSummary: {
                    completedCount: unlockedRelics.length,
                    spritesFoundCount: Number(spriteCountRow && spriteCountRow.cnt) || 0,
                    totalSessions: TOTAL_ALPHA_SESSIONS,
                    openAll: campaignSettings.openAll,
                    unlockedUpTo: campaignSettings.unlockedUpTo,
                    seasonLabel: campaignSettings.seasonLabel
                },
                leaderboard: leaderboardRows.map((row, idx) => serializeGuardianLeaderboardRow(row, idx, guardianAvatarMap)),
                teammates: teammateRows.map((row) => serializeTeammateRow(row, blessedTodaySet)),
                blessings: {
                    receivedToday: receivedTodayRows.map(serializeBlessingRow),
                    sentToday: sentTodayRows.map(serializeBlessingRow),
                    sentCountToday,
                    dailyCap: BLESSING_DAILY_CAP,
                    remainingToday: Math.max(0, BLESSING_DAILY_CAP - sentCountToday)
                }
            });
        } catch (err) {
            console.error('[EMBER HAVEN] GET /state failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Ember Haven state.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/ember-haven/water
    // -----------------------------------------------------------------------
    app.post('/api/ember-haven/water', requireAuth, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to tend the sanctuary.'
                });
            }

            const memberRow = await loadMemberRow(youthId);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const nowTs = getNowTs();
            const dateKey = getManilaDateKey();
            const yesterdayKey = getYesterdayDateKey(dateKey);

            const result = await withImmediateTransaction(async () => {
                const sanctuaryBefore = await ensureSanctuaryRow(db, nowTs);
                const profileBefore = await ensureProfileRow(db, youthId, nowTs);

                if (profileBefore.last_watered_date === dateKey) {
                    return {
                        alreadyWateredToday: true,
                        waterAwarded: 0,
                        communityWaterAdded: 0,
                        lifePointsAwarded: 0,
                        stageUp: false,
                        profileRow: profileBefore,
                        sanctuaryRow: sanctuaryBefore
                    };
                }

                const nextStreak = profileBefore.last_watered_date === yesterdayKey
                    ? Math.max(1, (Number(profileBefore.streak_days) || 0) + 1)
                    : 1;
                const nextBestStreak = Math.max(Number(profileBefore.best_streak) || 0, nextStreak);
                const nextLivingWater = (Number(profileBefore.living_water) || 0) + DAILY_WATER_PERSONAL;

                await dbRun(
                    db,
                    `UPDATE ember_haven_profiles
                     SET living_water = ?,
                         streak_days = ?,
                         best_streak = ?,
                         last_watered_date = ?,
                         updated_at = ?
                     WHERE youth_id = ?`,
                    [nextLivingWater, nextStreak, nextBestStreak, dateKey, nowTs, youthId]
                );

                const prevStageInfo = computeTreeStage(sanctuaryBefore.community_water_total);
                const nextCommunityWater = (Number(sanctuaryBefore.community_water_total) || 0) + DAILY_WATER_COMMUNITY;
                const nextStageInfo = computeTreeStage(nextCommunityWater);

                await dbRun(
                    db,
                    `UPDATE ember_haven_sanctuary
                     SET community_water_total = ?,
                         tree_stage = ?,
                         updated_at = ?
                     WHERE id = 1`,
                    [nextCommunityWater, nextStageInfo.stage, nowTs]
                );

                const existingLp = await dbGet(
                    db,
                    `SELECT id FROM point_transactions
                     WHERE youth_id = ? AND game_name = ? AND created_at LIKE ?
                     LIMIT 1`,
                    [youthId, GAME_NAME_WATERING, `${dateKey}%`]
                );

                let lifePointsAwarded = 0;
                if (!existingLp) {
                    lifePointsAwarded = await awardLifePointsAtomic(db, {
                        youthId,
                        type: 'growth',
                        gameName: GAME_NAME_WATERING,
                        amount: DAILY_WATER_LIFE_POINTS,
                        nowTs
                    });
                }

                const profileAfter = await dbGet(db, `SELECT * FROM ember_haven_profiles WHERE youth_id = ?`, [youthId]);
                const sanctuaryAfter = await dbGet(db, `SELECT * FROM ember_haven_sanctuary WHERE id = 1`);

                return {
                    alreadyWateredToday: false,
                    waterAwarded: DAILY_WATER_PERSONAL,
                    communityWaterAdded: DAILY_WATER_COMMUNITY,
                    lifePointsAwarded,
                    stageUp: nextStageInfo.stage > prevStageInfo.stage,
                    profileRow: profileAfter,
                    sanctuaryRow: sanctuaryAfter
                };
            });

            if (!result.alreadyWateredToday && typeof logActivity === 'function') {
                const actor = (req.auth && req.auth.username) || `youth:${youthId}`;
                logActivity(
                    actor,
                    'EMBER_HAVEN_WATER',
                    `Watered sanctuary (+${result.waterAwarded} water, +${result.lifePointsAwarded} LP, streak ${result.profileRow.streak_days})`
                );
            }

            return res.status(200).json({
                ok: true,
                dateKey,
                alreadyWateredToday: result.alreadyWateredToday,
                waterAwarded: result.waterAwarded,
                communityWaterAdded: result.communityWaterAdded,
                lifePointsAwarded: result.lifePointsAwarded,
                stageUp: result.stageUp,
                streakDays: Number(result.profileRow.streak_days) || 0,
                bestStreak: Number(result.profileRow.best_streak) || 0,
                profile: serializeProfile(result.profileRow, memberRow.name),
                sanctuary: serializeSanctuary(result.sanctuaryRow)
            });
        } catch (err) {
            console.error('[EMBER HAVEN] POST /water failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to water the Sanctuary right now.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/ember-haven/rescue/complete
    // -----------------------------------------------------------------------
    app.post('/api/ember-haven/rescue/complete', requireAuth, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to submit a rescue run.'
                });
            }

            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const rescuedCount = parseStrictIntInRange(body.rescued_count, 0, 12);
            if (rescuedCount === null) {
                return res.status(400).json({
                    ok: false,
                    error: 'rescued_count must be an integer between 0 and 12.'
                });
            }

            const beaconsLit = parseStrictIntInRange(body.beacons_lit, 0, 6);
            if (beaconsLit === null) {
                return res.status(400).json({
                    ok: false,
                    error: 'beacons_lit must be an integer between 0 and 6.'
                });
            }

            const durationSec = parseStrictIntInRange(body.duration_sec, 5, 300);
            if (durationSec === null) {
                return res.status(400).json({
                    ok: false,
                    error: 'duration_sec must be an integer between 5 and 300.'
                });
            }

            const mapSeed = typeof body.map_seed === 'string' ? body.map_seed.trim() : '';
            if (!MAP_SEED_REGEX.test(mapSeed)) {
                return res.status(400).json({
                    ok: false,
                    error: 'map_seed must be a valid seed string (3-64 alphanumeric, dot, dash, or underscore characters).'
                });
            }

            const mode = body.mode === undefined || body.mode === null || body.mode === ''
                ? 'solo_daily'
                : String(body.mode).trim();
            if (!ALLOWED_RUN_MODES.has(mode)) {
                return res.status(400).json({
                    ok: false,
                    error: 'Unsupported rescue campaign mode.'
                });
            }

            const memberRow = await loadMemberRow(youthId);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const nowTs = getNowTs();
            const dateKey = getManilaDateKey();
            const rewards = computeRescueRewards({ rescuedCount, beaconsLit, durationSec });

            const result = await withImmediateTransaction(async () => {
                const sanctuaryBefore = await ensureSanctuaryRow(db, nowTs);
                const profileBefore = await ensureProfileRow(db, youthId, nowTs);

                const previousLanternLevel = computeLanternLevel(profileBefore.ember_sparks);
                const existingDailyLpRun = await dbGet(
                    db,
                    `SELECT id FROM ember_haven_daily_runs
                     WHERE youth_id = ? AND run_date = ? AND life_points_awarded > 0
                     LIMIT 1`,
                    [youthId, dateKey]
                );
                const existingDailyLpTx = await dbGet(
                    db,
                    `SELECT id FROM point_transactions
                     WHERE youth_id = ? AND game_name = ? AND created_at LIKE ?
                     LIMIT 1`,
                    [youthId, GAME_NAME_RESCUE, `${dateKey}%`]
                );

                const dailyLpAlreadyClaimed = Boolean(existingDailyLpRun || existingDailyLpTx);
                let lifePointsAwarded = 0;
                if (!dailyLpAlreadyClaimed && rewards.eligibleLifePoints > 0) {
                    lifePointsAwarded = await awardLifePointsAtomic(db, {
                        youthId,
                        type: 'arcade',
                        gameName: GAME_NAME_RESCUE,
                        amount: rewards.eligibleLifePoints,
                        nowTs
                    });
                }

                const nextSparks = (Number(profileBefore.ember_sparks) || 0) + rewards.sparksEarned;
                const nextLivingWater = (Number(profileBefore.living_water) || 0) + rewards.waterEarned;
                const nextTotalRescued = (Number(profileBefore.total_rescued) || 0) + rescuedCount;
                const nextBestScore = Math.max(Number(profileBefore.best_rescue_score) || 0, rewards.score);
                const nextLanternLevel = computeLanternLevel(nextSparks);

                await dbRun(
                    db,
                    `UPDATE ember_haven_profiles
                     SET ember_sparks = ?,
                         living_water = ?,
                         total_rescued = ?,
                         best_rescue_score = ?,
                         lantern_level = ?,
                         updated_at = ?
                     WHERE youth_id = ?`,
                    [nextSparks, nextLivingWater, nextTotalRescued, nextBestScore, nextLanternLevel, nowTs, youthId]
                );

                const nextCommunityWater = (Number(sanctuaryBefore.community_water_total) || 0) + rewards.waterEarned;
                const nextCommunitySparks = (Number(sanctuaryBefore.community_sparks_total) || 0) + rewards.sparksEarned;
                const nextCommunityRescued = (Number(sanctuaryBefore.total_rescued) || 0) + rescuedCount;
                const nextStageInfo = computeTreeStage(nextCommunityWater);

                await dbRun(
                    db,
                    `UPDATE ember_haven_sanctuary
                     SET community_water_total = ?,
                         community_sparks_total = ?,
                         tree_stage = ?,
                         total_rescued = ?,
                         updated_at = ?
                     WHERE id = 1`,
                    [nextCommunityWater, nextCommunitySparks, nextStageInfo.stage, nextCommunityRescued, nowTs]
                );

                const insertRun = await dbRun(
                    db,
                    `INSERT INTO ember_haven_daily_runs (
                        youth_id, run_date, mode, map_seed, rescued_count, beacons_lit,
                        duration_sec, score, sparks_earned, water_earned, life_points_awarded, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        youthId,
                        dateKey,
                        mode,
                        mapSeed,
                        rescuedCount,
                        beaconsLit,
                        durationSec,
                        rewards.score,
                        rewards.sparksEarned,
                        rewards.waterEarned,
                        lifePointsAwarded,
                        nowTs
                    ]
                );

                const profileAfter = await dbGet(db, `SELECT * FROM ember_haven_profiles WHERE youth_id = ?`, [youthId]);
                const sanctuaryAfter = await dbGet(db, `SELECT * FROM ember_haven_sanctuary WHERE id = 1`);

                return {
                    runId: insertRun.lastID,
                    lifePointsAwarded,
                    dailyLpAlreadyClaimed,
                    previousLanternLevel,
                    lanternUpgraded: nextLanternLevel > previousLanternLevel,
                    profileRow: profileAfter,
                    sanctuaryRow: sanctuaryAfter
                };
            });

            if (typeof logActivity === 'function') {
                const actor = (req.auth && req.auth.username) || `youth:${youthId}`;
                logActivity(
                    actor,
                    'EMBER_HAVEN_RESCUE_COMPLETE',
                    `Rescued ${rescuedCount}, beacons ${beaconsLit}, score ${rewards.score}, +${result.lifePointsAwarded} LP`
                );
            }

            return res.status(200).json({
                ok: true,
                dateKey,
                run: {
                    id: result.runId,
                    run_date: dateKey,
                    mode,
                    map_seed: mapSeed,
                    rescued_count: rescuedCount,
                    beacons_lit: beaconsLit,
                    duration_sec: durationSec,
                    score: rewards.score,
                    sparks_earned: rewards.sparksEarned,
                    water_earned: rewards.waterEarned,
                    life_points_awarded: result.lifePointsAwarded
                },
                score: rewards.score,
                sparksEarned: rewards.sparksEarned,
                waterEarned: rewards.waterEarned,
                lifePointsAwarded: result.lifePointsAwarded,
                dailyLpAlreadyClaimed: result.dailyLpAlreadyClaimed,
                previousLanternLevel: result.previousLanternLevel,
                lanternUpgraded: result.lanternUpgraded,
                profile: serializeProfile(result.profileRow, memberRow.name),
                sanctuary: serializeSanctuary(result.sanctuaryRow)
            });
        } catch (err) {
            console.error('[EMBER HAVEN] POST /rescue/complete failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to save rescue run right now.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/ember-haven/bless
    // -----------------------------------------------------------------------
    app.post('/api/ember-haven/bless', requireAuth, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to send blessings.'
                });
            }

            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const toYouthId = parsePositiveInt(body.to_youth_id);
            if (!toYouthId) {
                return res.status(400).json({
                    ok: false,
                    error: 'to_youth_id must be a valid positive member ID.'
                });
            }

            if (toYouthId === youthId) {
                return res.status(400).json({
                    ok: false,
                    code: 'SELF_BLESS_FORBIDDEN',
                    error: 'You cannot bless yourself — choose a teammate to encourage!'
                });
            }

            const kind = body.kind === undefined || body.kind === null || body.kind === ''
                ? 'spark'
                : String(body.kind).trim().toLowerCase();
            if (!ALLOWED_BLESSING_KINDS.has(kind)) {
                return res.status(400).json({
                    ok: false,
                    error: 'Invalid blessing kind.'
                });
            }

            const senderMember = await loadMemberRow(youthId);
            if (!senderMember) {
                return res.status(404).json({ ok: false, error: 'Sender member profile not found.' });
            }

            const recipientMember = await loadMemberRow(toYouthId);
            if (!recipientMember) {
                return res.status(404).json({ ok: false, error: 'Teammate not found.' });
            }

            const nowTs = getNowTs();
            const dateKey = getManilaDateKey();

            const result = await withImmediateTransaction(async () => {
                const sanctuaryBefore = await ensureSanctuaryRow(db, nowTs);
                const senderBefore = await ensureProfileRow(db, youthId, nowTs);
                const recipientBefore = await ensureProfileRow(db, toYouthId, nowTs);

                const existingPair = await dbGet(
                    db,
                    `SELECT id FROM ember_haven_blessings
                     WHERE from_youth_id = ? AND to_youth_id = ? AND blessing_date = ?
                     LIMIT 1`,
                    [youthId, toYouthId, dateKey]
                );
                if (existingPair) {
                    return {
                        errorStatus: 409,
                        errorCode: 'ALREADY_BLESSED_TODAY',
                        errorMessage: 'You already sent a Spark Blessing to this teammate today.'
                    };
                }

                const countRow = await dbGet(
                    db,
                    `SELECT COUNT(*) AS cnt FROM ember_haven_blessings
                     WHERE from_youth_id = ? AND blessing_date = ?`,
                    [youthId, dateKey]
                );
                const sentBefore = Number(countRow && countRow.cnt) || 0;
                if (sentBefore >= BLESSING_DAILY_CAP) {
                    return {
                        errorStatus: 400,
                        errorCode: 'DAILY_BLESSING_CAP_REACHED',
                        errorMessage: `Daily blessing cap reached (${BLESSING_DAILY_CAP} per day). Come back tomorrow!`
                    };
                }

                const insertRes = await dbRun(
                    db,
                    `INSERT INTO ember_haven_blessings (from_youth_id, to_youth_id, blessing_date, kind, created_at)
                     VALUES (?, ?, ?, ?, ?)`,
                    [youthId, toYouthId, dateKey, kind, nowTs]
                );

                // Credit recipient +10 Living Water
                const nextRecipientWater = (Number(recipientBefore.living_water) || 0) + BLESSING_RECIPIENT_WATER;
                await dbRun(
                    db,
                    `UPDATE ember_haven_profiles
                     SET living_water = ?, updated_at = ?
                     WHERE youth_id = ?`,
                    [nextRecipientWater, nowTs, toYouthId]
                );

                // Credit sender +5 Ember Sparks & recalculate lantern level
                const nextSenderSparks = (Number(senderBefore.ember_sparks) || 0) + BLESSING_SENDER_SPARKS;
                const nextSenderLantern = computeLanternLevel(nextSenderSparks);
                await dbRun(
                    db,
                    `UPDATE ember_haven_profiles
                     SET ember_sparks = ?, lantern_level = ?, updated_at = ?
                     WHERE youth_id = ?`,
                    [nextSenderSparks, nextSenderLantern, nowTs, youthId]
                );

                // Credit Community Tree +10 Water & +5 Sparks
                const nextCommunityWater = (Number(sanctuaryBefore.community_water_total) || 0) + BLESSING_COMMUNITY_WATER;
                const nextCommunitySparks = (Number(sanctuaryBefore.community_sparks_total) || 0) + BLESSING_SENDER_SPARKS;
                const nextStageInfo = computeTreeStage(nextCommunityWater);
                await dbRun(
                    db,
                    `UPDATE ember_haven_sanctuary
                     SET community_water_total = ?,
                         community_sparks_total = ?,
                         tree_stage = ?,
                         updated_at = ?
                     WHERE id = 1`,
                    [nextCommunityWater, nextCommunitySparks, nextStageInfo.stage, nowTs]
                );

                const senderAfter = await dbGet(db, `SELECT * FROM ember_haven_profiles WHERE youth_id = ?`, [youthId]);
                const sanctuaryAfter = await dbGet(db, `SELECT * FROM ember_haven_sanctuary WHERE id = 1`);

                return {
                    blessingId: insertRes.lastID,
                    sentCountToday: sentBefore + 1,
                    senderRow: senderAfter,
                    sanctuaryRow: sanctuaryAfter
                };
            });

            if (result.errorStatus) {
                return res.status(result.errorStatus).json({
                    ok: false,
                    code: result.errorCode,
                    error: result.errorMessage
                });
            }

            if (typeof logActivity === 'function') {
                const actor = (req.auth && req.auth.username) || `youth:${youthId}`;
                logActivity(
                    actor,
                    'EMBER_HAVEN_BLESS',
                    `Sent ${kind} blessing to Youth ID ${toYouthId} (+${BLESSING_COMMUNITY_WATER} community water)`
                );
            }

            const toFullName = String(recipientMember.name || 'Teammate').trim() || 'Teammate';
            const fromFullName = String(senderMember.name || 'FOG Guardian').trim() || 'FOG Guardian';

            return res.status(200).json({
                ok: true,
                dateKey,
                blessing: {
                    id: result.blessingId,
                    from_youth_id: youthId,
                    from_display_name: fromFullName,
                    from_first_name: extractFirstName(fromFullName),
                    to_youth_id: toYouthId,
                    to_display_name: toFullName,
                    to_first_name: extractFirstName(toFullName),
                    kind,
                    blessing_date: dateKey,
                    created_at: nowTs
                },
                recipientWaterAdded: BLESSING_RECIPIENT_WATER,
                senderSparksAdded: BLESSING_SENDER_SPARKS,
                communityWaterAdded: BLESSING_COMMUNITY_WATER,
                sentCountToday: result.sentCountToday,
                dailyCap: BLESSING_DAILY_CAP,
                remainingToday: Math.max(0, BLESSING_DAILY_CAP - result.sentCountToday),
                profile: serializeProfile(result.senderRow, senderMember.name),
                sanctuary: serializeSanctuary(result.sanctuaryRow)
            });
        } catch (err) {
            console.error('[EMBER HAVEN] POST /bless failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to send Spark Blessing right now.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/ember-haven/presence (v163 — Live Sanctuary Presence, 45s TTL)
    // -----------------------------------------------------------------------
    app.post('/api/ember-haven/presence', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required for Sanctuary presence.'
                });
            }

            const member = await loadMemberWithLantern(youthId);
            if (!member) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const incognito = await isMemberIncognito(youthId);
            const presence = coopManager.updatePresence({
                youthId: member.youthId,
                displayName: member.displayName,
                firstName: member.firstName,
                lanternLevel: member.lanternLevel,
                angle: body.angle,
                incognito
            });

            if (app.locals && app.locals.koinoniaPresence) {
                if (incognito && typeof app.locals.koinoniaPresence.remove === 'function') {
                    app.locals.koinoniaPresence.remove(member.youthId);
                } else if (!incognito && typeof app.locals.koinoniaPresence.mirrorFromLegacy === 'function') {
                    app.locals.koinoniaPresence.mirrorFromLegacy({
                        youthId: member.youthId,
                        firstName: member.firstName,
                        lanternLevel: member.lanternLevel,
                        angle: body.angle
                    });
                }
            }

            return res.status(200).json(presence);
        } catch (err) {
            console.error('[EMBER HAVEN] POST /presence failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to update Sanctuary presence.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/ember-haven/coop/rooms (v163 — Create 2–4P Co-Op Room)
    // -----------------------------------------------------------------------
    app.post('/api/ember-haven/coop/rooms', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to host a Co-Op room.'
                });
            }

            const member = await loadMemberWithLantern(youthId);
            if (!member) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const body = req.body && typeof req.body === 'object' ? req.body : {};
            let chapterSession = null;
            if (body.chapterSession !== undefined && body.chapterSession !== null && body.chapterSession !== '') {
                const parsedCh = parseStrictIntInRange(body.chapterSession, 1, TOTAL_ALPHA_SESSIONS);
                if (parsedCh !== 8) {
                    return res.status(400).json({
                        ok: false,
                        code: 'UNSUPPORTED_COOP_CHAPTER',
                        error: 'Co-Op Chapter mode is supported for Session 8 (Stand Strong).'
                    });
                }
                const nowTs = getNowTs();
                const settingsRow = await ensureCampaignSettingsRow(db, nowTs);
                const settings = serializeCampaignSettings(settingsRow);
                if (!settings.openAll && parsedCh > settings.unlockedUpTo) {
                    return res.status(403).json({
                        ok: false,
                        code: 'CHAPTER_LOCKED',
                        error: `Session ${parsedCh} is currently locked by your group leader (unlocked up to Session ${settings.unlockedUpTo}).`
                    });
                }
                chapterSession = parsedCh;
            }

            const dateKey = getManilaDateKey();
            const created = coopManager.createRoom({
                youthId: member.youthId,
                displayName: member.displayName,
                firstName: member.firstName,
                lanternLevel: member.lanternLevel,
                dateKey,
                chapterSession
            });

            if (!created.ok) {
                return res.status(created.status || 503).json({
                    ok: false,
                    code: created.code,
                    error: created.error
                });
            }

            return res.status(created.status || 201).json({
                ok: true,
                code: created.code,
                room: created.room
            });
        } catch (err) {
            console.error('[EMBER HAVEN] POST /coop/rooms failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to create Co-Op room right now.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/ember-haven/coop/rooms/:code/join (v163)
    // -----------------------------------------------------------------------
    app.post('/api/ember-haven/coop/rooms/:code/join', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to join a Co-Op room.'
                });
            }

            const member = await loadMemberWithLantern(youthId);
            if (!member) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const joined = coopManager.joinRoom({
                code: req.params.code,
                youthId: member.youthId,
                displayName: member.displayName,
                firstName: member.firstName,
                lanternLevel: member.lanternLevel
            });

            if (!joined.ok) {
                return res.status(joined.status || 400).json({
                    ok: false,
                    code: joined.code,
                    error: joined.error
                });
            }

            return res.status(200).json({
                ok: true,
                alreadyJoined: Boolean(joined.alreadyJoined),
                room: joined.room
            });
        } catch (err) {
            console.error('[EMBER HAVEN] POST /coop/rooms/:code/join failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to join Co-Op room right now.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/ember-haven/coop/rooms/:code/leave (v163)
    // -----------------------------------------------------------------------
    app.post('/api/ember-haven/coop/rooms/:code/leave', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required.'
                });
            }

            const left = coopManager.leaveRoom({
                code: req.params.code,
                youthId
            });

            if (!left.ok) {
                return res.status(left.status || 404).json({
                    ok: false,
                    code: left.code,
                    error: left.error
                });
            }

            return res.status(200).json({
                ok: true,
                left: Boolean(left.left),
                roomDeleted: Boolean(left.roomDeleted),
                room: left.room
            });
        } catch (err) {
            console.error('[EMBER HAVEN] POST /coop/rooms/:code/leave failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to leave Co-Op room right now.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/ember-haven/coop/rooms/:code/start (v163 — Host Only)
    // -----------------------------------------------------------------------
    app.post('/api/ember-haven/coop/rooms/:code/start', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required.'
                });
            }

            const started = coopManager.startRoom({
                code: req.params.code,
                youthId
            });

            if (!started.ok) {
                return res.status(started.status || 400).json({
                    ok: false,
                    code: started.code,
                    error: started.error
                });
            }

            return res.status(200).json({
                ok: true,
                room: started.room
            });
        } catch (err) {
            console.error('[EMBER HAVEN] POST /coop/rooms/:code/start failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to start Co-Op rescue right now.' });
        }
    });

    // -----------------------------------------------------------------------
    // GET /api/ember-haven/coop/rooms/:code/stream (v163 — Authenticated SSE)
    // -----------------------------------------------------------------------
    app.get('/api/ember-haven/coop/rooms/:code/stream', requireAuth, (req, res) => {
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                setPrivateNoStoreHeaders(res);
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to stream Co-Op updates.'
                });
            }

            const attached = coopManager.attachStream({
                code: req.params.code,
                youthId,
                req,
                res
            });

            if (!attached.ok) {
                setPrivateNoStoreHeaders(res);
                return res.status(attached.status || 403).json({
                    ok: false,
                    code: attached.code,
                    error: attached.error
                });
            }
            return undefined;
        } catch (err) {
            console.error('[EMBER HAVEN] GET /coop/rooms/:code/stream failed:', err && err.message ? err.message : err);
            if (!res.headersSent) {
                setPrivateNoStoreHeaders(res);
                return res.status(500).json({ ok: false, error: 'Unable to open live Co-Op stream.' });
            }
            return undefined;
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/ember-haven/coop/rooms/:code/sync (v163 — Pose + Authoritative Actions)
    // -----------------------------------------------------------------------
    app.post('/api/ember-haven/coop/rooms/:code/sync', requireAuth, (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required.'
                });
            }

            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const synced = coopManager.syncRoom({
                code: req.params.code,
                youthId,
                x: body.x,
                z: body.z,
                rotY: body.rotY,
                pulseActive: body.pulseActive,
                action: body.action
            });

            if (!synced.ok) {
                return res.status(synced.status || 400).json({
                    ok: false,
                    code: synced.code,
                    error: synced.error,
                    ...(synced.room ? { room: synced.room } : {})
                });
            }

            return res.status(200).json({
                ok: true,
                applied: Boolean(synced.applied),
                actionResult: synced.actionResult,
                room: synced.room
            });
        } catch (err) {
            console.error('[EMBER HAVEN] POST /coop/rooms/:code/sync failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to sync Co-Op state right now.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/ember-haven/coop/rooms/:code/finish (v163 — Idempotent Finish & +20% Team Bonus)
    // -----------------------------------------------------------------------
    app.post('/api/ember-haven/coop/rooms/:code/finish', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to finalize a Co-Op run.'
                });
            }

            const memberRow = await loadMemberRow(youthId);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const check = coopManager.getRoomForFinish({
                code: req.params.code,
                youthId
            });

            if (!check.ok) {
                return res.status(check.status || 400).json({
                    ok: false,
                    code: check.code,
                    error: check.error
                });
            }

            if (check.alreadyFinalized && check.cachedResponse) {
                return res.status(200).json({
                    ...check.cachedResponse,
                    alreadyFinalized: true
                });
            }

            const room = check.room;
            coopManager.markRoomFinished(room);

            const nowTs = getNowTs();
            const dateKey = getManilaDateKey();
            const rescuedCount = room.travelers.filter((t) => t.status === 'rescued').length;
            const beaconsLit = room.beaconsLit.filter(Boolean).length;
            const elapsedRaw = room.startedAt
                ? Math.round(((room.finishedAt || Date.now()) - room.startedAt) / 1000)
                : 5;
            const durationSec = Math.max(5, Math.min(300, elapsedRaw));
            const teamSize = Math.max(room.players.size, Number(room.participantCountAtStart) || 1);
            const teamworkBonusApplied = teamSize >= 2;

            const baseRewards = computeRescueRewards({ rescuedCount, beaconsLit, durationSec });
            const score = teamworkBonusApplied ? Math.round(baseRewards.score * 1.2) : baseRewards.score;
            const sparksEarned = teamworkBonusApplied ? Math.round(baseRewards.sparksEarned * 1.2) : baseRewards.sparksEarned;
            const waterEarned = teamworkBonusApplied ? Math.round(baseRewards.waterEarned * 1.2) : baseRewards.waterEarned;

            const txResult = await withImmediateTransaction(async () => {
                if (room.finishedBy.has(youthId)) {
                    return {
                        alreadyFinalized: true,
                        cachedResponse: room.finishedBy.get(youthId)
                    };
                }

                const sanctuaryBefore = await ensureSanctuaryRow(db, nowTs);
                const profileBefore = await ensureProfileRow(db, youthId, nowTs);
                const previousLanternLevel = computeLanternLevel(profileBefore.ember_sparks);

                // Strict once-per-Asia/Manila-day FOG Life Points cap shared across solo AND co-op runs
                const existingDailyLpRun = await dbGet(
                    db,
                    `SELECT id FROM ember_haven_daily_runs
                     WHERE youth_id = ? AND run_date = ? AND life_points_awarded > 0
                     LIMIT 1`,
                    [youthId, dateKey]
                );
                const existingDailyLpTx = await dbGet(
                    db,
                    `SELECT id FROM point_transactions
                     WHERE youth_id = ? AND game_name = ? AND created_at LIKE ?
                     LIMIT 1`,
                    [youthId, GAME_NAME_RESCUE, `${dateKey}%`]
                );

                const dailyLpAlreadyClaimed = Boolean(existingDailyLpRun || existingDailyLpTx);
                let lifePointsAwarded = 0;
                if (!dailyLpAlreadyClaimed && baseRewards.eligibleLifePoints > 0) {
                    lifePointsAwarded = await awardLifePointsAtomic(db, {
                        youthId,
                        type: 'arcade',
                        gameName: GAME_NAME_RESCUE,
                        amount: baseRewards.eligibleLifePoints,
                        nowTs
                    });
                }

                const nextSparks = (Number(profileBefore.ember_sparks) || 0) + sparksEarned;
                const nextLivingWater = (Number(profileBefore.living_water) || 0) + waterEarned;
                const nextTotalRescued = (Number(profileBefore.total_rescued) || 0) + rescuedCount;
                const nextBestScore = Math.max(Number(profileBefore.best_rescue_score) || 0, score);
                const nextLanternLevel = computeLanternLevel(nextSparks);

                await dbRun(
                    db,
                    `UPDATE ember_haven_profiles
                     SET ember_sparks = ?,
                         living_water = ?,
                         total_rescued = ?,
                         best_rescue_score = ?,
                         lantern_level = ?,
                         updated_at = ?
                     WHERE youth_id = ?`,
                    [nextSparks, nextLivingWater, nextTotalRescued, nextBestScore, nextLanternLevel, nowTs, youthId]
                );

                const sanctuaryRescuedAdd = room.sanctuaryRescuedCredited ? 0 : rescuedCount;
                const nextCommunityWater = (Number(sanctuaryBefore.community_water_total) || 0) + waterEarned;
                const nextCommunitySparks = (Number(sanctuaryBefore.community_sparks_total) || 0) + sparksEarned;
                const nextCommunityRescued = (Number(sanctuaryBefore.total_rescued) || 0) + sanctuaryRescuedAdd;
                const nextStageInfo = computeTreeStage(nextCommunityWater);

                await dbRun(
                    db,
                    `UPDATE ember_haven_sanctuary
                     SET community_water_total = ?,
                         community_sparks_total = ?,
                         tree_stage = ?,
                         total_rescued = ?,
                         updated_at = ?
                     WHERE id = 1`,
                    [nextCommunityWater, nextCommunitySparks, nextStageInfo.stage, nextCommunityRescued, nowTs]
                );
                room.sanctuaryRescuedCredited = true;

                const insertRun = await dbRun(
                    db,
                    `INSERT INTO ember_haven_daily_runs (
                        youth_id, run_date, mode, map_seed, rescued_count, beacons_lit,
                        duration_sec, score, sparks_earned, water_earned, life_points_awarded, created_at
                    ) VALUES (?, ?, 'coop_room', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        youthId,
                        dateKey,
                        room.mapSeed,
                        rescuedCount,
                        beaconsLit,
                        durationSec,
                        score,
                        sparksEarned,
                        waterEarned,
                        lifePointsAwarded,
                        nowTs
                    ]
                );

                const profileAfter = await dbGet(db, `SELECT * FROM ember_haven_profiles WHERE youth_id = ?`, [youthId]);
                const sanctuaryAfter = await dbGet(db, `SELECT * FROM ember_haven_sanctuary WHERE id = 1`);

                return {
                    alreadyFinalized: false,
                    runId: insertRun.lastID,
                    lifePointsAwarded,
                    dailyLpAlreadyClaimed,
                    previousLanternLevel,
                    lanternUpgraded: nextLanternLevel > previousLanternLevel,
                    profileRow: profileAfter,
                    sanctuaryRow: sanctuaryAfter
                };
            });

            if (txResult.alreadyFinalized && txResult.cachedResponse) {
                return res.status(200).json({
                    ...txResult.cachedResponse,
                    alreadyFinalized: true
                });
            }

            if (typeof logActivity === 'function') {
                const actor = (req.auth && req.auth.username) || `youth:${youthId}`;
                logActivity(
                    actor,
                    'EMBER_HAVEN_COOP_FINISH',
                    `Co-Op room ${room.code} (${teamSize}P): rescued ${rescuedCount}, beacons ${beaconsLit}, score ${score}, +${txResult.lifePointsAwarded} LP`
                );
            }

            const payload = {
                ok: true,
                alreadyFinalized: false,
                dateKey,
                roomCode: room.code,
                mode: 'coop_room',
                teamSize,
                teamworkBonusApplied,
                teamworkBonusPct: teamworkBonusApplied ? 20 : 0,
                run: {
                    id: txResult.runId,
                    run_date: dateKey,
                    mode: 'coop_room',
                    map_seed: room.mapSeed,
                    rescued_count: rescuedCount,
                    beacons_lit: beaconsLit,
                    duration_sec: durationSec,
                    score,
                    sparks_earned: sparksEarned,
                    water_earned: waterEarned,
                    life_points_awarded: txResult.lifePointsAwarded
                },
                rescuedCount,
                beaconsLit,
                durationSec,
                score,
                sparksEarned,
                waterEarned,
                lifePointsAwarded: txResult.lifePointsAwarded,
                dailyLpAlreadyClaimed: txResult.dailyLpAlreadyClaimed,
                previousLanternLevel: txResult.previousLanternLevel,
                lanternUpgraded: txResult.lanternUpgraded,
                profile: serializeProfile(txResult.profileRow, memberRow.name),
                sanctuary: serializeSanctuary(txResult.sanctuaryRow),
                room: serializeRoom(room)
            };

            room.finishedBy.set(youthId, payload);
            return res.status(200).json(payload);
        } catch (err) {
            console.error('[EMBER HAVEN] POST /coop/rooms/:code/finish failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to finalize Co-Op rescue right now.' });
        }
    });

    // -----------------------------------------------------------------------
    // v164: ALPHA YOUTH 10-SESSION COMPANION ROUTES (Wave A)
    // -----------------------------------------------------------------------

    // GET /api/ember-haven/campaign
    app.get('/api/ember-haven/campaign', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to view the 10-Session Journey.'
                });
            }

            const memberRow = await loadMemberRow(youthId);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const nowTs = getNowTs();
            const settingsRow = await ensureCampaignSettingsRow(db, nowTs);
            const settings = serializeCampaignSettings(settingsRow);
            const canManagePacing = canManageCampaignPacing(req.auth);

            const progressRows = await dbAll(
                db,
                `SELECT session_number, mode_played, completed_before, completed_after,
                        relic_unlocked, sprite_found, best_score, life_points_awarded,
                        completed_at, updated_at
                 FROM ember_haven_chapter_progress
                 WHERE youth_id = ?
                 ORDER BY session_number ASC`,
                [youthId]
            );
            const progressBySession = new Map(
                progressRows.map((row) => [Number(row.session_number), row])
            );

            const unlockedRelics = [];
            let completedCount = 0;
            let spritesFoundCount = 0;

            const chapters = ALPHA_YOUTH_CHAPTERS.map((ch) => {
                const rawRow = progressBySession.get(ch.sessionNumber) || null;
                const progress = serializeChapterProgressRow(rawRow);
                const lockedByLeader = !settings.openAll && ch.sessionNumber > settings.unlockedUpTo;
                const unlockedByLeader = !lockedByLeader;
                const isPlayableNow = Boolean(ch.playable) && unlockedByLeader;

                let status = 'available';
                if (!ch.playable) {
                    status = 'coming_soon';
                } else if (lockedByLeader) {
                    status = 'locked';
                } else if (progress.relicUnlocked) {
                    status = 'completed';
                }

                if (progress.relicUnlocked) {
                    completedCount += 1;
                    unlockedRelics.push({
                        sessionNumber: ch.sessionNumber,
                        relicKey: ch.relicKey,
                        relicName: ch.relicName,
                        title: ch.title,
                        subtitle: ch.subtitle,
                        spriteFound: progress.spriteFound,
                        completedAt: progress.completedAt
                    });
                }
                if (progress.spriteFound) {
                    spritesFoundCount += 1;
                }

                return {
                    ...ch,
                    lockedByLeader,
                    unlockedByLeader,
                    isPlayableNow,
                    status,
                    progress
                };
            });

            return res.status(200).json({
                ok: true,
                settings,
                canManagePacing,
                chapters,
                unlockedRelics,
                completedCount,
                spritesFoundCount,
                totalSessions: TOTAL_ALPHA_SESSIONS
            });
        } catch (err) {
            console.error('[EMBER HAVEN] GET /campaign failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load the 10-Session Journey.' });
        }
    });

    // POST /api/ember-haven/campaign/chapters/:session/complete
    app.post('/api/ember-haven/campaign/chapters/:session/complete', requireAuth, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to record chapter progress.'
                });
            }

            const sessionNum = parseStrictIntInRange(req.params && req.params.session, 1, TOTAL_ALPHA_SESSIONS);
            if (sessionNum === null) {
                return res.status(400).json({ ok: false, error: 'Invalid session number (must be 1 to 10).' });
            }

            const chapter = getChapterBySession(sessionNum);
            if (!chapter) {
                return res.status(400).json({ ok: false, error: 'Unknown campaign session.' });
            }

            const body = (req.body && typeof req.body === 'object') ? req.body : {};
            const playModeRaw = body.playMode === undefined ? 'before' : String(body.playMode || '').trim().toLowerCase();
            if (!ALLOWED_CHAPTER_PLAY_MODES.has(playModeRaw)) {
                return res.status(400).json({ ok: false, error: 'playMode must be "before" or "after".' });
            }

            const expectedObjectives = chapter.stageConfig.objectiveCount;
            const totalObjectives = body.totalObjectives === undefined
                ? expectedObjectives
                : parseStrictIntInRange(body.totalObjectives, 1, 12);
            const objectivesCompleted = parseStrictIntInRange(body.objectivesCompleted, 1, 12);

            if (totalObjectives === null || objectivesCompleted === null || objectivesCompleted > totalObjectives) {
                return res.status(400).json({ ok: false, error: 'Invalid chapter objective bounds.' });
            }
            if (objectivesCompleted < expectedObjectives) {
                return res.status(400).json({
                    ok: false,
                    error: `Complete all ${expectedObjectives} objectives in this chapter to unlock the relic.`
                });
            }

            const durationSec = body.durationSec === undefined
                ? 60
                : parseStrictIntInRange(body.durationSec, 1, 3600);
            if (durationSec === null) {
                return res.status(400).json({ ok: false, error: 'Invalid durationSec value (must be 1–3600).' });
            }

            if (body.spriteFound !== undefined && typeof body.spriteFound !== 'boolean') {
                return res.status(400).json({ ok: false, error: 'spriteFound must be a boolean.' });
            }
            const spriteFound = Boolean(body.spriteFound);
            const reflectionNote = sanitizeReflectionNote(body.reflectionNote);

            const memberRow = await loadMemberRow(youthId);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            if (!chapter.playable) {
                return res.status(403).json({
                    ok: false,
                    code: 'CHAPTER_COMING_SOON',
                    error: `Session ${sessionNum} (${chapter.subtitle}) unlocks in Wave B.`
                });
            }

            const nowTs = getNowTs();
            const settingsRow = await ensureCampaignSettingsRow(db, nowTs);
            const settings = serializeCampaignSettings(settingsRow);
            if (!settings.openAll && sessionNum > settings.unlockedUpTo) {
                return res.status(403).json({
                    ok: false,
                    code: 'CHAPTER_LOCKED',
                    error: `Session ${sessionNum} is currently locked by your group leader (unlocked up to Session ${settings.unlockedUpTo}).`
                });
            }

            const chapterGameName = `${GAME_NAME_CHAPTER_PREFIX} ${sessionNum}`;
            const computedScore = objectivesCompleted * 150
                + (spriteFound ? 250 : 0)
                + Math.max(0, Math.round((180 - Math.min(durationSec, 180)) * 2));

            const txResult = await withImmediateTransaction(async () => {
                const sanctuaryBefore = await ensureSanctuaryRow(db, nowTs);
                const profileBefore = await ensureProfileRow(db, youthId, nowTs);
                const previousLanternLevel = computeLanternLevel(profileBefore.ember_sparks);

                const existing = await dbGet(
                    db,
                    `SELECT * FROM ember_haven_chapter_progress WHERE youth_id = ? AND session_number = ?`,
                    [youthId, sessionNum]
                );

                const isFirstCompletion = !existing || Number(existing.relic_unlocked) !== 1;
                const isFirstForThisMode = playModeRaw === 'before'
                    ? (!existing || Number(existing.completed_before) !== 1)
                    : (!existing || Number(existing.completed_after) !== 1);
                const isNewSprite = spriteFound && (!existing || Number(existing.sprite_found) !== 1);

                const nextCompletedBefore = (existing && Number(existing.completed_before) ? 1 : 0) || (playModeRaw === 'before' ? 1 : 0);
                const nextCompletedAfter = (existing && Number(existing.completed_after) ? 1 : 0) || (playModeRaw === 'after' ? 1 : 0);
                const nextSpriteFound = (existing && Number(existing.sprite_found) ? 1 : 0) || (spriteFound ? 1 : 0);
                const nextBestScore = Math.max(Number(existing && existing.best_score) || 0, computedScore);
                const nextReflection = reflectionNote !== null
                    ? reflectionNote
                    : (existing && existing.reflection_note ? String(existing.reflection_note) : null);
                const completedAt = (existing && existing.completed_at) ? String(existing.completed_at) : nowTs;

                // Strictly ONCE per chapter Life Points anti-farming check
                const existingLpTx = await dbGet(
                    db,
                    `SELECT id FROM point_transactions
                     WHERE youth_id = ? AND game_name = ?
                     LIMIT 1`,
                    [youthId, chapterGameName]
                );
                const alreadyAwardedLp = Boolean(
                    (existing && Number(existing.life_points_awarded) > 0) || existingLpTx
                );

                let lifePointsAwarded = 0;
                if (!alreadyAwardedLp) {
                    lifePointsAwarded = await awardLifePointsAtomic(db, {
                        youthId,
                        type: 'growth',
                        gameName: chapterGameName,
                        amount: CHAPTER_COMPLETION_LIFE_POINTS,
                        nowTs
                    });
                }

                const totalLpForRow = Math.max(
                    Number(existing && existing.life_points_awarded) || 0,
                    lifePointsAwarded
                );

                const waterAwarded = isFirstForThisMode ? CHAPTER_COMPLETION_WATER : 0;
                const baseSparksAwarded = isFirstForThisMode ? CHAPTER_COMPLETION_SPARKS : 0;
                const spriteBonusSparks = isNewSprite ? CHAPTER_SPRITE_BONUS_SPARKS : 0;
                const sparksAwarded = baseSparksAwarded + spriteBonusSparks;

                await dbRun(
                    db,
                    `INSERT INTO ember_haven_chapter_progress (
                        youth_id, session_number, mode_played, completed_before, completed_after,
                        relic_unlocked, sprite_found, best_score, life_points_awarded,
                        reflection_note, completed_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(youth_id, session_number) DO UPDATE SET
                        mode_played = excluded.mode_played,
                        completed_before = excluded.completed_before,
                        completed_after = excluded.completed_after,
                        relic_unlocked = 1,
                        sprite_found = excluded.sprite_found,
                        best_score = excluded.best_score,
                        life_points_awarded = excluded.life_points_awarded,
                        reflection_note = excluded.reflection_note,
                        completed_at = COALESCE(ember_haven_chapter_progress.completed_at, excluded.completed_at),
                        updated_at = excluded.updated_at`,
                    [
                        youthId,
                        sessionNum,
                        playModeRaw,
                        nextCompletedBefore,
                        nextCompletedAfter,
                        nextSpriteFound,
                        nextBestScore,
                        totalLpForRow,
                        nextReflection,
                        completedAt,
                        nowTs
                    ]
                );

                let profileAfter = profileBefore;
                let sanctuaryAfter = sanctuaryBefore;
                let nextLanternLevel = previousLanternLevel;

                if (waterAwarded > 0 || sparksAwarded > 0) {
                    const nextLivingWater = (Number(profileBefore.living_water) || 0) + waterAwarded;
                    const nextSparks = (Number(profileBefore.ember_sparks) || 0) + sparksAwarded;
                    nextLanternLevel = computeLanternLevel(nextSparks);

                    await dbRun(
                        db,
                        `UPDATE ember_haven_profiles
                         SET living_water = ?,
                             ember_sparks = ?,
                             lantern_level = ?,
                             updated_at = ?
                         WHERE youth_id = ?`,
                        [nextLivingWater, nextSparks, nextLanternLevel, nowTs, youthId]
                    );

                    const nextCommunityWater = (Number(sanctuaryBefore.community_water_total) || 0) + waterAwarded;
                    const nextCommunitySparks = (Number(sanctuaryBefore.community_sparks_total) || 0) + sparksAwarded;
                    const nextStageInfo = computeTreeStage(nextCommunityWater);

                    await dbRun(
                        db,
                        `UPDATE ember_haven_sanctuary
                         SET community_water_total = ?,
                             community_sparks_total = ?,
                             tree_stage = ?,
                             updated_at = ?
                         WHERE id = 1`,
                        [nextCommunityWater, nextCommunitySparks, nextStageInfo.stage, nowTs]
                    );

                    profileAfter = await dbGet(db, `SELECT * FROM ember_haven_profiles WHERE youth_id = ?`, [youthId]);
                    sanctuaryAfter = await dbGet(db, `SELECT * FROM ember_haven_sanctuary WHERE id = 1`);
                }

                const progressAfter = await dbGet(
                    db,
                    `SELECT * FROM ember_haven_chapter_progress WHERE youth_id = ? AND session_number = ?`,
                    [youthId, sessionNum]
                );

                return {
                    firstCompletion: isFirstCompletion,
                    spriteNewlyFound: isNewSprite,
                    alreadyAwardedLifePoints: alreadyAwardedLp,
                    waterAwarded,
                    baseSparksAwarded,
                    spriteBonusSparks,
                    sparksAwarded,
                    lifePointsAwarded,
                    previousLanternLevel,
                    lanternUpgraded: nextLanternLevel > previousLanternLevel,
                    progressRow: progressAfter,
                    profileRow: profileAfter,
                    sanctuaryRow: sanctuaryAfter
                };
            });

            const unlockedRelics = await loadUnlockedRelicsForYouth(db, youthId);

            if (typeof logActivity === 'function') {
                const actor = (req.auth && req.auth.username) || `youth:${youthId}`;
                logActivity(
                    actor,
                    'EMBER_HAVEN_CHAPTER_COMPLETE',
                    `Alpha Youth Session ${sessionNum} (${playModeRaw}): relic ${chapter.relicName}, sprite=${spriteFound ? 1 : 0}, +${txResult.lifePointsAwarded} LP`
                );
            }

            return res.status(200).json({
                ok: true,
                sessionNumber: sessionNum,
                playMode: playModeRaw,
                firstCompletion: txResult.firstCompletion,
                relicUnlocked: true,
                relicKey: chapter.relicKey,
                relicName: chapter.relicName,
                spriteFound: Boolean(txResult.progressRow && Number(txResult.progressRow.sprite_found)),
                spriteNewlyFound: txResult.spriteNewlyFound,
                score: computedScore,
                bestScore: Number(txResult.progressRow && txResult.progressRow.best_score) || computedScore,
                waterAwarded: txResult.waterAwarded,
                sparksAwarded: txResult.sparksAwarded,
                spriteBonusSparks: txResult.spriteBonusSparks,
                lifePointsAwarded: txResult.lifePointsAwarded,
                alreadyAwardedLifePoints: txResult.alreadyAwardedLifePoints,
                lanternUpgraded: txResult.lanternUpgraded,
                progress: serializeChapterProgressRow(txResult.progressRow),
                profile: serializeProfile(txResult.profileRow, memberRow.name),
                sanctuary: serializeSanctuary(txResult.sanctuaryRow),
                unlockedRelics,
                chapter
            });
        } catch (err) {
            console.error('[EMBER HAVEN] POST /campaign/chapters/:session/complete failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to save chapter progress right now.' });
        }
    });

    // PUT /api/ember-haven/campaign/settings (Leader / Admin RBAC)
    app.put('/api/ember-haven/campaign/settings', requireAuth, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!canManageCampaignPacing(req.auth)) {
                return res.status(403).json({
                    ok: false,
                    error: 'Only Shepherd Leads and Portal Admins can update campaign pacing.'
                });
            }

            const body = (req.body && typeof req.body === 'object') ? req.body : {};
            const nowTs = getNowTs();
            const currentRow = await ensureCampaignSettingsRow(db, nowTs);
            const current = serializeCampaignSettings(currentRow);

            let nextOpenAll = current.openAll;
            const rawOpen = body.openAll !== undefined ? body.openAll : body.open_all;
            if (rawOpen !== undefined) {
                if (typeof rawOpen === 'boolean') {
                    nextOpenAll = rawOpen;
                } else if (rawOpen === 0 || rawOpen === 1 || rawOpen === '0' || rawOpen === '1') {
                    nextOpenAll = Number(rawOpen) === 1;
                } else {
                    return res.status(400).json({ ok: false, error: 'openAll must be a boolean or 0/1.' });
                }
            }

            let nextUnlockedUpTo = current.unlockedUpTo;
            const rawUnlocked = body.unlockedUpTo !== undefined ? body.unlockedUpTo : body.unlocked_up_to;
            if (rawUnlocked !== undefined) {
                const parsed = parseStrictIntInRange(rawUnlocked, 1, TOTAL_ALPHA_SESSIONS);
                if (parsed === null) {
                    return res.status(400).json({ ok: false, error: 'unlockedUpTo must be an integer between 1 and 10.' });
                }
                nextUnlockedUpTo = parsed;
            }

            const rawLabel = body.seasonLabel !== undefined ? body.seasonLabel : body.season_label;
            const nextSeasonLabel = rawLabel !== undefined
                ? sanitizeCampaignSeasonLabel(rawLabel)
                : current.seasonLabel;

            const updatedBy = parsePositiveInt(req.auth && (req.auth.userId || req.auth.youthId));

            await dbRun(
                db,
                `UPDATE ember_haven_campaign_settings
                 SET unlocked_up_to = ?,
                     open_all = ?,
                     season_label = ?,
                     updated_by = ?,
                     updated_at = ?
                 WHERE id = 1`,
                [nextUnlockedUpTo, nextOpenAll ? 1 : 0, nextSeasonLabel, updatedBy, nowTs]
            );

            const updatedRow = await dbGet(
                db,
                `SELECT id, unlocked_up_to, open_all, season_label, updated_at FROM ember_haven_campaign_settings WHERE id = 1`
            );
            const settings = serializeCampaignSettings(updatedRow);

            if (typeof logActivity === 'function') {
                const actor = (req.auth && req.auth.username) || `user:${updatedBy || 0}`;
                logActivity(
                    actor,
                    'EMBER_HAVEN_CAMPAIGN_PACING',
                    `Updated Alpha Youth pacing: openAll=${settings.openAll}, unlockedUpTo=${settings.unlockedUpTo}, label="${settings.seasonLabel}"`
                );
            }

            return res.status(200).json({
                ok: true,
                settings
            });
        } catch (err) {
            console.error('[EMBER HAVEN] PUT /campaign/settings failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to update campaign pacing settings.' });
        }
    });

    return { coopManager };
}

module.exports = {
    mountEmberHavenRoutes,
    GAME_NAME_WATERING,
    GAME_NAME_RESCUE,
    GAME_NAME_CHAPTER_PREFIX
};
