'use strict';

/**
 * FOG Portal v163 — Ember Haven 3D Live 2–4P Co-Op Rescue & Sanctuary Presence Manager
 * lib/ember-haven-coop.js
 *
 * Raspberry Pi 4 Memory, Proxy & Security Contract:
 * - Zero external dependencies (Node built-in crypto only).
 * - Bounded in-memory maps: MAX_ACTIVE_ROOMS = 50, MAX_PLAYERS_PER_ROOM = 4,
 *   automatic idle room cleanup after 15 minutes, presence TTL 45 seconds.
 * - ZERO PII stored or broadcast: strictly youthId, safe display/first name,
 *   lanternLevel, avatar colorIndex, and 3D coordinates/action flags.
 * - SSE proxy-safe headers (Cloudflare/Nginx compatible), 15s comment heartbeats
 *   (: ping\n\n), unref'd timers + explicit .destroy() cleanup so Node/tests never hang.
 * - Server-authoritative beacon lighting & atomic traveler pickup/delivery
 *   (impossible for two players touching the same traveler/beacon to double-count).
 */

const crypto = require('node:crypto');

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 4;
const ROOM_CODE_REGEX = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/;

const MAX_ACTIVE_ROOMS = 50;
const MAX_PLAYERS_PER_ROOM = 4;
const ROOM_IDLE_TTL_MS = 15 * 60 * 1000;
const PRESENCE_TTL_MS = 45 * 1000;
const MAX_PRESENCE_ENTRIES = 500;
const MAX_PRESENCE_VISITORS = 60;

const SSE_HEARTBEAT_INTERVAL_MS = 15 * 1000;
const CLEANUP_INTERVAL_MS = 60 * 1000;
const POSE_BROADCAST_MIN_INTERVAL_MS = 75;
const SYNC_RATE_WINDOW_MS = 1000;
const SYNC_MAX_CALLS_PER_WINDOW = 25;

const MISSION_DURATION_SEC = 90;
const TOTAL_BEACONS = 3;
const TOTAL_TRAVELERS = 7;
const TOTAL_ARMOR_PIECES = 6;
const SUPPORTED_COOP_CHAPTER_SESSIONS = Object.freeze(new Set([8]));
const ARENA_BOUND = 40;

const PUBLIC_COOP_CALLOUTS = Object.freeze({
    ready: '🎮 Ready to build!',
    help_here: '⚓ Need a hand over here!',
    on_my_way: '🏃 On my way!',
    great_team: '🤝 Awesome teamwork!',
    beacon_lit: '🔥 Beacon lit!',
    good_game: '🌟 Good game, squad!'
});

function derivePublicSafeName(raw, fallback = 'Friend') {
    const cleaned = String(raw == null ? '' : raw)
        .replace(/[<>]/g, '')
        .replace(/\S+@\S+\.\S+/g, '')
        .replace(/\b\d{3,}\b/g, '')
        .replace(/[^A-Za-z0-9 ]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!cleaned) return fallback;
    return (cleaned.split(' ')[0] || fallback).slice(0, 8);
}

function serializePublicRoom(room) {
    if (!room) return null;
    const base = serializeRoom(room);
    const players = [];
    for (const p of room.players.values()) {
        players.push({
            actorKey: String(p.actorKey || `p_${Math.abs(Number(p.youthId) || 0)}`),
            actorType: p.actorType === 'guest' ? 'guest' : 'member',
            displayName: derivePublicSafeName(p.firstName || p.displayName, p.actorType === 'guest' ? 'Guest' : 'Friend'),
            colorIndex: Number(p.colorIndex) || 0,
            isHost: Number(p.youthId) === Number(room.hostYouthId),
            x: Number(p.x) || 0,
            z: Number(p.z) || 0,
            rotY: Number(p.rotY) || 0,
            pulseActive: Boolean(p.pulseActive)
        });
    }
    const hostPlayer = room.players.get(Number(room.hostYouthId));
    return {
        code: base.code,
        hostActorKey: hostPlayer ? String(hostPlayer.actorKey || `p_${Math.abs(Number(room.hostYouthId) || 0)}`) : null,
        status: base.status,
        mode: room.publicBuildersMode ? 'builders_bay' : base.mode,
        maxPlayers: base.maxPlayers,
        playerCount: players.length,
        mapSeed: base.mapSeed,
        durationSec: base.durationSec,
        startedAt: base.startedAt,
        finishedAt: base.finishedAt,
        timeRemainingSec: base.timeRemainingSec,
        beaconsLit: base.beaconsLit,
        beaconsLitCount: base.beaconsLitCount,
        rescuedCount: base.rescuedCount,
        allRescued: base.allRescued,
        callouts: Array.isArray(room.callouts) ? room.callouts.slice(-12) : [],
        players
    };
}

const SPAWN_SLOTS = Object.freeze([
    Object.freeze([0, 3.6]),
    Object.freeze([2.6, 2.6]),
    Object.freeze([-2.6, 2.6]),
    Object.freeze([0, -3.6])
]);

function normalizeRoomCode(rawCode) {
    const clean = String(rawCode == null ? '' : rawCode).trim().toUpperCase();
    return ROOM_CODE_REGEX.test(clean) ? clean : null;
}

function sanitizeDisplayName(name) {
    const clean = String(name == null ? '' : name).replace(/[\r\n\t]+/g, ' ').trim().slice(0, 60);
    return clean || 'FOG Guardian';
}

function sanitizeFirstName(displayName) {
    const clean = sanitizeDisplayName(displayName);
    return (clean.split(/\s+/)[0] || 'Guardian').slice(0, 30);
}

