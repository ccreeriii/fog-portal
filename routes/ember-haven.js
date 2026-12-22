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
    getManilaDateKey,
    getManilaTimestamp,
    getYesterdayDateKey,
    getDailySeed,
    computeTreeStage,
    computeLanternLevel,
    computeRescueRewards
} = require('../lib/ember-haven-schema');

const {
    createEmberHavenCoopManager,
    serializeRoom
} = require('../lib/ember-haven-coop');

const MAP_SEED_REGEX = /^[A-Za-z0-9._-]{3,64}$/;
const ALLOWED_BLESSING_KINDS = Object.freeze(new Set(['spark', 'light', 'prayer']));
const ALLOWED_RUN_MODES = Object.freeze(new Set(['solo_daily']));

const GAME_NAME_WATERING = 'Ember Haven Sanctuary Watering';
const GAME_NAME_RESCUE = 'Ember Haven 3D Rescue';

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

function serializeGuardianLeaderboardRow(row, index) {
    const fullName = String(row && row.name ? row.name : 'FOG Guardian').trim() || 'FOG Guardian';
    return {
        rank: index + 1,
        youth_id: Number(row.youth_id),
        display_name: fullName,
        full_name: fullName,
        first_name: extractFirstName(fullName),
        streak_days: Math.max(0, Number(row.streak_days) || 0),
        total_rescued: Math.max(0, Number(row.total_rescued) || 0),
        lantern_level: computeLanternLevel(row.ember_sparks),
        ember_sparks: Math.max(0, Number(row.ember_sparks) || 0),
        living_water: Math.max(0, Number(row.living_water) || 0),
        best_rescue_score: Math.max(0, Number(row.best_rescue_score) || 0)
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

            const leaderboardRows = await dbAll(
                db,
                `SELECT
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

            // Select up to 8 active teammates (excluding self), strictly non-PII columns ONLY.
            const teammateRows = await dbAll(
                db,
                `SELECT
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
                 LIMIT 8`,
                [youthId, youthId, dateKey]
            );

            const pointsRow = await dbGet(
                db,
                `SELECT COALESCE(points, 0) AS points FROM gamification_points WHERE youth_id = ?`,
                [youthId]
            );

            const sentCountToday = sentTodayRows.length;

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
                leaderboard: leaderboardRows.map(serializeGuardianLeaderboardRow),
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
            const presence = coopManager.updatePresence({
                youthId: member.youthId,
                displayName: member.displayName,
                firstName: member.firstName,
                lanternLevel: member.lanternLevel,
                angle: body.angle
            });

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

            const dateKey = getManilaDateKey();
            const created = coopManager.createRoom({
                youthId: member.youthId,
                displayName: member.displayName,
                firstName: member.firstName,
                lanternLevel: member.lanternLevel,
                dateKey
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

    return { coopManager };
}

module.exports = {
    mountEmberHavenRoutes,
    GAME_NAME_WATERING,
    GAME_NAME_RESCUE
};
