'use strict';

/**
 * FOG Portal v221 — Lightweight In-Memory WebSocket Sports Room Engine
 * lib/koinonia-sports-ws.js
 *
 * Cloudflare-Tunnel-safe WebSocket multiplayer module for real-time Sports Fest matches
 * (Coastal Pickleball 1v1 / 2v2 and Beach Volley Rally 2v2 / 3v3).
 *
 * Guardrails:
 * - ZERO SQLite writes mid-match (100% in-memory rooms, exact 31 koinonia_* tables preserved)
 * - ZERO free-text chat (strict preset cheer whitelist; FREE_TEXT_FORBIDDEN on violations)
 * - ZERO PII broadcast on WS frames (short safe displayName + opaque actorKey only;
 *   internal youthId kept strictly in server RAM for Leader-Only Online Roster)
 * - 25s Cloudflare Tunnel ping keepalive with .unref() so Node test runners never hang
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

const SPORTS_TACTICAL_CALLOUTS = getTacticalCalloutsForMode('sports');

const SPORTS_WS_PATH = '/ws/koinonia/sports';
const MAX_PAYLOAD_BYTES = 4096;
const MAX_ACTIVE_ROOMS = 40;
const ROOM_IDLE_TTL_MS = 20 * 60 * 1000;
const KEEPALIVE_INTERVAL_MS = 25 * 1000;
const PLAYER_POS_THROTTLE_MS = 40;
const WS_BACKPRESSURE_LIMIT_BYTES = 65536;
const SHOT_ARC_THROTTLE_MS = 160;
const BBALL_ACTION_THROTTLE_MS = 80;
const BBALL_STATE_THROTTLE_MS = 60;
const CHEER_COOLDOWN_MS = 1000;

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

const SPORTS_WS_PRESET_CHEERS = Object.freeze([
    'Nice shot!',
    'Good rally!',
    'Great save!',
    "Let's go!",
    'Well played!',
    '👏',
    '🔥',
    '🙌'
]);
const SPORTS_WS_PRESET_CHEER_SET = Object.freeze(new Set(SPORTS_WS_PRESET_CHEERS));

const SPORTS_WS_ALLOWED_SPORTS = Object.freeze({
    pickleball: Object.freeze({
        slug: 'pickleball',
        label: 'Pickleball',
        modes: Object.freeze({
            '1v1': Object.freeze({ maxPlayers: 2, teamSize: 1, winPoints: 7 }),
            '2v2': Object.freeze({ maxPlayers: 4, teamSize: 2, winPoints: 7 })
        }),
        defaultMode: '1v1',
        defaultVariant: 'vs'
    }),
    'volley-rally': Object.freeze({
        slug: 'volley-rally',
        label: 'Volley Rally',
        modes: Object.freeze({
            '2v2': Object.freeze({ maxPlayers: 4, teamSize: 2, winPoints: 11 }),
            '3v3': Object.freeze({ maxPlayers: 6, teamSize: 3, winPoints: 11 })
        }),
        defaultMode: '2v2',
        defaultVariant: 'coop'
    }),
    'beach-tennis': Object.freeze({
        slug: 'beach-tennis',
        label: 'Beach Tennis',
        modes: Object.freeze({
            '1v1': Object.freeze({ maxPlayers: 2, teamSize: 1, winPoints: 7 }),
            '2v2': Object.freeze({ maxPlayers: 4, teamSize: 2, winPoints: 7 })
        }),
        defaultMode: '1v1',
        defaultVariant: 'vs'
    }),
    'penalty-kick': Object.freeze({
        slug: 'penalty-kick',
        label: '3v3 Penalty Showdown',
        modes: Object.freeze({
            showdown_3v3: Object.freeze({
                maxPlayers: 6,
                teamSize: 3,
                turnsPerPlayer: 2,
                turnTimeoutMs: 12000,
                maxPointsPerTurn: 25
            })
        }),
        defaultMode: 'showdown_3v3',
        defaultVariant: 'showdown'
    }),
    'hoops-showdown': Object.freeze({
        slug: 'hoops-showdown',
        label: '3v3 Hoops Showdown',
        modes: Object.freeze({
            showdown_3v3: Object.freeze({
                maxPlayers: 6,
                teamSize: 3,
                turnsPerPlayer: 2,
                turnTimeoutMs: 12000,
                maxPointsPerTurn: 20
            })
        }),
        defaultMode: 'showdown_3v3',
        defaultVariant: 'showdown'
    }),
    'basketball-3v3': Object.freeze({
        slug: 'basketball-3v3',
        label: 'Coastal 3v3 Basketball',
        modes: Object.freeze({
            '3v3': Object.freeze({
                maxPlayers: 6,
                teamSize: 3,
                winPoints: 11
            })
        }),
        defaultMode: '3v3',
        defaultVariant: 'vs'
    })
});

const ALLOWED_BBALL_ACTIONS = Object.freeze(new Set([
    'pass', 'shoot', 'crossover', 'steal', 'block', 'clear_arc', 'basket', 'rebound', 'check_ball'
]));

const ALLOWED_BBALL_PHASES = Object.freeze(new Set([
    'check_ball', 'live', 'shot_flight', 'scored', 'violation', 'overtime', 'finished'
]));

const ALLOWED_HIT_QUALITIES = Object.freeze(new Set([
    'perfect', 'good', 'dink', 'lob', 'drive', 'bump', 'set', 'spike', 'serve',
    'smash', 'volley', 'sand_ace', 'drop', 'cross_dink', 'high_set', 'dive',
    'spin_ace', 'spin_putaway', 'jump_spike'
]));

const ALLOWED_SKILL_SLOTS = Object.freeze(new Set(['s1', 's2', 'ulti']));

const ALLOWED_SHOWDOWN_QUALITIES = Object.freeze(new Set([
    'top_bin', 'corner', 'goal', 'swish', 'bucket', 'bank', 'save', 'miss', 'clank', 'timeout', 'good', 'perfect',
    'finesse', 'rocket', 'crossbar', 'post', 'parry'
]));

const ALLOWED_POINT_REASONS = Object.freeze(new Set([
    'point', 'kitchen_fault', 'sand_ace', 'out', 'miss', 'net', 'rally_milestone',
    'double_bounce_fault', 'four_hit_fault', 'double_contact', 'double_fault'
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

function createKoinoniaSportsWsServer(deps = {}) {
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
        throw new TypeError('createKoinoniaSportsWsServer requires an httpServer.');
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

    function getSpawnForSlot(sportSlug, mode, slot) {
        const team = (slot % 2 === 0) ? 'sun' : 'wave';
        const sideSign = team === 'sun' ? 1 : -1;
        const teamIndex = Math.floor(slot / 2);
        if (sportSlug === 'pickleball') {
            const x = mode === '2v2' ? (teamIndex === 0 ? -1.8 : 1.8) : 0;
            const z = sideSign * 4.8;
            return { team, x, z };
        }
        if (sportSlug === 'beach-tennis') {
            const x = mode === '2v2' ? (teamIndex === 0 ? -2.2 : 2.2) : 0;
            const z = sideSign * 5.4;
            return { team, x, z };
        }
        if (sportSlug === 'penalty-kick' || sportSlug === 'hoops-showdown') {
            const xSide = team === 'sun' ? -5.2 : 5.2;
            const zOffsets = [4.2, 5.8, 7.4];
            return { team, x: xSide, z: zOffsets[teamIndex % zOffsets.length] || 5.8 };
        }
        if (sportSlug === 'basketball-3v3') {
            const sunSpawns = [{ x: 0, z: 3.4 }, { x: -4.2, z: 1.8 }, { x: 4.2, z: 1.8 }];
            const waveSpawns = [{ x: 0, z: 0.9 }, { x: -3.2, z: -1.1 }, { x: 3.2, z: -1.1 }];
            const list = team === 'wave' ? waveSpawns : sunSpawns;
            const pt = list[teamIndex % list.length] || { x: 0, z: 2.0 };
            return { team, x: pt.x, z: pt.z };
        }
        // volley-rally
        const xOffsets = mode === '3v3' ? [-2.6, 0, 2.6] : [-2.0, 2.0];
        const x = xOffsets[teamIndex % xOffsets.length] || 0;
        const z = sideSign * (mode === '3v3' && teamIndex === 1 ? 3.2 : 5.0);
        return { team, x, z };
    }

    function clearRoomTurnTimer(room) {
        if (room && room.turnTimer) {
            clearTimeout(room.turnTimer);
            room.turnTimer = null;
        }
    }

    function serializeShowdown(sd) {
        if (!sd) return null;
        return {
            turnIndex: sd.turnIndex,
            totalTurns: sd.totalTurns,
            turnsPerPlayer: sd.turnsPerPlayer,
            turnTimeoutMs: sd.turnTimeoutMs,
            activeActorKey: sd.activeActorKey,
            activeTeam: sd.activeTeam,
            activeDisplayName: sd.activeDisplayName,
            turnStartedAt: sd.turnStartedAt,
            turnDeadlineAt: sd.turnDeadlineAt,
            teamScores: { sun: Number(sd.teamScores.sun) || 0, wave: Number(sd.teamScores.wave) || 0 },
            winnerTeam: sd.winnerTeam || null,
            history: Array.isArray(sd.history) ? sd.history.slice(-16) : []
        };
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
                team: p.team,
                ready: Boolean(p.ready),
                isHost: p.actorKey === room.hostActorKey,
                x: p.x,
                z: p.z
            });
        }
        players.sort((a, b) => a.slot - b.slot);
        return {
            code: room.code,
            sportSlug: room.sportSlug,
            mode: room.mode,
            variant: room.variant,
            maxPlayers: room.maxPlayers,
            status: room.status,
            hostActorKey: room.hostActorKey,
            scores: { ...room.scores },
            rallyCount: room.rallyCount,
            serveTeam: room.serveTeam,
            showdown: serializeShowdown(room.showdown),
            players,
            playerCount: players.length,
            createdAt: room.createdAt,
            updatedAt: room.updatedAt
        };
    }

    function buildShowdownTurnOrder(room) {
        const sunPlayers = [];
        const wavePlayers = [];
        const allPlayers = Array.from(room.players.values()).sort((a, b) => a.slot - b.slot);
        for (let i = 0; i < allPlayers.length; i += 1) {
            if (allPlayers[i].team === 'wave') wavePlayers.push(allPlayers[i]);
            else sunPlayers.push(allPlayers[i]);
        }
        const turnsPerPlayer = Math.max(1, Number(room.turnsPerPlayer) || 2);
        const order = [];
        const maxLen = Math.max(sunPlayers.length, wavePlayers.length);
        for (let round = 0; round < turnsPerPlayer; round += 1) {
            for (let i = 0; i < maxLen; i += 1) {
                if (sunPlayers[i]) {
                    order.push({
                        actorKey: sunPlayers[i].actorKey,
                        team: 'sun',
                        displayName: sunPlayers[i].displayName,
                        round: round + 1
                    });
                }
                if (wavePlayers[i]) {
                    order.push({
                        actorKey: wavePlayers[i].actorKey,
                        team: 'wave',
                        displayName: wavePlayers[i].displayName,
                        round: round + 1
                    });
                }
            }
        }
        return {
            order,
            hadBothTeams: sunPlayers.length > 0 && wavePlayers.length > 0
        };
    }

    function finishShowdownRoom(room, nowMs, reason = 'completed') {
        clearRoomTurnTimer(room);
        room.status = 'finished';
        room.updatedAt = nowMs;
        if (room.showdown) {
            room.showdown.activeActorKey = null;
            room.showdown.activeTeam = null;
            room.showdown.activeDisplayName = null;
            room.showdown.turnDeadlineAt = null;
            const sun = Number(room.showdown.teamScores.sun) || 0;
            const wave = Number(room.showdown.teamScores.wave) || 0;
            let winner = sun > wave ? 'sun' : (wave > sun ? 'wave' : 'tie');
            if (reason === 'team_emptied') {
                let sunLeft = 0;
                let waveLeft = 0;
                for (const p of room.players.values()) {
                    if (p.team === 'wave') waveLeft += 1;
                    else sunLeft += 1;
                }
                if (sunLeft > 0 && waveLeft === 0) winner = 'sun';
                else if (waveLeft > 0 && sunLeft === 0) winner = 'wave';
            }
            room.showdown.winnerTeam = winner;
        }
    }

    function scheduleShowdownTurnTimer(room) {
        clearRoomTurnTimer(room);
        if (!room || room.status !== 'playing' || !room.showdown || !room.showdown.activeActorKey) return;
        const timeoutMs = Math.max(1000, Number(room.showdown.turnTimeoutMs) || 12000);
        const expectedTurnIndex = room.showdown.turnIndex;
        const expectedActorKey = room.showdown.activeActorKey;
        room.turnTimer = setTimeout(() => {
            room.turnTimer = null;
            if (closed || !rooms.has(room.code) || room.status !== 'playing' || !room.showdown) return;
            if (room.showdown.turnIndex !== expectedTurnIndex || room.showdown.activeActorKey !== expectedActorKey) return;
            const nowMs = Date.now();
            const currentSlot = room.showdown.turnOrder[expectedTurnIndex] || { actorKey: expectedActorKey, team: room.showdown.activeTeam || 'sun', displayName: room.showdown.activeDisplayName || 'Friend' };
            room.showdown.history.push({
                turnIndex: expectedTurnIndex,
                actorKey: currentSlot.actorKey,
                displayName: currentSlot.displayName,
                team: currentSlot.team,
                scored: false,
                points: 0,
                quality: 'timeout'
            });
            broadcastRoom(room, {
                type: 'turn_result',
                code: room.code,
                actorKey: currentSlot.actorKey,
                displayName: currentSlot.displayName,
                team: currentSlot.team,
                scored: false,
                points: 0,
                quality: 'timeout',
                aimX: 0,
                power: 0.5,
                teamScores: { ...room.showdown.teamScores },
                turnIndex: expectedTurnIndex,
                timedOut: true,
                serverTs: nowMs
            });
            advanceShowdownTurn(room, nowMs);
            broadcastRoom(room, {
                type: 'showdown_state',
                code: room.code,
                status: room.status,
                showdown: serializeShowdown(room.showdown),
                teamScores: { ...room.showdown.teamScores },
                room: serializeRoom(room),
                serverTs: nowMs
            });
        }, timeoutMs);
        if (typeof room.turnTimer.unref === 'function') {
            room.turnTimer.unref();
        }
    }

    function advanceShowdownTurn(room, nowMs = Date.now()) {
        if (!room || !room.showdown) return;
        clearRoomTurnTimer(room);
        const sd = room.showdown;
        if (sd.hadBothTeams) {
            let sunCount = 0;
            let waveCount = 0;
            for (const p of room.players.values()) {
                if (p.team === 'wave') waveCount += 1;
                else sunCount += 1;
            }
            if (sunCount === 0 || waveCount === 0) {
                finishShowdownRoom(room, nowMs, 'team_emptied');
                return;
            }
        }
        let nextIdx = sd.turnIndex + 1;
        while (nextIdx < sd.turnOrder.length) {
            const candidate = sd.turnOrder[nextIdx];
            if (candidate && room.players.has(candidate.actorKey)) {
                break;
            }
            nextIdx += 1;
        }
        if (nextIdx >= sd.turnOrder.length) {
            sd.turnIndex = sd.turnOrder.length;
            finishShowdownRoom(room, nowMs, 'completed');
            return;
        }
        const nextTurn = sd.turnOrder[nextIdx];
        const activePlayer = room.players.get(nextTurn.actorKey);
        sd.turnIndex = nextIdx;
        sd.activeActorKey = nextTurn.actorKey;
        sd.activeTeam = activePlayer ? activePlayer.team : nextTurn.team;
        sd.activeDisplayName = activePlayer ? activePlayer.displayName : nextTurn.displayName;
        sd.turnStartedAt = nowMs;
        sd.turnDeadlineAt = nowMs + sd.turnTimeoutMs;
        room.updatedAt = nowMs;
        scheduleShowdownTurnTimer(room);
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
                        const elig = (p.ws._sportMeta && p.ws._sportMeta.squadChatEligibility)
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

    function removeClientFromRoom(ws) {
        const meta = ws._sportMeta;
        if (!meta || !meta.roomCode) return;
        const code = meta.roomCode;
        meta.roomCode = null;
        meta.sportSlug = null;
        meta.mode = null;

        const room = rooms.get(code);
        if (!room) return;
        const existing = room.players.get(meta.actorKey);
        const vacatedSlot = (existing && existing.ws === ws) ? existing.slot : null;
        const vacatedTeam = (existing && existing.ws === ws) ? existing.team : null;
        if (existing && existing.ws === ws) {
            room.players.delete(meta.actorKey);
        }
        room.updatedAt = Date.now();

        if (room.players.size === 0) {
            clearRoomTurnTimer(room);
            clearEphemeralRoomChat(room);
            rooms.delete(code);
            return;
        }
        if (room.hostActorKey === meta.actorKey) {
            const nextHost = room.players.values().next().value;
            if (nextHost) room.hostActorKey = nextHost.actorKey;
        }

        // Anti-Softlock on Disconnect for 3v3 Showdown rooms
        let showdownAdvanced = false;
        if (room.mode === 'showdown_3v3' && room.status === 'playing' && room.showdown) {
            const nowMs = Date.now();
            const wasActiveShooter = room.showdown.activeActorKey === meta.actorKey;
            let sunLeft = 0;
            let waveLeft = 0;
            for (const p of room.players.values()) {
                if (p.team === 'wave') waveLeft += 1;
                else sunLeft += 1;
            }
            if (room.showdown.hadBothTeams && (sunLeft === 0 || waveLeft === 0)) {
                finishShowdownRoom(room, nowMs, 'team_emptied');
                showdownAdvanced = true;
            } else if (wasActiveShooter) {
                advanceShowdownTurn(room, nowMs);
                showdownAdvanced = true;
            }
        }

        const nowMs = Date.now();
        broadcastRoom(room, {
            type: 'room_state',
            code: room.code,
            room: serializeRoom(room),
            leftActorKey: meta.actorKey,
            aiTakeoverSlot: room.sportSlug === 'basketball-3v3' && vacatedSlot !== null ? vacatedSlot : undefined,
            aiTakeoverTeam: room.sportSlug === 'basketball-3v3' && vacatedTeam ? vacatedTeam : undefined,
            serverTs: nowMs
        });
        if (showdownAdvanced && room.showdown) {
            broadcastRoom(room, {
                type: 'showdown_state',
                code: room.code,
                status: room.status,
                showdown: serializeShowdown(room.showdown),
                teamScores: { ...room.showdown.teamScores },
                skippedActorKey: meta.actorKey,
                room: serializeRoom(room),
                serverTs: nowMs
            });
        }
    }

    function pruneIdleRooms(nowMs = Date.now()) {
        for (const [code, room] of rooms.entries()) {
            if (!room || room.players.size === 0 || (nowMs - room.updatedAt) > ROOM_IDLE_TTL_MS) {
                if (room) {
                    clearRoomTurnTimer(room);
                    clearEphemeralRoomChat(room);
                    broadcastRoom(room, {
                        type: 'room_closed',
                        code,
                        reason: 'idle_timeout',
                        serverTs: nowMs
                    });
                    for (const p of room.players.values()) {
                        if (p.ws && p.ws._sportMeta) {
                            p.ws._sportMeta.roomCode = null;
                            p.ws._sportMeta.sportSlug = null;
                            p.ws._sportMeta.mode = null;
                        }
                    }
                }
                rooms.delete(code);
            }
        }
    }

    async function joinOrAttachPlayer(ws, room) {
        const meta = ws._sportMeta;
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
                safeSend(ws, { type: 'error', code: 'ROOM_FULL', error: 'That match room is full.' });
                return false;
            }
            const slot = assignNextSlot(room);
            if (slot < 0) {
                safeSend(ws, { type: 'error', code: 'ROOM_FULL', error: 'That match room is full.' });
                return false;
            }
            const spawn = getSpawnForSlot(room.sportSlug, room.mode, slot);
            playerEntry = {
                ws,
                actorKey: meta.actorKey,
                actorType: meta.actorType,
                youthId: meta.youthId,
                displayName: meta.displayName,
                avatar: meta.avatar,
                squadChatEligibility,
                slot,
                team: spawn.team,
                ready: room.players.size === 0,
                x: spawn.x,
                z: spawn.z,
                updatedAt: nowMs
            };
            room.players.set(meta.actorKey, playerEntry);
        }

        meta.roomCode = room.code;
        meta.sportSlug = room.sportSlug;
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
            selfTeam: playerEntry.team,
            presetCheers: SPORTS_WS_PRESET_CHEERS,
            tacticalCallouts: SPORTS_TACTICAL_CALLOUTS,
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

    async function handleClientMessage(ws, rawData) {
        const meta = ws._sportMeta;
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
                error: 'Sports rooms use preset cheers only — free-text chat is disabled.'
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
            const rawSport = String(msg.sportSlug || 'pickleball').trim().toLowerCase();
            const sportSpec = SPORTS_WS_ALLOWED_SPORTS[rawSport];
            if (!sportSpec) {
                safeSend(ws, { type: 'error', code: 'INVALID_SPORT', error: 'Unsupported multiplayer sport.' });
                return;
            }
            const rawMode = String(msg.mode || sportSpec.defaultMode).trim().toLowerCase();
            const modeSpec = sportSpec.modes[rawMode];
            if (!modeSpec) {
                safeSend(ws, { type: 'error', code: 'INVALID_MODE', error: `Unsupported mode for ${sportSpec.label}.` });
                return;
            }
            const variant = rawSport === 'volley-rally'
                ? (String(msg.variant || 'coop').trim().toLowerCase() === 'vs' ? 'vs' : 'coop')
                : (rawMode === 'showdown_3v3' ? 'showdown' : 'vs');

            if (msg.quickMatch === true) {
                for (const candidate of rooms.values()) {
                    if (
                        candidate.sportSlug === rawSport &&
                        candidate.mode === rawMode &&
                        candidate.variant === variant &&
                        candidate.status === 'waiting' &&
                        candidate.players.size < candidate.maxPlayers
                    ) {
                        await joinOrAttachPlayer(ws, candidate);
                        return;
                    }
                }
            }

            if (rooms.size >= MAX_ACTIVE_ROOMS) {
                safeSend(ws, { type: 'error', code: 'ROOMS_AT_CAPACITY', error: 'Sports rooms are busy right now. Please try again in a moment.' });
                return;
            }

            const reqCode = String((msg.roomCode || msg.code || '')).trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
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
                sportSlug: rawSport,
                mode: rawMode,
                variant,
                maxPlayers: modeSpec.maxPlayers,
                winPoints: modeSpec.winPoints || 0,
                turnsPerPlayer: modeSpec.turnsPerPlayer || 2,
                turnTimeoutMs: modeSpec.turnTimeoutMs || 12000,
                maxPointsPerTurn: modeSpec.maxPointsPerTurn || 25,
                status: 'waiting',
                hostActorKey: meta.actorKey,
                scores: { sun: 0, wave: 0 },
                rallyCount: 0,
                serveTeam: 'sun',
                showdown: null,
                turnTimer: null,
                chatMessages: [],
                players: new Map(),
                createdAt: nowMs,
                updatedAt: nowMs
            };
            rooms.set(code, room);
            await joinOrAttachPlayer(ws, room);
            return;
        }

        if (type === 'join_room') {
            pruneIdleRooms(nowMs);
            const rawAlnum = String(msg.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
            const code = (rawAlnum.length >= 4 && rooms.has(rawAlnum)) ? rawAlnum : String(msg.code || '').trim().toUpperCase().replace(/[^A-Z]/g, '');
            if (code.length !== 4 && !rooms.has(code)) {
                safeSend(ws, { type: 'error', code: 'INVALID_ROOM_CODE', error: 'Enter a valid 4-letter room code.' });
                return;
            }
            const room = rooms.get(code);
            if (!room) {
                safeSend(ws, { type: 'error', code: 'ROOM_NOT_FOUND', error: `Room ${code} not found.` });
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
            safeSend(ws, { type: 'error', code: 'NOT_IN_ROOM', error: 'Join a match room first.' });
            return;
        }
        const selfPlayer = room.players.get(meta.actorKey);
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

        if (type === 'start_match') {
            if (room.hostActorKey !== meta.actorKey && room.players.size > 1) {
                safeSend(ws, { type: 'error', code: 'HOST_ONLY', error: 'Only the room host can start the match.' });
                return;
            }
            clearRoomTurnTimer(room);
            room.status = 'playing';
            room.scores = { sun: 0, wave: 0 };
            room.rallyCount = 0;
            room.serveTeam = 'sun';

            if (room.mode === 'showdown_3v3') {
                const { order, hadBothTeams } = buildShowdownTurnOrder(room);
                const first = order[0] || null;
                room.showdown = {
                    turnOrder: order,
                    hadBothTeams,
                    turnIndex: 0,
                    totalTurns: order.length,
                    turnsPerPlayer: room.turnsPerPlayer,
                    turnTimeoutMs: room.turnTimeoutMs,
                    activeActorKey: first ? first.actorKey : null,
                    activeTeam: first ? first.team : null,
                    activeDisplayName: first ? first.displayName : null,
                    turnStartedAt: nowMs,
                    turnDeadlineAt: first ? (nowMs + room.turnTimeoutMs) : null,
                    teamScores: { sun: 0, wave: 0 },
                    history: [],
                    winnerTeam: null
                };
                scheduleShowdownTurnTimer(room);
            } else {
                room.showdown = null;
            }

            const serialized = serializeRoom(room);
            broadcastRoom(room, {
                type: 'match_started',
                code: room.code,
                room: serialized,
                serverTs: nowMs
            });
            if (room.mode === 'showdown_3v3' && room.showdown) {
                broadcastRoom(room, {
                    type: 'showdown_state',
                    code: room.code,
                    status: room.status,
                    showdown: serializeShowdown(room.showdown),
                    teamScores: { ...room.showdown.teamScores },
                    room: serialized,
                    serverTs: nowMs
                });
            }
            return;
        }

        if (type === 'turn_shot') {
            if (room.mode !== 'showdown_3v3' || room.status !== 'playing' || !room.showdown) {
                safeSend(ws, { type: 'error', code: 'SHOWDOWN_NOT_ACTIVE', error: 'No active 3v3 Showdown turn.' });
                return;
            }
            if (room.showdown.activeActorKey !== meta.actorKey) {
                safeSend(ws, { type: 'error', code: 'NOT_YOUR_TURN', error: 'Wait for your turn to shoot.' });
                return;
            }

            clearRoomTurnTimer(room);
            const scored = Boolean(msg.scored);
            const maxPts = Math.max(10, Number(room.maxPointsPerTurn) || 25);
            const rawPts = Math.floor(Number(msg.points) || 0);
            const points = scored ? Math.max(0, Math.min(maxPts, rawPts)) : 0;
            const rawQuality = String(msg.quality || (scored ? 'goal' : 'miss')).trim().toLowerCase();
            const quality = ALLOWED_SHOWDOWN_QUALITIES.has(rawQuality) ? rawQuality : (scored ? 'goal' : 'miss');
            const aimX = clampFinite(msg.aimX, -3.5, 3.5, 0);
            const power = clampFinite(msg.power, 0.1, 1.0, 0.75);
            const completedTurnIndex = room.showdown.turnIndex;

            const team = selfPlayer.team === 'wave' ? 'wave' : 'sun';
            room.showdown.teamScores[team] = Math.min(999, (Number(room.showdown.teamScores[team]) || 0) + points);
            room.scores[team] = room.showdown.teamScores[team];
            room.showdown.history.push({
                turnIndex: completedTurnIndex,
                actorKey: meta.actorKey,
                displayName: meta.displayName,
                team,
                scored,
                points,
                quality
            });
            if (room.showdown.history.length > 24) {
                room.showdown.history = room.showdown.history.slice(-24);
            }

            broadcastRoom(room, {
                type: 'turn_result',
                code: room.code,
                actorKey: meta.actorKey,
                displayName: meta.displayName,
                team,
                scored,
                points,
                quality,
                aimX,
                power,
                teamScores: { ...room.showdown.teamScores },
                turnIndex: completedTurnIndex,
                serverTs: nowMs
            });

            advanceShowdownTurn(room, nowMs);

            broadcastRoom(room, {
                type: 'showdown_state',
                code: room.code,
                status: room.status,
                showdown: serializeShowdown(room.showdown),
                teamScores: { ...room.showdown.teamScores },
                room: serializeRoom(room),
                serverTs: nowMs
            });
            return;
        }

        if (type === 'player_pos') {
            if ((nowMs - (meta.lastPosAt || 0)) < PLAYER_POS_THROTTLE_MS) return;
            meta.lastPosAt = nowMs;
            const x = clampFinite(msg.x, -8.5, 8.5, selfPlayer.x);
            const z = clampFinite(msg.z, -12.5, 12.5, selfPlayer.z);
            selfPlayer.x = x;
            selfPlayer.z = z;
            selfPlayer.updatedAt = nowMs;
            broadcastRoom(room, {
                type: 'player_pos',
                actorKey: meta.actorKey,
                slot: selfPlayer.slot,
                team: selfPlayer.team,
                x,
                z,
                swing: Boolean(msg.swing),
                serverTs: nowMs
            }, ws);
            return;
        }

        if (type === 'shot_arc') {
            if ((nowMs - (meta.lastShotAt || 0)) < SHOT_ARC_THROTTLE_MS) return;
            meta.lastShotAt = nowMs;

            const shotId = String(msg.shotId || `${meta.actorKey.slice(0, 6)}-${nowMs}`).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
            const fromX = clampFinite(msg.fromX, -9.5, 9.5, selfPlayer.x);
            const fromZ = clampFinite(msg.fromZ, -13.5, 13.5, selfPlayer.z);
            const targetX = clampFinite(msg.targetX, -9.5, 9.5, 0);
            const targetZ = clampFinite(msg.targetZ, -13.5, 13.5, selfPlayer.team === 'sun' ? -4.5 : 4.5);
            const arcHeight = clampFinite(msg.arcHeight, 0.45, 9.5, 2.4);
            const durationMs = Math.round(clampFinite(msg.durationMs, 260, 3200, 950));
            const power = clampFinite(msg.power, 0.1, 1.5, 0.8);
            const rawQuality = String(msg.hitQuality || 'good').trim().toLowerCase();
            const hitQuality = ALLOWED_HIT_QUALITIES.has(rawQuality) ? rawQuality : 'good';
            const touchCount = Math.max(0, Math.min(3, Math.floor(Number(msg.touchCount) || 1)));
            const rawSkillSlot = msg.skillSlot !== undefined && msg.skillSlot !== null
                ? String(msg.skillSlot).trim().toLowerCase()
                : '';
            const skillSlot = ALLOWED_SKILL_SLOTS.has(rawSkillSlot) ? rawSkillSlot : 's1';
            const spin = clampFinite(msg.spin, -2.5, 2.5, 0);
            const speedScale = clampFinite(msg.speedScale, 0.6, 1.6, 1.0);

            room.rallyCount += 1;
            broadcastRoom(room, {
                type: 'shot_arc',
                fromActorKey: meta.actorKey,
                fromDisplayName: meta.displayName,
                team: selfPlayer.team,
                shotId,
                fromX,
                fromZ,
                targetX,
                targetZ,
                arcHeight,
                durationMs,
                power,
                hitQuality,
                touchCount,
                skillSlot,
                spin,
                speedScale,
                rallyCount: room.rallyCount,
                serverTs: nowMs
            });
            return;
        }

        if (type === 'rally_point') {
            const rawTeam = String(msg.scoringTeam || 'sun').trim().toLowerCase();
            const scoringTeam = (rawTeam === 'wave' || rawTeam === 'coop') ? rawTeam : 'sun';
            const rawReason = String(msg.reason || 'point').trim().toLowerCase();
            const reason = ALLOWED_POINT_REASONS.has(rawReason) ? rawReason : 'point';

            if (scoringTeam === 'coop') {
                const nextRally = Math.max(room.rallyCount, Math.min(999, Math.floor(Number(msg.rallyCount) || (room.rallyCount + 1))));
                room.rallyCount = nextRally;
                room.scores.sun = nextRally;
                room.scores.wave = nextRally;
            } else {
                room.scores[scoringTeam] = Math.min(99, (room.scores[scoringTeam] || 0) + 1);
                room.serveTeam = scoringTeam;
                room.rallyCount = 0;
            }

            const winCap = room.sportSlug === 'pickleball' ? 9 : (room.sportSlug === 'volley-rally' ? 13 : room.winPoints);
            const lead = Math.abs((room.scores.sun || 0) - (room.scores.wave || 0));
            const maxSc = Math.max(room.scores.sun || 0, room.scores.wave || 0);
            const winByTwoSports = room.sportSlug === 'pickleball' || room.sportSlug === 'volley-rally';
            const matchOver = scoringTeam !== 'coop' && (
                winByTwoSports
                    ? ((maxSc >= room.winPoints && lead >= 2) || maxSc >= winCap)
                    : (room.scores.sun >= room.winPoints || room.scores.wave >= room.winPoints)
            );
            const winnerTeam = matchOver ? (room.scores.sun >= room.scores.wave ? 'sun' : 'wave') : null;
            if (matchOver) room.status = 'finished';

            broadcastRoom(room, {
                type: 'rally_point',
                scoringTeam,
                reason,
                scores: { ...room.scores },
                rallyCount: room.rallyCount,
                serveTeam: room.serveTeam,
                matchOver,
                winnerTeam,
                serverTs: nowMs
            });
            return;
        }

        if (type === 'bball_action') {
            if (room.sportSlug !== 'basketball-3v3') {
                safeSend(ws, { type: 'error', code: 'INVALID_SPORT_ACTION', error: 'Basketball actions require a 3v3 Basketball room.' });
                return;
            }
            if ((nowMs - (meta.lastBballActionAt || 0)) < BBALL_ACTION_THROTTLE_MS) return;
            meta.lastBballActionAt = nowMs;

            const action = String(msg.action || '').trim().toLowerCase();
            if (!ALLOWED_BBALL_ACTIONS.has(action)) {
                safeSend(ws, { type: 'error', code: 'INVALID_BBALL_ACTION', error: 'Unsupported 3v3 basketball action.' });
                return;
            }
            const x = clampFinite(msg.x, -8.5, 8.5, selfPlayer.x);
            const z = clampFinite(msg.z, -8.5, 9.5, selfPlayer.z);
            const targetX = clampFinite(msg.targetX, -8.5, 8.5, 0);
            const targetZ = clampFinite(msg.targetZ, -8.5, 9.5, -4.6);
            const power = clampFinite(msg.power, 0, 1.25, 0.75);
            const points = action === 'basket' ? Math.max(1, Math.min(2, Math.floor(Number(msg.points) || 1))) : 0;
            const targetSlot = Number.isInteger(Number(msg.targetSlot)) && Number(msg.targetSlot) >= 0 && Number(msg.targetSlot) < 6
                ? Number(msg.targetSlot)
                : null;
            const isUlti = Boolean(msg.isUlti);
            const rawTeam = String(msg.team || selfPlayer.team || 'sun').trim().toLowerCase();
            const team = rawTeam === 'wave' ? 'wave' : 'sun';
            const quality = String(msg.quality || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 18);

            if (action === 'basket' && points > 0) {
                room.scores[team] = Math.min(99, (Number(room.scores[team]) || 0) + points);
            }

            broadcastRoom(room, {
                type: 'bball_action',
                actorKey: meta.actorKey,
                displayName: meta.displayName,
                slot: selfPlayer.slot,
                team,
                action,
                x,
                z,
                targetX,
                targetZ,
                power,
                points,
                targetSlot,
                isUlti,
                quality,
                scores: { sun: Number(room.scores.sun) || 0, wave: Number(room.scores.wave) || 0 },
                serverTs: nowMs
            });
            return;
        }

        if (type === 'bball_state') {
            if (room.sportSlug !== 'basketball-3v3') {
                safeSend(ws, { type: 'error', code: 'INVALID_SPORT_ACTION', error: 'Basketball state sync requires a 3v3 Basketball room.' });
                return;
            }
            if (room.hostActorKey !== meta.actorKey) return;
            if ((nowMs - (meta.lastBballStateAt || 0)) < BBALL_STATE_THROTTLE_MS) return;
            meta.lastBballStateAt = nowMs;

            const rawBall = (msg.ball && typeof msg.ball === 'object') ? msg.ball : {};
            const ball = {
                x: clampFinite(rawBall.x, -9.5, 9.5, 0),
                y: clampFinite(rawBall.y, 0.1, 10.0, 1.0),
                z: clampFinite(rawBall.z, -9.5, 10.5, 2.0),
                vx: clampFinite(rawBall.vx, -25, 25, 0),
                vy: clampFinite(rawBall.vy, -25, 25, 0),
                vz: clampFinite(rawBall.vz, -25, 25, 0)
            };
            const rawScores = (msg.scores && typeof msg.scores === 'object') ? msg.scores : room.scores;
            const sunScore = Math.max(0, Math.min(99, Math.floor(Number(rawScores.sun) || 0)));
            const waveScore = Math.max(0, Math.min(99, Math.floor(Number(rawScores.wave) || 0)));
            room.scores.sun = sunScore;
            room.scores.wave = waveScore;

            const possessionTeam = String(msg.possessionTeam || 'sun').trim().toLowerCase() === 'wave' ? 'wave' : 'sun';
            const carrierSlot = Number.isInteger(Number(msg.carrierSlot)) && Number(msg.carrierSlot) >= -1 && Number(msg.carrierSlot) < 6
                ? Number(msg.carrierSlot)
                : -1;
            const rawPhase = String(msg.phase || 'live').trim().toLowerCase();
            const phase = ALLOWED_BBALL_PHASES.has(rawPhase) ? rawPhase : 'live';
            const shotClock = clampFinite(msg.shotClock, 0, 14, 14);
            const matchClock = clampFinite(msg.matchClock, 0, 180, 180);
            const ballCleared = Boolean(msg.ballCleared);
            const overtime = Boolean(msg.overtime);
            const rawWinner = msg.winnerTeam ? String(msg.winnerTeam).trim().toLowerCase() : null;
            const winnerTeam = (rawWinner === 'sun' || rawWinner === 'wave') ? rawWinner : null;
            if (phase === 'finished' || winnerTeam) room.status = 'finished';

            const aiSlots = [];
            if (Array.isArray(msg.aiSlots)) {
                for (let i = 0; i < Math.min(6, msg.aiSlots.length); i += 1) {
                    const entry = msg.aiSlots[i];
                    if (!entry || typeof entry !== 'object') continue;
                    const slotNum = Math.floor(Number(entry.slot));
                    if (!Number.isInteger(slotNum) || slotNum < 0 || slotNum > 5) continue;
                    aiSlots.push({
                        slot: slotNum,
                        x: clampFinite(entry.x, -8.5, 8.5, 0),
                        z: clampFinite(entry.z, -8.5, 9.5, 2)
                    });
                }
            }

            broadcastRoom(room, {
                type: 'bball_state',
                ball,
                carrierSlot,
                possessionTeam,
                ballCleared,
                shotClock,
                matchClock,
                overtime,
                phase,
                scores: { sun: sunScore, wave: waveScore },
                winnerTeam,
                aiSlots,
                serverTs: nowMs
            }, ws);
            return;
        }

        if (type === 'preset_cheer') {
            const cheer = typeof msg.cheer === 'string' ? msg.cheer.trim() : '';
            if (!SPORTS_WS_PRESET_CHEER_SET.has(cheer)) {
                safeSend(ws, {
                    type: 'error',
                    code: 'FREE_TEXT_FORBIDDEN',
                    error: 'Only preset sports cheers are allowed.'
                });
                return;
            }
            if ((nowMs - (meta.lastCheerAt || 0)) < CHEER_COOLDOWN_MS) return;
            meta.lastCheerAt = nowMs;

            broadcastRoom(room, {
                type: 'preset_cheer',
                actorKey: meta.actorKey,
                displayName: meta.displayName,
                team: selfPlayer.team,
                cheer,
                serverTs: nowMs
            });
            return;
        }

        if (type === 'tactical_callout') {
            const check = validateTacticalCallout('sports', msg.callout);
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
                color: selfPlayer.team === 'wave' ? 'cyan' : 'gold',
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
                        contextType: 'sports',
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
                contextType: 'sports',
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
                color: selfPlayer.team === 'wave' ? 'cyan' : 'gold',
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

        safeSend(ws, { type: 'error', code: 'UNKNOWN_MESSAGE_TYPE', error: 'Unknown sports socket message.' });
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
        // Strictly handle /ws/koinonia/sports ONLY — leave Socket.IO & all other upgrades untouched
        if (pathname !== SPORTS_WS_PATH) return;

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

            const sportsAllowed = typeof canAccessFeature === 'function'
                ? canAccessFeature(flags, 'sports_fest', { isLeaderPreview, userScopes })
                : true;
            if (!sportsAllowed) {
                writeHttpRejection(socket, 403, 'Forbidden', 'Sports Fest is currently unavailable.');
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
                ws._sportMeta = {
                    ...identity,
                    squadChatEligibility: initialEligibility,
                    roomCode: null,
                    sportSlug: null,
                    mode: null,
                    connectedAt: nowMs,
                    updatedAt: nowMs,
                    lastPosAt: 0,
                    lastShotAt: 0,
                    lastBballActionAt: 0,
                    lastBballStateAt: 0,
                    lastCheerAt: 0,
                    lastCalloutAt: 0,
                    lastSquadChatAt: 0
                };
                clients.add(ws);

                ws.on('pong', () => {
                    ws.isAlive = true;
                    if (ws._sportMeta) ws._sportMeta.updatedAt = Date.now();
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
                    presetCheers: SPORTS_WS_PRESET_CHEERS,
                    tacticalCallouts: SPORTS_TACTICAL_CALLOUTS,
                    squadChatEligibility: initialEligibility,
                    serverTs: nowMs
                });
            });
        } catch (_err) {
            writeHttpRejection(socket, 500, 'Internal Server Error', 'Unable to open sports socket.');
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

    function getActiveSportsRoomCount() {
        pruneIdleRooms();
        return rooms.size;
    }

    function formatRosterLocationLabel(sportSlug, mode) {
        const slug = String(sportSlug || 'pickleball').trim().toLowerCase();
        const cleanMode = mode ? String(mode).trim() : '';
        if (slug === 'beach-tennis') {
            return cleanMode ? `Beach Tennis (${cleanMode})` : 'Beach Tennis';
        }
        if (slug === 'penalty-kick') return '3v3 Penalty Showdown';
        if (slug === 'hoops-showdown') return '3v3 Hoops Showdown';
        if (slug === 'basketball-3v3') return 'Coastal 3v3 Basketball';
        const label = slug === 'volley-rally' ? 'Volley Rally' : 'Pickleball';
        return cleanMode ? `${label} (${cleanMode})` : label;
    }

    function getActiveSportsRosterEntries() {
        pruneIdleRooms();
        const out = [];
        for (const ws of clients) {
            if (ws.readyState !== WebSocket.OPEN || !ws._sportMeta) continue;
            const m = ws._sportMeta;
            const sportSlug = m.sportSlug || 'pickleball';
            const mode = m.mode || null;
            out.push({
                actorKey: m.actorKey,
                actorType: m.actorType,
                youthId: m.youthId,
                displayName: m.displayName,
                sportSlug,
                mode,
                locationLabel: formatRosterLocationLabel(sportSlug, mode),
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
        for (const room of rooms.values()) {
            clearRoomTurnTimer(room);
            clearEphemeralRoomChat(room);
        }
        if (typeof httpServer.off === 'function') {
            httpServer.off('upgrade', onUpgrade);
        } else if (typeof httpServer.removeListener === 'function') {
            httpServer.removeListener('upgrade', onUpgrade);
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
        path: SPORTS_WS_PATH,
        getActiveSportsRoomCount,
        getRoomEphemeralChatCount,
        getActiveSportsRosterEntries,
        close
    };
}

module.exports = {
    SPORTS_WS_PATH,
    SPORTS_WS_PRESET_CHEERS,
    SPORTS_WS_ALLOWED_SPORTS,
    ALLOWED_SKILL_SLOTS,
    ALLOWED_BBALL_ACTIONS,
    createKoinoniaSportsWsServer
};
