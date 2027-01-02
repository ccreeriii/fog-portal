'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { importFromUrl, convertTextToChordPro, cleanWorshipText } = require('../lib/worship-chord-importer');

const VALID_SLOTS = Object.freeze({
    main: 'local_audio_path',
    vocals: 'stem_vocals_path',
    drums: 'stem_drums_path',
    bass: 'stem_bass_path',
    guitar: 'stem_guitar_path',
    piano: 'stem_piano_path',
    other: 'stem_other_path',
    click: 'stem_click_path',
    cue: 'stem_cue_path'
});

function normalizeMediaSlot(rawSlot) {
    const clean = String(rawSlot || '').trim().toLowerCase();
    if (clean === 'cues') return 'cue';
    return clean;
}

const ALLOWED_AUDIO_EXTS = new Set(['.mp3', '.wav', '.m4a', '.ogg', '.aac', '.flac', '.webm']);
const SETLIST_CATEGORIES = new Set(['Worship / GIG', 'Hataw', 'Holy Mass / Choir', 'Practice / Other']);
const SONG_CATEGORIES = new Set(['Worship', 'Hataw', 'Holy Mass', 'Other']);
const VALID_REGION_MODES = new Set(['continue', 'repeat_once', 'repeat', 'skip', 'pause']);
const LIVE_ROOM_IDLE_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

function normalizeSetlistCategory(val) {
    const clean = String(val || '').trim();
    return SETLIST_CATEGORIES.has(clean) ? clean : 'Worship / GIG';
}

function normalizeSongCategory(val) {
    const clean = String(val || '').trim();
    return SONG_CATEGORIES.has(clean) ? clean : 'Worship';
}

function parseSyncTimings(raw) {
    if (raw == null || raw === '') return [];
    let arr = raw;
    if (typeof raw === 'string') {
        try { arr = JSON.parse(raw); } catch (_) { return []; }
    }
    if (!Array.isArray(arr)) return [];
    const byLine = new Map();
    for (const item of arr) {
        if (!item || typeof item !== 'object') continue;
        const lineIdx = Number(item.lineIdx);
        const time = Number(item.time);
        if (!Number.isInteger(lineIdx) || lineIdx < 0 || lineIdx > 5000) continue;
        if (!Number.isFinite(time) || time < 0 || time > 7200) continue;
        byLine.set(lineIdx, Math.round(time * 100) / 100);
    }
    return Array.from(byLine.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([lineIdx, time]) => ({ lineIdx, time }));
}

function parseAudioRegions(raw) {
    if (raw == null || raw === '') return [];
    let arr = raw;
    if (typeof raw === 'string') {
        try { arr = JSON.parse(raw); } catch (_) { return []; }
    }
    if (!Array.isArray(arr)) return [];
    const cleaned = [];
    const seenIds = new Set();
    for (let i = 0; i < arr.length && cleaned.length < 64; i++) {
        const item = arr[i];
        if (!item || typeof item !== 'object') continue;
        const name = String(item.name || '').trim().slice(0, 60);
        if (!name) continue;
        const start = Number(item.start);
        if (!Number.isFinite(start) || start < 0 || start > 7200) continue;
        const rawEnd = item.end !== undefined && item.end !== null ? Number(item.end) : start;
        const end = (Number.isFinite(rawEnd) && rawEnd >= start && rawEnd <= 7200) ? rawEnd : start;
        let id = String(item.id || `reg_${i + 1}`).trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
        if (!id || seenIds.has(id)) id = `reg_${i + 1}_${cleaned.length}`;
        seenIds.add(id);
        const rawColor = String(item.color || '').trim();
        const color = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : '#3B82F6';
        const mode = VALID_REGION_MODES.has(String(item.mode || '').trim()) ? String(item.mode).trim() : 'continue';
        cleaned.push({
            id,
            name,
            start: Math.round(start * 100) / 100,
            end: Math.round(end * 100) / 100,
            color,
            mode
        });
    }
    return cleaned.sort((a, b) => a.start - b.start);
}

function normalizeScrollSpeed(val) {
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0) return 1.0;
    return Math.round(Math.max(0.3, Math.min(3.0, num)) * 100) / 100;
}

function normalizeSyncOffset(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return 0;
    return Math.round(Math.max(-5.0, Math.min(5.0, num)) * 100) / 100;
}

function sanitizeLiveQueue(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    for (let i = 0; i < raw.length && out.length < 50; i++) {
        const it = raw[i];
        if (!it || typeof it !== 'object') continue;
        const songId = Number(it.songId);
        if (!Number.isInteger(songId) || songId <= 0) continue;
        out.push({
            songId,
            title: String(it.title || '').trim().slice(0, 140),
            overrideKey: String(it.overrideKey || '').trim().slice(0, 16),
            slotLabel: String(it.slotLabel || '').trim().slice(0, 40)
        });
    }
    return out;
}

function sanitizeRegionModes(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    const keys = Object.keys(raw).slice(0, 64);
    for (const k of keys) {
        const cleanKey = String(k).trim().slice(0, 40);
        const mode = String(raw[k] || '').trim();
        if (cleanKey && VALID_REGION_MODES.has(mode)) {
            out[cleanKey] = mode;
        }
    }
    return out;
}

