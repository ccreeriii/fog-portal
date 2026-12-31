'use strict';

/**
 * FOG Portal v217 — Cinematic 3D Build-Showcase Camera, Non-Blocking Assembly Finale,
 * Family Feud–Style "Community Pulse" Survey Game (SQLite Table #31, Live Ranking API,
 * History & Leaderboard Tab) & fog-portal-v240 Parity
 * test/v217-build-showcase-and-family-feud-pulse.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const express = require('express');
const sqlite3 = require('sqlite3');

const ROOT = path.resolve(__dirname, '..');
const { initEmberHavenSchema } = require(path.join(ROOT, 'lib', 'ember-haven-schema'));
const { initKoinoniaSchema } = require(path.join(ROOT, 'lib', 'koinonia-schema'));
const { createGuestSession, mergeGuestIntoMember } = require(path.join(ROOT, 'lib', 'koinonia-guest'));
const { mountKoinoniaPublicRoutes } = require(path.join(ROOT, 'routes', 'koinonia-public'));
const catalog = require(path.join(ROOT, 'lib', 'koinonia-season-catalog'));
const { FAQ_ASSET_VERSION } = require(path.join(ROOT, 'lib', 'help-faq'));

const dbRun = (db, sql, p = []) => new Promise((res, rej) => db.run(sql, p, function (e) { e ? rej(e) : res({ lastID: this.lastID, changes: this.changes }); }));
const dbGet = (db, sql, p = []) => new Promise((res, rej) => db.get(sql, p, (e, r) => (e ? rej(e) : res(r || null))));
const dbAll = (db, sql, p = []) => new Promise((res, rej) => db.all(sql, p, (e, r) => (e ? rej(e) : res(r || []))));

function createRichMockThree() {
    let disposedGeos = 0;
    let disposedMats = 0;
    let disposedTexs = 0;

    function mkVec(x = 0, y = 0, z = 0) {
        return {
            x, y, z,
            set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; return this; },
            setScalar(s) { this.x = s; this.y = s; this.z = s; return this; },
            copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; },
            clone() { return mkVec(this.x, this.y, this.z); }
        };
    }
    function mkObj() {
        return {
            children: [],
            visible: true,
            position: mkVec(),
            rotation: {
                x: 0, y: 0, z: 0,
                set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; return this; },
                copy(r) { this.x = r.x; this.y = r.y; this.z = r.z; return this; }
            },
            scale: mkVec(1, 1, 1),
            userData: {},
            matrix: {},
            lookAt(lx, ly, lz) { this._lastLookAt = { x: lx, y: ly, z: lz }; },
            updateMatrix() {},
            add(...kids) { for (const c of kids) if (c) this.children.push(c); return this; },
            remove(c) { this.children = this.children.filter((x) => x !== c); },
            traverse(fn) { fn(this); for (const c of this.children) if (c && c.traverse) c.traverse(fn); }
        };
    }
    function mkGeo(kind) {
        const attrs = {};
        return {
            type: kind || 'BufferGeometry',
            attributes: attrs,
            userData: {},
            setAttribute(k, v) { attrs[k] = v; return this; },
            getAttribute(k) { return attrs[k]; },
            rotateX() {},
            computeVertexNormals() {},
            dispose() { disposedGeos += 1; }
        };
    }
    function mkMat(opts = {}) {
        return {
            ...opts,
            color: { hex: opts.color || 0xffffff, setHex(h) { this.hex = h; }, set(h) { this.hex = h; } },
            emissive: { hex: opts.emissive || 0x000000, setHex(h) { this.hex = h; }, set(h) { this.hex = h; } },
            dispose() { disposedMats += 1; }
        };
    }
    function mkAttr(arr, itemSize) {
        return { array: arr, itemSize: itemSize || 3, count: arr ? Math.floor(arr.length / (itemSize || 3)) : 0, needsUpdate: false };
    }
    const base = {
        Scene: function () { const s = mkObj(); s.fog = null; s.background = null; return s; },
        Group: function () { return mkObj(); },
        Mesh: function (g, m) { const o = mkObj(); o.isMesh = true; o.geometry = g; o.material = m; return o; },
        Points: function (g, m) { const o = mkObj(); o.geometry = g; o.material = m; return o; },
        Sprite: function (m) { const o = mkObj(); o.material = m; return o; },
        InstancedMesh: function (g, m, n) {
            const o = mkObj();
            o.geometry = g;
            o.material = m;
            o.count = n;
            o.isInstancedMesh = true;
            o.setMatrixAt = () => {};
            o.instanceMatrix = { needsUpdate: false };
            return o;
        },
        Object3D: function () { return mkObj(); },
        PerspectiveCamera: function (fov, aspect) {
            const c = mkObj();
            c.fov = fov || 46;
            c.aspect = aspect || 1;
            c.updateProjectionMatrix = () => {};
            return c;
        },
        HemisphereLight: function (s, g, i) { const l = mkObj(); l.intensity = i; return l; },
        DirectionalLight: function (c, i) { const l = mkObj(); l.intensity = i; l.shadow = { mapSize: {}, camera: {} }; return l; },
        PointLight: function (c, i, d) { const l = mkObj(); l.intensity = i; l.distance = d; return l; },
        BufferAttribute: mkAttr,
        Float32BufferAttribute: mkAttr,
        FogExp2: function (c, d) { this.color = c; this.density = d; },
        Color: function (c) { this.hex = c; this.setHex = (h) => { this.hex = h; return this; }; },
        Vector3: function (x, y, z) { return mkVec(x, y, z); },
        Quaternion: function () { return { x: 0, y: 0, z: 0, w: 1 }; },
        CanvasTexture: function (canvas) {
            return {
                canvas,
                wrapS: null,
                wrapT: null,
                repeat: { x: 1, y: 1, set(rx, ry) { this.x = rx; this.y = ry; } },
                offset: { x: 0, y: 0 },
                anisotropy: 1,
                needsUpdate: false,
                disposed: false,
                dispose() { this.disposed = true; disposedTexs += 1; }
            };
        },
        RepeatWrapping: 1000,
        SRGBColorSpace: 'srgb',
        ACESFilmicToneMapping: 4,
        DoubleSide: 2,
        BackSide: 1,
        MathUtils: { clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)) }
    };
    const THREE = new Proxy(base, {
        get(target, prop) {
            if (prop in target) return target[prop];
            if (typeof prop === 'string') {
                if (prop.endsWith('Geometry')) return function () { return mkGeo(prop); };
                if (prop.endsWith('Material')) return function (o) { return mkMat(o); };
                if (/^[A-Z]/.test(prop)) return function () { return mkObj(); };
            }
            return undefined;
        }
    });
    return {
        THREE,
        stats: () => ({ disposedGeos, disposedMats, disposedTexs })
    };
}

function createMockOverlay() {
    const mkClassList = () => ({ add() {}, remove() {}, toggle() {}, contains: () => false });
    const mkEl = (hidden = true) => ({
        hidden,
        innerHTML: '',
        textContent: '',
        classList: mkClassList(),
        style: {},
        querySelector: () => null,
        querySelectorAll: () => []
    });
    const modalSlot = mkEl(true);
    const showcaseBanner = mkEl(true);
    const finaleDock = mkEl(true);
    const finishPill = mkEl(true);
    const buildChip = mkEl(false);
    const crewChip = mkEl(true);
    const toast = mkEl(true);
    const overlayEl = {
        hidden: false,
        innerHTML: '',
        textContent: '',
        classList: mkClassList(),
        style: {},
        querySelector: (sel) => {
            const s = String(sel || '');
            if (s.includes('data-kdb-modal-slot')) return modalSlot;
            if (s.includes('data-kdb-build-showcase')) return showcaseBanner;
            if (s.includes('data-kdb-finale-dock')) return finaleDock;
            if (s.includes('data-kdb-finish-pill')) return finishPill;
            if (s.includes('data-kdb-build-chip')) return buildChip;
            if (s.includes('data-kdb-crew-chip')) return crewChip;
            if (s.includes('data-kdb-toast')) return toast;
            return null;
        },
        querySelectorAll: () => [],
        addEventListener() {},
        removeEventListener() {},
        remove() {}
    };
    return { overlayEl, modalSlot, showcaseBanner, finaleDock, finishPill, buildChip, crewChip, toast };
}

function stripEsm(src) {
    return src
        .replace(/^\s*import\s+[\s\S]*?;\s*$/gm, '')
        .replace(/^\s*export\s+default\s+[\s\S]*?;\s*$/gm, '')
        .replace(/^\s*export\s+\{[\s\S]*?\};\s*$/gm, '')
        .replace(/\bexport\s+(?=(?:async\s+)?function|const|let|var|class)/g, '');
}

function loadV217Modules(threeMock) {
    const pbrSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public/js/koinonia-visual-pbr.js'), 'utf8').replace(/\r\n/g, '\n'));
    const rigSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public/js/koinonia-main-map-rig.js'), 'utf8').replace(/\r\n/g, '\n'));
    const dbSrc = stripEsm(fs.readFileSync(path.join(ROOT, 'public/js/koinonia-dawnbreak-3d.js'), 'utf8').replace(/\r\n/g, '\n'));

    const winObj = {
        innerWidth: 390,
        innerHeight: 844,
        devicePixelRatio: 2,
        addEventListener() {},
        removeEventListener() {},
        location: { protocol: 'about:' }
    };
    const docObj = {
        hidden: false,
        activeElement: null,
        getElementById: () => null,
        addEventListener() {},
        removeEventListener() {},
        createElement: () => ({ style: {}, setAttribute() {}, addEventListener() {}, removeEventListener() {}, getContext: () => null })
    };

    const sandbox = {
        console, Math, Date, Intl, Number, String, Boolean, Array, Object, Set, Map, Float32Array, Uint16Array, parseInt, parseFloat, isFinite,
        performance: { now: () => Date.now() },
        setTimeout, clearTimeout, requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
        DEFAULT_THREE: threeMock.THREE,
        THREE: threeMock.THREE,
        buildScenicHorizonBackdrop: () => ({ update() {}, dispose() {} }),
        sampleOceanWaveHeight: () => 0,
        triggerControlFeedback: () => {},
        updateJoystickVisuals: () => {},
        window: winObj,
        document: docObj
    };
    sandbox.globalThis = sandbox;

    vm.createContext(sandbox);
    vm.runInContext(pbrSrc, sandbox, { filename: 'koinonia-visual-pbr.js' });
    vm.runInContext(rigSrc, sandbox, { filename: 'koinonia-main-map-rig.js' });
    vm.runInContext(dbSrc, sandbox, { filename: 'koinonia-dawnbreak-3d.js' });

    return {
        KoinoniaVisualPBR: sandbox.window.KoinoniaVisualPBR,
        KoinoniaDawnbreak3D: sandbox.window.KoinoniaDawnbreak3D,
        DawnbreakMissionEngine: sandbox.window.KoinoniaDawnbreak3D.DawnbreakMissionEngine
    };
}

test('v217 — Cinematic 3D Build-Showcase Camera, Non-Blocking Finale & Family Feud Community Pulse', async (t) => {
    await t.test('1. Real HTTP API & SQLite Schema (v217): 31 Tables, Auth/Input Gates, Hybrid Ranking, Multi-User Rank Flip, Summary, Incognito & Guest Merge', async () => {
        const db = new sqlite3.Database(':memory:');
        await dbRun(db, 'PRAGMA foreign_keys = ON');
        await dbRun(db, 'CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT, affiliation_type TEXT)');
        await dbRun(db, 'CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, event_date TEXT, time_start TEXT, venue TEXT, prereg_title TEXT, site_other TEXT)');
        await dbRun(db, 'CREATE TABLE small_groups (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)');
        await dbRun(db, 'CREATE TABLE attendance (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER, event_id INTEGER)');
        await dbRun(db, 'CREATE TABLE point_transactions (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER, points INTEGER, reason TEXT)');
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);

        // 1a. Verify exact 31 koinonia_* tables including table #31 koinonia_dawnbreak_pulse_answers
        const tables = await dbAll(db, "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%' ORDER BY name ASC");
        const tableNames = tables.map((r) => r.name);
        assert.equal(tableNames.length, 31, `Expected exactly 31 koinonia_* tables, found ${tableNames.length}: ${tableNames.join(', ')}`);
        assert.ok(tableNames.includes('koinonia_dawnbreak_pulse_answers'), 'Table #31 koinonia_dawnbreak_pulse_answers must exist');

        // Seed 3 members (Alice visible, Bob visible, Secret Sam incognito)
        const m1 = (await dbRun(db, `INSERT INTO youth (name, email, affiliation_type) VALUES ('Alice Santos', 'alice@example.com', 'member')`)).lastID;
        const m2 = (await dbRun(db, `INSERT INTO youth (name, email, affiliation_type) VALUES ('Bob Reyes', 'bob@example.com', 'member')`)).lastID;
        const m3 = (await dbRun(db, `INSERT INTO youth (name, email, affiliation_type) VALUES ('Secret Sam', 'sam@example.com', 'member')`)).lastID;
        await dbRun(db, `INSERT INTO koinonia_preferences (youth_id, incognito_mode, koinonia_alias) VALUES (?, 0, 'Alice')`, [m1]);
        await dbRun(db, `INSERT INTO koinonia_preferences (youth_id, incognito_mode, koinonia_alias) VALUES (?, 0, 'Bobby')`, [m2]);
        await dbRun(db, `INSERT INTO koinonia_preferences (youth_id, incognito_mode, koinonia_alias) VALUES (?, 1, 'Hidden')`, [m3]);

        // Mount Express app with real public routes
        const app = express();
        app.use(express.json());
        const loadOptionalAuthorizationContext = async (req) => {
            const rawId = req.headers['x-test-member-id'];
            if (!rawId) return null;
            const yId = Number(rawId);
            const row = await dbGet(db, 'SELECT * FROM youth WHERE id = ?', [yId]);
            if (!row) return null;
            return { userId: yId, youthId: yId, username: row.name, member: row, permissions: [] };
        };
        mountKoinoniaPublicRoutes(app, {
            db,
            requireAuth: (_req, _res, next) => next(),
            loadOptionalAuthorizationContext
        });

        const server = await new Promise((resolve) => {
            const s = app.listen(0, '127.0.0.1', () => resolve(s));
        });
        const port = server.address().port;
        const baseUrl = `http://127.0.0.1:${port}`;

        try {
            // 1b. 401 unauth gate + Cache-Control: no-store
            const unauthAns = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/pulse/answer`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ day: 1, stepIndex: 0, choiceIndex: 1 })
            });
            assert.equal(unauthAns.status, 401);
            assert.ok(String(unauthAns.headers.get('cache-control') || '').includes('no-store'));

            const unauthSum = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/pulse/summary`);
            assert.equal(unauthSum.status, 401);
            assert.ok(String(unauthSum.headers.get('cache-control') || '').includes('no-store'));

            // 1c. 400 validation on invalid choiceIndex & free-text injection
            const badChoice = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/pulse/answer`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-test-member-id': String(m1) },
                body: JSON.stringify({ day: 1, stepIndex: 0, choiceIndex: 4 })
            });
            assert.equal(badChoice.status, 400);

            const badFreeText = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/pulse/answer`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-test-member-id': String(m1) },
                body: JSON.stringify({ day: 1, stepIndex: 0, choiceIndex: 1, note: 'Do not store PII!' })
            });
            assert.equal(badFreeText.status, 400);

            const badExtraKey = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/pulse/answer`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-test-member-id': String(m1) },
                body: JSON.stringify({ day: 1, stepIndex: 0, choiceIndex: 1, answerText: 'sneaky' })
            });
            assert.equal(badExtraKey.status, 400);

            // 1d. Hybrid Community Ranking & deterministic #1 rotation (Day 1 Step 0 baseline=[12,42,28,18] -> slot 1 is #1 = 50 pts!)
            const d1s0Base = catalog.computePulseBaselineCounts(1, 0);
            assert.deepEqual(d1s0Base, [12, 42, 28, 18], 'Day 1 Step 0 baseline must rotate so slot 0 is NOT always #1');

            const ans1Res = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/pulse/answer`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-test-member-id': String(m1) },
                body: JSON.stringify({ day: 1, stepIndex: 0, choiceIndex: 1 })
            });
            assert.equal(ans1Res.status, 200);
            const ans1 = await ans1Res.json();
            assert.equal(ans1.ok, true);
            assert.equal(ans1.alreadyAnswered, false);
            assert.equal(ans1.rankMatched, 1);
            assert.equal(ans1.pointsEarned, 50);
            assert.equal(ans1.totalVotes, 101);
            assert.equal(ans1.board.length, 4);
            assert.deepEqual(ans1.board.map((b) => b.points), [50, 30, 20, 10]);
            assert.equal(ans1.board[0].isPlayerPick, true);

            // Idempotent repeat does NOT double-award or insert duplicate row
            const ans1RepeatRes = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/pulse/answer`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-test-member-id': String(m1) },
                body: JSON.stringify({ day: 1, stepIndex: 0, choiceIndex: 3 })
            });
            const ans1Repeat = await ans1RepeatRes.json();
            assert.equal(ans1Repeat.alreadyAnswered, true);
            assert.equal(ans1Repeat.choiceIndex, 1, 'Idempotent replay must preserve original answer');
            assert.equal(ans1Repeat.pointsEarned, 50);
            const m1RowCount = await dbGet(db, 'SELECT COUNT(*) AS cnt FROM koinonia_dawnbreak_pulse_answers WHERE youth_id = ?', [m1]);
            assert.equal(Number(m1RowCount.cnt), 1);

            // 1e. Multi-user live votes shift live percentages & flip rank (#2 -> #1) on Day 2 Step 0!
            // Day 2 Step 0 baseline: shift = (6 + 0) % 4 = 2 -> [18, 12, 42, 28] (slot 2 = #1 @ 42, slot 3 = #2 @ 28)
            // Seed 16 guest voters picking slot 3 (28 + 16 = 44 > 42), then Bob picks slot 3 -> Bob wins #1 (50 pts)!
            for (let g = 0; g < 16; g += 1) {
                const gs = await createGuestSession(db, { displayName: `Voter${g}`, avatar: { robeColor: 'sky-blue' } });
                assert.equal(gs.ok, true);
                await dbRun(
                    db,
                    `INSERT INTO koinonia_dawnbreak_pulse_answers (
                        season_slug, actor_type, youth_id, guest_id, day_num, step_index,
                        choice_index, rank_matched, points_earned, answered_at
                     ) VALUES ('jan-2027-dawnbreak', 'guest', NULL, ?, 2, 0, 3, 2, 30, '2027-01-02 09:00:00')`,
                    [gs.guest.id]
                );
            }
            const bobFlipRes = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/pulse/answer`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-test-member-id': String(m2) },
                body: JSON.stringify({ day: 2, stepIndex: 0, choiceIndex: 3 })
            });
            const bobFlip = await bobFlipRes.json();
            assert.equal(bobFlip.ok, true);
            assert.equal(bobFlip.rankMatched, 1, '16+ live votes on former #2 option must flip it to #1!');
            assert.equal(bobFlip.pointsEarned, 50);
            assert.equal(bobFlip.board[0].choiceIndex, 3);
            assert.equal(bobFlip.board[0].votes, 28 + 17);

            // Incognito member Sam answers multiple questions with 50 pts each — must NOT appear on public leaderboard!
            for (const stepIdx of [0, 1, 2]) {
                const base = catalog.computePulseBaselineCounts(8, stepIdx);
                const topSlot = base.indexOf(42);
                const r = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/pulse/answer`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-test-member-id': String(m3) },
                    body: JSON.stringify({ day: 8, stepIndex: stepIdx, choiceIndex: topSlot })
                });
                assert.equal(r.status, 200);
            }

            // Alice also answers a Week 2 (Day 8) & Week 4 (Day 22) question so weekly summaries populate cleanly
            await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/pulse/answer`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-test-member-id': String(m1) },
                body: JSON.stringify({ day: 8, stepIndex: 0, choiceIndex: 0 })
            });
            await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/pulse/answer`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-test-member-id': String(m1) },
                body: JSON.stringify({ day: 22, stepIndex: 1, choiceIndex: 0 })
            });

            // 1f. GET /pulse/summary: Daily History, 4 Weekly Summaries, 30-Day Grand Summary & Incognito-Safe Leaderboard
            const sumRes = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/pulse/summary`, {
                headers: { 'x-test-member-id': String(m1) }
            });
            assert.equal(sumRes.status, 200);
            const sum = await sumRes.json();
            assert.equal(sum.ok, true);
            assert.equal(sum.weeklySummaries.length, 4, 'Must return exactly 4 weekly summaries');
            assert.equal(sum.weeklySummaries[0].dayStart, 1);
            assert.equal(sum.weeklySummaries[0].dayEnd, 7);
            assert.equal(sum.weeklySummaries[0].daysAnswered, 1);
            assert.equal(sum.weeklySummaries[1].dayStart, 8);
            assert.equal(sum.weeklySummaries[1].dayEnd, 14);
            assert.equal(sum.weeklySummaries[1].daysAnswered, 1);
            assert.equal(sum.weeklySummaries[3].dayStart, 22);
            assert.equal(sum.weeklySummaries[3].dayEnd, 30);
            assert.equal(sum.weeklySummaries[3].daysAnswered, 1);
            assert.equal(sum.grandSummary.daysAnswered, 3);
            assert.equal(sum.grandSummary.answersCount, 3);
            assert.equal(sum.grandSummary.maxPoints, 4500);
            assert.equal(sum.dailyHistory.length, 3);
            assert.ok(sum.dailyHistory[0].steps[0].question.length > 10, 'Daily history must include question text');
            assert.ok(sum.dailyHistory[0].steps[0].choiceLabel.length > 3, 'Daily history must include chosen label');
            assert.ok(sum.leaderboard.length <= 15 && sum.leaderboard.length >= 2);
            assert.equal(sum.leaderboard.some((e) => e.displayName === 'Hidden' || e.displayName === 'Secret'), false, 'Matthew 6 incognito member MUST be excluded from Pulse Leaderboard');
            assert.equal(JSON.stringify(sum).includes('@example.com'), false, 'Zero email PII may appear in Pulse summary');

            // 1g. Atomic Guest -> Member Merge migrates pulse answers with INSERT OR IGNORE & ZERO LP inflation
            const guestRec = await createGuestSession(db, { displayName: 'Nova', avatar: { robeColor: 'ocean-teal' } });
            assert.equal(guestRec.ok, true);
            const guestCookie = `koinonia_guest_sid=${encodeURIComponent(guestRec.rawToken)}`;
            // Guest answers Day 1 Step 0 (collision with Alice -> preserve Alice's answer!) & Day 1 Step 1 (new -> migrate!)
            const g1 = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/pulse/answer`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Cookie: guestCookie },
                body: JSON.stringify({ day: 1, stepIndex: 0, choiceIndex: 0 })
            });
            assert.equal(g1.status, 200);
            const g2 = await fetch(`${baseUrl}/api/koinonia/public/season/jan-2027-dawnbreak/pulse/answer`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Cookie: guestCookie },
                body: JSON.stringify({ day: 1, stepIndex: 1, choiceIndex: 0 })
            });
            assert.equal(g2.status, 200);

            const mergeRes = await mergeGuestIntoMember(db, { rawGuestToken: guestRec.rawToken, youthId: m1 });
            assert.equal(mergeRes.ok, true);
            assert.equal(mergeRes.merged, true);
            assert.equal(mergeRes.pulseAnswersMigrated, 1, 'Should migrate Day 1 Step 1 while preserving Alice’s existing Day 1 Step 0');

            const aliceD1S0 = await dbGet(db, `SELECT choice_index FROM koinonia_dawnbreak_pulse_answers WHERE youth_id = ? AND day_num = 1 AND step_index = 0`, [m1]);
            const aliceD1S1 = await dbGet(db, `SELECT choice_index FROM koinonia_dawnbreak_pulse_answers WHERE youth_id = ? AND day_num = 1 AND step_index = 1`, [m1]);
            assert.equal(Number(aliceD1S0.choice_index), 1, 'Existing member answer must be preserved on conflict');
            assert.equal(Number(aliceD1S1.choice_index), 0, 'Non-conflicting guest answer must migrate to member');

            const lpRows = await dbAll(db, 'SELECT * FROM point_transactions');
            assert.equal(lpRows.length, 0, 'Guest pulse merge must create ZERO point_transactions (zero LP inflation)');
        } finally {
            await new Promise((r) => server.close(r));
            await new Promise((r) => db.close(r));
        }
    });

    await t.test('2. Node VM Cinematic Build-Showcase Camera, Stage Rise & Non-Blocking Goal 3 Finale (Days 1 & 8)', async () => {
        const mock = createRichMockThree();
        const { DawnbreakMissionEngine, KoinoniaVisualPBR } = loadV217Modules(mock);
        assert.equal(KoinoniaVisualPBR.BUILD_SHOWCASE_PBR_VERSION, 217);

        for (const dayNum of [1, 8]) {
            const engine = new DawnbreakMissionEngine({ THREE: mock.THREE, dayDef: catalog.getSeasonDay(dayNum) });
            const ui = createMockOverlay();
            engine.overlayEl = ui.overlayEl;
            engine.initScene({ width: 390, height: 844 });

            let missionCompleteCalls = 0;
            engine._handleMissionComplete = () => { missionCompleteCalls += 1; };

            const focusPos = engine.buildProjectHandle.getFocusPosition();
            assert.ok(Number.isFinite(focusPos.x) && Number.isFinite(focusPos.y) && Number.isFinite(focusPos.z), `Day ${dayNum} getFocusPosition() must return valid {x,y,z}`);

            // Goal 1 -> triggers Family Feud Phase 1 prompt
            const t0 = engine.layout.targets[0];
            if (t0.requiresCarry && engine.layout.dockSupplyPos) {
                engine.playerPos.x = engine.layout.dockSupplyPos.x;
                engine.playerPos.y = engine.layout.dockSupplyPos.y || 0.65;
                engine.playerPos.z = engine.layout.dockSupplyPos.z;
                engine._checkObjectives();
            }
            engine.playerPos.x = t0.x;
            engine.playerPos.y = Number.isFinite(Number(t0.y)) ? Number(t0.y) : 0.65;
            engine.playerPos.z = t0.z;
            engine._checkObjectives();

            assert.equal(t0.completed, true);
            assert.equal(engine.pausedByPrompt, true);
            assert.equal(ui.modalSlot.hidden, false);
            assert.ok(ui.modalSlot.innerHTML.includes('SURVEY SAYS'), 'Phase 1 prompt must display Family Feud SURVEY SAYS header');
            assert.ok(ui.modalSlot.innerHTML.includes('data-kdb-prompt-choice="3"'), 'Phase 1 prompt must offer 4 survey choices (0..3)');

            // Pick choice -> Phase 2 Flip-Board Reveal
            const boardRes = await engine._submitPulseChoice(1);
            assert.ok(boardRes && boardRes.ok && boardRes.board.length === 4);
            assert.ok(ui.modalSlot.innerHTML.includes('data-kdb-pulse-board="1"'), 'Phase 2 must flip open ranked survey board');
            assert.ok(ui.modalSlot.innerHTML.includes('data-kdb-watch-build="1"'), 'Phase 2 must expose Watch It Build! CTA');

            // Click Watch It Build! -> closes modal immediately & starts 2.4s Cinematic Build-Showcase camera pan!
            engine._closeStepPrompt('', engine._activePulsePickedLabel, { showcase: true });
            assert.equal(engine.pausedByPrompt, false, 'Modal must close immediately so 3D viewport is 100% unobstructed');
            assert.equal(ui.modalSlot.hidden, true);
            assert.equal(engine.buildShowcase.active, true, 'Build showcase must activate');
            assert.equal(engine.buildShowcase.duration, 2.4, 'Goal 1 showcase must run for 2.4s');
            assert.equal(ui.showcaseBanner.hidden, false, 'Slim non-blocking bottom showcase banner must appear');
            assert.ok(ui.showcaseBanner.innerHTML.includes('Stage 1/3'));

            // Step through 1.5s -> stageAnimProgress rises 0 -> 1 & camera frames build monument
            const camStartX = engine.camera.position.x;
            const camStartZ = engine.camera.position.z;
            for (let f = 0; f < 50; f += 1) engine.step(0.03);
            assert.equal(engine.buildProjectHandle.getStageAnimProgress(), 1, 'Stage 1 rising animation must complete over ~1.4s');
            const camMoved = Math.hypot(engine.camera.position.x - camStartX, engine.camera.position.z - camStartZ);
            assert.ok(camMoved > 0.25, `Camera must pan/orbit toward build monument (moved=${camMoved.toFixed(2)}m)`);
            assert.ok(engine.camera._lastLookAt && Math.abs(engine.camera._lastLookAt.x - focusPos.x) < 0.01, 'Camera must look directly at build monument center');

            // Finish remaining showcase time -> camera returns to player & banner hides
            for (let f = 0; f < 40; f += 1) engine.step(0.03);
            assert.equal(engine.buildShowcase.active, false);
            assert.equal(ui.showcaseBanner.hidden, true);

            // Complete Goal 2 & Goal 3
            const t1 = engine.layout.targets[1];
            engine.playerPos.x = t1.x;
            engine.playerPos.y = Number.isFinite(Number(t1.y)) ? Number(t1.y) : 0.65;
            engine.playerPos.z = t1.z;
            engine._checkObjectives();
            engine._closeStepPrompt('', '', { showcase: true });
            engine.skipBuildShowcase();
            assert.equal(engine.buildShowcase.active, false, 'skipBuildShowcase() must end showcase cleanly');

            const t2 = engine.layout.targets[2];
            if (t2.requiresCarry && !engine.carryingSupply && engine.layout.dockSupplyPos) {
                engine.playerPos.x = engine.layout.dockSupplyPos.x;
                engine.playerPos.y = engine.layout.dockSupplyPos.y || 0.65;
                engine.playerPos.z = engine.layout.dockSupplyPos.z;
                engine._checkObjectives();
            }
            engine.playerPos.x = t2.x;
            engine.playerPos.y = Number.isFinite(Number(t2.y)) ? Number(t2.y) : 0.65;
            engine.playerPos.z = t2.z;
            engine._checkObjectives();
            await engine._submitPulseChoice(0);
            engine._closeStepPrompt('', engine._activePulsePickedLabel, { showcase: true });

            // Goal 3 Finale Reveal: 3.2s showcase, DOES NOT auto-cover with exit screen!
            assert.equal(engine.buildShowcase.active, true);
            assert.equal(engine.buildShowcase.isFinalStage, true);
            assert.equal(engine.buildShowcase.duration, 3.2);
            assert.equal(missionCompleteCalls, 0, 'Goal 3 must NOT auto-exit before player watches the finished monument');

            for (let f = 0; f < 115; f += 1) engine.step(0.03);
            assert.equal(engine.buildShowcase.active, false);
            assert.equal(engine.buildShowcase.awaitingFinish, true);
            assert.equal(missionCompleteCalls, 0, 'Goal 3 must show non-blocking Finale Dock rather than auto-exiting');
            assert.equal(ui.finaleDock.hidden, false, 'Floating celebration Finale Dock must appear');
            assert.ok(ui.finaleDock.innerHTML.includes('data-kdb-finish-day="1"'), 'Finale Dock must include Finish Day & Save button');
            assert.ok(ui.finaleDock.innerHTML.includes('data-kdb-keep-exploring="1"'), 'Finale Dock must include Keep Exploring button');

            // Keep Exploring releases player to walk around and shows compact Finish Day HUD pill
            engine.keepExploringAfterFinale();
            assert.equal(engine.buildShowcase.keepExploring, true);
            assert.equal(ui.finaleDock.hidden, true);
            assert.equal(ui.finishPill.hidden, false, 'Keep Exploring must expose compact Finish Day HUD pill');

            // Trigger Finish Day -> calls _handleMissionComplete()
            engine.triggerFinishDay();
            assert.equal(missionCompleteCalls, 1, 'triggerFinishDay() must finalize day completion');
            assert.equal(ui.finishPill.hidden, true);

            const before = mock.stats();
            engine.dispose();
            const after = mock.stats();
            assert.equal(engine.disposed, true);
            assert.equal(engine.buildShowcase.active, false);
            assert.ok(after.disposedGeos > before.disposedGeos);
            assert.ok(after.disposedMats > before.disposedMats);
        }
    });

    await t.test('3. All-90 Prompts 4-Choice Integrity, Pulse History UI (escapeHtml), v189 CSS Guard & v217 Parity', () => {
        const mock = createRichMockThree();
        const { KoinoniaDawnbreak3D } = loadV217Modules(mock);
        const taglishPattern = /\b(po|opo|kuya|ate|barkada|tara|laban|salamat|mabuhay|naman|talaga|grabe|ayos|charot)\b/i;

        // 3a. Verify ALL 90 step prompts across Days 1–30 have 4 unique International English choices & 100% backend/frontend parity
        const allQuestions = new Set();
        for (let day = 1; day <= 30; day += 1) {
            const feBank = KoinoniaDawnbreak3D.WEEK1_STEP_PROMPT_BANKS[day]
                || KoinoniaDawnbreak3D.WEEK2_STEP_PROMPT_BANKS[day]
                || KoinoniaDawnbreak3D.WEEK3_STEP_PROMPT_BANKS[day]
                || KoinoniaDawnbreak3D.WEEK4_STEP_PROMPT_BANKS[day];
            const beBank = catalog.DAWNBREAK_PULSE_PROMPTS[day];
            assert.ok(Array.isArray(feBank) && feBank.length === 3, `Frontend Day ${day} must have 3 prompts`);
            assert.ok(Array.isArray(beBank) && beBank.length === 3, `Backend Day ${day} must have 3 prompts`);

            for (let s = 0; s < 3; s += 1) {
                const fe = feBank[s];
                const be = beBank[s];
                assert.equal(fe.q, be.q, `Day ${day} Step ${s} question must match between frontend and backend`);
                assert.equal(fe.c.length, 4, `Day ${day} Step ${s} frontend prompt must have exactly 4 choices`);
                assert.equal(be.c.length, 4, `Day ${day} Step ${s} backend prompt must have exactly 4 choices`);
                assert.deepEqual(Array.from(fe.c), Array.from(be.c), `Day ${day} Step ${s} choices must match between frontend and backend`);
                assert.equal(new Set(fe.c).size, 4, `Day ${day} Step ${s} must have 4 unique choices`);
                assert.equal(allQuestions.has(fe.q), false, `Duplicate question found on Day ${day} Step ${s}: ${fe.q}`);
                allQuestions.add(fe.q);

                const combined = [fe.q, ...fe.c].join(' ');
                assert.equal(taglishPattern.test(combined), false, `Day ${day} Step ${s} must be 100% International English (zero Taglish)`);
            }
        }
        assert.equal(allQuestions.size, 90, 'All 90 Dawnbreak prompts must be unique');

        // 3b. Verify ember-haven-3d.js renders Pulse & History tab cleanly with escapeHtml() & zero inline onclick
        const ehSrc = fs.readFileSync(path.join(ROOT, 'public/js/ember-haven-3d.js'), 'utf8').replace(/\r\n/g, '\n');
        assert.ok(ehSrc.includes('data-eh-dawnbreak-tab="map"'), 'Dawnbreak modal must include 30-Day Map tab');
        assert.ok(ehSrc.includes('data-eh-dawnbreak-tab="pulse"'), 'Dawnbreak modal must include Pulse & History tab');
        assert.ok(ehSrc.includes('data-eh-db-pulse-panel="1"'), 'Pulse & History panel must include data-eh-db-pulse-panel="1"');

        const mPulseFn = ehSrc.match(/buildDawnbreakPulsePanelHtml\(pulseData[\s\S]*?^    \},/m);
        assert.ok(mPulseFn, 'buildDawnbreakPulsePanelHtml method must exist in ember-haven-3d.js');
        const escapeHtml = (s) => String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
        const holder = vm.runInNewContext('({ ' + mPulseFn[0] + ' })', { escapeHtml, Number, String, Array, Math });
        const rendered = holder.buildDawnbreakPulsePanelHtml({
            pastoralNote: 'Community Survey Game — see how your crew thinks! Never a holiness score.',
            grandSummary: { totalPoints: 230, maxPoints: 4500, topMatches: 3, answersCount: 6, totalQuestions: 90, daysAnswered: 2, totalDays: 30 },
            weeklySummaries: [
                { week: 1, act: '<script>xss</script>Crew', dayStart: 1, dayEnd: 7, totalPoints: 230, maxPoints: 1050, topMatches: 3, daysAnswered: 2, totalDays: 7 }
            ],
            dailyHistory: [
                {
                    day: 1, dayTitle: 'First Shift', totalPoints: 130, topMatches: 2,
                    steps: [{ stepIndex: 0, question: 'Q1?', choiceLabel: '<b>Choice</b>', rankMatched: 1, pointsEarned: 50 }]
                }
            ],
            leaderboard: [
                { rank: 1, displayName: '<img src=x onerror=alert(1)>', totalPoints: 230, topMatches: 3, daysAnswered: 2, isSelf: true }
            ]
        });
        assert.ok(rendered.includes('data-eh-db-pulse-panel="1"'));
        assert.ok(rendered.includes('230'));
        assert.equal(rendered.includes('<script>'), false, 'Dynamic act must be escaped via escapeHtml()');
        assert.equal(rendered.includes('<img src=x'), false, 'Dynamic leaderboard displayName must be escaped via escapeHtml()');
        assert.equal(rendered.includes('onclick='), false, 'Pulse panel must have zero inline onclick handlers');

        // 3c. v189 CSS guard + v217 SW/FAQ/ESM parity
        const css = fs.readFileSync(path.join(ROOT, 'public/css/ember-haven-3d.css'), 'utf8');
        const landscapeMarker = '@media (orientation: landscape) and (max-height: 540px)';
        const afterLandscape = css.slice(css.indexOf(landscapeMarker));
        assert.equal(afterLandscape.includes('margin-left: auto'), false, 'v189 guard: never place margin-left: auto after landscape 540px media query');

        const sw = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
        assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v240';"));
        assert.ok(sw.includes("'/js/koinonia-visual-pbr.js?v=240'"));
        assert.ok(sw.includes("'/js/koinonia-dawnbreak-3d.js?v=240'"));
        assert.ok(sw.includes("'/js/ember-haven-3d.js?v=240'"));
        assert.ok(sw.includes('staleWhileRevalidateStatic'));
        assert.equal(FAQ_ASSET_VERSION, '240');

        const jsDir = path.join(ROOT, 'public', 'js');
        const esmFiles = [
            'ember-haven-3d.js',
            ...fs.readdirSync(jsDir).filter((f) => f.startsWith('koinonia-') && f.endsWith('.js'))
        ];
        for (const f of esmFiles) {
            const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
            assert.equal(src.includes('?v=216'), false, `${f} must not contain stale ?v=216 import`);
        }
    });
});
