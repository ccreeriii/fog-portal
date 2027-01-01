'use strict';

/**
 * FOG Portal v223 — Lightweight In-Memory WebSocket Dawnbreak Co-Op & 2v2 Clash Engine
 * lib/koinonia-dawnbreak-ws.js
 *
 * Dedicated low-latency WebSocket room engine for Dawnbreak Co-Op ("No One Left Behind"
 * Pico Park obstacle mechanics + Synced Squad Family Feud & 2v2 Partner Clash).
 *
 * Guardrails:
 * - ZERO mid-mission SQLite writes (100% in-memory rooms, exact 31 koinonia_* tables preserved)
 * - ZERO free-text chat (strict preset cheer whitelist; FREE_TEXT_FORBIDDEN on violations)
 * - ZERO PII broadcast on WS frames (short safe displayName + opaque actorKey only;
 *   internal youthId kept strictly in server RAM for Leader-Only Online Roster)
 * - Anti-softlock disconnect handling immediately recomputes active player counts for
 *   All-Hands Pressure Plates, Tether checks, Relay Beacons & active Family Feud rounds
 * - 25s Cloudflare Tunnel ping keepalive & 15s pulse timers use .unref() so Node tests never hang
 */

const crypto = require('crypto');
const { WebSocketServer, WebSocket } = require('ws');
const { deriveOpaqueActorKey, DEFAULT_AVATAR_CONFIG } = require('./koinonia-guest');
const { sanitizeAvatarConfig } = require('./koinonia-schema');
const { computePulseSurveyBoard } = require('./koinonia-season-catalog');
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

const DAWNBREAK_TACTICAL_CALLOUTS = getTacticalCalloutsForMode('dawnbreak');

const DAWNBREAK_WS_PATH = '/ws/koinonia/dawnbreak';
const MAX_PAYLOAD_BYTES = 4096;
const MAX_ACTIVE_ROOMS = 40;
const MAX_PLAYERS_PER_ROOM = 4;
const ROOM_IDLE_TTL_MS = 20 * 60 * 1000;
const KEEPALIVE_INTERVAL_MS = 25 * 1000;
const PLAYER_POS_THROTTLE_MS = 40;
const WS_BACKPRESSURE_LIMIT_BYTES = 65536;
const CHEER_COOLDOWN_MS = 1000;
const PULSE_COUNTDOWN_MS = 15 * 1000;
const TEAM_SYNC_BONUS_PTS = 25;

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

const DAWNBREAK_SLOT_COLORS = Object.freeze(['gold', 'coral', 'cyan', 'emerald']);
const DAWNBREAK_SLOT_COLOR_SET = Object.freeze(new Set(DAWNBREAK_SLOT_COLORS));

const DAWNBREAK_MODES = Object.freeze(['coop', 'clash_2v2']);
const DAWNBREAK_MODE_SET = Object.freeze(new Set(DAWNBREAK_MODES));

const DAWNBREAK_WS_PRESET_CHEERS = Object.freeze([
    'Wait for me!',
    'On my pad!',
    'Together!',
    'Nice build!',
    'Great teamwork!',
    "Let's go!",
    '🙌',
    '🔥',
    '💛'
]);
const DAWNBREAK_WS_PRESET_CHEER_SET = Object.freeze(new Set(DAWNBREAK_WS_PRESET_CHEERS));

const ALLOWED_POSES = Object.freeze(new Set(['idle', 'walking', 'jumping', 'dash', 'sailing']));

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