function mountWorshipHubV2Routes(app, deps) {
    const {
        db,
        requireAuth,
        authorizationHasPermission,
        isStrongAdmin,
        getCanonicalAuditActor,
        getCanonicalDisplayActor,
        getManilaTime,
        logActivity,
        pushToUser,
        cron,
        worshipMediaDir
    } = deps;

    fs.mkdirSync(worshipMediaDir, { recursive: true });

    const dbAll = (sql, params = []) => new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
    });
    const dbGet = (sql, params = []) => new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || null)));
    });
    const dbRun = (sql, params = []) => new Promise((resolve, reject) => {
        db.run(sql, params, function(err) {
            if (err) return reject(err);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });

    const safeAlter = (sql) => dbRun(sql).catch(() => {});

    async function ensureSchema() {
        await dbRun(`CREATE TABLE IF NOT EXISTS songs (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, artist TEXT, song_key TEXT, bpm TEXT, audio_url TEXT, youtube_url TEXT, chord_chart_url TEXT, created_at DATETIME)`);
        await dbRun(`CREATE TABLE IF NOT EXISTS setlists (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, scheduled_date TEXT, created_at DATETIME)`);
        await dbRun(`CREATE TABLE IF NOT EXISTS setlist_songs (id INTEGER PRIMARY KEY AUTOINCREMENT, setlist_id INTEGER, song_id INTEGER, sort_order INTEGER, UNIQUE(setlist_id, song_id))`);

        // Tier 2, 3, V2.2, V2.3 & V2.4 (8-Track Mixer) Song columns
        const songCols = [
            'chordpro TEXT',
            'time_signature TEXT',
            'arrangement_notes TEXT',
            'tags TEXT',
            'category TEXT',
            'sync_timings TEXT',
            'audio_regions TEXT',
            'scroll_speed REAL',
            'sync_offset REAL',
            'local_audio_path TEXT',
            'stem_vocals_path TEXT',
            'stem_drums_path TEXT',
            'stem_bass_path TEXT',
            'stem_guitar_path TEXT',
            'stem_piano_path TEXT',
            'stem_other_path TEXT',
            'stem_click_path TEXT',
            'stem_cue_path TEXT',
            'updated_by TEXT',
            'updated_at DATETIME'
        ];
        for (const col of songCols) await safeAlter(`ALTER TABLE songs ADD COLUMN ${col}`);

        // Tier 1 & V2.2 Setlist / Lineup columns
        const setlistCols = [
            'category TEXT',
            'service_time TEXT',
            'rehearsal_date TEXT',
            'rehearsal_time TEXT',
            'venue TEXT',
            'theme TEXT',
            'notes TEXT',
            'status TEXT',
            'reminder_3d_sent INTEGER DEFAULT 0',
            'reminder_1d_sent INTEGER DEFAULT 0',
            'reminder_2h_sent INTEGER DEFAULT 0',
            'created_by TEXT'
        ];
        for (const col of setlistCols) await safeAlter(`ALTER TABLE setlists ADD COLUMN ${col}`);

        // Per-setlist song overrides & slot labels
        const ssCols = [
            'override_key TEXT',
            'slot_label TEXT',
            'notes TEXT',
            'worship_leader_id INTEGER'
        ];
        for (const col of ssCols) await safeAlter(`ALTER TABLE setlist_songs ADD COLUMN ${col}`);

        // Tier 1 Lineup Role Assignments
        await dbRun(`CREATE TABLE IF NOT EXISTS worship_lineup_assignments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            setlist_id INTEGER NOT NULL,
            youth_id INTEGER NOT NULL,
            role_group TEXT NOT NULL DEFAULT 'Band',
            role_name TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'Pending',
            decline_reason TEXT,
            responded_at DATETIME,
            assigned_by TEXT,
            created_at DATETIME,
            UNIQUE(setlist_id, youth_id, role_name)
        )`);

        // Collaborative Lineup Rehearsal Comments
        await dbRun(`CREATE TABLE IF NOT EXISTS worship_setlist_comments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            setlist_id INTEGER NOT NULL,
            youth_id INTEGER,
            author_name TEXT,
            comment TEXT NOT NULL,
            created_at DATETIME
        )`);
    }

    const schemaReady = ensureSchema().catch((err) => console.error('[Worship V2] Schema init warning:', err.message));

    app.use('/api/worship/v2', (_req, _res, next) => {
        schemaReady.then(() => next()).catch(() => next());
    });

    function hasWorshipAccess(auth) {
        if (!auth) return false;
        if (typeof isStrongAdmin === 'function' && isStrongAdmin(auth)) return true;
        if (typeof authorizationHasPermission === 'function' && authorizationHasPermission(auth, 'access_worship')) return true;
        return false;
    }

    function canDeleteWorship(auth) {
        if (!auth) return false;
        if (typeof isStrongAdmin === 'function' && isStrongAdmin(auth)) return true;
        if (typeof authorizationHasPermission === 'function' && authorizationHasPermission(auth, 'delete_entries')) return true;
        return false;
    }

    function canOverrideLiveMd(auth) {
        if (!auth) return false;
        if (typeof isStrongAdmin === 'function' && isStrongAdmin(auth)) return true;
        if (canDeleteWorship(auth)) return true;
        if (typeof authorizationHasPermission === 'function') {
            if (authorizationHasPermission(auth, 'access_permissions')) return true;
            if (authorizationHasPermission(auth, 'access_shepherd_lead')) return true;
            if (authorizationHasPermission(auth, 'manage_ministries')) return true;
            if (authorizationHasPermission(auth, 'manage_events')) return true;
        }
        return false;
    }

    function requireWorshipAccess(req, res, next) {
        if (!hasWorshipAccess(req.auth)) {
            return res.status(403).json({ error: 'Worship Hub access permission required.' });
        }
        next();
    }

    function getActor(auth) {
        if (typeof getCanonicalDisplayActor === 'function') return getCanonicalDisplayActor(auth) || 'Worship Member';
        if (typeof getCanonicalAuditActor === 'function') return getCanonicalAuditActor(auth) || 'Worship Member';
        return (auth && (auth.username || (auth.member && auth.member.name))) || 'Worship Member';
    }

    function getAuthIdentity(auth) {
        const youthId = Number(auth && auth.youthId) || 0;
        const userId = (auth && auth.userId !== undefined && auth.userId !== null && auth.userId !== '')
            ? (Number(auth.userId) || 0)
            : 0;
        const username = String((auth && auth.username) || '').trim().toLowerCase();
        const actor = String(getActor(auth) || '').trim();
        return {
            youthId,
            userId,
            username,
            actor,
            actorLower: actor.toLowerCase()
        };
    }

    function isLiveMdCreator(roomState, auth) {
        if (!roomState || !roomState.active || !auth) return false;
        const me = getAuthIdentity(auth);
        const roomYouthId = Number(roomState.mdYouthId || roomState.hostYouthId) || 0;
        const roomUserId = Number(roomState.mdUserId) || 0;
        const roomUsername = String(roomState.mdUsername || '').trim().toLowerCase();
        const roomActor = String(roomState.mdActor || roomState.mdName || roomState.hostName || '').trim().toLowerCase();

        if (roomYouthId > 0 && me.youthId > 0) return roomYouthId === me.youthId;
        if (roomUserId > 0 && me.userId > 0) return roomUserId === me.userId;
        if (roomUsername && me.username) return roomUsername === me.username;
        if (roomActor && me.actorLower) return roomActor === me.actorLower;
        return false;
    }

    function canStopLiveMd(roomState, auth) {
        if (!roomState || !auth) return false;
        return isLiveMdCreator(roomState, auth) || canOverrideLiveMd(auth);
    }

    const liveRooms = new Map();

    function createDefaultLiveRoom(setlistId, setlistName, active, identity) {
        const id = identity || { youthId: 0, userId: 0, username: '', actor: '' };
        const actorName = id.actor || '';
        return {
            setlistId,
            setlistName: setlistName || '',
            active: Boolean(active),
            hostYouthId: id.youthId || 0,
            hostName: actorName,
            mdYouthId: id.youthId || 0,
            mdUserId: id.userId || 0,
            mdUsername: id.username || '',
            mdActor: actorName,
            mdName: actorName,
            startedAt: active ? Date.now() : null,
            stoppedBy: '',
            stoppedAt: null,
            songIndex: 0,
            songId: null,
            songTitle: '',
            overrideKey: '',
            transpose: 0,
            sectionIdx: -1,
            sectionName: '',
            activeLineIdx: -1,
            queue: [],
            armedRegionIdx: -1,
            armedRegionName: '',
            activeRegionIdx: -1,
            activeRegionName: '',
            regionModes: {},
            isPlaying: false,
            playheadSec: 0,
            scrollRatio: 0,
            autoScrollActive: false,
            scrollSpeed: 1.0,
            cueText: '',
            cueVoice: false,
            cueSeq: 0,
            cueAt: null,
            updatedAt: Date.now(),
            clients: new Set()
        };
    }

    function serializeLiveRoom(room, viewerAuth) {
        if (!room || !room.active) {
            return {
                active: false,
                setlistId: room ? room.setlistId : 0,
                viewerCount: room ? room.clients.size : 0,
                stoppedBy: (room && room.stoppedBy) || '',
                stoppedAt: (room && room.stoppedAt) || null,
                isCreator: false,
                canStop: false,
                canTakeover: Boolean(viewerAuth && canOverrideLiveMd(viewerAuth))
            };
        }
        const mdDisplay = room.mdName || room.hostName || room.mdActor || 'MD';
        return {
            active: true,
            setlistId: room.setlistId,
            setlistName: room.setlistName || '',
            hostYouthId: room.hostYouthId || 0,
            hostName: mdDisplay,
            mdName: mdDisplay,
            mdYouthId: room.mdYouthId || 0,
            mdUserId: room.mdUserId || 0,
            startedAt: room.startedAt || room.updatedAt,
            stoppedBy: '',
            stoppedAt: null,
            isCreator: viewerAuth ? isLiveMdCreator(room, viewerAuth) : false,
            canStop: viewerAuth ? canStopLiveMd(room, viewerAuth) : false,
            canTakeover: viewerAuth ? canOverrideLiveMd(viewerAuth) : false,
            songIndex: Number(room.songIndex) || 0,
            songId: room.songId ? Number(room.songId) : null,
            songTitle: room.songTitle || '',
            overrideKey: room.overrideKey || '',
            transpose: Number(room.transpose) || 0,
            sectionIdx: Number.isInteger(room.sectionIdx) ? room.sectionIdx : -1,
            sectionName: room.sectionName || '',
            activeLineIdx: Number.isInteger(room.activeLineIdx) ? room.activeLineIdx : -1,
            queue: Array.isArray(room.queue) ? room.queue : [],
            armedRegionIdx: Number.isInteger(room.armedRegionIdx) ? room.armedRegionIdx : -1,
            armedRegionName: room.armedRegionName || '',
            activeRegionIdx: Number.isInteger(room.activeRegionIdx) ? room.activeRegionIdx : -1,
            activeRegionName: room.activeRegionName || '',
            regionModes: (room.regionModes && typeof room.regionModes === 'object') ? room.regionModes : {},
            isPlaying: Boolean(room.isPlaying),
            playheadSec: Number.isFinite(Number(room.playheadSec)) ? Number(room.playheadSec) : 0,
            scrollRatio: Number.isFinite(Number(room.scrollRatio)) ? Number(room.scrollRatio) : 0,
            autoScrollActive: Boolean(room.autoScrollActive),
            scrollSpeed: normalizeScrollSpeed(room.scrollSpeed),
            cueText: room.cueText || '',
            cueVoice: Boolean(room.cueVoice),
            cueSeq: Number(room.cueSeq) || 0,
            cueAt: room.cueAt || null,
            viewerCount: room.clients.size,
            updatedAt: room.updatedAt
        };
    }

    function sendSseEvent(res, eventName, payload) {
        try {
            res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
            if (typeof res.flush === 'function') res.flush();
        } catch (_) {}
    }

    function broadcastLiveRoom(room) {
        if (!room) return;
        for (const client of Array.from(room.clients)) {
            if (client.res.writableEnded || client.res.destroyed) {
                room.clients.delete(client);
                continue;
            }
            sendSseEvent(client.res, 'state', serializeLiveRoom(room, client.auth || null));
        }
    }

    function pruneIdleLiveRooms() {
        const now = Date.now();
        for (const [key, room] of liveRooms.entries()) {
            if (now - (room.updatedAt || 0) > LIVE_ROOM_IDLE_TTL_MS) {
                room.active = false;
                room.stoppedBy = 'System (Idle Timeout)';
                room.stoppedAt = now;
                broadcastLiveRoom(room);
                for (const client of Array.from(room.clients)) {
                    try { client.res.end(); } catch (_) {}
                }
                room.clients.clear();
                liveRooms.delete(key);
            }
        }
    }

    function getActiveSessionsForViewer(viewerAuth) {
        pruneIdleLiveRooms();
        const sessions = [];
        for (const room of liveRooms.values()) {
            if (room.active) sessions.push(serializeLiveRoom(room, viewerAuth));
        }
        sessions.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        return sessions;
    }

    function stopLiveRoomInternal(setlistId, auth) {
        const key = String(setlistId);
        const existing = liveRooms.get(key);
        const actor = getActor(auth);
        if (!existing || !existing.active) {
            return {
                ok: true,
                alreadyInactive: true,
                stoppedBy: actor,
                state: {
                    active: false,
                    setlistId,
                    viewerCount: existing ? existing.clients.size : 0,
                    stoppedBy: (existing && existing.stoppedBy) || '',
                    stoppedAt: (existing && existing.stoppedAt) || null,
                    isCreator: false,
                    canStop: false,
                    canTakeover: canOverrideLiveMd(auth)
                }
            };
        }
        if (!canStopLiveMd(existing, auth)) {
            return {
                ok: false,
                status: 403,
                error: 'Only the Live MD creator or an authorized leader/admin can stop this Live MD session.'
            };
        }
        existing.active = false;
        existing.isPlaying = false;
        existing.autoScrollActive = false;
        existing.armedRegionIdx = -1;
        existing.armedRegionName = '';
        existing.activeLineIdx = -1;
        existing.stoppedBy = actor;
        existing.stoppedAt = Date.now();
        existing.updatedAt = existing.stoppedAt;
        broadcastLiveRoom(existing);
        const serialized = serializeLiveRoom(existing, auth);
        if (existing.clients.size === 0) liveRooms.delete(key);
        return {
            ok: true,
            alreadyInactive: false,
            stoppedBy: actor,
            state: serialized
        };
    }

    const livePruneInterval = setInterval(pruneIdleLiveRooms, 15 * 60 * 1000);
    if (typeof livePruneInterval.unref === 'function') livePruneInterval.unref();

    function safeDeleteFile(filename) {
        if (!filename || typeof filename !== 'string') return;
        const clean = path.basename(filename);
        const full = path.join(worshipMediaDir, clean);
        if (fs.existsSync(full)) {
            try { fs.unlinkSync(full); } catch (_) {}
        }
    }

    async function loadTeamDirectory() {
        const members = await dbAll(`SELECT id, name, profile_picture FROM youth ORDER BY name ASC`);
        const seraphsMap = new Map();

        try {
            const tables = await dbAll(`SELECT name FROM sqlite_master WHERE type='table'`);
            const tableNames = new Set(tables.map((t) => t.name));
            const candidate = ['ministry_roles', 'ministry_members', 'youth_ministries'].find((t) => tableNames.has(t));

            if (candidate && tableNames.has('ministries')) {
                const cols = await dbAll(`PRAGMA table_info(${candidate})`);
                const colNames = new Set(cols.map((c) => c.name));
                const subCol = colNames.has('sub_role') ? 'r.sub_role' : "''";
                const roleCol = colNames.has('role_level') ? 'r.role_level' : (colNames.has('role') ? 'r.role' : "''");
                if (colNames.has('youth_id') && colNames.has('ministry_id')) {
                    const rows = await dbAll(`
                        SELECT r.youth_id, m.name AS ministry_name, ${roleCol} AS role_level, ${subCol} AS sub_role
                        FROM ${candidate} r
                        JOIN ministries m ON m.id = r.ministry_id
                    `);
                    for (const row of rows) {
                        const existing = seraphsMap.get(row.youth_id) || { is_seraphs: false, ministries: [], sub_roles: [] };
                        if (row.ministry_name) {
                            existing.ministries.push(row.ministry_name);
                            if (/seraph|worship|music|band|avl|tech/i.test(row.ministry_name)) existing.is_seraphs = true;
                        }
                        if (row.sub_role) existing.sub_roles.push(row.sub_role);
                        seraphsMap.set(row.youth_id, existing);
                    }
                }
            }
        } catch (err) {
            console.warn('[Worship V2] Ministry directory lookup fallback:', err.message);
        }

        return members.map((m) => {
            const info = seraphsMap.get(m.id) || { is_seraphs: false, ministries: [], sub_roles: [] };
            return {
                id: m.id,
                name: m.name,
                profile_picture: m.profile_picture || null,
                is_seraphs: info.is_seraphs,
                ministries: [...new Set(info.ministries)],
                sub_roles: [...new Set(info.sub_roles)]
            };
        }).sort((a, b) => {
            if (a.is_seraphs !== b.is_seraphs) return a.is_seraphs ? -1 : 1;
            return (a.name || '').localeCompare(b.name || '');
        });
    }

    async function loadSongsWithUsage() {
        const rows = await dbAll(`
            SELECT s.*,
                   COUNT(ss.id) AS usage_count,
                   MAX(NULLIF(sl.scheduled_date, '')) AS last_sung_date
            FROM songs s
            LEFT JOIN setlist_songs ss ON ss.song_id = s.id
            LEFT JOIN setlists sl ON sl.id = ss.setlist_id
            GROUP BY s.id
            ORDER BY s.title ASC
        `);
        return rows.map((r) => ({
            ...r,
            category: r.category || 'Worship',
            scroll_speed: normalizeScrollSpeed(r.scroll_speed),
            sync_offset: normalizeSyncOffset(r.sync_offset),
            audio_regions: r.audio_regions || null,
            usage_count: Number(r.usage_count) || 0,
            last_sung_date: r.last_sung_date || null
        }));
    }

    async function loadEnrichedSetlists() {
        const setlists = await dbAll(`SELECT * FROM setlists ORDER BY COALESCE(NULLIF(scheduled_date, ''), '9999-99-99') DESC, id DESC`);
        const allSongs = await dbAll(`
            SELECT ss.id AS mapping_id, ss.setlist_id, ss.song_id, ss.sort_order,
                   ss.override_key, ss.slot_label, ss.notes AS setlist_notes, ss.worship_leader_id,
                   s.title, s.artist, s.song_key, s.bpm, s.time_signature, s.tags, s.category,
                   s.sync_timings, s.audio_regions, s.scroll_speed, s.sync_offset,
                   s.audio_url, s.youtube_url, s.chord_chart_url, s.chordpro, s.arrangement_notes,
                   s.local_audio_path, s.stem_vocals_path, s.stem_drums_path, s.stem_bass_path,
                   s.stem_guitar_path, s.stem_piano_path, s.stem_other_path,
                   s.stem_click_path, s.stem_cue_path
            FROM setlist_songs ss
            JOIN songs s ON s.id = ss.song_id
            ORDER BY ss.sort_order ASC, ss.id ASC
        `);
        const allAssignments = await dbAll(`
            SELECT a.*, y.name AS member_name, y.profile_picture
            FROM worship_lineup_assignments a
            LEFT JOIN youth y ON y.id = a.youth_id
            ORDER BY CASE a.role_group
                WHEN 'Worship Leader' THEN 1
                WHEN 'Vocals' THEN 2
                WHEN 'Band' THEN 3
                ELSE 4
            END, a.role_name ASC, y.name ASC
        `);
        const commentCounts = await dbAll(`SELECT setlist_id, COUNT(*) AS cnt FROM worship_setlist_comments GROUP BY setlist_id`);
        const allComments = await dbAll(`SELECT * FROM worship_setlist_comments ORDER BY created_at ASC, id ASC`);

        const songsBySetlist = new Map();
        for (const s of allSongs) {
            const list = songsBySetlist.get(s.setlist_id) || [];
            list.push(s);
            songsBySetlist.set(s.setlist_id, list);
        }

        const assignBySetlist = new Map();
        for (const a of allAssignments) {
            const list = assignBySetlist.get(a.setlist_id) || [];
            list.push(a);
            assignBySetlist.set(a.setlist_id, list);
        }

        const commentsBySetlist = new Map();
        for (const c of allComments) {
            const list = commentsBySetlist.get(c.setlist_id) || [];
            list.push(c);
            commentsBySetlist.set(c.setlist_id, list);
        }

        const countMap = new Map(commentCounts.map((r) => [r.setlist_id, r.cnt]));

        return setlists.map((sl) => ({
            ...sl,
            category: sl.category || 'Worship / GIG',
            songs: songsBySetlist.get(sl.id) || [],
            assignments: assignBySetlist.get(sl.id) || [],
            comments: commentsBySetlist.get(sl.id) || [],
            comment_count: countMap.get(sl.id) || 0
        }));
    }

    // ------------------------------------------------------------------
    // BOOTSTRAP
    // ------------------------------------------------------------------
    app.get('/api/worship/v2/bootstrap', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            const youthId = Number(req.auth && req.auth.youthId) || 0;
            const [songs, setlists, teamDirectory, allBlockouts] = await Promise.all([
                loadSongsWithUsage(),
                loadEnrichedSetlists(),
                loadTeamDirectory(),
                dbAll(`SELECT b.*, y.name AS member_name FROM blockout_dates b LEFT JOIN youth y ON y.id = b.youth_id ORDER BY b.block_date ASC`)
            ]);

            const myInvites = [];
            for (const sl of setlists) {
                for (const a of sl.assignments) {
                    if (youthId && Number(a.youth_id) === youthId) {
                        myInvites.push({
                            assignment_id: a.id,
                            setlist_id: sl.id,
                            setlist_name: sl.name,
                            scheduled_date: sl.scheduled_date,
                            service_time: sl.service_time,
                            rehearsal_date: sl.rehearsal_date,
                            rehearsal_time: sl.rehearsal_time,
                            venue: sl.venue,
                            role_group: a.role_group,
                            role_name: a.role_name,
                            status: a.status,
                            decline_reason: a.decline_reason
                        });
                    }
                }
            }

            const activeLiveSessions = getActiveSessionsForViewer(req.auth);
            const liveBySetlistId = new Map(activeLiveSessions.map((s) => [Number(s.setlistId), s]));
            const setlistsWithLive = setlists.map((sl) => ({
                ...sl,
                liveSession: liveBySetlistId.get(Number(sl.id)) || null
            }));

            res.json({
                songs,
                setlists: setlistsWithLive,
                teamDirectory,
                blockouts: allBlockouts,
                myBlockouts: allBlockouts.filter((b) => youthId && Number(b.youth_id) === youthId),
                myInvites,
                activeLiveSessions,
                canDelete: canDeleteWorship(req.auth),
                canOverrideLiveMd: canOverrideLiveMd(req.auth),
                currentYouthId: youthId,
                manilaNow: getManilaTime()
            });
        } catch (err) {
            console.error('[Worship V2] bootstrap error:', err);
            res.status(500).json({ error: 'Failed to load Worship Hub V2 data.' });
        }
    });

    // ------------------------------------------------------------------
    // SONGS CRUD + AUDIO & 4-STEM UPLOAD / STREAMING + AUDIO SYNC TIMINGS
    // ------------------------------------------------------------------
    app.get('/api/worship/v2/songs', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            const rows = await loadSongsWithUsage();
            res.json(rows);
        } catch (err) {
            res.status(500).json({ error: 'Failed to load songs.' });
        }
    });

    app.post('/api/worship/v2/songs', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            const b = req.body || {};
            if (b.title != null) b.title = cleanWorshipText(b.title);
            if (b.artist != null) b.artist = cleanWorshipText(b.artist);
            if (b.chordpro != null) b.chordpro = cleanWorshipText(b.chordpro);
            if (b.arrangement_notes != null) b.arrangement_notes = cleanWorshipText(b.arrangement_notes);
            if (!b.title || !String(b.title).trim()) return res.status(400).json({ error: 'Song title is required.' });
            const now = getManilaTime();
            const actor = getActor(req.auth);
            const category = normalizeSongCategory(b.category);
            const result = await dbRun(
                `INSERT INTO songs (title, artist, song_key, bpm, time_signature, tags, category, audio_url, youtube_url, chord_chart_url, chordpro, arrangement_notes, created_at, updated_by, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    String(b.title).trim(),
                    String(b.artist || '').trim(),
                    String(b.song_key || '').trim(),
                    String(b.bpm || '').trim(),
                    String(b.time_signature || '4/4').trim(),
                    String(b.tags || '').trim(),
                    category,
                    String(b.audio_url || '').trim(),
                    String(b.youtube_url || '').trim(),
                    String(b.chord_chart_url || '').trim(),
                    String(b.chordpro || ''),
                    String(b.arrangement_notes || '').trim(),
                    now,
                    actor,
                    now
                ]
            );
            if (typeof logActivity === 'function') logActivity(actor, 'Worship V2', `Added song "${b.title}"`);
            const created = await dbGet(`SELECT * FROM songs WHERE id = ?`, [result.lastID]);
            res.json({ success: true, id: result.lastID, song: created });
        } catch (err) {
            console.error('[Worship V2] create song error:', err);
            res.status(500).json({ error: 'Failed to add song.' });
        }
    });

    app.put('/api/worship/v2/songs/:id', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            const id = Number(req.params.id);
            const b = req.body || {};
            if (b.title != null) b.title = cleanWorshipText(b.title);
            if (b.artist != null) b.artist = cleanWorshipText(b.artist);
            if (b.chordpro != null) b.chordpro = cleanWorshipText(b.chordpro);
            if (b.arrangement_notes != null) b.arrangement_notes = cleanWorshipText(b.arrangement_notes);
            if (!b.title || !String(b.title).trim()) return res.status(400).json({ error: 'Song title is required.' });
            const now = getManilaTime();
            const actor = getActor(req.auth);
            const category = normalizeSongCategory(b.category);
            await dbRun(
                `UPDATE songs SET title=?, artist=?, song_key=?, bpm=?, time_signature=?, tags=?, category=?, audio_url=?, youtube_url=?, chord_chart_url=?, chordpro=?, arrangement_notes=?, updated_by=?, updated_at=? WHERE id=?`,
                [
                    String(b.title).trim(),
                    String(b.artist || '').trim(),
                    String(b.song_key || '').trim(),
                    String(b.bpm || '').trim(),
                    String(b.time_signature || '4/4').trim(),
                    String(b.tags || '').trim(),
                    category,
                    String(b.audio_url || '').trim(),
                    String(b.youtube_url || '').trim(),
                    String(b.chord_chart_url || '').trim(),
                    String(b.chordpro || ''),
                    String(b.arrangement_notes || '').trim(),
                    actor,
                    now,
                    id
                ]
            );
            const updated = await dbGet(`SELECT * FROM songs WHERE id = ?`, [id]);
            res.json({ success: true, song: updated });
        } catch (err) {
            console.error('[Worship V2] update song error:', err);
            res.status(500).json({ error: 'Failed to update song.' });
        }
    });

    app.put('/api/worship/v2/songs/:id/sync', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            const id = Number(req.params.id);
            if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid song ID.' });
            const song = await dbGet(`SELECT id, sync_timings, audio_regions, scroll_speed, sync_offset FROM songs WHERE id = ?`, [id]);
            if (!song) return res.status(404).json({ error: 'Song not found.' });

            const body = req.body || {};
            const hasTimings = Object.prototype.hasOwnProperty.call(body, 'sync_timings') || Object.prototype.hasOwnProperty.call(body, 'timings');
            const hasRegions = Object.prototype.hasOwnProperty.call(body, 'audio_regions');
            const hasScrollSpeed = Object.prototype.hasOwnProperty.call(body, 'scroll_speed');
            const hasSyncOffset = Object.prototype.hasOwnProperty.call(body, 'sync_offset');

            let cleanedTimings = parseSyncTimings(song.sync_timings);
            let serializedTimings = song.sync_timings || null;
            if (hasTimings) {
                const rawTimings = Object.prototype.hasOwnProperty.call(body, 'sync_timings') ? body.sync_timings : body.timings;
                if (rawTimings !== null && rawTimings !== undefined && !Array.isArray(rawTimings)) {
                    return res.status(400).json({ error: 'sync_timings must be an array of { lineIdx, time } objects.' });
                }
                cleanedTimings = parseSyncTimings(rawTimings || []);
                serializedTimings = cleanedTimings.length > 0 ? JSON.stringify(cleanedTimings) : null;
            }

            let cleanedRegions = parseAudioRegions(song.audio_regions);
            let serializedRegions = song.audio_regions || null;
            if (hasRegions) {
                const rawRegions = body.audio_regions;
                if (rawRegions !== null && rawRegions !== undefined && !Array.isArray(rawRegions)) {
                    return res.status(400).json({ error: 'audio_regions must be an array of region objects.' });
                }
                cleanedRegions = parseAudioRegions(rawRegions || []);
                serializedRegions = cleanedRegions.length > 0 ? JSON.stringify(cleanedRegions) : null;
            }

            let nextScrollSpeed = normalizeScrollSpeed(song.scroll_speed);
            if (hasScrollSpeed) {
                const rawSpeed = Number(body.scroll_speed);
                if (!Number.isFinite(rawSpeed) || rawSpeed < 0.3 || rawSpeed > 3.0) {
                    return res.status(400).json({ error: 'scroll_speed must be a number between 0.3 and 3.0.' });
                }
                nextScrollSpeed = normalizeScrollSpeed(rawSpeed);
            }

            let nextSyncOffset = normalizeSyncOffset(song.sync_offset);
            if (hasSyncOffset) {
                const rawOffset = Number(body.sync_offset);
                if (!Number.isFinite(rawOffset) || rawOffset < -5.0 || rawOffset > 5.0) {
                    return res.status(400).json({ error: 'sync_offset must be a number between -5.0 and 5.0.' });
                }
                nextSyncOffset = normalizeSyncOffset(rawOffset);
            }

            const now = getManilaTime();
            const actor = getActor(req.auth);

            await dbRun(
                `UPDATE songs SET sync_timings = ?, audio_regions = ?, scroll_speed = ?, sync_offset = ?, updated_by = ?, updated_at = ? WHERE id = ?`,
                [serializedTimings, serializedRegions, nextScrollSpeed, nextSyncOffset, actor, now, id]
            );
            const updated = await dbGet(`SELECT * FROM songs WHERE id = ?`, [id]);
            res.json({
                success: true,
                sync_timings: cleanedTimings,
                audio_regions: cleanedRegions,
                scroll_speed: nextScrollSpeed,
                sync_offset: nextSyncOffset,
                song: updated
            });
        } catch (err) {
            console.error('[Worship V2] save sync error:', err);
            res.status(500).json({ error: 'Failed to save audio sync settings.' });
        }
    });

    app.delete('/api/worship/v2/songs/:id', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            if (!canDeleteWorship(req.auth)) return res.status(403).json({ error: 'Delete permission required.' });
            const id = Number(req.params.id);
            const song = await dbGet(`SELECT * FROM songs WHERE id = ?`, [id]);
            if (song) {
                const uniqueFiles = new Set();
                [...new Set(Object.values(VALID_SLOTS))].forEach((col) => {
                    if (song[col]) uniqueFiles.add(song[col]);
                });
                uniqueFiles.forEach((filename) => safeDeleteFile(filename));
            }
            await dbRun(`DELETE FROM songs WHERE id = ?`, [id]);
            await dbRun(`DELETE FROM setlist_songs WHERE song_id = ?`, [id]);
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: 'Failed to delete song.' });
        }
    });

    app.post(
        '/api/worship/v2/songs/:id/upload-media',
        requireAuth,
        requireWorshipAccess,
        express.raw({ type: ['audio/*', 'application/octet-stream', 'video/mp4'], limit: '30mb' }),
        async (req, res) => {
            try {
                const id = Number(req.params.id);
                const slot = normalizeMediaSlot(req.query.slot || 'main');
                const col = VALID_SLOTS[slot];
                if (!col) {
                    return res.status(400).json({
                        error: 'Invalid media slot. Use main, vocals, drums, bass, guitar, piano, other, click, cue.'
                    });
                }
                if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
                    return res.status(400).json({ error: 'Empty audio payload.' });
                }

                const song = await dbGet(`SELECT * FROM songs WHERE id = ?`, [id]);
                if (!song) return res.status(404).json({ error: 'Song not found.' });

                let origName = String(req.headers['x-filename'] || 'track.mp3');
                try { origName = decodeURIComponent(origName); } catch (_) {}
                let ext = path.extname(origName).toLowerCase();
                if (!ALLOWED_AUDIO_EXTS.has(ext)) ext = '.mp3';

                const filename = `song_${id}_${slot}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
                const targetPath = path.join(worshipMediaDir, filename);

                fs.writeFileSync(targetPath, req.body);
                if (song[col]) safeDeleteFile(song[col]);

                const now = getManilaTime();
                const actor = getActor(req.auth);
                await dbRun(`UPDATE songs SET ${col} = ?, updated_by = ?, updated_at = ? WHERE id = ?`, [filename, actor, now, id]);

                const updated = await dbGet(`SELECT * FROM songs WHERE id = ?`, [id]);
                res.json({ success: true, slot, filename, url: `/api/worship/v2/media/${filename}`, song: updated });
            } catch (err) {
                console.error('[Worship V2] upload-media error:', err);
                res.status(500).json({ error: 'Failed to save audio file.' });
            }
        }
    );

    app.delete('/api/worship/v2/songs/:id/media/:slot', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            const id = Number(req.params.id);
            const slot = normalizeMediaSlot(req.params.slot);
            const col = VALID_SLOTS[slot];
            if (!col) {
                return res.status(400).json({
                    error: 'Invalid slot. Use main, vocals, drums, bass, guitar, piano, other, click, cue.'
                });
            }

            const song = await dbGet(`SELECT * FROM songs WHERE id = ?`, [id]);
            if (!song) return res.status(404).json({ error: 'Song not found.' });
            if (song[col]) safeDeleteFile(song[col]);

            await dbRun(`UPDATE songs SET ${col} = NULL, updated_by = ?, updated_at = ? WHERE id = ?`, [getActor(req.auth), getManilaTime(), id]);
            const updated = await dbGet(`SELECT * FROM songs WHERE id = ?`, [id]);
            res.json({ success: true, song: updated });
        } catch (err) {
            res.status(500).json({ error: 'Failed to remove media.' });
        }
    });

    app.get('/api/worship/v2/media/:filename', requireAuth, (req, res) => {
        const clean = path.basename(String(req.params.filename || ''));
        if (!clean || !/^[A-Za-z0-9._-]+$/.test(clean)) return res.status(400).json({ error: 'Invalid filename.' });
        const full = path.join(worshipMediaDir, clean);
        if (!fs.existsSync(full)) return res.status(404).json({ error: 'Audio file not found.' });
        res.setHeader('Cache-Control', 'private, max-age=86400');
        res.sendFile(full);
    });

    // ------------------------------------------------------------------
    // LINEUPS / SETLISTS CRUD & SONG ORDERING + KEY OVERRIDES
    // ------------------------------------------------------------------
    app.get('/api/worship/v2/setlists', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            res.json(await loadEnrichedSetlists());
        } catch (err) {
            res.status(500).json({ error: 'Failed to load lineups.' });
        }
    });

    app.post('/api/worship/v2/setlists', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            const b = req.body || {};
            if (!b.name || !String(b.name).trim()) return res.status(400).json({ error: 'Lineup name is required.' });
            const actor = getActor(req.auth);
            const category = normalizeSetlistCategory(b.category);
            const result = await dbRun(
                `INSERT INTO setlists (name, category, scheduled_date, service_time, rehearsal_date, rehearsal_time, venue, theme, notes, status, created_by, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    String(b.name).trim(),
                    category,
                    String(b.scheduled_date || '').trim(),
                    String(b.service_time || '').trim(),
                    String(b.rehearsal_date || '').trim(),
                    String(b.rehearsal_time || '').trim(),
                    String(b.venue || '').trim(),
                    String(b.theme || '').trim(),
                    String(b.notes || '').trim(),
                    String(b.status || 'Published').trim(),
                    actor,
                    getManilaTime()
                ]
            );
            if (typeof logActivity === 'function') logActivity(actor, 'Worship V2', `Created lineup "${b.name}"`);
            res.json({ success: true, id: result.lastID });
        } catch (err) {
            console.error('[Worship V2] create setlist error:', err);
            res.status(500).json({ error: 'Failed to create lineup.' });
        }
    });

    app.put('/api/worship/v2/setlists/:id', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            const id = Number(req.params.id);
            const b = req.body || {};
            if (!b.name || !String(b.name).trim()) return res.status(400).json({ error: 'Lineup name is required.' });
            const category = normalizeSetlistCategory(b.category);
            await dbRun(
                `UPDATE setlists SET name=?, category=?, scheduled_date=?, service_time=?, rehearsal_date=?, rehearsal_time=?, venue=?, theme=?, notes=?, status=? WHERE id=?`,
                [
                    String(b.name).trim(),
                    category,
                    String(b.scheduled_date || '').trim(),
                    String(b.service_time || '').trim(),
                    String(b.rehearsal_date || '').trim(),
                    String(b.rehearsal_time || '').trim(),
                    String(b.venue || '').trim(),
                    String(b.theme || '').trim(),
                    String(b.notes || '').trim(),
                    String(b.status || 'Published').trim(),
                    id
                ]
            );
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: 'Failed to update lineup.' });
        }
    });

    app.post('/api/worship/v2/setlists/:id/duplicate', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            const sourceId = Number(req.params.id);
            const orig = await dbGet(`SELECT * FROM setlists WHERE id = ?`, [sourceId]);
            if (!orig) return res.status(404).json({ error: 'Setlist not found.' });

            const b = req.body || {};
            const actor = getActor(req.auth);
            const now = getManilaTime();
            const newName = String(b.name || `${orig.name} (Copy)`).trim();
            const includeRoles = Boolean(b.include_roles);

            const insertRes = await dbRun(
                `INSERT INTO setlists (name, category, scheduled_date, service_time, rehearsal_date, rehearsal_time, venue, theme, notes, status, created_by, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft', ?, ?)`,
                [
                    newName,
                    normalizeSetlistCategory(orig.category),
                    String(b.scheduled_date !== undefined ? b.scheduled_date : (orig.scheduled_date || '')).trim(),
                    String(orig.service_time || '').trim(),
                    String(orig.rehearsal_date || '').trim(),
                    String(orig.rehearsal_time || '').trim(),
                    String(orig.venue || '').trim(),
                    String(orig.theme || '').trim(),
                    String(orig.notes || '').trim(),
                    actor,
                    now
                ]
            );
            const newSetlistId = insertRes.lastID;

            const origSongs = await dbAll(`SELECT * FROM setlist_songs WHERE setlist_id = ? ORDER BY sort_order ASC, id ASC`, [sourceId]);
            let clonedSongs = 0;
            for (const s of origSongs) {
                await dbRun(
                    `INSERT OR IGNORE INTO setlist_songs (setlist_id, song_id, sort_order, override_key, slot_label, notes, worship_leader_id)
                     VALUES (?, ?, ?, ?, ?, ?, ?)`,
                    [newSetlistId, s.song_id, s.sort_order, s.override_key || '', s.slot_label || '', s.notes || '', s.worship_leader_id || null]
                );
                clonedSongs++;
            }

            let clonedRoles = 0;
            if (includeRoles) {
                const origRoles = await dbAll(`SELECT * FROM worship_lineup_assignments WHERE setlist_id = ?`, [sourceId]);
                for (const r of origRoles) {
                    await dbRun(
                        `INSERT OR IGNORE INTO worship_lineup_assignments (setlist_id, youth_id, role_group, role_name, status, decline_reason, responded_at, assigned_by, created_at)
                         VALUES (?, ?, ?, ?, 'Pending', NULL, NULL, ?, ?)`,
                        [newSetlistId, r.youth_id, r.role_group || 'Band', r.role_name, actor, now]
                    );
                    clonedRoles++;
                }
            }

            if (typeof logActivity === 'function') logActivity(actor, 'Worship V2', `Duplicated setlist "${orig.name}" -> "${newName}"`);
            const created = await dbGet(`SELECT * FROM setlists WHERE id = ?`, [newSetlistId]);
            res.json({
                success: true,
                id: newSetlistId,
                setlist: created,
                cloned_songs_count: clonedSongs,
                cloned_roles_count: clonedRoles
            });
        } catch (err) {
            console.error('[Worship V2] duplicate setlist error:', err);
            res.status(500).json({ error: 'Failed to duplicate setlist.' });
        }
    });

    app.delete('/api/worship/v2/setlists/:id', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            if (!canDeleteWorship(req.auth)) return res.status(403).json({ error: 'Delete permission required.' });
            const id = Number(req.params.id);
            await dbRun(`DELETE FROM setlists WHERE id = ?`, [id]);
            await dbRun(`DELETE FROM setlist_songs WHERE setlist_id = ?`, [id]);
            await dbRun(`DELETE FROM worship_lineup_assignments WHERE setlist_id = ?`, [id]);
            await dbRun(`DELETE FROM worship_setlist_comments WHERE setlist_id = ?`, [id]);
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: 'Failed to delete lineup.' });
        }
    });

    app.post('/api/worship/v2/setlists/:id/songs', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            const setlistId = Number(req.params.id);
            const songId = Number(req.body && req.body.song_id);
            if (!songId) return res.status(400).json({ error: 'Song is required.' });
            const maxRow = await dbGet(`SELECT MAX(sort_order) AS max_sort FROM setlist_songs WHERE setlist_id = ?`, [setlistId]);
            const nextSort = ((maxRow && maxRow.max_sort !== null) ? Number(maxRow.max_sort) : 0) + 1;
            const slotLabel = String((req.body && req.body.slot_label) || '').trim().slice(0, 40);
            await dbRun(
                `INSERT OR IGNORE INTO setlist_songs (setlist_id, song_id, sort_order, override_key, slot_label, notes) VALUES (?, ?, ?, ?, ?, ?)`,
                [setlistId, songId, nextSort, String((req.body && req.body.override_key) || '').trim(), slotLabel, String((req.body && req.body.notes) || '').trim()]
            );
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: 'Failed to add song to lineup.' });
        }
    });

    app.put('/api/worship/v2/setlists/:id/songs/:mappingId', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            const setlistId = Number(req.params.id);
            const mappingId = Number(req.params.mappingId);
            const b = req.body || {};
            const slotLabel = String(b.slot_label || '').trim().slice(0, 40);
            await dbRun(
                `UPDATE setlist_songs SET override_key = ?, slot_label = ?, notes = ? WHERE id = ? AND setlist_id = ?`,
                [String(b.override_key || '').trim(), slotLabel, String(b.notes || '').trim(), mappingId, setlistId]
            );
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: 'Failed to update song override.' });
        }
    });

    app.post('/api/worship/v2/setlists/:id/songs/reorder', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            const setlistId = Number(req.params.id);
            const order = Array.isArray(req.body && req.body.mapping_ids) ? req.body.mapping_ids : [];
            for (let i = 0; i < order.length; i++) {
                await dbRun(`UPDATE setlist_songs SET sort_order = ? WHERE id = ? AND setlist_id = ?`, [i + 1, Number(order[i]), setlistId]);
            }
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: 'Failed to reorder songs.' });
        }
    });

    app.delete('/api/worship/v2/setlists/:id/songs/:mappingId', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            await dbRun(`DELETE FROM setlist_songs WHERE id = ? AND setlist_id = ?`, [Number(req.params.mappingId), Number(req.params.id)]);
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: 'Failed to remove song from lineup.' });
        }
    });

    // ------------------------------------------------------------------
    // TEAM ASSIGNMENTS, 1-TAP ACCEPT/DECLINE, BLOCKOUT CHECK & PUSH
    // ------------------------------------------------------------------
    app.post('/api/worship/v2/setlists/:id/assignments', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            const setlistId = Number(req.params.id);
            const b = req.body || {};
            const youthId = Number(b.youth_id);
            const roleGroup = String(b.role_group || 'Band').trim();
            const roleName = String(b.role_name || '').trim();
            if (!youthId || !roleName) return res.status(400).json({ error: 'Member and role are required.' });

            const setlist = await dbGet(`SELECT * FROM setlists WHERE id = ?`, [setlistId]);
            if (!setlist) return res.status(404).json({ error: 'Lineup not found.' });

            // Blockout Date Check
            if (setlist.scheduled_date && !b.force) {
                const block = await dbGet(`SELECT reason FROM blockout_dates WHERE youth_id = ? AND block_date = ?`, [youthId, setlist.scheduled_date]);
                if (block) {
                    return res.status(409).json({
                        error: `Member blocked out ${setlist.scheduled_date} (${block.reason || 'Unavailable'}).`,
                        blocked: true,
                        reason: block.reason || 'Unavailable'
                    });
                }
            }

            const actor = getActor(req.auth);
            const now = getManilaTime();
            const result = await dbRun(
                `INSERT OR REPLACE INTO worship_lineup_assignments (setlist_id, youth_id, role_group, role_name, status, decline_reason, responded_at, assigned_by, created_at)
                 VALUES (?, ?, ?, ?, 'Pending', NULL, NULL, ?, ?)`,
                [setlistId, youthId, roleGroup, roleName, actor, now]
            );

            if (typeof pushToUser === 'function') {
                const whenText = setlist.scheduled_date ? ` on ${setlist.scheduled_date}${setlist.service_time ? ' ' + setlist.service_time : ''}` : '';
                pushToUser(
                    youthId,
                    `\u{1F3B8} Worship Lineup Invite`,
                    `You're scheduled as ${roleName} for "${setlist.name}"${whenText}. Open Worship Hub to accept and view songs!`,
                    '/#worshipTab'
                );
            }

            res.json({ success: true, id: result.lastID });
        } catch (err) {
            console.error('[Worship V2] assign error:', err);
            res.status(500).json({ error: 'Failed to assign member.' });
        }
    });

    app.delete('/api/worship/v2/setlists/:id/assignments/:assignmentId', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            await dbRun(`DELETE FROM worship_lineup_assignments WHERE id = ? AND setlist_id = ?`, [Number(req.params.assignmentId), Number(req.params.id)]);
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: 'Failed to remove assignment.' });
        }
    });

    app.post('/api/worship/v2/assignments/:assignmentId/respond', requireAuth, async (req, res) => {
        try {
            const assignmentId = Number(req.params.assignmentId);
            const status = String((req.body && req.body.status) || '').trim();
            if (!['Accepted', 'Declined', 'Pending'].includes(status)) {
                return res.status(400).json({ error: 'Invalid status.' });
            }
            const row = await dbGet(`SELECT * FROM worship_lineup_assignments WHERE id = ?`, [assignmentId]);
            if (!row) return res.status(404).json({ error: 'Assignment not found.' });

            const myYouthId = Number(req.auth && req.auth.youthId) || 0;
            if (Number(row.youth_id) !== myYouthId && !canDeleteWorship(req.auth)) {
                return res.status(403).json({ error: 'You can only respond to your own assignment.' });
            }

            const reason = status === 'Declined' ? String((req.body && req.body.decline_reason) || '').trim() : null;
            await dbRun(
                `UPDATE worship_lineup_assignments SET status = ?, decline_reason = ?, responded_at = ? WHERE id = ?`,
                [status, reason, getManilaTime(), assignmentId]
            );
            res.json({ success: true, status });
        } catch (err) {
            res.status(500).json({ error: 'Failed to update response.' });
        }
    });

    app.post('/api/worship/v2/setlists/:id/notify', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            const setlistId = Number(req.params.id);
            const setlist = await dbGet(`SELECT * FROM setlists WHERE id = ?`, [setlistId]);
            if (!setlist) return res.status(404).json({ error: 'Lineup not found.' });

            const members = await dbAll(
                `SELECT DISTINCT youth_id, role_name FROM worship_lineup_assignments WHERE setlist_id = ? AND status != 'Declined'`,
                [setlistId]
            );
            const customMsg = String((req.body && req.body.message) || '').trim();
            let sent = 0;

            if (typeof pushToUser === 'function') {
                const seen = new Set();
                for (const m of members) {
                    if (seen.has(m.youth_id)) continue;
                    seen.add(m.youth_id);
                    const body = customMsg || `Reminder for "${setlist.name}" (${setlist.scheduled_date || 'Upcoming'}): review your chords & practice tracks in Worship Hub!`;
                    pushToUser(m.youth_id, `\u{1F3B5} Worship Team Reminder`, body, '/#worshipTab');
                    sent++;
                }
            }
            res.json({ success: true, notified_count: sent });
        } catch (err) {
            res.status(500).json({ error: 'Failed to send reminders.' });
        }
    });

    // ------------------------------------------------------------------
    // COLLABORATIVE COMMENTS
    // ------------------------------------------------------------------
    app.post('/api/worship/v2/setlists/:id/comments', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            const setlistId = Number(req.params.id);
            const comment = String((req.body && req.body.comment) || '').trim();
            if (!comment) return res.status(400).json({ error: 'Comment cannot be empty.' });
            const youthId = Number(req.auth && req.auth.youthId) || null;
            const author = getActor(req.auth);
            const result = await dbRun(
                `INSERT INTO worship_setlist_comments (setlist_id, youth_id, author_name, comment, created_at) VALUES (?, ?, ?, ?, ?)`,
                [setlistId, youthId, author, comment, getManilaTime()]
            );
            res.json({ success: true, id: result.lastID });
        } catch (err) {
            res.status(500).json({ error: 'Failed to post note.' });
        }
    });

    app.delete('/api/worship/v2/setlists/:id/comments/:commentId', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            const commentId = Number(req.params.commentId);
            const row = await dbGet(`SELECT * FROM worship_setlist_comments WHERE id = ?`, [commentId]);
            if (!row) return res.json({ success: true });
            const myYouthId = Number(req.auth && req.auth.youthId) || 0;
            if (Number(row.youth_id) !== myYouthId && !canDeleteWorship(req.auth)) {
                return res.status(403).json({ error: 'Not allowed to delete this note.' });
            }
            await dbRun(`DELETE FROM worship_setlist_comments WHERE id = ?`, [commentId]);
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: 'Failed to delete note.' });
        }
    });

    // ------------------------------------------------------------------
    // BLOCKOUT DATES (SYNCED WITH PORTAL blockout_dates)
    // ------------------------------------------------------------------
    app.post('/api/worship/v2/blockouts', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            const youthId = Number(req.auth && req.auth.youthId);
            if (!youthId) return res.status(400).json({ error: 'Member profile required to add blockout dates.' });
            const blockDate = String((req.body && req.body.block_date) || '').trim();
            const reason = String((req.body && req.body.reason) || 'Unavailable').trim();
            if (!blockDate) return res.status(400).json({ error: 'Date is required.' });
            await dbRun(
                `INSERT INTO blockout_dates (youth_id, block_date, reason, created_at) VALUES (?, ?, ?, ?)`,
                [youthId, blockDate, reason, getManilaTime()]
            );
            res.json({ success: true });
        } catch (err) {
            if (String(err.message || '').includes('UNIQUE')) {
                return res.status(400).json({ error: 'You already blocked out that date.' });
            }
            res.status(500).json({ error: 'Failed to save blockout date.' });
        }
    });

    app.delete('/api/worship/v2/blockouts/:id', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            const id = Number(req.params.id);
            const row = await dbGet(`SELECT * FROM blockout_dates WHERE id = ?`, [id]);
            if (!row) return res.json({ success: true });
            const myYouthId = Number(req.auth && req.auth.youthId) || 0;
            if (Number(row.youth_id) !== myYouthId && !canDeleteWorship(req.auth)) {
                return res.status(403).json({ error: 'You can only remove your own blockout dates.' });
            }
            await dbRun(`DELETE FROM blockout_dates WHERE id = ?`, [id]);
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: 'Failed to delete blockout date.' });
        }
    });

    // ------------------------------------------------------------------
    // AUTOMATED WORSHIP PUSH REMINDER SCHEDULER (3d / 1d / 2h)
    // ------------------------------------------------------------------
    let worshipReminderTask = null;
    function startReminderScheduler() {
        if (worshipReminderTask) return worshipReminderTask;
        if (cron && typeof cron.schedule === 'function' && typeof pushToUser === 'function') {
            worshipReminderTask = cron.schedule('15 * * * *', async () => {
                try {
                    const nowStr = getManilaTime(); // YYYY-MM-DD HH:MM:SS
                    const nowMs = Date.parse(nowStr.replace(' ', 'T') + '+08:00');
                    if (Number.isNaN(nowMs)) return;
    
                    const upcoming = await dbAll(`SELECT * FROM setlists WHERE scheduled_date IS NOT NULL AND scheduled_date != '' AND (status IS NULL OR status != 'Draft')`);
                    for (const sl of upcoming) {
                        const timePart = (sl.service_time && /^\d{2}:\d{2}/.test(sl.service_time)) ? sl.service_time.slice(0, 5) : '09:00';
                        const targetMs = Date.parse(`${sl.scheduled_date}T${timePart}:00+08:00`);
                        if (Number.isNaN(targetMs)) continue;
                        const diffHours = (targetMs - nowMs) / 3600000;
                        if (diffHours <= 0 || diffHours > 76) continue;
    
                        let flagCol = null;
                        let title = '';
                        let body = '';
                        if (diffHours <= 2.5 && !sl.reminder_2h_sent) {
                            flagCol = 'reminder_2h_sent';
                            title = `\u23F0 Worship Call Time Soon`;
                            body = `"${sl.name}" starts in ~2 hours (${timePart}). See you on stage!`;
                        } else if (diffHours <= 26 && diffHours > 2.5 && !sl.reminder_1d_sent) {
                            flagCol = 'reminder_1d_sent';
                            title = `\u{1F3B8} Worship Tomorrow: ${sl.name}`;
                            body = `Service is tomorrow (${sl.scheduled_date} ${timePart}). Check final keys & lineup notes in Worship Hub!`;
                        } else if (diffHours <= 74 && diffHours > 26 && !sl.reminder_3d_sent) {
                            flagCol = 'reminder_3d_sent';
                            title = `\u{1F3B5} Practice Reminder (3 Days Left)`;
                            body = `Start practicing your songs for "${sl.name}" (${sl.scheduled_date}) inside FOG Worship Hub.`;
                        }
    
                        if (!flagCol) continue;
                        const assigned = await dbAll(
                            `SELECT DISTINCT youth_id FROM worship_lineup_assignments WHERE setlist_id = ? AND status != 'Declined'`,
                            [sl.id]
                        );
                        for (const m of assigned) {
                            pushToUser(m.youth_id, title, body, '/#worshipTab');
                        }
                        await dbRun(`UPDATE setlists SET ${flagCol} = 1 WHERE id = ?`, [sl.id]);
                    }
                } catch (err) {
                    console.warn('[Worship V2] Reminder cron warning:', err.message);
                }
            });
        }
        return worshipReminderTask;
    }
    function stopReminderScheduler() {
        if (worshipReminderTask && typeof worshipReminderTask.stop === 'function') {
            try { worshipReminderTask.stop(); } catch (_) {}
        }
        worshipReminderTask = null;
    }

    
    // ------------------------------------------------------------------
    // SMART CHORD CHART IMPORTER (URL GRABBER + TEXT-TO-CHORDPRO)
    // ------------------------------------------------------------------
    app.post('/api/worship/v2/import-url', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            const url = String((req.body && req.body.url) || '').trim();
            if (!url) return res.status(400).json({ error: 'Please paste a chord chart URL.' });
            const result = await importFromUrl(url);
            if (!result.ok) {
                return res.status(422).json({ error: result.error, fallback_paste: Boolean(result.fallback_paste) });
            }
            res.json(result);
        } catch (err) {
            console.error('[Worship V2] import-url error:', err);
            res.status(500).json({ error: 'Failed to import chord chart from URL.', fallback_paste: true });
        }
    });

    app.post('/api/worship/v2/convert-chords', requireAuth, requireWorshipAccess, (req, res) => {
        try {
            const rawText = String((req.body && req.body.text) || '');
            if (!rawText.trim()) return res.status(400).json({ error: 'Please paste chords and lyrics first.' });
            const parsed = convertTextToChordPro(rawText);
            res.json({ ok: true, ...parsed });
        } catch (err) {
            res.status(500).json({ error: 'Failed to convert chord sheet.' });
        }
    });

    // ------------------------------------------------------------------
    // LIVE MD PHONE SYNC (FOG HOST-CLIENT NETWORK SESSION VIA SSE)
    // ------------------------------------------------------------------
    app.get('/api/worship/v2/live/active', requireAuth, requireWorshipAccess, (req, res) => {
        const sessions = getActiveSessionsForViewer(req.auth);
        res.json({ sessions });
    });

    app.get('/api/worship/v2/live/:setlistId/state', requireAuth, requireWorshipAccess, (req, res) => {
        pruneIdleLiveRooms();
        const setlistId = Number(req.params.setlistId);
        if (!Number.isInteger(setlistId) || setlistId <= 0) {
            return res.status(400).json({ error: 'Invalid setlist ID.' });
        }
        const room = liveRooms.get(String(setlistId));
        if (!room || !room.active) {
            return res.json(serializeLiveRoom(room || { setlistId, active: false, clients: new Set() }, req.auth));
        }
        res.json(serializeLiveRoom(room, req.auth));
    });

    app.get('/api/worship/v2/live/:setlistId/stream', requireAuth, requireWorshipAccess, (req, res) => {
        pruneIdleLiveRooms();
        const setlistId = Number(req.params.setlistId);
        if (!Number.isInteger(setlistId) || setlistId <= 0) {
            return res.status(400).json({ error: 'Invalid setlist ID.' });
        }

        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        if (typeof res.flushHeaders === 'function') res.flushHeaders();

        const key = String(setlistId);
        let room = liveRooms.get(key);
        if (!room) {
            room = createDefaultLiveRoom(setlistId, '', false, null);
            liveRooms.set(key, room);
        }

        const client = {
            res,
            auth: req.auth,
            youthId: Number(req.auth && req.auth.youthId) || 0,
            name: getActor(req.auth)
        };
        room.clients.add(client);

        sendSseEvent(res, 'state', serializeLiveRoom(room, req.auth));
        if (room.active) broadcastLiveRoom(room);

        const keepalive = setInterval(() => {
            if (res.writableEnded || res.destroyed) return;
            try { res.write(': keepalive\n\n'); } catch (_) {}
        }, 20000);
        if (typeof keepalive.unref === 'function') keepalive.unref();

        req.on('close', () => {
            clearInterval(keepalive);
            room.clients.delete(client);
            if (room.active) {
                broadcastLiveRoom(room);
            } else if (room.clients.size === 0) {
                liveRooms.delete(key);
            }
        });
    });

    app.post('/api/worship/v2/live/:setlistId/stop', requireAuth, requireWorshipAccess, (req, res) => {
        pruneIdleLiveRooms();
        const setlistId = Number(req.params.setlistId);
        if (!Number.isInteger(setlistId) || setlistId <= 0) {
            return res.status(400).json({ error: 'Invalid setlist ID.' });
        }
        const result = stopLiveRoomInternal(setlistId, req.auth);
        if (!result.ok) {
            return res.status(result.status || 403).json({ error: result.error });
        }
        res.json({
            success: true,
            alreadyInactive: Boolean(result.alreadyInactive),
            stoppedBy: result.stoppedBy,
            state: result.state
        });
    });

    app.post('/api/worship/v2/live/:setlistId/state', requireAuth, requireWorshipAccess, async (req, res) => {
        try {
            pruneIdleLiveRooms();
            const setlistId = Number(req.params.setlistId);
            if (!Number.isInteger(setlistId) || setlistId <= 0) {
                return res.status(400).json({ error: 'Invalid setlist ID.' });
            }

            const setlist = await dbGet(`SELECT id, name FROM setlists WHERE id = ?`, [setlistId]);
            if (!setlist) return res.status(404).json({ error: 'Setlist not found.' });

            const b = req.body || {};
            const key = String(setlistId);
            const identity = getAuthIdentity(req.auth);

            if (b.active === false) {
                const result = stopLiveRoomInternal(setlistId, req.auth);
                if (!result.ok) {
                    return res.status(result.status || 403).json({ error: result.error });
                }
                return res.json({
                    success: true,
                    stoppedBy: result.stoppedBy,
                    state: result.state
                });
            }

            let room = liveRooms.get(key);
            if (room && room.active) {
                const isCreator = isLiveMdCreator(room, req.auth);
                const allowTakeover = canOverrideLiveMd(req.auth) && Boolean(b.takeover);
                if (!isCreator && !allowTakeover) {
                    return res.status(403).json({ error: 'Another MD is currently hosting this Live MD session.' });
                }
                if (allowTakeover && !isCreator) {
                    room.mdYouthId = identity.youthId;
                    room.mdUserId = identity.userId;
                    room.mdUsername = identity.username;
                    room.mdActor = identity.actor;
                    room.mdName = identity.actor;
                    room.hostYouthId = identity.youthId;
                    room.hostName = identity.actor;
                    room.startedAt = Date.now();
                }
            } else {
                const existingClients = room ? room.clients : new Set();
                room = createDefaultLiveRoom(setlistId, setlist.name || '', true, identity);
                room.clients = existingClients;
                liveRooms.set(key, room);
            }

            room.active = true;
            room.stoppedBy = '';
            room.stoppedAt = null;
            room.setlistName = setlist.name || room.setlistName || '';
            if (b.songIndex !== undefined) room.songIndex = Math.max(0, parseInt(b.songIndex, 10) || 0);
            if (b.songId !== undefined) room.songId = b.songId ? Number(b.songId) : null;
            if (b.songTitle !== undefined) room.songTitle = String(b.songTitle || '').trim().slice(0, 140);
            if (b.overrideKey !== undefined) room.overrideKey = String(b.overrideKey || '').trim().slice(0, 16);
            if (b.transpose !== undefined) room.transpose = Math.max(-11, Math.min(11, parseInt(b.transpose, 10) || 0));
            if (b.sectionIdx !== undefined) room.sectionIdx = Number.isInteger(Number(b.sectionIdx)) ? Number(b.sectionIdx) : -1;
            if (b.sectionName !== undefined) room.sectionName = String(b.sectionName || '').trim().slice(0, 80);
            if (b.activeLineIdx !== undefined) {
                const rawLine = Number(b.activeLineIdx);
                room.activeLineIdx = Number.isInteger(rawLine) ? Math.max(-1, Math.min(5000, rawLine)) : -1;
            }

            if (b.queue !== undefined) room.queue = sanitizeLiveQueue(b.queue);
            if (b.armedRegionIdx !== undefined) {
                const rawArmed = Number(b.armedRegionIdx);
                room.armedRegionIdx = Number.isInteger(rawArmed) ? Math.max(-1, Math.min(64, rawArmed)) : -1;
            }
            if (b.armedRegionName !== undefined) room.armedRegionName = String(b.armedRegionName || '').trim().slice(0, 80);
            if (b.activeRegionIdx !== undefined) {
                const rawActReg = Number(b.activeRegionIdx);
                room.activeRegionIdx = Number.isInteger(rawActReg) ? Math.max(-1, Math.min(64, rawActReg)) : -1;
            }
            if (b.activeRegionName !== undefined) room.activeRegionName = String(b.activeRegionName || '').trim().slice(0, 80);
            if (b.regionModes !== undefined) room.regionModes = sanitizeRegionModes(b.regionModes);
            if (b.isPlaying !== undefined) room.isPlaying = Boolean(b.isPlaying);
            if (b.playheadSec !== undefined) {
                const ph = Number(b.playheadSec);
                room.playheadSec = Number.isFinite(ph) ? Math.round(Math.max(0, Math.min(7200, ph)) * 100) / 100 : 0;
            }
            if (b.scrollRatio !== undefined) {
                const sr = Number(b.scrollRatio);
                room.scrollRatio = Number.isFinite(sr) ? Math.round(Math.max(0, Math.min(1, sr)) * 1000) / 1000 : 0;
            }
            if (b.autoScrollActive !== undefined) room.autoScrollActive = Boolean(b.autoScrollActive);
            if (b.scrollSpeed !== undefined) room.scrollSpeed = normalizeScrollSpeed(b.scrollSpeed);

            if (b.cueText !== undefined) {
                const cue = String(b.cueText || '').trim().slice(0, 120);
                room.cueText = cue;
                room.cueVoice = Boolean(b.cueVoice);
                if (cue) {
                    room.cueSeq = (room.cueSeq || 0) + 1;
                    room.cueAt = Date.now();
                }
            } else if (b.cueVoice !== undefined) {
                room.cueVoice = Boolean(b.cueVoice);
            }

            room.updatedAt = Date.now();
            broadcastLiveRoom(room);
            res.json({ success: true, state: serializeLiveRoom(room, req.auth) });
        } catch (err) {
            console.error('[Worship V2] live state error:', err);
            res.status(500).json({ error: 'Failed to broadcast Live MD state.' });
        }
    });

    console.log('[Worship V2] Routes, Live MD SSE & Reminder Cron mounted successfully.');
    return { startReminderScheduler, stopReminderScheduler, schemaReady };
}

module.exports = { mountWorshipHubV2Routes };
