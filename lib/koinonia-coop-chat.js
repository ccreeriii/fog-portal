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

// v240 — Universal Christian Youth Profanity & Restricted-Word Filter
// Covers English profanity/slurs/vulgarisms/harassment/self-harm + Tagalog & Cebuano/Bisaya profanity/insults
// with leetspeak, stretched-repeat, and spacing evasion detection while protecting everyday & faith words.
const SAFE_EVERYDAY_WORDS = Object.freeze(new Set([
    'class', 'classes', 'classic', 'classical', 'classroom', 'classmate', 'classmates',
    'grass', 'grassy', 'pass', 'passes', 'passed', 'passing', 'passage', 'passion', 'passionate', 'passport',
    'compass', 'compassion', 'compassionate', 'assume', 'assumed', 'assuming', 'assumption',
    'bless', 'blessed', 'blessing', 'blessings', 'hello', 'shell', 'shells', 'dwell', 'dwelling',
    'fellow', 'fellows', 'fellowship', 'assistant', 'assist', 'assistance', 'assembly', 'assemble',
    'assess', 'assessment', 'asset', 'assets', 'assign', 'assignment', 'mass', 'masses', 'massive',
    'glass', 'glasses', 'brass', 'bass', 'cassette', 'harass', 'therapist', 'grapes', 'drapes',
    'scrape', 'scraped', 'cockpit', 'peacock', 'dickens', 'scunthorpe', 'saturday',
    'tithe', 'tithes', 'tithing', 'title', 'titled', 'titles', 'attitude', 'gratitude',
    'constitution', 'institute', 'substitute', 'button', 'buttons', 'butter', 'butterfly',
    'put', 'puts', 'putting', 'compute', 'computer', 'reputation', 'dispute', 'deputy', 'output', 'input',
    'amateur', 'accumulate', 'document', 'cucumber', 'circumstance', 'succumb', 'scum'
]));

const COMMON_SAFE_SHORT_WORDS = Object.freeze(new Set([
    'a', 'an', 'am', 'as', 'at', 'be', 'by', 'do', 'go', 'he', 'hi', 'if', 'in', 'is', 'it', 'me', 'my',
    'no', 'of', 'oh', 'ok', 'on', 'or', 'so', 'to', 'up', 'us', 'we',
    'all', 'and', 'are', 'but', 'can', 'day', 'did', 'for', 'fun', 'get', 'god', 'got', 'had', 'has', 'her',
    'him', 'his', 'how', 'joy', 'let', 'man', 'may', 'new', 'not', 'now', 'one', 'our', 'out', 'own', 'put',
    'ran', 'run', 'saw', 'say', 'see', 'she', 'sit', 'sun', 'the', 'too', 'top', 'try', 'two', 'use', 'was',
    'way', 'who', 'why', 'win', 'yes', 'yet', 'you',
    'back', 'best', 'come', 'cool', 'crew', 'done', 'down', 'each', 'easy', 'even', 'fast', 'find', 'fine',
    'fire', 'from', 'game', 'give', 'glad', 'good', 'grab', 'grow', 'hand', 'have', 'head', 'hear', 'help',
    'here', 'high', 'hold', 'home', 'hope', 'into', 'join', 'jump', 'just', 'keep', 'kind', 'know', 'last',
    'left', 'life', 'like', 'line', 'live', 'long', 'look', 'lord', 'love', 'made', 'make', 'more', 'most',
    'move', 'much', 'must', 'name', 'near', 'need', 'next', 'nice', 'only', 'open', 'over', 'pack', 'part',
    'pass', 'path', 'play', 'pray', 'push', 'race', 'read', 'real', 'rest', 'ride', 'ring', 'road', 'room',
    'safe', 'said', 'same', 'save', 'seat', 'send', 'shot', 'show', 'side', 'sign', 'some', 'soon', 'spot',
    'star', 'stay', 'step', 'stop', 'sure', 'take', 'talk', 'team', 'tell', 'than', 'that', 'them', 'then',
    'they', 'this', 'time', 'turn', 'very', 'wait', 'walk', 'want', 'warm', 'wave', 'well', 'went', 'were',
    'what', 'when', 'will', 'with', 'word', 'work', 'yeah', 'your'
]));

