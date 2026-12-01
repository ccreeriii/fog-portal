'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const { Duplex } = require('node:stream');
const test = require('node:test');

const fsp = fs.promises;
const repositoryRoot = path.resolve(__dirname, '..');

const EXPECTED_CANONICAL_MINISTRIES = [
    'General/No Specific Ministry',
    'Seraphs',
    'JOY',
    'Shepherds',
    'Watchtower',
    'Levites',
    'VOW',
    'Bezalel',
    'MHYH',
    'Lighthouse',
    'Genesis',
    'Torchbearers',
    'Others/External'
];

function run(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function (error) {
            if (error) return reject(error);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function get(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => (error ? reject(error) : resolve(row || null)));
    });
}

function all(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => (error ? reject(error) : resolve(rows || [])));
    });
}

function closeDatabase(database) {
    return new Promise((resolve, reject) => {
        database.close(error => (error ? reject(error) : resolve()));
    });
}

class MockSocket extends Duplex {
    constructor() {
        super({ highWaterMark: 4 * 1024 * 1024 });
        this.remoteAddress = '127.0.0.1';
        this.encrypted = false;
        this.chunks = [];
    }
    _read() {}
    _write(chunk, encoding, callback) {
        this.chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
        callback();
    }
    destroy() {
        return this;
    }
}

function dispatchExpressRequest(app, pathname, { method = 'GET', cookie, body } = {}) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const socket = new MockSocket();
        const req = new http.IncomingMessage(socket);
        req._read = () => {};
        req.method = method.toUpperCase();
        req.url = pathname;
        req.originalUrl = pathname;
        req.headers = { host: 'isolated.test' };
        if (cookie) req.headers.cookie = cookie;

        let rawBody = null;
        if (body !== undefined) {
            rawBody = Buffer.from(JSON.stringify(body), 'utf8');
            req.headers['content-type'] = 'application/json';
            req.headers['content-length'] = String(rawBody.length);
        }

        const res = new http.ServerResponse(req);
        res.assignSocket(socket);

        const bodyBuffers = [];
        const originalWrite = res.write.bind(res);
        const originalEnd = res.end.bind(res);

        const finishResponse = () => {
            if (settled) return;
            settled = true;
            const text = Buffer.concat(bodyBuffers).toString('utf8');
            let json = null;
            try {
                json = JSON.parse(text);
            } catch {
                json = null;
            }
            resolve({
                status: res.statusCode,
                contentType: String(res.getHeader('content-type') || ''),
                json,
                text
            });
        };

        res.write = (chunk, encoding, callback) => {
            if (chunk) {
                bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'));
            }
            return originalWrite(chunk, encoding, callback);
        };

        res.end = (chunk, encoding, callback) => {
            if (chunk && typeof chunk !== 'function') {
                bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'));
            }
            const result = originalEnd(chunk, encoding, callback);
            finishResponse();
            return result;
        };

        res.once('finish', finishResponse);
        res.once('error', err => {
            if (!settled) {
                settled = true;
                reject(err);
            }
        });

        if (rawBody) req.push(rawBody);
        req.push(null);

        app(req, res, err => {
            if (err && !settled) {
                settled = true;
                reject(err);
            }
        });
    });
}

async function createIsolatedApplication() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-wave2d-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public'), { recursive: true });
        for (const directory of ['terms', 'privacy']) {
            await fsp.cp(
                path.join(repositoryRoot, 'public', directory),
                path.join(temporaryRoot, 'public', directory),
                { recursive: true }
            );
        }
        await fsp.writeFile(
            path.join(temporaryRoot, 'public', 'index.html'),
            '<!doctype html><title>Wave 2D Test</title>'
        );

        const nodeModulesDir = path.join(repositoryRoot, 'node_modules');
        process.env.NODE_PATH = previousNodePath
            ? `${nodeModulesDir}${path.delimiter}${previousNodePath}`
            : nodeModulesDir;
        Module._initPaths();

        const serverSource = await fsp.readFile(path.join(repositoryRoot, 'server.js'), 'utf8');
        const exportHook = [
            'module.exports = {',
            '    app,',
            '    db,',
            '    sessionStore,',
            '    legalAcceptanceStore,',
            '    ready: applyDeterministicRuntimeMigration()',
            '};'
        ].join('\n');
        const isolatedSource = serverSource
            .replace('void runDatabaseBackup();', 'void Promise.resolve();')
            .replace(
                'setInterval(() => { void runDatabaseBackup(); }, 1000 * 60 * 60);',
                'setInterval(() => {}, 1000 * 60 * 60).unref();'
            )
            .replace(
                "cron.schedule('0 9 * * 1',",
                "((expression, task, options) => ({ stop() {} }))('0 9 * * 1',"
            )
            .replace('startServerAfterRuntimeSchemaReady();', exportHook);
        assert.notEqual(isolatedSource, serverSource);

        const isolatedServerPath = path.join(temporaryRoot, 'server.js');
        await fsp.writeFile(isolatedServerPath, isolatedSource);

        application = require(isolatedServerPath);
        await application.ready;

        return {
            ...application,
            temporaryRoot,
            request(pathname, options) {
                return dispatchExpressRequest(application.app, pathname, options);
            },
            async close() {
                if (application && application.db) {
                    await closeDatabase(application.db).catch(() => {});
                }
                if (previousNodePath === undefined) {
                    delete process.env.NODE_PATH;
                } else {
                    process.env.NODE_PATH = previousNodePath;
                }
                Module._initPaths();
                await fsp.rm(temporaryRoot, {
                    recursive: true,
                    force: true,
                    maxRetries: 5,
                    retryDelay: 100
                }).catch(() => {});
            }
        };
    } catch (error) {
        if (application && application.db) {
            await closeDatabase(application.db).catch(() => {});
        }
        if (previousNodePath === undefined) {
            delete process.env.NODE_PATH;
        } else {
            process.env.NODE_PATH = previousNodePath;
        }
        Module._initPaths();
        await fsp.rm(temporaryRoot, { recursive: true, force: true }).catch(() => {});
        throw error;
    }
}

