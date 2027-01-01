'use strict';

/**
 * FOG Portal v187 — Koinonia Public Open-World API Routes & Atomic Guest->Portal Merge
 * routes/koinonia-public.js
 *
 * Mounted strictly under `/api/koinonia/public/*` with `Cache-Control: no-store`.
 * Strict Privacy & Youth Safety:
 * - Zero free-text chat between users (HTTP 400 on free text)
 * - Zero PII exposed to guests or peers (8-char sanitized nickname + opaque SHA-256 actorKey only)
 * - Matthew 6 `incognito_mode` strictly honored for authenticated FOG members
 * - Does NOT weaken `requireAuth` on any existing Portal endpoint
 */

const crypto = require('crypto');
const {
    GUEST_CREATE_RATE_LIMIT,
    GUEST_CREATE_RATE_WINDOW_MS,
    GUEST_PATCH_RATE_LIMIT,
    GUEST_PATCH_RATE_WINDOW_MS,
    PUBLIC_CHEER_COOLDOWN_MS,
    PUBLIC_CHEER_DAILY_CAP,
    PUBLIC_CHEER_EMOTES,
    PUBLIC_CHEER_CALLOUTS,
    ensureLiveInboxMap,
    pushLiveInboxNotification,
    getLiveInboxSnapshot,
    ackLiveInboxNotifications,
    KOINONIA_AVATAR_OPTIONS,
    AVATAR_HEX_PALETTE,
    DEFAULT_AVATAR_CONFIG,
    setGuestSessionCookie,
    clearGuestSessionCookie,
    getGuestCookieToken,
    hashGuestToken,
    deriveOpaqueActorKey,
    sanitizeGuestDisplayName,
    sanitizeReferralTag,
    validateGuestAvatar,
    parseSafeProgressJson,
    mergeAndValidateGuestProgress,
    createInMemoryRateLimiter,
    createGuestSession,
    getGuestByCookie,
    resolveKoinoniaActor,
    mergeGuestIntoMember
} = require('../lib/koinonia-guest');
const {
    sanitizeAvatarConfig,
    sanitizeAvatarExtras,
    SPORTS_SHOTS_PER_ROUND,
    computeMinPlausibleHoopsScore,
    computeMaxPlausibleHoopsScore
} = require('../lib/koinonia-schema');
const {
    computeMemberUnlockState,
    buildPublicShowcase,
    batchHydrateLeaderboardAvatars
} = require('../lib/koinonia-unlocks');
const { getManilaDateKey, getManilaTimestamp } = require('../lib/ember-haven-schema');
const {
    SPORTS_FEST_GAMES,
    loadWorldLoopSnapshot,
    claimDailyQuest,
    recordSummitCompletion,
    getSummitLeaderboard,
    getActorBuildersBests,
    recordBuildersCompletion,
    getBuildersLeaderboard,
    normalizeSportsFestSlug,
    upsertSportsFestBest,
    recordSportsFestScore,
    getSportsFestLeaderboard,
    getActorSportsFestBests,
    getCampaignOverview,
    recordCampaignCompletion,
    contributeToCommunityGoal,
    grantMasteryBadge
} = require('../lib/koinonia-world-loop');
const {
    PUBLIC_COOP_CALLOUTS,
    BUILDERS_BAY_CALLOUTS,
    BUILDERS_BAY_MISSIONS,
    BUILDERS_BAY_MISSION_BY_SLUG,
    serializePublicRoom,
    serializeBuildersRoom
} = require('../lib/ember-haven-coop');
const {
    SEASON_SLUG: DAWNBREAK_SEASON_SLUG,
    SEASON_TITLE: DAWNBREAK_SEASON_TITLE,
    SEASON_SUBTITLE: DAWNBREAK_SEASON_SUBTITLE,
    SEASON_ANCHOR_SCRIPTURE: DAWNBREAK_ANCHOR_SCRIPTURE,
    SEASON_TOTAL_DAYS: DAWNBREAK_TOTAL_DAYS,
    SEASON_MIN_PLAUSIBLE_MS: DAWNBREAK_MIN_PLAUSIBLE_MS,
    SEASON_MAX_PLAUSIBLE_MS: DAWNBREAK_MAX_PLAUSIBLE_MS,
    SEASON_LANTERN_REWARD: DAWNBREAK_LANTERN_REWARD,
    SEASON_PASTORAL_NOTE: DAWNBREAK_PASTORAL_NOTE,
    SEASON_REGIONS: DAWNBREAK_REGIONS,
    SEASON_ROLES: DAWNBREAK_ROLES,
    SEASON_SKY_PHASES: DAWNBREAK_SKY_PHASES,
    SEASON_WEEKS: DAWNBREAK_WEEKS,
    SEASON_DAYS: DAWNBREAK_DAYS,
    getSeasonDay: getDawnbreakSeasonDay,
    getSkyPhaseForDay: getDawnbreakSkyPhase,
    computeUnlockedRolesForProgress: computeDawnbreakUnlockedRoles,
    computeDailyUnlockedCap: computeDawnbreakDailyCap,
    buildKeepsakeCard: buildDawnbreakKeepsakeCard,
    PULSE_PASTORAL_NOTE: DAWNBREAK_PULSE_PASTORAL_NOTE,
    getDawnbreakPulsePrompt,
    computePulseSurveyBoard
} = require('../lib/koinonia-season-catalog');

const {
    ALPHA_PLACE_SLUGS,
    resolveCanonicalPlaceSlug,
    findPlaceByIdOrSlug,
    buildPlaceShowcase
} = require('../lib/koinonia-place-hubs');

const PUBLIC_PRESENCE_TTL_MS = 45 * 1000;
const PUBLIC_PRESENCE_MAX_ENTRIES = 300;
const MAX_PUBLIC_PRESENCE_RETURNED = 48;
const PUBLIC_ISLAND_COORD_LIMIT = 46;
const PUBLIC_PRESENCE_ALLOWED_STATES = Object.freeze(new Set(['seated', 'walking', 'standing']));
const DISALLOWED_FREETEXT_FIELDS = Object.freeze([
    'message', 'text', 'customText', 'custom_text', 'note', 'comment', 'body', 'chat', 'content', 'prompt'
]);

function computeDefaultPublicSeatCoords(seatIndex) {
    const idx = Math.max(0, Math.min(11, Number(seatIndex) || 0));
    const baseAngle = Math.PI / 2 - Math.PI / 12;
    const angle = baseAngle + (idx / 12) * Math.PI * 2;
    const r = 4.45;
    const x = Math.round(Math.cos(angle) * r * 1000) / 1000;
    const z = Math.round(Math.sin(angle) * r * 1000) / 1000;
    const heading = Math.round(Math.atan2(-x, -z) * 1000) / 1000;
    return { x, z, heading };
}

function clampPublicCoord(raw, fallback = 0) {
    if (raw === undefined || raw === null || raw === '') return fallback;
    const num = Number(raw);
    if (!Number.isFinite(num)) return null;
    return Math.round(Math.max(-PUBLIC_ISLAND_COORD_LIMIT, Math.min(PUBLIC_ISLAND_COORD_LIMIT, num)) * 100) / 100;
}

function normalizePublicHeading(raw, fallback = 0) {
    if (raw === undefined || raw === null || raw === '') return fallback;
    const num = Number(raw);
    if (!Number.isFinite(num)) return null;
    let a = num;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return Math.round(a * 1000) / 1000;
}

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

function setPublicNoStoreHeaders(res) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Vary', 'Cookie');
    res.setHeader('X-Content-Type-Options', 'nosniff');
}

function getClientIpKey(req) {
    const remote = (req && req.socket && req.socket.remoteAddress)
        || (req && req.ip)
        || 'unknown';
    return String(remote).trim() || 'unknown';
}

function formatSafeShortFirstName(rawName, fallback = 'Friend') {
    const rawTrim = String(rawName == null ? '' : rawName).trim();
    if (/^I Am Loved(?: \d+)?$/.test(rawTrim)) return rawTrim;
    const cleaned = rawTrim
        .replace(/[<>]/g, '')
        .replace(/\S+@\S+\.\S+/g, '')
        .replace(/\b\d{3,}\b/g, '')
        .replace(/[^A-Za-z0-9 ]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!cleaned) return fallback;
    const first = cleaned.split(' ')[0] || fallback;
    return first.slice(0, 8);
}

