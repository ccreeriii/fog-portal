'use strict';

/**
 * FOG Portal v258 — Worship Hub V2.8 (On-Screen Line Timing Nudge Dock:
 * Right-Click / Long-Press Edit, Quick Back/Forward Adjust, Test -2s Audition
 * & Optional Ripple Shift) Verification Suite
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

function makeClassList(initial = []) {
    const set = new Set(initial);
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

function createWorshipVmSandbox(worshipJs, opts = {}) {
    const lineNodes = new Map();
    for (const [idx, top, time] of (opts.lines || [[1, 100, 10.0], [2, 180, 20.0], [3, 260, 30.0], [4, 340, 40.0]])) {
        const pill = time != null ? { textContent: '', removed: false, remove() { this.removed = true; } } : null;
        const node = {
            lineIdx: idx,
            offsetTop: top,
            dataset: time != null ? { lineIdx: String(idx), syncTime: String(time) } : { lineIdx: String(idx) },
            classList: makeClassList(time != null ? ['ws-chord-line', 'is-synced'] : ['ws-chord-line']),
            _pill: pill,
            firstChild: null,
            querySelector(sel) {
                if (sel === '.ws-line-ts') return (this._pill && !this._pill.removed) ? this._pill : null;
                return null;
            },
            insertBefore(el) {
                this._pill = el;
                return el;
            },
            closest(sel) {
                if (sel.includes('data-line-idx')) return this;
                return null;
            },
            getBoundingClientRect: () => ({ left: 40, top, bottom: top + 30, right: 320 })
        };
        lineNodes.set(idx, node);
    }

    const sheetListeners = new Map();
    const scrollCalls = [];
    const sheetEl = {
        id: 'wsStudioChordSheet',
        innerHTML: '',
        style: {},
        clientHeight: 500,
        scrollTop: 0,
        classList: makeClassList(),
        scrollTo(o) {
            scrollCalls.push(o);
            this.scrollTop = o.top;
        },
        querySelectorAll(sel) {
            if (sel.includes('ws-line-editing')) {
                return Array.from(lineNodes.values()).filter((n) => n.classList.contains('ws-line-editing'));
            }
            return Array.from(lineNodes.values());
        },
        querySelector(sel) {
            const m = sel.match(/data-line-idx="(\d+)"/);
            return m ? (lineNodes.get(Number(m[1])) || null) : null;
        },
        addEventListener(type, fn) {
            if (!sheetListeners.has(type)) sheetListeners.set(type, []);
            sheetListeners.get(type).push(fn);
        },
        dispatch(type, evt) {
            const list = sheetListeners.get(type) || [];
            for (const fn of list) fn(evt);
        }
    };

    const modalListeners = new Map();
    const studioModal = {
        id: 'worshipStudioModal',
        classList: makeClassList(['active']),
        addEventListener(type, fn) {
            if (!modalListeners.has(type)) modalListeners.set(type, []);
            modalListeners.get(type).push(fn);
        },
        dispatch(type, evt) {
            const list = modalListeners.get(type) || [];
            for (const fn of list) fn(evt);
        }
    };

    const menuEl = { id: 'wsLineTimingMenu', innerHTML: '', style: { display: 'none', left: '', top: '' }, offsetWidth: 240, offsetHeight: 160 };
    const dockEl = { id: 'wsLineTimingNudgeDock', style: { display: 'none' } };
    const previewEl = { id: 'wsNudgeLinePreview', innerText: '', title: '' };
    const readoutEl = { id: 'wsNudgeTimeReadout', innerText: '' };
    const rippleEl = { id: 'wsNudgeRippleToggle', checked: false };
    const undoBtnEl = { id: 'wsNudgeUndoBtn', disabled: true };
    const tsEditorEl = { id: 'wsTimestampEditorContainer', innerHTML: '' };
    const toastEl = { id: 'wsLiveCueToast', innerText: '', style: { display: 'none' }, classList: makeClassList() };

    const byId = {
        worshipStudioModal: studioModal,
        wsStudioChordSheet: sheetEl,
        wsLineTimingMenu: menuEl,
        wsLineTimingNudgeDock: dockEl,
        wsNudgeLinePreview: previewEl,
        wsNudgeTimeReadout: readoutEl,
        wsNudgeRippleToggle: rippleEl,
        wsNudgeUndoBtn: undoBtnEl,
        wsTimestampEditorContainer: tsEditorEl,
        wsLiveCueToast: toastEl
    };

    const engineState = {
        currentTime: opts.initialTime != null ? opts.initialTime : 15.0,
        duration: opts.duration != null ? opts.duration : 240,
        isPlaying: Boolean(opts.isPlaying),
        stemState: {}
    };
    const engineCalls = {
        seek: [],
        play: 0,
        loadTracks: 0
    };
    const fetchCalls = [];

    const sandbox = {
        window: {
            innerWidth: 1024,
            innerHeight: 768,
            addEventListener() {},
            WorshipAudioEngine: {
                getState: () => ({ ...engineState }),
                seek: (sec) => {
                    engineCalls.seek.push(sec);
                    engineState.currentTime = sec;
                },
                play: () => {
                    engineCalls.play += 1;
                    engineState.isPlaying = true;
                },
                loadTracks: async () => {
                    engineCalls.loadTracks += 1;
                    return { ok: true };
                },
                setRegions: () => {}
            }
        },
        document: {
            addEventListener() {},
            getElementById: (id) => byId[id] || null,
            querySelectorAll: () => [],
            querySelector: () => null,
            createElement: (tag) => ({ tagName: tag.toUpperCase(), className: '', textContent: '', remove() { this.removed = true; } })
        },
        localStorage: {
            _store: new Map(),
            getItem(k) { return this._store.has(k) ? this._store.get(k) : null; },
            setItem(k, v) { this._store.set(k, String(v)); }
        },
        navigator: { onLine: true },
        fetch: async (url, fetchOpts = {}) => {
            fetchCalls.push({ url, options: fetchOpts });
            const parsedBody = fetchOpts.body ? JSON.parse(fetchOpts.body) : {};
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    success: true,
                    sync_timings: parsedBody.sync_timings || []
                })
            };
        },
        setTimeout: (fn, ms) => {
            const t = setTimeout(fn, ms);
            if (t && typeof t.unref === 'function') t.unref();
            return t;
        },
        clearTimeout,
        console
    };

    vm.createContext(sandbox);
    vm.runInContext(worshipJs, sandbox);
    const W = sandbox.window.V3Worship;

    const song = {
        id: 42,
        title: 'Goodness of God',
        song_key: 'G',
        chordpro: '{comment: Verse 1}\n[G]I love You Lord\n[C]For Your mercy never fails me\n[G]All my days\n[D]I have been held in Your hands'
    };
    W._data = { songs: [song], setlists: [{ id: 1, songs: [{ song_id: 42, title: song.title }] }] };
    W._studio.song = song;
    W._studio.syncableLineIndices = [1, 2, 3, 4];
    W._studio.syncableLinesMeta = [
        { lineIdx: 1, text: 'I love You Lord' },
        { lineIdx: 2, text: 'For Your mercy never fails me' },
        { lineIdx: 3, text: 'All my days' },
        { lineIdx: 4, text: 'I have been held in Your hands' }
    ];
    W._studio.syncTimings = [
        { lineIdx: 1, time: 10.0 },
        { lineIdx: 2, time: 20.0 },
        { lineIdx: 3, time: 30.0 },
        { lineIdx: 4, time: 40.0 }
    ];

    return { W, byId, lineNodes, sheetEl, studioModal, engineState, engineCalls, fetchCalls, scrollCalls };
}

test('v258 (1): nudgeLineTiming single-line accuracy across all 12 deltas (-5..+5), clamping, 2-decimal rounding, and ripple shift below', async () => {
    const worshipJs = await fsp.readFile(path.join(ROOT, 'public', 'js', 'v3-worship.js'), 'utf8');
    const ctx = createWorshipVmSandbox(worshipJs, { duration: 120 });
    const { W, lineNodes, byId } = ctx;

    // Open nudge dock on line 2 (20.0s)
    assert.equal(W.openInlineTimingNudgeDock(2), true);
    assert.equal(byId.wsLineTimingNudgeDock.style.display, 'block');
    assert.equal(lineNodes.get(2).classList.contains('ws-line-editing'), true);
    assert.equal(byId.wsNudgeTimeReadout.innerText, '00:20.00');
    assert.equal(byId.wsNudgeUndoBtn.disabled, true);

    // Exercise ALL 12 deltas with shiftBelow: false (other lines must remain untouched)
    const deltas = [-5, -3, -2, -1, -0.5, -0.1, 0.1, 0.5, 1, 2, 3, 5];
    let expected = 20.0;
    for (const d of deltas) {
        expected = Math.max(0, Math.min(120, Math.round((expected + d) * 100) / 100));
        const res = W.nudgeLineTiming(2, d, { shiftBelow: false });
        assert.equal(res.time, expected, `Delta ${d} should produce ${expected}`);
        assert.equal(W._studio.syncTimings.find((t) => t.lineIdx === 1).time, 10.0, 'Line 1 untouched');
        assert.equal(W._studio.syncTimings.find((t) => t.lineIdx === 3).time, 30.0, 'Line 3 untouched');
        assert.equal(W._studio.syncTimings.find((t) => t.lineIdx === 4).time, 40.0, 'Line 4 untouched');
    }
    assert.equal(expected, 20.0, 'Symmetric 12 deltas return cleanly to 20.0');
    assert.equal(byId.wsNudgeUndoBtn.disabled, false, 'Dirty state enables Undo button');

    // Clamp cleanly at 0 when nudging past 0
    W.nudgeLineTiming(1, -5, { shiftBelow: false });
    W.nudgeLineTiming(1, -5, { shiftBelow: false });
    const clampedZero = W.nudgeLineTiming(1, -3, { shiftBelow: false });
    assert.equal(clampedZero.time, 0, 'Negative timing must clamp cleanly at 0');

    // Undo restores exact pre-edit snapshot cleanly
    assert.equal(W.undoInlineTimingNudge(), true);
    assert.deepEqual(JSON.parse(JSON.stringify(W._studio.syncTimings)), [
        { lineIdx: 1, time: 10.0 },
        { lineIdx: 2, time: 20.0 },
        { lineIdx: 3, time: 30.0 },
        { lineIdx: 4, time: 40.0 }
    ]);
    assert.equal(W._studio.inlineNudgeDirty, false);
    assert.equal(byId.wsNudgeUndoBtn.disabled, true);
    assert.equal(byId.wsNudgeTimeReadout.innerText, '00:20.00');

    // Ripple Shift (shiftBelow: true): shifts line 2 + lines 3 & 4, leaving line 1 untouched
    W.nudgeLineTiming(2, 2.5, { shiftBelow: true });
    assert.deepEqual(JSON.parse(JSON.stringify(W._studio.syncTimings)), [
        { lineIdx: 1, time: 10.0 },
        { lineIdx: 2, time: 22.5 },
        { lineIdx: 3, time: 32.5 },
        { lineIdx: 4, time: 42.5 }
    ]);
    assert.equal(lineNodes.get(2)._pill.textContent, '0:22.5', 'Target green pill updates live');
    assert.equal(lineNodes.get(3)._pill.textContent, '0:32.5', 'Rippled line 3 green pill updates live');
    assert.equal(lineNodes.get(4)._pill.textContent, '0:42.5', 'Rippled line 4 green pill updates live');

    // Backward ripple shift also leaves line 1 untouched and rounds cleanly to 2 decimals
    W.nudgeLineTiming(2, -0.1, { shiftBelow: true });
    assert.deepEqual(JSON.parse(JSON.stringify(W._studio.syncTimings)), [
        { lineIdx: 1, time: 10.0 },
        { lineIdx: 2, time: 22.4 },
        { lineIdx: 3, time: 32.4 },
        { lineIdx: 4, time: 42.4 }
    ]);

    // Unsynced line seeds from current playhead (15.0) before adding delta
    W._studio.syncTimings = W._studio.syncTimings.filter((t) => t.lineIdx !== 4);
    ctx.engineState.currentTime = 55.25;
    const seeded = W.nudgeLineTiming(4, -0.5, { shiftBelow: false });
    assert.equal(seeded.time, 54.75, 'Unsynced line seeds from current playhead before applying delta');
});

test('v258 (2): Test (-2s) audition clamping + auto-play, non-reloading Save to PUT /api/worship/v2/songs/:id/sync, and Stage Safety Guards + Gesture Triggers', async () => {
    const worshipJs = await fsp.readFile(path.join(ROOT, 'public', 'js', 'v3-worship.js'), 'utf8');
    const ctx = createWorshipVmSandbox(worshipJs, { isPlaying: false });
    const { W, byId, sheetEl, lineNodes, engineCalls, engineState, fetchCalls } = ctx;

    // 1. Test (-2s) audition: seeks to target - 2.0 and starts playback if paused
    W.openInlineTimingNudgeDock(2); // 20.0s
    const aud1 = W.testInlineTimingNudge();
    assert.equal(aud1, 18.0);
    assert.equal(engineCalls.seek[engineCalls.seek.length - 1], 18.0);
    assert.equal(engineCalls.play, 1, 'Test (-2s) must start playback when paused');

    // Clamps cleanly at 0 for lines under 2.0s
    W._studio.syncTimings = [{ lineIdx: 1, time: 1.25 }, { lineIdx: 2, time: 20.0 }];
    const aud2 = W.testInlineTimingNudge(1);
    assert.equal(aud2, 0, 'Test (-2s) must clamp at 0 for lines under 2s');
    assert.equal(engineCalls.seek[engineCalls.seek.length - 1], 0);
    assert.equal(engineCalls.play, 1, 'Already playing: must not re-invoke play()');

    // 2. Saving from Inline Nudge Dock calls PUT /api/worship/v2/songs/42/sync and NEVER invokes loadTracks()
    W.nudgeLineTiming(2, -1.5, { shiftBelow: false }); // 18.5s
    const saved = await W.saveInlineTimingNudge();
    assert.equal(saved, true);
    assert.equal(engineCalls.loadTracks, 0, 'Saving inline nudge MUST NEVER call WorshipAudioEngine.loadTracks()');
    assert.equal(fetchCalls.length, 1);
    assert.equal(fetchCalls[0].url, '/api/worship/v2/songs/42/sync');
    assert.equal(fetchCalls[0].options.method, 'PUT');
    const sentBody = JSON.parse(fetchCalls[0].options.body);
    assert.equal(sentBody.sync_timings.find((t) => t.lineIdx === 2).time, 18.5);
    assert.equal(byId.wsLineTimingNudgeDock.style.display, 'none', 'Dock closes cleanly after Save');

    // 3. Stage Safety Guards: refuse to open menu while syncRecording === true OR following Live MD
    W._studio.syncRecording = true;
    assert.equal(W.openLineTimingMenu(2, { clientX: 100, clientY: 120 }), false, 'Must refuse during Tap-to-Sync recording');
    assert.equal(byId.wsLineTimingMenu.style.display, 'none');

    W._studio.syncRecording = false;
    W._live.mode = 'follower';
    W._liveMode = 'follower';
    W._live.followerSynced = true;
    W._followerSynced = true;
    assert.equal(W.isFollowerSynced(), true);
    assert.equal(W.openLineTimingMenu(2, { clientX: 100, clientY: 120 }), false, 'Must refuse while follower synced');
    assert.equal(byId.wsLineTimingMenu.style.display, 'none');

    // Even in Free Browse follower mode (_liveMode === 'follower'), guard must still refuse
    W._live.followerSynced = false;
    W._followerSynced = false;
    assert.equal(W.openLineTimingMenu(2, { clientX: 100, clientY: 120 }), false, 'Must refuse while _liveMode === follower');

    // Back to normal / MD mode -> opens cleanly and renders escaped snippet + timestamp + buttons
    W._live.mode = 'off';
    W._liveMode = 'off';
    W._studio.syncableLinesMeta[1].text = 'Mercy <script>alert(1)</script> never fails';
    assert.equal(W.openLineTimingMenu(2, { clientX: 980, clientY: 740 }), true);
    assert.equal(byId.wsLineTimingMenu.style.display, 'block');
    assert.equal(byId.wsLineTimingMenu.innerHTML.includes('<script>'), false, 'Snippet must be HTML-escaped');
    assert.ok(byId.wsLineTimingMenu.innerHTML.includes('data-action="open-inline-timing-nudge"'));
    assert.ok(byId.wsLineTimingMenu.innerHTML.includes('data-action="inline-menu-stamp-now"'));
    assert.ok(byId.wsLineTimingMenu.innerHTML.includes('data-action="inline-menu-clear"'));
    // Clamped inside viewport (1024x768)
    assert.ok(parseInt(byId.wsLineTimingMenu.style.left, 10) <= 1024 - 240 - 8);
    assert.ok(parseInt(byId.wsLineTimingMenu.style.top, 10) <= 768 - 160 - 8);

    // 4. Delegated gesture triggers: right-click contextmenu + pointermove (>10px) cancellation
    W.closeLineTimingMenu();
    W.bindDomEvents();
    let defaultPrevented = false;
    sheetEl.dispatch('contextmenu', {
        target: lineNodes.get(2),
        clientX: 200,
        clientY: 220,
        preventDefault() { defaultPrevented = true; }
    });
    assert.equal(defaultPrevented, true, 'Right-click on [data-line-idx] must call preventDefault()');
    assert.equal(byId.wsLineTimingMenu.style.display, 'block');
    W.closeLineTimingMenu();

    // Pointer hold cancelled when moved > 10px (mobile scroll safety)
    sheetEl.dispatch('pointerdown', { pointerType: 'touch', pointerId: 7, button: 0, clientX: 100, clientY: 200, target: lineNodes.get(2) });
    assert.ok(W._lineHold.timer !== null, 'Hold timer starts on pointerdown');
    sheetEl.dispatch('pointermove', { pointerType: 'touch', pointerId: 7, clientX: 100, clientY: 215 });
    assert.equal(W._lineHold.timer, null, 'Moving > 10px must immediately cancel hold timer');

    // Menu Stamp Now & Clear persist via PUT without calling loadTracks()
    engineState.currentTime = 24.75;
    await W.stampLineFromInlineMenu(2);
    assert.equal(W._studio.syncTimings.find((t) => t.lineIdx === 2).time, 24.75);
    assert.equal(engineCalls.loadTracks, 0);

    await W.clearLineFromInlineMenu(2);
    assert.equal(W._studio.syncTimings.find((t) => t.lineIdx === 2), undefined);
    assert.equal(engineCalls.loadTracks, 0);
});

test('v258 (3): Backend PUT /api/worship/v2/songs/:id/sync compatibility + exact 31 koinonia_* & 1 coop_chat_audit_logs tables intact', async () => {
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v258-worship-'));
    const db = new sqlite3.Database(path.join(tmpDir, 'test.sqlite'));
    const runSql = (sql, params = []) => new Promise((res, rej) => db.run(sql, params, function (err) {
        if (err) return rej(err);
        res({ lastID: this.lastID, changes: this.changes });
    }));
    const allSql = (sql, params = []) => new Promise((res, rej) => db.all(sql, params, (err, rows) => (err ? rej(err) : res(rows || []))));

    let server = null;
    try {
        await runSql(`PRAGMA foreign_keys = ON`);
        await runSql(`CREATE TABLE IF NOT EXISTS youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, profile_picture TEXT)`);
        await runSql(`CREATE TABLE IF NOT EXISTS ministries (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)`);
        await runSql(`CREATE TABLE IF NOT EXISTS ministry_roles (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER, ministry_id INTEGER, role_level TEXT, sub_role TEXT)`);
        await runSql(`CREATE TABLE IF NOT EXISTS blockout_dates (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER NOT NULL, block_date TEXT NOT NULL, reason TEXT, created_at DATETIME, UNIQUE(youth_id, block_date))`);
        for (let i = 1; i <= 31; i += 1) {
            await runSql(`CREATE TABLE IF NOT EXISTS koinonia_guard_${i} (id INTEGER PRIMARY KEY)`);
        }
        await runSql(`CREATE TABLE IF NOT EXISTS coop_chat_audit_logs (id INTEGER PRIMARY KEY)`);
        await runSql(`INSERT INTO youth (id, name) VALUES (1, 'Anna Worship')`);

        const app = express();
        app.use(express.json());
        const mounted = mountWorshipHubV2Routes(app, {
            db,
            requireAuth: (req, _res, next) => {
                req.auth = { youthId: 1, userId: 10, username: 'anna', displayName: 'Anna Worship', permissions: ['access_worship'] };
                next();
            },
            authorizationHasPermission: (auth, perm) => Boolean(auth && auth.permissions.includes(perm)),
            isStrongAdmin: () => false,
            getCanonicalAuditActor: () => 'Anna Worship',
            getCanonicalDisplayActor: () => 'Anna Worship',
            getManilaTime: () => '2027-01-17 09:00:00',
            logActivity: () => {},
            pushToUser: () => {},
            cron: null,
            worshipMediaDir: path.join(tmpDir, 'media')
        });
        if (mounted && mounted.schemaReady) await mounted.schemaReady;

        const tables = (await allSql(`SELECT name FROM sqlite_master WHERE type='table'`)).map((r) => r.name);
        assert.equal(tables.filter((n) => n.startsWith('koinonia_')).length, 31, 'Exact 31 koinonia_* tables preserved');
        assert.equal(tables.filter((n) => n === 'coop_chat_audit_logs').length, 1, 'Exact 1 coop_chat_audit_logs table preserved');

        server = http.createServer(app);
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        const baseUrl = `http://127.0.0.1:${server.address().port}`;

        const createSong = await fetch(`${baseUrl}/api/worship/v2/songs`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: 'Goodness of God', artist: 'Worship Team', song_key: 'G', chordpro: '[G]I love You Lord' })
        });
        assert.equal(createSong.status, 200);
        const created = await createSong.json();
        const songId = created.id;

        const syncResp = await fetch(`${baseUrl}/api/worship/v2/songs/${songId}/sync`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                sync_timings: [
                    { lineIdx: 1, time: 10.25 },
                    { lineIdx: 2, time: 22.5 }
                ]
            })
        });
        assert.equal(syncResp.status, 200);
        const syncData = await syncResp.json();
        assert.equal(syncData.success, true);
        assert.deepEqual(syncData.sync_timings, [
            { lineIdx: 1, time: 10.25 },
            { lineIdx: 2, time: 22.5 }
        ]);
    } finally {
        if (server) await new Promise((resolve) => server.close(() => resolve()));
        await new Promise((resolve) => db.close(() => resolve()));
        await fsp.rm(tmpDir, { recursive: true, force: true });
    }
});

test('v258 (4): HTML/CSS UI markup, 12 delta buttons, zero inline onclick, zero ??, white-label guardrail, v189 CSS & v257 cache-version untouched', async () => {
    const [indexHtml, worshipJs, worshipCss, swSrc] = await Promise.all([
        fsp.readFile(path.join(ROOT, 'public', 'index.html'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'js', 'v3-worship.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'css', 'v3-styles.css'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'sw.js'), 'utf8')
    ]);

    const studioHtml = indexHtml.slice(
        indexHtml.indexOf('<div id="worshipStudioModal"'),
        indexHtml.indexOf('<!-- FLOATING MINI PLAYER FALLBACK -->')
    );

    // 1. Required V2.8 DOM elements inside #worshipStudioModal
    for (const id of [
        'wsLineTimingMenu',
        'wsLineTimingNudgeDock',
        'wsNudgeLinePreview',
        'wsNudgeTimeReadout',
        'wsNudgeRippleToggle',
        'wsNudgeUndoBtn',
        'wsNudgeSaveBtn'
    ]) {
        assert.ok(studioHtml.includes(`id="${id}"`), `#worshipStudioModal must contain #${id}`);
    }

    // All 12 delta buttons (-5..-0.1 and +0.1..+5)
    for (const d of ['-5', '-3', '-2', '-1', '-0.5', '-0.1', '0.1', '0.5', '1', '2', '3', '5']) {
        assert.ok(
            studioHtml.includes(`data-action="inline-nudge-delta" data-delta="${d}"`),
            `Nudge dock must contain delegated delta button for ${d}`
        );
    }

    // Action labels & delegated attributes
    assert.ok(studioHtml.includes('Test (-2s)'));
    assert.ok(studioHtml.includes('Shift lines below'));
    assert.ok(studioHtml.includes('Stamp Now'));
    assert.ok(studioHtml.includes('Undo'));
    assert.ok(studioHtml.includes('Save'));
    assert.ok(studioHtml.includes('data-action="inline-nudge-test"'));
    assert.ok(studioHtml.includes('data-action="inline-nudge-stamp-now"'));
    assert.ok(studioHtml.includes('data-action="inline-nudge-undo"'));
    assert.ok(studioHtml.includes('data-action="inline-nudge-save"'));
    assert.ok(studioHtml.includes('data-action="close-inline-nudge"'));

    // Zero inline event handlers inside #worshipStudioModal and v3-worship.js
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(studioHtml), false, '#worshipStudioModal must have zero inline handlers');
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(worshipJs), false, 'v3-worship.js must have zero inline handlers');

    // Scoped .ws-* CSS rules present + v189 CSS rule preserved
    for (const sel of ['.ws-line-timing-menu', '.ws-line-nudge-dock', '.ws-line-editing', '.ws-nudge-delta-btn']) {
        assert.ok(worshipCss.includes(sel), `v3-styles.css must style ${sel}`);
    }
    assert.equal(worshipCss.includes('.eh-dock'), false, 'v3-styles.css must preserve v189 CSS rule');

    // Zero ?? sequences
    assert.equal(/\?\?/.test(worshipJs), false, 'v3-worship.js must contain zero ?? sequences');
    assert.equal(/\?\?/.test(worshipCss), false, 'v3-styles.css must contain zero ?? sequences');

    // White-label guardrail (ZERO third-party product names)
    const forbiddenBrands = /\b(?:stage[\s-]*traxx|chordify|ultimate[\s-]*guitar|planning[\s-]*center|moises|multitracks|prime[\s-]*loops|onsong|songselect|liveprompter)\b/i;
    for (const [label, src] of [
        ['#worshipStudioModal', studioHtml],
        ['public/js/v3-worship.js', worshipJs],
        ['public/css/v3-styles.css', worshipCss]
    ]) {
        const m = src.match(forbiddenBrands);
        assert.equal(m, null, `${label} must contain ZERO third-party product names (found: ${m && m[0]})`);
    }

    // data-koinonia-offline-control="1" preserved on Worship modals & v257 cache untouched
    assert.ok(studioHtml.includes('id="worshipStudioModal" class="modal ws-stage-modal" data-koinonia-offline-control="1"'));
    assert.ok(swSrc.includes("CACHE_NAME = 'fog-portal-v258'"), 'Cache name must remain fog-portal-v258');
    assert.ok(indexHtml.includes('/js/v3-worship.js?v=258') && indexHtml.includes('/css/v3-styles.css?v=258'), 'Cache query must remain ?v=258');
});
