'use strict';

/**
 * FOG Portal v171 — Koinonia API Routes
 * Real-Life Community Mirror Engine, Dynamic Open-Map Archipelago Places Registry,
 * Sports Fest Grounds District, Portal Event Sync & 3D Free-Throw Hoops (Solo + Safe Friend Challenges),
 * 12-Seat Live Presence & 40+ Smart Crowd Scaling, Matthew 6 Privacy Preferences,
 * Youth-Safe Preset Fellowship Encouragements,
 * Dynamic Screen-Time Guardrails & Starry Rest Mode, Dynamic 12+ Activity Category Registry & External Activity Log
 * routes/koinonia.js
 *
 * Security, Pastoral & Privacy Contract:
 * - Auth required (401) on every endpoint via requireAuth.
 * - Server-derived identity ONLY (req.auth.youthId) — strictly self-scoped reads/writes.
 * - ZERO PII in any response (no email, mobile, birthday, address, pass ID, or private journal).
 * - NEVER frames progress as a "holiness score" or spiritual worth grade; Fire Circle belonging
 *   is gently encouraged (honoring exceptions), Ministries are explicitly framed as optional,
 *   and completed Campfires retire into Commemorative Memory Embers.
 * - Defensively checks sqlite_master / PRAGMA table_info before querying optional Portal tables
 *   so partial test sandboxes never crash.
 */

const crypto = require('crypto');
const {
    scanTorchLabsAssetsDirectory
} = require('../lib/koinonia-glb-validator');

const {
    getManilaDateKey,
    getManilaTimestamp,
    computeLanternLevel,
    computeTreeStage,
    CHAPTER_COMPLETION_WATER,
    CHAPTER_COMPLETION_SPARKS,
    CHAPTER_SPRITE_BONUS_SPARKS,
    CHAPTER_COMPLETION_LIFE_POINTS
} = require('../lib/ember-haven-schema');

const {
    ALPHA_MINI_ISLAND_SESSIONS,
    ALPHA_SESSION1_BIG_QUESTIONS,
    ALPHA_SESSION1_OBBY_TARGETS,
    ALPHA_SESSION1_GATES,
    ALPHA_SESSION1_OTHER_PRIVACY_NOTE,
    isAlphaMiniIslandSession,
    getAlphaSessionGates,
    getAlphaSessionTargets,
    validateAlphaSessionResponse,
    getAlphaSession1BigQuestion
} = require('../lib/alpha-youth-campaign');

const {
    SCREENTIME_MIN_LIMIT,
    SCREENTIME_MAX_LIMIT,
    SCREENTIME_MAX_BOOST_MIN,
    SCREENTIME_ALLOWED_MODES,
    SQUAD_CHAT_ALLOWED_MODES,
    SQUAD_CHAT_MIN_EVENTS_MIN,
    SQUAD_CHAT_MIN_EVENTS_MAX,
    ACTIVITY_GROUP_KEYS,
    EXTERNAL_PARTICIPATION_ROLES,
    EXTERNAL_ACTIVITY_DAILY_CAP,
    EXTERNAL_ACTIVITY_WATER_REWARD,
    EXTERNAL_ACTIVITY_SPARKS_REWARD,
    FELLOWSHIP_REACTIONS,
    FELLOWSHIP_PRESETS,
    FELLOWSHIP_CHEER_DAILY_LIMIT,
    FELLOWSHIP_CHEER_RECIPIENT_WATER,
    FELLOWSHIP_CHEER_COMMUNITY_WATER,
    SPORTS_ALLOWED_GAMES,
    SPORTS_SHOTS_PER_ROUND,
    SPORTS_DAILY_REWARD_CAP,
    SPORTS_SPARKS_PER_REWARDED_ROUND,
    SPORTS_CHALLENGE_PHRASES,
    SPORTS_CHALLENGE_PHRASE_SET,
    SPORTS_EVENT_KEYWORD_PATTERN,
    AVATAR_HEX_PALETTE,
    KOINONIA_AVATAR_OPTIONS,
    AVATAR_EXTENDED_OPTIONS,
    AVATAR_REGALIA_ID_SET,
    DEFAULT_AVATAR_CONFIG,
    DEFAULT_AVATAR_EXTRAS,
    sanitizeAvatarConfig,
    sanitizeAvatarExtras,
    computeMaxPlausibleHoopsScore,
    computeMinPlausibleHoopsScore,
    PLACE_DISTRICT_TYPES,
    PLACE_PORTAL_TARGETS,
    computeScreenTimeState
} = require('../lib/koinonia-schema');

const {
    ALPHA_PLACE_SLUGS,
    resolveCanonicalPlaceSlug,
    validateAndBuildExplainerVideo,
    sanitizeEventKeywords,
    findPlaceByIdOrSlug,
    buildPlaceShowcase
} = require('../lib/koinonia-place-hubs');

const {
    SQUAD_CHAT_COOLDOWN_MS,
    invalidateSquadChatPolicyCache,
    evaluateSquadChatEligibility,
    validateSquadChatMessage,
    recordCoopChatAuditLog,
    createEphemeralChatEntry
} = require('../lib/koinonia-coop-chat');

const {
    SPARK_SHOP_CATALOG,
    loadAllowHideBadgesPolicy,
    computeMemberUnlockState,
    claimMemberUnlocks,
    claimDailyVisitSparks,
    purchaseSparkShopItem,
    verifyAvatarSelectionUnlocked,
    buildPublicShowcase,
    serializeUnlockStateForClient,
    buildEmberGalleryData,
    saveGalleryFrameSelection,
    buildGraceReportData,
    dismissGraceReport,
    batchHydrateLeaderboardAvatars
} = require('../lib/koinonia-unlocks');

const {
    STORY_CATALOG,
    PLAYABLE_STORIES,
    FIVE_LEVEL_REWARDS,
    STORY_PASTORAL_DISCLAIMER,
    STORY_LEADERBOARD_DISCLAIMER,
    STORY_DAILY_REPLAY_CAP,
    STORY_MIN_DURATION_SECONDS,
    STORY_MAX_DURATION_SECONDS,
    STORY_LEVEL_MIN_DURATION_SECONDS,
    STORY_LEVEL_MAX_DURATION_SECONDS,
    getStoryBySlug,
    getStoryLevel,
    computeLevelScore,
    getFeaturedStorySlug,
    getSeasonalSpotlightSlug
} = require('../lib/koinonia-story-catalog');

const ALLOWED_STORY_COMPLETE_KEYS = Object.freeze(new Set([
    'durationSeconds',
    'duration_seconds',
    'spriteFound',
    'sprite_found',
    'completedBeatCount',
    'completed_beat_count',
    'template'
]));

const ALLOWED_STORY_CHECKPOINT_KEYS = Object.freeze(new Set([
    'currentLevel',
    'current_level',
    'secondsLeft',
    'seconds_left'
]));

const ALLOWED_STORY_LEVEL_COMPLETE_KEYS = Object.freeze(new Set([
    'durationSeconds',
    'duration_seconds',
    'spriteFound',
    'sprite_found',
    'echoFirstTryCount',
    'echo_first_try_count',
    'maxStreak',
    'max_streak',
    'maxCombo',
    'max_combo',
    'bonusRelicsFound',
    'bonus_relics_found',
    'hitsTaken',
    'hits_taken',
    'zeroHitClear',
    'zero_hit_clear',
    'lifelinesUsed',
    'lifelines_used',
    'scrollPeeks',
    'scroll_peeks',
    'clueStonesFound',
    'clue_stones_found',
    'completedBeatCount',
    'completed_beat_count',
    'score'
]));

const ALLOWED_SPORTS_CHALLENGE_KEYS = Object.freeze(new Set([
    'opponentId',
    'opponent_id',
    'gameSlug',
    'game_slug',
    'presetPhrase',
    'preset_phrase',
    'challengerScore',
    'challenger_score',
    'score',
    'shotsMade',
    'shots_made',
    'shotsTotal',
    'shots_total',
    'maxStreak',
    'max_streak'
]));

const SPORTS_PASTORAL_NOTE = 'Sports points celebrate fun, fellowship & participation — separate from Faith Quest & Growth Journey, and never a holiness score.';
const SPORTS_REAL_LIFE_BONUS_NOTE = 'Attending a real-life FOG Sports Fest earns a richer Real-Life Activity Bonus via Portal Check-In or the External Activity Log!';
const AVATAR_PASTORAL_NOTE = 'Avatar robes and props celebrate community participation and fellowship — never a holiness score.';

const ALLOWED_CHEER_BODY_KEYS = Object.freeze(new Set([
    'to_youth_id',
    'toYouthId',
    'reaction_code',
    'reactionCode',
    'preset_key',
    'presetKey'
]));

const FORBIDDEN_FREE_TEXT_KEYS = Object.freeze(new Set([
    'message',
    'text',
    'body',
    'note',
    'notes',
    'comment',
    'comments',
    'custom_text',
    'customtext',
    'custom_message',
    'custommessage',
    'content',
    'chat',
    'reply',
    'free_text',
    'freetext',
    'phrase',
    'emoji'
]));

const {
    KOINONIA_FEATURE_CATALOG,
    KOINONIA_TESTER_SCOPES,
    TESTER_FEEDBACK_AREAS,
    TESTER_FEEDBACK_AREA_SET,
    TESTER_FEEDBACK_CATEGORIES,
    TESTER_FEEDBACK_CATEGORY_SET,
    sanitizeTesterNote,
    sanitizeTesterFeedbackMessage,
    parseUserAccessScopes,
    validateUserAccessScopesInput,
    loadUserAccessScopesFromDb,
    invalidateUserAccessCache,
    validateFeatureFlagsInput,
    hasFeatureAdminPermission,
    hasFeaturePreviewPermission,
    canAccessFeature,
    loadFeatureFlagsFromDb,
    invalidateFeatureFlagsCache
,
    KOINONIA_ACCESS_MODE_SET,
    loadKoinoniaAccessModeFromDb,
    invalidateKoinoniaAccessModeCache,
    canEnterKoinonia
,
    hasOnlineRosterPermission,
    hasChatAuditLogPermission
} = require('../lib/koinonia-features');
const { isModeratedLovedName, isIgnBlocked, hasIgnModerationPermission, allocateNextLovedAlias } = require('../lib/koinonia-ign-moderation');
const { deriveOpaqueActorKey: deriveGuestOrMemberOpaqueKey } = require('../lib/koinonia-guest');

const LEADER_MANAGEMENT_PERMISSIONS = Object.freeze([
    'access_shepherd_lead',
    'access_events',
    'edit_entries',
    'access_embercare',
    'access_permissions',
    'manage_koinonia_features',
    'moderate_koinonia_igns',
    'koinonia_group_steward'
]);

const GROWTH_PHASES = Object.freeze([
    { phaseNumber: 1, name: 'Encounter' },
    { phaseNumber: 2, name: 'Connect & Belong' },
    { phaseNumber: 3, name: 'Step In' },
    { phaseNumber: 4, name: 'Discover Your Gifts' },
    { phaseNumber: 5, name: 'Equip & Form' },
    { phaseNumber: 6, name: 'Serve with Joy' },
    { phaseNumber: 7, name: 'Be Sent' }
]);

const PASTORAL_DISCLAIMER = 'Participation & growth companion — never a holiness score.';
const MINISTRY_OPTIONAL_NOTE = 'Serving in a ministry is an optional calling — everyone belongs first in a Fire Circle.';
const CAMPFIRE_MEMORY_NOTE = 'Completed Campfires gently retire into Commemorative Memory Ember Stones along your island shoreline.';

const SERVICE_ROLE_CATEGORIES = Object.freeze([
    { key: 'host', label: 'Host', icon: '🎤', pattern: /\b(?:host|emcee|mc|moderator|program)\b/i },
    { key: 'facilitator', label: 'Facilitator', icon: '🧭', pattern: /(?:facilitat|small\s*group|campfire|fire\s*circle|shepherd|table\s*lead|discussion)/i },
    { key: 'hospitality', label: 'Welcoming & Hospitality', icon: '🤝', pattern: /(?:welcom|hospitalit|usher|greet|check[\s-]*in|regis|front\s*desk|concierge)/i },
    { key: 'food', label: 'Food & Fellowship', icon: '🍲', pattern: /(?:food|cater|snack|meal|kitchen|refreshment|fellowship)/i },
    { key: 'worship', label: 'Worship & Creative', icon: '🎵', pattern: /(?:worship|music|band|choir|singer|vocal|guitar|keys|drum|creative|decor|art|dance)/i },
    { key: 'tech', label: 'Tech & Media', icon: '🎛️', pattern: /(?:tech|media|sound|audio|av|slide|propresenter|camera|photo|video|stream|light)/i },
    { key: 'crew', label: 'Event Crew', icon: '⚡', pattern: /.*/ }
]);

const OUTREACH_KEYWORD_PATTERN = /(?:outreach|mission|school|parish|mercy|charity|community\s*service|congress|diocesan|inter[\s-]*community)/i;
const HANGOUT_KEYWORD_PATTERN = /(?:hangout|jam|acoustic|sports|fellowship|game|campfire|chill|social|movie|bonfire)/i;
const GIG_KEYWORD_PATTERN = /(?:gig|saturday|gathering|worship|youth\s*night|rally)/i;
const ALPHA_DAY_KEYWORD_PATTERN = /(?:alpha\s*youth\s*day|alpha\s*day|holy\s*spirit)/i;
const ALPHA_KEYWORD_PATTERN = /\balpha\b/i;
const FIRE_CIRCLE_KEYWORD_PATTERN = /(?:fire\s*circle|campfire|small\s*group)/i;
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SLUG_PATTERN = /^[a-z0-9][a-z0-9_-]{1,48}$/;

const COMMITTEE_VISUAL_PROPS = Object.freeze({
    hospitality: 'Hospitality Welcome Arch',
    food: 'Fellowship Banquet Table',
    worship: 'Acoustic Worship Stage',
    tech: 'Tech Spotlight Rig',
    facilitator: 'Facilitator Brazier',
    host: 'Host Lantern',
    crew: 'Event Crew Pavilion'
});

const CUSTOM_PLACE_FALLBACK_COORDS = Object.freeze([
    [16.5, 4.5],
    [-8.5, -15.5],
    [8.5, 16.0],
    [-17.5, -6.5],
    [15.5, -11.5],
    [-4.5, 16.5],
    [17.5, 9.5],
    [-16.5, 7.5]
]);

const HEARTBEAT_MAX_DELTA_SEC = 65;
const HEARTBEAT_RATE_WINDOW_MS = 60 * 1000;
const HEARTBEAT_RATE_MAX_REQUESTS = 35;

// v170 — Lightweight In-Memory Live Presence & 40+ Smart Crowd Constants (Zero SQLite writes per footstep)
const INNER_CAMPFIRE_SEAT_COUNT = 12;
const MAX_VISIBLE_PRESENCE = 60;
const MAX_OUTER_CROWD_DISPLAY = 36; // Members 13–48 rendered in outer meadow crowd ring
const MAX_LIVE_PRESENCE_ENTRIES = 500;
const LIVE_PRESENCE_TTL_MS = 45 * 1000;
const AFFINITY_CACHE_TTL_MS = 60 * 1000;
const FELLOWSHIP_SPARK_COOLDOWN_MS = 30 * 1000;
const ALLOWED_PRESENCE_STATES = Object.freeze(new Set(['seated', 'walking', 'standing']));
const PRESENCE_WORLD_BOUND = 24;

function formatSafePresenceFirstName(rawName) {
    const rawTrim = String(rawName == null ? '' : rawName).trim();
    if (isModeratedLovedName(rawTrim)) return rawTrim;
    const cleaned = rawTrim
        .replace(/[<>]/g, '')
        .replace(/\S+@\S+\.\S+/g, '')
        .replace(/https?:\/\/\S+/gi, '')
        .replace(/\b\d{4,}\b/g, '')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!cleaned) return 'Friend';
    const rawFirst = cleaned.split(/\s+/)[0] || 'Friend';
    const firstWord = rawFirst
        .replace(/^[^A-Za-z0-9\u00C0-\u024F]+|[^A-Za-z0-9\u00C0-\u024F'\-]+$/g, '')
        || 'Friend';
    if (firstWord.length <= 8) return firstWord;
    return `${firstWord.slice(0, 7)}…`;
}

function normalizePresenceFacing(rawValue, fallback = 0) {
    if (rawValue === undefined || rawValue === null || rawValue === '') return fallback;
    if (typeof rawValue === 'boolean') return null;
    const num = Number(rawValue);
    if (!Number.isFinite(num)) return null;
    const twoPi = Math.PI * 2;
    const mod = ((num % twoPi) + twoPi) % twoPi;
    return Math.round(mod * 1000) / 1000;
}

function parsePresenceCoord(rawValue, fallback = 0) {
    if (rawValue === undefined || rawValue === null || rawValue === '') return fallback;
    if (typeof rawValue === 'boolean') return null;
    const num = Number(rawValue);
    if (!Number.isFinite(num)) return null;
    const clamped = Math.max(-PRESENCE_WORLD_BOUND, Math.min(PRESENCE_WORLD_BOUND, num));
    return Math.round(clamped * 1000) / 1000;
}

function computeDefaultSeatCoords(seatIndex) {
    const idx = Math.max(0, Math.min(INNER_CAMPFIRE_SEAT_COUNT - 1, Number(seatIndex) || 0));
    const baseAngle = Math.PI / 2 - Math.PI / INNER_CAMPFIRE_SEAT_COUNT;
    const angle = baseAngle + (idx / INNER_CAMPFIRE_SEAT_COUNT) * Math.PI * 2;
    const r = 4.45;
    const x = Math.round(Math.cos(angle) * r * 1000) / 1000;
    const z = Math.round(Math.sin(angle) * r * 1000) / 1000;
    const facingY = Math.round(Math.atan2(-x, -z) * 1000) / 1000;
    return { x, z, facingY };
}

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

function setPrivateNoStoreHeaders(res) {
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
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

function resolveAuthenticatedYouthId(req) {
    const auth = req && req.auth ? req.auth : null;
    if (!auth) return null;
    return parsePositiveInt(auth.youthId);
}

function canManageKoinoniaSettings(auth) {
    if (!auth || !Array.isArray(auth.permissions)) return false;
    for (let i = 0; i < LEADER_MANAGEMENT_PERMISSIONS.length; i += 1) {
        if (auth.permissions.includes(LEADER_MANAGEMENT_PERMISSIONS[i])) {
            return true;
        }
    }
    return false;
}

const ALPHA_INSIGHTS_PERMISSIONS = Object.freeze([
    ...LEADER_MANAGEMENT_PERMISSIONS,
    'access_facilitator_care',
    'access_facilitator_trainee'
]);

const ALPHA_INSIGHTS_ROLES = new Set([
    'admin',
    'superadmin',
    'facilitator',
    'shepherd_lead',
    'alpha_leader'
]);

function canViewAlphaLeaderInsights(auth) {
    if (!auth) return false;
    if (auth.isAdmin === true || auth.isSuperadmin === true) return true;
    const roleLower = typeof auth.role === 'string' ? auth.role.trim().toLowerCase() : '';
    if (roleLower && ALPHA_INSIGHTS_ROLES.has(roleLower)) return true;
    if (Array.isArray(auth.permissions)) {
        for (let i = 0; i < ALPHA_INSIGHTS_PERMISSIONS.length; i += 1) {
            if (auth.permissions.includes(ALPHA_INSIGHTS_PERMISSIONS[i])) {
                return true;
            }
        }
    }
    return false;
}

function sanitizeText(raw, maxLen) {
    return String(raw == null ? '' : raw)
        .replace(/[<>]/g, '')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLen);
}

function slugifyName(raw) {
    return String(raw == null ? '' : raw)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 48);
}

function extractFirstName(fullName) {
    const trimmed = String(fullName == null ? '' : fullName).trim();
    if (!trimmed) return 'Guardian';
    return trimmed.split(/\s+/)[0] || 'Guardian';
}

function computeDaysBetweenDateKeys(olderDateKey, newerDateKey) {
    if (!DATE_KEY_PATTERN.test(String(olderDateKey || '')) || !DATE_KEY_PATTERN.test(String(newerDateKey || ''))) {
        return null;
    }
    const [oy, om, od] = String(olderDateKey).split('-').map(Number);
    const [ny, nm, nd] = String(newerDateKey).split('-').map(Number);
    const olderMs = Date.UTC(oy, om - 1, od);
    const newerMs = Date.UTC(ny, nm - 1, nd);
    return Math.floor((newerMs - olderMs) / (24 * 60 * 60 * 1000));
}

function extractDateKeyFromTimestamp(raw) {
    const str = String(raw || '').trim();
    const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : null;
}

function classifyServiceRole(roleName) {
    const clean = String(roleName || '').trim();
    for (let i = 0; i < SERVICE_ROLE_CATEGORIES.length; i += 1) {
        if (SERVICE_ROLE_CATEGORIES[i].pattern.test(clean)) {
            return SERVICE_ROLE_CATEGORIES[i];
        }
    }
    return SERVICE_ROLE_CATEGORIES[SERVICE_ROLE_CATEGORIES.length - 1];
}

function computeLushnessTier(totalEventsAttended) {
    const count = Math.max(0, Number(totalEventsAttended) || 0);
    if (count >= 10) return 5;
    if (count >= 6) return 4;
    if (count >= 3) return 3;
    if (count >= 1) return 2;
    return 1;
}

async function getExistingTableSet(db) {
    const rows = await dbAll(
        db,
        `SELECT name FROM sqlite_master WHERE type = 'table'`
    ).catch(() => []);
    return new Set(rows.map((r) => String(r && r.name || '').toLowerCase()));
}

async function getTableColumnSet(db, tableName) {
    if (!/^[a-z0-9_]+$/i.test(tableName)) return new Set();
    const rows = await dbAll(db, `PRAGMA table_info(${tableName})`).catch(() => []);
    return new Set(rows.map((r) => String(r && r.name || '').toLowerCase()));
}

function serializeCategoryRow(row) {
    return {
        id: Number(row.id),
        slug: String(row.slug),
        name: String(row.name),
        groupKey: String(row.group_key),
        group_key: String(row.group_key),
        icon: String(row.icon || '✨'),
        isExternal: Boolean(Number(row.is_external)),
        is_external: Number(row.is_external) ? 1 : 0,
        isActive: Boolean(Number(row.is_active)),
        sortOrder: Number(row.sort_order) || 0
    };
}

function serializePlaceRow(row) {
    const slug = String(row.slug || '');
    const mapX = Number(row.map_x);
    const mapZ = Number(row.map_z);
    const safeX = Number.isFinite(mapX) ? Number(mapX.toFixed(2)) : 0;
    const safeZ = Number.isFinite(mapZ) ? Number(mapZ.toFixed(2)) : 0;
    const accent = HEX_COLOR_PATTERN.test(String(row.accent_color || '').trim())
        ? String(row.accent_color).trim()
        : '#EA580C';
    const rawName = String(row.name || '').trim();
    const displayName = (slug === 'home_sanctuary' && (!rawName || rawName === 'My Home & Living Tree'))
        ? 'Burning Bush · Home'
        : (rawName || 'Landmark');
    const rawIcon = String(row.icon || '').trim();
    const displayIcon = (slug === 'home_sanctuary' && (!rawIcon || rawIcon === '🌳'))
        ? '🔥'
        : (rawIcon || '🏝️');
    return {
        id: Number(row.id),
        slug,
        name: displayName,
        districtType: String(row.district_type || 'custom'),
        district_type: String(row.district_type || 'custom'),
        icon: displayIcon,
        description: String(row.description || ''),
        unlockHint: String(row.unlock_hint || ''),
        unlock_hint: String(row.unlock_hint || ''),
        portalTarget: String(row.portal_target || 'events'),
        portal_target: String(row.portal_target || 'events'),
        mapX: safeX,
        map_x: safeX,
        mapZ: safeZ,
        map_z: safeZ,
        accentColor: accent,
        accent_color: accent,
        isActive: Boolean(Number(row.is_active)),
        is_active: Number(row.is_active) ? 1 : 0,
        sortOrder: Number(row.sort_order) || 0,
        sort_order: Number(row.sort_order) || 0,
        explainerVideoUrl: String(row.explainer_video_url || ''),
        explainer_video_url: String(row.explainer_video_url || ''),
        eventKeywords: String(row.event_keywords || ''),
        event_keywords: String(row.event_keywords || '')
    };
}

function parseFiniteCoord(value, min = -28, max = 28) {
    if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
        return null;
    }
    const num = Number(value);
    if (!Number.isFinite(num)) return null;
    if (num < min || num > max) return null;
    return Number(num.toFixed(2));
}

function resolvePlaceCtaLabel(portalTarget, upcomingEvent) {
    switch (String(portalTarget || '').toLowerCase()) {
        case 'events':
            if (upcomingEvent && upcomingEvent.isPreRegistered) {
                return '📅 View Upcoming Events (Pre-Registered)';
            }
            return '📅 View Events & Pre-Register';
        case 'alpha_journey':
            return '🧭 Open 10-Session Alpha Journey';
        case 'alpha_day':
            return '🕊️ Open Alpha Youth Day (Ch. 6 & 7)';
        case 'groups':
            return '⭕ Open Groups & Fire Circles';
        case 'ministries':
            return '⚓ Explore Ministries (Optional)';
        case 'external_log':
            return '🌍 Log External Event';
        case 'fog_equip':
            return '🎓 Open FOG Equip';
        case 'rescue':
            return '🔥 Enter Daily Rescue';
        case 'sanctuary':
        default:
            return '🌿 Open My Community Journey';
    }
}

function pickUpcomingEventForPlace(place, upcomingEvents) {
    if (!Array.isArray(upcomingEvents) || upcomingEvents.length === 0) return null;
    const slug = String(place.slug || '').trim().toLowerCase();
    const dtype = String(place.districtType || place.district_type || 'custom').toLowerCase();
    const pTarget = String(place.portalTarget || place.portal_target || 'events').toLowerCase();

    if (slug === 'sports-fest-grounds' || dtype === 'sports_fest') {
        return upcomingEvents.find((ev) => SPORTS_EVENT_KEYWORD_PATTERN.test(`${ev.title} ${ev.venue || ''}`)) || null;
    }
    if (dtype === 'gig_plaza') {
        return upcomingEvents.find((ev) => GIG_KEYWORD_PATTERN.test(ev.title)) || upcomingEvents[0];
    }
    if (dtype === 'hangout_cove') {
        return upcomingEvents.find((ev) => HANGOUT_KEYWORD_PATTERN.test(ev.title)) || upcomingEvents[0];
    }
    if (dtype === 'alpha_day') {
        return upcomingEvents.find((ev) => ALPHA_DAY_KEYWORD_PATTERN.test(ev.title))
            || upcomingEvents.find((ev) => ALPHA_KEYWORD_PATTERN.test(ev.title))
            || null;
    }
    if (dtype === 'alpha_pier') {
        return upcomingEvents.find((ev) => ALPHA_KEYWORD_PATTERN.test(ev.title)) || null;
    }
    if (dtype === 'fire_circle') {
        return upcomingEvents.find((ev) => FIRE_CIRCLE_KEYWORD_PATTERN.test(ev.title)) || null;
    }
    if (dtype === 'outreach_lighthouse') {
        return upcomingEvents.find((ev) => OUTREACH_KEYWORD_PATTERN.test(`${ev.title} ${ev.venue || ''}`)) || null;
    }
    if (dtype === 'custom' || pTarget === 'events') {
        const words = String(place.name || '')
            .toLowerCase()
            .split(/[^a-z0-9]+/)
            .filter((w) => w.length >= 4);
        if (words.length > 0) {
            const matched = upcomingEvents.find((ev) => {
                const hay = `${ev.title} ${ev.venue || ''}`.toLowerCase();
                return words.some((w) => hay.includes(w));
            });
            if (matched) return matched;
        }
        return pTarget === 'events' ? upcomingEvents[0] : null;
    }
    return null;
}

function enrichPlaceForMember(row, snapshot) {
    const base = serializePlaceRow(row);
    const dtype = base.districtType;
    const gj = snapshot.growthJourney || { phaseNumber: 1, phaseName: 'Encounter' };
    const att = snapshot.attendance || {};
    const fc = snapshot.fireCircle || {};
    const cf = snapshot.campfires || {};
    const mins = snapshot.ministries || {};
    const svc = snapshot.serviceRoles || {};
    const ext = snapshot.externalActivities || {};
    const alpha = snapshot.alphaProgress || { unlockedRelicsCount: 0, session6Done: false, session7Done: false };
    const profileMeta = snapshot.profileMeta || { streakDays: 0, livingWater: 0, lanternLevel: 1 };
    const upcomingEvents = Array.isArray(snapshot.upcomingEvents) ? snapshot.upcomingEvents : [];

    const upcomingEvent = pickUpcomingEventForPlace(base, upcomingEvents);
    let status = 'invited';
    let progressLabel = 'Open Invitation';
    const unlockedVisuals = [];
    let nextUnlockTip = base.unlockHint;
    let pastoralNote = '';
    let sportsEventSynced = false;
    let realLifeBonusNote = '';
    const sportsSummary = snapshot.sportsSummary || { bestScore: 0, roundsPlayed: 0, pendingChallengesCount: 0 };

    if (base.slug === 'sports-fest-grounds' || dtype === 'sports_fest') {
        sportsEventSynced = Boolean(upcomingEvent);
        realLifeBonusNote = SPORTS_REAL_LIFE_BONUS_NOTE;
        const bestScore = Math.max(0, Number(sportsSummary.bestScore) || 0);
        const roundsPlayed = Math.max(0, Number(sportsSummary.roundsPlayed) || 0);
        status = sportsEventSynced ? 'thriving' : (roundsPlayed > 0 ? 'active' : 'invited');
        progressLabel = sportsEventSynced
            ? `Synced Sports Fest · ${upcomingEvent.date}${bestScore > 0 ? ` · Best ${bestScore} pts` : ''}`
            : (bestScore > 0 ? `Free-Throw Best: ${bestScore} pts (${roundsPlayed} round${roundsPlayed === 1 ? '' : 's'})` : 'Outdoor Hoops Court Open');
        unlockedVisuals.push('Outdoor Basketball Court & Hoops');
        if (sportsEventSynced) {
            unlockedVisuals.push('Lit Sports Fest Pavilion Banners');
        }
        if (upcomingEvent && upcomingEvent.isPreRegistered) {
            unlockedVisuals.push('Sports Fest Pre-Registered');
        }
        if (bestScore > 0) {
            unlockedVisuals.push(`Free-Throw Hoops Personal Best: ${bestScore} pts`);
        }
        nextUnlockTip = sportsEventSynced
            ? `A real-life Sports Fest ("${upcomingEvent.title}") is coming up on ${upcomingEvent.date}! Pre-register & attend in person for a richer Real-Life Activity Bonus, or warm up with Free-Throw Hoops.`
            : 'Shoot a 10-shot round of Free-Throw Hoops, send a safe friendly match challenge, and attend real-life FOG Sports Fest gatherings for a richer Real-Life Activity Bonus.';
        pastoralNote = SPORTS_PASTORAL_NOTE;
    } else if (dtype === 'home') {
        const phaseNum = Math.max(1, Number(gj.phaseNumber) || 1);
        const streak = Number(profileMeta.streakDays) || 0;
        const relics = Number(alpha.unlockedRelicsCount) || 0;
        status = phaseNum >= 4 || streak >= 3 || relics >= 3 ? 'thriving' : (phaseNum >= 2 || streak >= 1 || relics >= 1 ? 'active' : 'invited');
        progressLabel = `Phase ${phaseNum} · ${gj.phaseName || 'Encounter'}${streak > 0 ? ` · ${streak}d Streak` : ''}`;
        unlockedVisuals.push(`Phase ${phaseNum} · ${gj.phaseName || 'Encounter'} Crown`);
        if (streak > 0) unlockedVisuals.push(`${streak}-Day Watering Streak`);
        if (relics > 0) unlockedVisuals.push(`${relics} / 10 Alpha Sanctuary Relics`);
        if (Number(att.lushnessTier) > 1) unlockedVisuals.push(`Meadow Lushness Tier ${att.lushnessTier}/5`);
        nextUnlockTip = streak === 0
            ? 'Tend the Burning Bush today and walk alongside your community to watch your Home Sanctuary shine.'
            : 'Keep tending your Burning Bush daily and unlock more Alpha Youth Sanctuary Relics around the campfire circle.';
        pastoralNote = PASTORAL_DISCLAIMER;
    } else if (dtype === 'alpha_pier') {
        const relics = Number(alpha.unlockedRelicsCount) || 0;
        status = relics >= 5 ? 'thriving' : (relics >= 1 ? 'active' : 'invited');
        progressLabel = `${relics} / 10 Sessions Unlocked`;
        if (relics > 0) {
            unlockedVisuals.push(`${relics} / 10 Pier Relic Lanterns Lit`);
        }
        if (relics >= 10) {
            unlockedVisuals.push('Alpha 10/10 Celebration Crown');
        }
        nextUnlockTip = relics >= 10
            ? 'All 10 Alpha Youth Pier lanterns shine bright! Revisit any chapter before or after a session to share prompts with friends.'
            : 'Play any Before-Session or After-Session 3D chapter to illuminate more lanterns along Alpha Youth Pier.';
    } else if (dtype === 'alpha_day') {
        const doneCount = (alpha.session6Done ? 1 : 0) + (alpha.session7Done ? 1 : 0);
        status = doneCount === 2 ? 'thriving' : (doneCount === 1 ? 'active' : 'invited');
        progressLabel = doneCount === 2
            ? 'Alpha Youth Day Radiant (Sessions 6 & 7)'
            : (doneCount === 1 ? '1 of 2 Alpha Youth Day Chapters Lit' : 'Sessions 6 & 7 Awaiting You');
        if (doneCount > 0) {
            unlockedVisuals.push('Amphitheater Golden Skybeams');
        }
        if (alpha.session6Done) unlockedVisuals.push('Session 6 · Winds of Fruits');
        if (alpha.session7Done) unlockedVisuals.push('Session 7 · Ask, Search, Knock');
        nextUnlockTip = doneCount === 2
            ? 'Your Alpha Youth Day Amphitheater shines with full golden skybeams! Revisit Sessions 6 & 7 anytime.'
            : 'Explore Sessions 6 & 7 (Alpha Youth Day) to ignite soaring golden skybeams over the Amphitheater.';
    } else if (dtype === 'gig_plaza') {
        const attended = Number(att.totalEventsAttended) || 0;
        const lush = Math.max(1, Number(att.lushnessTier) || 1);
        const earlyBird = Boolean(att.earlyBirdSeal);
        const upcomingPreReg = Boolean(upcomingEvent && upcomingEvent.isPreRegistered) || Boolean(snapshot.hasUpcomingPreReg);
        status = (earlyBird && attended >= 3) || lush >= 4 ? 'thriving' : (attended >= 1 || earlyBird || upcomingPreReg ? 'active' : 'invited');
        progressLabel = earlyBird
            ? `Early Bird Seal · Lushness Tier ${lush}/5`
            : `${attended} Gathering${attended === 1 ? '' : 's'} Attended · Tier ${lush}/5`;
        if (earlyBird) unlockedVisuals.push('Early Bird Seal');
        if (upcomingPreReg) unlockedVisuals.push('Golden Pre-Registered Plaza Glow');
        if (lush >= 2) unlockedVisuals.push(`Plaza Garlands & Lanterns (Tier ${lush}/5)`);
        nextUnlockTip = upcomingPreReg
            ? 'You are pre-registered and ready! See you in person at the next gathering to brighten the plaza even more.'
            : 'Pre-register ahead of time for the next Saturday GiG gathering to glow gold and earn your Early Bird Seal pennant.';
    } else if (dtype === 'fire_circle') {
        const hasFc = Boolean(fc.hasFireCircle);
        const groups = Array.isArray(fc.groups) ? fc.groups : [];
        const pastMemories = Array.isArray(cf.pastCampfireMemories) ? cf.pastCampfireMemories : [];
        const activeCfs = Array.isArray(cf.activeCampfires) ? cf.activeCampfires : [];
        status = hasFc ? 'thriving' : (activeCfs.length > 0 || pastMemories.length > 0 ? 'active' : 'invited');
        progressLabel = hasFc
            ? `Fire Circle Hearth Lit${pastMemories.length > 0 ? ` · ${pastMemories.length} Memory Stone${pastMemories.length === 1 ? '' : 's'}` : ''}`
            : (pastMemories.length > 0 ? `${pastMemories.length} Campfire Memory Stone${pastMemories.length === 1 ? '' : 's'}` : 'Warm Belonging Invitation');
        for (let i = 0; i < Math.min(3, groups.length); i += 1) {
            unlockedVisuals.push(`Fire Circle Hearth · ${groups[i].name}`);
        }
        if (activeCfs.length > 0) {
            unlockedVisuals.push(`${activeCfs.length} Active Campfire Circle${activeCfs.length === 1 ? '' : 's'}`);
        }
        if (pastMemories.length > 0) {
            unlockedVisuals.push(`${pastMemories.length} Campfire Memory Stone${pastMemories.length === 1 ? '' : 's'}`);
        }
        nextUnlockTip = hasFc
            ? 'Your permanent Fire Circle Hearth glows warmly on the ridge. Completed Campfires gently rest as Memory Stones along the shore.'
            : 'A Fire Circle is our shared home for lasting friendship. Whenever your season and schedule allow—zero pressure—join a group to light your ridge hearth.';
        pastoralNote = CAMPFIRE_MEMORY_NOTE;
    } else if (dtype === 'hangout_cove') {
        const hangouts = Number(snapshot.hangoutCount) || 0;
        const activeCfs = Array.isArray(cf.activeCampfires) ? cf.activeCampfires.length : 0;
        const totalFellowship = hangouts + activeCfs;
        status = totalFellowship >= 3 ? 'thriving' : (totalFellowship >= 1 || Number(att.totalEventsAttended) >= 2 ? 'active' : 'invited');
        progressLabel = totalFellowship > 0
            ? `${totalFellowship} Fellowship Hangout${totalFellowship === 1 ? '' : 's'}`
            : 'Coastal Pier Open';
        if (totalFellowship >= 1 || Number(att.totalEventsAttended) >= 1) {
            unlockedVisuals.push('Cove String Lights');
        }
        if (totalFellowship >= 2) {
            unlockedVisuals.push('Acoustic Pier Lounge');
        }
        nextUnlockTip = 'Join youth hangouts, jam-outs, sports fests, or fellowship evenings to light up the cove string lights and acoustic pier.';
    } else if (dtype === 'ministry_harbor') {
        const activeMinistries = Array.isArray(mins.activeMinistries) ? mins.activeMinistries : [];
        const badges = Array.isArray(svc.badges) ? svc.badges : [];
        const shifts = Number(svc.totalShiftsServed) || 0;
        status = (activeMinistries.length > 0 && shifts >= 2) || shifts >= 3
            ? 'thriving'
            : (activeMinistries.length > 0 || shifts >= 1 ? 'active' : 'invited');
        progressLabel = activeMinistries.length > 0 || shifts > 0
            ? `${activeMinistries.length} Ministr${activeMinistries.length === 1 ? 'y' : 'ies'} (Optional) · ${shifts} Event Shift${shifts === 1 ? '' : 's'}`
            : 'Optional Calling Harbor';
        for (let i = 0; i < Math.min(4, activeMinistries.length); i += 1) {
            unlockedVisuals.push(`${activeMinistries[i].name} Harbor Booth`);
        }
        for (let i = 0; i < badges.length; i += 1) {
            const propName = COMMITTEE_VISUAL_PROPS[badges[i].key] || `${badges[i].label} Prop`;
            if (!unlockedVisuals.includes(propName)) {
                unlockedVisuals.push(propName);
            }
        }
        nextUnlockTip = activeMinistries.length > 0 || shifts > 0
            ? 'Thank you for serving with joy! Serving in any ministry or event committee remains an optional calling alongside Fire Circle belonging.'
            : 'Serving in a ministry or event crew (Host, Facilitator, Hospitality, Food, Worship, Tech) is always an optional calling — explore anytime with zero pressure.';
        pastoralNote = MINISTRY_OPTIONAL_NOTE;
    } else if (dtype === 'outreach_lighthouse') {
        const outreachTotal = Number(att.outreachCount) || 0;
        const extCount = Number(ext.totalCount) || 0;
        const sitesCount = Number(att.uniqueSitesAttended) || 0;
        status = outreachTotal >= 2 || extCount >= 2 || sitesCount >= 2
            ? 'thriving'
            : (outreachTotal >= 1 || extCount >= 1 ? 'active' : 'invited');
        progressLabel = outreachTotal > 0
            ? `${outreachTotal} Outreach & External Log${outreachTotal === 1 ? '' : 's'}`
            : 'Lighthouse Ready to Shine';
        if (outreachTotal > 0) {
            unlockedVisuals.push('Sweeping Ocean Light Beams');
        }
        if (extCount > 0) {
            unlockedVisuals.push(`${extCount} Logged External Gathering${extCount === 1 ? '' : 's'}`);
        }
        if (sitesCount >= 2) {
            unlockedVisuals.push(`${sitesCount} Multi-Site Gatherings`);
        }
        nextUnlockTip = 'Join a parish/school outreach or log an external event (like National Youth Congress or partner community service) to sweep warm ocean beams from the Lighthouse.';
    } else {
        // Custom dynamic landmark added by Leaders
        status = upcomingEvent ? 'active' : 'invited';
        progressLabel = upcomingEvent ? `Upcoming · ${upcomingEvent.date}` : 'Community District';
        unlockedVisuals.push('Custom Archipelago Pavilion');
        if (upcomingEvent && upcomingEvent.isPreRegistered) {
            unlockedVisuals.push('Pre-Registered Ready Badge');
            status = 'thriving';
        }
        nextUnlockTip = base.unlockHint || 'Join this community gathering or activity to celebrate new milestones on your island.';
    }

    const statusLabel = status === 'thriving'
        ? 'Thriving'
        : (status === 'active' ? 'Active' : 'Open Invitation');

    return {
        ...base,
        status,
        statusLabel,
        progressLabel,
        unlockedVisuals,
        nextUnlockTip,
        upcomingEvent,
        sportsEventSynced,
        realLifeBonusNote,
        ctaLabel: resolvePlaceCtaLabel(base.portalTarget, upcomingEvent),
        pastoralNote
    };
}

function serializeExternalActivityRow(row) {
    return {
        id: Number(row.id),
        categorySlug: String(row.category_slug),
        category_slug: String(row.category_slug),
        categoryName: row.category_name ? String(row.category_name) : String(row.category_slug),
        categoryIcon: row.category_icon ? String(row.category_icon) : '🌍',
        title: String(row.title),
        organization: String(row.organization),
        activityDate: String(row.activity_date),
        activity_date: String(row.activity_date),
        participationRole: String(row.participation_role || 'attended'),
        participation_role: String(row.participation_role || 'attended'),
        note: row.note ? String(row.note) : '',
        isVerified: Boolean(row.verified_at),
        verifiedAt: row.verified_at ? String(row.verified_at) : null,
        createdAt: row.created_at ? String(row.created_at) : null
    };
}

function serializeScreenTimeSettingsRow(row) {
    const enabled = row && row.enabled !== undefined ? Boolean(Number(row.enabled)) : true;
    const publicTimeLimitEnabled = row && row.public_time_limit_enabled !== undefined
        ? Boolean(Number(row.public_time_limit_enabled))
        : false;
    const guestModeEnabled = row && row.guest_mode_enabled !== undefined
        ? Boolean(Number(row.guest_mode_enabled))
        : true;
    const weekdayLimitMin = Number(row && row.weekday_limit_min) || 60;
    const weekendLimitMin = Number(row && row.weekend_limit_min) || 75;
    const specialBoostMin = Number(row && row.special_boost_min) || 0;
    const specialBoostLabel = String((row && row.special_boost_label) || '');
    const specialBoostUntil = row && row.special_boost_until ? String(row.special_boost_until) : null;
    const scheduleMode = String((row && row.schedule_mode) || 'daily');
    const rawSquadChatMode = String((row && row.squad_chat_mode) || 'off').trim().toLowerCase();
    const squadChatMode = SQUAD_CHAT_ALLOWED_MODES.has(rawSquadChatMode) ? rawSquadChatMode : 'off';
    const rawSquadMin = Number(row && row.squad_chat_min_events);
    const squadChatMinEvents = Number.isFinite(rawSquadMin)
        ? Math.max(SQUAD_CHAT_MIN_EVENTS_MIN, Math.min(SQUAD_CHAT_MIN_EVENTS_MAX, Math.floor(rawSquadMin)))
        : 1;
    const allowHideBadges = row && row.allow_hide_badges !== undefined
        ? Boolean(Number(row.allow_hide_badges))
        : false;
    return {
        enabled,
        publicTimeLimitEnabled,
        public_time_limit_enabled: publicTimeLimitEnabled ? 1 : 0,
        guestModeEnabled,
        guest_mode_enabled: guestModeEnabled ? 1 : 0,
        weekdayLimitMin,
        weekday_limit_min: weekdayLimitMin,
        weekendLimitMin,
        weekend_limit_min: weekendLimitMin,
        specialBoostMin,
        special_boost_min: specialBoostMin,
        specialBoostLabel,
        special_boost_label: specialBoostLabel,
        specialBoostUntil,
        special_boost_until: specialBoostUntil,
        scheduleMode,
        schedule_mode: scheduleMode,
        squadChatMode,
        squad_chat_mode: squadChatMode,
        squadChatMinEvents,
        squad_chat_min_events: squadChatMinEvents,
        allowHideBadges,
        allow_hide_badges: allowHideBadges ? 1 : 0,
        updatedAt: row && row.updated_at ? String(row.updated_at) : null
    };
}

async function ensureScreenTimeSettingsRow(db, nowTs) {
    await dbRun(
        db,
        `INSERT OR IGNORE INTO koinonia_screentime_settings (
            id, enabled, weekday_limit_min, weekend_limit_min,
            special_boost_min, special_boost_label, special_boost_until,
            schedule_mode, updated_by, updated_at
        ) VALUES (1, 1, 60, 75, 0, '', NULL, 'daily', NULL, ?)`,
        [nowTs]
    );
    return dbGet(db, `SELECT * FROM koinonia_screentime_settings WHERE id = 1`);
}

async function ensureEmberHavenProfileRow(db, youthId, nowTs) {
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

async function ensureEmberHavenSanctuaryRow(db, nowTs) {
    await dbRun(
        db,
        `INSERT OR IGNORE INTO ember_haven_sanctuary (
            id, community_water_total, community_sparks_total, tree_stage, total_rescued, updated_at
        ) VALUES (1, 0, 0, 1, 0, ?)`,
        [nowTs]
    );
    return dbGet(db, `SELECT * FROM ember_haven_sanctuary WHERE id = 1`);
}

async function ensureKoinoniaPreferencesRow(db, youthId, nowTs) {
    await dbRun(
        db,
        `INSERT OR IGNORE INTO koinonia_preferences (
            youth_id, incognito_mode, share_first_name_only, updated_at
        ) VALUES (?, 0, 1, ?)`,
        [youthId, nowTs]
    );
    return dbGet(
        db,
        `SELECT youth_id, incognito_mode, share_first_name_only, koinonia_alias, updated_at
         FROM koinonia_preferences
         WHERE youth_id = ?`,
        [youthId]
    );
}

function sanitizeKoinoniaAlias(raw) {
    const str = String(raw == null ? '' : raw).trim();
    if (!str) return { ok: false, code: 'ALIAS_REQUIRED', error: 'Please enter a Koinonia nickname (2-8 characters).' };
    if (/\S+@\S+\.\S+|https?:\/\/|www\.|\d{4,}/i.test(str)) {
        return { ok: false, code: 'ALIAS_PII_FORBIDDEN', error: 'Please use a fun nickname without emails, links, or phone numbers.' };
    }
    const cleaned = str.replace(/[^A-Za-z0-9\u00C0-\u024F'\-_ ]/g, '').replace(/\s+/g, '').slice(0, 8);
    if (cleaned.length < 2) {
        return { ok: false, code: 'ALIAS_TOO_SHORT', error: 'Nickname must be 2 to 8 letters or numbers.' };
    }
    if (isIgnBlocked(str) || isIgnBlocked(cleaned)) {
        return { ok: false, code: 'ALIAS_INAPPROPRIATE', error: 'Please choose a kind, family-friendly nickname for Koinonia.' };
    }
    return { ok: true, alias: cleaned };
}

function serializePreferencesRow(row, youthId) {
    const incognito = Boolean(row && Number(row.incognito_mode) === 1);
    const firstNameOnly = row && row.share_first_name_only !== undefined
        ? Boolean(Number(row.share_first_name_only) === 1)
        : true;
    const rawAlias = row && row.koinonia_alias ? String(row.koinonia_alias).trim() : '';
    const safeAlias = rawAlias ? (isModeratedLovedName(rawAlias) ? rawAlias : rawAlias.slice(0, 8)) : null;
    return {
        youth_id: Number(row && row.youth_id) || Number(youthId) || 0,
        incognito_mode: incognito ? 1 : 0,
        incognitoMode: incognito,
        share_first_name_only: firstNameOnly ? 1 : 0,
        shareFirstNameOnly: firstNameOnly,
        koinonia_alias: safeAlias,
        koinoniaAlias: safeAlias,
        needsAlias: !safeAlias,
        updated_at: row && row.updated_at ? String(row.updated_at) : null
    };
}

function parseBinaryPreferenceFlag(raw) {
    if (typeof raw === 'boolean') return raw ? 1 : 0;
    if (raw === 0 || raw === 1 || raw === '0' || raw === '1') {
        return Number(raw) === 1 ? 1 : 0;
    }
    return null;
}

function serializePresetCheerRow(row) {
    const reactionCode = Object.prototype.hasOwnProperty.call(FELLOWSHIP_REACTIONS, String(row.reaction_code || ''))
        ? String(row.reaction_code)
        : 'clap';
    const presetKey = Object.prototype.hasOwnProperty.call(FELLOWSHIP_PRESETS, String(row.preset_key || ''))
        ? String(row.preset_key)
        : 'god_bless';
    const senderIncognito = Number(row.from_incognito) === 1;
    const fromFull = senderIncognito
        ? 'A FOG Friend'
        : (String(row.from_name || 'FOG Guardian').trim() || 'FOG Guardian');
    const fromFirst = senderIncognito ? 'A FOG Friend' : extractFirstName(fromFull);
    const toFull = String(row.to_name || 'FOG Guardian').trim() || 'FOG Guardian';
    return {
        id: Number(row.id),
        from_youth_id: senderIncognito ? null : Number(row.from_youth_id),
        from_display_name: fromFull,
        from_first_name: fromFirst,
        to_youth_id: Number(row.to_youth_id),
        to_display_name: toFull,
        to_first_name: extractFirstName(toFull),
        cheer_date: String(row.cheer_date || ''),
        reaction_code: reactionCode,
        reactionCode,
        reaction_emoji: FELLOWSHIP_REACTIONS[reactionCode],
        reactionEmoji: FELLOWSHIP_REACTIONS[reactionCode],
        preset_key: presetKey,
        presetKey,
        preset_label: FELLOWSHIP_PRESETS[presetKey],
        presetLabel: FELLOWSHIP_PRESETS[presetKey],
        created_at: row.created_at ? String(row.created_at) : null
    };
}

function mountKoinoniaRoutes(app, deps = {}) {
    const {
        db,
        requireAuth,
        offlineIdempotencyMiddleware,
        getManilaTime,
        logActivity
    } = deps;

    if (!app || !db || typeof requireAuth !== 'function') {
        throw new TypeError('mountKoinoniaRoutes requires app, db, and requireAuth.');
    }

    const withImmediateTransaction = createTransactionRunner(db);
    const idempotencyGuard = typeof offlineIdempotencyMiddleware === 'function'
        ? offlineIdempotencyMiddleware
        : (_req, _res, next) => next();

    const getNowTs = () => (typeof getManilaTime === 'function' ? getManilaTime() : getManilaTimestamp());
    const heartbeatRateBuckets = new Map();

    // v170 / v191 — Lightweight In-Memory Unified Live Presence Map & Anti-Spam Cooldowns (ZERO SQLite writes per footstep)
    const livePresenceMap = new Map();
    const unifiedPresenceMap = (app.locals && app.locals.koinoniaUnifiedPresence instanceof Map)
        ? app.locals.koinoniaUnifiedPresence
        : new Map();
    if (app.locals && typeof app.locals === 'object') {
        app.locals.koinoniaUnifiedPresence = unifiedPresenceMap;
    }
    const {
        deriveOpaqueActorKey: deriveMemberOpaqueKey,
        ensureLiveInboxMap,
        getLiveInboxSnapshot
    } = require('../lib/koinonia-guest');
    ensureLiveInboxMap(app.locals);
    const affinityCache = new Map(); // youthId -> { groupKeys: Set<string>, cachedAt: number }
    const fellowshipSparkCooldowns = new Map(); // `${fromId}:${toId}` -> lastAwardMs

    function pruneLivePresence(nowMs = Date.now()) {
        for (const [id, entry] of livePresenceMap.entries()) {
            if (!entry || nowMs - entry.updatedAt > LIVE_PRESENCE_TTL_MS) {
                livePresenceMap.delete(id);
                if (entry && entry.actorKey) unifiedPresenceMap.delete(entry.actorKey);
            }
        }
        for (const [key, entry] of unifiedPresenceMap.entries()) {
            const seenAt = Number(entry && (entry.lastSeenMs || entry.updatedAt)) || 0;
            if (!entry || nowMs - seenAt > LIVE_PRESENCE_TTL_MS) {
                unifiedPresenceMap.delete(key);
            }
        }
        if (livePresenceMap.size > MAX_LIVE_PRESENCE_ENTRIES) {
            const oldest = Array.from(livePresenceMap.values()).sort((a, b) => a.updatedAt - b.updatedAt);
            const excess = livePresenceMap.size - MAX_LIVE_PRESENCE_ENTRIES;
            for (let i = 0; i < excess; i += 1) {
                livePresenceMap.delete(oldest[i].youthId);
            }
        }
        if (affinityCache.size > 1000) {
            for (const [id, item] of affinityCache.entries()) {
                if (nowMs - item.cachedAt > AFFINITY_CACHE_TTL_MS * 2) {
                    affinityCache.delete(id);
                }
            }
        }
        if (fellowshipSparkCooldowns.size > 2000) {
            for (const [key, ts] of fellowshipSparkCooldowns.entries()) {
                if (nowMs - ts > FELLOWSHIP_SPARK_COOLDOWN_MS * 2) {
                    fellowshipSparkCooldowns.delete(key);
                }
            }
        }
    }

    async function loadIncognitoYouthIdSet() {
        const rows = await dbAll(
            db,
            `SELECT youth_id FROM koinonia_preferences WHERE incognito_mode = 1`
        ).catch(() => []);
        const set = new Set();
        for (let i = 0; i < rows.length; i += 1) {
            const id = Number(rows[i] && rows[i].youth_id);
            if (Number.isInteger(id) && id > 0) set.add(id);
        }
        return set;
    }

    const memberShowcaseCache = new Map(); // youthId -> { showcase, avatarExtras, cachedAt }
    const SHOWCASE_CACHE_TTL_MS = 60 * 1000;

    async function loadMemberAvatar(youthId) {
        const row = await dbGet(
            db,
            `SELECT robe_color, hair_style, hair_color, skin_tone, accessory, extras_json, claims_json, updated_at
             FROM koinonia_avatars
             WHERE youth_id = ?`,
            [youthId]
        ).catch(async () => dbGet(
            db,
            `SELECT robe_color, hair_style, hair_color, skin_tone, accessory, updated_at
             FROM koinonia_avatars
             WHERE youth_id = ?`,
            [youthId]
        ).catch(() => null));
        const extras = sanitizeAvatarExtras(row && row.extras_json);
        return {
            row,
            avatar: sanitizeAvatarConfig(row, { strict: false }),
            extras,
            avatarExtras: {
                headwear: extras.headwear,
                backGear: extras.backGear,
                aura: extras.aura
            }
        };
    }

    async function getCachedMemberShowcase(youthId, auth = null, { forceRefresh = false, allowHideBadges = undefined } = {}) {
        const yId = Number(youthId);
        if (!Number.isInteger(yId) || yId <= 0) return { showcase: null, avatarExtras: { headwear: 'none', backGear: 'none', aura: 'none' } };
        const policyAllowsHide = typeof allowHideBadges === 'boolean'
            ? allowHideBadges
            : await loadAllowHideBadgesPolicy(db).catch(() => false);
        const nowMs = Date.now();
        const cached = memberShowcaseCache.get(yId);
        if (!forceRefresh && cached && cached.allowHideBadges === policyAllowsHide && (nowMs - cached.cachedAt) < SHOWCASE_CACHE_TTL_MS) {
            return cached;
        }
        const unlockState = await computeMemberUnlockState(db, yId, auth, { allowHideBadges: policyAllowsHide }).catch(() => null);
        const showcase = buildPublicShowcase(unlockState, { allowHideBadges: policyAllowsHide });
        const extras = (unlockState && unlockState.extras) || DEFAULT_AVATAR_EXTRAS;
        const entry = {
            showcase,
            allowHideBadges: policyAllowsHide,
            avatarExtras: {
                headwear: extras.headwear || 'none',
                backGear: extras.backGear || 'none',
                aura: extras.aura || 'none',
                regaliaIds: Array.isArray(showcase && showcase.regaliaIds) ? showcase.regaliaIds.slice(0, 6) : []
            },
            cachedAt: nowMs
        };
        if (memberShowcaseCache.size > 1000) {
            for (const [k, v] of memberShowcaseCache.entries()) {
                if (nowMs - v.cachedAt > SHOWCASE_CACHE_TTL_MS * 2) memberShowcaseCache.delete(k);
            }
        }
        memberShowcaseCache.set(yId, entry);
        return entry;
    }

    async function syncLivePresenceShowcasesForPolicy(allowHideBadges) {
        const policyFlag = Boolean(allowHideBadges);
        const refreshIds = [];
        for (const [yId, entry] of livePresenceMap.entries()) {
            if (!entry || !Number.isInteger(yId) || yId <= 0) continue;
            if (!entry.showcase || entry.showcase.allowHideBadges !== policyFlag) {
                refreshIds.push(yId);
            }
        }
        if (refreshIds.length === 0) return;
        await Promise.all(refreshIds.map(async (yId) => {
            const info = await getCachedMemberShowcase(yId, null, { forceRefresh: true, allowHideBadges: policyFlag }).catch(() => null);
            if (!info) return;
            const liveEntry = livePresenceMap.get(yId);
            if (liveEntry) {
                liveEntry.showcase = info.showcase;
                liveEntry.avatarExtras = info.avatarExtras;
            }
            const uEntry = unifiedPresenceMap.get(deriveMemberOpaqueKey('member', yId));
            if (uEntry) {
                uEntry.showcase = info.showcase;
                uEntry.avatarExtras = info.avatarExtras;
            }
        }));
    }

    function refreshLivePresenceShowcase(youthId, avatar, extras, showcase) {
        const yId = Number(youthId);
        const avatarExtras = {
            headwear: (extras && extras.headwear) || 'none',
            backGear: (extras && extras.backGear) || 'none',
            aura: (extras && extras.aura) || 'none',
            regaliaIds: Array.isArray(showcase && showcase.regaliaIds) ? showcase.regaliaIds.slice(0, 6) : []
        };
        const policyFlag = Boolean(showcase && showcase.allowHideBadges);
        memberShowcaseCache.set(yId, { showcase, allowHideBadges: policyFlag, avatarExtras, cachedAt: Date.now() });
        const existingPresence = livePresenceMap.get(yId);
        if (existingPresence) {
            if (avatar) existingPresence.avatar = { ...avatar };
            existingPresence.avatarExtras = { ...avatarExtras };
            existingPresence.showcase = showcase;
        }
        const memberActorKey = deriveMemberOpaqueKey('member', yId);
        const uEntry = unifiedPresenceMap.get(memberActorKey);
        if (uEntry) {
            if (avatar) uEntry.avatar = { ...avatar };
            uEntry.avatarExtras = { ...avatarExtras };
            uEntry.showcase = showcase;
            if (app.locals && app.locals.koinoniaPresenceHub && typeof app.locals.koinoniaPresenceHub.broadcastMove === 'function') {
                app.locals.koinoniaPresenceHub.broadcastMove(uEntry);
            }
        }
    }

    async function hydrateMissingPresenceAvatars() {
        const missingIds = [];
        for (const [id, entry] of livePresenceMap.entries()) {
            if (entry && !entry.avatar && Number.isInteger(id) && id > 0) {
                missingIds.push(id);
            }
        }
        if (missingIds.length === 0) return;

        const placeholders = missingIds.map(() => '?').join(', ');
        const rows = await dbAll(
            db,
            `SELECT youth_id, robe_color, hair_style, hair_color, skin_tone, accessory, extras_json
             FROM koinonia_avatars
             WHERE youth_id IN (${placeholders})`,
            missingIds
        ).catch(() => []);

        const byId = new Map();
        for (let i = 0; i < rows.length; i += 1) {
            const r = rows[i];
            const id = Number(r && r.youth_id);
            if (Number.isInteger(id) && id > 0) {
                const ex = sanitizeAvatarExtras(r && r.extras_json);
                byId.set(id, {
                    avatar: sanitizeAvatarConfig(r, { strict: false }),
                    avatarExtras: { headwear: ex.headwear, backGear: ex.backGear, aura: ex.aura }
                });
            }
        }
        for (let i = 0; i < missingIds.length; i += 1) {
            const id = missingIds[i];
            const entry = livePresenceMap.get(id);
            if (entry && !entry.avatar) {
                const hit = byId.get(id);
                entry.avatar = hit ? hit.avatar : { ...DEFAULT_AVATAR_CONFIG };
                if (!entry.avatarExtras) {
                    entry.avatarExtras = hit ? hit.avatarExtras : { headwear: 'none', backGear: 'none', aura: 'none' };
                }
            }
        }
    }

    async function loadMemberAffinityKeys(youthId) {
        const nowMs = Date.now();
        const cached = affinityCache.get(youthId);
        if (cached && nowMs - cached.cachedAt < AFFINITY_CACHE_TTL_MS) {
            return cached.groupKeys;
        }
        const keys = new Set();
        const tableSet = await getExistingTableSet(db);
        const gmTable = tableSet.has('small_group_members')
            ? 'small_group_members'
            : (tableSet.has('group_members') ? 'group_members' : null);
        if (gmTable) {
            const rows = await dbAll(
                db,
                `SELECT group_id FROM ${gmTable} WHERE youth_id = ?`,
                [youthId]
            ).catch(() => []);
            for (let i = 0; i < rows.length; i += 1) {
                const gid = Number(rows[i] && rows[i].group_id);
                if (gid > 0) keys.add(`sg:${gid}`);
            }
        }
        if (tableSet.has('small_groups')) {
            const sgCols = await getTableColumnSet(db, 'small_groups');
            const hasCoLeader = sgCols.has('co_leader_id');
            const ledRows = await dbAll(
                db,
                hasCoLeader
                    ? `SELECT id FROM small_groups WHERE leader_id = ? OR co_leader_id = ?`
                    : `SELECT id FROM small_groups WHERE leader_id = ?`,
                hasCoLeader ? [youthId, youthId] : [youthId]
            ).catch(() => []);
            for (let i = 0; i < ledRows.length; i += 1) {
                const gid = Number(ledRows[i] && ledRows[i].id);
                if (gid > 0) keys.add(`sg:${gid}`);
            }
        }
        if (tableSet.has('embercare_campfire_members')) {
            const cfRows = await dbAll(
                db,
                `SELECT session_id FROM embercare_campfire_members WHERE youth_id = ? ORDER BY session_id DESC LIMIT 10`,
                [youthId]
            ).catch(() => []);
            for (let i = 0; i < cfRows.length; i += 1) {
                const sid = Number(cfRows[i] && cfRows[i].session_id);
                if (sid > 0) keys.add(`cf:${sid}`);
            }
        }
        affinityCache.set(youthId, { groupKeys: keys, cachedAt: nowMs });
        return keys;
    }

    function hasSharedAffinity(setA, setB) {
        if (!setA || !setB || setA.size === 0 || setB.size === 0) return false;
        for (const k of setA) {
            if (setB.has(k)) return true;
        }
        return false;
    }

    function buildLivePresenceSnapshot(viewerYouthId, viewerIncognito, viewerAffinitySet, incognitoSet) {
        const nowMs = Date.now();
        pruneLivePresence(nowMs);

        // Strictly omit ALL incognito members from visible presence & totalOnline count
        const visibleRaw = [];
        const seenActorKeys = new Set();
        for (const [id, entry] of livePresenceMap.entries()) {
            if (incognitoSet && incognitoSet.has(id)) {
                livePresenceMap.delete(id);
                unifiedPresenceMap.delete(deriveMemberOpaqueKey('member', id));
                continue;
            }
            const actorKey = entry.actorKey || deriveMemberOpaqueKey('member', id);
            seenActorKeys.add(actorKey);
            const affinity = id !== viewerYouthId && hasSharedAffinity(viewerAffinitySet, entry.affinityKeys);
            visibleRaw.push({
                entry: { ...entry, actorKey, badgeKind: 'member' },
                isSelf: id === viewerYouthId,
                hasAffinity: affinity
            });
        }

        // v191 — Merge active public Guests (and any member who updated via public endpoint) from shared unified map
        for (const uEntry of unifiedPresenceMap.values()) {
            if (!uEntry || !uEntry.actorKey || seenActorKeys.has(uEntry.actorKey)) continue;
            if (uEntry.badgeKind === 'member' && uEntry.youthId && incognitoSet && incognitoSet.has(Number(uEntry.youthId))) {
                unifiedPresenceMap.delete(uEntry.actorKey);
                continue;
            }
            const seatVal = Number.isInteger(uEntry.seat) ? uEntry.seat : null;
            const seatCoords = computeDefaultSeatCoords(seatVal !== null ? seatVal : 0);
            const isGuest = uEntry.badgeKind !== 'member';
            const parsedYouthId = !isGuest && Number(uEntry.youthId) > 0 ? Number(uEntry.youthId) : null;
            const isSelfEntry = !isGuest && parsedYouthId !== null && parsedYouthId === viewerYouthId;
            seenActorKeys.add(uEntry.actorKey);
            visibleRaw.push({
                entry: {
                    actorKey: uEntry.actorKey,
                    youthId: parsedYouthId,
                    firstName: formatSafePresenceFirstName(uEntry.displayName || 'Guest'),
                    displayName: formatSafePresenceFirstName(uEntry.displayName || 'Guest'),
                    x: Number.isFinite(Number(uEntry.x)) ? Number(uEntry.x) : seatCoords.x,
                    z: Number.isFinite(Number(uEntry.z)) ? Number(uEntry.z) : seatCoords.z,
                    facingY: Number.isFinite(Number(uEntry.heading)) ? Number(uEntry.heading) : seatCoords.facingY,
                    seatIndex: seatVal,
                    state: uEntry.state || (seatVal !== null ? 'seated' : 'standing'),
                    colorIndex: Math.abs(parseInt(String(uEntry.actorKey).slice(0, 6), 16) || 1) % INNER_CAMPFIRE_SEAT_COUNT,
                    lanternLevel: 1,
                    emote: uEntry.emote || null,
                    badgeKind: isGuest ? 'guest' : 'member',
                    avatar: sanitizeAvatarConfig(uEntry.avatar, { strict: false }),
                    avatarExtras: uEntry.avatarExtras || { headwear: 'none', backGear: 'none', aura: 'none' },
                    showcase: uEntry.showcase || null,
                    updatedAt: Number(uEntry.lastSeenMs || uEntry.updatedAt) || nowMs
                },
                isSelf: isSelfEntry,
                hasAffinity: false
            });
        }

        const totalOnline = visibleRaw.length;

        // Sort priority: viewer first (if visible), then Fire Circle / Campfire affinity, then explicit seat choice, then most recent activity
        visibleRaw.sort((a, b) => {
            if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
            if (a.hasAffinity !== b.hasAffinity) return a.hasAffinity ? -1 : 1;
            const aSeated = a.entry.seatIndex !== null ? 1 : 0;
            const bSeated = b.entry.seatIndex !== null ? 1 : 0;
            if (aSeated !== bSeated) return bSeated - aSeated;
            return b.entry.updatedAt - a.entry.updatedAt;
        });

        const cappedVisible = visibleRaw.slice(0, MAX_VISIBLE_PRESENCE);

        // Allocate up to 12 inner circle slots (0..11), respecting chosen seats first
        const occupiedSeats = new Set();
        const innerAssigned = new Map(); // actorKey -> assignedSeatIndex (0..11)
        const innerMembers = [];
        const remainingForInner = [];

        // Pass 1: honor explicit seat choices (0..11) for up to 12 members
        for (let i = 0; i < cappedVisible.length && innerMembers.length < INNER_CAMPFIRE_SEAT_COUNT; i += 1) {
            const item = cappedVisible[i];
            const reqSeat = item.entry.seatIndex;
            if (Number.isInteger(reqSeat) && reqSeat >= 0 && reqSeat < INNER_CAMPFIRE_SEAT_COUNT && !occupiedSeats.has(reqSeat)) {
                occupiedSeats.add(reqSeat);
                innerAssigned.set(item.entry.actorKey, reqSeat);
                innerMembers.push(item);
            } else {
                remainingForInner.push(item);
            }
        }

        // Pass 2: fill remaining inner 12 seats by affinity / recency
        const claimNextFreeSeat = () => {
            for (let s = 0; s < INNER_CAMPFIRE_SEAT_COUNT; s += 1) {
                if (!occupiedSeats.has(s)) {
                    occupiedSeats.add(s);
                    return s;
                }
            }
            return null;
        };

        const overflowItems = [];
        for (let i = 0; i < remainingForInner.length; i += 1) {
            const item = remainingForInner[i];
            if (innerMembers.length < INNER_CAMPFIRE_SEAT_COUNT) {
                const freeSeat = claimNextFreeSeat();
                innerAssigned.set(item.entry.actorKey, freeSeat);
                innerMembers.push(item);
            } else {
                overflowItems.push(item);
            }
        }

        const serializeMember = (item, ring) => {
            const e = item.entry;
            const assignedSeat = ring === 'inner'
                ? (innerAssigned.has(e.actorKey) ? innerAssigned.get(e.actorKey) : null)
                : null;
            return {
                actorKey: e.actorKey,
                youthId: e.youthId != null ? e.youthId : null,
                firstName: e.firstName,
                displayName: e.displayName || e.firstName,
                x: e.x,
                z: e.z,
                facingY: e.facingY,
                heading: e.facingY,
                seat: e.seatIndex,
                seatIndex: e.seatIndex,
                assignedSeatIndex: assignedSeat,
                state: e.state,
                colorIndex: e.colorIndex,
                lanternLevel: e.lanternLevel,
                emote: e.emote || null,
                badgeKind: e.badgeKind || 'member',
                hasAffinity: item.hasAffinity,
                isSelf: item.isSelf,
                lastSeenMs: e.updatedAt,
                ring,
                avatar: sanitizeAvatarConfig(e.avatar, { strict: false }),
                avatarExtras: {
                    headwear: (e.avatarExtras && e.avatarExtras.headwear) || 'none',
                    backGear: (e.avatarExtras && e.avatarExtras.backGear) || 'none',
                    aura: (e.avatarExtras && e.avatarExtras.aura) || 'none',
                    regaliaIds: Array.isArray(e.showcase && e.showcase.regaliaIds)
                        ? e.showcase.regaliaIds.slice(0, 6)
                        : (Array.isArray(e.avatarExtras && e.avatarExtras.regaliaIds) ? e.avatarExtras.regaliaIds.slice(0, 6) : [])
                },
                showcase: e.showcase || null
            };
        };

        const innerCircle = innerMembers.map((item) => serializeMember(item, 'inner'));
        const outerAll = overflowItems.map((item) => serializeMember(item, 'outer'));
        const outerCrowd = outerAll.slice(0, MAX_OUTER_CROWD_DISPLAY);
        const members = [...innerCircle, ...outerAll].slice(0, MAX_VISIBLE_PRESENCE);
        const visitors = members.filter((m) => !m.isSelf);
        const viewerActorKey = viewerYouthId ? deriveMemberOpaqueKey('member', viewerYouthId) : null;
        const liveInbox = getLiveInboxSnapshot(app.locals, viewerActorKey);

        return {
            ok: true,
            incognito: Boolean(viewerIncognito),
            seatCount: INNER_CAMPFIRE_SEAT_COUNT,
            totalOnline,
            onlineCount: totalOnline,
            visibleCount: members.length,
            innerCircle,
            outerCrowd,
            roster: members,
            members,
            visitors,
            incomingNotifications: liveInbox.incomingNotifications,
            unreadNotificationsCount: liveInbox.unreadNotificationsCount
        };
    }

    if (app.locals && typeof app.locals === 'object') {
        app.locals.koinoniaPresence = {
            map: livePresenceMap,
            unifiedMap: unifiedPresenceMap,
            remove(youthId) {
                const id = Number(youthId);
                if (Number.isFinite(id)) {
                    livePresenceMap.delete(id);
                    unifiedPresenceMap.delete(deriveMemberOpaqueKey('member', id));
                }
            },
            clear() {
                livePresenceMap.clear();
                unifiedPresenceMap.clear();
                affinityCache.clear();
                fellowshipSparkCooldowns.clear();
            },
            prune: pruneLivePresence,
            mirrorFromLegacy({ youthId, firstName, lanternLevel, angle }) {
                const id = Number(youthId);
                if (!Number.isInteger(id) || id <= 0) return;
                const existing = livePresenceMap.get(id);
                const safeSeat = existing ? existing.seatIndex : (id % INNER_CAMPFIRE_SEAT_COUNT);
                const coords = existing
                    ? { x: existing.x, z: existing.z, facingY: existing.facingY }
                    : computeDefaultSeatCoords(safeSeat !== null ? safeSeat : 0);
                livePresenceMap.set(id, {
                    youthId: id,
                    firstName: formatSafePresenceFirstName(firstName),
                    x: coords.x,
                    z: coords.z,
                    facingY: existing ? existing.facingY : normalizePresenceFacing(angle, coords.facingY),
                    seatIndex: safeSeat,
                    state: existing ? existing.state : 'seated',
                    colorIndex: Math.abs(id) % INNER_CAMPFIRE_SEAT_COUNT,
                    lanternLevel: Math.max(1, Math.min(5, Math.floor(Number(lanternLevel) || 1))),
                    affinityKeys: existing ? existing.affinityKeys : new Set(),
                    avatar: existing && existing.avatar ? existing.avatar : null,
                    updatedAt: Date.now()
                });
            }
        };
    }

    function checkHeartbeatRateLimit(youthId) {
        const nowMs = Date.now();
        let timestamps = heartbeatRateBuckets.get(youthId);
        if (!Array.isArray(timestamps)) {
            timestamps = [];
        }
        const cutoff = nowMs - HEARTBEAT_RATE_WINDOW_MS;
        const recent = timestamps.filter((ts) => ts >= cutoff);
        if (recent.length >= HEARTBEAT_RATE_MAX_REQUESTS) {
            heartbeatRateBuckets.set(youthId, recent);
            return false;
        }
        recent.push(nowMs);
        heartbeatRateBuckets.set(youthId, recent);
        if (heartbeatRateBuckets.size > 2000) {
            for (const [k, list] of heartbeatRateBuckets.entries()) {
                if (!list.length || list[list.length - 1] < cutoff) {
                    heartbeatRateBuckets.delete(k);
                }
            }
        }
        return true;
    }

    async function loadScreenTimeForMember(youthId, auth, nowTs) {
        const dateKey = getManilaDateKey();
        const settingsRow = await ensureScreenTimeSettingsRow(db, nowTs);
        const playRow = await dbGet(
            db,
            `SELECT active_seconds, last_heartbeat_at FROM koinonia_daily_playtime WHERE youth_id = ? AND play_date = ?`,
            [youthId, dateKey]
        );
        const usedSeconds = Number(playRow && playRow.active_seconds) || 0;
        const screenTime = computeScreenTimeState(settingsRow, usedSeconds, {
            playDate: dateKey,
            canManageSettings: canManageKoinoniaSettings(auth)
        });
        return { settingsRow, screenTime };
    }

    async function buildMemberMirrorSnapshot(youthId, auth) {
        const nowTs = getNowTs();
        const dateKey = getManilaDateKey();
        const tableSet = await getExistingTableSet(db);

        // 1. Identity (strictly non-PII columns ONLY)
        const youthCols = await getTableColumnSet(db, 'youth');
        const hasAccountTier = youthCols.has('account_tier');
        const memberRow = await dbGet(
            db,
            hasAccountTier
                ? `SELECT id, name, account_tier FROM youth WHERE id = ?`
                : `SELECT id, name FROM youth WHERE id = ?`,
            [youthId]
        );
        if (!memberRow) {
            return null;
        }

        const displayName = String(memberRow.name || 'FOG Guardian').trim() || 'FOG Guardian';
        const firstName = extractFirstName(displayName);
        const accountTier = hasAccountTier && memberRow.account_tier
            ? String(memberRow.account_tier)
            : 'Member';

        let lifePoints = 0;
        if (tableSet.has('gamification_points')) {
            const lpRow = await dbGet(
                db,
                `SELECT COALESCE(points, 0) AS points FROM gamification_points WHERE youth_id = ?`,
                [youthId]
            ).catch(() => null);
            lifePoints = Number(lpRow && lpRow.points) || 0;
        }

        // 1b. Sanctuary Profile Streak & Alpha Youth Chapter Progress (non-PII)
        const profileMeta = { streakDays: 0, livingWater: 0, lanternLevel: 1 };
        if (tableSet.has('ember_haven_profiles')) {
            const profRow = await dbGet(
                db,
                `SELECT streak_days, living_water, lantern_level FROM ember_haven_profiles WHERE youth_id = ?`,
                [youthId]
            ).catch(() => null);
            if (profRow) {
                profileMeta.streakDays = Number(profRow.streak_days) || 0;
                profileMeta.livingWater = Number(profRow.living_water) || 0;
                profileMeta.lanternLevel = Number(profRow.lantern_level) || 1;
            }
        }

        const alphaProgress = { unlockedRelicsCount: 0, session6Done: false, session7Done: false };
        if (tableSet.has('ember_haven_chapter_progress')) {
            const chRows = await dbAll(
                db,
                `SELECT session_number, relic_unlocked, completed_before, completed_after
                 FROM ember_haven_chapter_progress
                 WHERE youth_id = ?`,
                [youthId]
            ).catch(() => []);
            for (let i = 0; i < chRows.length; i += 1) {
                const r = chRows[i];
                const sessNum = Number(r.session_number);
                const unlocked = Boolean(Number(r.relic_unlocked));
                const done = unlocked || Boolean(Number(r.completed_before)) || Boolean(Number(r.completed_after));
                if (unlocked) alphaProgress.unlockedRelicsCount += 1;
                if (sessNum === 6 && done) alphaProgress.session6Done = true;
                if (sessNum === 7 && done) alphaProgress.session7Done = true;
            }
        }

        // 2. Attendance, Pre-Registrations, Early Bird Seal, Sites, Hangouts, Outreach & Upcoming Events
        let totalEventsAttended = 0;
        let preRegCount = 0;
        let preRegAttendedCount = 0;
        let uniqueSitesAttended = 0;
        let eventOutreachCount = 0;
        let hangoutCount = 0;
        const preRegEventIds = new Set();
        const upcomingEvents = [];

        if (tableSet.has('attendance')) {
            const attCountRow = await dbGet(
                db,
                `SELECT COUNT(DISTINCT event_id) AS cnt FROM attendance WHERE youth_id = ?`,
                [youthId]
            ).catch(() => null);
            totalEventsAttended = Number(attCountRow && attCountRow.cnt) || 0;

            if (tableSet.has('events')) {
                const eventCols = await getTableColumnSet(db, 'events');
                const hasSiteId = eventCols.has('site_id');
                const attendedEvents = await dbAll(
                    db,
                    hasSiteId
                        ? `SELECT DISTINCT e.id, e.name, e.venue, e.site_id
                           FROM attendance a
                           JOIN events e ON e.id = a.event_id
                           WHERE a.youth_id = ?`
                        : `SELECT DISTINCT e.id, e.name, e.venue
                           FROM attendance a
                           JOIN events e ON e.id = a.event_id
                           WHERE a.youth_id = ?`,
                    [youthId]
                ).catch(() => []);

                const siteIds = new Set();
                for (let i = 0; i < attendedEvents.length; i += 1) {
                    const ev = attendedEvents[i];
                    if (hasSiteId && ev.site_id != null && Number(ev.site_id) > 0) {
                        siteIds.add(Number(ev.site_id));
                    }
                    const combined = `${ev.name || ''} ${ev.venue || ''}`;
                    if (OUTREACH_KEYWORD_PATTERN.test(combined)) {
                        eventOutreachCount += 1;
                    }
                    if (HANGOUT_KEYWORD_PATTERN.test(combined)) {
                        hangoutCount += 1;
                    }
                }
                uniqueSitesAttended = siteIds.size;
            }
        }

        if (tableSet.has('pre_registrations')) {
            const prRows = await dbAll(
                db,
                `SELECT DISTINCT event_id FROM pre_registrations WHERE youth_id = ?`,
                [youthId]
            ).catch(() => []);
            for (let i = 0; i < prRows.length; i += 1) {
                const eid = Number(prRows[i].event_id);
                if (eid > 0) preRegEventIds.add(eid);
            }
            preRegCount = preRegEventIds.size;

            if (tableSet.has('attendance')) {
                const prAttRow = await dbGet(
                    db,
                    `SELECT COUNT(DISTINCT pr.event_id) AS cnt
                     FROM pre_registrations pr
                     JOIN attendance a ON a.event_id = pr.event_id AND a.youth_id = pr.youth_id
                     WHERE pr.youth_id = ?`,
                    [youthId]
                ).catch(() => null);
                preRegAttendedCount = Number(prAttRow && prAttRow.cnt) || 0;
            }
        }

        if (tableSet.has('events')) {
            const evCols = await getTableColumnSet(db, 'events');
            const dateCol = evCols.has('event_date') ? 'event_date' : (evCols.has('date') ? 'date' : null);
            if (dateCol) {
                const hasVenue = evCols.has('venue');
                const upRows = await dbAll(
                    db,
                    `SELECT id, name, ${dateCol} AS ev_date${hasVenue ? ', venue' : ''}
                     FROM events
                     WHERE ${dateCol} >= ?
                     ORDER BY ${dateCol} ASC, id ASC
                     LIMIT 20`,
                    [dateKey]
                ).catch(() => []);
                for (let i = 0; i < upRows.length; i += 1) {
                    const r = upRows[i];
                    const id = Number(r.id);
                    upcomingEvents.push({
                        id,
                        title: String(r.name || 'Upcoming Gathering').trim(),
                        date: String(r.ev_date || '').slice(0, 10),
                        venue: hasVenue && r.venue ? String(r.venue).trim() : '',
                        isPreRegistered: preRegEventIds.has(id)
                    });
                }
            }
        }

        const hasUpcomingPreReg = upcomingEvents.some((ev) => ev.isPreRegistered);
        const preRegRate = totalEventsAttended > 0
            ? Math.min(100, Math.round((preRegAttendedCount / totalEventsAttended) * 100))
            : 0;
        const earlyBirdSeal = Boolean(preRegCount >= 2 || preRegRate >= 50);
        const lushnessTier = computeLushnessTier(totalEventsAttended);

        // 3. Fire Circle Belonging vs. Active/Retired Campfires
        const fireCircleMap = new Map();
        const activeCampfires = [];
        const pastCampfireMemories = [];

        const groupMemberTable = tableSet.has('small_group_members')
            ? 'small_group_members'
            : (tableSet.has('group_members') ? 'group_members' : null);

        if (tableSet.has('small_groups')) {
            const sgCols = await getTableColumnSet(db, 'small_groups');
            const hasGroupType = sgCols.has('group_type');
            const hasCoLeader = sgCols.has('co_leader_id');
            const hasCreatedAt = sgCols.has('created_at');

            const typeSelect = hasGroupType ? 'g.group_type' : `'fire_circle' AS group_type`;
            const coLeaderWhere = hasCoLeader ? ' OR g.co_leader_id = ?' : '';
            const coLeaderParams = hasCoLeader ? [youthId] : [];
            const createdSelect = hasCreatedAt ? 'g.created_at' : 'NULL AS created_at';

            const ledGroups = await dbAll(
                db,
                `SELECT g.id, g.name, ${typeSelect}, g.leader_id,
                        ${hasCoLeader ? 'g.co_leader_id' : 'NULL AS co_leader_id'},
                        ${createdSelect}
                 FROM small_groups g
                 WHERE g.leader_id = ?${coLeaderWhere}`,
                [youthId, ...coLeaderParams]
            ).catch(() => []);

            let memberGroups = [];
            if (groupMemberTable) {
                const gmCols = await getTableColumnSet(db, groupMemberTable);
                const hasStatus = gmCols.has('status');
                const hasRole = gmCols.has('role');
                const statusFilter = hasStatus
                    ? `AND (m.status IS NULL OR LOWER(m.status) IN ('approved', 'active'))`
                    : '';
                const roleSelect = hasRole ? `COALESCE(m.role, 'Member') AS member_role` : `'Member' AS member_role`;
                memberGroups = await dbAll(
                    db,
                    `SELECT g.id, g.name, ${typeSelect}, g.leader_id,
                            ${hasCoLeader ? 'g.co_leader_id' : 'NULL AS co_leader_id'},
                            ${createdSelect}, ${roleSelect}
                     FROM ${groupMemberTable} m
                     JOIN small_groups g ON g.id = m.group_id
                     WHERE m.youth_id = ? ${statusFilter}`,
                    [youthId]
                ).catch(() => []);
            }

            const combinedGroups = new Map();
            for (let i = 0; i < memberGroups.length; i += 1) {
                const g = memberGroups[i];
                combinedGroups.set(Number(g.id), {
                    id: Number(g.id),
                    name: String(g.name || 'Small Group').trim(),
                    groupType: String(g.group_type || '').trim().toLowerCase(),
                    role: String(g.member_role || 'Member').trim() || 'Member',
                    createdAt: g.created_at || null
                });
            }
            for (let i = 0; i < ledGroups.length; i += 1) {
                const g = ledGroups[i];
                const role = Number(g.leader_id) === youthId ? 'Leader' : 'Co-Leader';
                combinedGroups.set(Number(g.id), {
                    id: Number(g.id),
                    name: String(g.name || 'Small Group').trim(),
                    groupType: String(g.group_type || '').trim().toLowerCase(),
                    role,
                    createdAt: g.created_at || null
                });
            }

            for (const grp of combinedGroups.values()) {
                const isFireCircle = grp.groupType === 'fire_circle'
                    || grp.groupType === 'fire circle'
                    || grp.groupType === 'core'
                    || grp.groupType === 'discipleship'
                    || (!grp.groupType && /fire\s*circle/i.test(grp.name));
                if (isFireCircle) {
                    fireCircleMap.set(grp.id, {
                        id: grp.id,
                        name: grp.name,
                        role: grp.role
                    });
                } else if (grp.groupType === 'campfire' || /campfire/i.test(grp.name)) {
                    const createdKey = extractDateKeyFromTimestamp(grp.createdAt);
                    const ageDays = createdKey ? computeDaysBetweenDateKeys(createdKey, dateKey) : 0;
                    const entry = {
                        id: `sg-${grp.id}`,
                        title: grp.name,
                        date: createdKey || dateKey,
                        role: grp.role,
                        source: 'small_group'
                    };
                    if (ageDays !== null && ageDays > 21) {
                        pastCampfireMemories.push({
                            ...entry,
                            memoryStoneLabel: `Memory Ember · ${grp.name}`
                        });
                    } else {
                        activeCampfires.push(entry);
                    }
                }
            }
        }

        // EmberCare Campfire Sessions (recent <= 21 days vs retired > 21 days Memory Ember Stones)
        if (tableSet.has('embercare_campfire_sessions')) {
            const cfSessionCols = await getTableColumnSet(db, 'embercare_campfire_sessions');
            const hasCoFac = cfSessionCols.has('co_facilitator_youth_id');
            const hasMembersTable = tableSet.has('embercare_campfire_members');

            let cfRows = [];
            if (hasMembersTable) {
                cfRows = await dbAll(
                    db,
                    `SELECT DISTINCT s.id, s.title, s.session_date, s.facilitator_youth_id,
                            ${hasCoFac ? 's.co_facilitator_youth_id' : 'NULL AS co_facilitator_youth_id'}
                     FROM embercare_campfire_sessions s
                     LEFT JOIN embercare_campfire_members cm ON cm.session_id = s.id AND cm.youth_id = ?
                     WHERE cm.youth_id = ?
                        OR s.facilitator_youth_id = ?
                        ${hasCoFac ? 'OR s.co_facilitator_youth_id = ?' : ''}
                     ORDER BY s.session_date DESC, s.id DESC
                     LIMIT 50`,
                    hasCoFac ? [youthId, youthId, youthId, youthId] : [youthId, youthId, youthId]
                ).catch(() => []);
            } else {
                cfRows = await dbAll(
                    db,
                    `SELECT id, title, session_date, facilitator_youth_id,
                            ${hasCoFac ? 'co_facilitator_youth_id' : 'NULL AS co_facilitator_youth_id'}
                     FROM embercare_campfire_sessions
                     WHERE facilitator_youth_id = ?
                        ${hasCoFac ? 'OR co_facilitator_youth_id = ?' : ''}
                     ORDER BY session_date DESC, id DESC
                     LIMIT 50`,
                    hasCoFac ? [youthId, youthId] : [youthId]
                ).catch(() => []);
            }

            for (let i = 0; i < cfRows.length; i += 1) {
                const row = cfRows[i];
                const sessionDateKey = extractDateKeyFromTimestamp(row.session_date);
                const ageDays = sessionDateKey ? computeDaysBetweenDateKeys(sessionDateKey, dateKey) : 0;
                const role = Number(row.facilitator_youth_id) === youthId
                    ? 'Facilitator'
                    : (Number(row.co_facilitator_youth_id) === youthId ? 'Co-Facilitator' : 'Participant');
                const title = String(row.title || 'Campfire Circle').trim();
                const item = {
                    id: `cf-${row.id}`,
                    title,
                    date: sessionDateKey || String(row.session_date || ''),
                    role,
                    source: 'campfire_session'
                };
                if (ageDays !== null && ageDays > 21) {
                    pastCampfireMemories.push({
                        ...item,
                        memoryStoneLabel: `Memory Ember · ${title}`
                    });
                } else {
                    activeCampfires.push(item);
                }
            }
        }

        const fireCircleGroups = Array.from(fireCircleMap.values());
        const hasFireCircle = fireCircleGroups.length > 0;
        const fireCircle = {
            hasFireCircle,
            groups: fireCircleGroups,
            isGoalMet: hasFireCircle,
            guidanceCopy: hasFireCircle
                ? 'You are rooted in a Fire Circle — your community hearth glows warmly on your island.'
                : 'A Fire Circle is our shared home for lasting friendship and accompaniment. Whenever you are ready—honoring your season and schedule—we would love to welcome you into one.'
        };

        const campfires = {
            activeCampfires,
            pastCampfireMemories,
            memoryNote: CAMPFIRE_MEMORY_NOTE
        };

        // 4. Ministries (Explicitly Optional Calling — ZERO restricted_notes or private intent)
        const activeMinistries = [];
        if (tableSet.has('ministry_members') && tableSet.has('ministries')) {
            const mmCols = await getTableColumnSet(db, 'ministry_members');
            const hasStatusCol = mmCols.has('status');
            const hasSubRoleCol = mmCols.has('sub_role');
            const minRows = await dbAll(
                db,
                `SELECT m.name AS ministry_name,
                        mm.role,
                        ${hasSubRoleCol ? 'mm.sub_role' : 'NULL AS sub_role'},
                        ${hasStatusCol ? 'mm.status' : 'NULL AS status'}
                 FROM ministry_members mm
                 JOIN ministries m ON m.id = mm.ministry_id
                 WHERE mm.youth_id = ?
                 ORDER BY m.name ASC`,
                [youthId]
            ).catch(() => []);

            for (let i = 0; i < minRows.length; i += 1) {
                const row = minRows[i];
                const roleStr = String(row.role || 'Member').trim();
                const subRoleStr = String(row.sub_role || '').trim();
                const explicitStatus = String(row.status || '').trim();
                const isProb = /probation|trial|discern/i.test(`${explicitStatus} ${roleStr} ${subRoleStr}`);
                const statusLabel = explicitStatus || (isProb ? 'Probation' : 'Active');
                activeMinistries.push({
                    name: String(row.ministry_name || 'Ministry').trim(),
                    role: roleStr || 'Member',
                    status: statusLabel
                });
            }
        }

        const isProbation = activeMinistries.some((m) => /probation|trial|discern/i.test(`${m.status} ${m.role}`));
        const isActiveServant = activeMinistries.some((m) => !/probation|trial|discern|pending|inactive/i.test(`${m.status} ${m.role}`));
        const ministries = {
            isOptionalNote: MINISTRY_OPTIONAL_NOTE,
            activeMinistries,
            isProbation,
            isActiveServant
        };

        // 5. Event Service Roles (aggregated visual badges)
        let totalShiftsServed = 0;
        const badgeCounts = new Map();
        if (tableSet.has('event_roles')) {
            const roleRows = await dbAll(
                db,
                `SELECT role_name FROM event_roles WHERE youth_id = ?`,
                [youthId]
            ).catch(() => []);
            totalShiftsServed = roleRows.length;
            for (let i = 0; i < roleRows.length; i += 1) {
                const cat = classifyServiceRole(roleRows[i].role_name);
                const prev = badgeCounts.get(cat.key) || { key: cat.key, label: cat.label, icon: cat.icon, count: 0 };
                prev.count += 1;
                badgeCounts.set(cat.key, prev);
            }
        }
        const serviceRoles = {
            totalShiftsServed,
            badges: Array.from(badgeCounts.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
        };

        // 6. FOG Equip Training
        let completedModules = 0;
        let isCertifiedFacilitator = false;

        const equipProgressTable = tableSet.has('equip_module_progress')
            ? 'equip_module_progress'
            : (tableSet.has('fog_equip_progress') ? 'fog_equip_progress' : null);
        if (equipProgressTable) {
            const epCols = await getTableColumnSet(db, equipProgressTable);
            const completeFilter = epCols.has('completed_at')
                ? `completed_at IS NOT NULL`
                : (epCols.has('completed') ? `completed = 1` : '1 = 1');
            const epRow = await dbGet(
                db,
                `SELECT COUNT(*) AS cnt FROM ${equipProgressTable} WHERE youth_id = ? AND ${completeFilter}`,
                [youthId]
            ).catch(() => null);
            completedModules = Number(epRow && epRow.cnt) || 0;
        }

        const equipEnrollTable = tableSet.has('equip_enrollments')
            ? 'equip_enrollments'
            : (tableSet.has('fog_equip_enrollments') ? 'fog_equip_enrollments' : null);
        if (equipEnrollTable) {
            const eeCols = await getTableColumnSet(db, equipEnrollTable);
            const certParts = [];
            if (eeCols.has('certified_at')) certParts.push(`certified_at IS NOT NULL`);
            if (eeCols.has('status')) certParts.push(`LOWER(status) = 'certified'`);
            if (certParts.length > 0) {
                const certRow = await dbGet(
                    db,
                    `SELECT COUNT(*) AS cnt FROM ${equipEnrollTable} WHERE youth_id = ? AND (${certParts.join(' OR ')})`,
                    [youthId]
                ).catch(() => null);
                isCertifiedFacilitator = Number(certRow && certRow.cnt) > 0;
            }
        }

        const equipTraining = {
            completedModules,
            isCertifiedFacilitator
        };

        // 7. External Activities (self-scoped) & Dynamic Categories
        const categoryRows = await dbAll(
            db,
            `SELECT id, slug, name, group_key, icon, is_external, is_active, sort_order
             FROM koinonia_activity_categories
             WHERE is_active = 1
             ORDER BY sort_order ASC, id ASC`
        );
        const categories = categoryRows.map(serializeCategoryRow);

        const externalRows = await dbAll(
            db,
            `SELECT ea.id, ea.category_slug, ea.title, ea.organization, ea.activity_date,
                    ea.participation_role, ea.note, ea.verified_at, ea.created_at,
                    c.name AS category_name, c.icon AS category_icon
             FROM koinonia_external_activities ea
             LEFT JOIN koinonia_activity_categories c ON c.slug = ea.category_slug
             WHERE ea.youth_id = ?
             ORDER BY ea.activity_date DESC, ea.id DESC
             LIMIT 50`,
            [youthId]
        );
        const externalItems = externalRows.map(serializeExternalActivityRow);
        const externalServedCount = externalItems.filter((item) => item.participationRole === 'served').length;
        const externalVerifiedCount = externalItems.filter((item) => item.isVerified).length;
        for (let i = 0; i < externalItems.length; i += 1) {
            if (HANGOUT_KEYWORD_PATTERN.test(`${externalItems[i].title} ${externalItems[i].categorySlug}`)) {
                hangoutCount += 1;
            }
        }

        const outreachCount = eventOutreachCount + externalItems.length;

        const attendance = {
            totalEventsAttended,
            preRegCount,
            preRegAttendedCount,
            preRegRate,
            earlyBirdSeal,
            lushnessTier,
            uniqueSitesAttended,
            outreachCount
        };

        const externalActivities = {
            totalCount: externalItems.length,
            servedCount: externalServedCount,
            attendedCount: externalItems.length - externalServedCount,
            verifiedCount: externalVerifiedCount,
            items: externalItems
        };

        // 8. Derived 7-Phase Growth Milestone (Encouragement only — NEVER a holiness score)
        let derivedPhase = 1;
        if (hasFireCircle || totalEventsAttended >= 2 || activeCampfires.length + pastCampfireMemories.length >= 1) {
            derivedPhase = Math.max(derivedPhase, 2);
        }
        if (earlyBirdSeal || totalEventsAttended >= 4 || /committed/i.test(accountTier)) {
            derivedPhase = Math.max(derivedPhase, 3);
        }
        if (totalShiftsServed >= 1 || activeMinistries.length >= 1) {
            derivedPhase = Math.max(derivedPhase, 4);
        }
        if (completedModules >= 1 || isCertifiedFacilitator) {
            derivedPhase = Math.max(derivedPhase, 5);
        }
        if (isActiveServant || totalShiftsServed >= 3) {
            derivedPhase = Math.max(derivedPhase, 6);
        }
        if (outreachCount >= 1 || externalServedCount >= 1 || (isCertifiedFacilitator && hasFireCircle)) {
            derivedPhase = Math.max(derivedPhase, 7);
        }

        if (tableSet.has('growth_phase_progress') && tableSet.has('growth_journey_phases')) {
            const gpRow = await dbGet(
                db,
                `SELECT COUNT(*) AS completed_cnt
                 FROM growth_phase_progress
                 WHERE youth_id = ? AND LOWER(COALESCE(status, '')) = 'completed'`,
                [youthId]
            ).catch(() => null);
            const completedPhases = Number(gpRow && gpRow.completed_cnt) || 0;
            if (completedPhases > 0) {
                derivedPhase = Math.max(derivedPhase, Math.min(7, completedPhases + 1));
            }
        }

        const phaseInfo = GROWTH_PHASES[Math.max(0, Math.min(6, derivedPhase - 1))];
        const growthJourney = {
            phaseNumber: phaseInfo.phaseNumber,
            phaseName: phaseInfo.name,
            phases: GROWTH_PHASES,
            pastoralDisclaimer: PASTORAL_DISCLAIMER
        };

        // 9. Actionable "How to Grow & Unlock" Next Steps (2–4 items)
        const nextSteps = [];
        if (!hasFireCircle) {
            nextSteps.push({
                id: 'join_fire_circle',
                title: 'Join or Connect with a Fire Circle',
                description: 'Find a warm small group for lasting friendship and light up your island Fire Circle Hearth.',
                icon: '⭕',
                targetTab: 'groups',
                actionLabel: 'Explore Groups'
            });
        }
        if (!earlyBirdSeal) {
            nextSteps.push({
                id: 'prereg_gathering',
                title: 'Pre-Register for Next Gathering (Early Bird Seal)',
                description: 'Pre-register ahead of time to help hospitality teams prepare and raise your golden Early Bird Pennant.',
                icon: '📅',
                targetTab: 'events',
                actionLabel: 'Browse Events'
            });
        }
        nextSteps.push({
            id: 'alpha_journey',
            title: 'Explore Alpha Youth 10-Session Companion',
            description: 'Play pressure-free 3D story chapters before or after sessions to illuminate your Sanctuary Relic ring.',
            icon: '🧭',
            targetTab: 'alpha_journey',
            actionLabel: 'Open 10-Session Journey'
        });
        if (completedModules === 0 && nextSteps.length < 4) {
            nextSteps.push({
                id: 'fog_equip',
                title: 'Start a FOG Equip Formation Module',
                description: 'Build confidence through self-paced leadership and facilitator training at your own rhythm.',
                icon: '🎓',
                targetTab: 'fog_equip',
                actionLabel: 'Open FOG Equip'
            });
        }
        if (nextSteps.length < 4) {
            nextSteps.push({
                id: 'external_log',
                title: 'Log an External Youth Event or Service',
                description: 'Joined National Youth Congress or served with a partner community? Log it to light your Outreach Beacon.',
                icon: '🌍',
                targetTab: 'external_log',
                actionLabel: 'Log Activity'
            });
        }

        // 10. Screen-Time State & Sports Fest Summary
        const { screenTime } = await loadScreenTimeForMember(youthId, auth, nowTs);
        const sportsSummary = { bestScore: 0, bestShotsMade: 0, bestStreak: 0, roundsPlayed: 0, pendingChallengesCount: 0 };
        if (tableSet.has('koinonia_sports_scores')) {
            const bestRow = await dbGet(
                db,
                `SELECT MAX(score) AS best_score, MAX(shots_made) AS best_made, MAX(max_streak) AS best_streak, COUNT(*) AS rounds_played
                 FROM koinonia_sports_scores
                 WHERE youth_id = ? AND game_slug = 'free-throw-hoops'`,
                [youthId]
            ).catch(() => null);
            if (bestRow) {
                sportsSummary.bestScore = Number(bestRow.best_score) || 0;
                sportsSummary.bestShotsMade = Number(bestRow.best_made) || 0;
                sportsSummary.bestStreak = Number(bestRow.best_streak) || 0;
                sportsSummary.roundsPlayed = Number(bestRow.rounds_played) || 0;
            }
        }
        if (tableSet.has('koinonia_sports_challenges')) {
            const pendingRow = await dbGet(
                db,
                `SELECT COUNT(*) AS cnt
                 FROM koinonia_sports_challenges
                 WHERE opponent_id = ? AND status IN ('pending', 'accepted')`,
                [youthId]
            ).catch(() => null);
            sportsSummary.pendingChallengesCount = Number(pendingRow && pendingRow.cnt) || 0;
        }

        return {
            dateKey,
            tableSet,
            identity: {
                firstName,
                displayName,
                accountTier,
                lifePoints
            },
            profileMeta,
            alphaProgress,
            hangoutCount,
            hasUpcomingPreReg,
            upcomingEvents,
            sportsSummary,
            growthJourney,
            attendance,
            fireCircle,
            campfires,
            ministries,
            serviceRoles,
            equipTraining,
            externalActivities,
            nextSteps: nextSteps.slice(0, 4),
            screenTime,
            categories
        };
    }

    async function loadEnrichedPlacesForMember(snapshot, { includeInactive = false } = {}) {
        if (!snapshot || !snapshot.tableSet || !snapshot.tableSet.has('koinonia_places')) {
            return [];
        }
        const placeCols = await getTableColumnSet(db, 'koinonia_places');
        const extraCols = [
            placeCols.has('explainer_video_url') ? 'explainer_video_url' : "'' AS explainer_video_url",
            placeCols.has('event_keywords') ? 'event_keywords' : "'' AS event_keywords"
        ].join(', ');
        const whereClause = includeInactive ? '' : 'WHERE is_active = 1';
        const rows = await dbAll(
            db,
            `SELECT id, slug, name, district_type, icon, description, unlock_hint,
                    portal_target, map_x, map_z, accent_color, is_active, sort_order,
                    ${extraCols}
             FROM koinonia_places
             ${whereClause}
             ORDER BY sort_order ASC, id ASC`
        );
        return rows.map((row) => enrichPlaceForMember(row, snapshot));
    }

    // -----------------------------------------------------------------------
    // GET /api/koinonia/mirror — Real-Life Community Mirror Engine (Self-Scoped, ZERO PII)
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/mirror', requireAuth, requireKoinoniaBetaAccess, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to view your Koinonia Mirror.'
                });
            }

            const snapshot = await buildMemberMirrorSnapshot(youthId, req.auth);
            if (!snapshot) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const places = await loadEnrichedPlacesForMember(snapshot, { includeInactive: false });
            const nowTs = getNowTs();
            const dateKey = snapshot.dateKey;

            let preferences = serializePreferencesRow(null, youthId);
            if (snapshot.tableSet && snapshot.tableSet.has('koinonia_preferences')) {
                const prefRow = await ensureKoinoniaPreferencesRow(db, youthId, nowTs);
                preferences = serializePreferencesRow(prefRow, youthId);
            }

            let recentCheers = {
                receivedToday: [],
                receivedTodayCount: 0,
                sentTodayCount: 0,
                dailyLimit: FELLOWSHIP_CHEER_DAILY_LIMIT,
                remainingToday: FELLOWSHIP_CHEER_DAILY_LIMIT
            };
            if (snapshot.tableSet && snapshot.tableSet.has('koinonia_preset_cheers')) {
                const hasPrefs = snapshot.tableSet.has('koinonia_preferences');
                const receivedRows = await dbAll(
                    db,
                    hasPrefs
                        ? `SELECT c.id, c.from_youth_id, yf.name AS from_name,
                                  COALESCE(kp.incognito_mode, 0) AS from_incognito,
                                  c.to_youth_id, yt.name AS to_name,
                                  c.cheer_date, c.reaction_code, c.preset_key, c.created_at
                           FROM koinonia_preset_cheers c
                           JOIN youth yf ON yf.id = c.from_youth_id
                           JOIN youth yt ON yt.id = c.to_youth_id
                           LEFT JOIN koinonia_preferences kp ON kp.youth_id = c.from_youth_id
                           WHERE c.to_youth_id = ? AND c.cheer_date = ?
                           ORDER BY c.id DESC
                           LIMIT 10`
                        : `SELECT c.id, c.from_youth_id, yf.name AS from_name,
                                  0 AS from_incognito,
                                  c.to_youth_id, yt.name AS to_name,
                                  c.cheer_date, c.reaction_code, c.preset_key, c.created_at
                           FROM koinonia_preset_cheers c
                           JOIN youth yf ON yf.id = c.from_youth_id
                           JOIN youth yt ON yt.id = c.to_youth_id
                           WHERE c.to_youth_id = ? AND c.cheer_date = ?
                           ORDER BY c.id DESC
                           LIMIT 10`,
                    [youthId, dateKey]
                );
                const sentRow = await dbGet(
                    db,
                    `SELECT COUNT(*) AS cnt FROM koinonia_preset_cheers WHERE from_youth_id = ? AND cheer_date = ?`,
                    [youthId, dateKey]
                );
                const sentTodayCount = Number(sentRow && sentRow.cnt) || 0;
                const serializedReceived = receivedRows.map(serializePresetCheerRow);
                recentCheers = {
                    receivedToday: serializedReceived,
                    receivedTodayCount: serializedReceived.length,
                    sentTodayCount,
                    dailyLimit: FELLOWSHIP_CHEER_DAILY_LIMIT,
                    remainingToday: Math.max(0, FELLOWSHIP_CHEER_DAILY_LIMIT - sentTodayCount)
                };
            }

            const nextInviteEvent = Array.isArray(snapshot.upcomingEvents) && snapshot.upcomingEvents.length > 0
                ? {
                    id: snapshot.upcomingEvents[0].id,
                    title: snapshot.upcomingEvents[0].title,
                    date: snapshot.upcomingEvents[0].date,
                    venue: snapshot.upcomingEvents[0].venue
                }
                : null;

            const allowHideBadges = Boolean(snapshot.screenTime && snapshot.screenTime.allowHideBadges);
            const unlockState = await computeMemberUnlockState(db, youthId, req.auth, { allowHideBadges }).catch(() => null);
            const showcase = buildPublicShowcase(unlockState, { allowHideBadges });

            return res.status(200).json({
                ok: true,
                dateKey: snapshot.dateKey,
                identity: snapshot.identity,
                growthJourney: snapshot.growthJourney,
                attendance: snapshot.attendance,
                fireCircle: snapshot.fireCircle,
                campfires: snapshot.campfires,
                ministries: snapshot.ministries,
                serviceRoles: snapshot.serviceRoles,
                equipTraining: snapshot.equipTraining,
                externalActivities: snapshot.externalActivities,
                nextSteps: snapshot.nextSteps,
                screenTime: snapshot.screenTime,
                categories: snapshot.categories,
                places,
                preferences,
                recentCheers,
                nextInviteEvent,
                allowHideBadges,
                extras: (unlockState && unlockState.extras) || DEFAULT_AVATAR_EXTRAS,
                showcase,
                unclaimedUnlocksCount: unlockState && Array.isArray(unlockState.unclaimedSlugs) ? unlockState.unclaimedSlugs.length : 0,
                canManagePlaces: canManageKoinoniaSettings(req.auth)
            });
        } catch (err) {
            console.error('[KOINONIA] GET /mirror failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Koinonia community mirror.' });
        }
    });

    // -----------------------------------------------------------------------
    // GET /api/koinonia/places — Enriched Dynamic Archipelago Landmarks (Self-Scoped, ZERO PII)
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/places', requireAuth, requireKoinoniaBetaAccess, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to view Koinonia Archipelago places.'
                });
            }

            const snapshot = await buildMemberMirrorSnapshot(youthId, req.auth);
            if (!snapshot) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const canManage = canManageKoinoniaSettings(req.auth);
            const wantsInactive = req.query && (req.query.include_inactive === '1' || req.query.include_inactive === 'true');
            const places = await loadEnrichedPlacesForMember(snapshot, {
                includeInactive: Boolean(canManage && wantsInactive)
            });

            return res.status(200).json({
                ok: true,
                dateKey: snapshot.dateKey,
                places,
                canManagePlaces: canManage,
                pastoralDisclaimer: PASTORAL_DISCLAIMER
            });
        } catch (err) {
            console.error('[KOINONIA] GET /places failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Koinonia Archipelago places.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/koinonia/places — Add Dynamic 3D Landmark (Leader / Admin RBAC)
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/places', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!canManageKoinoniaSettings(req.auth)) {
                return res.status(403).json({
                    ok: false,
                    error: 'Only authorized leaders and admins can add Koinonia Archipelago places.'
                });
            }

            const body = (req.body && typeof req.body === 'object') ? req.body : {};
            const name = sanitizeText(body.name, 80);
            if (name.length < 2) {
                return res.status(400).json({ ok: false, error: 'Place name must be between 2 and 80 characters.' });
            }

            const rawSlug = body.slug !== undefined && String(body.slug).trim() !== ''
                ? String(body.slug).trim().toLowerCase()
                : slugifyName(name);
            if (!SLUG_PATTERN.test(rawSlug)) {
                return res.status(400).json({
                    ok: false,
                    error: 'Place slug must be 2-49 lowercase alphanumeric, underscore, or hyphen characters.'
                });
            }

            const districtType = String(
                body.districtType !== undefined ? body.districtType : (body.district_type || 'custom')
            ).trim().toLowerCase();
            if (!PLACE_DISTRICT_TYPES.has(districtType)) {
                return res.status(400).json({
                    ok: false,
                    error: 'Invalid district_type for Koinonia Archipelago place.'
                });
            }

            const portalTarget = String(
                body.portalTarget !== undefined ? body.portalTarget : (body.portal_target || 'events')
            ).trim().toLowerCase();
            if (!PLACE_PORTAL_TARGETS.has(portalTarget)) {
                return res.status(400).json({
                    ok: false,
                    error: 'Invalid portal_target for Koinonia Archipelago place.'
                });
            }

            const icon = sanitizeText(body.icon || '🏝️', 12) || '🏝️';
            const rawDesc = sanitizeText(body.description, 280);
            const description = rawDesc.length >= 2
                ? rawDesc
                : `A welcoming FOG community landmark celebrating ${name} on your Koinonia Archipelago.`;
            const rawHint = sanitizeText(
                body.unlockHint !== undefined ? body.unlockHint : body.unlock_hint,
                240
            );
            const unlockHint = rawHint.length >= 2
                ? rawHint
                : 'Join upcoming FOG gatherings and community activities to celebrate new milestones here.';

            const rawColor = String(
                body.accentColor !== undefined ? body.accentColor : (body.accent_color || '#EA580C')
            ).trim();
            const accentColor = HEX_COLOR_PATTERN.test(rawColor) ? rawColor : '#EA580C';

            const existing = await dbGet(
                db,
                `SELECT id FROM koinonia_places WHERE slug = ?`,
                [rawSlug]
            );
            if (existing) {
                return res.status(409).json({ ok: false, error: 'A Koinonia place with this slug already exists.' });
            }

            const countRow = await dbGet(
                db,
                `SELECT COUNT(*) AS cnt, COALESCE(MAX(sort_order), 0) AS max_sort FROM koinonia_places`
            );
            const slotIdx = Math.max(0, (Number(countRow && countRow.cnt) || 0) - 8) % CUSTOM_PLACE_FALLBACK_COORDS.length;
            const [fallbackX, fallbackZ] = CUSTOM_PLACE_FALLBACK_COORDS[slotIdx];

            const rawX = body.mapX !== undefined ? body.mapX : body.map_x;
            const rawZ = body.mapZ !== undefined ? body.mapZ : body.map_z;
            let mapX = fallbackX;
            let mapZ = fallbackZ;
            if (rawX !== undefined && rawX !== null && String(rawX).trim() !== '') {
                const parsedX = parseFiniteCoord(rawX, -28, 28);
                if (parsedX === null) {
                    return res.status(400).json({ ok: false, error: 'map_x must be a number between -28 and 28.' });
                }
                mapX = parsedX;
            }
            if (rawZ !== undefined && rawZ !== null && String(rawZ).trim() !== '') {
                const parsedZ = parseFiniteCoord(rawZ, -28, 28);
                if (parsedZ === null) {
                    return res.status(400).json({ ok: false, error: 'map_z must be a number between -28 and 28.' });
                }
                mapZ = parsedZ;
            }

            const sortOrder = (Number(countRow && countRow.max_sort) || 0) + 1;
            const createdBy = parsePositiveInt(req.auth && (req.auth.userId || req.auth.youthId));
            const nowTs = getNowTs();

            const rawVideoUrl = body.explainerVideoUrl !== undefined ? body.explainerVideoUrl : body.explainer_video_url;
            const videoCheck = validateAndBuildExplainerVideo(rawVideoUrl !== undefined ? rawVideoUrl : '');
            if (!videoCheck.ok) {
                return res.status(400).json({ ok: false, code: videoCheck.code, error: videoCheck.error });
            }
            const rawKeywords = body.eventKeywords !== undefined ? body.eventKeywords : body.event_keywords;
            const eventKeywords = sanitizeEventKeywords(rawKeywords);

            const placeCols = await getTableColumnSet(db, 'koinonia_places');
            const hasHubCols = placeCols.has('explainer_video_url') && placeCols.has('event_keywords');

            const insertRes = hasHubCols
                ? await dbRun(
                    db,
                    `INSERT INTO koinonia_places (
                        slug, name, district_type, icon, description, unlock_hint,
                        portal_target, map_x, map_z, accent_color, is_active, sort_order,
                        explainer_video_url, event_keywords, created_by, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`,
                    [
                        rawSlug, name, districtType, icon, description, unlockHint,
                        portalTarget, mapX, mapZ, accentColor, sortOrder,
                        videoCheck.url, eventKeywords, createdBy, nowTs
                    ]
                )
                : await dbRun(
                    db,
                    `INSERT INTO koinonia_places (
                        slug, name, district_type, icon, description, unlock_hint,
                        portal_target, map_x, map_z, accent_color, is_active, sort_order,
                        created_by, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
                    [
                        rawSlug, name, districtType, icon, description, unlockHint,
                        portalTarget, mapX, mapZ, accentColor, sortOrder, createdBy, nowTs
                    ]
                );

            const createdRow = await findPlaceByIdOrSlug(db, insertRes.lastID);

            if (typeof logActivity === 'function') {
                const actor = (req.auth && req.auth.username) || `user:${createdBy || 0}`;
                logActivity(actor, 'KOINONIA_PLACE_CREATE', `Added Koinonia landmark "${name}" (${rawSlug})`);
            }

            return res.status(201).json({
                ok: true,
                place: serializePlaceRow(createdRow)
            });
        } catch (err) {
            console.error('[KOINONIA] POST /places failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to create Koinonia Archipelago place.' });
        }
    });

    // -----------------------------------------------------------------------
    // GET /api/koinonia/places/:slug/showcase — Real-Life Event Place Hub Showcase (Auth, Zero PII)
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/places/:slug/showcase', requireAuth, requireKoinoniaBetaAccess, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            const rawSlug = String((req.params && req.params.slug) || '').trim();
            if (!rawSlug) {
                return res.status(400).json({ ok: false, error: 'Place slug is required.' });
            }

            const placeRow = await findPlaceByIdOrSlug(db, rawSlug);
            if (!placeRow) {
                return res.status(404).json({ ok: false, error: 'Koinonia event place not found.' });
            }

            const canEditVideo = Boolean(
                canManageKoinoniaSettings(req.auth)
                || (req.auth && (req.auth.isSuperadmin === true || req.auth.isAdmin === true))
            );
            const canonicalSlug = resolveCanonicalPlaceSlug(placeRow.slug);

            // Strictly honor Alpha Youth Feature Access hidden state when postponed
            if (ALPHA_PLACE_SLUGS.has(canonicalSlug)) {
                const flags = await loadFeatureFlagsFromDb(db);
                const alphaFlag = flags && flags.alpha_youth ? flags.alpha_youth : { state: 'live', note: '' };
                if (alphaFlag.state !== 'live') {
                    const isLeaderPreview = hasFeaturePreviewPermission(req.auth);
                    const userScopes = youthId ? await loadUserAccessScopesFromDb(db, youthId) : null;
                    if (!canAccessFeature(flags, 'alpha_youth', { isLeaderPreview, userScopes })) {
                        return res.status(403).json({
                            ok: false,
                            code: 'FEATURE_UNAVAILABLE',
                            feature: 'alpha_youth',
                            state: alphaFlag.state,
                            note: alphaFlag.note || '',
                            error: alphaFlag.state === 'coming_soon'
                                ? (alphaFlag.note || 'Alpha Youth is coming soon!')
                                : 'Alpha Youth is currently hidden.'
                        });
                    }
                }
            }

            const showcase = await buildPlaceShowcase(db, placeRow, {
                youthId,
                canEditVideo
            });
            return res.status(200).json(showcase);
        } catch (err) {
            console.error('[KOINONIA] GET /places/:slug/showcase failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load event place showcase.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/koinonia/places/:slug/events/:eventId/preregister — 1-Tap Idempotent Pre-Register
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/places/:slug/events/:eventId/preregister', requireAuth, requireKoinoniaBetaAccess, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to pre-register for events.'
                });
            }
            const eventId = parsePositiveInt(req.params && req.params.eventId);
            if (!eventId) {
                return res.status(400).json({ ok: false, error: 'Valid event ID is required.' });
            }
            const ev = await dbGet(db, `SELECT id, name, event_date FROM events WHERE id = ?`, [eventId]);
            if (!ev) {
                return res.status(404).json({ ok: false, error: 'Event not found.' });
            }
            const youthRow = await dbGet(
                db,
                `SELECT id, qr_code, affiliation_type, home_community_name, home_site_id, home_site_other
                 FROM youth WHERE id = ?`,
                [youthId]
            ).catch(() => dbGet(db, `SELECT id, qr_code FROM youth WHERE id = ?`, [youthId]));
            if (!youthRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const nowTs = getNowTs();
            const preCols = await getTableColumnSet(db, 'pre_registrations');
            let insertRes;
            if (preCols.has('affiliation_at_registration')) {
                insertRes = await dbRun(
                    db,
                    `INSERT OR IGNORE INTO pre_registrations (
                        event_id, youth_id, created_at,
                        affiliation_at_registration, home_community_at_registration,
                        home_site_id_at_registration, home_site_other_at_registration
                    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                    [
                        eventId,
                        youthId,
                        nowTs,
                        youthRow.affiliation_type || null,
                        youthRow.home_community_name || null,
                        youthRow.home_site_id != null ? Number(youthRow.home_site_id) : null,
                        youthRow.home_site_other || null
                    ]
                );
            } else {
                insertRes = await dbRun(
                    db,
                    `INSERT OR IGNORE INTO pre_registrations (event_id, youth_id, created_at)
                     VALUES (?, ?, ?)`,
                    [eventId, youthId, nowTs]
                );
            }

            const cntRow = await dbGet(
                db,
                `SELECT COUNT(*) AS cnt FROM pre_registrations WHERE event_id = ?`,
                [eventId]
            ).catch(() => null);

            return res.status(200).json({
                ok: true,
                eventId,
                preRegistered: true,
                alreadyRegistered: insertRes.changes === 0,
                preRegCount: Number(cntRow && cntRow.cnt) || 1,
                qrAvailable: Boolean(youthRow && youthRow.qr_code)
            });
        } catch (err) {
            console.error('[KOINONIA] POST /places/:slug/events/:eventId/preregister failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to complete pre-registration.' });
        }
    });

    // -----------------------------------------------------------------------
    // PUT /api/koinonia/places/:id — Update / Reposition / Toggle / Video Config (Leader / Admin RBAC)
    // Accepts either numeric place ID OR place slug (e.g. /api/koinonia/places/torchbearer-town)
    // -----------------------------------------------------------------------
    app.put('/api/koinonia/places/:id', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const isAuthorizedLeader = Boolean(
                canManageKoinoniaSettings(req.auth)
                || (req.auth && (req.auth.isSuperadmin === true || req.auth.isAdmin === true))
            );
            if (!isAuthorizedLeader) {
                return res.status(403).json({
                    ok: false,
                    error: 'Only authorized leaders and admins can update Koinonia Archipelago places.'
                });
            }

            const rawParam = String((req.params && req.params.id) || '').trim();
            if (!rawParam) {
                return res.status(400).json({ ok: false, error: 'Invalid Koinonia place ID or slug.' });
            }

            const existing = await findPlaceByIdOrSlug(db, rawParam);
            if (!existing) {
                if (/^\d+$/.test(rawParam)) {
                    return res.status(404).json({ ok: false, error: 'Koinonia place not found.' });
                }
                if (!SLUG_PATTERN.test(rawParam.toLowerCase())) {
                    return res.status(400).json({ ok: false, error: 'Invalid Koinonia place ID.' });
                }
                return res.status(404).json({ ok: false, error: 'Koinonia place not found.' });
            }
            const placeId = Number(existing.id);

            const body = (req.body && typeof req.body === 'object') ? req.body : {};

            let nextName = String(existing.name);
            if (body.name !== undefined) {
                const cleaned = sanitizeText(body.name, 80);
                if (cleaned.length < 2) {
                    return res.status(400).json({ ok: false, error: 'Place name must be between 2 and 80 characters.' });
                }
                nextName = cleaned;
            }

            let nextDistrictType = String(existing.district_type);
            const rawDistrict = body.districtType !== undefined ? body.districtType : body.district_type;
            if (rawDistrict !== undefined) {
                const cleaned = String(rawDistrict || '').trim().toLowerCase();
                if (!PLACE_DISTRICT_TYPES.has(cleaned)) {
                    return res.status(400).json({ ok: false, error: 'Invalid district_type.' });
                }
                nextDistrictType = cleaned;
            }

            let nextIcon = String(existing.icon);
            if (body.icon !== undefined) {
                const cleaned = sanitizeText(body.icon, 12);
                if (!cleaned) {
                    return res.status(400).json({ ok: false, error: 'Icon cannot be empty.' });
                }
                nextIcon = cleaned;
            }

            let nextDesc = String(existing.description);
            if (body.description !== undefined) {
                const cleaned = sanitizeText(body.description, 280);
                if (cleaned.length < 2) {
                    return res.status(400).json({ ok: false, error: 'Description must be between 2 and 280 characters.' });
                }
                nextDesc = cleaned;
            }

            let nextHint = String(existing.unlock_hint);
            const rawHint = body.unlockHint !== undefined ? body.unlockHint : body.unlock_hint;
            if (rawHint !== undefined) {
                const cleaned = sanitizeText(rawHint, 240);
                if (cleaned.length < 2) {
                    return res.status(400).json({ ok: false, error: 'Unlock hint must be between 2 and 240 characters.' });
                }
                nextHint = cleaned;
            }

            let nextPortal = String(existing.portal_target);
            const rawPortal = body.portalTarget !== undefined ? body.portalTarget : body.portal_target;
            if (rawPortal !== undefined) {
                const cleaned = String(rawPortal || '').trim().toLowerCase();
                if (!PLACE_PORTAL_TARGETS.has(cleaned)) {
                    return res.status(400).json({ ok: false, error: 'Invalid portal_target.' });
                }
                nextPortal = cleaned;
            }

            let nextX = Number(existing.map_x);
            const rawX = body.mapX !== undefined ? body.mapX : body.map_x;
            if (rawX !== undefined) {
                const parsedX = parseFiniteCoord(rawX, -28, 28);
                if (parsedX === null) {
                    return res.status(400).json({ ok: false, error: 'map_x must be a number between -28 and 28.' });
                }
                nextX = parsedX;
            }

            let nextZ = Number(existing.map_z);
            const rawZ = body.mapZ !== undefined ? body.mapZ : body.map_z;
            if (rawZ !== undefined) {
                const parsedZ = parseFiniteCoord(rawZ, -28, 28);
                if (parsedZ === null) {
                    return res.status(400).json({ ok: false, error: 'map_z must be a number between -28 and 28.' });
                }
                nextZ = parsedZ;
            }

            let nextColor = String(existing.accent_color || '#EA580C');
            const rawColor = body.accentColor !== undefined ? body.accentColor : body.accent_color;
            if (rawColor !== undefined) {
                const cleaned = String(rawColor || '').trim();
                if (!HEX_COLOR_PATTERN.test(cleaned)) {
                    return res.status(400).json({ ok: false, error: 'accent_color must be a valid #RRGGBB hex color.' });
                }
                nextColor = cleaned;
            }

            let nextActive = Number(existing.is_active) ? 1 : 0;
            const rawActive = body.isActive !== undefined ? body.isActive : body.is_active;
            if (rawActive !== undefined) {
                if (typeof rawActive === 'boolean') {
                    nextActive = rawActive ? 1 : 0;
                } else if (rawActive === 0 || rawActive === 1 || rawActive === '0' || rawActive === '1') {
                    nextActive = Number(rawActive) === 1 ? 1 : 0;
                } else {
                    return res.status(400).json({ ok: false, error: 'is_active must be boolean or 0/1.' });
                }
            }

            let nextSort = Number(existing.sort_order) || 0;
            const rawSort = body.sortOrder !== undefined ? body.sortOrder : body.sort_order;
            if (rawSort !== undefined) {
                const parsedSort = parseStrictIntInRange(rawSort, 0, 999);
                if (parsedSort === null) {
                    return res.status(400).json({ ok: false, error: 'sort_order must be an integer between 0 and 999.' });
                }
                nextSort = parsedSort;
            }

            let nextVideoUrl = String(existing.explainer_video_url || '');
            const rawVideo = body.explainerVideoUrl !== undefined ? body.explainerVideoUrl : body.explainer_video_url;
            if (rawVideo !== undefined) {
                const videoCheck = validateAndBuildExplainerVideo(rawVideo);
                if (!videoCheck.ok) {
                    return res.status(400).json({ ok: false, code: videoCheck.code, error: videoCheck.error });
                }
                nextVideoUrl = videoCheck.url;
            }

            let nextKeywords = String(existing.event_keywords || '');
            const rawKeywords = body.eventKeywords !== undefined ? body.eventKeywords : body.event_keywords;
            if (rawKeywords !== undefined) {
                nextKeywords = sanitizeEventKeywords(rawKeywords);
            }

            const placeCols = await getTableColumnSet(db, 'koinonia_places');
            const hasHubCols = placeCols.has('explainer_video_url') && placeCols.has('event_keywords');

            if (hasHubCols) {
                await dbRun(
                    db,
                    `UPDATE koinonia_places
                     SET name = ?,
                         district_type = ?,
                         icon = ?,
                         description = ?,
                         unlock_hint = ?,
                         portal_target = ?,
                         map_x = ?,
                         map_z = ?,
                         accent_color = ?,
                         is_active = ?,
                         sort_order = ?,
                         explainer_video_url = ?,
                         event_keywords = ?
                     WHERE id = ?`,
                    [
                        nextName, nextDistrictType, nextIcon, nextDesc, nextHint,
                        nextPortal, nextX, nextZ, nextColor, nextActive, nextSort,
                        nextVideoUrl, nextKeywords, placeId
                    ]
                );
            } else {
                await dbRun(
                    db,
                    `UPDATE koinonia_places
                     SET name = ?,
                         district_type = ?,
                         icon = ?,
                         description = ?,
                         unlock_hint = ?,
                         portal_target = ?,
                         map_x = ?,
                         map_z = ?,
                         accent_color = ?,
                         is_active = ?,
                         sort_order = ?
                     WHERE id = ?`,
                    [
                        nextName, nextDistrictType, nextIcon, nextDesc, nextHint,
                        nextPortal, nextX, nextZ, nextColor, nextActive, nextSort, placeId
                    ]
                );
            }

            const updatedRow = await findPlaceByIdOrSlug(db, placeId);

            if (typeof logActivity === 'function') {
                const updatedBy = parsePositiveInt(req.auth && (req.auth.userId || req.auth.youthId));
                const actor = (req.auth && req.auth.username) || `user:${updatedBy || 0}`;
                logActivity(actor, 'KOINONIA_PLACE_UPDATE', `Updated Koinonia landmark #${placeId} "${nextName}" (active=${nextActive})`);
            }

            const serialized = serializePlaceRow(updatedRow);
            const validatedVideo = validateAndBuildExplainerVideo(serialized.explainerVideoUrl);

            return res.status(200).json({
                ok: true,
                place: serialized,
                video: validatedVideo.ok ? {
                    url: validatedVideo.url,
                    embedUrl: validatedVideo.embedUrl,
                    embedType: validatedVideo.embedType,
                    provider: validatedVideo.provider,
                    hasVideo: validatedVideo.hasVideo
                } : null
            });
        } catch (err) {
            console.error('[KOINONIA] PUT /places/:id failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to update Koinonia Archipelago place.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/koinonia/playtime/heartbeat — Active-Play Screen-Time Tracker
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/playtime/heartbeat', requireAuth, requireKoinoniaBetaAccess, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({ ok: false, error: 'A linked FOG member profile is required.' });
            }

            if (!checkHeartbeatRateLimit(youthId)) {
                return res.status(429).json({
                    ok: false,
                    error: 'Too many playtime heartbeats — please pause a moment before syncing again.'
                });
            }

            const body = (req.body && typeof req.body === 'object') ? req.body : {};
            const rawDelta = body.deltaSeconds !== undefined ? body.deltaSeconds : body.delta_seconds;
            const parsedDelta = Number(rawDelta);
            const isReadOnly = Boolean(body.readOnly === true || body.mode === 'rest');
            const clampedDelta = isReadOnly || !Number.isFinite(parsedDelta)
                ? 0
                : Math.max(0, Math.min(HEARTBEAT_MAX_DELTA_SEC, Math.floor(parsedDelta)));

            const nowTs = getNowTs();
            const dateKey = getManilaDateKey();

            const result = await withImmediateTransaction(async () => {
                const settingsRow = await ensureScreenTimeSettingsRow(db, nowTs);
                const existing = await dbGet(
                    db,
                    `SELECT active_seconds FROM koinonia_daily_playtime WHERE youth_id = ? AND play_date = ?`,
                    [youthId, dateKey]
                );
                const currentUsed = Number(existing && existing.active_seconds) || 0;
                const beforeState = computeScreenTimeState(settingsRow, currentUsed, {
                    playDate: dateKey,
                    canManageSettings: canManageKoinoniaSettings(req.auth)
                });

                // Never increment playtime while already in Starry Rest Mode or read-only mode
                if (beforeState.isRestMode || clampedDelta <= 0) {
                    return {
                        creditedSeconds: 0,
                        alreadyInRestMode: beforeState.isRestMode,
                        screenTime: beforeState
                    };
                }

                const nextUsed = currentUsed + clampedDelta;
                await dbRun(
                    db,
                    `INSERT INTO koinonia_daily_playtime (youth_id, play_date, active_seconds, last_heartbeat_at, updated_at)
                     VALUES (?, ?, ?, ?, ?)
                     ON CONFLICT(youth_id, play_date) DO UPDATE SET
                        active_seconds = excluded.active_seconds,
                        last_heartbeat_at = excluded.last_heartbeat_at,
                        updated_at = excluded.updated_at`,
                    [youthId, dateKey, nextUsed, nowTs, nowTs]
                );

                const afterState = computeScreenTimeState(settingsRow, nextUsed, {
                    playDate: dateKey,
                    canManageSettings: canManageKoinoniaSettings(req.auth)
                });

                return {
                    creditedSeconds: clampedDelta,
                    alreadyInRestMode: false,
                    screenTime: afterState
                };
            });

            return res.status(200).json({
                ok: true,
                creditedSeconds: result.creditedSeconds,
                alreadyInRestMode: result.alreadyInRestMode,
                screenTime: result.screenTime
            });
        } catch (err) {
            console.error('[KOINONIA] POST /playtime/heartbeat failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to update playtime.' });
        }
    });

    // -----------------------------------------------------------------------
    // GET /api/koinonia/settings/screentime
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/settings/screentime', requireAuth, requireKoinoniaBetaAccess, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({ ok: false, error: 'A linked FOG member profile is required.' });
            }
            const nowTs = getNowTs();
            const { settingsRow, screenTime } = await loadScreenTimeForMember(youthId, req.auth, nowTs);
            return res.status(200).json({
                ok: true,
                settings: serializeScreenTimeSettingsRow(settingsRow),
                screenTime
            });
        } catch (err) {
            console.error('[KOINONIA] GET /settings/screentime failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load screen-time settings.' });
        }
    });

    // -----------------------------------------------------------------------
    // PUT /api/koinonia/settings/screentime (Leader / Admin RBAC)
    // -----------------------------------------------------------------------
    app.put('/api/koinonia/settings/screentime', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!canManageKoinoniaSettings(req.auth)) {
                return res.status(403).json({
                    ok: false,
                    error: 'Only authorized leaders and admins can update Koinonia screen-time settings.'
                });
            }

            const body = (req.body && typeof req.body === 'object') ? req.body : {};
            const nowTs = getNowTs();
            const currentRow = await ensureScreenTimeSettingsRow(db, nowTs);
            const current = serializeScreenTimeSettingsRow(currentRow);

            let nextEnabled = current.enabled;
            if (body.enabled !== undefined) {
                if (typeof body.enabled === 'boolean') {
                    nextEnabled = body.enabled;
                } else if (body.enabled === 0 || body.enabled === 1 || body.enabled === '0' || body.enabled === '1') {
                    nextEnabled = Number(body.enabled) === 1;
                } else {
                    return res.status(400).json({ ok: false, error: 'enabled must be a boolean or 0/1.' });
                }
            }

            let nextWeekdayMin = current.weekdayLimitMin;
            const rawWeekday = body.weekdayLimitMin !== undefined ? body.weekdayLimitMin : body.weekday_limit_min;
            if (rawWeekday !== undefined) {
                const parsed = parseStrictIntInRange(rawWeekday, SCREENTIME_MIN_LIMIT, SCREENTIME_MAX_LIMIT);
                if (parsed === null) {
                    return res.status(400).json({
                        ok: false,
                        error: `weekday_limit_min must be an integer between ${SCREENTIME_MIN_LIMIT} and ${SCREENTIME_MAX_LIMIT}.`
                    });
                }
                nextWeekdayMin = parsed;
            }

            let nextWeekendMin = current.weekendLimitMin;
            const rawWeekend = body.weekendLimitMin !== undefined ? body.weekendLimitMin : body.weekend_limit_min;
            if (rawWeekend !== undefined) {
                const parsed = parseStrictIntInRange(rawWeekend, SCREENTIME_MIN_LIMIT, SCREENTIME_MAX_LIMIT);
                if (parsed === null) {
                    return res.status(400).json({
                        ok: false,
                        error: `weekend_limit_min must be an integer between ${SCREENTIME_MIN_LIMIT} and ${SCREENTIME_MAX_LIMIT}.`
                    });
                }
                nextWeekendMin = parsed;
            }

            let nextBoostMin = current.specialBoostMin;
            const rawBoost = body.specialBoostMin !== undefined ? body.specialBoostMin : body.special_boost_min;
            if (rawBoost !== undefined) {
                const parsed = parseStrictIntInRange(rawBoost, 0, SCREENTIME_MAX_BOOST_MIN);
                if (parsed === null) {
                    return res.status(400).json({
                        ok: false,
                        error: `special_boost_min must be an integer between 0 and ${SCREENTIME_MAX_BOOST_MIN}.`
                    });
                }
                nextBoostMin = parsed;
            }

            const rawBoostLabel = body.specialBoostLabel !== undefined ? body.specialBoostLabel : body.special_boost_label;
            const nextBoostLabel = rawBoostLabel !== undefined
                ? sanitizeText(rawBoostLabel, 80)
                : current.specialBoostLabel;

            let nextBoostUntil = current.specialBoostUntil;
            const rawBoostUntil = body.specialBoostUntil !== undefined ? body.specialBoostUntil : body.special_boost_until;
            const rawBoostHours = body.specialBoostHours !== undefined ? body.specialBoostHours : body.special_boost_hours;
            if (rawBoostUntil !== undefined) {
                if (rawBoostUntil === null || String(rawBoostUntil).trim() === '') {
                    nextBoostUntil = null;
                } else {
                    const isoCandidate = String(rawBoostUntil).trim();
                    const parsedMs = Date.parse(isoCandidate);
                    if (!Number.isFinite(parsedMs)) {
                        return res.status(400).json({ ok: false, error: 'special_boost_until must be a valid ISO timestamp.' });
                    }
                    nextBoostUntil = new Date(parsedMs).toISOString();
                }
            } else if (rawBoostHours !== undefined) {
                const hrs = parseStrictIntInRange(rawBoostHours, 0, 168);
                if (hrs === null) {
                    return res.status(400).json({ ok: false, error: 'specialBoostHours must be between 0 and 168.' });
                }
                nextBoostUntil = hrs > 0 ? new Date(Date.now() + hrs * 3600 * 1000).toISOString() : null;
            }

            if (nextBoostMin === 0) {
                nextBoostUntil = null;
            }

            let nextScheduleMode = current.scheduleMode;
            const rawMode = body.scheduleMode !== undefined ? body.scheduleMode : body.schedule_mode;
            if (rawMode !== undefined) {
                const cleanMode = String(rawMode || '').trim();
                if (!SCREENTIME_ALLOWED_MODES.has(cleanMode)) {
                    return res.status(400).json({ ok: false, error: 'schedule_mode must be "daily" or "6h_window".' });
                }
                nextScheduleMode = cleanMode;
            }

            let nextPublicTimeLimit = current.publicTimeLimitEnabled;
            const rawPublicLimit = body.publicTimeLimitEnabled !== undefined
                ? body.publicTimeLimitEnabled
                : body.public_time_limit_enabled;
            if (rawPublicLimit !== undefined) {
                if (typeof rawPublicLimit === 'boolean') {
                    nextPublicTimeLimit = rawPublicLimit;
                } else if (rawPublicLimit === 0 || rawPublicLimit === 1 || rawPublicLimit === '0' || rawPublicLimit === '1') {
                    nextPublicTimeLimit = Number(rawPublicLimit) === 1;
                } else {
                    return res.status(400).json({ ok: false, error: 'public_time_limit_enabled must be a boolean or 0/1.' });
                }
            }

            let nextGuestMode = current.guestModeEnabled;
            const rawGuestMode = body.guestModeEnabled !== undefined
                ? body.guestModeEnabled
                : body.guest_mode_enabled;
            if (rawGuestMode !== undefined) {
                if (typeof rawGuestMode === 'boolean') {
                    nextGuestMode = rawGuestMode;
                } else if (rawGuestMode === 0 || rawGuestMode === 1 || rawGuestMode === '0' || rawGuestMode === '1') {
                    nextGuestMode = Number(rawGuestMode) === 1;
                } else {
                    return res.status(400).json({ ok: false, error: 'guest_mode_enabled must be a boolean or 0/1.' });
                }
            }

            let nextSquadChatMode = current.squadChatMode;
            const rawSquadChatMode = body.squadChatMode !== undefined ? body.squadChatMode : body.squad_chat_mode;
            if (rawSquadChatMode !== undefined) {
                const cleanChatMode = String(rawSquadChatMode || '').trim().toLowerCase();
                if (!SQUAD_CHAT_ALLOWED_MODES.has(cleanChatMode)) {
                    return res.status(400).json({ ok: false, error: 'squadChatMode must be "off", "adults_only", or "verified_all".' });
                }
                nextSquadChatMode = cleanChatMode;
            }

            let nextSquadChatMinEvents = current.squadChatMinEvents;
            const rawSquadChatMinEvents = body.squadChatMinEvents !== undefined ? body.squadChatMinEvents : body.squad_chat_min_events;
            if (rawSquadChatMinEvents !== undefined) {
                const parsedMin = parseStrictIntInRange(rawSquadChatMinEvents, SQUAD_CHAT_MIN_EVENTS_MIN, SQUAD_CHAT_MIN_EVENTS_MAX);
                if (parsedMin === null) {
                    return res.status(400).json({
                        ok: false,
                        error: `squadChatMinEvents must be an integer between ${SQUAD_CHAT_MIN_EVENTS_MIN} and ${SQUAD_CHAT_MIN_EVENTS_MAX}.`
                    });
                }
                nextSquadChatMinEvents = parsedMin;
            }

            const updatedBy = parsePositiveInt(req.auth && (req.auth.userId || req.auth.youthId));
            await dbRun(
                db,
                `UPDATE koinonia_screentime_settings
                 SET enabled = ?,
                     public_time_limit_enabled = ?,
                     guest_mode_enabled = ?,
                     weekday_limit_min = ?,
                     weekend_limit_min = ?,
                     special_boost_min = ?,
                     special_boost_label = ?,
                     special_boost_until = ?,
                     schedule_mode = ?,
                     squad_chat_mode = ?,
                     squad_chat_min_events = ?,
                     updated_by = ?,
                     updated_at = ?
                 WHERE id = 1`,
                [
                    nextEnabled ? 1 : 0,
                    nextPublicTimeLimit ? 1 : 0,
                    nextGuestMode ? 1 : 0,
                    nextWeekdayMin,
                    nextWeekendMin,
                    nextBoostMin,
                    nextBoostLabel,
                    nextBoostUntil,
                    nextScheduleMode,
                    nextSquadChatMode,
                    nextSquadChatMinEvents,
                    updatedBy,
                    nowTs
                ]
            );
            invalidateSquadChatPolicyCache(db);

            const youthId = resolveAuthenticatedYouthId(req) || 0;
            const { settingsRow, screenTime } = await loadScreenTimeForMember(youthId, req.auth, nowTs);
            const settings = serializeScreenTimeSettingsRow(settingsRow);

            if (typeof logActivity === 'function') {
                const actor = (req.auth && req.auth.username) || `user:${updatedBy || 0}`;
                logActivity(
                    actor,
                    'KOINONIA_SCREENTIME_SETTINGS',
                    `Updated Koinonia screen-time: enabled=${settings.enabled}, weekday=${settings.weekdayLimitMin}m, weekend=${settings.weekendLimitMin}m, boost=+${settings.specialBoostMin}m, squadChat=${settings.squadChatMode}/${settings.squadChatMinEvents}`
                );
            }

            return res.status(200).json({
                ok: true,
                settings,
                screenTime
            });
        } catch (err) {
            console.error('[KOINONIA] PUT /settings/screentime failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to update screen-time settings.' });
        }
    });

    // -----------------------------------------------------------------------
    // GET /api/koinonia/settings/policy (v233 Co-Op Squad Chat Policy)
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/settings/policy', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const nowTs = getNowTs();
            const settingsRow = await ensureScreenTimeSettingsRow(db, nowTs);
            const settings = serializeScreenTimeSettingsRow(settingsRow);
            const canManagePolicy = Boolean(canManageKoinoniaSettings(req.auth) || hasFeatureAdminPermission(req.auth));
            return res.status(200).json({
                ok: true,
                policy: {
                    squadChatMode: settings.squadChatMode,
                    squadChatMinEvents: settings.squadChatMinEvents,
                    allowHideBadges: settings.allowHideBadges,
                    updatedAt: settings.updatedAt
                },
                squadChatMode: settings.squadChatMode,
                squadChatMinEvents: settings.squadChatMinEvents,
                allowHideBadges: settings.allowHideBadges,
                canManagePolicy
            });
        } catch (err) {
            console.error('[KOINONIA] GET /settings/policy failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Koinonia policy settings.' });
        }
    });

    // -----------------------------------------------------------------------
    // PUT /api/koinonia/settings/policy (v233 Leader / Admin RBAC)
    // -----------------------------------------------------------------------
    app.put('/api/koinonia/settings/policy', requireAuth, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const allowed = Boolean(canManageKoinoniaSettings(req.auth) || hasFeatureAdminPermission(req.auth));
            if (!allowed) {
                return res.status(403).json({
                    ok: false,
                    code: 'FORBIDDEN',
                    error: 'Only authorized leaders and admins can update Co-Op Squad Chat policy.'
                });
            }

            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const nowTs = getNowTs();
            const currentRow = await ensureScreenTimeSettingsRow(db, nowTs);
            const current = serializeScreenTimeSettingsRow(currentRow);

            let nextSquadChatMode = current.squadChatMode;
            const rawMode = body.squadChatMode !== undefined ? body.squadChatMode : body.squad_chat_mode;
            if (rawMode !== undefined) {
                const cleanMode = String(rawMode || '').trim().toLowerCase();
                if (!SQUAD_CHAT_ALLOWED_MODES.has(cleanMode)) {
                    return res.status(400).json({
                        ok: false,
                        error: 'squadChatMode must be one of "off", "adults_only", or "verified_all".'
                    });
                }
                nextSquadChatMode = cleanMode;
            }

            let nextSquadChatMinEvents = current.squadChatMinEvents;
            const rawMinEvents = body.squadChatMinEvents !== undefined ? body.squadChatMinEvents : body.squad_chat_min_events;
            if (rawMinEvents !== undefined) {
                const parsedMin = parseStrictIntInRange(rawMinEvents, SQUAD_CHAT_MIN_EVENTS_MIN, SQUAD_CHAT_MIN_EVENTS_MAX);
                if (parsedMin === null) {
                    return res.status(400).json({
                        ok: false,
                        error: `squadChatMinEvents must be an integer between ${SQUAD_CHAT_MIN_EVENTS_MIN} and ${SQUAD_CHAT_MIN_EVENTS_MAX}.`
                    });
                }
                nextSquadChatMinEvents = parsedMin;
            }

            let nextAllowHideBadges = current.allowHideBadges;
            const rawAllowHide = body.allowHideBadges !== undefined ? body.allowHideBadges : body.allow_hide_badges;
            if (rawAllowHide !== undefined) {
                if (typeof rawAllowHide !== 'boolean' && rawAllowHide !== 0 && rawAllowHide !== 1) {
                    return res.status(400).json({
                        ok: false,
                        error: 'allowHideBadges must be a boolean (true or false).'
                    });
                }
                nextAllowHideBadges = Boolean(rawAllowHide);
            }

            const updatedBy = parsePositiveInt(req.auth && (req.auth.userId || req.auth.youthId));
            await dbRun(
                db,
                `UPDATE koinonia_screentime_settings
                 SET squad_chat_mode = ?,
                     squad_chat_min_events = ?,
                     allow_hide_badges = ?,
                     updated_by = ?,
                     updated_at = ?
                 WHERE id = 1`,
                [nextSquadChatMode, nextSquadChatMinEvents, nextAllowHideBadges ? 1 : 0, updatedBy, nowTs]
            );
            invalidateSquadChatPolicyCache(db);
            if (nextAllowHideBadges !== current.allowHideBadges) {
                memberShowcaseCache.clear();
                await syncLivePresenceShowcasesForPolicy(nextAllowHideBadges);
            }

            const refreshedRow = await ensureScreenTimeSettingsRow(db, nowTs);
            const refreshed = serializeScreenTimeSettingsRow(refreshedRow);

            if (typeof logActivity === 'function') {
                const actor = (req.auth && req.auth.username) || `user:${updatedBy || 0}`;
                logActivity(
                    actor,
                    'KOINONIA_SQUAD_CHAT_POLICY',
                    `Updated Koinonia policy: squadChat=${refreshed.squadChatMode}, minEvents=${refreshed.squadChatMinEvents}, allowHideBadges=${refreshed.allowHideBadges}`
                );
            }

            return res.status(200).json({
                ok: true,
                policy: {
                    squadChatMode: refreshed.squadChatMode,
                    squadChatMinEvents: refreshed.squadChatMinEvents,
                    allowHideBadges: refreshed.allowHideBadges,
                    updatedAt: refreshed.updatedAt
                },
                squadChatMode: refreshed.squadChatMode,
                squadChatMinEvents: refreshed.squadChatMinEvents,
                allowHideBadges: refreshed.allowHideBadges,
                canManagePolicy: true
            });
        } catch (err) {
            console.error('[KOINONIA] PUT /settings/policy failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to update Co-Op Squad Chat policy.' });
        }
    });

    // -----------------------------------------------------------------------
    // GET /api/koinonia/activities/categories
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/activities/categories', requireAuth, requireKoinoniaBetaAccess, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const rows = await dbAll(
                db,
                `SELECT id, slug, name, group_key, icon, is_external, is_active, sort_order
                 FROM koinonia_activity_categories
                 WHERE is_active = 1
                 ORDER BY sort_order ASC, id ASC`
            );
            return res.status(200).json({
                ok: true,
                categories: rows.map(serializeCategoryRow),
                canManageCategories: canManageKoinoniaSettings(req.auth)
            });
        } catch (err) {
            console.error('[KOINONIA] GET /activities/categories failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load activity categories.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/koinonia/activities/categories (Leader / Admin RBAC)
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/activities/categories', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!canManageKoinoniaSettings(req.auth)) {
                return res.status(403).json({
                    ok: false,
                    error: 'Only authorized leaders and admins can add activity categories.'
                });
            }

            const body = (req.body && typeof req.body === 'object') ? req.body : {};
            const name = sanitizeText(body.name, 80);
            if (name.length < 2) {
                return res.status(400).json({ ok: false, error: 'Category name must be at least 2 characters.' });
            }

            const rawSlug = body.slug !== undefined && String(body.slug).trim() !== ''
                ? String(body.slug).trim().toLowerCase()
                : slugifyName(name);
            if (!SLUG_PATTERN.test(rawSlug)) {
                return res.status(400).json({
                    ok: false,
                    error: 'Category slug must be 2-49 lowercase alphanumeric, underscore, or hyphen characters.'
                });
            }

            const groupKey = String(body.groupKey !== undefined ? body.groupKey : (body.group_key || 'fellowship')).trim().toLowerCase();
            if (!ACTIVITY_GROUP_KEYS.has(groupKey)) {
                return res.status(400).json({
                    ok: false,
                    error: 'group_key must be one of gathering, formation, fellowship, service, or external.'
                });
            }

            const icon = sanitizeText(body.icon || '✨', 12) || '✨';
            const rawExternal = body.isExternal !== undefined ? body.isExternal : body.is_external;
            const isExternal = rawExternal !== undefined
                ? (rawExternal === true || rawExternal === 1 || rawExternal === '1' ? 1 : 0)
                : (groupKey === 'external' ? 1 : 0);

            const existing = await dbGet(
                db,
                `SELECT id FROM koinonia_activity_categories WHERE slug = ?`,
                [rawSlug]
            );
            if (existing) {
                return res.status(409).json({ ok: false, error: 'An activity category with this slug already exists.' });
            }

            const maxRow = await dbGet(
                db,
                `SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM koinonia_activity_categories`
            );
            const sortOrder = (Number(maxRow && maxRow.max_sort) || 0) + 1;
            const createdBy = parsePositiveInt(req.auth && (req.auth.userId || req.auth.youthId));
            const nowTs = getNowTs();

            const insertRes = await dbRun(
                db,
                `INSERT INTO koinonia_activity_categories (
                    slug, name, group_key, icon, is_external, is_active, sort_order, created_by, created_at
                ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`,
                [rawSlug, name, groupKey, icon, isExternal, sortOrder, createdBy, nowTs]
            );

            const createdRow = await dbGet(
                db,
                `SELECT id, slug, name, group_key, icon, is_external, is_active, sort_order
                 FROM koinonia_activity_categories
                 WHERE id = ?`,
                [insertRes.lastID]
            );

            if (typeof logActivity === 'function') {
                const actor = (req.auth && req.auth.username) || `user:${createdBy || 0}`;
                logActivity(actor, 'KOINONIA_CATEGORY_CREATE', `Added Koinonia activity category "${name}" (${rawSlug})`);
            }

            return res.status(201).json({
                ok: true,
                category: serializeCategoryRow(createdRow)
            });
        } catch (err) {
            console.error('[KOINONIA] POST /activities/categories failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to create activity category.' });
        }
    });

    // -----------------------------------------------------------------------
    // GET /api/koinonia/activities/external (Self-Scoped)
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/activities/external', requireAuth, requireKoinoniaBetaAccess, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({ ok: false, error: 'A linked FOG member profile is required.' });
            }

            const dateKey = getManilaDateKey();
            const rows = await dbAll(
                db,
                `SELECT ea.id, ea.category_slug, ea.title, ea.organization, ea.activity_date,
                        ea.participation_role, ea.note, ea.verified_at, ea.created_at,
                        c.name AS category_name, c.icon AS category_icon
                 FROM koinonia_external_activities ea
                 LEFT JOIN koinonia_activity_categories c ON c.slug = ea.category_slug
                 WHERE ea.youth_id = ?
                 ORDER BY ea.activity_date DESC, ea.id DESC
                 LIMIT 50`,
                [youthId]
            );

            const todayCountRow = await dbGet(
                db,
                `SELECT COUNT(*) AS cnt
                 FROM koinonia_external_activities
                 WHERE youth_id = ? AND substr(created_at, 1, 10) = ?`,
                [youthId, dateKey]
            );
            const dailyLogCount = Number(todayCountRow && todayCountRow.cnt) || 0;

            return res.status(200).json({
                ok: true,
                activities: rows.map(serializeExternalActivityRow),
                dailyLogCount,
                dailyCap: EXTERNAL_ACTIVITY_DAILY_CAP,
                remainingToday: Math.max(0, EXTERNAL_ACTIVITY_DAILY_CAP - dailyLogCount)
            });
        } catch (err) {
            console.error('[KOINONIA] GET /activities/external failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load external activities.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/koinonia/activities/external (Self-Scoped, Idempotent, 5/day Cap)
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/activities/external', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({ ok: false, error: 'A linked FOG member profile is required.' });
            }

            const body = (req.body && typeof req.body === 'object') ? req.body : {};
            const categorySlug = String(
                body.categorySlug !== undefined ? body.categorySlug : (body.category_slug || 'external_gathering')
            ).trim().toLowerCase();
            const title = sanitizeText(body.title, 120);
            const organization = sanitizeText(body.organization, 120);
            const dateKey = getManilaDateKey();
            const rawDate = body.activityDate !== undefined ? body.activityDate : body.activity_date;
            const activityDate = rawDate !== undefined && String(rawDate).trim() !== ''
                ? String(rawDate).trim()
                : dateKey;
            const participationRole = String(
                body.participationRole !== undefined ? body.participationRole : (body.participation_role || 'attended')
            ).trim().toLowerCase();
            const note = sanitizeText(body.note, 240);

            if (title.length < 2) {
                return res.status(400).json({ ok: false, error: 'Activity title must be between 2 and 120 characters.' });
            }
            if (organization.length < 2) {
                return res.status(400).json({ ok: false, error: 'Organization or host community must be between 2 and 120 characters.' });
            }
            if (!DATE_KEY_PATTERN.test(activityDate)) {
                return res.status(400).json({ ok: false, error: 'activity_date must use YYYY-MM-DD format.' });
            }
            if (!EXTERNAL_PARTICIPATION_ROLES.has(participationRole)) {
                return res.status(400).json({ ok: false, error: 'participation_role must be "attended" or "served".' });
            }

            const catRow = await dbGet(
                db,
                `SELECT slug, name, icon FROM koinonia_activity_categories WHERE slug = ? AND is_active = 1`,
                [categorySlug]
            );
            if (!catRow) {
                return res.status(400).json({ ok: false, error: 'Please select a valid active activity category.' });
            }

            const nowTs = getNowTs();

            const result = await withImmediateTransaction(async () => {
                const todayCountRow = await dbGet(
                    db,
                    `SELECT COUNT(*) AS cnt
                     FROM koinonia_external_activities
                     WHERE youth_id = ? AND substr(created_at, 1, 10) = ?`,
                    [youthId, dateKey]
                );
                const todayCount = Number(todayCountRow && todayCountRow.cnt) || 0;
                if (todayCount >= EXTERNAL_ACTIVITY_DAILY_CAP) {
                    return { capped: true, todayCount };
                }

                const ins = await dbRun(
                    db,
                    `INSERT INTO koinonia_external_activities (
                        youth_id, category_slug, title, organization, activity_date,
                        participation_role, note, verified_by, verified_at, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)`,
                    [youthId, catRow.slug, title, organization, activityDate, participationRole, note || null, nowTs]
                );

                // Award +10 Living Water & +10 Ember Sparks WITHOUT inflating daily Life Points caps
                const profile = await ensureEmberHavenProfileRow(db, youthId, nowTs);
                const nextWater = (Number(profile && profile.living_water) || 0) + EXTERNAL_ACTIVITY_WATER_REWARD;
                const nextSparks = (Number(profile && profile.ember_sparks) || 0) + EXTERNAL_ACTIVITY_SPARKS_REWARD;
                const nextLantern = computeLanternLevel(nextSparks);

                await dbRun(
                    db,
                    `UPDATE ember_haven_profiles
                     SET living_water = ?,
                         ember_sparks = ?,
                         lantern_level = ?,
                         updated_at = ?
                     WHERE youth_id = ?`,
                    [nextWater, nextSparks, nextLantern, nowTs, youthId]
                );

                const createdRow = await dbGet(
                    db,
                    `SELECT ea.id, ea.category_slug, ea.title, ea.organization, ea.activity_date,
                            ea.participation_role, ea.note, ea.verified_at, ea.created_at,
                            c.name AS category_name, c.icon AS category_icon
                     FROM koinonia_external_activities ea
                     LEFT JOIN koinonia_activity_categories c ON c.slug = ea.category_slug
                     WHERE ea.id = ?`,
                    [ins.lastID]
                );

                return {
                    capped: false,
                    todayCount: todayCount + 1,
                    activity: serializeExternalActivityRow(createdRow),
                    profileTotals: {
                        livingWater: nextWater,
                        emberSparks: nextSparks,
                        lanternLevel: nextLantern
                    }
                };
            });

            if (result.capped) {
                return res.status(429).json({
                    ok: false,
                    error: `You can log up to ${EXTERNAL_ACTIVITY_DAILY_CAP} external activities per day.`
                });
            }

            return res.status(201).json({
                ok: true,
                activity: result.activity,
                rewards: {
                    livingWater: EXTERNAL_ACTIVITY_WATER_REWARD,
                    emberSparks: EXTERNAL_ACTIVITY_SPARKS_REWARD,
                    lifePoints: 0
                },
                profileTotals: result.profileTotals,
                dailyLogCount: result.todayCount,
                dailyCap: EXTERNAL_ACTIVITY_DAILY_CAP,
                remainingToday: Math.max(0, EXTERNAL_ACTIVITY_DAILY_CAP - result.todayCount)
            });
        } catch (err) {
            console.error('[KOINONIA] POST /activities/external failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to log external activity.' });
        }
    });

    // -----------------------------------------------------------------------
    // PUT /api/koinonia/activities/external/:id/verify (Leader / Admin RBAC)
    // -----------------------------------------------------------------------
    app.put('/api/koinonia/activities/external/:id/verify', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!canManageKoinoniaSettings(req.auth)) {
                return res.status(403).json({
                    ok: false,
                    error: 'Only authorized leaders and admins can verify external activities.'
                });
            }

            const activityId = parsePositiveInt(req.params && req.params.id);
            if (!activityId) {
                return res.status(400).json({ ok: false, error: 'Invalid external activity ID.' });
            }

            const existing = await dbGet(
                db,
                `SELECT id FROM koinonia_external_activities WHERE id = ?`,
                [activityId]
            );
            if (!existing) {
                return res.status(404).json({ ok: false, error: 'External activity record not found.' });
            }

            const verifiedBy = parsePositiveInt(req.auth && (req.auth.userId || req.auth.youthId));
            const nowTs = getNowTs();

            await dbRun(
                db,
                `UPDATE koinonia_external_activities
                 SET verified_by = ?, verified_at = ?
                 WHERE id = ?`,
                [verifiedBy, nowTs, activityId]
            );

            const updatedRow = await dbGet(
                db,
                `SELECT ea.id, ea.category_slug, ea.title, ea.organization, ea.activity_date,
                        ea.participation_role, ea.note, ea.verified_at, ea.created_at,
                        c.name AS category_name, c.icon AS category_icon
                 FROM koinonia_external_activities ea
                 LEFT JOIN koinonia_activity_categories c ON c.slug = ea.category_slug
                 WHERE ea.id = ?`,
                [activityId]
            );

            if (typeof logActivity === 'function') {
                const actor = (req.auth && req.auth.username) || `user:${verifiedBy || 0}`;
                logActivity(actor, 'KOINONIA_EXTERNAL_VERIFY', `Verified external activity #${activityId}`);
            }

            return res.status(200).json({
                ok: true,
                activity: serializeExternalActivityRow(updatedRow)
            });
        } catch (err) {
            console.error('[KOINONIA] PUT /activities/external/:id/verify failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to verify external activity.' });
        }
    });

    // -----------------------------------------------------------------------
    // GET /api/koinonia/preferences — Matthew 6 Privacy & Humility Controls (Self-Scoped)
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/preferences', requireAuth, requireKoinoniaBetaAccess, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to read Koinonia preferences.'
                });
            }

            const memberRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const nowTs = getNowTs();
            const [row, avatarData] = await Promise.all([
                ensureKoinoniaPreferencesRow(db, youthId, nowTs),
                loadMemberAvatar(youthId).catch(() => ({ extras: DEFAULT_AVATAR_EXTRAS }))
            ]);
            const roomPrivacy = (avatarData && avatarData.extras && avatarData.extras.roomPrivacy === 'community')
                ? 'community'
                : 'private';
            return res.status(200).json({
                ok: true,
                preferences: {
                    ...serializePreferencesRow(row, youthId),
                    roomPrivacy,
                    room_privacy: roomPrivacy
                }
            });
        } catch (err) {
            console.error('[KOINONIA] GET /preferences failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Koinonia preferences.' });
        }
    });

    // -----------------------------------------------------------------------
    // PUT /api/koinonia/preferences — Update Matthew 6 Privacy Preferences (Self-Scoped, Idempotent)
    // -----------------------------------------------------------------------
    app.put('/api/koinonia/preferences', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to update Koinonia preferences.'
                });
            }

            const memberRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const body = (req.body && typeof req.body === 'object') ? req.body : {};
            const nowTs = getNowTs();
            const existingRow = await ensureKoinoniaPreferencesRow(db, youthId, nowTs);

            let nextIncognito = Number(existingRow && existingRow.incognito_mode) === 1 ? 1 : 0;
            const rawIncognito = body.incognito_mode !== undefined ? body.incognito_mode : body.incognitoMode;
            if (rawIncognito !== undefined) {
                const parsed = parseBinaryPreferenceFlag(rawIncognito);
                if (parsed === null) {
                    return res.status(400).json({
                        ok: false,
                        error: 'incognito_mode must be 0, 1, or boolean.'
                    });
                }
                nextIncognito = parsed;
            }

            let nextFirstNameOnly = existingRow && existingRow.share_first_name_only !== undefined
                ? (Number(existingRow.share_first_name_only) === 1 ? 1 : 0)
                : 1;
            const rawFirstOnly = body.share_first_name_only !== undefined
                ? body.share_first_name_only
                : body.shareFirstNameOnly;
            if (rawFirstOnly !== undefined) {
                const parsed = parseBinaryPreferenceFlag(rawFirstOnly);
                if (parsed === null) {
                    return res.status(400).json({
                        ok: false,
                        error: 'share_first_name_only must be 0, 1, or boolean.'
                    });
                }
                nextFirstNameOnly = parsed;
            }

            const rawRoomPrivacy = body.roomPrivacy !== undefined
                ? body.roomPrivacy
                : body.room_privacy;
            let nextRoomPrivacy = null;
            if (rawRoomPrivacy !== undefined) {
                if (typeof rawRoomPrivacy !== 'string' || !['private', 'community'].includes(rawRoomPrivacy)) {
                    return res.status(400).json({
                        ok: false,
                        error: 'roomPrivacy must be "private" or "community".'
                    });
                }
                nextRoomPrivacy = rawRoomPrivacy;
            }

            await dbRun(
                db,
                `INSERT INTO koinonia_preferences (youth_id, incognito_mode, share_first_name_only, updated_at)
                 VALUES (?, ?, ?, ?)
                 ON CONFLICT(youth_id) DO UPDATE SET
                    incognito_mode = excluded.incognito_mode,
                    share_first_name_only = excluded.share_first_name_only,
                    updated_at = excluded.updated_at`,
                [youthId, nextIncognito, nextFirstNameOnly, nowTs]
            );

            let resolvedRoomPrivacy = 'private';
            const { avatar: currentAv, extras: currentExtras } = await loadMemberAvatar(youthId);
            if (nextRoomPrivacy !== null) {
                const updatedExtras = { ...currentExtras, roomPrivacy: nextRoomPrivacy };
                resolvedRoomPrivacy = nextRoomPrivacy;
                await dbRun(
                    db,
                    `INSERT INTO koinonia_avatars (
                        youth_id, robe_color, hair_style, hair_color, skin_tone, accessory, extras_json, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(youth_id) DO UPDATE SET
                        extras_json = excluded.extras_json,
                        updated_at = excluded.updated_at`,
                    [
                        youthId,
                        currentAv.robeColor,
                        currentAv.hairStyle,
                        currentAv.hairColor,
                        currentAv.skinTone,
                        currentAv.accessory,
                        JSON.stringify(updatedExtras),
                        nowTs
                    ]
                );
                const unlockState = await computeMemberUnlockState(db, youthId, req.auth).catch(() => null);
                if (unlockState) {
                    refreshLivePresenceShowcase(youthId, currentAv, updatedExtras, buildPublicShowcase({ ...unlockState, extras: updatedExtras }));
                }
            } else {
                resolvedRoomPrivacy = currentExtras && currentExtras.roomPrivacy === 'community' ? 'community' : 'private';
            }

            // Immediately withdraw from live Sanctuary & Koinonia presence if incognito mode is enabled
            if (nextIncognito === 1) {
                livePresenceMap.delete(youthId);
                if (app.locals && app.locals.emberHavenCoop && typeof app.locals.emberHavenCoop.removePresence === 'function') {
                    app.locals.emberHavenCoop.removePresence(youthId);
                }
            }

            const updatedRow = await dbGet(
                db,
                `SELECT youth_id, incognito_mode, share_first_name_only, koinonia_alias, updated_at
                 FROM koinonia_preferences
                 WHERE youth_id = ?`,
                [youthId]
            );

            return res.status(200).json({
                ok: true,
                preferences: {
                    ...serializePreferencesRow(updatedRow, youthId),
                    roomPrivacy: resolvedRoomPrivacy,
                    room_privacy: resolvedRoomPrivacy
                }
            });
        } catch (err) {
            console.error('[KOINONIA] PUT /preferences failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to save Koinonia preferences.' });
        }
    });

    // v196 — PUT /api/koinonia/alias (Self-Scoped Koinonia IGN / Nickname Privacy)
    app.put('/api/koinonia/alias', requireAuth, requireKoinoniaBetaAccess, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) return res.status(403).json({ ok: false, error: 'A linked FOG member profile is required.' });
            const memberRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            const body = (req.body && typeof req.body === 'object') ? req.body : {};
            const lockRow = await dbGet(db, 'SELECT alias_locked_until FROM koinonia_preferences WHERE youth_id = ?', [youthId]).catch(() => null);
            if (lockRow && lockRow.alias_locked_until && Date.parse(lockRow.alias_locked_until) > Date.now()) {
                return res.status(403).json({ ok: false, code: 'ALIAS_LOCKED', lockedUntil: lockRow.alias_locked_until, error: 'Your nickname was updated to keep Koinonia welcoming for everyone. Please try again later or ask a leader.' });
            }
            const rawAlias = body.alias !== undefined ? body.alias : (body.koinonia_alias !== undefined ? body.koinonia_alias : body.displayName);
            const check = sanitizeKoinoniaAlias(rawAlias);
            if (!check.ok) return res.status(400).json({ ok: false, code: check.code, error: check.error });
            const nowTs = getNowTs();
            await ensureKoinoniaPreferencesRow(db, youthId, nowTs);
            await dbRun(db, `UPDATE koinonia_preferences SET koinonia_alias = ?, updated_at = ? WHERE youth_id = ?`, [check.alias, nowTs, youthId]);
            const memberActorKey = deriveMemberOpaqueKey('member', youthId);
            const liveEntry = livePresenceMap.get(youthId);
            if (liveEntry) { liveEntry.firstName = check.alias; liveEntry.updatedAt = Date.now(); }
            const uEntry = unifiedPresenceMap.get(memberActorKey);
            if (uEntry) {
                uEntry.displayName = check.alias;
                uEntry.updatedAt = Date.now();
                if (app.locals && app.locals.koinoniaPresenceHub && typeof app.locals.koinoniaPresenceHub.broadcastMove === 'function') {
                    app.locals.koinoniaPresenceHub.broadcastMove(uEntry);
                }
            }
            const updatedRow = await dbGet(db, `SELECT youth_id, incognito_mode, share_first_name_only, koinonia_alias, updated_at FROM koinonia_preferences WHERE youth_id = ?`, [youthId]);
            return res.status(200).json({ ok: true, alias: check.alias, preferences: serializePreferencesRow(updatedRow, youthId) });
        } catch (err) {
            console.error('[KOINONIA] PUT /alias failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to save Koinonia nickname.' });
        }
    });

    async function requireKoinoniaBetaAccess(req, res, next) {
        try {
            const accessMode = await loadKoinoniaAccessModeFromDb(db);
            if (accessMode !== 'testers_only') return next();
            const isLeader = hasFeaturePreviewPermission(req.auth);
            const userScopes = req.auth && req.auth.youthId
                ? await loadUserAccessScopesFromDb(db, req.auth.youthId)
                : null;
            if (canEnterKoinonia({ accessMode, isLeaderPreview: isLeader, userScopes, isGuest: false })) {
                return next();
            }
            return res.status(403).json({
                ok: false,
                code: 'TORCHLABS_CLOSED_BETA',
                accessMode: 'testers_only',
                error: 'Koinonia is currently in TorchLabs Closed Beta (invite-only for approved testers).'
            });
        } catch (_err) {
            return next();
        }
    }
    function requireKoinoniaFeature(featureKey) {
        return async (req, res, next) => {
            try {
                const flags = await loadFeatureFlagsFromDb(db);
                const entry = flags[featureKey] || { state: 'live', note: '' };
                if (entry.state === 'live') return next();
                const userScopes = req.auth && req.auth.youthId
                    ? await loadUserAccessScopesFromDb(db, req.auth.youthId)
                    : null;
                if (canAccessFeature(flags, featureKey, { isLeaderPreview: hasFeaturePreviewPermission(req.auth), userScopes })) return next();
                return res.status(403).json({ ok: false, code: 'FEATURE_UNAVAILABLE', feature: featureKey, state: entry.state, note: entry.note || '', error: entry.state === 'coming_soon' ? (entry.note || 'This Koinonia feature is coming soon!') : 'This Koinonia feature is currently unavailable.' });
            } catch (_err) { return next(); }
        };
    }

    app.get('/api/koinonia/settings/features', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const [features, accessMode, stRow] = await Promise.all([
                loadFeatureFlagsFromDb(db, { bypassCache: true }),
                loadKoinoniaAccessModeFromDb(db, { bypassCache: true }),
                dbGet(db, 'SELECT guest_mode_enabled FROM koinonia_screentime_settings WHERE id = 1').catch(() => null)
            ]);
            const guestModeEnabled = stRow && stRow.guest_mode_enabled !== undefined ? Boolean(Number(stRow.guest_mode_enabled)) : true;
            const myTesterScopes = req.auth && req.auth.youthId
                ? await loadUserAccessScopesFromDb(db, req.auth.youthId, { bypassCache: true })
                : {};
            const canManageFeatures = hasFeatureAdminPermission(req.auth);
            const canPreviewFeatures = hasFeaturePreviewPermission(req.auth);
            const canSubmitFeedback = Boolean(canManageFeatures || (myTesterScopes && myTesterScopes.can_submit_feedback));
            const canEnter = canEnterKoinonia({ accessMode, isLeaderPreview: canPreviewFeatures, userScopes: myTesterScopes, isGuest: false });
            return res.status(200).json({
                ok: true,
                features,
                accessMode,
                guestModeEnabled,
                canEnterKoinonia: canEnter,
                catalog: KOINONIA_FEATURE_CATALOG,
                testerScopesCatalog: KOINONIA_TESTER_SCOPES,
                canManageFeatures,
                canPreviewFeatures,
                canModerateIgns: hasIgnModerationPermission(req.auth),
                canViewOnlineRoster: hasOnlineRosterPermission(req.auth),
                canViewChatAuditLogs: hasChatAuditLogPermission(req.auth),
                myTesterScopes,
                canSubmitFeedback
            });
        } catch (err) { return res.status(500).json({ ok: false, error: 'Unable to load feature access settings.' }); }
    });

    app.put('/api/koinonia/settings/features', requireAuth, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!hasFeatureAdminPermission(req.auth)) return res.status(403).json({ ok: false, code: 'FORBIDDEN', error: 'Koinonia Feature Access permission required.' });
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const existing = await loadFeatureFlagsFromDb(db, { bypassCache: true });
            const existingMode = await loadKoinoniaAccessModeFromDb(db, { bypassCache: true });
            const stRow = await dbGet(db, 'SELECT guest_mode_enabled FROM koinonia_screentime_settings WHERE id = 1').catch(() => null);
            const existingGuest = stRow && stRow.guest_mode_enabled !== undefined ? Boolean(Number(stRow.guest_mode_enabled)) : true;
            const hasAccessMode = body.accessMode !== undefined;
            const hasGuestMode = body.guestModeEnabled !== undefined;
            let nextAccessMode = existingMode;
            if (hasAccessMode) {
                const cleanMode = String(body.accessMode || '').trim().toLowerCase();
                if (!KOINONIA_ACCESS_MODE_SET.has(cleanMode)) {
                    return res.status(400).json({ ok: false, error: 'Invalid koinonia accessMode. Must be open or testers_only.' });
                }
                nextAccessMode = cleanMode;
            }
            const nextGuestMode = hasGuestMode ? Boolean(body.guestModeEnabled) : existingGuest;
            let nextFlags = existing;
            const hasExplicitFeatures = body.features !== undefined;
            const hasLegacyFeatureKeys = !hasExplicitFeatures && !hasAccessMode && !hasGuestMode;
            if (hasExplicitFeatures || hasLegacyFeatureKeys) {
                const rawFeatures = hasExplicitFeatures ? body.features : body;
                const check = validateFeatureFlagsInput(rawFeatures, existing);
                if (!check.ok) return res.status(400).json({ ok: false, error: check.error });
                nextFlags = check.flags;
            }
            const nowTs = getNowTs();
            await dbRun(db, 'INSERT OR IGNORE INTO koinonia_screentime_settings (id) VALUES (1)', []);
            await dbRun(
                db,
                'UPDATE koinonia_screentime_settings SET feature_flags_json = ?, koinonia_access_mode = ?, guest_mode_enabled = ?, updated_at = ? WHERE id = 1',
                [JSON.stringify(nextFlags), nextAccessMode, nextGuestMode ? 1 : 0, nowTs]
            );
            invalidateFeatureFlagsCache(db);
            invalidateKoinoniaAccessModeCache(db);
            if (typeof logActivity === 'function') {
                try {
                    const summary = 'mode:' + nextAccessMode + ',guest:' + (nextGuestMode ? 1 : 0) + ',' + Object.entries(nextFlags).map(([k, v]) => k + ':' + v.state).join(',');
                    logActivity(req, 'KOINONIA_FEATURES_UPDATED', summary.slice(0, 220));
                } catch (_e) {}
            }
            return res.status(200).json({ ok: true, features: nextFlags, accessMode: nextAccessMode, guestModeEnabled: nextGuestMode, catalog: KOINONIA_FEATURE_CATALOG });
        } catch (err) { return res.status(500).json({ ok: false, error: 'Unable to save feature access settings.' }); }
    });

    // v202 — Per-User "Game Test / Dev Crew" Access Controls & Feedback Inbox (ZERO PII)
    const testerFeedbackRateMap = new Map();
    const TESTER_FEEDBACK_WINDOW_MS = 10 * 60 * 1000;
    const TESTER_FEEDBACK_MAX_PER_WINDOW = 5;

    async function querySafeYouthRows(sqlWithAff, sqlFallback, params) {
        try {
            return await dbAll(db, sqlWithAff, params);
        } catch (_err) {
            return dbAll(db, sqlFallback, params);
        }
    }

    app.get('/api/koinonia/torchlabs/assets', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!hasFeatureAdminPermission(req.auth)) {
                return res.status(403).json({
                    ok: false,
                    code: 'FORBIDDEN',
                    error: 'Koinonia Feature Access permission required to inspect TorchLabs 3D assets.'
                });
            }
            const report = scanTorchLabsAssetsDirectory();
            return res.status(200).json({
                ok: true,
                budgets: report.budgets,
                slots: report.slots,
                files: report.files
            });
        } catch (_err) {
            return res.status(500).json({ ok: false, error: 'Unable to inspect TorchLabs 3D assets.' });
        }
    });

    app.get('/api/koinonia/moderation/testers', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!hasFeatureAdminPermission(req.auth)) {
                return res.status(403).json({ ok: false, code: 'FORBIDDEN', error: 'Koinonia Feature Access permission required.' });
            }
            const rawQ = String((req.query && req.query.q) || '').trim().slice(0, 60);
            const activeRows = await querySafeYouthRows(
                `SELECT a.youth_id, a.scopes_json, a.note, a.updated_by_user_id, a.updated_at, y.name, y.affiliation_type
                 FROM koinonia_user_access a
                 INNER JOIN youth y ON y.id = a.youth_id
                 ORDER BY a.updated_at DESC, a.youth_id ASC
                 LIMIT 100`,
                `SELECT a.youth_id, a.scopes_json, a.note, a.updated_by_user_id, a.updated_at, y.name, NULL AS affiliation_type
                 FROM koinonia_user_access a
                 INNER JOIN youth y ON y.id = a.youth_id
                 ORDER BY a.updated_at DESC, a.youth_id ASC
                 LIMIT 100`,
                []
            );
            const testers = activeRows.map((r) => ({
                youthId: Number(r.youth_id),
                name: String(r.name || ''),
                affiliationType: r.affiliation_type ? String(r.affiliation_type) : null,
                scopes: parseUserAccessScopes(r.scopes_json),
                note: r.note ? String(r.note) : '',
                updatedAt: r.updated_at || null
            }));

            let candidates = [];
            if (rawQ.length > 0) {
                const like = `%${rawQ}%`;
                const found = await querySafeYouthRows(
                    `SELECT id, name, affiliation_type FROM youth WHERE LOWER(name) LIKE LOWER(?) ORDER BY name ASC LIMIT 20`,
                    `SELECT id, name, NULL AS affiliation_type FROM youth WHERE LOWER(name) LIKE LOWER(?) ORDER BY name ASC LIMIT 20`,
                    [like]
                );
                candidates = found.map((y) => ({
                    youthId: Number(y.id),
                    name: String(y.name || ''),
                    affiliationType: y.affiliation_type ? String(y.affiliation_type) : null
                }));
            }

            return res.status(200).json({
                ok: true,
                scopesCatalog: KOINONIA_TESTER_SCOPES,
                testers,
                candidates
            });
        } catch (err) {
            console.error('[KOINONIA] GET /moderation/testers failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Test Crew list.' });
        }
    });

    app.put('/api/koinonia/moderation/testers/:youthId', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!hasFeatureAdminPermission(req.auth)) {
                return res.status(403).json({ ok: false, code: 'FORBIDDEN', error: 'Koinonia Feature Access permission required.' });
            }
            const youthId = Math.floor(Number(req.params.youthId));
            if (!Number.isInteger(youthId) || youthId <= 0) {
                return res.status(400).json({ ok: false, error: 'Valid youthId is required.' });
            }
            const member = await dbGet(db, 'SELECT id, name FROM youth WHERE id = ? LIMIT 1', [youthId]);
            if (!member) {
                return res.status(404).json({ ok: false, error: 'Member not found.' });
            }
            const body = (req.body && typeof req.body === 'object') ? req.body : {};
            const check = validateUserAccessScopesInput(body.scopes !== undefined ? body.scopes : body);
            if (!check.ok) {
                return res.status(400).json({ ok: false, error: check.error });
            }
            const note = sanitizeTesterNote(body.note || '');
            const nowTs = getNowTs();
            const updatedBy = req.auth && req.auth.userId ? Number(req.auth.userId) : null;
            await dbRun(
                db,
                `INSERT INTO koinonia_user_access (youth_id, scopes_json, note, updated_by_user_id, updated_at)
                 VALUES (?, ?, ?, ?, ?)
                 ON CONFLICT(youth_id) DO UPDATE SET
                   scopes_json = excluded.scopes_json,
                   note = excluded.note,
                   updated_by_user_id = excluded.updated_by_user_id,
                   updated_at = excluded.updated_at`,
                [youthId, JSON.stringify(check.scopes), note, updatedBy, nowTs]
            );
            invalidateUserAccessCache(db, youthId);
            return res.status(200).json({
                ok: true,
                youthId,
                name: String(member.name || ''),
                scopes: check.scopes,
                note,
                updatedAt: nowTs
            });
        } catch (err) {
            console.error('[KOINONIA] PUT /moderation/testers failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to update tester scopes.' });
        }
    });

    app.delete('/api/koinonia/moderation/testers/:youthId', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!hasFeatureAdminPermission(req.auth)) {
                return res.status(403).json({ ok: false, code: 'FORBIDDEN', error: 'Koinonia Feature Access permission required.' });
            }
            const youthId = Math.floor(Number(req.params.youthId));
            if (!Number.isInteger(youthId) || youthId <= 0) {
                return res.status(400).json({ ok: false, error: 'Valid youthId is required.' });
            }
            await dbRun(db, 'DELETE FROM koinonia_user_access WHERE youth_id = ?', [youthId]);
            invalidateUserAccessCache(db, youthId);
            return res.status(200).json({ ok: true, youthId, revoked: true });
        } catch (err) {
            console.error('[KOINONIA] DELETE /moderation/testers failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to revoke tester access.' });
        }
    });

    app.get('/api/koinonia/moderation/tester-feedback', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!hasFeatureAdminPermission(req.auth)) {
                return res.status(403).json({ ok: false, code: 'FORBIDDEN', error: 'Koinonia Feature Access permission required.' });
            }
            const statusFilter = String((req.query && req.query.status) || 'all').trim().toLowerCase();
            const whereSql = (statusFilter === 'open' || statusFilter === 'resolved') ? 'WHERE f.status = ?' : '';
            const params = (statusFilter === 'open' || statusFilter === 'resolved') ? [statusFilter] : [];
            const rows = await dbAll(
                db,
                `SELECT f.id, f.youth_id, f.area, f.category, f.message, f.status, f.created_at, y.name
                 FROM koinonia_tester_feedback f
                 INNER JOIN youth y ON y.id = f.youth_id
                 ${whereSql}
                 ORDER BY CASE WHEN f.status = 'open' THEN 0 ELSE 1 END, f.created_at DESC, f.id DESC
                 LIMIT 100`,
                params
            );
            const items = rows.map((r) => ({
                id: Number(r.id),
                youthId: Number(r.youth_id),
                name: String(r.name || ''),
                area: String(r.area || ''),
                category: String(r.category || ''),
                message: String(r.message || ''),
                status: String(r.status || 'open'),
                createdAt: r.created_at || null
            }));
            return res.status(200).json({ ok: true, items, areas: TESTER_FEEDBACK_AREAS, categories: TESTER_FEEDBACK_CATEGORIES });
        } catch (err) {
            console.error('[KOINONIA] GET /moderation/tester-feedback failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load tester feedback.' });
        }
    });

    app.post('/api/koinonia/moderation/tester-feedback/:id/resolve', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!hasFeatureAdminPermission(req.auth)) {
                return res.status(403).json({ ok: false, code: 'FORBIDDEN', error: 'Koinonia Feature Access permission required.' });
            }
            const id = Math.floor(Number(req.params.id));
            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({ ok: false, error: 'Valid feedback id is required.' });
            }
            const row = await dbGet(db, 'SELECT id FROM koinonia_tester_feedback WHERE id = ? LIMIT 1', [id]);
            if (!row) {
                return res.status(404).json({ ok: false, error: 'Feedback entry not found.' });
            }
            await dbRun(db, "UPDATE koinonia_tester_feedback SET status = 'resolved' WHERE id = ?", [id]);
            return res.status(200).json({ ok: true, id, status: 'resolved' });
        } catch (err) {
            console.error('[KOINONIA] POST /moderation/tester-feedback/resolve failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to resolve tester feedback.' });
        }
    });

    app.post('/api/koinonia/tester-feedback', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = req.auth && req.auth.youthId ? Number(req.auth.youthId) : 0;
            if (!Number.isInteger(youthId) || youthId <= 0) {
                return res.status(403).json({ ok: false, code: 'FORBIDDEN', error: 'Linked member profile required.' });
            }
            const isLeader = hasFeatureAdminPermission(req.auth);
            const scopes = await loadUserAccessScopesFromDb(db, youthId, { bypassCache: true });
            if (!isLeader && !(scopes && scopes.can_submit_feedback)) {
                return res.status(403).json({ ok: false, code: 'FORBIDDEN', error: 'Tester feedback scope required.' });
            }
            const nowMs = Date.now();
            const recent = (testerFeedbackRateMap.get(youthId) || []).filter((ts) => (nowMs - ts) < TESTER_FEEDBACK_WINDOW_MS);
            if (recent.length >= TESTER_FEEDBACK_MAX_PER_WINDOW) {
                return res.status(429).json({ ok: false, code: 'RATE_LIMITED', error: 'Please wait a few minutes before sending more tester notes.' });
            }
            const body = (req.body && typeof req.body === 'object') ? req.body : {};
            const area = String(body.area || '').trim().toLowerCase();
            const category = String(body.category || '').trim().toLowerCase();
            if (!TESTER_FEEDBACK_AREA_SET.has(area)) {
                return res.status(400).json({ ok: false, error: 'Invalid feedback area.' });
            }
            if (!TESTER_FEEDBACK_CATEGORY_SET.has(category)) {
                return res.status(400).json({ ok: false, error: 'Invalid feedback category.' });
            }
            const cleanMsg = sanitizeTesterFeedbackMessage(body.message);
            if (cleanMsg.length < 3 || cleanMsg.length > 400) {
                return res.status(400).json({ ok: false, error: 'Feedback message must be between 3 and 400 characters.' });
            }
            const createdAt = getNowTs();
            const insertRes = await dbRun(
                db,
                `INSERT INTO koinonia_tester_feedback (youth_id, area, category, message, status, created_at)
                 VALUES (?, ?, ?, ?, 'open', ?)`,
                [youthId, area, category, cleanMsg, createdAt]
            );
            recent.push(nowMs);
            testerFeedbackRateMap.set(youthId, recent);
            return res.status(201).json({
                ok: true,
                id: Number(insertRes && insertRes.lastID) || 0,
                area,
                category,
                message: cleanMsg,
                status: 'open',
                createdAt
            });
        } catch (err) {
            console.error('[KOINONIA] POST /tester-feedback failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to submit tester feedback.' });
        }
    });

    // v220 / v221 — Leader-Only Live Online Roster (On-Click In-Memory Read, RBAC-Gated, Zero Per-Step DB Load)
    function formatRosterIgn(raw, fallback = 'Friend') {
        const trimmed = String(raw == null ? '' : raw).trim();
        if (!trimmed) return fallback;
        if (/^I Am Loved(?: \d+)?$/.test(trimmed)) return trimmed;
        const firstToken = trimmed.split(/\s+/)[0] || trimmed;
        return firstToken.slice(0, 8) || fallback;
    }

    function formatLiveActivityLocation(hub, roomKey) {
        const cleanHub = String(hub || '').trim().toLowerCase();
        const cleanRoom = String(roomKey || '').trim();
        if (cleanHub === 'dawnbreak') {
            const m = cleanRoom.match(/day[-_: ]?(\d{1,2})/i);
            return m ? `Dawnbreak · Day ${Number(m[1])}` : 'Dawnbreak 3D';
        }
        if (cleanHub === 'summit_trials' || cleanHub === 'summit') return 'Summit Trials';
        if (cleanHub === 'builders_bay' || cleanHub === 'builders') return 'Builders Bay';
        if (cleanHub === 'sports_fest' || cleanHub === 'sports') {
            if (/basketball[-_ ]?3v3/i.test(cleanRoom)) return 'Sports Fest · Coastal 3v3 Basketball';
            if (/beach[-_ ]?tennis/i.test(cleanRoom)) return 'Sports Fest · Beach Tennis';
            if (/pickleball/i.test(cleanRoom)) return 'Sports Fest · Pickleball';
            if (/volley/i.test(cleanRoom)) return 'Sports Fest · Volley Rally';
            if (/penalty/i.test(cleanRoom)) return 'Sports Fest · Penalty Kick';
            if (/hoops/i.test(cleanRoom)) return 'Sports Fest · Free-Throw Hoops';
            if (/sprint/i.test(cleanRoom)) return 'Sports Fest · Sprint Relay';
            return 'Sports Fest';
        }
        if (cleanHub === 'campaigns') return 'Campaigns';
        if (cleanHub === 'story_rescue') return 'Bible Story Rescue';
        if (cleanHub === 'alpha_youth') return 'Alpha Youth';
        return 'Main Island · Exploring';
    }

    function formatSportsWsLocation(sportSlug, mode) {
        const slug = String(sportSlug || 'pickleball').trim().toLowerCase();
        const cleanMode = mode ? String(mode).trim() : '';
        if (slug === 'beach-tennis') {
            return cleanMode
                ? `Sports Fest · Beach Tennis (${cleanMode})`
                : 'Sports Fest · Beach Tennis';
        }
        if (slug === 'penalty-kick') {
            return 'Sports Fest · 3v3 Penalty Showdown';
        }
        if (slug === 'hoops-showdown') {
            return 'Sports Fest · 3v3 Hoops Showdown';
        }
        if (slug === 'basketball-3v3') {
            return 'Sports Fest · Coastal 3v3 Basketball';
        }
        const sportLabel = slug === 'volley-rally' ? 'Volley Rally' : 'Pickleball';
        return cleanMode
            ? `Sports Fest · ${sportLabel} (${cleanMode})`
            : `Sports Fest · ${sportLabel}`;
    }

    function formatDawnbreakWsLocation(dayNumber, mode) {
        const dayNum = Math.max(1, Math.min(30, Math.floor(Number(dayNumber) || 1)));
        const modeLabel = String(mode || '').trim().toLowerCase() === 'clash_2v2' ? '2v2 Clash' : 'Co-Op';
        return `Dawnbreak · Day ${dayNum} (${modeLabel})`;
    }

    function formatSummitWsLocation(courseSlug) {
        const slug = String(courseSlug || 'sky-ridge-run').trim().toLowerCase();
        const title = slug === 'harbor-crane-gauntlet'
            ? 'Harbor Wave Regatta'
            : (slug === 'starlight-spire-climb' ? 'Starlight Courtyard' : 'Sky Ridge Run');
        return `Summit Trials · ${title} (Live Race)`;
    }

    app.get('/api/koinonia/moderation/online-roster', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!hasOnlineRosterPermission(req.auth)) {
                return res.status(403).json({ ok: false, code: 'FORBIDDEN', error: 'Online players roster permission required.' });
            }
            const nowMs = Date.now();
            pruneLivePresence(nowMs);
            const byActorKey = new Map();
            const memberIds = new Set();

            const upsertRosterEntry = (ak, { actorType, youthId, displayName, location, locRank = 1, updatedAt }) => {
                const key = String(ak || '').trim();
                if (!key) return;
                const parsedYid = Number.isInteger(Number(youthId)) && Number(youthId) > 0 ? Number(youthId) : null;
                const resolvedType = (parsedYid || actorType === 'member') ? 'member' : 'guest';
                if (parsedYid) memberIds.add(parsedYid);
                const ts = Number(updatedAt) || nowMs;
                const existing = byActorKey.get(key);
                if (!existing) {
                    byActorKey.set(key, {
                        actorKey: key,
                        actorType: resolvedType,
                        youthId: parsedYid,
                        displayName: String(displayName || (resolvedType === 'guest' ? 'Guest' : 'Friend')).slice(0, 24),
                        location: location || 'Main Island · Exploring',
                        locRank,
                        updatedAt: ts
                    });
                    return;
                }
                if (parsedYid && !existing.youthId) {
                    existing.youthId = parsedYid;
                    existing.actorType = 'member';
                }
                if (ts > existing.updatedAt) existing.updatedAt = ts;
                if (locRank > existing.locRank || (locRank === existing.locRank && ts >= existing.updatedAt && location)) {
                    existing.location = location || existing.location;
                    existing.locRank = Math.max(existing.locRank, locRank);
                }
            };

            // 1. Main Island Member Presence (livePresenceMap)
            for (const entry of livePresenceMap.values()) {
                if (!entry || !entry.youthId) continue;
                const yid = Number(entry.youthId);
                const ak = entry.actorKey || deriveMemberOpaqueKey('member', yid);
                const loc = entry.seatIndex !== null && entry.seatIndex !== undefined
                    ? ('Main Island · Campfire Seat ' + (Number(entry.seatIndex) + 1))
                    : 'Main Island · Exploring';
                upsertRosterEntry(ak, {
                    actorType: 'member',
                    youthId: yid,
                    displayName: entry.firstName || entry.displayName || 'Friend',
                    location: loc,
                    locRank: 1,
                    updatedAt: entry.updatedAt
                });
            }

            // 2. Main Island Unified Presence (Guests + Members heartbeating via /api/koinonia/public/presence)
            for (const [ak, entry] of unifiedPresenceMap.entries()) {
                if (!entry) continue;
                const seenAt = Number(entry.lastSeenMs || entry.updatedAt) || 0;
                if (seenAt > 0 && (nowMs - seenAt) > LIVE_PRESENCE_TTL_MS) continue;
                const yid = entry.youthId && Number(entry.youthId) > 0 ? Number(entry.youthId) : null;
                const isMember = Boolean(yid) || entry.actorType === 'member' || entry.badgeKind === 'member';
                const loc = entry.seat !== null && entry.seat !== undefined
                    ? ('Main Island · Campfire Seat ' + (Number(entry.seat) + 1))
                    : 'Main Island · Exploring';
                upsertRosterEntry(ak, {
                    actorType: isMember ? 'member' : 'guest',
                    youthId: yid,
                    displayName: entry.displayName || entry.firstName || (isMember ? 'Friend' : 'Guest'),
                    location: loc,
                    locRank: 1,
                    updatedAt: seenAt || nowMs
                });
            }

            // 3. In-Game Live Activity Roster (Dawnbreak, Summit Trials, Builders Bay, Sports Fest, Campaigns)
            const liveActivityRoster = (app.locals && typeof app.locals.getKoinoniaLiveActivityRoster === 'function')
                ? app.locals.getKoinoniaLiveActivityRoster()
                : [];
            for (let i = 0; i < liveActivityRoster.length; i += 1) {
                const act = liveActivityRoster[i];
                if (!act || !act.actorKey) continue;
                upsertRosterEntry(act.actorKey, {
                    actorType: act.actorType,
                    youthId: act.youthId,
                    displayName: act.displayName,
                    location: formatLiveActivityLocation(act.hub, act.roomKey),
                    locRank: 2,
                    updatedAt: act.updatedAt
                });
            }

            // 4. Live WebSocket Sports Rooms (Coastal Pickleball 1v1/2v2, Beach Volley Rally 2v2/3v3)
            const sportsWsRoster = (app.locals && app.locals.koinoniaSportsWs && typeof app.locals.koinoniaSportsWs.getActiveSportsRosterEntries === 'function')
                ? app.locals.koinoniaSportsWs.getActiveSportsRosterEntries()
                : [];
            for (let i = 0; i < sportsWsRoster.length; i += 1) {
                const sp = sportsWsRoster[i];
                if (!sp || !sp.actorKey) continue;
                upsertRosterEntry(sp.actorKey, {
                    actorType: sp.actorType,
                    youthId: sp.youthId,
                    displayName: sp.displayName,
                    location: formatSportsWsLocation(sp.sportSlug, sp.mode),
                    locRank: 3,
                    updatedAt: sp.updatedAt
                });
            }

            // 5. Live WebSocket Dawnbreak Co-Op & 2v2 Clash Rooms
            const dawnbreakWsRoster = (app.locals && app.locals.koinoniaDawnbreakWs && typeof app.locals.koinoniaDawnbreakWs.getActiveDawnbreakRosterEntries === 'function')
                ? app.locals.koinoniaDawnbreakWs.getActiveDawnbreakRosterEntries()
                : [];
            for (let i = 0; i < dawnbreakWsRoster.length; i += 1) {
                const dbEntry = dawnbreakWsRoster[i];
                if (!dbEntry || !dbEntry.actorKey) continue;
                upsertRosterEntry(dbEntry.actorKey, {
                    actorType: dbEntry.actorType,
                    youthId: dbEntry.youthId,
                    displayName: dbEntry.displayName,
                    location: formatDawnbreakWsLocation(dbEntry.dayNumber, dbEntry.mode),
                    locRank: 3,
                    updatedAt: dbEntry.updatedAt
                });
            }

            // 6. Live WebSocket Summit Trials 2–4P Race Rooms
            const summitWsRoster = (app.locals && app.locals.koinoniaSummitWs && typeof app.locals.koinoniaSummitWs.getActiveSummitRosterEntries === 'function')
                ? app.locals.koinoniaSummitWs.getActiveSummitRosterEntries()
                : [];
            for (let i = 0; i < summitWsRoster.length; i += 1) {
                const smEntry = summitWsRoster[i];
                if (!smEntry || !smEntry.actorKey) continue;
                upsertRosterEntry(smEntry.actorKey, {
                    actorType: smEntry.actorType,
                    youthId: smEntry.youthId,
                    displayName: smEntry.displayName,
                    location: formatSummitWsLocation(smEntry.courseSlug),
                    locRank: 3,
                    updatedAt: smEntry.updatedAt
                });
            }

            const memberMeta = new Map();
            const testerSet = new Set();
            const incogSet = new Set();
            const idList = Array.from(memberIds).filter((n) => Number.isInteger(n) && n > 0);
            if (idList.length > 0) {
                const ph = idList.map(() => '?').join(',');
                const [yRows, pRows, tRows] = await Promise.all([
                    dbAll(db, `SELECT id, name FROM youth WHERE id IN (${ph})`, idList).catch(() => []),
                    dbAll(db, `SELECT youth_id, koinonia_alias, COALESCE(incognito_mode, 0) AS incognito_mode FROM koinonia_preferences WHERE youth_id IN (${ph})`, idList).catch(() => []),
                    dbAll(db, `SELECT youth_id, scopes_json FROM koinonia_user_access WHERE youth_id IN (${ph})`, idList).catch(() => [])
                ]);
                for (const r of yRows) memberMeta.set(Number(r.id), { name: String(r.name || '').trim(), alias: '' });
                for (const p of pRows) {
                    const cur = memberMeta.get(Number(p.youth_id)) || { name: '', alias: '' };
                    if (p.koinonia_alias) cur.alias = String(p.koinonia_alias).trim();
                    memberMeta.set(Number(p.youth_id), cur);
                    if (Number(p.incognito_mode) === 1) incogSet.add(Number(p.youth_id));
                }
                for (const t of tRows) {
                    const sc = parseUserAccessScopes(t.scopes_json);
                    if (Object.values(sc).some((v) => v === true)) testerSet.add(Number(t.youth_id));
                }
            }

            const players = [];
            let incognitoCount = 0;
            for (const item of byActorKey.values()) {
                if (item.youthId && incogSet.has(item.youthId)) {
                    incognitoCount += 1;
                    continue;
                }
                const meta = item.youthId ? memberMeta.get(item.youthId) : null;
                const portalName = (meta && meta.name) ? meta.name : '';
                const rawIgn = (meta && meta.alias) ? meta.alias : (item.displayName || portalName || (item.actorType === 'guest' ? 'Guest' : 'Friend'));
                const ign = formatRosterIgn(rawIgn, item.actorType === 'guest' ? 'Guest' : 'Friend');
                const roleBadge = item.actorType === 'guest'
                    ? 'Guest'
                    : (item.youthId && testerSet.has(item.youthId) ? 'TorchLabs Tester' : 'Member');
                players.push({
                    actorKey: item.actorKey,
                    actorType: item.actorType,
                    displayName: ign,
                    portalName,
                    roleBadge,
                    location: item.location || 'Main Island · Exploring',
                    lastSeenSec: Math.max(0, Math.round((nowMs - item.updatedAt) / 1000))
                });
            }
            players.sort((a, b) => a.lastSeenSec - b.lastSeenSec || a.displayName.localeCompare(b.displayName));

            const hub = app.locals && app.locals.koinoniaPresenceHub;
            const sseConnections = hub && hub.clients ? hub.clients.size : 0;
            const liveActivity = (app.locals && typeof app.locals.getKoinoniaLiveActivitySummary === 'function')
                ? app.locals.getKoinoniaLiveActivitySummary()
                : null;
            const countsByHub = (liveActivity && liveActivity.countsByHub && typeof liveActivity.countsByHub === 'object') ? liveActivity.countsByHub : {};
            const totalOnline = Math.max(players.length + incognitoCount, Number(liveActivity && liveActivity.totalActive) || 0);

            return res.status(200).json({
                ok: true,
                totalOnline,
                visibleCount: players.length,
                incognitoCount,
                sseConnections,
                activeSportsRooms: (app.locals && app.locals.koinoniaSportsWs && typeof app.locals.koinoniaSportsWs.getActiveSportsRoomCount === 'function')
                    ? app.locals.koinoniaSportsWs.getActiveSportsRoomCount()
                    : 0,
                activeDawnbreakRooms: (app.locals && app.locals.koinoniaDawnbreakWs && typeof app.locals.koinoniaDawnbreakWs.getActiveRoomCount === 'function')
                    ? app.locals.koinoniaDawnbreakWs.getActiveRoomCount()
                    : 0,
                activeSummitRooms: (app.locals && app.locals.koinoniaSummitWs && typeof app.locals.koinoniaSummitWs.getActiveRoomCount === 'function')
                    ? app.locals.koinoniaSummitWs.getActiveRoomCount()
                    : 0,
                countsByHub,
                players,
                generatedAt: getNowTs()
            });
        } catch (err) {
            console.error('[KOINONIA] GET /moderation/online-roster failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load online players roster.' });
        }
    });

    // v198 — Koinonia IGN Moderation ('I Am Loved' Anti-Troll Shield)
    app.get('/api/koinonia/moderation/igns', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!hasIgnModerationPermission(req.auth)) return res.status(403).json({ ok: false, code: 'FORBIDDEN', error: 'IGN moderation permission required.' });
            const [memberRows, guestRows] = await Promise.all([
                dbAll(db, "SELECT p.youth_id, p.koinonia_alias, p.alias_locked_until, p.updated_at FROM koinonia_preferences p WHERE p.koinonia_alias IS NOT NULL AND TRIM(p.koinonia_alias) != '' ORDER BY p.updated_at DESC LIMIT 60"),
                dbAll(db, "SELECT id, display_name, alias_locked_until, last_seen_at FROM koinonia_guests WHERE is_active = 1 ORDER BY last_seen_at DESC LIMIT 60")
            ]);
            const nowMs = Date.now();
            const items = [];
            for (const m of memberRows) {
                const ak = deriveGuestOrMemberOpaqueKey('member', m.youth_id);
                const online = Boolean(livePresenceMap.has(Number(m.youth_id)) || unifiedPresenceMap.has(ak));
                items.push({ actorKey: ak, actorType: 'member', targetId: String(m.youth_id), displayName: String(m.koinonia_alias || ''), isModerated: isModeratedLovedName(m.koinonia_alias), lockedUntil: m.alias_locked_until || null, isLocked: Boolean(m.alias_locked_until && Date.parse(m.alias_locked_until) > nowMs), online });
            }
            for (const g of guestRows) {
                const ak = deriveGuestOrMemberOpaqueKey('guest', g.id);
                const online = Boolean(unifiedPresenceMap.has(ak));
                items.push({ actorKey: ak, actorType: 'guest', targetId: String(g.id), displayName: String(g.display_name || ''), isModerated: isModeratedLovedName(g.display_name), lockedUntil: g.alias_locked_until || null, isLocked: Boolean(g.alias_locked_until && Date.parse(g.alias_locked_until) > nowMs), online });
            }
            items.sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0));
            return res.status(200).json({ ok: true, players: items });
        } catch (err) { return res.status(500).json({ ok: false, error: 'Unable to load Koinonia IGN list.' }); }
    });

    // =========================================================================
    // v240 — GOAL 2: LEADER-ONLY CHAT SAFETY AUDIT LOG & PRIVATE ALERTS
    // =========================================================================
    async function loadChatAlertCounts() {
        const row = await dbGet(
            db,
            `SELECT
                SUM(CASE WHEN was_flagged = 1 AND alert_reviewed_at IS NULL THEN 1 ELSE 0 END) AS unread_flagged,
                SUM(CASE WHEN was_flagged = 1 THEN 1 ELSE 0 END) AS total_flagged
             FROM coop_chat_audit_logs`
        ).catch(() => null);
        return {
            unreadFlaggedCount: Number(row && row.unread_flagged) || 0,
            totalFlaggedCount: Number(row && row.total_flagged) || 0
        };
    }

    app.get('/api/koinonia/moderation/chat-alerts/count', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!hasChatAuditLogPermission(req.auth)) {
                return res.status(403).json({ ok: false, code: 'FORBIDDEN', error: 'Chat safety audit log permission required.' });
            }
            const counts = await loadChatAlertCounts();
            return res.status(200).json({ ok: true, ...counts });
        } catch (err) {
            console.error('[KOINONIA] GET /moderation/chat-alerts/count failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load chat safety alert count.' });
        }
    });

    app.get('/api/koinonia/moderation/chat-logs', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!hasChatAuditLogPermission(req.auth)) {
                return res.status(403).json({ ok: false, code: 'FORBIDDEN', error: 'Chat safety audit log permission required.' });
            }
            const flaggedOnly = String(req.query.flaggedOnly || '').trim().toLowerCase();
            const onlyFlagged = flaggedOnly === '1' || flaggedOnly === 'true';
            const rawLimit = Number(req.query.limit);
            const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, Math.floor(rawLimit))) : 50;
            const search = String(req.query.search || '').trim().toLowerCase().slice(0, 80);

            const whereClauses = [];
            const params = [];
            if (onlyFlagged) {
                whereClauses.push('was_flagged = 1');
            }
            if (search) {
                const like = `%${search}%`;
                whereClauses.push('(LOWER(sender_ign) LIKE ? OR LOWER(sender_portal_name) LIKE ? OR LOWER(room_code) LIKE ? OR LOWER(context_type) LIKE ? OR LOWER(censored_message) LIKE ? OR LOWER(raw_message) LIKE ?)');
                params.push(like, like, like, like, like, like);
            }
            const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
            params.push(limit);

            const [rows, counts] = await Promise.all([
                dbAll(
                    db,
                    `SELECT id, room_code, context_type, sender_youth_id, sender_ign, sender_portal_name,
                            raw_message, censored_message, was_flagged, matched_terms_json,
                            alert_reviewed_at, alert_reviewed_by, created_at
                     FROM coop_chat_audit_logs
                     ${whereSql}
                     ORDER BY id DESC
                     LIMIT ?`,
                    params
                ),
                loadChatAlertCounts()
            ]);

            const logs = (Array.isArray(rows) ? rows : []).map((r) => {
                let matchedTerms = [];
                try {
                    const parsed = JSON.parse(r.matched_terms_json || '[]');
                    if (Array.isArray(parsed)) matchedTerms = parsed.map((t) => String(t));
                } catch (_err) {}
                return {
                    id: Number(r.id),
                    roomCode: String(r.room_code || ''),
                    contextType: String(r.context_type || 'lobby'),
                    senderYouthId: r.sender_youth_id !== null && r.sender_youth_id !== undefined ? Number(r.sender_youth_id) : null,
                    senderIgn: String(r.sender_ign || ''),
                    senderPortalName: String(r.sender_portal_name || ''),
                    rawMessage: String(r.raw_message || ''),
                    censoredMessage: String(r.censored_message || ''),
                    wasFlagged: Number(r.was_flagged) === 1,
                    matchedTerms,
                    alertReviewedAt: r.alert_reviewed_at || null,
                    alertReviewedBy: r.alert_reviewed_by !== null && r.alert_reviewed_by !== undefined ? Number(r.alert_reviewed_by) : null,
                    createdAt: String(r.created_at || '')
                };
            });

            return res.status(200).json({
                ok: true,
                logs,
                unreadFlaggedCount: counts.unreadFlaggedCount,
                totalFlaggedCount: counts.totalFlaggedCount
            });
        } catch (err) {
            console.error('[KOINONIA] GET /moderation/chat-logs failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load chat safety audit logs.' });
        }
    });

    app.post('/api/koinonia/moderation/chat-logs/:id/review', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!hasChatAuditLogPermission(req.auth)) {
                return res.status(403).json({ ok: false, code: 'FORBIDDEN', error: 'Chat safety audit log permission required.' });
            }
            const logId = Number(req.params.id);
            if (!Number.isInteger(logId) || logId <= 0) {
                return res.status(400).json({ ok: false, code: 'INVALID_ID', error: 'Valid chat log ID is required.' });
            }
            const existing = await dbGet(db, 'SELECT id FROM coop_chat_audit_logs WHERE id = ? LIMIT 1', [logId]);
            if (!existing) {
                return res.status(404).json({ ok: false, code: 'NOT_FOUND', error: 'Chat audit log entry not found.' });
            }
            const reviewedAt = getNowTs();
            const reviewedBy = Number(req.auth.userId || req.auth.youthId || 0) || 0;
            await dbRun(
                db,
                'UPDATE coop_chat_audit_logs SET alert_reviewed_at = ?, alert_reviewed_by = ? WHERE id = ?',
                [reviewedAt, reviewedBy, logId]
            );
            const counts = await loadChatAlertCounts();
            return res.status(200).json({
                ok: true,
                id: logId,
                alertReviewedAt: reviewedAt,
                alertReviewedBy: reviewedBy,
                unreadFlaggedCount: counts.unreadFlaggedCount,
                totalFlaggedCount: counts.totalFlaggedCount
            });
        } catch (err) {
            console.error('[KOINONIA] POST /moderation/chat-logs/:id/review failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to mark chat alert as reviewed.' });
        }
    });

    // =========================================================================
    // v240 — GOAL 1: LIVE ONLINE PARTY / CO-OP / DUEL INVITE LOBBY + VERIFIED LOBBY CHAT
    // =========================================================================
    const LIVE_LOBBY_MODE_CATALOG = Object.freeze({
        dawnbreak_coop: Object.freeze({ mode: 'dawnbreak_coop', label: 'Dawnbreak Co-Op Quest', category: 'coop', icon: '⚓', maxPlayers: 4 }),
        dawnbreak_clash: Object.freeze({ mode: 'dawnbreak_clash', label: 'Dawnbreak 2v2 Clash', category: 'coop', icon: '⚔️', maxPlayers: 4 }),
        builders_bay: Object.freeze({ mode: 'builders_bay', label: 'Builders Bay Co-Op', category: 'coop', icon: '🏗️', maxPlayers: 4 }),
        pickleball: Object.freeze({ mode: 'pickleball', label: 'Coastal Pickleball', category: 'sports', icon: '🏓', maxPlayers: 4 }),
        beach_volley: Object.freeze({ mode: 'beach_volley', label: 'Beach Volley Rally', category: 'sports', icon: '🏐', maxPlayers: 6 }),
        beach_tennis: Object.freeze({ mode: 'beach_tennis', label: 'Beach Tennis', category: 'sports', icon: '🎾', maxPlayers: 4 }),
        hoops_showdown: Object.freeze({ mode: 'hoops_showdown', label: 'Hoops Showdown', category: 'sports', icon: '🏀', maxPlayers: 6 }),
        basketball_3v3: Object.freeze({ mode: 'basketball_3v3', label: 'Coastal 3v3 Basketball', category: 'sports', icon: '🏀', maxPlayers: 6 }),
        penalty_showdown: Object.freeze({ mode: 'penalty_showdown', label: 'Penalty Showdown', category: 'sports', icon: '⚽', maxPlayers: 6 }),
        summit_race: Object.freeze({ mode: 'summit_race', label: 'Summit Trials Race', category: 'race', icon: '🏔️', maxPlayers: 4 }),
        lantern_coop: Object.freeze({ mode: 'lantern_coop', label: 'Lantern Co-Op', category: 'coop', icon: '🏮', maxPlayers: 4 })
    });
    const LIVE_LOBBY_SUBMODE_RE = /^[A-Za-z0-9_-]{1,24}$/;
    const LIVE_LOBBY_ROOM_CODE_RE = /^[A-Z0-9_-]{2,16}$/;
    const LIVE_PARTY_INVITE_TTL_MS = 3 * 60 * 1000;
    const LIVE_PARTY_INVITE_MAX = 300;
    const LIVE_LOBBY_CHAT_TTL_MS = 30 * 60 * 1000;
    const LIVE_LOBBY_CHAT_MAX_ROOMS = 80;
    const LIVE_LOBBY_CHAT_MAX_MSGS = 30;

    const livePartyInvites = new Map(); // inviteId -> invite record
    const liveLobbyChats = new Map();   // roomCode -> { messages: [], updatedAt: number }
    const lobbyChatCooldowns = new Map(); // actorKey -> lastSentMs

    function pruneLiveLobbyState(nowMs = Date.now()) {
        for (const [invId, inv] of livePartyInvites.entries()) {
            if (!inv || (nowMs - inv.createdAt) > LIVE_PARTY_INVITE_TTL_MS) {
                livePartyInvites.delete(invId);
            }
        }
        if (livePartyInvites.size > LIVE_PARTY_INVITE_MAX) {
            const oldest = Array.from(livePartyInvites.values()).sort((a, b) => a.createdAt - b.createdAt);
            const excess = livePartyInvites.size - LIVE_PARTY_INVITE_MAX;
            for (let i = 0; i < excess; i += 1) livePartyInvites.delete(oldest[i].inviteId);
        }
        for (const [rc, buf] of liveLobbyChats.entries()) {
            if (!buf || (nowMs - buf.updatedAt) > LIVE_LOBBY_CHAT_TTL_MS) {
                liveLobbyChats.delete(rc);
            }
        }
        if (liveLobbyChats.size > LIVE_LOBBY_CHAT_MAX_ROOMS) {
            const oldest = Array.from(liveLobbyChats.entries()).sort((a, b) => a[1].updatedAt - b[1].updatedAt);
            const excess = liveLobbyChats.size - LIVE_LOBBY_CHAT_MAX_ROOMS;
            for (let i = 0; i < excess; i += 1) liveLobbyChats.delete(oldest[i][0]);
        }
        if (lobbyChatCooldowns.size > 1000) {
            for (const [k, ts] of lobbyChatCooldowns.entries()) {
                if ((nowMs - ts) > SQUAD_CHAT_COOLDOWN_MS * 4) lobbyChatCooldowns.delete(k);
            }
        }
    }

    function generateLobbyRoomCode() {
        const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let out = '';
        const bytes = crypto.randomBytes(4);
        for (let i = 0; i < 4; i += 1) out += alphabet[bytes[i] % alphabet.length];
        return out;
    }

    function sanitizeLobbyIgn(raw, fallback = 'Friend') {
        const clean = String(raw == null ? '' : raw)
            .replace(/[\x00-\x1F\x7F<>]/g, '')
            .trim()
            .split(/\s+/)[0] || fallback;
        return clean.slice(0, 8);
    }

    async function collectOnlineNonIncognitoLobbyPlayers({ excludeActorKey = null, excludeYouthId = null } = {}) {
        const nowMs = Date.now();
        pruneLivePresence(nowMs);
        const byActorKey = new Map();
        const memberIds = new Set();

        const upsert = (ak, { actorType, youthId, displayName, avatar, activity, location, inGame = false, locRank = 1, updatedAt }) => {
            const key = String(ak || '').trim();
            if (!key) return;
            const yid = Number.isInteger(Number(youthId)) && Number(youthId) > 0 ? Number(youthId) : null;
            const resolvedType = (yid || actorType === 'member') ? 'member' : 'guest';
            if (yid) memberIds.add(yid);
            const ts = Number(updatedAt) || nowMs;
            const prev = byActorKey.get(key);
            if (!prev) {
                byActorKey.set(key, {
                    actorKey: key,
                    actorType: resolvedType,
                    youthId: yid,
                    displayName: String(displayName || (resolvedType === 'guest' ? 'Guest' : 'Friend')).slice(0, 24),
                    avatar: avatar || null,
                    activity: activity || 'Main Island',
                    location: location || 'Main Island · Exploring',
                    inGame: Boolean(inGame),
                    locRank,
                    updatedAt: ts
                });
                return;
            }
            if (yid && !prev.youthId) { prev.youthId = yid; prev.actorType = 'member'; }
            if (avatar && !prev.avatar) prev.avatar = avatar;
            if (inGame) prev.inGame = true;
            if (ts > prev.updatedAt) prev.updatedAt = ts;
            if (locRank > prev.locRank) {
                prev.activity = activity || prev.activity;
                prev.location = location || prev.location;
                prev.locRank = locRank;
            }
        };

        for (const entry of livePresenceMap.values()) {
            if (!entry || !entry.youthId) continue;
            const yid = Number(entry.youthId);
            const ak = entry.actorKey || deriveMemberOpaqueKey('member', yid);
            const loc = entry.seatIndex !== null && entry.seatIndex !== undefined
                ? `Campfire Seat ${Number(entry.seatIndex) + 1}`
                : 'Exploring Island';
            upsert(ak, {
                actorType: 'member',
                youthId: yid,
                displayName: entry.firstName || entry.displayName || 'Friend',
                avatar: entry.avatar || null,
                activity: 'Main Island',
                location: loc,
                inGame: false,
                locRank: 1,
                updatedAt: entry.updatedAt
            });
        }

        for (const [ak, entry] of unifiedPresenceMap.entries()) {
            if (!entry) continue;
            const seenAt = Number(entry.lastSeenMs || entry.updatedAt) || 0;
            if (seenAt > 0 && (nowMs - seenAt) > LIVE_PRESENCE_TTL_MS) continue;
            const yid = entry.youthId && Number(entry.youthId) > 0 ? Number(entry.youthId) : null;
            const isMember = Boolean(yid) || entry.actorType === 'member' || entry.badgeKind === 'member';
            const loc = entry.seat !== null && entry.seat !== undefined
                ? `Campfire Seat ${Number(entry.seat) + 1}`
                : 'Exploring Island';
            upsert(ak, {
                actorType: isMember ? 'member' : 'guest',
                youthId: yid,
                displayName: entry.displayName || entry.firstName || (isMember ? 'Friend' : 'Guest'),
                avatar: entry.avatar || null,
                activity: 'Main Island',
                location: loc,
                inGame: false,
                locRank: 1,
                updatedAt: seenAt || nowMs
            });
        }

        const liveActivityRoster = (app.locals && typeof app.locals.getKoinoniaLiveActivityRoster === 'function')
            ? app.locals.getKoinoniaLiveActivityRoster()
            : [];
        for (let i = 0; i < liveActivityRoster.length; i += 1) {
            const act = liveActivityRoster[i];
            if (!act || !act.actorKey) continue;
            const loc = formatLiveActivityLocation(act.hub, act.roomKey);
            upsert(act.actorKey, {
                actorType: act.actorType,
                youthId: act.youthId,
                displayName: act.displayName,
                activity: loc,
                location: loc,
                inGame: true,
                locRank: 2,
                updatedAt: act.updatedAt
            });
        }

        const sportsWsRoster = (app.locals && app.locals.koinoniaSportsWs && typeof app.locals.koinoniaSportsWs.getActiveSportsRosterEntries === 'function')
            ? app.locals.koinoniaSportsWs.getActiveSportsRosterEntries()
            : [];
        for (let i = 0; i < sportsWsRoster.length; i += 1) {
            const sp = sportsWsRoster[i];
            if (!sp || !sp.actorKey) continue;
            const loc = formatSportsWsLocation(sp.sportSlug, sp.mode);
            upsert(sp.actorKey, {
                actorType: sp.actorType,
                youthId: sp.youthId,
                displayName: sp.displayName,
                activity: loc,
                location: loc,
                inGame: true,
                locRank: 3,
                updatedAt: sp.updatedAt
            });
        }

        const dawnbreakWsRoster = (app.locals && app.locals.koinoniaDawnbreakWs && typeof app.locals.koinoniaDawnbreakWs.getActiveDawnbreakRosterEntries === 'function')
            ? app.locals.koinoniaDawnbreakWs.getActiveDawnbreakRosterEntries()
            : [];
        for (let i = 0; i < dawnbreakWsRoster.length; i += 1) {
            const dbe = dawnbreakWsRoster[i];
            if (!dbe || !dbe.actorKey) continue;
            const loc = formatDawnbreakWsLocation(dbe.dayNumber, dbe.mode);
            upsert(dbe.actorKey, {
                actorType: dbe.actorType,
                youthId: dbe.youthId,
                displayName: dbe.displayName,
                activity: loc,
                location: loc,
                inGame: true,
                locRank: 3,
                updatedAt: dbe.updatedAt
            });
        }

        const summitWsRoster = (app.locals && app.locals.koinoniaSummitWs && typeof app.locals.koinoniaSummitWs.getActiveSummitRosterEntries === 'function')
            ? app.locals.koinoniaSummitWs.getActiveSummitRosterEntries()
            : [];
        for (let i = 0; i < summitWsRoster.length; i += 1) {
            const sme = summitWsRoster[i];
            if (!sme || !sme.actorKey) continue;
            const loc = formatSummitWsLocation(sme.courseSlug);
            upsert(sme.actorKey, {
                actorType: sme.actorType,
                youthId: sme.youthId,
                displayName: sme.displayName,
                activity: loc,
                location: loc,
                inGame: true,
                locRank: 3,
                updatedAt: sme.updatedAt
            });
        }

        const incogSet = new Set();
        const aliasMap = new Map();
        const firstNameMap = new Map();
        const avatarMap = new Map();
        const idList = Array.from(memberIds).filter((n) => Number.isInteger(n) && n > 0);
        if (idList.length > 0) {
            const ph = idList.map(() => '?').join(',');
            const [pRows, yRows, aRows] = await Promise.all([
                dbAll(db, `SELECT youth_id, koinonia_alias, COALESCE(incognito_mode, 0) AS incognito_mode FROM koinonia_preferences WHERE youth_id IN (${ph})`, idList).catch(() => []),
                dbAll(db, `SELECT id, name FROM youth WHERE id IN (${ph})`, idList).catch(() => []),
                dbAll(db, `SELECT youth_id, robe_color, hair_style, hair_color, skin_tone, accessory, extras_json FROM koinonia_avatars WHERE youth_id IN (${ph})`, idList).catch(() => [])
            ]);
            for (const p of pRows) {
                const yid = Number(p.youth_id);
                if (Number(p.incognito_mode) === 1) incogSet.add(yid);
                if (p.koinonia_alias) aliasMap.set(yid, String(p.koinonia_alias).trim());
            }
            for (const y of yRows) {
                firstNameMap.set(Number(y.id), formatSafePresenceFirstName(y.name));
            }
            for (const a of aRows) {
                const base = sanitizeAvatarConfig({
                    robeColor: a.robe_color,
                    hairStyle: a.hair_style,
                    hairColor: a.hair_color,
                    skinTone: a.skin_tone,
                    accessory: a.accessory
                });
                const extras = sanitizeAvatarExtras(a.extras_json);
                avatarMap.set(Number(a.youth_id), {
                    ...base,
                    headwear: extras.headwear || 'none',
                    backGear: extras.backGear || 'none',
                    aura: extras.aura || 'none'
                });
            }
        }

        const players = [];
        for (const item of byActorKey.values()) {
            if (excludeActorKey && item.actorKey === excludeActorKey) continue;
            if (excludeYouthId && item.youthId && Number(item.youthId) === Number(excludeYouthId)) continue;
            if (item.youthId && incogSet.has(item.youthId)) continue;

            const rawIgn = (item.youthId && aliasMap.get(item.youthId))
                || (item.youthId && firstNameMap.get(item.youthId))
                || item.displayName
                || (item.actorType === 'guest' ? 'Guest' : 'Friend');
            const ign = sanitizeLobbyIgn(rawIgn, item.actorType === 'guest' ? 'Guest' : 'Friend');
            const avatarCfg = (item.youthId && avatarMap.get(item.youthId))
                || (item.avatar && typeof item.avatar === 'object' ? sanitizeAvatarConfig(item.avatar) : { ...DEFAULT_AVATAR_CONFIG });

            players.push({
                actorKey: item.actorKey,
                actorType: item.actorType,
                youthId: item.actorType === 'member' ? item.youthId : null,
                ign,
                avatar: avatarCfg,
                activity: item.activity || 'Main Island',
                location: item.location || 'Exploring Island',
                inGame: Boolean(item.inGame)
            });
        }
        players.sort((a, b) => Number(a.inGame) - Number(b.inGame) || a.ign.localeCompare(b.ign));
        return { players, incogSet, byActorKey };
    }

    function getCallerLobbyIdentity(reqAuth) {
        const youthId = reqAuth && Number.isInteger(Number(reqAuth.youthId)) && Number(reqAuth.youthId) > 0
            ? Number(reqAuth.youthId)
            : null;
        const rawId = youthId || (reqAuth && reqAuth.userId) || 'staff';
        const actorKey = deriveMemberOpaqueKey('member', rawId);
        return { youthId, actorKey };
    }

    async function resolveCallerLobbyIgn(reqAuth) {
        const { youthId } = getCallerLobbyIdentity(reqAuth);
        if (youthId) {
            const pRow = await dbGet(db, 'SELECT koinonia_alias FROM koinonia_preferences WHERE youth_id = ? LIMIT 1', [youthId]).catch(() => null);
            if (pRow && pRow.koinonia_alias && String(pRow.koinonia_alias).trim()) {
                return sanitizeLobbyIgn(pRow.koinonia_alias, 'Friend');
            }
            const yRow = await dbGet(db, 'SELECT name FROM youth WHERE id = ? LIMIT 1', [youthId]).catch(() => null);
            if (yRow && yRow.name) return sanitizeLobbyIgn(formatSafePresenceFirstName(yRow.name), 'Friend');
        }
        return sanitizeLobbyIgn((reqAuth && reqAuth.member && reqAuth.member.name) || (reqAuth && reqAuth.username) || 'Friend', 'Friend');
    }

    function serializePartyInviteForClient(inv) {
        return {
            inviteId: inv.inviteId,
            mode: inv.mode,
            modeLabel: inv.modeLabel,
            modeIcon: inv.modeIcon,
            roomCode: inv.roomCode,
            subMode: inv.subMode || null,
            hostActorKey: inv.hostActorKey,
            hostIgn: inv.hostIgn,
            createdAt: inv.createdAt,
            expiresAt: inv.expiresAt,
            targets: inv.targets.map((t) => ({
                actorKey: t.actorKey,
                ign: t.ign,
                status: t.status
            }))
        };
    }

    app.get('/api/koinonia/lobby/online', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const nowMs = Date.now();
            pruneLiveLobbyState(nowMs);
            const { youthId, actorKey } = getCallerLobbyIdentity(req.auth);
            const { players } = await collectOnlineNonIncognitoLobbyPlayers({
                excludeActorKey: actorKey,
                excludeYouthId: youthId
            });

            const pendingInvites = [];
            const sentInvites = [];
            for (const inv of livePartyInvites.values()) {
                if (nowMs > inv.expiresAt) continue;
                const targetEntry = inv.targets.find((t) => t.actorKey === actorKey || (youthId && t.youthId && Number(t.youthId) === youthId));
                if (targetEntry && targetEntry.status === 'pending') {
                    pendingInvites.push(serializePartyInviteForClient(inv));
                }
                if (inv.hostActorKey === actorKey) {
                    sentInvites.push(serializePartyInviteForClient(inv));
                }
            }

            return res.status(200).json({
                ok: true,
                selfActorKey: actorKey,
                onlineCount: players.length,
                players,
                modes: Object.values(LIVE_LOBBY_MODE_CATALOG),
                pendingInvites,
                sentInvites
            });
        } catch (err) {
            console.error('[KOINONIA] GET /lobby/online failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load online players for live lobby.' });
        }
    });

    app.post('/api/koinonia/lobby/invite', requireAuth, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const nowMs = Date.now();
            pruneLiveLobbyState(nowMs);
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};

            // Strictly reject any free-text custom message
            for (const forbiddenKey of ['message', 'customMessage', 'custom_message', 'text', 'note']) {
                if (body[forbiddenKey] !== undefined && body[forbiddenKey] !== null && String(body[forbiddenKey]).trim() !== '') {
                    return res.status(400).json({
                        ok: false,
                        code: 'FREE_TEXT_FORBIDDEN',
                        error: 'Custom invite messages are not allowed. Choose a whitelisted game mode instead.'
                    });
                }
            }

            const modeKey = String(body.mode || '').trim().toLowerCase();
            const modeMeta = LIVE_LOBBY_MODE_CATALOG[modeKey];
            if (!modeMeta) {
                return res.status(400).json({
                    ok: false,
                    code: 'INVALID_LOBBY_MODE',
                    error: 'Choose a valid game mode to invite friends.'
                });
            }

            const rawSubMode = body.subMode !== undefined && body.subMode !== null ? String(body.subMode).trim() : '';
            if (rawSubMode && !LIVE_LOBBY_SUBMODE_RE.test(rawSubMode)) {
                return res.status(400).json({ ok: false, code: 'INVALID_SUBMODE', error: 'Invalid sub-mode token.' });
            }

            const rawRoomCode = body.roomCode !== undefined && body.roomCode !== null ? String(body.roomCode).trim().toUpperCase() : '';
            if (rawRoomCode && !LIVE_LOBBY_ROOM_CODE_RE.test(rawRoomCode)) {
                return res.status(400).json({ ok: false, code: 'INVALID_ROOM_CODE', error: 'Room code must be 2–16 letters or numbers.' });
            }
            const roomCode = rawRoomCode || generateLobbyRoomCode();

            const rawActorKeys = Array.isArray(body.targetActorKeys) ? body.targetActorKeys : [];
            const rawYouthIds = Array.isArray(body.targetYouthIds) ? body.targetYouthIds : [];
            const { youthId: callerYouthId, actorKey: callerActorKey } = getCallerLobbyIdentity(req.auth);

            // Normalize requested targets into actorKeys
            const requestedKeys = [];
            const seenKeys = new Set();
            for (let i = 0; i < rawActorKeys.length; i += 1) {
                const ak = String(rawActorKeys[i] || '').trim();
                if (!ak) continue;
                if (!seenKeys.has(ak)) { seenKeys.add(ak); requestedKeys.push(ak); }
            }
            for (let i = 0; i < rawYouthIds.length; i += 1) {
                const yid = Number(rawYouthIds[i]);
                if (!Number.isInteger(yid) || yid <= 0) {
                    return res.status(400).json({ ok: false, code: 'INVALID_TARGET', error: 'Invalid player target.' });
                }
                const ak = deriveMemberOpaqueKey('member', yid);
                if (!seenKeys.has(ak)) { seenKeys.add(ak); requestedKeys.push(ak); }
            }

            if (requestedKeys.length < 1 || requestedKeys.length > 5) {
                return res.status(400).json({
                    ok: false,
                    code: 'INVALID_TARGET_COUNT',
                    error: 'Select between 1 and 5 online friends to invite.'
                });
            }

            // Reject self invite
            for (let i = 0; i < requestedKeys.length; i += 1) {
                if (requestedKeys[i] === callerActorKey) {
                    return res.status(400).json({
                        ok: false,
                        code: 'CANNOT_INVITE_SELF',
                        error: 'You cannot invite yourself.'
                    });
                }
            }

            // Also check any directly supplied targetYouthIds against self & incognito_mode = 1
            for (let i = 0; i < rawYouthIds.length; i += 1) {
                const yid = Number(rawYouthIds[i]);
                if (callerYouthId && yid === callerYouthId) {
                    return res.status(400).json({ ok: false, code: 'CANNOT_INVITE_SELF', error: 'You cannot invite yourself.' });
                }
                const pref = await dbGet(db, 'SELECT COALESCE(incognito_mode, 0) AS incognito_mode FROM koinonia_preferences WHERE youth_id = ? LIMIT 1', [yid]).catch(() => null);
                if (pref && Number(pref.incognito_mode) === 1) {
                    return res.status(400).json({ ok: false, code: 'TARGET_INCOGNITO', error: 'One of the selected players is currently hidden (Incognito).' });
                }
            }

            const { players: onlineVisible, incogSet, byActorKey } = await collectOnlineNonIncognitoLobbyPlayers({
                excludeActorKey: callerActorKey,
                excludeYouthId: callerYouthId
            });
            const visibleByKey = new Map(onlineVisible.map((p) => [p.actorKey, p]));

            const resolvedTargets = [];
            for (let i = 0; i < requestedKeys.length; i += 1) {
                const ak = requestedKeys[i];
                const rawOnline = byActorKey.get(ak);
                if (rawOnline && rawOnline.youthId && incogSet.has(rawOnline.youthId)) {
                    return res.status(400).json({ ok: false, code: 'TARGET_INCOGNITO', error: 'Cannot invite a player who is in Incognito mode.' });
                }
                const vis = visibleByKey.get(ak);
                if (!vis) {
                    return res.status(400).json({ ok: false, code: 'TARGET_OFFLINE', error: 'One of the selected players is no longer online.' });
                }
                resolvedTargets.push({
                    actorKey: vis.actorKey,
                    youthId: vis.youthId || null,
                    ign: vis.ign,
                    status: 'pending'
                });
            }

            const hostIgn = await resolveCallerLobbyIgn(req.auth);
            const inviteId = `pinv_${nowMs.toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
            const inviteRecord = {
                inviteId,
                mode: modeMeta.mode,
                modeLabel: modeMeta.label,
                modeIcon: modeMeta.icon,
                roomCode,
                subMode: rawSubMode || null,
                hostActorKey: callerActorKey,
                hostYouthId: callerYouthId,
                hostIgn,
                createdAt: nowMs,
                expiresAt: nowMs + LIVE_PARTY_INVITE_TTL_MS,
                targets: resolvedTargets
            };
            livePartyInvites.set(inviteId, inviteRecord);

            const serialized = serializePartyInviteForClient(inviteRecord);
            const hub = app.locals && app.locals.koinoniaPresenceHub;
            let sseDelivered = 0;
            for (let i = 0; i < resolvedTargets.length; i += 1) {
                const t = resolvedTargets[i];
                if (hub && typeof hub.pushEvent === 'function') {
                    sseDelivered += hub.pushEvent(t.actorKey, 'party_invite', {
                        ok: true,
                        invite: serialized
                    });
                }
            }

            return res.status(200).json({
                ok: true,
                invite: serialized,
                deliveredCount: resolvedTargets.length,
                sseDelivered
            });
        } catch (err) {
            console.error('[KOINONIA] POST /lobby/invite failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to send live lobby invite.' });
        }
    });

    app.post('/api/koinonia/lobby/invite/:inviteId/respond', requireAuth, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const nowMs = Date.now();
            pruneLiveLobbyState(nowMs);
            const inviteId = String(req.params.inviteId || '').trim();
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const action = String(body.action || body.response || '').trim().toLowerCase();
            if (action !== 'accept' && action !== 'decline') {
                return res.status(400).json({ ok: false, code: 'INVALID_ACTION', error: 'Action must be accept or decline.' });
            }

            const inv = livePartyInvites.get(inviteId);
            if (!inv || nowMs > inv.expiresAt) {
                return res.status(404).json({ ok: false, code: 'INVITE_EXPIRED', error: 'That live invite has expired.' });
            }

            const { youthId: callerYouthId, actorKey: callerActorKey } = getCallerLobbyIdentity(req.auth);
            const targetEntry = inv.targets.find((t) => t.actorKey === callerActorKey || (callerYouthId && t.youthId && Number(t.youthId) === callerYouthId));
            if (!targetEntry) {
                return res.status(403).json({ ok: false, code: 'NOT_INVITED', error: 'You were not invited to this lobby.' });
            }

            targetEntry.status = action === 'accept' ? 'accepted' : 'declined';
            const responderIgn = await resolveCallerLobbyIgn(req.auth);
            const hub = app.locals && app.locals.koinoniaPresenceHub;
            if (hub && typeof hub.pushEvent === 'function') {
                hub.pushEvent(inv.hostActorKey, 'party_invite_response', {
                    ok: true,
                    inviteId: inv.inviteId,
                    action,
                    status: targetEntry.status,
                    responderActorKey: callerActorKey,
                    responderIgn,
                    mode: inv.mode,
                    modeLabel: inv.modeLabel,
                    roomCode: inv.roomCode,
                    subMode: inv.subMode || null
                });
            }

            const launch = action === 'accept'
                ? {
                    mode: inv.mode,
                    modeLabel: inv.modeLabel,
                    modeIcon: inv.modeIcon,
                    roomCode: inv.roomCode,
                    subMode: inv.subMode || null,
                    hostIgn: inv.hostIgn,
                    hostActorKey: inv.hostActorKey
                }
                : null;

            return res.status(200).json({
                ok: true,
                inviteId: inv.inviteId,
                action,
                status: targetEntry.status,
                launch
            });
        } catch (err) {
            console.error('[KOINONIA] POST /lobby/invite/:inviteId/respond failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to respond to live invite.' });
        }
    });

    app.get('/api/koinonia/lobby/chat', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const nowMs = Date.now();
            pruneLiveLobbyState(nowMs);
            const rawRoom = String(req.query.roomCode || 'PARTY').trim().toUpperCase();
            const roomCode = LIVE_LOBBY_ROOM_CODE_RE.test(rawRoom) ? rawRoom : 'PARTY';
            const { youthId } = getCallerLobbyIdentity(req.auth);
            const eligibility = await evaluateSquadChatEligibility(db, { actorType: 'member', youthId });
            const buf = liveLobbyChats.get(roomCode);
            const messages = eligibility.mode === 'off'
                ? []
                : (buf && Array.isArray(buf.messages) ? buf.messages.slice(-LIVE_LOBBY_CHAT_MAX_MSGS) : []);
            return res.status(200).json({
                ok: true,
                roomCode,
                eligibility,
                messages
            });
        } catch (err) {
            console.error('[KOINONIA] GET /lobby/chat failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load live lobby chat.' });
        }
    });

    app.post('/api/koinonia/lobby/chat', requireAuth, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const nowMs = Date.now();
            pruneLiveLobbyState(nowMs);
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const rawRoom = String(body.roomCode || 'PARTY').trim().toUpperCase();
            const roomCode = LIVE_LOBBY_ROOM_CODE_RE.test(rawRoom) ? rawRoom : 'PARTY';
            const { youthId, actorKey } = getCallerLobbyIdentity(req.auth);

            const eligibility = await evaluateSquadChatEligibility(db, { actorType: 'member', youthId });
            if (!eligibility.eligible) {
                return res.status(403).json({
                    ok: false,
                    code: eligibility.reasonCode || 'SQUAD_CHAT_DISABLED',
                    eligibility,
                    error: 'Verified Squad Chat is currently locked for this account.'
                });
            }

            const lastSent = lobbyChatCooldowns.get(actorKey) || 0;
            if ((nowMs - lastSent) < SQUAD_CHAT_COOLDOWN_MS) {
                return res.status(429).json({
                    ok: false,
                    code: 'CHAT_SLOW_MODE',
                    retryAfterMs: SQUAD_CHAT_COOLDOWN_MS - (nowMs - lastSent),
                    error: 'Slow mode active — please wait a moment before sending again.'
                });
            }

            const senderIgn = await resolveCallerLobbyIgn(req.auth);
            const check = validateSquadChatMessage(body.text);
            if (!check.ok) {
                if (check.code === 'CHAT_MODERATION_BLOCKED') {
                    await recordCoopChatAuditLog(db, {
                        roomCode,
                        contextType: 'lobby',
                        senderYouthId: youthId,
                        senderIgn,
                        rawMessage: check.rawMessage || body.text,
                        censoredMessage: check.censoredMessage || '***',
                        wasFlagged: true,
                        matchedTerms: check.matchedTerms || []
                    });
                }
                return res.status(400).json({
                    ok: false,
                    code: check.code,
                    error: check.error
                });
            }

            lobbyChatCooldowns.set(actorKey, nowMs);
            await recordCoopChatAuditLog(db, {
                roomCode,
                contextType: 'lobby',
                senderYouthId: youthId,
                senderIgn,
                rawMessage: check.text,
                censoredMessage: check.text,
                wasFlagged: false,
                matchedTerms: []
            });

            const entry = createEphemeralChatEntry({
                actorKey,
                displayName: senderIgn,
                color: 'gold',
                text: check.text,
                serverTs: nowMs
            });

            let buf = liveLobbyChats.get(roomCode);
            if (!buf) {
                buf = { messages: [], updatedAt: nowMs };
                liveLobbyChats.set(roomCode, buf);
            }
            buf.updatedAt = nowMs;
            buf.messages.push(entry);
            if (buf.messages.length > LIVE_LOBBY_CHAT_MAX_MSGS) {
                buf.messages.splice(0, buf.messages.length - LIVE_LOBBY_CHAT_MAX_MSGS);
            }

            return res.status(200).json({
                ok: true,
                roomCode,
                message: entry,
                eligibility
            });
        } catch (err) {
            console.error('[KOINONIA] POST /lobby/chat failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to send lobby chat message.' });
        }
    });

    app.delete('/api/koinonia/lobby/chat', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        const rawRoom = String(req.query.roomCode || (req.body && req.body.roomCode) || '').trim().toUpperCase();
        if (rawRoom && LIVE_LOBBY_ROOM_CODE_RE.test(rawRoom)) {
            liveLobbyChats.delete(rawRoom);
        }
        return res.status(200).json({ ok: true, cleared: Boolean(rawRoom) });
    });

    // =========================================================================
    // v242 — GOAL 1: GAME-SPECIFIC LIVE PARTY ROOMS (ZERO VISIBLE ROOM CODES,
    //        MINIMIZE & ROAM, AUTOMATIC HOST HANDOVER & SYNCHRONIZED LAUNCH)
    // =========================================================================
    const LIVE_PARTY_ROOM_TTL_MS = 20 * 60 * 1000;
    const LIVE_PARTY_ROOM_MAX = 150;
    const LIVE_PARTY_LAUNCH_POLL_TTL_MS = 60 * 1000;
    const LIVE_PARTY_COURSE_SLUG_RE = /^[a-z0-9-]{2,48}$/;

    const livePartyRooms = new Map();      // partyId -> party room record
    const livePartyChats = new Map();      // partyId -> { messages: [], updatedAt: number }
    const partyChatCooldowns = new Map();  // actorKey -> lastSentMs
    const partyLaunchPollQueue = new Map(); // actorKey -> [{ partyId, payload, expiresAt }]

    function pruneLivePartyRooms(nowMs = Date.now()) {
        for (const [pid, party] of livePartyRooms.entries()) {
            if (!party || (nowMs - (party.updatedAt || party.createdAt || 0)) > LIVE_PARTY_ROOM_TTL_MS) {
                livePartyRooms.delete(pid);
                livePartyChats.delete(pid);
            } else if (party.status === 'starting' && party.launchAt && nowMs >= party.launchAt) {
                party.status = 'launched';
            }
        }
        if (livePartyRooms.size > LIVE_PARTY_ROOM_MAX) {
            const oldest = Array.from(livePartyRooms.values()).sort((a, b) => (a.updatedAt || a.createdAt) - (b.updatedAt || b.createdAt));
            const excess = livePartyRooms.size - LIVE_PARTY_ROOM_MAX;
            for (let i = 0; i < excess; i += 1) {
                livePartyRooms.delete(oldest[i].partyId);
                livePartyChats.delete(oldest[i].partyId);
            }
        }
        for (const [pid, buf] of livePartyChats.entries()) {
            if (!livePartyRooms.has(pid) || !buf || (nowMs - buf.updatedAt) > LIVE_PARTY_ROOM_TTL_MS) {
                livePartyChats.delete(pid);
            }
        }
        for (const [ak, queue] of partyLaunchPollQueue.entries()) {
            const kept = (Array.isArray(queue) ? queue : []).filter((item) => item && item.expiresAt > nowMs);
            if (kept.length === 0) partyLaunchPollQueue.delete(ak);
            else partyLaunchPollQueue.set(ak, kept);
        }
        if (partyChatCooldowns.size > 1000) {
            for (const [k, ts] of partyChatCooldowns.entries()) {
                if ((nowMs - ts) > SQUAD_CHAT_COOLDOWN_MS * 4) partyChatCooldowns.delete(k);
            }
        }
    }

    async function resolveCallerLobbyAvatar(reqAuth) {
        const { youthId } = getCallerLobbyIdentity(reqAuth);
        if (youthId) {
            const aRow = await dbGet(
                db,
                'SELECT robe_color, hair_style, hair_color, skin_tone, accessory, extras_json FROM koinonia_avatars WHERE youth_id = ? LIMIT 1',
                [youthId]
            ).catch(() => null);
            if (aRow) {
                const base = sanitizeAvatarConfig({
                    robeColor: aRow.robe_color,
                    hairStyle: aRow.hair_style,
                    hairColor: aRow.hair_color,
                    skinTone: aRow.skin_tone,
                    accessory: aRow.accessory
                });
                const extras = sanitizeAvatarExtras(aRow.extras_json);
                return {
                    ...base,
                    headwear: extras.headwear || 'none',
                    backGear: extras.backGear || 'none',
                    aura: extras.aura || 'none'
                };
            }
        }
        return { ...DEFAULT_AVATAR_CONFIG, headwear: 'none', backGear: 'none', aura: 'none' };
    }

    function serializePartyRoomForClient(party) {
        if (!party) return null;
        return {
            partyId: party.partyId,
            gameMode: party.gameMode,
            gameLabel: party.gameLabel,
            gameIcon: party.gameIcon,
            subMode: party.subMode || null,
            courseSlug: party.courseSlug || null,
            dayNumber: party.dayNumber || null,
            hostActorKey: party.hostActorKey,
            hostIgn: party.hostIgn,
            status: party.status,
            countdownSec: party.countdownSec || null,
            launchAt: party.launchAt || null,
            launchPayload: party.launchPayload || null,
            internalRoomCode: party.internalRoomCode,
            maxPlayers: party.maxPlayers || 4,
            createdAt: party.createdAt,
            updatedAt: party.updatedAt,
            members: (Array.isArray(party.members) ? party.members : []).map((m) => ({
                actorKey: m.actorKey,
                ign: m.ign,
                avatar: m.avatar || { ...DEFAULT_AVATAR_CONFIG },
                role: m.role,
                state: m.state
            }))
        };
    }

    function pushPartySseToMembers(party, eventName, payload, { includeInvited = false, excludeActorKey = null } = {}) {
        const hub = app.locals && app.locals.koinoniaPresenceHub;
        if (!hub || typeof hub.pushEvent !== 'function' || !party) return 0;
        let delivered = 0;
        for (let i = 0; i < party.members.length; i += 1) {
            const m = party.members[i];
            if (!m || !m.actorKey) continue;
            if (!includeInvited && m.state !== 'joined') continue;
            if (excludeActorKey && m.actorKey === excludeActorKey) continue;
            let sent = hub.pushEvent(m.actorKey, eventName, payload);
            if (!sent && m.youthId) {
                const derivedKey = deriveMemberOpaqueKey('member', m.youthId);
                if (derivedKey && derivedKey !== m.actorKey) {
                    sent += hub.pushEvent(derivedKey, eventName, payload);
                }
            }
            delivered += sent;
        }
        return delivered;
    }

    function leavePartyMemberInternal(party, actorKey, nowMs = Date.now()) {
        if (!party || !actorKey) return { found: false, dissolved: false, hostHandover: false, party: null };
        const idx = party.members.findIndex((m) => m.actorKey === actorKey);
        if (idx < 0) return { found: false, dissolved: false, hostHandover: false, party };
        const departing = party.members.splice(idx, 1)[0];
        party.updatedAt = nowMs;

        const remainingJoined = party.members.filter((m) => m.state === 'joined');
        if (remainingJoined.length === 0) {
            // Dissolve cleanly & notify any pending invitees
            const pendingInvitees = party.members.filter((m) => m.state === 'invited');
            livePartyRooms.delete(party.partyId);
            livePartyChats.delete(party.partyId);
            const hub = app.locals && app.locals.koinoniaPresenceHub;
            if (hub && typeof hub.pushEvent === 'function') {
                for (let i = 0; i < pendingInvitees.length; i += 1) {
                    hub.pushEvent(pendingInvitees[i].actorKey, 'party_closed', {
                        ok: true,
                        partyId: party.partyId,
                        gameMode: party.gameMode,
                        gameLabel: party.gameLabel,
                        reason: 'party_dissolved'
                    });
                }
            }
            return { found: true, dissolved: true, hostHandover: false, newHostActorKey: null, party: null };
        }

        let hostHandover = false;
        let newHostActorKey = party.hostActorKey;
        if (departing.role === 'host' || party.hostActorKey === actorKey) {
            const nextHost = remainingJoined[0];
            nextHost.role = 'host';
            party.hostActorKey = nextHost.actorKey;
            party.hostYouthId = nextHost.youthId || null;
            party.hostIgn = nextHost.ign;
            hostHandover = true;
            newHostActorKey = nextHost.actorKey;
        }

        const serialized = serializePartyRoomForClient(party);
        pushPartySseToMembers(party, 'party_update', {
            ok: true,
            party: serialized,
            hostHandover,
            previousHostIgn: hostHandover ? departing.ign : null,
            newHostActorKey: hostHandover ? newHostActorKey : null,
            newHostIgn: hostHandover ? party.hostIgn : null,
            event: hostHandover ? 'host_handover' : 'member_left',
            actorKey: departing.actorKey,
            ign: departing.ign
        }, { includeInvited: true });

        return { found: true, dissolved: false, hostHandover, newHostActorKey, party: serialized };
    }

    function leaveAnyJoinedPartiesForActor(actorKey, nowMs = Date.now(), exceptPartyId = null) {
        for (const party of Array.from(livePartyRooms.values())) {
            if (!party || party.partyId === exceptPartyId) continue;
            if (party.members.some((m) => m.actorKey === actorKey && m.state === 'joined')) {
                leavePartyMemberInternal(party, actorKey, nowMs);
            }
        }
    }

    app.post('/api/koinonia/party/create', requireAuth, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const nowMs = Date.now();
            pruneLivePartyRooms(nowMs);
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const gameModeKey = String(body.gameMode || body.mode || '').trim().toLowerCase();
            const modeMeta = LIVE_LOBBY_MODE_CATALOG[gameModeKey];
            if (!modeMeta) {
                return res.status(400).json({
                    ok: false,
                    code: 'INVALID_GAME_MODE',
                    error: 'Choose a valid game mode to start a Party Room.'
                });
            }

            const rawSubMode = body.subMode !== undefined && body.subMode !== null ? String(body.subMode).trim() : '';
            if (rawSubMode && !LIVE_LOBBY_SUBMODE_RE.test(rawSubMode)) {
                return res.status(400).json({ ok: false, code: 'INVALID_SUBMODE', error: 'Invalid sub-mode token.' });
            }
            const rawCourseSlug = body.courseSlug !== undefined && body.courseSlug !== null ? String(body.courseSlug).trim().toLowerCase() : '';
            if (rawCourseSlug && !LIVE_PARTY_COURSE_SLUG_RE.test(rawCourseSlug)) {
                return res.status(400).json({ ok: false, code: 'INVALID_COURSE_SLUG', error: 'Invalid course slug.' });
            }
            let dayNumber = null;
            if (body.dayNumber !== undefined && body.dayNumber !== null && body.dayNumber !== '') {
                const dn = Number(body.dayNumber);
                if (!Number.isInteger(dn) || dn < 1 || dn > 30) {
                    return res.status(400).json({ ok: false, code: 'INVALID_DAY_NUMBER', error: 'Day number must be 1–30.' });
                }
                dayNumber = dn;
            }

            const { youthId: callerYouthId, actorKey: callerActorKey } = getCallerLobbyIdentity(req.auth);
            leaveAnyJoinedPartiesForActor(callerActorKey, nowMs);

            const [hostIgn, hostAvatar] = await Promise.all([
                resolveCallerLobbyIgn(req.auth),
                resolveCallerLobbyAvatar(req.auth)
            ]);

            const partyId = `pty_${nowMs.toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
            const internalRoomCode = generateLobbyRoomCode();
            const partyRecord = {
                partyId,
                gameMode: modeMeta.mode,
                gameLabel: modeMeta.label,
                gameIcon: modeMeta.icon,
                subMode: rawSubMode || null,
                courseSlug: rawCourseSlug || null,
                dayNumber,
                hostActorKey: callerActorKey,
                hostYouthId: callerYouthId,
                hostIgn,
                status: 'waiting',
                countdownSec: null,
                launchAt: null,
                internalRoomCode,
                maxPlayers: modeMeta.maxPlayers || 4,
                createdAt: nowMs,
                updatedAt: nowMs,
                members: [
                    {
                        actorKey: callerActorKey,
                        youthId: callerYouthId,
                        ign: hostIgn,
                        avatar: hostAvatar,
                        role: 'host',
                        state: 'joined'
                    }
                ]
            };
            livePartyRooms.set(partyId, partyRecord);

            return res.status(200).json({
                ok: true,
                party: serializePartyRoomForClient(partyRecord)
            });
        } catch (err) {
            console.error('[KOINONIA] POST /party/create failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to create Party Room.' });
        }
    });

    app.get('/api/koinonia/party/active', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const nowMs = Date.now();
            pruneLivePartyRooms(nowMs);
            const { youthId: callerYouthId, actorKey: callerActorKey } = getCallerLobbyIdentity(req.auth);
            const { players: onlinePlayers } = await collectOnlineNonIncognitoLobbyPlayers({
                excludeActorKey: callerActorKey,
                excludeYouthId: callerYouthId
            });

            let activeParty = null;
            const pendingInvites = [];
            for (const party of livePartyRooms.values()) {
                const me = party.members.find((m) => m.actorKey === callerActorKey || (callerYouthId && m.youthId && Number(m.youthId) === callerYouthId));
                if (!me) continue;
                if (me.state === 'joined' && (!activeParty || party.updatedAt > activeParty.updatedAt)) {
                    activeParty = serializePartyRoomForClient(party);
                } else if (me.state === 'invited' && party.status === 'waiting') {
                    pendingInvites.push({
                        partyId: party.partyId,
                        hostActorKey: party.hostActorKey,
                        hostIgn: party.hostIgn,
                        gameMode: party.gameMode,
                        gameLabel: party.gameLabel,
                        gameIcon: party.gameIcon,
                        subMode: party.subMode || null,
                        courseSlug: party.courseSlug || null,
                        dayNumber: party.dayNumber || null,
                        createdAt: party.createdAt
                    });
                }
            }

            const queuedByActor = partyLaunchPollQueue.get(callerActorKey) || [];
            const queuedByYouth = callerYouthId ? (partyLaunchPollQueue.get(`youth:${callerYouthId}`) || []) : [];
            const mergedQueued = queuedByActor.length > 0 ? queuedByActor : queuedByYouth;
            const queuedPendingLaunch = mergedQueued.length > 0 ? mergedQueued[mergedQueued.length - 1].payload : null;
            const partyLaunchFallback = (
                activeParty
                && (activeParty.status === 'starting' || activeParty.status === 'launched')
                && activeParty.launchPayload
            ) ? activeParty.launchPayload : null;
            const pendingLaunch = queuedPendingLaunch || partyLaunchFallback;

            return res.status(200).json({
                ok: true,
                selfActorKey: callerActorKey,
                activeParty,
                pendingInvites,
                pendingLaunch,
                onlinePlayers,
                onlineCount: onlinePlayers.length
            });
        } catch (err) {
            console.error('[KOINONIA] GET /party/active failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load active Party Room state.' });
        }
    });

    app.post('/api/koinonia/party/:partyId/invite', requireAuth, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const nowMs = Date.now();
            pruneLivePartyRooms(nowMs);
            const partyId = String(req.params.partyId || '').trim();
            const party = livePartyRooms.get(partyId);
            if (!party) {
                return res.status(404).json({ ok: false, code: 'PARTY_NOT_FOUND', error: 'That Party Room is no longer active.' });
            }
            const { youthId: callerYouthId, actorKey: callerActorKey } = getCallerLobbyIdentity(req.auth);
            if (party.hostActorKey !== callerActorKey) {
                return res.status(403).json({ ok: false, code: 'HOST_ONLY', error: 'Only the Party Host can invite friends.' });
            }
            if (party.status !== 'waiting') {
                return res.status(400).json({ ok: false, code: 'PARTY_ALREADY_STARTED', error: 'This party is already launching.' });
            }

            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const rawActorKeys = Array.isArray(body.targetActorKeys) ? body.targetActorKeys : [];
            const rawYouthIds = Array.isArray(body.targetYouthIds) ? body.targetYouthIds : [];
            const requestedKeys = [];
            const seenKeys = new Set();
            for (let i = 0; i < rawActorKeys.length; i += 1) {
                const ak = String(rawActorKeys[i] || '').trim();
                if (ak && !seenKeys.has(ak)) { seenKeys.add(ak); requestedKeys.push(ak); }
            }
            for (let i = 0; i < rawYouthIds.length; i += 1) {
                const yid = Number(rawYouthIds[i]);
                if (!Number.isInteger(yid) || yid <= 0) {
                    return res.status(400).json({ ok: false, code: 'INVALID_TARGET', error: 'Invalid player target.' });
                }
                const ak = deriveMemberOpaqueKey('member', yid);
                if (!seenKeys.has(ak)) { seenKeys.add(ak); requestedKeys.push(ak); }
            }

            if (requestedKeys.length < 1 || requestedKeys.length > 5) {
                return res.status(400).json({ ok: false, code: 'INVALID_TARGET_COUNT', error: 'Select between 1 and 5 online friends to invite.' });
            }

            for (let i = 0; i < requestedKeys.length; i += 1) {
                if (requestedKeys[i] === callerActorKey) {
                    return res.status(400).json({ ok: false, code: 'CANNOT_INVITE_SELF', error: 'You cannot invite yourself.' });
                }
            }
            for (let i = 0; i < rawYouthIds.length; i += 1) {
                const yid = Number(rawYouthIds[i]);
                if (callerYouthId && yid === callerYouthId) {
                    return res.status(400).json({ ok: false, code: 'CANNOT_INVITE_SELF', error: 'You cannot invite yourself.' });
                }
                const pref = await dbGet(db, 'SELECT COALESCE(incognito_mode, 0) AS incognito_mode FROM koinonia_preferences WHERE youth_id = ? LIMIT 1', [yid]).catch(() => null);
                if (pref && Number(pref.incognito_mode) === 1) {
                    return res.status(400).json({ ok: false, code: 'TARGET_INCOGNITO', error: 'Cannot invite a player who is in Incognito mode.' });
                }
            }

            const { players: onlineVisible, incogSet, byActorKey } = await collectOnlineNonIncognitoLobbyPlayers({
                excludeActorKey: callerActorKey,
                excludeYouthId: callerYouthId
            });
            const visibleByKey = new Map(onlineVisible.map((p) => [p.actorKey, p]));

            const newlyInvited = [];
            for (let i = 0; i < requestedKeys.length; i += 1) {
                const ak = requestedKeys[i];
                const rawOnline = byActorKey.get(ak);
                if (rawOnline && rawOnline.youthId && incogSet.has(rawOnline.youthId)) {
                    return res.status(400).json({ ok: false, code: 'TARGET_INCOGNITO', error: 'Cannot invite a player who is in Incognito mode.' });
                }
                const vis = visibleByKey.get(ak);
                if (!vis) {
                    return res.status(400).json({ ok: false, code: 'TARGET_OFFLINE', error: 'One of the selected friends is no longer online.' });
                }
                const existing = party.members.find((m) => m.actorKey === vis.actorKey);
                if (!existing) {
                    const entry = {
                        actorKey: vis.actorKey,
                        youthId: vis.youthId || null,
                        ign: vis.ign,
                        avatar: vis.avatar || { ...DEFAULT_AVATAR_CONFIG },
                        role: 'member',
                        state: 'invited'
                    };
                    party.members.push(entry);
                    newlyInvited.push(entry);
                } else if (existing.state === 'invited') {
                    newlyInvited.push(existing);
                }
            }
            party.updatedAt = nowMs;

            const hub = app.locals && app.locals.koinoniaPresenceHub;
            let sseDelivered = 0;
            const invitePayload = {
                ok: true,
                partyId: party.partyId,
                hostActorKey: party.hostActorKey,
                hostIgn: party.hostIgn,
                gameMode: party.gameMode,
                gameLabel: party.gameLabel,
                gameIcon: party.gameIcon,
                subMode: party.subMode || null,
                courseSlug: party.courseSlug || null,
                dayNumber: party.dayNumber || null,
                createdAt: nowMs,
                invite: {
                    partyId: party.partyId,
                    inviteId: party.partyId,
                    hostActorKey: party.hostActorKey,
                    hostIgn: party.hostIgn,
                    gameMode: party.gameMode,
                    gameLabel: party.gameLabel,
                    mode: party.gameMode,
                    modeLabel: party.gameLabel,
                    modeIcon: party.gameIcon,
                    subMode: party.subMode || null,
                    courseSlug: party.courseSlug || null,
                    dayNumber: party.dayNumber || null,
                    createdAt: nowMs
                }
            };
            for (let i = 0; i < newlyInvited.length; i += 1) {
                if (hub && typeof hub.pushEvent === 'function') {
                    sseDelivered += hub.pushEvent(newlyInvited[i].actorKey, 'party_invite', invitePayload);
                }
            }

            const serialized = serializePartyRoomForClient(party);
            pushPartySseToMembers(party, 'party_update', {
                ok: true,
                party: serialized,
                event: 'members_invited'
            }, { includeInvited: true });

            return res.status(200).json({
                ok: true,
                party: serialized,
                invitedCount: newlyInvited.length,
                sseDelivered
            });
        } catch (err) {
            console.error('[KOINONIA] POST /party/:partyId/invite failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to send party invites.' });
        }
    });

    app.post('/api/koinonia/party/:partyId/respond', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const nowMs = Date.now();
            pruneLivePartyRooms(nowMs);
            const partyId = String(req.params.partyId || '').trim();
            const party = livePartyRooms.get(partyId);
            if (!party) {
                return res.status(404).json({ ok: false, code: 'PARTY_NOT_FOUND', error: 'That Party Room is no longer active.' });
            }
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const action = String(body.action || body.response || '').trim().toLowerCase();
            if (action !== 'accept' && action !== 'decline') {
                return res.status(400).json({ ok: false, code: 'INVALID_ACTION', error: 'Action must be accept or decline.' });
            }

            const { youthId: callerYouthId, actorKey: callerActorKey } = getCallerLobbyIdentity(req.auth);
            const memberIdx = party.members.findIndex((m) => m.actorKey === callerActorKey || (callerYouthId && m.youthId && Number(m.youthId) === callerYouthId));
            if (memberIdx < 0) {
                return res.status(403).json({ ok: false, code: 'NOT_INVITED', error: 'You were not invited to this Party Room.' });
            }

            if (action === 'accept') {
                if (party.status !== 'waiting') {
                    return res.status(400).json({ ok: false, code: 'PARTY_ALREADY_STARTED', error: 'That party has already launched.' });
                }
                leaveAnyJoinedPartiesForActor(callerActorKey, nowMs, party.partyId);
                const member = party.members[memberIdx];
                member.state = 'joined';
                if (!member.avatar) {
                    member.avatar = await resolveCallerLobbyAvatar(req.auth);
                }
                if (!member.ign) {
                    member.ign = await resolveCallerLobbyIgn(req.auth);
                }
                party.updatedAt = nowMs;
                const serialized = serializePartyRoomForClient(party);
                pushPartySseToMembers(party, 'party_update', {
                    ok: true,
                    party: serialized,
                    event: 'member_joined',
                    actorKey: member.actorKey,
                    ign: member.ign
                }, { includeInvited: true });
                return res.status(200).json({
                    ok: true,
                    action: 'accept',
                    party: serialized
                });
            }

            // Decline: remove invited slot & notify host/room
            const declined = party.members.splice(memberIdx, 1)[0];
            party.updatedAt = nowMs;
            const serialized = serializePartyRoomForClient(party);
            pushPartySseToMembers(party, 'party_update', {
                ok: true,
                party: serialized,
                event: 'member_declined',
                actorKey: declined.actorKey,
                ign: declined.ign
            }, { includeInvited: true });
            return res.status(200).json({
                ok: true,
                action: 'decline',
                party: serialized
            });
        } catch (err) {
            console.error('[KOINONIA] POST /party/:partyId/respond failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to respond to party invite.' });
        }
    });

    app.post('/api/koinonia/party/:partyId/leave', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const nowMs = Date.now();
            pruneLivePartyRooms(nowMs);
            const partyId = String(req.params.partyId || '').trim();
            const party = livePartyRooms.get(partyId);
            if (!party) {
                return res.status(404).json({ ok: false, code: 'PARTY_NOT_FOUND', error: 'That Party Room is no longer active.' });
            }
            const { actorKey: callerActorKey } = getCallerLobbyIdentity(req.auth);
            const result = leavePartyMemberInternal(party, callerActorKey, nowMs);
            if (!result.found) {
                return res.status(403).json({ ok: false, code: 'NOT_IN_PARTY', error: 'You are not in this Party Room.' });
            }
            return res.status(200).json({
                ok: true,
                left: true,
                dissolved: result.dissolved,
                hostHandover: result.hostHandover,
                newHostActorKey: result.newHostActorKey || null,
                party: result.party
            });
        } catch (err) {
            console.error('[KOINONIA] POST /party/:partyId/leave failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to leave Party Room.' });
        }
    });

    app.post('/api/koinonia/party/:partyId/start', requireAuth, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const nowMs = Date.now();
            pruneLivePartyRooms(nowMs);
            const partyId = String(req.params.partyId || '').trim();
            const party = livePartyRooms.get(partyId);
            if (!party) {
                return res.status(404).json({ ok: false, code: 'PARTY_NOT_FOUND', error: 'That Party Room is no longer active.' });
            }
            const { actorKey: callerActorKey } = getCallerLobbyIdentity(req.auth);
            if (party.hostActorKey !== callerActorKey) {
                return res.status(403).json({ ok: false, code: 'HOST_ONLY', error: 'Only the Party Host can start the game.' });
            }

            const joinedMembers = party.members.filter((m) => m.state === 'joined');
            if (joinedMembers.length < 2) {
                return res.status(400).json({
                    ok: false,
                    code: 'NEED_MORE_PLAYERS',
                    error: 'Wait for at least 1 invited friend to join before starting together.'
                });
            }

            party.status = 'starting';
            party.countdownSec = 3;
            party.launchAt = nowMs + 3000;
            party.updatedAt = nowMs;

            const pendingInvitees = party.members.filter((m) => m.state === 'invited');
            party.members = joinedMembers;

            const launchPayload = {
                ok: true,
                partyId: party.partyId,
                gameMode: party.gameMode,
                gameLabel: party.gameLabel,
                gameIcon: party.gameIcon,
                subMode: party.subMode || null,
                courseSlug: party.courseSlug || null,
                dayNumber: party.dayNumber || null,
                internalRoomCode: party.internalRoomCode,
                hostActorKey: party.hostActorKey,
                hostIgn: party.hostIgn,
                countdownSec: party.countdownSec,
                launchAt: party.launchAt,
                members: joinedMembers.map((m) => ({
                    actorKey: m.actorKey,
                    ign: m.ign,
                    avatar: m.avatar || { ...DEFAULT_AVATAR_CONFIG },
                    role: m.role,
                    state: m.state
                }))
            };

            // Durable launch payload on the party record so GET /api/koinonia/party/active always delivers it
            party.launchPayload = launchPayload;

            // Store poll fallback for EVERY joined member (actorKey + youthId) so SSE hiccups never drop start signals
            for (let i = 0; i < joinedMembers.length; i += 1) {
                const m = joinedMembers[i];
                const ak = m.actorKey;
                const prev = partyLaunchPollQueue.get(ak) || [];
                prev.push({ partyId: party.partyId, payload: launchPayload, expiresAt: nowMs + LIVE_PARTY_LAUNCH_POLL_TTL_MS });
                partyLaunchPollQueue.set(ak, prev.slice(-5));
                if (m.youthId) {
                    const yKey = `youth:${m.youthId}`;
                    const prevY = partyLaunchPollQueue.get(yKey) || [];
                    prevY.push({ partyId: party.partyId, payload: launchPayload, expiresAt: nowMs + LIVE_PARTY_LAUNCH_POLL_TTL_MS });
                    partyLaunchPollQueue.set(yKey, prevY.slice(-5));
                }
            }

            const sseDelivered = pushPartySseToMembers(party, 'party_launch', launchPayload, { includeInvited: false });
            const hub = app.locals && app.locals.koinoniaPresenceHub;
            if (hub && typeof hub.pushEvent === 'function') {
                for (let i = 0; i < pendingInvitees.length; i += 1) {
                    hub.pushEvent(pendingInvitees[i].actorKey, 'party_closed', {
                        ok: true,
                        partyId: party.partyId,
                        gameMode: party.gameMode,
                        gameLabel: party.gameLabel,
                        reason: 'party_started'
                    });
                }
            }

            return res.status(200).json({
                ok: true,
                party: serializePartyRoomForClient(party),
                launch: launchPayload,
                sseDelivered
            });
        } catch (err) {
            console.error('[KOINONIA] POST /party/:partyId/start failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to start Party Room.' });
        }
    });

    app.get('/api/koinonia/party/:partyId/chat', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const nowMs = Date.now();
            pruneLivePartyRooms(nowMs);
            const partyId = String(req.params.partyId || '').trim();
            const party = livePartyRooms.get(partyId);
            if (!party) {
                return res.status(404).json({ ok: false, code: 'PARTY_NOT_FOUND', error: 'That Party Room is no longer active.' });
            }
            const { youthId, actorKey } = getCallerLobbyIdentity(req.auth);
            const isMember = party.members.some((m) => m.actorKey === actorKey && m.state === 'joined');
            if (!isMember) {
                return res.status(403).json({ ok: false, code: 'NOT_IN_PARTY', error: 'Join this Party Room to view party chat.' });
            }
            const eligibility = await evaluateSquadChatEligibility(db, { actorType: 'member', youthId });
            const buf = livePartyChats.get(partyId);
            const messages = eligibility.mode === 'off'
                ? []
                : (buf && Array.isArray(buf.messages) ? buf.messages.slice(-LIVE_LOBBY_CHAT_MAX_MSGS) : []);
            return res.status(200).json({
                ok: true,
                partyId,
                eligibility,
                messages
            });
        } catch (err) {
            console.error('[KOINONIA] GET /party/:partyId/chat failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load party chat.' });
        }
    });

    app.post('/api/koinonia/party/:partyId/chat', requireAuth, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const nowMs = Date.now();
            pruneLivePartyRooms(nowMs);
            const partyId = String(req.params.partyId || '').trim();
            const party = livePartyRooms.get(partyId);
            if (!party) {
                return res.status(404).json({ ok: false, code: 'PARTY_NOT_FOUND', error: 'That Party Room is no longer active.' });
            }
            const { youthId, actorKey } = getCallerLobbyIdentity(req.auth);
            const isMember = party.members.some((m) => m.actorKey === actorKey && m.state === 'joined');
            if (!isMember) {
                return res.status(403).json({ ok: false, code: 'NOT_IN_PARTY', error: 'Join this Party Room to chat with teammates.' });
            }

            const eligibility = await evaluateSquadChatEligibility(db, { actorType: 'member', youthId });
            if (!eligibility.eligible) {
                return res.status(403).json({
                    ok: false,
                    code: eligibility.reasonCode || 'SQUAD_CHAT_DISABLED',
                    eligibility,
                    error: 'Verified Party Chat is currently locked for this account.'
                });
            }

            const lastSent = partyChatCooldowns.get(actorKey) || 0;
            if ((nowMs - lastSent) < SQUAD_CHAT_COOLDOWN_MS) {
                return res.status(429).json({
                    ok: false,
                    code: 'CHAT_SLOW_MODE',
                    retryAfterMs: SQUAD_CHAT_COOLDOWN_MS - (nowMs - lastSent),
                    error: 'Slow mode active — please wait a moment before sending again.'
                });
            }

            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const senderIgn = await resolveCallerLobbyIgn(req.auth);
            const check = validateSquadChatMessage(body.text);
            if (!check.ok) {
                if (check.code === 'CHAT_MODERATION_BLOCKED') {
                    await recordCoopChatAuditLog(db, {
                        roomCode: party.internalRoomCode || partyId.slice(0, 12),
                        contextType: 'party',
                        senderYouthId: youthId,
                        senderIgn,
                        rawMessage: check.rawMessage || body.text,
                        censoredMessage: check.censoredMessage || '***',
                        wasFlagged: true,
                        matchedTerms: check.matchedTerms || []
                    });
                }
                return res.status(400).json({
                    ok: false,
                    code: check.code,
                    error: check.error
                });
            }

            partyChatCooldowns.set(actorKey, nowMs);
            await recordCoopChatAuditLog(db, {
                roomCode: party.internalRoomCode || partyId.slice(0, 12),
                contextType: 'party',
                senderYouthId: youthId,
                senderIgn,
                rawMessage: check.text,
                censoredMessage: check.text,
                wasFlagged: false,
                matchedTerms: []
            });

            const entry = createEphemeralChatEntry({
                actorKey,
                displayName: senderIgn,
                color: 'gold',
                text: check.text,
                serverTs: nowMs
            });

            let buf = livePartyChats.get(partyId);
            if (!buf) {
                buf = { messages: [], updatedAt: nowMs };
                livePartyChats.set(partyId, buf);
            }
            buf.updatedAt = nowMs;
            buf.messages.push(entry);
            if (buf.messages.length > LIVE_LOBBY_CHAT_MAX_MSGS) {
                buf.messages.splice(0, buf.messages.length - LIVE_LOBBY_CHAT_MAX_MSGS);
            }
            party.updatedAt = nowMs;

            pushPartySseToMembers(party, 'party_chat', {
                ok: true,
                partyId,
                message: entry
            }, { includeInvited: false });

            return res.status(200).json({
                ok: true,
                partyId,
                message: entry,
                eligibility
            });
        } catch (err) {
            console.error('[KOINONIA] POST /party/:partyId/chat failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to send party chat message.' });
        }
    });

    // =========================================================================
    // v242 — GOAL 2: UNIFIED COMMUNITY TROPHY RANKINGS HUB
    //        (ZERO-PII, MATTHEW 6 INCOGNITO EXCLUDED, FUN & FELLOWSHIP FRAMING)
    // =========================================================================
    const TROPHY_HUB_DISCLAIMER = '✨ For fun, fellowship, and celebrating showing up together — never a measurement of holiness or spiritual worth.';

    function formatRankingDisplayName(row) {
        if (row && row.koinonia_alias && String(row.koinonia_alias).trim()) {
            return sanitizeLobbyIgn(row.koinonia_alias, 'Friend');
        }
        return formatSafePresenceFirstName(row && row.name, 'Friend');
    }

    function formatMsShort(ms) {
        const clean = Math.max(0, Math.round(Number(ms) || 0));
        const sec = (clean / 1000).toFixed(1);
        return `${sec}s`;
    }

    app.get('/api/koinonia/rankings/hub', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const { youthId: callerYouthId } = getCallerLobbyIdentity(req.auth);
            const tableRows = await dbAll(db, `SELECT name FROM sqlite_master WHERE type = 'table'`).catch(() => []);
            const tableSet = new Set(tableRows.map((r) => String(r.name || '')));

            const callerPref = callerYouthId && tableSet.has('koinonia_preferences')
                ? await dbGet(db, `SELECT COALESCE(incognito_mode, 0) AS incognito_mode FROM koinonia_preferences WHERE youth_id = ? LIMIT 1`, [callerYouthId]).catch(() => null)
                : null;
            const callerIncognito = Boolean(callerPref && Number(callerPref.incognito_mode) === 1);

            // 1. Real-Life Gatherings Attended
            let gatheringRows = [];
            let callerGatheringCount = 0;
            if (tableSet.has('attendance')) {
                gatheringRows = await dbAll(
                    db,
                    `SELECT a.youth_id, y.name, kp.koinonia_alias,
                            COUNT(DISTINCT a.event_id) AS metric_val
                     FROM attendance a
                     JOIN youth y ON y.id = a.youth_id
                     LEFT JOIN koinonia_preferences kp ON kp.youth_id = y.id
                     WHERE COALESCE(kp.incognito_mode, 0) = 0
                     GROUP BY a.youth_id
                     HAVING metric_val > 0
                     ORDER BY metric_val DESC, a.youth_id ASC
                     LIMIT 15`
                ).catch(() => []);
                if (callerYouthId) {
                    const cRow = await dbGet(db, `SELECT COUNT(DISTINCT event_id) AS cnt FROM attendance WHERE youth_id = ?`, [callerYouthId]).catch(() => null);
                    callerGatheringCount = Number(cRow && cRow.cnt) || 0;
                }
            }

            // 2. Service & Event Crew (event_roles + active ministry_members)
            let serviceRows = [];
            let callerServiceCount = 0;
            const serviceMap = new Map();
            if (tableSet.has('event_roles')) {
                const erRows = await dbAll(
                    db,
                    `SELECT er.youth_id, y.name, kp.koinonia_alias,
                            COUNT(*) AS shifts_served
                     FROM event_roles er
                     JOIN youth y ON y.id = er.youth_id
                     LEFT JOIN koinonia_preferences kp ON kp.youth_id = y.id
                     WHERE COALESCE(kp.incognito_mode, 0) = 0
                     GROUP BY er.youth_id`
                ).catch(() => []);
                for (const r of erRows) {
                    const yid = Number(r.youth_id);
                    serviceMap.set(yid, {
                        youth_id: yid,
                        name: r.name,
                        koinonia_alias: r.koinonia_alias,
                        shifts_served: Number(r.shifts_served) || 0,
                        ministries_count: 0
                    });
                }
                if (callerYouthId) {
                    const cRow = await dbGet(db, `SELECT COUNT(*) AS cnt FROM event_roles WHERE youth_id = ?`, [callerYouthId]).catch(() => null);
                    callerServiceCount += Number(cRow && cRow.cnt) || 0;
                }
            }
            if (tableSet.has('ministry_members')) {
                const mmRows = await dbAll(
                    db,
                    `SELECT mm.youth_id, y.name, kp.koinonia_alias,
                            COUNT(DISTINCT mm.ministry_id) AS ministries_count
                     FROM ministry_members mm
                     JOIN youth y ON y.id = mm.youth_id
                     LEFT JOIN koinonia_preferences kp ON kp.youth_id = y.id
                     WHERE COALESCE(kp.incognito_mode, 0) = 0
                     GROUP BY mm.youth_id`
                ).catch(() => []);
                for (const r of mmRows) {
                    const yid = Number(r.youth_id);
                    const prev = serviceMap.get(yid) || {
                        youth_id: yid,
                        name: r.name,
                        koinonia_alias: r.koinonia_alias,
                        shifts_served: 0,
                        ministries_count: 0
                    };
                    prev.ministries_count = Number(r.ministries_count) || 0;
                    serviceMap.set(yid, prev);
                }
                if (callerYouthId) {
                    const cRow = await dbGet(db, `SELECT COUNT(DISTINCT ministry_id) AS cnt FROM ministry_members WHERE youth_id = ?`, [callerYouthId]).catch(() => null);
                    callerServiceCount += Number(cRow && cRow.cnt) || 0;
                }
            }
            serviceRows = Array.from(serviceMap.values())
                .map((r) => ({ ...r, metric_val: (r.shifts_served || 0) + (r.ministries_count || 0) }))
                .filter((r) => r.metric_val > 0)
                .sort((a, b) => b.shifts_served - a.shifts_served || b.metric_val - a.metric_val || a.youth_id - b.youth_id)
                .slice(0, 15);

            // 3. Island Sparks
            let sparksRows = [];
            let callerSparks = 0;
            if (tableSet.has('ember_haven_profiles')) {
                sparksRows = await dbAll(
                    db,
                    `SELECT p.youth_id, y.name, kp.koinonia_alias,
                            COALESCE(p.ember_sparks, 0) AS metric_val,
                            COALESCE(p.streak_days, 0) AS streak_days
                     FROM ember_haven_profiles p
                     JOIN youth y ON y.id = p.youth_id
                     LEFT JOIN koinonia_preferences kp ON kp.youth_id = y.id
                     WHERE COALESCE(kp.incognito_mode, 0) = 0
                       AND COALESCE(p.ember_sparks, 0) > 0
                     ORDER BY metric_val DESC, streak_days DESC, p.youth_id ASC
                     LIMIT 15`
                ).catch(() => []);
                if (callerYouthId) {
                    const cRow = await dbGet(db, `SELECT COALESCE(ember_sparks, 0) AS sparks FROM ember_haven_profiles WHERE youth_id = ? LIMIT 1`, [callerYouthId]).catch(() => null);
                    callerSparks = Number(cRow && cRow.sparks) || 0;
                }
            }

            // 4. Game Champions sub-tabs
            // 4a. Sports (koinonia_sports_fest_scores + koinonia_sports_scores)
            const sportsMap = new Map();
            if (tableSet.has('koinonia_sports_fest_scores')) {
                const sfRows = await dbAll(
                    db,
                    `SELECT s.youth_id, y.name, kp.koinonia_alias,
                            SUM(s.best_score) AS total_score,
                            COUNT(DISTINCT s.sport_slug) AS sports_played
                     FROM koinonia_sports_fest_scores s
                     JOIN youth y ON y.id = s.youth_id
                     LEFT JOIN koinonia_preferences kp ON kp.youth_id = y.id
                     WHERE s.actor_type = 'member' AND s.youth_id IS NOT NULL
                       AND COALESCE(kp.incognito_mode, 0) = 0
                     GROUP BY s.youth_id`
                ).catch(() => []);
                for (const r of sfRows) {
                    sportsMap.set(Number(r.youth_id), {
                        youth_id: Number(r.youth_id),
                        name: r.name,
                        koinonia_alias: r.koinonia_alias,
                        total_score: Number(r.total_score) || 0,
                        sports_played: Number(r.sports_played) || 0
                    });
                }
            }
            if (tableSet.has('koinonia_sports_scores')) {
                const hsRows = await dbAll(
                    db,
                    `SELECT s.youth_id, y.name, kp.koinonia_alias,
                            MAX(s.score) AS hoops_best
                     FROM koinonia_sports_scores s
                     JOIN youth y ON y.id = s.youth_id
                     LEFT JOIN koinonia_preferences kp ON kp.youth_id = y.id
                     WHERE COALESCE(kp.incognito_mode, 0) = 0
                     GROUP BY s.youth_id`
                ).catch(() => []);
                for (const r of hsRows) {
                    const yid = Number(r.youth_id);
                    const prev = sportsMap.get(yid) || {
                        youth_id: yid,
                        name: r.name,
                        koinonia_alias: r.koinonia_alias,
                        total_score: 0,
                        sports_played: 0
                    };
                    prev.total_score += Number(r.hoops_best) || 0;
                    prev.sports_played = Math.max(1, prev.sports_played);
                    sportsMap.set(yid, prev);
                }
            }
            const sportsRows = Array.from(sportsMap.values())
                .filter((r) => r.total_score > 0)
                .sort((a, b) => b.total_score - a.total_score || a.youth_id - b.youth_id)
                .slice(0, 15);

            // 4b. Summit Trials (fastest best_ms)
            let summitRows = [];
            if (tableSet.has('koinonia_summit_scores')) {
                summitRows = await dbAll(
                    db,
                    `SELECT s.youth_id, y.name, kp.koinonia_alias,
                            MIN(s.best_ms) AS best_ms,
                            MIN(s.best_falls) AS best_falls,
                            COUNT(DISTINCT s.course_slug) AS courses_cleared
                     FROM koinonia_summit_scores s
                     JOIN youth y ON y.id = s.youth_id
                     LEFT JOIN koinonia_preferences kp ON kp.youth_id = y.id
                     WHERE s.actor_type = 'member' AND s.youth_id IS NOT NULL
                       AND COALESCE(kp.incognito_mode, 0) = 0
                     GROUP BY s.youth_id
                     ORDER BY best_ms ASC, best_falls ASC, s.youth_id ASC
                     LIMIT 15`
                ).catch(() => []);
            }

            // 4c. Story Rescue
            const storyMap = new Map();
            if (tableSet.has('koinonia_story_checkpoints')) {
                const scRows = await dbAll(
                    db,
                    `SELECT c.youth_id, y.name, kp.koinonia_alias,
                            SUM(COALESCE(c.campaign_score, 0)) AS story_score,
                            COUNT(DISTINCT c.story_slug) AS stories_played
                     FROM koinonia_story_checkpoints c
                     JOIN youth y ON y.id = c.youth_id
                     LEFT JOIN koinonia_preferences kp ON kp.youth_id = y.id
                     WHERE COALESCE(kp.incognito_mode, 0) = 0
                     GROUP BY c.youth_id`
                ).catch(() => []);
                for (const r of scRows) {
                    storyMap.set(Number(r.youth_id), {
                        youth_id: Number(r.youth_id),
                        name: r.name,
                        koinonia_alias: r.koinonia_alias,
                        story_score: Number(r.story_score) || 0,
                        stories_played: Number(r.stories_played) || 0
                    });
                }
            }
            if (tableSet.has('koinonia_story_progress')) {
                const spRows = await dbAll(
                    db,
                    `SELECT p.youth_id, y.name, kp.koinonia_alias,
                            SUM(COALESCE(p.completions, 0)) AS completions
                     FROM koinonia_story_progress p
                     JOIN youth y ON y.id = p.youth_id
                     LEFT JOIN koinonia_preferences kp ON kp.youth_id = y.id
                     WHERE COALESCE(kp.incognito_mode, 0) = 0
                     GROUP BY p.youth_id`
                ).catch(() => []);
                for (const r of spRows) {
                    const yid = Number(r.youth_id);
                    const prev = storyMap.get(yid) || {
                        youth_id: yid,
                        name: r.name,
                        koinonia_alias: r.koinonia_alias,
                        story_score: 0,
                        stories_played: 0
                    };
                    prev.story_score = Math.max(prev.story_score, (Number(r.completions) || 0) * 100);
                    prev.stories_played = Math.max(prev.stories_played, Number(r.completions) || 0);
                    storyMap.set(yid, prev);
                }
            }
            const storyRows = Array.from(storyMap.values())
                .filter((r) => r.story_score > 0 || r.stories_played > 0)
                .sort((a, b) => b.story_score - a.story_score || b.stories_played - a.stories_played || a.youth_id - b.youth_id)
                .slice(0, 15);

            // 4d. Dawnbreak & Pulse
            const dawnbreakMap = new Map();
            if (tableSet.has('koinonia_season_progress')) {
                const dbRows = await dbAll(
                    db,
                    `SELECT s.youth_id, y.name, kp.koinonia_alias,
                            MAX(COALESCE(s.highest_completed_day, 0)) AS highest_day,
                            MAX(COALESCE(s.coop_ops_completed, 0)) AS coop_ops
                     FROM koinonia_season_progress s
                     JOIN youth y ON y.id = s.youth_id
                     LEFT JOIN koinonia_preferences kp ON kp.youth_id = y.id
                     WHERE s.actor_type = 'member' AND s.youth_id IS NOT NULL
                       AND COALESCE(kp.incognito_mode, 0) = 0
                     GROUP BY s.youth_id`
                ).catch(() => []);
                for (const r of dbRows) {
                    dawnbreakMap.set(Number(r.youth_id), {
                        youth_id: Number(r.youth_id),
                        name: r.name,
                        koinonia_alias: r.koinonia_alias,
                        highest_day: Number(r.highest_day) || 0,
                        pulse_points: 0
                    });
                }
            }
            if (tableSet.has('koinonia_dawnbreak_pulse_answers')) {
                const pRows = await dbAll(
                    db,
                    `SELECT p.youth_id, y.name, kp.koinonia_alias,
                            SUM(COALESCE(p.points_earned, 0)) AS pulse_points
                     FROM koinonia_dawnbreak_pulse_answers p
                     JOIN youth y ON y.id = p.youth_id
                     LEFT JOIN koinonia_preferences kp ON kp.youth_id = y.id
                     WHERE p.actor_type = 'member' AND p.youth_id IS NOT NULL
                       AND COALESCE(kp.incognito_mode, 0) = 0
                     GROUP BY p.youth_id`
                ).catch(() => []);
                for (const r of pRows) {
                    const yid = Number(r.youth_id);
                    const prev = dawnbreakMap.get(yid) || {
                        youth_id: yid,
                        name: r.name,
                        koinonia_alias: r.koinonia_alias,
                        highest_day: 0,
                        pulse_points: 0
                    };
                    prev.pulse_points = Number(r.pulse_points) || 0;
                    dawnbreakMap.set(yid, prev);
                }
            }
            const dawnbreakRows = Array.from(dawnbreakMap.values())
                .map((r) => ({ ...r, total_score: (r.highest_day * 100) + r.pulse_points }))
                .filter((r) => r.total_score > 0)
                .sort((a, b) => b.total_score - a.total_score || b.highest_day - a.highest_day || a.youth_id - b.youth_id)
                .slice(0, 15);

            // 4e. Builders Bay
            let buildersRows = [];
            if (tableSet.has('koinonia_builders_scores')) {
                buildersRows = await dbAll(
                    db,
                    `SELECT b.youth_id, y.name, kp.koinonia_alias,
                            MIN(b.best_ms) AS best_ms,
                            COUNT(DISTINCT b.mission_slug) AS missions_cleared
                     FROM koinonia_builders_scores b
                     JOIN youth y ON y.id = b.youth_id
                     LEFT JOIN koinonia_preferences kp ON kp.youth_id = y.id
                     WHERE b.actor_type = 'member' AND b.youth_id IS NOT NULL
                       AND COALESCE(kp.incognito_mode, 0) = 0
                     GROUP BY b.youth_id
                     ORDER BY best_ms ASC, b.youth_id ASC
                     LIMIT 15`
                ).catch(() => []);
            }

            // Single batch avatar hydration across every distinct youthId on the hub
            const allYouthIds = new Set();
            for (const list of [gatheringRows, serviceRows, sparksRows, sportsRows, summitRows, storyRows, dawnbreakRows, buildersRows]) {
                for (let i = 0; i < list.length; i += 1) {
                    const yid = Number(list[i] && list[i].youth_id);
                    if (Number.isInteger(yid) && yid > 0) allYouthIds.add(yid);
                }
            }
            const avatarMap = await batchHydrateLeaderboardAvatars(db, Array.from(allYouthIds)).catch(() => new Map());

            const mapEntry = (row, idx, { metricValue, metricLabel, subMeta = '', crestIcon = null }) => {
                const yid = Number(row.youth_id);
                return {
                    rank: idx + 1,
                    youthId: yid,
                    actorKey: deriveMemberOpaqueKey('member', yid),
                    displayName: formatRankingDisplayName(row),
                    metricValue,
                    metricLabel,
                    subMeta,
                    crestIcon: crestIcon || (idx === 0 ? '👑' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : '✨'))),
                    avatar: avatarMap.get(yid) || { ...DEFAULT_AVATAR_CONFIG },
                    isSelf: Boolean(callerYouthId && yid === callerYouthId)
                };
            };

            const realLifeGatherings = gatheringRows.map((r, i) => mapEntry(r, i, {
                metricValue: Number(r.metric_val) || 0,
                metricLabel: `${Number(r.metric_val) || 0} ${Number(r.metric_val) === 1 ? 'Gathering' : 'Gatherings'}`,
                subMeta: 'Showing up together'
            }));
            const serviceCrew = serviceRows.map((r, i) => mapEntry(r, i, {
                metricValue: Number(r.metric_val) || 0,
                metricLabel: r.shifts_served > 0
                    ? `${r.shifts_served} ${r.shifts_served === 1 ? 'Event' : 'Events'} Served`
                    : `${r.ministries_count} ${r.ministries_count === 1 ? 'Crew' : 'Crews'}`,
                subMeta: r.ministries_count > 0 ? `${r.ministries_count} active crew` : 'Event crew'
            }));
            const islandSparks = sparksRows.map((r, i) => mapEntry(r, i, {
                metricValue: Number(r.metric_val) || 0,
                metricLabel: `${Number(r.metric_val) || 0} ✨`,
                subMeta: Number(r.streak_days) > 0 ? `🔥 ${Number(r.streak_days)}d rhythm` : 'Island Sparks'
            }));

            const games = {
                sports: sportsRows.map((r, i) => mapEntry(r, i, {
                    metricValue: Number(r.total_score) || 0,
                    metricLabel: `${Number(r.total_score) || 0} pts`,
                    subMeta: `${Number(r.sports_played) || 1} sport${Number(r.sports_played) === 1 ? '' : 's'}`
                })),
                summit: summitRows.map((r, i) => mapEntry(r, i, {
                    metricValue: Number(r.best_ms) || 0,
                    metricLabel: formatMsShort(r.best_ms),
                    subMeta: `${Number(r.best_falls) || 0} falls`,
                    crestIcon: Number(r.best_falls) === 0 ? '👑' : null
                })),
                story_rescue: storyRows.map((r, i) => mapEntry(r, i, {
                    metricValue: Number(r.story_score) || 0,
                    metricLabel: `${Number(r.story_score) || 0} pts`,
                    subMeta: `${Number(r.stories_played) || 1} chapter${Number(r.stories_played) === 1 ? '' : 's'}`
                })),
                dawnbreak_pulse: dawnbreakRows.map((r, i) => mapEntry(r, i, {
                    metricValue: Number(r.total_score) || 0,
                    metricLabel: r.highest_day > 0 ? `Day ${r.highest_day}` : `${r.pulse_points} pts`,
                    subMeta: r.pulse_points > 0 ? `${r.pulse_points} Pulse pts` : 'Dawnbreak Saga'
                })),
                builders_bay: buildersRows.map((r, i) => mapEntry(r, i, {
                    metricValue: Number(r.best_ms) || 0,
                    metricLabel: formatMsShort(r.best_ms),
                    subMeta: `${Number(r.missions_cleared) || 1} mission${Number(r.missions_cleared) === 1 ? '' : 's'}`
                }))
            };

            const findRank = (list) => {
                if (callerIncognito || !callerYouthId) return null;
                const hit = list.find((e) => e.youthId === callerYouthId);
                return hit ? hit.rank : null;
            };

            return res.status(200).json({
                ok: true,
                disclaimer: TROPHY_HUB_DISCLAIMER,
                callerStanding: {
                    youthId: callerYouthId,
                    isIncognito: callerIncognito,
                    incognitoNote: callerIncognito
                        ? 'Incognito Mode is ON — your fellowship & scores stay private and hidden from public rankings.'
                        : null,
                    real_life_gatherings: { count: callerGatheringCount, rank: findRank(realLifeGatherings) },
                    service_crew: { count: callerServiceCount, rank: findRank(serviceCrew) },
                    island_sparks: { count: callerSparks, rank: findRank(islandSparks) }
                },
                categories: {
                    real_life_gatherings: realLifeGatherings,
                    service_crew: serviceCrew,
                    island_sparks: islandSparks,
                    games
                }
            });
        } catch (err) {
            console.error('[KOINONIA] GET /rankings/hub failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Community Trophy Rankings Hub.' });
        }
    });

    app.get('/api/koinonia/rankings/player/:youthId', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const targetId = Number(req.params.youthId);
            if (!Number.isInteger(targetId) || targetId <= 0) {
                return res.status(400).json({ ok: false, error: 'Invalid player ID.' });
            }
            const { youthId: callerYouthId } = getCallerLobbyIdentity(req.auth);
            const pref = await dbGet(
                db,
                `SELECT koinonia_alias, COALESCE(incognito_mode, 0) AS incognito_mode FROM koinonia_preferences WHERE youth_id = ? LIMIT 1`,
                [targetId]
            ).catch(() => null);
            if (pref && Number(pref.incognito_mode) === 1 && targetId !== callerYouthId) {
                return res.status(404).json({ ok: false, error: 'Player profile is private.' });
            }
            const yRow = await dbGet(db, `SELECT id, name FROM youth WHERE id = ? LIMIT 1`, [targetId]).catch(() => null);
            if (!yRow) {
                return res.status(404).json({ ok: false, error: 'Player not found.' });
            }
            const [info, avatarMap] = await Promise.all([
                getCachedMemberShowcase(targetId, null, { forceRefresh: false }),
                batchHydrateLeaderboardAvatars(db, [targetId]).catch(() => new Map())
            ]);
            return res.status(200).json({
                ok: true,
                player: {
                    youthId: targetId,
                    actorKey: deriveMemberOpaqueKey('member', targetId),
                    displayName: formatRankingDisplayName({ name: yRow.name, koinonia_alias: pref && pref.koinonia_alias }),
                    avatar: avatarMap.get(targetId) || { ...DEFAULT_AVATAR_CONFIG },
                    showcase: info && info.showcase ? info.showcase : null,
                    isSelf: Boolean(callerYouthId && targetId === callerYouthId)
                }
            });
        } catch (err) {
            console.error('[KOINONIA] GET /rankings/player/:youthId failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load player showcase.' });
        }
    });

    app.post('/api/koinonia/moderation/igns/censor', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!hasIgnModerationPermission(req.auth)) return res.status(403).json({ ok: false, code: 'FORBIDDEN', error: 'IGN moderation permission required.' });
            const body = (req.body && typeof req.body === 'object') ? req.body : {};
            let actorType = String(body.actorType || '').trim().toLowerCase();
            let targetId = body.targetId != null ? String(body.targetId).trim() : '';
            let actorKey = String(body.actorKey || '').trim();
            const lockHours = Math.max(0, Math.min(720, Number(body.lockHours !== undefined ? body.lockHours : 24) || 24));
            const lockedUntil = lockHours > 0 ? new Date(Date.now() + lockHours * 3600000).toISOString() : null;
            if ((!actorType || !targetId) && actorKey) {
                const guests = await dbAll(db, 'SELECT id FROM koinonia_guests WHERE is_active = 1');
                const gHit = guests.find((g) => deriveGuestOrMemberOpaqueKey('guest', g.id) === actorKey);
                if (gHit) { actorType = 'guest'; targetId = String(gHit.id); }
                else {
                    const mems = await dbAll(db, 'SELECT id FROM youth');
                    const mHit = mems.find((m) => deriveGuestOrMemberOpaqueKey('member', m.id) === actorKey);
                    if (mHit) { actorType = 'member'; targetId = String(mHit.id); }
                }
            }
            if (!actorType || !targetId) return res.status(404).json({ ok: false, error: 'Target player not found.' });
            const assignedAlias = await allocateNextLovedAlias(db);
            const nowTs = getNowTs();
            if (actorType === 'guest') {
                const gRow = await dbGet(db, 'SELECT id FROM koinonia_guests WHERE id = ?', [targetId]);
                if (!gRow) return res.status(404).json({ ok: false, error: 'Guest not found.' });
                await dbRun(db, 'UPDATE koinonia_guests SET display_name = ?, alias_locked_until = ? WHERE id = ?', [assignedAlias, lockedUntil, targetId]);
                actorKey = actorKey || deriveGuestOrMemberOpaqueKey('guest', targetId);
            } else if (actorType === 'member') {
                const yId = Number(targetId);
                const mRow = await dbGet(db, 'SELECT id FROM youth WHERE id = ?', [yId]);
                if (!mRow) return res.status(404).json({ ok: false, error: 'Member not found.' });
                await ensureKoinoniaPreferencesRow(db, yId, nowTs);
                await dbRun(db, 'UPDATE koinonia_preferences SET koinonia_alias = ?, alias_locked_until = ?, updated_at = ? WHERE youth_id = ?', [assignedAlias, lockedUntil, nowTs, yId]);
                const lEntry = livePresenceMap.get(yId);
                if (lEntry) { lEntry.firstName = assignedAlias; lEntry.updatedAt = Date.now(); }
                actorKey = actorKey || deriveGuestOrMemberOpaqueKey('member', yId);
            } else return res.status(400).json({ ok: false, error: 'Invalid actorType.' });
            const uEntry = unifiedPresenceMap.get(actorKey);
            if (uEntry) {
                uEntry.displayName = assignedAlias;
                uEntry.updatedAt = Date.now();
                if (app.locals && app.locals.koinoniaPresenceHub && typeof app.locals.koinoniaPresenceHub.broadcastMove === 'function') app.locals.koinoniaPresenceHub.broadcastMove(uEntry);
            }
            if (typeof logActivity === 'function') { try { logActivity(req, 'KOINONIA_IGN_MODERATED', actorType + ' -> ' + assignedAlias); } catch (_e) {} }
            return res.status(200).json({ ok: true, assignedAlias, lockedUntil, actorKey, actorType });
        } catch (err) { console.error('[KOINONIA] IGN censor failed:', err && err.message ? err.message : err); return res.status(500).json({ ok: false, error: 'Unable to update player nickname.' }); }
    });

    app.post('/api/koinonia/moderation/igns/unlock', requireAuth, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            if (!hasIgnModerationPermission(req.auth)) return res.status(403).json({ ok: false, code: 'FORBIDDEN', error: 'IGN moderation permission required.' });
            const body = (req.body && typeof req.body === 'object') ? req.body : {};
            const actorType = String(body.actorType || '').trim().toLowerCase();
            const targetId = body.targetId != null ? String(body.targetId).trim() : '';
            if (actorType === 'guest') await dbRun(db, 'UPDATE koinonia_guests SET alias_locked_until = NULL WHERE id = ?', [targetId]);
            else if (actorType === 'member') await dbRun(db, 'UPDATE koinonia_preferences SET alias_locked_until = NULL WHERE youth_id = ?', [Number(targetId)]);
            else return res.status(400).json({ ok: false, error: 'Invalid target.' });
            return res.status(200).json({ ok: true });
        } catch (err) { return res.status(500).json({ ok: false, error: 'Unable to unlock nickname.' }); }
    });

    // -----------------------------------------------------------------------
    // GET /api/koinonia/presence — Live 12-Seat + 40+ Crowd Presence Snapshot (In-Memory, no-store, ZERO PII)
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/presence', requireAuth, requireKoinoniaBetaAccess, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to view live Koinonia presence.'
                });
            }

            const memberRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const [incognitoSet, viewerAffinitySet, allowHideBadges] = await Promise.all([
                loadIncognitoYouthIdSet(),
                loadMemberAffinityKeys(youthId),
                loadAllowHideBadgesPolicy(db).catch(() => false),
                hydrateMissingPresenceAvatars()
            ]);
            await syncLivePresenceShowcasesForPolicy(allowHideBadges);
            const viewerIncognito = incognitoSet.has(youthId);
            if (viewerIncognito) {
                livePresenceMap.delete(youthId);
            }

            const snapshot = buildLivePresenceSnapshot(youthId, viewerIncognito, viewerAffinitySet, incognitoSet);
            snapshot.allowHideBadges = allowHideBadges;
            return res.status(200).json(snapshot);
        } catch (err) {
            console.error('[KOINONIA] GET /presence failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load live Koinonia presence.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/koinonia/presence — Throttled Position/Seat Update (In-Memory ONLY, ZERO SQLite writes)
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/presence', requireAuth, requireKoinoniaBetaAccess, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to sync Koinonia presence.'
                });
            }

            const memberRow = await dbGet(db, `SELECT id, name FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};

            // Strictly validate seatIndex (0..11 integer or null when roaming/standing)
            const rawSeat = body.seatIndex !== undefined ? body.seatIndex : body.seat_index;
            let seatIndex = null;
            if (rawSeat !== undefined && rawSeat !== null && rawSeat !== '') {
                const parsedSeat = parseStrictIntInRange(rawSeat, 0, INNER_CAMPFIRE_SEAT_COUNT - 1);
                if (parsedSeat === null) {
                    return res.status(400).json({
                        ok: false,
                        code: 'INVALID_SEAT_INDEX',
                        error: `seatIndex must be an integer between 0 and ${INNER_CAMPFIRE_SEAT_COUNT - 1}, or null.`
                    });
                }
                seatIndex = parsedSeat;
            }

            const defaultCoords = computeDefaultSeatCoords(seatIndex !== null ? seatIndex : 0);
            const x = parsePresenceCoord(body.x, defaultCoords.x);
            const z = parsePresenceCoord(body.z, defaultCoords.z);
            if (x === null || z === null) {
                return res.status(400).json({
                    ok: false,
                    code: 'INVALID_POSITION',
                    error: 'x and z must be valid finite coordinates.'
                });
            }

            const rawFacing = body.facingY !== undefined
                ? body.facingY
                : (body.facing_y !== undefined ? body.facing_y : body.angle);
            const facingY = normalizePresenceFacing(rawFacing, defaultCoords.facingY);
            if (facingY === null) {
                return res.status(400).json({
                    ok: false,
                    code: 'INVALID_FACING',
                    error: 'facingY must be a valid finite angle.'
                });
            }

            let state = seatIndex !== null ? 'seated' : 'standing';
            if (body.state !== undefined && body.state !== null && body.state !== '') {
                const cleanState = String(body.state).trim().toLowerCase();
                if (!ALLOWED_PRESENCE_STATES.has(cleanState)) {
                    return res.status(400).json({
                        ok: false,
                        code: 'INVALID_STATE',
                        error: 'state must be seated, walking, or standing.'
                    });
                }
                state = cleanState;
            }
            if (state === 'walking') {
                seatIndex = null;
            }

            const [incognitoSet, viewerAffinitySet, profRow, avatarData] = await Promise.all([
                loadIncognitoYouthIdSet(),
                loadMemberAffinityKeys(youthId),
                dbGet(db, `SELECT ember_sparks FROM ember_haven_profiles WHERE youth_id = ?`, [youthId]).catch(() => null),
                loadMemberAvatar(youthId),
                hydrateMissingPresenceAvatars()
            ]);
            const viewerIncognito = incognitoSet.has(youthId);

            if (viewerIncognito) {
                // Matthew 6 Privacy: NEVER store or broadcast incognito user's coordinates, seat, or presence
                const incogKey = deriveMemberOpaqueKey('member', youthId);
                livePresenceMap.delete(youthId);
                unifiedPresenceMap.delete(incogKey);
                if (app.locals && app.locals.koinoniaPresenceHub && typeof app.locals.koinoniaPresenceHub.broadcastRemove === 'function') app.locals.koinoniaPresenceHub.broadcastRemove(incogKey);
                if (app.locals && app.locals.emberHavenCoop && typeof app.locals.emberHavenCoop.removePresence === 'function') app.locals.emberHavenCoop.removePresence(youthId);
            } else {
                const aliasPref = await dbGet(db, `SELECT koinonia_alias FROM koinonia_preferences WHERE youth_id = ?`, [youthId]).catch(() => null);
                const safeFirst = formatSafePresenceFirstName((aliasPref && aliasPref.koinonia_alias) || memberRow.name);
                const lanternLevel = computeLanternLevel(profRow ? profRow.ember_sparks : 0);
                const memberActorKey = deriveMemberOpaqueKey('member', youthId);
                const showcaseInfo = await getCachedMemberShowcase(youthId, req.auth);
                const finalX = seatIndex !== null ? defaultCoords.x : x;
                const finalZ = seatIndex !== null ? defaultCoords.z : z;
                const finalFacing = seatIndex !== null ? defaultCoords.facingY : facingY;
                const nowMs = Date.now();
                const mergedExtras = {
                    ...(avatarData.avatarExtras || {}),
                    ...(showcaseInfo.avatarExtras || {}),
                    regaliaIds: Array.isArray(showcaseInfo.showcase && showcaseInfo.showcase.regaliaIds)
                        ? showcaseInfo.showcase.regaliaIds.slice(0, 6)
                        : []
                };
                livePresenceMap.set(youthId, {
                    actorKey: memberActorKey,
                    youthId,
                    firstName: safeFirst,
                    x: finalX,
                    z: finalZ,
                    facingY: finalFacing,
                    seatIndex,
                    state,
                    colorIndex: Math.abs(youthId) % INNER_CAMPFIRE_SEAT_COUNT,
                    lanternLevel,
                    affinityKeys: viewerAffinitySet,
                    avatar: avatarData.avatar,
                    avatarExtras: mergedExtras,
                    showcase: showcaseInfo.showcase,
                    updatedAt: nowMs
                });
                const prevUnified = unifiedPresenceMap.get(memberActorKey);
                const unifiedEntry = { actorKey: memberActorKey, youthId, displayName: safeFirst, avatar: avatarData.avatar, avatarExtras: mergedExtras, showcase: showcaseInfo.showcase, seat: seatIndex, x: finalX, z: finalZ, heading: finalFacing, state, emote: prevUnified && prevUnified.emote && (nowMs - (prevUnified.emoteAt || 0) < 12000) ? prevUnified.emote : null, emoteAt: prevUnified ? prevUnified.emoteAt : 0, badgeKind: 'member', lastSeenMs: nowMs, updatedAt: nowMs };
                unifiedPresenceMap.set(memberActorKey, unifiedEntry);
                if (app.locals && app.locals.koinoniaPresenceHub && typeof app.locals.koinoniaPresenceHub.broadcastMove === 'function') app.locals.koinoniaPresenceHub.broadcastMove(unifiedEntry);
                if (app.locals && app.locals.emberHavenCoop && typeof app.locals.emberHavenCoop.updatePresence === 'function') {
                    app.locals.emberHavenCoop.updatePresence({
                        youthId,
                        displayName: safeFirst,
                        firstName: safeFirst,
                        lanternLevel,
                        angle: facingY,
                        incognito: false
                    });
                }
            }

            const snapshot = buildLivePresenceSnapshot(youthId, viewerIncognito, viewerAffinitySet, incognitoSet);
            return res.status(200).json(snapshot);
        } catch (err) {
            console.error('[KOINONIA] POST /presence failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to update Koinonia presence.' });
        }
    });

    // -----------------------------------------------------------------------
    // GET /api/koinonia/fellowship/cheers — Youth-Safe Preset Fellowship Feed (ZERO PII)
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/fellowship/cheers', requireAuth, requireKoinoniaBetaAccess, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to view fellowship encouragements.'
                });
            }

            const memberRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const dateKey = getManilaDateKey();
            const receivedRows = await dbAll(
                db,
                `SELECT c.id, c.from_youth_id, yf.name AS from_name,
                        COALESCE(kp.incognito_mode, 0) AS from_incognito,
                        c.to_youth_id, yt.name AS to_name,
                        c.cheer_date, c.reaction_code, c.preset_key, c.created_at
                 FROM koinonia_preset_cheers c
                 JOIN youth yf ON yf.id = c.from_youth_id
                 JOIN youth yt ON yt.id = c.to_youth_id
                 LEFT JOIN koinonia_preferences kp ON kp.youth_id = c.from_youth_id
                 WHERE c.to_youth_id = ? AND c.cheer_date = ?
                 ORDER BY c.id DESC
                 LIMIT 25`,
                [youthId, dateKey]
            );

            const sentRow = await dbGet(
                db,
                `SELECT COUNT(*) AS cnt
                 FROM koinonia_preset_cheers
                 WHERE from_youth_id = ? AND cheer_date = ?`,
                [youthId, dateKey]
            );
            const sentTodayCount = Number(sentRow && sentRow.cnt) || 0;

            // Eligible non-incognito teammates excluding self — strictly non-PII columns ONLY
            const teammateRows = await dbAll(
                db,
                `SELECT y.id, y.name,
                        COALESCE(p.ember_sparks, 0) AS ember_sparks,
                        COALESCE(p.streak_days, 0) AS streak_days
                 FROM youth y
                 LEFT JOIN ember_haven_profiles p ON p.youth_id = y.id
                 LEFT JOIN koinonia_preferences kp ON kp.youth_id = y.id
                 WHERE y.id != ? AND COALESCE(kp.incognito_mode, 0) = 0
                 ORDER BY
                    CASE WHEN p.updated_at IS NOT NULL THEN 0 ELSE 1 END ASC,
                    p.updated_at DESC,
                    y.id DESC
                 LIMIT 20`,
                [youthId]
            );

            const teammates = teammateRows.map((row) => {
                const fullName = String(row && row.name ? row.name : 'Teammate').trim() || 'Teammate';
                return {
                    youth_id: Number(row.id),
                    display_name: fullName,
                    first_name: extractFirstName(fullName),
                    lantern_level: computeLanternLevel(row.ember_sparks),
                    streak_days: Math.max(0, Number(row.streak_days) || 0)
                };
            });

            return res.status(200).json({
                ok: true,
                dateKey,
                reactions: FELLOWSHIP_REACTIONS,
                presets: FELLOWSHIP_PRESETS,
                receivedToday: receivedRows.map(serializePresetCheerRow),
                sentTodayCount,
                dailyLimit: FELLOWSHIP_CHEER_DAILY_LIMIT,
                remainingToday: Math.max(0, FELLOWSHIP_CHEER_DAILY_LIMIT - sentTodayCount),
                teammates
            });
        } catch (err) {
            console.error('[KOINONIA] GET /fellowship/cheers failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load fellowship encouragements.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/koinonia/fellowship/cheer (and /cheers alias) — Youth-Safe Whitelisted Preset Encouragement (ZERO Free Text)
    // -----------------------------------------------------------------------
    async function handlePostFellowshipCheer(req, res) {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to send an encouragement.'
                });
            }

            if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
                return res.status(400).json({
                    ok: false,
                    error: 'Invalid encouragement payload.'
                });
            }

            const body = req.body;
            const keys = Object.keys(body);
            for (let i = 0; i < keys.length; i += 1) {
                const key = keys[i];
                const lower = key.toLowerCase();
                if (FORBIDDEN_FREE_TEXT_KEYS.has(lower) || !ALLOWED_CHEER_BODY_KEYS.has(key)) {
                    return res.status(400).json({
                        ok: false,
                        code: 'FREE_TEXT_FORBIDDEN',
                        error: 'Custom free-text fields are disabled for youth safety. Please select an approved reaction and preset phrase.'
                    });
                }
            }

            const rawTargetId = body.to_youth_id !== undefined ? body.to_youth_id : body.toYouthId;
            const toYouthId = parsePositiveInt(rawTargetId);
            if (!toYouthId) {
                return res.status(400).json({
                    ok: false,
                    error: 'to_youth_id must be a valid positive member ID.'
                });
            }

            if (toYouthId === youthId) {
                return res.status(400).json({
                    ok: false,
                    code: 'SELF_CHEER_FORBIDDEN',
                    error: 'You cannot encourage yourself — pick a teammate!'
                });
            }

            const rawReaction = body.reaction_code !== undefined ? body.reaction_code : body.reactionCode;
            if (typeof rawReaction !== 'string') {
                return res.status(400).json({
                    ok: false,
                    code: 'INVALID_REACTION_CODE',
                    error: 'reaction_code must be one of the approved preset reactions.'
                });
            }
            const reactionCode = rawReaction.trim().toLowerCase();
            if (!Object.prototype.hasOwnProperty.call(FELLOWSHIP_REACTIONS, reactionCode)) {
                return res.status(400).json({
                    ok: false,
                    code: 'INVALID_REACTION_CODE',
                    error: 'Unsupported reaction_code — only whitelisted fellowship reactions are allowed.'
                });
            }

            const rawPreset = body.preset_key !== undefined ? body.preset_key : body.presetKey;
            if (typeof rawPreset !== 'string') {
                return res.status(400).json({
                    ok: false,
                    code: 'INVALID_PRESET_KEY',
                    error: 'preset_key must be one of the approved preset phrases.'
                });
            }
            const presetKey = rawPreset.trim().toLowerCase();
            if (!Object.prototype.hasOwnProperty.call(FELLOWSHIP_PRESETS, presetKey)) {
                return res.status(400).json({
                    ok: false,
                    code: 'INVALID_PRESET_KEY',
                    error: 'Unsupported preset_key — only whitelisted fellowship phrases are allowed.'
                });
            }

            const senderRow = await dbGet(db, `SELECT id, name FROM youth WHERE id = ?`, [youthId]);
            if (!senderRow) {
                return res.status(404).json({ ok: false, error: 'Sender member profile not found.' });
            }

            const recipientRow = await dbGet(db, `SELECT id, name FROM youth WHERE id = ?`, [toYouthId]);
            if (!recipientRow) {
                return res.status(404).json({ ok: false, error: 'Teammate not found.' });
            }

            const nowTs = getNowTs();
            const dateKey = getManilaDateKey();
            const nowMs = Date.now();
            const cooldownKey = `${youthId}:${toYouthId}`;
            const lastSparkMs = fellowshipSparkCooldowns.get(cooldownKey) || 0;
            const sparkEligible = (nowMs - lastSparkMs) >= FELLOWSHIP_SPARK_COOLDOWN_MS;

            const result = await withImmediateTransaction(async () => {
                const countRow = await dbGet(
                    db,
                    `SELECT COUNT(*) AS cnt
                     FROM koinonia_preset_cheers
                     WHERE from_youth_id = ? AND cheer_date = ?`,
                    [youthId, dateKey]
                );
                const sentBefore = Number(countRow && countRow.cnt) || 0;
                if (sentBefore >= FELLOWSHIP_CHEER_DAILY_LIMIT) {
                    return { capped: true, sentBefore };
                }

                const ins = await dbRun(
                    db,
                    `INSERT INTO koinonia_preset_cheers (
                        from_youth_id, to_youth_id, cheer_date, reaction_code, preset_key, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?)`,
                    [youthId, toYouthId, dateKey, reactionCode, presetKey, nowTs]
                );

                // Credit +5 Living Water to recipient & +5 Community Tree water (ZERO Life Points inflation)
                const recipientProfile = await ensureEmberHavenProfileRow(db, toYouthId, nowTs);
                const nextRecipientWater = (Number(recipientProfile && recipientProfile.living_water) || 0) + FELLOWSHIP_CHEER_RECIPIENT_WATER;
                await dbRun(
                    db,
                    `UPDATE ember_haven_profiles
                     SET living_water = ?, updated_at = ?
                     WHERE youth_id = ?`,
                    [nextRecipientWater, nowTs, toYouthId]
                );

                // Anti-spam per-recipient cooldown: award +1 Fellowship spark (participation only, zero LP)
                let fellowshipSparksAwarded = 0;
                if (sparkEligible) {
                    const senderProfile = await ensureEmberHavenProfileRow(db, youthId, nowTs);
                    const nextSenderSparks = (Number(senderProfile && senderProfile.ember_sparks) || 0) + 1;
                    const nextSenderLantern = computeLanternLevel(nextSenderSparks);
                    await dbRun(
                        db,
                        `UPDATE ember_haven_profiles
                         SET ember_sparks = ?, lantern_level = ?, updated_at = ?
                         WHERE youth_id = ?`,
                        [nextSenderSparks, nextSenderLantern, nowTs, youthId]
                    );
                    fellowshipSparksAwarded = 1;
                }

                const sanctuaryBefore = await ensureEmberHavenSanctuaryRow(db, nowTs);
                const nextCommunityWater = (Number(sanctuaryBefore && sanctuaryBefore.community_water_total) || 0) + FELLOWSHIP_CHEER_COMMUNITY_WATER;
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

                const senderPref = await dbGet(
                    db,
                    `SELECT incognito_mode FROM koinonia_preferences WHERE youth_id = ?`,
                    [youthId]
                );

                return {
                    capped: false,
                    cheerId: ins.lastID,
                    sentTodayCount: sentBefore + 1,
                    senderIncognito: Number(senderPref && senderPref.incognito_mode) === 1 ? 1 : 0,
                    recipientLivingWater: nextRecipientWater,
                    communityWaterTotal: nextCommunityWater,
                    treeStage: nextStageInfo.stage,
                    stageName: nextStageInfo.stageName,
                    fellowshipSparksAwarded
                };
            });

            if (result.capped) {
                return res.status(429).json({
                    ok: false,
                    code: 'DAILY_CHEER_CAP_REACHED',
                    error: `Daily encouragement limit reached (${FELLOWSHIP_CHEER_DAILY_LIMIT} per day). Come back tomorrow!`
                });
            }

            if (result.fellowshipSparksAwarded > 0) {
                fellowshipSparkCooldowns.set(cooldownKey, nowMs);
            }

            const cheer = serializePresetCheerRow({
                id: result.cheerId,
                from_youth_id: youthId,
                from_name: senderRow.name,
                from_incognito: result.senderIncognito,
                to_youth_id: toYouthId,
                to_name: recipientRow.name,
                cheer_date: dateKey,
                reaction_code: reactionCode,
                preset_key: presetKey,
                created_at: nowTs
            });

            if (typeof logActivity === 'function') {
                const actor = (req.auth && req.auth.username) || `youth:${youthId}`;
                logActivity(
                    actor,
                    'KOINONIA_FELLOWSHIP_CHEER',
                    `Sent preset encouragement (${reactionCode}/${presetKey}) to Youth ID ${toYouthId}`
                );
            }

            return res.status(201).json({
                ok: true,
                dateKey,
                cheer,
                rewards: {
                    recipientWater: FELLOWSHIP_CHEER_RECIPIENT_WATER,
                    communityWater: FELLOWSHIP_CHEER_COMMUNITY_WATER,
                    fellowshipSparks: result.fellowshipSparksAwarded,
                    lifePoints: 0
                },
                recipientLivingWater: result.recipientLivingWater,
                communityWaterTotal: result.communityWaterTotal,
                treeStage: result.treeStage,
                stageName: result.stageName,
                sentTodayCount: result.sentTodayCount,
                dailyLimit: FELLOWSHIP_CHEER_DAILY_LIMIT,
                remainingToday: Math.max(0, FELLOWSHIP_CHEER_DAILY_LIMIT - result.sentTodayCount)
            });
        } catch (err) {
            console.error('[KOINONIA] POST /fellowship/cheer failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to send encouragement right now.' });
        }
    }

    app.post('/api/koinonia/fellowship/cheer', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, handlePostFellowshipCheer);
    app.post('/api/koinonia/fellowship/cheers', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, handlePostFellowshipCheer);

    // =======================================================================
    // v171 — Sports Fest Grounds & Playable 3D Free-Throw Hoops APIs
    // (Fun & Fellowship Only · ZERO PII · ZERO Free Text · Matthew 6 Incognito)
    // =======================================================================
    function validateHoopsRoundPayload(body, { requireAllFields = true } = {}) {
        const rawGame = body.gameSlug !== undefined ? body.gameSlug : body.game_slug;
        const gameSlug = rawGame === undefined || rawGame === null || rawGame === ''
            ? 'free-throw-hoops'
            : String(rawGame).trim().toLowerCase();
        if (!SPORTS_ALLOWED_GAMES.has(gameSlug)) {
            return {
                ok: false,
                code: 'INVALID_GAME_SLUG',
                error: 'Unsupported sports mini-game. Only free-throw-hoops is available.'
            };
        }

        const rawShotsTotal = body.shotsTotal !== undefined ? body.shotsTotal : body.shots_total;
        const shotsTotal = (rawShotsTotal === undefined && !requireAllFields)
            ? SPORTS_SHOTS_PER_ROUND
            : parseStrictIntInRange(rawShotsTotal, SPORTS_SHOTS_PER_ROUND, SPORTS_SHOTS_PER_ROUND);
        if (shotsTotal !== SPORTS_SHOTS_PER_ROUND) {
            return {
                ok: false,
                code: 'INVALID_SHOTS_TOTAL',
                error: `shotsTotal must be exactly ${SPORTS_SHOTS_PER_ROUND}.`
            };
        }

        const rawShotsMade = body.shotsMade !== undefined ? body.shotsMade : body.shots_made;
        const shotsMade = parseStrictIntInRange(rawShotsMade, 0, SPORTS_SHOTS_PER_ROUND);
        if (shotsMade === null) {
            return {
                ok: false,
                code: 'INVALID_SHOTS_MADE',
                error: `shotsMade must be an integer between 0 and ${SPORTS_SHOTS_PER_ROUND}.`
            };
        }

        const rawMaxStreak = body.maxStreak !== undefined ? body.maxStreak : body.max_streak;
        const maxStreak = (rawMaxStreak === undefined && !requireAllFields)
            ? Math.min(shotsMade, shotsMade > 0 ? 1 : 0)
            : parseStrictIntInRange(rawMaxStreak, 0, SPORTS_SHOTS_PER_ROUND);
        if (maxStreak === null || maxStreak > shotsMade) {
            return {
                ok: false,
                code: 'INVALID_MAX_STREAK',
                error: 'maxStreak must be an integer between 0 and shotsMade.'
            };
        }

        const minPlausible = computeMinPlausibleHoopsScore(shotsMade);
        const maxPlausible = computeMaxPlausibleHoopsScore(shotsMade, maxStreak);
        const rawScore = body.score !== undefined
            ? body.score
            : (body.challengerScore !== undefined ? body.challengerScore : body.challenger_score);
        const score = parseStrictIntInRange(rawScore, 0, 100000);
        if (score === null || score < minPlausible || score > maxPlausible) {
            return {
                ok: false,
                code: 'INVALID_SCORE',
                error: `Score (${rawScore}) is outside the valid range (${minPlausible}–${maxPlausible}) for ${shotsMade} made shots.`
            };
        }

        return {
            ok: true,
            gameSlug,
            shotsTotal,
            shotsMade,
            maxStreak,
            score
        };
    }

    function serializeSportsChallengeRow(row, viewerYouthId) {
        const challengerId = Number(row.challenger_id);
        const opponentId = Number(row.opponent_id);
        const winnerId = row.winner_id !== null && row.winner_id !== undefined ? Number(row.winner_id) : null;
        const challengerIncognito = Number(row.challenger_incognito) === 1;
        const opponentIncognito = Number(row.opponent_incognito) === 1;
        const challengerName = challengerIncognito && challengerId !== viewerYouthId
            ? 'Friend'
            : formatSafePresenceFirstName(row.challenger_name || 'Friend');
        const opponentName = opponentIncognito && opponentId !== viewerYouthId
            ? 'Friend'
            : formatSafePresenceFirstName(row.opponent_name || 'Friend');
        const status = String(row.status || 'pending');
        let outcome = null;
        if (status === 'completed') {
            if (winnerId === null) outcome = 'tie';
            else if (winnerId === viewerYouthId) outcome = 'win';
            else outcome = 'played';
        }
        return {
            id: Number(row.id),
            gameSlug: String(row.game_slug || 'free-throw-hoops'),
            challengerId,
            challengerName,
            opponentId,
            opponentName,
            challengerScore: Number(row.challenger_score) || 0,
            challengerShotsMade: Number(row.challenger_shots_made) || 0,
            opponentScore: row.opponent_score !== null && row.opponent_score !== undefined ? Number(row.opponent_score) : null,
            opponentShotsMade: row.opponent_shots_made !== null && row.opponent_shots_made !== undefined ? Number(row.opponent_shots_made) : null,
            presetPhrase: String(row.preset_phrase || SPORTS_CHALLENGE_PHRASES[0]),
            status,
            winnerId,
            outcome,
            isIncoming: opponentId === viewerYouthId,
            createdAt: row.created_at ? String(row.created_at) : null,
            completedAt: row.completed_at ? String(row.completed_at) : null
        };
    }

    async function loadSyncedSportsEvents(youthId, dateKey) {
        const tableSet = await getExistingTableSet(db);
        if (!tableSet.has('events')) return [];
        const evCols = await getTableColumnSet(db, 'events');
        const dateCol = evCols.has('event_date') ? 'event_date' : (evCols.has('date') ? 'date' : null);
        if (!dateCol) return [];
        const hasVenue = evCols.has('venue');
        const hasTimeStart = evCols.has('time_start');

        const preRegIds = new Set();
        if (tableSet.has('pre_registrations')) {
            const prRows = await dbAll(
                db,
                `SELECT DISTINCT event_id FROM pre_registrations WHERE youth_id = ?`,
                [youthId]
            ).catch(() => []);
            for (let i = 0; i < prRows.length; i += 1) {
                const eid = Number(prRows[i].event_id);
                if (eid > 0) preRegIds.add(eid);
            }
        }

        const rows = await dbAll(
            db,
            `SELECT id, name, ${dateCol} AS ev_date${hasVenue ? ', venue' : ''}${hasTimeStart ? ', time_start' : ''}
             FROM events
             WHERE ${dateCol} >= ?
             ORDER BY ${dateCol} ASC, id ASC
             LIMIT 30`,
            [dateKey]
        ).catch(() => []);

        const synced = [];
        for (let i = 0; i < rows.length; i += 1) {
            const r = rows[i];
            const title = String(r.name || '').trim();
            const venue = hasVenue && r.venue ? String(r.venue).trim() : '';
            if (!SPORTS_EVENT_KEYWORD_PATTERN.test(`${title} ${venue}`)) continue;
            const id = Number(r.id);
            const isPreRegistered = preRegIds.has(id);
            synced.push({
                id,
                title,
                date: String(r.ev_date || '').slice(0, 10),
                timeStart: hasTimeStart && r.time_start ? String(r.time_start).trim() : '',
                venue,
                isPreRegistered,
                preRegCtaLabel: isPreRegistered ? '✓ Pre-Registered · View Event' : '📅 Pre-Register in Events',
                preRegTarget: 'events'
            });
            if (synced.length >= 5) break;
        }
        return synced;
    }

    async function loadSportsPersonalBest(youthId, gameSlug = 'free-throw-hoops') {
        const row = await dbGet(
            db,
            `SELECT
                COALESCE(MAX(score), 0) AS best_score,
                COALESCE(MAX(shots_made), 0) AS best_shots_made,
                COALESCE(MAX(max_streak), 0) AS best_streak,
                COUNT(*) AS rounds_played,
                COALESCE(SUM(shots_made), 0) AS total_made
             FROM koinonia_sports_scores
             WHERE youth_id = ? AND game_slug = ?`,
            [youthId, gameSlug]
        );
        return {
            bestScore: Number(row && row.best_score) || 0,
            bestShotsMade: Number(row && row.best_shots_made) || 0,
            bestStreak: Number(row && row.best_streak) || 0,
            roundsPlayed: Number(row && row.rounds_played) || 0,
            totalMade: Number(row && row.total_made) || 0
        };
    }

    // -----------------------------------------------------------------------
    // GET /api/koinonia/sports/overview — Sports Fest Sync, Personal Best, Challenges & Zero-PII Top-15 Leaderboard
    // -----------------------------------------------------------------------
    async function handleGetSportsOverview(req, res) {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to view Sports Fest Grounds.'
                });
            }

            const memberRow = await dbGet(db, `SELECT id, name FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const dateKey = getManilaDateKey();
            const [syncedEvents, personalBest, prefRow, rewardedRow] = await Promise.all([
                loadSyncedSportsEvents(youthId, dateKey),
                loadSportsPersonalBest(youthId, 'free-throw-hoops'),
                dbGet(db, `SELECT incognito_mode FROM koinonia_preferences WHERE youth_id = ?`, [youthId]).catch(() => null),
                dbGet(
                    db,
                    `SELECT COUNT(*) AS cnt
                     FROM koinonia_sports_scores
                     WHERE youth_id = ? AND play_date = ? AND sparks_awarded > 0`,
                    [youthId, dateKey]
                ).catch(() => null)
            ]);

            const incognitoMode = Boolean(prefRow && Number(prefRow.incognito_mode) === 1);
            const rewardedToday = Number(rewardedRow && rewardedRow.cnt) || 0;
            const remainingRewardedRounds = Math.max(0, SPORTS_DAILY_REWARD_CAP - rewardedToday);

            // Top-15 zero-PII leaderboard strictly excluding incognito members (Matthew 6 privacy)
            const lbRows = await dbAll(
                db,
                `SELECT s.youth_id, y.name,
                        MAX(s.score) AS best_score,
                        MAX(s.shots_made) AS best_shots_made,
                        MAX(s.max_streak) AS best_streak,
                        COUNT(*) AS rounds_played
                 FROM koinonia_sports_scores s
                 JOIN youth y ON y.id = s.youth_id
                 LEFT JOIN koinonia_preferences kp ON kp.youth_id = s.youth_id
                 WHERE s.game_slug = 'free-throw-hoops'
                   AND COALESCE(kp.incognito_mode, 0) = 0
                 GROUP BY s.youth_id
                 ORDER BY best_score DESC, best_shots_made DESC, best_streak DESC, s.youth_id ASC
                 LIMIT 15`
            );

            const lbAvatarMap = await batchHydrateLeaderboardAvatars(db, lbRows.map((r) => r.youth_id)).catch(() => new Map());
            const leaderboard = lbRows.map((row, idx) => ({
                rank: idx + 1,
                youthId: Number(row.youth_id),
                firstName: formatSafePresenceFirstName(row.name),
                bestScore: Number(row.best_score) || 0,
                bestShotsMade: Number(row.best_shots_made) || 0,
                bestStreak: Number(row.best_streak) || 0,
                roundsPlayed: Number(row.rounds_played) || 0,
                avatar: lbAvatarMap.get(Number(row.youth_id)) || null,
                isMe: Number(row.youth_id) === youthId
            }));

            // Eligible non-incognito opponents for friendly match picker (zero PII, first name <= 8 chars)
            const opponentRows = await dbAll(
                db,
                `SELECT y.id, y.name,
                        COALESCE((
                            SELECT MAX(s.score) FROM koinonia_sports_scores s
                            WHERE s.youth_id = y.id AND s.game_slug = 'free-throw-hoops'
                        ), 0) AS best_score
                 FROM youth y
                 LEFT JOIN koinonia_preferences kp ON kp.youth_id = y.id
                 LEFT JOIN ember_haven_profiles p ON p.youth_id = y.id
                 WHERE y.id != ? AND COALESCE(kp.incognito_mode, 0) = 0
                 ORDER BY best_score DESC, CASE WHEN p.updated_at IS NOT NULL THEN 0 ELSE 1 END ASC, y.id DESC
                 LIMIT 25`,
                [youthId]
            );
            const opponents = opponentRows.map((row) => ({
                youthId: Number(row.id),
                firstName: formatSafePresenceFirstName(row.name),
                bestScore: Number(row.best_score) || 0
            }));

            // Incoming, outgoing & recent completed challenges for this member
            const challengeRows = await dbAll(
                db,
                `SELECT c.*,
                        yc.name AS challenger_name, COALESCE(kpc.incognito_mode, 0) AS challenger_incognito,
                        yo.name AS opponent_name, COALESCE(kpo.incognito_mode, 0) AS opponent_incognito
                 FROM koinonia_sports_challenges c
                 JOIN youth yc ON yc.id = c.challenger_id
                 JOIN youth yo ON yo.id = c.opponent_id
                 LEFT JOIN koinonia_preferences kpc ON kpc.youth_id = c.challenger_id
                 LEFT JOIN koinonia_preferences kpo ON kpo.youth_id = c.opponent_id
                 WHERE c.challenger_id = ? OR c.opponent_id = ?
                 ORDER BY c.id DESC
                 LIMIT 30`,
                [youthId, youthId]
            );

            const incoming = [];
            const outgoing = [];
            const recentCompleted = [];
            for (let i = 0; i < challengeRows.length; i += 1) {
                const serialized = serializeSportsChallengeRow(challengeRows[i], youthId);
                if (serialized.status === 'pending' || serialized.status === 'accepted') {
                    if (serialized.isIncoming) incoming.push(serialized);
                    else outgoing.push(serialized);
                } else if (serialized.status === 'completed' && recentCompleted.length < 10) {
                    recentCompleted.push(serialized);
                }
            }

            return res.status(200).json({
                ok: true,
                dateKey,
                gameSlug: 'free-throw-hoops',
                incognitoMode,
                syncedEvents,
                hasSyncedSportsEvent: syncedEvents.length > 0,
                realLifeBonusNote: SPORTS_REAL_LIFE_BONUS_NOTE,
                pastoralDisclaimer: SPORTS_PASTORAL_NOTE,
                personalBest,
                dailyRewards: {
                    rewardedToday,
                    dailyCap: SPORTS_DAILY_REWARD_CAP,
                    remainingToday: remainingRewardedRounds,
                    sparksPerRound: SPORTS_SPARKS_PER_REWARDED_ROUND
                },
                presetPhrases: SPORTS_CHALLENGE_PHRASES,
                challenges: {
                    pendingCount: incoming.length,
                    activeCount: incoming.length + outgoing.length,
                    incoming,
                    outgoing,
                    recentCompleted
                },
                leaderboard,
                opponents
            });
        } catch (err) {
            console.error('[KOINONIA] GET /sports/overview failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Sports Fest overview right now.' });
        }
    }

    // -----------------------------------------------------------------------
    // POST /api/koinonia/sports/scores — Submit Server-Validated 10-Shot Free-Throw Hoops Round
    // -----------------------------------------------------------------------
    async function handlePostSportsScore(req, res) {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to save Free-Throw Hoops scores.'
                });
            }

            const memberRow = await dbGet(db, `SELECT id, name FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const validated = validateHoopsRoundPayload(body, { requireAllFields: true });
            if (!validated.ok) {
                return res.status(400).json({
                    ok: false,
                    code: validated.code,
                    error: validated.error
                });
            }

            const rawMode = String(body.mode || 'solo').trim().toLowerCase();
            if (rawMode !== 'solo' && rawMode !== 'challenge') {
                return res.status(400).json({
                    ok: false,
                    code: 'INVALID_MODE',
                    error: 'mode must be solo or challenge.'
                });
            }

            const nowTs = getNowTs();
            const dateKey = getManilaDateKey();

            const txResult = await withImmediateTransaction(async () => {
                const countRow = await dbGet(
                    db,
                    `SELECT COUNT(*) AS cnt
                     FROM koinonia_sports_scores
                     WHERE youth_id = ? AND play_date = ? AND sparks_awarded > 0`,
                    [youthId, dateKey]
                );
                const rewardedBefore = Number(countRow && countRow.cnt) || 0;
                const sparksAwarded = rewardedBefore < SPORTS_DAILY_REWARD_CAP
                    ? SPORTS_SPARKS_PER_REWARDED_ROUND
                    : 0;

                const ins = await dbRun(
                    db,
                    `INSERT INTO koinonia_sports_scores (
                        youth_id, game_slug, mode, score, shots_made, shots_total,
                        max_streak, challenge_id, play_date, sparks_awarded, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
                    [
                        youthId,
                        validated.gameSlug,
                        rawMode,
                        validated.score,
                        validated.shotsMade,
                        validated.shotsTotal,
                        validated.maxStreak,
                        dateKey,
                        sparksAwarded,
                        nowTs
                    ]
                );

                let nextSparks = null;
                if (sparksAwarded > 0) {
                    const prof = await ensureEmberHavenProfileRow(db, youthId, nowTs);
                    nextSparks = (Number(prof && prof.ember_sparks) || 0) + sparksAwarded;
                    const nextLantern = computeLanternLevel(nextSparks);
                    await dbRun(
                        db,
                        `UPDATE ember_haven_profiles
                         SET ember_sparks = ?, lantern_level = ?, updated_at = ?
                         WHERE youth_id = ?`,
                        [nextSparks, nextLantern, nowTs, youthId]
                    );
                }

                const personalBest = await loadSportsPersonalBest(youthId, validated.gameSlug);
                const rewardedToday = rewardedBefore + (sparksAwarded > 0 ? 1 : 0);

                return {
                    scoreId: ins.lastID,
                    sparksAwarded,
                    nextSparks,
                    rewardedToday,
                    personalBest
                };
            });

            return res.status(201).json({
                ok: true,
                dateKey,
                scoreEntry: {
                    id: txResult.scoreId,
                    gameSlug: validated.gameSlug,
                    mode: rawMode,
                    score: validated.score,
                    shotsMade: validated.shotsMade,
                    shotsTotal: validated.shotsTotal,
                    maxStreak: validated.maxStreak,
                    sparksAwarded: txResult.sparksAwarded,
                    createdAt: nowTs
                },
                personalBest: txResult.personalBest,
                rewards: {
                    sparksAwarded: txResult.sparksAwarded,
                    lifePoints: 0,
                    rewardedToday: txResult.rewardedToday,
                    dailyCap: SPORTS_DAILY_REWARD_CAP,
                    remainingToday: Math.max(0, SPORTS_DAILY_REWARD_CAP - txResult.rewardedToday)
                },
                pastoralDisclaimer: SPORTS_PASTORAL_NOTE
            });
        } catch (err) {
            console.error('[KOINONIA] POST /sports/scores failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to record Free-Throw Hoops score right now.' });
        }
    }

    // -----------------------------------------------------------------------
    // POST /api/koinonia/sports/challenges — Create Youth-Safe Async Friend Challenge (ZERO Free Text)
    // -----------------------------------------------------------------------
    async function handleCreateSportsChallenge(req, res) {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to send a friendly sports challenge.'
                });
            }

            if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
                return res.status(400).json({ ok: false, error: 'Invalid challenge payload.' });
            }

            const body = req.body;
            const keys = Object.keys(body);
            for (let i = 0; i < keys.length; i += 1) {
                const key = keys[i];
                const lower = key.toLowerCase();
                if (FORBIDDEN_FREE_TEXT_KEYS.has(lower) || !ALLOWED_SPORTS_CHALLENGE_KEYS.has(key)) {
                    return res.status(400).json({
                        ok: false,
                        code: 'FREE_TEXT_FORBIDDEN',
                        error: 'Custom free text is disabled for youth safety. Please choose one of the approved friendly challenge phrases.'
                    });
                }
            }

            const rawPhrase = body.presetPhrase !== undefined ? body.presetPhrase : body.preset_phrase;
            if (typeof rawPhrase !== 'string' || !SPORTS_CHALLENGE_PHRASE_SET.has(rawPhrase.trim())) {
                return res.status(400).json({
                    ok: false,
                    code: 'FREE_TEXT_FORBIDDEN',
                    error: 'presetPhrase must match one of the approved friendly phrases.'
                });
            }
            const presetPhrase = rawPhrase.trim();

            const rawOpponent = body.opponentId !== undefined ? body.opponentId : body.opponent_id;
            const opponentId = parsePositiveInt(rawOpponent);
            if (!opponentId) {
                return res.status(400).json({ ok: false, error: 'opponentId must be a valid positive member ID.' });
            }
            if (opponentId === youthId) {
                return res.status(400).json({
                    ok: false,
                    code: 'SELF_CHALLENGE_FORBIDDEN',
                    error: 'You cannot challenge yourself — pick a teammate for a friendly match!'
                });
            }

            const rawGame = body.gameSlug !== undefined ? body.gameSlug : body.game_slug;
            const gameSlug = rawGame === undefined || rawGame === null || rawGame === ''
                ? 'free-throw-hoops'
                : String(rawGame).trim().toLowerCase();
            if (!SPORTS_ALLOWED_GAMES.has(gameSlug)) {
                return res.status(400).json({ ok: false, code: 'INVALID_GAME_SLUG', error: 'Unsupported sports mini-game.' });
            }

            // Validate challenger score strictly (either full round fields or bounded challengerScore)
            let challengerScore = 0;
            let challengerShotsMade = 0;
            const hasShotsMade = body.shotsMade !== undefined || body.shots_made !== undefined;
            if (hasShotsMade) {
                const validated = validateHoopsRoundPayload(body, { requireAllFields: false });
                if (!validated.ok) {
                    return res.status(400).json({ ok: false, code: validated.code, error: validated.error });
                }
                challengerScore = validated.score;
                challengerShotsMade = validated.shotsMade;
            } else {
                const rawScore = body.challengerScore !== undefined
                    ? body.challengerScore
                    : (body.challenger_score !== undefined ? body.challenger_score : body.score);
                const maxPossible = computeMaxPlausibleHoopsScore(SPORTS_SHOTS_PER_ROUND, SPORTS_SHOTS_PER_ROUND);
                const parsedScore = parseStrictIntInRange(rawScore, 0, maxPossible);
                if (parsedScore === null) {
                    return res.status(400).json({
                        ok: false,
                        code: 'INVALID_SCORE',
                        error: `challengerScore must be an integer between 0 and ${maxPossible}.`
                    });
                }
                challengerScore = parsedScore;
                challengerShotsMade = Math.min(SPORTS_SHOTS_PER_ROUND, Math.floor(parsedScore / 10));
            }

            const [challengerRow, opponentRow, opponentPref] = await Promise.all([
                dbGet(db, `SELECT id, name FROM youth WHERE id = ?`, [youthId]),
                dbGet(db, `SELECT id, name FROM youth WHERE id = ?`, [opponentId]),
                dbGet(db, `SELECT incognito_mode FROM koinonia_preferences WHERE youth_id = ?`, [opponentId])
            ]);
            if (!challengerRow) {
                return res.status(404).json({ ok: false, error: 'Challenger member profile not found.' });
            }
            if (!opponentRow) {
                return res.status(404).json({ ok: false, error: 'Opponent teammate not found.' });
            }
            if (opponentPref && Number(opponentPref.incognito_mode) === 1) {
                return res.status(400).json({
                    ok: false,
                    code: 'OPPONENT_INCOGNITO',
                    error: 'This teammate has Matthew 6 Incognito Mode enabled and is not accepting public challenges right now.'
                });
            }

            const nowTs = getNowTs();
            const ins = await dbRun(
                db,
                `INSERT INTO koinonia_sports_challenges (
                    game_slug, challenger_id, opponent_id,
                    challenger_score, challenger_shots_made,
                    opponent_score, opponent_shots_made,
                    preset_phrase, status, winner_id, created_at, completed_at
                ) VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, 'pending', NULL, ?, NULL)`,
                [gameSlug, youthId, opponentId, challengerScore, challengerShotsMade, presetPhrase, nowTs]
            );

            const createdRow = await dbGet(
                db,
                `SELECT c.*,
                        yc.name AS challenger_name, COALESCE(kpc.incognito_mode, 0) AS challenger_incognito,
                        yo.name AS opponent_name, COALESCE(kpo.incognito_mode, 0) AS opponent_incognito
                 FROM koinonia_sports_challenges c
                 JOIN youth yc ON yc.id = c.challenger_id
                 JOIN youth yo ON yo.id = c.opponent_id
                 LEFT JOIN koinonia_preferences kpc ON kpc.youth_id = c.challenger_id
                 LEFT JOIN koinonia_preferences kpo ON kpo.youth_id = c.opponent_id
                 WHERE c.id = ?`,
                [ins.lastID]
            );

            return res.status(201).json({
                ok: true,
                challenge: serializeSportsChallengeRow(createdRow, youthId)
            });
        } catch (err) {
            console.error('[KOINONIA] POST /sports/challenges failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to create friendly challenge right now.' });
        }
    }

    // -----------------------------------------------------------------------
    // POST /api/koinonia/sports/challenges/:id/submit — Opponent Submits Verified 10-Shot Round
    // -----------------------------------------------------------------------
    async function handleSubmitSportsChallenge(req, res) {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to complete a sports challenge.'
                });
            }

            const challengeId = parsePositiveInt(req.params && req.params.id);
            if (!challengeId) {
                return res.status(400).json({ ok: false, error: 'Invalid challenge ID.' });
            }

            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const validated = validateHoopsRoundPayload(body, { requireAllFields: true });
            if (!validated.ok) {
                return res.status(400).json({ ok: false, code: validated.code, error: validated.error });
            }

            const nowTs = getNowTs();
            const dateKey = getManilaDateKey();

            const txResult = await withImmediateTransaction(async () => {
                const existing = await dbGet(
                    db,
                    `SELECT * FROM koinonia_sports_challenges WHERE id = ?`,
                    [challengeId]
                );
                if (!existing) return { notFound: true };
                if (Number(existing.opponent_id) !== youthId) return { forbidden: true };
                if (existing.status !== 'pending' && existing.status !== 'accepted') {
                    return { alreadyClosed: true, status: existing.status };
                }

                const challengerScore = Number(existing.challenger_score) || 0;
                let winnerId = null;
                let matchOutcome = 'tie';
                let friendlyResult = 'Friendly tie! Awesome shooting by both players!';
                if (validated.score > challengerScore) {
                    winnerId = youthId;
                    matchOutcome = 'opponent_win';
                    friendlyResult = 'Nice shooting! You won the friendly match!';
                } else if (validated.score < challengerScore) {
                    winnerId = Number(existing.challenger_id);
                    matchOutcome = 'challenger_win';
                    friendlyResult = 'Great effort! Friendly rematch anytime!';
                }

                await dbRun(
                    db,
                    `UPDATE koinonia_sports_challenges
                     SET opponent_score = ?,
                         opponent_shots_made = ?,
                         status = 'completed',
                         winner_id = ?,
                         completed_at = ?
                     WHERE id = ?`,
                    [validated.score, validated.shotsMade, winnerId, nowTs, challengeId]
                );

                // Also record opponent's verified 10-shot round with daily-capped fun sparks
                const countRow = await dbGet(
                    db,
                    `SELECT COUNT(*) AS cnt
                     FROM koinonia_sports_scores
                     WHERE youth_id = ? AND play_date = ? AND sparks_awarded > 0`,
                    [youthId, dateKey]
                );
                const rewardedBefore = Number(countRow && countRow.cnt) || 0;
                const sparksAwarded = rewardedBefore < SPORTS_DAILY_REWARD_CAP
                    ? SPORTS_SPARKS_PER_REWARDED_ROUND
                    : 0;

                await dbRun(
                    db,
                    `INSERT INTO koinonia_sports_scores (
                        youth_id, game_slug, mode, score, shots_made, shots_total,
                        max_streak, challenge_id, play_date, sparks_awarded, created_at
                    ) VALUES (?, ?, 'challenge', ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        youthId,
                        validated.gameSlug,
                        validated.score,
                        validated.shotsMade,
                        validated.shotsTotal,
                        validated.maxStreak,
                        challengeId,
                        dateKey,
                        sparksAwarded,
                        nowTs
                    ]
                );

                if (sparksAwarded > 0) {
                    const prof = await ensureEmberHavenProfileRow(db, youthId, nowTs);
                    const nextSparks = (Number(prof && prof.ember_sparks) || 0) + sparksAwarded;
                    const nextLantern = computeLanternLevel(nextSparks);
                    await dbRun(
                        db,
                        `UPDATE ember_haven_profiles
                         SET ember_sparks = ?, lantern_level = ?, updated_at = ?
                         WHERE youth_id = ?`,
                        [nextSparks, nextLantern, nowTs, youthId]
                    );
                }

                const updatedRow = await dbGet(
                    db,
                    `SELECT c.*,
                            yc.name AS challenger_name, COALESCE(kpc.incognito_mode, 0) AS challenger_incognito,
                            yo.name AS opponent_name, COALESCE(kpo.incognito_mode, 0) AS opponent_incognito
                     FROM koinonia_sports_challenges c
                     JOIN youth yc ON yc.id = c.challenger_id
                     JOIN youth yo ON yo.id = c.opponent_id
                     LEFT JOIN koinonia_preferences kpc ON kpc.youth_id = c.challenger_id
                     LEFT JOIN koinonia_preferences kpo ON kpo.youth_id = c.opponent_id
                     WHERE c.id = ?`,
                    [challengeId]
                );

                const rewardedToday = rewardedBefore + (sparksAwarded > 0 ? 1 : 0);
                return {
                    updatedRow,
                    matchOutcome,
                    friendlyResult,
                    sparksAwarded,
                    rewardedToday
                };
            });

            if (txResult.notFound) {
                return res.status(404).json({ ok: false, error: 'Friendly challenge not found.' });
            }
            if (txResult.forbidden) {
                return res.status(403).json({ ok: false, error: 'Only the invited opponent can submit a score for this challenge.' });
            }
            if (txResult.alreadyClosed) {
                return res.status(409).json({
                    ok: false,
                    code: 'CHALLENGE_ALREADY_CLOSED',
                    error: `This challenge is already ${txResult.status}.`
                });
            }

            return res.status(200).json({
                ok: true,
                challenge: serializeSportsChallengeRow(txResult.updatedRow, youthId),
                matchOutcome: txResult.matchOutcome,
                friendlyResult: txResult.friendlyResult,
                rewards: {
                    sparksAwarded: txResult.sparksAwarded,
                    lifePoints: 0,
                    rewardedToday: txResult.rewardedToday,
                    dailyCap: SPORTS_DAILY_REWARD_CAP,
                    remainingToday: Math.max(0, SPORTS_DAILY_REWARD_CAP - txResult.rewardedToday)
                },
                pastoralDisclaimer: SPORTS_PASTORAL_NOTE
            });
        } catch (err) {
            console.error('[KOINONIA] POST /sports/challenges/:id/submit failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to submit challenge score right now.' });
        }
    }

    // -----------------------------------------------------------------------
    // POST /api/koinonia/sports/challenges/:id/decline — Opponent Politely Declines Challenge
    // -----------------------------------------------------------------------
    async function handleDeclineSportsChallenge(req, res) {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to respond to a challenge.'
                });
            }

            const challengeId = parsePositiveInt(req.params && req.params.id);
            if (!challengeId) {
                return res.status(400).json({ ok: false, error: 'Invalid challenge ID.' });
            }

            const existing = await dbGet(
                db,
                `SELECT * FROM koinonia_sports_challenges WHERE id = ?`,
                [challengeId]
            );
            if (!existing) {
                return res.status(404).json({ ok: false, error: 'Friendly challenge not found.' });
            }
            if (Number(existing.opponent_id) !== youthId) {
                return res.status(403).json({ ok: false, error: 'Only the invited opponent can decline this challenge.' });
            }
            if (existing.status !== 'pending' && existing.status !== 'accepted') {
                return res.status(409).json({
                    ok: false,
                    code: 'CHALLENGE_ALREADY_CLOSED',
                    error: `This challenge is already ${existing.status}.`
                });
            }

            const nowTs = getNowTs();
            await dbRun(
                db,
                `UPDATE koinonia_sports_challenges
                 SET status = 'declined', completed_at = ?
                 WHERE id = ?`,
                [nowTs, challengeId]
            );

            const updatedRow = await dbGet(
                db,
                `SELECT c.*,
                        yc.name AS challenger_name, COALESCE(kpc.incognito_mode, 0) AS challenger_incognito,
                        yo.name AS opponent_name, COALESCE(kpo.incognito_mode, 0) AS opponent_incognito
                 FROM koinonia_sports_challenges c
                 JOIN youth yc ON yc.id = c.challenger_id
                 JOIN youth yo ON yo.id = c.opponent_id
                 LEFT JOIN koinonia_preferences kpc ON kpc.youth_id = c.challenger_id
                 LEFT JOIN koinonia_preferences kpo ON kpo.youth_id = c.opponent_id
                 WHERE c.id = ?`,
                [challengeId]
            );

            return res.status(200).json({
                ok: true,
                challenge: serializeSportsChallengeRow(updatedRow, youthId)
            });
        } catch (err) {
            console.error('[KOINONIA] POST /sports/challenges/:id/decline failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to decline challenge right now.' });
        }
    }

    app.get('/api/koinonia/sports/overview', requireAuth, requireKoinoniaBetaAccess, requireKoinoniaFeature('sports_fest'), handleGetSportsOverview);
    app.post('/api/koinonia/sports/scores', requireAuth, requireKoinoniaBetaAccess, requireKoinoniaFeature('sports_fest'), idempotencyGuard, handlePostSportsScore);
    app.post('/api/koinonia/sports/challenges', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, handleCreateSportsChallenge);
    app.post('/api/koinonia/sports/challenges/:id/submit', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, handleSubmitSportsChallenge);
    app.post('/api/koinonia/sports/challenges/:id/decline', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, handleDeclineSportsChallenge);

    // Backward-compatible /api/ember-haven/sports/* aliases
    app.get('/api/ember-haven/sports/overview', requireAuth, handleGetSportsOverview);
    app.post('/api/ember-haven/sports/scores', requireAuth, idempotencyGuard, handlePostSportsScore);
    app.post('/api/ember-haven/sports/challenges', requireAuth, idempotencyGuard, handleCreateSportsChallenge);
    app.post('/api/ember-haven/sports/challenges/:id/submit', requireAuth, idempotencyGuard, handleSubmitSportsChallenge);
    app.post('/api/ember-haven/sports/challenges/:id/decline', requireAuth, idempotencyGuard, handleDeclineSportsChallenge);

    // -----------------------------------------------------------------------
    // v172 + v231 — Koinonia Avatar Customization & Real-Life 5-Tier Claimable Unlock Engine
    // (Strict Enum Whitelist, Server-Authoritative Lock Verification, ZERO Free Text, ZERO PII)
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/unlocks', requireAuth, requireKoinoniaBetaAccess, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to view Koinonia unlocks.'
                });
            }
            const memberRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }
            const unlockState = await computeMemberUnlockState(db, youthId, req.auth);
            return res.status(200).json({
                ok: true,
                ...serializeUnlockStateForClient(unlockState),
                pastoralNote: AVATAR_PASTORAL_NOTE
            });
        } catch (err) {
            console.error('[KOINONIA] GET /unlocks failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Koinonia unlocks.' });
        }
    });

    app.post('/api/koinonia/unlocks/claim', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to claim Koinonia rewards.'
                });
            }
            const memberRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const claimAll = Boolean(body.claimAll === true || body.claim_all === true);
            const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : null;
            if (!claimAll && !slug) {
                return res.status(400).json({
                    ok: false,
                    error: 'INVALID_UNLOCK_SLUG',
                    message: 'Provide a milestone slug or claimAll: true.'
                });
            }

            const result = await claimMemberUnlocks(db, youthId, req.auth, {
                slug,
                claimAll,
                nowTs: getNowTs()
            });
            if (!result.ok) {
                return res.status(result.status || 400).json({
                    ok: false,
                    error: result.error,
                    code: result.error,
                    slug: result.slug,
                    progress: result.progress,
                    target: result.target,
                    message: result.message
                });
            }

            const updatedShowcase = buildPublicShowcase(result._rawState);
            const updatedExtras = (result._rawState && result._rawState.extras) || DEFAULT_AVATAR_EXTRAS;
            refreshLivePresenceShowcase(youthId, null, updatedExtras, updatedShowcase);

            return res.status(200).json({
                ok: true,
                slug: claimAll ? null : slug,
                alreadyClaimed: result.alreadyClaimed,
                claimedNow: result.claimedNow,
                newlyUnlockedItems: result.newlyUnlockedItems,
                unlocks: result.unlocks
            });
        } catch (err) {
            console.error('[KOINONIA] POST /unlocks/claim failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to claim Koinonia unlock.' });
        }
    });

    async function handleGetAvatar(req, res) {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to view avatar settings.'
                });
            }

            const memberRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const [{ row, avatar, extras }, unlockState, allowHideBadges] = await Promise.all([
                loadMemberAvatar(youthId),
                computeMemberUnlockState(db, youthId, req.auth).catch(() => null),
                loadAllowHideBadgesPolicy(db).catch(() => false)
            ]);
            const resolvedExtras = (unlockState && unlockState.extras) || extras;
            const showcase = buildPublicShowcase(unlockState, { allowHideBadges, avatar });

            return res.status(200).json({
                ok: true,
                avatar,
                extras: resolvedExtras,
                showcase,
                regalia: (unlockState && unlockState.regalia) || { earnedIds: [], activeIds: [], hiddenIds: [], catalog: [] },
                allowHideBadges,
                sparkBalance: unlockState ? Number(unlockState.sparkBalance) || 0 : 0,
                canClaimDailySparks: unlockState ? Boolean(unlockState.canClaimDailySparks) : true,
                dailyStreak: unlockState ? Number(unlockState.dailyStreak) || 0 : 0,
                purchasedItemIds: unlockState && Array.isArray(unlockState.purchasedItemIds) ? unlockState.purchasedItemIds : [],
                shopCatalog: unlockState && Array.isArray(unlockState.shopCatalog) ? unlockState.shopCatalog : SPARK_SHOP_CATALOG,
                unclaimedSlugs: unlockState ? unlockState.unclaimedSlugs : [],
                isDefault: !row,
                updatedAt: row && row.updated_at ? row.updated_at : null,
                options: KOINONIA_AVATAR_OPTIONS,
                extendedOptions: AVATAR_EXTENDED_OPTIONS,
                hexPalette: AVATAR_HEX_PALETTE,
                pastoralNote: AVATAR_PASTORAL_NOTE
            });
        } catch (err) {
            console.error('[KOINONIA] GET /avatar failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Koinonia avatar.' });
        }
    }

    async function handlePutAvatar(req, res) {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to customize an avatar.'
                });
            }

            const memberRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const { avatar: existingAvatar, extras: existingExtras } = await loadMemberAvatar(youthId);
            const validation = sanitizeAvatarConfig(req.body, {
                strict: true,
                allowExtended: true,
                base: existingAvatar,
                baseExtras: existingExtras
            });
            if (!validation.ok) {
                return res.status(400).json({
                    ok: false,
                    error: 'INVALID_AVATAR_OPTION',
                    field: validation.field,
                    message: `Invalid or disallowed avatar option for "${validation.field}".`
                });
            }

            const savedAvatar = validation.config;
            const savedExtras = validation.extras || existingExtras;

            const unlockState = await computeMemberUnlockState(db, youthId, req.auth);
            const lockCheck = verifyAvatarSelectionUnlocked(unlockState, savedAvatar, savedExtras);
            if (!lockCheck.ok) {
                const status = lockCheck.error === 'INVALID_AVATAR_OPTION' ? 400 : 403;
                return res.status(status).json({
                    ok: false,
                    error: lockCheck.error,
                    code: lockCheck.error,
                    field: lockCheck.field,
                    item: lockCheck.item,
                    requiredSlug: lockCheck.requiredSlug,
                    message: lockCheck.message
                });
            }

            const nowTs = getNowTs();
            await dbRun(
                db,
                `INSERT INTO koinonia_avatars (
                    youth_id, robe_color, hair_style, hair_color, skin_tone, accessory, extras_json, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(youth_id) DO UPDATE SET
                    robe_color = excluded.robe_color,
                    hair_style = excluded.hair_style,
                    hair_color = excluded.hair_color,
                    skin_tone = excluded.skin_tone,
                    accessory = excluded.accessory,
                    extras_json = excluded.extras_json,
                    updated_at = excluded.updated_at`,
                [
                    youthId,
                    savedAvatar.robeColor,
                    savedAvatar.hairStyle,
                    savedAvatar.hairColor,
                    savedAvatar.skinTone,
                    savedAvatar.accessory,
                    JSON.stringify(savedExtras),
                    nowTs
                ]
            );

            const hiddenRegaliaSet = new Set(
                Array.isArray(savedExtras && savedExtras.hiddenRegaliaIds)
                    ? savedExtras.hiddenRegaliaIds.filter((id) => AVATAR_REGALIA_ID_SET.has(id))
                    : []
            );
            const updatedRegaliaCatalog = (unlockState && unlockState.regalia && Array.isArray(unlockState.regalia.catalog)
                ? unlockState.regalia.catalog
                : []).map((r) => ({
                ...r,
                hidden: hiddenRegaliaSet.has(r.id),
                active: Boolean(r.earned && !hiddenRegaliaSet.has(r.id))
            }));
            const updatedRegalia = {
                earnedIds: updatedRegaliaCatalog.filter((r) => r.earned).map((r) => r.id),
                activeIds: updatedRegaliaCatalog.filter((r) => r.active).map((r) => r.id),
                hiddenIds: Array.from(hiddenRegaliaSet),
                catalog: updatedRegaliaCatalog
            };

            const nextUnlockState = { ...unlockState, extras: savedExtras, activeAvatar: savedAvatar, regalia: updatedRegalia };
            const allowHideBadges = Boolean(unlockState && unlockState.allowHideBadges);
            const showcase = buildPublicShowcase(nextUnlockState, { allowHideBadges, avatar: savedAvatar });

            // Immediately reflect the updated outfit & showcase in livePresenceMap & unifiedPresenceMap (if online & visible)
            refreshLivePresenceShowcase(youthId, savedAvatar, savedExtras, showcase);

            return res.status(200).json({
                ok: true,
                avatar: savedAvatar,
                extras: savedExtras,
                showcase,
                regalia: updatedRegalia,
                allowHideBadges,
                updatedAt: nowTs,
                options: KOINONIA_AVATAR_OPTIONS,
                extendedOptions: AVATAR_EXTENDED_OPTIONS,
                hexPalette: AVATAR_HEX_PALETTE,
                pastoralNote: AVATAR_PASTORAL_NOTE
            });
        } catch (err) {
            console.error('[KOINONIA] PUT /avatar failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to save Koinonia avatar.' });
        }
    }

    app.get('/api/koinonia/avatar', requireAuth, requireKoinoniaBetaAccess, handleGetAvatar);
    app.put('/api/koinonia/avatar', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, handlePutAvatar);

    // -----------------------------------------------------------------------
    // v235 — Daily Visit Sparks (+20/day, 0 Life Points) & Everyday Spark Shop
    //        (Strict REAL_LIFE_ONLY_UNBUYABLE Guard on Real-Life Gatherer/Steward/Legend Perks)
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/daily-sparks/claim', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to claim Daily Visit Sparks.'
                });
            }
            const memberRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }
            const result = await claimDailyVisitSparks(db, youthId, { nowTs: getNowTs() });
            const unlockState = await computeMemberUnlockState(db, youthId, req.auth).catch(() => null);
            return res.status(result.status || 200).json({
                ok: true,
                alreadyClaimedToday: result.alreadyClaimedToday,
                sparksAwarded: result.sparksAwarded,
                baseSparks: result.baseSparks,
                streakBonus: result.streakBonus,
                lifePointsAwarded: 0,
                sparkBalance: result.sparkBalance,
                dailyStreak: result.dailyStreak,
                lastDailyClaimDate: result.lastDailyClaimDate,
                canClaimDailySparks: result.canClaimDailySparks,
                purchasedItemIds: result.purchasedItemIds,
                unlocks: unlockState ? serializeUnlockStateForClient(unlockState) : null
            });
        } catch (err) {
            console.error('[KOINONIA] POST /daily-sparks/claim failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to claim Daily Visit Sparks right now.' });
        }
    });

    app.post('/api/koinonia/shop/buy', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to unlock Everyday Spark Shop items.'
                });
            }
            const memberRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const itemId = typeof body.itemId === 'string'
                ? body.itemId
                : (typeof body.item_id === 'string' ? body.item_id : '');
            const result = await purchaseSparkShopItem(db, youthId, req.auth, {
                itemId,
                nowTs: getNowTs()
            });
            if (!result.ok) {
                return res.status(result.status || 400).json({
                    ok: false,
                    error: result.error,
                    code: result.error,
                    itemId: result.itemId,
                    required: result.required,
                    sparkBalance: result.sparkBalance,
                    message: result.message
                });
            }
            return res.status(200).json({
                ok: true,
                alreadyOwned: result.alreadyOwned,
                item: result.item,
                sparkBalance: result.sparkBalance,
                dailyStreak: result.dailyStreak,
                purchasedItemIds: result.purchasedItemIds,
                unlocks: result.unlocks
            });
        } catch (err) {
            console.error('[KOINONIA] POST /shop/buy failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to complete Spark Shop unlock right now.' });
        }
    });

    // -----------------------------------------------------------------------
    // v232 — Ember Gallery & Wall of Faith + Welcome-Back Grace Report APIs
    // (Opt-In Community Visiting Guard, Strictly Validated Event Photos, Zero PII, Zero New Tables)
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/gallery', requireAuth, requireKoinoniaBetaAccess, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const viewerYouthId = resolveAuthenticatedYouthId(req);
            if (!viewerYouthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to view Ember Gallery.'
                });
            }

            let targetYouthId = viewerYouthId;
            const rawTarget = req.query && (req.query.targetYouthId !== undefined ? req.query.targetYouthId : req.query.target_youth_id);
            if (rawTarget !== undefined && rawTarget !== null && String(rawTarget).trim() !== '') {
                const parsed = parsePositiveInt(rawTarget);
                if (!parsed) {
                    return res.status(400).json({
                        ok: false,
                        error: 'INVALID_TARGET_MEMBER',
                        message: 'targetYouthId must be a valid positive integer.'
                    });
                }
                targetYouthId = parsed;
            }

            const gallery = await buildEmberGalleryData(db, {
                viewerYouthId,
                targetYouthId,
                auth: req.auth
            });
            if (!gallery.ok) {
                return res.status(gallery.status || 403).json({
                    ok: false,
                    error: gallery.error,
                    code: gallery.error,
                    message: gallery.message
                });
            }

            const { status: _status, ...payload } = gallery;
            return res.status(200).json(payload);
        } catch (err) {
            console.error('[KOINONIA] GET /gallery failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Ember Gallery.' });
        }
    });

    app.put('/api/koinonia/gallery/frame', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to customize Wall of Faith frames.'
                });
            }

            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const eventId = parsePositiveInt(body.eventId !== undefined ? body.eventId : body.event_id);
            const photoUrl = typeof body.photoUrl === 'string'
                ? body.photoUrl
                : (typeof body.photo_url === 'string' ? body.photo_url : '');

            const result = await saveGalleryFrameSelection(db, youthId, {
                eventId,
                photoUrl,
                nowTs: getNowTs()
            });
            if (!result.ok) {
                return res.status(result.status || 400).json({
                    ok: false,
                    error: result.error,
                    code: result.error,
                    message: result.message
                });
            }

            return res.status(200).json({
                ok: true,
                frame: result.frame
            });
        } catch (err) {
            console.error('[KOINONIA] PUT /gallery/frame failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to save Wall of Faith frame photo.' });
        }
    });

    app.get('/api/koinonia/grace-report', requireAuth, requireKoinoniaBetaAccess, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to view the Welcome-Back Grace Report.'
                });
            }

            const memberRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const report = await buildGraceReportData(db, youthId, req.auth);
            return res.status(200).json(report);
        } catch (err) {
            console.error('[KOINONIA] GET /grace-report failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Welcome-Back Grace Report.' });
        }
    });

    app.post('/api/koinonia/grace-report/dismiss', requireAuth, requireKoinoniaBetaAccess, async (req, res) => {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to dismiss the Welcome-Back Grace Report.'
                });
            }

            const memberRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const result = await dismissGraceReport(db, youthId);
            return res.status(200).json(result);
        } catch (err) {
            console.error('[KOINONIA] POST /grace-report/dismiss failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to dismiss Welcome-Back Grace Report.' });
        }
    });

    // Backward-compatible /api/ember-haven/avatar aliases
    app.get('/api/ember-haven/avatar', requireAuth, handleGetAvatar);
    app.put('/api/ember-haven/avatar', requireAuth, idempotencyGuard, handlePutAvatar);

    // -----------------------------------------------------------------------
    // v174 — Koinonia Story Rescue Engine (Wave 1: 4 Playable Stories + 4 Wave 2 Previews)
    // Strictly server-authoritative stamps & rewards, ZERO free text, ZERO PII.
    // -----------------------------------------------------------------------
    function serializeStoryProgressRow(row) {
        if (!row) {
            return {
                completions: 0,
                bronzeUnlocked: false,
                silverUnlocked: false,
                goldUnlocked: false,
                bestSeconds: null,
                lastPlayedAt: null
            };
        }
        return {
            completions: Math.max(0, Number(row.completions) || 0),
            bronzeUnlocked: Number(row.bronze_unlocked) === 1,
            silverUnlocked: Number(row.silver_unlocked) === 1,
            goldUnlocked: Number(row.gold_unlocked) === 1,
            bestSeconds: row.best_seconds !== null && row.best_seconds !== undefined
                ? Math.max(0, Number(row.best_seconds) || 0)
                : null,
            lastPlayedAt: row.last_played_at ? String(row.last_played_at) : null
        };
    }

    async function awardStoryLifePointsAtomic(youthId, storySlug, amount, nowTs, tableSet) {
        const amt = Math.max(0, Math.floor(Number(amount) || 0));
        if (amt <= 0) return 0;
        if (!tableSet.has('point_transactions') || !tableSet.has('gamification_points')) {
            return amt;
        }
        await dbRun(
            db,
            `INSERT INTO point_transactions (youth_id, type, game_name, amount, created_at)
             VALUES (?, 'growth', ?, ?, ?)`,
            [youthId, `Koinonia Story: ${storySlug}`, amt, nowTs]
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

    function serializeStoryLevelProgressRow(row, levelNumFallback = 1) {
        if (!row) {
            return {
                levelNum: levelNumFallback,
                completed: false,
                bronzeUnlocked: false,
                silverUnlocked: false,
                goldUnlocked: false,
                bestScore: 0,
                bestSeconds: null,
                lastPlayedAt: null
            };
        }
        return {
            levelNum: Number(row.level_num) || levelNumFallback,
            completed: Number(row.completed) === 1,
            bronzeUnlocked: Number(row.bronze_unlocked) === 1,
            silverUnlocked: Number(row.silver_unlocked) === 1,
            goldUnlocked: Number(row.gold_unlocked) === 1,
            bestScore: Math.max(0, Number(row.best_score) || 0),
            bestSeconds: row.best_seconds !== null && row.best_seconds !== undefined
                ? Math.max(0, Number(row.best_seconds) || 0)
                : null,
            lastPlayedAt: row.last_played_at ? String(row.last_played_at) : null
        };
    }

    function serializeStoryCheckpointRow(row, levelsCleared = 0) {
        if (!row) {
            return {
                currentLevel: 1,
                highestUnlockedLevel: 1,
                campaignScore: 0,
                levelsCleared: Math.max(0, Number(levelsCleared) || 0),
                lastSavedSecondsLeft: null,
                lastSavedAt: null
            };
        }
        const highest = Math.max(1, Math.min(5, Number(row.highest_unlocked_level) || 1));
        const current = Math.max(1, Math.min(highest, Number(row.current_level) || 1));
        return {
            currentLevel: current,
            highestUnlockedLevel: highest,
            campaignScore: Math.max(0, Number(row.campaign_score) || 0),
            levelsCleared: Math.max(0, Number(levelsCleared) || 0),
            lastSavedSecondsLeft: row.last_saved_seconds_left !== null && row.last_saved_seconds_left !== undefined
                ? Math.max(0, Number(row.last_saved_seconds_left) || 0)
                : null,
            lastSavedAt: row.last_saved_at ? String(row.last_saved_at) : null
        };
    }

    async function loadStoryRanking(story, callerYouthId, tableSet) {
        const hasPrefs = tableSet.has('koinonia_preferences');
        const hasAvatars = tableSet.has('koinonia_avatars');
        const callerPref = hasPrefs
            ? await dbGet(db, `SELECT incognito_mode FROM koinonia_preferences WHERE youth_id = ?`, [callerYouthId]).catch(() => null)
            : null;
        const callerIncognito = Boolean(callerPref && Number(callerPref.incognito_mode) === 1);

        if (story.mode === 'five_level' && tableSet.has('koinonia_story_checkpoints') && tableSet.has('koinonia_story_level_progress')) {
            const prefJoin = hasPrefs ? `LEFT JOIN koinonia_preferences kp ON kp.youth_id = c.youth_id` : '';
            const prefFilter = hasPrefs ? `AND COALESCE(kp.incognito_mode, 0) = 0` : '';
            const avatarJoin = hasAvatars ? `LEFT JOIN koinonia_avatars ka ON ka.youth_id = c.youth_id` : '';
            const avatarSelect = hasAvatars ? `ka.robe_color AS robe_color` : `NULL AS robe_color`;

            const rankedRows = await dbAll(
                db,
                `SELECT c.youth_id,
                        y.name,
                        c.campaign_score,
                        ${avatarSelect},
                        COALESCE((
                            SELECT COUNT(*) FROM koinonia_story_level_progress lp
                            WHERE lp.youth_id = c.youth_id AND lp.story_slug = c.story_slug AND lp.completed = 1
                        ), 0) AS levels_cleared,
                        (
                            SELECT SUM(lp.best_seconds) FROM koinonia_story_level_progress lp
                            WHERE lp.youth_id = c.youth_id AND lp.story_slug = c.story_slug AND lp.completed = 1 AND lp.best_seconds IS NOT NULL
                        ) AS best_total_seconds
                 FROM koinonia_story_checkpoints c
                 JOIN youth y ON y.id = c.youth_id
                 ${prefJoin}
                 ${avatarJoin}
                 WHERE c.story_slug = ?
                   ${prefFilter}
                   AND (
                       c.campaign_score > 0
                       OR EXISTS (
                           SELECT 1 FROM koinonia_story_level_progress lp2
                           WHERE lp2.youth_id = c.youth_id AND lp2.story_slug = c.story_slug AND lp2.completed = 1
                       )
                   )
                 ORDER BY c.campaign_score DESC,
                          levels_cleared DESC,
                          CASE WHEN best_total_seconds IS NULL OR best_total_seconds <= 0 THEN 999999 ELSE best_total_seconds END ASC,
                          c.youth_id ASC`,
                [story.slug]
            );

            const totalPlayers = rankedRows.length;
            const topSlice5 = rankedRows.slice(0, 15);
            const storyAvatarMap5 = await batchHydrateLeaderboardAvatars(db, topSlice5.map((r) => r.youth_id)).catch(() => new Map());
            const topPlayers = topSlice5.map((row, idx) => ({
                rank: idx + 1,
                displayName: formatSafePresenceFirstName(row.name),
                levelsCleared: Math.max(0, Number(row.levels_cleared) || 0),
                campaignScore: Math.max(0, Number(row.campaign_score) || 0),
                bestSeconds: row.best_total_seconds !== null && row.best_total_seconds !== undefined && Number(row.best_total_seconds) > 0
                    ? Math.max(0, Number(row.best_total_seconds) || 0)
                    : null,
                robeColor: row.robe_color ? String(row.robe_color) : null,
                avatar: storyAvatarMap5.get(Number(row.youth_id)) || null,
                isSelf: Number(row.youth_id) === callerYouthId
            }));

            const callerRow = await dbGet(
                db,
                `SELECT c.campaign_score,
                        COALESCE((
                            SELECT COUNT(*) FROM koinonia_story_level_progress lp
                            WHERE lp.youth_id = ? AND lp.story_slug = ? AND lp.completed = 1
                        ), 0) AS levels_cleared,
                        (
                            SELECT SUM(lp.best_seconds) FROM koinonia_story_level_progress lp
                            WHERE lp.youth_id = ? AND lp.story_slug = ? AND lp.completed = 1 AND lp.best_seconds IS NOT NULL
                        ) AS best_total_seconds
                 FROM koinonia_story_checkpoints c
                 WHERE c.youth_id = ? AND c.story_slug = ?`,
                [callerYouthId, story.slug, callerYouthId, story.slug, callerYouthId, story.slug]
            );

            const callerScore = Math.max(0, Number(callerRow && callerRow.campaign_score) || 0);
            const callerLevelsCleared = Math.max(0, Number(callerRow && callerRow.levels_cleared) || 0);
            const callerBestSeconds = callerRow && callerRow.best_total_seconds !== null && callerRow.best_total_seconds !== undefined && Number(callerRow.best_total_seconds) > 0
                ? Math.max(0, Number(callerRow.best_total_seconds) || 0)
                : null;

            let callerStanding;
            if (callerIncognito) {
                callerStanding = {
                    score: callerScore,
                    levelsCleared: callerLevelsCleared,
                    bestSeconds: callerBestSeconds,
                    rank: null,
                    gapToNext: null,
                    isIncognito: true,
                    note: 'Hidden from public rankings (Incognito ON)'
                };
            } else {
                const selfIdx = rankedRows.findIndex((r) => Number(r.youth_id) === callerYouthId);
                if (selfIdx >= 0) {
                    const prevScore = selfIdx > 0 ? (Number(rankedRows[selfIdx - 1].campaign_score) || 0) : callerScore;
                    callerStanding = {
                        score: callerScore,
                        levelsCleared: callerLevelsCleared,
                        bestSeconds: callerBestSeconds,
                        rank: selfIdx + 1,
                        gapToNext: selfIdx > 0 ? Math.max(0, prevScore - callerScore) : 0,
                        isIncognito: false,
                        note: null
                    };
                } else {
                    const cutoffScore = rankedRows.length > 0 ? (Number(rankedRows[rankedRows.length - 1].campaign_score) || 0) : 0;
                    callerStanding = {
                        score: callerScore,
                        levelsCleared: callerLevelsCleared,
                        bestSeconds: callerBestSeconds,
                        rank: null,
                        gapToNext: rankedRows.length > 0 ? Math.max(1, cutoffScore - callerScore) : 0,
                        isIncognito: false,
                        note: null
                    };
                }
            }

            return {
                storySlug: story.slug,
                storyTitle: story.title,
                mode: story.mode,
                topPlayers,
                leaderboard: topPlayers,
                totalPlayers,
                callerStanding,
                disclaimer: STORY_LEADERBOARD_DISCLAIMER
            };
        }

        // Legacy single-stage stories fallback
        const parSec = Number(story.parSeconds) || 185;
        const computeSingleScore = (row) => {
            if (!row || Number(row.completions) <= 0) return 0;
            const best = row.best_seconds !== null && row.best_seconds !== undefined ? Number(row.best_seconds) : parSec;
            const base = 400;
            const silver = Number(row.silver_unlocked) === 1 ? 200 : 0;
            const gold = Number(row.gold_unlocked) === 1 ? 200 : 0;
            const timeBonus = Math.max(0, parSec - best) * 2;
            return base + silver + gold + timeBonus;
        };

        const prefJoin = hasPrefs ? `LEFT JOIN koinonia_preferences kp ON kp.youth_id = p.youth_id` : '';
        const prefFilter = hasPrefs ? `AND COALESCE(kp.incognito_mode, 0) = 0` : '';
        const avatarJoin = hasAvatars ? `LEFT JOIN koinonia_avatars ka ON ka.youth_id = p.youth_id` : '';
        const avatarSelect = hasAvatars ? `ka.robe_color AS robe_color` : `NULL AS robe_color`;

        const rawRows = tableSet.has('koinonia_story_progress')
            ? await dbAll(
                db,
                `SELECT p.youth_id, y.name, p.completions, p.bronze_unlocked, p.silver_unlocked, p.gold_unlocked, p.best_seconds,
                        ${avatarSelect}
                 FROM koinonia_story_progress p
                 JOIN youth y ON y.id = p.youth_id
                 ${prefJoin}
                 ${avatarJoin}
                 WHERE p.story_slug = ? AND p.completions > 0
                   ${prefFilter}`,
                [story.slug]
            )
            : [];

        const scored = rawRows.map((row) => ({
            ...row,
            derivedScore: computeSingleScore(row)
        })).sort((a, b) => {
            if (b.derivedScore !== a.derivedScore) return b.derivedScore - a.derivedScore;
            const aSec = a.best_seconds !== null && a.best_seconds !== undefined ? Number(a.best_seconds) : 999999;
            const bSec = b.best_seconds !== null && b.best_seconds !== undefined ? Number(b.best_seconds) : 999999;
            if (aSec !== bSec) return aSec - bSec;
            return Number(a.youth_id) - Number(b.youth_id);
        });

        const totalPlayers = scored.length;
        const topSliceSingle = scored.slice(0, 15);
        const storyAvatarMapSingle = await batchHydrateLeaderboardAvatars(db, topSliceSingle.map((r) => r.youth_id)).catch(() => new Map());
        const topPlayers = topSliceSingle.map((row, idx) => ({
            rank: idx + 1,
            displayName: formatSafePresenceFirstName(row.name),
            levelsCleared: Number(row.completions) > 0 ? 1 : 0,
            campaignScore: row.derivedScore,
            bestSeconds: row.best_seconds !== null && row.best_seconds !== undefined ? Math.max(0, Number(row.best_seconds) || 0) : null,
            robeColor: row.robe_color ? String(row.robe_color) : null,
            avatar: storyAvatarMapSingle.get(Number(row.youth_id)) || null,
            isSelf: Number(row.youth_id) === callerYouthId
        }));

        const callerProgRow = tableSet.has('koinonia_story_progress')
            ? await dbGet(
                db,
                `SELECT completions, bronze_unlocked, silver_unlocked, gold_unlocked, best_seconds
                 FROM koinonia_story_progress
                 WHERE youth_id = ? AND story_slug = ?`,
                [callerYouthId, story.slug]
            )
            : null;
        const callerScore = computeSingleScore(callerProgRow);
        const callerBestSeconds = callerProgRow && callerProgRow.best_seconds !== null && callerProgRow.best_seconds !== undefined
            ? Math.max(0, Number(callerProgRow.best_seconds) || 0)
            : null;

        let callerStanding;
        if (callerIncognito) {
            callerStanding = {
                score: callerScore,
                levelsCleared: callerProgRow && Number(callerProgRow.completions) > 0 ? 1 : 0,
                bestSeconds: callerBestSeconds,
                rank: null,
                gapToNext: null,
                isIncognito: true,
                note: 'Hidden from public rankings (Incognito ON)'
            };
        } else {
            const selfIdx = scored.findIndex((r) => Number(r.youth_id) === callerYouthId);
            callerStanding = {
                score: callerScore,
                levelsCleared: callerProgRow && Number(callerProgRow.completions) > 0 ? 1 : 0,
                bestSeconds: callerBestSeconds,
                rank: selfIdx >= 0 ? selfIdx + 1 : null,
                gapToNext: selfIdx > 0 ? Math.max(0, scored[selfIdx - 1].derivedScore - callerScore) : 0,
                isIncognito: false,
                note: null
            };
        }

        return {
            storySlug: story.slug,
            storyTitle: story.title,
            mode: story.mode || 'single',
            topPlayers,
            leaderboard: topPlayers,
            totalPlayers,
            callerStanding,
            disclaimer: STORY_LEADERBOARD_DISCLAIMER
        };
    }

    async function handleGetStories(req, res) {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to view Story Rescue.'
                });
            }

            const memberRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const tableSet = await getExistingTableSet(db);
            const todayKey = getManilaDateKey();
            const spotlightDateKey = typeof getManilaTime === 'function'
                ? String(getNowTs()).slice(0, 10)
                : todayKey;
            const featuredStorySlug = getFeaturedStorySlug(spotlightDateKey);
            const seasonalSpotlightSlug = getSeasonalSpotlightSlug(spotlightDateKey);

            const progressRows = tableSet.has('koinonia_story_progress')
                ? await dbAll(
                    db,
                    `SELECT story_slug, completions, bronze_unlocked, silver_unlocked, gold_unlocked, best_seconds, last_played_at
                     FROM koinonia_story_progress
                     WHERE youth_id = ?`,
                    [youthId]
                )
                : [];

            const levelProgressRows = tableSet.has('koinonia_story_level_progress')
                ? await dbAll(
                    db,
                    `SELECT story_slug, level_num, completed, bronze_unlocked, silver_unlocked, gold_unlocked, best_score, best_seconds, last_played_at
                     FROM koinonia_story_level_progress
                     WHERE youth_id = ?
                     ORDER BY story_slug ASC, level_num ASC`,
                    [youthId]
                )
                : [];

            const levelBestRows = tableSet.has('koinonia_story_level_progress')
                ? await dbAll(
                    db,
                    `SELECT lp.story_slug, lp.level_num, MIN(lp.best_seconds) AS leader_best_seconds
                     FROM koinonia_story_level_progress lp
                     ${tableSet.has('koinonia_preferences') ? 'LEFT JOIN koinonia_preferences kp ON kp.youth_id = lp.youth_id WHERE lp.completed = 1 AND lp.best_seconds IS NOT NULL AND lp.best_seconds > 0 AND COALESCE(kp.incognito_mode, 0) = 0' : 'WHERE lp.completed = 1 AND lp.best_seconds IS NOT NULL AND lp.best_seconds > 0'}
                     GROUP BY lp.story_slug, lp.level_num`
                )
                : [];

            const checkpointRows = tableSet.has('koinonia_story_checkpoints')
                ? await dbAll(
                    db,
                    `SELECT story_slug, current_level, highest_unlocked_level, campaign_score, last_saved_seconds_left, last_saved_at
                     FROM koinonia_story_checkpoints
                     WHERE youth_id = ?`,
                    [youthId]
                )
                : [];

            const topScoreRows = tableSet.has('koinonia_story_checkpoints')
                ? await dbAll(
                    db,
                    `SELECT c.story_slug, MAX(c.campaign_score) AS top_score
                     FROM koinonia_story_checkpoints c
                     ${tableSet.has('koinonia_preferences') ? 'LEFT JOIN koinonia_preferences kp ON kp.youth_id = c.youth_id WHERE COALESCE(kp.incognito_mode, 0) = 0' : ''}
                     GROUP BY c.story_slug`
                )
                : [];

            const rowBySlug = new Map(progressRows.map((r) => [String(r.story_slug), r]));
            const cpRowBySlug = new Map(checkpointRows.map((r) => [String(r.story_slug), r]));
            const topScoreBySlug = {};
            for (let i = 0; i < topScoreRows.length; i += 1) {
                topScoreBySlug[String(topScoreRows[i].story_slug)] = Math.max(0, Number(topScoreRows[i].top_score) || 0);
            }

            const leaderBestSecByKey = new Map();
            for (let i = 0; i < levelBestRows.length; i += 1) {
                const r = levelBestRows[i];
                leaderBestSecByKey.set(`${String(r.story_slug)}:${Number(r.level_num)}`, Math.max(0, Number(r.leader_best_seconds) || 0));
            }

            const levelRowsBySlug = new Map();
            for (let i = 0; i < levelProgressRows.length; i += 1) {
                const r = levelProgressRows[i];
                const sl = String(r.story_slug);
                if (!levelRowsBySlug.has(sl)) levelRowsBySlug.set(sl, new Map());
                levelRowsBySlug.get(sl).set(Number(r.level_num), r);
            }

            const progressBySlug = {};
            const levelProgressBySlug = {};
            const checkpointsBySlug = {};
            let unlockedBronzeCount = 0;
            let unlockedSilverCount = 0;
            let unlockedGoldCount = 0;

            const activeStories = STORY_CATALOG.filter((story) => !story.archived);
            const stories = activeStories.map((story) => {
                const prog = serializeStoryProgressRow(rowBySlug.get(story.slug) || null);
                progressBySlug[story.slug] = prog;
                if (prog.bronzeUnlocked) unlockedBronzeCount += 1;
                if (prog.silverUnlocked) unlockedSilverCount += 1;
                if (prog.goldUnlocked) unlockedGoldCount += 1;

                let checkpoint = null;
                let levelProgress = null;
                let enrichedLevels = story.levels || [];
                if (story.mode === 'five_level') {
                    const slugLvMap = levelRowsBySlug.get(story.slug) || new Map();
                    const levelsMap = {};
                    let clearedCount = 0;
                    for (let lv = 1; lv <= (story.levelCount || 5); lv += 1) {
                        const serializedLv = serializeStoryLevelProgressRow(slugLvMap.get(lv) || null, lv);
                        levelsMap[lv] = serializedLv;
                        if (serializedLv.completed) clearedCount += 1;
                    }
                    levelProgress = levelsMap;
                    levelProgressBySlug[story.slug] = levelsMap;
                    checkpoint = serializeStoryCheckpointRow(cpRowBySlug.get(story.slug) || null, clearedCount);
                    checkpointsBySlug[story.slug] = checkpoint;
                    enrichedLevels = (story.levels || []).map((lvObj) => {
                        const leaderBest = leaderBestSecByKey.get(`${story.slug}:${lvObj.levelNum}`);
                        return {
                            ...lvObj,
                            dioramaType: lvObj.dioramaType || null,
                            objectives: Array.isArray(lvObj.objectives) ? lvObj.objectives : [],
                            lanternCharges: Number(lvObj.lanternCharges) || 3,
                            storyScroll: lvObj.storyScroll || null,
                            clueStones: Array.isArray(lvObj.clueStones) ? lvObj.clueStones : [],
                            bestSeconds: leaderBest !== undefined ? leaderBest : null
                        };
                    });
                }

                return {
                    ...story,
                    levels: enrichedLevels,
                    mode: story.mode || 'single',
                    levelCount: story.levelCount || 1,
                    challengeTier: story.challengeTier || null,
                    lifelinesPerLevel: Number(story.lifelinesPerLevel) || 0,
                    isFeaturedSpotlight: story.slug === featuredStorySlug,
                    isSeasonalSpotlight: story.slug === seasonalSpotlightSlug,
                    progress: prog,
                    checkpoint,
                    levelProgress,
                    topScore: topScoreBySlug[story.slug] || 0
                };
            });

            let replaysUsedToday = 0;
            if (tableSet.has('koinonia_story_runs')) {
                const replayCountRow = await dbGet(
                    db,
                    `SELECT COUNT(*) AS cnt
                     FROM koinonia_story_runs
                     WHERE youth_id = ? AND run_date = ? AND is_first_completion = 0 AND reward_applied = 1`,
                    [youthId, todayKey]
                );
                replaysUsedToday = Math.max(0, Number(replayCountRow && replayCountRow.cnt) || 0);
            }
            const replaysRemaining = Math.max(0, STORY_DAILY_REPLAY_CAP - replaysUsedToday);

            return res.status(200).json({
                ok: true,
                stories,
                featuredStorySlug,
                seasonalSpotlightSlug,
                progressBySlug,
                levelProgressBySlug,
                checkpointsBySlug,
                topScoreBySlug,
                stampCounts: {
                    bronze: unlockedBronzeCount,
                    silver: unlockedSilverCount,
                    gold: unlockedGoldCount,
                    totalUnlocked: unlockedBronzeCount + unlockedSilverCount + unlockedGoldCount,
                    maxPlayableStamps: PLAYABLE_STORIES.length * 3
                },
                unlockedBronzeCount,
                unlockedSilverCount,
                unlockedGoldCount,
                dailyRewardedReplaysUsed: replaysUsedToday,
                dailyRewardedReplaysRemaining: replaysRemaining,
                dailyReplayCap: STORY_DAILY_REPLAY_CAP,
                disclaimer: STORY_PASTORAL_DISCLAIMER,
                pastoralDisclaimer: STORY_PASTORAL_DISCLAIMER,
                leaderboardDisclaimer: STORY_LEADERBOARD_DISCLAIMER
            });
        } catch (err) {
            console.error('[KOINONIA] GET /stories failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Story Rescue catalog.' });
        }
    }

    async function handleGetStoryLeaderboard(req, res) {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to view Story Rescue standings.'
                });
            }

            const memberRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const slug = String(req.params && req.params.slug ? req.params.slug : '').trim().toLowerCase();
            const story = getStoryBySlug(slug);
            if (!story) {
                return res.status(404).json({
                    ok: false,
                    error: 'STORY_NOT_FOUND',
                    message: 'Story adventure not found.'
                });
            }

            const tableSet = await getExistingTableSet(db);
            const ranking = await loadStoryRanking(story, youthId, tableSet);

            return res.status(200).json({
                ok: true,
                ...ranking,
                pastoralDisclaimer: STORY_LEADERBOARD_DISCLAIMER
            });
        } catch (err) {
            console.error('[KOINONIA] GET /stories/:slug/leaderboard failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Story Rescue standings.' });
        }
    }

    async function handlePostStorySaveCheckpoint(req, res) {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to save Story Rescue progress.'
                });
            }

            const memberRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const slug = String(req.params && req.params.slug ? req.params.slug : '').trim().toLowerCase();
            const story = getStoryBySlug(slug);
            if (!story) {
                return res.status(404).json({ ok: false, error: 'STORY_NOT_FOUND', message: 'Story adventure not found.' });
            }
            if (story.archived) {
                return res.status(403).json({ ok: false, error: 'STORY_ARCHIVED', message: 'This seasonal story has been archived. Enjoy our all-season Story Rescue adventures!' });
            }
            if (!story.playable) {
                return res.status(403).json({ ok: false, error: 'STORY_LOCKED_WAVE2', message: 'This story adventure is coming in Wave 2.' });
            }
            if (story.mode !== 'five_level') {
                return res.status(400).json({ ok: false, error: 'STORY_NOT_FIVE_LEVEL', message: 'Checkpoints are available for 5-level Story Rescue adventures.' });
            }

            const body = req.body;
            if (!body || typeof body !== 'object' || Array.isArray(body)) {
                return res.status(400).json({ ok: false, error: 'INVALID_STORY_PAYLOAD', message: 'Invalid checkpoint payload.' });
            }

            const bodyKeys = Object.keys(body);
            for (let i = 0; i < bodyKeys.length; i += 1) {
                const key = bodyKeys[i];
                if (!ALLOWED_STORY_CHECKPOINT_KEYS.has(key) || FORBIDDEN_FREE_TEXT_KEYS.has(key.toLowerCase())) {
                    return res.status(400).json({
                        ok: false,
                        error: 'INVALID_STORY_PAYLOAD',
                        field: key,
                        message: `Unexpected or disallowed field "${key}".`
                    });
                }
            }

            const rawLevel = Object.prototype.hasOwnProperty.call(body, 'currentLevel')
                ? body.currentLevel
                : body.current_level;
            const parsedLevel = rawLevel === undefined ? 1 : Number(rawLevel);
            if (!Number.isInteger(parsedLevel) || parsedLevel < 1 || parsedLevel > (story.levelCount || 5)) {
                return res.status(400).json({
                    ok: false,
                    error: 'INVALID_LEVEL_NUM',
                    message: 'currentLevel must be an integer between 1 and 5.'
                });
            }

            const hasSecLeft = Object.prototype.hasOwnProperty.call(body, 'secondsLeft')
                || Object.prototype.hasOwnProperty.call(body, 'seconds_left');
            const rawSecLeft = Object.prototype.hasOwnProperty.call(body, 'secondsLeft')
                ? body.secondsLeft
                : body.seconds_left;
            let secondsLeft = null;
            if (hasSecLeft && rawSecLeft !== null && rawSecLeft !== undefined) {
                if (typeof rawSecLeft !== 'number' || !Number.isFinite(rawSecLeft) || rawSecLeft < 0 || rawSecLeft > 1800) {
                    return res.status(400).json({
                        ok: false,
                        error: 'INVALID_STORY_PAYLOAD',
                        field: 'secondsLeft',
                        message: 'secondsLeft must be a non-negative number up to 1800.'
                    });
                }
                secondsLeft = Math.floor(rawSecLeft);
            }

            const nowTs = getNowTs();
            const tableSet = await getExistingTableSet(db);

            const checkpoint = await withImmediateTransaction(async () => {
                const existingCp = await dbGet(
                    db,
                    `SELECT current_level, highest_unlocked_level, campaign_score, last_saved_seconds_left, last_saved_at
                     FROM koinonia_story_checkpoints
                     WHERE youth_id = ? AND story_slug = ?`,
                    [youthId, story.slug]
                );
                const highestUnlocked = existingCp ? Math.max(1, Math.min(5, Number(existingCp.highest_unlocked_level) || 1)) : 1;
                const clampedLevel = Math.max(1, Math.min(highestUnlocked, parsedLevel));
                const campaignScore = existingCp ? Math.max(0, Number(existingCp.campaign_score) || 0) : 0;

                await dbRun(
                    db,
                    `INSERT INTO koinonia_story_checkpoints (
                        youth_id, story_slug, current_level, highest_unlocked_level, campaign_score, last_saved_seconds_left, last_saved_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(youth_id, story_slug) DO UPDATE SET
                        current_level = excluded.current_level,
                        last_saved_seconds_left = excluded.last_saved_seconds_left,
                        last_saved_at = excluded.last_saved_at`,
                    [youthId, story.slug, clampedLevel, highestUnlocked, campaignScore, secondsLeft, nowTs]
                );

                const clearedRow = await dbGet(
                    db,
                    `SELECT COUNT(*) AS cnt FROM koinonia_story_level_progress
                     WHERE youth_id = ? AND story_slug = ? AND completed = 1`,
                    [youthId, story.slug]
                );
                const savedRow = await dbGet(
                    db,
                    `SELECT current_level, highest_unlocked_level, campaign_score, last_saved_seconds_left, last_saved_at
                     FROM koinonia_story_checkpoints
                     WHERE youth_id = ? AND story_slug = ?`,
                    [youthId, story.slug]
                );
                return serializeStoryCheckpointRow(savedRow, Number(clearedRow && clearedRow.cnt) || 0);
            });

            const ranking = await loadStoryRanking(story, youthId, tableSet);

            return res.status(200).json({
                ok: true,
                storySlug: story.slug,
                checkpoint,
                ranking,
                disclaimer: STORY_LEADERBOARD_DISCLAIMER
            });
        } catch (err) {
            console.error('[KOINONIA] POST /stories/:slug/save-checkpoint failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to save Story Rescue checkpoint.' });
        }
    }

    async function handlePostStoryLevelComplete(req, res) {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to record Story Rescue level completion.'
                });
            }

            const memberRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const slug = String(req.params && req.params.slug ? req.params.slug : '').trim().toLowerCase();
            const story = getStoryBySlug(slug);
            if (!story) {
                return res.status(404).json({ ok: false, error: 'STORY_NOT_FOUND', message: 'Story adventure not found.' });
            }
            if (story.archived) {
                return res.status(403).json({ ok: false, error: 'STORY_ARCHIVED', message: 'This seasonal story has been archived. Enjoy our all-season Story Rescue adventures!' });
            }
            if (!story.playable) {
                return res.status(403).json({ ok: false, error: 'STORY_LOCKED_WAVE2', message: 'This story adventure is coming in Wave 2.' });
            }
            if (story.mode !== 'five_level') {
                return res.status(400).json({ ok: false, error: 'STORY_NOT_FIVE_LEVEL', message: 'This story uses single-stage completion.' });
            }

            const rawLevelParam = String(req.params && req.params.levelNum ? req.params.levelNum : '').trim();
            if (!/^[1-5]$/.test(rawLevelParam)) {
                return res.status(400).json({ ok: false, error: 'INVALID_LEVEL_NUM', message: 'levelNum must be an integer between 1 and 5.' });
            }
            const levelNum = Number(rawLevelParam);
            const level = getStoryLevel(story.slug, levelNum);
            if (!level) {
                return res.status(400).json({ ok: false, error: 'INVALID_LEVEL_NUM', message: 'Level not found.' });
            }

            const body = req.body;
            if (!body || typeof body !== 'object' || Array.isArray(body)) {
                return res.status(400).json({ ok: false, error: 'INVALID_STORY_PAYLOAD', message: 'Invalid level completion payload.' });
            }

            const bodyKeys = Object.keys(body);
            for (let i = 0; i < bodyKeys.length; i += 1) {
                const key = bodyKeys[i];
                if (!ALLOWED_STORY_LEVEL_COMPLETE_KEYS.has(key) || FORBIDDEN_FREE_TEXT_KEYS.has(key.toLowerCase())) {
                    return res.status(400).json({
                        ok: false,
                        error: 'INVALID_STORY_PAYLOAD',
                        field: key,
                        message: `Unexpected or disallowed field "${key}".`
                    });
                }
            }

            const rawDuration = Object.prototype.hasOwnProperty.call(body, 'durationSeconds')
                ? body.durationSeconds
                : body.duration_seconds;
            if (typeof rawDuration !== 'number' || !Number.isFinite(rawDuration)) {
                return res.status(400).json({
                    ok: false,
                    error: 'INVALID_RUN_DURATION',
                    message: `durationSeconds must be between ${STORY_LEVEL_MIN_DURATION_SECONDS} and ${STORY_LEVEL_MAX_DURATION_SECONDS} seconds.`
                });
            }
            const durationSeconds = Math.round(rawDuration);
            if (durationSeconds < STORY_LEVEL_MIN_DURATION_SECONDS || durationSeconds > STORY_LEVEL_MAX_DURATION_SECONDS) {
                return res.status(400).json({
                    ok: false,
                    error: 'INVALID_RUN_DURATION',
                    message: `durationSeconds must be between ${STORY_LEVEL_MIN_DURATION_SECONDS} and ${STORY_LEVEL_MAX_DURATION_SECONDS} seconds.`
                });
            }

            let spriteFound = false;
            if (Object.prototype.hasOwnProperty.call(body, 'spriteFound') || Object.prototype.hasOwnProperty.call(body, 'sprite_found')) {
                const rawSprite = Object.prototype.hasOwnProperty.call(body, 'spriteFound') ? body.spriteFound : body.sprite_found;
                if (typeof rawSprite !== 'boolean') {
                    return res.status(400).json({ ok: false, error: 'INVALID_STORY_PAYLOAD', field: 'spriteFound', message: 'spriteFound must be a boolean.' });
                }
                spriteFound = rawSprite;
            }

            const gateCount = Array.isArray(level.echoGates) ? level.echoGates.length : 0;
            let echoFirstTryCount = 0;
            if (Object.prototype.hasOwnProperty.call(body, 'echoFirstTryCount') || Object.prototype.hasOwnProperty.call(body, 'echo_first_try_count')) {
                const rawEcho = Object.prototype.hasOwnProperty.call(body, 'echoFirstTryCount') ? body.echoFirstTryCount : body.echo_first_try_count;
                if (typeof rawEcho !== 'number' || !Number.isFinite(rawEcho) || rawEcho < 0) {
                    return res.status(400).json({ ok: false, error: 'INVALID_STORY_PAYLOAD', field: 'echoFirstTryCount', message: 'echoFirstTryCount must be a non-negative number.' });
                }
                echoFirstTryCount = Math.max(0, Math.min(gateCount, Math.floor(rawEcho)));
            }

            let maxStreak = 0;
            if (Object.prototype.hasOwnProperty.call(body, 'maxStreak') || Object.prototype.hasOwnProperty.call(body, 'max_streak')) {
                const rawStreak = Object.prototype.hasOwnProperty.call(body, 'maxStreak') ? body.maxStreak : body.max_streak;
                if (typeof rawStreak !== 'number' || !Number.isFinite(rawStreak) || rawStreak < 0) {
                    return res.status(400).json({ ok: false, error: 'INVALID_STORY_PAYLOAD', field: 'maxStreak', message: 'maxStreak must be a non-negative number.' });
                }
                maxStreak = Math.max(0, Math.min(20, Math.floor(rawStreak)));
            }

            let maxCombo = 1;
            if (Object.prototype.hasOwnProperty.call(body, 'maxCombo') || Object.prototype.hasOwnProperty.call(body, 'max_combo')) {
                const rawCombo = Object.prototype.hasOwnProperty.call(body, 'maxCombo') ? body.maxCombo : body.max_combo;
                if (typeof rawCombo !== 'number' || !Number.isFinite(rawCombo) || rawCombo < 1) {
                    return res.status(400).json({ ok: false, error: 'INVALID_STORY_PAYLOAD', field: 'maxCombo', message: 'maxCombo must be a number >= 1.' });
                }
                maxCombo = Math.max(1, Math.min(4, Math.floor(rawCombo)));
            }

            const maxBonusRelics = Array.isArray(level.bonusRelics) ? level.bonusRelics.length : 0;
            let bonusRelicsFound = 0;
            if (Object.prototype.hasOwnProperty.call(body, 'bonusRelicsFound') || Object.prototype.hasOwnProperty.call(body, 'bonus_relics_found')) {
                const rawRelics = Object.prototype.hasOwnProperty.call(body, 'bonusRelicsFound') ? body.bonusRelicsFound : body.bonus_relics_found;
                if (typeof rawRelics !== 'number' || !Number.isFinite(rawRelics) || rawRelics < 0) {
                    return res.status(400).json({ ok: false, error: 'INVALID_STORY_PAYLOAD', field: 'bonusRelicsFound', message: 'bonusRelicsFound must be a non-negative number.' });
                }
                bonusRelicsFound = Math.max(0, Math.min(maxBonusRelics, Math.floor(rawRelics)));
            }

            let hitsTaken = null;
            if (Object.prototype.hasOwnProperty.call(body, 'hitsTaken') || Object.prototype.hasOwnProperty.call(body, 'hits_taken')) {
                const rawHits = Object.prototype.hasOwnProperty.call(body, 'hitsTaken') ? body.hitsTaken : body.hits_taken;
                if (typeof rawHits !== 'number' || !Number.isFinite(rawHits) || rawHits < 0) {
                    return res.status(400).json({ ok: false, error: 'INVALID_STORY_PAYLOAD', field: 'hitsTaken', message: 'hitsTaken must be a non-negative number.' });
                }
                hitsTaken = Math.max(0, Math.floor(rawHits));
            }

            let explicitZeroHit = false;
            if (Object.prototype.hasOwnProperty.call(body, 'zeroHitClear') || Object.prototype.hasOwnProperty.call(body, 'zero_hit_clear')) {
                const rawZero = Object.prototype.hasOwnProperty.call(body, 'zeroHitClear') ? body.zeroHitClear : body.zero_hit_clear;
                if (typeof rawZero !== 'boolean') {
                    return res.status(400).json({ ok: false, error: 'INVALID_STORY_PAYLOAD', field: 'zeroHitClear', message: 'zeroHitClear must be a boolean.' });
                }
                explicitZeroHit = rawZero;
            }
            const zeroHitClear = hitsTaken !== null ? hitsTaken === 0 : explicitZeroHit;

            let lifelinesUsed = 0;
            if (Object.prototype.hasOwnProperty.call(body, 'lifelinesUsed') || Object.prototype.hasOwnProperty.call(body, 'lifelines_used')) {
                const rawLife = Object.prototype.hasOwnProperty.call(body, 'lifelinesUsed') ? body.lifelinesUsed : body.lifelines_used;
                if (typeof rawLife !== 'number' || !Number.isFinite(rawLife) || rawLife < 0) {
                    return res.status(400).json({ ok: false, error: 'INVALID_STORY_PAYLOAD', field: 'lifelinesUsed', message: 'lifelinesUsed must be a non-negative number.' });
                }
                lifelinesUsed = Math.max(0, Math.min(2, Math.floor(rawLife)));
            }

            let scrollPeeks = 0;
            if (Object.prototype.hasOwnProperty.call(body, 'scrollPeeks') || Object.prototype.hasOwnProperty.call(body, 'scroll_peeks')) {
                const rawPeeks = Object.prototype.hasOwnProperty.call(body, 'scrollPeeks') ? body.scrollPeeks : body.scroll_peeks;
                if (typeof rawPeeks !== 'number' || !Number.isFinite(rawPeeks) || rawPeeks < 0) {
                    return res.status(400).json({ ok: false, error: 'INVALID_STORY_PAYLOAD', field: 'scrollPeeks', message: 'scrollPeeks must be a non-negative number.' });
                }
                scrollPeeks = Math.max(0, Math.min(20, Math.floor(rawPeeks)));
            }

            const maxClueStones = (story.challengeTier === 'hard_pilot' && Array.isArray(level.clueStones))
                ? Math.min(2, level.clueStones.length)
                : 0;
            let clueStonesFound = 0;
            if (Object.prototype.hasOwnProperty.call(body, 'clueStonesFound') || Object.prototype.hasOwnProperty.call(body, 'clue_stones_found')) {
                const rawClues = Object.prototype.hasOwnProperty.call(body, 'clueStonesFound') ? body.clueStonesFound : body.clue_stones_found;
                if (typeof rawClues !== 'number' || !Number.isFinite(rawClues) || rawClues < 0) {
                    return res.status(400).json({ ok: false, error: 'INVALID_STORY_PAYLOAD', field: 'clueStonesFound', message: 'clueStonesFound must be a non-negative number.' });
                }
                clueStonesFound = Math.max(0, Math.min(maxClueStones, Math.floor(rawClues)));
            }

            const nowTs = getNowTs();
            const todayKey = getManilaDateKey();
            const tableSet = await getExistingTableSet(db);

            const scoreBreakdown = computeLevelScore({
                levelNum,
                timeLimitSeconds: level.timeLimitSeconds,
                durationSeconds,
                echoFirstTryCount,
                maxStreak,
                spriteFound,
                echoGateCount: gateCount,
                maxCombo,
                bonusRelicsFound,
                maxBonusRelics,
                zeroHitClear,
                challengeTier: story.challengeTier || null,
                lifelinesUsed,
                scrollPeeks,
                clueStonesFound
            });

            const txResult = await withImmediateTransaction(async () => {
                const existingCp = await dbGet(
                    db,
                    `SELECT current_level, highest_unlocked_level, campaign_score
                     FROM koinonia_story_checkpoints
                     WHERE youth_id = ? AND story_slug = ?`,
                    [youthId, story.slug]
                );
                const highestUnlockedBefore = existingCp
                    ? Math.max(1, Math.min(5, Number(existingCp.highest_unlocked_level) || 1))
                    : 1;

                if (levelNum > highestUnlockedBefore) {
                    return { locked: true, highestUnlockedBefore };
                }

                const existingLv = await dbGet(
                    db,
                    `SELECT completed, bronze_unlocked, silver_unlocked, gold_unlocked, best_score, best_seconds
                     FROM koinonia_story_level_progress
                     WHERE youth_id = ? AND story_slug = ? AND level_num = ?`,
                    [youthId, story.slug, levelNum]
                );

                const isFirstLevelClear = !existingLv || Number(existingLv.completed) === 0;
                const prevBestScore = existingLv ? Math.max(0, Number(existingLv.best_score) || 0) : 0;
                const isNewPersonalBest = scoreBreakdown.totalScore > prevBestScore;

                const bronze = true;
                const silver = spriteFound === true;
                const gold = (durationSeconds <= level.parSeconds) || (scoreBreakdown.totalScore >= level.goldTargetScore);

                const newlyUnlockedBronze = !existingLv || Number(existingLv.bronze_unlocked) !== 1;
                const newlyUnlockedSilver = silver && (!existingLv || Number(existingLv.silver_unlocked) !== 1);
                const newlyUnlockedGold = gold && (!existingLv || Number(existingLv.gold_unlocked) !== 1);

                const nextSilverFlag = ((existingLv && Number(existingLv.silver_unlocked) === 1) || silver) ? 1 : 0;
                const nextGoldFlag = ((existingLv && Number(existingLv.gold_unlocked) === 1) || gold) ? 1 : 0;

                await dbRun(
                    db,
                    `INSERT INTO koinonia_story_level_progress (
                        youth_id, story_slug, level_num, completed, bronze_unlocked, silver_unlocked, gold_unlocked, best_score, best_seconds, last_played_at
                    ) VALUES (?, ?, ?, 1, 1, ?, ?, ?, ?, ?)
                    ON CONFLICT(youth_id, story_slug, level_num) DO UPDATE SET
                        completed = 1,
                        bronze_unlocked = 1,
                        silver_unlocked = CASE WHEN excluded.silver_unlocked = 1 THEN 1 ELSE koinonia_story_level_progress.silver_unlocked END,
                        gold_unlocked = CASE WHEN excluded.gold_unlocked = 1 THEN 1 ELSE koinonia_story_level_progress.gold_unlocked END,
                        best_score = CASE WHEN excluded.best_score > koinonia_story_level_progress.best_score THEN excluded.best_score ELSE koinonia_story_level_progress.best_score END,
                        best_seconds = CASE
                            WHEN koinonia_story_level_progress.best_seconds IS NULL OR excluded.best_seconds < koinonia_story_level_progress.best_seconds
                            THEN excluded.best_seconds
                            ELSE koinonia_story_level_progress.best_seconds
                        END,
                        last_played_at = excluded.last_played_at`,
                    [youthId, story.slug, levelNum, nextSilverFlag, nextGoldFlag, scoreBreakdown.totalScore, durationSeconds, nowTs]
                );

                const aggRow = await dbGet(
                    db,
                    `SELECT COALESCE(SUM(best_score), 0) AS total_score,
                            COALESCE(SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END), 0) AS levels_cleared,
                            COALESCE(MAX(silver_unlocked), 0) AS any_silver,
                            COALESCE(MAX(gold_unlocked), 0) AS any_gold,
                            SUM(CASE WHEN best_seconds IS NOT NULL THEN best_seconds ELSE 0 END) AS total_best_seconds
                     FROM koinonia_story_level_progress
                     WHERE youth_id = ? AND story_slug = ?`,
                    [youthId, story.slug]
                );

                const campaignScore = Math.max(0, Number(aggRow && aggRow.total_score) || 0);
                const levelsCleared = Math.max(0, Number(aggRow && aggRow.levels_cleared) || 0);
                const nextHighestUnlocked = Math.min(5, Math.max(highestUnlockedBefore, levelNum + 1));
                const nextCurrentLevel = Math.min(5, levelNum + 1);
                const nextLevelUnlocked = nextHighestUnlocked > highestUnlockedBefore ? nextHighestUnlocked : null;

                await dbRun(
                    db,
                    `INSERT INTO koinonia_story_checkpoints (
                        youth_id, story_slug, current_level, highest_unlocked_level, campaign_score, last_saved_seconds_left, last_saved_at
                    ) VALUES (?, ?, ?, ?, ?, NULL, ?)
                    ON CONFLICT(youth_id, story_slug) DO UPDATE SET
                        current_level = excluded.current_level,
                        highest_unlocked_level = CASE
                            WHEN excluded.highest_unlocked_level > koinonia_story_checkpoints.highest_unlocked_level
                            THEN excluded.highest_unlocked_level
                            ELSE koinonia_story_checkpoints.highest_unlocked_level
                        END,
                        campaign_score = excluded.campaign_score,
                        last_saved_seconds_left = NULL,
                        last_saved_at = excluded.last_saved_at`,
                    [youthId, story.slug, nextCurrentLevel, nextHighestUnlocked, campaignScore, nowTs]
                );

                // Daily replay cap & strictly once-per-story +15 LP on Level 5 finale
                const replayCountRow = await dbGet(
                    db,
                    `SELECT COUNT(*) AS cnt
                     FROM koinonia_story_runs
                     WHERE youth_id = ? AND run_date = ? AND is_first_completion = 0 AND reward_applied = 1`,
                    [youthId, todayKey]
                );
                const replaysUsedBefore = Math.max(0, Number(replayCountRow && replayCountRow.cnt) || 0);

                let livingWater = 0;
                let emberSparks = 0;
                let lifePointsTarget = 0;
                let rewardApplied = 0;
                let dailyReplayCapReached = false;

                if (isFirstLevelClear) {
                    livingWater = FIVE_LEVEL_REWARDS.firstLevelClear.livingWater;
                    emberSparks = FIVE_LEVEL_REWARDS.firstLevelClear.emberSparks;
                    rewardApplied = 1;
                } else if (replaysUsedBefore < STORY_DAILY_REPLAY_CAP) {
                    livingWater = FIVE_LEVEL_REWARDS.replay.livingWater;
                    emberSparks = FIVE_LEVEL_REWARDS.replay.emberSparks;
                    rewardApplied = 1;
                } else {
                    dailyReplayCapReached = true;
                }

                if (levelNum === 5) {
                    const prevLpRow = await dbGet(
                        db,
                        `SELECT COUNT(*) AS cnt
                         FROM koinonia_story_runs
                         WHERE youth_id = ? AND story_slug = ? AND life_points_awarded > 0`,
                        [youthId, story.slug]
                    );
                    const alreadyAwardedStoryLp = Number(prevLpRow && prevLpRow.cnt) > 0;
                    if (!alreadyAwardedStoryLp) {
                        lifePointsTarget = FIVE_LEVEL_REWARDS.finaleFirstLifePoints;
                    }

                    // Keep legacy koinonia_story_progress synced when finishing Level 5 finale
                    const anySilver = Number(aggRow && aggRow.any_silver) === 1 ? 1 : 0;
                    const anyGold = Number(aggRow && aggRow.any_gold) === 1 ? 1 : 0;
                    await dbRun(
                        db,
                        `INSERT INTO koinonia_story_progress (
                            youth_id, story_slug, completions, bronze_unlocked, silver_unlocked, gold_unlocked, best_seconds, last_played_at
                        ) VALUES (?, ?, 1, 1, ?, ?, ?, ?)
                        ON CONFLICT(youth_id, story_slug) DO UPDATE SET
                            completions = koinonia_story_progress.completions + 1,
                            bronze_unlocked = 1,
                            silver_unlocked = CASE WHEN excluded.silver_unlocked = 1 THEN 1 ELSE koinonia_story_progress.silver_unlocked END,
                            gold_unlocked = CASE WHEN excluded.gold_unlocked = 1 THEN 1 ELSE koinonia_story_progress.gold_unlocked END,
                            best_seconds = CASE
                                WHEN koinonia_story_progress.best_seconds IS NULL OR excluded.best_seconds < koinonia_story_progress.best_seconds
                                THEN excluded.best_seconds
                                ELSE koinonia_story_progress.best_seconds
                            END,
                            last_played_at = excluded.last_played_at`,
                        [youthId, story.slug, anySilver, anyGold, durationSeconds, nowTs]
                    );
                }

                const lifePointsAwarded = lifePointsTarget > 0
                    ? await awardStoryLifePointsAtomic(youthId, story.slug, lifePointsTarget, nowTs, tableSet)
                    : 0;

                await dbRun(
                    db,
                    `INSERT INTO koinonia_story_runs (
                        youth_id, story_slug, run_date, duration_seconds, sprite_found,
                        completed_beat_count, is_first_completion, reward_applied,
                        living_water_awarded, ember_sparks_awarded, life_points_awarded, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        youthId,
                        story.slug,
                        todayKey,
                        durationSeconds,
                        spriteFound ? 1 : 0,
                        3,
                        isFirstLevelClear ? 1 : 0,
                        rewardApplied,
                        livingWater,
                        emberSparks,
                        lifePointsAwarded,
                        nowTs
                    ]
                );

                let profileSummary = null;
                if (tableSet.has('ember_haven_profiles')) {
                    const prof = await ensureEmberHavenProfileRow(db, youthId, nowTs);
                    const prevWater = Math.max(0, Number(prof && prof.living_water) || 0);
                    const prevSparks = Math.max(0, Number(prof && prof.ember_sparks) || 0);
                    const prevLevel = Math.max(1, Number(prof && prof.lantern_level) || 1);
                    const newWater = prevWater + livingWater;
                    const newSparks = prevSparks + emberSparks;
                    const newLevel = computeLanternLevel(newSparks);
                    if (livingWater > 0 || emberSparks > 0) {
                        await dbRun(
                            db,
                            `UPDATE ember_haven_profiles
                             SET living_water = ?, ember_sparks = ?, lantern_level = ?, updated_at = ?
                             WHERE youth_id = ?`,
                            [newWater, newSparks, newLevel, nowTs, youthId]
                        );
                    }
                    profileSummary = {
                        living_water: newWater,
                        ember_sparks: newSparks,
                        lantern_level: newLevel,
                        lanternUpgraded: newLevel > prevLevel
                    };
                }

                const updatedLvRow = await dbGet(
                    db,
                    `SELECT level_num, completed, bronze_unlocked, silver_unlocked, gold_unlocked, best_score, best_seconds, last_played_at
                     FROM koinonia_story_level_progress
                     WHERE youth_id = ? AND story_slug = ? AND level_num = ?`,
                    [youthId, story.slug, levelNum]
                );
                const updatedCpRow = await dbGet(
                    db,
                    `SELECT current_level, highest_unlocked_level, campaign_score, last_saved_seconds_left, last_saved_at
                     FROM koinonia_story_checkpoints
                     WHERE youth_id = ? AND story_slug = ?`,
                    [youthId, story.slug]
                );

                const replaysUsedAfter = (!isFirstLevelClear && rewardApplied === 1)
                    ? replaysUsedBefore + 1
                    : replaysUsedBefore;

                return {
                    locked: false,
                    isFirstLevelClear,
                    isNewPersonalBest,
                    bronze,
                    silver,
                    gold,
                    newlyUnlockedBronze,
                    newlyUnlockedSilver,
                    newlyUnlockedGold,
                    livingWater,
                    emberSparks,
                    lifePointsAwarded,
                    dailyReplayCapReached,
                    replaysUsedAfter,
                    nextLevelUnlocked,
                    profileSummary,
                    levelProgress: serializeStoryLevelProgressRow(updatedLvRow, levelNum),
                    checkpoint: serializeStoryCheckpointRow(updatedCpRow, levelsCleared)
                };
            });

            if (txResult && txResult.locked) {
                return res.status(403).json({
                    ok: false,
                    error: 'LEVEL_LOCKED',
                    highestUnlockedLevel: txResult.highestUnlockedBefore,
                    message: `Complete Level ${txResult.highestUnlockedBefore} first to unlock Level ${levelNum}.`
                });
            }

            if (typeof logActivity === 'function') {
                try {
                    logActivity(
                        youthId,
                        'KOINONIA_STORY_LEVEL_COMPLETE',
                        `Completed "${story.title}" Lv ${levelNum}/5 (${durationSeconds}s, score ${scoreBreakdown.totalScore})`
                    );
                } catch (_logErr) {}
            }

            const ranking = await loadStoryRanking(story, youthId, tableSet);

            return res.status(200).json({
                ok: true,
                storySlug: story.slug,
                levelNum,
                levelTitle: level.title,
                scriptureRef: level.scriptureRef,
                levelResult: {
                    levelNum,
                    title: level.title,
                    scriptureRef: level.scriptureRef,
                    durationSeconds,
                    parSeconds: level.parSeconds,
                    timeLimitSeconds: level.timeLimitSeconds,
                    goldTargetScore: level.goldTargetScore,
                    spriteFound,
                    echoFirstTryCount,
                    echoGateCount: gateCount,
                    maxStreak,
                    maxCombo,
                    bonusRelicsFound,
                    zeroHitClear,
                    dioramaType: level.dioramaType || null,
                    isFirstLevelClear: txResult.isFirstLevelClear,
                    isNewPersonalBest: txResult.isNewPersonalBest,
                    bestScore: txResult.levelProgress.bestScore,
                    bestSeconds: txResult.levelProgress.bestSeconds,
                    stamps: {
                        bronze: txResult.bronze,
                        silver: txResult.silver,
                        gold: txResult.gold,
                        levelBestBronze: txResult.levelProgress.bronzeUnlocked,
                        levelBestSilver: txResult.levelProgress.silverUnlocked,
                        levelBestGold: txResult.levelProgress.goldUnlocked,
                        newlyUnlocked: {
                            bronze: txResult.newlyUnlockedBronze,
                            silver: txResult.newlyUnlockedSilver,
                            gold: txResult.newlyUnlockedGold
                        }
                    }
                },
                scoreBreakdown,
                rewards: {
                    livingWater: txResult.livingWater,
                    emberSparks: txResult.emberSparks,
                    lifePoints: txResult.lifePointsAwarded,
                    dailyReplayCapReached: txResult.dailyReplayCapReached
                },
                dailyRewardedReplaysUsed: txResult.replaysUsedAfter,
                dailyRewardedReplaysRemaining: Math.max(0, STORY_DAILY_REPLAY_CAP - txResult.replaysUsedAfter),
                dailyReplayCap: STORY_DAILY_REPLAY_CAP,
                checkpoint: txResult.checkpoint,
                nextLevelUnlocked: txResult.nextLevelUnlocked,
                ranking,
                profile: txResult.profileSummary,
                storyCard: {
                    slug: story.slug,
                    icon: story.icon,
                    title: story.title,
                    subtitle: story.subtitle,
                    scriptureRef: story.scriptureRef,
                    storyCardEcho: story.storyCardEcho,
                    catechismEcho: story.catechismEcho,
                    fullStorySummary: story.fullStorySummary
                },
                disclaimer: STORY_PASTORAL_DISCLAIMER,
                leaderboardDisclaimer: STORY_LEADERBOARD_DISCLAIMER
            });
        } catch (err) {
            console.error('[KOINONIA] POST /stories/:slug/levels/:levelNum/complete failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to record Story Rescue level completion.' });
        }
    }

    async function handlePostStoryComplete(req, res) {
        setPrivateNoStoreHeaders(res);
        try {
            const youthId = resolveAuthenticatedYouthId(req);
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to record Story Rescue progress.'
                });
            }

            const memberRow = await dbGet(db, `SELECT id FROM youth WHERE id = ?`, [youthId]);
            if (!memberRow) {
                return res.status(404).json({ ok: false, error: 'Member profile not found.' });
            }

            const slug = String(req.params && req.params.slug ? req.params.slug : '').trim().toLowerCase();
            const story = getStoryBySlug(slug);
            if (!story) {
                return res.status(404).json({
                    ok: false,
                    error: 'STORY_NOT_FOUND',
                    message: 'Story adventure not found.'
                });
            }
            if (story.archived) {
                return res.status(403).json({
                    ok: false,
                    error: 'STORY_ARCHIVED',
                    message: 'This seasonal story has been archived. Enjoy our all-season Story Rescue adventures!'
                });
            }
            if (!story.playable) {
                return res.status(403).json({
                    ok: false,
                    error: 'STORY_LOCKED_WAVE2',
                    message: 'This story adventure is coming in Wave 2.'
                });
            }

            const body = req.body;
            if (!body || typeof body !== 'object' || Array.isArray(body)) {
                return res.status(400).json({
                    ok: false,
                    error: 'INVALID_STORY_PAYLOAD',
                    message: 'Invalid Story Rescue completion payload.'
                });
            }

            // Strictly reject unexpected keys or free-text fields (zero free-text youth safety contract)
            const bodyKeys = Object.keys(body);
            for (let i = 0; i < bodyKeys.length; i += 1) {
                const key = bodyKeys[i];
                const lower = key.toLowerCase();
                if (!ALLOWED_STORY_COMPLETE_KEYS.has(key) || FORBIDDEN_FREE_TEXT_KEYS.has(lower)) {
                    return res.status(400).json({
                        ok: false,
                        error: 'INVALID_STORY_PAYLOAD',
                        field: key,
                        message: `Unexpected or disallowed field "${key}".`
                    });
                }
            }

            const hasCamelDur = Object.prototype.hasOwnProperty.call(body, 'durationSeconds');
            const hasSnakeDur = Object.prototype.hasOwnProperty.call(body, 'duration_seconds');
            if (hasCamelDur && hasSnakeDur && Number(body.durationSeconds) !== Number(body.duration_seconds)) {
                return res.status(400).json({
                    ok: false,
                    error: 'INVALID_RUN_DURATION',
                    message: 'Conflicting duration values supplied.'
                });
            }
            const rawDuration = hasCamelDur ? body.durationSeconds : body.duration_seconds;
            if (typeof rawDuration !== 'number' || !Number.isFinite(rawDuration)) {
                return res.status(400).json({
                    ok: false,
                    error: 'INVALID_RUN_DURATION',
                    message: `Duration must be a number between ${STORY_MIN_DURATION_SECONDS} and ${STORY_MAX_DURATION_SECONDS} seconds.`
                });
            }
            const durationSeconds = Math.round(rawDuration);
            if (durationSeconds < STORY_MIN_DURATION_SECONDS || durationSeconds > STORY_MAX_DURATION_SECONDS) {
                return res.status(400).json({
                    ok: false,
                    error: 'INVALID_RUN_DURATION',
                    message: `Duration must be between ${STORY_MIN_DURATION_SECONDS} and ${STORY_MAX_DURATION_SECONDS} seconds.`
                });
            }

            const hasCamelSprite = Object.prototype.hasOwnProperty.call(body, 'spriteFound');
            const hasSnakeSprite = Object.prototype.hasOwnProperty.call(body, 'sprite_found');
            let spriteFound = false;
            if (hasCamelSprite || hasSnakeSprite) {
                const rawSprite = hasCamelSprite ? body.spriteFound : body.sprite_found;
                if (typeof rawSprite !== 'boolean') {
                    return res.status(400).json({
                        ok: false,
                        error: 'INVALID_STORY_PAYLOAD',
                        field: 'spriteFound',
                        message: 'spriteFound must be a boolean.'
                    });
                }
                spriteFound = rawSprite;
            }

            const hasCamelBeat = Object.prototype.hasOwnProperty.call(body, 'completedBeatCount');
            const hasSnakeBeat = Object.prototype.hasOwnProperty.call(body, 'completed_beat_count');
            const rawBeats = hasCamelBeat ? body.completedBeatCount : body.completed_beat_count;
            if (typeof rawBeats !== 'number' || !Number.isFinite(rawBeats) || !Number.isInteger(rawBeats)) {
                return res.status(400).json({
                    ok: false,
                    error: 'INCOMPLETE_STORY_BEATS',
                    message: `completedBeatCount must be an integer >= ${story.requiredBeats}.`
                });
            }
            if (rawBeats < story.requiredBeats || rawBeats > 20) {
                return res.status(400).json({
                    ok: false,
                    error: 'INCOMPLETE_STORY_BEATS',
                    message: `At least ${story.requiredBeats} story checkpoints are required to complete this story.`
                });
            }

            const nowTs = getNowTs();
            const todayKey = getManilaDateKey();
            const tableSet = await getExistingTableSet(db);

            const result = await withImmediateTransaction(async () => {
                const existing = await dbGet(
                    db,
                    `SELECT completions, bronze_unlocked, silver_unlocked, gold_unlocked, best_seconds, last_played_at
                     FROM koinonia_story_progress
                     WHERE youth_id = ? AND story_slug = ?`,
                    [youthId, story.slug]
                );

                const isFirstCompletion = !existing || Number(existing.completions) === 0;
                const metParTime = durationSeconds <= story.parSeconds;

                const newlyUnlockedBronze = !existing || Number(existing.bronze_unlocked) !== 1;
                const newlyUnlockedSilver = spriteFound && (!existing || Number(existing.silver_unlocked) !== 1);
                const newlyUnlockedGold = metParTime && (!existing || Number(existing.gold_unlocked) !== 1);

                const replayCountRow = await dbGet(
                    db,
                    `SELECT COUNT(*) AS cnt
                     FROM koinonia_story_runs
                     WHERE youth_id = ? AND run_date = ? AND is_first_completion = 0 AND reward_applied = 1`,
                    [youthId, todayKey]
                );
                const replaysUsedBefore = Math.max(0, Number(replayCountRow && replayCountRow.cnt) || 0);

                let baseWater = 0;
                let baseSparks = 0;
                let lifePointsTarget = 0;
                let rewardApplied = 0;
                let dailyReplayCapReached = false;

                if (isFirstCompletion) {
                    baseWater = story.rewards.firstCompletion.livingWater;
                    baseSparks = story.rewards.firstCompletion.emberSparks;
                    lifePointsTarget = story.rewards.firstCompletion.lifePoints;
                    rewardApplied = 1;
                } else if (replaysUsedBefore < STORY_DAILY_REPLAY_CAP) {
                    baseWater = story.rewards.replay.livingWater;
                    baseSparks = story.rewards.replay.emberSparks;
                    lifePointsTarget = 0;
                    rewardApplied = 1;
                } else {
                    dailyReplayCapReached = true;
                }

                const silverBonusSparks = newlyUnlockedSilver ? story.rewards.silverBonusSparks : 0;
                const goldBonusSparks = newlyUnlockedGold ? story.rewards.goldBonusSparks : 0;
                const totalLivingWater = baseWater;
                const totalEmberSparks = baseSparks + silverBonusSparks + goldBonusSparks;

                const lifePointsAwarded = lifePointsTarget > 0
                    ? await awardStoryLifePointsAtomic(youthId, story.slug, lifePointsTarget, nowTs, tableSet)
                    : 0;

                const nextSilver = (existing && Number(existing.silver_unlocked) === 1) || spriteFound ? 1 : 0;
                const nextGold = (existing && Number(existing.gold_unlocked) === 1) || metParTime ? 1 : 0;

                await dbRun(
                    db,
                    `INSERT INTO koinonia_story_progress (
                        youth_id, story_slug, completions, bronze_unlocked, silver_unlocked, gold_unlocked, best_seconds, last_played_at
                    ) VALUES (?, ?, 1, 1, ?, ?, ?, ?)
                    ON CONFLICT(youth_id, story_slug) DO UPDATE SET
                        completions = koinonia_story_progress.completions + 1,
                        bronze_unlocked = 1,
                        silver_unlocked = CASE WHEN excluded.silver_unlocked = 1 THEN 1 ELSE koinonia_story_progress.silver_unlocked END,
                        gold_unlocked = CASE WHEN excluded.gold_unlocked = 1 THEN 1 ELSE koinonia_story_progress.gold_unlocked END,
                        best_seconds = CASE
                            WHEN koinonia_story_progress.best_seconds IS NULL OR excluded.best_seconds < koinonia_story_progress.best_seconds
                            THEN excluded.best_seconds
                            ELSE koinonia_story_progress.best_seconds
                        END,
                        last_played_at = excluded.last_played_at`,
                    [youthId, story.slug, nextSilver, nextGold, durationSeconds, nowTs]
                );

                await dbRun(
                    db,
                    `INSERT INTO koinonia_story_runs (
                        youth_id, story_slug, run_date, duration_seconds, sprite_found,
                        completed_beat_count, is_first_completion, reward_applied,
                        living_water_awarded, ember_sparks_awarded, life_points_awarded, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        youthId,
                        story.slug,
                        todayKey,
                        durationSeconds,
                        spriteFound ? 1 : 0,
                        rawBeats,
                        isFirstCompletion ? 1 : 0,
                        rewardApplied,
                        totalLivingWater,
                        totalEmberSparks,
                        lifePointsAwarded,
                        nowTs
                    ]
                );

                let profileSummary = null;
                if (tableSet.has('ember_haven_profiles')) {
                    const prof = await ensureEmberHavenProfileRow(db, youthId, nowTs);
                    const prevWater = Math.max(0, Number(prof && prof.living_water) || 0);
                    const prevSparks = Math.max(0, Number(prof && prof.ember_sparks) || 0);
                    const prevLevel = Math.max(1, Number(prof && prof.lantern_level) || 1);
                    const newWater = prevWater + totalLivingWater;
                    const newSparks = prevSparks + totalEmberSparks;
                    const newLevel = computeLanternLevel(newSparks);
                    if (totalLivingWater > 0 || totalEmberSparks > 0) {
                        await dbRun(
                            db,
                            `UPDATE ember_haven_profiles
                             SET living_water = ?, ember_sparks = ?, lantern_level = ?, updated_at = ?
                             WHERE youth_id = ?`,
                            [newWater, newSparks, newLevel, nowTs, youthId]
                        );
                    }
                    profileSummary = {
                        living_water: newWater,
                        ember_sparks: newSparks,
                        lantern_level: newLevel,
                        lanternUpgraded: newLevel > prevLevel
                    };
                }

                const updatedRow = await dbGet(
                    db,
                    `SELECT completions, bronze_unlocked, silver_unlocked, gold_unlocked, best_seconds, last_played_at
                     FROM koinonia_story_progress
                     WHERE youth_id = ? AND story_slug = ?`,
                    [youthId, story.slug]
                );

                const replaysUsedAfter = (!isFirstCompletion && rewardApplied === 1)
                    ? replaysUsedBefore + 1
                    : replaysUsedBefore;

                return {
                    isFirstCompletion,
                    metParTime,
                    newlyUnlockedBronze,
                    newlyUnlockedSilver,
                    newlyUnlockedGold,
                    totalLivingWater,
                    totalEmberSparks,
                    baseSparks,
                    silverBonusSparks,
                    goldBonusSparks,
                    lifePointsAwarded,
                    dailyReplayCapReached,
                    replaysUsedAfter,
                    profileSummary,
                    progress: serializeStoryProgressRow(updatedRow)
                };
            });

            if (typeof logActivity === 'function') {
                try {
                    logActivity(
                        youthId,
                        'KOINONIA_STORY_COMPLETE',
                        `Completed Koinonia Story Rescue "${story.title}" (${durationSeconds}s)`
                    );
                } catch (_logErr) {}
            }

            const ranking = await loadStoryRanking(story, youthId, tableSet);

            return res.status(200).json({
                ok: true,
                storySlug: story.slug,
                isFirstCompletion: result.isFirstCompletion,
                durationSeconds,
                spriteFound,
                metParTime: result.metParTime,
                stamps: {
                    bronze: result.progress.bronzeUnlocked,
                    silver: result.progress.silverUnlocked,
                    gold: result.progress.goldUnlocked,
                    newlyUnlocked: {
                        bronze: result.newlyUnlockedBronze,
                        silver: result.newlyUnlockedSilver,
                        gold: result.newlyUnlockedGold
                    }
                },
                rewards: {
                    livingWater: result.totalLivingWater,
                    emberSparks: result.totalEmberSparks,
                    baseEmberSparks: result.baseSparks,
                    silverBonusSparks: result.silverBonusSparks,
                    goldBonusSparks: result.goldBonusSparks,
                    lifePoints: result.lifePointsAwarded,
                    dailyReplayCapReached: result.dailyReplayCapReached
                },
                dailyRewardedReplaysUsed: result.replaysUsedAfter,
                dailyRewardedReplaysRemaining: Math.max(0, STORY_DAILY_REPLAY_CAP - result.replaysUsedAfter),
                dailyReplayCap: STORY_DAILY_REPLAY_CAP,
                progress: result.progress,
                profile: result.profileSummary,
                ranking,
                storyCard: {
                    slug: story.slug,
                    icon: story.icon,
                    title: story.title,
                    subtitle: story.subtitle,
                    scriptureRef: story.scriptureRef,
                    storyCardEcho: story.storyCardEcho,
                    catechismEcho: story.catechismEcho,
                    fullStorySummary: story.fullStorySummary
                },
                disclaimer: STORY_PASTORAL_DISCLAIMER,
                pastoralDisclaimer: STORY_PASTORAL_DISCLAIMER
            });
        } catch (err) {
            console.error('[KOINONIA] POST /stories/:slug/complete failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to record Story Rescue completion.' });
        }
    }

    app.get('/api/koinonia/stories', requireAuth, requireKoinoniaBetaAccess, requireKoinoniaFeature('story_rescue'), handleGetStories);
    app.get('/api/koinonia/stories/:slug/leaderboard', requireAuth, requireKoinoniaBetaAccess, handleGetStoryLeaderboard);
    app.post('/api/koinonia/stories/:slug/save-checkpoint', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, handlePostStorySaveCheckpoint);
    app.post('/api/koinonia/stories/:slug/levels/:levelNum/complete', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, handlePostStoryLevelComplete);
    app.post('/api/koinonia/stories/:slug/complete', requireAuth, requireKoinoniaBetaAccess, requireKoinoniaFeature('story_rescue'), idempotencyGuard, handlePostStoryComplete);

    // Backward-compatible /api/ember-haven/stories* aliases
    app.get('/api/ember-haven/stories', requireAuth, handleGetStories);
    app.get('/api/ember-haven/stories/:slug/leaderboard', requireAuth, handleGetStoryLeaderboard);
    app.post('/api/ember-haven/stories/:slug/save-checkpoint', requireAuth, idempotencyGuard, handlePostStorySaveCheckpoint);
    app.post('/api/ember-haven/stories/:slug/levels/:levelNum/complete', requireAuth, idempotencyGuard, handlePostStoryLevelComplete);
    app.post('/api/ember-haven/stories/:slug/complete', requireAuth, idempotencyGuard, handlePostStoryComplete);

    // =========================================================================
    // v182–v184 — ALPHA YOUTH MINI-ISLAND HUB CAMPAIGNS (SESSIONS 1 & 2)
    // =========================================================================
    const ALPHA_OBBY_DISCLAIMER = 'Time-Attack medals and standings celebrate fun, skill, and participation — never a holiness score.';
    const ALPHA_OBBY_ZERO_PRESSURE_NOTE = 'Nothing is off-limits, and you don’t have to say anything at all.';
    const ALPHA_OBBY_MIN_COMPLETE_MS = 60000;
    const ALPHA_OBBY_MAX_MS = 3600000;
    const MEDAL_RANK_MAP = Object.freeze({ bronze: 1, silver: 2, gold: 3 });

    function getAlphaObbyChapterLpGame(sessionNum) {
        return `Ember Haven Alpha Chapter ${Number(sessionNum) || 1}`;
    }

    function computeAlphaObbyMedal(sessionNum, mode, elapsedMs) {
        const targets = getAlphaSessionTargets(sessionNum) || ALPHA_SESSION1_OBBY_TARGETS;
        const target = targets[mode] || targets.pre;
        if (elapsedMs <= target.goldTargetMs) return 'gold';
        if (elapsedMs <= target.silverTargetMs) return 'silver';
        return 'bronze';
    }

    function pickHigherMedal(a, b) {
        const ra = MEDAL_RANK_MAP[a] || 1;
        const rb = MEDAL_RANK_MAP[b] || 1;
        return rb > ra ? b : (a || 'bronze');
    }

    function serializeObbyCheckpointRow(row) {
        if (!row) return null;
        const stageNum = Math.max(1, Math.min(4, Number(row.act_num) || 1));
        return {
            sessionNumber: Number(row.session_number) || 1,
            mode: String(row.mode || 'pre'),
            actNum: stageNum,
            stageNum,
            elapsedMs: Math.max(0, Number(row.elapsed_ms) || 0),
            fallsCount: Math.max(0, Number(row.falls_count) || 0),
            spriteFound: Number(row.sprite_found) === 1,
            chosenQuestionKey: row.chosen_question_key ? String(row.chosen_question_key) : null,
            updatedAt: row.updated_at || null
        };
    }

    function serializeObbyRunRow(row) {
        if (!row) return null;
        return {
            sessionNumber: Number(row.session_number) || 1,
            mode: String(row.mode || 'pre'),
            bestMs: Math.max(0, Number(row.best_ms) || 0),
            bestFalls: Math.max(0, Number(row.best_falls) || 0),
            zeroFallCleared: Number(row.zero_fall_cleared) === 1,
            spriteFound: Number(row.sprite_found) === 1,
            medal: String(row.medal || 'bronze'),
            chosenQuestionKey: row.chosen_question_key ? String(row.chosen_question_key) : null,
            completions: Math.max(1, Number(row.completions) || 1),
            lastPlayedAt: row.last_played_at || null
        };
    }

    function parseAndValidateObbyQuestionKey(raw) {
        if (raw === undefined || raw === null || raw === '') {
            return { ok: true, value: null };
        }
        if (typeof raw !== 'string') {
            return { ok: false, error: 'Invalid Big Question selection.' };
        }
        const trimmed = raw.trim();
        if (!trimmed) return { ok: true, value: null };
        const found = getAlphaSession1BigQuestion(trimmed);
        if (!found) {
            return { ok: false, error: 'Big Question must be one of the 6 preset sky-pad options (free text is not allowed).' };
        }
        return { ok: true, value: found.key };
    }

    async function loadAlphaObbyLeaderboard(sessionNum, mode, callerYouthId, tableSet) {
        const hasRuns = tableSet.has('koinonia_alpha_obby_runs');
        const hasPrefs = tableSet.has('koinonia_preferences');
        const hasAvatars = tableSet.has('koinonia_avatars');
        const callerPref = hasPrefs
            ? await dbGet(db, `SELECT incognito_mode FROM koinonia_preferences WHERE youth_id = ?`, [callerYouthId]).catch(() => null)
            : null;
        const callerIncognito = Boolean(callerPref && Number(callerPref.incognito_mode) === 1);

        if (!hasRuns) {
            return {
                leaderboard: [],
                totalPlayers: 0,
                callerStanding: {
                    bestMs: null,
                    bestFalls: null,
                    zeroFallCleared: false,
                    medal: null,
                    rank: null,
                    isIncognito: callerIncognito,
                    note: callerIncognito ? 'Hidden from public rankings (Incognito ON)' : null
                }
            };
        }

        const prefJoin = hasPrefs ? `LEFT JOIN koinonia_preferences kp ON kp.youth_id = r.youth_id` : '';
        const prefFilter = hasPrefs ? `AND COALESCE(kp.incognito_mode, 0) = 0` : '';
        const avatarJoin = hasAvatars ? `LEFT JOIN koinonia_avatars ka ON ka.youth_id = r.youth_id` : '';
        const avatarSelect = hasAvatars ? `ka.robe_color AS robe_color` : `NULL AS robe_color`;

        const rankedRows = await dbAll(
            db,
            `SELECT r.youth_id, y.name, r.best_ms, r.best_falls, r.zero_fall_cleared, r.sprite_found, r.medal,
                    ${avatarSelect}
             FROM koinonia_alpha_obby_runs r
             JOIN youth y ON y.id = r.youth_id
             ${prefJoin}
             ${avatarJoin}
             WHERE r.session_number = ? AND r.mode = ?
               ${prefFilter}
             ORDER BY r.best_ms ASC, r.best_falls ASC, r.youth_id ASC`,
            [sessionNum, mode]
        );

        const leaderboard = rankedRows.slice(0, 15).map((row, idx) => ({
            rank: idx + 1,
            displayName: formatSafePresenceFirstName(row.name),
            bestMs: Math.max(0, Number(row.best_ms) || 0),
            bestFalls: Math.max(0, Number(row.best_falls) || 0),
            zeroFallCleared: Number(row.zero_fall_cleared) === 1,
            spriteFound: Number(row.sprite_found) === 1,
            medal: String(row.medal || 'bronze'),
            robeColor: row.robe_color ? String(row.robe_color) : null,
            isSelf: Number(row.youth_id) === callerYouthId
        }));

        const callerRow = await dbGet(
            db,
            `SELECT best_ms, best_falls, zero_fall_cleared, sprite_found, medal, chosen_question_key
             FROM koinonia_alpha_obby_runs
             WHERE youth_id = ? AND session_number = ? AND mode = ?`,
            [callerYouthId, sessionNum, mode]
        );

        let callerStanding;
        if (callerIncognito) {
            callerStanding = {
                bestMs: callerRow ? Math.max(0, Number(callerRow.best_ms) || 0) : null,
                bestFalls: callerRow ? Math.max(0, Number(callerRow.best_falls) || 0) : null,
                zeroFallCleared: Boolean(callerRow && Number(callerRow.zero_fall_cleared) === 1),
                spriteFound: Boolean(callerRow && Number(callerRow.sprite_found) === 1),
                medal: callerRow ? String(callerRow.medal || 'bronze') : null,
                rank: null,
                isIncognito: true,
                note: 'Hidden from public rankings (Incognito ON)'
            };
        } else {
            const selfIdx = rankedRows.findIndex((r) => Number(r.youth_id) === callerYouthId);
            callerStanding = {
                bestMs: callerRow ? Math.max(0, Number(callerRow.best_ms) || 0) : null,
                bestFalls: callerRow ? Math.max(0, Number(callerRow.best_falls) || 0) : null,
                zeroFallCleared: Boolean(callerRow && Number(callerRow.zero_fall_cleared) === 1),
                spriteFound: Boolean(callerRow && Number(callerRow.sprite_found) === 1),
                medal: callerRow ? String(callerRow.medal || 'bronze') : null,
                rank: selfIdx >= 0 ? selfIdx + 1 : null,
                isIncognito: false,
                note: null
            };
        }

        return {
            leaderboard,
            totalPlayers: rankedRows.length,
            callerStanding
        };
    }

    async function awardAlphaChapterLifePointsAtomic(youthId, sessionNum, amount, nowTs, tableSet) {
        const amt = Math.max(0, Math.floor(Number(amount) || 0));
        if (amt <= 0) return 0;
        if (!tableSet.has('point_transactions') || !tableSet.has('gamification_points')) {
            return amt;
        }
        await dbRun(
            db,
            `INSERT INTO point_transactions (youth_id, type, game_name, amount, created_at)
             VALUES (?, 'growth', ?, ?, ?)`,
            [youthId, getAlphaObbyChapterLpGame(sessionNum), amt, nowTs]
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

    async function handleGetAlphaObby(req, res) {
        setPrivateNoStoreHeaders(res);
        const youthId = resolveAuthenticatedYouthId(req);
        if (!youthId) {
            return res.status(401).json({ ok: false, error: 'Authentication required.' });
        }
        const sessionNum = Number(req.params.session);
        if (!isAlphaMiniIslandSession(sessionNum)) {
            return res.status(404).json({ ok: false, code: 'OBBY_SESSION_NOT_FOUND', error: `Mini-Island Campaign is currently available for Alpha Youth Sessions ${ALPHA_MINI_ISLAND_SESSIONS.join(' & ')}.` });
        }

        try {
            const tableSet = await getExistingTableSet(db);
            const checkpoints = { pre: null, after: null };
            const personalBest = { pre: null, after: null };

            if (tableSet.has('koinonia_alpha_obby_checkpoints')) {
                const cpRows = await dbAll(
                    db,
                    `SELECT * FROM koinonia_alpha_obby_checkpoints
                     WHERE youth_id = ? AND session_number = ?`,
                    [youthId, sessionNum]
                );
                for (let i = 0; i < cpRows.length; i += 1) {
                    const row = cpRows[i];
                    if (row.mode === 'pre' || row.mode === 'after') {
                        checkpoints[row.mode] = serializeObbyCheckpointRow(row);
                    }
                }
            }

            if (tableSet.has('koinonia_alpha_obby_runs')) {
                const runRows = await dbAll(
                    db,
                    `SELECT * FROM koinonia_alpha_obby_runs
                     WHERE youth_id = ? AND session_number = ?`,
                    [youthId, sessionNum]
                );
                for (let i = 0; i < runRows.length; i += 1) {
                    const row = runRows[i];
                    if (row.mode === 'pre' || row.mode === 'after') {
                        personalBest[row.mode] = serializeObbyRunRow(row);
                    }
                }
            }

            const [preBoard, afterBoard] = await Promise.all([
                loadAlphaObbyLeaderboard(sessionNum, 'pre', youthId, tableSet),
                loadAlphaObbyLeaderboard(sessionNum, 'after', youthId, tableSet)
            ]);

            // Caller's own private Session 1 Table Card responses ONLY (NEVER other players!)
            const myResponses = { pre: [], after: [] };
            if (tableSet.has('koinonia_alpha_session_responses')) {
                const respRows = await dbAll(
                    db,
                    `SELECT mode, question_id, selected_choice_key, custom_answer_text, updated_at
                     FROM koinonia_alpha_session_responses
                     WHERE youth_id = ? AND session_number = ?
                     ORDER BY question_id ASC`,
                    [youthId, sessionNum]
                );
                for (let i = 0; i < respRows.length; i += 1) {
                    const r = respRows[i];
                    if (r.mode === 'pre' || r.mode === 'after') {
                        myResponses[r.mode].push({
                            questionId: String(r.question_id),
                            selectedChoiceKey: String(r.selected_choice_key),
                            customAnswerText: r.custom_answer_text ? String(r.custom_answer_text) : null,
                            updatedAt: r.updated_at || null
                        });
                    }
                }
            }

            return res.status(200).json({
                ok: true,
                sessionNumber: sessionNum,
                checkpoints,
                personalBest,
                myResponses,
                canViewLeaderInsights: canViewAlphaLeaderInsights(req.auth),
                leaderboards: {
                    pre: preBoard.leaderboard,
                    after: afterBoard.leaderboard
                },
                callerStanding: {
                    pre: preBoard.callerStanding,
                    after: afterBoard.callerStanding
                },
                totalPlayers: {
                    pre: preBoard.totalPlayers,
                    after: afterBoard.totalPlayers
                },
                bigQuestions: sessionNum === 1 ? ALPHA_SESSION1_BIG_QUESTIONS : [],
                gates: getAlphaSessionGates(sessionNum) || ALPHA_SESSION1_GATES,
                targets: getAlphaSessionTargets(sessionNum) || ALPHA_SESSION1_OBBY_TARGETS,
                privacyNote: ALPHA_SESSION1_OTHER_PRIVACY_NOTE,
                disclaimer: ALPHA_OBBY_DISCLAIMER,
                zeroPressureNote: ALPHA_OBBY_ZERO_PRESSURE_NOTE
            });
        } catch (err) {
            console.error('[KOINONIA] GET /alpha-obby/:session failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: `Unable to load Session ${sessionNum} Mini-Island progress.` });
        }
    }

    async function handlePostAlphaObbyCheckpoint(req, res) {
        setPrivateNoStoreHeaders(res);
        const youthId = resolveAuthenticatedYouthId(req);
        if (!youthId) {
            return res.status(401).json({ ok: false, error: 'Authentication required.' });
        }
        const sessionNum = Number(req.params.session);
        if (!isAlphaMiniIslandSession(sessionNum)) {
            return res.status(404).json({ ok: false, code: 'OBBY_SESSION_NOT_FOUND', error: `Mini-Island Campaign is currently available for Alpha Youth Sessions ${ALPHA_MINI_ISLAND_SESSIONS.join(' & ')}.` });
        }

        const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
        const mode = typeof body.mode === 'string' ? body.mode.trim().toLowerCase() : '';
        if (mode !== 'pre' && mode !== 'after') {
            return res.status(400).json({ ok: false, code: 'INVALID_MODE', error: 'mode must be "pre" or "after".' });
        }
        const rawStageOrAct = body.stageNum !== undefined
            ? body.stageNum
            : (body.stage_num !== undefined
                ? body.stage_num
                : (body.actNum !== undefined ? body.actNum : body.act_num));
        const actNum = parseStrictIntInRange(rawStageOrAct, 1, 4);
        if (actNum === null) {
            return res.status(400).json({ ok: false, code: 'INVALID_ACT_NUM', error: 'stageNum / actNum must be an integer between 1 and 4.' });
        }
        const elapsedMs = parseStrictIntInRange(body.elapsedMs !== undefined ? body.elapsedMs : body.elapsed_ms, 0, ALPHA_OBBY_MAX_MS);
        if (elapsedMs === null) {
            return res.status(400).json({ ok: false, code: 'INVALID_ELAPSED_MS', error: 'elapsedMs must be between 0 and 3600000.' });
        }
        const fallsCount = parseStrictIntInRange(body.fallsCount !== undefined ? body.fallsCount : body.falls_count, 0, 500);
        if (fallsCount === null) {
            return res.status(400).json({ ok: false, code: 'INVALID_FALLS_COUNT', error: 'fallsCount must be between 0 and 500.' });
        }
        const rawQ = body.chosenQuestionKey !== undefined ? body.chosenQuestionKey : body.chosen_question_key;
        const parsedQ = parseAndValidateObbyQuestionKey(rawQ);
        if (!parsedQ.ok) {
            return res.status(400).json({ ok: false, code: 'INVALID_QUESTION_KEY', error: parsedQ.error });
        }
        const spriteFound = Boolean(body.spriteFound !== undefined ? body.spriteFound : body.sprite_found);

        try {
            const tableSet = await getExistingTableSet(db);
            if (!tableSet.has('koinonia_alpha_obby_checkpoints')) {
                return res.status(503).json({ ok: false, error: 'Action-Obby storage is not initialized.' });
            }
            const nowTs = getManilaTimestamp();
            await dbRun(
                db,
                `INSERT INTO koinonia_alpha_obby_checkpoints (
                    youth_id, session_number, mode, act_num, elapsed_ms, falls_count,
                    sprite_found, chosen_question_key, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(youth_id, session_number, mode) DO UPDATE SET
                    act_num = excluded.act_num,
                    elapsed_ms = excluded.elapsed_ms,
                    falls_count = excluded.falls_count,
                    sprite_found = MAX(koinonia_alpha_obby_checkpoints.sprite_found, excluded.sprite_found),
                    chosen_question_key = COALESCE(excluded.chosen_question_key, koinonia_alpha_obby_checkpoints.chosen_question_key),
                    updated_at = excluded.updated_at`,
                [youthId, sessionNum, mode, actNum, elapsedMs, fallsCount, spriteFound ? 1 : 0, parsedQ.value, nowTs]
            );
            const row = await dbGet(
                db,
                `SELECT * FROM koinonia_alpha_obby_checkpoints
                 WHERE youth_id = ? AND session_number = ? AND mode = ?`,
                [youthId, sessionNum, mode]
            );
            return res.status(200).json({
                ok: true,
                checkpoint: serializeObbyCheckpointRow(row)
            });
        } catch (err) {
            console.error('[KOINONIA] POST /alpha-obby/:session/checkpoint failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to save Action-Obby checkpoint.' });
        }
    }

    async function handlePostAlphaObbyComplete(req, res) {
        setPrivateNoStoreHeaders(res);
        const youthId = resolveAuthenticatedYouthId(req);
        if (!youthId) {
            return res.status(401).json({ ok: false, error: 'Authentication required.' });
        }
        const sessionNum = Number(req.params.session);
        if (!isAlphaMiniIslandSession(sessionNum)) {
            return res.status(404).json({ ok: false, code: 'OBBY_SESSION_NOT_FOUND', error: `Mini-Island Campaign is currently available for Alpha Youth Sessions ${ALPHA_MINI_ISLAND_SESSIONS.join(' & ')}.` });
        }

        const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
        const mode = typeof body.mode === 'string' ? body.mode.trim().toLowerCase() : '';
        if (mode !== 'pre' && mode !== 'after') {
            return res.status(400).json({ ok: false, code: 'INVALID_MODE', error: 'mode must be "pre" or "after".' });
        }
        const rawCleared = body.stagesCleared !== undefined
            ? body.stagesCleared
            : (body.stages_cleared !== undefined
                ? body.stages_cleared
                : (body.actsCleared !== undefined ? body.actsCleared : body.acts_cleared));
        const actsCleared = parseStrictIntInRange(rawCleared, 1, 4);
        if (actsCleared !== 4) {
            return res.status(400).json({ ok: false, code: 'INCOMPLETE_RUN', error: 'All 4 Stages must be cleared to record completion.' });
        }
        const rawElapsed = Number(body.elapsedMs !== undefined ? body.elapsedMs : body.elapsed_ms);
        if (!Number.isFinite(rawElapsed) || !Number.isInteger(rawElapsed) || rawElapsed < ALPHA_OBBY_MIN_COMPLETE_MS || rawElapsed > ALPHA_OBBY_MAX_MS) {
            return res.status(400).json({
                ok: false,
                code: 'INVALID_RUN_DURATION',
                error: 'Run duration must be between 60000ms (1 minute) and 3600000ms (60 minutes).'
            });
        }
        const elapsedMs = rawElapsed;
        const fallsCount = parseStrictIntInRange(body.fallsCount !== undefined ? body.fallsCount : body.falls_count, 0, 500);
        if (fallsCount === null) {
            return res.status(400).json({ ok: false, code: 'INVALID_FALLS_COUNT', error: 'fallsCount must be between 0 and 500.' });
        }
        const rawQ = body.chosenQuestionKey !== undefined ? body.chosenQuestionKey : body.chosen_question_key;
        const parsedQ = parseAndValidateObbyQuestionKey(rawQ);
        if (!parsedQ.ok) {
            return res.status(400).json({ ok: false, code: 'INVALID_QUESTION_KEY', error: parsedQ.error });
        }
        const spriteFound = Boolean(body.spriteFound !== undefined ? body.spriteFound : body.sprite_found);
        const runMedal = computeAlphaObbyMedal(sessionNum, mode, elapsedMs);
        const zeroFallCleared = fallsCount === 0;

        try {
            const tableSet = await getExistingTableSet(db);
            if (!tableSet.has('koinonia_alpha_obby_runs')) {
                return res.status(503).json({ ok: false, error: 'Action-Obby storage is not initialized.' });
            }
            const nowTs = getManilaTimestamp();

            const txResult = await withImmediateTransaction(async () => {
                const existingRun = await dbGet(
                    db,
                    `SELECT * FROM koinonia_alpha_obby_runs
                     WHERE youth_id = ? AND session_number = ? AND mode = ?`,
                    [youthId, sessionNum, mode]
                );

                const nextBestMs = existingRun ? Math.min(Number(existingRun.best_ms) || elapsedMs, elapsedMs) : elapsedMs;
                const nextBestFalls = existingRun ? Math.min(Number(existingRun.best_falls) || fallsCount, fallsCount) : fallsCount;
                const nextZeroFall = (existingRun && Number(existingRun.zero_fall_cleared) === 1) || zeroFallCleared ? 1 : 0;
                const nextSprite = (existingRun && Number(existingRun.sprite_found) === 1) || spriteFound ? 1 : 0;
                const nextMedal = existingRun ? pickHigherMedal(existingRun.medal, runMedal) : runMedal;
                const nextQ = parsedQ.value || (existingRun && existingRun.chosen_question_key ? String(existingRun.chosen_question_key) : null);
                const nextCompletions = existingRun ? (Number(existingRun.completions) || 0) + 1 : 1;

                await dbRun(
                    db,
                    `INSERT INTO koinonia_alpha_obby_runs (
                        youth_id, session_number, mode, best_ms, best_falls, zero_fall_cleared,
                        sprite_found, medal, chosen_question_key, completions, last_played_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(youth_id, session_number, mode) DO UPDATE SET
                        best_ms = excluded.best_ms,
                        best_falls = excluded.best_falls,
                        zero_fall_cleared = excluded.zero_fall_cleared,
                        sprite_found = excluded.sprite_found,
                        medal = excluded.medal,
                        chosen_question_key = excluded.chosen_question_key,
                        completions = excluded.completions,
                        last_played_at = excluded.last_played_at`,
                    [
                        youthId, sessionNum, mode, nextBestMs, nextBestFalls, nextZeroFall,
                        nextSprite, nextMedal, nextQ, nextCompletions, nowTs
                    ]
                );

                // Clear active checkpoint for the finished mode
                if (tableSet.has('koinonia_alpha_obby_checkpoints')) {
                    await dbRun(
                        db,
                        `DELETE FROM koinonia_alpha_obby_checkpoints
                         WHERE youth_id = ? AND session_number = ? AND mode = ?`,
                        [youthId, sessionNum, mode]
                    );
                }

                // Sync ember_haven_chapter_progress & strictly once-per-chapter +15 FOG Life Points
                let lifePointsAwarded = 0;
                let waterAwarded = 0;
                let sparksAwarded = 0;

                if (tableSet.has('ember_haven_chapter_progress')) {
                    const existingCh = await dbGet(
                        db,
                        `SELECT * FROM ember_haven_chapter_progress
                         WHERE youth_id = ? AND session_number = ?`,
                        [youthId, sessionNum]
                    );
                    const playModeLegacy = mode === 'after' ? 'after' : 'before';
                    const isFirstForThisMode = playModeLegacy === 'before'
                        ? (!existingCh || Number(existingCh.completed_before) !== 1)
                        : (!existingCh || Number(existingCh.completed_after) !== 1);
                    const isNewSprite = spriteFound && (!existingCh || Number(existingCh.sprite_found) !== 1);
                    const nextCompletedBefore = (existingCh && Number(existingCh.completed_before) ? 1 : 0) || (playModeLegacy === 'before' ? 1 : 0);
                    const nextCompletedAfter = (existingCh && Number(existingCh.completed_after) ? 1 : 0) || (playModeLegacy === 'after' ? 1 : 0);
                    const nextChSprite = (existingCh && Number(existingCh.sprite_found) ? 1 : 0) || (spriteFound ? 1 : 0);
                    const computedScore = Math.max(600, Math.round(1200 - Math.min(elapsedMs / 1000, 600))) + (spriteFound ? 250 : 0) + (zeroFallCleared ? 200 : 0);
                    const nextBestScore = Math.max(Number(existingCh && existingCh.best_score) || 0, computedScore);
                    const completedAt = (existingCh && existingCh.completed_at) ? String(existingCh.completed_at) : nowTs;

                    let existingLpTx = null;
                    if (tableSet.has('point_transactions')) {
                        existingLpTx = await dbGet(
                            db,
                            `SELECT id FROM point_transactions
                             WHERE youth_id = ? AND game_name = ?
                             LIMIT 1`,
                            [youthId, getAlphaObbyChapterLpGame(sessionNum)]
                        );
                    }
                    const alreadyAwardedLp = Boolean(
                        (existingCh && Number(existingCh.life_points_awarded) > 0) || existingLpTx
                    );

                    if (!alreadyAwardedLp) {
                        lifePointsAwarded = await awardAlphaChapterLifePointsAtomic(
                            youthId,
                            sessionNum,
                            CHAPTER_COMPLETION_LIFE_POINTS,
                            nowTs,
                            tableSet
                        );
                    }
                    const totalLpForRow = Math.max(Number(existingCh && existingCh.life_points_awarded) || 0, lifePointsAwarded);
                    waterAwarded = isFirstForThisMode ? CHAPTER_COMPLETION_WATER : 0;
                    sparksAwarded = (isFirstForThisMode ? CHAPTER_COMPLETION_SPARKS : 0)
                        + (isNewSprite ? CHAPTER_SPRITE_BONUS_SPARKS : 0);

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
                            completed_at = COALESCE(ember_haven_chapter_progress.completed_at, excluded.completed_at),
                            updated_at = excluded.updated_at`,
                        [
                            youthId, sessionNum, playModeLegacy, nextCompletedBefore, nextCompletedAfter,
                            nextChSprite, nextBestScore, totalLpForRow,
                            (existingCh && existingCh.reflection_note) || null,
                            completedAt, nowTs
                        ]
                    );

                    if ((waterAwarded > 0 || sparksAwarded > 0) && tableSet.has('ember_haven_profiles')) {
                        const prof = await ensureEmberHavenProfileRow(db, youthId, nowTs);
                        const nextWater = (Number(prof && prof.living_water) || 0) + waterAwarded;
                        const nextSparks = (Number(prof && prof.ember_sparks) || 0) + sparksAwarded;
                        const nextLevel = computeLanternLevel(nextSparks);
                        await dbRun(
                            db,
                            `UPDATE ember_haven_profiles
                             SET living_water = ?, ember_sparks = ?, lantern_level = ?, updated_at = ?
                             WHERE youth_id = ?`,
                            [nextWater, nextSparks, nextLevel, nowTs, youthId]
                        );
                    }
                }

                const personalRow = await dbGet(
                    db,
                    `SELECT * FROM koinonia_alpha_obby_runs
                     WHERE youth_id = ? AND session_number = ? AND mode = ?`,
                    [youthId, sessionNum, mode]
                );

                return {
                    personalBest: serializeObbyRunRow(personalRow),
                    lifePointsAwarded,
                    waterAwarded,
                    sparksAwarded
                };
            });

            if (typeof logActivity === 'function') {
                try {
                    logActivity(
                        youthId,
                        'KOINONIA_ALPHA_OBBY_COMPLETE',
                        `Completed Alpha Youth Session ${sessionNum} (${mode}) Action-Obby in ${Math.round(elapsedMs / 1000)}s (${runMedal})`
                    );
                } catch (_e) {}
            }

            const ranking = await loadAlphaObbyLeaderboard(sessionNum, mode, youthId, tableSet);

            return res.status(200).json({
                ok: true,
                runResult: {
                    sessionNumber: sessionNum,
                    mode,
                    elapsedMs,
                    fallsCount,
                    zeroFallCleared,
                    spriteFound,
                    medal: runMedal,
                    chosenQuestionKey: parsedQ.value
                },
                personalBest: txResult.personalBest,
                leaderboard: ranking.leaderboard,
                callerStanding: ranking.callerStanding,
                relicUnlocked: true,
                lifePointsAwarded: txResult.lifePointsAwarded,
                waterAwarded: txResult.waterAwarded,
                sparksAwarded: txResult.sparksAwarded,
                disclaimer: ALPHA_OBBY_DISCLAIMER,
                zeroPressureNote: ALPHA_OBBY_ZERO_PRESSURE_NOTE
            });
        } catch (err) {
            console.error('[KOINONIA] POST /alpha-obby/:session/complete failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to record Action-Obby completion.' });
        }
    }

    // v183 — Private FOG-Forms-Style Session 1 Survey & Echo Responses (ZERO activity_logs text!)
    async function handlePostAlphaObbyResponses(req, res) {
        setPrivateNoStoreHeaders(res);
        const youthId = resolveAuthenticatedYouthId(req);
        if (!youthId) {
            return res.status(401).json({ ok: false, error: 'Authentication required.' });
        }
        const sessionNum = Number(req.params.session);
        if (!isAlphaMiniIslandSession(sessionNum)) {
            return res.status(404).json({ ok: false, code: 'OBBY_SESSION_NOT_FOUND', error: `Session responses are currently available for Alpha Youth Sessions ${ALPHA_MINI_ISLAND_SESSIONS.join(' & ')}.` });
        }

        const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
        const mode = typeof body.mode === 'string' ? body.mode.trim().toLowerCase() : '';
        if (mode !== 'pre' && mode !== 'after') {
            return res.status(400).json({ ok: false, code: 'INVALID_MODE', error: 'mode must be "pre" or "after".' });
        }

        let rawList = [];
        if (Array.isArray(body.responses)) {
            rawList = body.responses;
        } else if (body.questionId || body.question_id) {
            rawList = [body];
        }
        if (rawList.length === 0 || rawList.length > 20) {
            return res.status(400).json({ ok: false, code: 'INVALID_RESPONSES', error: 'responses must be a non-empty array of up to 20 gate answers.' });
        }

        const validated = [];
        for (let i = 0; i < rawList.length; i += 1) {
            const item = rawList[i] && typeof rawList[i] === 'object' ? rawList[i] : null;
            if (!item) {
                return res.status(400).json({ ok: false, code: 'INVALID_RESPONSE_ENTRY', error: 'Each response entry must be an object.' });
            }
            const qid = item.questionId !== undefined ? item.questionId : item.question_id;
            const choiceKey = item.selectedChoiceKey !== undefined ? item.selectedChoiceKey : item.selected_choice_key;
            const customText = item.customAnswerText !== undefined ? item.customAnswerText : item.custom_answer_text;
            const check = validateAlphaSessionResponse(sessionNum, mode, qid, choiceKey, customText);
            if (!check.ok) {
                return res.status(400).json({ ok: false, code: check.code, error: check.error });
            }
            validated.push(check);
        }

        try {
            const tableSet = await getExistingTableSet(db);
            if (!tableSet.has('koinonia_alpha_session_responses')) {
                return res.status(503).json({ ok: false, error: 'Session response storage is not initialized.' });
            }
            const nowTs = getManilaTimestamp();

            await withImmediateTransaction(async () => {
                for (let i = 0; i < validated.length; i += 1) {
                    const entry = validated[i];
                    await dbRun(
                        db,
                        `INSERT INTO koinonia_alpha_session_responses (
                            youth_id, session_number, mode, question_id,
                            selected_choice_key, custom_answer_text, updated_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?)
                        ON CONFLICT(youth_id, session_number, mode, question_id) DO UPDATE SET
                            selected_choice_key = excluded.selected_choice_key,
                            custom_answer_text = excluded.custom_answer_text,
                            updated_at = excluded.updated_at`,
                        [
                            youthId,
                            sessionNum,
                            entry.mode,
                            entry.questionId,
                            entry.selectedChoiceKey,
                            entry.customAnswerText,
                            nowTs
                        ]
                    );
                }
            });

            // CRITICAL PRIVACY RULE: NEVER log custom answer text to activity_logs!

            const rows = await dbAll(
                db,
                `SELECT question_id, selected_choice_key, custom_answer_text, updated_at
                 FROM koinonia_alpha_session_responses
                 WHERE youth_id = ? AND session_number = ? AND mode = ?
                 ORDER BY question_id ASC`,
                [youthId, sessionNum, mode]
            );

            return res.status(200).json({
                ok: true,
                sessionNumber: sessionNum,
                mode,
                savedCount: validated.length,
                myResponses: rows.map((r) => ({
                    questionId: String(r.question_id),
                    selectedChoiceKey: String(r.selected_choice_key),
                    customAnswerText: r.custom_answer_text ? String(r.custom_answer_text) : null,
                    updatedAt: r.updated_at || null
                }))
            });
        } catch (err) {
            console.error('[KOINONIA] POST /alpha-obby/:session/responses failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to save private Session 1 responses.' });
        }
    }

    // v183 — Anonymous Leader Prep Insights (Strict Alpha/Facilitator/Shepherd/Admin RBAC — ZERO youth PII!)
    async function handleGetAlphaLeaderInsights(req, res) {
        setPrivateNoStoreHeaders(res);
        const youthId = resolveAuthenticatedYouthId(req);
        if (!youthId) {
            return res.status(401).json({ ok: false, error: 'Authentication required.' });
        }
        if (!canViewAlphaLeaderInsights(req.auth)) {
            return res.status(403).json({
                ok: false,
                code: 'FORBIDDEN',
                error: 'Alpha Leader Prep Insights are restricted to authorized Alpha Leaders, Facilitators, Shepherd Leads, and Admins.'
            });
        }
        const sessionNum = Number(req.params.session);
        if (!isAlphaMiniIslandSession(sessionNum)) {
            return res.status(404).json({ ok: false, code: 'OBBY_SESSION_NOT_FOUND', error: `Leader Prep Insights are currently available for Alpha Youth Sessions ${ALPHA_MINI_ISLAND_SESSIONS.join(' & ')}.` });
        }

        try {
            const tableSet = await getExistingTableSet(db);
            const sessionGates = getAlphaSessionGates(sessionNum) || ALPHA_SESSION1_GATES;
            const buildModeInsights = async (targetMode) => {
                const gates = sessionGates[targetMode] || [];
                const gatePromptById = new Map(gates.map((g) => [g.questionId, g.prompt]));

                if (!tableSet.has('koinonia_alpha_session_responses')) {
                    return {
                        mode: targetMode,
                        totalRespondents: 0,
                        questions: gates.map((g) => ({
                            questionId: g.questionId,
                            stageNum: g.stageNum,
                            stageTitle: g.stageTitle,
                            kind: g.kind,
                            prompt: g.prompt,
                            totalAnswers: 0,
                            choices: g.choices.map((c) => ({ key: c.key, label: c.label, count: 0, percentage: 0 }))
                        })),
                        customNotes: []
                    };
                }

                const respondentRow = await dbGet(
                    db,
                    `SELECT COUNT(DISTINCT youth_id) AS cnt
                     FROM koinonia_alpha_session_responses
                     WHERE session_number = ? AND mode = ?`,
                    [sessionNum, targetMode]
                );
                const totalRespondents = Number(respondentRow && respondentRow.cnt) || 0;

                const tallyRows = await dbAll(
                    db,
                    `SELECT question_id, selected_choice_key, COUNT(*) AS cnt
                     FROM koinonia_alpha_session_responses
                     WHERE session_number = ? AND mode = ?
                     GROUP BY question_id, selected_choice_key`,
                    [sessionNum, targetMode]
                );
                const countsByQ = new Map();
                for (let i = 0; i < tallyRows.length; i += 1) {
                    const row = tallyRows[i];
                    const qid = String(row.question_id);
                    if (!countsByQ.has(qid)) countsByQ.set(qid, new Map());
                    countsByQ.get(qid).set(String(row.selected_choice_key), Number(row.cnt) || 0);
                }

                const questions = gates.map((g) => {
                    const qCounts = countsByQ.get(g.questionId) || new Map();
                    let totalAnswers = 0;
                    for (let i = 0; i < g.choices.length; i += 1) {
                        totalAnswers += qCounts.get(g.choices[i].key) || 0;
                    }
                    const choices = g.choices.map((c) => {
                        const count = qCounts.get(c.key) || 0;
                        const percentage = totalAnswers > 0 ? Math.round((count / totalAnswers) * 100) : 0;
                        return { key: c.key, label: c.label, count, percentage };
                    });
                    return {
                        questionId: g.questionId,
                        stageNum: g.stageNum,
                        stageTitle: g.stageTitle,
                        kind: g.kind,
                        prompt: g.prompt,
                        totalAnswers,
                        choices
                    };
                });

                // Strictly anonymous custom notes: NEVER select or return youth_id, name, or contact PII!
                const noteRows = await dbAll(
                    db,
                    `SELECT question_id, custom_answer_text, updated_at
                     FROM koinonia_alpha_session_responses
                     WHERE session_number = ?
                       AND mode = ?
                       AND selected_choice_key = 'other'
                       AND custom_answer_text IS NOT NULL
                       AND TRIM(custom_answer_text) != ''
                     ORDER BY updated_at DESC, question_id ASC`,
                    [sessionNum, targetMode]
                );

                const customNotes = noteRows.map((nr) => ({
                    questionId: String(nr.question_id),
                    questionPrompt: gatePromptById.get(String(nr.question_id)) || String(nr.question_id),
                    text: String(nr.custom_answer_text),
                    updatedAt: nr.updated_at || null
                }));

                return {
                    mode: targetMode,
                    totalRespondents,
                    questions,
                    customNotes
                };
            };

            const [preInsights, afterInsights] = await Promise.all([
                buildModeInsights('pre'),
                buildModeInsights('after')
            ]);

            return res.status(200).json({
                ok: true,
                sessionNumber: sessionNum,
                privacyNotice: 'Anonymous aggregate insights for Alpha Leader session prep — youth names, IDs, and contact details are never included.',
                pre: preInsights,
                after: afterInsights
            });
        } catch (err) {
            console.error('[KOINONIA] GET /alpha-obby/:session/leader-insights failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load anonymous Leader Prep Insights.' });
        }
    }

    app.get('/api/koinonia/alpha-obby/:session', requireAuth, requireKoinoniaBetaAccess, requireKoinoniaFeature('alpha_youth'), handleGetAlphaObby);
    app.post('/api/koinonia/alpha-obby/:session/checkpoint', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, handlePostAlphaObbyCheckpoint);
    app.post('/api/koinonia/alpha-obby/:session/complete', requireAuth, requireKoinoniaBetaAccess, requireKoinoniaFeature('alpha_youth'), idempotencyGuard, handlePostAlphaObbyComplete);
    app.post('/api/koinonia/alpha-obby/:session/responses', requireAuth, requireKoinoniaBetaAccess, idempotencyGuard, handlePostAlphaObbyResponses);
    app.get('/api/koinonia/alpha-obby/:session/leader-insights', requireAuth, requireKoinoniaBetaAccess, handleGetAlphaLeaderInsights);

    // Backward-compatible /api/ember-haven/alpha-obby/* aliases
    app.get('/api/ember-haven/alpha-obby/:session', requireAuth, requireKoinoniaFeature('alpha_youth'), handleGetAlphaObby);
    app.post('/api/ember-haven/alpha-obby/:session/checkpoint', requireAuth, idempotencyGuard, handlePostAlphaObbyCheckpoint);
    app.post('/api/ember-haven/alpha-obby/:session/complete', requireAuth, idempotencyGuard, handlePostAlphaObbyComplete);
    app.post('/api/ember-haven/alpha-obby/:session/responses', requireAuth, idempotencyGuard, handlePostAlphaObbyResponses);
    app.get('/api/ember-haven/alpha-obby/:session/leader-insights', requireAuth, handleGetAlphaLeaderInsights);

    return {
        getLiveMemberPresenceEntries() {
            pruneLivePresence();
            return Array.from(livePresenceMap.values()).map((entry) => ({
                youthId: entry.youthId,
                actorKey: entry.actorKey || deriveMemberOpaqueKey('member', entry.youthId),
                displayName: entry.firstName || entry.displayName || 'Friend',
                firstName: entry.firstName || entry.displayName || 'Friend',
                avatar: entry.avatar ? { ...entry.avatar } : { ...DEFAULT_AVATAR_CONFIG },
                seatIndex: entry.seatIndex,
                x: entry.x,
                z: entry.z,
                facingY: entry.facingY,
                state: entry.state || (entry.seatIndex !== null ? 'seated' : 'standing'),
                updatedAt: entry.updatedAt
            }));
        }
    };
}

module.exports = {
    mountKoinoniaRoutes,
    PASTORAL_DISCLAIMER,
    MINISTRY_OPTIONAL_NOTE,
    CAMPFIRE_MEMORY_NOTE
};
