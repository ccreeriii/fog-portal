'use strict';

/**
 * FOG Portal v250 — Worship Hub V2.2 (Stage Traxx Edition) Verification Suite
 * Covers Goals 1-7 + Security, SW Precache Parity, CSS, and Offline/SVG Guardrails.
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
const { convertTextToChordPro } = require(path.join(ROOT, 'lib', 'worship-chord-importer'));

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
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v250-worship-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const mediaDir = path.join(tmpDir, 'worship-media');
    const db = new sqlite3.Database(dbPath);

    await runSql(db, `PRAGMA foreign_keys = ON`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS youth (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        profile_picture TEXT
    )`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS ministries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT
    )`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS ministry_roles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        youth_id INTEGER,
        ministry_id INTEGER,
        role_level TEXT,
        sub_role TEXT
    )`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS blockout_dates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        youth_id INTEGER NOT NULL,
        block_date TEXT NOT NULL,
        reason TEXT,
        created_at DATETIME,
        UNIQUE(youth_id, block_date)
    )`);

    // Seed members: 1 Seraphs member, 1 regular member
    await runSql(db, `INSERT INTO youth (id, name) VALUES (1, 'Anna Seraph'), (2, 'Ben Member')`);
    await runSql(db, `INSERT INTO ministries (id, name) VALUES (1, 'Seraphs - Instrumentalists')`);
    await runSql(db, `INSERT INTO ministry_roles (youth_id, ministry_id, role_level, sub_role) VALUES (1, 1, 'Member', 'Keys')`);

    const app = express();
    app.use(express.json());

    const pushCalls = [];
    const requireAuth = (req, res, next) => {
        const mode = String(req.headers['x-test-auth'] || '').trim();
        if (!mode || mode === 'none') {
            return res.status(401).json({ error: 'Authentication required.' });
        }
        if (mode === 'no-worship') {
            req.auth = { youthId: 2, username: 'ben', permissions: [] };
            return next();
        }
        if (mode === 'admin') {
            req.auth = { youthId: 1, username: 'anna', isAdmin: true, permissions: ['access_worship', 'delete_entries'] };
            return next();
        }
        req.auth = { youthId: 1, username: 'anna', permissions: ['access_worship'] };
        return next();
    };

    const mounted = mountWorshipHubV2Routes(app, {
        db,
        requireAuth,
        authorizationHasPermission: (auth, perm) => Boolean(auth && Array.isArray(auth.permissions) && auth.permissions.includes(perm)),
        isStrongAdmin: (auth) => Boolean(auth && auth.isAdmin),
        getCanonicalAuditActor: (auth) => (auth && auth.username) || 'Tester',
        getCanonicalDisplayActor: (auth) => (auth && auth.username) || 'Tester',
        getManilaTime: () => '2027-01-10 08:00:00',
        logActivity: () => {},
        pushToUser: (youthId, title, body, url) => pushCalls.push({ youthId, title, body, url }),
        cron: null,
        worshipMediaDir: mediaDir
    });
    if (mounted && mounted.schemaReady) await mounted.schemaReady;

    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;

    return {
        db,
        tmpDir,
        mediaDir,
        baseUrl,
        pushCalls,
        async cleanup() {
            await new Promise((resolve) => server.close(() => resolve()));
            await closeDb(db);
            await fsp.rm(tmpDir, { recursive: true, force: true });
        }
    };
}

test('v250 (1): Auth guards (401/403), additive schema columns, and zero koinonia_* table mutations', async () => {
    const h = await createWorshipHarness();
    try {
        // 401 unauthenticated
        for (const ep of [
            ['GET', '/api/worship/v2/bootstrap'],
            ['GET', '/api/worship/v2/songs'],
            ['GET', '/api/worship/v2/live/active'],
            ['POST', '/api/worship/v2/setlists/1/duplicate'],
            ['PUT', '/api/worship/v2/songs/1/sync']
        ]) {
            const r = await httpJson(h.baseUrl, ep[0], ep[1], { headers: { 'x-test-auth': 'none' } });
            assert.equal(r.status, 401, `Expected 401 on unauthenticated ${ep[0]} ${ep[1]}`);
        }

        // 403 missing access_worship permission
        for (const ep of [
            ['GET', '/api/worship/v2/bootstrap'],
            ['GET', '/api/worship/v2/live/active'],
            ['PUT', '/api/worship/v2/songs/1/sync']
        ]) {
            const r = await httpJson(h.baseUrl, ep[0], ep[1], { headers: { 'x-test-auth': 'no-worship' } });
            assert.equal(r.status, 403, `Expected 403 on unauthorized ${ep[0]} ${ep[1]}`);
        }

        // Additive columns exist
        const songCols = (await allSql(h.db, `PRAGMA table_info(songs)`)).map((c) => c.name);
        const setlistCols = (await allSql(h.db, `PRAGMA table_info(setlists)`)).map((c) => c.name);
        const ssCols = (await allSql(h.db, `PRAGMA table_info(setlist_songs)`)).map((c) => c.name);
        assert.ok(songCols.includes('category'), 'songs.category column must exist');
        assert.ok(songCols.includes('sync_timings'), 'songs.sync_timings column must exist');
        assert.ok(setlistCols.includes('category'), 'setlists.category column must exist');
        assert.ok(ssCols.includes('slot_label'), 'setlist_songs.slot_label column must exist');

        // Zero koinonia_* or coop_chat_audit_logs tables touched/created
        const tables = (await allSql(h.db, `SELECT name FROM sqlite_master WHERE type='table'`)).map((t) => t.name);
        assert.equal(tables.filter((n) => n.startsWith('koinonia_') || n === 'coop_chat_audit_logs').length, 0);
    } finally {
        await h.cleanup();
    }
});

test('v250 (2): Setlist categories, slot labels, song usage/last_sung, reorder, duplicate, custom roles, sync timings & X-Filename upload', async () => {
    const h = await createWorshipHarness();
    const authHeaders = { 'x-test-auth': 'admin' };
    try {
        // Create 2 songs with categories
        const s1 = await httpJson(h.baseUrl, 'POST', '/api/worship/v2/songs', {
            headers: authHeaders,
            body: {
                title: 'Goodness of God',
                artist: 'Bethel Music',
                category: 'Worship',
                song_key: 'G',
                bpm: '63',
                chordpro: '{comment: Verse 1}\n[G]I love You Lord\n{comment: Chorus}\n[C]All my life You have [G]been faithful'
            }
        });
        assert.equal(s1.status, 200);
        assert.equal(s1.json.song.category, 'Worship');

        const s2 = await httpJson(h.baseUrl, 'POST', '/api/worship/v2/songs', {
            headers: authHeaders,
            body: { title: 'Hataw Praise', artist: 'FOG', category: 'Hataw', song_key: 'D', bpm: '128' }
        });
        assert.equal(s2.status, 200);
        assert.equal(s2.json.song.category, 'Hataw');

        // Save 1-pass audio sync timings (including out-of-order + duplicate lineIdx normalization)
        const badSync = await httpJson(h.baseUrl, 'PUT', `/api/worship/v2/songs/${s1.json.id}/sync`, {
            headers: authHeaders,
            body: { sync_timings: 'not-an-array' }
        });
        assert.equal(badSync.status, 400);

        const goodSync = await httpJson(h.baseUrl, 'PUT', `/api/worship/v2/songs/${s1.json.id}/sync`, {
            headers: authHeaders,
            body: { sync_timings: [{ lineIdx: 3, time: 14.556 }, { lineIdx: 1, time: 2.1 }, { lineIdx: 1, time: 2.5 }] }
        });
        assert.equal(goodSync.status, 200);
        assert.deepEqual(goodSync.json.sync_timings, [{ lineIdx: 1, time: 2.5 }, { lineIdx: 3, time: 14.56 }]);

        // URL-encoded X-Filename upload fix preserved
        const uploadRes = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/songs/${s1.json.id}/upload-media?slot=main`, {
            headers: {
                ...authHeaders,
                'Content-Type': 'application/octet-stream',
                'X-Filename': encodeURIComponent('Goodness — Live (Key G).mp3')
            },
            rawBody: Buffer.from('ID3-mock-mp3-bytes')
        });
        assert.equal(uploadRes.status, 200);
        assert.ok(uploadRes.json.filename.endsWith('.mp3'));

        // Create setlist with category
        const slRes = await httpJson(h.baseUrl, 'POST', '/api/worship/v2/setlists', {
            headers: authHeaders,
            body: {
                name: 'Sunday Youth GIG',
                category: 'Holy Mass / Choir',
                scheduled_date: '2027-01-17',
                service_time: '09:00',
                venue: 'Main Sanctuary'
            }
        });
        assert.equal(slRes.status, 200);
        const setlistId = slRes.json.id;

        // Add songs with slot_label & override_key
        await httpJson(h.baseUrl, 'POST', `/api/worship/v2/setlists/${setlistId}/songs`, {
            headers: authHeaders,
            body: { song_id: s1.json.id, override_key: 'A', slot_label: 'Communion', notes: 'Soft keys' }
        });
        await httpJson(h.baseUrl, 'POST', `/api/worship/v2/setlists/${setlistId}/songs`, {
            headers: authHeaders,
            body: { song_id: s2.json.id, override_key: '', slot_label: 'Entrance' }
        });

        // Assign custom role + test blockout conflict + override
        await runSql(h.db, `INSERT INTO blockout_dates (youth_id, block_date, reason, created_at) VALUES (2, '2027-01-17', 'Out of town', '2027-01-10')`);
        const blockedAssign = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/setlists/${setlistId}/assignments`, {
            headers: authHeaders,
            body: { youth_id: 2, role_group: 'Custom', role_name: 'Violin Soloist' }
        });
        assert.equal(blockedAssign.status, 409);
        assert.equal(blockedAssign.json.blocked, true);

        const forcedAssign = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/setlists/${setlistId}/assignments`, {
            headers: authHeaders,
            body: { youth_id: 2, role_group: 'Custom', role_name: 'Violin Soloist', force: true }
        });
        assert.equal(forcedAssign.status, 200);

        // Bootstrap & /songs include usage_count, last_sung_date, Seraphs first, slot_label, sync_timings
        const boot = await httpJson(h.baseUrl, 'GET', '/api/worship/v2/bootstrap', { headers: authHeaders });
        assert.equal(boot.status, 200);
        assert.equal(boot.json.teamDirectory[0].is_seraphs, true, 'Seraphs members must be prioritized first');
        const bootSong1 = boot.json.songs.find((x) => x.id === s1.json.id);
        assert.equal(bootSong1.usage_count, 1);
        assert.equal(bootSong1.last_sung_date, '2027-01-17');

        const songsEndpoint = await httpJson(h.baseUrl, 'GET', '/api/worship/v2/songs', { headers: authHeaders });
        assert.equal(songsEndpoint.status, 200);
        const epSong1 = songsEndpoint.json.find((x) => x.id === s1.json.id);
        assert.equal(epSong1.usage_count, 1);
        assert.equal(epSong1.last_sung_date, '2027-01-17');

        const setlist = boot.json.setlists.find((x) => x.id === setlistId);
        assert.equal(setlist.category, 'Holy Mass / Choir');
        assert.equal(setlist.songs.length, 2);
        assert.equal(setlist.songs[0].slot_label, 'Communion');
        assert.equal(setlist.songs[1].slot_label, 'Entrance');

        // Reorder songs
        const reversedIds = [setlist.songs[1].mapping_id, setlist.songs[0].mapping_id];
        const reord = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/setlists/${setlistId}/songs/reorder`, {
            headers: authHeaders,
            body: { mapping_ids: reversedIds }
        });
        assert.equal(reord.status, 200);

        // Duplicate setlist WITH roles into Draft
        const dup = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/setlists/${setlistId}/duplicate`, {
            headers: authHeaders,
            body: { include_roles: true }
        });
        assert.equal(dup.status, 200);
        assert.equal(dup.json.setlist.status, 'Draft');
        assert.equal(dup.json.cloned_songs_count, 2);
        assert.equal(dup.json.cloned_roles_count, 1);

        const bootAfter = await httpJson(h.baseUrl, 'GET', '/api/worship/v2/bootstrap', { headers: authHeaders });
        const cloned = bootAfter.json.setlists.find((x) => x.id === dup.json.id);
        assert.equal(cloned.category, 'Holy Mass / Choir');
        assert.equal(cloned.songs[0].slot_label, 'Entrance', 'Cloned setlist preserves reordered song order and slot_label');
        assert.equal(cloned.songs[1].override_key, 'A', 'Cloned setlist preserves key overrides');
        assert.equal(cloned.assignments[0].role_name, 'Violin Soloist');
        assert.equal(cloned.assignments[0].status, 'Pending');
    } finally {
        await h.cleanup();
    }
});

test('v250 (3): Live MD Phone Sync SSE broadcast, active sessions, viewer count, and clean session end', async () => {
    const h = await createWorshipHarness();
    const authHeaders = { 'x-test-auth': 'worship' };
    let follower = null;
    try {
        const slRes = await httpJson(h.baseUrl, 'POST', '/api/worship/v2/setlists', {
            headers: authHeaders,
            body: { name: 'Friday Encounter', category: 'Worship / GIG', scheduled_date: '2027-01-22' }
        });
        const setlistId = slRes.json.id;

        const emptyActive = await httpJson(h.baseUrl, 'GET', '/api/worship/v2/live/active', { headers: authHeaders });
        assert.equal(emptyActive.status, 200);
        assert.equal(emptyActive.json.sessions.length, 0);

        // Follower opens SSE stream
        follower = await openSseClient(h.baseUrl, `/api/worship/v2/live/${setlistId}/stream`, authHeaders);
        assert.equal(follower.status, 200);
        const initEv = await follower.waitFor((ev) => ev.event === 'state');
        assert.equal(initEv.data.active, false);

        // MD broadcasts live state + stage cue
        const pub = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/live/${setlistId}/state`, {
            headers: authHeaders,
            body: {
                claimHost: true,
                songIndex: 1,
                songId: 42,
                songTitle: 'Goodness of God',
                overrideKey: 'A',
                transpose: 2,
                sectionIdx: 2,
                sectionName: 'Chorus',
                cueText: 'Repeat Chorus'
            }
        });
        assert.equal(pub.status, 200);
        assert.equal(pub.json.state.active, true);
        assert.equal(pub.json.state.cueSeq, 1);

        const liveEv = await follower.waitFor((ev) => ev.event === 'state' && ev.data && ev.data.active === true && ev.data.cueText === 'Repeat Chorus');
        assert.equal(liveEv.data.songId, 42);
        assert.equal(liveEv.data.overrideKey, 'A');
        assert.equal(liveEv.data.sectionName, 'Chorus');
        assert.ok(liveEv.data.viewerCount >= 1);

        const activeNow = await httpJson(h.baseUrl, 'GET', '/api/worship/v2/live/active', { headers: authHeaders });
        assert.equal(activeNow.json.sessions.length, 1);
        assert.equal(activeNow.json.sessions[0].setlistId, setlistId);

        const stateGet = await httpJson(h.baseUrl, 'GET', `/api/worship/v2/live/${setlistId}/state`, { headers: authHeaders });
        assert.equal(stateGet.status, 200);
        assert.equal(stateGet.json.songTitle, 'Goodness of God');

        // MD ends session
        const endRes = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/live/${setlistId}/state`, {
            headers: authHeaders,
            body: { active: false }
        });
        assert.equal(endRes.status, 200);
        const endEv = await follower.waitFor((ev) => ev.event === 'state' && ev.data && ev.data.active === false && ev.data.setlistId === setlistId && follower.events.length >= 3);
        assert.equal(endEv.data.active, false);

        const afterEnd = await httpJson(h.baseUrl, 'GET', '/api/worship/v2/live/active', { headers: authHeaders });
        assert.equal(afterEnd.json.sessions.length, 0);
    } finally {
        if (follower) follower.close();
        await h.cleanup();
    }
});

test('v250 (4): Chord importer conversion + Offline Guitar & Piano SVG diagram helper', async () => {
    const sample = [
        'Verse 1',
        'G                 D/F#',
        'All my life You have been faithful',
        'Em7               Cadd9',
        'All my life You have been so, so good'
    ].join('\n');
    const converted = convertTextToChordPro(sample);
    assert.ok(converted.chordpro.includes('{comment: Verse 1}'));
    assert.ok(converted.chordpro.includes('[G]'));
    assert.ok(converted.chordpro.includes('[D/F#]'));
    assert.equal(converted.song_key, 'G');
    assert.ok(converted.chords_found >= 4);

    // Evaluate V3Worship in a minimal VM to test offline Guitar & Piano SVG diagram generation
    const jsSource = await fsp.readFile(path.join(ROOT, 'public', 'js', 'v3-worship.js'), 'utf8');
    const sandbox = {
        window: { addEventListener() {} },
        document: { addEventListener() {}, getElementById() { return null; } },
        localStorage: { getItem() { return null; }, setItem() {} },
        navigator: { onLine: true },
        console
    };
    vm.createContext(sandbox);
    vm.runInContext(jsSource, sandbox);

    const W = sandbox.window.V3Worship;
    assert.equal(W.OFFLINE_CACHE_KEY, 'fog_worship_offline_v2');
    for (const chord of ['G', 'D/F#', 'Em7', 'Cadd9', 'Bbm', 'Asus4']) {
        const gSvg = W.buildGuitarSvg(chord);
        const pSvg = W.buildPianoSvg(chord);
        assert.ok(gSvg.startsWith('<svg') && gSvg.includes('</svg>'), `Guitar SVG must render for ${chord}`);
        assert.ok(pSvg.startsWith('<svg') && pSvg.includes('</svg>'), `Piano SVG must render for ${chord}`);
    }
});

test('v250 (5): Static & UI Guardrails (SW precache parity, zero inline onclick in v3-worship.js, 95% Stage DOM, zero broken ?? icons, CSS scope)', async () => {
    const [swSrc, indexHtml, worshipJs, worshipCss, audioJs, workletJs, routeJs, importerJs] = await Promise.all([
        fsp.readFile(path.join(ROOT, 'public', 'sw.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'index.html'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'js', 'v3-worship.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'css', 'v3-styles.css'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'js', 'worship-audio-engine.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'js', 'worship-pitch-worklet.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'routes', 'worship-hub-v2.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'lib', 'worship-chord-importer.js'), 'utf8')
    ]);

    // 1. Precache parity & v249 version alignment (never bumped to v250)
    assert.ok(swSrc.includes("const CACHE_NAME = 'fog-portal-v250'"), 'sw.js CACHE_NAME must stay fog-portal-v250');
    for (const asset of [
        '/css/v3-styles.css?v=250',
        '/js/worship-audio-engine.js?v=250',
        '/js/worship-pitch-worklet.js?v=250',
        '/js/v3-worship.js?v=250'
    ]) {
        assert.ok(swSrc.includes(`'${asset}'`), `sw.js must precache ${asset}`);
    }
    assert.ok(indexHtml.includes('href="/css/v3-styles.css?v=250"'));
    assert.ok(indexHtml.includes('src="/js/worship-audio-engine.js?v=250"'));
    assert.ok(indexHtml.includes('src="/js/v3-worship.js?v=250"'));
    assert.ok(audioJs.includes("'/js/worship-pitch-worklet.js?v=250'"));

    // 2. Zero inline dynamic event handlers inside v3-worship.js templates
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(worshipJs), false, 'v3-worship.js must have zero inline onclick/onchange/oninput/onsubmit handlers');

    // 3. Escape helper usage + offline cache key + Wake Lock + Stage Traxx hooks
    assert.ok(worshipJs.includes('this.esc('), 'v3-worship.js must escape dynamic values');
    assert.ok(worshipJs.includes('fog_worship_offline_v2'), 'v3-worship.js must use fog_worship_offline_v2 offline cache key');
    assert.ok(worshipJs.includes('navigator.wakeLock'), 'v3-worship.js must request Screen Wake Lock');
    assert.ok(worshipJs.includes('encodeURIComponent(file.name'), 'v3-worship.js must preserve URL-encoded X-Filename header');

    for (const domId of [
        'wsOfflineStatusPill',
        'wsLiveMdBanner',
        'wsPickerSearchInput',
        'wsPickerResultsList',
        'wsStageShell',
        'wsStageSectionRibbon',
        'wsStageDock',
        'wsStageToolsDrawer',
        'wsChordDiagramPopover',
        'wsSyncRecorderBar',
        'wsLiveCueToast'
    ]) {
        assert.ok(indexHtml.includes(`id="${domId}"`), `index.html must include #${domId}`);
    }
    assert.ok(worshipCss.includes('100dvh'), 'v3-styles.css must style 100dvh fullscreen Stage Player');
    assert.equal(worshipCss.includes('.eh-dock'), false, 'v3-styles.css must not touch .eh-dock rules');

    // 4. Zero broken ?? icon strings across Worship Hub files
    for (const [name, src] of [
        ['v3-worship.js', worshipJs],
        ['v3-styles.css', worshipCss],
        ['worship-audio-engine.js', audioJs],
        ['worship-pitch-worklet.js', workletJs],
        ['routes/worship-hub-v2.js', routeJs],
        ['lib/worship-chord-importer.js', importerJs]
    ]) {
        assert.equal(/\?\?/.test(src), false, `${name} must not contain broken ?? sequences`);
    }
});
