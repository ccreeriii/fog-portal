'use strict';

/**
 * FOG Portal v252 — Worship Hub V2.4 (8-Track Stage Traxx Mixer: 6 Stems + Click + MD Voice Cue)
 * Verification Suite covering Goals 1-4 + Strict Guardrails.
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

function httpJson(baseUrl, method, urlPath, { body = null, headers = {}, rawBody = null } = {}) {
    return new Promise((resolve, reject) => {
        const u = new URL(urlPath, baseUrl);
        const payload = rawBody !== null ? rawBody : (body !== null ? JSON.stringify(body) : null);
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

async function createWorshipHarness() {
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v252-worship-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const mediaDir = path.join(tmpDir, 'worship-media');
    const db = new sqlite3.Database(dbPath);

    await runSql(db, `PRAGMA foreign_keys = ON`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, profile_picture TEXT)`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS ministries (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS ministry_roles (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER, ministry_id INTEGER, role_level TEXT, sub_role TEXT)`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS blockout_dates (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER NOT NULL, block_date TEXT NOT NULL, reason TEXT, created_at DATETIME, UNIQUE(youth_id, block_date))`);

    // Seed exact 31 koinonia_* tables + 1 coop_chat_audit_logs table
    for (let i = 1; i <= 31; i += 1) {
        await runSql(db, `CREATE TABLE IF NOT EXISTS koinonia_guard_${i} (id INTEGER PRIMARY KEY)`);
    }
    await runSql(db, `CREATE TABLE IF NOT EXISTS coop_chat_audit_logs (id INTEGER PRIMARY KEY)`);
    await runSql(db, `INSERT INTO youth (id, name) VALUES (1, 'Anna MD'), (2, 'Ben Drummer')`);

    const app = express();
    app.use(express.json());

    const requireAuth = (req, res, next) => {
        const mode = String(req.headers['x-test-auth'] || '').trim();
        if (!mode || mode === 'none') return res.status(401).json({ error: 'Authentication required.' });
        if (mode === 'no-worship') {
            req.auth = { youthId: 2, username: 'ben', permissions: [] };
            return next();
        }
        req.auth = {
            youthId: 1,
            username: 'anna',
            isAdmin: mode === 'admin',
            permissions: ['access_worship', 'delete_entries']
        };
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
        mediaDir,
        baseUrl: `http://127.0.0.1:${port}`,
        async cleanup() {
            await new Promise((resolve) => server.close(() => resolve()));
            await closeDb(db);
            await fsp.rm(tmpDir, { recursive: true, force: true });
        }
    };
}

function createMockAudioEngineSandbox(storageMap) {
    const storage = storageMap || new Map();
    const graphNodes = [];
    const createdOscillators = [];

    class MockGainNode {
        constructor(tag) {
            this.kind = 'GainNode';
            this.tag = tag || `gain_${graphNodes.length}`;
            this.connections = [];
            this.gain = {
                value: 1,
                lastTarget: 1,
                setValueAtTime: (v) => { this.gain.value = v; this.gain.lastTarget = v; },
                setTargetAtTime: (v) => { this.gain.value = v; this.gain.lastTarget = v; },
                linearRampToValueAtTime: (v) => { this.gain.value = v; },
                exponentialRampToValueAtTime: (v) => { this.gain.value = v; },
                cancelScheduledValues: () => {}
            };
            graphNodes.push(this);
        }
        connect(dest) { this.connections.push(dest); return dest; }
        disconnect() {}
    }

    class MockSourceNode {
        constructor() {
            this.kind = 'BufferSourceNode';
            this.buffer = null;
            this.connections = [];
            this.startedAt = null;
            this.playbackRate = {
                value: 1.0,
                setValueAtTime: (v) => { this.playbackRate.value = v; }
            };
            graphNodes.push(this);
        }
        connect(dest) { this.connections.push(dest); return dest; }
        disconnect() {}
        start(when, offset) { this.startedAt = { when, offset }; }
        stop() {}
    }

    class MockOscillatorNode {
        constructor() {
            this.kind = 'OscillatorNode';
            this.frequency = { value: 440, setValueAtTime: () => {} };
            this.connections = [];
            createdOscillators.push(this);
        }
        connect(dest) { this.connections.push(dest); return dest; }
        start() {}
        stop() {}
    }

    class MockScriptProcessorNode {
        constructor() {
            this.kind = 'PitchNode';
            this.connections = [];
            graphNodes.push(this);
        }
        connect(dest) { this.connections.push(dest); return dest; }
        disconnect() {}
    }

    class MockAudioContext {
        constructor() {
            this.state = 'running';
            this.currentTime = 1.0;
            this.destination = { kind: 'Destination' };
        }
        async resume() { this.state = 'running'; }
        createGain() { return new MockGainNode(); }
        createBufferSource() { return new MockSourceNode(); }
        createOscillator() { return new MockOscillatorNode(); }
        createScriptProcessor() { return new MockScriptProcessorNode(); }
        async decodeAudioData(arr) {
            return { duration: 180, byteLength: arr ? arr.byteLength : 16 };
        }
    }

    const sandbox = {
        window: {
            AudioContext: MockAudioContext
        },
        localStorage: {
            getItem: (k) => (storage.has(k) ? storage.get(k) : null),
            setItem: (k, v) => storage.set(k, String(v))
        },
        fetch: async (url) => ({
            ok: true,
            status: 200,
            arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
            url
        }),
        performance: { now: () => Date.now() },
        setTimeout: (fn, ms) => {
            const t = setTimeout(fn, ms);
            if (t && typeof t.unref === 'function') t.unref();
            return t;
        },
        clearTimeout,
        setInterval: (fn, ms) => {
            const t = setInterval(fn, ms);
            if (t && typeof t.unref === 'function') t.unref();
            return t;
        },
        clearInterval,
        console
    };
    return { sandbox, graphNodes, createdOscillators, storage };
}

test('v252 (1): Backend additive 8-track columns, upload/delete across guitar/piano/click/cue(+cues alias), disk cleanup, auth guards & 31 koinonia_* tables intact', async () => {
    const h = await createWorshipHarness();
    const authHeaders = { 'x-test-auth': 'admin' };
    try {
        // 401/403 guards enforced
        const unauth = await httpJson(h.baseUrl, 'POST', '/api/worship/v2/songs/1/upload-media?slot=guitar', {
            headers: { 'x-test-auth': 'none', 'Content-Type': 'application/octet-stream' },
            rawBody: Buffer.from('mock')
        });
        assert.equal(unauth.status, 401);
        const forbidden = await httpJson(h.baseUrl, 'POST', '/api/worship/v2/songs/1/upload-media?slot=guitar', {
            headers: { 'x-test-auth': 'no-worship', 'Content-Type': 'application/octet-stream' },
            rawBody: Buffer.from('mock')
        });
        assert.equal(forbidden.status, 403);

        // Additive columns exist
        const songCols = (await allSql(h.db, `PRAGMA table_info(songs)`)).map((c) => c.name);
        for (const col of ['stem_guitar_path', 'stem_piano_path', 'stem_click_path', 'stem_cue_path']) {
            assert.ok(songCols.includes(col), `songs.${col} column must exist`);
        }

        // Exact 31 koinonia_* + 1 coop_chat_audit_logs tables preserved
        const tables = (await allSql(h.db, `SELECT name FROM sqlite_master WHERE type='table'`)).map((t) => t.name);
        assert.equal(tables.filter((n) => n.startsWith('koinonia_')).length, 31, 'Exactly 31 koinonia_* tables must remain intact');
        assert.equal(tables.filter((n) => n === 'coop_chat_audit_logs').length, 1, 'coop_chat_audit_logs table must remain intact');

        // Create song & attach to setlist
        const created = await httpJson(h.baseUrl, 'POST', '/api/worship/v2/songs', {
            headers: authHeaders,
            body: { title: 'Gratitude', artist: 'Brandon Lake', song_key: 'B', bpm: '78' }
        });
        assert.equal(created.status, 200);
        const songId = created.json.id;

        const slRes = await httpJson(h.baseUrl, 'POST', '/api/worship/v2/setlists', {
            headers: authHeaders,
            body: { name: 'Sunday Worship 8-Track', category: 'Worship / GIG', scheduled_date: '2027-01-24' }
        });
        const setlistId = slRes.json.id;
        await httpJson(h.baseUrl, 'POST', `/api/worship/v2/setlists/${setlistId}/songs`, {
            headers: authHeaders,
            body: { song_id: songId }
        });

        // Invalid slot rejects with 400 listing all 9 supported slots
        const badSlot = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/songs/${songId}/upload-media?slot=trumpet`, {
            headers: { ...authHeaders, 'Content-Type': 'application/octet-stream' },
            rawBody: Buffer.from('mock')
        });
        assert.equal(badSlot.status, 400);
        for (const s of ['main', 'vocals', 'drums', 'bass', 'guitar', 'piano', 'other', 'click', 'cue']) {
            assert.ok(badSlot.json.error.includes(s), `Invalid slot message must list ${s}`);
        }

        // Upload across guitar, piano, click, and cues alias (maps to stem_cue_path)
        const uploadedFiles = [];
        for (const [slot, expectedCol] of [
            ['guitar', 'stem_guitar_path'],
            ['piano', 'stem_piano_path'],
            ['click', 'stem_click_path'],
            ['cues', 'stem_cue_path']
        ]) {
            const up = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/songs/${songId}/upload-media?slot=${slot}`, {
                headers: {
                    ...authHeaders,
                    'Content-Type': 'application/octet-stream',
                    'X-Filename': encodeURIComponent(`track_${slot}.mp3`)
                },
                rawBody: Buffer.from(`audio-bytes-${slot}`)
            });
            assert.equal(up.status, 200, `Upload failed for slot=${slot}`);
            assert.ok(up.json.song[expectedCol], `${expectedCol} must be populated after slot=${slot} upload`);
            assert.equal(fs.existsSync(path.join(h.mediaDir, up.json.filename)), true);
            uploadedFiles.push(up.json.filename);
        }

        // Verify /bootstrap, /songs, and /setlists all return the 4 new columns
        const [boot, songsEp, setlistsEp] = await Promise.all([
            httpJson(h.baseUrl, 'GET', '/api/worship/v2/bootstrap', { headers: authHeaders }),
            httpJson(h.baseUrl, 'GET', '/api/worship/v2/songs', { headers: authHeaders }),
            httpJson(h.baseUrl, 'GET', '/api/worship/v2/setlists', { headers: authHeaders })
        ]);
        const bootSong = boot.json.songs.find((s) => s.id === songId);
        const listSong = songsEp.json.find((s) => s.id === songId);
        const slSong = setlistsEp.json.find((x) => x.id === setlistId).songs.find((s) => s.song_id === songId);

        for (const obj of [bootSong, listSong, slSong]) {
            assert.ok(obj.stem_guitar_path, 'stem_guitar_path returned');
            assert.ok(obj.stem_piano_path, 'stem_piano_path returned');
            assert.ok(obj.stem_click_path, 'stem_click_path returned');
            assert.ok(obj.stem_cue_path, 'stem_cue_path returned');
        }

        // Delete cue via 'cues' alias -> clears column and deletes file on disk
        const cueFilename = bootSong.stem_cue_path;
        const delCue = await httpJson(h.baseUrl, 'DELETE', `/api/worship/v2/songs/${songId}/media/cues`, { headers: authHeaders });
        assert.equal(delCue.status, 200);
        assert.equal(delCue.json.song.stem_cue_path, null);
        assert.equal(fs.existsSync(path.join(h.mediaDir, cueFilename)), false, 'Deleted cue file must be removed from disk');

        // Re-upload cue via 'cue' slot and verify DELETE /songs/:id cleans up ALL slots on disk without orphans
        const reCue = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/songs/${songId}/upload-media?slot=cue`, {
            headers: { ...authHeaders, 'Content-Type': 'application/octet-stream', 'X-Filename': 'guide.mp3' },
            rawBody: Buffer.from('guide-bytes')
        });
        assert.equal(reCue.status, 200);
        const allFilesBeforeDelete = [
            bootSong.stem_guitar_path,
            bootSong.stem_piano_path,
            bootSong.stem_click_path,
            reCue.json.filename
        ];

        const delSong = await httpJson(h.baseUrl, 'DELETE', `/api/worship/v2/songs/${songId}`, { headers: authHeaders });
        assert.equal(delSong.status, 200);
        for (const f of allFilesBeforeDelete) {
            assert.equal(fs.existsSync(path.join(h.mediaDir, f)), false, `Orphan file ${f} must be cleaned up on song delete`);
        }
    } finally {
        await h.cleanup();
    }
});

test('v252 (2): WorshipAudioEngine 8-track order, Pitch-Bypass Utility Bus routing, loadTracks & Unified 8-Track Mute/Solo Matrix', async () => {
    const engineSrc = await fsp.readFile(path.join(ROOT, 'public', 'js', 'worship-audio-engine.js'), 'utf8');
    const { sandbox, graphNodes, createdOscillators, storage } = createMockAudioEngineSandbox();
    vm.createContext(sandbox);
    vm.runInContext(engineSrc, sandbox);
    const eng = sandbox.window.WorshipAudioEngine;

    // 1. Exact 8-track order
    assert.deepEqual(
        Array.from(eng.getTrackOrder()),
        ['vocals', 'drums', 'bass', 'guitar', 'piano', 'other', 'click', 'cues']
    );
    assert.equal(eng.getTrackBus('vocals'), 'pitch');
    assert.equal(eng.getTrackBus('guitar'), 'pitch');
    assert.equal(eng.getTrackBus('piano'), 'pitch');
    assert.equal(eng.getTrackBus('click'), 'utility');
    assert.equal(eng.getTrackBus('cues'), 'utility');
    assert.equal(eng.getTrackBus('cue'), 'utility');

    // 2. loadTracks loads all 6 musical stems + click + cues simultaneously
    const loadRes = await eng.loadTracks({
        vocals: '/api/worship/v2/media/v.mp3',
        drums: '/api/worship/v2/media/d.mp3',
        bass: '/api/worship/v2/media/b.mp3',
        guitar: '/api/worship/v2/media/g.mp3',
        piano: '/api/worship/v2/media/p.mp3',
        other: '/api/worship/v2/media/o.mp3',
        click: '/api/worship/v2/media/click.mp3',
        cue: '/api/worship/v2/media/cue.mp3'
    });
    assert.equal(loadRes.ok, true);
    assert.equal(loadRes.mode, 'stems');
    assert.equal(loadRes.stems.length, 8);
    assert.deepEqual(Array.from(loadRes.musicalStems), ['vocals', 'drums', 'bass', 'guitar', 'piano', 'other']);
    assert.deepEqual(Array.from(loadRes.utilityTracks), ['click', 'cues']);

    // 3. Verify real Web Audio graph routing on play():
    //    mixBus (graphNodes[0]) -> PitchNode -> masterGain (graphNodes[2])
    //    utilityBus (graphNodes[1]) -> masterGain (graphNodes[2]) [BYPASSES PitchNode!]
    await eng.play();
    const mixBus = graphNodes[0];
    const utilityBus = graphNodes[1];
    const masterGain = graphNodes[2];
    const pitchNode = graphNodes.find((n) => n.kind === 'PitchNode');

    assert.ok(pitchNode, 'PitchNode must be attached');
    assert.ok(mixBus.connections.includes(pitchNode), 'mixBus must connect into PitchNode');
    assert.ok(pitchNode.connections.includes(masterGain), 'PitchNode must connect into masterGain');
    assert.ok(utilityBus.connections.includes(masterGain), 'utilityBus must connect directly to masterGain');
    assert.equal(utilityBus.connections.includes(pitchNode), false, 'utilityBus MUST bypass PitchNode');

    // Count how many track gains routed to mixBus (6 musical stems) vs utilityBus (2 utility tracks)
    const gainNodesToMix = graphNodes.filter((n) => n.kind === 'GainNode' && n.connections.includes(mixBus));
    const gainNodesToUtil = graphNodes.filter((n) => n.kind === 'GainNode' && n.connections.includes(utilityBus));
    assert.equal(gainNodesToMix.length, 6, 'All 6 musical stems must route into mixBus -> pitchNode');
    assert.equal(gainNodesToUtil.length, 2, 'Click and MD Cue must route into utilityBus bypassing pitchNode');

    // Also verify crossfadeSeek preserves pitch-bypass routing
    const beforeCount = graphNodes.length;
    await eng.crossfadeSeek(30);
    const newNodes = graphNodes.slice(beforeCount);
    assert.equal(newNodes.filter((n) => n.kind === 'GainNode' && n.connections.includes(mixBus)).length, 6);
    assert.equal(newNodes.filter((n) => n.kind === 'GainNode' && n.connections.includes(utilityBus)).length, 2);
    eng.stop();

    // 4. Unified 8-Track Mute & Solo matrix
    eng.resetMixer();
    for (const slot of eng.getTrackOrder()) {
        assert.equal(eng.isTrackAudible(slot), true, `${slot} must be audible after resetMixer()`);
        assert.equal(eng.getTrackEffectiveGain(slot), 1.0, `${slot} must reset to 1.0 volume`);
    }

    // Soloing click silences all 6 musical stems + MD cues
    eng.toggleStemSolo('click');
    assert.equal(eng.isTrackAudible('click'), true);
    assert.equal(eng.getClickGain(), 1.0);
    assert.equal(eng.getCueGain(), 0);
    for (const slot of ['vocals', 'drums', 'bass', 'guitar', 'piano', 'other', 'cues']) {
        assert.equal(eng.isTrackAudible(slot), false, `Soloing click must silence ${slot}`);
        assert.equal(eng.getTrackEffectiveGain(slot), 0);
    }

    // Clear Solo restores all tracks, then soloing cues silences click + all 6 stems
    eng.clearSolo();
    assert.equal(eng.isTrackAudible('guitar'), true);
    eng.toggleStemSolo('cues');
    assert.equal(eng.isTrackAudible('cues'), true);
    assert.equal(eng.getCueGain(), 1.0);
    assert.equal(eng.getClickGain(), 0);
    for (const slot of ['vocals', 'drums', 'bass', 'guitar', 'piano', 'other', 'click']) {
        assert.equal(eng.isTrackAudible(slot), false, `Soloing cues must silence ${slot}`);
    }

    // Soloing guitar silences built-in metronome oscillator too
    eng.clearSolo();
    eng.toggleStemSolo('guitar');
    assert.equal(eng.isTrackAudible('guitar'), true);
    assert.equal(eng.isTrackAudible('piano'), false);
    assert.equal(eng.isTrackAudible('click'), false);
    assert.equal(eng.isTrackAudible('cues'), false);
    const oscBefore = createdOscillators.length;
    await eng.toggleMetronome(120, '4/4');
    assert.equal(createdOscillators.length, oscBefore, 'Built-in metronome must not fire clicks while guitar is soloed');
    eng.stopMetronome();

    // Clear solo & test built-in metronome fires when click is audible
    eng.clearSolo();
    await eng.toggleMetronome(120, '4/4');
    assert.ok(createdOscillators.length > oscBefore, 'Built-in metronome must fire when click is audible');
    eng.stopMetronome();

    // Volume persistence for click & cues across reloads
    eng.setStemVolume('click', 0.55);
    eng.toggleStemMute('cues');
    assert.ok(storage.get('fog_worship_click_mix_v1').includes('0.55'));
    assert.ok(storage.get('fog_worship_cue_mix_v1').includes('"muted":true'));

    // Reset mixer restores all 8 tracks to 1.0, unmuted, unsoloed
    eng.resetMixer();
    for (const slot of eng.getTrackOrder()) {
        assert.equal(eng.getTrackEffectiveGain(slot), 1.0);
    }

    // Single-track main + uploaded click + uploaded cue load simultaneously
    const singleRes = await eng.loadTracks({
        main: '/api/worship/v2/media/full.mp3',
        click: '/api/worship/v2/media/click.mp3',
        cues: '/api/worship/v2/media/cue.mp3'
    });
    assert.equal(singleRes.ok, true);
    assert.equal(singleRes.mode, 'single');
    assert.equal(singleRes.hasMain, true);
    assert.deepEqual(Array.from(singleRes.utilityTracks), ['click', 'cues']);
});

test('v252 (3): UI 8-Track Upload Slots, 8-Track Mixer Renderer, Dynamic Badges, & Strict Guardrails', async () => {
    const [swSrc, indexHtml, worshipJs, worshipCss, audioJs, routeJs] = await Promise.all([
        fsp.readFile(path.join(ROOT, 'public', 'sw.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'index.html'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'js', 'v3-worship.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'css', 'v3-styles.css'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'js', 'worship-audio-engine.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'routes', 'worship-hub-v2.js'), 'utf8')
    ]);

    // Evaluate V3Worship in minimal DOM sandbox to verify renderMediaUploadSlots & renderStemsMixer
    const uploadBox = { innerHTML: '' };
    const mixerBox = { innerHTML: '', style: {} };
    const byId = {
        wsMediaUploadSlots: uploadBox,
        wsStemsMixerContainer: mixerBox
    };

    const mockEngineState = {
        loadedTracks: ['vocals', 'drums', 'bass', 'other', 'click'],
        hasMainTrack: false,
        hasClickAudio: true,
        hasCueAudio: false,
        anySolo: false,
        metroRunning: false,
        stemState: {
            vocals: { volume: 1.0, muted: false, solo: false },
            drums: { volume: 0.9, muted: false, solo: false },
            bass: { volume: 1.0, muted: false, solo: false },
            guitar: { volume: 1.0, muted: false, solo: false },
            piano: { volume: 1.0, muted: false, solo: false },
            other: { volume: 0.8, muted: false, solo: false },
            click: { volume: 0.85, muted: false, solo: false },
            cues: { volume: 0.85, muted: false, solo: false },
            main: { volume: 1.0, muted: false, solo: false }
        }
    };

    const sandbox = {
        window: {
            addEventListener() {},
            WorshipAudioEngine: {
                getState: () => mockEngineState
            }
        },
        document: {
            addEventListener() {},
            getElementById: (id) => byId[id] || null,
            querySelectorAll: () => [],
            querySelector: () => null
        },
        localStorage: { getItem: () => null, setItem() {} },
        navigator: { onLine: true },
        console
    };
    vm.createContext(sandbox);
    vm.runInContext(worshipJs, sandbox);
    const W = sandbox.window.V3Worship;

    // 1. All 9 upload slots rendered in renderMediaUploadSlots
    W.renderMediaUploadSlots({
        id: 7,
        local_audio_path: 'full.mp3',
        stem_vocals_path: 'v.mp3',
        stem_guitar_path: 'g.mp3',
        stem_piano_path: 'p.mp3',
        stem_click_path: 'c.mp3',
        stem_cue_path: 'q.mp3'
    });
    for (const slot of ['main', 'vocals', 'drums', 'bass', 'guitar', 'piano', 'other', 'click', 'cue']) {
        assert.ok(uploadBox.innerHTML.includes(`data-slot="${slot}"`), `Upload slot ${slot} must be rendered`);
    }

    // 2. 8-Track Mixer renders all 8 strips in order + Reset Mix & Clear Solo + legacy 4-stem compatibility
    W.renderStemsMixer(['vocals', 'drums', 'bass', 'other', 'click']);
    assert.ok(mixerBox.innerHTML.includes('data-action="mixer-reset"'), 'Mixer must have Reset Mix action');
    assert.ok(mixerBox.innerHTML.includes('data-action="mixer-clear-solo"'), 'Mixer must have Clear Solo action');
    for (const slot of ['vocals', 'drums', 'bass', 'guitar', 'piano', 'other', 'click', 'cues']) {
        assert.ok(mixerBox.innerHTML.includes(`data-mixer-slot="${slot}"`), `Mixer strip ${slot} must be rendered`);
    }
    assert.ok(mixerBox.innerHTML.includes('Audio Click'), 'Uploaded click track shows Audio Click pill');
    assert.ok(mixerBox.innerHTML.includes('Voice Synth'), 'Built-in MD Cue shows Voice Synth pill');
    assert.ok(mixerBox.innerHTML.includes('No Track'), 'Missing stems on legacy 4-stem song show No Track pill');
    assert.ok(mixerBox.innerHTML.includes('data-action="test-md-cue"'), 'MD Cue strip includes Test Cue button');

    // 3. Single-track mode renders Full Track (Main) + Upload 6 Stems + Click + MD Cue
    mockEngineState.loadedTracks = ['main'];
    mockEngineState.hasMainTrack = true;
    mockEngineState.hasClickAudio = false;
    W.renderStemsMixer(['main']);
    assert.ok(mixerBox.innerHTML.includes('Full Track (Main)'), 'Single-track mode must render Full Track (Main)');
    assert.ok(mixerBox.innerHTML.includes('Upload 6 Stems'), 'Single-track mode must render Upload 6 Stems button');
    assert.ok(mixerBox.innerHTML.includes('Start BPM Click'), 'Built-in Click shows Start BPM Click toggle');

    // 4. Dynamic stem badges across 4-stem and 6-stem songs
    assert.equal(W.getSongStemBadgeText({ stem_vocals_path: 'a', stem_drums_path: 'b', stem_bass_path: 'c', stem_other_path: 'd' }), 'Stems (4)');
    assert.equal(W.getSongStemBadgeText({
        stem_vocals_path: 'a', stem_drums_path: 'b', stem_bass_path: 'c',
        stem_guitar_path: 'd', stem_piano_path: 'e', stem_other_path: 'f'
    }), '6-Stems');
    assert.equal(W.hasSongStems({ stem_guitar_path: 'g.mp3' }), true);
    assert.equal(W.hasSongStems({ stem_piano_path: 'p.mp3' }), true);

    // 5. HTML headings & Songbook filter pill updated
    assert.ok(indexHtml.includes('8-Track Rehearsal &amp; Stage Uploads (6 Stems + Click + MD Cue)'));
    assert.ok(indexHtml.includes('data-song-filter="stems">Stems</button>'));

    // 6. Strict guardrails: zero inline handlers, zero ??, v189 CSS rule, SW v251 precache parity intact
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(worshipJs), false, 'v3-worship.js must have zero inline event handlers');
    for (const [name, src] of [
        ['v3-worship.js', worshipJs],
        ['v3-styles.css', worshipCss],
        ['worship-audio-engine.js', audioJs],
        ['routes/worship-hub-v2.js', routeJs]
    ]) {
        assert.equal(/\?\?/.test(src), false, `${name} must not contain ?? sequences`);
    }
    assert.equal(worshipCss.includes('.eh-dock'), false, 'v3-styles.css must preserve v189 CSS guardrail');
    assert.ok(swSrc.includes("const CACHE_NAME = 'fog-portal-v256'"), 'sw.js CACHE_NAME must stay fog-portal-v256');
    assert.ok(indexHtml.includes('/js/v3-worship.js?v=256') && indexHtml.includes('/js/worship-audio-engine.js?v=256'));
});
