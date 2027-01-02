'use strict';

/**
 * FOG Portal v251 — Worship Hub V2.3 (Stage Traxx 4 Upgrade, FOG Branding & Bulletproof Offline)
 * Verification Suite covering Goals 1-7 + Strict Guardrails.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const express = require('express');
const sqlite3 = require('sqlite3');

const fsp = fs.promises;
const ROOT = path.resolve(__dirname, '..');

const { mountWorshipHubV2Routes } = require(path.join(ROOT, 'routes', 'worship-hub-v2'));

function runSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function allSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
    });
}

function closeDb(db) {
    return new Promise((resolve) => db.close(() => resolve()));
}

function httpJson(baseUrl, method, urlPath, { body = null, headers = {} } = {}) {
    return new Promise((resolve, reject) => {
        const u = new URL(urlPath, baseUrl);
        const payload = body !== null ? JSON.stringify(body) : null;
        const reqHeaders = { ...headers };
        if (payload !== null) {
            if (!reqHeaders['Content-Type']) reqHeaders['Content-Type'] = 'application/json';
            reqHeaders['Content-Length'] = Buffer.byteLength(payload);
        }
        const req = http.request({
            method,
            hostname: u.hostname,
            port: u.port,
            path: u.pathname + u.search,
            headers: reqHeaders
        }, (res) => {
            let raw = '';
            res.setEncoding('utf8');
            res.on('data', (c) => { raw += c; });
            res.on('end', () => {
                let json = null;
                try { json = JSON.parse(raw); } catch (_err) {}
                resolve({ status: res.statusCode, headers: res.headers, text: raw, json });
            });
        });
        req.on('error', reject);
        if (payload !== null) req.write(payload);
        req.end();
    });
}

function openSseClient(baseUrl, urlPath, headers = {}) {
    return new Promise((resolve, reject) => {
        const u = new URL(urlPath, baseUrl);
        const events = [];
        const waiters = [];
        let buf = '';

        const req = http.request({
            method: 'GET',
            hostname: u.hostname,
            port: u.port,
            path: u.pathname + u.search,
            headers: { Accept: 'text/event-stream', ...headers }
        }, (res) => {
            res.setEncoding('utf8');
            res.on('data', (chunk) => {
                buf += chunk;
                const blocks = buf.split('\n\n');
                buf = blocks.pop();
                for (const block of blocks) {
                    const lines = block.split('\n').filter((l) => l && !l.startsWith(':'));
                    if (lines.length === 0) continue;
                    let evName = 'message';
                    let dataStr = '';
                    for (const line of lines) {
                        if (line.startsWith('event:')) evName = line.slice(6).trim();
                        else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
                    }
                    let data = dataStr;
                    try { data = JSON.parse(dataStr); } catch (_err) {}
                    const item = { event: evName, data };
                    events.push(item);
                    for (let i = waiters.length - 1; i >= 0; i -= 1) {
                        if (waiters[i].pred(item)) {
                            const w = waiters.splice(i, 1)[0];
                            clearTimeout(w.timer);
                            w.resolve(item);
                        }
                    }
                }
            });
            resolve({
                status: res.statusCode,
                events,
                waitFor(pred, timeoutMs = 4000) {
                    const existing = events.find(pred);
                    if (existing) return Promise.resolve(existing);
                    return new Promise((resW, rejW) => {
                        const timer = setTimeout(() => rejW(new Error('SSE event timed out')), timeoutMs);
                        waiters.push({ pred, resolve: resW, timer });
                    });
                },
                close() {
                    try { req.destroy(); } catch (_err) {}
                    try { res.destroy(); } catch (_err) {}
                }
            });
        });
        req.on('error', reject);
        req.end();
    });
}

async function createWorshipHarness() {
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v251-worship-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const mediaDir = path.join(tmpDir, 'worship-media');
    const db = new sqlite3.Database(dbPath);

    await runSql(db, `PRAGMA foreign_keys = ON`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, profile_picture TEXT)`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS ministries (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS ministry_roles (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER, ministry_id INTEGER, role_level TEXT, sub_role TEXT)`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS blockout_dates (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER NOT NULL, block_date TEXT NOT NULL, reason TEXT, created_at DATETIME, UNIQUE(youth_id, block_date))`);

    // Seed 31 koinonia_* sentinel tables + 1 coop_chat_audit_logs table to verify exact preservation
    for (let i = 1; i <= 31; i += 1) {
        await runSql(db, `CREATE TABLE IF NOT EXISTS koinonia_guard_${i} (id INTEGER PRIMARY KEY)`);
    }
    await runSql(db, `CREATE TABLE IF NOT EXISTS coop_chat_audit_logs (id INTEGER PRIMARY KEY)`);

    await runSql(db, `INSERT INTO youth (id, name) VALUES (1, 'Anna MD'), (2, 'Ben Keys')`);

    const app = express();
    app.use(express.json());

    const requireAuth = (req, res, next) => {
        const mode = String(req.headers['x-test-auth'] || '').trim();
        if (!mode || mode === 'none') return res.status(401).json({ error: 'Authentication required.' });
        if (mode === 'no-worship') {
            req.auth = { youthId: 2, username: 'ben', permissions: [] };
            return next();
        }
        req.auth = { youthId: 1, username: 'anna', isAdmin: mode === 'admin', permissions: ['access_worship', 'delete_entries'] };
        return next();
    };

    const mounted = mountWorshipHubV2Routes(app, {
        db,
        requireAuth,
        authorizationHasPermission: (auth, perm) => Boolean(auth && Array.isArray(auth.permissions) && auth.permissions.includes(perm)),
        isStrongAdmin: (auth) => Boolean(auth && auth.isAdmin),
        getCanonicalAuditActor: (auth) => (auth && auth.username) || 'Tester',
        getCanonicalDisplayActor: (auth) => (auth && auth.username) || 'Tester',
        getManilaTime: () => '2027-01-12 09:00:00',
        logActivity: () => {},
        pushToUser: () => {},
        cron: null,
        worshipMediaDir: mediaDir
    });
    if (mounted && mounted.schemaReady) await mounted.schemaReady;

    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    return {
        db,
        baseUrl: `http://127.0.0.1:${port}`,
        async cleanup() {
            await new Promise((resolve) => server.close(() => resolve()));
            await closeDb(db);
            await fsp.rm(tmpDir, { recursive: true, force: true });
        }
    };
}

test('v251 (1): Additive songs columns (audio_regions, scroll_speed, sync_offset), /sync API validation, auth guards & exact 31 koinonia_* + 1 coop_chat_audit_logs intact', async () => {
    const h = await createWorshipHarness();
    const authHeaders = { 'x-test-auth': 'admin' };
    try {
        // Verify 401/403 guards remain intact
        const unauth = await httpJson(h.baseUrl, 'PUT', '/api/worship/v2/songs/1/sync', { headers: { 'x-test-auth': 'none' }, body: { scroll_speed: 1.2 } });
        assert.equal(unauth.status, 401);
        const forbidden = await httpJson(h.baseUrl, 'PUT', '/api/worship/v2/songs/1/sync', { headers: { 'x-test-auth': 'no-worship' }, body: { scroll_speed: 1.2 } });
        assert.equal(forbidden.status, 403);

        // Verify additive SQLite columns exist
        const songCols = (await allSql(h.db, `PRAGMA table_info(songs)`)).map((c) => c.name);
        assert.ok(songCols.includes('audio_regions'), 'songs.audio_regions column must exist');
        assert.ok(songCols.includes('scroll_speed'), 'songs.scroll_speed column must exist');
        assert.ok(songCols.includes('sync_offset'), 'songs.sync_offset column must exist');

        // Verify exact 31 koinonia_* + 1 coop_chat_audit_logs tables preserved
        const tables = (await allSql(h.db, `SELECT name FROM sqlite_master WHERE type='table'`)).map((t) => t.name);
        assert.equal(tables.filter((n) => n.startsWith('koinonia_')).length, 31, 'Exactly 31 koinonia_* tables must be preserved');
        assert.equal(tables.filter((n) => n === 'coop_chat_audit_logs').length, 1, 'coop_chat_audit_logs table must be preserved');

        // Create song & test PUT /songs/:id/sync validation + persistence
        const created = await httpJson(h.baseUrl, 'POST', '/api/worship/v2/songs', {
            headers: authHeaders,
            body: {
                title: 'Way Maker',
                artist: 'Sinach',
                song_key: 'E',
                bpm: '68',
                chordpro: '{comment: Verse 1}\n[A]You are here\n{comment: Chorus}\n[E]Way maker\n{comment: Bridge}\n[A]Even when I dont see it'
            }
        });
        assert.equal(created.status, 200);
        const songId = created.json.id;

        // Invalid payloads rejected with 400
        const badRegions = await httpJson(h.baseUrl, 'PUT', `/api/worship/v2/songs/${songId}/sync`, {
            headers: authHeaders,
            body: { audio_regions: 'invalid' }
        });
        assert.equal(badRegions.status, 400);

        const badSpeed = await httpJson(h.baseUrl, 'PUT', `/api/worship/v2/songs/${songId}/sync`, {
            headers: authHeaders,
            body: { scroll_speed: 9.5 }
        });
        assert.equal(badSpeed.status, 400);

        const badOffset = await httpJson(h.baseUrl, 'PUT', `/api/worship/v2/songs/${songId}/sync`, {
            headers: authHeaders,
            body: { sync_offset: -12.0 }
        });
        assert.equal(badOffset.status, 400);

        // Save full sync timings + audio_regions + scroll_speed + sync_offset
        const saved = await httpJson(h.baseUrl, 'PUT', `/api/worship/v2/songs/${songId}/sync`, {
            headers: authHeaders,
            body: {
                sync_timings: [{ lineIdx: 1, time: 8.5 }, { lineIdx: 3, time: 32.0 }, { lineIdx: 5, time: 76.2 }],
                audio_regions: [
                    { id: 'reg_bridge', name: 'Bridge', start: 76.0, end: 112.0, color: '#E11D48', mode: 'repeat' },
                    { id: 'reg_v1', name: 'Verse 1', start: 8.0, end: 32.0, color: '#3B82F6', mode: 'continue' },
                    { id: 'reg_ch', name: 'Chorus', start: 32.0, end: 76.0, color: '#EA580C', mode: 'repeat_once' }
                ],
                scroll_speed: 1.4,
                sync_offset: -0.3
            }
        });
        assert.equal(saved.status, 200);
        assert.equal(saved.json.scroll_speed, 1.4);
        assert.equal(saved.json.sync_offset, -0.3);
        assert.equal(saved.json.audio_regions.length, 3);
        // Regions must be sorted by start ascending
        assert.equal(saved.json.audio_regions[0].name, 'Verse 1');
        assert.equal(saved.json.audio_regions[1].name, 'Chorus');
        assert.equal(saved.json.audio_regions[2].name, 'Bridge');
        assert.equal(saved.json.audio_regions[2].mode, 'repeat');

        // Partial update preserves existing regions & timings
        const partialSpeed = await httpJson(h.baseUrl, 'PUT', `/api/worship/v2/songs/${songId}/sync`, {
            headers: authHeaders,
            body: { scroll_speed: 1.6 }
        });
        assert.equal(partialSpeed.status, 200);
        assert.equal(partialSpeed.json.scroll_speed, 1.6);
        assert.equal(partialSpeed.json.audio_regions.length, 3);
        assert.equal(partialSpeed.json.sync_timings.length, 3);

        // Verify returned on /bootstrap and /songs
        const boot = await httpJson(h.baseUrl, 'GET', '/api/worship/v2/bootstrap', { headers: authHeaders });
        assert.equal(boot.status, 200);
        const bootSong = boot.json.songs.find((s) => s.id === songId);
        assert.equal(bootSong.scroll_speed, 1.6);
        assert.equal(bootSong.sync_offset, -0.3);
        assert.ok(bootSong.audio_regions && JSON.parse(bootSong.audio_regions).length === 3);

        const songsRes = await httpJson(h.baseUrl, 'GET', '/api/worship/v2/songs', { headers: authHeaders });
        assert.equal(songsRes.status, 200);
        const epSong = songsRes.json.find((s) => s.id === songId);
        assert.equal(epSong.scroll_speed, 1.6);
        assert.equal(epSong.sync_offset, -0.3);
    } finally {
        await h.cleanup();
    }
});

test('v251 (2): Full Live MD SSE broadcasts queue, armedRegionName, regionModes, isPlaying, playheadSec, scrollRatio & cueVoice', async () => {
    const h = await createWorshipHarness();
    const authHeaders = { 'x-test-auth': 'worship' };
    let follower = null;
    try {
        const sl = await httpJson(h.baseUrl, 'POST', '/api/worship/v2/setlists', {
            headers: authHeaders,
            body: { name: 'Sunday Worship Live', category: 'Worship / GIG', scheduled_date: '2027-01-17' }
        });
        const setlistId = sl.json.id;

        follower = await openSseClient(h.baseUrl, `/api/worship/v2/live/${setlistId}/stream`, authHeaders);
        assert.equal(follower.status, 200);
        await follower.waitFor((ev) => ev.event === 'state');

        const pub = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/live/${setlistId}/state`, {
            headers: authHeaders,
            body: {
                claimHost: true,
                songIndex: 0,
                songId: 101,
                songTitle: 'Way Maker',
                overrideKey: 'E',
                queue: [
                    { songId: 101, title: 'Way Maker', overrideKey: 'E', slotLabel: 'Worship' },
                    { songId: 102, title: 'Goodness of God', overrideKey: 'G', slotLabel: 'Altar Call' }
                ],
                activeRegionIdx: 1,
                activeRegionName: 'Chorus',
                armedRegionIdx: 2,
                armedRegionName: 'Bridge',
                regionModes: { reg_ch: 'repeat_once', reg_br: 'repeat' },
                isPlaying: true,
                playheadSec: 42.75,
                scrollRatio: 0.35,
                cueText: 'NEXT: Bridge',
                cueVoice: true
            }
        });
        assert.equal(pub.status, 200);

        const ev = await follower.waitFor((e) => e.event === 'state' && e.data && e.data.armedRegionName === 'Bridge');
        assert.equal(ev.data.active, true);
        assert.equal(ev.data.queue.length, 2);
        assert.equal(ev.data.queue[1].title, 'Goodness of God');
        assert.equal(ev.data.activeRegionName, 'Chorus');
        assert.equal(ev.data.armedRegionIdx, 2);
        assert.equal(ev.data.armedRegionName, 'Bridge');
        assert.equal(ev.data.regionModes.reg_br, 'repeat');
        assert.equal(ev.data.isPlaying, true);
        assert.equal(ev.data.playheadSec, 42.75);
        assert.equal(ev.data.scrollRatio, 0.35);
        assert.equal(ev.data.cueVoice, true);
        assert.ok(ev.data.cueAt > 0);
    } finally {
        if (follower) follower.close();
        await h.cleanup();
    }
});

test('v251 (3): WorshipAudioEngine supports quantized arm/jump regions, cue tones, Voice Cues channel & Lyrics-Only Silent Timer', async () => {
    const engineSrc = await fsp.readFile(path.join(ROOT, 'public', 'js', 'worship-audio-engine.js'), 'utf8');
    const storage = new Map();
    const sandbox = {
        window: {},
        localStorage: {
            getItem: (k) => (storage.has(k) ? storage.get(k) : null),
            setItem: (k, v) => storage.set(k, String(v))
        },
        performance: { now: () => Date.now() },
        setTimeout,
        clearTimeout,
        setInterval,
        clearInterval,
        console
    };
    vm.createContext(sandbox);
    vm.runInContext(engineSrc, sandbox);

    const eng = sandbox.window.WorshipAudioEngine;
    assert.equal(typeof eng.configureSilentTimer, 'function');
    assert.equal(typeof eng.startSilentTimer, 'function');
    assert.equal(typeof eng.pauseSilentTimer, 'function');
    assert.equal(typeof eng.setRegions, 'function');
    assert.equal(typeof eng.armRegion, 'function');
    assert.equal(typeof eng.jumpToRegionNow, 'function');
    assert.equal(typeof eng.setRegionMode, 'function');
    assert.equal(typeof eng.playCueTone, 'function');
    assert.equal(typeof eng.getCueGain, 'function');

    // Voice Cues channel volume & mute
    assert.ok(eng.getCueGain() > 0, 'Voice Cues channel should default to audible');
    eng.toggleStemMute('cues');
    assert.equal(eng.getCueGain(), 0, 'Muting cues channel must set cue gain to 0');
    eng.toggleStemMute('cues');
    eng.setStemVolume('cues', 0.6);
    assert.equal(eng.getCueGain(), 0.6);

    // Silent Timer mode + Arm-vs-Jump behavior
    const cfg = eng.configureSilentTimer(180);
    assert.equal(cfg.mode, 'silent');
    assert.equal(cfg.duration, 180);

    eng.setRegions([
        { id: 'r1', name: 'Verse 1', start: 0, end: 30, color: '#3B82F6', mode: 'continue' },
        { id: 'r2', name: 'Chorus', start: 30, end: 60, color: '#EA580C', mode: 'continue' },
        { id: 'r3', name: 'Bridge', start: 60, end: 90, color: '#E11D48', mode: 'repeat' }
    ]);

    // When stopped, tapping a region seeks immediately
    const seekedRes = await eng.armRegion(1);
    assert.equal(seekedRes.action, 'seeked');
    assert.equal(eng.getState().currentTime, 30);

    // When playing, tapping a different region ARMS it without cutting playback
    eng.startSilentTimer();
    assert.equal(eng.getState().isPlaying, true);
    const armedRes = await eng.armRegion(2);
    assert.equal(armedRes.action, 'armed');
    assert.equal(eng.getState().armedRegionIdx, 2);

    // Instant jump clears armed and jumps directly to Bridge
    await eng.jumpToRegionNow(2);
    assert.equal(eng.getState().armedRegionIdx, -1);
    assert.equal(eng.getState().activeRegionIdx, 2);

    // Clean stop so zero timers linger
    eng.stopSilentTimer();
    assert.equal(eng.getState().isPlaying, false);
});

test('v251 (4): Bulletproof Offline fallback (both synthetic 503 & network throw), SVG renderIcon, Safety Locks & Queue', async () => {
    const jsSrc = await fsp.readFile(path.join(ROOT, 'public', 'js', 'v3-worship.js'), 'utf8');
    const storage = new Map();
    const cachedSnapshot = {
        savedAt: '2027-01-12T08:00:00.000Z',
        data: {
            songs: [{ id: 10, title: 'Goodness of God', artist: 'Bethel', song_key: 'G', bpm: '63', chordpro: '{comment: Verse 1}\n[G]I love You\n{comment: Chorus}\n[C]Faithful' }],
            setlists: [{ id: 5, name: 'Sunday Worship', category: 'Worship / GIG', scheduled_date: '2027-01-17', songs: [{ mapping_id: 1, song_id: 10, title: 'Goodness of God', song_key: 'G' }], assignments: [], comments: [] }],
            teamDirectory: [],
            blockouts: [],
            myBlockouts: [],
            myInvites: [],
            canDelete: false,
            currentYouthId: 1
        }
    };
    storage.set('fog_worship_offline_v2', JSON.stringify(cachedSnapshot));

    const pillEl = { classList: { toggle() {}, add() {}, remove() {} }, innerText: '' };
    const stopBtn = { classList: { add() {}, remove() {}, toggle() {} } };
    const stopLbl = { innerText: 'Stop' };
    const byId = { wsOfflineStatusPill: pillEl, wsDockStopBtn: stopBtn, wsDockStopLabel: stopLbl };

    let fetchBehavior = '503';
    const sandbox = {
        window: {
            addEventListener() {},
            innerWidth: 1200,
            WorshipAudioEngine: {
                _playing: true,
                _seeked: null,
                _stopped: false,
                getState() { return { isPlaying: this._playing, currentTime: 15, duration: 180, stemState: {} }; },
                stop() { this._stopped = true; this._playing = false; },
                seek(v) { this._seeked = v; },
                setCallbacks() {}
            }
        },
        document: {
            addEventListener() {},
            getElementById: (id) => byId[id] || null,
            querySelectorAll: () => []
        },
        localStorage: {
            getItem: (k) => (storage.has(k) ? storage.get(k) : null),
            setItem: (k, v) => storage.set(k, String(v))
        },
        navigator: { onLine: true },
        fetch: async () => {
            if (fetchBehavior === 'throw') throw new Error('Failed to fetch');
            return { ok: false, status: 503, json: async () => ({ error: 'Requires an internet connection' }) };
        },
        setTimeout,
        clearTimeout,
        console
    };
    vm.createContext(sandbox);
    vm.runInContext(jsSrc, sandbox);
    const W = sandbox.window.V3Worship;

    // 1. Offline fallback on synthetic HTTP 503 response (OfflineManager.overrideFetch behavior)
    await W.loadModule();
    assert.equal(W._isOffline, true);
    assert.equal(W._data.setlists.length, 1);
    assert.equal(W._data.songs.length, 1);
    assert.ok(pillEl.innerText.includes('1 Setlist, 1 Song'), `Offline pill must show cached counts, got: ${pillEl.innerText}`);

    // 2. Offline fallback on thrown network error
    W._data = { songs: [], setlists: [] };
    W._loaded = false;
    fetchBehavior = 'throw';
    await W.loadSongs();
    assert.equal(W._isOffline, true);
    assert.equal(W._data.setlists.length, 1);

    // 3. Crisp inline SVG icon helper
    for (const iconName of ['play', 'pause', 'stop', 'next', 'loop', 'radio', 'lock', 'mic', 'volume']) {
        const svg = W.renderIcon(iconName);
        assert.ok(svg.startsWith('<svg') && svg.includes('</svg>'), `renderIcon('${iconName}') must return inline SVG`);
    }

    // 4. Auto-derive Audio Regions from ChordPro sections + sync_timings
    const derived = W.deriveDefaultRegions(
        [{ idx: 0, name: 'Verse 1', lineIdx: 0 }, { idx: 1, name: 'Chorus', lineIdx: 2 }],
        [{ lineIdx: 1, time: 10 }, { lineIdx: 3, time: 45 }],
        180
    );
    assert.equal(derived.length, 2);
    assert.equal(derived[0].start, 10);
    assert.equal(derived[0].end, 45);
    assert.equal(derived[1].start, 45);
    assert.equal(derived[1].end, 180);

    // 5. Stage Safety Locks: Double-Tap Stop Protection & Lock Scrub While Playing
    W._safetyLocks.doubleStop = true;
    W._safetyLocks.lockScrub = true;
    W.deckStop();
    assert.equal(sandbox.window.WorshipAudioEngine._stopped, false, 'First Stop tap must NOT stop immediately when Double-Tap Stop is enabled');
    assert.equal(stopLbl.innerText, 'Tap Again to Stop');
    W.deckStop();
    assert.equal(sandbox.window.WorshipAudioEngine._stopped, true, 'Second Stop tap within 2s must stop playback');

    sandbox.window.WorshipAudioEngine._playing = true;
    sandbox.window.WorshipAudioEngine._seeked = null;
    W.deckSeek('55');
    assert.equal(sandbox.window.WorshipAudioEngine._seeked, null, 'Scrub must be blocked while playing when Lock Scrub is enabled');
});

test('v251 (5): Official FOG Branding, 4-Zone Stage DOM, Zero Inline Onclick, Zero ?? & SW Precache Parity', async () => {
    const [swSrc, indexHtml, worshipJs, worshipCss, audioJs, routeJs] = await Promise.all([
        fsp.readFile(path.join(ROOT, 'public', 'sw.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'index.html'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'js', 'v3-worship.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'css', 'v3-styles.css'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'js', 'worship-audio-engine.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'routes', 'worship-hub-v2.js'), 'utf8')
    ]);

    // 1. Official FOG logo file exists on disk AND is rendered in BOTH #worshipTab and #worshipStudioModal
    assert.equal(fs.existsSync(path.join(ROOT, 'public', 'img', 'logo.png')), true, 'public/img/logo.png must exist on disk');
    const worshipTabStart = indexHtml.indexOf('<div id="worshipTab"');
    const worshipTabEnd = indexHtml.indexOf('<div id="ministriesTab"');
    const worshipTabHtml = indexHtml.slice(worshipTabStart, worshipTabEnd);
    assert.ok(worshipTabHtml.includes('src="/img/logo.png"'), '#worshipTab must render official FOG logo /img/logo.png');

    const studioStart = indexHtml.indexOf('<div id="worshipStudioModal"');
    const studioEnd = indexHtml.indexOf('<!-- FLOATING MINI PLAYER FALLBACK -->');
    const studioHtml = indexHtml.slice(studioStart, studioEnd);
    assert.ok(studioHtml.includes('src="/img/logo.png"'), '#worshipStudioModal must render official FOG logo /img/logo.png');
    assert.ok(studioHtml.includes('data-koinonia-offline-control="1"'), '#worshipStudioModal must allow offline-readonly interactions');

    // 2. Stage Traxx 4 4-Zone DOM elements
    for (const id of [
        'wsStageShell',
        'wsStageSectionRibbon',
        'wsStageWorkspace',
        'wsStageToolsDrawer',
        'wsStageDock',
        'wsSafetyLockBtn',
        'wsSafetyLockMenu',
        'wsFollowerSyncPill',
        'wsStageQueuePanel',
        'wsStageLiveMdPanel',
        'wsRegionsEditorContainer',
        'wsTimestampEditorContainer',
        'wsDockLoopSongBtn',
        'wsDockAutoplayBtn',
        'wsScrollSpeedVal',
        'wsPlaybarModeBadge'
    ]) {
        assert.ok(studioHtml.includes(`id="${id}"`), `Stage Player must include #${id}`);
    }

    // 3. Zero inline dynamic event handlers in v3-worship.js
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(worshipJs), false, 'v3-worship.js must have zero inline onclick/onchange/oninput/onsubmit handlers');

    // 4. Zero corrupted ?? sequences
    for (const [name, src] of [
        ['v3-worship.js', worshipJs],
        ['v3-styles.css', worshipCss],
        ['worship-audio-engine.js', audioJs],
        ['routes/worship-hub-v2.js', routeJs]
    ]) {
        assert.equal(/\?\?/.test(src), false, `${name} must not contain ?? sequences`);
    }

    // 5. CSS scope & v189 guardrail + SW v250 precache parity preserved
    assert.equal(worshipCss.includes('.eh-dock'), false, 'v3-styles.css must never touch .eh-dock rules');
    assert.ok(swSrc.includes("const CACHE_NAME = 'fog-portal-v257'"), 'sw.js CACHE_NAME must stay fog-portal-v257');
    assert.ok(swSrc.includes("'/img/logo.png'"), 'sw.js must precache /img/logo.png');
    assert.ok(audioJs.includes('armRegion') && audioJs.includes('playCueTone') && audioJs.includes('startSilentTimer'));
});
