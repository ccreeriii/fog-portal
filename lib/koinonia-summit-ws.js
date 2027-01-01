'use strict';

/**
 * FOG Portal v226 — Lightweight In-Memory WebSocket Summit Trials 2–4P Live Race Engine
 * lib/koinonia-summit-ws.js
 *
 * Dedicated low-latency WebSocket room engine for Summit Trials Live 2–4P Races
 * across all 3 Storybook courses (Sky Ridge Run, Harbor Wave Regatta, Starlight Courtyard)
 * and all 3 tiers (bronze, silver, gold).
 *
 * Guardrails:
 * - ZERO mid-race SQLite writes (100% in-memory rooms, exact 31 koinonia_* tables preserved)
 * - ZERO free-text chat (strict preset cheer whitelist; FREE_TEXT_FORBIDDEN on violations)
 * - ZERO PII broadcast on WS frames (<=8-char safe displayName + opaque actorKey only;
 *   internal youthId kept strictly in server RAM for Leader-Only Online Roster)
 * - Synchronized 3-2-1-GO server countdown + live standings + finish podium + rematch
 * - Anti-softlock disconnect handling immediately recomputes host/ready/finish states
 * - 25s Cloudflare Tunnel ping keepalive & countdown/finish timers use .unref() so Node tests never hang
 */

const crypto = require('crypto');
const { WebSocketServer, WebSocket } = require('ws');
const { deriveOpaqueActorKey, DEFAULT_AVATAR_CONFIG } = require('./koinonia-guest');
const { sanitizeAvatarConfig } = require('./koinonia-schema');
const {
    TACTICAL_CALLOUT_COOLDOWN_MS,
    SQUAD_CHAT_COOLDOWN_MS,
    getTacticalCalloutsForMode,
    validateTacticalCallout,
    validateSquadChatMessage,
    evaluateSquadChatEligibility,
    recordCoopChatAuditLog,
    createEphemeralChatEntry,
    pushEphemeralRoomChat,
    clearEphemeralRoomChat
} = require('./koinonia-coop-chat');

const SUMMIT_TACTICAL_CALLOUTS = getTacticalCalloutsForMode('summit');

const SUMMIT_WS_PATH = '/ws/koinonia/summit';
const MAX_PAYLOAD_BYTES = 4096;
const MAX_ACTIVE_ROOMS = 40;
const MAX_PLAYERS_PER_ROOM = 4;
const ROOM_IDLE_TTL_MS = 20 * 60 * 1000;
const KEEPALIVE_INTERVAL_MS = 25 * 1000;
const RACER_POS_THROTTLE_MS = 40;
const WS_BACKPRESSURE_LIMIT_BYTES = 65536;
const CHEER_COOLDOWN_MS = 1000;
const DEFAULT_COUNTDOWN_MS = 3000;
const DEFAULT_FINISH_GRACE_MS = 20 * 1000;
const MIN_VALID_FINISH_MS = 8000;
const MAX_VALID_FINISH_MS = 60 * 60 * 1000;

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

const SUMMIT_COURSES = Object.freeze([
    'sky-ridge-run',
    'harbor-crane-gauntlet',
    'starlight-spire-climb'
]);
const SUMMIT_COURSE_SET = Object.freeze(new Set(SUMMIT_COURSES));

const SUMMIT_TIERS = Object.freeze(['bronze', 'silver', 'gold']);
const SUMMIT_TIER_ALIAS_MAP = Object.freeze({
    bronze: 'bronze',
    casual: 'bronze',
    silver: 'silver',
    skilled: 'silver',
    gold: 'gold',
    master: 'gold'
});

const SUMMIT_RACER_COLORS = Object.freeze(['gold', 'coral', 'cyan', 'emerald']);

const SUMMIT_WS_PRESET_CHEERS = Object.freeze([
    'Good race!',
    'Photo finish!',
    'So close!',
    'Nice jump!',
    'Wait up!',
    "Let's go!",
    '🏆',
    '🔥',
    '👏'
]);
const SUMMIT_WS_PRESET_CHEER_SET = Object.freeze(new Set(SUMMIT_WS_PRESET_CHEERS));

const ALLOWED_POSES = Object.freeze(new Set([
    'idle', 'walking', 'running', 'jumping', 'dash', 'dashing', 'sailing', 'falling'
]));

const DISALLOWED_FREETEXT_FIELDS = Object.freeze([
    'message', 'text', 'customText', 'custom_text', 'note', 'comment',
    'body', 'chat', 'content', 'prompt', 'freeText', 'free_text'
]);

