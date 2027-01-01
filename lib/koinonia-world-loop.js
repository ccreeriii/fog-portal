'use strict';

/**
 * FOG Portal v188 — Koinonia Public Open-World Daily Values Loop,
 * Shared Community Goal Bar & Playable Summit Trials Backend
 * lib/koinonia-world-loop.js
 *
 * Strictly zero external npm packages, zero PII, zero free-text input,
 * participation & mastery framing ONLY (never a holiness score).
 */

const { getManilaDateKey, getManilaTimestamp } = require('./ember-haven-schema');
const { deriveOpaqueActorKey } = require('./koinonia-guest');
const { BUILDERS_BAY_MISSIONS, BUILDERS_BAY_MISSION_BY_SLUG } = require('./ember-haven-coop');
const { sanitizeAvatarConfig } = require('./koinonia-schema');
const { batchHydrateLeaderboardAvatars } = require('./koinonia-unlocks');

function parseGuestMinimalAvatar(rawJson) {
    let parsed = null;
    try {
        parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
    } catch (_e) {
        parsed = null;
    }
    const clean = sanitizeAvatarConfig(parsed, { strict: false });
    return {
        robeColor: clean.robeColor,
        hairStyle: clean.hairStyle,
        hairColor: clean.hairColor,
        skinTone: clean.skinTone,
        headwear: 'none',
        regaliaIds: []
    };
}

const DEFAULT_DAILY_GOAL_TARGET = 250;
const SUMMIT_MIN_PLAUSIBLE_MS = 8000;
const SUMMIT_MAX_PLAUSIBLE_MS = 3600000;
const BUILDERS_MIN_PLAUSIBLE_MS = 8000;
const BUILDERS_MAX_PLAUSIBLE_MS = 3600000;
const BUILDERS_ALLOWED_MODES = Object.freeze(new Set(['coop', 'solo_bot']));

// 7-Day Rotating Universal Values Theme (Asia/Manila day of week: 0=Sun..6=Sat)
const WEEKLY_VALUES_THEMES = Object.freeze({
    1: Object.freeze({
        dayIndex: 1,
        dayName: 'Monday',
        key: 'courage',
        title: 'Courage',
        tagline: 'Take the leap, encourage a friend',
        icon: '🦁',
        accentHex: '#EA580C',
        covePrompt: 'Pick one brave step you want to take today:',
        coveChoices: Object.freeze([
            { key: 'try_hard_course', label: 'Try a tougher Summit Trials tier' },
            { key: 'greet_someone_new', label: 'Say hi to someone new today' },
            { key: 'start_small', label: 'Take the first small step on a goal' }
        ])
    }),
    2: Object.freeze({
        dayIndex: 2,
        dayName: 'Tuesday',
        key: 'kindness',
        title: 'Kindness',
        tagline: 'Small acts brighten the whole harbor',
        icon: '💛',
        accentHex: '#D97706',
        covePrompt: 'Choose a small act of kindness to pass on:',
        coveChoices: Object.freeze([
            { key: 'send_cheer', label: 'Send a warm cheer to a friend' },
            { key: 'help_teammate', label: 'Team up in Builders Bay Co-Op' },
            { key: 'listen_well', label: 'Listen closely to a friend in real life' }
        ])
    }),
    3: Object.freeze({
        dayIndex: 3,
        dayName: 'Wednesday',
        key: 'teamwork',
        title: 'Teamwork',
        tagline: 'We go further together',
        icon: '🤝',
        accentHex: '#0284C7',
        covePrompt: 'How will you lift your squad today?',
        coveChoices: Object.freeze([
            { key: 'join_coop', label: 'Complete a Builders Bay Co-Op run' },
            { key: 'cheer_campfire', label: 'Drop a cheer in your Campfire' },
            { key: 'invite_friend', label: 'Invite a friend to play together' }
        ])
    }),
    4: Object.freeze({
        dayIndex: 4,
        dayName: 'Thursday',
        key: 'gratitude',
        title: 'Gratitude',
        tagline: 'Celebrate the good around you',
        icon: '🌅',
        accentHex: '#0D9488',
        covePrompt: 'Pause for one good thing you noticed today:',
        coveChoices: Object.freeze([
            { key: 'good_friends', label: 'Friends who show up for each other' },
            { key: 'fresh_start', label: 'A fresh sunrise and energy to grow' },
            { key: 'shared_laughs', label: 'Moments of laughter and music' }
        ])
    }),
    5: Object.freeze({
        dayIndex: 5,
        dayName: 'Friday',
        key: 'perseverance',
        title: 'Perseverance',
        tagline: 'Keep climbing — every try counts',
        icon: '⛰️',
        accentHex: '#7C3AED',
        covePrompt: 'Pick your steady-climb mindset for today:',
        coveChoices: Object.freeze([
            { key: 'one_more_try', label: 'Shake off a fall and climb again' },
            { key: 'beat_personal_best', label: 'Aim for a new personal best' },
            { key: 'stay_patient', label: 'Keep steady progress one step at a time' }
        ])
    }),
    6: Object.freeze({
        dayIndex: 6,
        dayName: 'Saturday',
        key: 'fellowship',
        title: 'Real-Life Fellowship',
        tagline: 'See you at Torchbearers!',
        icon: '🔥',
        accentHex: '#EA580C',
        covePrompt: 'Ready to connect in person?',
        coveChoices: Object.freeze([
            { key: 'see_live_stage', label: 'Check the Live Stage schedule' },
            { key: 'bring_friend', label: 'Invite a friend to hang out' },
            { key: 'campfire_ready', label: 'Warm up with a Campfire cheer' }
        ])
    }),
    0: Object.freeze({
        dayIndex: 0,
        dayName: 'Sunday',
        key: 'rest_hope',
        title: 'Rest & Hope',
        tagline: 'Breathe deep, recharge with friends',
        icon: '🕊️',
        accentHex: '#0EA5E9',
        covePrompt: 'Choose a restful way to recharge today:',
        coveChoices: Object.freeze([
            { key: 'sunset_stroll', label: 'Take a calm walk around the island' },
            { key: 'share_hope', label: 'Send an encouraging cheer' },
            { key: 'unplug_rest', label: 'Enjoy good rest offline too' }
        ])
    })
});

const SUMMIT_COURSES = Object.freeze([
    Object.freeze({
        slug: 'sky-ridge-run',
        title: 'Sky Ridge Run',
        icon: '⛰️',
        shortTag: 'Alpine Bridges',
        description: 'Cascading alpine cliffs, alternating moving bridges, wind-gust straights, and a bounce-pad ascent.',
        accentHex: '#EA580C',
        tiers: Object.freeze({
            casual: Object.freeze({ label: 'Bronze · Casual', goldTargetMs: 55000, silverTargetMs: 85000, lanterns: 10 }),
            skilled: Object.freeze({ label: 'Silver · Skilled', goldTargetMs: 65000, silverTargetMs: 95000, lanterns: 12 }),
            master: Object.freeze({ label: 'Gold · Master', goldTargetMs: 75000, silverTargetMs: 110000, lanterns: 15 })
        })
    }),
    Object.freeze({
        slug: 'harbor-crane-gauntlet',
        title: 'Harbor Crane Gauntlet',
        icon: '🏗️',
        shortTag: 'Coastal Cranes',
        description: 'Coastal timber cranes, rotating sweeper beams, and crumbling dock planks above rolling waves.',
        accentHex: '#0284C7',
        tiers: Object.freeze({
            casual: Object.freeze({ label: 'Bronze · Casual', goldTargetMs: 58000, silverTargetMs: 88000, lanterns: 10 }),
            skilled: Object.freeze({ label: 'Silver · Skilled', goldTargetMs: 68000, silverTargetMs: 98000, lanterns: 12 }),
            master: Object.freeze({ label: 'Gold · Master', goldTargetMs: 78000, silverTargetMs: 115000, lanterns: 15 })
        })
    }),
    Object.freeze({
        slug: 'starlight-spire-climb',
        title: 'Starlight Spire Climb',
        icon: '🌟',
        shortTag: 'Spiral Spire',
        description: 'Vertical multi-tier spiral ascent with vanishing shimmer tiles, double air-dash gaps, and the golden summit beacon.',
        accentHex: '#7C3AED',
        tiers: Object.freeze({
            casual: Object.freeze({ label: 'Bronze · Casual', goldTargetMs: 60000, silverTargetMs: 92000, lanterns: 10 }),
            skilled: Object.freeze({ label: 'Silver · Skilled', goldTargetMs: 72000, silverTargetMs: 105000, lanterns: 12 }),
            master: Object.freeze({ label: 'Gold · Master', goldTargetMs: 82000, silverTargetMs: 120000, lanterns: 15 })
        })
    })
]);

const SUMMIT_COURSE_BY_SLUG = Object.freeze(
    SUMMIT_COURSES.reduce((acc, c) => {
        acc[c.slug] = c;
        return acc;
    }, Object.create(null))
);

const SUMMIT_ALLOWED_TIERS = Object.freeze(new Set(['casual', 'skilled', 'master']));

const GENERAL_MASTERY_TITLES = Object.freeze([
    Object.freeze({ key: 'skyrunner', label: 'Skyrunner', icon: '⛰️', desc: 'Complete any Summit Trials course.' }),
    Object.freeze({ key: 'gold-master-crown', label: 'Gold Master Crown', icon: '👑', desc: 'Clear a Gold Master Summit course with 0 falls.' }),
    Object.freeze({ key: 'hoops-sharp', label: 'Hoops Sharp', icon: '🏀', desc: 'Sink a round in Sports Fest Free-Throw Hoops.' }),
    Object.freeze({ key: 'harbor-builder', label: 'Harbor Builder', icon: '⚓', desc: 'Finish a 2–4P Builders Bay Co-Op squad run.' }),
    Object.freeze({ key: 'kind-neighbor', label: 'Kind Neighbor', icon: '💛', desc: 'Complete an Adventure & Values Cove daily reflection.' }),
    Object.freeze({ key: 'campfire-friend', label: 'Campfire Friend', icon: '🔥', desc: 'Create or join a Campfire and share a cheer.' })
]);

