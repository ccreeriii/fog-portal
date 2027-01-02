'use strict';

/**
 * FOG Portal v254 — Worship Hub V2.6 (True Live MD Screen Mirror, Bulletproof
 * iOS Audio / Tap-to-Sync Non-Reload & White-Label Copy) Verification Suite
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

function makeClassList() {
    const set = new Set();
    return {
        add: (...c) => c.forEach((x) => set.add(x)),
        remove: (...c) => c.forEach((x) => set.delete(x)),
        toggle: (c, force) => {
            if (typeof force === 'boolean') {
                if (force) set.add(c);
                else set.delete(c);
            } else if (set.has(c)) {
                set.delete(c);
            } else {
                set.add(c);
            }
        },
        contains: (c) => set.has(c)
    };
}

async function createWorshipHarness() {
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v254-worship-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const mediaDir = path.join(tmpDir, 'worship-media');
    const db = new sqlite3.Database(dbPath);

    await runSql(db, `PRAGMA foreign_keys = ON`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, profile_picture TEXT)`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS ministries (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS ministry_roles (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER, ministry_id INTEGER, role_level TEXT, sub_role TEXT)`);
    await runSql(db, `CREATE TABLE IF NOT EXISTS blockout_dates (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER NOT NULL, block_date TEXT NOT NULL, reason TEXT, created_at DATETIME, UNIQUE(youth_id, block_date))`);

    for (let i = 1; i <= 31; i += 1) {
        await runSql(db, `CREATE TABLE IF NOT EXISTS koinonia_guard_${i} (id INTEGER PRIMARY KEY)`);
    }
    await runSql(db, `CREATE TABLE IF NOT EXISTS coop_chat_audit_logs (id INTEGER PRIMARY KEY)`);
    await runSql(db, `INSERT INTO youth (id, name) VALUES (1, 'Anna MD'), (2, 'Ben Follower')`);

    const app = express();
    app.use(express.json());

    const requireAuth = (req, res, next) => {
        const mode = String(req.headers['x-test-auth'] || '').trim();
        if (!mode || mode === 'none') return res.status(401).json({ error: 'Authentication required.' });
        if (mode === 'no-worship') {
            req.auth = { youthId: 2, userId: 20, username: 'ben', permissions: [] };
            return next();
        }
        if (mode === 'md') {
            req.auth = { youthId: 1, userId: 10, username: 'anna', displayName: 'Anna MD', permissions: ['access_worship'] };
            return next();
        }
        req.auth = { youthId: 2, userId: 20, username: 'ben', displayName: 'Ben Follower', permissions: ['access_worship'] };
        return next();
    };

    const mounted = mountWorshipHubV2Routes(app, {
        db,
        requireAuth,
        authorizationHasPermission: (auth, perm) => Boolean(auth && Array.isArray(auth.permissions) && auth.permissions.includes(perm)),
        isStrongAdmin: () => false,
        getCanonicalAuditActor: (auth) => (auth && (auth.displayName || auth.username)) || 'Tester',
        getCanonicalDisplayActor: (auth) => (auth && (auth.displayName || auth.username)) || 'Tester',
        getManilaTime: () => '2027-01-16 09:00:00',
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

test('v254 (1): Live MD SSE endpoint accepts, clamps, and broadcasts continuous mirror fields (activeLineIdx, activeRegionIdx, playheadSec, scrollRatio, autoScrollActive, scrollSpeed)', async () => {
    const h = await createWorshipHarness();
    let follower = null;
    try {
        // Exact 31 koinonia_* + 1 coop_chat_audit_logs tables intact
        const tables = (await allSql(h.db, `SELECT name FROM sqlite_master WHERE type='table'`)).map((t) => t.name);
        assert.equal(tables.filter((n) => n.startsWith('koinonia_')).length, 31);
        assert.equal(tables.filter((n) => n === 'coop_chat_audit_logs').length, 1);

        const slRes = await httpJson(h.baseUrl, 'POST', '/api/worship/v2/setlists', {
            headers: { 'x-test-auth': 'md' },
            body: { name: 'Sunday Worship Live Mirror', category: 'Worship / GIG', scheduled_date: '2027-01-24' }
        });
        assert.equal(slRes.status, 200);
        const setlistId = slRes.json.id;

        follower = await openSseClient(h.baseUrl, `/api/worship/v2/live/${setlistId}/stream`, { 'x-test-auth': 'follower' });
        assert.equal(follower.status, 200);
        await follower.waitFor((ev) => ev.event === 'state');

        // Broadcast with out-of-range values to verify clamping on scrollRatio (0..1), scrollSpeed (0.3..3.0), playheadSec (0..7200)
        const clampedRes = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/live/${setlistId}/state`, {
            headers: { 'x-test-auth': 'md' },
            body: {
                songId: 12,
                songTitle: 'Goodness of God',
                activeLineIdx: 4,
                activeRegionIdx: 1,
                activeRegionName: 'Verse 1',
                playheadSec: 99999,
                isPlaying: true,
                scrollRatio: 2.5,
                autoScrollActive: true,
                scrollSpeed: 9.9
            }
        });
        assert.equal(clampedRes.status, 200);
        assert.equal(clampedRes.json.state.activeLineIdx, 4);
        assert.equal(clampedRes.json.state.activeRegionIdx, 1);
        assert.equal(clampedRes.json.state.activeRegionName, 'Verse 1');
        assert.equal(clampedRes.json.state.playheadSec, 7200);
        assert.equal(clampedRes.json.state.isPlaying, true);
        assert.equal(clampedRes.json.state.scrollRatio, 1);
        assert.equal(clampedRes.json.state.autoScrollActive, true);
        assert.equal(clampedRes.json.state.scrollSpeed, 3);

        const sseEv1 = await follower.waitFor((ev) => ev.event === 'state' && ev.data && ev.data.activeLineIdx === 4);
        assert.equal(sseEv1.data.scrollRatio, 1);
        assert.equal(sseEv1.data.autoScrollActive, true);
        assert.equal(sseEv1.data.scrollSpeed, 3);

        // Broadcast normal continuous mirror snapshot (manual scroll + line advance)
        const mirrorRes = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/live/${setlistId}/state`, {
            headers: { 'x-test-auth': 'md' },
            body: {
                activeLineIdx: 9,
                activeRegionIdx: 2,
                activeRegionName: 'Chorus',
                playheadSec: 47.35,
                isPlaying: true,
                scrollRatio: 0.425,
                autoScrollActive: false,
                scrollSpeed: 0.2 // clamps to 0.3
            }
        });
        assert.equal(mirrorRes.status, 200);
        assert.equal(mirrorRes.json.state.scrollRatio, 0.425);
        assert.equal(mirrorRes.json.state.scrollSpeed, 0.3);
        assert.equal(mirrorRes.json.state.autoScrollActive, false);

        const sseEv2 = await follower.waitFor((ev) => ev.event === 'state' && ev.data && ev.data.activeLineIdx === 9);
        assert.equal(sseEv2.data.activeRegionIdx, 2);
        assert.equal(sseEv2.data.activeRegionName, 'Chorus');
        assert.equal(sseEv2.data.playheadSec, 47.35);
        assert.equal(sseEv2.data.scrollRatio, 0.425);
        assert.equal(sseEv2.data.autoScrollActive, false);
        assert.equal(sseEv2.data.scrollSpeed, 0.3);
    } finally {
        if (follower) follower.close();
        await h.cleanup();
    }
});

test('v254 (2): Client Live MD Mirror broadcasts line advance, region advance, auto-scroll, and manual scroll; Follower mirrors smoothly without loops and respects Free Browse / Re-Sync', async () => {
    const worshipJs = await fsp.readFile(path.join(ROOT, 'public', 'js', 'v3-worship.js'), 'utf8');

    function createMirrorSandbox() {
        const lineNodes = new Map([
            [1, { offsetTop: 100, classList: makeClassList() }],
            [2, { offsetTop: 260, classList: makeClassList() }],
            [3, { offsetTop: 420, classList: makeClassList() }]
        ]);
        const scrollCalls = [];
        const sheetEl = {
            innerHTML: '',
            style: {},
            scrollHeight: 1500,
            clientHeight: 500,
            scrollTop: 0,
            classList: makeClassList(),
            scrollTo(opts) {
                scrollCalls.push(opts);
                this.scrollTop = opts.top;
            },
            querySelectorAll: () => Array.from(lineNodes.values()),
            querySelector: (sel) => {
                const m = sel.match(/data-line-idx="(\d+)"/);
                return m ? (lineNodes.get(Number(m[1])) || null) : null;
            },
            addEventListener() {}
        };
        const byId = {
            wsStudioChordSheet: sheetEl,
            wsDeckTimeCur: { innerText: '0:00' },
            wsDeckTimeRem: { innerText: '-3:00', classList: makeClassList() },
            wsDeckSeek: { max: 180, value: 0 },
            wsPlaybarModeBadge: { style: { display: 'none' }, innerText: '' },
            wsStageLivePill: { style: { display: 'none' }, innerText: '' },
            wsFollowerSyncPill: { style: { display: 'none' }, innerText: '', classList: makeClassList() },
            wsAutoScrollBtn: { classList: makeClassList() },
            wsScrollSpeedVal: { innerText: '1.0x' },
            wsStageSectionRibbon: { style: { display: 'none' }, innerHTML: '' }
        };

        let engineCbs = {};
        const broadcasts = [];
        const sandbox = {
            window: {
                addEventListener() {},
                innerWidth: 1024,
                WorshipAudioEngine: {
                    getState: () => ({ isPlaying: true, currentTime: 18.5, duration: 180, stemState: {} }),
                    setCallbacks: (cbs) => { engineCbs = cbs; }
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
            setTimeout: (fn, ms) => {
                const t = setTimeout(fn, ms);
                if (t && typeof t.unref === 'function') t.unref();
                return t;
            },
            clearTimeout,
            requestAnimationFrame: () => 1,
            cancelAnimationFrame: () => {},
            console
        };
        vm.createContext(sandbox);
        vm.runInContext(worshipJs, sandbox);
        const W = sandbox.window.V3Worship;
        W.broadcastLiveState = async (patch) => { broadcasts.push(patch); };
        W.bindAudioCallbacks();
        return { W, sheetEl, lineNodes, scrollCalls, broadcasts, byId, getEngineCbs: () => engineCbs };
    }

    // --- PART A: MD Host continuous broadcasts ---
    const md = createMirrorSandbox();
    md.W._live.mode = 'host';
    md.W._liveMode = 'md';
    md.W._live.setlistId = 5;
    md.W._studio.song = { id: 10, title: 'Way Maker', song_key: 'E' };
    md.W._studio.syncTimings = [
        { lineIdx: 1, time: 5 },
        { lineIdx: 2, time: 15 },
        { lineIdx: 3, time: 30 }
    ];
    md.W._studio.regions = [
        { id: 'r1', name: 'Verse 1', start: 0, end: 25, color: '#3B82F6', mode: 'continue' },
        { id: 'r2', name: 'Chorus', start: 25, end: 60, color: '#EA580C', mode: 'continue' }
    ];

    // 1. Natural line advance broadcasts immediately with activeLineIdx + mirror snapshot
    md.W.syncActiveLineToTime(16.0);
    assert.equal(md.broadcasts.length, 1);
    assert.equal(md.broadcasts[0].activeLineIdx, 2);
    assert.equal(md.broadcasts[0].isPlaying, true);

    // 2. Natural region advance broadcasts immediately
    md.getEngineCbs().onRegionChange({ activeRegionIdx: 1, armedRegionIdx: -1, activeRegion: { name: 'Chorus' } });
    assert.equal(md.broadcasts.length, 2);
    assert.equal(md.broadcasts[1].activeRegionIdx, 1);
    assert.equal(md.broadcasts[1].activeRegionName, 'Chorus');

    // 3. Auto-scroll toggle ON and speed change broadcast immediately
    md.W.toggleAutoScroll();
    assert.equal(md.broadcasts[2].autoScrollActive, true);
    md.W.stepScrollSpeed(0.3);
    assert.equal(md.broadcasts[3].scrollSpeed, 1.3);
    md.W.stopAutoScroll();
    assert.equal(md.broadcasts[4].autoScrollActive, false);

    // 4. Manual MD scroll broadcasts scrollRatio (and ignores scroll while _applyingRemoteScroll is true)
    md.W._live.lastBroadcastAt = 0;
    md.sheetEl.scrollTop = 450; // maxScroll = 1000 => scrollRatio = 0.45
    md.W.handleSheetScroll();
    const lastManual = md.broadcasts[md.broadcasts.length - 1];
    assert.equal(lastManual.scrollRatio, 0.45);

    const beforeAntiLoop = md.broadcasts.length;
    md.W._applyingRemoteScroll = true;
    md.sheetEl.scrollTop = 800;
    md.W.handleSheetScroll();
    assert.equal(md.broadcasts.length, beforeAntiLoop, 'handleSheetScroll must NOT echo broadcasts during remote scroll');
    md.W._applyingRemoteScroll = false;

    // --- PART B: Follower smooth mirror, personal overrides, Free Browse & Re-Sync ---
    const fol = createMirrorSandbox();
    fol.W._live.mode = 'follower';
    fol.W._liveMode = 'follower';
    fol.W._live.followerSynced = true;
    fol.W._followerSynced = true;
    fol.W._studio.song = { id: 10, title: 'Way Maker', song_key: 'E' };
    fol.W._studio.view = 'lyrics';
    fol.W._studio.capo = 3;
    fol.W._studio.fontSize = 22;
    fol.W._studio.regions = [
        { id: 'r1', name: 'Verse 1', start: 0, end: 25, color: '#3B82F6', mode: 'continue' },
        { id: 'r2', name: 'Chorus', start: 25, end: 60, color: '#EA580C', mode: 'continue' }
    ];
    fol.W.window = fol.W; // unused

    // Override local audio state so follower is not playing locally
    // Apply remote line + region + playhead state
    await fol.W.applyFollowerLiveState({
        active: true,
        songId: 10,
        activeLineIdx: 2,
        activeRegionIdx: 1,
        activeRegionName: 'Chorus',
        playheadSec: 32.5,
        isPlaying: true,
        autoScrollActive: false,
        scrollSpeed: 1.0
    });
    assert.equal(fol.W._studio.activeRegionIdx, 1, 'Follower must mirror activeRegionIdx');
    assert.equal(fol.lineNodes.get(2).classList.contains('active-line'), true, 'Follower must highlight exact .active-line');
    assert.equal(fol.W._applyingRemoteScroll, true, 'Follower must set _applyingRemoteScroll anti-loop flag');
    assert.equal(fol.W._studio.view, 'lyrics', 'Personal view override must stay independent');
    assert.equal(fol.W._studio.capo, 3, 'Personal capo override must stay independent');
    assert.equal(fol.W._studio.fontSize, 22, 'Personal fontSize override must stay independent');
    assert.equal(fol.byId.wsStageLivePill.innerText, 'LIVE MD · Playing');

    // Manual scroll mirror from MD (scrollRatio = 0.60 -> targetTop = 600 on maxScroll 1000)
    await fol.W.applyFollowerLiveState({
        active: true,
        songId: 10,
        activeLineIdx: 2,
        activeRegionIdx: 1,
        playheadSec: 33.0,
        isPlaying: true,
        scrollRatio: 0.6,
        autoScrollActive: true,
        scrollSpeed: 1.4
    });
    assert.equal(fol.sheetEl.scrollTop, 600, 'Follower must glide to Math.round(scrollRatio * maxScroll)');
    assert.ok(fol.byId.wsPlaybarModeBadge.innerText.includes('MD Auto-Scrolling'));

    // Switch follower to Free Browse -> must ignore remote updates
    await fol.W.toggleFollowerSync();
    assert.equal(fol.W._live.followerSynced, false);
    assert.equal(fol.W._followerSynced, false);

    const remoteWhileFree = {
        active: true,
        songId: 10,
        activeLineIdx: 3,
        activeRegionIdx: 1,
        playheadSec: 50.0,
        isPlaying: true,
        scrollRatio: 0.85,
        autoScrollActive: false,
        scrollSpeed: 1.0
    };
    fol.W._live.lastRemoteState = remoteWhileFree;
    await fol.W.applyFollowerLiveState(remoteWhileFree);
    assert.equal(fol.sheetEl.scrollTop, 600, 'Free Browse must pause remote scrolling');
    assert.equal(fol.lineNodes.get(3).classList.contains('active-line'), false, 'Free Browse must not override active line');

    // Tap Re-Sync to MD -> snaps right back to MD's exact line and scrollRatio
    await fol.W.toggleFollowerSync();
    assert.equal(fol.W._live.followerSynced, true);
    assert.equal(fol.lineNodes.get(3).classList.contains('active-line'), true, 'Re-Sync must highlight MD active line');
    assert.equal(fol.sheetEl.scrollTop, 850, 'Re-Sync must snap directly to MD scrollRatio (0.85 * 1000 = 850)');
});

test('v254 (3): Tap-to-Sync save never reloads audio buffers; WorshipAudioEngine caches trackSignature, decodes sequentially with retry + loadToken + partial tolerance + HTML5 fallback, and mixer never disappears', async () => {
    const [engineSrc, worshipJs] = await Promise.all([
        fsp.readFile(path.join(ROOT, 'public', 'js', 'worship-audio-engine.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'js', 'v3-worship.js'), 'utf8')
    ]);

    // --- PART A: WorshipAudioEngine sequential decode, cache, retry, stale-token, partial success & HTML5 fallback ---
    let activeFetches = 0;
    let maxConcurrentFetches = 0;
    let totalFetchCalls = 0;
    let failCountByUrl = new Map();
    let decodeFailUrls = new Set();
    let delayFetchByUrl = new Map();

    class MockGain {
        constructor() {
            this.gain = { value: 1, setValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} };
        }
        connect() {}
        disconnect() {}
    }
    class MockAudioCtx {
        constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; this.resumed = 0; }
        async resume() { this.state = 'running'; this.resumed += 1; }
        createGain() { return new MockGain(); }
        createScriptProcessor() { return { connect() {}, disconnect() {} }; }
        createBufferSource() { return { playbackRate: { value: 1 }, connect() {}, disconnect() {}, start() {}, stop() {} }; }
        async decodeAudioData(arr) {
            if (arr && arr._url && decodeFailUrls.has(arr._url)) throw new Error('Unable to decode audio data');
            return { duration: 150 };
        }
    }

    let createdHtmlAudio = null;
    const engSandbox = {
        window: { AudioContext: MockAudioCtx },
        document: {
            createElement(tag) {
                if (tag !== 'audio') return {};
                const el = {
                    controls: true,
                    preload: '',
                    currentTime: 0,
                    duration: 210,
                    playbackRate: 1,
                    volume: 1,
                    muted: false,
                    paused: true,
                    _src: '',
                    set src(v) {
                        this._src = v;
                        setTimeout(() => {
                            if (this.onloadedmetadata) this.onloadedmetadata();
                        }, 5);
                    },
                    get src() { return this._src; },
                    load() {},
                    async play() { this.paused = false; },
                    pause() { this.paused = true; }
                };
                createdHtmlAudio = el;
                return el;
            }
        },
        AbortController,
        localStorage: { getItem: () => null, setItem() {} },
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
        fetch: async (url, opts) => {
            assert.equal(opts.credentials, 'same-origin');
            assert.equal(opts.cache, 'no-store', 'Audio fetch must use cache: no-store for iOS Safari stability');
            totalFetchCalls += 1;
            activeFetches += 1;
            if (activeFetches > maxConcurrentFetches) maxConcurrentFetches = activeFetches;
            try {
                if (delayFetchByUrl.has(url)) {
                    await new Promise((r) => setTimeout(r, delayFetchByUrl.get(url)));
                    if (opts.signal && opts.signal.aborted) {
                        const err = new Error('Aborted');
                        err.name = 'AbortError';
                        throw err;
                    }
                }
                const remFails = failCountByUrl.get(url) || 0;
                if (remFails > 0) {
                    failCountByUrl.set(url, remFails - 1);
                    throw new TypeError('Load failed');
                }
                return {
                    ok: true,
                    status: 200,
                    arrayBuffer: async () => ({ _url: url, byteLength: 32 })
                };
            } finally {
                activeFetches -= 1;
            }
        },
        console
    };
    vm.createContext(engSandbox);
    vm.runInContext(engineSrc, engSandbox);
    const eng = engSandbox.window.WorshipAudioEngine;

    // 1. Sequential loading + retry once + partial-success tolerance
    // vocals succeeds, drums fails once then succeeds on retry, bass fails twice (skipped, partial success!)
    failCountByUrl.set('/api/worship/v2/media/d.mp3', 1);
    failCountByUrl.set('/api/worship/v2/media/b.mp3', 2);
    const res1 = await eng.loadTracks({
        vocals: '/api/worship/v2/media/v.mp3',
        drums: '/api/worship/v2/media/d.mp3',
        bass: '/api/worship/v2/media/b.mp3'
    }, { songId: 77 });
    assert.equal(res1.ok, true, 'Partial success must keep loaded tracks playable');
    assert.equal(maxConcurrentFetches, 1, 'Tracks MUST be fetched sequentially (max concurrency = 1)');
    assert.deepEqual(Array.from(res1.stems).sort(), ['drums', 'vocals']);
    assert.equal(res1.partial, true);
    assert.equal(res1.failedTracks.length, 1);
    assert.equal(res1.failedTracks[0].slot, 'bass');

    // 2. Track signature cache reuses already-decoded buffers with ZERO new fetches
    const fetchesBeforeCache = totalFetchCalls;
    const cachedRes = await eng.loadTracks({
        vocals: '/api/worship/v2/media/v.mp3',
        drums: '/api/worship/v2/media/d.mp3',
        bass: '/api/worship/v2/media/b.mp3'
    }, { songId: 77 });
    assert.equal(cachedRes.ok, true);
    assert.equal(cachedRes.cached, true);
    assert.equal(totalFetchCalls, fetchesBeforeCache, 'Cached song tracks must NOT re-fetch or re-decode');

    // 3. Race-safe loadToken + AbortController ignores superseded song load cleanly
    delayFetchByUrl.set('/api/worship/v2/media/slow_old.mp3', 80);
    const slowPromise = eng.loadTracks({ main: '/api/worship/v2/media/slow_old.mp3' }, { songId: 88 });
    const fastPromise = eng.loadTracks({ main: '/api/worship/v2/media/fast_new.mp3' }, { songId: 89 });
    const [slowRes, fastRes] = await Promise.all([slowPromise, fastPromise]);
    assert.equal(slowRes.stale, true, 'Superseded load must return stale: true');
    assert.equal(fastRes.ok, true, 'Latest song load must succeed cleanly');
    assert.equal(eng.getState().loadedSongId, 89);

    // 4. Single-track HTML5 <audio> fallback when decodeAudioData fails on constrained phone
    decodeFailUrls.add('/api/worship/v2/media/constrained.mp3');
    const fbRes = await eng.loadTracks({ main: '/api/worship/v2/media/constrained.mp3' }, { songId: 90 });
    assert.equal(fbRes.ok, true);
    assert.equal(fbRes.mode, 'html5');
    assert.equal(fbRes.html5Fallback, true);
    assert.equal(createdHtmlAudio.controls, false, 'HTML5 fallback <audio> must be controls-free');
    await eng.play();
    assert.equal(createdHtmlAudio.paused, false);
    await eng.seek(45);
    assert.equal(createdHtmlAudio.currentTime, 45);
    eng.stop();
    assert.equal(createdHtmlAudio.paused, true);

    // --- PART B: Tap-to-Sync save NEVER calls loadTracks() & Mixer NEVER disappears ---
    let loadTracksCallCount = 0;
    const mixerBox = { innerHTML: '', style: { display: '' } };
    const loadStatusBox = { innerHTML: '', innerText: '', style: { display: 'none' } };
    const modeBadge = { innerText: '' };
    const modePill = { innerText: '', style: { display: 'none' } };
    const tapBar = { style: { display: 'block' } };
    const lineEl = { offsetTop: 120, classList: makeClassList() };
    const sheetEl = {
        innerHTML: '',
        style: {},
        clientHeight: 400,
        classList: makeClassList(),
        scrollTo() {},
        querySelectorAll: () => [lineEl],
        querySelector: () => lineEl
    };
    const byId = {
        wsStemsMixerContainer: mixerBox,
        wsDeckLoadStatus: loadStatusBox,
        wsDeckModeBadge: modeBadge,
        wsPlaybarModeBadge: modePill,
        wsTapSyncBar: tapBar,
        wsStudioChordSheet: sheetEl
    };

    const uiSandbox = {
        window: {
            addEventListener() {},
            innerWidth: 1024,
            WorshipAudioEngine: {
                loadTracks: async () => {
                    loadTracksCallCount += 1;
                    return { ok: false, error: 'Load failed' };
                },
                configureSilentTimer: () => ({ ok: true, mode: 'silent', duration: 180 }),
                clearTrackCache: () => {},
                setRegions: () => {},
                getState: () => ({
                    isPlaying: false,
                    currentTime: 10.5,
                    duration: 180,
                    loadedTracks: [],
                    stemState: {
                        click: { volume: 0.85, muted: false, solo: false },
                        cues: { volume: 0.85, muted: false, solo: false }
                    }
                })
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
        fetch: async () => ({
            ok: true,
            status: 200,
            json: async () => ({
                success: true,
                sync_timings: [{ lineIdx: 1, time: 10.0 }],
                scroll_speed: 1.2,
                sync_offset: 0
            })
        }),
        console
    };
    vm.createContext(uiSandbox);
    vm.runInContext(worshipJs, uiSandbox);
    const W = uiSandbox.window.V3Worship;

    // 1. Saving Tap-to-Sync updates in-memory song timing with ZERO loadTracks() calls
    const songObj = { id: 55, title: 'Gratitude', song_key: 'B', chordpro: '{comment: Verse 1}\n[B]All my words fall short', local_audio_path: 'gratitude.mp3' };
    W._data = { songs: [songObj], setlists: [{ id: 1, songs: [{ song_id: 55, title: 'Gratitude' }] }] };
    W._studio.song = songObj;
    W._studio.syncRecording = true;
    W._studio.syncDraftTimings = [{ lineIdx: 1, time: 10.0 }];
    loadTracksCallCount = 0;

    await W.saveSyncTimings();
    assert.equal(loadTracksCallCount, 0, 'Saving Tap-to-Sync MUST NOT re-invoke loadTracks()');
    assert.equal(W._studio.syncRecording, false);
    assert.equal(W._studio.syncTimings.length, 1);
    assert.ok(W._data.songs[0].sync_timings.includes('10'));
    assert.equal(lineEl.classList.contains('active-line'), true, 'Active line must highlight immediately after saving Tap-to-Sync');

    // 2. When audio fails to load, 8-Track Mixer MUST stay visible with Click/MD Cue strips AND Retry Audio Load button
    await W.setupStudioMedia(songObj);
    assert.equal(mixerBox.style.display, 'grid', 'Mixer container must remain visible on audio fallback');
    assert.ok(mixerBox.innerHTML.includes('data-mixer-slot="click"'), 'Click strip must remain usable');
    assert.ok(mixerBox.innerHTML.includes('data-mixer-slot="cues"'), 'MD Cue strip must remain usable');
    assert.ok(mixerBox.innerHTML.includes('data-action="retry-audio-load"'), 'Mixer status bar must include Retry Audio Load button');
    assert.ok(mixerBox.innerHTML.includes('Retry Audio Load'), 'Retry Audio Load label must be visible');
});

test('v254 (4): White-label guardrail (ZERO third-party product names) + core Worship Hub security, FOG logo, v189 CSS & SW precache parity', async () => {
    const [swSrc, indexHtml, worshipJs, worshipCss, audioJs, routeJs] = await Promise.all([
        fsp.readFile(path.join(ROOT, 'public', 'sw.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'index.html'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'js', 'v3-worship.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'css', 'v3-styles.css'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'js', 'worship-audio-engine.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'routes', 'worship-hub-v2.js'), 'utf8')
    ]);

    const tabHtml = indexHtml.slice(indexHtml.indexOf('<div id="worshipTab"'), indexHtml.indexOf('<div id="ministriesTab"'));
    const modalsHtml = indexHtml.slice(indexHtml.indexOf('<!-- WORSHIP HUB V2.0 MODALS -->'), indexHtml.indexOf('<div id="editEventRoleModal"'));

    const forbiddenBrands = /\b(?:stage[\s-]*traxx|chordify|ultimate[\s-]*guitar|planning[\s-]*center|moises|multitracks|prime[\s-]*loops|onsong|songselect|liveprompter)\b/i;

    for (const [label, content] of [
        ['index.html (#worshipTab)', tabHtml],
        ['index.html (Worship Hub modals)', modalsHtml],
        ['public/js/v3-worship.js', worshipJs],
        ['public/js/worship-audio-engine.js', audioJs],
        ['public/css/v3-styles.css', worshipCss]
    ]) {
        const match = content.match(forbiddenBrands);
        assert.equal(match, null, `${label} must contain ZERO third-party product names (found: ${match && match[0]})`);
    }

    // Zero inline dynamic event handlers in v3-worship.js
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(worshipJs), false, 'v3-worship.js must have zero inline handlers');

    // Zero broken ?? icon sequences
    for (const [name, src] of [
        ['v3-worship.js', worshipJs],
        ['v3-styles.css', worshipCss],
        ['worship-audio-engine.js', audioJs],
        ['routes/worship-hub-v2.js', routeJs]
    ]) {
        assert.equal(/\?\?/.test(src), false, `${name} must not contain ?? sequences`);
    }

    // v189 CSS guardrail intact
    assert.equal(worshipCss.includes('.eh-dock'), false, 'v3-styles.css must preserve v189 CSS rule');

    // Official FOG logo preserved in both #worshipTab and #worshipStudioModal
    assert.ok(tabHtml.includes('src="/img/logo.png"'));
    assert.ok(modalsHtml.includes('src="/img/logo.png"'));

    // SW fog-portal-v259 precache parity preserved (never bumped by agent)
    assert.ok(swSrc.includes("const CACHE_NAME = 'fog-portal-v259'"));
    assert.ok(indexHtml.includes('/js/v3-worship.js?v=259') && indexHtml.includes('/js/worship-audio-engine.js?v=259') && indexHtml.includes('/css/v3-styles.css?v=259'));
});
