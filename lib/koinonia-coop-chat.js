'use strict';

/**
 * FOG Portal v233 — Shared Two-Layer Co-Op Communication & Dynamic Face-to-Face Gate Helper
 * lib/koinonia-coop-chat.js
 *
 * Reused cleanly across:
 * - lib/koinonia-dawnbreak-ws.js (/ws/koinonia/dawnbreak)
 * - lib/koinonia-sports-ws.js (/ws/koinonia/sports)
 * - lib/koinonia-summit-ws.js (/ws/koinonia/summit)
 *
 * Architecture:
 * - Layer 1 (All Players, Zero Keyboard Lag): Mode-specific whitelisted Tactical Co-Op Callouts
 *   (`tactical_callout`), rejecting unknown text with FREE_TEXT_FORBIDDEN, 1.5s per-player throttle.
 * - Layer 2 (In-Person Verified Squad Chat): Strictly separate WS type (`squad_chat`),
 *   room/lobby-scoped ONLY (2-6 players, ZERO 1-on-1 DMs, ZERO global chat, ZERO SQLite persistence),
 *   dynamic server-side eligibility via `koinonia_screentime_settings` (`squad_chat_mode`,
 *   `squad_chat_min_events`), `attendance` check-ins, and `youth.age`/`youth.birthday`.
 *   Enforces max 100 chars, whitespace normalization, control-char stripping, 2.5s slow-mode
 *   cooldown, and reuses the English/Tagalog/Cebuano profanity shield (`lib/koinonia-ign-moderation.js`).
 */

const crypto = require('crypto');
const { isIgnBlocked } = require('./koinonia-ign-moderation');

const SQUAD_CHAT_MODES = Object.freeze(['off', 'adults_only', 'verified_all']);
const SQUAD_CHAT_MODE_SET = Object.freeze(new Set(SQUAD_CHAT_MODES));
const SQUAD_CHAT_MIN_EVENTS_MIN = 1;
const SQUAD_CHAT_MIN_EVENTS_MAX = 10;

const TACTICAL_CALLOUT_COOLDOWN_MS = 1500;
const SQUAD_CHAT_COOLDOWN_MS = 2500;
const SQUAD_CHAT_MAX_LENGTH = 100;
const SQUAD_CHAT_ROOM_BUFFER_MAX = 30;
const POLICY_CACHE_TTL_MS = 2000;

const TACTICAL_CALLOUTS_BY_MODE = Object.freeze({
    dawnbreak: Object.freeze([
        'Step on your pad!',
        'Wait for me!',
        'Grab your color ring!',
        'On my way!',
        'Ready!',
        "Let's pick #1!",
        'Hold on!',
        'Nice teamwork!'
    ]),
    sports: Object.freeze([
        'Mine!',
        'Yours!',
        'Lob it!',
        'Watch the line!',
        'Nice save!',
        'Ready!',
        'Rematch?'
    ]),
    summit: Object.freeze([
        'Watch that jump!',
        'Wait up!',
        'So close!',
        'Good race!',
        'Ready!',
        'Rematch?'
    ])
});

const TACTICAL_CALLOUT_SETS = Object.freeze({
    dawnbreak: Object.freeze(new Set(TACTICAL_CALLOUTS_BY_MODE.dawnbreak)),
    sports: Object.freeze(new Set(TACTICAL_CALLOUTS_BY_MODE.sports)),
    summit: Object.freeze(new Set(TACTICAL_CALLOUTS_BY_MODE.summit))
});

const policyCacheByDb = new WeakMap();

function dbGetSafe(db, sql, params = []) {
    return new Promise((resolve) => {
        if (!db || typeof db.get !== 'function') return resolve(null);
        db.get(sql, params, (err, row) => resolve(err ? null : (row || null)));
    });
}

function normalizeSquadChatMode(raw) {
    const clean = String(raw == null ? 'off' : raw).trim().toLowerCase();
    return SQUAD_CHAT_MODE_SET.has(clean) ? clean : 'off';
}