const MEDAL_RANK = Object.freeze({
    bronze: 1,
    silver: 2,
    gold: 3,
    gold_crown: 4
});

// Track per-day contributors & claimed quests cleanly in memory (bounded daily reset)
const dailyContributorSets = new Map(); // dateKey -> Set<actorKey>
const dailyQuestClaims = new Map(); // `${dateKey}:${actorKey}` -> Set<questId>

function dbGet(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) return reject(err);
            resolve(row || null);
        });
    });
}

function dbAll(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) return reject(err);
            resolve(rows || []);
        });
    });
}

function dbRun(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function formatShortSafeName(raw, fallback = 'Friend') {
    const rawTrim = String(raw == null ? '' : raw).trim();
    if (/^I Am Loved(?: \d+)?$/.test(rawTrim)) return rawTrim;
    const cleaned = rawTrim
        .replace(/[<>]/g, '')
        .replace(/\S+@\S+\.\S+/g, '')
        .replace(/\b\d{3,}\b/g, '')
        .replace(/[^A-Za-z0-9 ]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!cleaned) return fallback;
    return (cleaned.split(' ')[0] || fallback).slice(0, 8);
}

function getManilaWeekdayFromDateKey(dateKey) {
    const clean = /^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ''))
        ? String(dateKey)
        : getManilaDateKey();
    const parts = clean.split('-').map(Number);
    const utcDate = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
    return utcDate.getUTCDay(); // 0=Sun..6=Sat
}

function getValuesThemeForDate(dateKey = getManilaDateKey()) {
    const dayIdx = getManilaWeekdayFromDateKey(dateKey);
    return WEEKLY_VALUES_THEMES[dayIdx] || WEEKLY_VALUES_THEMES[1];
}

function getFeaturedSummitCourseForDate(dateKey = getManilaDateKey()) {
    const clean = /^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ''))
        ? String(dateKey)
        : getManilaDateKey();
    const parts = clean.split('-').map(Number);
    const daySeed = (parts[0] * 372) + (parts[1] * 31) + parts[2];
    return SUMMIT_COURSES[Math.abs(daySeed) % SUMMIT_COURSES.length];
}

function buildDailyQuestsForDate(dateKey = getManilaDateKey()) {
    const theme = getValuesThemeForDate(dateKey);
    const featuredCourse = getFeaturedSummitCourseForDate(dateKey);
    return [
        {
            id: `summit_${dateKey}`,
            kind: 'summit',
            districtSlug: 'summit-trials',
            icon: '⛰️',
            title: `Climb ${featuredCourse.title}`,
            description: `Finish any tier of ${featuredCourse.title} to add +12 lanterns to today's community goal.`,
            lanternPoints: 12,
            sparksReward: 10,
            badgeKey: 'skyrunner'
        },
        {
            id: `hoops_${dateKey}`,
            kind: 'hoops',
            districtSlug: 'sports-fest-grounds',
            icon: '🏀',
            title: 'Shoot a Hoops Round',
            description: 'Complete a 10-shot Free-Throw Hoops round in Sports Fest Stadium (+10 lanterns).',
            lanternPoints: 10,
            sparksReward: 8,
            badgeKey: 'hoops-sharp'
        },
        {
            id: `values_${dateKey}`,
            kind: 'values_cove',
            districtSlug: 'adventure-values-cove',
            icon: theme.icon,
            title: `${theme.title} Check-In`,
            description: `${theme.tagline} — pick a quick positive step at Adventure & Values Cove (+8 lanterns).`,
            lanternPoints: 8,
            sparksReward: 6,
            badgeKey: 'kind-neighbor'
        }
    ];
}

function pruneOldDailyMaps(currentDateKey) {
    if (dailyContributorSets.size > 7) {
        for (const key of dailyContributorSets.keys()) {
            if (key !== currentDateKey) dailyContributorSets.delete(key);
        }
    }
    if (dailyQuestClaims.size > 1500) {
        for (const key of dailyQuestClaims.keys()) {
            if (!key.startsWith(`${currentDateKey}:`)) dailyQuestClaims.delete(key);
        }
    }
}

async function ensureDailyCommunityGoal(db, dateKey = getManilaDateKey()) {
    const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || '')) ? String(dateKey) : getManilaDateKey();
    const theme = getValuesThemeForDate(safeDate);
    const nowTs = getManilaTimestamp();

    await dbRun(
        db,
        `INSERT OR IGNORE INTO koinonia_community_goals (
            goal_date, theme_key, target_points, current_points, contributors_count, unlocked_at, updated_at
        ) VALUES (?, ?, ?, 0, 0, NULL, ?)`,
        [safeDate, theme.key, DEFAULT_DAILY_GOAL_TARGET, nowTs]
    );

    const row = await dbGet(
        db,
        `SELECT goal_date, theme_key, target_points, current_points, contributors_count, unlocked_at, updated_at
         FROM koinonia_community_goals WHERE goal_date = ? LIMIT 1`,
        [safeDate]
    );
    return serializeCommunityGoal(row, theme);
}

function serializeCommunityGoal(row, themeOverride = null) {
    const safeDate = (row && row.goal_date) || getManilaDateKey();
    const theme = themeOverride || getValuesThemeForDate(safeDate);
    const targetPoints = Math.max(10, Number(row && row.target_points) || DEFAULT_DAILY_GOAL_TARGET);
    const currentPoints = Math.max(0, Number(row && row.current_points) || 0);
    const pct = Math.min(100, Math.round((currentPoints / targetPoints) * 100));
    const unlocked = currentPoints >= targetPoints || Boolean(row && row.unlocked_at);
    return {
        goalDate: safeDate,
        themeKey: (row && row.theme_key) || theme.key,
        theme,
        targetPoints,
        currentPoints,
        percent: pct,
        unlocked,
        celebrationActive: unlocked,
        unlockedAt: (row && row.unlocked_at) || null,
        contributorsCount: Math.max(0, Number(row && row.contributors_count) || 0),
        updatedAt: (row && row.updated_at) || null
    };
}

async function contributeToCommunityGoal(db, { points = 10, actorKey = null, dateKey = getManilaDateKey() } = {}) {
    const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || '')) ? String(dateKey) : getManilaDateKey();
    const delta = Math.max(1, Math.min(25, Math.floor(Number(points) || 5)));
    const theme = getValuesThemeForDate(safeDate);
    const nowTs = getManilaTimestamp();

    await ensureDailyCommunityGoal(db, safeDate);
    pruneOldDailyMaps(safeDate);

    let contributorInc = 0;
    if (actorKey) {
        let seen = dailyContributorSets.get(safeDate);
        if (!seen) {
            seen = new Set();
            dailyContributorSets.set(safeDate, seen);
        }
        if (!seen.has(actorKey)) {
            seen.add(actorKey);
            contributorInc = 1;
        }
    }

    await dbRun(
        db,
        `UPDATE koinonia_community_goals
         SET current_points = current_points + ?,
             contributors_count = contributors_count + ?,
             unlocked_at = CASE
                 WHEN unlocked_at IS NULL AND (current_points + ?) >= target_points THEN ?
                 ELSE unlocked_at
             END,
             updated_at = ?
         WHERE goal_date = ?`,
        [delta, contributorInc, delta, nowTs, nowTs, safeDate]
    );

    const updated = await dbGet(
        db,
        `SELECT goal_date, theme_key, target_points, current_points, contributors_count, unlocked_at, updated_at
         FROM koinonia_community_goals WHERE goal_date = ? LIMIT 1`,
        [safeDate]
    );
    return serializeCommunityGoal(updated, theme);
}

function getClaimedQuestsSet(dateKey, actorKey) {
    if (!actorKey) return new Set();
    const key = `${dateKey}:${actorKey}`;
    return dailyQuestClaims.get(key) || new Set();
}

async function claimDailyQuest(db, { actor, actorKey, questId, choiceKey = null, dateKey = getManilaDateKey() }) {
    const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || '')) ? String(dateKey) : getManilaDateKey();
    const quests = buildDailyQuestsForDate(safeDate);
    const quest = quests.find((q) => q.id === String(questId || '').trim());
    if (!quest) {
        return { ok: false, status: 400, code: 'INVALID_QUEST', error: 'Daily quest not found for today.' };
    }

    if (quest.kind === 'values_cove' && choiceKey) {
        const theme = getValuesThemeForDate(safeDate);
        const validChoice = theme.coveChoices.some((c) => c.key === String(choiceKey).trim());
        if (!validChoice) {
            return { ok: false, status: 400, code: 'INVALID_CHOICE', error: 'Please pick one of the preset reflection options.' };
        }
    }

    pruneOldDailyMaps(safeDate);
    const mapKey = `${safeDate}:${actorKey}`;
    let claimed = dailyQuestClaims.get(mapKey);
    if (!claimed) {
        claimed = new Set();
        dailyQuestClaims.set(mapKey, claimed);
    }

    if (claimed.has(quest.id)) {
        const goal = await ensureDailyCommunityGoal(db, safeDate);
        return {
            ok: true,
            alreadyClaimed: true,
            quest,
            communityGoal: goal,
            claimedQuestIds: Array.from(claimed)
        };
    }

    claimed.add(quest.id);
    const goal = await contributeToCommunityGoal(db, {
        points: quest.lanternPoints,
        actorKey,
        dateKey: safeDate
    });

    if (quest.badgeKey) {
        await grantMasteryBadge(db, actor, quest.badgeKey).catch(() => {});
    }

    return {
        ok: true,
        alreadyClaimed: false,
        quest,
        lanternsAdded: quest.lanternPoints,
        sparksReward: quest.sparksReward,
        badgeUnlocked: quest.badgeKey || null,
        communityGoal: goal,
        claimedQuestIds: Array.from(claimed)
    };
}