// Strong roots matched anywhere inside a normalized/collapsed token (excluding SAFE_EVERYDAY_WORDS)
const CHAT_STRONG_SUBSTRING_ROOTS = Object.freeze([
    'fuck', 'fck', 'fuk', 'fack', 'fvck', 'phuck', 'motherfuck',
    'shit', 'shyt', 'bullshit',
    'bitch', 'btch', 'biatch',
    'cunt', 'pussy', 'whore', 'slut', 'porn', 'hentai', 'dildo', 'blowjob', 'handjob', 'masturb',
    'nigger', 'nigga', 'nigg', 'faggot', 'fagg', 'retard', 'rapist', 'nazi', 'hitler', 'satan',
    'asshole', 'dumbass', 'jackass', 'bastard', 'chink', 'kike', 'tranny',
    'putangina', 'putang', 'tangina', 'tanginamo', 'potangina', 'potang',
    'tarantado', 'tarantada', 'pakyu', 'pakyo', 'pakyow', 'kantot', 'hinayupak', 'punyeta',
    'pokpok', 'giatay', 'pisting', 'pisteng', 'yawaan', 'siraulo', 'walanghiya'
]);

// Exact/word-boundary roots matched on normalized or repeat-collapsed token (prevents class/grass/pass/bless/hello/compass/assume false positives)
const CHAT_EXACT_TOKEN_ROOTS = Object.freeze(new Set([
    'ass', 'asses', 'arse', 'dick', 'dicks', 'cock', 'cocks', 'fag', 'fags',
    'rape', 'raped', 'sex', 'sexy', 'nude', 'nudes', 'boob', 'boobs', 'tit', 'tits',
    'cum', 'jizz', 'penis', 'vagina', 'anus', 'horny', 'stfu', 'gtfo', 'wtf', 'kys',
    'suicide', 'hell', 'damn', 'dammit', 'crap', 'twat', 'wanker', 'prick', 'skank', 'spic',
    'loser', 'idiot', 'moron', 'stupid', 'fatso',
    'puta', 'pota', 'gago', 'gagu', 'gaga', 'gagi', 'tanga', 'bobo', 'bubu', 'ulol', 'ulul',
    'leche', 'letse', 'lintik', 'piste', 'pisti', 'peste', 'yawa', 'atay', 'buang', 'boang',
    'bilat', 'oten', 'utin', 'iyot', 'hayop', 'hayup', 'animal', 'bastos', 'kupal',
    'burat', 'tite', 'titi', 'puke', 'puki', 'pekpek', 'jakol', 'chupa', 'tsupa', 'bayag',
    'ungas', 'inutil', 'amaw', 'bogo', 'bugo', 'bugok', 'demonyo', 'pucha', 'kolera', 'kulera',
    'bwisit', 'buwisit', 'bwiset'
]));

// Multi-word bullying / self-harm / profanity phrase triggers
const CHAT_RESTRICTED_PHRASES = Object.freeze([
    'kill yourself', 'hurt yourself', 'end your life', 'go die',
    'son of a bitch', 'piece of shit', 'shut the fuck up',
    'putang ina', 'tang ina', 'pota ina', 'anak ng puta', 'piste ka', 'yawa ka'
]);

function normalizeChatLeet(str) {
    return String(str == null ? '' : str)
        .toLowerCase()
        .replace(/0/g, 'o')
        .replace(/1/g, 'i')
        .replace(/3/g, 'e')
        .replace(/4/g, 'a')
        .replace(/5/g, 's')
        .replace(/7/g, 't')
        .replace(/@/g, 'a')
        .replace(/\$/g, 's')
        .replace(/!/g, 'i')
        .replace(/[^a-z]/g, '');
}

function collapseDoubleRepeats(norm) {
    return String(norm || '').replace(/(.)\1+/g, '$1');
}

function collapseTripleRepeats(norm) {
    return String(norm || '').replace(/(.)\1{2,}/g, '$1$1');
}