function clampFinite(value, min, max, fallback = 0) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    if (num < min) return min;
    if (num > max) return max;
    return Math.round(num * 1000) / 1000;
}

function normalizeAngle(value, fallback = 0) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    const twoPi = Math.PI * 2;
    const mod = ((num % twoPi) + twoPi) % twoPi;
    return Math.round(mod * 1000) / 1000;
}

function generateRoomCode(existingRooms) {
    for (let attempt = 0; attempt < 64; attempt += 1) {
        let code = '';
        for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
            const idx = crypto.randomInt(0, ROOM_CODE_ALPHABET.length);
            code += ROOM_CODE_ALPHABET[idx];
        }
        if (!existingRooms.has(code)) return code;
    }
    return null;
}

function pickColorIndex(playersMap) {
    const used = new Set();
    for (const player of playersMap.values()) {
        used.add(player.colorIndex);
    }
    for (let i = 0; i < MAX_PLAYERS_PER_ROOM; i += 1) {
        if (!used.has(i)) return i;
    }
    return playersMap.size % MAX_PLAYERS_PER_ROOM;
}

function createInitialTravelers() {
    const list = [];
    for (let i = 0; i < TOTAL_TRAVELERS; i += 1) {
        list.push({
            index: i,
            status: 'lost', // 'lost' | 'carried' | 'rescued'
            carrierId: null
        });
    }
    return list;
}

function cloneTravelers(room) {
    return room.travelers.map((t) => ({
        index: t.index,
        status: t.status,
        carrierId: t.carrierId
    }));
}

function serializePlayer(player, hostYouthId) {
    return {
        youthId: Number(player.youthId),
        displayName: player.displayName,
        firstName: player.firstName,
        lanternLevel: Math.max(1, Math.min(5, Math.floor(Number(player.lanternLevel) || 1))),
        colorIndex: Number(player.colorIndex) || 0,
        isHost: Number(player.youthId) === Number(hostYouthId),
        x: Number(player.x) || 0,
        z: Number(player.z) || 0,
        rotY: Number(player.rotY) || 0,
        pulseActive: Boolean(player.pulseActive)
    };
}

function serializeRoom(room) {
    if (!room) return null;
    const players = [];
    for (const p of room.players.values()) {
        players.push(serializePlayer(p, room.hostYouthId));
    }
    const beaconsLitCount = room.beaconsLit.filter(Boolean).length;
    const rescuedCount = room.travelers.filter((t) => t.status === 'rescued').length;
    const armorCollected = Array.isArray(room.armorCollected) ? [...room.armorCollected] : [];
    const armorCollectedCount = armorCollected.filter(Boolean).length;
    const now = Date.now();
    const elapsedSec = room.startedAt
        ? Math.max(0, Math.floor(((room.finishedAt || now) - room.startedAt) / 1000))
        : 0;
    const timeRemainingSec = room.status === 'running'
        ? Math.max(0, room.durationSec - elapsedSec)
        : (room.status === 'lobby' ? room.durationSec : 0);

    return {
        code: room.code,
        hostYouthId: Number(room.hostYouthId),
        status: room.status,
        chapterSession: room.chapterSession ? Number(room.chapterSession) : null,
        mode: room.chapterSession === 8 ? 'chapter_8_armor' : 'coop_rescue',
        maxPlayers: room.maxPlayers,
        playerCount: players.length,
        participantCountAtStart: Number(room.participantCountAtStart) || players.length,
        mapSeed: room.mapSeed,
        durationSec: room.durationSec,
        startedAt: room.startedAt,
        finishedAt: room.finishedAt,
        timeRemainingSec,
        allRescued: Boolean(room.allRescued),
        beaconsLit: [...room.beaconsLit],
        beaconsLitCount,
        travelers: cloneTravelers(room),
        rescuedCount,
        armorCollected,
        armorCollectedCount,
        arrowsDeflected: Math.max(0, Number(room.arrowsDeflected) || 0),
        players
    };
}

function writeSseFrame(res, eventName, payload) {
    if (!res || res.writableEnded || res.destroyed) return false;
    try {
        res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
        return true;
    } catch (_err) {
        return false;
    }
}

function writeSsePing(res) {
    if (!res || res.writableEnded || res.destroyed) return false;
    try {
        res.write(': ping\n\n');
        return true;
    } catch (_err) {
        return false;
    }
}

function safeEndStream(res) {
    if (!res || res.writableEnded || res.destroyed) return;
    try {
        res.end();
    } catch (_err) {}
}