async function grantMasteryBadge(db, actor, badgeKey) {
    const cleanBadge = String(badgeKey || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
    if (!cleanBadge || !actor) return;
    const nowTs = getManilaTimestamp();

    if (actor.mode === 'member' && actor.auth && actor.auth.youthId) {
        const youthId = Number(actor.auth.youthId);
        await dbRun(
            db,
            `INSERT OR IGNORE INTO koinonia_preferences (
                youth_id, incognito_mode, share_first_name_only, public_badges_json, updated_at
             ) VALUES (?, 0, 1, '[]', ?)`,
            [youthId, nowTs]
        );
        const row = await dbGet(db, `SELECT public_badges_json FROM koinonia_preferences WHERE youth_id = ?`, [youthId]);
        let list = [];
        try {
            const parsed = JSON.parse((row && row.public_badges_json) || '[]');
            if (Array.isArray(parsed)) list = parsed.map((b) => String(b || '').trim()).filter(Boolean);
        } catch (_err) {}
        if (!list.includes(cleanBadge)) {
            list.push(cleanBadge);
            await dbRun(
                db,
                `UPDATE koinonia_preferences SET public_badges_json = ?, updated_at = ? WHERE youth_id = ?`,
                [JSON.stringify(list.slice(0, 64)), nowTs, youthId]
            );
        }
    } else if (actor.mode === 'guest' && actor.guest && actor.guest.id) {
        const row = await dbGet(db, `SELECT progress_json FROM koinonia_guests WHERE id = ?`, [actor.guest.id]);
        let prog = {};
        try {
            prog = JSON.parse((row && row.progress_json) || '{}') || {};
        } catch (_err) {
            prog = {};
        }
        const badges = Array.isArray(prog.badges) ? prog.badges.map((b) => String(b || '')) : [];
        if (!badges.includes(cleanBadge)) {
            badges.push(cleanBadge);
            prog.badges = badges.slice(0, 32);
            await dbRun(
                db,
                `UPDATE koinonia_guests SET progress_json = ?, last_seen_at = ? WHERE id = ?`,
                [JSON.stringify(prog), new Date().toISOString(), actor.guest.id]
            );
        }
    }
}

function evaluateSummitMedal(course, tier, elapsedMs, falls) {
    const tierSpec = course.tiers[tier] || course.tiers.casual;
    const safeFalls = Math.max(0, Math.floor(Number(falls) || 0));
    let medal = 'bronze';
    let zeroFallCrown = false;

    if (tier === 'master' && safeFalls === 0) {
        medal = 'gold_crown';
        zeroFallCrown = true;
    } else if (elapsedMs <= tierSpec.goldTargetMs) {
        medal = 'gold';
    } else if (elapsedMs <= tierSpec.silverTargetMs) {
        medal = 'silver';
    } else {
        medal = 'bronze';
    }
    return {
        medal,
        zeroFallCrown,
        lanternPoints: tierSpec.lanterns || 10
    };
}

function pickHigherMedal(a, b) {
    const rankA = MEDAL_RANK[a] || 1;
    const rankB = MEDAL_RANK[b] || 1;
    return rankB > rankA ? b : a;
}

async function recordSummitCompletion(db, { actor, actorKey, courseSlug, tier, elapsedMs, falls = 0 }) {
    const course = SUMMIT_COURSE_BY_SLUG[String(courseSlug || '').trim()];
    if (!course) {
        return { ok: false, status: 400, code: 'INVALID_COURSE', error: 'Unknown Summit Trials course.' };
    }
    const cleanTier = String(tier || 'casual').trim().toLowerCase();
    if (!SUMMIT_ALLOWED_TIERS.has(cleanTier)) {
        return { ok: false, status: 400, code: 'INVALID_TIER', error: 'Tier must be casual, skilled, or master.' };
    }

    const parsedMs = Math.round(Number(elapsedMs));
    if (!Number.isFinite(parsedMs) || parsedMs < SUMMIT_MIN_PLAUSIBLE_MS) {
        return {
            ok: false,
            status: 400,
            code: 'INVALID_TIME_TOO_FAST',
            error: `Run time must be at least ${SUMMIT_MIN_PLAUSIBLE_MS}ms.`
        };
    }
    if (parsedMs > SUMMIT_MAX_PLAUSIBLE_MS) {
        return {
            ok: false,
            status: 400,
            code: 'INVALID_TIME_TOO_SLOW',
            error: 'Run time exceeded maximum allowed duration.'
        };
    }

    const safeFalls = Math.max(0, Math.min(999, Math.floor(Number(falls) || 0)));
    const evaluated = evaluateSummitMedal(course, cleanTier, parsedMs, safeFalls);
    const nowTs = getManilaTimestamp();

    const isMember = actor && actor.mode === 'member' && actor.auth && actor.auth.youthId;
    const youthId = isMember ? Number(actor.auth.youthId) : null;
    const guestId = (!isMember && actor && actor.mode === 'guest' && actor.guest) ? String(actor.guest.id) : null;

    if (!youthId && !guestId) {
        return { ok: false, status: 401, code: 'ACTOR_REQUIRED', error: 'Active guest or member session required.' };
    }

    const existing = youthId
        ? await dbGet(
            db,
            `SELECT id, best_ms, best_falls, medal FROM koinonia_summit_scores
             WHERE course_slug = ? AND tier = ? AND youth_id = ? LIMIT 1`,
            [course.slug, cleanTier, youthId]
        )
        : await dbGet(
            db,
            `SELECT id, best_ms, best_falls, medal FROM koinonia_summit_scores
             WHERE course_slug = ? AND tier = ? AND guest_id = ? LIMIT 1`,
            [course.slug, cleanTier, guestId]
        );

    let isPersonalBest = false;
    let storedBestMs = parsedMs;
    let storedBestFalls = safeFalls;
    let storedMedal = evaluated.medal;

    if (!existing) {
        isPersonalBest = true;
        await dbRun(
            db,
            `INSERT INTO koinonia_summit_scores (
                course_slug, tier, actor_type, youth_id, guest_id, best_ms, best_falls, medal, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [course.slug, cleanTier, youthId ? 'member' : 'guest', youthId, guestId, parsedMs, safeFalls, evaluated.medal, nowTs]
        );
    } else {
        const prevMs = Number(existing.best_ms) || parsedMs;
        const prevFalls = Number(existing.best_falls) || 0;
        const betterTime = parsedMs < prevMs || (parsedMs === prevMs && safeFalls < prevFalls);
        isPersonalBest = betterTime;
        storedBestMs = Math.min(prevMs, parsedMs);
        storedBestFalls = betterTime ? safeFalls : Math.min(prevFalls, safeFalls);
        storedMedal = pickHigherMedal(String(existing.medal || 'bronze'), evaluated.medal);
        await dbRun(
            db,
            `UPDATE koinonia_summit_scores
             SET best_ms = ?, best_falls = ?, medal = ?, updated_at = ?
             WHERE id = ?`,
            [storedBestMs, storedBestFalls, storedMedal, nowTs, existing.id]
        );
    }

    await grantMasteryBadge(db, actor, 'skyrunner').catch(() => {});
    if (evaluated.zeroFallCrown) {
        await grantMasteryBadge(db, actor, 'gold-master-crown').catch(() => {});
    }

    const communityGoal = await contributeToCommunityGoal(db, {
        points: evaluated.lanternPoints,
        actorKey
    });

    // Auto-complete today's summit quest if matching featured course
    const todayKey = getManilaDateKey();
    const featured = getFeaturedSummitCourseForDate(todayKey);
    if (featured && featured.slug === course.slug && actorKey) {
        const mapKey = `${todayKey}:${actorKey}`;
        let claimed = dailyQuestClaims.get(mapKey);
        if (!claimed) {
            claimed = new Set();
            dailyQuestClaims.set(mapKey, claimed);
        }
        claimed.add(`summit_${todayKey}`);
    }

    return {
        ok: true,
        courseSlug: course.slug,
        courseTitle: course.title,
        tier: cleanTier,
        elapsedMs: parsedMs,
        falls: safeFalls,
        medal: evaluated.medal,
        zeroFallCrown: evaluated.zeroFallCrown,
        isPersonalBest,
        bestMs: storedBestMs,
        bestFalls: storedBestFalls,
        bestMedal: storedMedal,
        lanternsAdded: evaluated.lanternPoints,
        communityGoal,
        pastoralNote: 'Medals and times celebrate skill, perseverance, and fun — never a holiness score.'
    };
}

async function getSummitLeaderboard(db, { courseSlug, tier = 'casual', limit = 15 } = {}) {
    const course = SUMMIT_COURSE_BY_SLUG[String(courseSlug || '').trim()];
    if (!course) {
        return { ok: false, status: 400, code: 'INVALID_COURSE', error: 'Unknown Summit Trials course.' };
    }
    const cleanTier = String(tier || 'casual').trim().toLowerCase();
    if (!SUMMIT_ALLOWED_TIERS.has(cleanTier)) {
        return { ok: false, status: 400, code: 'INVALID_TIER', error: 'Invalid tier.' };
    }
    const safeLimit = Math.max(1, Math.min(25, Math.floor(Number(limit) || 15)));

    const rows = await dbAll(
        db,
        `SELECT s.actor_type, s.youth_id, s.guest_id, s.best_ms, s.best_falls, s.medal, s.updated_at,
                COALESCE(NULLIF(TRIM(p.koinonia_alias), ''), y.name) AS member_name,
                g.display_name AS guest_name,
                g.avatar_json AS guest_avatar_json,
                COALESCE(p.incognito_mode, 0) AS incognito_mode
         FROM koinonia_summit_scores s
         LEFT JOIN youth y ON y.id = s.youth_id
         LEFT JOIN koinonia_guests g ON g.id = s.guest_id
         LEFT JOIN koinonia_preferences p ON p.youth_id = s.youth_id
         WHERE s.course_slug = ?
           AND s.tier = ?
           AND (s.actor_type = 'guest' OR COALESCE(p.incognito_mode, 0) = 0)
         ORDER BY s.best_ms ASC, s.best_falls ASC, s.id ASC
         LIMIT ?`,
        [course.slug, cleanTier, safeLimit]
    );

    const memberAvatarMap = await batchHydrateLeaderboardAvatars(
        db,
        rows.filter((r) => r.actor_type === 'member' && r.youth_id != null).map((r) => r.youth_id)
    ).catch(() => new Map());

    const entries = rows.map((r, idx) => {
        const isMember = r.actor_type === 'member' && r.youth_id != null;
        const rawId = isMember ? r.youth_id : r.guest_id;
        const actorKey = deriveOpaqueActorKey(isMember ? 'member' : 'guest', rawId || idx);
        const displayName = formatShortSafeName(isMember ? r.member_name : r.guest_name, isMember ? 'Friend' : 'Guest');
        const medal = String(r.medal || 'bronze');
        return {
            rank: idx + 1,
            actorKey,
            actorType: isMember ? 'member' : 'guest',
            displayName,
            bestMs: Number(r.best_ms) || 0,
            bestFalls: Number(r.best_falls) || 0,
            medal,
            zeroFallCrown: medal === 'gold_crown',
            avatar: isMember
                ? (memberAvatarMap.get(Number(r.youth_id)) || null)
                : parseGuestMinimalAvatar(r.guest_avatar_json)
        };
    });

    return {
        ok: true,
        courseSlug: course.slug,
        courseTitle: course.title,
        tier: cleanTier,
        entries,
        pastoralNote: 'Standings celebrate skill and persistence — never a holiness score.'
    };
}

async function loadWorldLoopSnapshot(db, { actor, actorKey, dateKey = getManilaDateKey() } = {}) {
    const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || '')) ? String(dateKey) : getManilaDateKey();
    const theme = getValuesThemeForDate(safeDate);
    const featuredCourse = getFeaturedSummitCourseForDate(safeDate);
    const communityGoal = await ensureDailyCommunityGoal(db, safeDate);
    const quests = buildDailyQuestsForDate(safeDate);
    const claimedSet = getClaimedQuestsSet(safeDate, actorKey);

    let personalSummitBests = [];
    let unlockedBadges = [];
    if (actor && actor.mode === 'member' && actor.auth && actor.auth.youthId) {
        const youthId = Number(actor.auth.youthId);
        const [sRows, prefRow] = await Promise.all([
            dbAll(
                db,
                `SELECT course_slug, tier, best_ms, best_falls, medal
                 FROM koinonia_summit_scores WHERE youth_id = ?`,
                [youthId]
            ).catch(() => []),
            dbGet(
                db,
                `SELECT public_badges_json FROM koinonia_preferences WHERE youth_id = ?`,
                [youthId]
            ).catch(() => null)
        ]);
        personalSummitBests = sRows.map((r) => ({
            courseSlug: r.course_slug,
            tier: r.tier,
            bestMs: Number(r.best_ms) || 0,
            bestFalls: Number(r.best_falls) || 0,
            medal: r.medal,
            zeroFallCrown: r.medal === 'gold_crown'
        }));
        if (prefRow && prefRow.public_badges_json) {
            try {
                const parsed = JSON.parse(prefRow.public_badges_json);
                if (Array.isArray(parsed)) unlockedBadges = parsed.map(String);
            } catch (_err) {}
        }
    } else if (actor && actor.mode === 'guest' && actor.guest) {
        const guestId = String(actor.guest.id);
        const sRows = await dbAll(
            db,
            `SELECT course_slug, tier, best_ms, best_falls, medal
             FROM koinonia_summit_scores WHERE guest_id = ?`,
            [guestId]
        ).catch(() => []);
        personalSummitBests = sRows.map((r) => ({
            courseSlug: r.course_slug,
            tier: r.tier,
            bestMs: Number(r.best_ms) || 0,
            bestFalls: Number(r.best_falls) || 0,
            medal: r.medal,
            zeroFallCrown: r.medal === 'gold_crown'
        }));
        unlockedBadges = Array.isArray(actor.guest.progress && actor.guest.progress.badges)
            ? actor.guest.progress.badges.map(String)
            : [];
    }

    return {
        ok: true,
        dateKey: safeDate,
        theme,
        featuredCourseSlug: featuredCourse.slug,
        courses: SUMMIT_COURSES,
        communityGoal,
        dailyQuests: quests.map((q) => ({
            ...q,
            claimed: claimedSet.has(q.id)
        })),
        personalSummitBests,
        masteryTitles: GENERAL_MASTERY_TITLES.map((t) => ({
            ...t,
            unlocked: unlockedBadges.includes(t.key)
        })),
        unlockedBadges,
        pastoralNote: 'Koinonia celebrates fun, teamwork, and everyday growth — never a holiness score.'
    };
}

function resetWorldLoopMemory() {
    dailyContributorSets.clear();
    dailyQuestClaims.clear();
}

function evaluateBuildersMedal(mission, elapsedMs) {
    if (elapsedMs <= (mission.goldTargetMs || 60000)) return 'gold';
    if (elapsedMs <= (mission.silverTargetMs || 95000)) return 'silver';
    return 'bronze';
}

async function getActorBuildersBests(db, actor) {
    if (!actor || actor.mode === 'none') return [];
    const isMember = actor.mode === 'member' && actor.auth && actor.auth.youthId;
    const youthId = isMember ? Number(actor.auth.youthId) : null;
    const guestId = (!isMember && actor.mode === 'guest' && actor.guest) ? String(actor.guest.id) : null;
    if (!youthId && !guestId) return [];

    const rows = youthId
        ? await dbAll(
            db,
            `SELECT mission_slug, mode, best_ms, team_size, revives_count, relays_count, medal, updated_at
             FROM koinonia_builders_scores WHERE youth_id = ?`,
            [youthId]
        ).catch(() => [])
        : await dbAll(
            db,
            `SELECT mission_slug, mode, best_ms, team_size, revives_count, relays_count, medal, updated_at
             FROM koinonia_builders_scores WHERE guest_id = ?`,
            [guestId]
        ).catch(() => []);

    return rows.map((r) => ({
        missionSlug: r.mission_slug,
        mode: r.mode,
        bestMs: Number(r.best_ms) || 0,
        teamSize: Number(r.team_size) || 2,
        revivesCount: Number(r.revives_count) || 0,
        relaysCount: Number(r.relays_count) || 0,
        medal: String(r.medal || 'bronze'),
        updatedAt: r.updated_at || null
    }));
}

async function recordBuildersCompletion(db, {
    actor,
    actorKey,
    missionSlug,
    mode = 'coop',
    elapsedMs,
    teamSize = 2,
    revivesCount = 0,
    relaysCount = 0
} = {}) {
    const cleanSlug = String(missionSlug || '').trim();
    const mission = BUILDERS_BAY_MISSION_BY_SLUG[cleanSlug];
    if (!mission) {
        return { ok: false, status: 400, code: 'INVALID_MISSION', error: 'Unknown Builders Bay mission.' };
    }
    const cleanMode = String(mode || 'coop').trim().toLowerCase();
    if (!BUILDERS_ALLOWED_MODES.has(cleanMode)) {
        return { ok: false, status: 400, code: 'INVALID_MODE', error: 'Mode must be coop or solo_bot.' };
    }
    const parsedMs = Math.round(Number(elapsedMs));
    if (!Number.isFinite(parsedMs) || parsedMs < BUILDERS_MIN_PLAUSIBLE_MS) {
        return {
            ok: false,
            status: 400,
            code: 'INVALID_TIME_TOO_FAST',
            error: `Completion time must be at least ${BUILDERS_MIN_PLAUSIBLE_MS}ms.`
        };
    }
    if (parsedMs > BUILDERS_MAX_PLAUSIBLE_MS) {
        return {
            ok: false,
            status: 400,
            code: 'INVALID_TIME_TOO_SLOW',
            error: 'Completion time exceeded maximum allowed duration.'
        };
    }

    const safeTeamSize = Math.max(1, Math.min(4, Math.floor(Number(teamSize) || (cleanMode === 'solo_bot' ? 1 : 2))));
    const safeRevives = Math.max(0, Math.min(99, Math.floor(Number(revivesCount) || 0)));
    const safeRelays = Math.max(0, Math.min(99, Math.floor(Number(relaysCount) || 0)));
    const medal = evaluateBuildersMedal(mission, parsedMs);
    const nowTs = getManilaTimestamp();

    const isMember = actor && actor.mode === 'member' && actor.auth && actor.auth.youthId;
    const youthId = isMember ? Number(actor.auth.youthId) : null;
    const guestId = (!isMember && actor && actor.mode === 'guest' && actor.guest) ? String(actor.guest.id) : null;

    if (!youthId && !guestId) {
        return { ok: false, status: 401, code: 'ACTOR_REQUIRED', error: 'Active guest or member session required.' };
    }

    const existing = youthId
        ? await dbGet(
            db,
            `SELECT id, best_ms, team_size, revives_count, relays_count, medal
             FROM koinonia_builders_scores
             WHERE mission_slug = ? AND youth_id = ? LIMIT 1`,
            [mission.slug, youthId]
        )
        : await dbGet(
            db,
            `SELECT id, best_ms, team_size, revives_count, relays_count, medal
             FROM koinonia_builders_scores
             WHERE mission_slug = ? AND guest_id = ? LIMIT 1`,
            [mission.slug, guestId]
        );

    let isPersonalBest = false;
    let storedBestMs = parsedMs;
    let storedMedal = medal;
    let storedRevives = safeRevives;
    let storedRelays = safeRelays;

    if (!existing) {
        isPersonalBest = true;
        await dbRun(
            db,
            `INSERT INTO koinonia_builders_scores (
                mission_slug, mode, actor_type, youth_id, guest_id,
                best_ms, team_size, revives_count, relays_count, medal, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                mission.slug,
                cleanMode,
                youthId ? 'member' : 'guest',
                youthId,
                guestId,
                parsedMs,
                safeTeamSize,
                safeRevives,
                safeRelays,
                medal,
                nowTs
            ]
        );
    } else {
        const prevMs = Number(existing.best_ms) || parsedMs;
        isPersonalBest = parsedMs < prevMs;
        storedBestMs = Math.min(prevMs, parsedMs);
        storedMedal = pickHigherMedal(String(existing.medal || 'bronze'), medal);
        storedRevives = Math.max(Number(existing.revives_count) || 0, safeRevives);
        storedRelays = Math.max(Number(existing.relays_count) || 0, safeRelays);
        const storedTeamSize = Math.max(Number(existing.team_size) || 1, safeTeamSize);
        await dbRun(
            db,
            `UPDATE koinonia_builders_scores
             SET mode = ?, best_ms = ?, team_size = ?, revives_count = ?, relays_count = ?, medal = ?, updated_at = ?
             WHERE id = ?`,
            [cleanMode, storedBestMs, storedTeamSize, storedRevives, storedRelays, storedMedal, nowTs, existing.id]
        );
    }

    if (guestId) {
        const gRow = await dbGet(db, `SELECT progress_json FROM koinonia_guests WHERE id = ?`, [guestId]);
        let prog = {};
        try {
            prog = JSON.parse((gRow && gRow.progress_json) || '{}') || {};
        } catch (_err) {
            prog = {};
        }
        prog.gamesCompleted = Math.min(5000, (Number(prog.gamesCompleted) || 0) + 1);
        prog.buildersCompletions = Math.min(5000, (Number(prog.buildersCompletions) || 0) + 1);
        await dbRun(
            db,
            `UPDATE koinonia_guests SET progress_json = ?, last_seen_at = ? WHERE id = ?`,
            [JSON.stringify(prog), new Date().toISOString(), guestId]
        );
    }

    await grantMasteryBadge(db, actor, 'harbor-builder').catch(() => {});
    const lanternsAdded = Number(mission.lanternReward) || 15;
    const communityGoal = await contributeToCommunityGoal(db, {
        points: lanternsAdded,
        actorKey
    });

    return {
        ok: true,
        missionSlug: mission.slug,
        missionTitle: mission.title,
        mode: cleanMode,
        elapsedMs: parsedMs,
        teamSize: safeTeamSize,
        revivesCount: safeRevives,
        relaysCount: safeRelays,
        medal,
        isPersonalBest,
        bestMs: storedBestMs,
        bestMedal: storedMedal,
        lanternsAdded,
        badgeUnlocked: 'harbor-builder',
        communityGoal,
        pastoralNote: 'Builders Bay medals celebrate teamwork, encouragement, and shared effort — never a holiness score.'
    };
}

async function getBuildersLeaderboard(db, { missionSlug = 'bridge-crossing', limit = 15 } = {}) {
    const cleanSlug = String(missionSlug || 'bridge-crossing').trim();
    const mission = BUILDERS_BAY_MISSION_BY_SLUG[cleanSlug];
    if (!mission) {
        return { ok: false, status: 400, code: 'INVALID_MISSION', error: 'Unknown Builders Bay mission.' };
    }
    const safeLimit = Math.max(1, Math.min(25, Math.floor(Number(limit) || 15)));

    const rows = await dbAll(
        db,
        `SELECT s.actor_type, s.youth_id, s.guest_id, s.mode, s.best_ms,
                s.team_size, s.revives_count, s.relays_count, s.medal, s.updated_at,
                COALESCE(NULLIF(TRIM(p.koinonia_alias), ''), y.name) AS member_name,
                g.display_name AS guest_name,
                g.avatar_json AS guest_avatar_json,
                COALESCE(p.incognito_mode, 0) AS incognito_mode
         FROM koinonia_builders_scores s
         LEFT JOIN youth y ON y.id = s.youth_id
         LEFT JOIN koinonia_guests g ON g.id = s.guest_id
         LEFT JOIN koinonia_preferences p ON p.youth_id = s.youth_id
         WHERE s.mission_slug = ?
           AND (s.actor_type = 'guest' OR COALESCE(p.incognito_mode, 0) = 0)
         ORDER BY s.best_ms ASC, s.id ASC
         LIMIT ?`,
        [mission.slug, safeLimit]
    );

    const memberAvatarMap = await batchHydrateLeaderboardAvatars(
        db,
        rows.filter((r) => r.actor_type === 'member' && r.youth_id != null).map((r) => r.youth_id)
    ).catch(() => new Map());

    const entries = rows.map((r, idx) => {
        const isMember = r.actor_type === 'member' && r.youth_id != null;
        const rawId = isMember ? r.youth_id : r.guest_id;
        const actorKey = deriveOpaqueActorKey(isMember ? 'member' : 'guest', rawId || idx);
        const displayName = formatShortSafeName(isMember ? r.member_name : r.guest_name, isMember ? 'Friend' : 'Guest');
        return {
            rank: idx + 1,
            actorKey,
            actorType: isMember ? 'member' : 'guest',
            displayName,
            mode: r.mode || 'coop',
            bestMs: Number(r.best_ms) || 0,
            teamSize: Number(r.team_size) || 2,
            revivesCount: Number(r.revives_count) || 0,
            relaysCount: Number(r.relays_count) || 0,
            medal: String(r.medal || 'bronze'),
            avatar: isMember
                ? (memberAvatarMap.get(Number(r.youth_id)) || null)
                : parseGuestMinimalAvatar(r.guest_avatar_json)
        };
    });

    return {
        ok: true,
        missionSlug: mission.slug,
        missionTitle: mission.title,
        entries,
        pastoralNote: 'Standings celebrate teamwork and mastery — never a holiness score.'
    };
}

// =======================================================================
// v191 — Phase 4A Sports Fest Stadium Expansion (4 Playable 3D Sports)
// =======================================================================
const SPORTS_FEST_GAMES = Object.freeze([
    Object.freeze({
        slug: 'hoops',
        title: 'Free-Throw Hoops',
        shortTitle: 'Hoops',
        icon: '🏀',
        description: '10 sunset free-throw shots with swish bonuses & streak multipliers.',
        maxScore: 200,
        silverScore: 80,
        goldScore: 120,
        timed: false,
        accentHex: '#EA580C'
    }),
    Object.freeze({
        slug: 'penalty-kick',
        title: 'Futsal Penalty Kick',
        shortTitle: 'Penalty Kick',
        icon: '⚽',
        description: '10 floodlit coastal futsal penalties against a diving goalkeeper — aim for the top bins!',
        maxScore: 200,
        silverScore: 80,
        goldScore: 130,
        timed: false,
        accentHex: '#16A34A'
    }),
    Object.freeze({
        slug: 'volley-rally',
        title: 'Beach Volley Rally',
        shortTitle: 'Volley Rally',
        icon: '🏐',
        description: 'Keep the beach rally alive over the seaside net as ball speed ramps up with golden timing rings!',
        maxScore: 300,
        silverScore: 90,
        goldScore: 160,
        timed: false,
        accentHex: '#0284C7'
    }),
    Object.freeze({
        slug: 'sprint-relay',
        title: 'Sprint Relay Dash',
        shortTitle: 'Sprint Relay',
        icon: '🏃',
        description: '3-lane waterfront track dash with hurdles, golden turbo boost pads & 2 baton handoff zones!',
        maxScore: 300,
        silverScore: 110,
        goldScore: 170,
        timed: true,
        minMs: 10000,
        maxMs: 300000,
        goldMs: 26000,
        silverMs: 34000,
        accentHex: '#D97706'
    }),
    Object.freeze({
        slug: 'pickleball',
        title: 'Coastal Pickleball',
        shortTitle: 'Pickleball',
        icon: '🏓',
        description: 'Sunlit seaside pickleball court with Kitchen rules — rally solo vs. bot or live 1v1 & 2v2 doubles!',
        maxScore: 250,
        silverScore: 70,
        goldScore: 120,
        timed: false,
        accentHex: '#0D9488'
    }),
    Object.freeze({
        slug: 'beach-tennis',
        title: 'Beach Tennis',
        shortTitle: 'Beach Tennis',
        icon: '🎾',
        description: 'Sunlit coastal sand court with coral-and-cyan lines — smash zero-bounce sand volleys solo or live 1v1 & 2v2 doubles!',
        maxScore: 250,
        silverScore: 70,
        goldScore: 120,
        timed: false,
        accentHex: '#F97316'
    }),
    Object.freeze({
        slug: 'basketball-3v3',
        title: 'Coastal 3v3 Basketball',
        shortTitle: '3v3 Basketball',
        icon: '🏀',
        description: 'Sunlit half-court FIBA 3x3 basketball — 1pt inside / 2pt arc, 14s shot clock, first to 11, solo or live 3v3!',
        maxScore: 300,
        silverScore: 80,
        goldScore: 140,
        timed: false,
        accentHex: '#F59E0B'
    })
]);

const SPORTS_FEST_GAME_BY_SLUG = Object.freeze(
    SPORTS_FEST_GAMES.reduce((acc, g) => {
        acc[g.slug] = g;
        return acc;
    }, Object.create(null))
);

function normalizeSportsFestSlug(raw) {
    const clean = String(raw || '').trim().toLowerCase();
    if (!clean || clean === 'free-throw-hoops' || clean === 'hoops') return 'hoops';
    if (clean === 'coastal-pickleball') return 'pickleball';
    if (clean === 'coastal-beach-tennis') return 'beach-tennis';
    if (clean === 'basketball_3v3' || clean === 'coastal-3v3-basketball' || clean === '3v3-basketball') return 'basketball-3v3';
    if (Object.prototype.hasOwnProperty.call(SPORTS_FEST_GAME_BY_SLUG, clean)) return clean;
    return null;
}

function evaluateSportsFestMedal(game, score, elapsedMs = null) {
    if (game.timed && Number.isFinite(elapsedMs)) {
        if (elapsedMs <= game.goldMs || score >= game.goldScore) return 'gold';
        if (elapsedMs <= game.silverMs || score >= game.silverScore) return 'silver';
        return 'bronze';
    }
    if (score >= game.goldScore) return 'gold';
    if (score >= game.silverScore) return 'silver';
    return 'bronze';
}

async function upsertSportsFestBest(db, { actor, sportSlug, score, elapsedMs = null, medal }) {
    const youthId = actor && actor.mode === 'member' && actor.auth && actor.auth.youthId
        ? Number(actor.auth.youthId)
        : null;
    const guestId = actor && actor.mode === 'guest' && actor.guest && actor.guest.id
        ? String(actor.guest.id)
        : null;
    if (!youthId && !guestId) return { bestScore: score, bestMs: elapsedMs, bestMedal: medal, isPersonalBest: false };

    const nowTs = getManilaTimestamp();
    const existing = youthId
        ? await dbGet(db, `SELECT id, best_score, best_ms, medal FROM koinonia_sports_fest_scores WHERE sport_slug = ? AND youth_id = ? LIMIT 1`, [sportSlug, youthId])
        : await dbGet(db, `SELECT id, best_score, best_ms, medal FROM koinonia_sports_fest_scores WHERE sport_slug = ? AND guest_id = ? LIMIT 1`, [sportSlug, guestId]);

    if (!existing) {
        await dbRun(
            db,
            `INSERT INTO koinonia_sports_fest_scores (
                sport_slug, actor_type, youth_id, guest_id, best_score, best_ms, medal, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [sportSlug, youthId ? 'member' : 'guest', youthId, guestId, score, elapsedMs, medal, nowTs]
        );
        return { bestScore: score, bestMs: elapsedMs, bestMedal: medal, isPersonalBest: true };
    }

    const prevScore = Number(existing.best_score) || 0;
    const prevMs = existing.best_ms != null ? Number(existing.best_ms) : null;
    const bestScore = Math.max(prevScore, score);
    const bestMs = (elapsedMs != null && prevMs != null)
        ? Math.min(prevMs, elapsedMs)
        : (elapsedMs != null ? elapsedMs : prevMs);
    const bestMedal = pickHigherMedal(existing.medal, medal);
    const isPersonalBest = score > prevScore || (elapsedMs != null && (prevMs == null || elapsedMs < prevMs));

    await dbRun(
        db,
        `UPDATE koinonia_sports_fest_scores
         SET best_score = ?, best_ms = ?, medal = ?, updated_at = ?
         WHERE id = ?`,
        [bestScore, bestMs, bestMedal, nowTs, existing.id]
    );
    return { bestScore, bestMs, bestMedal, isPersonalBest };
}

async function recordSportsFestScore(db, { actor, actorKey, sportSlug, score, elapsedMs = null }) {
    const slug = normalizeSportsFestSlug(sportSlug);
    if (!slug || !SPORTS_FEST_GAME_BY_SLUG[slug]) {
        return { ok: false, status: 400, code: 'INVALID_SPORT', error: 'Unknown Sports Fest game.' };
    }
    const game = SPORTS_FEST_GAME_BY_SLUG[slug];
    const parsedScore = Math.floor(Number(score));
    if (!Number.isInteger(parsedScore) || parsedScore < 0 || parsedScore > game.maxScore) {
        return {
            ok: false,
            status: 400,
            code: 'IMPLAUSIBLE_SCORE',
            error: `${game.title} score must be an integer between 0 and ${game.maxScore}.`
        };
    }

    let parsedMs = null;
    if (game.timed) {
        parsedMs = Math.floor(Number(elapsedMs));
        if (!Number.isInteger(parsedMs) || parsedMs < game.minMs || parsedMs > game.maxMs) {
            return {
                ok: false,
                status: 400,
                code: 'IMPLAUSIBLE_TIME',
                error: `${game.title} elapsedMs must be between ${game.minMs} and ${game.maxMs} ms.`
            };
        }
    } else if (elapsedMs !== undefined && elapsedMs !== null && elapsedMs !== '') {
        const candidateMs = Math.floor(Number(elapsedMs));
        if (Number.isInteger(candidateMs) && candidateMs >= 0 && candidateMs <= 3600000) {
            parsedMs = candidateMs;
        }
    }

    const medal = evaluateSportsFestMedal(game, parsedScore, parsedMs);
    const saved = await upsertSportsFestBest(db, {
        actor,
        sportSlug: slug,
        score: parsedScore,
        elapsedMs: parsedMs,
        medal
    });

    if (actor && actor.mode === 'guest' && actor.guest && actor.guest.id) {
        const gRow = await dbGet(db, `SELECT progress_json FROM koinonia_guests WHERE id = ?`, [actor.guest.id]);
        let prog = {};
        try {
            prog = JSON.parse((gRow && gRow.progress_json) || '{}') || {};
        } catch (_err) {
            prog = {};
        }
        prog.gamesCompleted = Math.min(5000, (Number(prog.gamesCompleted) || 0) + 1);
        await dbRun(
            db,
            `UPDATE koinonia_guests SET progress_json = ?, last_seen_at = ? WHERE id = ?`,
            [JSON.stringify(prog), new Date().toISOString(), actor.guest.id]
        );
    }

    await grantMasteryBadge(db, actor, 'hoops-sharp').catch(() => {});
    const communityGoal = await contributeToCommunityGoal(db, {
        points: 10,
        actorKey
    });

    return {
        ok: true,
        sportSlug: slug,
        sportTitle: game.title,
        score: parsedScore,
        elapsedMs: parsedMs,
        medal,
        personalBest: saved.bestScore,
        bestMs: saved.bestMs,
        bestMedal: saved.bestMedal,
        isPersonalBest: saved.isPersonalBest,
        lanternsAdded: 10,
        communityGoal,
        pastoralNote: 'Sports Fest medals celebrate fun, sportsmanship, and community — never a holiness score.'
    };
}

async function getSportsFestLeaderboard(db, { sportSlug = 'penalty-kick', limit = 15 } = {}) {
    const slug = normalizeSportsFestSlug(sportSlug);
    if (!slug || !SPORTS_FEST_GAME_BY_SLUG[slug]) {
        return { ok: false, status: 400, code: 'INVALID_SPORT', error: 'Unknown Sports Fest game.' };
    }
    const game = SPORTS_FEST_GAME_BY_SLUG[slug];
    const safeLimit = Math.max(1, Math.min(25, Math.floor(Number(limit) || 15)));
    const orderSql = game.timed
        ? `ORDER BY s.best_score DESC, COALESCE(s.best_ms, 9999999) ASC, s.id ASC`
        : `ORDER BY s.best_score DESC, s.id ASC`;

    const rows = await dbAll(
        db,
        `SELECT s.actor_type, s.youth_id, s.guest_id, s.best_score, s.best_ms, s.medal, s.updated_at,
                COALESCE(NULLIF(TRIM(p.koinonia_alias), ''), y.name) AS member_name,
                g.display_name AS guest_name,
                g.avatar_json AS guest_avatar_json,
                COALESCE(p.incognito_mode, 0) AS incognito_mode
         FROM koinonia_sports_fest_scores s
         LEFT JOIN youth y ON y.id = s.youth_id
         LEFT JOIN koinonia_guests g ON g.id = s.guest_id
         LEFT JOIN koinonia_preferences p ON p.youth_id = s.youth_id
         WHERE s.sport_slug = ?
           AND (s.actor_type = 'guest' OR COALESCE(p.incognito_mode, 0) = 0)
         ${orderSql}
         LIMIT ?`,
        [slug, safeLimit]
    );

    const memberAvatarMap = await batchHydrateLeaderboardAvatars(
        db,
        rows.filter((r) => r.actor_type === 'member' && r.youth_id != null).map((r) => r.youth_id)
    ).catch(() => new Map());

    const entries = rows.map((r, idx) => {
        const isMember = r.actor_type === 'member' && r.youth_id != null;
        const rawId = isMember ? r.youth_id : r.guest_id;
        return {
            rank: idx + 1,
            actorKey: deriveOpaqueActorKey(isMember ? 'member' : 'guest', rawId || idx),
            actorType: isMember ? 'member' : 'guest',
            displayName: formatShortSafeName(isMember ? r.member_name : r.guest_name, isMember ? 'Friend' : 'Guest'),
            bestScore: Number(r.best_score) || 0,
            bestMs: r.best_ms != null ? Number(r.best_ms) : null,
            medal: String(r.medal || 'bronze'),
            avatar: isMember
                ? (memberAvatarMap.get(Number(r.youth_id)) || null)
                : parseGuestMinimalAvatar(r.guest_avatar_json)
        };
    });

    return {
        ok: true,
        sportSlug: slug,
        gameSlug: slug === 'hoops' ? 'free-throw-hoops' : slug,
        sportTitle: game.title,
        entries,
        pastoralNote: 'Sports Fest standings celebrate fun and sportsmanship — never a holiness score.'
    };
}

async function getActorSportsFestBests(db, actor) {
    const youthId = actor && actor.mode === 'member' && actor.auth && actor.auth.youthId
        ? Number(actor.auth.youthId)
        : null;
    const guestId = actor && actor.mode === 'guest' && actor.guest && actor.guest.id
        ? String(actor.guest.id)
        : null;
    if (!youthId && !guestId) return [];
    const rows = youthId
        ? await dbAll(db, `SELECT sport_slug, best_score, best_ms, medal FROM koinonia_sports_fest_scores WHERE youth_id = ?`, [youthId]).catch(() => [])
        : await dbAll(db, `SELECT sport_slug, best_score, best_ms, medal FROM koinonia_sports_fest_scores WHERE guest_id = ?`, [guestId]).catch(() => []);
    return (rows || []).map((r) => ({
        sportSlug: String(r.sport_slug || ''),
        bestScore: Number(r.best_score) || 0,
        bestMs: r.best_ms != null ? Number(r.best_ms) : null,
        medal: String(r.medal || 'bronze')
    }));
}

// ===========================================================================
// v193 — Multi-Chapter Koinonia Campaigns ("The Harbor Crew Chronicles")
// ===========================================================================
const CAMPAIGN_SLUG = 'harbor-crew';
const CAMPAIGN_MIN_PLAUSIBLE_MS = 8000;
const CAMPAIGN_MAX_PLAUSIBLE_MS = 3600000;
const CAMPAIGN_LANTERN_REWARD = 15;

const CAMPAIGN_CHAPTERS = Object.freeze([
    Object.freeze({
        chapterNum: 1,
        slug: 'newcomers-pier',
        title: "The Newcomer's Pier",
        subtitle: 'Open-Plaza Exploration · Friendship & Hospitality',
        theme: 'Friendship & Hospitality',
        mode: 'plaza',
        icon: '🏮',
        accentHex: '#EA580C',
        goalLabel: 'Light 3 Welcome Braziers & Signal the Bonfire Table',
        goldTargetMs: 42000,
        silverTargetMs: 70000,
        storyIntro: 'A shy first-time visitor just stepped off the ferry at Harbor Pier. Walk the sunlit coastal plaza, light all 3 Welcome Braziers, and bring the warm lantern signal to the central Bonfire Table so nobody stands alone.',
        storyChoices: Object.freeze([
            { key: 'greet_first', label: 'Walk over and introduce yourself first' },
            { key: 'save_seat', label: 'Save a spot at the Bonfire Table' },
            { key: 'team_tour', label: 'Offer a quick harbor tour together' }
        ]),
        universalTakeaway: 'One small welcome can turn a nervous first step into a lasting friendship. Showing hospitality makes every community warmer.',
        memberFaithNote: '“Welcome one another, therefore, just as Christ has welcomed you, for the glory of God.” (Romans 15:7) — In Torchbearers, every warm greeting reflects God’s generous love.'
    }),
    Object.freeze({
        chapterNum: 2,
        slug: 'choppy-strait',
        title: 'Across the Choppy Strait',
        subtitle: 'Playable Sailboat Supply Run · Family & Showing Up',
        theme: 'Family & Showing Up',
        mode: 'sailboat',
        icon: '⛵',
        accentHex: '#0284C7',
        goalLabel: 'Steer Through 6 Coastal Supply Buoys to the Harbor Arch',
        goldTargetMs: 45000,
        silverTargetMs: 75000,
        storyIntro: 'Evening winds are picking up across the cove, and families on the far dock need their harbor parcels before sunset. Board the wooden sailboat, ride the waves cleanly through 6 Coastal Supply Buoys, and glide under the Village Harbor Arch!',
        storyChoices: Object.freeze([
            { key: 'help_home', label: 'Help out at home without being asked' },
            { key: 'check_in', label: 'Check in on a sibling or parent today' },
            { key: 'steady_helm', label: 'Stay patient and steady when plans shift' }
        ]),
        universalTakeaway: 'Showing up faithfully for the people who count on us — even when the water gets choppy — builds trust that anchors the whole family.',
        memberFaithNote: '“Honor your father and your mother” (Exodus 20:12) & “Bear one another’s burdens” (Galatians 6:2) — Faithfulness at home is one of our quietest and strongest witnesses.'
    }),
    Object.freeze({
        chapterNum: 3,
        slug: 'lantern-library',
        title: 'The Lantern Library',
        subtitle: 'Elevated Rooftop Courtyard · Studies, Balance & Perseverance',
        theme: 'Studies, Balance & Perseverance',
        mode: 'courtyard',
        icon: '📚',
        accentHex: '#7C3AED',
        goalLabel: 'Light 3 Study Lantern Terraces & Reach the Scholar Beacon',
        goldTargetMs: 52000,
        silverTargetMs: 85000,
        storyIntro: 'Exams and projects are piling up across the Harbor Crew. Climb the sunlit courtyard awnings and sky-bridges, weave past swirling distraction sweepers, and activate all 3 Study Lantern Terraces to raise the bridge to the Scholar’s Beacon!',
        storyChoices: Object.freeze([
            { key: 'focus_block', label: 'Set one focused study block before gaming' },
            { key: 'study_buddy', label: 'Encourage a friend who feels overwhelmed' },
            { key: 'rest_rhythm', label: 'Keep a healthy balance of study and rest' }
        ]),
        universalTakeaway: 'Steady, balanced habits beat last-minute panic. When you keep your focus and cheer your friends on, big goals become climbable one terrace at a time.',
        memberFaithNote: '“Whatever your task, put yourselves into it, as done for the Lord” (Colossians 3:23) — Good stewardship of our studies and rest honors the gifts God has entrusted to us.'
    }),
    Object.freeze({
        chapterNum: 4,
        slug: 'one-harbor-one-light',
        title: 'One Harbor, One Light',
        subtitle: 'Grand Ascending Switchback Finale · Teamwork & Fellowship',
        theme: 'Teamwork & Fellowship',
        mode: 'alpine',
        icon: '🗼',
        accentHex: '#D97706',
        goalLabel: 'Switch Twin Harbor Beacons & Reach the Grand Lighthouse',
        goldTargetMs: 60000,
        silverTargetMs: 95000,
        storyIntro: 'Every pier, strait, and rooftop leads here! Ride geyser bounce pads and brave brisk coastal gusts up the multi-tier switchback cliffs, flip the Twin Harbor Beacon switches, and ignite the Grand Island Lighthouse together!',
        storyChoices: Object.freeze([
            { key: 'invite_crew', label: 'Invite a friend to play or visit in person' },
            { key: 'serve_joyfully', label: 'Pitch in joyfully with the team' },
            { key: 'shine_steady', label: 'Keep lifting others up all week long' }
        ]),
        universalTakeaway: 'No single spark lights the whole harbor alone — when friends bring their different strengths together, the entire coast glows bright.',
        memberFaithNote: '“You are the light of the world. A city built on a hill cannot be hid.” (Matthew 5:14) — Together in Catholic Charismatic fellowship, we shine brighter as one Torchbearers family.'
    })
]);

const CAMPAIGN_CHAPTER_BY_NUM = Object.freeze(
    CAMPAIGN_CHAPTERS.reduce((acc, ch) => {
        acc[ch.chapterNum] = ch;
        return acc;
    }, Object.create(null))
);

const CAMPAIGN_ALLOWED_STORY_CHOICES = Object.freeze(
    new Set(CAMPAIGN_CHAPTERS.flatMap((ch) => ch.storyChoices.map((c) => c.key)))
);

function evaluateCampaignMedal(chapter, elapsedMs) {
    if (elapsedMs <= chapter.goldTargetMs) return 'gold';
    if (elapsedMs <= chapter.silverTargetMs) return 'silver';
    return 'bronze';
}

function isVerifiedFogMember(actor) {
    if (!actor || actor.mode !== 'member' || !actor.auth || !actor.auth.youthId) return false;
    const aff = actor.auth.member && actor.auth.member.affiliation_type
        ? String(actor.auth.member.affiliation_type).trim().toLowerCase()
        : '';
    return aff !== 'exploring';
}

async function getCampaignOverview(db, actor) {
    const youthId = actor && actor.mode === 'member' && actor.auth && actor.auth.youthId
        ? Number(actor.auth.youthId)
        : null;
    const guestId = actor && actor.mode === 'guest' && actor.guest && actor.guest.id
        ? String(actor.guest.id)
        : null;
    const includeMemberFaithNote = isVerifiedFogMember(actor);

    let rows = [];
    if (youthId) {
        rows = await dbAll(
            db,
            `SELECT chapter_num, best_ms, medal, story_choice, completed_at
             FROM koinonia_campaign_progress
             WHERE campaign_slug = ? AND youth_id = ?`,
            [CAMPAIGN_SLUG, youthId]
        ).catch(() => []);
    } else if (guestId) {
        rows = await dbAll(
            db,
            `SELECT chapter_num, best_ms, medal, story_choice, completed_at
             FROM koinonia_campaign_progress
             WHERE campaign_slug = ? AND guest_id = ?`,
            [CAMPAIGN_SLUG, guestId]
        ).catch(() => []);
    }

    const byChapter = new Map();
    for (let i = 0; i < rows.length; i += 1) {
        byChapter.set(Number(rows[i].chapter_num), rows[i]);
    }

    let completedCount = 0;
    const chapters = CAMPAIGN_CHAPTERS.map((ch) => {
        const rec = byChapter.get(ch.chapterNum) || null;
        const completed = Boolean(rec);
        if (completed) completedCount += 1;
        const unlocked = ch.chapterNum === 1 || byChapter.has(ch.chapterNum - 1);
        const item = {
            chapterNum: ch.chapterNum,
            slug: ch.slug,
            title: ch.title,
            subtitle: ch.subtitle,
            theme: ch.theme,
            mode: ch.mode,
            icon: ch.icon,
            accentHex: ch.accentHex,
            goalLabel: ch.goalLabel,
            goldTargetMs: ch.goldTargetMs,
            silverTargetMs: ch.silverTargetMs,
            storyIntro: ch.storyIntro,
            storyChoices: ch.storyChoices,
            universalTakeaway: ch.universalTakeaway,
            unlocked,
            completed,
            bestMs: rec ? Number(rec.best_ms) : null,
            medal: rec ? String(rec.medal || 'bronze') : null,
            storyChoice: rec && rec.story_choice ? String(rec.story_choice) : null,
            completedAt: rec ? String(rec.completed_at || '') : null
        };
        if (includeMemberFaithNote) {
            item.memberFaithNote = ch.memberFaithNote;
        }
        return item;
    });

    return {
        ok: true,
        campaignSlug: CAMPAIGN_SLUG,
        title: 'The Harbor Crew Chronicles',
        tagline: 'Four sunlit island chapters celebrating friendship, family, balanced focus, and teamwork.',
        totalChapters: CAMPAIGN_CHAPTERS.length,
        completedCount,
        allCompleted: completedCount >= CAMPAIGN_CHAPTERS.length,
        viewerMode: actor ? actor.mode : 'none',
        includeMemberFaithNote,
        chapters,
        pastoralNote: 'Campaign medals celebrate story milestones, teamwork, and personal growth — never a holiness score.'
    };
}

async function recordCampaignCompletion(db, { actor, actorKey, chapterNum, elapsedMs, storyChoice = null } = {}) {
    const chNum = Math.floor(Number(chapterNum));
    const chapter = CAMPAIGN_CHAPTER_BY_NUM[chNum];
    if (!chapter) {
        return { ok: false, status: 400, code: 'INVALID_CHAPTER', error: 'chapterNum must be an integer between 1 and 4.' };
    }

    const parsedMs = Math.floor(Number(elapsedMs));
    if (!Number.isInteger(parsedMs) || parsedMs < CAMPAIGN_MIN_PLAUSIBLE_MS || parsedMs > CAMPAIGN_MAX_PLAUSIBLE_MS) {
        return {
            ok: false,
            status: 400,
            code: 'IMPLAUSIBLE_TIME',
            error: `Campaign completion time must be between ${CAMPAIGN_MIN_PLAUSIBLE_MS} and ${CAMPAIGN_MAX_PLAUSIBLE_MS} ms.`
        };
    }

    let cleanChoice = null;
    if (storyChoice !== undefined && storyChoice !== null && String(storyChoice).trim() !== '') {
        const candidate = String(storyChoice).trim();
        const chapterChoices = new Set(chapter.storyChoices.map((c) => c.key));
        if (!chapterChoices.has(candidate) && !CAMPAIGN_ALLOWED_STORY_CHOICES.has(candidate)) {
            return {
                ok: false,
                status: 400,
                code: 'INVALID_STORY_CHOICE',
                error: 'Please select one of the preset story choices.'
            };
        }
        cleanChoice = candidate;
    }

    const youthId = actor && actor.mode === 'member' && actor.auth && actor.auth.youthId
        ? Number(actor.auth.youthId)
        : null;
    const guestId = actor && actor.mode === 'guest' && actor.guest && actor.guest.id
        ? String(actor.guest.id)
        : null;
    if (!youthId && !guestId) {
        return { ok: false, status: 401, code: 'AUTH_REQUIRED', error: 'Active guest or member session required.' };
    }

    // Sequential unlock enforcement: Ch. N requires Ch. N-1 completed
    if (chNum > 1) {
        const prevRow = youthId
            ? await dbGet(
                db,
                `SELECT id FROM koinonia_campaign_progress WHERE campaign_slug = ? AND chapter_num = ? AND youth_id = ? LIMIT 1`,
                [CAMPAIGN_SLUG, chNum - 1, youthId]
            )
            : await dbGet(
                db,
                `SELECT id FROM koinonia_campaign_progress WHERE campaign_slug = ? AND chapter_num = ? AND guest_id = ? LIMIT 1`,
                [CAMPAIGN_SLUG, chNum - 1, guestId]
            );
        if (!prevRow) {
            return {
                ok: false,
                status: 400,
                code: 'CHAPTER_LOCKED',
                error: `Complete Chapter ${chNum - 1} first to unlock Chapter ${chNum}.`
            };
        }
    }

    const medal = evaluateCampaignMedal(chapter, parsedMs);
    const nowTs = getManilaTimestamp();

    const existing = youthId
        ? await dbGet(
            db,
            `SELECT id, best_ms, medal, story_choice FROM koinonia_campaign_progress
             WHERE campaign_slug = ? AND chapter_num = ? AND youth_id = ? LIMIT 1`,
            [CAMPAIGN_SLUG, chNum, youthId]
        )
        : await dbGet(
            db,
            `SELECT id, best_ms, medal, story_choice FROM koinonia_campaign_progress
             WHERE campaign_slug = ? AND chapter_num = ? AND guest_id = ? LIMIT 1`,
            [CAMPAIGN_SLUG, chNum, guestId]
        );

    let bestMs = parsedMs;
    let bestMedal = medal;
    let isPersonalBest = true;

    if (existing) {
        const prevMs = Number(existing.best_ms) || parsedMs;
        isPersonalBest = parsedMs < prevMs;
        bestMs = Math.min(prevMs, parsedMs);
        bestMedal = pickHigherMedal(existing.medal, medal);
        const finalChoice = cleanChoice || existing.story_choice || null;
        await dbRun(
            db,
            `UPDATE koinonia_campaign_progress
             SET best_ms = ?, medal = ?, story_choice = ?, updated_at = ?
             WHERE id = ?`,
            [bestMs, bestMedal, finalChoice, nowTs, existing.id]
        );
    } else {
        await dbRun(
            db,
            `INSERT INTO koinonia_campaign_progress (
                campaign_slug, chapter_num, actor_type, youth_id, guest_id,
                best_ms, medal, story_choice, completed_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                CAMPAIGN_SLUG,
                chNum,
                youthId ? 'member' : 'guest',
                youthId,
                guestId,
                bestMs,
                bestMedal,
                cleanChoice,
                nowTs,
                nowTs
            ]
        );
    }

    // Update guest progress_json safely
    if (guestId) {
        const gRow = await dbGet(db, `SELECT progress_json FROM koinonia_guests WHERE id = ?`, [guestId]);
        let prog = {};
        try {
            prog = JSON.parse((gRow && gRow.progress_json) || '{}') || {};
        } catch (_err) {
            prog = {};
        }
        const doneChapters = new Set(Array.isArray(prog.campaignChapters) ? prog.campaignChapters.map(Number) : []);
        doneChapters.add(chNum);
        prog.campaignChapters = Array.from(doneChapters).sort((a, b) => a - b);
        prog.gamesCompleted = Math.min(5000, (Number(prog.gamesCompleted) || 0) + 1);
        await dbRun(
            db,
            `UPDATE koinonia_guests SET progress_json = ?, last_seen_at = ? WHERE id = ?`,
            [JSON.stringify(prog), new Date().toISOString(), guestId]
        );
    }

    const communityGoal = await contributeToCommunityGoal(db, {
        points: CAMPAIGN_LANTERN_REWARD,
        actorKey
    });

    const overview = await getCampaignOverview(db, actor);
    const includeMemberFaithNote = isVerifiedFogMember(actor);
    const result = {
        ok: true,
        campaignSlug: CAMPAIGN_SLUG,
        chapterNum: chNum,
        chapterTitle: chapter.title,
        elapsedMs: parsedMs,
        medal,
        bestMs,
        bestMedal,
        isPersonalBest,
        storyChoice: cleanChoice,
        unlockedNextChapter: chNum < 4 ? chNum + 1 : null,
        lanternsAdded: CAMPAIGN_LANTERN_REWARD,
        universalTakeaway: chapter.universalTakeaway,
        communityGoal,
        overview,
        pastoralNote: 'Campaign chapters celebrate friendship, family, focus, and teamwork — never a holiness score.'
    };
    if (includeMemberFaithNote) {
        result.memberFaithNote = chapter.memberFaithNote;
    }
    return result;
}

module.exports = {
    DEFAULT_DAILY_GOAL_TARGET,
    SUMMIT_MIN_PLAUSIBLE_MS,
    SUMMIT_MAX_PLAUSIBLE_MS,
    BUILDERS_MIN_PLAUSIBLE_MS,
    BUILDERS_MAX_PLAUSIBLE_MS,
    WEEKLY_VALUES_THEMES,
    SUMMIT_COURSES,
    SUMMIT_COURSE_BY_SLUG,
    SUMMIT_ALLOWED_TIERS,
    BUILDERS_BAY_MISSIONS,
    SPORTS_FEST_GAMES,
    SPORTS_FEST_GAME_BY_SLUG,
    CAMPAIGN_SLUG,
    CAMPAIGN_MIN_PLAUSIBLE_MS,
    CAMPAIGN_LANTERN_REWARD,
    CAMPAIGN_CHAPTERS,
    CAMPAIGN_CHAPTER_BY_NUM,
    GENERAL_MASTERY_TITLES,
    MEDAL_RANK,
    getValuesThemeForDate,
    getFeaturedSummitCourseForDate,
    buildDailyQuestsForDate,
    ensureDailyCommunityGoal,
    contributeToCommunityGoal,
    claimDailyQuest,
    grantMasteryBadge,
    evaluateSummitMedal,
    evaluateBuildersMedal,
    evaluateSportsFestMedal,
    normalizeSportsFestSlug,
    pickHigherMedal,
    recordSummitCompletion,
    getSummitLeaderboard,
    getActorBuildersBests,
    recordBuildersCompletion,
    getBuildersLeaderboard,
    upsertSportsFestBest,
    recordSportsFestScore,
    getSportsFestLeaderboard,
    getActorSportsFestBests,
    getCampaignOverview,
    recordCampaignCompletion,
    loadWorldLoopSnapshot,
    resetWorldLoopMemory
};