function clampSquadChatMinEvents(raw) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return 1;
    return Math.max(SQUAD_CHAT_MIN_EVENTS_MIN, Math.min(SQUAD_CHAT_MIN_EVENTS_MAX, Math.floor(n)));
}

function invalidateSquadChatPolicyCache(db) {
    if (db && typeof db === 'object') {
        policyCacheByDb.delete(db);
    }
}

async function loadSquadChatPolicy(db, options = {}) {
    const fallback = { mode: 'off', minEvents: 1 };
    if (!db || typeof db.get !== 'function') return fallback;

    const nowMs = Date.now();
    if (!options.bypassCache) {
        const cached = policyCacheByDb.get(db);
        if (cached && (nowMs - cached.ts) < POLICY_CACHE_TTL_MS) {
            return { ...cached.policy };
        }
    }

    const row = await dbGetSafe(
        db,
        'SELECT squad_chat_mode, squad_chat_min_events FROM koinonia_screentime_settings WHERE id = 1 LIMIT 1',
        []
    );
    const policy = {
        mode: normalizeSquadChatMode(row && row.squad_chat_mode),
        minEvents: clampSquadChatMinEvents(row && row.squad_chat_min_events)
    };
    policyCacheByDb.set(db, { ts: nowMs, policy });
    return { ...policy };
}

function computeAgeFromBirthday(birthdayStr, nowDate = new Date()) {
    const raw = String(birthdayStr == null ? '' : birthdayStr).trim();
    if (!raw) return null;
    const m = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    let bYear;
    let bMonth;
    let bDay;
    if (m) {
        bYear = Number(m[1]);
        bMonth = Number(m[2]);
        bDay = Number(m[3]);
    } else {
        const parsedMs = Date.parse(raw);
        if (!Number.isFinite(parsedMs)) return null;
        const d = new Date(parsedMs);
        bYear = d.getUTCFullYear();
        bMonth = d.getUTCMonth() + 1;
        bDay = d.getUTCDate();
    }
    if (!Number.isFinite(bYear) || bYear < 1900 || bYear > nowDate.getUTCFullYear()) return null;
    if (!Number.isFinite(bMonth) || bMonth < 1 || bMonth > 12) return null;
    if (!Number.isFinite(bDay) || bDay < 1 || bDay > 31) return null;

    const curYear = nowDate.getUTCFullYear();
    const curMonth = nowDate.getUTCMonth() + 1;
    const curDay = nowDate.getUTCDate();
    let age = curYear - bYear;
    if (curMonth < bMonth || (curMonth === bMonth && curDay < bDay)) {
        age -= 1;
    }
    return age >= 0 && age <= 130 ? age : null;
}

function resolveMemberAgeYears(youthRow, nowDate = new Date()) {
    if (!youthRow || typeof youthRow !== 'object') return null;
    const rawAge = youthRow.age;
    if (rawAge !== undefined && rawAge !== null && String(rawAge).trim() !== '') {
        const n = Number(rawAge);
        if (Number.isFinite(n) && n > 0 && n <= 130) {
            return Math.floor(n);
        }
    }
    if (youthRow.birthday) {
        return computeAgeFromBirthday(youthRow.birthday, nowDate);
    }
    return null;
}

async function countMemberFaceToFaceCheckIns(db, youthId) {
    if (!db || !youthId) return 0;
    const row = await dbGetSafe(
        db,
        'SELECT COUNT(DISTINCT event_id) AS cnt FROM attendance WHERE youth_id = ?',
        [Number(youthId)]
    );
    const cnt = Number(row && row.cnt);
    return Number.isFinite(cnt) && cnt > 0 ? Math.floor(cnt) : 0;
}

async function loadMemberAgeRow(db, youthId) {
    if (!db || !youthId) return null;
    const fullRow = await dbGetSafe(
        db,
        'SELECT age, birthday FROM youth WHERE id = ? LIMIT 1',
        [Number(youthId)]
    );
    if (fullRow) return fullRow;
    const ageOnly = await dbGetSafe(
        db,
        'SELECT age FROM youth WHERE id = ? LIMIT 1',
        [Number(youthId)]
    );
    if (ageOnly) return ageOnly;
    return dbGetSafe(
        db,
        'SELECT birthday FROM youth WHERE id = ? LIMIT 1',
        [Number(youthId)]
    );
}