async function seedLeaderSession(isolated, { username, email, name, permissions }) {
    const loginKey = username || email;
    const youthInsert = await run(
        isolated.db,
        `INSERT INTO youth (name, age, email, mobile, social_media, birthday, parents_name, qr_code, address, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [name, 25, email, '09170000009', '@wave2d', '2001-01-01', 'Guardian', loginKey, 'IEC Center']
    );
    const userInsert = await run(
        isolated.db,
        `INSERT INTO users (username, permissions, youth_id, created_at)
         VALUES (?, ?, ?, datetime('now'))`,
        [loginKey, JSON.stringify(permissions), youthInsert.lastID]
    );
    const legalResult = await isolated.legalAcceptanceStore.acceptCurrentPolicies({
        userId: userInsert.lastID,
        accepted: true
    });
    assert.equal(legalResult.accepted, true);

    const sessionId = `wave2d-${userInsert.lastID}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    isolated.sessionStore.set(sessionId, {
        userId: userInsert.lastID,
        youthId: youthInsert.lastID,
        username: loginKey,
        createdAt: Date.now(),
        expiresAt: Date.now() + 600_000
    });
    return {
        youthId: youthInsert.lastID,
        userId: userInsert.lastID,
        cookie: `koinonia_session=${sessionId}`
    };
}

test('Wave 2D — Canonical 13-ministry list, ministry_label persistence & bidirectional Event<->Booking linking', async (t) => {
    const isolated = await createIsolatedApplication();
    t.after(async () => {
        await isolated.close();
    });

    // Seed one matching ministry row ("Seraphs") to verify case-insensitive resolution
    const seraphsRow = await run(isolated.db, `INSERT INTO ministries (name) VALUES ('Seraphs')`);
    const leader = await seedLeaderSession(isolated, {
        username: 'wave2d_leader',
        email: 'wave2d.leader@example.test',
        name: 'Wave 2D Leader',
        permissions: ['access_events', 'add_entries', 'access_bookings', 'request_bookings', 'approve_bookings']
    });

    await t.test('1. GET /api/bookings/meta returns exact 13 canonical ministries without polluting ministries table', async () => {
        const metaRes = await isolated.request('/api/bookings/meta', { cookie: leader.cookie });
        assert.equal(metaRes.status, 200);
        assert.ok(Array.isArray(metaRes.json.ministries));
        assert.deepEqual(
            metaRes.json.ministries.map(m => m.label),
            EXPECTED_CANONICAL_MINISTRIES
        );

        const general = metaRes.json.ministries[0];
        const seraphs = metaRes.json.ministries[1];
        const others = metaRes.json.ministries[12];
        assert.equal(general.ministry_id, null);
        assert.equal(seraphs.ministry_id, seraphsRow.lastID);
        assert.equal(others.ministry_id, null);

        // Verify directory table was NOT polluted with General/No Specific Ministry or Others/External
        const dirRows = await all(isolated.db, 'SELECT name FROM ministries');
        const dirNames = dirRows.map(r => r.name);
        assert.equal(dirNames.includes('General/No Specific Ministry'), false);
        assert.equal(dirNames.includes('Others/External'), false);
    });

    await t.test('2. Bookings persist ministry_label (Others/External & Seraphs) across bookings, calendar feed & insights', async () => {
        const metaRes = await isolated.request('/api/bookings/meta', { cookie: leader.cookie });
        const spaceId = metaRes.json.spaces[0].id;

        const b1 = await isolated.request('/api/bookings', {
            method: 'POST',
            cookie: leader.cookie,
            body: {
                space_id: spaceId,
                title: 'Guest Fellowship Night',
                ministry_label: 'Others/External',
                pic_name: 'Guest Coordinator',
                start_at: '2026-12-10 18:00',
                end_at: '2026-12-10 20:00',
                expected_attendees: 40,
                house_rules_accepted: true,
                create_linked_event: false,
                auto_approve: true
            }
        });
        assert.equal(b1.status, 201);
        assert.equal(b1.json.booking.ministry_label, 'Others/External');
        assert.equal(b1.json.booking.ministry_name, 'Others/External');
        assert.equal(b1.json.booking.ministry_id, null);

        const b2 = await isolated.request('/api/bookings', {
            method: 'POST',
            cookie: leader.cookie,
            body: {
                space_id: spaceId,
                title: 'Seraphs Intercession',
                ministry_label: 'Seraphs',
                pic_name: 'Seraphs PIC',
                start_at: '2026-12-11 09:00',
                end_at: '2026-12-11 11:00',
                expected_attendees: 20,
                house_rules_accepted: true,
                create_linked_event: false,
                auto_approve: true
            }
        });
        assert.equal(b2.status, 201);
        assert.equal(b2.json.booking.ministry_label, 'Seraphs');
        assert.equal(b2.json.booking.ministry_name, 'Seraphs');
        assert.equal(b2.json.booking.ministry_id, seraphsRow.lastID);

        const feedRes = await isolated.request('/api/calendar/feed?start=2026-12-01&end=2026-12-31', { cookie: leader.cookie });
        assert.equal(feedRes.status, 200);
        const extItem = feedRes.json.items.find(i => i.title === 'Guest Fellowship Night');
        const seraphsItem = feedRes.json.items.find(i => i.title === 'Seraphs Intercession');
        assert.equal(extItem.ministryName, 'Others/External');
        assert.equal(seraphsItem.ministryName, 'Seraphs');

        const insightsRes = await isolated.request('/api/bookings/insights?start=2026-12-01&end=2026-12-31', { cookie: leader.cookie });
        assert.equal(insightsRes.status, 200);
        const minNames = insightsRes.json.byMinistry.map(m => m.ministryName);
        assert.ok(minNames.includes('Others/External'));
        assert.ok(minNames.includes('Seraphs'));
    });

    await t.test('3. POST /api/events returns id, linking prevents double-link (409), and approval creates zero duplicate events', async () => {
        const evtRes = await isolated.request('/api/events', {
            method: 'POST',
            cookie: leader.cookie,
            body: {
                name: 'Advent Worship Night',
                event_date: '2026-12-15',
                time_start: '18:00',
                venue: ''
            }
        });
        assert.equal(evtRes.status, 200);
        assert.ok(Number.isInteger(evtRes.json.id) && evtRes.json.id > 0, 'POST /api/events must return created event id');
        const createdEventId = evtRes.json.id;

        const metaBefore = await isolated.request('/api/bookings/meta', { cookie: leader.cookie });
        assert.ok(metaBefore.json.linkableEvents.some(e => e.id === createdEventId));
        const spaceId = metaBefore.json.spaces[0].id;

        const eventsCountBefore = (await get(isolated.db, 'SELECT COUNT(*) AS cnt FROM events')).cnt;

        // Create pending booking linked to createdEventId
        const linkedBooking = await isolated.request('/api/bookings', {
            method: 'POST',
            cookie: leader.cookie,
            body: {
                space_id: spaceId,
                event_id: createdEventId,
                title: 'Advent Worship Night',
                ministry_label: 'Levites',
                pic_name: 'Levites Leader',
                start_at: '2026-12-15 18:00',
                end_at: '2026-12-15 21:00',
                expected_attendees: 100,
                house_rules_accepted: true,
                create_linked_event: true
            }
        });
        assert.equal(linkedBooking.status, 201);
        assert.equal(linkedBooking.json.booking.event_id, createdEventId);
        assert.equal(linkedBooking.json.booking.create_linked_event, 0);

        // Attempting to double-link a second booking to the same event_id must return 409
        const doubleLink = await isolated.request('/api/bookings', {
            method: 'POST',
            cookie: leader.cookie,
            body: {
                space_id: spaceId,
                event_id: createdEventId,
                title: 'Duplicate Link Attempt',
                ministry_label: 'Levites',
                pic_name: 'Levites Leader',
                start_at: '2026-12-16 18:00',
                end_at: '2026-12-16 20:00',
                house_rules_accepted: true
            }
        });
        assert.equal(doubleLink.status, 409);

        // Approve the linked booking — must NOT create a duplicate row in events and must populate empty venue
        const approveRes = await isolated.request(`/api/bookings/${linkedBooking.json.booking.id}/review`, {
            method: 'POST',
            cookie: leader.cookie,
            body: { decision: 'approved' }
        });
        assert.equal(approveRes.status, 200);
        assert.equal(approveRes.json.event_id, createdEventId);

        const eventsCountAfter = (await get(isolated.db, 'SELECT COUNT(*) AS cnt FROM events')).cnt;
        assert.equal(eventsCountAfter, eventsCountBefore, 'Approving an already-linked booking must NOT create a duplicate event row');

        const updatedEvent = await get(isolated.db, 'SELECT venue FROM events WHERE id = ?', [createdEventId]);
        assert.match(updatedEvent.venue, /FOG Ministry Center/i);
    });

    await t.test('4. Wave 2E: Required PIC, rich non-PII 409 conflicts, and 1-tap self-preregister in My Schedule', async () => {
        const metaRes = await isolated.request('/api/bookings/meta', { cookie: leader.cookie });
        const spaceId = metaRes.json.spaces[0].id;

        // Missing PIC must return 400
        const missingPic = await isolated.request('/api/bookings', {
            method: 'POST',
            cookie: leader.cookie,
            body: {
                space_id: spaceId,
                title: 'Missing PIC Booking',
                ministry_label: 'Seraphs',
                start_at: '2026-12-20 09:00',
                end_at: '2026-12-20 11:00',
                house_rules_accepted: true
            }
        });
        assert.equal(missingPic.status, 400);
        assert.match(missingPic.json.error, /Person-in-Charge/i);

        // Overlapping booking on 2026-12-11 09:30-10:30 (conflicts with Seraphs Intercession by Seraphs PIC)
        const clash = await isolated.request('/api/bookings', {
            method: 'POST',
            cookie: leader.cookie,
            body: {
                space_id: spaceId,
                title: 'Overlapping Meeting',
                ministry_label: 'JOY',
                pic_name: 'JOY Leader',
                start_at: '2026-12-11 09:30',
                end_at: '2026-12-11 10:30',
                house_rules_accepted: true
            }
        });
        assert.equal(clash.status, 409);
        const conflictDetail = clash.json.conflicts[0].conflicts[0];
        assert.equal(conflictDetail.type, 'booking');
        assert.equal(conflictDetail.title, 'Seraphs Intercession');
        assert.equal(conflictDetail.pic_name, 'Seraphs PIC');
        assert.equal(conflictDetail.ministry_name, 'Seraphs');
        assert.equal(conflictDetail.start_at, '2026-12-11 09:00');
        assert.equal(conflictDetail.end_at, '2026-12-11 11:00');
        assert.equal(conflictDetail.email, undefined);
        assert.equal(conflictDetail.mobile, undefined);

        // Self-preregister requires auth
        const evtRow = await get(isolated.db, 'SELECT id FROM events ORDER BY id DESC LIMIT 1');
        const unauthPrereg = await isolated.request(`/api/calendar/events/${evtRow.id}/self-preregister`, {
            method: 'POST'
        });
        assert.equal(unauthPrereg.status, 401);

        // First call registers, second call is idempotent
        const prereg1 = await isolated.request(`/api/calendar/events/${evtRow.id}/self-preregister`, {
            method: 'POST',
            cookie: leader.cookie
        });
        assert.equal(prereg1.status, 200);
        assert.equal(prereg1.json.success, true);
        assert.equal(prereg1.json.alreadyRegistered, false);
        assert.equal(prereg1.json.sharePath, `/?event=${evtRow.id}`);

        const prereg2 = await isolated.request(`/api/calendar/events/${evtRow.id}/self-preregister`, {
            method: 'POST',
            cookie: leader.cookie
        });
        assert.equal(prereg2.status, 200);
        assert.equal(prereg2.json.alreadyRegistered, true);

        // Feed includes event in myPreregisteredEventIds and under my_schedule layer
        const feedRes = await isolated.request('/api/calendar/feed?start=2026-12-01&end=2026-12-31&layers=my_schedule', {
            cookie: leader.cookie
        });
        assert.equal(feedRes.status, 200);
        assert.ok(feedRes.json.myPreregisteredEventIds.includes(evtRow.id));
        assert.ok(feedRes.json.items.some(i => i.sourceType === 'preregistered' && i.linkedEventId === evtRow.id));
    });
});
