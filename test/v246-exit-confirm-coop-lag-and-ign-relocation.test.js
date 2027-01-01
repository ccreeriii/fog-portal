'use strict';

/**
 * FOG Portal v246 — Exit Confirmation Pop-Ups, Co-Op Multiplayer Lag Fixes
 * & Sports In-Game IGN / Nameplate Relocation
 *
 * test/v246-exit-confirm-coop-lag-and-ign-relocation.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const sqlite3 = require('sqlite3');
const { WebSocket } = require('ws');

const ROOT = path.resolve(__dirname, '..');

const { initEmberHavenSchema } = require(path.join(ROOT, 'lib', 'ember-haven-schema'));
const { initKoinoniaSchema } = require(path.join(ROOT, 'lib', 'koinonia-schema'));
const { createKoinoniaDawnbreakWsServer } = require(path.join(ROOT, 'lib', 'koinonia-dawnbreak-ws'));

function readSrc(relPath) {
    return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function allSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
    });
}

function closeDb(db) {
    return new Promise((resolve) => db.close(() => resolve()));
}

test('v246 Goal 1: Koinonia HUD Close opens #ehExitConfirmModal while programmatic close() stays immediate', () => {
    const ehSrc = readSrc('public/js/ember-haven-3d.js');
    const cssSrc = readSrc('public/css/ember-haven-3d.css');

    // Interactive HUD close button routes through openExitConfirmModal()
    assert.match(ehSrc, /if \(action === 'close'\)\s*\{\s*this\.openExitConfirmModal\(\);/);
    assert.match(ehSrc, /openExitConfirmModal\(\)\s*\{/);
    assert.match(ehSrc, /id="ehExitConfirmModal"/);
    assert.match(ehSrc, /Exit Koinonia\?/);
    assert.match(ehSrc, /Leaving Koinonia will return you to the FOG Community Portal\./);
    assert.match(ehSrc, /Leaving Koinonia will return you to the welcome screen\./);
    assert.match(ehSrc, /data-eh-cancel-exit-koinonia="1">Stay on Island</);
    assert.match(ehSrc, /data-eh-confirm-exit-koinonia="1"/);
    assert.match(ehSrc, /'Leave Koinonia'\s*:\s*'Exit to Portal'/);

    // Stay closes sheet; Confirm calls this.close()
    assert.match(ehSrc, /if \(target\.closest\('\[data-eh-cancel-exit-koinonia\]'\)\)\s*\{\s*this\.closeSheet\(\);/);
    assert.match(ehSrc, /if \(target\.closest\('\[data-eh-confirm-exit-koinonia\]'\)\)\s*\{\s*this\.close\(\);/);

    // Direct programmatic close() does NOT invoke openExitConfirmModal
    const closeMethodMatch = ehSrc.match(/\n    close\(\)\s*\{[\s\S]*?\n    \},\n/);
    assert.ok(closeMethodMatch, 'EmberHavenEngine.close() method found');
    assert.doesNotMatch(closeMethodMatch[0], /openExitConfirmModal/);

    // Sunlit confirmation CSS present
    assert.match(cssSrc, /\.eh-exit-confirm-modal\s*\{/);
});

test('v246 Goal 1: Party Room Leave Party toggles inline 2-button confirm (Confirm Leave / Stay)', () => {
    const ehSrc = readSrc('public/js/ember-haven-3d.js');

    assert.match(ehSrc, /data-eh-party-leave-confirm="1"/);
    assert.match(ehSrc, /data-eh-party-confirm-leave="1">Confirm Leave</);
    assert.match(ehSrc, /data-eh-party-cancel-leave="1">Stay</);
    assert.match(ehSrc, /if \(target\.closest\('\[data-eh-party-leave\]'\)\)\s*\{[\s\S]*?st\.confirmingLeave = true;/);
    assert.match(ehSrc, /if \(target\.closest\('\[data-eh-party-cancel-leave\]'\)\)\s*\{[\s\S]*?st\.confirmingLeave = false;/);
    assert.match(ehSrc, /if \(target\.closest\('\[data-eh-party-confirm-leave\]'\)\)\s*\{[\s\S]*?void this\.leaveGamePartyRoom\(\);/);
});

test('v246 Goal 1: Active multiplayer match exit confirmation exists across Dawnbreak, Sports, Summit & Builders Bay', () => {
    const dbSrc = readSrc('public/js/koinonia-dawnbreak-3d.js');
    const sfSrc = readSrc('public/js/koinonia-sports-fest.js');
    const spSrc = readSrc('public/js/koinonia-sports.js');
    const obSrc = readSrc('public/js/koinonia-obby-core.js');
    const bbSrc = readSrc('public/js/koinonia-builders-bay.js');

    // Dawnbreak
    assert.match(dbSrc, /_openMatchExitConfirm\(\)/);
    assert.match(dbSrc, /Leave active co-op match\?/);
    assert.match(dbSrc, /data-kdb-stay-match="1">Stay in Match</);
    assert.match(dbSrc, /data-kdb-confirm-leave-match="1">Leave Match</);
    assert.match(dbSrc, /if \(this\.coopState && this\.coopState\.active && !this\.completed\)\s*\{\s*this\._openMatchExitConfirm\(\);/);

    // Sports Fest
    assert.match(sfSrc, /openMatchExitConfirm\(\)/);
    assert.match(sfSrc, /Leave active co-op match\?/);
    assert.match(sfSrc, /data-ksf-stay-match="1">Stay in Match</);
    assert.match(sfSrc, /data-ksf-confirm-leave-match="1">Leave Match</);
    assert.match(sfSrc, /if \(this\.uiState && this\.uiState\.view === 'playing' && this\.mpState && this\.mpState\.room\)\s*\{\s*this\.openMatchExitConfirm\(\);/);

    // Free-Throw Hoops
    assert.match(spSrc, /Leave active co-op match\?/);
    assert.match(spSrc, /data-ks-action="stay-match">Stay in Match</);
    assert.match(spSrc, /data-ks-action="confirm-leave-match">Leave Match</);

    // Summit Trials / Obby Core
    assert.match(obSrc, /openRaceExitConfirm\(\)/);
    assert.match(obSrc, /Leave active co-op match\?/);
    assert.match(obSrc, /data-kob-action="stay-match">Stay in Match</);
    assert.match(obSrc, /data-kob-action="confirm-leave-match">Leave Match</);

    // Builders Bay
    assert.match(bbSrc, /openMatchExitConfirm\(/);
    assert.match(bbSrc, /Leave active co-op match\?/);
    assert.match(bbSrc, /data-kbb-stay-match="1">Stay in Match</);
    assert.match(bbSrc, /data-kbb-confirm-leave-match="1">Leave Match</);
});

test('v246 Goal 2: Dawnbreak, Sports & Summit WS servers enforce bufferedAmount backpressure guard and zero-DB fast forwarding', () => {
    const dbWs = readSrc('lib/koinonia-dawnbreak-ws.js');
    const spWs = readSrc('lib/koinonia-sports-ws.js');
    const suWs = readSrc('lib/koinonia-summit-ws.js');

    for (const [name, src] of [['dawnbreak', dbWs], ['sports', spWs], ['summit', suWs]]) {
        assert.match(src, /WS_BACKPRESSURE_LIMIT_BYTES\s*=\s*65536/, `${name} WS defines 65536 backpressure cap`);
        assert.match(src, /p\.ws\.bufferedAmount\s*\|\|\s*0\)\s*<\s*WS_BACKPRESSURE_LIMIT_BYTES/, `${name} WS checks bufferedAmount < 65536`);
    }

    // Verify player_pos / racer_pos blocks do zero SQLite queries and exclude sender
    const dbPosBlock = dbWs.match(/if \(type === 'player_pos'\)\s*\{[\s\S]*?\n        \}/);
    assert.ok(dbPosBlock, 'dawnbreak player_pos handler found');
    assert.doesNotMatch(dbPosBlock[0], /dbGet|db\.get|db\.run|serializeRoom/);
    assert.match(dbPosBlock[0], /broadcastRoom\(room,[\s\S]*?,\s*ws\)/);

    const spPosBlock = spWs.match(/if \(type === 'player_pos'\)\s*\{[\s\S]*?\n        \}/);
    assert.ok(spPosBlock, 'sports player_pos handler found');
    assert.doesNotMatch(spPosBlock[0], /dbGet|db\.get|db\.run|serializeRoom/);
    assert.match(spPosBlock[0], /broadcastRoom\(room,[\s\S]*?,\s*ws\)/);

    const suPosBlock = suWs.match(/if \(type === 'racer_pos'\)\s*\{[\s\S]*?\n        \}/);
    assert.ok(suPosBlock, 'summit racer_pos handler found');
    assert.doesNotMatch(suPosBlock[0], /dbGet|db\.get|db\.run|serializeRoom/);
    assert.match(suPosBlock[0], /broadcastRoom\(room,[\s\S]*?,\s*ws\)/);
});

test('v246 Goal 2: Dawnbreak WS live test forwards player_pos to peers and excludes sender with zero DB calls', async () => {
    const server = http.createServer((_req, res) => { res.statusCode = 404; res.end(); });
    let dbQueriesDuringPos = 0;
    let countingPos = false;
    const fakeDb = {
        get(_sql, _params, cb) {
            if (countingPos) dbQueriesDuringPos += 1;
            cb(null, null);
        }
    };
    let actorIdx = 0;
    const wsServer = createKoinoniaDawnbreakWsServer({
        httpServer: server,
        db: fakeDb,
        resolveKoinoniaActor: async () => {
            actorIdx += 1;
            return {
                mode: 'guest',
                guest: {
                    actorKey: `guest:v246-${actorIdx}`,
                    displayName: `Crew${actorIdx}`,
                    avatar: { robeColor: 'sunrise-gold', hairStyle: 'short', hairColor: 'espresso', skinTone: 'tone-3', accessory: 'none' }
                }
            };
        },
        loadFeatureFlagsFromDb: async () => ({}),
        loadKoinoniaAccessModeFromDb: async () => 'open',
        canEnterKoinonia: () => true
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const url = `ws://127.0.0.1:${port}/ws/koinonia/dawnbreak`;

    const connectClient = () => new Promise((resolve, reject) => {
        const ws = new WebSocket(url);
        const queue = [];
        const waiters = [];
        ws.on('message', (raw) => {
            const parsed = JSON.parse(raw.toString('utf8'));
            if (waiters.length > 0) waiters.shift()(parsed);
            else queue.push(parsed);
        });
        ws.on('open', () => resolve({
            ws,
            nextMsg: (predicate, timeoutMs = 2000) => new Promise((res, rej) => {
                const check = () => {
                    for (let i = 0; i < queue.length; i += 1) {
                        if (!predicate || predicate(queue[i])) {
                            return res(queue.splice(i, 1)[0]);
                        }
                    }
                    return null;
                };
                if (check() !== null) return;
                const timer = setTimeout(() => rej(new Error('WS message timeout')), timeoutMs);
                const pump = (m) => {
                    if (!predicate || predicate(m)) {
                        clearTimeout(timer);
                        res(m);
                    } else {
                        queue.push(m);
                        waiters.push(pump);
                    }
                };
                waiters.push(pump);
            }),
            hasMsg: (type) => queue.some((m) => m.type === type)
        }));
        ws.on('error', reject);
    });

    let c1; let c2;
    try {
        c1 = await connectClient();
        c2 = await connectClient();
        await c1.nextMsg((m) => m.type === 'welcome');
        await c2.nextMsg((m) => m.type === 'welcome');

        c1.ws.send(JSON.stringify({ type: 'create_room', mode: 'coop', dayNumber: 1 }));
        const joined1 = await c1.nextMsg((m) => m.type === 'room_joined');
        c2.ws.send(JSON.stringify({ type: 'join_room', code: joined1.code }));
        await c2.nextMsg((m) => m.type === 'room_joined');

        countingPos = true;
        c1.ws.send(JSON.stringify({ type: 'player_pos', x: 3.25, y: 0.65, z: -4.5, heading: 1.2, pose: 'walking' }));
        const forwarded = await c2.nextMsg((m) => m.type === 'player_pos');
        assert.equal(forwarded.x, 3.25);
        assert.equal(forwarded.z, -4.5);
        assert.equal(forwarded.pose, 'walking');
        assert.equal(dbQueriesDuringPos, 0, 'Zero SQLite queries during player_pos');
        assert.equal(c1.hasMsg('player_pos'), false, 'Sender does not receive its own player_pos echo');
    } finally {
        if (c1) c1.ws.close();
        if (c2) c2.ws.close();
        await wsServer.close();
        await new Promise((resolve) => server.close(resolve));
    }
});

test('v246 Goal 2: Dawnbreak, Sports, Summit & Builders Bay clients fix dual-sync, lerp, throttle, pixel ratio & DOM thrashing', () => {
    const dbSrc = readSrc('public/js/koinonia-dawnbreak-3d.js');
    const sfSrc = readSrc('public/js/koinonia-sports-fest.js');
    const obSrc = readSrc('public/js/koinonia-obby-core.js');
    const bbSrc = readSrc('public/js/koinonia-builders-bay.js');

    // Dawnbreak suspends liveRoomSync during WS Co-Op
    assert.match(dbSrc, /if \(this\.liveRoomSync && !\(this\.coopState && this\.coopState\.active\)\)/);
    assert.match(dbSrc, /Suspend HTTP\/SSE liveRoomSync while WS Co-Op is active/);

    // Dawnbreak uses clamped lerp Math.min(1, dt * 14), compact rounded throttle + 600ms keepalive, DPR cap 1.15 / 1.5, signature-cached HUD
    assert.match(dbSrc, /Math\.min\(1,\s*dt \* 14\)/);
    assert.match(dbSrc, /Math\.round\(this\.playerPos\.x \* 100\) \/ 100/);
    assert.match(dbSrc, /600/);
    assert.match(dbSrc, /isEco \? 1\.15 : 1\.5/);
    assert.match(dbSrc, /cs\._lastCoopHudSig/);
    assert.match(dbSrc, /cs\._lastCoopScoreSig/);
    assert.match(dbSrc, /this\._lastHudDomSig/);

    // Sports Fest: DPR cap, lerp, rounded throttle, signature-cached HUD
    assert.match(sfSrc, /graphicsMode === 'eco' \? 1\.15 : 1\.5/);
    assert.match(sfSrc, /Math\.min\(1,\s*dt \* 14\)/);
    assert.match(sfSrc, /this\._lastHudSig/);

    // Summit / Obby Core: DPR cap, lerp, rounded throttle, signature-cached race HUD
    assert.match(obSrc, /isEco \? 1\.15 : 1\.5/);
    assert.match(obSrc, /\* 14\)/);
    assert.match(obSrc, /st\._lastHudSig/);

    // Builders Bay: DPR cap, smooth remote peer lerp (targetX/Y/Z), signature-cached HUD
    assert.match(bbSrc, /graphicsMode === 'eco' \? 1\.15 : 1\.5/);
    assert.match(bbSrc, /peer\.targetX = nx/);
    assert.match(bbSrc, /Math\.min\(1,\s*dt \* 14\)/);
    assert.match(bbSrc, /this\._lastHudSig/);
});

test('v246 Goal 3: Sports Fest & Free-Throw Hoops hide blocking local 3D nameplate and render escaped IGN in top HUD', () => {
    const sfSrc = readSrc('public/js/koinonia-sports-fest.js');
    const spSrc = readSrc('public/js/koinonia-sports.js');

    // Sports Fest local athlete defaults showNameTag to false (opt-in only for non-PK remote peers)
    assert.match(sfSrc, /const showNameTag = Boolean\(athleteOpts && athleteOpts\.showNameTag === true && displayName\);/);
    assert.match(sfSrc, /showNameTag:\s*sportSlug !== 'penalty-kick'/);
    assert.match(sfSrc, /compactRemoteTag:\s*true/);
    assert.match(sfSrc, /data-ksf-ign-pill="1">👤 \$\{escapeHtml\(playerIgn\)\}</);
    // Custom avatar carry-over preserved
    assert.match(sfSrc, /built\.group\.userData\.appliedAvatarConfig = \{ \.\.\.built\.avatarConfig \};/);
    assert.match(sfSrc, /built\.group\.userData\.displayName = built\.displayName \|\| displayName \|\| 'Friend';/);

    // Free-Throw Hoops hides local 3D nameplate and shows escaped IGN in top HUD
    assert.match(spSrc, /showNameTag:\s*false/);
    assert.match(spSrc, /data-ks-ign-pill="1">👤 \$\{escapeHtml\(playerIgn\)\}</);
    assert.match(spSrc, /avatarRoot\.userData\.appliedAvatarConfig = \{ \.\.\.builtAvatar\.avatarConfig \};/);
    assert.match(spSrc, /avatarRoot\.userData\.displayName = builtAvatar\.displayName;/);
});

test('v246 Guardrails: exact 31 koinonia_* tables, exact 3 static ESM imports in obby-core, and v189 CSS guardrail intact', async () => {
    // 1. Exact 31 koinonia_* SQLite tables
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fog-v246-'));
    const dbPath = path.join(tmpDir, 'test.sqlite');
    const db = new sqlite3.Database(dbPath);
    try {
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        const rows = await allSql(db, "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'koinonia_%' ORDER BY name");
        assert.equal(rows.length, 31, `Expected exact 31 koinonia_* tables, found ${rows.length}`);
    } finally {
        await closeDb(db);
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    // 2. Exact 3 top-level static ESM imports in public/js/koinonia-obby-core.js
    const obSrc = readSrc('public/js/koinonia-obby-core.js');
    const importLines = obSrc.split(/\r?\n/).filter((l) => /^import\s+/.test(l));
    assert.equal(importLines.length, 3, `Expected exact 3 static ESM imports in koinonia-obby-core.js, found ${importLines.length}`);

    // 3. v189 CSS guardrail: no margin-left: auto on .eh-dock*
    const cssSrc = readSrc('public/css/ember-haven-3d.css');
    const dockBlocks = cssSrc.match(/\.eh-dock[^{]*\{[^}]*\}/g) || [];
    for (const blk of dockBlocks) {
        assert.doesNotMatch(blk, /margin-left\s*:\s*auto/i, `v189 CSS guardrail violated in block: ${blk}`);
    }
});


const { test: _v247HotfixTest } = require('node:test');
_v247HotfixTest('v247 hotfix: real top-right [data-eh-close] opens #ehExitConfirmModal & WS servers honor alphanumeric Party roomCode', () => {
    const _fs = require('node:fs');
    const _path = require('node:path');
    const _assert = require('node:assert/strict');
    const ehLines = _fs.readFileSync(_path.join(process.cwd(), 'public/js/ember-haven-3d.js'), 'utf8').replace(/\r\n/g, '\n').split('\n');
    const closeIdx = ehLines.findIndex((l) => l.includes('data-eh-close') && l.includes('closest'));
    _assert.ok(closeIdx >= 0, 'Must locate [data-eh-close] handler');
    _assert.ok(ehLines.slice(closeIdx, closeIdx + 4).join('\n').includes('this.openExitConfirmModal()'), 'Top-right X [data-eh-close] must call openExitConfirmModal()');
    _assert.ok(ehLines.join('\n').includes("this.sheetEl.className = 'eh-sheet-backdrop eh-sheet-backdrop--center';"), 'openExitConfirmModal must apply centered backdrop class');
    const dbWs = _fs.readFileSync(_path.join(process.cwd(), 'lib/koinonia-dawnbreak-ws.js'), 'utf8');
    _assert.ok(dbWs.includes("replace(/[^A-Z0-9]/g, '')"), 'Dawnbreak WS must preserve alphanumeric Party roomCode');
    const dbClient = _fs.readFileSync(_path.join(process.cwd(), 'public/js/koinonia-dawnbreak-3d.js'), 'utf8');
    _assert.ok(dbClient.includes("if (cs.status === 'running' && !cs.active)"), 'Dawnbreak client must auto-activate WS Co-Op when joining an already-running room');
});
