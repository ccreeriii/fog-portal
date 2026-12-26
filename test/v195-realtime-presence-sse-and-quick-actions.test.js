'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const express = require('express');
const sqlite3 = require('sqlite3');
const { initEmberHavenSchema } = require('../lib/ember-haven-schema');
const { initKoinoniaSchema } = require('../lib/koinonia-schema');
const coopMod = require('../lib/ember-haven-coop');
const { mountKoinoniaPublicRoutes } = require('../routes/koinonia-public');

const dbRun = (db, sql, p = []) => new Promise((res, rej) => db.run(sql, p, function (e) { e ? rej(e) : res({ lastID: this.lastID, changes: this.changes }); }));
const dbGet = (db, sql, p = []) => new Promise((res, rej) => db.get(sql, p, (e, r) => (e ? rej(e) : res(r || null))));
const dbAll = (db, sql, p = []) => new Promise((res, rej) => db.all(sql, p, (e, r) => (e ? rej(e) : res(r || []))));

function openSseReader(url, cookieHeader) {
    return new Promise((resolve, reject) => {
        const events = [], waiters = [];
        let buf = '', reqObj = null, resObj = null, resolved = false;
        const notify = () => {
            for (let i = waiters.length - 1; i >= 0; i -= 1) {
                const w = waiters[i], m = events.find(w.pred);
                if (m) { clearTimeout(w.timer); waiters.splice(i, 1); w.resolve(m); }
            }
        };
        reqObj = http.get(url, { headers: cookieHeader ? { Cookie: cookieHeader } : {} }, (res) => {
            resObj = res;
            res.setEncoding('utf8');
            res.on('data', (chunk) => {
                buf += chunk;
                let sep;
                while ((sep = buf.indexOf('\n\n')) !== -1) {
                    const frame = buf.slice(0, sep); buf = buf.slice(sep + 2);
                    if (!frame || frame.startsWith(':')) continue;
                    let eventName = 'message', dataLine = '';
                    for (const line of frame.split('\n')) {
                        if (line.startsWith('event:')) eventName = line.slice(6).trim();
                        else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
                    }
                    if (dataLine) { try { events.push({ event: eventName, data: JSON.parse(dataLine) }); notify(); } catch (_e) {} }
                }
            });
            if (!resolved) {
                resolved = true;
                resolve({
                    headers: res.headers, statusCode: res.statusCode, events,
                    waitForEvent(pred, ms = 4000) {
                        const hit = events.find(pred);
                        if (hit) return Promise.resolve(hit);
                        return new Promise((r, j) => { const timer = setTimeout(() => j(new Error('SSE timeout')), ms); waiters.push({ pred, resolve: r, timer }); });
                    },
                    close() { try { reqObj && reqObj.destroy(); } catch (_e) {} try { resObj && resObj.destroy(); } catch (_e) {} }
                });
            }
        });
        reqObj.on('error', (err) => { if (!resolved) { resolved = true; reject(err); } });
    });
}