/**
 * Dynamic Server-Side Eligibility Check (ZERO PII returned).
 * @param {object} db
 * @param {{ actorType?: string, mode?: string, youthId?: number|null, auth?: { youthId?: number|null } }} actor
 * @returns {Promise<{ eligible: boolean, mode: string, minEvents: number, attendedCount: number, remainingEvents: number, reasonCode: string|null }>}
 */
async function evaluateSquadChatEligibility(db, actor, options = {}) {
    const policy = await loadSquadChatPolicy(db, options);
    const mode = policy.mode;
    const minEvents = policy.minEvents;

    const actorType = actor && (actor.actorType || actor.mode);
    const rawYouthId = actor
        ? (actor.youthId !== undefined && actor.youthId !== null
            ? actor.youthId
            : (actor.auth && actor.auth.youthId))
        : null;
    const youthId = Number.isInteger(Number(rawYouthId)) && Number(rawYouthId) > 0
        ? Number(rawYouthId)
        : null;

    if (actorType !== 'member' || !youthId) {
        return {
            eligible: false,
            mode,
            minEvents,
            attendedCount: 0,
            remainingEvents: minEvents,
            reasonCode: 'GUEST_CHAT_LOCKED'
        };
    }

    const attendedCount = await countMemberFaceToFaceCheckIns(db, youthId);
    const remainingEvents = Math.max(0, minEvents - attendedCount);

    if (mode === 'off') {
        return {
            eligible: false,
            mode,
            minEvents,
            attendedCount,
            remainingEvents,
            reasonCode: 'SQUAD_CHAT_DISABLED'
        };
    }

    if (mode === 'adults_only') {
        const youthRow = await loadMemberAgeRow(db, youthId);
        const ageYears = resolveMemberAgeYears(youthRow, options.nowDate instanceof Date ? options.nowDate : new Date());
        if (ageYears === null || ageYears < 18) {
            return {
                eligible: false,
                mode,
                minEvents,
                attendedCount,
                remainingEvents,
                reasonCode: 'SQUAD_CHAT_ADULTS_ONLY'
            };
        }
    }

    if (attendedCount < minEvents) {
        return {
            eligible: false,
            mode,
            minEvents,
            attendedCount,
            remainingEvents,
            reasonCode: 'FACE_TO_FACE_REQUIRED'
        };
    }

    return {
        eligible: true,
        mode,
        minEvents,
        attendedCount,
        remainingEvents: 0,
        reasonCode: null
    };
}

function getTacticalCalloutsForMode(mode) {
    const key = String(mode || '').trim().toLowerCase();
    return TACTICAL_CALLOUTS_BY_MODE[key] || TACTICAL_CALLOUTS_BY_MODE.dawnbreak;
}

function validateTacticalCallout(mode, rawCallout) {
    const key = String(mode || '').trim().toLowerCase();
    const set = TACTICAL_CALLOUT_SETS[key];
    const clean = typeof rawCallout === 'string' ? rawCallout.trim() : '';
    if (!set || !clean || !set.has(clean)) {
        return {
            ok: false,
            code: 'FREE_TEXT_FORBIDDEN',
            error: 'Only whitelisted tactical co-op callouts are allowed.'
        };
    }
    return { ok: true, callout: clean };
}

