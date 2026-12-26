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

const {
    GUEST_CREATE_RATE_LIMIT,
    GUEST_CREATE_RATE_WINDOW_MS,
    GUEST_PATCH_RATE_LIMIT,
    GUEST_PATCH_RATE_WINDOW_MS,
    PUBLIC_CHEER_COOLDOWN_MS,
    PUBLIC_CHEER_DAILY_CAP,
    PUBLIC_CHEER_EMOTES,
    PUBLIC_CHEER_CALLOUTS,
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
const { sanitizeAvatarConfig } = require('../lib/koinonia-schema');
const { getManilaDateKey, getManilaTimestamp } = require('../lib/ember-haven-schema');

const PUBLIC_PRESENCE_TTL_MS = 60 * 1000;
const PUBLIC_PRESENCE_MAX_ENTRIES = 300;
const MAX_PUBLIC_PRESENCE_RETURNED = 48;
const DISALLOWED_FREETEXT_FIELDS = Object.freeze([
    'message', 'text', 'customText', 'custom_text', 'note', 'comment', 'body', 'chat', 'content', 'prompt'
]);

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
    const cleaned = String(rawName == null ? '' : rawName)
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
        getLiveMemberPresenceEntries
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

    // In-memory public island presence (guests + recent emotes, zero SQLite writes)
    const publicGuestPresence = new Map(); // actorKey -> { actorKey, displayName, avatar, seat, emote, badgeKind, updatedAt }
    const cheerCooldowns = new Map(); // actorKey -> lastCheerMs
    const cheerDailyCounts = new Map(); // `${actorKey}:${dateKey}` -> count

    function prunePublicPresence(nowMs = Date.now()) {
        for (const [key, entry] of publicGuestPresence.entries()) {
            if (!entry || (nowMs - entry.updatedAt) > PUBLIC_PRESENCE_TTL_MS) {
                publicGuestPresence.delete(key);
            }
        }
        if (publicGuestPresence.size > PUBLIC_PRESENCE_MAX_ENTRIES) {
            const oldest = Array.from(publicGuestPresence.values()).sort((a, b) => a.updatedAt - b.updatedAt);
            const excess = publicGuestPresence.size - PUBLIC_PRESENCE_MAX_ENTRIES;
            for (let i = 0; i < excess; i += 1) {
                publicGuestPresence.delete(oldest[i].actorKey);
            }
        }
    }

    async function loadPublicBetaSettings() {
        const row = await dbGet(
            db,
            `SELECT enabled, public_time_limit_enabled, guest_mode_enabled
             FROM koinonia_screentime_settings
             WHERE id = 1`
        );
        const guestModeEnabled = row && row.guest_mode_enabled !== undefined
            ? Boolean(Number(row.guest_mode_enabled))
            : true;
        const publicTimeLimitEnabled = row && row.public_time_limit_enabled !== undefined
            ? Boolean(Number(row.public_time_limit_enabled))
            : false;
        const screenTimeEnabled = row && row.enabled !== undefined
            ? Boolean(Number(row.enabled))
            : true;
        return {
            guestModeEnabled,
            publicTimeLimitEnabled,
            screenTimeEnabled,
            unlimitedBeta: !publicTimeLimitEnabled
        };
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
        let badges = [];
        let hoopsBestScore = 0;
        let bestRescueScore = 0;
        let storiesCompleted = [];

        if (youthId) {
            const [avatarRow, prefRow, hoopsRow, ehRow, storyRows] = await Promise.all([
                dbGet(db, `SELECT robe_color, hair_style, hair_color, skin_tone, accessory FROM koinonia_avatars WHERE youth_id = ?`, [youthId]).catch(() => null),
                dbGet(db, `SELECT public_badges_json FROM koinonia_preferences WHERE youth_id = ?`, [youthId]).catch(() => null),
                dbGet(db, `SELECT COALESCE(MAX(score), 0) AS best_score FROM koinonia_sports_scores WHERE youth_id = ? AND game_slug = 'free-throw-hoops'`, [youthId]).catch(() => null),
                dbGet(db, `SELECT best_rescue_score FROM ember_haven_profiles WHERE youth_id = ?`, [youthId]).catch(() => null),
                dbAll(db, `SELECT story_slug FROM koinonia_story_progress WHERE youth_id = ? AND completions > 0`, [youthId]).catch(() => [])
            ]);
            if (avatarRow) {
                avatar = sanitizeAvatarConfig(avatarRow, { strict: false });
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

        const displayName = formatSafeShortFirstName(
            (member && member.name) || (auth && auth.username) || 'Friend',
            'Friend'
        );
        const actorKey = deriveOpaqueActorKey('member', youthId || (auth && auth.userId) || 'staff');

        return {
            actorKey,
            displayName,
            avatar,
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
                guestModeEnabled: settings.guestModeEnabled,
                publicTimeLimitEnabled: settings.publicTimeLimitEnabled,
                unlimitedBeta: settings.unlimitedBeta,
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
                return res.status(200).json({
                    ok: true,
                    mode: 'member',
                    profile,
                    hasPendingGuestMerge: hasPendingGuestCookie,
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
                    guestModeEnabled: settings.guestModeEnabled,
                    publicTimeLimitEnabled: settings.publicTimeLimitEnabled,
                    unlimitedBeta: settings.unlimitedBeta
                });
            }

            return res.status(200).json({
                ok: true,
                mode: 'none',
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
                existingPresence.updatedAt = Date.now();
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
    app.post('/api/koinonia/public/guest/progress', async (req, res) => {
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
    // GET /api/koinonia/public/presence (ZERO raw IDs / ZERO PII / Honors incognito_mode)
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/public/presence', async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            prunePublicPresence();
            const entries = [];
            const seenKeys = new Set();

            // 1. Safe projection of online non-incognito FOG members (if live presence callback wired)
            if (typeof getLiveMemberPresenceEntries === 'function') {
                const memberEntries = getLiveMemberPresenceEntries() || [];
                if (memberEntries.length > 0) {
                    const incognitoRows = await dbAll(
                        db,
                        `SELECT youth_id FROM koinonia_preferences WHERE incognito_mode = 1`
                    ).catch(() => []);
                    const incognitoSet = new Set(incognitoRows.map((r) => Number(r.youth_id)));

                    for (let i = 0; i < memberEntries.length; i += 1) {
                        const m = memberEntries[i];
                        if (!m || incognitoSet.has(Number(m.youthId))) continue;
                        const actorKey = deriveOpaqueActorKey('member', m.youthId);
                        if (seenKeys.has(actorKey)) continue;
                        seenKeys.add(actorKey);
                        const guestOverlay = publicGuestPresence.get(actorKey);
                        entries.push({
                            actorKey,
                            displayName: formatSafeShortFirstName(m.displayName, 'Friend'),
                            avatar: sanitizeAvatarConfig(m.avatar, { strict: false }),
                            seat: m.seatIndex != null ? Number(m.seatIndex) : null,
                            emote: guestOverlay && guestOverlay.emote ? guestOverlay.emote : null,
                            badgeKind: 'member'
                        });
                    }
                }
            }

            // 2. Online public guests (and any member who updated via public presence)
            for (const item of publicGuestPresence.values()) {
                if (seenKeys.has(item.actorKey)) continue;
                seenKeys.add(item.actorKey);
                entries.push({
                    actorKey: item.actorKey,
                    displayName: String(item.displayName || 'Guest').slice(0, 8),
                    avatar: sanitizeAvatarConfig(item.avatar, { strict: false }),
                    seat: item.seat != null ? Number(item.seat) : null,
                    emote: item.emote || null,
                    badgeKind: item.badgeKind === 'member' ? 'member' : 'guest'
                });
            }

            return res.status(200).json({
                ok: true,
                onlineCount: entries.length,
                visitors: entries.slice(0, MAX_PUBLIC_PRESENCE_RETURNED)
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] GET /presence failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to load public presence.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/koinonia/public/presence — In-memory public heartbeat
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/public/presence', async (req, res) => {
        setPublicNoStoreHeaders(res);
        try {
            const actor = await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext });
            if (actor.mode === 'none') {
                return res.status(401).json({ ok: false, error: 'Active guest or member session required.' });
            }

            const body = (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) ? req.body : {};
            let seat = null;
            if (body.seat !== undefined && body.seat !== null && body.seat !== '') {
                const parsed = Number(body.seat);
                if (!Number.isInteger(parsed) || parsed < 0 || parsed > 11) {
                    return res.status(400).json({ ok: false, error: 'seat must be an integer 0..11 or null.' });
                }
                seat = parsed;
            }

            let actorKey;
            let displayName;
            let avatar;
            let badgeKind;

            if (actor.mode === 'member') {
                // Respect Matthew 6 incognito_mode for members
                const youthId = actor.auth && actor.auth.youthId ? Number(actor.auth.youthId) : null;
                if (youthId) {
                    const pref = await dbGet(db, `SELECT incognito_mode FROM koinonia_preferences WHERE youth_id = ?`, [youthId]).catch(() => null);
                    if (pref && Number(pref.incognito_mode) === 1) {
                        const key = deriveOpaqueActorKey('member', youthId);
                        publicGuestPresence.delete(key);
                        return res.status(200).json({ ok: true, hiddenByIncognito: true });
                    }
                }
                const profile = await loadSafeMemberPublicProfile(actor.auth);
                actorKey = profile.actorKey;
                displayName = profile.displayName;
                avatar = profile.avatar;
                badgeKind = 'member';
            } else {
                actorKey = actor.guest.actorKey;
                displayName = actor.guest.displayName;
                avatar = actor.guest.avatar;
                badgeKind = 'guest';
            }

            const prev = publicGuestPresence.get(actorKey);
            publicGuestPresence.set(actorKey, {
                actorKey,
                displayName,
                avatar,
                seat,
                emote: prev && prev.emote && (Date.now() - (prev.emoteAt || 0) < 12000) ? prev.emote : null,
                emoteAt: prev ? prev.emoteAt : 0,
                badgeKind,
                updatedAt: Date.now()
            });
            prunePublicPresence();

            return res.status(200).json({
                ok: true,
                actorKey,
                seat
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /presence failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to update public presence.' });
        }
    });

    // -----------------------------------------------------------------------
    // POST /api/koinonia/public/cheers — Preset Emotes/Callouts ONLY (HTTP 400 on free text)
    // -----------------------------------------------------------------------
    app.post('/api/koinonia/public/cheers', async (req, res) => {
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
                        code: 'FREE_TEXT_NOT_ALLOWED',
                        error: 'Koinonia uses safe preset cheers and emotes only — free-text chat is disabled.'
                    });
                }
            }

            const emoteKey = String(body.emote || body.reaction || 'wave').trim();
            const calloutKey = body.callout !== undefined && body.callout !== null && body.callout !== ''
                ? String(body.callout).trim()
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

            const actorKey = actor.mode === 'member'
                ? deriveOpaqueActorKey('member', (actor.auth && (actor.auth.youthId || actor.auth.userId)) || 'staff')
                : actor.guest.actorKey;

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

            return res.status(200).json({
                ok: true,
                actorKey,
                emote: emoteKey,
                emoteEmoji: PUBLIC_CHEER_EMOTES[emoteKey],
                callout: calloutKey,
                calloutLabel: PUBLIC_CHEER_CALLOUTS[calloutKey],
                remainingToday: Math.max(0, PUBLIC_CHEER_DAILY_CAP - (sentToday + 1))
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /cheers failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to send cheer.' });
        }
    });

    // -----------------------------------------------------------------------
    // GET /api/koinonia/public/places — Safe Read-Only Landmarks Projection
    // -----------------------------------------------------------------------
    app.get('/api/koinonia/public/places', async (_req, res) => {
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
    app.post('/api/koinonia/public/logout', async (req, res) => {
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
                isExploring: Boolean(result.isExploring),
                welcomeSent: Boolean(result.welcomeSent)
            });
        } catch (err) {
            console.error('[KOINONIA PUBLIC] POST /merge failed:', err && err.message ? err.message : err);
            return res.status(500).json({ ok: false, error: 'Unable to merge guest progress right now.' });
        }
    });

    return {
        resetRateLimiters() {
            guestCreateLimiter.reset();
            guestPatchLimiter.reset();
            cheerCooldowns.clear();
            cheerDailyCounts.clear();
            publicGuestPresence.clear();
        }
    };
}

module.exports = {
    mountKoinoniaPublicRoutes
};
