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
        super();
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
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-wave2a-bookings-'));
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
            '<!doctype html><title>Wave 2A Booking API Test</title>'
        );

        const nodeModulesDir = path.join(repositoryRoot, 'node_modules');
        assert.ok(
            fs.existsSync(path.join(nodeModulesDir, 'express', 'package.json')),
            'repository node_modules must be installed'
        );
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
            '    initializeBookingsCalendarSchema,',
            '    BOOTSTRAP_STRONG_ADMIN_USERNAME,',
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
        assert.equal(application.db.filename, path.join(temporaryRoot, 'fog_community.db'));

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
        await fsp.rm(temporaryRoot, {
            recursive: true,
            force: true,
            maxRetries: 5,
            retryDelay: 100
        }).catch(() => {});
        throw error;
    }
}

async function createMember(application, {
    name,
    email,
    mobile = '09170000001',
    parentsName = 'Guardian Name',
    address = '123 Test Street',
    permissions = [],
    username
}) {
    const loginKey = username || email;
    const youth = await run(
        application.db,
        `INSERT INTO youth (name, age, email, mobile, social_media, birthday, parents_name, qr_code, address, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [name, 22, email, mobile, '@testmember', '2004-04-04', parentsName, loginKey, address]
    );
    const user = await run(
        application.db,
        `INSERT INTO users (username, permissions, youth_id, created_at)
         VALUES (?, ?, ?, datetime('now'))`,
        [loginKey, JSON.stringify(permissions), youth.lastID]
    );
    const legalResult = await application.legalAcceptanceStore.acceptCurrentPolicies({
        userId: user.lastID,
        accepted: true
    });
    assert.equal(legalResult.accepted, true);

    const sessionId = `wave2a-${user.lastID}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    application.sessionStore.set(sessionId, {
        userId: user.lastID,
        youthId: youth.lastID,
        username: loginKey,
        createdAt: Date.now(),
        expiresAt: Date.now() + 600_000
    });

    return {
        youthId: youth.lastID,
        userId: user.lastID,
        username: loginKey,
        name,
        cookie: `koinonia_session=${sessionId}`
    };
}

test('Wave 2A — IEC Center Booking Schema, RBAC & Core API', { concurrency: false }, async t => {
    const appCtx = await createIsolatedApplication();
    t.after(() => appCtx.close());

    const ordinary = await createMember(appCtx, {
        name: 'Ordinary Member',
        email: 'ordinary@invalid.test',
        mobile: '09171111111',
        parentsName: 'Ordinary Parent',
        address: 'Private Street 1',
        permissions: []
    });
    const viewer = await createMember(appCtx, {
        name: 'Booking Viewer',
        email: 'viewer@invalid.test',
        permissions: ['access_bookings']
    });
    const requesterA = await createMember(appCtx, {
        name: 'Worship Lead A',
        email: 'requester.a@invalid.test',
        permissions: ['request_bookings']
    });
    const requesterB = await createMember(appCtx, {
        name: 'Youth Lead B',
        email: 'requester.b@invalid.test',
        permissions: ['request_bookings']
    });
    const approver = await createMember(appCtx, {
        name: 'Center Approver',
        email: 'approver@invalid.test',
        permissions: ['approve_bookings']
    });
    const delegateAdmin = await createMember(appCtx, {
        name: 'Delegate Admin',
        email: 'delegate@invalid.test',
        permissions: ['access_permissions']
    });

    const ministry = await run(
        appCtx.db,
        `INSERT INTO ministries (name, description, created_at) VALUES (?, ?, datetime('now'))`,
        ['Worship Ministry', 'Music and praise team']
    );

    let defaultSpaceId;
    let defaultResourceIds = [];

    await t.test('1. Schema initialization is idempotent and seeds FOG Ministry Center + 5 default resources', async () => {
        // Re-run initializer to verify idempotency
        await appCtx.initializeBookingsCalendarSchema(appCtx.db);
        await appCtx.initializeBookingsCalendarSchema(appCtx.db);

        const tables = await all(
            appCtx.db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (
                'facility_spaces', 'facility_resources', 'facility_bookings',
                'facility_booking_resources', 'facility_blackouts',
                'calendar_milestones', 'calendar_subscriptions'
            )`
        );
        assert.equal(tables.length, 7);

        const idx = await get(
            appCtx.db,
            `SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_facility_bookings_schedule'`
        );
        assert.ok(idx, 'idx_facility_bookings_schedule must exist');

        const spaces = await all(appCtx.db, 'SELECT * FROM facility_spaces ORDER BY id ASC');
        assert.equal(spaces.length, 1);
        assert.equal(spaces[0].slug, 'fog-iec-center');
        assert.equal(spaces[0].name, 'FOG Ministry Center');
        assert.equal(spaces[0].location_label, 'IEC / IC3 Convention Center');
        assert.equal(spaces[0].is_active, 1);
        defaultSpaceId = spaces[0].id;

        const resources = await all(appCtx.db, 'SELECT * FROM facility_resources ORDER BY id ASC');
        assert.equal(resources.length, 5);
        assert.deepEqual(
            resources.map(r => r.name),
            [
                'Sound System',
                'Projector / TV',
                'Worship Instruments',
                'Chairs & Tables Setup',
                'Air Conditioning'
            ]
        );
        defaultResourceIds = resources.map(r => r.id);
    });

    await t.test('2. RBAC enforcement across unauthenticated, ordinary, viewer, requester, approver, and delegation', async () => {
        // Unauthenticated -> 401
        for (const [method, url, body] of [
            ['GET', '/api/bookings/meta'],
            ['GET', '/api/bookings'],
            ['POST', '/api/bookings/preview-recurring', { start_at: '2026-12-06 09:00', end_at: '2026-12-06 11:00' }],
            ['POST', '/api/bookings', { space_id: defaultSpaceId, title: 'Unauth', start_at: '2026-12-06 09:00', end_at: '2026-12-06 11:00', house_rules_accepted: true }],
            ['GET', '/api/bookings/blackouts'],
            ['POST', '/api/bookings/blackouts', { title: 'Unauth', start_at: '2026-12-06 09:00', end_at: '2026-12-06 11:00' }],
            ['POST', '/api/bookings/1/review', { decision: 'approved' }]
        ]) {
            const res = await appCtx.request(url, { method, body });
            assert.equal(res.status, 401, `Expected 401 for unauth ${method} ${url}, got ${res.status}`);
        }

        // Ordinary permissions:[] -> 403 everywhere
        for (const [method, url, body] of [
            ['GET', '/api/bookings/meta'],
            ['GET', '/api/bookings'],
            ['POST', '/api/bookings/preview-recurring', { start_at: '2026-12-06 09:00', end_at: '2026-12-06 11:00' }],
            ['POST', '/api/bookings', { space_id: defaultSpaceId, title: 'Denied', start_at: '2026-12-06 09:00', end_at: '2026-12-06 11:00', house_rules_accepted: true }],
            ['GET', '/api/bookings/blackouts'],
            ['POST', '/api/bookings/blackouts', { title: 'Denied', start_at: '2026-12-06 09:00', end_at: '2026-12-06 11:00' }],
            ['GET', '/api/youth']
        ]) {
            const res = await appCtx.request(url, { method, cookie: ordinary.cookie, body });
            assert.equal(res.status, 403, `Expected 403 for ordinary member on ${method} ${url}, got ${res.status}`);
        }

        // access_bookings viewer -> can read meta/bookings/blackouts & pick non-PII PIC, cannot request/approve
        const viewerMeta = await appCtx.request('/api/bookings/meta', { cookie: viewer.cookie });
        assert.equal(viewerMeta.status, 200);
        assert.deepEqual(viewerMeta.json.capabilities, { canAccess: true, canRequest: false, canApprove: false });
        assert.equal(viewerMeta.json.spaces.length, 1);
        assert.equal(viewerMeta.json.resources.length, 5);
        assert.equal(viewerMeta.json.ministries.length, 13);
        assert.equal(viewerMeta.json.ministries[0].label, 'General/No Specific Ministry');

        const viewerSubmit = await appCtx.request('/api/bookings', {
            method: 'POST',
            cookie: viewer.cookie,
            body: { space_id: defaultSpaceId, title: 'Viewer Try', start_at: '2026-12-06 09:00', end_at: '2026-12-06 11:00', house_rules_accepted: true }
        });
        assert.equal(viewerSubmit.status, 403);

        // request_bookings -> can pick non-PII PIC via /api/youth (zero PII leaked), cannot review or create blackouts
        const picRes = await appCtx.request('/api/youth', { cookie: requesterA.cookie });
        assert.equal(picRes.status, 200);
        assert.ok(Array.isArray(picRes.json) && picRes.json.length >= 4);
        for (const member of picRes.json) {
            assert.deepEqual(Object.keys(member).sort(), ['id', 'name']);
            assert.equal(member.email, undefined);
            assert.equal(member.mobile, undefined);
            assert.equal(member.parents_name, undefined);
            assert.equal(member.address, undefined);
        }

        const reqBlackout = await appCtx.request('/api/bookings/blackouts', {
            method: 'POST',
            cookie: requesterA.cookie,
            body: { title: 'Blocked', start_at: '2026-12-25 00:00', end_at: '2026-12-25 23:59' }
        });
        assert.equal(reqBlackout.status, 403);

        // Rotating approver delegation via PUT /api/youth/:id/permissions accepts the 3 new permission keys
        const delegateToggle = await appCtx.request(`/api/youth/${viewer.youthId}/permissions`, {
            method: 'PUT',
            cookie: delegateAdmin.cookie,
            body: { permissions: ['access_bookings', 'request_bookings', 'approve_bookings'] }
        });
        assert.equal(delegateToggle.status, 200);
        assert.equal(delegateToggle.json.success, true);

        // Restore viewer back to access_bookings only
        const delegateRestore = await appCtx.request(`/api/youth/${viewer.youthId}/permissions`, {
            method: 'PUT',
            cookie: delegateAdmin.cookie,
            body: { permissions: ['access_bookings'] }
        });
        assert.equal(delegateRestore.status, 200);
    });

    await t.test('3. Request submission, atomic approval -> linked events row, visibility scoping, edit & cancel', async () => {
        // Missing house_rules_accepted must be rejected with 400
        const badRules = await appCtx.request('/api/bookings', {
            method: 'POST',
            cookie: requesterA.cookie,
            body: {
                space_id: defaultSpaceId,
                title: 'Worship Night',
                start_at: '2026-12-10 10:00',
                end_at: '2026-12-10 12:00',
                house_rules_accepted: false
            }
        });
        assert.equal(badRules.status, 400);

        // Valid request by requesterA; spoofed actor/requested_by_user_id/auto_approve must be ignored
        const createRes = await appCtx.request('/api/bookings', {
            method: 'POST',
            cookie: requesterA.cookie,
            body: {
                space_id: defaultSpaceId,
                ministry_id: ministry.lastID,
                title: 'Youth Worship Night',
                purpose: 'Monthly praise and worship gathering',
                start_at: '2026-12-10 10:00',
                end_at: '2026-12-10 12:00',
                setup_minutes: 30,
                teardown_minutes: 30,
                expected_attendees: 60,
                pic_youth_id: ordinary.youthId,
                resource_ids: [defaultResourceIds[0], defaultResourceIds[1]],
                create_linked_event: true,
                house_rules_accepted: true,
                auto_approve: true,
                requested_by_user_id: approver.userId,
                actor: 'Spoofed Superadmin'
            }
        });
        assert.equal(createRes.status, 201);
        const booking = createRes.json.booking;
        assert.equal(booking.status, 'pending');
        assert.equal(booking.requested_by_user_id, requesterA.userId);
        assert.equal(booking.pic_youth_id, ordinary.youthId);
        assert.equal(booking.pic_name, ordinary.name);
        assert.equal(booking.event_id, null);
        assert.deepEqual(booking.resource_ids, [defaultResourceIds[0], defaultResourceIds[1]]);

        // Requester cannot review own booking (403)
        const selfReview = await appCtx.request(`/api/bookings/${booking.id}/review`, {
            method: 'POST',
            cookie: requesterA.cookie,
            body: { decision: 'approved' }
        });
        assert.equal(selfReview.status, 403);

        // Visibility scoping while pending: requesterA & approver see it; requesterB does NOT
        const listA = await appCtx.request('/api/bookings', { cookie: requesterA.cookie });
        assert.equal(listA.status, 200);
        assert.ok(listA.json.bookings.some(b => b.id === booking.id));

        const listB = await appCtx.request('/api/bookings', { cookie: requesterB.cookie });
        assert.equal(listB.status, 200);
        assert.ok(!listB.json.bookings.some(b => b.id === booking.id));

        const listApprover = await appCtx.request('/api/bookings', { cookie: approver.cookie });
        assert.equal(listApprover.status, 200);
        assert.ok(listApprover.json.bookings.some(b => b.id === booking.id));

        // requesterB cannot edit or cancel requesterA's booking (403)
        const crossEdit = await appCtx.request(`/api/bookings/${booking.id}`, {
            method: 'PUT',
            cookie: requesterB.cookie,
            body: { title: 'Hijacked Title' }
        });
        assert.equal(crossEdit.status, 403);

        const crossCancel = await appCtx.request(`/api/bookings/${booking.id}/cancel`, {
            method: 'POST',
            cookie: requesterB.cookie
        });
        assert.equal(crossCancel.status, 403);

        // Approver approves -> atomically creates linked row in events and saves event_id
        const approveRes = await appCtx.request(`/api/bookings/${booking.id}/review`, {
            method: 'POST',
            cookie: approver.cookie,
            body: { decision: 'approved', review_notes: 'Approved for IEC Center' }
        });
        assert.equal(approveRes.status, 200);
        assert.equal(approveRes.json.booking.status, 'approved');
        assert.equal(approveRes.json.booking.reviewed_by_user_id, approver.userId);
        assert.equal(approveRes.json.booking.review_notes, 'Approved for IEC Center');
        assert.ok(Number.isInteger(approveRes.json.booking.event_id) && approveRes.json.booking.event_id > 0);

        const linkedEvent = await get(
            appCtx.db,
            'SELECT * FROM events WHERE id = ?',
            [approveRes.json.booking.event_id]
        );
        assert.ok(linkedEvent, 'Linked event row must exist in events table');
        assert.equal(linkedEvent.name, 'Youth Worship Night');
        assert.equal(linkedEvent.event_date, '2026-12-10');
        assert.equal(linkedEvent.time_start, '10:00');
        assert.ok(linkedEvent.venue.includes('FOG Ministry Center'));
        assert.ok(linkedEvent.venue.includes('IEC / IC3 Convention Center'));
        assert.equal(linkedEvent.event_points, 10);

        // Now requesterB CAN see the approved booking in GET /api/bookings
        const listBAfter = await appCtx.request('/api/bookings', { cookie: requesterB.cookie });
        assert.ok(listBAfter.json.bookings.some(b => b.id === booking.id));

        // Verify activity_logs recorded under canonical approver identity
        const auditRow = await get(
            appCtx.db,
            `SELECT username, action, details FROM activity_logs WHERE action = 'BOOKING_APPROVED' ORDER BY id DESC LIMIT 1`
        );
        assert.ok(auditRow);
        assert.equal(auditRow.username, approver.username);
    });

    await t.test('4. Exact overlap rejection: setup/teardown buffer collision, parent/child space blocking, blackout collision & race-safe review', async () => {
        // Existing approved booking on 2026-12-10 is 10:00-12:00 with 30m setup & 30m teardown -> effective 09:30-12:30.

        // (a) Teardown buffer collision: 12:15-14:00 overlaps 12:30 effective end -> 409
        const teardownClash = await appCtx.request('/api/bookings', {
            method: 'POST',
            cookie: requesterB.cookie,
            body: {
                space_id: defaultSpaceId,
                title: 'Teardown Clash',
                pic_name: 'Requester B',
                start_at: '2026-12-10 12:15',
                end_at: '2026-12-10 14:00',
                setup_minutes: 0,
                teardown_minutes: 0,
                house_rules_accepted: true
            }
        });
        assert.equal(teardownClash.status, 409);
        assert.equal(teardownClash.json.conflicts[0].conflicts[0].type, 'booking');

        // (b) Setup buffer collision: 08:00-09:15 with 30m teardown -> effective end 09:45 overlaps 09:30 -> 409
        const setupClash = await appCtx.request('/api/bookings', {
            method: 'POST',
            cookie: requesterB.cookie,
            body: {
                space_id: defaultSpaceId,
                title: 'Setup Clash',
                pic_name: 'Requester B',
                start_at: '2026-12-10 08:00',
                end_at: '2026-12-10 09:15',
                setup_minutes: 0,
                teardown_minutes: 30,
                house_rules_accepted: true
            }
        });
        assert.equal(setupClash.status, 409);

        // (c) Exact boundary back-to-back: 12:30-14:00 with 0 setup -> allowed (201)
        const adjacentOk = await appCtx.request('/api/bookings', {
            method: 'POST',
            cookie: requesterB.cookie,
            body: {
                space_id: defaultSpaceId,
                title: 'Afternoon Core Meeting',
                pic_name: 'Requester B',
                start_at: '2026-12-10 12:30',
                end_at: '2026-12-10 14:00',
                setup_minutes: 0,
                teardown_minutes: 0,
                house_rules_accepted: true
            }
        });
        assert.equal(adjacentOk.status, 201);

        // (d) Parent/child space blocking: add child room under defaultSpaceId and attempt overlap -> 409
        const childSpace = await run(
            appCtx.db,
            `INSERT INTO facility_spaces (slug, name, location_label, parent_space_id, is_active)
             VALUES ('iec-prayer-room', 'Prayer Room', 'IEC / IC3 Convention Center', ?, 1)`,
            [defaultSpaceId]
        );
        const childClash = await appCtx.request('/api/bookings', {
            method: 'POST',
            cookie: requesterB.cookie,
            body: {
                space_id: childSpace.lastID,
                title: 'Child Room Overlap',
                pic_name: 'Requester B',
                start_at: '2026-12-10 10:30',
                end_at: '2026-12-10 11:30',
                house_rules_accepted: true
            }
        });
        assert.equal(childClash.status, 409);

        // (e) Center blackout collision -> 409, then delete blackout -> allowed
        const blackoutCreate = await appCtx.request('/api/bookings/blackouts', {
            method: 'POST',
            cookie: approver.cookie,
            body: {
                space_id: null,
                title: 'IEC Annual Maintenance',
                reason: 'Aircon servicing',
                start_at: '2026-12-12 08:00',
                end_at: '2026-12-12 18:00'
            }
        });
        assert.equal(blackoutCreate.status, 201);
        const blackoutId = blackoutCreate.json.blackout.id;

        const blackoutClash = await appCtx.request('/api/bookings', {
            method: 'POST',
            cookie: requesterA.cookie,
            body: {
                space_id: defaultSpaceId,
                title: 'Saturday Fellowship',
                pic_name: 'Requester A',
                start_at: '2026-12-12 10:00',
                end_at: '2026-12-12 12:00',
                house_rules_accepted: true
            }
        });
        assert.equal(blackoutClash.status, 409);
        assert.equal(blackoutClash.json.conflicts[0].conflicts[0].type, 'blackout');
        assert.equal(blackoutClash.json.conflicts[0].conflicts[0].blackout_id, blackoutId);

        const blackoutDelete = await appCtx.request(`/api/bookings/blackouts/${blackoutId}`, {
            method: 'DELETE',
            cookie: approver.cookie
        });
        assert.equal(blackoutDelete.status, 200);

        // (f) Race-safe review check: two pending bookings on the same future slot -> first approves, second fails with 409
        const pending1 = await appCtx.request('/api/bookings', {
            method: 'POST',
            cookie: requesterA.cookie,
            body: {
                space_id: defaultSpaceId,
                title: 'Competing Booking 1',
                pic_name: 'Requester A',
                start_at: '2026-12-15 15:00',
                end_at: '2026-12-15 17:00',
                create_linked_event: false,
                house_rules_accepted: true
            }
        });
        const pending2 = await appCtx.request('/api/bookings', {
            method: 'POST',
            cookie: requesterB.cookie,
            body: {
                space_id: defaultSpaceId,
                title: 'Competing Booking 2',
                pic_name: 'Requester B',
                start_at: '2026-12-15 15:30',
                end_at: '2026-12-15 17:30',
                create_linked_event: false,
                house_rules_accepted: true
            }
        });
        assert.equal(pending1.status, 201);
        assert.equal(pending2.status, 201);

        const review1 = await appCtx.request(`/api/bookings/${pending1.json.booking.id}/review`, {
            method: 'POST',
            cookie: approver.cookie,
            body: { decision: 'approved' }
        });
        assert.equal(review1.status, 200);

        const review2 = await appCtx.request(`/api/bookings/${pending2.json.booking.id}/review`, {
            method: 'POST',
            cookie: approver.cookie,
            body: { decision: 'approved' }
        });
        assert.equal(review2.status, 409);

        // Owner can cancel their own pending booking
        const cancelRes = await appCtx.request(`/api/bookings/${pending2.json.booking.id}/cancel`, {
            method: 'POST',
            cookie: requesterB.cookie,
            body: { reason: 'Moving to next week' }
        });
        assert.equal(cancelRes.status, 200);
        assert.equal(cancelRes.json.booking.status, 'cancelled');
    });

    await t.test('5. Recurring weekly conflict preview accurately flags clashing week and skip_conflicts creates clean series', async () => {
        // Auto-approve a conflicting event on Week 2 (2026-12-21 14:30-15:30) as approver
        const week2Blocker = await appCtx.request('/api/bookings', {
            method: 'POST',
            cookie: approver.cookie,
            body: {
                space_id: defaultSpaceId,
                title: 'Christmas Choir Rehearsal',
                pic_name: 'Choir Lead',
                start_at: '2026-12-21 14:30',
                end_at: '2026-12-21 15:30',
                create_linked_event: false,
                auto_approve: true,
                house_rules_accepted: true
            }
        });
        assert.equal(week2Blocker.status, 201);
        assert.equal(week2Blocker.json.booking.status, 'approved');

        // Preview 4 weekly occurrences starting 2026-12-14 14:00-16:00
        const previewRes = await appCtx.request('/api/bookings/preview-recurring', {
            method: 'POST',
            cookie: requesterA.cookie,
            body: {
                space_id: defaultSpaceId,
                start_at: '2026-12-14 14:00',
                end_at: '2026-12-14 16:00',
                setup_minutes: 15,
                teardown_minutes: 15,
                recurrence_rule: 'weekly',
                recurrence_count: 4
            }
        });
        assert.equal(previewRes.status, 200);
        assert.equal(previewRes.json.has_conflicts, true);
        assert.equal(previewRes.json.conflict_count, 1);
        assert.equal(previewRes.json.available_count, 3);
        assert.equal(previewRes.json.occurrences.length, 4);

        // Week 1 (Dec 14), Week 3 (Dec 28), Week 4 (Jan 4) available; Week 2 (Dec 21) conflicts
        assert.equal(previewRes.json.occurrences[0].start_at, '2026-12-14 14:00');
        assert.equal(previewRes.json.occurrences[0].available, true);
        assert.equal(previewRes.json.occurrences[1].start_at, '2026-12-21 14:00');
        assert.equal(previewRes.json.occurrences[1].available, false);
        assert.equal(previewRes.json.occurrences[1].conflicts[0].booking_id, week2Blocker.json.booking.id);
        assert.equal(previewRes.json.occurrences[2].start_at, '2026-12-28 14:00');
        assert.equal(previewRes.json.occurrences[2].available, true);
        assert.equal(previewRes.json.occurrences[3].start_at, '2027-01-04 14:00');
        assert.equal(previewRes.json.occurrences[3].available, true);

        // Submitting without skip_conflicts returns 409
        const strictSeries = await appCtx.request('/api/bookings', {
            method: 'POST',
            cookie: requesterA.cookie,
            body: {
                space_id: defaultSpaceId,
                title: 'Alpha Weekly Course',
                pic_name: 'Alpha Coordinator',
                start_at: '2026-12-14 14:00',
                end_at: '2026-12-14 16:00',
                recurrence_rule: 'weekly',
                recurrence_count: 4,
                skip_conflicts: false,
                house_rules_accepted: true
            }
        });
        assert.equal(strictSeries.status, 409);

        // Submitting with skip_conflicts: true creates 3 linked series bookings and reports 1 skipped
        const skippedSeries = await appCtx.request('/api/bookings', {
            method: 'POST',
            cookie: requesterA.cookie,
            body: {
                space_id: defaultSpaceId,
                title: 'Alpha Weekly Course',
                pic_name: 'Alpha Coordinator',
                start_at: '2026-12-14 14:00',
                end_at: '2026-12-14 16:00',
                recurrence_rule: 'weekly',
                recurrence_count: 4,
                skip_conflicts: true,
                house_rules_accepted: true
            }
        });
        assert.equal(skippedSeries.status, 201);
        assert.equal(skippedSeries.json.bookings.length, 3);
        assert.equal(skippedSeries.json.skipped_occurrences.length, 1);
        assert.equal(skippedSeries.json.skipped_occurrences[0].start_at, '2026-12-21 14:00');
        const seriesIds = new Set(skippedSeries.json.bookings.map(b => b.series_id));
        assert.equal(seriesIds.size, 1);
        assert.ok([...seriesIds][0], 'series_id UUID must be set');
    });
});