function matchRestrictedToken(rawToken) {
    const rawStr = String(rawToken || '');
    const alphaLower = rawStr.toLowerCase().replace(/[^a-z]/g, '');
    if (alphaLower && SAFE_EVERYDAY_WORDS.has(alphaLower)) {
        return null;
    }
    const norm = normalizeChatLeet(rawStr);
    if (!norm) return null;
    if (SAFE_EVERYDAY_WORDS.has(norm)) return null;

    const collapsed2 = collapseTripleRepeats(norm);
    const collapsed1 = collapseDoubleRepeats(norm);
    const candidates = [norm, collapsed2, collapsed1];

    // Exact match check (catches ass, a55, g4go, y4w4, puta, yaaaawa, etc. without false positives)
    for (let i = 0; i < candidates.length; i += 1) {
        const cand = candidates[i];
        if (!cand || SAFE_EVERYDAY_WORDS.has(cand)) continue;
        if (CHAT_EXACT_TOKEN_ROOTS.has(cand)) return cand;
    }

    // Strong substring root check (catches f4ck, fuuuuck, sh1t, b1tch, putangina, etc.)
    for (let i = 0; i < candidates.length; i += 1) {
        const cand = candidates[i];
        if (!cand || SAFE_EVERYDAY_WORDS.has(cand)) continue;
        for (let r = 0; r < CHAT_STRONG_SUBSTRING_ROOTS.length; r += 1) {
            const root = CHAT_STRONG_SUBSTRING_ROOTS[r];
            if (cand.includes(root)) return root;
        }
    }

    // Also consult shared IGN moderation shield only when token isn't in SAFE_EVERYDAY_WORDS
    if (isIgnBlocked(rawStr) && !SAFE_EVERYDAY_WORDS.has(norm)) {
        return norm;
    }
    return null;
}

