'use strict';

/**
 * FOG Portal v187 — Koinonia Public Open-World Guest Engine & Atomic Merge
 * lib/koinonia-guest.js
 *
 * Zero external npm packages (Node built-in `crypto` only).
 * Strict youth-safety & privacy contract:
 * - Zero PII collected or exposed for guests (8-char sanitized nickname + whitelisted avatar enums only)
 * - Raw guest session tokens are NEVER stored in SQLite (SHA-256 hex digest only)
 * - Authenticated FOG member sessions ALWAYS take precedence over guest cookies
 * - Atomic BEGIN IMMEDIATE merge never inflates real-life `point_transactions`
 */

const crypto = require('crypto');
const {
    DEFAULT_AVATAR_CONFIG,
    KOINONIA_AVATAR_OPTIONS,
    AVATAR_HEX_PALETTE,
    sanitizeAvatarConfig,
    FELLOWSHIP_REACTIONS,
    FELLOWSHIP_PRESETS
} = require('./koinonia-schema');
const { getManilaTimestamp } = require('./ember-haven-schema');

const GUEST_COOKIE_NAME = 'koinonia_guest_sid';
const GUEST_TTL_DAYS = 30;
const GUEST_TTL_MS = GUEST_TTL_DAYS * 24 * 60 * 60 * 1000;
const MAX_ACTIVE_GUESTS = 5000;
const MAX_PROGRESS_JSON_BYTES = 8 * 1024;
const GUEST_CREATE_RATE_LIMIT = 5;
const GUEST_CREATE_RATE_WINDOW_MS = 10 * 60 * 1000;
const GUEST_PATCH_RATE_LIMIT = 20;
const GUEST_PATCH_RATE_WINDOW_MS = 10 * 60 * 1000;
const PUBLIC_CHEER_COOLDOWN_MS = 2500;
const PUBLIC_CHEER_DAILY_CAP = 30;
const PRUNE_MIN_INTERVAL_MS = 10 * 60 * 1000;
const FORCE_SECURE_GUEST_COOKIE = /^true$/i.test(process.env.KOINONIA_SESSION_COOKIE_SECURE || '');

const ALLOWED_STORY_SLUGS = Object.freeze(new Set([
    'good_samaritan',
    'lost_sheep',
    'prodigal_son',
    'noahs_ark',
    'red_sea',
    'daniel_lions',
    'david_goliath'
]));

const BLOCKED_NICKNAME_TOKENS = Object.freeze(new Set([
    // Reserved / impersonation terms
    'admin', 'admins', 'pastor', 'pastors', 'fog', 'fogmin', 'mod', 'mods',
    'staff', 'leader', 'leaders', 'shepherd', 'torch', 'jesus', 'christ',
    'god', 'lord', 'yahweh', 'jehovah', 'holy', 'priest', 'bishop', 'owner',
    'system', 'support', 'official', 'root', 'super',
    // Common profanity / unsafe tokens (English & Tagalog)
    'fuck', 'fucker', 'fuk', 'fck', 'shit', 'sh1t', 'bitch', 'btch',
    'ass', 'asshole', 'dick', 'cock', 'cunt', 'slut', 'whore', 'bastard',
    'nigger', 'nigga', 'fag', 'faggot', 'porn', 'sex', 'sexy', 'nude',
    'nazi', 'hitler', 'pussy', 'damn', 'crap', 'wtf', 'stfu', 'kill',
    'rape', 'suck', 'boob', 'boobs', 'penis', 'vagina', 'hell',
    'puta', 'putang', 'gago', 'gagu', 'tanga', 'bobo', 'ulol', 'pakyu',
    'tarantado', 'kantot', 'kupal', 'puki', 'tite', 'burat', 'hindot'
]));

const BLOCKED_NICKNAME_SUBSTRINGS = Object.freeze([
    'admin', 'pastor', 'staff', 'leader', 'shepherd', 'jesus',
    'fuck', 'shit', 'bitch', 'cunt', 'nigg', 'porn', 'nazi', 'puta', 'pakyu', 'gago'
]);

const PUBLIC_CHEER_EMOTES = Object.freeze({
    ...FELLOWSHIP_REACTIONS,
    wave: '👋',
    star: '⭐'
});

const PUBLIC_CHEER_CALLOUTS = Object.freeze({
    ...FELLOWSHIP_PRESETS,
    hi_there: 'Hi there!',
    lets_play: "Let's play!",
    great_work: 'Great job!',
    welcome: 'Welcome!',
    nice_shot: 'Nice shot!',
    good_game: 'Good game!'
});

// v193 — Shared In-Memory Live Peer Inbox (ZERO SQLite writes, 25 items max/actor, 10-minute TTL)
const LIVE_INBOX_MAX_PER_ACTOR = 25;
const LIVE_INBOX_TTL_MS = 10 * 60 * 1000;

function ensureLiveInboxMap(appLocals) {
    if (appLocals && appLocals.koinoniaLiveInbox instanceof Map) {
        return appLocals.koinoniaLiveInbox;
    }
    const map = new Map();
    if (appLocals && typeof appLocals === 'object') {
        appLocals.koinoniaLiveInbox = map;
    }
    return map;
}

function pruneLiveInboxList(list, nowMs = Date.now()) {
    if (!Array.isArray(list) || list.length === 0) return [];
    const cutoff = nowMs - LIVE_INBOX_TTL_MS;
    const kept = [];
    for (let i = 0; i < list.length; i += 1) {
        const item = list[i];
        if (!item) continue;
        const ts = typeof item.createdAtMs === 'number' ? item.createdAtMs : Date.parse(item.createdAt || '');
        if (!Number.isFinite(ts) || ts >= cutoff) {
            kept.push(item);
        }
    }
    if (kept.length > LIVE_INBOX_MAX_PER_ACTOR) {
        return kept.slice(kept.length - LIVE_INBOX_MAX_PER_ACTOR);
    }
    return kept;
}