function createEmberHavenCoopManager(options = {}) {
    const nowFn = typeof options.now === 'function' ? options.now : () => Date.now();
    const maxRooms = Number.isInteger(options.maxRooms) && options.maxRooms > 0
        ? options.maxRooms
        : MAX_ACTIVE_ROOMS;
    const roomIdleTtlMs = Number.isFinite(options.roomIdleTtlMs) && options.roomIdleTtlMs > 0
        ? options.roomIdleTtlMs
        : ROOM_IDLE_TTL_MS;
    const presenceTtlMs = Number.isFinite(options.presenceTtlMs) && options.presenceTtlMs > 0
        ? options.presenceTtlMs
        : PRESENCE_TTL_MS;
    const heartbeatMs = Number.isFinite(options.heartbeatMs) && options.heartbeatMs >= 1000
        ? options.heartbeatMs
        : SSE_HEARTBEAT_INTERVAL_MS;

    const presenceMap = new Map(); // youthId -> { youthId, displayName, firstName, lanternLevel, angle, colorIndex, updatedAt }
    const rooms = new Map(); // code -> room object
    const syncRateBuckets = new Map(); // `${code}:${youthId}` -> { windowStart, count }

    let destroyed = false;

    function broadcast(room, eventName, payload, { excludeYouthId = null } = {}) {
        if (!room || !room.subscribers || room.subscribers.size === 0) return;
        const stale = [];
        for (const [subYouthId, res] of room.subscribers.entries()) {
            if (excludeYouthId !== null && Number(subYouthId) === Number(excludeYouthId)) continue;
            const ok = writeSseFrame(res, eventName, payload);
            if (!ok) {
                stale.push(subYouthId);
            }
        }
        for (const id of stale) {
            const staleRes = room.subscribers.get(id);
            room.subscribers.delete(id);
            safeEndStream(staleRes);
        }
    }

    function closePlayerStream(room, youthId) {
        if (!room || !room.subscribers) return;
        const res = room.subscribers.get(youthId);
        if (res) {
            room.subscribers.delete(youthId);
            safeEndStream(res);
        }
    }

    function closeAllRoomStreams(room) {
        if (!room || !room.subscribers) return;
        for (const res of room.subscribers.values()) {
            safeEndStream(res);
        }
        room.subscribers.clear();
    }

    function clearRateBucketsForRoom(code) {
        const prefix = `${code}:`;
        for (const key of syncRateBuckets.keys()) {
            if (key.startsWith(prefix)) {
                syncRateBuckets.delete(key);
            }
        }
    }

    function pruneExpired(currentNow = nowFn()) {
        // Prune expired Sanctuary presence entries (> 45s TTL)
        for (const [id, entry] of presenceMap.entries()) {
            if (currentNow - entry.updatedAt > presenceTtlMs) {
                presenceMap.delete(id);
            }
        }
        // Evict oldest presence entries if exceeding bounded memory cap
        if (presenceMap.size > MAX_PRESENCE_ENTRIES) {
            const sorted = Array.from(presenceMap.values()).sort((a, b) => a.updatedAt - b.updatedAt);
            const excess = presenceMap.size - MAX_PRESENCE_ENTRIES;
            for (let i = 0; i < excess; i += 1) {
                presenceMap.delete(sorted[i].youthId);
            }
        }

        // Prune idle Co-Op rooms (> 15 min idle)
        for (const [code, room] of rooms.entries()) {
            if (currentNow - room.lastActivityAt > roomIdleTtlMs) {
                closeAllRoomStreams(room);
                clearRateBucketsForRoom(code);
                rooms.delete(code);
            }
        }

        // Prune stale rate-limit buckets
        for (const [key, bucket] of syncRateBuckets.entries()) {
            if (currentNow - bucket.windowStart > SYNC_RATE_WINDOW_MS * 10) {
                syncRateBuckets.delete(key);
            }
        }
    }

    function removeFromOtherLobbies(youthId, exceptCode = null) {
        for (const [code, room] of rooms.entries()) {
            if (code === exceptCode) continue;
            if (room.status === 'lobby' && room.players.has(youthId)) {
                leaveRoom({ code, youthId });
            }
        }
    }

    function removePresence(youthId) {
        const safeId = Number(youthId);
        if (Number.isFinite(safeId)) {
            presenceMap.delete(safeId);
        }
    }

    function updatePresence({ youthId, displayName, firstName, lanternLevel, angle, incognito = false }) {
        const now = nowFn();
        pruneExpired(now);

        const safeId = Number(youthId);
        if (incognito) {
            // Matthew 6 Incognito Mode: never store or broadcast this member to other visitors
            presenceMap.delete(safeId);
        } else {
            const safeDisplay = sanitizeDisplayName(displayName);
            const safeFirst = firstName ? sanitizeFirstName(firstName) : sanitizeFirstName(safeDisplay);
            const safeLantern = Math.max(1, Math.min(5, Math.floor(Number(lanternLevel) || 1)));
            const fallbackAngle = ((safeId * 1.6180339) % 1) * Math.PI * 2;
            const safeAngle = normalizeAngle(angle, fallbackAngle);
            const colorIndex = Math.abs(safeId) % 4;

            presenceMap.set(safeId, {
                youthId: safeId,
                displayName: safeDisplay,
                firstName: safeFirst,
                lanternLevel: safeLantern,
                angle: safeAngle,
                colorIndex,
                updatedAt: now
            });
        }

        const visitors = [];
        const activeEntries = Array.from(presenceMap.values())
            .sort((a, b) => b.updatedAt - a.updatedAt);

        for (let i = 0; i < activeEntries.length; i += 1) {
            const entry = activeEntries[i];
            if (entry.youthId === safeId) continue;
            visitors.push({
                youthId: entry.youthId,
                displayName: entry.displayName,
                firstName: entry.firstName,
                lanternLevel: entry.lanternLevel,
                angle: entry.angle,
                colorIndex: entry.colorIndex
            });
            if (visitors.length >= MAX_PRESENCE_VISITORS) break;
        }

        return {
            ok: true,
            incognito: Boolean(incognito),
            onlineCount: presenceMap.size,
            visitors
        };
    }

    function createRoom({ youthId, displayName, firstName, lanternLevel, dateKey, chapterSession = null, actorKey = null, actorType = 'member', publicBuildersMode = false }) {
        const now = nowFn();
        pruneExpired(now);

        let cleanChapterSession = null;
        if (chapterSession !== null && chapterSession !== undefined && chapterSession !== '') {
            const parsedCh = Number(chapterSession);
            if (!Number.isInteger(parsedCh) || !SUPPORTED_COOP_CHAPTER_SESSIONS.has(parsedCh)) {
                return {
                    ok: false,
                    status: 400,
                    code: 'UNSUPPORTED_COOP_CHAPTER',
                    error: 'Co-Op Chapter mode is currently available for Session 8 (Stand Strong).'
                };
            }
            cleanChapterSession = parsedCh;
        }

        const safeId = Number(youthId);
        removeFromOtherLobbies(safeId);

        if (rooms.size >= maxRooms) {
            return {
                ok: false,
                status: 503,
                code: 'MAX_ROOMS_REACHED',
                error: 'All Co-Op Fire Circle rooms are currently full — please try again in a moment.'
            };
        }

        const code = generateRoomCode(rooms);
        if (!code) {
            return {
                ok: false,
                status: 503,
                code: 'ROOM_CODE_UNAVAILABLE',
                error: 'Unable to allocate a room code right now.'
            };
        }

        const safeDisplay = sanitizeDisplayName(displayName);
        const safeFirst = firstName ? sanitizeFirstName(firstName) : sanitizeFirstName(safeDisplay);
        const safeLantern = Math.max(1, Math.min(5, Math.floor(Number(lanternLevel) || 1)));
        const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ''))
            ? String(dateKey)
            : new Date(now).toISOString().slice(0, 10);

        const players = new Map();
        players.set(safeId, {
            youthId: safeId,
            actorKey: actorKey ? String(actorKey) : `m_${Math.abs(safeId)}`,
            actorType: actorType === 'guest' ? 'guest' : 'member',
            displayName: safeDisplay,
            firstName: safeFirst,
            lanternLevel: safeLantern,
            colorIndex: 0,
            x: SPAWN_SLOTS[0][0],
            z: SPAWN_SLOTS[0][1],
            rotY: 0,
            pulseActive: false,
            lastPoseBroadcastAt: 0,
            joinedAt: now
        });

        const room = {
            code,
            hostYouthId: safeId,
            status: 'lobby',
            chapterSession: cleanChapterSession,
            publicBuildersMode: Boolean(publicBuildersMode),
            maxPlayers: MAX_PLAYERS_PER_ROOM,
            mapSeed: cleanChapterSession === 8
                ? `coop-ch8-${cleanDate}-${code}`
                : `coop-${cleanDate}-${code}`,
            durationSec: cleanChapterSession === 8 ? 180 : MISSION_DURATION_SEC,
            createdAt: now,
            lastActivityAt: now,
            startedAt: null,
            finishedAt: null,
            allRescued: false,
            participantCountAtStart: 1,
            sanctuaryRescuedCredited: false,
            beaconsLit: [false, false, false],
            travelers: createInitialTravelers(),
            rescuedCount: 0,
            armorCollected: cleanChapterSession === 8 ? Array(TOTAL_ARMOR_PIECES).fill(false) : [],
            arrowsDeflected: 0,
            callouts: [],
            players,
            finishedBy: new Map(),
            subscribers: new Map()
        };

        rooms.set(code, room);
        return {
            ok: true,
            status: 201,
            code,
            room: serializeRoom(room)
        };
    }

    function joinRoom({ code: rawCode, youthId, displayName, firstName, lanternLevel, actorKey = null, actorType = 'member' }) {
        const now = nowFn();
        pruneExpired(now);

        const code = normalizeRoomCode(rawCode);
        if (!code || !rooms.has(code)) {
            return {
                ok: false,
                status: 404,
                code: 'ROOM_NOT_FOUND',
                error: 'Room code not found. Double-check the 4-letter code with your host.'
            };
        }

        const room = rooms.get(code);
        const safeId = Number(youthId);

        // Idempotent if already in the room
        if (room.players.has(safeId)) {
            room.lastActivityAt = now;
            return {
                ok: true,
                status: 200,
                alreadyJoined: true,
                room: serializeRoom(room)
            };
        }

        if (room.status !== 'lobby') {
            return {
                ok: false,
                status: 409,
                code: 'ROOM_NOT_IN_LOBBY',
                error: room.status === 'running'
                    ? 'That Fire Circle rescue is already underway.'
                    : 'That Co-Op room has already finished.'
            };
        }

        if (room.players.size >= room.maxPlayers) {
            return {
                ok: false,
                status: 409,
                code: 'ROOM_FULL',
                error: `This Fire Circle room is full (max ${room.maxPlayers} players).`
            };
        }

        removeFromOtherLobbies(safeId, code);

        const safeDisplay = sanitizeDisplayName(displayName);
        const safeFirst = firstName ? sanitizeFirstName(firstName) : sanitizeFirstName(safeDisplay);
        const safeLantern = Math.max(1, Math.min(5, Math.floor(Number(lanternLevel) || 1)));
        const colorIndex = pickColorIndex(room.players);
        const slot = SPAWN_SLOTS[colorIndex % SPAWN_SLOTS.length];

        room.players.set(safeId, {
            youthId: safeId,
            actorKey: actorKey ? String(actorKey) : `m_${Math.abs(safeId)}`,
            actorType: actorType === 'guest' ? 'guest' : 'member',
            displayName: safeDisplay,
            firstName: safeFirst,
            lanternLevel: safeLantern,
            colorIndex,
            x: slot[0],
            z: slot[1],
            rotY: 0,
            pulseActive: false,
            lastPoseBroadcastAt: 0,
            joinedAt: now
        });
        room.lastActivityAt = now;

        const snapshot = serializeRoom(room);
        broadcast(room, 'room_state', snapshot);

        return {
            ok: true,
            status: 200,
            alreadyJoined: false,
            room: snapshot
        };
    }

    function leaveRoom({ code: rawCode, youthId }) {
        const now = nowFn();
        const code = normalizeRoomCode(rawCode);
        if (!code || !rooms.has(code)) {
            return {
                ok: false,
                status: 404,
                code: 'ROOM_NOT_FOUND',
                error: 'Room not found.'
            };
        }

        const room = rooms.get(code);
        const safeId = Number(youthId);
        const existed = room.players.delete(safeId);
        closePlayerStream(room, safeId);
        syncRateBuckets.delete(`${code}:${safeId}`);

        // Release any travelers carried by a player leaving mid-mission so teammates can rescue them
        const droppedIndices = [];
        if (room.status === 'running') {
            for (let i = 0; i < room.travelers.length; i += 1) {
                const tr = room.travelers[i];
                if (tr.status === 'carried' && Number(tr.carrierId) === safeId) {
                    tr.status = 'lost';
                    tr.carrierId = null;
                    droppedIndices.push(tr.index);
                }
            }
        }

        if (room.players.size === 0) {
            closeAllRoomStreams(room);
            clearRateBucketsForRoom(code);
            rooms.delete(code);
            return {
                ok: true,
                status: 200,
                left: existed,
                roomDeleted: true,
                room: null
            };
        }

        if (Number(room.hostYouthId) === safeId) {
            const nextHost = Array.from(room.players.values())
                .sort((a, b) => a.joinedAt - b.joinedAt)[0];
            if (nextHost) {
                room.hostYouthId = nextHost.youthId;
            }
        }
        room.lastActivityAt = now;

        if (droppedIndices.length > 0) {
            broadcast(room, 'world_event', {
                type: 'traveler_dropped',
                indices: droppedIndices,
                travelers: cloneTravelers(room)
            });
        }

        const snapshot = serializeRoom(room);
        broadcast(room, 'room_state', snapshot);

        return {
            ok: true,
            status: 200,
            left: existed,
            roomDeleted: false,
            room: snapshot
        };
    }

    function startRoom({ code: rawCode, youthId }) {
        const now = nowFn();
        pruneExpired(now);

        const code = normalizeRoomCode(rawCode);
        if (!code || !rooms.has(code)) {
            return {
                ok: false,
                status: 404,
                code: 'ROOM_NOT_FOUND',
                error: 'Room not found.'
            };
        }

        const room = rooms.get(code);
        const safeId = Number(youthId);

        if (!room.players.has(safeId)) {
            return {
                ok: false,
                status: 403,
                code: 'NOT_ROOM_MEMBER',
                error: 'You must join this room first.'
            };
        }

        if (Number(room.hostYouthId) !== safeId) {
            return {
                ok: false,
                status: 403,
                code: 'HOST_ONLY',
                error: 'Only the room host can start the Co-Op rescue.'
            };
        }

        if (room.status !== 'lobby') {
            return {
                ok: false,
                status: 409,
                code: 'ROOM_ALREADY_STARTED',
                error: 'This Co-Op mission has already started.'
            };
        }

        if (room.players.size < 1) {
            return {
                ok: false,
                status: 400,
                code: 'NO_PLAYERS',
                error: 'At least 1 player is required to start.'
            };
        }

        room.status = 'running';
        room.startedAt = now;
        room.finishedAt = null;
        room.allRescued = false;
        room.durationSec = room.chapterSession === 8 ? 180 : MISSION_DURATION_SEC;
        room.participantCountAtStart = room.players.size;
        room.sanctuaryRescuedCredited = false;
        room.beaconsLit = [false, false, false];
        room.travelers = createInitialTravelers();
        room.rescuedCount = 0;
        room.armorCollected = room.chapterSession === 8 ? Array(TOTAL_ARMOR_PIECES).fill(false) : [];
        room.arrowsDeflected = 0;
        room.finishedBy.clear();
        room.lastActivityAt = now;

        for (const player of room.players.values()) {
            const slot = SPAWN_SLOTS[player.colorIndex % SPAWN_SLOTS.length];
            player.x = slot[0];
            player.z = slot[1];
            player.rotY = 0;
            player.pulseActive = false;
        }

        const snapshot = serializeRoom(room);
        broadcast(room, 'mission_start', snapshot);

        return {
            ok: true,
            status: 200,
            room: snapshot
        };
    }

    function attachStream({ code: rawCode, youthId, req, res }) {
        const now = nowFn();
        pruneExpired(now);

        const code = normalizeRoomCode(rawCode);
        if (!code || !rooms.has(code)) {
            return {
                ok: false,
                status: 404,
                code: 'ROOM_NOT_FOUND',
                error: 'Room not found.'
            };
        }

        const room = rooms.get(code);
        const safeId = Number(youthId);
        if (!room.players.has(safeId)) {
            return {
                ok: false,
                status: 403,
                code: 'NOT_ROOM_MEMBER',
                error: 'Join this Co-Op room before opening its live stream.'
            };
        }

        // Replace any previous stale stream for this player in this room
        closePlayerStream(room, safeId);

        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (typeof res.flushHeaders === 'function') {
            res.flushHeaders();
        }

        room.subscribers.set(safeId, res);
        room.lastActivityAt = now;

        // Immediately push current room snapshot
        writeSseFrame(res, 'room_state', serializeRoom(room));

        let cleaned = false;
        const cleanup = () => {
            if (cleaned) return;
            cleaned = true;
            if (room.subscribers.get(safeId) === res) {
                room.subscribers.delete(safeId);
            }
            safeEndStream(res);
        };

        if (req && typeof req.once === 'function') {
            req.once('close', cleanup);
        }
        if (res && typeof res.once === 'function') {
            res.once('close', cleanup);
            res.once('error', cleanup);
        }

        return { ok: true, cleanup };
    }

    function checkSyncRateLimit(code, youthId, now) {
        const key = `${code}:${youthId}`;
        let bucket = syncRateBuckets.get(key);
        if (!bucket || now - bucket.windowStart >= SYNC_RATE_WINDOW_MS) {
            bucket = { windowStart: now, count: 0 };
            syncRateBuckets.set(key, bucket);
        }
        bucket.count += 1;
        return bucket.count <= SYNC_MAX_CALLS_PER_WINDOW;
    }

    function syncRoom({ code: rawCode, youthId, x, z, rotY, pulseActive, action }) {
        const now = nowFn();
        const code = normalizeRoomCode(rawCode);
        if (!code || !rooms.has(code)) {
            return {
                ok: false,
                status: 404,
                code: 'ROOM_NOT_FOUND',
                error: 'Room not found.'
            };
        }

        const room = rooms.get(code);
        const safeId = Number(youthId);
        const player = room.players.get(safeId);
        if (!player) {
            return {
                ok: false,
                status: 403,
                code: 'NOT_ROOM_MEMBER',
                error: 'You are not a member of this Co-Op room.'
            };
        }

        if (!checkSyncRateLimit(code, safeId, now)) {
            return {
                ok: false,
                status: 429,
                code: 'RATE_LIMITED',
                error: 'Sync rate limit reached — slowing down updates.'
            };
        }

        if (room.status !== 'running') {
            return {
                ok: false,
                status: 409,
                code: 'ROOM_NOT_RUNNING',
                error: 'Co-Op mission is not currently running.',
                room: serializeRoom(room)
            };
        }

        room.lastActivityAt = now;

        // Validate & clamp pose coordinates to arena bounds
        let poseUpdated = false;
        if (x !== undefined) {
            player.x = clampFinite(x, -ARENA_BOUND, ARENA_BOUND, player.x);
            poseUpdated = true;
        }
        if (z !== undefined) {
            player.z = clampFinite(z, -ARENA_BOUND, ARENA_BOUND, player.z);
            poseUpdated = true;
        }
        if (rotY !== undefined) {
            player.rotY = clampFinite(rotY, -100, 100, player.rotY);
            poseUpdated = true;
        }
        const pulsed = Boolean(pulseActive);
        player.pulseActive = pulsed;

        if (poseUpdated || pulsed) {
            const elapsed = now - (player.lastPoseBroadcastAt || 0);
            if (pulsed || elapsed >= POSE_BROADCAST_MIN_INTERVAL_MS) {
                player.lastPoseBroadcastAt = now;
                broadcast(
                    room,
                    'player_pose',
                    {
                        youthId: safeId,
                        displayName: player.displayName,
                        firstName: player.firstName,
                        colorIndex: player.colorIndex,
                        x: player.x,
                        z: player.z,
                        rotY: player.rotY,
                        pulseActive: pulsed
                    },
                    { excludeYouthId: safeId }
                );
            }
        }

        let applied = false;
        let actionResult = null;

        if (action !== undefined && action !== null) {
            if (typeof action !== 'object' || Array.isArray(action)) {
                return {
                    ok: false,
                    status: 400,
                    code: 'INVALID_ACTION',
                    error: 'Action must be an object.'
                };
            }

            const actionType = String(action.type || '').trim();

            if (actionType === 'light_beacon') {
                const rawIdx = action.index !== undefined ? action.index : action.beaconIndex;
                const idx = Number(rawIdx);
                if (!Number.isInteger(idx) || idx < 0 || idx >= TOTAL_BEACONS) {
                    return {
                        ok: false,
                        status: 400,
                        code: 'INVALID_BEACON_INDEX',
                        error: `Beacon index must be an integer between 0 and ${TOTAL_BEACONS - 1}.`
                    };
                }
                if (!room.beaconsLit[idx]) {
                    room.beaconsLit[idx] = true;
                    applied = true;
                    const beaconsLitCount = room.beaconsLit.filter(Boolean).length;
                    actionResult = { type: 'light_beacon', index: idx, applied: true, beaconsLitCount };
                    broadcast(room, 'world_event', {
                        type: 'beacon_lit',
                        index: idx,
                        byYouthId: safeId,
                        byName: player.firstName,
                        beaconsLit: [...room.beaconsLit],
                        beaconsLitCount
                    });
                } else {
                    actionResult = {
                        type: 'light_beacon',
                        index: idx,
                        applied: false,
                        reason: 'already_lit',
                        beaconsLitCount: room.beaconsLit.filter(Boolean).length
                    };
                }
            } else if (actionType === 'pickup_traveler') {
                const rawIdx = action.index !== undefined ? action.index : action.travelerIndex;
                const idx = Number(rawIdx);
                if (!Number.isInteger(idx) || idx < 0 || idx >= TOTAL_TRAVELERS) {
                    return {
                        ok: false,
                        status: 400,
                        code: 'INVALID_TRAVELER_INDEX',
                        error: `Traveler index must be an integer between 0 and ${TOTAL_TRAVELERS - 1}.`
                    };
                }
                const traveler = room.travelers[idx];
                if (traveler && traveler.status === 'lost') {
                    traveler.status = 'carried';
                    traveler.carrierId = safeId;
                    applied = true;
                    actionResult = { type: 'pickup_traveler', index: idx, applied: true, carrierId: safeId };
                    broadcast(room, 'world_event', {
                        type: 'traveler_picked',
                        index: idx,
                        carrierId: safeId,
                        carrierName: player.firstName,
                        travelers: cloneTravelers(room)
                    });
                } else {
                    actionResult = {
                        type: 'pickup_traveler',
                        index: idx,
                        applied: false,
                        status: traveler ? traveler.status : 'unknown',
                        carrierId: traveler ? traveler.carrierId : null
                    };
                }
            } else if (actionType === 'deliver_travelers') {
                const deliveredIndices = [];
                for (let i = 0; i < room.travelers.length; i += 1) {
                    const tr = room.travelers[i];
                    if (tr.status === 'carried' && Number(tr.carrierId) === safeId) {
                        tr.status = 'rescued';
                        tr.carrierId = null;
                        deliveredIndices.push(tr.index);
                    }
                }
                room.rescuedCount = room.travelers.filter((t) => t.status === 'rescued').length;
                if (deliveredIndices.length > 0) {
                    applied = true;
                    actionResult = {
                        type: 'deliver_travelers',
                        applied: true,
                        deliveredIndices,
                        deliveredCount: deliveredIndices.length,
                        rescuedCount: room.rescuedCount
                    };
                    broadcast(room, 'world_event', {
                        type: 'travelers_delivered',
                        indices: deliveredIndices,
                        deliveredCount: deliveredIndices.length,
                        byYouthId: safeId,
                        byName: player.firstName,
                        rescuedCount: room.rescuedCount,
                        travelers: cloneTravelers(room)
                    });
                    if (room.rescuedCount >= TOTAL_TRAVELERS) {
                        room.status = 'finished';
                        room.finishedAt = now;
                        room.allRescued = true;
                        broadcast(room, 'mission_complete', {
                            allRescued: true,
                            rescuedCount: room.rescuedCount,
                            beaconsLitCount: room.beaconsLit.filter(Boolean).length,
                            room: serializeRoom(room)
                        });
                    }
                } else {
                    actionResult = {
                        type: 'deliver_travelers',
                        applied: false,
                        deliveredCount: 0,
                        rescuedCount: room.rescuedCount
                    };
                }
            } else if (actionType === 'collect_armor' && room.chapterSession === 8) {
                const rawIdx = action.index !== undefined ? action.index : action.armorIndex;
                const idx = Number(rawIdx);
                if (!Number.isInteger(idx) || idx < 0 || idx >= TOTAL_ARMOR_PIECES) {
                    return {
                        ok: false,
                        status: 400,
                        code: 'INVALID_ARMOR_INDEX',
                        error: `Armor index must be an integer between 0 and ${TOTAL_ARMOR_PIECES - 1}.`
                    };
                }
                if (!Array.isArray(room.armorCollected) || room.armorCollected.length !== TOTAL_ARMOR_PIECES) {
                    room.armorCollected = Array(TOTAL_ARMOR_PIECES).fill(false);
                }
                if (!room.armorCollected[idx]) {
                    room.armorCollected[idx] = true;
                    applied = true;
                    const armorCollectedCount = room.armorCollected.filter(Boolean).length;
                    actionResult = { type: 'collect_armor', index: idx, applied: true, armorCollectedCount };
                    broadcast(room, 'world_event', {
                        type: 'armor_collected',
                        index: idx,
                        byYouthId: safeId,
                        byName: player.firstName,
                        armorCollected: [...room.armorCollected],
                        armorCollectedCount
                    });
                    if (armorCollectedCount >= TOTAL_ARMOR_PIECES) {
                        room.status = 'finished';
                        room.finishedAt = now;
                        room.allRescued = true;
                        broadcast(room, 'mission_complete', {
                            chapterSession: 8,
                            allRescued: true,
                            armorCollectedCount,
                            arrowsDeflected: room.arrowsDeflected,
                            room: serializeRoom(room)
                        });
                    }
                } else {
                    actionResult = {
                        type: 'collect_armor',
                        index: idx,
                        applied: false,
                        reason: 'already_collected',
                        armorCollectedCount: room.armorCollected.filter(Boolean).length
                    };
                }
            } else if (actionType === 'shield_pulse' && room.chapterSession === 8) {
                const deflectedRaw = Number(action.deflectedCount);
                const deflected = Number.isInteger(deflectedRaw)
                    ? Math.max(0, Math.min(12, deflectedRaw))
                    : 0;
                room.arrowsDeflected = (Number(room.arrowsDeflected) || 0) + deflected;
                applied = true;
                actionResult = {
                    type: 'shield_pulse',
                    applied: true,
                    deflectedCount: deflected,
                    arrowsDeflected: room.arrowsDeflected
                };
                broadcast(room, 'world_event', {
                    type: 'shield_pulse',
                    byYouthId: safeId,
                    byName: player.firstName,
                    colorIndex: player.colorIndex,
                    x: player.x,
                    z: player.z,
                    deflectedCount: deflected,
                    arrowsDeflected: room.arrowsDeflected
                });
            } else {
                return {
                    ok: false,
                    status: 400,
                    code: 'UNKNOWN_ACTION',
                    error: 'Unsupported Co-Op action type.'
                };
            }
        }

        return {
            ok: true,
            status: 200,
            applied,
            actionResult,
            room: serializeRoom(room)
        };
    }

    function getRoomForFinish({ code: rawCode, youthId }) {
        const now = nowFn();
        const code = normalizeRoomCode(rawCode);
        if (!code || !rooms.has(code)) {
            return {
                ok: false,
                status: 404,
                code: 'ROOM_NOT_FOUND',
                error: 'Room not found.'
            };
        }

        const room = rooms.get(code);
        const safeId = Number(youthId);
        if (!room.players.has(safeId) && !room.finishedBy.has(safeId)) {
            return {
                ok: false,
                status: 403,
                code: 'NOT_ROOM_MEMBER',
                error: 'You are not a member of this Co-Op room.'
            };
        }

        if (room.status === 'lobby') {
            return {
                ok: false,
                status: 409,
                code: 'ROOM_NOT_STARTED',
                error: 'This Co-Op mission has not started yet.'
            };
        }

        room.lastActivityAt = now;

        if (room.finishedBy.has(safeId)) {
            return {
                ok: true,
                status: 200,
                alreadyFinalized: true,
                cachedResponse: room.finishedBy.get(safeId),
                room
            };
        }

        return {
            ok: true,
            status: 200,
            alreadyFinalized: false,
            room
        };
    }

    function markRoomFinished(room) {
        if (!room) return;
        const now = nowFn();
        if (room.status === 'running') {
            room.status = 'finished';
            room.finishedAt = now;
            room.rescuedCount = room.travelers.filter((t) => t.status === 'rescued').length;
            room.allRescued = room.rescuedCount >= TOTAL_TRAVELERS;
            broadcast(room, 'mission_complete', {
                allRescued: room.allRescued,
                rescuedCount: room.rescuedCount,
                beaconsLitCount: room.beaconsLit.filter(Boolean).length,
                room: serializeRoom(room)
            });
        }
        room.lastActivityAt = now;
    }

    function sendPublicCallout({ code: rawCode, youthId, calloutKey }) {
        const now = nowFn();
        const code = normalizeRoomCode(rawCode);
        if (!code || !rooms.has(code)) {
            return { ok: false, status: 404, code: 'ROOM_NOT_FOUND', error: 'Room not found.' };
        }
        const room = rooms.get(code);
        const safeId = Number(youthId);
        const player = room.players.get(safeId);
        if (!player) {
            return { ok: false, status: 403, code: 'NOT_ROOM_MEMBER', error: 'Join the room first.' };
        }
        const key = String(calloutKey || '').trim();
        if (!Object.prototype.hasOwnProperty.call(PUBLIC_COOP_CALLOUTS, key)) {
            return { ok: false, status: 400, code: 'INVALID_CALLOUT', error: 'Please choose a preset team callout.' };
        }
        room.lastActivityAt = now;
        const entry = {
            actorKey: String(player.actorKey || `p_${Math.abs(safeId)}`),
            displayName: derivePublicSafeName(player.firstName || player.displayName, player.actorType === 'guest' ? 'Guest' : 'Friend'),
            calloutKey: key,
            label: PUBLIC_COOP_CALLOUTS[key],
            at: now
        };
        if (!Array.isArray(room.callouts)) room.callouts = [];
        room.callouts.push(entry);
        if (room.callouts.length > 24) room.callouts.shift();
        broadcast(room, 'callout', entry);
        return {
            ok: true,
            status: 200,
            callout: entry,
            room: serializePublicRoom(room)
        };
    }

    function getRoom(rawCode) {
        const code = normalizeRoomCode(rawCode);
        return code ? (rooms.get(code) || null) : null;
    }

    function sendHeartbeats() {
        if (destroyed) return;
        for (const room of rooms.values()) {
            if (!room.subscribers || room.subscribers.size === 0) continue;
            const stale = [];
            for (const [subId, res] of room.subscribers.entries()) {
                if (!writeSsePing(res)) {
                    stale.push(subId);
                }
            }
            for (const id of stale) {
                const res = room.subscribers.get(id);
                room.subscribers.delete(id);
                safeEndStream(res);
            }
        }
    }

    const heartbeatInterval = setInterval(sendHeartbeats, heartbeatMs);
    if (typeof heartbeatInterval.unref === 'function') {
        heartbeatInterval.unref();
    }

    const cleanupInterval = setInterval(() => {
        if (!destroyed) pruneExpired(nowFn());
    }, CLEANUP_INTERVAL_MS);
    if (typeof cleanupInterval.unref === 'function') {
        cleanupInterval.unref();
    }

    function destroy() {
        if (destroyed) return;
        destroyed = true;
        clearInterval(heartbeatInterval);
        clearInterval(cleanupInterval);
        for (const room of rooms.values()) {
            closeAllRoomStreams(room);
        }
        rooms.clear();
        presenceMap.clear();
        syncRateBuckets.clear();
    }

    return {
        updatePresence,
        removePresence,
        createRoom,
        joinRoom,
        leaveRoom,
        startRoom,
        attachStream,
        syncRoom,
        sendPublicCallout,
        getRoom,
        getRoomForFinish,
        markRoomFinished,
        serializeRoom,
        serializePublicRoom,
        pruneExpired,
        destroy,
        getStats() {
            return {
                activeRooms: rooms.size,
                onlinePresenceCount: presenceMap.size
            };
        }
    };
}

module.exports = {
    ROOM_CODE_ALPHABET,
    ROOM_CODE_LENGTH,
    ROOM_CODE_REGEX,
    MAX_ACTIVE_ROOMS,
    MAX_PLAYERS_PER_ROOM,
    ROOM_IDLE_TTL_MS,
    PRESENCE_TTL_MS,
    MAX_PRESENCE_VISITORS,
    SSE_HEARTBEAT_INTERVAL_MS,
    MISSION_DURATION_SEC,
    TOTAL_BEACONS,
    TOTAL_TRAVELERS,
    TOTAL_ARMOR_PIECES,
    SUPPORTED_COOP_CHAPTER_SESSIONS,
    PUBLIC_COOP_CALLOUTS,
    normalizeRoomCode,
    serializeRoom,
    serializePublicRoom,
    createEmberHavenCoopManager
};
