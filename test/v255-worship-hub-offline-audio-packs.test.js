'use strict';

/**
 * FOG Portal v255 — Worship Hub V2.7 (1-Tap Offline Setlist Audio Packs,
 * Smart Storage Manager & Past-Setlist Deduplicated Cleanup) Verification Suite
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const express = require('express');
const sqlite3 = require('sqlite3');

const fsp = fs.promises;
const ROOT = path.resolve(__dirname, '..');

const { mountWorshipHubV2Routes } = require(path.join(ROOT, 'routes', 'worship-hub-v2'));

function createMockCacheStorage() {
    const store = new Map();
    function makeCache(name) {
        if (!store.has(name)) store.set(name, new Map());
        const entries = store.get(name);
        return {
            async put(req, res) {
                const key = typeof req === 'string' ? req : req.url;
                entries.set(key, res);
            },
            async match(req) {
                const key = typeof req === 'string' ? req : req.url;
                return entries.has(key) ? entries.get(key) : undefined;
            },
            async delete(req) {
                const key = typeof req === 'string' ? req : req.url;
                return entries.delete(key);
            },
            async keys() {
                return Array.from(entries.keys()).map((url) => ({ url }));
            }
        };
    }
    return {
        store,
        api: {
            async open(name) { return makeCache(name); },
            async keys() { return Array.from(store.keys()); },
            async delete(name) { return store.delete(name); },
            async match(req) {
                for (const name of store.keys()) {
                    const hit = await makeCache(name).match(req);
                    if (hit) return hit;
                }
                return undefined;
            }
        }
    };
}

function makeMockAudioResponse(byteLength, urlTag) {
    const buf = new ArrayBuffer(byteLength);
    const makeRes = () => ({
        ok: true,
        status: 200,
        headers: {
            get(name) {
                return String(name || '').toLowerCase() === 'content-length' ? String(byteLength) : null;
            }
        },
        clone() { return makeRes(); },
        async arrayBuffer() { return { _url: urlTag, byteLength, raw: buf }; },
        async blob() { return { size: byteLength, _url: urlTag }; }
    });
    return makeRes();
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

test('v255 (1): SW preserves fog-worship-audio-offline-v1 across activate cleanup while purging stale fog-portal-* caches', async () => {
    const swSource = await fsp.readFile(path.join(ROOT, 'public', 'sw.js'), 'utf8');
    const mockCaches = createMockCacheStorage();
    const listeners = new Map();

    const selfObj = {
        location: { origin: 'https://portal.example.test' },
        addEventListener(type, fn) { listeners.set(type, fn); },
        async skipWaiting() {},
        clients: { async claim() { selfObj._claimed = true; } }
    };
    const sandbox = {
        self: selfObj,
        clients: selfObj.clients,
        caches: mockCaches.api,
        fetch: async () => new Response('ok', { status: 200 }),
        URL,
        Response: globalThis.Response,
        Promise,
        Set,
        Map,
        console
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${swSource}\nself.__exports = { CACHE_NAME, MEDIA_CACHE_NAME, WORSHIP_OFFLINE_AUDIO_CACHE };`,
        sandbox
    );

    assert.equal(selfObj.__exports.WORSHIP_OFFLINE_AUDIO_CACHE, 'fog-worship-audio-offline-v1');
    assert.equal(selfObj.__exports.CACHE_NAME, 'fog-portal-v256');
    assert.equal(selfObj.__exports.MEDIA_CACHE_NAME, 'fog-portal-media-v256');

    // Seed stale caches + current caches + persistent worship offline audio vault
    mockCaches.store.set('fog-portal-v253', new Map([['/index.html', new Response('old')]]));
    mockCaches.store.set('fog-portal-media-v253', new Map([['/uploads/a.png', new Response('old')]]));
    mockCaches.store.set('fog-portal-v256', new Map([['/index.html', new Response('cur')]]));
    mockCaches.store.set('fog-portal-media-v256', new Map([['/uploads/b.png', new Response('cur')]]));
    mockCaches.store.set('fog-worship-audio-offline-v1', new Map([['/api/worship/v2/media/song1.mp3', new Response('mp3')]]));

    let waitP = null;
    listeners.get('activate')({ waitUntil(p) { waitP = p; } });
    await waitP;

    assert.equal(mockCaches.store.has('fog-portal-v253'), false, 'Stale shell cache must be purged');
    assert.equal(mockCaches.store.has('fog-portal-media-v253'), false, 'Stale media cache must be purged');
    assert.equal(mockCaches.store.has('fog-portal-v256'), true, 'Active shell cache must be preserved');
    assert.equal(mockCaches.store.has('fog-portal-media-v256'), true, 'Active media cache must be preserved');
    assert.equal(mockCaches.store.has('fog-worship-audio-offline-v1'), true, 'Worship offline audio vault MUST survive SW updates');
    assert.equal(mockCaches.store.get('fog-worship-audio-offline-v1').has('/api/worship/v2/media/song1.mp3'), true);
});

test('v255 (2): WorshipAudioEngine cache-first offline playback (zero network calls), HTML5 offline blob fallback, and cache vault helpers', async () => {
    const engineSrc = await fsp.readFile(path.join(ROOT, 'public', 'js', 'worship-audio-engine.js'), 'utf8');
    const mockCaches = createMockCacheStorage();
    let offlineMode = false;
    let networkCalls = 0;
    let decodeFailUrls = new Set();
    const createdObjUrls = [];
    const revokedObjUrls = [];

    class MockGain {
        constructor() {
            this.gain = { value: 1, setValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} };
        }
        connect() {}
        disconnect() {}
    }
    class MockAudioCtx {
        constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
        async resume() {}
        createGain() { return new MockGain(); }
        createScriptProcessor() { return { connect() {}, disconnect() {} }; }
        createBufferSource() { return { playbackRate: { value: 1 }, connect() {}, disconnect() {}, start() {}, stop() {} }; }
        async decodeAudioData(arr) {
            if (arr && arr._url && decodeFailUrls.has(arr._url)) throw new Error('Decode failed');
            return { duration: 195 };
        }
    }

    const MockURL = class extends URL {};
    MockURL.createObjectURL = (blob) => {
        const u = `blob:offline-${createdObjUrls.length + 1}-${blob.size}`;
        createdObjUrls.push(u);
        return u;
    };
    MockURL.revokeObjectURL = (u) => { revokedObjUrls.push(u); };

    const engSandbox = {
        window: { AudioContext: MockAudioCtx },
        location: { origin: 'https://portal.example.test' },
        caches: mockCaches.api,
        URL: MockURL,
        AbortController,
        document: {
            createElement(tag) {
                if (tag !== 'audio') return {};
                return {
                    controls: true,
                    preload: '',
                    currentTime: 0,
                    duration: 188,
                    playbackRate: 1,
                    volume: 1,
                    muted: false,
                    _src: '',
                    set src(v) {
                        this._src = v;
                        setTimeout(() => { if (this.onloadedmetadata) this.onloadedmetadata(); }, 5);
                    },
                    get src() { return this._src; },
                    load() {},
                    async play() {},
                    pause() {}
                };
            }
        },
        localStorage: { getItem: () => null, setItem() {} },
        performance: { now: () => Date.now() },
        setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); if (t && t.unref) t.unref(); return t; },
        clearTimeout,
        setInterval: (fn, ms) => { const t = setInterval(fn, ms); if (t && t.unref) t.unref(); return t; },
        clearInterval,
        fetch: async (url, opts) => {
            networkCalls += 1;
            assert.equal(opts.credentials, 'same-origin');
            if (offlineMode) throw new TypeError('Network offline');
            const sizeMap = {
                '/api/worship/v2/media/song1.mp3': 4200000,
                '/api/worship/v2/media/song2.mp3': 3100000
            };
            return makeMockAudioResponse(sizeMap[url] || 1500000, url);
        },
        console
    };
    vm.createContext(engSandbox);
    vm.runInContext(engineSrc, engSandbox);
    const eng = engSandbox.window.WorshipAudioEngine;

    assert.equal(eng.WORSHIP_OFFLINE_AUDIO_CACHE, 'fog-worship-audio-offline-v1');
    assert.equal(
        eng.normalizeMediaCacheUrl('https://portal.example.test/api/worship/v2/media/song1.mp3'),
        '/api/worship/v2/media/song1.mp3'
    );
    assert.equal(
        eng.normalizeMediaCacheUrl('/api/worship/v2/media/song1.mp3'),
        '/api/worship/v2/media/song1.mp3'
    );

    // 1. Cache two tracks while online
    const c1 = await eng.cacheAudioUrl('/api/worship/v2/media/song1.mp3');
    const c2 = await eng.cacheAudioUrl('https://portal.example.test/api/worship/v2/media/song2.mp3');
    assert.equal(c1.ok, true);
    assert.equal(c1.bytes, 4200000);
    assert.equal(c2.ok, true);
    assert.equal(c2.bytes, 3100000);

    const stats = await eng.getOfflineAudioCacheStats();
    assert.equal(stats.count, 2);
    assert.equal(stats.totalBytes, 7300000);

    // 2. Switch to Airplane Mode (fetch throws!) -> loadTracks MUST succeed with ZERO network calls!
    offlineMode = true;
    networkCalls = 0;
    const resOffline = await eng.loadTracks({ main: '/api/worship/v2/media/song1.mp3' }, { songId: 101 });
    assert.equal(resOffline.ok, true, 'Offline cached track must decode and load cleanly');
    assert.equal(resOffline.loadedFromOfflineCache, true);
    assert.equal(eng.loadedFromOfflineCache, true);
    assert.equal(eng.getState().loadedFromOfflineCache, true);
    assert.equal(networkCalls, 0, 'Cache-first playback MUST make ZERO network calls');

    // 3. HTML5 <audio> fallback while offline uses blob ObjectURL and revokes it cleanly on song change
    decodeFailUrls.add('/api/worship/v2/media/song2.mp3');
    const resHtml5 = await eng.loadTracks({ main: '/api/worship/v2/media/song2.mp3' }, { songId: 102 });
    assert.equal(resHtml5.ok, true, 'HTML5 fallback must work 100% offline using cached blob URL');
    assert.equal(resHtml5.mode, 'html5');
    assert.equal(resHtml5.loadedFromOfflineCache, true);
    assert.equal(createdObjUrls.length, 1);
    assert.equal(networkCalls, 0, 'Offline HTML5 fallback must make ZERO network calls');

    // Switching to silent timer revokes temporary blob URL cleanly
    eng.configureSilentTimer(120);
    assert.equal(revokedObjUrls.length, 1);
    assert.equal(revokedObjUrls[0], createdObjUrls[0]);

    // 4. Delete single URL & Clear All
    const delRes = await eng.deleteCachedAudioUrls(['/api/worship/v2/media/song1.mp3']);
    assert.equal(delRes.deletedCount, 1);
    assert.equal(await eng.getCachedAudioResponse('/api/worship/v2/media/song1.mp3'), null);
    assert.ok(await eng.getCachedAudioResponse('/api/worship/v2/media/song2.mp3'));

    await eng.clearAllOfflineAudioCache();
    assert.equal(mockCaches.store.has('fog-worship-audio-offline-v1'), false);
});

test('v255 (3): Setlist offline packs, deduplicated past cleanup, Keep Longer pin, text cache preservation, and UI rendering', async () => {
    const [engineSrc, worshipJs] = await Promise.all([
        fsp.readFile(path.join(ROOT, 'public', 'js', 'worship-audio-engine.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'js', 'v3-worship.js'), 'utf8')
    ]);

    const mockCaches = createMockCacheStorage();
    const localStore = new Map();
    let onlineFlag = true;

    class MockGain {
        constructor() {
            this.gain = { value: 1, setValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} };
        }
        connect() {}
        disconnect() {}
    }
    class MockAudioCtx {
        constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
        async resume() {}
        createGain() { return new MockGain(); }
        createScriptProcessor() { return { connect() {}, disconnect() {} }; }
        createBufferSource() { return { playbackRate: { value: 1 }, connect() {}, disconnect() {}, start() {}, stop() {} }; }
        async decodeAudioData() { return { duration: 180 }; }
    }

    const offlinePill = { innerText: '', classList: makeClassList() };
    const cleanupBanner = { innerHTML: '', style: { display: 'none' } };
    const hubToast = { innerText: '', style: { display: 'none' } };
    const setlistsBox = { innerHTML: '' };
    const detailModal = { classList: makeClassList() };
    const detailBody = { innerHTML: '' };
    const mgrModal = { classList: makeClassList() };
    const mgrBody = { innerHTML: '' };
    const modePill = { innerText: '', style: { display: 'none' } };
    const modeBadge = { innerText: '' };
    const loadMsg = { innerText: '', innerHTML: '', style: { display: 'none' } };
    const mixerBox = { innerHTML: '', style: { display: '' } };

    const byId = {
        wsOfflineStatusPill: offlinePill,
        wsOfflineCleanupBanner: cleanupBanner,
        wsHubToast: hubToast,
        worshipSetlistsContainer: setlistsBox,
        worshipSetlistDetailModal: detailModal,
        wsSetlistDetailBody: detailBody,
        worshipOfflineManagerModal: mgrModal,
        wsOfflineManagerBody: mgrBody,
        wsPlaybarModeBadge: modePill,
        wsDeckModeBadge: modeBadge,
        wsDeckLoadStatus: loadMsg,
        wsStemsMixerContainer: mixerBox
    };

    const sandbox = {
        window: { AudioContext: MockAudioCtx, addEventListener() {}, innerWidth: 1024 },
        location: { origin: 'https://portal.example.test' },
        caches: mockCaches.api,
        URL,
        AbortController,
        navigator: { get onLine() { return onlineFlag; } },
        document: {
            addEventListener() {},
            getElementById: (id) => byId[id] || null,
            querySelectorAll: () => [],
            querySelector: () => null
        },
        localStorage: {
            getItem: (k) => (localStore.has(k) ? localStore.get(k) : null),
            setItem: (k, v) => { localStore.set(k, String(v)); },
            removeItem: (k) => { localStore.delete(k); }
        },
        performance: { now: () => Date.now() },
        setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); if (t && t.unref) t.unref(); return t; },
        clearTimeout,
        setInterval: (fn, ms) => { const t = setInterval(fn, ms); if (t && t.unref) t.unref(); return t; },
        clearInterval,
        fetch: async (url) => {
            if (!onlineFlag) throw new TypeError('Offline');
            const sizes = {
                '/api/worship/v2/media/song1.mp3': 5 * 1024 * 1024,
                '/api/worship/v2/media/song2.mp3': 6 * 1024 * 1024,
                '/api/worship/v2/media/song3.mp3': 4 * 1024 * 1024,
                '/api/worship/v2/media/song3_vocals.mp3': 2 * 1024 * 1024,
                '/api/worship/v2/media/song3_click.mp3': 1 * 1024 * 1024
            };
            return makeMockAudioResponse(sizes[url] || 1024 * 1024, url);
        },
        console
    };
    vm.createContext(sandbox);
    vm.runInContext(engineSrc, sandbox);
    vm.runInContext(worshipJs, sandbox);

    const W = sandbox.window.V3Worship;
    const eng = sandbox.window.WorshipAudioEngine;

    const song1 = { id: 1, title: 'Song One', song_key: 'G', local_audio_path: 'song1.mp3', chordpro: '[G]Song One' };
    const song2 = { id: 2, title: 'Song Two Shared', song_key: 'C', local_audio_path: 'song2.mp3', chordpro: '[C]Song Two' };
    const song3 = {
        id: 3,
        title: 'Song Three Stems',
        song_key: 'D',
        local_audio_path: 'song3.mp3',
        stem_vocals_path: 'song3_vocals.mp3',
        stem_click_path: 'song3_click.mp3',
        chordpro: '[D]Song Three'
    };
    const songStemsOnly = {
        id: 4,
        title: 'Stems Only Song',
        song_key: 'E',
        stem_vocals_path: 'song3_vocals.mp3'
    };

    const setlistA = {
        id: 10,
        name: 'Last Sunday Worship',
        category: 'Worship / GIG',
        scheduled_date: '2027-01-10', // PAST relative to Manila today 2027-01-15
        songs: [
            { mapping_id: 101, song_id: 1, title: 'Song One', song_key: 'G', local_audio_path: 'song1.mp3' },
            { mapping_id: 102, song_id: 2, title: 'Song Two Shared', song_key: 'C', local_audio_path: 'song2.mp3' }
        ],
        assignments: [],
        comments: []
    };
    const setlistB = {
        id: 20,
        name: 'Next Sunday Worship',
        category: 'Worship / GIG',
        scheduled_date: '2027-01-25', // UPCOMING relative to Manila today 2027-01-15
        songs: [
            { mapping_id: 201, song_id: 2, title: 'Song Two Shared', song_key: 'C', local_audio_path: 'song2.mp3' },
            { mapping_id: 202, song_id: 3, title: 'Song Three Stems', song_key: 'D', local_audio_path: 'song3.mp3', stem_vocals_path: 'song3_vocals.mp3', stem_click_path: 'song3_click.mp3' }
        ],
        assignments: [],
        comments: []
    };

    W._data = {
        songs: [song1, song2, song3, songStemsOnly],
        setlists: [setlistA, setlistB],
        teamDirectory: [],
        blockouts: [],
        myBlockouts: [],
        myInvites: [],
        canDelete: true,
        currentYouthId: 1,
        manilaNow: '2027-01-15 09:00:00'
    };
    W._loaded = true;

    // 1. Verify getSetlistAudioUrls modes (main vs all + stems-only fallback) & formatBytes
    assert.deepEqual(Array.from(W.getSetlistAudioUrls(setlistB, 'main')), [
        '/api/worship/v2/media/song2.mp3',
        '/api/worship/v2/media/song3.mp3'
    ]);
    assert.deepEqual(Array.from(W.getSetlistAudioUrls(setlistB, 'all')), [
        '/api/worship/v2/media/song2.mp3',
        '/api/worship/v2/media/song3.mp3',
        '/api/worship/v2/media/song3_vocals.mp3',
        '/api/worship/v2/media/song3_click.mp3'
    ]);
    assert.deepEqual(Array.from(W.getSetlistAudioUrls({ songs: [songStemsOnly] }, 'main')), [
        '/api/worship/v2/media/song3_vocals.mp3'
    ]);
    assert.equal(W.formatBytes(0), '0 KB');
    assert.equal(W.formatBytes(4.2 * 1024 * 1024), '4.2 MB');

    // 2. Open Setlist B detail modal before download -> shows Download Full Mix AND Download 8-Track Stems
    W.openSetlistDetailModal(20);
    assert.ok(detailBody.innerHTML.includes('Download Full Mix'));
    assert.ok(detailBody.innerHTML.includes('Download 8-Track Stems'));

    // 3. Download Setlist A (past) & Setlist B (upcoming)
    const dlA = await W.downloadSetlistAudioOffline(10, 'main');
    const dlB = await W.downloadSetlistAudioOffline(20, 'main');
    assert.equal(dlA.ok, true);
    assert.equal(dlA.savedCount, 2);
    assert.equal(dlA.totalBytes, 11 * 1024 * 1024);
    assert.equal(dlB.ok, true);
    assert.equal(dlB.savedCount, 2);
    assert.equal(dlB.totalBytes, 10 * 1024 * 1024);

    // Offline text snapshot saved alongside audio packs
    assert.ok(localStore.has('fog_worship_offline_v2'));
    assert.ok(localStore.has('fog_worship_offline_audio_meta_v1'));

    // Status pill shows 2 Setlists & unique audio total (5 + 6 + 4 = 15.0 MB)
    assert.ok(offlinePill.innerText.includes('2 Setlists'));
    assert.ok(offlinePill.innerText.includes('15.0 MB Audio'));

    // Compact cards show Offline Audio badge
    W._lineupFilter = 'all';
    W.renderLineups();
    assert.ok(setlistsBox.innerHTML.includes('Offline Audio'));

    // Cleanup banner appears for Setlist A (past & unpinned)
    assert.equal(cleanupBanner.style.display, 'flex');
    assert.ok(cleanupBanner.innerHTML.includes('1 completed setlist saved offline'));
    assert.ok(cleanupBanner.innerHTML.includes('data-action="cleanup-past-offline"'));

    // 4. getPastCleanableOfflineSetlists detects Setlist A and excludes Setlist B
    const cleanable1 = W.getPastCleanableOfflineSetlists();
    assert.equal(cleanable1.length, 1);
    assert.equal(cleanable1[0].setlistId, 10);

    // 5. Pinning Setlist A ("Keep Longer") excludes it from cleanable list and hides reminder banner!
    const pinnedState = W.toggleSetlistOfflinePin(10);
    assert.equal(pinnedState, true);
    assert.equal(W.getPastCleanableOfflineSetlists().length, 0);
    assert.equal(cleanupBanner.style.display, 'none');

    // Manager modal displays Pinned status
    W.openOfflineManagerModal();
    assert.equal(mgrModal.classList.contains('active'), true);
    assert.ok(mgrBody.innerHTML.includes('Pinned \u00B7 Keep Longer'));
    assert.ok(mgrBody.innerHTML.includes('Upcoming'));

    // 6. Unpin Setlist A and run cleanupPastOfflineAudio() -> MUST delete song1.mp3 while PRESERVING shared song2.mp3!
    W.toggleSetlistOfflinePin(10);
    assert.equal(W.getPastCleanableOfflineSetlists().length, 1);

    const cleanupRes = await W.cleanupPastOfflineAudio();
    assert.equal(cleanupRes.ok, true);
    assert.equal(cleanupRes.removedCount, 1);
    assert.deepEqual(Array.from(cleanupRes.deletedUrls), ['/api/worship/v2/media/song1.mp3']);
    assert.equal(cleanupRes.freedBytes, 5 * 1024 * 1024);

    // Verify in CacheStorage: song1 is GONE, shared song2 and upcoming song3 are STILL CACHED!
    assert.equal(await eng.getCachedAudioResponse('/api/worship/v2/media/song1.mp3'), null, 'Unshared past track must be deleted');
    assert.ok(await eng.getCachedAudioResponse('/api/worship/v2/media/song2.mp3'), 'Shared track with upcoming Setlist B MUST be preserved');
    assert.ok(await eng.getCachedAudioResponse('/api/worship/v2/media/song3.mp3'), 'Upcoming track MUST be preserved');

    // 7. Airplane Mode Stage Playback loads shared song2 from offline cache and displays "Offline Audio Ready"
    onlineFlag = false;
    W._isOffline = true;
    await W.setupStudioMedia(song2);
    assert.equal(W._studio.hasPlayableAudio, true);
    assert.equal(modePill.innerText, 'Offline Audio Ready');
    assert.ok(modeBadge.innerText.includes('Offline Audio Ready'));

    // 8. clearAllOfflineAudio() clears audio cache & meta while PRESERVING fog_worship_offline_v2 text/chords!
    const textBeforeClear = localStore.get('fog_worship_offline_v2');
    await W.clearAllOfflineAudio();
    assert.equal(mockCaches.store.has('fog-worship-audio-offline-v1'), false);
    assert.deepEqual(Object.keys(W.readOfflineAudioMeta().setlists), []);
    assert.equal(localStore.get('fog_worship_offline_v2'), textBeforeClear, 'Text/chord offline cache MUST be preserved when clearing audio');
});

test('v255 (4): Strict UI, White-Label, Security, Branding, CSS & 31-table DB Guardrails', async () => {
    const [swSrc, indexHtml, worshipJs, worshipCss, audioJs] = await Promise.all([
        fsp.readFile(path.join(ROOT, 'public', 'sw.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'index.html'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'js', 'v3-worship.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'css', 'v3-styles.css'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'js', 'worship-audio-engine.js'), 'utf8')
    ]);

    const tabHtml = indexHtml.slice(indexHtml.indexOf('<div id="worshipTab"'), indexHtml.indexOf('<div id="ministriesTab"'));
    const modalsHtml = indexHtml.slice(indexHtml.indexOf('<!-- WORSHIP HUB V2.0 MODALS -->'), indexHtml.indexOf('<div id="editEventRoleModal"'));
    const studioHtml = indexHtml.slice(indexHtml.indexOf('<div id="worshipStudioModal"'), indexHtml.indexOf('<!-- FLOATING MINI PLAYER FALLBACK -->'));

    // 1. Required V2.7 DOM IDs present in index.html & wired in v3-worship.js
    for (const id of [
        'wsOfflineStatusPill',
        'wsOpenOfflineMgrBtn',
        'wsOfflineCleanupBanner',
        'worshipOfflineManagerModal',
        'wsOfflineManagerBody',
        'wsHubToast'
    ]) {
        assert.ok(indexHtml.includes(`id="${id}"`), `index.html must contain #${id}`);
    }
    assert.ok(worshipJs.includes('worshipOfflineManagerModal'));
    assert.ok(worshipJs.includes('wsOfflineCleanupBanner'));
    assert.ok(worshipJs.includes('fog_worship_offline_audio_meta_v1'));

    // 2. White-label guardrail: ZERO third-party product names across all Worship Hub files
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

    // 3. Zero inline dynamic event handlers in v3-worship.js & zero broken ?? sequences
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(worshipJs), false, 'v3-worship.js must have ZERO inline handlers');
    for (const [name, src] of [
        ['public/js/v3-worship.js', worshipJs],
        ['public/js/worship-audio-engine.js', audioJs],
        ['public/css/v3-styles.css', worshipCss]
    ]) {
        assert.equal(/\?\?/.test(src), false, `${name} must not contain ?? sequences`);
    }

    // 4. Official FOG /img/logo.png preserved, v189 CSS rule intact, SW cache parity untouched (v254)
    assert.ok(tabHtml.includes('src="/img/logo.png"'));
    assert.ok(studioHtml.includes('src="/img/logo.png"'));
    assert.equal(worshipCss.includes('.eh-dock'), false, 'v3-styles.css must preserve v189 CSS rule');
    assert.ok(swSrc.includes("const CACHE_NAME = 'fog-portal-v256'"));
    assert.ok(swSrc.includes("const WORSHIP_OFFLINE_AUDIO_CACHE = 'fog-worship-audio-offline-v1'"));
    assert.ok(indexHtml.includes('/js/v3-worship.js?v=256') && indexHtml.includes('/css/v3-styles.css?v=256'));

    // 5. Verify exact 31 koinonia_* + 1 coop_chat_audit_logs tables remain intact after mounting Worship Hub V2 routes
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v255-db-'));
    const db = new sqlite3.Database(path.join(tmpDir, 'test.sqlite'));
    const runSql = (sql) => new Promise((res, rej) => db.run(sql, (e) => (e ? rej(e) : res())));
    const allSql = (sql) => new Promise((res, rej) => db.all(sql, (e, rows) => (e ? rej(e) : res(rows || []))));
    try {
        await runSql(`CREATE TABLE IF NOT EXISTS youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, profile_picture TEXT)`);
        await runSql(`CREATE TABLE IF NOT EXISTS ministries (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)`);
        await runSql(`CREATE TABLE IF NOT EXISTS ministry_roles (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER, ministry_id INTEGER, role_level TEXT, sub_role TEXT)`);
        await runSql(`CREATE TABLE IF NOT EXISTS blockout_dates (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER NOT NULL, block_date TEXT NOT NULL, reason TEXT, created_at DATETIME, UNIQUE(youth_id, block_date))`);
        for (let i = 1; i <= 31; i += 1) {
            await runSql(`CREATE TABLE IF NOT EXISTS koinonia_guard_${i} (id INTEGER PRIMARY KEY)`);
        }
        await runSql(`CREATE TABLE IF NOT EXISTS coop_chat_audit_logs (id INTEGER PRIMARY KEY)`);

        const app = express();
        const mounted = mountWorshipHubV2Routes(app, {
            db,
            requireAuth: (_req, _res, next) => next(),
            authorizationHasPermission: () => true,
            isStrongAdmin: () => false,
            getCanonicalAuditActor: () => 'Tester',
            getCanonicalDisplayActor: () => 'Tester',
            getManilaTime: () => '2027-01-15 09:00:00',
            logActivity: () => {},
            pushToUser: () => {},
            cron: null,
            worshipMediaDir: path.join(tmpDir, 'media')
        });
        if (mounted && mounted.schemaReady) await mounted.schemaReady;

        const tables = (await allSql(`SELECT name FROM sqlite_master WHERE type='table'`)).map((t) => t.name);
        assert.equal(tables.filter((n) => n.startsWith('koinonia_')).length, 31);
        assert.equal(tables.filter((n) => n === 'coop_chat_audit_logs').length, 1);
    } finally {
        await new Promise((r) => db.close(() => r()));
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});