function evaluateChatSafety(rawText) {
    const cleaned = String(rawText == null ? '' : rawText)
        .replace(/[\x00-\x1F\x7F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    if (!cleaned) {
        return {
            ok: true,
            flagged: false,
            cleanText: '',
            censoredMessage: '',
            matchedTerms: []
        };
    }

    const tokens = cleaned.split(/\s+/).filter(Boolean);
    const flaggedIndices = new Set();
    const matchedTermsSet = new Set();

    // 1. Check each individual token (handles f.u.c.k, f4ck, g4go, y4w4, sh1t, b1tch, a55, fuuuuck, yaaaawa)
    for (let i = 0; i < tokens.length; i += 1) {
        const hit = matchRestrictedToken(tokens[i]);
        if (hit) {
            flaggedIndices.add(i);
            matchedTermsSet.add(hit);
        }
    }

    // 2. Check multi-word restricted phrases on space-normalized lowercase text
    const normalizedSentence = tokens
        .map((t) => normalizeChatLeet(t))
        .filter(Boolean)
        .join(' ');
    for (let p = 0; p < CHAT_RESTRICTED_PHRASES.length; p += 1) {
        const phrase = CHAT_RESTRICTED_PHRASES[p];
        if (normalizedSentence.includes(phrase)) {
            matchedTermsSet.add(phrase);
            const phraseWords = phrase.split(' ');
            for (let i = 0; i <= tokens.length - phraseWords.length; i += 1) {
                let allMatch = true;
                for (let j = 0; j < phraseWords.length; j += 1) {
                    const tokNorm = normalizeChatLeet(tokens[i + j]);
                    if (tokNorm !== phraseWords[j] && collapseDoubleRepeats(tokNorm) !== phraseWords[j]) {
                        allMatch = false;
                        break;
                    }
                }
                if (allMatch) {
                    for (let j = 0; j < phraseWords.length; j += 1) flaggedIndices.add(i + j);
                }
            }
        }
    }

    // 3. Check spaced-out single/double-character obfuscation (e.g. "p u t a", "f u c k", "y a w a")
    let runStr = '';
    let runIndices = [];
    const flushRun = () => {
        if (runStr.length >= 3 && runIndices.length >= 2) {
            const hit = matchRestrictedToken(runStr);
            if (hit) {
                matchedTermsSet.add(hit);
                for (let k = 0; k < runIndices.length; k += 1) flaggedIndices.add(runIndices[k]);
            }
        }
        runStr = '';
        runIndices = [];
    };
    for (let i = 0; i < tokens.length; i += 1) {
        const lettersOnly = normalizeChatLeet(tokens[i]);
        if (lettersOnly.length >= 1 && lettersOnly.length <= 2) {
            runStr += lettersOnly;
            runIndices.push(i);
            if (runStr.length >= 3 && runIndices.length >= 2) {
                const hit = matchRestrictedToken(runStr);
                if (hit) {
                    matchedTermsSet.add(hit);
                    for (let k = 0; k < runIndices.length; k += 1) flaggedIndices.add(runIndices[k]);
                }
            }
        } else {
            flushRun();
        }
    }
    flushRun();

    // 4. Check 2-token adjacent split evasion (e.g. "pu ta", "ga go", "ya wa", "sh it")
    // Guard against benign everyday English pairs like "put a" or "as soon"
    for (let i = 0; i < tokens.length - 1; i += 1) {
        const a = normalizeChatLeet(tokens[i]);
        const b = normalizeChatLeet(tokens[i + 1]);
        if (!a || !b) continue;
        if (COMMON_SAFE_SHORT_WORDS.has(a) && COMMON_SAFE_SHORT_WORDS.has(b)) continue;
        if (a.length <= 4 && b.length <= 4 && (a.length + b.length) >= 4) {
            const hit = matchRestrictedToken(a + b);
            if (hit) {
                matchedTermsSet.add(hit);
                flaggedIndices.add(i);
                flaggedIndices.add(i + 1);
            }
        }
    }

    const flagged = matchedTermsSet.size > 0;
    const censoredMessage = flagged
        ? tokens.map((tok, idx) => (flaggedIndices.has(idx) ? '***' : tok)).join(' ')
        : cleaned;

    return {
        ok: !flagged,
        flagged,
        cleanText: cleaned,
        censoredMessage,
        matchedTerms: Array.from(matchedTermsSet)
    };
}

function dbRunSafe(db, sql, params = []) {
    return new Promise((resolve) => {
        if (!db || typeof db.run !== 'function') return resolve(null);
        db.run(sql, params, function onRun(err) {
            resolve(err ? null : { lastID: this.lastID, changes: this.changes });
        });
    });
}

/**
 * Persist a chat message (clean OR flagged) into `coop_chat_audit_logs` for Leader-only safeguarding review.
 * Never throws or disrupts live gameplay if DB is unavailable.
 */
async function recordCoopChatAuditLog(db, {
    roomCode = '',
    contextType = 'lobby',
    senderYouthId = null,
    senderIgn = '',
    senderPortalName = '',
    rawMessage = '',
    censoredMessage = '',
    wasFlagged = false,
    matchedTerms = []
} = {}) {
    if (!db || typeof db.run !== 'function') return null;
    try {
        const youthIdNum = Number.isInteger(Number(senderYouthId)) && Number(senderYouthId) > 0
            ? Number(senderYouthId)
            : null;
        let resolvedPortalName = String(senderPortalName || '').trim();
        if (!resolvedPortalName && youthIdNum) {
            const yRow = await dbGetSafe(db, 'SELECT name FROM youth WHERE id = ? LIMIT 1', [youthIdNum]);
            if (yRow && yRow.name) resolvedPortalName = String(yRow.name).trim();
        }
        const safeRaw = String(rawMessage || '').slice(0, 500);
        const safeCensored = String(censoredMessage || safeRaw).slice(0, 500);
        const termsJson = JSON.stringify(Array.isArray(matchedTerms) ? matchedTerms.slice(0, 20) : []);
        return await dbRunSafe(
            db,
            `INSERT INTO coop_chat_audit_logs (
                room_code, context_type, sender_youth_id, sender_ign, sender_portal_name,
                raw_message, censored_message, was_flagged, matched_terms_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                String(roomCode || '').slice(0, 32),
                String(contextType || 'lobby').slice(0, 32),
                youthIdNum,
                String(senderIgn || '').slice(0, 32),
                resolvedPortalName.slice(0, 120),
                safeRaw,
                safeCensored,
                wasFlagged ? 1 : 0,
                termsJson
            ]
        );
    } catch (_err) {
        return null;
    }
}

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
    return evaluateChatSafety(cleanText).flagged;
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
    const safety = evaluateChatSafety(cleaned);
    if (safety.flagged) {
        return {
            ok: false,
            code: 'CHAT_MODERATION_BLOCKED',
            error: 'That message was blocked by our family-friendly Squad Chat shield.',
            rawMessage: cleaned,
            censoredMessage: safety.censoredMessage,
            matchedTerms: safety.matchedTerms
        };
    }
    return {
        ok: true,
        text: cleaned,
        rawMessage: cleaned,
        censoredMessage: cleaned,
        matchedTerms: []
    };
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
    evaluateChatSafety,
    recordCoopChatAuditLog,
    isSquadChatTextBlocked,
    validateSquadChatMessage,
    createEphemeralChatEntry,
    pushEphemeralRoomChat,
    clearEphemeralRoomChat
};