test('v195 - Real-Time SSE Presence, Broadcast Greetings & Co-Op Invites, Quick Actions UI', async (t) => {
    const db = new sqlite3.Database(':memory:');
    await dbRun(db, 'PRAGMA foreign_keys = ON');
    await dbRun(db, 'CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, email TEXT, affiliation_type TEXT, account_tier TEXT, qr_code TEXT, created_at TEXT)');
    await dbRun(db, 'CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, password TEXT, permissions TEXT, youth_id INTEGER)');
    await dbRun(db, 'CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, event_date TEXT, location TEXT, description TEXT, is_public INTEGER DEFAULT 1)');
    await dbRun(db, 'CREATE TABLE small_groups (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, leader_id INTEGER, co_leader_id INTEGER)');
    await initEmberHavenSchema(db);
    await initKoinoniaSchema(db);

    const app = express();
    app.use(express.json());
    const coopFactory = coopMod.createEmberHavenCoopManager || coopMod.createCoopManager || coopMod.EmberHavenCoopManager;
    let coopManager = null;
    if (typeof coopFactory === 'function') {
        try { coopManager = coopFactory(); } catch (_e) { coopManager = new coopFactory(); }
    } else {
        for (const fn of Object.values(coopMod)) {
            if (typeof fn === 'function') {
                try { const inst = fn(); if (inst && typeof inst.createRoom === 'function') { coopManager = inst; break; } } catch (_e) {}
            }
        }
    }
    assert.ok(coopManager && typeof coopManager.createRoom === 'function', 'coopManager must expose createRoom');
    mountKoinoniaPublicRoutes(app, {
        db, dbGet: (s, p) => dbGet(db, s, p), dbAll: (s, p) => dbAll(db, s, p), dbRun: (s, p) => dbRun(db, s, p),
        requireAuth: (_req, res) => res.status(401).json({ ok: false }), loadOptionalAuthorizationContext: async () => null,
        coopManager, getLiveMemberPresenceEntries: () => [], logActivity: () => {}
    });
    const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    async function createGuest(name) {
        const res = await fetch(`${baseUrl}/api/koinonia/public/guest`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ displayName: name }) });
        assert.equal(res.status, 201);
        const data = await res.json();
        const g = data.guest || data.profile || (data.session && data.session.profile) || data; assert.ok(g && g.actorKey, 'Missing actorKey: ' + JSON.stringify(data)); return { cookie: (res.headers.get('set-cookie') || '').split(';')[0], actorKey: g.actorKey, name: g.displayName || name };
    }

    let sseB = null;
    try {
        await t.test('1. SSE stream delivers real-time peer_move immediately', async () => {
            const gA = await createGuest('Mika'), gB = await createGuest('Jude');
            await fetch(`${baseUrl}/api/koinonia/public/presence`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: gA.cookie }, body: JSON.stringify({ x: 1.5, z: 4.5, heading: 0.4, state: 'standing' }) });
            await fetch(`${baseUrl}/api/koinonia/public/presence`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: gB.cookie }, body: JSON.stringify({ x: -2.0, z: 5.0, heading: 1.1, state: 'standing' }) });
            sseB = await openSseReader(`${baseUrl}/api/koinonia/public/presence/stream`, gB.cookie);
            assert.equal(sseB.statusCode, 200);
            assert.match(String(sseB.headers['content-type'] || ''), /text\/event-stream/);
            assert.equal(sseB.headers['x-accel-buffering'], 'no');
            assert.equal((await sseB.waitForEvent((e) => e.event === 'snapshot')).data.ok, true);
            const moveP = sseB.waitForEvent((e) => e.event === 'peer_move' && e.data.peer && e.data.peer.actorKey === gA.actorKey && Math.abs(e.data.peer.x - 9.25) < 0.01);
            assert.equal((await fetch(`${baseUrl}/api/koinonia/public/presence`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: gA.cookie }, body: JSON.stringify({ x: 9.25, z: -3.5, heading: 1.8, state: 'walking' }) })).status, 200);
            const moved = await moveP;
            assert.equal(moved.data.peer.displayName, 'Mika');
            assert.equal(moved.data.peer.state, 'walking');
        });

        await t.test('2. Broadcast-to-all greetings & Co-Op invites push live over SSE and block free text', async () => {
            const gA = await createGuest('Noah'), gB = await createGuest('Lia'), gC = await createGuest('Sam');
            for (const g of [gA, gB, gC]) await fetch(`${baseUrl}/api/koinonia/public/presence`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: g.cookie }, body: JSON.stringify({ x: 0, z: 5, state: 'standing' }) });
            if (sseB) sseB.close();
            sseB = await openSseReader(`${baseUrl}/api/koinonia/public/presence/stream`, gB.cookie);
            await sseB.waitForEvent((e) => e.event === 'snapshot');
            assert.equal((await fetch(`${baseUrl}/api/koinonia/public/cheers`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: gA.cookie }, body: JSON.stringify({ targetActorKey: '__ALL__', presetCode: 'hi_there', message: 'nope' }) })).status, 400);
            const gEvtP = sseB.waitForEvent((e) => e.event === 'inbox_event' && e.data.notification && e.data.notification.kind === 'greeting');
            const gRes = await fetch(`${baseUrl}/api/koinonia/public/cheers`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: gA.cookie }, body: JSON.stringify({ targetActorKey: '__ALL__', broadcastAll: true, presetCode: 'hi_there', emote: 'wave' }) });
            assert.equal(gRes.status, 200);
            const gData = await gRes.json();
            assert.equal(gData.broadcastAll, true);
            assert.ok(gData.deliveredCount >= 2);
            assert.equal((await gEvtP).data.notification.fromName, 'Noah');
            const cEvtP = sseB.waitForEvent((e) => e.event === 'inbox_event' && e.data.notification && e.data.notification.kind === 'coop_invite');
            const cRes = await fetch(`${baseUrl}/api/koinonia/public/peer-invite`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: gA.cookie }, body: JSON.stringify({ targetActorKey: '__ALL__', broadcastAll: true, inviteKind: 'coop', missionSlug: 'lantern-relay' }) });
            assert.equal(cRes.status, 200);
            const cData = await cRes.json();
            assert.equal(cData.broadcastAll, true);
            assert.equal(cData.code.length, 4);
            assert.equal((await cEvtP).data.notification.code, cData.code);
        });

        await t.test('3. Quick Actions UI, 180ms throttle, SSE client & v195 parity', () => {
            const root = path.resolve(__dirname, '..');
            const ehJs = fs.readFileSync(path.join(root, 'public/js/ember-haven-3d.js'), 'utf8');
            const ehCss = fs.readFileSync(path.join(root, 'public/css/ember-haven-3d.css'), 'utf8');
            const swJs = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');
            const faqHtml = fs.readFileSync(path.join(root, 'public/faq/index.html'), 'utf8');
            assert.match(ehJs, /PRESENCE_PUSH_THROTTLE_MS\s*=\s*180\b/);
            assert.match(ehJs, /EventSource\(['"]\/api\/koinonia\/public\/presence\/stream['"]/);
            assert.match(ehJs, /id="ehQuickActionsBtn"/);
            assert.match(ehJs, /openQuickActionsModal\(/);
            assert.match(ehJs, /data-eh-qa-target="__ALL__"/);
            assert.match(ehCss, /\.eh-right-fab-stack\b/);
            assert.match(swJs, /CACHE_NAME\s*=\s*['"]fog-portal-v195['"]/);
            assert.match(faqHtml, /v195/);
        });
    } finally {
        if (sseB) sseB.close();
        if (coopManager && typeof coopManager.dispose === 'function') coopManager.dispose();
        await new Promise((r) => server.close(r));
        await new Promise((r) => db.close(r));
    }
});