function isSquadChatTextBlocked(cleanText) {
    if (!cleanText) return false;
    const tokens = cleanText.split(/\s+/).filter(Boolean);
    // 1. Check each individual token via shared English/Tagalog/Cebuano profanity shield
    for (let i = 0; i < tokens.length; i += 1) {
        if (isIgnBlocked(tokens[i])) return true;
    }
    // 2. Check spaced-out single-character evasions (e.g. "f u c k", "p u t a", "y a w a")
    let run = '';
    for (let i = 0; i < tokens.length; i += 1) {
        const lettersOnly = tokens[i].replace(/[^A-Za-z0-9@$]/g, '');
        if (lettersOnly.length <= 2) {
            run += lettersOnly;
            if (run.length >= 3 && isIgnBlocked(run)) return true;
        } else {
            run = '';
        }
    }
    // 3. Check 2-token adjacent joins for split profanity (e.g. "pu ta", "ga go")
    for (let i = 0; i < tokens.length - 1; i += 1) {
        const a = tokens[i].replace(/[^A-Za-z0-9@$]/g, '');
        const b = tokens[i + 1].replace(/[^A-Za-z0-9@$]/g, '');
        if (a.length <= 4 && b.length <= 4 && (a.length + b.length) >= 4) {
            if (isIgnBlocked(a + b)) return true;
        }
    }
    return false;
}

function validateSquadChatMessage(rawText) {
    if (typeof rawText !== 'string') {
        return { ok: false, code: 'INVALID_CHAT_TEXT', error: 'Message text is required.' };
    }
    // Strip ASCII control characters, normalize whitespace, trim
    const cleaned = rawText
        .replace(/[\x00-\x1F\x7F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    if (!cleaned) {
        return { ok: false, code: 'EMPTY_MESSAGE', error: 'Type a short message first.' };
    }
    if (cleaned.length > SQUAD_CHAT_MAX_LENGTH) {
        return {
            ok: false,
            code: 'MESSAGE_TOO_LONG',
            error: `Squad Chat messages must be ${SQUAD_CHAT_MAX_LENGTH} characters or fewer.`
        };
    }
    if (isSquadChatTextBlocked(cleaned)) {
        return {
            ok: false,
            code: 'CHAT_MODERATION_BLOCKED',
            error: 'That message was blocked by our family-friendly Squad Chat shield.'
        };
    }
    return { ok: true, text: cleaned };
}

function createEphemeralChatEntry({ actorKey, displayName, color = 'gold', text, serverTs = Date.now() }) {
    const id = `sc_${serverTs.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    return {
        id,
        actorKey: String(actorKey || ''),
        displayName: String(displayName || 'Friend'),
        color: String(color || 'gold'),
        text: String(text || ''),
        serverTs: Number(serverTs) || Date.now()
    };
}

function pushEphemeralRoomChat(room, entry) {
    if (!room) return;
    if (!Array.isArray(room.chatMessages)) room.chatMessages = [];
    room.chatMessages.push(entry);
    if (room.chatMessages.length > SQUAD_CHAT_ROOM_BUFFER_MAX) {
        room.chatMessages.splice(0, room.chatMessages.length - SQUAD_CHAT_ROOM_BUFFER_MAX);
    }
}

function clearEphemeralRoomChat(room) {
    if (room && Array.isArray(room.chatMessages)) {
        room.chatMessages.length = 0;
    }
}

module.exports = {
    SQUAD_CHAT_MODES,
    SQUAD_CHAT_MODE_SET,
    SQUAD_CHAT_MIN_EVENTS_MIN,
    SQUAD_CHAT_MIN_EVENTS_MAX,
    TACTICAL_CALLOUT_COOLDOWN_MS,
    SQUAD_CHAT_COOLDOWN_MS,
    SQUAD_CHAT_MAX_LENGTH,
    SQUAD_CHAT_ROOM_BUFFER_MAX,
    TACTICAL_CALLOUTS_BY_MODE,
    TACTICAL_CALLOUT_SETS,
    normalizeSquadChatMode,
    clampSquadChatMinEvents,
    invalidateSquadChatPolicyCache,
    loadSquadChatPolicy,
    computeAgeFromBirthday,
    resolveMemberAgeYears,
    evaluateSquadChatEligibility,
    getTacticalCalloutsForMode,
    validateTacticalCallout,
    isSquadChatTextBlocked,
    validateSquadChatMessage,
    createEphemeralChatEntry,
    pushEphemeralRoomChat,
    clearEphemeralRoomChat
};