function clampDayNumber(raw, fallback = 1) {
    const n = Math.floor(Number(raw));
    if (!Number.isFinite(n) || n < 1 || n > 30) return fallback;
    return n;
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

function createTeamState() {
    return {
        platesByActor: new Map(), // actorKey -> boolean
        platesUnlocked: false,
        tether: {
            carrying: false,
            carrierActorKey: null,
            x: 0,
            y: 0.65,
            z: 0,
            maxSpread: 0,
            stretched: false
        },
        relaysIgnited: new Set(), // color string ('gold'|'coral'|'cyan'|'emerald')
        relaysUnlocked: false,
        goalsCompleted: new Set(),
        pulseScore: 0,
        syncBonuses: 0,
        finishedAtMs: null
    };
}

function createKoinoniaDawnbreakWsServer(deps = {}) {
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
        throw new TypeError('createKoinoniaDawnbreakWsServer requires an httpServer.');
    }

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

    function getTeamKeysForMode(mode) {
        return mode === 'clash_2v2' ? ['dawn', 'ember'] : ['squad'];
    }

    function getTeamPlayers(room, teamKey) {
        const list = [];
        for (const p of room.players.values()) {
            if (p.team === teamKey) list.push(p);
        }
        list.sort((a, b) => a.slot - b.slot);
        return list;
    }

    function serializeScores(room) {
        const out = {};
        for (const tk of getTeamKeysForMode(room.mode)) {
            const ts = room.teams[tk] || createTeamState();
            out[tk] = {
                pulseScore: ts.pulseScore,
                syncBonuses: ts.syncBonuses,
                goalsCompleted: ts.goalsCompleted.size,
                platesUnlocked: Boolean(ts.platesUnlocked),
                relaysUnlocked: Boolean(ts.relaysUnlocked),
                finishedAtMs: ts.finishedAtMs
            };
        }
        return out;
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
                team: p.team,
                ready: Boolean(p.ready),
                isHost: p.actorKey === room.hostActorKey,
                x: p.x,
                y: p.y,
                z: p.z,
                heading: p.heading,
                pose: p.pose
            });
        }
        players.sort((a, b) => a.slot - b.slot);
        return {
            code: room.code,
            dayNumber: room.dayNumber,
            mode: room.mode,
            maxPlayers: room.maxPlayers,
            status: room.status,
            hostActorKey: room.hostActorKey,
            challengeCode: room.challengeCode || null,
            scores: serializeScores(room),
            players,
            playerCount: players.length,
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
                        const elig = (p.ws._dawnbreakMeta && p.ws._dawnbreakMeta.squadChatEligibility)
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

    function assignTeamForPlayer(room, slot, preferredTeam = null) {
        if (room.mode !== 'clash_2v2') return 'squad';
        const dawnCount = getTeamPlayers(room, 'dawn').length;
        const emberCount = getTeamPlayers(room, 'ember').length;
        if (preferredTeam === 'dawn' && dawnCount < 2) return 'dawn';
        if (preferredTeam === 'ember' && emberCount < 2) return 'ember';
        if (dawnCount <= emberCount && dawnCount < 2) return 'dawn';
        if (emberCount < 2) return 'ember';
        return (slot % 2 === 0) ? 'dawn' : 'ember';
    }

    function clearPulseTimers(room) {
        if (!room || !room.pulseRounds) return;
        for (const round of room.pulseRounds.values()) {
            if (round && round.timer) {
                clearTimeout(round.timer);
                round.timer = null;
            }
        }
        room.pulseRounds.clear();
    }

    function resolvePulseRound(room, roundKey, reason = 'all_voted') {
        if (!room || !room.pulseRounds) return;
        const round = room.pulseRounds.get(roundKey);
        if (!round || round.resolved) return;
        round.resolved = true;
        if (round.timer) {
            clearTimeout(round.timer);
            round.timer = null;
        }

        const ts = room.teams[round.team];
        if (!ts) return;

        // Compute live vote counts inside this squad on top of catalog baseline (ZERO SQLite writes)
        const squadCounts = [0, 0, 0, 0];
        for (const v of round.votes.values()) {
            if (v.choiceIndex >= 0 && v.choiceIndex <= 3) {
                squadCounts[v.choiceIndex] += 1;
            }
        }
        const referenceBoard = computePulseSurveyBoard(room.dayNumber, round.stepIndex, squadCounts, 0);
        const rankByChoice = new Map();
        const ptsByChoice = new Map();
        for (let i = 0; i < referenceBoard.board.length; i += 1) {
            const row = referenceBoard.board[i];
            rankByChoice.set(row.choiceIndex, row.rank);
            ptsByChoice.set(row.choiceIndex, row.points);
        }

        const voteSummaries = [];
        let roundBasePoints = 0;
        let topRankedVoters = 0;
        const choiceFreq = new Map();

        for (const v of round.votes.values()) {
            const rankMatched = rankByChoice.get(v.choiceIndex) || 4;
            const pointsEarned = ptsByChoice.get(v.choiceIndex) || 10;
            roundBasePoints += pointsEarned;
            if (rankMatched === 1) topRankedVoters += 1;
            choiceFreq.set(v.choiceIndex, (choiceFreq.get(v.choiceIndex) || 0) + 1);
            voteSummaries.push({
                actorKey: v.actorKey,
                displayName: v.displayName,
                color: v.color,
                choiceIndex: v.choiceIndex,
                rankMatched,
                pointsEarned
            });
        }

        let maxSameChoice = 0;
        for (const cnt of choiceFreq.values()) {
            if (cnt > maxSameChoice) maxSameChoice = cnt;
        }

        // +25 Team Sync Bonus whenever 2+ teammates in the same squad pick the top-ranked answer
        // OR coordinate the exact same choice!
        let syncBonus = 0;
        let syncBonusReason = null;
        if (topRankedVoters >= 2) {
            syncBonus = TEAM_SYNC_BONUS_PTS;
            syncBonusReason = 'top_answer_sync';
        } else if (maxSameChoice >= 2) {
            syncBonus = TEAM_SYNC_BONUS_PTS;
            syncBonusReason = 'coordinated_pick_sync';
        }

        const roundTotalPoints = roundBasePoints + syncBonus;
        ts.pulseScore += roundTotalPoints;
        if (syncBonus > 0) ts.syncBonuses += 1;

        room.pulseRounds.delete(roundKey);
        room.updatedAt = Date.now();

        broadcastRoom(room, {
            type: 'pulse_resolved',
            code: room.code,
            team: round.team,
            dayNumber: room.dayNumber,
            stepIndex: round.stepIndex,
            reason,
            votes: voteSummaries,
            board: referenceBoard.board,
            totalVotes: referenceBoard.totalVotes,
            roundBasePoints,
            syncBonus,
            syncBonusReason,
            roundTotalPoints,
            scores: serializeScores(room),
            serverTs: Date.now()
        });
    }

    function recomputeTeamObstacles(room, teamKey, reason = 'update', triggerActorKey = null) {
        if (!room || !room.teams || !room.teams[teamKey]) return;
        const ts = room.teams[teamKey];
        const members = getTeamPlayers(room, teamKey);
        const activeKeys = new Set(members.map((m) => m.actorKey));
        const activeColors = new Set(members.map((m) => m.color));
        const nowMs = Date.now();

        // Purge departed players from plate occupancy
        for (const ak of Array.from(ts.platesByActor.keys())) {
            if (!activeKeys.has(ak)) ts.platesByActor.delete(ak);
        }

        // 1. All-Hands Pressure Plates recalculation (anti-softlock on disconnect)
        const requiredPlates = Math.max(1, members.length);
        let occupiedPlates = 0;
        for (const m of members) {
            if (ts.platesByActor.get(m.actorKey) === true) occupiedPlates += 1;
        }
        const platesJustUnlocked = !ts.platesUnlocked && members.length > 0 && occupiedPlates >= requiredPlates;
        if (platesJustUnlocked) ts.platesUnlocked = true;

        if (reason === 'disconnect_recalc' || reason === 'plate_update') {
            broadcastRoom(room, {
                type: 'plate_state',
                code: room.code,
                team: teamKey,
                occupiedCount: occupiedPlates,
                requiredCount: requiredPlates,
                unlocked: ts.platesUnlocked,
                justUnlocked: platesJustUnlocked,
                reason,
                byActorKey: triggerActorKey,
                scores: serializeScores(room),
                serverTs: nowMs
            });
        }

        // 2. Tether recalculation on disconnect
        if (reason === 'disconnect_recalc') {
            let tetherChanged = false;
            if (ts.tether.carrierActorKey && !activeKeys.has(ts.tether.carrierActorKey)) {
                ts.tether.carrierActorKey = members[0] ? members[0].actorKey : null;
                ts.tether.carrying = Boolean(ts.tether.carrierActorKey && ts.tether.carrying);
                tetherChanged = true;
            }
            if (members.length <= 1 && ts.tether.stretched) {
                ts.tether.stretched = false;
                ts.tether.maxSpread = 0;
                tetherChanged = true;
            }
            if (tetherChanged || members.length > 0) {
                broadcastRoom(room, {
                    type: 'tether_state',
                    code: room.code,
                    team: teamKey,
                    ...ts.tether,
                    activeCount: members.length,
                    reason,
                    serverTs: nowMs
                });
            }
        }

        // 3. Color-Coded Relay Beacons recalculation (anti-softlock on disconnect)
        let activeIgnitedCount = 0;
        for (const col of activeColors) {
            if (ts.relaysIgnited.has(col)) activeIgnitedCount += 1;
        }
        const requiredRelays = Math.max(1, activeColors.size);
        const relaysJustCompleted = !ts.relaysUnlocked && members.length > 0 && activeIgnitedCount >= requiredRelays;
        if (relaysJustCompleted) ts.relaysUnlocked = true;

        if (reason === 'disconnect_recalc' || reason === 'relay_trigger') {
            broadcastRoom(room, {
                type: 'relay_state',
                code: room.code,
                team: teamKey,
                ignitedColors: Array.from(ts.relaysIgnited),
                ignitedCount: activeIgnitedCount,
                requiredCount: requiredRelays,
                allIgnited: ts.relaysUnlocked,
                justCompleted: relaysJustCompleted,
                reason,
                actorKey: triggerActorKey,
                scores: serializeScores(room),
                serverTs: nowMs
            });
        }

        // 4. Active Synced Pulse rounds recalculation on disconnect
        if (reason === 'disconnect_recalc' && room.pulseRounds && room.pulseRounds.size > 0) {
            for (const [roundKey, round] of Array.from(room.pulseRounds.entries())) {
                if (!round || round.team !== teamKey || round.resolved) continue;
                const remainingIds = members.map((m) => m.actorKey);
                if (remainingIds.length === 0) {
                    if (round.timer) clearTimeout(round.timer);
                    room.pulseRounds.delete(roundKey);
                    continue;
                }
                const allRemainingVoted = remainingIds.every((ak) => round.votes.has(ak));
                if (allRemainingVoted) {
                    resolvePulseRound(room, roundKey, 'disconnect_recalc');
                }
            }
        }
    }

    function removeClientFromRoom(ws) {
        const meta = ws._dawnbreakMeta;
        if (!meta || !meta.roomCode) return;
        const code = meta.roomCode;
        meta.roomCode = null;
        meta.dayNumber = null;
        meta.mode = null;

        const room = rooms.get(code);
        if (!room) return;
        const existing = room.players.get(meta.actorKey);
        const departedTeam = existing ? existing.team : null;
        if (existing && existing.ws === ws) {
            room.players.delete(meta.actorKey);
        }
        room.updatedAt = Date.now();

        if (room.players.size === 0) {
            clearPulseTimers(room);
            clearEphemeralRoomChat(room);
            rooms.delete(code);
            return;
        }
        if (room.hostActorKey === meta.actorKey) {
            const nextHost = room.players.values().next().value;
            if (nextHost) room.hostActorKey = nextHost.actorKey;
        }

        broadcastRoom(room, {
            type: 'room_state',
            code: room.code,
            room: serializeRoom(room),
            leftActorKey: meta.actorKey,
            serverTs: Date.now()
        });

        if (departedTeam) {
            recomputeTeamObstacles(room, departedTeam, 'disconnect_recalc', meta.actorKey);
        }
    }

    function pruneIdleRooms(nowMs = Date.now()) {
        for (const [code, room] of rooms.entries()) {
            if (!room || room.players.size === 0 || (nowMs - room.updatedAt) > ROOM_IDLE_TTL_MS) {
                if (room) {
                    clearPulseTimers(room);
                    clearEphemeralRoomChat(room);
                    broadcastRoom(room, {
                        type: 'room_closed',
                        code,
                        reason: 'idle_timeout',
                        serverTs: nowMs
                    });
                    for (const p of room.players.values()) {
                        if (p.ws && p.ws._dawnbreakMeta) {
                            p.ws._dawnbreakMeta.roomCode = null;
                            p.ws._dawnbreakMeta.dayNumber = null;
                            p.ws._dawnbreakMeta.mode = null;
                        }
                    }
                }
                rooms.delete(code);
            }
        }
    }

    async function joinOrAttachPlayer(ws, room, preferredTeam = null) {
        const meta = ws._dawnbreakMeta;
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
            if (room.players.size >= room.maxPlayers) {
                safeSend(ws, { type: 'error', code: 'ROOM_FULL', error: 'That Dawnbreak squad room is full.' });
                return false;
            }
            const slot = assignNextSlot(room);
            if (slot < 0) {
                safeSend(ws, { type: 'error', code: 'ROOM_FULL', error: 'That Dawnbreak squad room is full.' });
                return false;
            }
            const color = DAWNBREAK_SLOT_COLORS[slot % DAWNBREAK_SLOT_COLORS.length];
            const team = assignTeamForPlayer(room, slot, preferredTeam);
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
                team,
                ready: room.players.size === 0,
                x: 0,
                y: 0.65,
                z: 0,
                heading: Math.PI,
                pose: 'idle',
                updatedAt: nowMs
            };
            room.players.set(meta.actorKey, playerEntry);
        }

        meta.roomCode = room.code;
        meta.dayNumber = room.dayNumber;
        meta.mode = room.mode;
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
            selfTeam: playerEntry.team,
            presetCheers: DAWNBREAK_WS_PRESET_CHEERS,
            tacticalCallouts: DAWNBREAK_TACTICAL_CALLOUTS,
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

    async function createAndJoinRoom(ws, { mode, dayNumber, challengeCode = null, preferredTeam = null, preferredCode = null }) {
        const meta = ws._dawnbreakMeta;
        const nowMs = Date.now();
        if (rooms.size >= MAX_ACTIVE_ROOMS) {
            safeSend(ws, { type: 'error', code: 'ROOMS_AT_CAPACITY', error: 'Dawnbreak squad rooms are busy right now. Please try again shortly.' });
            return;
        }
        const reqCode = String((preferredCode || '')).trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
        if (reqCode.length >= 4 && rooms.has(reqCode)) {
            await joinOrAttachPlayer(ws, rooms.get(reqCode), preferredTeam);
            return;
        }
        const code = (reqCode.length >= 4 && !rooms.has(reqCode)) ? reqCode : generateRoomCode();
        if (!code) {
            safeSend(ws, { type: 'error', code: 'ROOM_CODE_UNAVAILABLE', error: 'Unable to allocate room code.' });
            return;
        }

        const teams = {};
        for (const tk of getTeamKeysForMode(mode)) {
            teams[tk] = createTeamState();
        }
        const cleanChallenge = typeof challengeCode === 'string'
            ? challengeCode.trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4)
            : '';

        const room = {
            code,
            dayNumber,
            mode,
            maxPlayers: MAX_PLAYERS_PER_ROOM,
            status: 'waiting',
            hostActorKey: meta.actorKey,
            challengeCode: cleanChallenge.length === 4 ? cleanChallenge : null,
            teams,
            pulseRounds: new Map(), // `${team}:${stepIndex}` -> round
            chatMessages: [],
            players: new Map(),
            runStartedAt: null,
            createdAt: nowMs,
            updatedAt: nowMs
        };
        rooms.set(code, room);
        await joinOrAttachPlayer(ws, room, preferredTeam);
    }

    async function handleClientMessage(ws, rawData) {
        const meta = ws._dawnbreakMeta;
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
                error: 'Dawnbreak Co-Op uses preset cheers only — free-text chat is disabled.'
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
            const rawMode = String(msg.mode || 'coop').trim().toLowerCase();
            const mode = DAWNBREAK_MODE_SET.has(rawMode) ? rawMode : 'coop';
            const dayNumber = clampDayNumber(msg.dayNumber !== undefined ? msg.dayNumber : msg.day, 1);
            const preferredTeam = (msg.team === 'dawn' || msg.team === 'ember') ? msg.team : null;
            await createAndJoinRoom(ws, { mode, dayNumber, challengeCode: msg.challengeCode || null, preferredTeam, preferredCode: msg.roomCode || msg.code || null });
            return;
        }

        if (type === 'quick_match') {
            pruneIdleRooms(nowMs);
            const rawMode = String(msg.mode || 'coop').trim().toLowerCase();
            const mode = DAWNBREAK_MODE_SET.has(rawMode) ? rawMode : 'coop';
            const dayNumber = clampDayNumber(msg.dayNumber !== undefined ? msg.dayNumber : msg.day, 1);
            for (const candidate of rooms.values()) {
                if (
                    candidate.mode === mode &&
                    candidate.dayNumber === dayNumber &&
                    candidate.status === 'waiting' &&
                    candidate.players.size < candidate.maxPlayers
                ) {
                    await joinOrAttachPlayer(ws, candidate);
                    return;
                }
            }
            await createAndJoinRoom(ws, { mode, dayNumber, challengeCode: msg.challengeCode || null });
            return;
        }

        if (type === 'join_room') {
            pruneIdleRooms(nowMs);
            const rawAlnum = String(msg.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
            const code = (rawAlnum.length >= 4 && rooms.has(rawAlnum)) ? rawAlnum : String(msg.code || '').trim().toUpperCase().replace(/[^A-Z]/g, '');
            if (code.length !== 4 && !rooms.has(code)) {
                safeSend(ws, { type: 'error', code: 'INVALID_ROOM_CODE', error: 'Enter a valid 4-letter squad room code.' });
                return;
            }
            const room = rooms.get(code);
            if (!room) {
                safeSend(ws, { type: 'error', code: 'ROOM_NOT_FOUND', error: `Squad room ${code} not found.` });
                return;
            }
            const preferredTeam = (msg.team === 'dawn' || msg.team === 'ember') ? msg.team : null;
            await joinOrAttachPlayer(ws, room, preferredTeam);
            return;
        }

        if (type === 'leave_room') {
            removeClientFromRoom(ws);
            safeSend(ws, { type: 'room_left', serverTs: nowMs });
            return;
        }

        const room = meta.roomCode ? rooms.get(meta.roomCode) : null;
        if (!room || !room.players.has(meta.actorKey)) {
            safeSend(ws, { type: 'error', code: 'NOT_IN_ROOM', error: 'Join a Dawnbreak squad room first.' });
            return;
        }
        const selfPlayer = room.players.get(meta.actorKey);
        const teamKey = selfPlayer.team;
        const ts = room.teams[teamKey];
        room.updatedAt = nowMs;

        if (type === 'set_ready') {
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

        if (type === 'start_run') {
            if (room.hostActorKey !== meta.actorKey && room.players.size > 1) {
                safeSend(ws, { type: 'error', code: 'HOST_ONLY', error: 'Only the squad host can start the run.' });
                return;
            }
            clearPulseTimers(room);
            for (const tk of getTeamKeysForMode(room.mode)) {
                room.teams[tk] = createTeamState();
            }
            room.status = 'running';
            room.runStartedAt = nowMs;
            broadcastRoom(room, {
                type: 'run_started',
                code: room.code,
                room: serializeRoom(room),
                serverTs: nowMs
            });
            return;
        }

        if (type === 'player_pos') {
            if ((nowMs - (meta.lastPosAt || 0)) < PLAYER_POS_THROTTLE_MS) return;
            meta.lastPosAt = nowMs;
            const x = clampFinite(msg.x, -220, 220, selfPlayer.x);
            const y = clampFinite(msg.y, -20, 120, selfPlayer.y);
            const z = clampFinite(msg.z, -220, 220, selfPlayer.z);
            const heading = clampFinite(msg.heading, -10, 10, selfPlayer.heading);
            const rawPose = String(msg.pose || 'idle').trim().toLowerCase();
            const pose = ALLOWED_POSES.has(rawPose) ? rawPose : 'idle';
            selfPlayer.x = x;
            selfPlayer.y = y;
            selfPlayer.z = z;
            selfPlayer.heading = heading;
            selfPlayer.pose = pose;
            selfPlayer.updatedAt = nowMs;

            broadcastRoom(room, {
                type: 'player_pos',
                actorKey: meta.actorKey,
                displayName: meta.displayName,
                slot: selfPlayer.slot,
                color: selfPlayer.color,
                team: selfPlayer.team,
                x,
                y,
                z,
                heading,
                pose,
                serverTs: nowMs
            }, ws);
            return;
        }

        if (type === 'plate_update') {
            if (!ts) return;
            ts.platesByActor.set(meta.actorKey, Boolean(msg.onPlate));
            recomputeTeamObstacles(room, teamKey, 'plate_update', meta.actorKey);
            return;
        }

        if (type === 'tether_update') {
            if (!ts) return;
            ts.tether.x = clampFinite(msg.x, -220, 220, ts.tether.x);
            ts.tether.y = clampFinite(msg.y, -20, 120, ts.tether.y);
            ts.tether.z = clampFinite(msg.z, -220, 220, ts.tether.z);
            ts.tether.carrying = Boolean(msg.carrying);
            ts.tether.carrierActorKey = ts.tether.carrying ? meta.actorKey : null;
            ts.tether.maxSpread = clampFinite(msg.maxSpread, 0, 100, 0);
            ts.tether.stretched = Boolean(msg.stretched || ts.tether.maxSpread > 6.5);

            broadcastRoom(room, {
                type: 'tether_state',
                code: room.code,
                team: teamKey,
                ...ts.tether,
                actorKey: meta.actorKey,
                serverTs: nowMs
            });
            return;
        }

        if (type === 'relay_trigger') {
            if (!ts) return;
            const reqColor = typeof msg.color === 'string' ? msg.color.trim().toLowerCase() : selfPlayer.color;
            const targetColor = DAWNBREAK_SLOT_COLOR_SET.has(reqColor) ? reqColor : selfPlayer.color;
            // Players ignite their own assigned color beacon
            if (targetColor !== selfPlayer.color) {
                safeSend(ws, {
                    type: 'error',
                    code: 'RELAY_COLOR_MISMATCH',
                    error: `Step into your ${selfPlayer.color} relay beacon!`
                });
                return;
            }
            ts.relaysIgnited.add(selfPlayer.color);
            recomputeTeamObstacles(room, teamKey, 'relay_trigger', meta.actorKey);
            return;
        }

        if (type === 'goal_sync') {
            if (!ts) return;
            const goalIndex = Math.max(0, Math.min(2, Math.floor(Number(msg.goalIndex) || 0)));
            ts.goalsCompleted.add(goalIndex);
            const allGoalsDone = ts.goalsCompleted.size >= 3;
            if (allGoalsDone && !ts.finishedAtMs) {
                ts.finishedAtMs = nowMs;
            }
            broadcastRoom(room, {
                type: 'goal_synced',
                code: room.code,
                team: teamKey,
                goalIndex,
                goalsCompleted: ts.goalsCompleted.size,
                allGoalsDone,
                byActorKey: meta.actorKey,
                byDisplayName: meta.displayName,
                scores: serializeScores(room),
                serverTs: nowMs
            });
            return;
        }

        if (type === 'pulse_open') {
            const stepIndex = Math.max(0, Math.min(2, Math.floor(Number(msg.stepIndex) || 0)));
            const roundKey = `${teamKey}:${stepIndex}`;
            let round = room.pulseRounds.get(roundKey);
            if (!round) {
                const members = getTeamPlayers(room, teamKey);
                const deadlineTs = nowMs + PULSE_COUNTDOWN_MS;
                round = {
                    team: teamKey,
                    stepIndex,
                    openedAtMs: nowMs,
                    deadlineTs,
                    votes: new Map(), // actorKey -> { actorKey, displayName, color, choiceIndex }
                    resolved: false,
                    timer: null
                };
                round.timer = setTimeout(() => {
                    resolvePulseRound(room, roundKey, 'timeout');
                }, PULSE_COUNTDOWN_MS);
                if (typeof round.timer.unref === 'function') {
                    round.timer.unref();
                }
                room.pulseRounds.set(roundKey, round);

                broadcastRoom(room, {
                    type: 'pulse_opened',
                    code: room.code,
                    team: teamKey,
                    dayNumber: room.dayNumber,
                    stepIndex,
                    countdownSec: Math.round(PULSE_COUNTDOWN_MS / 1000),
                    deadlineTs,
                    participants: members.map((m) => ({
                        actorKey: m.actorKey,
                        displayName: m.displayName,
                        color: m.color
                    })),
                    lockedActorKeys: [],
                    scores: serializeScores(room),
                    serverTs: nowMs
                });
            } else {
                const members = getTeamPlayers(room, teamKey);
                safeSend(ws, {
                    type: 'pulse_opened',
                    code: room.code,
                    team: teamKey,
                    dayNumber: room.dayNumber,
                    stepIndex,
                    countdownSec: Math.max(1, Math.ceil((round.deadlineTs - nowMs) / 1000)),
                    deadlineTs: round.deadlineTs,
                    participants: members.map((m) => ({
                        actorKey: m.actorKey,
                        displayName: m.displayName,
                        color: m.color
                    })),
                    lockedActorKeys: Array.from(round.votes.keys()),
                    scores: serializeScores(room),
                    serverTs: nowMs
                });
            }
            return;
        }

        if (type === 'pulse_vote') {
            const stepIndex = Math.max(0, Math.min(2, Math.floor(Number(msg.stepIndex) || 0)));
            const rawChoice = Number(msg.choiceIndex);
            if (!Number.isInteger(rawChoice) || rawChoice < 0 || rawChoice > 3) {
                safeSend(ws, { type: 'error', code: 'INVALID_PULSE_CHOICE', error: 'choiceIndex must be 0..3.' });
                return;
            }
            const roundKey = `${teamKey}:${stepIndex}`;
            let round = room.pulseRounds.get(roundKey);
            if (!round) {
                // Auto-open round if a teammate voted slightly before pulse_open arrived
                const deadlineTs = nowMs + PULSE_COUNTDOWN_MS;
                round = {
                    team: teamKey,
                    stepIndex,
                    openedAtMs: nowMs,
                    deadlineTs,
                    votes: new Map(),
                    resolved: false,
                    timer: null
                };
                round.timer = setTimeout(() => {
                    resolvePulseRound(room, roundKey, 'timeout');
                }, PULSE_COUNTDOWN_MS);
                if (typeof round.timer.unref === 'function') round.timer.unref();
                room.pulseRounds.set(roundKey, round);
            }
            if (round.resolved) return;

            if (!round.votes.has(meta.actorKey)) {
                round.votes.set(meta.actorKey, {
                    actorKey: meta.actorKey,
                    displayName: meta.displayName,
                    color: selfPlayer.color,
                    choiceIndex: rawChoice
                });
            }

            const members = getTeamPlayers(room, teamKey);
            const lockedActorKeys = Array.from(round.votes.keys());
            const pendingActorKeys = members.map((m) => m.actorKey).filter((ak) => !round.votes.has(ak));

            broadcastRoom(room, {
                type: 'pulse_lock_update',
                code: room.code,
                team: teamKey,
                stepIndex,
                lockedActorKeys,
                pendingActorKeys,
                lockedCount: lockedActorKeys.length,
                totalCount: members.length,
                serverTs: nowMs
            });

            if (pendingActorKeys.length === 0) {
                resolvePulseRound(room, roundKey, 'all_voted');
            }
            return;
        }

        if (type === 'preset_cheer') {
            const cheer = typeof msg.cheer === 'string' ? msg.cheer.trim() : '';
            if (!DAWNBREAK_WS_PRESET_CHEER_SET.has(cheer)) {
                safeSend(ws, {
                    type: 'error',
                    code: 'FREE_TEXT_FORBIDDEN',
                    error: 'Only whitelisted Dawnbreak preset cheers are allowed.'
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
                team: selfPlayer.team,
                cheer,
                serverTs: nowMs
            });
            return;
        }

        if (type === 'tactical_callout') {
            const check = validateTacticalCallout('dawnbreak', msg.callout);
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
                team: selfPlayer.team,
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
                        contextType: 'dawnbreak',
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
                contextType: 'dawnbreak',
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

        safeSend(ws, { type: 'error', code: 'UNKNOWN_MESSAGE_TYPE', error: 'Unknown Dawnbreak socket message.' });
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
        // Strictly handle /ws/koinonia/dawnbreak ONLY — leave /ws/koinonia/sports, Socket.IO & all other upgrades untouched
        if (pathname !== DAWNBREAK_WS_PATH) return;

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

            const dawnbreakAllowed = typeof canAccessFeature === 'function'
                ? canAccessFeature(flags, 'dawnbreak', { isLeaderPreview, userScopes })
                : true;
            if (!dawnbreakAllowed) {
                writeHttpRejection(socket, 403, 'Forbidden', 'Dawnbreak Co-Op is currently unavailable.');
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
                ws._dawnbreakMeta = {
                    ...identity,
                    squadChatEligibility: initialEligibility,
                    roomCode: null,
                    dayNumber: null,
                    mode: null,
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
                    if (ws._dawnbreakMeta) ws._dawnbreakMeta.updatedAt = Date.now();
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
                    presetCheers: DAWNBREAK_WS_PRESET_CHEERS,
                    tacticalCallouts: DAWNBREAK_TACTICAL_CALLOUTS,
                    squadChatEligibility: initialEligibility,
                    slotColors: DAWNBREAK_SLOT_COLORS,
                    serverTs: nowMs
                });
            });
        } catch (_err) {
            writeHttpRejection(socket, 500, 'Internal Server Error', 'Unable to open Dawnbreak socket.');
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

    function getActiveDawnbreakRosterEntries() {
        pruneIdleRooms();
        const out = [];
        for (const ws of clients) {
            if (ws.readyState !== WebSocket.OPEN || !ws._dawnbreakMeta) continue;
            const m = ws._dawnbreakMeta;
            out.push({
                actorKey: m.actorKey,
                actorType: m.actorType,
                youthId: m.youthId,
                displayName: m.displayName,
                dayNumber: m.dayNumber || 1,
                mode: m.mode || 'coop',
                roomCode: m.roomCode || null,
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
            clearPulseTimers(room);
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
        path: DAWNBREAK_WS_PATH,
        getActiveRoomCount,
        getRoomEphemeralChatCount,
        getActiveDawnbreakRosterEntries,
        close
    };
}

module.exports = {
    DAWNBREAK_WS_PATH,
    DAWNBREAK_WS_PRESET_CHEERS,
    DAWNBREAK_SLOT_COLORS,
    DAWNBREAK_MODES,
    TEAM_SYNC_BONUS_PTS,
    PULSE_COUNTDOWN_MS,
    createKoinoniaDawnbreakWsServer
};
