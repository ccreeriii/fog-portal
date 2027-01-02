'use strict';

/**
 * FOG Portal v253 — Worship Hub V2.5 (Mobile Stage Polish, Line-by-Line Tap-to-Sync,
 * Compact Setlist Cards, Pagination & Live MD Host/Admin Stop Control) Verification Suite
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
    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v253-worship-'));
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
    await runSql(db, `INSERT INTO youth (id, name) VALUES (1, 'Anna Creator'), (2, 'Ben Member'), (3, 'Carla Admin')`);

    const app = express();
    app.use(express.json());

    const requireAuth = (req, res, next) => {
        const mode = String(req.headers['x-test-auth'] || '').trim();
        if (!mode || mode === 'none') return res.status(401).json({ error: 'Authentication required.' });
        if (mode === 'no-worship') {
            req.auth = { youthId: 2, userId: 20, username: 'ben', permissions: [] };
            return next();
        }
        if (mode === 'creator') {
            req.auth = { youthId: 1, userId: 10, username: 'anna', displayName: 'Anna Creator', permissions: ['access_worship'] };
            return next();
        }
        if (mode === 'member') {
            req.auth = { youthId: 2, userId: 20, username: 'ben', displayName: 'Ben Member', permissions: ['access_worship'] };
            return next();
        }
        if (mode === 'admin') {
            req.auth = {
                youthId: 3,
                userId: 30,
                username: 'carla_admin',
                displayName: 'Carla Admin',
                isAdmin: true,
                permissions: ['access_worship', 'access_permissions', 'delete_entries']
            };
            return next();
        }
        if (mode === 'admin-no-youth') {
            req.auth = {
                youthId: null,
                userId: 99,
                username: 'superadmin',
                displayName: 'Super Admin',
                isAdmin: true,
                permissions: ['access_worship', 'access_permissions']
            };
            return next();
        }
        return res.status(401).json({ error: 'Unknown test auth mode.' });
    };

    const mounted = mountWorshipHubV2Routes(app, {
        db,
        requireAuth,
        authorizationHasPermission: (auth, perm) => Boolean(auth && Array.isArray(auth.permissions) && auth.permissions.includes(perm)),
        isStrongAdmin: (auth) => Boolean(auth && auth.isAdmin),
        getCanonicalAuditActor: (auth) => (auth && (auth.displayName || auth.username)) || 'Tester',
        getCanonicalDisplayActor: (auth) => (auth && (auth.displayName || auth.username)) || 'Tester',
        getManilaTime: () => '2027-01-15 09:00:00',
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

test('v253 (1): Live MD ownership, RBAC flags, hijack prevention, creator stop, SSE broadcast & admin override stop', async () => {
    const h = await createWorshipHarness();
    let followerSse = null;
    try {
        // Exact 31 koinonia_* + 1 coop_chat_audit_logs tables preserved
        const tables = (await allSql(h.db, `SELECT name FROM sqlite_master WHERE type='table'`)).map((t) => t.name);
        assert.equal(tables.filter((n) => n.startsWith('koinonia_')).length, 31);
        assert.equal(tables.filter((n) => n === 'coop_chat_audit_logs').length, 1);

        const slRes = await httpJson(h.baseUrl, 'POST', '/api/worship/v2/setlists', {
            headers: { 'x-test-auth': 'creator' },
            body: { name: 'GiG Night', category: 'Worship / GIG', scheduled_date: '2027-01-20' }
        });
        assert.equal(slRes.status, 200);
        const setlistId = slRes.json.id;

        // Open follower SSE stream as regular worship member
        followerSse = await openSseClient(h.baseUrl, `/api/worship/v2/live/${setlistId}/stream`, { 'x-test-auth': 'member' });
        assert.equal(followerSse.status, 200);
        await followerSse.waitFor((ev) => ev.event === 'state');

        // 1. Creator starts Live MD
        const startRes = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/live/${setlistId}/state`, {
            headers: { 'x-test-auth': 'creator' },
            body: { songIndex: 0, songId: 7, songTitle: 'Goodness of God', activeLineIdx: 3 }
        });
        assert.equal(startRes.status, 200);
        assert.equal(startRes.json.state.active, true);
        assert.equal(startRes.json.state.mdName, 'Anna Creator');
        assert.equal(startRes.json.state.isCreator, true);
        assert.equal(startRes.json.state.canStop, true);
        assert.equal(startRes.json.state.activeLineIdx, 3);

        // Follower receives activeLineIdx over SSE
        const lineEv = await followerSse.waitFor((ev) => ev.event === 'state' && ev.data && ev.data.active === true && ev.data.activeLineIdx === 3);
        assert.equal(lineEv.data.activeLineIdx, 3);
        assert.equal(lineEv.data.isCreator, false);
        assert.equal(lineEv.data.canStop, false);

        // 2. Verify /live/active & /bootstrap flags per caller role
        const [activeCreator, activeMember, activeAdmin, bootCreator, bootMember, bootAdmin] = await Promise.all([
            httpJson(h.baseUrl, 'GET', '/api/worship/v2/live/active', { headers: { 'x-test-auth': 'creator' } }),
            httpJson(h.baseUrl, 'GET', '/api/worship/v2/live/active', { headers: { 'x-test-auth': 'member' } }),
            httpJson(h.baseUrl, 'GET', '/api/worship/v2/live/active', { headers: { 'x-test-auth': 'admin' } }),
            httpJson(h.baseUrl, 'GET', '/api/worship/v2/bootstrap', { headers: { 'x-test-auth': 'creator' } }),
            httpJson(h.baseUrl, 'GET', '/api/worship/v2/bootstrap', { headers: { 'x-test-auth': 'member' } }),
            httpJson(h.baseUrl, 'GET', '/api/worship/v2/bootstrap', { headers: { 'x-test-auth': 'admin' } })
        ]);

        assert.equal(activeCreator.json.sessions[0].isCreator, true);
        assert.equal(activeCreator.json.sessions[0].canStop, true);
        assert.equal(activeMember.json.sessions[0].isCreator, false);
        assert.equal(activeMember.json.sessions[0].canStop, false);
        assert.equal(activeAdmin.json.sessions[0].isCreator, false);
        assert.equal(activeAdmin.json.sessions[0].canStop, true);
        assert.equal(activeAdmin.json.sessions[0].canTakeover, true);

        assert.equal(bootCreator.json.canOverrideLiveMd, false);
        assert.equal(bootCreator.json.setlists[0].liveSession.isCreator, true);
        assert.equal(bootCreator.json.setlists[0].liveSession.canStop, true);
        assert.equal(bootMember.json.setlists[0].liveSession.isCreator, false);
        assert.equal(bootMember.json.setlists[0].liveSession.canStop, false);
        assert.equal(bootAdmin.json.canOverrideLiveMd, true);
        assert.equal(bootAdmin.json.setlists[0].liveSession.isCreator, false);
        assert.equal(bootAdmin.json.setlists[0].liveSession.canStop, true);

        // 3. Regular non-creator worship member CANNOT stop or hijack the Live MD session (403 Forbidden)
        const memberStop = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/live/${setlistId}/stop`, {
            headers: { 'x-test-auth': 'member' },
            body: {}
        });
        assert.equal(memberStop.status, 403);

        const memberStateStop = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/live/${setlistId}/state`, {
            headers: { 'x-test-auth': 'member' },
            body: { active: false }
        });
        assert.equal(memberStateStop.status, 403);

        const memberHijack = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/live/${setlistId}/state`, {
            headers: { 'x-test-auth': 'member' },
            body: { active: true, songTitle: 'Hijacked Song' }
        });
        assert.equal(memberHijack.status, 403);

        // Session must still be active and owned by Anna Creator
        const stillActive = await httpJson(h.baseUrl, 'GET', `/api/worship/v2/live/${setlistId}/state`, {
            headers: { 'x-test-auth': 'member' }
        });
        assert.equal(stillActive.json.active, true);
        assert.equal(stillActive.json.mdName, 'Anna Creator');
        assert.equal(stillActive.json.songTitle, 'Goodness of God');

        // 4. Creator stops session via POST /live/:setlistId/stop -> 200 + SSE active:false + cleared from /active
        const creatorStop = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/live/${setlistId}/stop`, {
            headers: { 'x-test-auth': 'creator' },
            body: {}
        });
        assert.equal(creatorStop.status, 200);
        assert.equal(creatorStop.json.success, true);
        assert.equal(creatorStop.json.stoppedBy, 'Anna Creator');

        const stopEv = await followerSse.waitFor((ev) => ev.event === 'state' && ev.data && ev.data.active === false && ev.data.stoppedBy === 'Anna Creator');
        assert.equal(stopEv.data.active, false);

        const afterCreatorStop = await httpJson(h.baseUrl, 'GET', '/api/worship/v2/live/active', {
            headers: { 'x-test-auth': 'creator' }
        });
        assert.equal(afterCreatorStop.json.sessions.length, 0);

        // 5. Creator restarts Live MD -> Super User / Admin overrides and stops it cleanly
        const restartRes = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/live/${setlistId}/state`, {
            headers: { 'x-test-auth': 'creator' },
            body: { songIndex: 0, songId: 8, songTitle: 'Way Maker' }
        });
        assert.equal(restartRes.status, 200);

        const adminStop = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/live/${setlistId}/stop`, {
            headers: { 'x-test-auth': 'admin' },
            body: {}
        });
        assert.equal(adminStop.status, 200);
        assert.equal(adminStop.json.stoppedBy, 'Carla Admin');

        const adminStopEv = await followerSse.waitFor((ev) => ev.event === 'state' && ev.data && ev.data.active === false && ev.data.stoppedBy === 'Carla Admin');
        assert.equal(adminStopEv.data.active, false);

        const afterAdminStop = await httpJson(h.baseUrl, 'GET', '/api/worship/v2/live/active', {
            headers: { 'x-test-auth': 'admin' }
        });
        assert.equal(afterAdminStop.json.sessions.length, 0);

        // 6. Admin account without youthId starts & stops own session via userId/username identity match
        const noYouthStart = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/live/${setlistId}/state`, {
            headers: { 'x-test-auth': 'admin-no-youth' },
            body: { songTitle: 'Admin Session' }
        });
        assert.equal(noYouthStart.status, 200);
        assert.equal(noYouthStart.json.state.isCreator, true);
        const noYouthStop = await httpJson(h.baseUrl, 'POST', `/api/worship/v2/live/${setlistId}/stop`, {
            headers: { 'x-test-auth': 'admin-no-youth' },
            body: {}
        });
        assert.equal(noYouthStop.status, 200);
    } finally {
        if (followerSse) followerSse.close();
        await h.cleanup();
    }
});

test('v253 (2): Compact Setlist cards, Details modal live refresh, single-row filter & pagination (default 5, max 20)', async () => {
    const worshipJs = await fsp.readFile(path.join(ROOT, 'public', 'js', 'v3-worship.js'), 'utf8');

    const makeClassList = () => {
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
    };

    const setlistsBox = { innerHTML: '' };
    const pagBar = { style: { display: 'none' } };
    const sumEl = { innerText: '' };
    const pageEl = { innerText: '' };
    const prevBtn = { disabled: false };
    const nextBtn = { disabled: false };
    const sizeSel = { value: '5' };
    const filterSel = { value: 'upcoming' };
    const searchInput = { value: '' };
    const detailModal = { classList: makeClassList() };
    const detailBody = { innerHTML: '' };
    const liveBanner = { innerHTML: '', style: { display: 'none' } };

    const byId = {
        worshipSetlistsContainer: setlistsBox,
        wsLineupPaginationBar: pagBar,
        wsLineupPaginationSummary: sumEl,
        wsLineupPageIndicator: pageEl,
        wsLineupPrevPageBtn: prevBtn,
        wsLineupNextPageBtn: nextBtn,
        wsLineupPageSizeSelect: sizeSel,
        wsLineupFilterSelect: filterSel,
        wsLineupSearch: searchInput,
        worshipSetlistDetailModal: detailModal,
        wsSetlistDetailBody: detailBody,
        wsLiveMdBanner: liveBanner
    };

    const sandbox = {
        window: { addEventListener() {}, innerWidth: 390 },
        document: {
            addEventListener() {},
            getElementById: (id) => byId[id] || null,
            querySelectorAll: () => []
        },
        localStorage: { getItem: () => null, setItem() {} },
        navigator: { onLine: true },
        console
    };
    vm.createContext(sandbox);
    vm.runInContext(worshipJs, sandbox);
    const W = sandbox.window.V3Worship;

    // Seed 12 upcoming setlists
    const seededSetlists = [];
    for (let i = 1; i <= 12; i += 1) {
        seededSetlists.push({
            id: i,
            name: `Service ${i}`,
            category: i % 3 === 0 ? 'Hataw' : 'Worship / GIG',
            scheduled_date: `2027-02-${String(i).padStart(2, '0')}`,
            service_time: '09:00',
            venue: 'FOG Sanctuary',
            songs: [{ mapping_id: i * 10, song_id: 1, title: 'Song A', song_key: 'G' }],
            assignments: [{ id: i * 100, youth_id: 1, member_name: 'Anna', role_group: 'Vocals', role_name: 'Worship Leader', status: 'Pending' }],
            comments: [{ id: i * 1000, youth_id: 1, author_name: 'Anna', comment: 'Practice at 8am', created_at: '2027-01-15 08:00' }]
        });
    }
    W._data = {
        songs: [{ id: 1, title: 'Song A', song_key: 'G' }],
        setlists: seededSetlists,
        teamDirectory: [],
        blockouts: [],
        myBlockouts: [],
        myInvites: [],
        canDelete: true,
        currentYouthId: 1,
        manilaNow: '2027-01-15 09:00:00'
    };
    W._loaded = true;

    // 1. Default page size = 5, compact summary cards ONLY (no inline song rows / comments)
    assert.equal(W._lineupPageSize, 5);
    W.renderLineups();
    const cardMatches = setlistsBox.innerHTML.match(/class="ws-compact-card/g) || [];
    assert.equal(cardMatches.length, 5, 'Default page must render exactly 5 compact cards');
    assert.equal(setlistsBox.innerHTML.includes('ws-setlist-song-row'), false, 'Compact list must NOT dump inline song rows');
    assert.equal(setlistsBox.innerHTML.includes('ws-comment-item'), false, 'Compact list must NOT dump inline comments');
    assert.equal(setlistsBox.innerHTML.includes('ws-pending-dot'), true, 'Compact card must show Pending indicator for user pending invite');
    assert.equal(sumEl.innerText, 'Showing 1\u20135 of 12');
    assert.equal(pageEl.innerText, 'Page 1 of 3');
    assert.equal(prevBtn.disabled, true);
    assert.equal(nextBtn.disabled, false);

    // 2. Pagination next page & page size cap (max 20)
    W.shiftLineupPage(1);
    assert.equal(sumEl.innerText, 'Showing 6\u201310 of 12');
    assert.equal(pageEl.innerText, 'Page 2 of 3');

    W.setLineupPageSize('10');
    assert.equal(W._lineupPage, 1);
    assert.equal(sumEl.innerText, 'Showing 1\u201310 of 12');
    assert.equal(pageEl.innerText, 'Page 1 of 2');

    W.setLineupPageSize('50');
    assert.equal(W._lineupPageSize, 20, 'Page size must be capped at 20');
    assert.equal(sumEl.innerText, 'Showing 1\u201312 of 12');

    // 3. Single-row filter dropdown resets page to 1
    W.setLineupPageSize('5');
    W.shiftLineupPage(1);
    W.setLineupFilter('Hataw');
    assert.equal(W._lineupPage, 1);
    assert.equal(sumEl.innerText, 'Showing 1\u20134 of 4');

    // 4. Open Setlist Details modal -> shows full Song Setlist, Assigned Team, and Rehearsal Notes + live refresh
    W.openSetlistDetailModal(3);
    assert.equal(detailModal.classList.contains('active'), true);
    assert.ok(detailBody.innerHTML.includes('Service 3'));
    assert.ok(detailBody.innerHTML.includes('ws-setlist-song-row'), 'Detail modal must render full Song Setlist rows');
    assert.ok(detailBody.innerHTML.includes('ws-assignment-row'), 'Detail modal must render full Assigned Team roster');
    assert.ok(detailBody.innerHTML.includes('ws-comment-item'), 'Detail modal must render Rehearsal Notes');

    // Live refresh updates open modal in place, and closes cleanly if deleted
    W._data.setlists[2].name = 'Service 3 Updated';
    W.afterDataLoaded();
    assert.equal(detailModal.classList.contains('active'), true);
    assert.ok(detailBody.innerHTML.includes('Service 3 Updated'));

    W._data.setlists = W._data.setlists.filter((x) => x.id !== 3);
    W.afterDataLoaded();
    assert.equal(detailModal.classList.contains('active'), false, 'Detail modal must close cleanly when setlist is deleted');

    // 5. Live MD banner renders RBAC-aware buttons (Creator vs Admin vs Regular member)
    W._live.activeSessions = [{ setlistId: 1, setlistName: 'GiG', mdName: 'Anna', viewerCount: 3, isCreator: true, canStop: true }];
    W.renderLiveMdBanner();
    assert.ok(liveBanner.innerHTML.includes('data-action="resume-live-md"'), 'Creator banner must show Resume as MD');
    assert.ok(liveBanner.innerHTML.includes('data-action="stop-live-md"'), 'Creator banner must show Stop Live MD');

    W._live.activeSessions = [{ setlistId: 1, setlistName: 'GiG', mdName: 'Anna', viewerCount: 3, isCreator: false, canStop: true }];
    W.renderLiveMdBanner();
    assert.ok(liveBanner.innerHTML.includes('data-action="join-live-md"'), 'Admin banner must show Join Live');
    assert.ok(liveBanner.innerHTML.includes('data-action="stop-live-md"'), 'Admin banner must show Stop Live MD');

    W._live.activeSessions = [{ setlistId: 1, setlistName: 'GiG', mdName: 'Anna', viewerCount: 3, isCreator: false, canStop: false }];
    W.renderLiveMdBanner();
    assert.ok(liveBanner.innerHTML.includes('data-action="join-live-md"'), 'Regular member banner must show Join Live');
    assert.equal(liveBanner.innerHTML.includes('data-action="stop-live-md"'), false, 'Regular member banner must NOT show Stop Live MD');
});

test('v253 (3): Tap-to-Sync recording (Stamp, Undo, Click-line, Restart), exact line-by-line highlighting inside same section, & collapsible 1-4-5 view switcher', async () => {
    const worshipJs = await fsp.readFile(path.join(ROOT, 'public', 'js', 'v3-worship.js'), 'utf8');

    const makeClassList = () => {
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
    };

    const lineNodes = new Map();
    for (const [idx, top] of [[1, 120], [2, 210], [3, 300]]) {
        lineNodes.set(idx, { lineIdx: idx, offsetTop: top, classList: makeClassList() });
    }
    const scrollCalls = [];
    const sheetEl = {
        innerHTML: '',
        style: {},
        clientHeight: 500,
        scrollTop: 0,
        classList: makeClassList(),
        scrollTo: (opts) => scrollCalls.push(opts),
        querySelectorAll: () => Array.from(lineNodes.values()),
        querySelector: (sel) => {
            const m = sel.match(/data-line-idx="(\d+)"/);
            return m ? (lineNodes.get(Number(m[1])) || null) : null;
        }
    };
    const tapBar = { style: { display: 'none' } };
    const tapClock = { innerText: '0:00.0' };
    const tapStatus = { innerText: '' };
    const switcherEl = { classList: makeClassList() };
    const expandBtn = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
    const viewChords = { classList: makeClassList() };
    const viewNashville = { classList: makeClassList() };
    const viewLyrics = { classList: makeClassList() };

    let mockPlayhead = 4.2;
    let regionChangeCb = null;
    const byId = {
        wsStudioChordSheet: sheetEl,
        wsTapSyncBar: tapBar,
        wsTapSyncClock: tapClock,
        wsSyncRecorderStatus: tapStatus,
        wsStageViewSwitcher: switcherEl,
        wsViewExpandBtn: expandBtn,
        wsViewChordsBtn: viewChords,
        wsViewNashvilleBtn: viewNashville,
        wsViewLyricsBtn: viewLyrics
    };

    const sandbox = {
        window: {
            addEventListener() {},
            innerWidth: 390,
            WorshipAudioEngine: {
                getState: () => ({ currentTime: mockPlayhead, duration: 180, isPlaying: true, stemState: {} }),
                seek: (t) => { mockPlayhead = t; },
                setCallbacks: (cbs) => { regionChangeCb = cbs.onRegionChange; }
            }
        },
        document: {
            addEventListener() {},
            getElementById: (id) => byId[id] || null,
            querySelectorAll: () => []
        },
        localStorage: { getItem: () => null, setItem() {} },
        navigator: { onLine: true },
        console
    };
    vm.createContext(sandbox);
    vm.runInContext(worshipJs, sandbox);
    const W = sandbox.window.V3Worship;

    // 1. Collapsible 1-4-5 view switcher starts collapsed, expands on toggle or when selecting nashville
    assert.equal(W._studio.viewExpanded, false);
    W.toggleViewSwitcherExpand();
    assert.equal(W._studio.viewExpanded, true);
    assert.equal(switcherEl.classList.contains('is-expanded'), true);
    assert.equal(expandBtn.attrs['aria-expanded'], 'true');
    W.toggleViewSwitcherExpand(false);
    assert.equal(switcherEl.classList.contains('is-expanded'), false);
    W._studio.song = {
        id: 11,
        title: 'Goodness of God',
        song_key: 'G',
        chordpro: '{comment: Verse 1}\n[G]Line one of verse\n[C]Line two of verse\n[D]Line three of verse'
    };
    W.setStudioView('nashville');
    assert.equal(switcherEl.classList.contains('is-expanded'), true, 'Selecting 1-4-5 must automatically expand switcher');

    // 2. Tap-to-Sync 1-pass recording: Stamp -> Stamp -> Undo -> Click specific line -> Restart
    W.toggleSyncRecorder();
    assert.equal(W._studio.syncRecording, true);
    assert.equal(tapBar.style.display, 'block');
    assert.deepEqual(Array.from(W._studio.syncableLineIndices), [1, 2, 3]);

    mockPlayhead = 5.0;
    W.stampNextSyncLine();
    mockPlayhead = 12.5;
    W.stampNextSyncLine();
    assert.equal(W._studio.syncDraftTimings.length, 2);
    assert.equal(W._studio.syncDraftTimings[1].lineIdx, 2);
    assert.equal(W._studio.syncDraftTimings[1].time, 12.5);

    W.undoLastSyncLine();
    assert.equal(W._studio.syncDraftTimings.length, 1);
    assert.equal(W._studio.syncNextCursor, 1);

    mockPlayhead = 20.0;
    W.stampSpecificSyncLine(3);
    assert.equal(W._studio.syncDraftTimings.find((x) => x.lineIdx === 3).time, 20.0);

    W.restartSyncRecording();
    assert.equal(W._studio.syncDraftTimings.length, 0);
    assert.equal(mockPlayhead, 0);

    // 3. Exact line-by-line synced playback across 3 lines inside the SAME section (Verse 1)
    W._studio.syncRecording = false;
    W._studio.syncTimings = [
        { lineIdx: 1, time: 5.0 },
        { lineIdx: 2, time: 12.0 },
        { lineIdx: 3, time: 20.0 }
    ];
    W._studio.syncOffset = 0.5;
    W._studio.activeSyncLineIdx = -1;
    scrollCalls.length = 0;

    // At currentTime = 11.6 + offset 0.5 = 12.1 -> must highlight line 2 (NOT line 1)
    const matched2 = W.syncActiveLineToTime(11.6);
    assert.equal(matched2, 2);
    assert.equal(lineNodes.get(2).classList.contains('active-line'), true);
    assert.equal(lineNodes.get(2).classList.contains('is-active-sync'), true);
    assert.equal(lineNodes.get(1).classList.contains('active-line'), false);
    assert.equal(scrollCalls.length, 1);

    // At currentTime = 19.6 + offset 0.5 = 20.1 -> must advance to line 3 inside the SAME section
    const matched3 = W.syncActiveLineToTime(19.6);
    assert.equal(matched3, 3);
    assert.equal(lineNodes.get(3).classList.contains('active-line'), true);
    assert.equal(lineNodes.get(2).classList.contains('active-line'), false);

    // 4. Region change must NEVER override line-by-line scroll when song has syncTimings
    W.bindAudioCallbacks();
    let sectionScrollCalled = false;
    W.scrollToSectionByNameOrIdx = () => { sectionScrollCalled = true; };
    regionChangeCb({ activeRegionIdx: 0, armedRegionIdx: -1, activeRegion: { name: 'Verse 1' } });
    assert.equal(sectionScrollCalled, false, 'onRegionChange must not override line-by-line scroll when syncTimings exist');
});

test('v253 (4): HTML/CSS mobile polish, Tap-to-Sync DOM, zero inline onclick, zero ??, v189 CSS, FOG branding & SW precache parity', async () => {
    const [swSrc, indexHtml, worshipJs, worshipCss, audioJs, routeJs] = await Promise.all([
        fsp.readFile(path.join(ROOT, 'public', 'sw.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'index.html'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'js', 'v3-worship.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'css', 'v3-styles.css'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'public', 'js', 'worship-audio-engine.js'), 'utf8'),
        fsp.readFile(path.join(ROOT, 'routes', 'worship-hub-v2.js'), 'utf8')
    ]);

    // 1. Required V2.5 DOM IDs in index.html
    for (const id of [
        'wsLiveBannerContainer',
        'wsLiveMdBanner',
        'wsLineupSearch',
        'wsLineupFilterSelect',
        'wsLineupPaginationBar',
        'wsLineupPageSizeSelect',
        'worshipSetlistDetailModal',
        'wsSetlistDetailBody',
        'wsStageViewSwitcher',
        'wsViewChordsBtn',
        'wsViewNashvilleBtn',
        'wsViewLyricsBtn',
        'wsViewExpandBtn',
        'wsTopbarTapSyncBtn',
        'wsMixerTapSyncBtn',
        'wsTapSyncBar',
        'wsSyncRecorderBar',
        'wsTapSyncClock',
        'wsTapSyncStampBtn',
        'wsTapSyncUndoBtn',
        'wsTapSyncRestartBtn',
        'wsTapSyncSaveBtn'
    ]) {
        assert.ok(indexHtml.includes(`id="${id}"`), `index.html must contain #${id}`);
    }

    // 2. Mobile CSS polish checks
    assert.ok(worshipCss.includes('.ws-stage-view-pills:not(.is-expanded) .ws-view-nashville'), 'CSS must collapse 1-4-5 by default');
    assert.ok(worshipCss.includes('safe-area-inset-bottom'), 'CSS must lift bottom playbar with safe-area-inset-bottom');
    assert.ok(worshipCss.includes('justify-content: center'), 'CSS must center-align mobile bottom playbar controls');
    assert.ok(worshipCss.includes('.ws-chord-line.active-line'), 'CSS must style .active-line synced lyric highlight');
    assert.equal(worshipCss.includes('.eh-dock'), false, 'v3-styles.css must preserve v189 CSS rule');

    // 3. Official FOG /img/logo.png preserved in BOTH #worshipTab and #worshipStudioModal
    const tabHtml = indexHtml.slice(indexHtml.indexOf('<div id="worshipTab"'), indexHtml.indexOf('<div id="ministriesTab"'));
    const studioHtml = indexHtml.slice(indexHtml.indexOf('<div id="worshipStudioModal"'), indexHtml.indexOf('<!-- FLOATING MINI PLAYER FALLBACK -->'));
    assert.ok(tabHtml.includes('src="/img/logo.png"'));
    assert.ok(studioHtml.includes('src="/img/logo.png"'));

    // 4. Zero inline dynamic event handlers in v3-worship.js & zero broken ?? across Worship Hub files
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(worshipJs), false, 'v3-worship.js must have zero inline handlers');
    for (const [name, src] of [
        ['v3-worship.js', worshipJs],
        ['v3-styles.css', worshipCss],
        ['worship-audio-engine.js', audioJs],
        ['routes/worship-hub-v2.js', routeJs]
    ]) {
        assert.equal(/\?\?/.test(src), false, `${name} must not contain ?? sequences`);
    }

    // 5. SW v252 precache parity preserved (never bumped by agent)
    assert.ok(swSrc.includes("const CACHE_NAME = 'fog-portal-v256'"));
    assert.ok(indexHtml.includes('/js/v3-worship.js?v=256') && indexHtml.includes('/css/v3-styles.css?v=256'));
});