function pushLiveInboxNotification(appLocals, targetActorKey, payload = {}) {
    const cleanTarget = String(targetActorKey || '').trim();
    if (!cleanTarget || cleanTarget.length > 64) return null;
    const inboxMap = ensureLiveInboxMap(appLocals);
    const nowMs = Date.now();
    const existing = pruneLiveInboxList(inboxMap.get(cleanTarget), nowMs);
    const notif = {
        id: `n_${nowMs.toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
        kind: String(payload.kind || 'greeting'),
        fromActorKey: String(payload.fromActorKey || '').slice(0, 64),
        fromName: String(payload.fromName || 'Friend').slice(0, 8),
        fromAvatar: payload.fromAvatar && typeof payload.fromAvatar === 'object' ? { ...payload.fromAvatar } : null,
        presetCode: payload.presetCode ? String(payload.presetCode).slice(0, 32) : null,
        emote: payload.emote ? String(payload.emote).slice(0, 24) : null,
        emoteEmoji: payload.emoteEmoji ? String(payload.emoteEmoji).slice(0, 8) : null,
        code: payload.code ? String(payload.code).slice(0, 12) : null,
        missionSlug: payload.missionSlug ? String(payload.missionSlug).slice(0, 40) : null,
        label: String(payload.label || 'Hi there!').slice(0, 96),
        createdAt: new Date(nowMs).toISOString(),
        createdAtMs: nowMs,
        read: false
    };
    existing.push(notif);
    const trimmed = existing.length > LIVE_INBOX_MAX_PER_ACTOR
        ? existing.slice(existing.length - LIVE_INBOX_MAX_PER_ACTOR)
        : existing;
    inboxMap.set(cleanTarget, trimmed);
    return {
        id: notif.id,
        kind: notif.kind,
        fromActorKey: notif.fromActorKey,
        fromName: notif.fromName,
        fromAvatar: notif.fromAvatar,
        presetCode: notif.presetCode,
        emote: notif.emote,
        emoteEmoji: notif.emoteEmoji,
        code: notif.code,
        missionSlug: notif.missionSlug,
        label: notif.label,
        createdAt: notif.createdAt,
        read: notif.read
    };
}

function getLiveInboxSnapshot(appLocals, actorKey) {
    const cleanKey = String(actorKey || '').trim();
    if (!cleanKey) {
        return { incomingNotifications: [], unreadNotificationsCount: 0 };
    }
    const inboxMap = ensureLiveInboxMap(appLocals);
    const nowMs = Date.now();
    const kept = pruneLiveInboxList(inboxMap.get(cleanKey), nowMs);
    if (kept.length === 0) {
        inboxMap.delete(cleanKey);
        return { incomingNotifications: [], unreadNotificationsCount: 0 };
    }
    inboxMap.set(cleanKey, kept);
    let unreadCount = 0;
    const items = kept.slice().reverse().map((n) => {
        if (!n.read) unreadCount += 1;
        return {
            id: n.id,
            kind: n.kind,
            fromActorKey: n.fromActorKey,
            fromName: n.fromName,
            fromAvatar: n.fromAvatar,
            presetCode: n.presetCode,
            emote: n.emote,
            emoteEmoji: n.emoteEmoji,
            code: n.code,
            missionSlug: n.missionSlug,
            label: n.label,
            createdAt: n.createdAt,
            read: Boolean(n.read)
        };
    });
    return {
        incomingNotifications: items,
        unreadNotificationsCount: unreadCount
    };
}

function ackLiveInboxNotifications(appLocals, actorKey, { ids = null, all = false } = {}) {
    const cleanKey = String(actorKey || '').trim();
    if (!cleanKey) {
        return { incomingNotifications: [], unreadNotificationsCount: 0, markedCount: 0 };
    }
    const inboxMap = ensureLiveInboxMap(appLocals);
    const nowMs = Date.now();
    const kept = pruneLiveInboxList(inboxMap.get(cleanKey), nowMs);
    const idSet = Array.isArray(ids) ? new Set(ids.map((x) => String(x || '').trim()).filter(Boolean)) : null;
    let markedCount = 0;
    for (let i = 0; i < kept.length; i += 1) {
        if (kept[i].read) continue;
        if (all || (idSet && idSet.has(kept[i].id))) {
            kept[i].read = true;
            markedCount += 1;
        }
    }
    if (kept.length > 0) inboxMap.set(cleanKey, kept);
    else inboxMap.delete(cleanKey);
    const snap = getLiveInboxSnapshot(appLocals, cleanKey);
    return { ...snap, markedCount };
}

// Process-scoped ephemeral salt for opaque actorKey hashing (never raw DB IDs)
const RUNTIME_ACTOR_SALT = crypto.randomBytes(32);

let lastPruneAttemptMs = 0;

// Serialize BEGIN IMMEDIATE transactions cleanly per SQLite db instance
const txQueues = new WeakMap();

function dbRun(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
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

function runImmediateTransaction(db, work) {
    const prev = txQueues.get(db) || Promise.resolve();
    const run = prev.then(async () => {
        await dbRun(db, 'BEGIN IMMEDIATE');
        try {
            const result = await work();
            await dbRun(db, 'COMMIT');
            return result;
        } catch (err) {
            try {
                await dbRun(db, 'ROLLBACK');
            } catch (_rbErr) {}
            throw err;
        }
    });
    txQueues.set(db, run.catch(() => {}));
    return run;
}

function parseCookiesFromRequest(req) {
    const cookies = Object.create(null);
    const header = req && req.headers ? req.headers.cookie : '';
    if (!header || typeof header !== 'string') return cookies;
    const parts = header.split(';');
    for (let i = 0; i < parts.length; i += 1) {
        const segment = parts[i].trim();
        if (!segment) continue;
        const eqIdx = segment.indexOf('=');
        if (eqIdx <= 0) continue;
        const name = segment.slice(0, eqIdx).trim();
        const rawVal = segment.slice(eqIdx + 1).trim();
        try {
            cookies[name] = decodeURIComponent(rawVal);
        } catch (_err) {
            cookies[name] = rawVal;
        }
    }
    return cookies;
}

function appendSetCookieHeader(res, cookieStr) {
    const existing = res.getHeader('Set-Cookie');
    if (!existing) {
        res.setHeader('Set-Cookie', cookieStr);
    } else if (Array.isArray(existing)) {
        res.setHeader('Set-Cookie', [...existing, cookieStr]);
    } else {
        res.setHeader('Set-Cookie', [existing, cookieStr]);
    }
}

function shouldUseSecureGuestCookie(req) {
    if (FORCE_SECURE_GUEST_COOKIE) return true;
    if (req && req.socket && req.socket.encrypted) return true;
    const xfProto = req && req.headers ? String(req.headers['x-forwarded-proto'] || '') : '';
    const firstProto = xfProto.split(',')[0].trim().toLowerCase();
    return firstProto === 'https';
}

function setGuestSessionCookie(req, res, rawToken, expiresAtIso) {
    const maxAgeSec = Math.max(60, Math.floor((Date.parse(expiresAtIso) - Date.now()) / 1000) || (GUEST_TTL_DAYS * 86400));
    const attrs = [
        `${GUEST_COOKIE_NAME}=${encodeURIComponent(String(rawToken))}`,
        'HttpOnly',
        'SameSite=Lax',
        'Path=/',
        `Max-Age=${maxAgeSec}`
    ];
    if (shouldUseSecureGuestCookie(req)) {
        attrs.push('Secure');
    }
    appendSetCookieHeader(res, attrs.join('; '));
}

function clearGuestSessionCookie(req, res) {
    const attrs = [
        `${GUEST_COOKIE_NAME}=`,
        'HttpOnly',
        'SameSite=Lax',
        'Path=/',
        'Max-Age=0',
        'Expires=Thu, 01 Jan 1970 00:00:00 GMT'
    ];
    if (shouldUseSecureGuestCookie(req)) {
        attrs.push('Secure');
    }
    appendSetCookieHeader(res, attrs.join('; '));
}

function getGuestCookieToken(req) {
    const cookies = parseCookiesFromRequest(req);
    const token = cookies[GUEST_COOKIE_NAME];
    if (typeof token !== 'string' || token.length < 16 || token.length > 256) return null;
    return token;
}

function hashGuestToken(rawToken) {
    return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function generateRawGuestToken() {
    return crypto.randomBytes(32).toString('base64url');
}

function generateGuestUuid() {
    if (typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    const bytes = crypto.randomBytes(16);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = bytes.toString('hex');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function deriveOpaqueActorKey(kind, rawId, customSalt = null) {
    const salt = customSalt || RUNTIME_ACTOR_SALT;
    return crypto
        .createHmac('sha256', salt)
        .update(`${String(kind)}:${String(rawId)}`)
        .digest('hex')
        .slice(0, 24);
}

/**
 * Sanitize & validate a public guest nickname:
 * - trim & collapse spaces
 * - allowlist [A-Za-z0-9 ] ONLY
 * - length 2..8 characters
 * - blocks reserved/impersonation/profanity tokens with calm message
 */
function sanitizeGuestDisplayName(raw) {
    if (typeof raw !== 'string') {
        return {
            ok: false,
            code: 'INVALID_DISPLAY_NAME',
            message: 'Please choose a short nickname (2 to 8 letters or numbers).'
        };
    }

    const collapsed = raw.trim().replace(/\s+/g, ' ');
    if (collapsed.length < 2) {
        return {
            ok: false,
            code: 'NAME_TOO_SHORT',
            message: 'Please choose a nickname with at least 2 characters.'
        };
    }
    if (collapsed.length > 8) {
        return {
            ok: false,
            code: 'NAME_TOO_LONG',
            message: 'Please keep your nickname to 8 characters or fewer.'
        };
    }
    if (!/^[A-Za-z0-9 ]+$/.test(collapsed)) {
        return {
            ok: false,
            code: 'INVALID_CHARACTERS',
            message: 'Nicknames can use letters, numbers, and spaces only.'
        };
    }

    const lower = collapsed.toLowerCase();
    const compact = lower.replace(/\s+/g, '');
    const compactAlpha = compact.replace(/\d+/g, '');
    const { isIgnBlocked } = require('./koinonia-ign-moderation');
    if (isIgnBlocked(collapsed)) {
        return { ok: false, code: 'NAME_NOT_ALLOWED', message: 'Please choose a kind, family-friendly nickname for Koinonia.' };
    }
    const tokens = lower.split(' ').filter(Boolean);

    if (BLOCKED_NICKNAME_TOKENS.has(compact) || (compactAlpha && BLOCKED_NICKNAME_TOKENS.has(compactAlpha))) {
        return {
            ok: false,
            code: 'RESERVED_OR_DISALLOWED_NAME',
            message: 'That nickname is reserved or unavailable. Please pick another friendly name.'
        };
    }
    for (let i = 0; i < tokens.length; i += 1) {
        const tokAlpha = tokens[i].replace(/\d+/g, '');
        if (BLOCKED_NICKNAME_TOKENS.has(tokens[i]) || (tokAlpha && BLOCKED_NICKNAME_TOKENS.has(tokAlpha))) {
            return {
                ok: false,
                code: 'RESERVED_OR_DISALLOWED_NAME',
                message: 'That nickname is reserved or unavailable. Please pick another friendly name.'
            };
        }
    }
    for (let i = 0; i < BLOCKED_NICKNAME_SUBSTRINGS.length; i += 1) {
        if (compact.includes(BLOCKED_NICKNAME_SUBSTRINGS[i])) {
            return {
                ok: false,
                code: 'RESERVED_OR_DISALLOWED_NAME',
                message: 'That nickname is reserved or unavailable. Please pick another friendly name.'
            };
        }
    }

    return {
        ok: true,
        displayName: collapsed
    };
}

function sanitizeReferralTag(raw) {
    if (raw === null || raw === undefined) return null;
    const cleaned = String(raw)
        .trim()
        .replace(/[^A-Za-z0-9_-]/g, '')
        .slice(0, 32);
    return cleaned || null;
}

/**
 * Strict validation against koinonia-avatar.js whitelisted enums.
 * Supports `robe` / `robeColor` / `robe_color` and `prop` / `accessory`.
 * Rejects invalid enums, arbitrary keys, URLs, or uploads.
 */
function validateGuestAvatar(raw, options = {}) {
    const strict = options.strict !== false;
    if (raw === undefined || raw === null) {
        return { ok: true, avatar: { ...DEFAULT_AVATAR_CONFIG } };
    }
    if (typeof raw !== 'object' || Array.isArray(raw)) {
        if (!strict) return { ok: true, avatar: { ...DEFAULT_AVATAR_CONFIG } };
        return {
            ok: false,
            code: 'INVALID_AVATAR',
            field: 'avatar',
            message: 'Avatar must be a valid preset selection.'
        };
    }

    const normalized = {};
    const keys = Object.keys(raw);
    for (let i = 0; i < keys.length; i += 1) {
        const key = keys[i];
        if (key === 'robe') {
            normalized.robeColor = raw[key];
        } else if (key === 'prop') {
            normalized.accessory = raw[key];
        } else {
            normalized[key] = raw[key];
        }
    }

    const res = sanitizeAvatarConfig(normalized, { strict, base: options.base || DEFAULT_AVATAR_CONFIG });
    if (strict) {
        if (!res.ok) {
            return {
                ok: false,
                code: 'INVALID_AVATAR_OPTION',
                field: res.field || 'avatar',
                message: `Invalid avatar option for "${res.field || 'avatar'}".`
            };
        }
        return { ok: true, avatar: res.config };
    }
    return { ok: true, avatar: res };
}

function parseSafeProgressJson(rawJson) {
    const empty = {
        hoopsBestScore: 0,
        hoopsRoundsPlayed: 0,
        bestRescueScore: 0,
        storiesCompleted: [],
        storyBestScores: {},
        alphaSessionsPlayed: [],
        badges: [],
        gamesCompleted: 0,
        visitCount: 1
    };
    if (!rawJson) return empty;
    try {
        const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return empty;
        const result = { ...empty };
        if (Number.isFinite(Number(parsed.hoopsBestScore))) {
            result.hoopsBestScore = Math.max(0, Math.min(300, Math.floor(Number(parsed.hoopsBestScore))));
        }
        if (Number.isFinite(Number(parsed.hoopsRoundsPlayed))) {
            result.hoopsRoundsPlayed = Math.max(0, Math.min(5000, Math.floor(Number(parsed.hoopsRoundsPlayed))));
        }
        if (Number.isFinite(Number(parsed.bestRescueScore))) {
            result.bestRescueScore = Math.max(0, Math.min(50000, Math.floor(Number(parsed.bestRescueScore))));
        }
        if (Number.isFinite(Number(parsed.gamesCompleted))) {
            result.gamesCompleted = Math.max(0, Math.min(5000, Math.floor(Number(parsed.gamesCompleted))));
        }
        if (Number.isFinite(Number(parsed.visitCount))) {
            result.visitCount = Math.max(1, Math.min(10000, Math.floor(Number(parsed.visitCount))));
        }
        if (Array.isArray(parsed.storiesCompleted)) {
            result.storiesCompleted = [...new Set(
                parsed.storiesCompleted
                    .map((s) => String(s || '').trim())
                    .filter((s) => ALLOWED_STORY_SLUGS.has(s))
            )].slice(0, 12);
        }
        if (parsed.storyBestScores && typeof parsed.storyBestScores === 'object' && !Array.isArray(parsed.storyBestScores)) {
            const scores = {};
            for (const [slug, val] of Object.entries(parsed.storyBestScores)) {
                if (ALLOWED_STORY_SLUGS.has(slug) && Number.isFinite(Number(val))) {
                    scores[slug] = Math.max(0, Math.min(50000, Math.floor(Number(val))));
                }
            }
            result.storyBestScores = scores;
        }
        if (Array.isArray(parsed.alphaSessionsPlayed)) {
            result.alphaSessionsPlayed = [...new Set(
                parsed.alphaSessionsPlayed
                    .map((n) => Math.floor(Number(n)))
                    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 10)
            )].sort((a, b) => a - b);
        }
        if (Array.isArray(parsed.badges)) {
            result.badges = [...new Set(
                parsed.badges
                    .map((b) => String(b || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32))
                    .filter(Boolean)
            )].slice(0, 32);
        }
        return result;
    } catch (_err) {
        return empty;
    }
}

const ALLOWED_PROGRESS_PATCH_KEYS = Object.freeze(new Set([
    'hoopsBestScore',
    'hoopsRoundsPlayed',
    'bestRescueScore',
    'storiesCompleted',
    'storyBestScores',
    'alphaSessionsPlayed',
    'badges',
    'gamesCompleted',
    'visitCount'
]));

function mergeAndValidateGuestProgress(existingProgress, patchInput) {
    if (!patchInput || typeof patchInput !== 'object' || Array.isArray(patchInput)) {
        return { ok: false, code: 'INVALID_PROGRESS', message: 'Progress payload must be an object.' };
    }
    const keys = Object.keys(patchInput);
    for (let i = 0; i < keys.length; i += 1) {
        if (!ALLOWED_PROGRESS_PATCH_KEYS.has(keys[i])) {
            return { ok: false, code: 'UNKNOWN_PROGRESS_KEY', message: `Unsupported progress field "${keys[i]}".` };
        }
    }

    const base = parseSafeProgressJson(existingProgress);
    const next = {
        hoopsBestScore: base.hoopsBestScore,
        hoopsRoundsPlayed: base.hoopsRoundsPlayed,
        bestRescueScore: base.bestRescueScore,
        storiesCompleted: [...base.storiesCompleted],
        storyBestScores: { ...base.storyBestScores },
        alphaSessionsPlayed: [...base.alphaSessionsPlayed],
        badges: [...base.badges],
        gamesCompleted: base.gamesCompleted,
        visitCount: base.visitCount
    };

    if (patchInput.hoopsBestScore !== undefined) {
        const v = Number(patchInput.hoopsBestScore);
        if (!Number.isFinite(v) || v < 0 || v > 300) {
            return { ok: false, code: 'INVALID_HOOPS_SCORE', message: 'hoopsBestScore must be between 0 and 300.' };
        }
        next.hoopsBestScore = Math.max(next.hoopsBestScore, Math.floor(v));
    }
    if (patchInput.hoopsRoundsPlayed !== undefined) {
        const v = Number(patchInput.hoopsRoundsPlayed);
        if (!Number.isFinite(v) || v < 0 || v > 5000) {
            return { ok: false, code: 'INVALID_ROUNDS', message: 'hoopsRoundsPlayed out of bounds.' };
        }
        next.hoopsRoundsPlayed = Math.max(next.hoopsRoundsPlayed, Math.floor(v));
    }
    if (patchInput.bestRescueScore !== undefined) {
        const v = Number(patchInput.bestRescueScore);
        if (!Number.isFinite(v) || v < 0 || v > 50000) {
            return { ok: false, code: 'INVALID_RESCUE_SCORE', message: 'bestRescueScore must be between 0 and 50000.' };
        }
        next.bestRescueScore = Math.max(next.bestRescueScore, Math.floor(v));
    }
    if (patchInput.gamesCompleted !== undefined) {
        const v = Number(patchInput.gamesCompleted);
        if (!Number.isFinite(v) || v < 0 || v > 5000) {
            return { ok: false, code: 'INVALID_GAMES_COUNT', message: 'gamesCompleted out of bounds.' };
        }
        next.gamesCompleted = Math.max(next.gamesCompleted, Math.floor(v));
    }
    if (patchInput.visitCount !== undefined) {
        const v = Number(patchInput.visitCount);
        if (!Number.isFinite(v) || v < 1 || v > 10000) {
            return { ok: false, code: 'INVALID_VISIT_COUNT', message: 'visitCount out of bounds.' };
        }
        next.visitCount = Math.max(next.visitCount, Math.floor(v));
    }
    if (patchInput.storiesCompleted !== undefined) {
        if (!Array.isArray(patchInput.storiesCompleted) || patchInput.storiesCompleted.length > 12) {
            return { ok: false, code: 'INVALID_STORIES', message: 'storiesCompleted must be an array of valid story slugs.' };
        }
        const merged = new Set(next.storiesCompleted);
        for (let i = 0; i < patchInput.storiesCompleted.length; i += 1) {
            const slug = String(patchInput.storiesCompleted[i] || '').trim();
            if (!ALLOWED_STORY_SLUGS.has(slug)) {
                return { ok: false, code: 'INVALID_STORY_SLUG', message: `Invalid story slug "${slug}".` };
            }
            merged.add(slug);
        }
        next.storiesCompleted = [...merged];
    }
    if (patchInput.storyBestScores !== undefined) {
        if (!patchInput.storyBestScores || typeof patchInput.storyBestScores !== 'object' || Array.isArray(patchInput.storyBestScores)) {
            return { ok: false, code: 'INVALID_STORY_SCORES', message: 'storyBestScores must be an object.' };
        }
        for (const [slug, rawScore] of Object.entries(patchInput.storyBestScores)) {
            if (!ALLOWED_STORY_SLUGS.has(slug)) {
                return { ok: false, code: 'INVALID_STORY_SLUG', message: `Invalid story slug "${slug}".` };
            }
            const score = Number(rawScore);
            if (!Number.isFinite(score) || score < 0 || score > 50000) {
                return { ok: false, code: 'INVALID_STORY_SCORE', message: 'Story score out of bounds.' };
            }
            next.storyBestScores[slug] = Math.max(next.storyBestScores[slug] || 0, Math.floor(score));
        }
    }
    if (patchInput.alphaSessionsPlayed !== undefined) {
        if (!Array.isArray(patchInput.alphaSessionsPlayed) || patchInput.alphaSessionsPlayed.length > 10) {
            return { ok: false, code: 'INVALID_ALPHA_SESSIONS', message: 'alphaSessionsPlayed must be an array of session numbers 1..10.' };
        }
        const merged = new Set(next.alphaSessionsPlayed);
        for (let i = 0; i < patchInput.alphaSessionsPlayed.length; i += 1) {
            const num = Math.floor(Number(patchInput.alphaSessionsPlayed[i]));
            if (!Number.isFinite(num) || num < 1 || num > 10) {
                return { ok: false, code: 'INVALID_ALPHA_SESSION', message: 'Alpha session numbers must be 1..10.' };
            }
            merged.add(num);
        }
        next.alphaSessionsPlayed = [...merged].sort((a, b) => a - b);
    }
    if (patchInput.badges !== undefined) {
        if (!Array.isArray(patchInput.badges) || patchInput.badges.length > 32) {
            return { ok: false, code: 'INVALID_BADGES', message: 'badges must be an array of up to 32 badge IDs.' };
        }
        const merged = new Set(next.badges);
        for (let i = 0; i < patchInput.badges.length; i += 1) {
            const rawBadge = String(patchInput.badges[i] || '').trim().toLowerCase();
            if (!/^[a-z0-9_-]{2,32}$/.test(rawBadge)) {
                return { ok: false, code: 'INVALID_BADGE_ID', message: 'Badge IDs must be 2–32 alphanumeric/slug characters.' };
            }
            merged.add(rawBadge);
        }
        next.badges = [...merged].slice(0, 32);
    }

    const serialized = JSON.stringify(next);
    if (Buffer.byteLength(serialized, 'utf8') > MAX_PROGRESS_JSON_BYTES) {
        return { ok: false, code: 'PROGRESS_TOO_LARGE', message: 'Guest progress exceeds maximum allowed size.' };
    }
    return { ok: true, progress: next, json: serialized };
}

function createInMemoryRateLimiter({ limit, windowMs, maxKeys = 2048 }) {
    const buckets = new Map();
    return {
        check(key, nowMs = Date.now()) {
            const bucketKey = String(key || 'unknown');
            const cutoff = nowMs - windowMs;
            let entries = buckets.get(bucketKey);
            if (!entries) {
                if (buckets.size >= maxKeys) {
                    // Evict stale entries first
                    for (const [k, arr] of buckets.entries()) {
                        const fresh = arr.filter((ts) => ts > cutoff);
                        if (fresh.length === 0) buckets.delete(k);
                        else buckets.set(k, fresh);
                    }
                    if (buckets.size >= maxKeys) {
                        const oldestKey = buckets.keys().next().value;
                        if (oldestKey !== undefined) buckets.delete(oldestKey);
                    }
                }
                entries = [];
            } else {
                entries = entries.filter((ts) => ts > cutoff);
            }
            if (entries.length >= limit) {
                buckets.set(bucketKey, entries);
                const retryAfterMs = Math.max(1000, (entries[0] + windowMs) - nowMs);
                return { allowed: false, retryAfterSeconds: Math.ceil(retryAfterMs / 1000) };
            }
            entries.push(nowMs);
            buckets.set(bucketKey, entries);
            return { allowed: true, remaining: Math.max(0, limit - entries.length) };
        },
        reset() {
            buckets.clear();
        }
    };
}

async function pruneExpiredGuestData(db, options = {}) {
    const nowMs = Number(options.nowMs) || Date.now();
    const force = Boolean(options.force);
    if (!force && (nowMs - lastPruneAttemptMs) < PRUNE_MIN_INTERVAL_MS) {
        return { pruned: false, sessionsDeleted: 0, guestsDeleted: 0 };
    }
    lastPruneAttemptMs = nowMs;
    const nowIso = new Date(nowMs).toISOString();

    const sessRes = await dbRun(
        db,
        `DELETE FROM koinonia_guest_sessions
         WHERE expires_at <= ? OR (revoked_at IS NOT NULL AND revoked_at <= ?)`,
        [nowIso, new Date(nowMs - 24 * 60 * 60 * 1000).toISOString()]
    );
    const guestRes = await dbRun(
        db,
        `DELETE FROM koinonia_guests
         WHERE merged_to_youth_id IS NULL AND expires_at <= ?`,
        [nowIso]
    );
    return {
        pruned: true,
        sessionsDeleted: sessRes.changes || 0,
        guestsDeleted: guestRes.changes || 0
    };
}

async function createGuestSession(db, { displayName, avatar, referralTag = null, nowDate = new Date() }) {
    const nameCheck = sanitizeGuestDisplayName(displayName);
    if (!nameCheck.ok) {
        return { ok: false, status: 400, code: nameCheck.code, error: nameCheck.message };
    }
    const avatarCheck = validateGuestAvatar(avatar, { strict: true });
    if (!avatarCheck.ok) {
        return { ok: false, status: 400, code: avatarCheck.code, error: avatarCheck.message };
    }

    const nowMs = nowDate.getTime();
    await pruneExpiredGuestData(db, { nowMs, force: false });

    const countRow = await dbGet(
        db,
        `SELECT COUNT(*) AS cnt FROM koinonia_guests WHERE is_active = 1 AND merged_to_youth_id IS NULL`
    );
    if (countRow && Number(countRow.cnt) >= MAX_ACTIVE_GUESTS) {
        await pruneExpiredGuestData(db, { nowMs, force: true });
        const recheck = await dbGet(
            db,
            `SELECT COUNT(*) AS cnt FROM koinonia_guests WHERE is_active = 1 AND merged_to_youth_id IS NULL`
        );
        if (recheck && Number(recheck.cnt) >= MAX_ACTIVE_GUESTS) {
            return {
                ok: false,
                status: 503,
                code: 'GUEST_CAPACITY_REACHED',
                error: 'Koinonia guest harbor is temporarily full. Please sign in or try again shortly.'
            };
        }
    }

    const guestId = generateGuestUuid();
    const rawToken = generateRawGuestToken();
    const tokenHash = hashGuestToken(rawToken);
    const nowIso = nowDate.toISOString();
    const expiresAtIso = new Date(nowMs + GUEST_TTL_MS).toISOString();
    const cleanRef = sanitizeReferralTag(referralTag);
    const initialProgress = parseSafeProgressJson({});

    await runImmediateTransaction(db, async () => {
        await dbRun(
            db,
            `INSERT INTO koinonia_guests (
                id, display_name, avatar_json, progress_json, referral_tag,
                merged_to_youth_id, merged_at, is_active, created_at, last_seen_at, expires_at
            ) VALUES (?, ?, ?, ?, ?, NULL, NULL, 1, ?, ?, ?)`,
            [
                guestId,
                nameCheck.displayName,
                JSON.stringify(avatarCheck.avatar),
                JSON.stringify(initialProgress),
                cleanRef,
                nowIso,
                nowIso,
                expiresAtIso
            ]
        );
        await dbRun(
            db,
            `INSERT INTO koinonia_guest_sessions (
                token_hash, guest_id, created_at, last_used_at, expires_at, revoked_at
            ) VALUES (?, ?, ?, ?, ?, NULL)`,
            [tokenHash, guestId, nowIso, nowIso, expiresAtIso]
        );
    });

    return {
        ok: true,
        rawToken,
        expiresAt: expiresAtIso,
        guest: {
            id: guestId,
            actorKey: deriveOpaqueActorKey('guest', guestId),
            displayName: nameCheck.displayName,
            avatar: avatarCheck.avatar,
            progress: initialProgress,
            referralTag: cleanRef,
            createdAt: nowIso,
            expiresAt: expiresAtIso
        }
    };
}

async function getGuestByCookie(db, req, options = {}) {
    const rawToken = getGuestCookieToken(req);
    if (!rawToken) return null;
    const tokenHash = hashGuestToken(rawToken);
    const nowDate = options.nowDate instanceof Date ? options.nowDate : new Date();
    const nowIso = nowDate.toISOString();

    const row = await dbGet(
        db,
        `SELECT g.id, g.display_name, g.avatar_json, g.progress_json, g.referral_tag,
                g.merged_to_youth_id, g.is_active, g.created_at, g.last_seen_at, g.expires_at,
                s.token_hash, s.expires_at AS session_expires_at, s.revoked_at
         FROM koinonia_guest_sessions s
         JOIN koinonia_guests g ON g.id = s.guest_id
         WHERE s.token_hash = ?
         LIMIT 1`,
        [tokenHash]
    );
    if (!row) return null;
    if (row.revoked_at) return null;
    if (Number(row.is_active) !== 1 || row.merged_to_youth_id != null) return null;
    if (String(row.session_expires_at || '') <= nowIso || String(row.expires_at || '') <= nowIso) {
        return null;
    }

    if (options.touch !== false) {
        const rollingExpiresIso = new Date(nowDate.getTime() + GUEST_TTL_MS).toISOString();
        await dbRun(
            db,
            `UPDATE koinonia_guest_sessions SET last_used_at = ?, expires_at = ? WHERE token_hash = ?`,
            [nowIso, rollingExpiresIso, tokenHash]
        ).catch(() => {});
        await dbRun(
            db,
            `UPDATE koinonia_guests SET last_seen_at = ?, expires_at = ? WHERE id = ?`,
            [nowIso, rollingExpiresIso, row.id]
        ).catch(() => {});
    }

    let parsedAvatar = DEFAULT_AVATAR_CONFIG;
    try {
        parsedAvatar = sanitizeAvatarConfig(JSON.parse(row.avatar_json || '{}'), { strict: false });
    } catch (_err) {
        parsedAvatar = { ...DEFAULT_AVATAR_CONFIG };
    }

    return {
        id: String(row.id),
        tokenHash,
        actorKey: deriveOpaqueActorKey('guest', row.id),
        displayName: String(row.display_name || 'Guest').slice(0, 8),
        avatar: parsedAvatar,
        progress: parseSafeProgressJson(row.progress_json),
        referralTag: row.referral_tag ? String(row.referral_tag) : null,
        createdAt: String(row.created_at || nowIso),
        expiresAt: String(row.expires_at || nowIso)
    };
}

/**
 * Resolves the active Koinonia actor:
 * Authenticated FOG member session ALWAYS takes precedence over guest cookies.
 */
async function resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext } = {}) {
    if (typeof loadOptionalAuthorizationContext === 'function') {
        const auth = await loadOptionalAuthorizationContext(req);
        if (auth && (auth.youthId || auth.userId)) {
            return { mode: 'member', auth, guest: null };
        }
    }
    if (db) {
        const guest = await getGuestByCookie(db, req);
        if (guest) {
            return { mode: 'guest', auth: null, guest };
        }
    }
    return { mode: 'none', auth: null, guest: null };
}

/**
 * Atomic Guest -> FOG Member merge inside a single SQLite BEGIN IMMEDIATE transaction.
 * - Never trusts client-supplied guest_id (caller passes cookie-derived tokenHash).
 * - Idempotent: if already merged or missing, returns { merged: false, alreadyMerged }.
 * - Preserves existing member's verified name/role/affiliation/avatar (unless keepGuestOutfit === true or member has no avatar).
 * - Merges numeric high scores via MAX() and unions public badges cleanly.
 * - NEVER inserts into `point_transactions` (no real-life Life Points inflation from unauthenticated guest play).
 */
async function mergeGuestIntoMember(db, {
    rawGuestToken,
    youthId,
    keepGuestOutfit = false,
    nowDate = new Date(),
    getManilaTime,
    logActivity,
    actorUsername
}) {
    if (!rawGuestToken || !youthId) {
        return { ok: true, merged: false, alreadyMerged: false };
    }
    const tokenHash = hashGuestToken(rawGuestToken);
    const nowIso = nowDate.toISOString();
    const nowTs = typeof getManilaTime === 'function' ? getManilaTime() : getManilaTimestamp(nowDate);
    const todayDateKey = nowTs.split(' ')[0];

    const txResult = await runImmediateTransaction(db, async () => {
        const sessionRow = await dbGet(
            db,
            `SELECT s.token_hash, s.guest_id, s.revoked_at,
                    g.id, g.display_name, g.avatar_json, g.progress_json,
                    g.merged_to_youth_id, g.is_active
             FROM koinonia_guest_sessions s
             JOIN koinonia_guests g ON g.id = s.guest_id
             WHERE s.token_hash = ?
             LIMIT 1`,
            [tokenHash]
        );
        if (!sessionRow) {
            return { merged: false, alreadyMerged: false };
        }
        if (sessionRow.merged_to_youth_id != null || Number(sessionRow.is_active) !== 1) {
            // Ensure sessions are revoked even on replay
            await dbRun(
                db,
                `UPDATE koinonia_guest_sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE guest_id = ?`,
                [nowIso, sessionRow.guest_id]
            );
            return {
                merged: false,
                alreadyMerged: true,
                mergedToYouthId: sessionRow.merged_to_youth_id != null ? Number(sessionRow.merged_to_youth_id) : null
            };
        }

        const memberRow = await dbGet(
            db,
            `SELECT id, name, affiliation_type FROM youth WHERE id = ? LIMIT 1`,
            [youthId]
        );
        if (!memberRow) {
            throw Object.assign(new Error('Target member profile not found'), { code: 'MEMBER_NOT_FOUND' });
        }

        const isExploring = String(memberRow.affiliation_type || '').trim().toLowerCase() === 'exploring';
        let guestAvatar = DEFAULT_AVATAR_CONFIG;
        try {
            guestAvatar = sanitizeAvatarConfig(JSON.parse(sessionRow.avatar_json || '{}'), { strict: false });
        } catch (_err) {
            guestAvatar = { ...DEFAULT_AVATAR_CONFIG };
        }
        const guestProgress = parseSafeProgressJson(sessionRow.progress_json);

        // 1. Avatar migration: migrate if exploring/new or no existing avatar or explicit opt-in
        const existingAvatarRow = await dbGet(
            db,
            `SELECT youth_id, robe_color, hair_style, hair_color, skin_tone, accessory
             FROM koinonia_avatars WHERE youth_id = ? LIMIT 1`,
            [youthId]
        );
        let avatarMigrated = false;
        if (!existingAvatarRow || keepGuestOutfit === true) {
            await dbRun(
                db,
                `INSERT INTO koinonia_avatars (
                    youth_id, robe_color, hair_style, hair_color, skin_tone, accessory, updated_at
                 ) VALUES (?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT(youth_id) DO UPDATE SET
                    robe_color = excluded.robe_color,
                    hair_style = excluded.hair_style,
                    hair_color = excluded.hair_color,
                    skin_tone = excluded.skin_tone,
                    accessory = excluded.accessory,
                    updated_at = excluded.updated_at`,
                [
                    youthId,
                    guestAvatar.robeColor,
                    guestAvatar.hairStyle,
                    guestAvatar.hairColor,
                    guestAvatar.skinTone,
                    guestAvatar.accessory,
                    nowTs
                ]
            );
            avatarMigrated = true;
        }

        // 2. Hoops best score migration via MAX() (zero sparks / zero point_transactions)
        let mergedHoopsBest = 0;
        const memberHoopsRow = await dbGet(
            db,
            `SELECT COALESCE(MAX(score), 0) AS best_score
             FROM koinonia_sports_scores
             WHERE youth_id = ? AND game_slug = 'free-throw-hoops'`,
            [youthId]
        );
        const existingHoopsBest = memberHoopsRow ? Number(memberHoopsRow.best_score) || 0 : 0;
        mergedHoopsBest = Math.max(existingHoopsBest, guestProgress.hoopsBestScore);
        if (guestProgress.hoopsBestScore > existingHoopsBest && guestProgress.hoopsBestScore > 0) {
            const estShots = Math.max(1, Math.min(10, Math.round(guestProgress.hoopsBestScore / 15)));
            await dbRun(
                db,
                `INSERT INTO koinonia_sports_scores (
                    youth_id, game_slug, mode, score, shots_made, shots_total,
                    max_streak, challenge_id, play_date, sparks_awarded, created_at
                 ) VALUES (?, 'free-throw-hoops', 'solo', ?, ?, 10, ?, NULL, ?, 0, ?)`,
                [youthId, guestProgress.hoopsBestScore, estShots, Math.min(estShots, 3), todayDateKey, nowTs]
            );
        }

        // 3. Rescue high score migration via MAX() on ember_haven_profiles (if table exists, zero point_transactions)
        let mergedRescueBest = guestProgress.bestRescueScore;
        const ehProfileTable = await dbGet(
            db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'ember_haven_profiles'`
        );
        if (ehProfileTable) {
            await dbRun(
                db,
                `INSERT OR IGNORE INTO ember_haven_profiles (
                    youth_id, living_water, ember_sparks, streak_days, best_streak,
                    last_watered_date, lantern_level, total_rescued, best_rescue_score,
                    sanctuary_theme, updated_at
                 ) VALUES (?, 0, 0, 0, 0, NULL, 1, 0, 0, 'golden_hour', ?)`,
                [youthId, nowTs]
            );
            const ehRow = await dbGet(
                db,
                `SELECT best_rescue_score FROM ember_haven_profiles WHERE youth_id = ?`,
                [youthId]
            );
            const existingRescueBest = ehRow ? Number(ehRow.best_rescue_score) || 0 : 0;
            mergedRescueBest = Math.max(existingRescueBest, guestProgress.bestRescueScore);
            if (mergedRescueBest > existingRescueBest) {
                await dbRun(
                    db,
                    `UPDATE ember_haven_profiles SET best_rescue_score = ?, updated_at = ? WHERE youth_id = ?`,
                    [mergedRescueBest, nowTs, youthId]
                );
            }
        }

        // 4. Story completions & scores migration (zero point_transactions)
        const storiesMerged = [];
        for (let i = 0; i < guestProgress.storiesCompleted.length; i += 1) {
            const slug = guestProgress.storiesCompleted[i];
            await dbRun(
                db,
                `INSERT INTO koinonia_story_progress (
                    youth_id, story_slug, completions, bronze_unlocked, silver_unlocked, gold_unlocked, best_seconds, last_played_at
                 ) VALUES (?, ?, 1, 1, 0, 0, NULL, ?)
                 ON CONFLICT(youth_id, story_slug) DO UPDATE SET
                    completions = MAX(koinonia_story_progress.completions, 1),
                    bronze_unlocked = 1,
                    last_played_at = COALESCE(koinonia_story_progress.last_played_at, excluded.last_played_at)`,
                [youthId, slug, nowTs]
            );
            storiesMerged.push(slug);
        }

        // 5. Union public badges onto koinonia_preferences.public_badges_json
        await dbRun(
            db,
            `INSERT OR IGNORE INTO koinonia_preferences (
                youth_id, incognito_mode, share_first_name_only, public_badges_json, updated_at
             ) VALUES (?, 0, 1, '[]', ?)`,
            [youthId, nowTs]
        );
        const prefRow = await dbGet(
            db,
            `SELECT public_badges_json FROM koinonia_preferences WHERE youth_id = ?`,
            [youthId]
        );
        let existingBadges = [];
        try {
            const parsed = JSON.parse((prefRow && prefRow.public_badges_json) || '[]');
            if (Array.isArray(parsed)) existingBadges = parsed.map((b) => String(b || '').trim()).filter(Boolean);
        } catch (_err) {
            existingBadges = [];
        }
        const unionBadges = [...new Set([...existingBadges, ...guestProgress.badges])].slice(0, 64);
        await dbRun(
            db,
            `UPDATE koinonia_preferences SET public_badges_json = ?, updated_at = ? WHERE youth_id = ?`,
            [JSON.stringify(unionBadges), nowTs, youthId]
        );

        // 5b. Migrate Campfires memberships, creator references, activities, Summit Trials, Builders Bay, Sports Fest & Campaigns (v188-v193)
        let campfiresMigrated = 0;
        let summitScoresMigrated = 0;
        let buildersScoresMigrated = 0;
        let sportsFestScoresMigrated = 0;
        let campaignProgressMigrated = 0;
        let seasonProgressMigrated = 0;
        let pulseAnswersMigrated = 0;

        const campfireMembersTable = await dbGet(
            db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'koinonia_campfire_members'`
        );
        if (campfireMembersTable) {
            const guestCfRows = await dbAll(
                db,
                `SELECT id, campfire_id, role, status FROM koinonia_campfire_members WHERE guest_id = ?`,
                [sessionRow.guest_id]
            );
            for (let i = 0; i < guestCfRows.length; i += 1) {
                const row = guestCfRows[i];
                if (row.status === 'active') {
                    const existingActive = await dbGet(
                        db,
                        `SELECT id FROM koinonia_campfire_members
                         WHERE campfire_id = ? AND youth_id = ? AND status = 'active' LIMIT 1`,
                        [row.campfire_id, youthId]
                    );
                    if (existingActive) {
                        await dbRun(
                            db,
                            `UPDATE koinonia_campfire_members
                             SET status = 'left', left_at = COALESCE(left_at, ?), actor_type = 'member', youth_id = ?, guest_id = NULL
                             WHERE id = ?`,
                            [nowIso, youthId, row.id]
                        );
                        continue;
                    }
                }
                await dbRun(
                    db,
                    `UPDATE koinonia_campfire_members
                     SET actor_type = 'member', youth_id = ?, guest_id = NULL
                     WHERE id = ?`,
                    [youthId, row.id]
                );
                campfiresMigrated += 1;
            }

            await dbRun(
                db,
                `UPDATE koinonia_campfires
                 SET creator_actor_type = 'member', creator_youth_id = ?, creator_guest_id = NULL
                 WHERE creator_guest_id = ?`,
                [youthId, sessionRow.guest_id]
            );

            await dbRun(
                db,
                `UPDATE koinonia_campfire_activities
                 SET actor_type = 'member', youth_id = ?, guest_id = NULL
                 WHERE guest_id = ?`,
                [youthId, sessionRow.guest_id]
            );
        }

        const summitScoresTable = await dbGet(
            db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'koinonia_summit_scores'`
        );
        if (summitScoresTable) {
            const MEDAL_ORDER = { bronze: 1, silver: 2, gold: 3, gold_crown: 4 };
            const guestSummitRows = await dbAll(
                db,
                `SELECT id, course_slug, tier, best_ms, best_falls, medal, updated_at
                 FROM koinonia_summit_scores WHERE guest_id = ?`,
                [sessionRow.guest_id]
            );
            for (let i = 0; i < guestSummitRows.length; i += 1) {
                const gRow = guestSummitRows[i];
                const mRow = await dbGet(
                    db,
                    `SELECT id, best_ms, best_falls, medal FROM koinonia_summit_scores
                     WHERE course_slug = ? AND tier = ? AND youth_id = ? LIMIT 1`,
                    [gRow.course_slug, gRow.tier, youthId]
                );
                if (mRow) {
                    const gMs = Number(gRow.best_ms) || 9999999;
                    const mMs = Number(mRow.best_ms) || 9999999;
                    const bestMs = Math.min(gMs, mMs);
                    const bestFalls = gMs < mMs
                        ? Number(gRow.best_falls) || 0
                        : (gMs === mMs ? Math.min(Number(gRow.best_falls) || 0, Number(mRow.best_falls) || 0) : Number(mRow.best_falls) || 0);
                    const gMedal = String(gRow.medal || 'bronze');
                    const mMedal = String(mRow.medal || 'bronze');
                    const bestMedal = (MEDAL_ORDER[gMedal] || 1) > (MEDAL_ORDER[mMedal] || 1) ? gMedal : mMedal;
                    await dbRun(
                        db,
                        `UPDATE koinonia_summit_scores
                         SET best_ms = ?, best_falls = ?, medal = ?, updated_at = ?
                         WHERE id = ?`,
                        [bestMs, bestFalls, bestMedal, nowTs, mRow.id]
                    );
                    await dbRun(db, `DELETE FROM koinonia_summit_scores WHERE id = ?`, [gRow.id]);
                } else {
                    await dbRun(
                        db,
                        `UPDATE koinonia_summit_scores
                         SET actor_type = 'member', youth_id = ?, guest_id = NULL, updated_at = ?
                         WHERE id = ?`,
                        [youthId, nowTs, gRow.id]
                    );
                }
                summitScoresMigrated += 1;
            }
        }

        const buildersScoresTable = await dbGet(
            db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'koinonia_builders_scores'`
        );
        if (buildersScoresTable) {
            const MEDAL_ORDER = { bronze: 1, silver: 2, gold: 3 };
            const guestBuilderRows = await dbAll(
                db,
                `SELECT id, mission_slug, mode, best_ms, team_size, revives_count, relays_count, medal
                 FROM koinonia_builders_scores WHERE guest_id = ?`,
                [sessionRow.guest_id]
            );
            for (let i = 0; i < guestBuilderRows.length; i += 1) {
                const gRow = guestBuilderRows[i];
                const mRow = await dbGet(
                    db,
                    `SELECT id, best_ms, team_size, revives_count, relays_count, medal
                     FROM koinonia_builders_scores
                     WHERE mission_slug = ? AND youth_id = ? LIMIT 1`,
                    [gRow.mission_slug, youthId]
                );
                if (mRow) {
                    const gMs = Number(gRow.best_ms) || 9999999;
                    const mMs = Number(mRow.best_ms) || 9999999;
                    const bestMs = Math.min(gMs, mMs);
                    const gMedal = String(gRow.medal || 'bronze');
                    const mMedal = String(mRow.medal || 'bronze');
                    const bestMedal = (MEDAL_ORDER[gMedal] || 1) > (MEDAL_ORDER[mMedal] || 1) ? gMedal : mMedal;
                    const teamSize = Math.max(Number(gRow.team_size) || 1, Number(mRow.team_size) || 1);
                    const revivesCount = Math.max(Number(gRow.revives_count) || 0, Number(mRow.revives_count) || 0);
                    const relaysCount = Math.max(Number(gRow.relays_count) || 0, Number(mRow.relays_count) || 0);
                    await dbRun(
                        db,
                        `UPDATE koinonia_builders_scores
                         SET best_ms = ?, team_size = ?, revives_count = ?, relays_count = ?, medal = ?, updated_at = ?
                         WHERE id = ?`,
                        [bestMs, teamSize, revivesCount, relaysCount, bestMedal, nowTs, mRow.id]
                    );
                    await dbRun(db, `DELETE FROM koinonia_builders_scores WHERE id = ?`, [gRow.id]);
                } else {
                    await dbRun(
                        db,
                        `UPDATE koinonia_builders_scores
                         SET actor_type = 'member', youth_id = ?, guest_id = NULL, updated_at = ?
                         WHERE id = ?`,
                        [youthId, nowTs, gRow.id]
                    );
                }
                buildersScoresMigrated += 1;
            }
        }

        const sportsFestScoresTable = await dbGet(
            db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'koinonia_sports_fest_scores'`
        );
        if (sportsFestScoresTable) {
            const MEDAL_ORDER = { bronze: 1, silver: 2, gold: 3 };
            const guestSportsRows = await dbAll(
                db,
                `SELECT id, sport_slug, best_score, best_ms, medal
                 FROM koinonia_sports_fest_scores WHERE guest_id = ?`,
                [sessionRow.guest_id]
            );
            for (let i = 0; i < guestSportsRows.length; i += 1) {
                const gRow = guestSportsRows[i];
                const mRow = await dbGet(
                    db,
                    `SELECT id, best_score, best_ms, medal
                     FROM koinonia_sports_fest_scores
                     WHERE sport_slug = ? AND youth_id = ? LIMIT 1`,
                    [gRow.sport_slug, youthId]
                );
                if (mRow) {
                    const bestScore = Math.max(Number(gRow.best_score) || 0, Number(mRow.best_score) || 0);
                    const gMs = gRow.best_ms != null ? Number(gRow.best_ms) : null;
                    const mMs = mRow.best_ms != null ? Number(mRow.best_ms) : null;
                    const bestMs = (gMs != null && mMs != null)
                        ? Math.min(gMs, mMs)
                        : (gMs != null ? gMs : mMs);
                    const gMedal = String(gRow.medal || 'bronze');
                    const mMedal = String(mRow.medal || 'bronze');
                    const bestMedal = (MEDAL_ORDER[gMedal] || 1) > (MEDAL_ORDER[mMedal] || 1) ? gMedal : mMedal;
                    await dbRun(
                        db,
                        `UPDATE koinonia_sports_fest_scores
                         SET best_score = ?, best_ms = ?, medal = ?, updated_at = ?
                         WHERE id = ?`,
                        [bestScore, bestMs, bestMedal, nowTs, mRow.id]
                    );
                    await dbRun(db, `DELETE FROM koinonia_sports_fest_scores WHERE id = ?`, [gRow.id]);
                } else {
                    await dbRun(
                        db,
                        `UPDATE koinonia_sports_fest_scores
                         SET actor_type = 'member', youth_id = ?, guest_id = NULL, updated_at = ?
                         WHERE id = ?`,
                        [youthId, nowTs, gRow.id]
                    );
                }
                sportsFestScoresMigrated += 1;
            }
        }

        const campaignProgressTable = await dbGet(
            db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'koinonia_campaign_progress'`
        );
        if (campaignProgressTable) {
            const MEDAL_ORDER = { bronze: 1, silver: 2, gold: 3 };
            const guestCampRows = await dbAll(
                db,
                `SELECT id, campaign_slug, chapter_num, best_ms, medal, story_choice, completed_at
                 FROM koinonia_campaign_progress WHERE guest_id = ?`,
                [sessionRow.guest_id]
            );
            for (let i = 0; i < guestCampRows.length; i += 1) {
                const gRow = guestCampRows[i];
                const mRow = await dbGet(
                    db,
                    `SELECT id, best_ms, medal, story_choice, completed_at
                     FROM koinonia_campaign_progress
                     WHERE campaign_slug = ? AND chapter_num = ? AND youth_id = ? LIMIT 1`,
                    [gRow.campaign_slug, gRow.chapter_num, youthId]
                );
                if (mRow) {
                    const gMs = Number(gRow.best_ms) || 9999999;
                    const mMs = Number(mRow.best_ms) || 9999999;
                    const bestMs = Math.min(gMs, mMs);
                    const gMedal = String(gRow.medal || 'bronze');
                    const mMedal = String(mRow.medal || 'bronze');
                    const bestMedal = (MEDAL_ORDER[gMedal] || 1) > (MEDAL_ORDER[mMedal] || 1) ? gMedal : mMedal;
                    const storyChoice = mRow.story_choice || gRow.story_choice || null;
                    await dbRun(
                        db,
                        `UPDATE koinonia_campaign_progress
                         SET best_ms = ?, medal = ?, story_choice = ?, updated_at = ?
                         WHERE id = ?`,
                        [bestMs, bestMedal, storyChoice, nowTs, mRow.id]
                    );
                    await dbRun(db, `DELETE FROM koinonia_campaign_progress WHERE id = ?`, [gRow.id]);
                } else {
                    await dbRun(
                        db,
                        `UPDATE koinonia_campaign_progress
                         SET actor_type = 'member', youth_id = ?, guest_id = NULL, updated_at = ?
                         WHERE id = ?`,
                        [youthId, nowTs, gRow.id]
                    );
                }
                campaignProgressMigrated += 1;
            }
        }

        const seasonProgressTable = await dbGet(
            db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'koinonia_season_progress'`
        );
        if (seasonProgressTable) {
            const { computeUnlockedRolesForProgress } = require('./koinonia-season-catalog');
            const guestSeasonRows = await dbAll(
                db,
                `SELECT id, season_slug, started_date, highest_completed_day, completed_days_json,
                        unlocked_roles_json, anchor_prayers_count, coop_ops_completed,
                        keepsake_unlocked, keepsake_unlocked_at, last_completed_day_at
                 FROM koinonia_season_progress WHERE guest_id = ?`,
                [sessionRow.guest_id]
            );
            for (let i = 0; i < guestSeasonRows.length; i += 1) {
                const gRow = guestSeasonRows[i];
                const mRow = await dbGet(
                    db,
                    `SELECT id, started_date, highest_completed_day, completed_days_json,
                            unlocked_roles_json, anchor_prayers_count, coop_ops_completed,
                            keepsake_unlocked, keepsake_unlocked_at, last_completed_day_at
                     FROM koinonia_season_progress
                     WHERE season_slug = ? AND youth_id = ? LIMIT 1`,
                    [gRow.season_slug, youthId]
                );
                if (mRow) {
                    const parseArr = (raw) => {
                        try {
                            const p = JSON.parse(raw || '[]');
                            return Array.isArray(p) ? p : [];
                        } catch (_e) {
                            return [];
                        }
                    };
                    const daySet = new Set([
                        ...parseArr(gRow.completed_days_json).map((d) => Math.floor(Number(d))).filter((d) => d >= 1 && d <= 30),
                        ...parseArr(mRow.completed_days_json).map((d) => Math.floor(Number(d))).filter((d) => d >= 1 && d <= 30)
                    ]);
                    const mergedDays = Array.from(daySet).sort((a, b) => a - b);
                    const highestDay = Math.max(
                        Number(gRow.highest_completed_day) || 0,
                        Number(mRow.highest_completed_day) || 0,
                        mergedDays.length > 0 ? mergedDays[mergedDays.length - 1] : 0
                    );
                    const mergedRoles = computeUnlockedRolesForProgress(highestDay, [
                        ...parseArr(gRow.unlocked_roles_json),
                        ...parseArr(mRow.unlocked_roles_json)
                    ]);
                    const earliestStart = (gRow.started_date && mRow.started_date)
                        ? (String(gRow.started_date) < String(mRow.started_date) ? gRow.started_date : mRow.started_date)
                        : (mRow.started_date || gRow.started_date);
                    const anchorPrayers = Math.max(Number(gRow.anchor_prayers_count) || 0, Number(mRow.anchor_prayers_count) || 0);
                    const coopOps = Math.max(Number(gRow.coop_ops_completed) || 0, Number(mRow.coop_ops_completed) || 0);
                    const keepsakeUnlocked = (Number(gRow.keepsake_unlocked) === 1 || Number(mRow.keepsake_unlocked) === 1 || highestDay >= 30) ? 1 : 0;
                    const keepsakeAt = mRow.keepsake_unlocked_at || gRow.keepsake_unlocked_at || (keepsakeUnlocked ? nowTs : null);
                    const lastAt = (gRow.last_completed_day_at && mRow.last_completed_day_at)
                        ? (String(gRow.last_completed_day_at) > String(mRow.last_completed_day_at) ? gRow.last_completed_day_at : mRow.last_completed_day_at)
                        : (mRow.last_completed_day_at || gRow.last_completed_day_at || null);
                    await dbRun(
                        db,
                        `UPDATE koinonia_season_progress
                         SET started_date = ?, highest_completed_day = ?, completed_days_json = ?,
                             unlocked_roles_json = ?, anchor_prayers_count = ?, coop_ops_completed = ?,
                             keepsake_unlocked = ?, keepsake_unlocked_at = ?, last_completed_day_at = ?, updated_at = ?
                         WHERE id = ?`,
                        [
                            earliestStart,
                            highestDay,
                            JSON.stringify(mergedDays),
                            JSON.stringify(mergedRoles),
                            anchorPrayers,
                            coopOps,
                            keepsakeUnlocked,
                            keepsakeAt,
                            lastAt,
                            nowTs,
                            mRow.id
                        ]
                    );
                    await dbRun(db, `DELETE FROM koinonia_season_progress WHERE id = ?`, [gRow.id]);
                } else {
                    await dbRun(
                        db,
                        `UPDATE koinonia_season_progress
                         SET actor_type = 'member', youth_id = ?, guest_id = NULL, updated_at = ?
                         WHERE id = ?`,
                        [youthId, nowTs, gRow.id]
                    );
                }
                seasonProgressMigrated += 1;
            }
        }

        const pulseAnswersTable = await dbGet(
            db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'koinonia_dawnbreak_pulse_answers'`
        );
        if (pulseAnswersTable) {
            const guestPulseRows = await dbAll(
                db,
                `SELECT id, season_slug, day_num, step_index, choice_index, rank_matched, points_earned, answered_at
                 FROM koinonia_dawnbreak_pulse_answers WHERE guest_id = ?`,
                [sessionRow.guest_id]
            );
            for (let i = 0; i < guestPulseRows.length; i += 1) {
                const gRow = guestPulseRows[i];
                const insRes = await dbRun(
                    db,
                    `INSERT OR IGNORE INTO koinonia_dawnbreak_pulse_answers (
                        season_slug, actor_type, youth_id, guest_id, day_num, step_index,
                        choice_index, rank_matched, points_earned, answered_at
                     ) VALUES (?, 'member', ?, NULL, ?, ?, ?, ?, ?, ?)`,
                    [
                        gRow.season_slug,
                        youthId,
                        gRow.day_num,
                        gRow.step_index,
                        gRow.choice_index,
                        gRow.rank_matched,
                        gRow.points_earned,
                        gRow.answered_at
                    ]
                );
                if (insRes && insRes.changes > 0) {
                    pulseAnswersMigrated += 1;
                }
                await dbRun(
                    db,
                    `DELETE FROM koinonia_dawnbreak_pulse_answers WHERE id = ?`,
                    [gRow.id]
                );
            }
        }

        // 6. Mark guest merged & inactive, revoke ALL guest sessions atomically
        await dbRun(
            db,
            `UPDATE koinonia_guests
             SET merged_to_youth_id = ?, merged_at = ?, is_active = 0, last_seen_at = ?
             WHERE id = ?`,
            [youthId, nowIso, nowIso, sessionRow.guest_id]
        );
        await dbRun(
            db,
            `UPDATE koinonia_guest_sessions
             SET revoked_at = COALESCE(revoked_at, ?)
             WHERE guest_id = ?`,
            [nowIso, sessionRow.guest_id]
        );

        // 7. Gentle Shepherd Welcome note ONLY when newly created 'exploring' account
        let welcomeSent = false;
        if (isExploring) {
            const inboxTable = await dbGet(
                db,
                `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'personal_inbox'`
            );
            if (inboxTable) {
                const welcomeTitle = 'Welcome to Torchbearers & Koinonia!';
                const existingWelcome = await dbGet(
                    db,
                    `SELECT id FROM personal_inbox WHERE receiver_id = ? AND title = ? LIMIT 1`,
                    [youthId, welcomeTitle]
                );
                if (!existingWelcome) {
                    await dbRun(
                        db,
                        `INSERT INTO personal_inbox (sender_id, receiver_id, title, message, is_read, created_at, status)
                         VALUES (NULL, ?, ?, ?, 0, ?, 'Delivered')`,
                        [
                            youthId,
                            welcomeTitle,
                            'Welcome! Your Koinonia island progress is saved. Explore upcoming Torchbearers gatherings or bring your Check-In QR Pass when you visit in person.',
                            nowTs
                        ]
                    );
                    welcomeSent = true;
                }
            }
        }

        return {
            merged: true,
            alreadyMerged: false,
            avatarMigrated,
            hoopsBestScore: mergedHoopsBest,
            bestRescueScore: mergedRescueBest,
            storiesMerged,
            badges: unionBadges,
            campfiresMigrated,
            summitScoresMigrated,
            buildersScoresMigrated,
            sportsFestScoresMigrated,
            campaignProgressMigrated,
            seasonProgressMigrated,
            pulseAnswersMigrated,
            isExploring,
            welcomeSent
        };
    });

    if (txResult.merged && typeof logActivity === 'function') {
        const actor = actorUsername || `Member ${youthId}`;
        logActivity(
            actor,
            'KOINONIA_GUEST_MERGED',
            `Merged guest progress into Member ID ${youthId} (avatar=${txResult.avatarMigrated ? 'migrated' : 'kept'}, badges=${txResult.badges.length})`
        );
    }

    return { ok: true, ...txResult };
}

module.exports = {
    GUEST_COOKIE_NAME,
    GUEST_TTL_DAYS,
    GUEST_TTL_MS,
    MAX_ACTIVE_GUESTS,
    MAX_PROGRESS_JSON_BYTES,
    GUEST_CREATE_RATE_LIMIT,
    GUEST_CREATE_RATE_WINDOW_MS,
    GUEST_PATCH_RATE_LIMIT,
    GUEST_PATCH_RATE_WINDOW_MS,
    PUBLIC_CHEER_COOLDOWN_MS,
    PUBLIC_CHEER_DAILY_CAP,
    PUBLIC_CHEER_EMOTES,
    PUBLIC_CHEER_CALLOUTS,
    LIVE_INBOX_MAX_PER_ACTOR,
    LIVE_INBOX_TTL_MS,
    ensureLiveInboxMap,
    pushLiveInboxNotification,
    getLiveInboxSnapshot,
    ackLiveInboxNotifications,
    KOINONIA_AVATAR_OPTIONS,
    AVATAR_HEX_PALETTE,
    DEFAULT_AVATAR_CONFIG,
    parseCookiesFromRequest,
    appendSetCookieHeader,
    shouldUseSecureGuestCookie,
    setGuestSessionCookie,
    clearGuestSessionCookie,
    getGuestCookieToken,
    hashGuestToken,
    generateRawGuestToken,
    generateGuestUuid,
    deriveOpaqueActorKey,
    sanitizeGuestDisplayName,
    sanitizeReferralTag,
    validateGuestAvatar,
    parseSafeProgressJson,
    mergeAndValidateGuestProgress,
    createInMemoryRateLimiter,
    pruneExpiredGuestData,
    createGuestSession,
    getGuestByCookie,
    resolveKoinoniaActor,
    mergeGuestIntoMember,
    runImmediateTransaction
};