function dbGet(db, sql, params = []) {
    return new Promise((resolve) => {
        if (!db || typeof db.get !== 'function') return resolve(null);
        db.get(sql, params, (err, row) => resolve(err ? null : (row || null)));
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

function clampFinite(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.round(Math.max(min, Math.min(max, n)) * 1000) / 1000;
}

function normalizeCourseSlug(raw) {
    const s = String(raw == null ? '' : raw).trim().toLowerCase();
    return SUMMIT_COURSE_SET.has(s) ? s : 'sky-ridge-run';
}

function normalizeTier(raw) {
    const t = String(raw == null ? '' : raw).trim().toLowerCase();
    return SUMMIT_TIER_ALIAS_MAP[t] || 'bronze';
}

function hasForbiddenFreeText(msg) {
    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return false;
    const isSquadChat = String(msg.type || '').trim() === 'squad_chat';
    for (let i = 0; i < DISALLOWED_FREETEXT_FIELDS.length; i += 1) {
        const k = DISALLOWED_FREETEXT_FIELDS[i];
        if (isSquadChat && k === 'text') continue;
        if (Object.prototype.hasOwnProperty.call(msg, k) && msg[k] !== undefined && msg[k] !== null && String(msg[k]).trim() !== '') {
            return true;
        }
    }
    return false;
}

function writeHttpRejection(socket, statusCode, statusText, bodyText) {
    try {
        if (socket && !socket.destroyed) {
            const payload = `HTTP/1.1 ${statusCode} ${statusText}\r\nConnection: close\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: ${Buffer.byteLength(bodyText)}\r\n\r\n${bodyText}`;
            socket.write(payload);
            socket.destroy();
        }
    } catch (_err) {
        try { if (socket && !socket.destroyed) socket.destroy(); } catch (_e) {}
    }
}

function safeSend(ws, obj) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
        ws.send(JSON.stringify(obj));
        return true;
    } catch (_err) {
        return false;
    }
}

function createKoinoniaSummitWsServer(deps = {}) {
    const {
        httpServer,
        db,
        resolveKoinoniaActor,
        loadOptionalAuthorizationContext,
        loadFeatureFlagsFromDb,
        loadKoinoniaAccessModeFromDb,
        loadUserAccessScopesFromDb,
        hasFeaturePreviewPermission,
        canAccessFeature,
        canEnterKoinonia
    } = deps;

    if (!httpServer || typeof httpServer.on !== 'function') {
        throw new TypeError('createKoinoniaSummitWsServer requires an httpServer.');
    }

    const countdownMs = Number.isFinite(Number(deps.countdownMs)) && Number(deps.countdownMs) >= 50
        ? Math.round(Number(deps.countdownMs))
        : DEFAULT_COUNTDOWN_MS;
    const finishGraceMs = Number.isFinite(Number(deps.finishGraceMs)) && Number(deps.finishGraceMs) >= 100
        ? Math.round(Number(deps.finishGraceMs))
        : DEFAULT_FINISH_GRACE_MS;

    const wss = new WebSocketServer({
        noServer: true,
        maxPayload: MAX_PAYLOAD_BYTES
    });

    const rooms = new Map(); // code -> room
    const clients = new Set(); // active ws instances
    let closed = false;

    function generateRoomCode() {
        for (let attempt = 0; attempt < 64; attempt += 1) {
            const bytes = crypto.randomBytes(4);
            let code = '';
            for (let i = 0; i < 4; i += 1) {
                code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
            }
            if (!rooms.has(code)) return code;
        }
        return null;
    }

    function clearRoomTimers(room) {
        if (!room) return;
        if (room.countdownTimer) {
            clearTimeout(room.countdownTimer);
            room.countdownTimer = null;
        }
        if (room.finishGraceTimer) {
            clearTimeout(room.finishGraceTimer);
            room.finishGraceTimer = null;
        }
    }

    function computeStandings(room) {
        const list = Array.from(room.players.values());
        list.sort((a, b) => {
            if (a.finished !== b.finished) return a.finished ? -1 : 1;
            if (a.finished && b.finished) {
                if (a.finishMs !== b.finishMs) return a.finishMs - b.finishMs;
                if (a.falls !== b.falls) return a.falls - b.falls;
                return a.slot - b.slot;
            }
            if (a.checkpointIndex !== b.checkpointIndex) return b.checkpointIndex - a.checkpointIndex;
            if (a.progress !== b.progress) return b.progress - a.progress;
            return a.slot - b.slot;
        });
        return list.map((p, idx) => ({
            rank: idx + 1,
            actorKey: p.actorKey,
            displayName: p.displayName,
            slot: p.slot,
            color: p.color,
            checkpointIndex: p.checkpointIndex,
            progress: p.progress,
            finished: Boolean(p.finished),
            finishMs: p.finished ? p.finishMs : null,
            falls: p.falls,
            zeroFall: Boolean(p.finished && p.falls === 0),
            dnf: room.status === 'finished' && !p.finished
        }));
    }

    function serializeRoom(room) {
        const players = [];
        for (const p of room.players.values()) {
            players.push({
                actorKey: p.actorKey,
                actorType: p.actorType,
                displayName: p.displayName,
                avatar: p.avatar,
                slot: p.slot,
                color: p.color,
                ready: Boolean(p.ready),
                isHost: p.actorKey === room.hostActorKey,
                x: p.x,
                y: p.y,
                z: p.z,
                yaw: p.yaw,
                pose: p.pose,
                checkpointIndex: p.checkpointIndex,
                progress: p.progress,
                finished: Boolean(p.finished),
                finishMs: p.finished ? p.finishMs : null,
                falls: p.falls,
                zeroFall: Boolean(p.finished && p.falls === 0)
            });
        }
        players.sort((a, b) => a.slot - b.slot);
        return {
            code: room.code,
            courseSlug: room.courseSlug,
            tier: room.tier,
            maxPlayers: room.maxPlayers,
            status: room.status,
            hostActorKey: room.hostActorKey,
            raceStartedAt: room.raceStartedAt,
            countdownStartAt: room.countdownStartAt,
            players,
            playerCount: players.length,
            standings: computeStandings(room),
            createdAt: room.createdAt,
            updatedAt: room.updatedAt
        };
    }

    function broadcastRoom(room, payload, excludeWs = null) {
        if (!room) return;
        const attachEligibility = payload && payload.type === 'room_state';
        const encoded = attachEligibility ? null : JSON.stringify(payload);
        for (const p of room.players.values()) {
            if (excludeWs && p.ws === excludeWs) continue;
            if (p.ws && p.ws.readyState === WebSocket.OPEN && (p.ws.bufferedAmount || 0) < WS_BACKPRESSURE_LIMIT_BYTES) {
                try {
                    if (attachEligibility) {
                        const elig = (p.ws._summitMeta && p.ws._summitMeta.squadChatEligibility)
                            || p.squadChatEligibility
                            || { eligible: false, mode: 'off', minEvents: 1, attendedCount: 0, remainingEvents: 1, reasonCode: 'SQUAD_CHAT_DISABLED' };
                        p.ws.send(JSON.stringify({ ...payload, squadChatEligibility: elig }));
                    } else {
                        p.ws.send(encoded);
                    }
                } catch (_err) {}
            }
        }
    }

    function assignNextSlot(room) {
        const used = new Set();
        for (const p of room.players.values()) used.add(p.slot);
        for (let s = 0; s < room.maxPlayers; s += 1) {
            if (!used.has(s)) return s;
        }
        return -1;
    }

    function resetRacerForNewRace(p, isHost) {
        p.x = 0;
        p.y = 0.52;
        p.z = 0;
        p.yaw = Math.PI;
        p.pose = 'idle';
        p.checkpointIndex = 0;
        p.progress = 0;
        p.finished = false;
        p.finishMs = null;
        p.falls = 0;
        p.zeroFall = false;
        p.ready = Boolean(isHost);
    }

    function finalizeRace(room, reason = 'all_finished') {
        if (!room || room.status === 'finished') return;
        clearRoomTimers(room);
        const nowMs = Date.now();
        room.status = 'finished';
        room.updatedAt = nowMs;
        for (const p of room.players.values()) {
            if (p.ws && p.ws._summitMeta) p.ws._summitMeta.status = 'finished';
        }
        const podium = computeStandings(room);
        broadcastRoom(room, {
            type: 'race_finished',
            code: room.code,
            courseSlug: room.courseSlug,
            tier: room.tier,
            reason,
            podium,
            standings: podium,
            room: serializeRoom(room),
            serverTs: nowMs
        });
    }

    function checkAutoFinishRace(room, reason = 'all_finished') {
        if (!room || room.status !== 'racing') return;
        if (room.players.size === 0) return;
        let finishedCount = 0;
        for (const p of room.players.values()) {
            if (p.finished) finishedCount += 1;
        }
        if (finishedCount >= room.players.size) {
            finalizeRace(room, reason);
        }
    }

    function removeClientFromRoom(ws) {
        const meta = ws._summitMeta;
        if (!meta || !meta.roomCode) return;
        const code = meta.roomCode;
        meta.roomCode = null;
        meta.status = 'connected';

        const room = rooms.get(code);
        if (!room) return;
        const existing = room.players.get(meta.actorKey);
        if (existing && existing.ws === ws) {
            room.players.delete(meta.actorKey);
        }
        const nowMs = Date.now();
        room.updatedAt = nowMs;

        if (room.players.size === 0) {
            clearRoomTimers(room);
            clearEphemeralRoomChat(room);
            rooms.delete(code);
            return;
        }

        if (room.hostActorKey === meta.actorKey) {
            const remaining = Array.from(room.players.values()).sort((a, b) => a.slot - b.slot);
            if (remaining[0]) {
                room.hostActorKey = remaining[0].actorKey;
                if (room.status === 'waiting') remaining[0].ready = true;
            }
        }

        const standings = computeStandings(room);
        broadcastRoom(room, {
            type: 'room_state',
            code: room.code,
            room: serializeRoom(room),
            leftActorKey: meta.actorKey,
            serverTs: nowMs
        });
        broadcastRoom(room, {
            type: 'standings_update',
            code: room.code,
            standings,
            serverTs: nowMs
        });

        // Anti-softlock: if remaining active racers have all finished, immediately emit podium!
        if (room.status === 'racing') {
            checkAutoFinishRace(room, 'disconnect_recalc');
        }
    }

    function pruneIdleRooms(nowMs = Date.now()) {
        for (const [code, room] of rooms.entries()) {
            if (!room || room.players.size === 0 || (nowMs - room.updatedAt) > ROOM_IDLE_TTL_MS) {
                if (room) {
                    clearRoomTimers(room);
                    clearEphemeralRoomChat(room);
                    broadcastRoom(room, {
                        type: 'room_closed',
                        code,
                        reason: 'idle_timeout',
                        serverTs: nowMs
                    });
                    for (const p of room.players.values()) {
                        if (p.ws && p.ws._summitMeta) {
                            p.ws._summitMeta.roomCode = null;
                            p.ws._summitMeta.status = 'connected';
                        }
                    }
                }
                rooms.delete(code);
            }
        }
    }

    async function joinOrAttachPlayer(ws, room) {
        const meta = ws._summitMeta;
        const nowMs = Date.now();
        if (meta.roomCode && meta.roomCode !== room.code) {
            removeClientFromRoom(ws);
        }

        const squadChatEligibility = await evaluateSquadChatEligibility(db, meta);
        meta.squadChatEligibility = squadChatEligibility;
        if (closed || !rooms.has(room.code) || ws.readyState !== WebSocket.OPEN) return false;

        let playerEntry = room.players.get(meta.actorKey);
        if (playerEntry) {
            playerEntry.ws = ws;
            playerEntry.squadChatEligibility = squadChatEligibility;
            playerEntry.updatedAt = nowMs;
        } else {
            if (room.status !== 'waiting') {
                safeSend(ws, { type: 'error', code: 'RACE_IN_PROGRESS', error: 'That Summit race has already started.' });
                return false;
            }
            if (room.players.size >= room.maxPlayers) {
                safeSend(ws, { type: 'error', code: 'ROOM_FULL', error: 'That Summit race room is full (4/4).' });
                return false;
            }
            const slot = assignNextSlot(room);
            if (slot < 0) {
                safeSend(ws, { type: 'error', code: 'ROOM_FULL', error: 'That Summit race room is full (4/4).' });
                return false;
            }
            const color = SUMMIT_RACER_COLORS[slot % SUMMIT_RACER_COLORS.length];
            playerEntry = {
                ws,
                actorKey: meta.actorKey,
                actorType: meta.actorType,
                youthId: meta.youthId,
                displayName: meta.displayName,
                avatar: meta.avatar,
                squadChatEligibility,
                slot,
                color,
                ready: room.players.size === 0,
                x: 0,
                y: 0.52,
                z: 0,
                yaw: Math.PI,
                pose: 'idle',
                checkpointIndex: 0,
                progress: 0,
                finished: false,
                finishMs: null,
                falls: 0,
                zeroFall: false,
                updatedAt: nowMs
            };
            room.players.set(meta.actorKey, playerEntry);
        }

        meta.roomCode = room.code;
        meta.courseSlug = room.courseSlug;
        meta.tier = room.tier;
        meta.status = room.status;
        meta.updatedAt = nowMs;
        room.updatedAt = nowMs;

        const serialized = serializeRoom(room);
        safeSend(ws, {
            type: 'room_joined',
            code: room.code,
            room: serialized,
            selfActorKey: meta.actorKey,
            selfSlot: playerEntry.slot,
            selfColor: playerEntry.color,
            presetCheers: SUMMIT_WS_PRESET_CHEERS,
            tacticalCallouts: SUMMIT_TACTICAL_CALLOUTS,
            squadChatEligibility,
            serverTs: nowMs
        });
        broadcastRoom(room, {
            type: 'room_state',
            code: room.code,
            room: serialized,
            serverTs: nowMs
        }, ws);
        return true;
    }

    async function createAndJoinRoom(ws, { courseSlug, tier, preferredCode = null }) {
        const meta = ws._summitMeta;
        const nowMs = Date.now();
        if (rooms.size >= MAX_ACTIVE_ROOMS) {
            safeSend(ws, { type: 'error', code: 'ROOMS_AT_CAPACITY', error: 'Summit race rooms are busy right now. Try again shortly.' });
            return;
        }
        const reqCode = String((preferredCode || '')).trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
        if (reqCode.length >= 4 && rooms.has(reqCode)) {
            await joinOrAttachPlayer(ws, rooms.get(reqCode));
            return;
        }
        const code = (reqCode.length >= 4 && !rooms.has(reqCode)) ? reqCode : generateRoomCode();
        if (!code) {
            safeSend(ws, { type: 'error', code: 'ROOM_CODE_UNAVAILABLE', error: 'Unable to allocate room code.' });
            return;
        }

        const room = {
            code,
            courseSlug,
            tier,
            maxPlayers: MAX_PLAYERS_PER_ROOM,
            status: 'waiting', // 'waiting' | 'countdown' | 'racing' | 'finished'
            hostActorKey: meta.actorKey,
            players: new Map(),
            chatMessages: [],
            countdownStartAt: null,
            raceStartedAt: null,
            countdownTimer: null,
            finishGraceTimer: null,
            createdAt: nowMs,
            updatedAt: nowMs
        };
        rooms.set(code, room);
        await joinOrAttachPlayer(ws, room);
    }

    async function handleClientMessage(ws, rawData) {
        const meta = ws._summitMeta;
        if (!meta) return;
        let msg;
        try {
            const text = typeof rawData === 'string' ? rawData : rawData.toString('utf8');
            msg = JSON.parse(text);
        } catch (_err) {
            safeSend(ws, { type: 'error', code: 'INVALID_JSON', error: 'Malformed message.' });
            return;
        }
        if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
            safeSend(ws, { type: 'error', code: 'INVALID_PAYLOAD', error: 'Expected JSON object.' });
            return;
        }
        if (hasForbiddenFreeText(msg)) {
            safeSend(ws, {
                type: 'error',
                code: 'FREE_TEXT_FORBIDDEN',
                error: 'Summit Live Races use preset cheers only — free-text chat is disabled.'
            });
            return;
        }

        const nowMs = Date.now();
        meta.updatedAt = nowMs;
        const type = String(msg.type || '').trim();

        if (type === 'ping') {
            const clientTs = Number.isFinite(Number(msg.clientTs)) ? Number(msg.clientTs) : nowMs;
            safeSend(ws, { type: 'pong', clientTs, serverTs: nowMs });
            return;
        }

        if (type === 'create_room') {
            pruneIdleRooms(nowMs);
            const courseSlug = normalizeCourseSlug(msg.courseSlug || msg.course);
            const tier = normalizeTier(msg.tier);
            await createAndJoinRoom(ws, { courseSlug, tier, preferredCode: msg.roomCode || msg.code || null });
            return;
        }

        if (type === 'quick_match') {
            pruneIdleRooms(nowMs);
            const courseSlug = normalizeCourseSlug(msg.courseSlug || msg.course);
            const tier = normalizeTier(msg.tier);
            for (const candidate of rooms.values()) {
                if (
                    candidate.courseSlug === courseSlug &&
                    candidate.tier === tier &&
                    candidate.status === 'waiting' &&
                    candidate.players.size < candidate.maxPlayers
                ) {
                    await joinOrAttachPlayer(ws, candidate);
                    return;
                }
            }
            await createAndJoinRoom(ws, { courseSlug, tier });
            return;
        }

        if (type === 'join_room') {
            pruneIdleRooms(nowMs);
            const rawAlnum = String(msg.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
            const code = (rawAlnum.length >= 4 && rooms.has(rawAlnum)) ? rawAlnum : String(msg.code || '').trim().toUpperCase().replace(/[^A-Z]/g, '');
            if (code.length !== 4 && !rooms.has(code)) {
                safeSend(ws, { type: 'error', code: 'INVALID_ROOM_CODE', error: 'Enter a valid 4-letter race room code.' });
                return;
            }
            const room = rooms.get(code);
            if (!room) {
                safeSend(ws, { type: 'error', code: 'ROOM_NOT_FOUND', error: `Summit race room ${code} not found.` });
                return;
            }
            await joinOrAttachPlayer(ws, room);
            return;
        }

        if (type === 'leave_room') {
            removeClientFromRoom(ws);
            safeSend(ws, { type: 'room_left', serverTs: nowMs });
            return;
        }

        const room = meta.roomCode ? rooms.get(meta.roomCode) : null;
        if (!room || !room.players.has(meta.actorKey)) {
            safeSend(ws, { type: 'error', code: 'NOT_IN_ROOM', error: 'Join a Summit race room first.' });
            return;
        }
        const selfPlayer = room.players.get(meta.actorKey);
        room.updatedAt = nowMs;

        if (type === 'set_ready') {
            if (room.status !== 'waiting') return;
            selfPlayer.ready = Boolean(msg.ready);
            selfPlayer.updatedAt = nowMs;
            broadcastRoom(room, {
                type: 'room_state',
                code: room.code,
                room: serializeRoom(room),
                serverTs: nowMs
            });
            return;
        }

        if (type === 'start_race') {
            if (room.hostActorKey !== meta.actorKey && room.players.size > 1) {
                safeSend(ws, { type: 'error', code: 'HOST_ONLY', error: 'Only the race host can start the countdown.' });
                return;
            }
            if (room.status === 'countdown' || room.status === 'racing') {
                return;
            }
            clearRoomTimers(room);
            for (const p of room.players.values()) {
                resetRacerForNewRace(p, p.actorKey === room.hostActorKey);
                if (p.ws && p.ws._summitMeta) p.ws._summitMeta.status = 'countdown';
            }
            room.status = 'countdown';
            room.countdownStartAt = nowMs;
            room.raceStartedAt = null;
            const startAtServerTs = nowMs + countdownMs;

            broadcastRoom(room, {
                type: 'race_countdown',
                code: room.code,
                courseSlug: room.courseSlug,
                tier: room.tier,
                startAtServerTs,
                countdownMs,
                room: serializeRoom(room),
                serverTs: nowMs
            });

            room.countdownTimer = setTimeout(() => {
                room.countdownTimer = null;
                if (closed || !rooms.has(room.code) || room.status !== 'countdown') return;
                const goTs = Date.now();
                room.status = 'racing';
                room.raceStartedAt = goTs;
                room.updatedAt = goTs;
                for (const p of room.players.values()) {
                    if (p.ws && p.ws._summitMeta) p.ws._summitMeta.status = 'racing';
                }
                broadcastRoom(room, {
                    type: 'race_go',
                    code: room.code,
                    courseSlug: room.courseSlug,
                    tier: room.tier,
                    raceStartedAt: goTs,
                    room: serializeRoom(room),
                    serverTs: goTs
                });
            }, countdownMs);
            if (typeof room.countdownTimer.unref === 'function') {
                room.countdownTimer.unref();
            }
            return;
        }

        if (type === 'racer_pos') {
            if ((nowMs - (meta.lastPosAt || 0)) < RACER_POS_THROTTLE_MS) return;
            meta.lastPosAt = nowMs;
            const x = clampFinite(msg.x, -260, 260, selfPlayer.x);
            const y = clampFinite(msg.y, -30, 140, selfPlayer.y);
            const z = clampFinite(msg.z, -260, 260, selfPlayer.z);
            const yaw = clampFinite(msg.yaw !== undefined ? msg.yaw : msg.heading, -10, 10, selfPlayer.yaw);
            const rawPose = String(msg.pose || 'idle').trim().toLowerCase();
            const pose = ALLOWED_POSES.has(rawPose) ? rawPose : 'idle';
            const cpRaw = Number.isFinite(Number(msg.checkpointIndex)) ? Math.floor(Number(msg.checkpointIndex)) : selfPlayer.checkpointIndex;
            const checkpointIndex = Math.max(selfPlayer.checkpointIndex, Math.max(0, Math.min(8, cpRaw)));
            const progRaw = Number.isFinite(Number(msg.progress)) ? Number(msg.progress) : selfPlayer.progress;
            const progress = clampFinite(progRaw, 0, 1, selfPlayer.progress);

            const standingChanged = checkpointIndex !== selfPlayer.checkpointIndex || Math.abs(progress - selfPlayer.progress) >= 0.015;
            selfPlayer.x = x;
            selfPlayer.y = y;
            selfPlayer.z = z;
            selfPlayer.yaw = yaw;
            selfPlayer.pose = pose;
            selfPlayer.checkpointIndex = checkpointIndex;
            selfPlayer.progress = progress;
            selfPlayer.updatedAt = nowMs;

            broadcastRoom(room, {
                type: 'racer_pos',
                actorKey: meta.actorKey,
                displayName: meta.displayName,
                slot: selfPlayer.slot,
                color: selfPlayer.color,
                x,
                y,
                z,
                yaw,
                pose,
                checkpointIndex,
                progress,
                serverTs: nowMs
            }, ws);

            if (standingChanged && room.status === 'racing') {
                broadcastRoom(room, {
                    type: 'standings_update',
                    code: room.code,
                    standings: computeStandings(room),
                    serverTs: nowMs
                });
            }
            return;
        }

        if (type === 'checkpoint_hit') {
            if (room.status !== 'racing' || selfPlayer.finished) return;
            const rawCp = Math.floor(Number(msg.checkpointIndex));
            if (!Number.isFinite(rawCp) || rawCp < 0 || rawCp > 8) {
                safeSend(ws, { type: 'error', code: 'INVALID_CHECKPOINT', error: 'checkpointIndex must be 0..8.' });
                return;
            }
            selfPlayer.checkpointIndex = Math.max(selfPlayer.checkpointIndex, rawCp);
            if (msg.progress !== undefined) {
                selfPlayer.progress = Math.max(selfPlayer.progress, clampFinite(msg.progress, 0, 1, selfPlayer.progress));
            }
            selfPlayer.updatedAt = nowMs;

            const standings = computeStandings(room);
            broadcastRoom(room, {
                type: 'checkpoint_hit',
                code: room.code,
                actorKey: meta.actorKey,
                displayName: meta.displayName,
                color: selfPlayer.color,
                checkpointIndex: selfPlayer.checkpointIndex,
                progress: selfPlayer.progress,
                standings,
                serverTs: nowMs
            });
            broadcastRoom(room, {
                type: 'standings_update',
                code: room.code,
                standings,
                serverTs: nowMs
            });
            return;
        }

        if (type === 'racer_finished') {
            if (room.status !== 'racing') {
                safeSend(ws, { type: 'error', code: 'RACE_NOT_ACTIVE', error: 'No active Summit race to finish.' });
                return;
            }
            if (selfPlayer.finished) return;

            const rawElapsed = Number(msg.elapsedMs);
            if (!Number.isFinite(rawElapsed) || rawElapsed < MIN_VALID_FINISH_MS || rawElapsed > MAX_VALID_FINISH_MS) {
                safeSend(ws, {
                    type: 'error',
                    code: 'INVALID_FINISH_TIME',
                    error: `Finish time must be between ${MIN_VALID_FINISH_MS}ms and ${MAX_VALID_FINISH_MS}ms.`
                });
                return;
            }
            const serverElapsed = room.raceStartedAt ? Math.max(0, nowMs - room.raceStartedAt) : 0;
            // Anti-spoof: client cannot claim a finish time wildly faster than real server elapsed time
            if (serverElapsed > (MIN_VALID_FINISH_MS + 5000) && rawElapsed < (serverElapsed - 5000)) {
                safeSend(ws, {
                    type: 'error',
                    code: 'INVALID_FINISH_TIME',
                    error: 'Reported finish time is below server elapsed bounds.'
                });
                return;
            }

            const rawFalls = msg.falls !== undefined ? Number(msg.falls) : 0;
            if (!Number.isFinite(rawFalls) || rawFalls < 0 || rawFalls > 500) {
                safeSend(ws, { type: 'error', code: 'INVALID_FALLS_COUNT', error: 'falls must be a valid non-negative count.' });
                return;
            }
            const falls = Math.floor(rawFalls);
            // Server-enforced zeroFall truth: cannot spoof zeroFall=true when falls > 0
            const zeroFall = falls === 0;

            selfPlayer.finished = true;
            selfPlayer.finishMs = Math.round(rawElapsed);
            selfPlayer.falls = falls;
            selfPlayer.zeroFall = zeroFall;
            selfPlayer.progress = 1;
            selfPlayer.updatedAt = nowMs;

            const standings = computeStandings(room);
            broadcastRoom(room, {
                type: 'racer_finished',
                code: room.code,
                actorKey: meta.actorKey,
                displayName: meta.displayName,
                color: selfPlayer.color,
                finishMs: selfPlayer.finishMs,
                falls: selfPlayer.falls,
                zeroFall: selfPlayer.zeroFall,
                standings,
                serverTs: nowMs
            });
            broadcastRoom(room, {
                type: 'standings_update',
                code: room.code,
                standings,
                serverTs: nowMs
            });

            // Start 20s finish grace timer after 1st place crosses if not already armed
            if (!room.finishGraceTimer) {
                room.finishGraceTimer = setTimeout(() => {
                    room.finishGraceTimer = null;
                    if (closed || !rooms.has(room.code) || room.status !== 'racing') return;
                    finalizeRace(room, 'grace_timeout');
                }, finishGraceMs);
                if (typeof room.finishGraceTimer.unref === 'function') {
                    room.finishGraceTimer.unref();
                }
            }

            checkAutoFinishRace(room, 'all_finished');
            return;
        }

        if (type === 'rematch') {
            if (room.status !== 'finished' && room.hostActorKey !== meta.actorKey) {
                safeSend(ws, { type: 'error', code: 'HOST_ONLY', error: 'Only the host can reset an active race.' });
                return;
            }
            clearRoomTimers(room);
            room.status = 'waiting';
            room.countdownStartAt = null;
            room.raceStartedAt = null;
            room.updatedAt = nowMs;
            for (const p of room.players.values()) {
                resetRacerForNewRace(p, p.actorKey === room.hostActorKey);
                if (p.ws && p.ws._summitMeta) p.ws._summitMeta.status = 'waiting';
            }
            const serialized = serializeRoom(room);
            broadcastRoom(room, {
                type: 'rematch_ready',
                code: room.code,
                room: serialized,
                byActorKey: meta.actorKey,
                serverTs: nowMs
            });
            broadcastRoom(room, {
                type: 'room_state',
                code: room.code,
                room: serialized,
                serverTs: nowMs
            });
            return;
        }

        if (type === 'preset_cheer') {
            const cheer = typeof msg.cheer === 'string' ? msg.cheer.trim() : '';
            if (!SUMMIT_WS_PRESET_CHEER_SET.has(cheer)) {
                safeSend(ws, {
                    type: 'error',
                    code: 'FREE_TEXT_FORBIDDEN',
                    error: 'Only whitelisted Summit preset cheers are allowed.'
                });
                return;
            }
            if ((nowMs - (meta.lastCheerAt || 0)) < CHEER_COOLDOWN_MS) return;
            meta.lastCheerAt = nowMs;

            broadcastRoom(room, {
                type: 'preset_cheer',
                actorKey: meta.actorKey,
                displayName: meta.displayName,
                color: selfPlayer.color,
                cheer,
                serverTs: nowMs
            });
            return;
        }

        if (type === 'tactical_callout') {
            const check = validateTacticalCallout('summit', msg.callout);
            if (!check.ok) {
                safeSend(ws, {
                    type: 'error',
                    code: check.code,
                    error: check.error
                });
                return;
            }
            if ((nowMs - (meta.lastCalloutAt || 0)) < TACTICAL_CALLOUT_COOLDOWN_MS) return;
            meta.lastCalloutAt = nowMs;

            broadcastRoom(room, {
                type: 'tactical_callout',
                actorKey: meta.actorKey,
                displayName: meta.displayName,
                color: selfPlayer.color,
                callout: check.callout,
                serverTs: nowMs
            });
            return;
        }

        if (type === 'squad_chat') {
            const eligibility = await evaluateSquadChatEligibility(db, meta);
            meta.squadChatEligibility = eligibility;
            selfPlayer.squadChatEligibility = eligibility;
            if (!eligibility.eligible) {
                safeSend(ws, {
                    type: 'error',
                    code: eligibility.reasonCode || 'SQUAD_CHAT_DISABLED',
                    eligibility,
                    error: 'Squad Chat is currently locked for this account.'
                });
                return;
            }
            const elapsed = nowMs - (meta.lastSquadChatAt || 0);
            if (elapsed < SQUAD_CHAT_COOLDOWN_MS) {
                safeSend(ws, {
                    type: 'error',
                    code: 'CHAT_SLOW_MODE',
                    retryAfterMs: SQUAD_CHAT_COOLDOWN_MS - elapsed,
                    error: 'Slow mode active — please wait a moment before sending again.'
                });
                return;
            }
            const check = validateSquadChatMessage(msg.text);
            if (!check.ok) {
                if (check.code === 'CHAT_MODERATION_BLOCKED') {
                    await recordCoopChatAuditLog(db, {
                        roomCode: room.code,
                        contextType: 'summit',
                        senderYouthId: meta.youthId || null,
                        senderIgn: meta.displayName || '',
                        rawMessage: check.rawMessage || msg.text,
                        censoredMessage: check.censoredMessage || '***',
                        wasFlagged: true,
                        matchedTerms: check.matchedTerms || []
                    });
                }
                safeSend(ws, {
                    type: 'error',
                    code: check.code,
                    error: check.error
                });
                return;
            }
            meta.lastSquadChatAt = nowMs;
            await recordCoopChatAuditLog(db, {
                roomCode: room.code,
                contextType: 'summit',
                senderYouthId: meta.youthId || null,
                senderIgn: meta.displayName || '',
                rawMessage: check.text,
                censoredMessage: check.text,
                wasFlagged: false,
                matchedTerms: []
            });
            const entry = createEphemeralChatEntry({
                actorKey: meta.actorKey,
                displayName: meta.displayName,
                color: selfPlayer.color,
                text: check.text,
                serverTs: nowMs
            });
            pushEphemeralRoomChat(room, entry);
            broadcastRoom(room, {
                type: 'squad_chat',
                ...entry
            });
            return;
        }

        safeSend(ws, { type: 'error', code: 'UNKNOWN_MESSAGE_TYPE', error: 'Unknown Summit race socket message.' });
    }

    async function resolvePlayerIdentity(actor) {
        if (actor.mode === 'member' && actor.auth) {
            const youthId = actor.auth.youthId ? Number(actor.auth.youthId) : null;
            const rawId = youthId || actor.auth.userId || 'staff';
            const actorKey = deriveOpaqueActorKey('member', rawId);
            let alias = null;
            let avatar = { ...DEFAULT_AVATAR_CONFIG };
            if (youthId && db) {
                const [prefRow, avRow] = await Promise.all([
                    dbGet(db, 'SELECT koinonia_alias FROM koinonia_preferences WHERE youth_id = ? LIMIT 1', [youthId]),
                    dbGet(db, 'SELECT robe_color, hair_style, hair_color, skin_tone, accessory FROM koinonia_avatars WHERE youth_id = ? LIMIT 1', [youthId])
                ]);
                if (prefRow && prefRow.koinonia_alias && String(prefRow.koinonia_alias).trim()) {
                    alias = String(prefRow.koinonia_alias).trim();
                }
                if (avRow) avatar = sanitizeAvatarConfig(avRow, { strict: false });
            }
            const rawDisplay = alias || (actor.auth.member && actor.auth.member.name) || actor.auth.username || 'Friend';
            return {
                actorKey,
                actorType: 'member',
                youthId,
                displayName: formatShortSafeName(rawDisplay, 'Friend'),
                avatar
            };
        }

        return {
            actorKey: actor.guest.actorKey,
            actorType: 'guest',
            youthId: null,
            displayName: formatShortSafeName(actor.guest.displayName, 'Guest'),
            avatar: sanitizeAvatarConfig(actor.guest.avatar, { strict: false })
        };
    }

    async function onUpgrade(req, socket, head) {
        if (closed) return;
        let pathname = '';
        try {
            pathname = new URL(req.url || '/', 'http://localhost').pathname;
        } catch (_err) {
            return;
        }
        // Strictly match /ws/koinonia/summit ONLY — leave /ws/koinonia/sports, /ws/koinonia/dawnbreak, Socket.IO & all other upgrades untouched
        if (pathname !== SUMMIT_WS_PATH) return;

        try {
            const actor = typeof resolveKoinoniaActor === 'function'
                ? await resolveKoinoniaActor(req, { db, loadOptionalAuthorizationContext })
                : { mode: 'none' };

            if (!actor || actor.mode === 'none') {
                writeHttpRejection(socket, 401, 'Unauthorized', 'Active Koinonia session required.');
                return;
            }

            const [accessMode, flags] = await Promise.all([
                typeof loadKoinoniaAccessModeFromDb === 'function' ? loadKoinoniaAccessModeFromDb(db) : Promise.resolve('open'),
                typeof loadFeatureFlagsFromDb === 'function' ? loadFeatureFlagsFromDb(db) : Promise.resolve({})
            ]);

            const isMember = actor.mode === 'member' && Boolean(actor.auth);
            const isLeaderPreview = isMember && typeof hasFeaturePreviewPermission === 'function'
                ? Boolean(hasFeaturePreviewPermission(actor.auth))
                : false;
            const userScopes = (isMember && actor.auth.youthId && typeof loadUserAccessScopesFromDb === 'function')
                ? await loadUserAccessScopesFromDb(db, actor.auth.youthId)
                : null;

            const canEnter = typeof canEnterKoinonia === 'function'
                ? canEnterKoinonia({ accessMode, isLeaderPreview, userScopes, isGuest: !isMember })
                : true;
            if (!canEnter) {
                writeHttpRejection(socket, 403, 'Forbidden', 'Koinonia is in TorchLabs Closed Beta.');
                return;
            }

            const summitAllowed = typeof canAccessFeature === 'function'
                ? canAccessFeature(flags, 'summit_trials', { isLeaderPreview, userScopes })
                : true;
            if (!summitAllowed) {
                writeHttpRejection(socket, 403, 'Forbidden', 'Summit Trials Live Race is currently unavailable.');
                return;
            }

            const identity = await resolvePlayerIdentity(actor);
            const initialEligibility = await evaluateSquadChatEligibility(db, identity);
            if (closed || socket.destroyed) return;

            wss.handleUpgrade(req, socket, head, (ws) => {
                if (closed) {
                    try { ws.terminate(); } catch (_e) {}
                    return;
                }
                const nowMs = Date.now();
                ws.isAlive = true;
                ws._msgQueue = Promise.resolve();
                ws._summitMeta = {
                    ...identity,
                    squadChatEligibility: initialEligibility,
                    courseSlug: 'sky-ridge-run',
                    tier: 'bronze',
                    roomCode: null,
                    status: 'connected',
                    connectedAt: nowMs,
                    updatedAt: nowMs,
                    lastPosAt: 0,
                    lastCheerAt: 0,
                    lastCalloutAt: 0,
                    lastSquadChatAt: 0
                };
                clients.add(ws);

                ws.on('pong', () => {
                    ws.isAlive = true;
                    if (ws._summitMeta) ws._summitMeta.updatedAt = Date.now();
                });

                ws.on('message', (data) => {
                    ws._msgQueue = ws._msgQueue
                        .then(() => handleClientMessage(ws, data))
                        .catch(() => {});
                });
                ws.on('close', () => {
                    clients.delete(ws);
                    removeClientFromRoom(ws);
                });
                ws.on('error', () => {
                    clients.delete(ws);
                    removeClientFromRoom(ws);
                });

                safeSend(ws, {
                    type: 'welcome',
                    actorKey: identity.actorKey,
                    actorType: identity.actorType,
                    displayName: identity.displayName,
                    presetCheers: SUMMIT_WS_PRESET_CHEERS,
                    tacticalCallouts: SUMMIT_TACTICAL_CALLOUTS,
                    squadChatEligibility: initialEligibility,
                    racerColors: SUMMIT_RACER_COLORS,
                    serverTs: nowMs
                });
            });
        } catch (_err) {
            writeHttpRejection(socket, 500, 'Internal Server Error', 'Unable to open Summit race socket.');
        }
    }

    httpServer.on('upgrade', onUpgrade);

    // 25s Cloudflare Tunnel keepalive ping & idle room sweep (.unref() prevents hanging Node test exits)
    const keepaliveTimer = setInterval(() => {
        const nowMs = Date.now();
        for (const ws of clients) {
            if (ws.isAlive === false) {
                clients.delete(ws);
                removeClientFromRoom(ws);
                try { ws.terminate(); } catch (_err) {}
                continue;
            }
            ws.isAlive = false;
            try { ws.ping(); } catch (_err) {}
        }
        pruneIdleRooms(nowMs);
    }, KEEPALIVE_INTERVAL_MS);
    if (typeof keepaliveTimer.unref === 'function') {
        keepaliveTimer.unref();
    }

    function getActiveRoomCount() {
        pruneIdleRooms();
        return rooms.size;
    }

    function getActiveSummitRosterEntries() {
        pruneIdleRooms();
        const out = [];
        for (const ws of clients) {
            if (ws.readyState !== WebSocket.OPEN || !ws._summitMeta) continue;
            const m = ws._summitMeta;
            out.push({
                actorKey: m.actorKey,
                actorType: m.actorType,
                youthId: m.youthId,
                displayName: m.displayName,
                courseSlug: m.courseSlug || 'sky-ridge-run',
                tier: m.tier || 'bronze',
                roomCode: m.roomCode || null,
                status: m.status || 'connected',
                updatedAt: m.updatedAt || Date.now()
            });
        }
        return out;
    }

    function close() {
        if (closed) return Promise.resolve();
        closed = true;
        clearInterval(keepaliveTimer);
        if (typeof httpServer.off === 'function') {
            httpServer.off('upgrade', onUpgrade);
        } else if (typeof httpServer.removeListener === 'function') {
            httpServer.removeListener('upgrade', onUpgrade);
        }
        for (const room of rooms.values()) {
            clearRoomTimers(room);
            clearEphemeralRoomChat(room);
        }
        for (const ws of clients) {
            try { ws.terminate(); } catch (_err) {}
        }
        clients.clear();
        rooms.clear();
        return new Promise((resolve) => {
            try {
                wss.close(() => resolve());
            } catch (_err) {
                resolve();
            }
        });
    }

    function getRoomEphemeralChatCount(code) {
        const room = rooms.get(String(code || '').trim().toUpperCase());
        return room && Array.isArray(room.chatMessages) ? room.chatMessages.length : 0;
    }

    return {
        wss,
        path: SUMMIT_WS_PATH,
        getActiveRoomCount,
        getRoomEphemeralChatCount,
        getActiveSummitRosterEntries,
        close
    };
}

module.exports = {
    SUMMIT_WS_PATH,
    SUMMIT_COURSES,
    SUMMIT_TIERS,
    SUMMIT_RACER_COLORS,
    SUMMIT_WS_PRESET_CHEERS,
    DEFAULT_COUNTDOWN_MS,
    DEFAULT_FINISH_GRACE_MS,
    MIN_VALID_FINISH_MS,
    MAX_VALID_FINISH_MS,
    normalizeCourseSlug,
    normalizeTier,
    createKoinoniaSummitWsServer
};