function mountKoinoniaPublicRoutes(app, deps = {}) {
    const {
        db,
        requireAuth,
        loadOptionalAuthorizationContext,
        getManilaTime,
        logActivity,
        getLiveMemberPresenceEntries,
        coopManager
    } = deps;

    if (!app || !db || typeof requireAuth !== 'function') {
        throw new TypeError('mountKoinoniaPublicRoutes requires app, db, and requireAuth.');
    }

    const getNowTs = () => (typeof getManilaTime === 'function' ? getManilaTime() : getManilaTimestamp());

    const guestCreateLimiter = createInMemoryRateLimiter({
        limit: GUEST_CREATE_RATE_LIMIT,
        windowMs: GUEST_CREATE_RATE_WINDOW_MS
    });
    const guestPatchLimiter = createInMemoryRateLimiter({
        limit: GUEST_PATCH_RATE_LIMIT,
        windowMs: GUEST_PATCH_RATE_WINDOW_MS
    });
    const publicQuickPreRegLimiter = createInMemoryRateLimiter({
        limit: 15,
        windowMs: 10 * 60 * 1000
    });

    // v191 — Unified in-memory live presence map shared with routes/koinonia.js (zero per-step SQLite writes, 45s TTL)
    const publicGuestPresence = (app.locals && app.locals.koinoniaUnifiedPresence instanceof Map)
        ? app.locals.koinoniaUnifiedPresence
        : new Map();
    if (app.locals && typeof app.locals === 'object') {
        app.locals.koinoniaUnifiedPresence = publicGuestPresence;
    }
    const liveInboxMap = ensureLiveInboxMap(app.locals);
    const cheerCooldowns = new Map(); // actorKey -> lastCheerMs
    const cheerDailyCounts = new Map(); // `${actorKey}:${dateKey}` -> count

    function prunePublicPresence(nowMs = Date.now()) {
        for (const [key, entry] of publicGuestPresence.entries()) {
            const seenAt = Number(entry && (entry.lastSeenMs || entry.updatedAt)) || 0;
            if (!entry || (nowMs - seenAt) > PUBLIC_PRESENCE_TTL_MS) {
                publicGuestPresence.delete(key);
            }
        }
        if (publicGuestPresence.size > PUBLIC_PRESENCE_MAX_ENTRIES) {
            const oldest = Array.from(publicGuestPresence.values()).sort((a, b) => (a.lastSeenMs || a.updatedAt || 0) - (b.lastSeenMs || b.updatedAt || 0));
            const excess = publicGuestPresence.size - PUBLIC_PRESENCE_MAX_ENTRIES;
            for (let i = 0; i < excess; i += 1) {
                publicGuestPresence.delete(oldest[i].actorKey);
            }
        }
    }

    async function loadIncognitoYouthSet() {
        const incognitoRows = await dbAll(
            db,
            `SELECT youth_id FROM koinonia_preferences WHERE incognito_mode = 1`
        ).catch(() => []);
        return new Set(incognitoRows.map((r) => Number(r.youth_id)));
    }

    async function buildUnifiedPublicPresenceSnapshot(viewerActorKey = null) {
        const nowMs = Date.now();
        prunePublicPresence(nowMs);
        const incognitoSet = await loadIncognitoYouthSet();
        const byActorKey = new Map();

        // 1. Safe projection of online non-incognito FOG members from member presence store
        if (typeof getLiveMemberPresenceEntries === 'function') {
            const memberEntries = getLiveMemberPresenceEntries() || [];
            for (let i = 0; i < memberEntries.length; i += 1) {
                const m = memberEntries[i];
                if (!m || incognitoSet.has(Number(m.youthId))) continue;
                const actorKey = m.actorKey || deriveOpaqueActorKey('member', m.youthId);
                const guestOverlay = publicGuestPresence.get(actorKey);
                const seatVal = m.seatIndex != null ? Number(m.seatIndex) : null;
                const fallbackCoords = computeDefaultPublicSeatCoords(seatVal !== null ? seatVal : 0);
                const lastSeenMs = Math.max(
                    Number(m.updatedAt) || nowMs,
                    Number(guestOverlay && (guestOverlay.lastSeenMs || guestOverlay.updatedAt)) || 0
                );
                byActorKey.set(actorKey, {
                    actorKey,
                    displayName: formatSafeShortFirstName(m.firstName || m.displayName, 'Friend'),
                    avatar: sanitizeAvatarConfig(m.avatar, { strict: false }),
                    avatarExtras: m.avatarExtras || (guestOverlay && guestOverlay.avatarExtras) || { headwear: 'none', backGear: 'none', aura: 'none' },
                    showcase: m.showcase || (guestOverlay && guestOverlay.showcase) || null,
                    seat: seatVal,
                    x: Number.isFinite(Number(m.x)) ? Number(m.x) : fallbackCoords.x,
                    z: Number.isFinite(Number(m.z)) ? Number(m.z) : fallbackCoords.z,
                    heading: Number.isFinite(Number(m.facingY)) ? Number(m.facingY) : fallbackCoords.heading,
                    state: m.state || (seatVal !== null ? 'seated' : 'standing'),
                    emote: guestOverlay && guestOverlay.emote && (nowMs - (guestOverlay.emoteAt || 0) < 12000) ? guestOverlay.emote : null,
                    badgeKind: 'member',
                    isSelf: Boolean(viewerActorKey && actorKey === viewerActorKey),
                    lastSeenMs
                });
            }
        }

        // 2. Online Guests + Members synced via public presence endpoint
        for (const item of publicGuestPresence.values()) {
            if (!item || !item.actorKey) continue;
            if (item.badgeKind === 'member' && item.youthId && incognitoSet.has(Number(item.youthId))) {
                publicGuestPresence.delete(item.actorKey);
                continue;
            }
            const itemSeen = Number(item.lastSeenMs || item.updatedAt) || nowMs;
            const prev = byActorKey.get(item.actorKey);
            if (prev && prev.lastSeenMs > itemSeen) continue;
            const seatVal = item.seat != null ? Number(item.seat) : null;
            const fallbackCoords = computeDefaultPublicSeatCoords(seatVal !== null ? seatVal : 0);
            byActorKey.set(item.actorKey, {
                actorKey: item.actorKey,
                displayName: formatSafeShortFirstName(item.displayName, item.badgeKind === 'member' ? 'Friend' : 'Guest'),
                avatar: sanitizeAvatarConfig(item.avatar, { strict: false }),
                avatarExtras: item.avatarExtras || { headwear: 'none', backGear: 'none', aura: 'none' },
                showcase: item.showcase || null,
                seat: seatVal,
                x: Number.isFinite(Number(item.x)) ? Number(item.x) : fallbackCoords.x,
                z: Number.isFinite(Number(item.z)) ? Number(item.z) : fallbackCoords.z,
                heading: Number.isFinite(Number(item.heading)) ? Number(item.heading) : fallbackCoords.heading,
                state: item.state || (seatVal !== null ? 'seated' : 'standing'),
                emote: item.emote && (nowMs - (item.emoteAt || 0) < 12000) ? item.emote : null,
                badgeKind: item.badgeKind === 'member' ? 'member' : 'guest',
                isSelf: Boolean(viewerActorKey && item.actorKey === viewerActorKey),
                lastSeenMs: itemSeen
            });
        }

        const allEntries = Array.from(byActorKey.values())
            .sort((a, b) => {
                if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
                return b.lastSeenMs - a.lastSeenMs;
            });
        const capped = allEntries.slice(0, MAX_PUBLIC_PRESENCE_RETURNED);
        const peers = capped.filter((e) => !e.isSelf);
        const liveInbox = getLiveInboxSnapshot(app.locals, viewerActorKey);
        return {
            ok: true,
            onlineCount: allEntries.length,
            totalOnline: allEntries.length,
            peers,
            visitors: capped,
            members: capped,
            incomingNotifications: liveInbox.incomingNotifications,
            unreadNotificationsCount: liveInbox.unreadNotificationsCount
        };
    }

    const { loadFeatureFlagsFromDb, loadUserAccessScopesFromDb, hasFeaturePreviewPermission, canAccessFeature ,
    loadKoinoniaAccessModeFromDb,
    canEnterKoinonia
} = require('../lib/koinonia-features');
    function requirePublicFeature(featureKey) {
        return async (req, res, next) => {
            try {
                const flags = await loadFeatureFlagsFromDb(db);
                const resolvedKey = (featureKey === 'dawnbreak' && !flags.dawnbreak && flags.campaigns) ? 'campaigns' : featureKey;
                const entry = flags[resolvedKey] || { state: 'live', note: '' };
                if (entry.state === 'live') return next();
                const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
                const isLeaderPreview = Boolean(actor && actor.mode === 'member' && hasFeaturePreviewPermission(actor.auth));
                const userScopes = (actor && actor.mode === 'member' && actor.auth && actor.auth.youthId)
                    ? await loadUserAccessScopesFromDb(db, actor.auth.youthId)
                    : null;
                if (canAccessFeature(flags, featureKey, { isLeaderPreview, userScopes })) return next();
                return res.status(403).json({ ok: false, code: 'FEATURE_UNAVAILABLE', feature: featureKey, state: entry.state, note: entry.note || '', error: entry.state === 'coming_soon' ? (entry.note || 'This Koinonia feature is coming soon!') : 'This Koinonia feature is currently unavailable.' });
            } catch (_err) { return next(); }
        };
    }
    async function requirePublicBetaAccess(req, res, next) {
        try {
            const accessMode = await loadKoinoniaAccessModeFromDb(db);
            if (accessMode !== 'testers_only') return next();
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            if (actor && actor.mode === 'member' && actor.auth) {
                const isLeader = hasFeaturePreviewPermission(actor.auth);
                const userScopes = actor.auth.youthId
                    ? await loadUserAccessScopesFromDb(db, actor.auth.youthId)
                    : null;
                if (canEnterKoinonia({ accessMode, isLeaderPreview: isLeader, userScopes, isGuest: false })) {
                    return next();
                }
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

    async function loadPublicBetaSettings() {
        const [row, features, accessMode] = await Promise.all([
            dbGet(db, 'SELECT enabled, public_time_limit_enabled, guest_mode_enabled FROM koinonia_screentime_settings WHERE id = 1'),
            loadFeatureFlagsFromDb(db),
            loadKoinoniaAccessModeFromDb(db)
        ]);
        const rawGuestModeEnabled = row && row.guest_mode_enabled !== undefined ? Boolean(Number(row.guest_mode_enabled)) : true;
        const guestModeEnabled = accessMode === 'testers_only' ? false : rawGuestModeEnabled;
        const publicTimeLimitEnabled = row && row.public_time_limit_enabled !== undefined ? Boolean(Number(row.public_time_limit_enabled)) : false;
        const screenTimeEnabled = row && row.enabled !== undefined ? Boolean(Number(row.enabled)) : true;
        return { accessMode, guestModeEnabled, rawGuestModeEnabled, publicTimeLimitEnabled, screenTimeEnabled, unlimitedBeta: !publicTimeLimitEnabled, features };
    }

    async function loadSafeFeaturedEvent() {
        const today = getManilaDateKey();
        const ev = await dbGet(
            db,
            `SELECT id, name, event_date, time_start, venue, prereg_title, site_other
             FROM events
             WHERE event_date >= ?
             ORDER BY event_date ASC, id ASC
             LIMIT 1`,
            [today]
        ).catch(() => null);
        if (!ev) return null;
        const title = String(ev.prereg_title || ev.name || 'Torchbearers Gathering').trim().slice(0, 96);
        const dateLabel = String(ev.event_date || '').trim().slice(0, 24);
        const locationLabel = String(ev.venue || ev.site_other || 'Fire Of God Ministries').trim().slice(0, 80);
        // Zero attendee counts, zero names, zero internal youth IDs; public pre-reg slug only
        const slugBase = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 36) || 'gathering';
        return {
            title,
            date: dateLabel,
            timeStart: ev.time_start ? String(ev.time_start).trim().slice(0, 20) : '',
            locationLabel,
            preregSlug: `event-${Number(ev.id)}-${slugBase}`,
            preregUrl: `/?event=${Number(ev.id)}`
        };
    }

    async function loadSafeMemberPublicProfile(auth) {
        const youthId = auth && auth.youthId ? Number(auth.youthId) : null;
        const member = auth && auth.member ? auth.member : null;
        const isExploring = Boolean(
            member && String(member.affiliation_type || '').trim().toLowerCase() === 'exploring'
        );

        let avatar = { ...DEFAULT_AVATAR_CONFIG };
        let avatarExtras = { headwear: 'none', backGear: 'none', aura: 'none' };
        let showcase = null;
        let badges = [];
        let hoopsBestScore = 0;
        let bestRescueScore = 0;
        let storiesCompleted = [];

        if (youthId) {
            const [avatarRow, prefRow, hoopsRow, ehRow, storyRows, unlockState] = await Promise.all([
                dbGet(db, `SELECT robe_color, hair_style, hair_color, skin_tone, accessory, extras_json FROM koinonia_avatars WHERE youth_id = ?`, [youthId]).catch(() => null),
                dbGet(db, `SELECT public_badges_json, koinonia_alias FROM koinonia_preferences WHERE youth_id = ?`, [youthId]).catch(() => null),
                dbGet(db, `SELECT COALESCE(MAX(score), 0) AS best_score FROM koinonia_sports_scores WHERE youth_id = ? AND game_slug = 'free-throw-hoops'`, [youthId]).catch(() => null),
                dbGet(db, `SELECT best_rescue_score FROM ember_haven_profiles WHERE youth_id = ?`, [youthId]).catch(() => null),
                dbAll(db, `SELECT story_slug FROM koinonia_story_progress WHERE youth_id = ? AND completions > 0`, [youthId]).catch(() => []),
                computeMemberUnlockState(db, youthId, auth).catch(() => null)
            ]);
            if (avatarRow) {
                avatar = sanitizeAvatarConfig(avatarRow, { strict: false });
                const ex = sanitizeAvatarExtras(avatarRow.extras_json);
                avatarExtras = { headwear: ex.headwear, backGear: ex.backGear, aura: ex.aura };
            }
            if (unlockState) {
                showcase = buildPublicShowcase(unlockState);
            }
            if (prefRow && prefRow.public_badges_json) {
                try {
                    const parsed = JSON.parse(prefRow.public_badges_json);
                    if (Array.isArray(parsed)) badges = parsed.map((b) => String(b || '').trim()).filter(Boolean).slice(0, 64);
                } catch (_err) {}
            }
            hoopsBestScore = hoopsRow ? Number(hoopsRow.best_score) || 0 : 0;
            bestRescueScore = ehRow ? Number(ehRow.best_rescue_score) || 0 : 0;
            storiesCompleted = (storyRows || []).map((r) => String(r.story_slug || '')).filter(Boolean);
        }

        let storedAlias = null;
        if (youthId) {
            const aRow = await dbGet(db, `SELECT koinonia_alias FROM koinonia_preferences WHERE youth_id = ?`, [youthId]).catch(() => null);
            if (aRow && aRow.koinonia_alias && String(aRow.koinonia_alias).trim()) { const _a = String(aRow.koinonia_alias).trim(); storedAlias = /^I Am Loved(?: \d+)?$/.test(_a) ? _a : _a.slice(0, 8); }
        }
        const displayName = formatSafeShortFirstName(
            storedAlias || (member && member.name) || (auth && auth.username) || 'Friend',
            'Friend'
        );
        const actorKey = deriveOpaqueActorKey('member', youthId || (auth && auth.userId) || 'staff');

        return {
            actorKey,
            displayName,
            koinoniaAlias: storedAlias,
            needsAlias: Boolean(youthId && !storedAlias),
            avatar,
            avatarExtras,
            showcase,
            isExploring,
            affiliationType: member && member.affiliation_type ? String(member.affiliation_type) : null,
            progress: {
                hoopsBestScore,
                bestRescueScore,
                storiesCompleted,
                badges
            }
        };
    }

    // -----------------------------------------------------------------------
    // GET /api/koinonia/public/config
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/public/config', async (_req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const [settings, featuredEvent] = await Promise.all([
                loadPublicBetaSettings(),
                loadSafeFeaturedEvent()
            ]);
            return res.status(200).json({
                ok: true,
                accessMode: settings.accessMode,
                guestModeEnabled: settings.guestModeEnabled,
                publicTimeLimitEnabled: settings.publicTimeLimitEnabled,
                unlimitedBeta: settings.unlimitedBeta,
                features: settings.features,
                avatarOptions: KOINONIA_AVATAR_OPTIONS,
                hexPalette: AVATAR_HEX_PALETTE,
                cheers: {
                    emotes: PUBLIC_CHEER_EMOTES,
                    callouts: PUBLIC_CHEER_CALLOUTS
                },
                featuredEvent,
                pastoralNote: 'Koinonia celebrates curiosity, friendship, and participation — never a holiness score.'
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] GET /config failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Koinonia public config.' });
        }
    });

    // -----------------------------------------------------------------------
    // GET /api/koinonia/public/session
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/public/session', async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const [settings, actor] = await Promise.all([
                loadPublicBetaSettings(),
                resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext })
            ]);

            if (actor.mode === 'member') {
                const profile = await loadSafeMemberPublicProfile(actor.auth);
                const hasPendingGuestCookie = Boolean(getGuestCookieToken(req));
                const isLeaderBeta = hasFeaturePreviewPermission(actor.auth);
                const memberScopes = actor.auth && actor.auth.youthId
                    ? await loadUserAccessScopesFromDb(db, actor.auth.youthId)
                    : null;
                const canEnter = canEnterKoinonia({ accessMode: settings.accessMode, isLeaderPreview: isLeaderBeta, userScopes: memberScopes, isGuest: false });
                return res.status(200).json({
                    ok: true,
                    mode: 'member',
                    profile,
                    hasPendingGuestMerge: hasPendingGuestCookie,
                    accessMode: settings.accessMode,
                    canEnterKoinonia: canEnter,
                    guestModeEnabled: settings.guestModeEnabled,
                    publicTimeLimitEnabled: settings.publicTimeLimitEnabled,
                    unlimitedBeta: settings.unlimitedBeta
                });
            }

            if (actor.mode === 'guest' && actor.guest) {
                return res.status(200).json({
                    ok: true,
                    mode: 'guest',
                    profile: {
                        actorKey: actor.guest.actorKey,
                        displayName: actor.guest.displayName,
                        avatar: actor.guest.avatar,
                        progress: actor.guest.progress,
                        isExploring: true
                    },
                    hasPendingGuestMerge: false,
                    accessMode: settings.accessMode,
                    canEnterKoinonia: settings.accessMode !== 'testers_only',
                    guestModeEnabled: settings.guestModeEnabled,
                    publicTimeLimitEnabled: settings.publicTimeLimitEnabled,
                    unlimitedBeta: settings.unlimitedBeta
                });
            }

            return res.status(200).json({
                ok: true,
                mode: 'none',
                accessMode: settings.accessMode,
                canEnterKoinonia: settings.accessMode !== 'testers_only',
                profile: null,
                hasPendingGuestMerge: false,
                guestModeEnabled: settings.guestModeEnabled,
                publicTimeLimitEnabled: settings.publicTimeLimitEnabled,
                unlimitedBeta: settings.unlimitedBeta
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] GET /session failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Koinonia session.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/koinonia/public/guest
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/public/guest', async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const settings = await loadPublicBetaSettings();
            if (settings.accessMode === 'testers_only') {
                return res.status(403).json({
                    ok: false,
                    code: 'TORCHLABS_CLOSED_BETA',
                    accessMode: 'testers_only',
                    error: 'Koinonia is currently in TorchLabs Closed Beta (invite-only for approved testers).'
                });
            }
            if (!settings.guestModeEnabled) {
                return res.status(503).json({
                    ok: false,
                    code: 'GUEST_MODE_DISABLED',
                    error: 'Public guest entry is currently paused. Please sign in with your FOG Portal account.'
                });
            }

            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const rawName = body.displayName !== undefined ? body.displayName : body.display_name;
            const rawAvatar = body.avatar !== undefined ? body.avatar : undefined;
            const rawRef = body.ref !== undefined ? body.ref : body.referral_tag;

            // Validate nickname & avatar before consuming IP creation quota so typos never lock out shared Wi-Fi
            const namePreCheck = sanitizeGuestDisplayName(rawName);
            if (!namePreCheck.ok) {
                return res.status(400).json({ ok: false, code: namePreCheck.code, error: namePreCheck.message });
            }
            const avatarPreCheck = validateGuestAvatar(rawAvatar, { strict: true });
            if (!avatarPreCheck.ok) {
                return res.status(400).json({ ok: false, code: avatarPreCheck.code, error: avatarPreCheck.message });
            }

            const ipKey = getClientIpKey(req);
            const rateCheck = guestCreateLimiter.check(ipKey);
            if (!rateCheck.allowed) {
                res.setHeader('Retry-After', String(rateCheck.retryAfterSeconds));
                return res.status(429).json({
                    ok: false,
                    code: 'RATE_LIMITED',
                    error: 'Too many guest entries from this network. Please wait a few minutes and try again.'
                });
            }

            const created = await createGuestSession(db, {
                displayName: rawName,
                avatar: rawAvatar,
                referralTag: sanitizeReferralTag(rawRef)
            });
            if (!created.ok) {
                return res.status(created.status || 400).json({
                    ok: false,
                    code: created.code,
                    error: created.error
                });
            }

            setGuestSessionCookie(req, res, created.rawToken, created.expiresAt);
            return res.status(201).json({
                ok: true,
                mode: 'guest',
                profile: {
                    actorKey: created.guest.actorKey,
                    displayName: created.guest.displayName,
                    avatar: created.guest.avatar,
                    progress: created.guest.progress,
                    isExploring: true
                }
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /guest failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to create guest session.' });
        }
    });

    // -----------------------------------------------------------------------
    // PATCH /api/koinonia/public/guest
    // -----------------------------------------------------------------------
    app.patch('/api/koinonia/public/guest', async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const guest = await getGuestByCookie(db, req);
            if (!guest) {
                return res.status(401).json({ ok: false, error: 'Active guest session required.' });
            }

            const rateCheck = guestPatchLimiter.check(guest.id);
            if (!rateCheck.allowed) {
                res.setHeader('Retry-After', String(rateCheck.retryAfterSeconds));
                return res.status(429).json({
                    ok: false,
                    code: 'RATE_LIMITED',
                    error: 'Please wait a moment before updating your look again.'
                });
            }

            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            let nextName = guest.displayName;
            let nextAvatar = guest.avatar;

            const rawName = body.displayName !== undefined ? body.displayName : body.display_name;
            if (rawName !== undefined) {
                const lockRow = await dbGet(db, 'SELECT alias_locked_until FROM koinonia_guests WHERE id = ?', [guest.id]).catch(() => null);
                if (lockRow && lockRow.alias_locked_until && Date.parse(lockRow.alias_locked_until) > Date.now()) {
                    return res.status(403).json({ ok: false, code: 'ALIAS_LOCKED', lockedUntil: lockRow.alias_locked_until, error: 'Your nickname was updated to keep Koinonia welcoming for everyone. Please try again later or ask a leader.' });
                }
                const nameCheck = sanitizeGuestDisplayName(rawName);
                if (!nameCheck.ok) {
                    return res.status(400).json({ ok: false, code: nameCheck.code, error: nameCheck.message });
                }
                nextName = nameCheck.displayName;
            }

            if (body.avatar !== undefined) {
                const avatarCheck = validateGuestAvatar(body.avatar, { strict: true, base: guest.avatar });
                if (!avatarCheck.ok) {
                    return res.status(400).json({ ok: false, code: avatarCheck.code, error: avatarCheck.message });
                }
                nextAvatar = avatarCheck.avatar;
            }

            const nowIso = new Date().toISOString();
            await dbRun(
                db,
                `UPDATE koinonia_guests SET display_name = ?, avatar_json = ?, last_seen_at = ? WHERE id = ?`,
                [nextName, JSON.stringify(nextAvatar), nowIso, guest.id]
            );

            const existingPresence = publicGuestPresence.get(guest.actorKey);
            if (existingPresence) {
                existingPresence.displayName = nextName;
                existingPresence.avatar = { ...nextAvatar };
                existingPresence.lastSeenMs = Date.now();
                existingPresence.updatedAt = existingPresence.lastSeenMs;
            }

            return res.status(200).json({
                ok: true,
                mode: 'guest',
                profile: {
                    actorKey: guest.actorKey,
                    displayName: nextName,
                    avatar: nextAvatar,
                    progress: guest.progress,
                    isExploring: true
                }
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] PATCH /guest failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to update guest profile.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/koinonia/public/guest/progress
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/public/guest/progress', requirePublicBetaAccess, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const guest = await getGuestByCookie(db, req);
            if (!guest) {
                return res.status(401).json({ ok: false, error: 'Active guest session required.' });
            }

            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const merged = mergeAndValidateGuestProgress(guest.progress, body);
            if (!merged.ok) {
                return res.status(400).json({ ok: false, code: merged.code, error: merged.message });
            }

            const nowIso = new Date().toISOString();
            await dbRun(
                db,
                `UPDATE koinonia_guests SET progress_json = ?, last_seen_at = ? WHERE id = ?`,
                [merged.json, nowIso, guest.id]
            );

            return res.status(200).json({
                ok: true,
                progress: merged.progress
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /guest/progress failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to save guest progress.' });
        }
    });

    // -----------------------------------------------------------------------
    // v195 — Shared In-Memory Real-Time SSE Presence & Inbox Hub (ZERO SQLite writes)
    // -----------------------------------------------------------------------
    function getOrCreatePresenceSseHub() {
        if (app.locals && app.locals.koinoniaPresenceHub) return app.locals.koinoniaPresenceHub;
        const clients = new Set();
        const MAX_SSE_CLIENTS = 200;
        function writeSse(res, eventName, payload) {
            try {
                if (!res || res.writableEnded || res.destroyed) return false;
                res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
                if (typeof res.flush === 'function') res.flush();
                return true;
            } catch (_err) { return false; }
        }
        const hub = {
            clients,
            addClient(res, viewerActorKey) {
                if (clients.size >= MAX_SSE_CLIENTS) {
                    const oldest = clients.values().next().value;
                    if (oldest) { clients.delete(oldest); try { oldest.res.end(); } catch (_e) {} }
                }
                const entry = { res, actorKey: viewerActorKey || null, connectedAt: Date.now() };
                clients.add(entry);
                return entry;
            },
            removeClient(entry) { if (entry) clients.delete(entry); },
            broadcastMove(peerPayload) {
                if (!peerPayload || !peerPayload.actorKey || clients.size === 0) return;
                const safePeer = {
                    actorKey: String(peerPayload.actorKey),
                    displayName: String(peerPayload.displayName || 'Friend').slice(0, 8),
                    avatar: peerPayload.avatar || null,
                    avatarExtras: peerPayload.avatarExtras || { headwear: 'none', backGear: 'none', aura: 'none' },
                    showcase: peerPayload.showcase || null,
                    seat: peerPayload.seat !== undefined ? peerPayload.seat : null,
                    x: Number(peerPayload.x) || 0,
                    z: Number(peerPayload.z) || 0,
                    heading: Number(peerPayload.heading) || 0,
                    state: String(peerPayload.state || 'standing'),
                    emote: peerPayload.emote || null,
                    badgeKind: peerPayload.badgeKind === 'member' ? 'member' : 'guest',
                    lastSeenMs: Number(peerPayload.lastSeenMs) || Date.now()
                };
                for (const client of clients) {
                    if (client.actorKey && client.actorKey === safePeer.actorKey) continue;
                    if (!writeSse(client.res, 'peer_move', { ok: true, peer: safePeer })) clients.delete(client);
                }
            },
            broadcastRemove(actorKey) {
                if (!actorKey || clients.size === 0) return;
                const cleanKey = String(actorKey);
                for (const client of clients) {
                    if (!writeSse(client.res, 'peer_remove', { ok: true, actorKey: cleanKey })) clients.delete(client);
                }
            },
            pushInboxEvent(targetActorKey, notification, unreadCount) {
                if (!targetActorKey || !notification || clients.size === 0) return;
                const cleanTarget = String(targetActorKey);
                for (const client of clients) {
                    if (!client.actorKey || client.actorKey !== cleanTarget) continue;
                    if (!writeSse(client.res, 'inbox_event', { ok: true, notification, unreadNotificationsCount: Number(unreadCount) || 1 })) clients.delete(client);
                }
            },
            pushEvent(targetActorKey, eventName, payload) {
                if (!targetActorKey || !eventName || !payload || clients.size === 0) return 0;
                const cleanTarget = String(targetActorKey);
                let sent = 0;
                for (const client of clients) {
                    if (!client.actorKey || client.actorKey !== cleanTarget) continue;
                    if (writeSse(client.res, String(eventName), payload)) sent += 1;
                    else clients.delete(client);
                }
                return sent;
            }
        };
        if (app.locals) app.locals.koinoniaPresenceHub = hub;
        return hub;
    }
    const presenceSseHub = getOrCreatePresenceSseHub();

    app.get('/api/koinonia/public/presence/stream', requirePublicBetaAccess, async (req, res) => {
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext }).catch(() => ({ mode: 'none' }));
            let viewerActorKey = null;
            if (actor.mode === 'guest' && actor.guest) viewerActorKey = actor.guest.actorKey;
            else if (actor.mode === 'member' && actor.auth && (actor.auth.youthId || actor.auth.userId)) viewerActorKey = deriveOpaqueActorKey('member', actor.auth.youthId || actor.auth.userId);
            res.status(200);
            res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, no-transform');
            res.setHeader('Connection', 'keep-alive');
            res.setHeader('X-Accel-Buffering', 'no');
            if (typeof res.flushHeaders === 'function') res.flushHeaders();
            const clientEntry = presenceSseHub.addClient(res, viewerActorKey);
            const snapshot = await buildUnifiedPublicPresenceSnapshot(viewerActorKey);
            if (!res.writableEnded && !res.destroyed) {
                res.write(`event: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`);
                if (typeof res.flush === 'function') res.flush();
            }
            const keepAlive = setInterval(() => {
                if (res.writableEnded || res.destroyed) { clearInterval(keepAlive); presenceSseHub.removeClient(clientEntry); return; }
                try { res.write(': ping\n\n'); if (typeof res.flush === 'function') res.flush(); } catch (_err) { clearInterval(keepAlive); presenceSseHub.removeClient(clientEntry); }
            }, 20000);
            req.on('close', () => { clearInterval(keepAlive); presenceSseHub.removeClient(clientEntry); });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] GET /presence/stream failed:', err && err.message ? err.message : err);
            if (!res.headersSent) return res.status(500).json({ ok: false, error: 'Unable to open live presence stream.' });
            try { res.end(); } catch (_e) {}
        }
    });

    // -----------------------------------------------------------------------
    // GET /api/koinonia/public/presence (ZERO raw IDs / ZERO PII / Honors incognito_mode)
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/public/presence', requirePublicBetaAccess, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext }).catch(() => ({ mode: 'none' }));
            let viewerActorKey = null;
            if (actor.mode === 'guest' && actor.guest) {
                viewerActorKey = actor.guest.actorKey;
            } else if (actor.mode === 'member' && actor.auth && (actor.auth.youthId || actor.auth.userId)) {
                viewerActorKey = deriveOpaqueActorKey('member', actor.auth.youthId || actor.auth.userId);
            }
            const snapshot = await buildUnifiedPublicPresenceSnapshot(viewerActorKey);
            return res.status(200).json(snapshot);
        } catch (err) {
            console.error('[KOINONIA PUBLIC] GET /presence failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load public presence.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/koinonia/public/presence — Unified In-Memory Heartbeat (Guests + Members)
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/public/presence', requirePublicBetaAccess, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            if (actor.mode === 'none') {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }

            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            for (let i = 0; i < DISALLOWED_FREETEXT_FIELDS.length; i += 1) {
                const badKey = DISALLOWED_FREETEXT_FIELDS[i];
                if (Object.prototype.hasOwnProperty.call(body, badKey) && body[badKey] !== undefined && body[badKey] !== null && String(body[badKey]).trim() !== '') {
                    return res.status(400).json({
                        ok: false,
                        code: 'FREE_TEXT_NOT_ALLOWED',
                        error: 'Presence heartbeats accept coordinates, seat, and preset emotes only — free text is disabled.'
                    });
                }
            }

            const rawSeat = body.seat !== undefined ? body.seat : body.seatIndex;
            let seat = null;
            if (rawSeat !== undefined && rawSeat !== null && rawSeat !== '') {
                const parsed = Number(rawSeat);
                if (!Number.isInteger(parsed) || parsed < 0 || parsed > 11) {
                    return res.status(400).json({ ok: false, error: 'seat must be an integer 0..11 or null.' });
                }
                seat = parsed;
            }

            const fallbackCoords = computeDefaultPublicSeatCoords(seat !== null ? seat : 0);
            const parsedX = clampPublicCoord(body.x, fallbackCoords.x);
            const parsedZ = clampPublicCoord(body.z, fallbackCoords.z);
            if (parsedX === null || parsedZ === null) {
                return res.status(400).json({ ok: false, error: 'x and z must be finite island coordinates.' });
            }

            const rawHeading = body.heading !== undefined ? body.heading : (body.facingY !== undefined ? body.facingY : body.angle);
            const parsedHeading = normalizePublicHeading(rawHeading, fallbackCoords.heading);
            if (parsedHeading === null) {
                return res.status(400).json({ ok: false, error: 'heading must be a finite angle.' });
            }

            let state = seat !== null ? 'seated' : 'standing';
            if (body.state !== undefined && body.state !== null && body.state !== '') {
                const cleanState = String(body.state).trim().toLowerCase();
                if (!PUBLIC_PRESENCE_ALLOWED_STATES.has(cleanState)) {
                    return res.status(400).json({ ok: false, error: 'state must be seated, walking, or standing.' });
                }
                state = cleanState;
            }
            if (state === 'walking') seat = null;

            let nextEmote = undefined;
            if (body.emote !== undefined && body.emote !== null && body.emote !== '') {
                const cleanEmote = String(body.emote).trim();
                if (!Object.prototype.hasOwnProperty.call(PUBLIC_CHEER_EMOTES, cleanEmote)) {
                    return res.status(400).json({ ok: false, code: 'INVALID_EMOTE', error: 'Please select a valid preset emote.' });
                }
                nextEmote = cleanEmote;
            }

            let actorKey;
            let displayName;
            let avatar;
            let avatarExtras = { headwear: 'none', backGear: 'none', aura: 'none' };
            let showcase = null;
            let badgeKind;
            let memberYouthId = null;

            if (actor.mode === 'member') {
                // Respect Matthew 6 incognito_mode for members
                const youthId = actor.auth && actor.auth.youthId ? Number(actor.auth.youthId) : null;
                memberYouthId = youthId;
                if (youthId) {
                    const pref = await dbGet(db, `SELECT incognito_mode FROM koinonia_preferences WHERE youth_id = ?`, [youthId]).catch(() => null);
                    if (pref && Number(pref.incognito_mode) === 1) {
                        const key = deriveOpaqueActorKey('member', youthId);
                        publicGuestPresence.delete(key);
                        if (app.locals && app.locals.koinoniaPresence && typeof app.locals.koinoniaPresence.remove === 'function') {
                            app.locals.koinoniaPresence.remove(youthId);
                        }
                        presenceSseHub.broadcastRemove(key);
                        const snap = await buildUnifiedPublicPresenceSnapshot(key);
                        return res.status(200).json({ ...snap, hiddenByIncognito: true, incognito: true });
                    }
                }
                const profile = await loadSafeMemberPublicProfile(actor.auth);
                actorKey = profile.actorKey;
                displayName = profile.displayName;
                avatar = profile.avatar;
                avatarExtras = profile.avatarExtras || avatarExtras;
                showcase = profile.showcase || null;
                badgeKind = 'member';
            } else {
                actorKey = actor.guest.actorKey;
                displayName = actor.guest.displayName;
                avatar = actor.guest.avatar;
                badgeKind = 'guest';
            }

            const nowMs = Date.now();
            const prev = publicGuestPresence.get(actorKey);
            const finalX = seat !== null ? fallbackCoords.x : parsedX;
            const finalZ = seat !== null ? fallbackCoords.z : parsedZ;
            const finalHeading = seat !== null ? fallbackCoords.heading : parsedHeading;
            const resolvedEmote = nextEmote !== undefined
                ? nextEmote
                : (prev && prev.emote && (nowMs - (prev.emoteAt || 0) < 12000) ? prev.emote : null);
            const resolvedEmoteAt = nextEmote !== undefined ? nowMs : (prev ? prev.emoteAt : 0);

            publicGuestPresence.set(actorKey, {
                actorKey,
                actorType: badgeKind === 'member' ? 'member' : 'guest',
                youthId: memberYouthId,
                displayName,
                avatar,
                avatarExtras,
                showcase,
                seat,
                x: finalX,
                z: finalZ,
                heading: finalHeading,
                state,
                emote: resolvedEmote,
                emoteAt: resolvedEmoteAt,
                badgeKind,
                lastSeenMs: nowMs,
                updatedAt: nowMs
            });

            // Keep member livePresenceMap synchronized if member heartbeats via public endpoint
            if (badgeKind === 'member' && memberYouthId && app.locals && app.locals.koinoniaPresence && app.locals.koinoniaPresence.map) {
                const mPrev = app.locals.koinoniaPresence.map.get(memberYouthId);
                app.locals.koinoniaPresence.map.set(memberYouthId, {
                    actorKey,
                    youthId: memberYouthId,
                    firstName: displayName,
                    x: finalX,
                    z: finalZ,
                    facingY: finalHeading,
                    seatIndex: seat,
                    state,
                    colorIndex: Math.abs(memberYouthId) % 12,
                    lanternLevel: mPrev ? mPrev.lanternLevel : 1,
                    affinityKeys: mPrev ? mPrev.affinityKeys : new Set(),
                    avatar,
                    avatarExtras,
                    showcase,
                    updatedAt: nowMs
                });
            }

            presenceSseHub.broadcastMove({ actorKey, displayName, avatar, avatarExtras, showcase, seat, x: finalX, z: finalZ, heading: finalHeading, state, emote: resolvedEmote, badgeKind, lastSeenMs: nowMs });
            const snap = await buildUnifiedPublicPresenceSnapshot(actorKey);
            return res.status(200).json({
                ...snap,
                actorKey,
                seat,
                x: finalX,
                z: finalZ,
                heading: finalHeading,
                state,
                emote: resolvedEmote
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /presence failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to update public presence.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/koinonia/public/cheers — Preset Emotes/Callouts ONLY (HTTP 400 on free text)
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/public/cheers', requirePublicBetaAccess, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            if (actor.mode === 'none') {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }

            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            // Strictly reject any free-text field to enforce youth-safe zero-free-text chat
            for (let i = 0; i < DISALLOWED_FREETEXT_FIELDS.length; i += 1) {
                const badKey = DISALLOWED_FREETEXT_FIELDS[i];
                if (Object.prototype.hasOwnProperty.call(body, badKey) && body[badKey] !== undefined && body[badKey] !== null && String(body[badKey]).trim() !== '') {
                    return res.status(400).json({
                        ok: false,
                        code: 'FREE_TEXT_FORBIDDEN',
                        error: 'Koinonia uses safe preset cheers and emotes only — free-text chat is disabled.'
                    });
                }
            }

            const emoteKey = String(body.emote || body.reaction || 'wave').trim();
            const rawPreset = body.presetCode !== undefined && body.presetCode !== null && body.presetCode !== ''
                ? body.presetCode
                : body.callout;
            const calloutKey = rawPreset !== undefined && rawPreset !== null && rawPreset !== ''
                ? String(rawPreset).trim()
                : 'hi';

            if (!Object.prototype.hasOwnProperty.call(PUBLIC_CHEER_EMOTES, emoteKey)) {
                return res.status(400).json({
                    ok: false,
                    code: 'INVALID_EMOTE',
                    error: 'Please select one of the preset emotes.'
                });
            }
            if (!Object.prototype.hasOwnProperty.call(PUBLIC_CHEER_CALLOUTS, calloutKey)) {
                return res.status(400).json({
                    ok: false,
                    code: 'INVALID_CALLOUT',
                    error: 'Please select one of the preset cheers.'
                });
            }

            const rawTarget = body.targetActorKey !== undefined && body.targetActorKey !== null
                ? String(body.targetActorKey).trim()
                : '';
            const isBroadcastAll = body.broadcastAll === true || rawTarget === '__ALL__' || rawTarget.toLowerCase() === 'all';
            if (rawTarget && !isBroadcastAll && !/^[A-Za-z0-9_-]{4,64}$/.test(rawTarget)) {
                return res.status(400).json({
                    ok: false,
                    code: 'INVALID_TARGET_PEER',
                    error: 'Invalid recipient identifier.'
                });
            }

            let actorKey;
            let senderName;
            let senderAvatar = null;
            if (actor.mode === 'member') {
                const prof = await loadSafeMemberPublicProfile(actor.auth);
                actorKey = prof.actorKey;
                senderName = formatSafeShortFirstName(prof.displayName, 'Friend');
                senderAvatar = prof.avatar;
            } else {
                actorKey = actor.guest.actorKey;
                senderName = formatSafeShortFirstName(actor.guest.displayName, 'Guest');
                senderAvatar = actor.guest.avatar;
            }

            const nowMs = Date.now();
            const lastMs = cheerCooldowns.get(actorKey) || 0;
            if ((nowMs - lastMs) < PUBLIC_CHEER_COOLDOWN_MS) {
                return res.status(429).json({
                    ok: false,
                    code: 'CHEER_COOLDOWN',
                    error: 'Wait a couple seconds before sending another cheer.'
                });
            }

            const todayKey = `${actorKey}:${getManilaDateKey()}`;
            const sentToday = cheerDailyCounts.get(todayKey) || 0;
            if (sentToday >= PUBLIC_CHEER_DAILY_CAP) {
                return res.status(429).json({
                    ok: false,
                    code: 'CHEER_DAILY_CAP',
                    error: 'You have reached today’s cheer limit. See you on the island!'
                });
            }

            cheerCooldowns.set(actorKey, nowMs);
            cheerDailyCounts.set(todayKey, sentToday + 1);

            const presenceEntry = publicGuestPresence.get(actorKey);
            if (presenceEntry) {
                presenceEntry.emote = emoteKey;
                presenceEntry.emoteAt = nowMs;
                presenceEntry.updatedAt = nowMs;
            }

            let deliveredNotification = null;
            let deliveredCount = 0;
            if (isBroadcastAll) {
                const snapForAll = await buildUnifiedPublicPresenceSnapshot(actorKey);
                const recipients = (Array.isArray(snapForAll.peers) ? snapForAll.peers : []).filter((p) => p && p.actorKey && p.actorKey !== actorKey && !p.isSelf).slice(0, 40);
                for (let i = 0; i < recipients.length; i += 1) {
                    const targetKey = recipients[i].actorKey;
                    const notif = pushLiveInboxNotification(app.locals, targetKey, { kind: 'greeting', fromActorKey: actorKey, fromName: senderName, fromAvatar: senderAvatar, presetCode: calloutKey, label: PUBLIC_CHEER_CALLOUTS[calloutKey], emote: emoteKey, emoteEmoji: PUBLIC_CHEER_EMOTES[emoteKey] });
                    if (notif) { deliveredCount += 1; if (!deliveredNotification) deliveredNotification = notif; presenceSseHub.pushInboxEvent(targetKey, notif, getLiveInboxSnapshot(app.locals, targetKey).unreadNotificationsCount); }
                }
            } else if (rawTarget && rawTarget !== actorKey) {
                deliveredNotification = pushLiveInboxNotification(app.locals, rawTarget, { kind: 'greeting', fromActorKey: actorKey, fromName: senderName, fromAvatar: senderAvatar, presetCode: calloutKey, label: PUBLIC_CHEER_CALLOUTS[calloutKey], emote: emoteKey, emoteEmoji: PUBLIC_CHEER_EMOTES[emoteKey] });
                if (deliveredNotification) { deliveredCount = 1; presenceSseHub.pushInboxEvent(rawTarget, deliveredNotification, getLiveInboxSnapshot(app.locals, rawTarget).unreadNotificationsCount); }
            }
            return res.status(200).json({ ok: true, actorKey, emote: emoteKey, emoteEmoji: PUBLIC_CHEER_EMOTES[emoteKey], presetCode: calloutKey, callout: calloutKey, calloutLabel: PUBLIC_CHEER_CALLOUTS[calloutKey], broadcastAll: isBroadcastAll, deliveredCount, deliveredNotification, remainingToday: Math.max(0, PUBLIC_CHEER_DAILY_CAP - (sentToday + 1)) });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /cheers failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to send cheer.' });
        }
    });

    // -----------------------------------------------------------------------
    // v193 — POST /api/koinonia/public/peer-invite — Safe 1-Tap Co-Op / Campfire Peer Invite
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/public/peer-invite', requirePublicBetaAccess, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info) {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }

            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            if (hasForbiddenFreeText(body)) {
                return res.status(400).json({
                    ok: false,
                    code: 'FREE_TEXT_FORBIDDEN',
                    error: 'Peer invites use safe presets only — free-text messages are disabled.'
                });
            }

            const targetActorKey = String(body.targetActorKey || '').trim();
            const isBroadcastAll = body.broadcastAll === true || targetActorKey === '__ALL__' || targetActorKey.toLowerCase() === 'all';
            if (!isBroadcastAll && (!/^[A-Za-z0-9_-]{4,64}$/.test(targetActorKey) || targetActorKey === info.actorKey)) {
                return res.status(400).json({ ok: false, code: 'INVALID_TARGET_PEER', error: 'Please choose an online friend to invite.' });
            }

            const inviteKind = String(body.inviteKind || 'coop').trim().toLowerCase();
            if (inviteKind !== 'coop' && inviteKind !== 'campfire') {
                return res.status(400).json({
                    ok: false,
                    code: 'INVALID_INVITE_KIND',
                    error: 'inviteKind must be coop or campfire.'
                });
            }

            const senderAvatar = actor.mode === 'guest' && actor.guest
                ? actor.guest.avatar
                : (actor.mode === 'member' ? (await loadSafeMemberPublicProfile(actor.auth)).avatar : null);
            const senderName = formatSafeShortFirstName(info.displayName, info.actorType === 'guest' ? 'Guest' : 'Friend');

            if (inviteKind === 'coop') {
                if (!coopManager) {
                    return res.status(503).json({ ok: false, error: 'Builders Bay Co-Op is temporarily unavailable.' });
                }
                const rawMission = String(body.missionSlug || 'bridge-crossing').trim();
                const cleanMission = Object.prototype.hasOwnProperty.call(BUILDERS_BAY_MISSION_BY_SLUG, rawMission)
                    ? rawMission
                    : 'bridge-crossing';
                let roomCode = body.code ? String(body.code).trim().toUpperCase() : '';
                let rawRoom = roomCode ? coopManager.getRoom(roomCode) : null;

                if (roomCode && !rawRoom) {
                    return res.status(404).json({
                        ok: false,
                        code: 'ROOM_NOT_FOUND',
                        error: 'Builders Bay squad room not found.'
                    });
                }

                if (!rawRoom) {
                    const created = coopManager.createRoom({
                        youthId: info.coopId,
                        displayName: senderName,
                        firstName: senderName,
                        lanternLevel: 1,
                        dateKey: getManilaDateKey(),
                        actorKey: info.actorKey,
                        actorType: info.actorType,
                        avatar: senderAvatar,
                        publicBuildersMode: true,
                        roomType: 'builders_bay',
                        missionSlug: cleanMission
                    });
                    if (!created.ok) {
                        return res.status(created.status || 400).json({ ok: false, code: created.code, error: created.error });
                    }
                    roomCode = created.code;
                    rawRoom = coopManager.getRoom(roomCode);
                }

                const missionMeta = BUILDERS_BAY_MISSION_BY_SLUG[rawRoom.missionSlug || cleanMission] || BUILDERS_BAY_MISSIONS[0];
                let invite = null;
                let deliveredCount = 0;
                if (isBroadcastAll) {
                    const snapForAll = await buildUnifiedPublicPresenceSnapshot(info.actorKey);
                    const recipients = (Array.isArray(snapForAll.peers) ? snapForAll.peers : []).filter((p) => p && p.actorKey && p.actorKey !== info.actorKey && !p.isSelf).slice(0, 40);
                    for (let i = 0; i < recipients.length; i += 1) {
                        const tKey = recipients[i].actorKey;
                        const pushed = pushLiveInboxNotification(app.locals, tKey, { kind: 'coop_invite', fromActorKey: info.actorKey, fromName: senderName, fromAvatar: senderAvatar, code: roomCode, missionSlug: rawRoom.missionSlug || cleanMission, emote: 'star', emoteEmoji: '⚓', label: `Join Builders Bay Co-Op: ${missionMeta.shortTitle} (${roomCode})` });
                        if (pushed) { deliveredCount += 1; if (!invite) invite = pushed; presenceSseHub.pushInboxEvent(tKey, pushed, getLiveInboxSnapshot(app.locals, tKey).unreadNotificationsCount); }
                    }
                } else {
                    invite = pushLiveInboxNotification(app.locals, targetActorKey, { kind: 'coop_invite', fromActorKey: info.actorKey, fromName: senderName, fromAvatar: senderAvatar, code: roomCode, missionSlug: rawRoom.missionSlug || cleanMission, emote: 'star', emoteEmoji: '⚓', label: `Join Builders Bay Co-Op: ${missionMeta.shortTitle} (${roomCode})` });
                    if (invite) { deliveredCount = 1; presenceSseHub.pushInboxEvent(targetActorKey, invite, getLiveInboxSnapshot(app.locals, targetActorKey).unreadNotificationsCount); }
                }
                return res.status(200).json({ ok: true, inviteKind: 'coop', broadcastAll: isBroadcastAll, deliveredCount, code: roomCode, missionSlug: rawRoom.missionSlug || cleanMission, room: serializeBuildersRoom(rawRoom), invite });
            }

            // inviteKind === 'campfire'
            const cleanCode = String(body.code || '').trim().toUpperCase();
            if (!cleanCode || cleanCode.length > 12) {
                return res.status(400).json({
                    ok: false,
                    code: 'INVALID_CAMPFIRE_CODE',
                    error: 'A valid Campfire invite code is required.'
                });
            }
            const cfRow = await dbGet(
                db,
                `SELECT id, invite_code, preset_name, status FROM koinonia_campfires
                 WHERE UPPER(invite_code) = ? AND status IN ('active', 'pending_steward', 'needs_steward')
                 LIMIT 1`,
                [cleanCode]
            ).catch(() => null);
            if (!cfRow) {
                return res.status(404).json({
                    ok: false,
                    code: 'CAMPFIRE_NOT_FOUND',
                    error: 'Active Campfire invite code not found.'
                });
            }

            if (isBroadcastAll) return res.status(400).json({ ok: false, code: 'INVALID_TARGET_PEER', error: 'Please select a specific friend to invite to your Campfire.' });
            const invite = pushLiveInboxNotification(app.locals, targetActorKey, { kind: 'campfire_invite', fromActorKey: info.actorKey, fromName: senderName, fromAvatar: senderAvatar, code: String(cfRow.invite_code), emote: 'fire', emoteEmoji: '🔥', label: `Join my Campfire: ${String(cfRow.preset_name || 'Campfire').slice(0, 32)} (${cfRow.invite_code})` });
            if (invite) presenceSseHub.pushInboxEvent(targetActorKey, invite, getLiveInboxSnapshot(app.locals, targetActorKey).unreadNotificationsCount);
            return res.status(200).json({
                ok: true,
                inviteKind: 'campfire',
                code: String(cfRow.invite_code),
                invite
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /peer-invite failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to send peer invite.' });
        }
    });

    // -----------------------------------------------------------------------
    // v193 — POST /api/koinonia/public/inbox/ack — Mark Received Greetings/Invites Read
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/public/inbox/ack', requirePublicBetaAccess, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info) {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const result = ackLiveInboxNotifications(app.locals, info.actorKey, {
                ids: Array.isArray(body.ids) ? body.ids : null,
                all: Boolean(body.all)
            });
            return res.status(200).json({
                ok: true,
                markedCount: result.markedCount,
                unreadNotificationsCount: result.unreadNotificationsCount,
                incomingNotifications: result.incomingNotifications
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /inbox/ack failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to acknowledge notifications.' });
        }
    });

    // -----------------------------------------------------------------------
    // GET /api/koinonia/public/places — Safe Read-Only Landmarks Projection
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/public/places', requirePublicBetaAccess, async (_req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const rows = await dbAll(
                db,
                `SELECT slug, name, district_type, icon, description, unlock_hint, map_x, map_z, accent_color, sort_order
                 FROM koinonia_places
                 WHERE is_active = 1
                 ORDER BY sort_order ASC, id ASC`
            ).catch(() => []);

            const places = rows.map((r) => ({
                slug: String(r.slug || ''),
                name: String(r.name || ''),
                districtType: String(r.district_type || 'custom'),
                icon: String(r.icon || '✨'),
                description: String(r.description || ''),
                unlockHint: String(r.unlock_hint || ''),
                mapX: Number(r.map_x) || 0,
                mapZ: Number(r.map_z) || 0,
                accentColor: String(r.accent_color || '#EA580C')
            }));

            return res.status(200).json({
                ok: true,
                places,
                demoCatalog: {
                    hoops: { slug: 'free-throw-hoops', label: 'Free-Throw Hoops' },
                    stories: ['good_samaritan', 'lost_sheep', 'prodigal_son', 'noahs_ark', 'red_sea', 'daniel_lions', 'david_goliath'],
                    alphaSessions: [1, 2]
                }
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] GET /places failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load public landmarks.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/koinonia/public/logout — Revoke Guest Session & Clear Cookie
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/public/logout', requirePublicBetaAccess, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const rawToken = getGuestCookieToken(req);
            if (rawToken) {
                const tokenHash = hashGuestToken(rawToken);
                const row = await dbGet(db, `SELECT guest_id FROM koinonia_guest_sessions WHERE token_hash = ?`, [tokenHash]).catch(() => null);
                await dbRun(
                    db,
                    `UPDATE koinonia_guest_sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE token_hash = ?`,
                    [new Date().toISOString(), tokenHash]
                ).catch(() => {});
                if (row && row.guest_id) {
                    publicGuestPresence.delete(deriveOpaqueActorKey('guest', row.guest_id));
                }
            }
            clearGuestSessionCookie(req, res);
            return res.status(200).json({ ok: true, loggedOut: true });
        } catch (err) {
            clearGuestSessionCookie(req, res);
            return res.status(200).json({ ok: true, loggedOut: true });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/koinonia/public/merge — Atomic Guest->Portal Member Merge
    // Requires authenticated FOG member session (requireAuth) AND reads
    // `koinonia_guest_sid` STRICTLY from cookie (NEVER trusts client guest_id/email).
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/public/merge', requireAuth, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const youthId = req.auth && req.auth.youthId ? Number(req.auth.youthId) : null;
            if (!youthId) {
                return res.status(403).json({
                    ok: false,
                    error: 'A linked FOG member profile is required to merge guest progress.'
                });
            }

            const rawGuestToken = getGuestCookieToken(req);
            if (!rawGuestToken) {
                return res.status(200).json({
                    ok: true,
                    merged: false,
                    alreadyMerged: false
                });
            }

            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const keepGuestOutfit = body.keepGuestOutfit === true || body.keep_guest_outfit === true;

            const result = await mergeGuestIntoMember(db, {
                rawGuestToken,
                youthId,
                keepGuestOutfit,
                getManilaTime: getNowTs,
                logActivity,
                actorUsername: req.auth && req.auth.username
            });

            clearGuestSessionCookie(req, res);
            return res.status(200).json({
                ok: true,
                merged: Boolean(result.merged),
                alreadyMerged: Boolean(result.alreadyMerged),
                avatarMigrated: Boolean(result.avatarMigrated),
                hoopsBestScore: result.hoopsBestScore || 0,
                bestRescueScore: result.bestRescueScore || 0,
                storiesMerged: result.storiesMerged || [],
                badges: result.badges || [],
                campfiresMigrated: result.campfiresMigrated || 0,
                summitScoresMigrated: result.summitScoresMigrated || 0,
                isExploring: Boolean(result.isExploring),
                welcomeSent: Boolean(result.welcomeSent)
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /merge failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to merge guest progress right now.' });
        }
    });

    // =======================================================================
    // v188 — Daily Values Theme, Quests & Shared Community Goal Bar
    // =======================================================================
    function resolveActorKeyAndNumericCoopId(actor) {
        if (actor && actor.mode === 'member' && actor.auth && (actor.auth.youthId || actor.auth.userId)) {
            const rawId = Number(actor.auth.youthId || actor.auth.userId);
            return {
                actorKey: deriveOpaqueActorKey('member', rawId),
                actorType: 'member',
                coopId: rawId,
                displayName: formatSafeShortFirstName(
                    (actor.auth.member && actor.auth.member.name) || actor.auth.username || 'Friend',
                    'Friend'
                )
            };
        }
        if (actor && actor.mode === 'guest' && actor.guest) {
            const digest = crypto.createHash('sha256').update(String(actor.guest.id)).digest('hex').slice(0, 9);
            const negId = -1 * (parseInt(digest, 16) + 1);
            return {
                actorKey: actor.guest.actorKey,
                actorType: 'guest',
                coopId: negId,
                displayName: formatSafeShortFirstName(actor.guest.displayName, 'Guest')
            };
        }
        return null;
    }

    app.get('/api/koinonia/public/world-loop', requirePublicBetaAccess, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            const snapshot = await loadWorldLoopSnapshot(db, {
                actor: actor.mode === 'none' ? null : actor,
                actorKey: info ? info.actorKey : null
            });
            return res.status(200).json(snapshot);
        } catch (err) {
            console.error('[KOINONIA PUBLIC] GET /world-loop failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load daily world loop.' });
        }
    });

    app.post('/api/koinonia/public/world-loop/quest-claim', requirePublicBetaAccess, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info) {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            for (let i = 0; i < DISALLOWED_FREETEXT_FIELDS.length; i += 1) {
                const k = DISALLOWED_FREETEXT_FIELDS[i];
                if (Object.prototype.hasOwnProperty.call(body, k) && body[k] !== undefined && body[k] !== null && String(body[k]).trim() !== '') {
                    return res.status(400).json({ ok: false, code: 'FREE_TEXT_NOT_ALLOWED', error: 'Free-text fields are not allowed.' });
                }
            }
            const result = await claimDailyQuest(db, {
                actor,
                actorKey: info.actorKey,
                questId: body.questId || body.quest_id,
                choiceKey: body.choiceKey || body.choice_key || null
            });
            return res.status(result.status || (result.ok ? 200 : 400)).json(result);
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /world-loop/quest-claim failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to claim daily quest.' });
        }
    });

    // =======================================================================
    // v188 — Summit Trials 3D Speedrun Completion & Leaderboard
    // =======================================================================
    app.post('/api/koinonia/public/summit/complete', requirePublicBetaAccess, requirePublicFeature('summit_trials'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info) {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const result = await recordSummitCompletion(db, {
                actor,
                actorKey: info.actorKey,
                courseSlug: body.courseSlug || body.course_slug || body.course,
                tier: body.tier || 'casual',
                elapsedMs: body.elapsedMs !== undefined ? body.elapsedMs : body.elapsed_ms,
                falls: body.falls !== undefined ? body.falls : (body.fallsCount || 0)
            });
            return res.status(result.status || (result.ok ? 200 : 400)).json(result);
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /summit/complete failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to save Summit Trials run.' });
        }
    });

    app.get('/api/koinonia/public/summit/leaderboard', requirePublicBetaAccess, requirePublicFeature('summit_trials'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const courseSlug = String(req.query.course || req.query.courseSlug || 'sky-ridge-run').trim();
            const tier = String(req.query.tier || 'casual').trim().toLowerCase();
            const result = await getSummitLeaderboard(db, { courseSlug, tier, limit: 15 });
            return res.status(result.status || (result.ok ? 200 : 400)).json(result);
        } catch (err) {
            console.error('[KOINONIA PUBLIC] GET /summit/leaderboard failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Summit Trials leaderboard.' });
        }
    });

    // =======================================================================
    // v188 / v191 — Public Sports Fest Stadium API (Hoops + Penalty Kick + Volley Rally + Sprint Relay)
    // =======================================================================
    app.get('/api/koinonia/public/sports/overview', requirePublicBetaAccess, requirePublicFeature('sports_fest'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const personalBests = await getActorSportsFestBests(db, actor);
            return res.status(200).json({
                ok: true,
                sports: SPORTS_FEST_GAMES,
                personalBests,
                pastoralNote: 'Sports Fest Stadium celebrates fun, teamwork, and sportsmanship — never a holiness score.'
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] GET /sports/overview failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Sports Fest overview.' });
        }
    });

    app.post('/api/koinonia/public/sports/score', requirePublicBetaAccess, requirePublicFeature('sports_fest'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info) {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            for (let i = 0; i < DISALLOWED_FREETEXT_FIELDS.length; i += 1) {
                const badKey = DISALLOWED_FREETEXT_FIELDS[i];
                if (Object.prototype.hasOwnProperty.call(body, badKey) && body[badKey] !== undefined && body[badKey] !== null && String(body[badKey]).trim() !== '') {
                    return res.status(400).json({ ok: false, code: 'FREE_TEXT_NOT_ALLOWED', error: 'Free-text fields are not allowed.' });
                }
            }

            const rawSport = body.sportSlug !== undefined ? body.sportSlug : (body.sport !== undefined ? body.sport : body.gameSlug);
            const normalizedSport = rawSport !== undefined && rawSport !== null && String(rawSport).trim() !== ''
                ? normalizeSportsFestSlug(rawSport)
                : 'hoops';
            if (!normalizedSport) {
                return res.status(400).json({ ok: false, code: 'INVALID_SPORT', error: 'Unknown Sports Fest game.' });
            }

            // v191/v249 Phase 4A+ sports: penalty-kick, volley-rally, sprint-relay, pickleball, beach-tennis, basketball-3v3
            if (normalizedSport !== 'hoops') {
                const result = await recordSportsFestScore(db, {
                    actor,
                    actorKey: info.actorKey,
                    sportSlug: normalizedSport,
                    score: body.score,
                    elapsedMs: body.elapsedMs !== undefined ? body.elapsedMs : body.elapsed_ms
                });
                if (result && result.ok && normalizedSport === 'basketball-3v3' && actor.mode === 'member' && actor.auth && actor.auth.youthId) {
                    const youthId = Number(actor.auth.youthId);
                    const todayKey = getManilaDateKey();
                    const capKey = `${youthId}:${todayKey}`;
                    const sparkMap = (mountKoinoniaPublicRoutes._bballSparkMapsByDb = mountKoinoniaPublicRoutes._bballSparkMapsByDb || new WeakMap());
                    let dbSparkMap = sparkMap.get(db);
                    if (!dbSparkMap) {
                        dbSparkMap = new Map();
                        sparkMap.set(db, dbSparkMap);
                    }
                    if (dbSparkMap.size > 500) {
                        for (const k of dbSparkMap.keys()) {
                            if (!k.endsWith(`:${todayKey}`)) dbSparkMap.delete(k);
                        }
                    }
                    const rewardedBefore = Number(dbSparkMap.get(capKey)) || 0;
                    const dailyCap = 5;
                    const sparksPerMatch = 5;
                    let sparksAwarded = 0;
                    if (rewardedBefore < dailyCap) {
                        const profRow = await dbGet(db, `SELECT ember_sparks FROM ember_haven_profiles WHERE youth_id = ? LIMIT 1`, [youthId]).catch(() => null);
                        if (profRow) {
                            const nextSparks = (Number(profRow.ember_sparks) || 0) + sparksPerMatch;
                            await dbRun(
                                db,
                                `UPDATE ember_haven_profiles SET ember_sparks = ?, updated_at = ? WHERE youth_id = ?`,
                                [nextSparks, getNowTs(), youthId]
                            ).catch(() => {});
                            sparksAwarded = sparksPerMatch;
                            dbSparkMap.set(capKey, rewardedBefore + 1);
                        }
                    }
                    result.rewards = {
                        sparksAwarded,
                        dailyCap,
                        rewardedToday: rewardedBefore + (sparksAwarded > 0 ? 1 : 0),
                        remainingToday: Math.max(0, dailyCap - (rewardedBefore + (sparksAwarded > 0 ? 1 : 0)))
                    };
                }
                return res.status(result.status || (result.ok ? 200 : 400)).json(result);
            }

            // Backward-compatible Free-Throw Hoops validation & persistence
            const shotsMade = Math.floor(Number(body.shotsMade !== undefined ? body.shotsMade : body.shots_made));
            const maxStreak = Math.floor(Number(body.maxStreak !== undefined ? body.maxStreak : (body.max_streak || 0)));
            const score = Math.floor(Number(body.score));

            if (!Number.isInteger(shotsMade) || shotsMade < 0 || shotsMade > SPORTS_SHOTS_PER_ROUND) {
                return res.status(400).json({ ok: false, code: 'INVALID_SHOTS', error: 'shotsMade must be 0..10.' });
            }
            if (!Number.isInteger(maxStreak) || maxStreak < 0 || maxStreak > shotsMade) {
                return res.status(400).json({ ok: false, code: 'INVALID_STREAK', error: 'maxStreak is out of range.' });
            }
            const minScore = computeMinPlausibleHoopsScore(shotsMade);
            const maxScore = computeMaxPlausibleHoopsScore(shotsMade, maxStreak);
            if (!Number.isInteger(score) || score < minScore || score > maxScore) {
                return res.status(400).json({
                    ok: false,
                    code: 'IMPLAUSIBLE_SCORE',
                    error: `Score must be within plausible bounds (${minScore}..${maxScore}).`
                });
            }

            const medal = score >= 120 ? 'gold' : (score >= 80 ? 'silver' : 'bronze');
            const nowTs = getNowTs();
            const todayKey = getManilaDateKey();
            let personalBest = score;

            if (actor.mode === 'member' && actor.auth && actor.auth.youthId) {
                const youthId = Number(actor.auth.youthId);
                await dbRun(
                    db,
                    `INSERT INTO koinonia_sports_scores (
                        youth_id, game_slug, mode, score, shots_made, shots_total,
                        max_streak, challenge_id, play_date, sparks_awarded, created_at
                    ) VALUES (?, 'free-throw-hoops', 'solo', ?, ?, 10, ?, NULL, ?, 0, ?)`,
                    [youthId, score, shotsMade, maxStreak, todayKey, nowTs]
                );
                const bestRow = await dbGet(
                    db,
                    `SELECT COALESCE(MAX(score), 0) AS best FROM koinonia_sports_scores WHERE youth_id = ? AND game_slug = 'free-throw-hoops'`,
                    [youthId]
                );
                personalBest = Math.max(score, Number(bestRow && bestRow.best) || 0);
            } else if (actor.mode === 'guest' && actor.guest) {
                const nextProg = {
                    ...actor.guest.progress,
                    hoopsBestScore: Math.max(actor.guest.progress.hoopsBestScore || 0, score),
                    hoopsRoundsPlayed: Math.min(5000, (actor.guest.progress.hoopsRoundsPlayed || 0) + 1),
                    gamesCompleted: Math.min(5000, (actor.guest.progress.gamesCompleted || 0) + 1)
                };
                personalBest = nextProg.hoopsBestScore;
                await dbRun(
                    db,
                    `UPDATE koinonia_guests SET progress_json = ?, last_seen_at = ? WHERE id = ?`,
                    [JSON.stringify(nextProg), new Date().toISOString(), actor.guest.id]
                );
            }

            await upsertSportsFestBest(db, {
                actor,
                sportSlug: 'hoops',
                score: personalBest,
                elapsedMs: null,
                medal
            }).catch(() => {});

            await grantMasteryBadge(db, actor, 'hoops-sharp').catch(() => {});
            const communityGoal = await contributeToCommunityGoal(db, {
                points: 10,
                actorKey: info.actorKey
            });

            return res.status(200).json({
                ok: true,
                sportSlug: 'hoops',
                score,
                shotsMade,
                maxStreak,
                medal,
                personalBest,
                lanternsAdded: 10,
                communityGoal,
                pastoralNote: 'Hoops medals celebrate fun and friendship — never a holiness score.'
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /sports/score failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to save Sports Fest score.' });
        }
    });

    app.get('/api/koinonia/public/sports/leaderboard', requirePublicBetaAccess, requirePublicFeature('sports_fest'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const rawSport = req.query.sport || req.query.sportSlug || req.query.game;
            const normalizedSport = rawSport !== undefined && rawSport !== null && String(rawSport).trim() !== ''
                ? normalizeSportsFestSlug(rawSport)
                : 'hoops';
            if (!normalizedSport) {
                return res.status(400).json({ ok: false, code: 'INVALID_SPORT', error: 'Unknown Sports Fest game.' });
            }

            if (normalizedSport !== 'hoops') {
                const board = await getSportsFestLeaderboard(db, { sportSlug: normalizedSport, limit: 15 });
                return res.status(board.status || (board.ok ? 200 : 400)).json(board);
            }

            const [memberRows, guestRows] = await Promise.all([
                dbAll(
                    db,
                    `SELECT s.youth_id, MAX(s.score) AS best_score, y.name AS member_name
                     FROM koinonia_sports_scores s
                     JOIN youth y ON y.id = s.youth_id
                     LEFT JOIN koinonia_preferences p ON p.youth_id = s.youth_id
                     WHERE s.game_slug = 'free-throw-hoops'
                       AND COALESCE(p.incognito_mode, 0) = 0
                     GROUP BY s.youth_id
                     ORDER BY best_score DESC
                     LIMIT 25`
                ).catch(() => []),
                dbAll(
                    db,
                    `SELECT id, display_name, avatar_json, progress_json
                     FROM koinonia_guests
                     WHERE is_active = 1 AND merged_to_youth_id IS NULL
                     ORDER BY last_seen_at DESC
                     LIMIT 100`
                ).catch(() => [])
            ]);

            const hoopsAvatarMap = await batchHydrateLeaderboardAvatars(
                db,
                memberRows.map((r) => r.youth_id)
            ).catch(() => new Map());

            const combined = [];
            for (let i = 0; i < memberRows.length; i += 1) {
                const r = memberRows[i];
                const best = Number(r.best_score) || 0;
                if (best <= 0) continue;
                combined.push({
                    actorKey: deriveOpaqueActorKey('member', r.youth_id),
                    actorType: 'member',
                    displayName: formatSafeShortFirstName(r.member_name, 'Friend'),
                    bestScore: best,
                    medal: best >= 120 ? 'gold' : (best >= 80 ? 'silver' : 'bronze'),
                    avatar: hoopsAvatarMap.get(Number(r.youth_id)) || null
                });
            }
            for (let i = 0; i < guestRows.length; i += 1) {
                const g = guestRows[i];
                const prog = parseSafeProgressJson(g.progress_json);
                if (prog.hoopsBestScore <= 0) continue;
                let gAvRaw = null;
                try { gAvRaw = g.avatar_json ? JSON.parse(g.avatar_json) : null; } catch (_e) {}
                const gAv = sanitizeAvatarConfig(gAvRaw, { strict: false });
                combined.push({
                    actorKey: deriveOpaqueActorKey('guest', g.id),
                    actorType: 'guest',
                    displayName: formatSafeShortFirstName(g.display_name, 'Guest'),
                    bestScore: prog.hoopsBestScore,
                    medal: prog.hoopsBestScore >= 120 ? 'gold' : (prog.hoopsBestScore >= 80 ? 'silver' : 'bronze'),
                    avatar: {
                        robeColor: gAv.robeColor,
                        hairStyle: gAv.hairStyle,
                        hairColor: gAv.hairColor,
                        skinTone: gAv.skinTone,
                        headwear: 'none',
                        regaliaIds: []
                    }
                });
            }

            combined.sort((a, b) => b.bestScore - a.bestScore);
            const entries = combined.slice(0, 15).map((item, idx) => ({
                rank: idx + 1,
                ...item
            }));

            return res.status(200).json({
                ok: true,
                sportSlug: 'hoops',
                gameSlug: 'free-throw-hoops',
                entries
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] GET /sports/leaderboard failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Sports Fest leaderboard.' });
        }
    });

    // =======================================================================
    // v191 — Phase 4B Torchbearers Live Stage & Real-Life VIP Pass Bridge
    // Strictly safe public event metadata (ZERO attendee lists, ZERO internal notes, ZERO PII)
    // =======================================================================
    function computeCountdownSeconds(eventDateStr, timeStartStr) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(eventDateStr || ''))) return 0;
        let hour = 15;
        let minute = 0;
        const m = String(timeStartStr || '').match(/(\d{1,2}):(\d{2})/);
        if (m) {
            hour = Math.max(0, Math.min(23, Number(m[1])));
            minute = Math.max(0, Math.min(59, Number(m[2])));
        }
        const isoManila = `${eventDateStr}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+08:00`;
        const targetMs = Date.parse(isoManila);
        if (!Number.isFinite(targetMs)) return 0;
        return Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
    }

    function deriveSafeCategoryTag(titleStr, rawCat) {
        const cleanCat = String(rawCat || '').trim();
        if (cleanCat) return cleanCat.slice(0, 32);
        const low = String(titleStr || '').toLowerCase();
        if (/sports|hoops|futsal|volley|athletics/.test(low)) return 'Sports Fest';
        if (/alpha/.test(low)) return 'Alpha Youth';
        if (/worship|acoustic|concert|jam/.test(low)) return 'Live Music & Fellowship';
        if (/outreach|serve|mission/.test(low)) return 'Community Outreach';
        return 'Torchbearers Gathering';
    }

    app.get('/api/koinonia/public/live-stage', requirePublicBetaAccess, requirePublicFeature('live_stage'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext }).catch(() => ({ mode: 'none' }));
            const signedInYouthId = actor.mode === 'member' && actor.auth && actor.auth.youthId
                ? Number(actor.auth.youthId)
                : null;

            const today = getManilaDateKey();
            const cols = await dbAll(db, `PRAGMA table_info(events)`).catch(() => []);
            const colSet = new Set((cols || []).map((c) => String(c && c.name || '')));

            const selectParts = ['id', 'name', 'event_date'];
            if (colSet.has('time_start')) selectParts.push('time_start');
            if (colSet.has('venue')) selectParts.push('venue');
            if (colSet.has('site_other')) selectParts.push('site_other');
            if (colSet.has('prereg_title')) selectParts.push('prereg_title');
            if (colSet.has('prereg_subtitle')) selectParts.push('prereg_subtitle');
            if (colSet.has('description')) selectParts.push('description');
            if (colSet.has('category')) selectParts.push('category');

            let rows = [];
            if (colSet.has('event_date') && colSet.has('name')) {
                rows = await dbAll(
                    db,
                    `SELECT ${selectParts.join(', ')}
                     FROM events
                     WHERE event_date >= ?
                     ORDER BY event_date ASC, id ASC
                     LIMIT 6`,
                    [today]
                ).catch(() => []);
            }

            let preRegSet = new Set();
            if (signedInYouthId && rows.length > 0) {
                const preRegTable = await dbGet(db, `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'pre_registrations'`).catch(() => null);
                if (preRegTable) {
                    const prRows = await dbAll(
                        db,
                        `SELECT event_id FROM pre_registrations WHERE youth_id = ?`,
                        [signedInYouthId]
                    ).catch(() => []);
                    preRegSet = new Set((prRows || []).map((r) => Number(r.event_id)));
                }
            }

            const events = rows.map((ev, idx) => {
                const id = Number(ev.id);
                const title = String(ev.prereg_title || ev.name || 'Torchbearers Gathering').replace(/[<>]/g, '').trim().slice(0, 96);
                const eventDate = String(ev.event_date || '').trim().slice(0, 24);
                const eventTime = ev.time_start ? String(ev.time_start).trim().slice(0, 24) : '3:00 PM';
                const locationLabel = String(ev.venue || ev.site_other || 'Fire Of God Ministries · Cebu City').replace(/[<>]/g, '').trim().slice(0, 80);
                const rawDesc = String(ev.prereg_subtitle || ev.description || 'Come hang out with real Torchbearers friends — music, games, warm hospitality, and zero pressure!').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
                const descriptionShort = rawDesc.slice(0, 180);
                const item = {
                    id,
                    title,
                    eventDate,
                    eventTime,
                    locationLabel,
                    categoryTag: deriveSafeCategoryTag(title, ev.category),
                    descriptionShort,
                    countdownSeconds: computeCountdownSeconds(eventDate, eventTime),
                    isFeatured: idx === 0
                };
                if (signedInYouthId) {
                    item.isPreRegistered = preRegSet.has(id);
                }
                return item;
            });

            const hasLiveEvents = events.length > 0;
            const fallbackCard = {
                id: null,
                title: 'Weekly Torchbearers Gathering · Cebu City',
                eventDate: '',
                eventTime: 'Saturdays · 3:00 PM',
                locationLabel: 'Fire of God Ministries · Cebu City',
                categoryTag: 'Weekly Gathering',
                descriptionShort: 'Fun group games, acoustic/live music, snacks, and real friendships — friendly for newcomers and parents, with zero pressure.',
                countdownSeconds: 0,
                isFeatured: true,
                isFallback: true
            };

            return res.status(200).json({
                ok: true,
                hasUpcomingEvents: hasLiveEvents,
                featuredEvent: hasLiveEvents ? events[0] : fallbackCard,
                events: hasLiveEvents ? events : [fallbackCard],
                viewerMode: actor.mode,
                aboutTorchbearers: {
                    title: 'Torchbearers Youth · Fire of God Ministries',
                    identity: 'Torchbearers Youth is the youth ministry of Fire of God Ministries — a positive Catholic Charismatic youth community in Cebu City, Philippines & partner communities, built around genuine friendships, teamwork, music, sports, service, and joyful faith.',
                    facebookUrl: 'https://www.facebook.com/fireofgodministriesccc',
                    facebookLabel: 'Visit Fire of God Ministries on Facebook →',
                    facebookPrompt: 'Want to see our community photos, gatherings, and updates? Visit Fire of God Ministries on Facebook →'
                }
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] GET /live-stage failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Live Stage schedule.' });
        }
    });

    app.post('/api/koinonia/public/live-stage/:id/preregister', requirePublicBetaAccess, requireAuth, requirePublicFeature('live_stage'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const youthId = req.auth && req.auth.youthId ? Number(req.auth.youthId) : null;
            if (!youthId) {
                return res.status(403).json({ ok: false, error: 'A linked member profile is required to RSVP.' });
            }
            const eventId = Number(req.params.id);
            if (!Number.isInteger(eventId) || eventId <= 0) {
                return res.status(400).json({ ok: false, error: 'Valid event ID required.' });
            }
            const eventRow = await dbGet(db, `SELECT id, name FROM events WHERE id = ?`, [eventId]);
            if (!eventRow) {
                return res.status(404).json({ ok: false, error: 'Event not found.' });
            }
            const youthRow = await dbGet(db, `SELECT id, qr_code, affiliation_type, home_community_name, home_site_id, home_site_other FROM youth WHERE id = ?`, [youthId]).catch(() => null);
            await dbRun(
                db,
                `INSERT OR IGNORE INTO pre_registrations (event_id, youth_id, created_at) VALUES (?, ?, ?)`,
                [eventId, youthId, getNowTs()]
            );
            return res.status(200).json({
                ok: true,
                eventId,
                isPreRegistered: true,
                qrAvailable: Boolean(youthRow && youthRow.qr_code)
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /live-stage/:id/preregister failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to complete event pre-registration.' });
        }
    });

    // =======================================================================
    // v243 — GOAL 4: Public Guest Quick Event Pre-Registration (Stay in Koinonia!)
    // Saves directly into Portal `pre_registrations` with duplicate guard,
    // zero password / zero forced account creation, zero PII leaked in response.
    // =======================================================================
    app.post('/api/koinonia/public/events/:eventId/preregister', requirePublicBetaAccess, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const ipKey = getClientIpKey(req);
            const rateCheck = publicQuickPreRegLimiter.check(ipKey);
            if (!rateCheck || !rateCheck.allowed) {
                return res.status(429).json({
                    ok: false,
                    code: 'RATE_LIMITED',
                    error: 'Too many pre-registration attempts. Please wait a few minutes and try again.'
                });
            }

            const eventId = Number(req.params.eventId);
            if (!Number.isInteger(eventId) || eventId <= 0) {
                return res.status(400).json({ ok: false, code: 'INVALID_EVENT_ID', error: 'Valid event ID is required.' });
            }
            const eventRow = await dbGet(db, `SELECT id, name, event_date FROM events WHERE id = ?`, [eventId]);
            if (!eventRow) {
                return res.status(404).json({ ok: false, code: 'EVENT_NOT_FOUND', error: 'Event not found.' });
            }

            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            const fullName = String(body.fullName !== undefined ? body.fullName : (body.full_name !== undefined ? body.full_name : '')).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
            if (fullName.length < 2 || fullName.length > 100) {
                return res.status(400).json({
                    ok: false,
                    code: 'FULL_NAME_REQUIRED',
                    error: 'Please enter your full name (2–100 characters).'
                });
            }

            const rawStatus = String(
                body.communityStatus !== undefined
                    ? body.communityStatus
                    : (body.affiliation_type !== undefined ? body.affiliation_type : '')
            ).trim().toLowerCase();
            const allowedStatuses = new Set(['fog_member', 'exploring', 'guest_other_community']);
            if (!allowedStatuses.has(rawStatus)) {
                return res.status(400).json({
                    ok: false,
                    code: 'INVALID_COMMUNITY_STATUS',
                    error: 'Please choose your Community Status.'
                });
            }

            const rawHomeCommunity = String(
                body.homeCommunity !== undefined
                    ? body.homeCommunity
                    : (body.home_community_name !== undefined ? body.home_community_name : '')
            ).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
            if (rawStatus === 'guest_other_community' && rawHomeCommunity.length < 2) {
                return res.status(400).json({
                    ok: false,
                    code: 'HOME_COMMUNITY_REQUIRED',
                    error: 'Please enter your Home Community / Organization.'
                });
            }
            const homeCommunity = rawStatus === 'guest_other_community' ? rawHomeCommunity : null;
            const rawContact = String(body.contact !== undefined ? body.contact : (body.guest_contact !== undefined ? body.guest_contact : '')).replace(/[<>]/g, '').trim().slice(0, 120);
            const contact = rawContact || null;

            // Ensure additive nullable columns exist on pre_registrations (zero new tables!)
            const existingCols = await dbAll(db, `PRAGMA table_info(pre_registrations)`).catch(() => []);
            const colNames = new Set((existingCols || []).map((c) => c && c.name));
            const ensureCol = async (colName, colDef) => {
                if (!colNames.has(colName)) {
                    await dbRun(db, `ALTER TABLE pre_registrations ADD COLUMN ${colName} ${colDef}`).catch(() => {});
                    colNames.add(colName);
                }
            };
            await ensureCol('affiliation_at_registration', 'TEXT');
            await ensureCol('home_community_at_registration', 'TEXT');
            await ensureCol('guest_full_name', 'TEXT');
            await ensureCol('guest_contact', 'TEXT');

            // Duplicate guard: event_id + case-insensitive trimmed full_name
            const dupRow = await dbGet(
                db,
                `SELECT pr.id
                 FROM pre_registrations pr
                 LEFT JOIN youth y ON y.id = pr.youth_id
                 WHERE pr.event_id = ?
                   AND (
                       LOWER(TRIM(COALESCE(pr.guest_full_name, ''))) = LOWER(TRIM(?))
                       OR LOWER(TRIM(COALESCE(y.name, ''))) = LOWER(TRIM(?))
                   )
                 LIMIT 1`,
                [eventId, fullName, fullName]
            );
            if (dupRow) {
                return res.status(200).json({
                    ok: true,
                    eventId,
                    preRegistered: true,
                    alreadyPreRegistered: true,
                    message: "🎉 You're on the list! Just share your name at check-in."
                });
            }

            await dbRun(
                db,
                `INSERT INTO pre_registrations (
                    event_id, youth_id, created_at,
                    affiliation_at_registration, home_community_at_registration,
                    guest_full_name, guest_contact
                ) VALUES (?, NULL, ?, ?, ?, ?, ?)`,
                [eventId, getNowTs(), rawStatus, homeCommunity, fullName, contact]
            );

            return res.status(201).json({
                ok: true,
                eventId,
                preRegistered: true,
                alreadyPreRegistered: false,
                message: "🎉 You're on the list! Just share your name at check-in."
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /events/:eventId/preregister failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to complete quick pre-registration right now.' });
        }
    });

    // =======================================================================
    // v188 — Public Builders Bay 2–4P Co-Op Squad Routes (Guests + Members)
    // =======================================================================
    app.get('/api/koinonia/public/coop/callouts', requirePublicBetaAccess, (_req, res) => {
        setPublicNoStoreHeaders(res);
        return res.status(200).json({ ok: true, callouts: PUBLIC_COOP_CALLOUTS });
    });

    app.post('/api/koinonia/public/coop/rooms', requirePublicBetaAccess, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            if (!coopManager) {
                return res.status(503).json({ ok: false, error: 'Builders Bay Co-Op is temporarily unavailable.' });
            }
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info) {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }
            const created = coopManager.createRoom({
                youthId: info.coopId,
                displayName: info.displayName,
                firstName: info.displayName,
                lanternLevel: 1,
                dateKey: getManilaDateKey(),
                actorKey: info.actorKey,
                actorType: info.actorType,
                publicBuildersMode: true
            });
            if (!created.ok) {
                return res.status(created.status || 400).json({ ok: false, code: created.code, error: created.error });
            }
            const rawRoom = coopManager.getRoom(created.code);
            return res.status(201).json({
                ok: true,
                code: created.code,
                shareUrl: `https://koinonia.fogmin.site/?join=${created.code}`,
                room: serializePublicRoom(rawRoom)
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /coop/rooms failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to create Builders Bay room.' });
        }
    });

    app.post('/api/koinonia/public/coop/rooms/:code/join', requirePublicBetaAccess, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            if (!coopManager) {
                return res.status(503).json({ ok: false, error: 'Builders Bay Co-Op is temporarily unavailable.' });
            }
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info) {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }
            const joined = coopManager.joinRoom({
                code: req.params.code,
                youthId: info.coopId,
                displayName: info.displayName,
                firstName: info.displayName,
                lanternLevel: 1,
                actorKey: info.actorKey,
                actorType: info.actorType
            });
            if (!joined.ok) {
                return res.status(joined.status || 400).json({ ok: false, code: joined.code, error: joined.error });
            }
            const rawRoom = coopManager.getRoom(req.params.code);
            return res.status(200).json({
                ok: true,
                alreadyJoined: Boolean(joined.alreadyJoined),
                room: serializePublicRoom(rawRoom)
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /coop/rooms/:code/join failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to join Builders Bay room.' });
        }
    });

    app.post('/api/koinonia/public/coop/rooms/:code/leave', requirePublicBetaAccess, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            if (!coopManager) return res.status(503).json({ ok: false, error: 'Builders Bay Co-Op unavailable.' });
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info) return res.status(401).json({ ok: false, error: 'Active session required.' });
            const left = coopManager.leaveRoom({ code: req.params.code, youthId: info.coopId });
            return res.status(left.status || (left.ok ? 200 : 400)).json({
                ok: Boolean(left.ok),
                closed: Boolean(left.closed)
            });
        } catch (err) {
            return res.status(500).json({ ok: false, error: 'Unable to leave Builders Bay room.' });
        }
    });

    app.post('/api/koinonia/public/coop/rooms/:code/start', requirePublicBetaAccess, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            if (!coopManager) return res.status(503).json({ ok: false, error: 'Builders Bay Co-Op unavailable.' });
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info) return res.status(401).json({ ok: false, error: 'Active session required.' });
            const started = coopManager.startRoom({ code: req.params.code, youthId: info.coopId });
            if (!started.ok) {
                return res.status(started.status || 400).json({ ok: false, code: started.code, error: started.error });
            }
            const rawRoom = coopManager.getRoom(req.params.code);
            return res.status(200).json({ ok: true, room: serializePublicRoom(rawRoom) });
        } catch (err) {
            return res.status(500).json({ ok: false, error: 'Unable to start Builders Bay room.' });
        }
    });

    app.get('/api/koinonia/public/coop/rooms/:code/stream', requirePublicBetaAccess, async (req, res) => {
        try {
            if (!coopManager) {
                setPublicNoStoreHeaders(res);
                return res.status(503).json({ ok: false, error: 'Builders Bay Co-Op unavailable.' });
            }
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info) {
                setPublicNoStoreHeaders(res);
                return res.status(401).json({ ok: false, error: 'Active session required.' });
            }
            const attached = coopManager.attachStream({
                code: req.params.code,
                youthId: info.coopId,
                req,
                res
            });
            if (!attached.ok) {
                setPublicNoStoreHeaders(res);
                return res.status(attached.status || 403).json({ ok: false, code: attached.code, error: attached.error });
            }
            return undefined;
        } catch (err) {
            if (!res.headersSent) {
                setPublicNoStoreHeaders(res);
                return res.status(500).json({ ok: false, error: 'Unable to open Builders Bay live stream.' });
            }
            return undefined;
        }
    });

    app.post('/api/koinonia/public/coop/rooms/:code/callout', requirePublicBetaAccess, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            if (!coopManager) return res.status(503).json({ ok: false, error: 'Builders Bay Co-Op unavailable.' });
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info) return res.status(401).json({ ok: false, error: 'Active session required.' });

            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            for (let i = 0; i < DISALLOWED_FREETEXT_FIELDS.length; i += 1) {
                const badKey = DISALLOWED_FREETEXT_FIELDS[i];
                if (Object.prototype.hasOwnProperty.call(body, badKey) && body[badKey] !== undefined && body[badKey] !== null && String(body[badKey]).trim() !== '') {
                    return res.status(400).json({
                        ok: false,
                        code: 'FREE_TEXT_NOT_ALLOWED',
                        error: 'Builders Bay squads use safe preset callouts only — free-text chat is disabled.'
                    });
                }
            }

            const calloutKey = body.calloutKey !== undefined ? body.calloutKey : (body.callout || body.preset);
            const sent = coopManager.sendPublicCallout({
                code: req.params.code,
                youthId: info.coopId,
                calloutKey
            });
            if (!sent.ok) {
                return res.status(sent.status || 400).json({ ok: false, code: sent.code, error: sent.error });
            }
            return res.status(200).json(sent);
        } catch (err) {
            return res.status(500).json({ ok: false, error: 'Unable to send Builders Bay callout.' });
        }
    });

    app.post('/api/koinonia/public/coop/rooms/:code/complete', requirePublicBetaAccess, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            if (!coopManager) return res.status(503).json({ ok: false, error: 'Builders Bay Co-Op unavailable.' });
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info) return res.status(401).json({ ok: false, error: 'Active session required.' });

            const room = coopManager.getRoom(req.params.code);
            if (!room || !room.players.has(info.coopId)) {
                return res.status(403).json({ ok: false, code: 'NOT_ROOM_MEMBER', error: 'Join this Builders Bay room first.' });
            }
            coopManager.markRoomFinished(room);
            await grantMasteryBadge(db, actor, 'harbor-builder').catch(() => {});
            const communityGoal = await contributeToCommunityGoal(db, {
                points: 15,
                actorKey: info.actorKey
            });

            return res.status(200).json({
                ok: true,
                badgeUnlocked: 'harbor-builder',
                lanternsAdded: 15,
                communityGoal,
                room: serializePublicRoom(room)
            });
        } catch (err) {
            return res.status(500).json({ ok: false, error: 'Unable to complete Builders Bay run.' });
        }
    });

    // =======================================================================
    // v190 — Phase 3 Builders Bay 2–4P Co-Op Teamwork Missions API
    // =======================================================================
    function hasForbiddenFreeText(body) {
        if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
        const fields = [
            ...DISALLOWED_FREETEXT_FIELDS,
            'freeText', 'free_text', 'customMessage', 'custom_message'
        ];
        for (let i = 0; i < fields.length; i += 1) {
            const k = fields[i];
            if (Object.prototype.hasOwnProperty.call(body, k) && body[k] !== undefined && body[k] !== null && String(body[k]).trim() !== '') {
                return true;
            }
        }
        return false;
    }

    app.get('/api/koinonia/public/builders/missions', requirePublicBetaAccess, requirePublicFeature('builders_bay'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const personalBests = await getActorBuildersBests(db, actor);
            return res.status(200).json({
                ok: true,
                missions: BUILDERS_BAY_MISSIONS,
                callouts: BUILDERS_BAY_CALLOUTS,
                personalBests,
                pastoralNote: 'Builders Bay celebrates teamwork, encouragement, and mastery — never a holiness score.'
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] GET /builders/missions failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Builders Bay missions.' });
        }
    });

    app.post('/api/koinonia/public/builders/rooms', requirePublicBetaAccess, requirePublicFeature('builders_bay'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            if (!coopManager) {
                return res.status(503).json({ ok: false, error: 'Builders Bay Co-Op is temporarily unavailable.' });
            }
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info) {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            if (hasForbiddenFreeText(body)) {
                return res.status(400).json({
                    ok: false,
                    code: 'FREE_TEXT_FORBIDDEN',
                    error: 'Free-text fields are not allowed in Builders Bay rooms.'
                });
            }
            const rawMission = String(body.missionSlug || body.mission || 'bridge-crossing').trim();
            if (!Object.prototype.hasOwnProperty.call(BUILDERS_BAY_MISSION_BY_SLUG, rawMission)) {
                return res.status(400).json({ ok: false, code: 'INVALID_MISSION', error: 'Unknown Builders Bay mission.' });
            }
            const actorAvatar = actor.mode === 'guest' && actor.guest
                ? actor.guest.avatar
                : (actor.mode === 'member' ? (await loadSafeMemberPublicProfile(actor.auth)).avatar : null);

            const created = coopManager.createRoom({
                youthId: info.coopId,
                displayName: info.displayName,
                firstName: info.displayName,
                lanternLevel: 1,
                dateKey: getManilaDateKey(),
                actorKey: info.actorKey,
                actorType: info.actorType,
                avatar: actorAvatar,
                publicBuildersMode: true,
                roomType: 'builders_bay',
                missionSlug: rawMission
            });
            if (!created.ok) {
                return res.status(created.status || 400).json({ ok: false, code: created.code, error: created.error });
            }
            const rawRoom = coopManager.getRoom(created.code);
            return res.status(201).json({
                ok: true,
                code: created.code,
                missionSlug: rawMission,
                shareUrl: `https://koinonia.fogmin.site/?join=${created.code}`,
                room: serializeBuildersRoom(rawRoom)
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /builders/rooms failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to create Builders Bay room.' });
        }
    });

    app.post('/api/koinonia/public/builders/rooms/:code/join', requirePublicBetaAccess, requirePublicFeature('builders_bay'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            if (!coopManager) {
                return res.status(503).json({ ok: false, error: 'Builders Bay Co-Op is temporarily unavailable.' });
            }
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info) {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }
            const actorAvatar = actor.mode === 'guest' && actor.guest
                ? actor.guest.avatar
                : (actor.mode === 'member' ? (await loadSafeMemberPublicProfile(actor.auth)).avatar : null);
            const joined = coopManager.joinRoom({
                code: req.params.code,
                youthId: info.coopId,
                displayName: info.displayName,
                firstName: info.displayName,
                lanternLevel: 1,
                actorKey: info.actorKey,
                actorType: info.actorType,
                avatar: actorAvatar
            });
            if (!joined.ok) {
                return res.status(joined.status || 400).json({ ok: false, code: joined.code, error: joined.error });
            }
            const rawRoom = coopManager.getRoom(req.params.code);
            return res.status(200).json({
                ok: true,
                alreadyJoined: Boolean(joined.alreadyJoined),
                room: serializeBuildersRoom(rawRoom)
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /builders/rooms/:code/join failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to join Builders Bay room.' });
        }
    });

    app.get('/api/koinonia/public/builders/rooms/:code/stream', requirePublicBetaAccess, async (req, res) => {
        try {
            if (!coopManager) {
                setPublicNoStoreHeaders(res);
                return res.status(503).json({ ok: false, error: 'Builders Bay Co-Op unavailable.' });
            }
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info) {
                setPublicNoStoreHeaders(res);
                return res.status(401).json({ ok: false, error: 'Active session required.' });
            }
            const attached = coopManager.attachStream({
                code: req.params.code,
                youthId: info.coopId,
                req,
                res
            });
            if (!attached.ok) {
                setPublicNoStoreHeaders(res);
                return res.status(attached.status || 403).json({ ok: false, code: attached.code, error: attached.error });
            }
            return undefined;
        } catch (err) {
            if (!res.headersSent) {
                setPublicNoStoreHeaders(res);
                return res.status(500).json({ ok: false, error: 'Unable to open Builders Bay live stream.' });
            }
            return undefined;
        }
    });

    app.post('/api/koinonia/public/builders/rooms/:code/action', requirePublicBetaAccess, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            if (!coopManager) {
                return res.status(503).json({ ok: false, error: 'Builders Bay Co-Op unavailable.' });
            }
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info) {
                return res.status(401).json({ ok: false, error: 'Active session required.' });
            }
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            if (hasForbiddenFreeText(body)) {
                return res.status(400).json({
                    ok: false,
                    code: 'FREE_TEXT_FORBIDDEN',
                    error: 'Builders Bay uses safe preset teamwork callouts only — free-text input is disabled.'
                });
            }
            const actionName = body.action || body.type;
            const result = coopManager.applyBuildersAction({
                code: req.params.code,
                youthId: info.coopId,
                action: actionName,
                payload: body
            });
            return res.status(result.status || (result.ok ? 200 : 400)).json(result);
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /builders/rooms/:code/action failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to process Builders Bay action.' });
        }
    });

    app.post('/api/koinonia/public/builders/complete', requirePublicBetaAccess, requirePublicFeature('builders_bay'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info) {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            if (hasForbiddenFreeText(body)) {
                return res.status(400).json({
                    ok: false,
                    code: 'FREE_TEXT_FORBIDDEN',
                    error: 'Free-text fields are not allowed.'
                });
            }
            const roomCode = body.roomCode || body.code || null;
            if (roomCode && coopManager) {
                const room = coopManager.getRoom(roomCode);
                if (room && room.players.has(info.coopId)) {
                    coopManager.markRoomFinished(room);
                }
            }
            const result = await recordBuildersCompletion(db, {
                actor,
                actorKey: info.actorKey,
                missionSlug: body.missionSlug || body.mission || 'bridge-crossing',
                mode: body.mode || 'coop',
                elapsedMs: body.elapsedMs !== undefined ? body.elapsedMs : body.elapsed_ms,
                teamSize: body.teamSize !== undefined ? body.teamSize : body.team_size,
                revivesCount: body.revivesCount !== undefined ? body.revivesCount : body.revives_count,
                relaysCount: body.relaysCount !== undefined ? body.relaysCount : body.relays_count
            });
            return res.status(result.status || (result.ok ? 200 : 400)).json(result);
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /builders/complete failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to save Builders Bay completion.' });
        }
    });

    app.get('/api/koinonia/public/builders/leaderboard', requirePublicBetaAccess, requirePublicFeature('builders_bay'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const missionSlug = String(req.query.mission || req.query.missionSlug || 'bridge-crossing').trim();
            const result = await getBuildersLeaderboard(db, { missionSlug, limit: 15 });
            return res.status(result.status || (result.ok ? 200 : 400)).json(result);
        } catch (err) {
            console.error('[KOINONIA PUBLIC] GET /builders/leaderboard failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Builders Bay leaderboard.' });
        }
    });

    // =======================================================================
    // v193 — Multi-Chapter Koinonia Campaigns ("The Harbor Crew Chronicles")
    // =======================================================================
    app.get('/api/koinonia/public/campaigns', requirePublicBetaAccess, requirePublicFeature('campaigns'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext }).catch(() => ({ mode: 'none' }));
            const overview = await getCampaignOverview(db, actor);
            return res.status(200).json(overview);
        } catch (err) {
            console.error('[KOINONIA PUBLIC] GET /campaigns failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Koinonia Campaigns.' });
        }
    });

    app.post('/api/koinonia/public/campaigns/complete', requirePublicBetaAccess, requirePublicFeature('campaigns'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info) {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            if (hasForbiddenFreeText(body)) {
                return res.status(400).json({
                    ok: false,
                    code: 'FREE_TEXT_FORBIDDEN',
                    error: 'Koinonia Campaigns accept preset story choices only — free-text input is disabled.'
                });
            }
            const result = await recordCampaignCompletion(db, {
                actor,
                actorKey: info.actorKey,
                chapterNum: body.chapterNum !== undefined ? body.chapterNum : body.chapter_num,
                elapsedMs: body.elapsedMs !== undefined ? body.elapsedMs : body.elapsed_ms,
                storyChoice: body.storyChoice !== undefined ? body.storyChoice : body.story_choice
            });
            return res.status(result.status || (result.ok ? 200 : 400)).json(result);
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /campaigns/complete failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to save campaign progress.' });
        }
    });

    // =======================================================================
    // v199 — Season 1: "Dawnbreak: Abide & Rebuild" (January 2027 · 30-Day Saga)
    // =======================================================================
    async function loadSeasonProgressRow(actor) {
        if (!actor) return null;
        if (actor.mode === 'member' && actor.auth && actor.auth.youthId) {
            return dbGet(
                db,
                `SELECT * FROM koinonia_season_progress WHERE season_slug = ? AND youth_id = ? LIMIT 1`,
                [DAWNBREAK_SEASON_SLUG, Number(actor.auth.youthId)]
            );
        }
        if (actor.mode === 'guest' && actor.guest && actor.guest.id) {
            return dbGet(
                db,
                `SELECT * FROM koinonia_season_progress WHERE season_slug = ? AND guest_id = ? LIMIT 1`,
                [DAWNBREAK_SEASON_SLUG, String(actor.guest.id)]
            );
        }
        return null;
    }

    function parseSafeJsonArray(raw, fallback = []) {
        try {
            const parsed = JSON.parse(raw || '[]');
            return Array.isArray(parsed) ? parsed : fallback;
        } catch (_e) {
            return fallback;
        }
    }

    app.get(`/api/koinonia/public/season/${DAWNBREAK_SEASON_SLUG}`, requirePublicFeature('campaigns'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext }).catch(() => ({ mode: 'none' }));
            const flags = await loadFeatureFlagsFromDb(db);
            const isLeaderPreview = Boolean(actor && actor.mode === 'member' && hasFeaturePreviewPermission(actor.auth));
            const userScopes = (actor && actor.mode === 'member' && actor.auth && actor.auth.youthId)
                ? await loadUserAccessScopesFromDb(db, actor.auth.youthId)
                : null;
            const playtestUnlockAll = Boolean(
                (flags && flags.campaigns && flags.campaigns.playtestUnlockAll)
                || (userScopes && userScopes.playtest_all_days)
            );
            const todayDateKey = getManilaDateKey();
            const row = await loadSeasonProgressRow(actor);

            const startedDate = (row && row.started_date) || todayDateKey;
            const completedDays = row
                ? [...new Set(parseSafeJsonArray(row.completed_days_json).map((d) => Math.floor(Number(d))).filter((d) => d >= 1 && d <= DAWNBREAK_TOTAL_DAYS))].sort((a, b) => a - b)
                : [];
            const highestCompletedDay = Math.max(
                row ? (Number(row.highest_completed_day) || 0) : 0,
                completedDays.length > 0 ? completedDays[completedDays.length - 1] : 0
            );
            const rowRoles = row ? parseSafeJsonArray(row.unlocked_roles_json, ['navigator']) : ['navigator'];
            const unlockedRoles = playtestUnlockAll
                ? DAWNBREAK_ROLES.map((r) => r.key)
                : computeDawnbreakUnlockedRoles(highestCompletedDay, rowRoles);
            const dailyUnlockedCap = computeDawnbreakDailyCap({
                startedDateKey: startedDate,
                todayDateKey,
                playtestUnlockAll
            });

            const activeProgressDay = Math.min(DAWNBREAK_TOTAL_DAYS, Math.max(1, highestCompletedDay >= DAWNBREAK_TOTAL_DAYS ? DAWNBREAK_TOTAL_DAYS : highestCompletedDay + 1));
            const currentSkyPhase = getDawnbreakSkyPhase(activeProgressDay);
            const completedSet = new Set(completedDays);

            const days = DAWNBREAK_DAYS.map((d) => {
                const completed = completedSet.has(d.day);
                const unlockedByCalendar = d.day <= dailyUnlockedCap;
                const unlocked = playtestUnlockAll
                    ? true
                    : (unlockedByCalendar && d.day <= highestCompletedDay + 1);
                return {
                    ...d,
                    completed,
                    unlockedByCalendar,
                    unlocked,
                    skyPhase: getDawnbreakSkyPhase(d.day)
                };
            });

            const actorInfo = resolveActorKeyAndNumericCoopId(actor);
            const displayName = (actorInfo && actorInfo.displayName) || 'Friend';
            const pulseGrand = await loadActorPulseGrandSummary(actor).catch(() => null);
            const keepsake = buildDawnbreakKeepsakeCard({
                displayName,
                unlockedAt: row && row.keepsake_unlocked_at ? row.keepsake_unlocked_at : null,
                completedCount: completedDays.length,
                unlockedRoles,
                pulseSummary: pulseGrand
            });

            return res.status(200).json({
                ok: true,
                seasonSlug: DAWNBREAK_SEASON_SLUG,
                title: DAWNBREAK_SEASON_TITLE,
                subtitle: DAWNBREAK_SEASON_SUBTITLE,
                anchorScripture: DAWNBREAK_ANCHOR_SCRIPTURE,
                pastoralNote: DAWNBREAK_PASTORAL_NOTE,
                totalDays: DAWNBREAK_TOTAL_DAYS,
                regions: DAWNBREAK_REGIONS,
                weeks: DAWNBREAK_WEEKS,
                roles: DAWNBREAK_ROLES,
                skyPhases: DAWNBREAK_SKY_PHASES,
                currentSkyPhase,
                playtestUnlockAll,
                isLeaderPreview,
                viewerMode: actor ? actor.mode : 'none',
                progress: {
                    startedDate,
                    todayDateKey,
                    highestCompletedDay,
                    completedDays,
                    completedCount: completedDays.length,
                    dailyUnlockedCap,
                    unlockedRoles,
                    anchorPrayersCount: row ? (Number(row.anchor_prayers_count) || 0) : 0,
                    coopOpsCompleted: row ? (Number(row.coop_ops_completed) || 0) : 0,
                    keepsakeUnlocked: Boolean(keepsake.unlocked)
                },
                days,
                keepsake
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] GET /season/jan-2027-dawnbreak failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Season 1: Dawnbreak.' });
        }
    });

    app.post(`/api/koinonia/public/season/${DAWNBREAK_SEASON_SLUG}/days/:day/complete`, requirePublicFeature('campaigns'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info) {
                return res.status(401).json({ ok: false, code: 'AUTH_REQUIRED', error: 'Active guest or member session required.' });
            }
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            if (hasForbiddenFreeText(body)) {
                return res.status(400).json({
                    ok: false,
                    code: 'FREE_TEXT_FORBIDDEN',
                    error: 'Season 1: Dawnbreak uses preset prayers and callouts only — free-text input is disabled.'
                });
            }

            const dayNum = Math.floor(Number(req.params.day));
            const dayDef = getDawnbreakSeasonDay(dayNum);
            if (!dayDef) {
                return res.status(400).json({ ok: false, code: 'INVALID_DAY', error: 'Day must be an integer between 1 and 30.' });
            }

            // v201: Optional Moment of Peace (anchorPrayerUsed defaults to false; never blocks completion)
            const anchorPrayerUsed = body.anchorPrayerUsed === true || body.anchor_prayer_used === true;

            const elapsedMs = Math.floor(Number(body.elapsedMs !== undefined ? body.elapsedMs : body.elapsed_ms));
            if (!Number.isInteger(elapsedMs) || elapsedMs < DAWNBREAK_MIN_PLAUSIBLE_MS || elapsedMs > DAWNBREAK_MAX_PLAUSIBLE_MS) {
                return res.status(400).json({
                    ok: false,
                    code: 'IMPLAUSIBLE_DURATION',
                    error: `Mission duration must be between ${DAWNBREAK_MIN_PLAUSIBLE_MS} and ${DAWNBREAK_MAX_PLAUSIBLE_MS} ms.`
                });
            }

            const flags = await loadFeatureFlagsFromDb(db);
            const userScopes = (actor && actor.mode === 'member' && actor.auth && actor.auth.youthId)
                ? await loadUserAccessScopesFromDb(db, actor.auth.youthId)
                : null;
            const playtestUnlockAll = Boolean(
                (flags && flags.campaigns && flags.campaigns.playtestUnlockAll)
                || (userScopes && userScopes.playtest_all_days)
            );
            const todayDateKey = getManilaDateKey();
            const nowTs = getNowTs();
            const existing = await loadSeasonProgressRow(actor);

            const startedDate = (existing && existing.started_date) || todayDateKey;
            const prevCompleted = existing
                ? [...new Set(parseSafeJsonArray(existing.completed_days_json).map((d) => Math.floor(Number(d))).filter((d) => d >= 1 && d <= DAWNBREAK_TOTAL_DAYS))].sort((a, b) => a - b)
                : [];
            const prevHighest = Math.max(
                existing ? (Number(existing.highest_completed_day) || 0) : 0,
                prevCompleted.length > 0 ? prevCompleted[prevCompleted.length - 1] : 0
            );
            const dailyUnlockedCap = computeDawnbreakDailyCap({
                startedDateKey: startedDate,
                todayDateKey,
                playtestUnlockAll
            });

            if (!playtestUnlockAll) {
                if (dayNum > dailyUnlockedCap) {
                    return res.status(403).json({
                        ok: false,
                        code: 'DAY_LOCKED_DAILY',
                        error: `Day ${dayNum} unlocks on a future Manila calendar day (currently unlocked up to Day ${dailyUnlockedCap}).`
                    });
                }
                if (dayNum > prevHighest + 1) {
                    return res.status(400).json({
                        ok: false,
                        code: 'DAY_LOCKED_SEQUENTIAL',
                        error: `Complete Day ${dayNum - 1} first to unlock Day ${dayNum}.`
                    });
                }
            }

            const newlyCompleted = !prevCompleted.includes(dayNum);
            const nextCompleted = newlyCompleted ? [...prevCompleted, dayNum].sort((a, b) => a - b) : prevCompleted;
            const nextHighest = Math.max(prevHighest, dayNum);
            const prevRoles = existing ? parseSafeJsonArray(existing.unlocked_roles_json, ['navigator']) : ['navigator'];
            const nextRoles = computeDawnbreakUnlockedRoles(nextHighest, prevRoles);
            const prevPrayers = existing ? (Number(existing.anchor_prayers_count) || 0) : 0;
            const nextPrayers = prevPrayers + (anchorPrayerUsed ? 1 : 0);
            const prevCoop = existing ? (Number(existing.coop_ops_completed) || 0) : 0;
            const nextCoop = prevCoop + (newlyCompleted && dayDef.mode === 'coop' ? 1 : 0);
            const keepsakeUnlocked = (nextHighest >= DAWNBREAK_TOTAL_DAYS || nextCompleted.length >= DAWNBREAK_TOTAL_DAYS) ? 1 : 0;
            const keepsakeAt = (existing && existing.keepsake_unlocked_at) || (keepsakeUnlocked ? nowTs : null);

            const youthId = actor.mode === 'member' && actor.auth && actor.auth.youthId ? Number(actor.auth.youthId) : null;
            const guestId = actor.mode === 'guest' && actor.guest && actor.guest.id ? String(actor.guest.id) : null;

            if (existing) {
                await dbRun(
                    db,
                    `UPDATE koinonia_season_progress
                     SET highest_completed_day = ?, completed_days_json = ?, unlocked_roles_json = ?,
                         anchor_prayers_count = ?, coop_ops_completed = ?, keepsake_unlocked = ?,
                         keepsake_unlocked_at = ?, last_completed_day_at = ?, updated_at = ?
                     WHERE id = ?`,
                    [
                        nextHighest,
                        JSON.stringify(nextCompleted),
                        JSON.stringify(nextRoles),
                        nextPrayers,
                        nextCoop,
                        keepsakeUnlocked,
                        keepsakeAt,
                        nowTs,
                        nowTs,
                        existing.id
                    ]
                );
            } else {
                await dbRun(
                    db,
                    `INSERT INTO koinonia_season_progress (
                        season_slug, actor_type, youth_id, guest_id, started_date,
                        highest_completed_day, completed_days_json, unlocked_roles_json,
                        anchor_prayers_count, coop_ops_completed, keepsake_unlocked,
                        keepsake_unlocked_at, last_completed_day_at, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        DAWNBREAK_SEASON_SLUG,
                        youthId ? 'member' : 'guest',
                        youthId,
                        guestId,
                        startedDate,
                        nextHighest,
                        JSON.stringify(nextCompleted),
                        JSON.stringify(nextRoles),
                        nextPrayers,
                        nextCoop,
                        keepsakeUnlocked,
                        keepsakeAt,
                        nowTs,
                        nowTs,
                        nowTs
                    ]
                );
            }

            if (guestId) {
                const gRow = await dbGet(db, `SELECT progress_json FROM koinonia_guests WHERE id = ?`, [guestId]);
                let prog = {};
                try { prog = JSON.parse((gRow && gRow.progress_json) || '{}') || {}; } catch (_e) { prog = {}; }
                prog.seasonDawnbreakHighestDay = Math.max(Number(prog.seasonDawnbreakHighestDay) || 0, nextHighest);
                prog.gamesCompleted = Math.min(5000, (Number(prog.gamesCompleted) || 0) + 1);
                await dbRun(
                    db,
                    `UPDATE koinonia_guests SET progress_json = ?, last_seen_at = ? WHERE id = ?`,
                    [JSON.stringify(prog), new Date().toISOString(), guestId]
                );
            }

            const communityGoal = await contributeToCommunityGoal(db, {
                points: DAWNBREAK_LANTERN_REWARD,
                actorKey: info.actorKey
            });

            const nextSkyPhase = getDawnbreakSkyPhase(Math.min(DAWNBREAK_TOTAL_DAYS, nextHighest >= DAWNBREAK_TOTAL_DAYS ? DAWNBREAK_TOTAL_DAYS : nextHighest + 1));
            const pulseGrand = await loadActorPulseGrandSummary(actor).catch(() => null);
            const keepsake = buildDawnbreakKeepsakeCard({
                displayName: info.displayName,
                unlockedAt: keepsakeAt,
                completedCount: nextCompleted.length,
                unlockedRoles: nextRoles,
                pulseSummary: pulseGrand
            });

            return res.status(200).json({
                ok: true,
                seasonSlug: DAWNBREAK_SEASON_SLUG,
                day: dayNum,
                dayTitle: dayDef.title,
                mode: dayDef.mode,
                newlyCompleted,
                roleUnlocked: dayDef.roleUnlocked,
                unlockedRoles: nextRoles,
                highestCompletedDay: nextHighest,
                completedDays: nextCompleted,
                completedCount: nextCompleted.length,
                nextDay: dayNum < DAWNBREAK_TOTAL_DAYS ? dayNum + 1 : null,
                currentSkyPhase: nextSkyPhase,
                keepsake,
                lanternsAdded: DAWNBREAK_LANTERN_REWARD,
                communityGoal,
                reflectionLine: dayDef.reflectionLine,
                hangoutPrompt: dayDef.hangoutPrompt,
                pastoralNote: DAWNBREAK_PASTORAL_NOTE
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /season/jan-2027-dawnbreak/days/:day/complete failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to save Season 1 day completion.' });
        }
    });

    // =======================================================================
    // v217 — Family Feud–Style "Community Pulse" Survey Game (Live Votes, History & Leaderboard)
    // =======================================================================
    const ALLOWED_PULSE_BODY_KEYS = new Set(['day', 'dayNum', 'day_num', 'stepIndex', 'step_index', 'choiceIndex', 'choice_index']);

    async function loadActorPulseGrandSummary(actor) {
        if (!actor || actor.mode === 'none') return null;
        let row = null;
        if (actor.mode === 'member' && actor.auth && actor.auth.youthId) {
            row = await dbGet(
                db,
                `SELECT COALESCE(SUM(points_earned), 0) AS total_points,
                        COALESCE(SUM(CASE WHEN rank_matched = 1 THEN 1 ELSE 0 END), 0) AS top_matches,
                        COUNT(*) AS answers_count,
                        COUNT(DISTINCT day_num) AS days_answered
                 FROM koinonia_dawnbreak_pulse_answers
                 WHERE season_slug = ? AND youth_id = ?`,
                [DAWNBREAK_SEASON_SLUG, Number(actor.auth.youthId)]
            );
        } else if (actor.mode === 'guest' && actor.guest && actor.guest.id) {
            row = await dbGet(
                db,
                `SELECT COALESCE(SUM(points_earned), 0) AS total_points,
                        COALESCE(SUM(CASE WHEN rank_matched = 1 THEN 1 ELSE 0 END), 0) AS top_matches,
                        COUNT(*) AS answers_count,
                        COUNT(DISTINCT day_num) AS days_answered
                 FROM koinonia_dawnbreak_pulse_answers
                 WHERE season_slug = ? AND guest_id = ?`,
                [DAWNBREAK_SEASON_SLUG, String(actor.guest.id)]
            );
        }
        if (!row) return null;
        return {
            totalPoints: Number(row.total_points) || 0,
            maxPoints: 4500,
            topMatches: Number(row.top_matches) || 0,
            answersCount: Number(row.answers_count) || 0,
            totalQuestions: 90,
            daysAnswered: Number(row.days_answered) || 0,
            totalDays: DAWNBREAK_TOTAL_DAYS
        };
    }

    async function loadLivePulseCounts(seasonSlug, dayNum, stepIndex) {
        const rows = await dbAll(
            db,
            `SELECT choice_index, COUNT(*) AS cnt
             FROM koinonia_dawnbreak_pulse_answers
             WHERE season_slug = ? AND day_num = ? AND step_index = ?
             GROUP BY choice_index`,
            [seasonSlug, dayNum, stepIndex]
        );
        const counts = [0, 0, 0, 0];
        for (let i = 0; i < rows.length; i += 1) {
            const idx = Number(rows[i].choice_index);
            if (idx >= 0 && idx <= 3) counts[idx] = Number(rows[i].cnt) || 0;
        }
        return counts;
    }

    function parseStrictIntField(raw, min, max) {
        if (raw === undefined || raw === null || raw === '' || typeof raw === 'boolean') return null;
        const num = Number(raw);
        if (!Number.isInteger(num) || num < min || num > max) return null;
        return num;
    }

    app.post('/api/koinonia/public/season/:slug/pulse/answer', requirePublicBetaAccess, requirePublicFeature('campaigns'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const slug = String(req.params.slug || '').trim();
            if (slug !== DAWNBREAK_SEASON_SLUG) {
                return res.status(404).json({ ok: false, code: 'SEASON_NOT_FOUND', error: 'Unknown season slug.' });
            }
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info || actor.mode === 'none') {
                return res.status(401).json({ ok: false, code: 'AUTH_REQUIRED', error: 'Active guest or member session required.' });
            }
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            if (hasForbiddenFreeText(body)) {
                return res.status(400).json({
                    ok: false,
                    code: 'FREE_TEXT_FORBIDDEN',
                    error: 'Community Pulse accepts whitelisted integer choiceIndex (0-3) only — free-text input is disabled.'
                });
            }
            const bodyKeys = Object.keys(body);
            for (let i = 0; i < bodyKeys.length; i += 1) {
                if (!ALLOWED_PULSE_BODY_KEYS.has(bodyKeys[i])) {
                    return res.status(400).json({
                        ok: false,
                        code: 'UNEXPECTED_FIELD',
                        error: `Unexpected field "${bodyKeys[i]}" in Community Pulse payload.`
                    });
                }
            }

            const rawDay = body.day !== undefined ? body.day : (body.dayNum !== undefined ? body.dayNum : body.day_num);
            const rawStep = body.stepIndex !== undefined ? body.stepIndex : body.step_index;
            const rawChoice = body.choiceIndex !== undefined ? body.choiceIndex : body.choice_index;

            const dayNum = parseStrictIntField(rawDay, 1, DAWNBREAK_TOTAL_DAYS);
            const stepIndex = parseStrictIntField(rawStep, 0, 2);
            const choiceIndex = parseStrictIntField(rawChoice, 0, 3);
            if (dayNum === null || stepIndex === null || choiceIndex === null) {
                return res.status(400).json({
                    ok: false,
                    code: 'INVALID_PULSE_INPUT',
                    error: 'day (1-30), stepIndex (0-2), and choiceIndex (0-3) must be valid integers.'
                });
            }

            const isMember = actor.mode === 'member' && actor.auth && actor.auth.youthId;
            const youthId = isMember ? Number(actor.auth.youthId) : null;
            const guestId = (!isMember && actor.mode === 'guest' && actor.guest && actor.guest.id) ? String(actor.guest.id) : null;
            if (!youthId && !guestId) {
                return res.status(401).json({ ok: false, code: 'AUTH_REQUIRED', error: 'Active guest or member session required.' });
            }

            const existing = youthId
                ? await dbGet(
                    db,
                    `SELECT choice_index, rank_matched, points_earned, answered_at
                     FROM koinonia_dawnbreak_pulse_answers
                     WHERE season_slug = ? AND youth_id = ? AND day_num = ? AND step_index = ?
                     LIMIT 1`,
                    [slug, youthId, dayNum, stepIndex]
                )
                : await dbGet(
                    db,
                    `SELECT choice_index, rank_matched, points_earned, answered_at
                     FROM koinonia_dawnbreak_pulse_answers
                     WHERE season_slug = ? AND guest_id = ? AND day_num = ? AND step_index = ?
                     LIMIT 1`,
                    [slug, guestId, dayNum, stepIndex]
                );

            if (existing) {
                const liveCounts = await loadLivePulseCounts(slug, dayNum, stepIndex);
                const latestBoard = computePulseSurveyBoard(dayNum, stepIndex, liveCounts, Number(existing.choice_index));
                return res.status(200).json({
                    ok: true,
                    alreadyAnswered: true,
                    day: dayNum,
                    stepIndex,
                    choiceIndex: Number(existing.choice_index),
                    rankMatched: Number(existing.rank_matched),
                    pointsEarned: Number(existing.points_earned),
                    totalVotes: latestBoard.totalVotes,
                    board: latestBoard.board,
                    pastoralNote: DAWNBREAK_PULSE_PASTORAL_NOTE
                });
            }

            const liveCounts = await loadLivePulseCounts(slug, dayNum, stepIndex);
            liveCounts[choiceIndex] += 1;
            const computed = computePulseSurveyBoard(dayNum, stepIndex, liveCounts, choiceIndex);
            const nowTs = getNowTs();

            await dbRun(
                db,
                `INSERT OR IGNORE INTO koinonia_dawnbreak_pulse_answers (
                    season_slug, actor_type, youth_id, guest_id, day_num, step_index,
                    choice_index, rank_matched, points_earned, answered_at
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    slug,
                    youthId ? 'member' : 'guest',
                    youthId,
                    guestId,
                    dayNum,
                    stepIndex,
                    choiceIndex,
                    computed.rankMatched,
                    computed.pointsEarned,
                    nowTs
                ]
            );

            return res.status(200).json({
                ok: true,
                alreadyAnswered: false,
                day: dayNum,
                stepIndex,
                choiceIndex,
                rankMatched: computed.rankMatched,
                pointsEarned: computed.pointsEarned,
                totalVotes: computed.totalVotes,
                board: computed.board,
                pastoralNote: DAWNBREAK_PULSE_PASTORAL_NOTE
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /season/:slug/pulse/answer failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to save Community Pulse answer.' });
        }
    });

    app.get('/api/koinonia/public/season/:slug/pulse/summary', requirePublicBetaAccess, requirePublicFeature('campaigns'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const slug = String(req.params.slug || '').trim();
            if (slug !== DAWNBREAK_SEASON_SLUG) {
                return res.status(404).json({ ok: false, code: 'SEASON_NOT_FOUND', error: 'Unknown season slug.' });
            }
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info || actor.mode === 'none') {
                return res.status(401).json({ ok: false, code: 'AUTH_REQUIRED', error: 'Active guest or member session required.' });
            }

            const isMember = actor.mode === 'member' && actor.auth && actor.auth.youthId;
            const youthId = isMember ? Number(actor.auth.youthId) : null;
            const guestId = (!isMember && actor.mode === 'guest' && actor.guest && actor.guest.id) ? String(actor.guest.id) : null;

            const actorRows = youthId
                ? await dbAll(
                    db,
                    `SELECT day_num, step_index, choice_index, rank_matched, points_earned, answered_at
                     FROM koinonia_dawnbreak_pulse_answers
                     WHERE season_slug = ? AND youth_id = ?
                     ORDER BY day_num ASC, step_index ASC`,
                    [slug, youthId]
                )
                : (guestId
                    ? await dbAll(
                        db,
                        `SELECT day_num, step_index, choice_index, rank_matched, points_earned, answered_at
                         FROM koinonia_dawnbreak_pulse_answers
                         WHERE season_slug = ? AND guest_id = ?
                         ORDER BY day_num ASC, step_index ASC`,
                        [slug, guestId]
                    )
                    : []);

            // Group daily answer history
            const byDay = new Map();
            let totalPoints = 0;
            let topMatches = 0;
            for (let i = 0; i < actorRows.length; i += 1) {
                const r = actorRows[i];
                const dNum = Number(r.day_num);
                const sIdx = Number(r.step_index);
                const cIdx = Number(r.choice_index);
                const rank = Number(r.rank_matched);
                const pts = Number(r.points_earned);
                totalPoints += pts;
                if (rank === 1) topMatches += 1;

                const dayDef = getDawnbreakSeasonDay(dNum);
                const prompt = getDawnbreakPulsePrompt(dNum, sIdx);
                if (!byDay.has(dNum)) {
                    byDay.set(dNum, {
                        day: dNum,
                        dayTitle: dayDef ? dayDef.title : `Day ${dNum}`,
                        week: dayDef ? dayDef.week : (dNum <= 7 ? 1 : (dNum <= 14 ? 2 : (dNum <= 21 ? 3 : 4))),
                        totalPoints: 0,
                        maxPoints: 150,
                        topMatches: 0,
                        steps: []
                    });
                }
                const entry = byDay.get(dNum);
                entry.totalPoints += pts;
                if (rank === 1) entry.topMatches += 1;
                entry.steps.push({
                    stepIndex: sIdx,
                    question: prompt ? prompt.q : `Day ${dNum} Step ${sIdx + 1}`,
                    choiceIndex: cIdx,
                    choiceLabel: (prompt && prompt.c && prompt.c[cIdx]) ? prompt.c[cIdx] : `Option ${cIdx + 1}`,
                    rankMatched: rank,
                    pointsEarned: pts,
                    answeredAt: r.answered_at
                });
            }

            const dailyHistory = Array.from(byDay.values()).sort((a, b) => a.day - b.day);

            // 4 Weekly Summaries (Week 1 Days 1-7, Week 2 Days 8-14, Week 3 Days 15-21, Week 4 Days 22-30)
            const weeklySummaries = DAWNBREAK_WEEKS.map((w) => {
                const totalDays = (w.dayEnd - w.dayStart) + 1;
                const maxPoints = totalDays * 150;
                let wPts = 0;
                let wTop = 0;
                let wAns = 0;
                let wDays = 0;
                for (let i = 0; i < dailyHistory.length; i += 1) {
                    const dh = dailyHistory[i];
                    if (dh.day >= w.dayStart && dh.day <= w.dayEnd) {
                        wPts += dh.totalPoints;
                        wTop += dh.topMatches;
                        wAns += dh.steps.length;
                        wDays += 1;
                    }
                }
                return {
                    week: w.week,
                    act: w.act,
                    dayStart: w.dayStart,
                    dayEnd: w.dayEnd,
                    totalPoints: wPts,
                    maxPoints,
                    topMatches: wTop,
                    answersCount: wAns,
                    daysAnswered: wDays,
                    totalDays
                };
            });

            const grandSummary = {
                totalPoints,
                maxPoints: DAWNBREAK_TOTAL_DAYS * 150,
                topMatches,
                answersCount: actorRows.length,
                totalQuestions: DAWNBREAK_TOTAL_DAYS * 3,
                daysAnswered: dailyHistory.length,
                totalDays: DAWNBREAK_TOTAL_DAYS
            };

            // Top-15 Community Pulse Leaderboard (honors Matthew 6 incognito_mode, zero PII)
            const [memberLeaders, guestLeaders] = await Promise.all([
                dbAll(
                    db,
                    `SELECT a.youth_id AS entity_id,
                            COALESCE(kp.koinonia_alias, y.name, 'Friend') AS raw_name,
                            SUM(a.points_earned) AS total_points,
                            SUM(CASE WHEN a.rank_matched = 1 THEN 1 ELSE 0 END) AS top_matches,
                            COUNT(DISTINCT a.day_num) AS days_answered,
                            COUNT(*) AS answers_count
                     FROM koinonia_dawnbreak_pulse_answers a
                     JOIN youth y ON y.id = a.youth_id
                     LEFT JOIN koinonia_preferences kp ON kp.youth_id = a.youth_id
                     WHERE a.season_slug = ?
                       AND a.actor_type = 'member'
                       AND a.youth_id IS NOT NULL
                       AND COALESCE(kp.incognito_mode, 0) = 0
                     GROUP BY a.youth_id
                     ORDER BY total_points DESC, top_matches DESC, days_answered DESC
                     LIMIT 25`,
                    [slug]
                ).catch(() => []),
                dbAll(
                    db,
                    `SELECT a.guest_id AS entity_id,
                            COALESCE(g.display_name, 'Guest') AS raw_name,
                            g.avatar_json AS guest_avatar_json,
                            SUM(a.points_earned) AS total_points,
                            SUM(CASE WHEN a.rank_matched = 1 THEN 1 ELSE 0 END) AS top_matches,
                            COUNT(DISTINCT a.day_num) AS days_answered,
                            COUNT(*) AS answers_count
                     FROM koinonia_dawnbreak_pulse_answers a
                     JOIN koinonia_guests g ON g.id = a.guest_id
                     WHERE a.season_slug = ?
                       AND a.actor_type = 'guest'
                       AND a.guest_id IS NOT NULL
                       AND g.is_active = 1
                       AND g.merged_to_youth_id IS NULL
                     GROUP BY a.guest_id
                     ORDER BY total_points DESC, top_matches DESC, days_answered DESC
                     LIMIT 25`,
                    [slug]
                ).catch(() => [])
            ]);

            const pulseAvatarMap = await batchHydrateLeaderboardAvatars(
                db,
                memberLeaders.map((m) => m.entity_id)
            ).catch(() => new Map());

            const mergedLeaders = [
                ...memberLeaders.map((m) => ({
                    displayName: formatSafeShortFirstName(m.raw_name, 'Friend'),
                    badgeKind: 'member',
                    totalPoints: Number(m.total_points) || 0,
                    topMatches: Number(m.top_matches) || 0,
                    daysAnswered: Number(m.days_answered) || 0,
                    answersCount: Number(m.answers_count) || 0,
                    avatar: pulseAvatarMap.get(Number(m.entity_id)) || null,
                    isSelf: Boolean(youthId && Number(m.entity_id) === youthId)
                })),
                ...guestLeaders.map((g) => {
                    let gAvRaw = null;
                    try { gAvRaw = g.guest_avatar_json ? JSON.parse(g.guest_avatar_json) : null; } catch (_e) {}
                    const gAv = sanitizeAvatarConfig(gAvRaw, { strict: false });
                    return {
                        displayName: formatSafeShortFirstName(g.raw_name, 'Guest'),
                        badgeKind: 'guest',
                        totalPoints: Number(g.total_points) || 0,
                        topMatches: Number(g.top_matches) || 0,
                        daysAnswered: Number(g.days_answered) || 0,
                        answersCount: Number(g.answers_count) || 0,
                        avatar: {
                            robeColor: gAv.robeColor,
                            hairStyle: gAv.hairStyle,
                            hairColor: gAv.hairColor,
                            skinTone: gAv.skinTone,
                            headwear: 'none',
                            regaliaIds: []
                        },
                        isSelf: Boolean(guestId && String(g.entity_id) === guestId)
                    };
                })
            ].sort((a, b) => {
                if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
                if (b.topMatches !== a.topMatches) return b.topMatches - a.topMatches;
                if (b.daysAnswered !== a.daysAnswered) return b.daysAnswered - a.daysAnswered;
                return a.displayName.localeCompare(b.displayName);
            }).slice(0, 15).map((item, idx) => ({
                rank: idx + 1,
                ...item
            }));

            return res.status(200).json({
                ok: true,
                seasonSlug: slug,
                pastoralNote: DAWNBREAK_PULSE_PASTORAL_NOTE,
                grandSummary,
                weeklySummaries,
                dailyHistory,
                leaderboard: mergedLeaders
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] GET /season/:slug/pulse/summary failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load Community Pulse summary.' });
        }
    });

    // -----------------------------------------------------------------------
    // v223 — Async Dawnbreak Squad Challenge Codes (In-Memory Bounded Map, ZERO New Tables, ZERO PII)
    // -----------------------------------------------------------------------
    const SQUAD_CHALLENGE_MAX_RECORDS = 200;
    const SQUAD_CHALLENGE_TTL_MS = 24 * 60 * 60 * 1000;
    const SQUAD_CHALLENGE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const ALLOWED_SQUAD_CHALLENGE_KEYS = new Set(['dayNumber', 'day', 'elapsedMs', 'squadPulseScore', 'teamSize', 'memberNames', 'mode']);
    const squadChallengeStore = new Map(); // code -> record

    function pruneSquadChallenges(nowMs = Date.now()) {
        for (const [code, rec] of squadChallengeStore.entries()) {
            if (!rec || (nowMs - rec.createdAtMs) > SQUAD_CHALLENGE_TTL_MS) {
                squadChallengeStore.delete(code);
            }
        }
        while (squadChallengeStore.size >= SQUAD_CHALLENGE_MAX_RECORDS) {
            const oldestKey = squadChallengeStore.keys().next().value;
            if (!oldestKey) break;
            squadChallengeStore.delete(oldestKey);
        }
    }

    function allocateSquadChallengeCode() {
        for (let attempt = 0; attempt < 64; attempt += 1) {
            const bytes = crypto.randomBytes(4);
            let code = '';
            for (let i = 0; i < 4; i += 1) {
                code += SQUAD_CHALLENGE_ALPHABET[bytes[i] % SQUAD_CHALLENGE_ALPHABET.length];
            }
            if (!squadChallengeStore.has(code)) return code;
        }
        return null;
    }

    app.post(`/api/koinonia/public/season/${DAWNBREAK_SEASON_SLUG}/squad-challenges`, requirePublicBetaAccess, requirePublicFeature('dawnbreak'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            const info = resolveActorKeyAndNumericCoopId(actor);
            if (!info || actor.mode === 'none') {
                return res.status(401).json({ ok: false, code: 'AUTH_REQUIRED', error: 'Active guest or member session required.' });
            }
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            if (hasForbiddenFreeText(body)) {
                return res.status(400).json({
                    ok: false,
                    code: 'FREE_TEXT_FORBIDDEN',
                    error: 'Squad challenges do not accept free-text notes or comments.'
                });
            }
            const bodyKeys = Object.keys(body);
            for (let i = 0; i < bodyKeys.length; i += 1) {
                if (!ALLOWED_SQUAD_CHALLENGE_KEYS.has(bodyKeys[i])) {
                    return res.status(400).json({
                        ok: false,
                        code: 'UNEXPECTED_FIELD',
                        error: `Unexpected field "${bodyKeys[i]}" in squad challenge payload.`
                    });
                }
            }

            const dayNumber = parseStrictIntField(body.dayNumber !== undefined ? body.dayNumber : body.day, 1, DAWNBREAK_TOTAL_DAYS);
            const elapsedMs = parseStrictIntField(body.elapsedMs, 4000, 3600000);
            const squadPulseScore = parseStrictIntField(body.squadPulseScore, 0, 5000);
            const teamSize = parseStrictIntField(body.teamSize !== undefined ? body.teamSize : 2, 1, 4);
            if (dayNumber === null || elapsedMs === null || squadPulseScore === null || teamSize === null) {
                return res.status(400).json({
                    ok: false,
                    code: 'INVALID_SQUAD_CHALLENGE',
                    error: 'Valid dayNumber (1-30), elapsedMs (4000-3600000), squadPulseScore (0-5000), and teamSize (1-4) are required.'
                });
            }
            const rawMode = String(body.mode || 'coop').trim().toLowerCase();
            const mode = rawMode === 'clash_2v2' ? 'clash_2v2' : 'coop';

            const rawNames = Array.isArray(body.memberNames) ? body.memberNames.slice(0, 4) : [];
            const memberNames = [];
            for (let i = 0; i < rawNames.length; i += 1) {
                const safe = formatSafeShortFirstName(rawNames[i], 'Friend').slice(0, 8);
                if (safe) memberNames.push(safe);
            }
            if (memberNames.length === 0) {
                memberNames.push(formatSafeShortFirstName(info.displayName, 'Friend').slice(0, 8));
            }

            const nowMs = Date.now();
            pruneSquadChallenges(nowMs);
            const challengeCode = allocateSquadChallengeCode();
            if (!challengeCode) {
                return res.status(503).json({ ok: false, code: 'CHALLENGE_CODE_UNAVAILABLE', error: 'Unable to allocate squad challenge code.' });
            }

            const record = {
                challengeCode,
                dayNumber,
                elapsedMs,
                squadPulseScore,
                teamSize,
                mode,
                memberNames,
                createdAt: new Date(nowMs).toISOString(),
                createdAtMs: nowMs
            };
            squadChallengeStore.set(challengeCode, record);

            return res.status(201).json({
                ok: true,
                challengeCode,
                record: {
                    challengeCode: record.challengeCode,
                    dayNumber: record.dayNumber,
                    elapsedMs: record.elapsedMs,
                    squadPulseScore: record.squadPulseScore,
                    teamSize: record.teamSize,
                    mode: record.mode,
                    memberNames: record.memberNames,
                    createdAt: record.createdAt
                }
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /season/jan-2027-dawnbreak/squad-challenges failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to save squad challenge.' });
        }
    });

    app.get(`/api/koinonia/public/season/${DAWNBREAK_SEASON_SLUG}/squad-challenges/:code`, requirePublicBetaAccess, requirePublicFeature('dawnbreak'), async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const rawCode = String(req.params.code || '').trim().toUpperCase().replace(/[^A-Z]/g, '');
            if (rawCode.length !== 4) {
                return res.status(400).json({ ok: false, code: 'INVALID_CHALLENGE_CODE', error: 'Enter a valid 4-letter squad challenge code.' });
            }
            const nowMs = Date.now();
            const record = squadChallengeStore.get(rawCode);
            if (!record || (nowMs - record.createdAtMs) > SQUAD_CHALLENGE_TTL_MS) {
                if (record) squadChallengeStore.delete(rawCode);
                return res.status(404).json({ ok: false, code: 'CHALLENGE_NOT_FOUND', error: `Squad challenge ${rawCode} not found or expired.` });
            }
            return res.status(200).json({
                ok: true,
                challengeCode: record.challengeCode,
                record: {
                    challengeCode: record.challengeCode,
                    dayNumber: record.dayNumber,
                    elapsedMs: record.elapsedMs,
                    squadPulseScore: record.squadPulseScore,
                    teamSize: record.teamSize,
                    mode: record.mode,
                    memberNames: record.memberNames,
                    createdAt: record.createdAt
                }
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] GET /season/jan-2027-dawnbreak/squad-challenges/:code failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load squad challenge.' });
        }
    });

    // -----------------------------------------------------------------------
    // v209 — Live In-Game Presence, Play Hub Online Counts & Layered Multi-Color Beacons
    // -----------------------------------------------------------------------
    const LIVE_ACTIVITY_TTL_MS = 45000;
    const LIVE_ACTIVITY_HUBS = new Set(['dawnbreak', 'summit_trials', 'campaigns', 'builders_bay', 'sports_fest', 'story_rescue', 'alpha_youth']);
    const BEACON_LAYER_PALETTE = Object.freeze(['#F59E0B', '#0EA5E9', '#F43F5E', '#10B981', '#8B5CF6', '#EC4899']);
    const liveActivityMap = new Map();
    const layeredBeaconMap = new Map();

    function pruneLiveActivity(nowMs = Date.now()) {
        for (const [k, entry] of liveActivityMap.entries()) {
            if (!entry || (nowMs - (Number(entry.updatedAt) || 0)) > LIVE_ACTIVITY_TTL_MS) {
                liveActivityMap.delete(k);
            }
        }
        const todayKey = getManilaDateKey();
        for (const bucketKey of layeredBeaconMap.keys()) {
            if (!bucketKey.startsWith(todayKey + '::')) layeredBeaconMap.delete(bucketKey);
        }
    }

    function summarizeLiveActivity(roomKey = null, viewerActorKey = null) {
        const nowMs = Date.now();
        pruneLiveActivity(nowMs);
        const countsByHub = {};
        for (const hk of LIVE_ACTIVITY_HUBS) countsByHub[hk] = 0;
        const peers = [];
        let totalActive = 0;
        let roomCount = 0;
        for (const entry of liveActivityMap.values()) {
            totalActive += 1;
            if (Object.prototype.hasOwnProperty.call(countsByHub, entry.hubKey)) {
                countsByHub[entry.hubKey] += 1;
            }
            if (roomKey && entry.roomKey === roomKey) {
                roomCount += 1;
                if (!viewerActorKey || entry.actorKey !== viewerActorKey) {
                    peers.push({
                        actorKey: entry.actorKey,
                        displayName: entry.displayName,
                        avatar: entry.avatar,
                        badgeKind: entry.badgeKind,
                        x: entry.x,
                        y: entry.y,
                        z: entry.z,
                        heading: entry.heading,
                        updatedAt: entry.updatedAt
                    });
                }
            }
        }
        const beacons = {};
        if (roomKey) {
            const bucketKey = getManilaDateKey() + '::' + roomKey;
            const roomBeacons = layeredBeaconMap.get(bucketKey);
            if (roomBeacons) {
                for (const [goalId, rec] of roomBeacons.entries()) {
                    const count = rec.contributors.size;
                    const layerCount = Math.min(BEACON_LAYER_PALETTE.length, count);
                    beacons[goalId] = {
                        goalId,
                        count,
                        layers: BEACON_LAYER_PALETTE.slice(0, layerCount),
                        radiant: count >= 4
                    };
                }
            }
        }
        return { countsByHub, totalActive, roomCount, peers: peers.slice(0, 32), beacons };
    }

    if (app.locals && typeof app.locals === 'object') {
        app.locals.getKoinoniaLiveActivitySummary = () => summarizeLiveActivity(null, null);
        app.locals.getKoinoniaLiveActivityRoster = () => {
            pruneLiveActivity(Date.now());
            const roster = [];
            for (const entry of liveActivityMap.values()) {
                if (!entry || !entry.actorKey) continue;
                roster.push({
                    actorKey: entry.actorKey,
                    actorType: entry.actorType || (entry.badgeKind === 'member' ? 'member' : 'guest'),
                    youthId: entry.youthId ? Number(entry.youthId) : null,
                    displayName: entry.displayName,
                    hub: entry.hubKey,
                    roomKey: entry.roomKey,
                    updatedAt: entry.updatedAt
                });
            }
            return roster;
        };
    }

    app.get('/api/koinonia/public/live-activity', async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const rawRoom = req.query && req.query.roomKey ? String(req.query.roomKey).trim() : '';
            const roomKey = /^[a-z0-9:_-]{2,64}$/i.test(rawRoom) ? rawRoom : null;
            let viewerActorKey = null;
            try {
                const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
                if (actor.mode === 'member' && actor.auth && actor.auth.youthId) {
                    viewerActorKey = deriveOpaqueActorKey('member', actor.auth.youthId);
                } else if (actor.mode === 'guest' && actor.guest) {
                    viewerActorKey = actor.guest.actorKey;
                }
            } catch (_e) {}
            const summary = summarizeLiveActivity(roomKey, viewerActorKey);
            return res.status(200).json({ ok: true, ...summary });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] GET /live-activity failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load live activity.' });
        }
    });

    app.post('/api/koinonia/public/live-activity', async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            if (actor.mode === 'none') {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            for (let i = 0; i < DISALLOWED_FREETEXT_FIELDS.length; i += 1) {
                const badKey = DISALLOWED_FREETEXT_FIELDS[i];
                if (Object.prototype.hasOwnProperty.call(body, badKey) && body[badKey] !== undefined && body[badKey] !== null && String(body[badKey]).trim() !== '') {
                    return res.status(400).json({ ok: false, code: 'FREE_TEXT_NOT_ALLOWED', error: 'Live activity accepts coordinates and room keys only.' });
                }
            }
            const action = String(body.action || 'heartbeat').trim().toLowerCase();
            const rawHub = String(body.hubKey || '').trim().toLowerCase();
            const rawRoom = String(body.roomKey || '').trim();
            if (action !== 'leave' && (!LIVE_ACTIVITY_HUBS.has(rawHub) || !/^[a-z0-9:_-]{2,64}$/i.test(rawRoom))) {
                return res.status(400).json({ ok: false, error: 'Valid hubKey and roomKey are required.' });
            }
            let actorKey, displayName, avatar, badgeKind, memberYouthId = null;
            if (actor.mode === 'member') {
                const youthId = actor.auth && actor.auth.youthId ? Number(actor.auth.youthId) : null;
                memberYouthId = youthId;
                const pref = youthId ? await dbGet(db, `SELECT incognito_mode FROM koinonia_preferences WHERE youth_id = ?`, [youthId]).catch(() => null) : null;
                if (pref && Number(pref.incognito_mode) === 1) {
                    const key = deriveOpaqueActorKey('member', youthId);
                    liveActivityMap.delete(key);
                    const summary = summarizeLiveActivity(/^[a-z0-9:_-]{2,64}$/i.test(rawRoom) ? rawRoom : null, key);
                    return res.status(200).json({ ok: true, hiddenByIncognito: true, ...summary });
                }
                const profile = await loadSafeMemberPublicProfile(actor.auth);
                actorKey = profile.actorKey;
                displayName = /^I Am Loved(?: \d+)?$/.test(String(profile.displayName || '').trim())
                    ? String(profile.displayName).trim()
                    : String(profile.displayName || 'Friend').slice(0, 8);
                avatar = profile.avatar;
                badgeKind = 'member';
            } else {
                actorKey = actor.guest.actorKey;
                displayName = /^I Am Loved(?: \d+)?$/.test(String(actor.guest.displayName || '').trim())
                    ? String(actor.guest.displayName).trim()
                    : String(actor.guest.displayName || 'Friend').slice(0, 8);
                avatar = actor.guest.avatar;
                badgeKind = 'guest';
            }
            if (action === 'leave') {
                liveActivityMap.delete(actorKey);
                const summary = summarizeLiveActivity(/^[a-z0-9:_-]{2,64}$/i.test(rawRoom) ? rawRoom : null, actorKey);
                return res.status(200).json({ ok: true, left: true, ...summary });
            }
            const px = Math.max(-400, Math.min(400, Number.isFinite(Number(body.x)) ? Number(body.x) : 0));
            const py = Math.max(-80, Math.min(200, Number.isFinite(Number(body.y)) ? Number(body.y) : 0));
            const pz = Math.max(-400, Math.min(400, Number.isFinite(Number(body.z)) ? Number(body.z) : 0));
            const heading = Number.isFinite(Number(body.heading)) ? Number(body.heading) : 0;
            liveActivityMap.set(actorKey, {
                actorKey,
                actorType: badgeKind === 'member' ? 'member' : 'guest',
                youthId: memberYouthId,
                displayName, avatar, badgeKind,
                hubKey: rawHub, roomKey: rawRoom,
                x: Number(px.toFixed(2)), y: Number(py.toFixed(2)), z: Number(pz.toFixed(2)),
                heading: Number(heading.toFixed(3)),
                updatedAt: Date.now()
            });
            const summary = summarizeLiveActivity(rawRoom, actorKey);
            return res.status(200).json({ ok: true, actorKey, ...summary });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /live-activity failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to update live activity.' });
        }
    });

    app.post('/api/koinonia/public/goal-beacon', requirePublicBetaAccess, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            if (actor.mode === 'none') {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }
            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            for (let i = 0; i < DISALLOWED_FREETEXT_FIELDS.length; i += 1) {
                const badKey = DISALLOWED_FREETEXT_FIELDS[i];
                if (Object.prototype.hasOwnProperty.call(body, badKey) && body[badKey] !== undefined && body[badKey] !== null && String(body[badKey]).trim() !== '') {
                    return res.status(400).json({ ok: false, code: 'FREE_TEXT_NOT_ALLOWED', error: 'Goal beacons accept roomKey and goalId only.' });
                }
            }
            const roomKey = String(body.roomKey || '').trim();
            const goalId = String(body.goalId || '').trim();
            if (!/^[a-z0-9:_-]{2,64}$/i.test(roomKey) || !/^[a-z0-9:_-]{1,48}$/i.test(goalId)) {
                return res.status(400).json({ ok: false, error: 'Valid roomKey and goalId are required.' });
            }
            const actorKey = actor.mode === 'member'
                ? deriveOpaqueActorKey('member', actor.auth && actor.auth.youthId ? actor.auth.youthId : 0)
                : actor.guest.actorKey;
            pruneLiveActivity();
            const bucketKey = getManilaDateKey() + '::' + roomKey;
            let roomBeacons = layeredBeaconMap.get(bucketKey);
            if (!roomBeacons) {
                roomBeacons = new Map();
                layeredBeaconMap.set(bucketKey, roomBeacons);
            }
            let rec = roomBeacons.get(goalId);
            if (!rec) {
                rec = { goalId, contributors: new Set() };
                roomBeacons.set(goalId, rec);
            }
            rec.contributors.add(actorKey);
            const summary = summarizeLiveActivity(roomKey, actorKey);
            return res.status(200).json({
                ok: true,
                roomKey,
                goalId,
                beacon: summary.beacons[goalId] || { goalId, count: 1, layers: [BEACON_LAYER_PALETTE[0]], radiant: false },
                beacons: summary.beacons
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /goal-beacon failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to light community beacon.' });
        }
    });

    // -----------------------------------------------------------------------
    // GET /api/koinonia/public/places/:slug/showcase — Zero-PII Guest & Member Event Hub Showcase
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/public/places/:slug/showcase', requirePublicBetaAccess, async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const rawSlug = String((req.params && req.params.slug) || '').trim();
            if (!rawSlug) {
                return res.status(400).json({ ok: false, error: 'Place slug is required.' });
            }
            const placeRow = await findPlaceByIdOrSlug(db, rawSlug);
            if (!placeRow) {
                return res.status(404).json({ ok: false, error: 'Koinonia event place not found.' });
            }

            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext }).catch(() => ({ mode: 'none' }));
            const youthId = actor && actor.mode === 'member' && actor.auth && actor.auth.youthId
                ? Number(actor.auth.youthId)
                : null;
            const canonicalSlug = resolveCanonicalPlaceSlug(placeRow.slug);

            if (ALPHA_PLACE_SLUGS.has(canonicalSlug)) {
                const flags = await loadFeatureFlagsFromDb(db);
                const alphaFlag = flags && flags.alpha_youth ? flags.alpha_youth : { state: 'live', note: '' };
                if (alphaFlag.state !== 'live') {
                    const isLeaderPreview = Boolean(actor && actor.mode === 'member' && hasFeaturePreviewPermission(actor.auth));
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
                canEditVideo: false
            });
            return res.status(200).json(showcase);
        } catch (err) {
            console.error('[KOINONIA PUBLIC] GET /places/:slug/showcase failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load public event place showcase.' });
        }
    });

    return {
        resetRateLimiters() {
            guestCreateLimiter.reset();
            guestPatchLimiter.reset();
            cheerCooldowns.clear();
            cheerDailyCounts.clear();
            publicGuestPresence.clear();
            liveInboxMap.clear();
            liveActivityMap.clear();
            layeredBeaconMap.clear();
        }
    };
}

module.exports = {
    mountKoinoniaPublicRoutes
};
