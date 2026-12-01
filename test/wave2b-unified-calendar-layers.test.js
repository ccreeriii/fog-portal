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
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-wave2b-calendar-'));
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
            '<!doctype html><title>Wave 2B Unified Calendar Test</title>'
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
            '    getManilaTime,',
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

async function createMember(application, { name, email, permissions = [] }) {
    const youth = await run(
        application.db,
        `INSERT INTO youth (name, age, email, qr_code, created_at)
         VALUES (?, ?, ?, ?, datetime('now'))`,
        [name, 22, email, email]
    );
    const user = await run(
        application.db,
        `INSERT INTO users (username, permissions, youth_id, created_at)
         VALUES (?, ?, ?, datetime('now'))`,
        [email, JSON.stringify(permissions), youth.lastID]
    );
    const legalResult = await application.legalAcceptanceStore.acceptCurrentPolicies({
        userId: user.lastID,
        accepted: true
    });
    assert.equal(legalResult.accepted, true);

    const sessionId = `wave2b-${user.lastID}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    application.sessionStore.set(sessionId, {
        userId: user.lastID,
        youthId: youth.lastID,
        username: email,
        createdAt: Date.now(),
        expiresAt: Date.now() + 600_000
    });

    return {
        youthId: youth.lastID,
        userId: user.lastID,
        username: email,
        name,
        cookie: `koinonia_session=${sessionId}`
    };
}

function addDays(dateStr, deltaDays) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
    const pad = n => String(n).padStart(2, '0');
    return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

test('Wave 2B — Unified Calendar Feed, Milestones, iCal (.ics) & Turnout Insights', { concurrency: false }, async t => {
    const appCtx = await createIsolatedApplication();
    t.after(() => appCtx.close());

    const ordinaryA = await createMember(appCtx, {
        name: 'Member Alpha',
        email: 'member.a@invalid.test',
        permissions: []
    });
    const ordinaryB = await createMember(appCtx, {
        name: 'Member Beta',
        email: 'member.b@invalid.test',
        permissions: []
    });
    const requester = await createMember(appCtx, {
        name: 'Ministry Requester',
        email: 'requester@invalid.test',
        permissions: ['request_bookings']
    });
    const eventEditor = await createMember(appCtx, {
        name: 'Event Editor',
        email: 'event.editor@invalid.test',
        permissions: ['access_events', 'edit_entries']
    });
    const approver = await createMember(appCtx, {
        name: 'Center Approver',
        email: 'approver@invalid.test',
        permissions: ['approve_bookings']
    });
    const revocableApprover = await createMember(appCtx, {
        name: 'Temporary Approver',
        email: 'temp.approver@invalid.test',
        permissions: ['approve_bookings']
    });

    const worshipMinistry = await run(
        appCtx.db,
        `INSERT INTO ministries (name, description, created_at) VALUES (?, ?, datetime('now'))`,
        ['Worship Ministry', 'Music team']
    );
    const youthMinistry = await run(
        appCtx.db,
        `INSERT INTO ministries (name, description, created_at) VALUES (?, ?, datetime('now'))`,
        ['Youth Ministry', 'Youth fellowship']
    );

    const spaceRow = await get(appCtx.db, 'SELECT id FROM facility_spaces ORDER BY id ASC LIMIT 1');
    const resourceRow = await get(appCtx.db, 'SELECT id FROM facility_resources ORDER BY id ASC LIMIT 1');
    const spaceId = spaceRow.id;
    const resourceId = resourceRow.id;

    // Choose dates relative to current Manila date so .ics (-30d..+365d) includes all fixtures.
    const todayManila = String(appCtx.getManilaTime()).slice(0, 10);
    const d1 = addDays(todayManila, 3);
    const d2 = addDays(todayManila, 5);
    const d3 = addDays(todayManila, 7);
    const d4 = addDays(todayManila, 10);
    const rangeStart = addDays(todayManila, 1);
    const rangeEnd = addDays(todayManila, 20);

    // 1) Standalone community event
    const standaloneEvt = await run(
        appCtx.db,
        `INSERT INTO events (name, event_date, time_start, venue, event_points, created_at)
         VALUES (?, ?, ?, ?, ?, datetime('now'))`,
        ['Sunday Community Assembly', d1, '09:00', 'Main Sanctuary', 15]
    );

    // 2) Serving roles & personal blockouts (A vs B isolation)
    await run(
        appCtx.db,
        `INSERT INTO event_roles (event_id, youth_id, role_name, sub_role, assigned_at, status)
         VALUES (?, ?, ?, ?, datetime('now'), 'Accepted')`,
        [standaloneEvt.lastID, ordinaryA.youthId, 'Usher', 'Main Entrance']
    );
    await run(
        appCtx.db,
        `INSERT INTO event_roles (event_id, youth_id, role_name, sub_role, assigned_at, status)
         VALUES (?, ?, ?, ?, datetime('now'), 'Accepted')`,
        [standaloneEvt.lastID, ordinaryB.youthId, 'Tech', 'Audio Desk']
    );
    await run(
        appCtx.db,
        `INSERT INTO blockout_dates (youth_id, block_date, reason, created_at)
         VALUES (?, ?, ?, datetime('now'))`,
        [ordinaryA.youthId, d2, 'Family out-of-town trip']
    );
    await run(
        appCtx.db,
        `INSERT INTO blockout_dates (youth_id, block_date, reason, created_at)
         VALUES (?, ?, ?, datetime('now'))`,
        [ordinaryB.youthId, d2, 'Private medical leave']
    );

    // 3) Approved booking #1 (Worship Ministry, 2 hours, linked event, comma/semicolon in title for ICS escaping)
    const booking1Req = await appCtx.request('/api/bookings', {
        method: 'POST',
        cookie: requester.cookie,
        body: {
            space_id: spaceId,
            ministry_id: worshipMinistry.lastID,
            title: 'Worship Night; Choir, Praise',
            purpose: 'Acoustic set; full band',
            pic_name: 'Worship Lead',
            start_at: `${d2} 18:00`,
            end_at: `${d2} 20:00`,
            expected_attendees: 50,
            resource_ids: [resourceId],
            create_linked_event: true,
            house_rules_accepted: true
        }
    });
    assert.equal(booking1Req.status, 201);
    const booking1Approve = await appCtx.request(`/api/bookings/${booking1Req.json.booking.id}/review`, {
        method: 'POST',
        cookie: approver.cookie,
        body: { decision: 'approved', review_notes: 'Confirmed' }
    });
    assert.equal(booking1Approve.status, 200);
    const approvedBooking1 = booking1Approve.json.booking;
    assert.ok(approvedBooking1.event_id);

    // 4) Approved booking #2 (Youth Ministry, 3 hours, linked event)
    const booking2Req = await appCtx.request('/api/bookings', {
        method: 'POST',
        cookie: approver.cookie,
        body: {
            space_id: spaceId,
            ministry_id: youthMinistry.lastID,
            title: 'Youth Encounter Night',
            pic_name: 'Youth Lead',
            start_at: `${d3} 14:00`,
            end_at: `${d3} 17:00`,
            expected_attendees: 30,
            create_linked_event: true,
            auto_approve: true,
            house_rules_accepted: true
        }
    });
    assert.equal(booking2Req.status, 201);
    const approvedBooking2 = booking2Req.json.booking;
    assert.ok(approvedBooking2.event_id);

    // 5) Pending booking #3 (by requester)
    const pendingBookingReq = await appCtx.request('/api/bookings', {
        method: 'POST',
        cookie: requester.cookie,
        body: {
            space_id: spaceId,
            title: 'Core Leaders Planning',
            pic_name: 'Core Lead',
            start_at: `${d4} 10:00`,
            end_at: `${d4} 12:00`,
            create_linked_event: false,
            house_rules_accepted: true
        }
    });
    assert.equal(pendingBookingReq.status, 201);
    const pendingBooking = pendingBookingReq.json.booking;

    // 6) Center blackout
    const blackoutReq = await appCtx.request('/api/bookings/blackouts', {
        method: 'POST',
        cookie: approver.cookie,
        body: {
            space_id: null,
            title: 'IEC Center Maintenance',
            reason: 'Electrical inspection',
            start_at: `${d4} 13:00`,
            end_at: `${d4} 17:00`
        }
    });
    assert.equal(blackoutReq.status, 201);

    // Seed attendance check-ins on linked events (3 distinct check-ins on booking1's event, 1 on booking2's event)
    for (const member of [ordinaryA, ordinaryB, requester]) {
        await run(
            appCtx.db,
            `INSERT INTO attendance (youth_id, event_id, checked_in_at, is_walkin) VALUES (?, ?, datetime('now'), 0)`,
            [member.youthId, approvedBooking1.event_id]
        );
    }
    await run(
        appCtx.db,
        `INSERT INTO attendance (youth_id, event_id, checked_in_at, is_walkin) VALUES (?, ?, datetime('now'), 0)`,
        [ordinaryA.youthId, approvedBooking2.event_id]
    );

    await t.test('1. Milestones CRUD enforces RBAC and records audit logs', async () => {
        const unauthGet = await appCtx.request('/api/calendar/milestones');
        assert.equal(unauthGet.status, 401);

        const unauthPost = await appCtx.request('/api/calendar/milestones', {
            method: 'POST',
            body: { title: 'Unauth Milestone', category: 'liturgical', start_date: d1 }
        });
        assert.equal(unauthPost.status, 401);

        const ordinaryPost = await appCtx.request('/api/calendar/milestones', {
            method: 'POST',
            cookie: ordinaryA.cookie,
            body: { title: 'Blocked Milestone', category: 'community', start_date: d1 }
        });
        assert.equal(ordinaryPost.status, 403);

        // Approver can create liturgical milestone
        const created1 = await appCtx.request('/api/calendar/milestones', {
            method: 'POST',
            cookie: approver.cookie,
            body: {
                title: 'Advent Season',
                category: 'liturgical',
                start_date: d1,
                end_date: d3,
                notes: 'Prepare the way of the Lord'
            }
        });
        assert.equal(created1.status, 201);
        assert.equal(created1.json.milestone.category, 'liturgical');
        assert.equal(created1.json.milestone.end_date, d3);

        // Event editor (access_events + edit_entries) can also create & delete a milestone
        const created2 = await appCtx.request('/api/calendar/milestones', {
            method: 'POST',
            cookie: eventEditor.cookie,
            body: {
                title: 'Alpha Launch Week',
                category: 'alpha',
                start_date: d2
            }
        });
        assert.equal(created2.status, 201);
        const tempMilestoneId = created2.json.milestone.id;

        // Ordinary member cannot delete milestone
        const ordinaryDel = await appCtx.request(`/api/calendar/milestones/${tempMilestoneId}`, {
            method: 'DELETE',
            cookie: ordinaryA.cookie
        });
        assert.equal(ordinaryDel.status, 403);

        const editorDel = await appCtx.request(`/api/calendar/milestones/${tempMilestoneId}`, {
            method: 'DELETE',
            cookie: eventEditor.cookie
        });
        assert.equal(editorDel.status, 200);

        const ordinaryList = await appCtx.request(`/api/calendar/milestones?start=${rangeStart}&end=${rangeEnd}`, {
            cookie: ordinaryA.cookie
        });
        assert.equal(ordinaryList.status, 200);
        assert.equal(ordinaryList.json.milestones.length, 1);
        assert.equal(ordinaryList.json.milestones[0].title, 'Advent Season');

        const auditCreate = await get(
            appCtx.db,
            `SELECT username, action FROM activity_logs WHERE action = 'CALENDAR_MILESTONE_CREATED' ORDER BY id DESC LIMIT 1`
        );
        assert.ok(auditCreate);
    });

    await t.test('2. Unified calendar feed merges 5 layers with strict RBAC and self-only personal schedule isolation', async () => {
        const unauthFeed = await appCtx.request(`/api/calendar/feed?start=${rangeStart}&end=${rangeEnd}`);
        assert.equal(unauthFeed.status, 401);

        // Ordinary Member A: sees events, milestones, OWN serving + OWN personal blockout; ZERO bookings/blackouts/other member blockouts
        const feedA = await appCtx.request(`/api/calendar/feed?start=${rangeStart}&end=${rangeEnd}`, {
            cookie: ordinaryA.cookie
        });
        assert.equal(feedA.status, 200);
        assert.equal(feedA.json.pendingApprovalCount, 0);
        assert.equal(feedA.json.capabilities.canAccessBookings, false);
        assert.equal(feedA.json.capabilities.canViewInsights, false);

        const typesA = new Set(feedA.json.items.map(i => i.sourceType));
        assert.ok(typesA.has('event'));
        assert.ok(typesA.has('milestone'));
        assert.ok(typesA.has('serving'));
        assert.ok(typesA.has('personal_blockout'));
        assert.ok(!typesA.has('booking'), 'Ordinary member must not receive bookings layer');
        assert.ok(!typesA.has('blackout'), 'Ordinary member must not receive blackouts layer');

        // Verify linkedBookingId is attached on the linked event
        const linkedEvtItem = feedA.json.items.find(i => i.sourceType === 'event' && i.linkedEventId === approvedBooking1.event_id);
        assert.ok(linkedEvtItem);
        assert.equal(linkedEvtItem.linkedBookingId, approvedBooking1.id);

        // Verify strict self-only personal schedule (no leak of ordinaryB's role or private medical leave)
        const servingItemsA = feedA.json.items.filter(i => i.sourceType === 'serving');
        assert.equal(servingItemsA.length, 1);
        assert.equal(servingItemsA[0].meta.roleName, 'Usher');
        assert.equal(servingItemsA[0].meta.subRole, 'Main Entrance');

        const blockoutItemsA = feedA.json.items.filter(i => i.sourceType === 'personal_blockout');
        assert.equal(blockoutItemsA.length, 1);
        assert.ok(blockoutItemsA[0].title.includes('Family out-of-town trip'));
        assert.ok(!feedA.text.includes('Private medical leave'), 'Other member private blockout must never leak');
        assert.ok(!feedA.text.includes('Audio Desk'), 'Other member serving role must never leak');

        // Approver: sees events, bookings (approved + pending, with resources + linkedEventId), blackouts, milestones
        const feedApprover = await appCtx.request(`/api/calendar/feed?start=${rangeStart}&end=${rangeEnd}`, {
            cookie: approver.cookie
        });
        assert.equal(feedApprover.status, 200);
        assert.equal(feedApprover.json.pendingApprovalCount, 1);
        assert.equal(feedApprover.json.capabilities.canApproveBookings, true);
        assert.equal(feedApprover.json.capabilities.canViewInsights, true);

        const bookingItem1 = feedApprover.json.items.find(i => i.sourceType === 'booking' && i.linkedBookingId === approvedBooking1.id);
        assert.ok(bookingItem1);
        assert.equal(bookingItem1.linkedEventId, approvedBooking1.event_id);
        assert.equal(bookingItem1.resources.length, 1);
        assert.ok(feedApprover.json.items.some(i => i.sourceType === 'booking' && i.linkedBookingId === pendingBooking.id));
        assert.ok(feedApprover.json.items.some(i => i.sourceType === 'blackout' && i.title === 'IEC Center Maintenance'));

        // Layer subset filter works
        const milestonesOnly = await appCtx.request(`/api/calendar/feed?start=${rangeStart}&end=${rangeEnd}&layers=milestones`, {
            cookie: approver.cookie
        });
        assert.equal(milestonesOnly.status, 200);
        assert.ok(milestonesOnly.json.items.length >= 1);
        assert.ok(milestonesOnly.json.items.every(i => i.sourceType === 'milestone'));
    });

    await t.test('3. Personal iCal (.ics) subscription provisioning, RFC 5545 output, dedup, live permission revocation & token rotation', async () => {
        const unauthSub = await appCtx.request('/api/calendar/subscription');
        assert.equal(unauthSub.status, 401);

        const sub1 = await appCtx.request('/api/calendar/subscription', { cookie: approver.cookie });
        assert.equal(sub1.status, 200);
        assert.match(sub1.json.token, /^[a-f0-9]{64}$/);
        assert.equal(sub1.json.feedPath, `/api/calendar/ics/${sub1.json.token}.ics`);

        // Second call returns the same token (lazy create, idempotent)
        const sub2 = await appCtx.request('/api/calendar/subscription', { cookie: approver.cookie });
        assert.equal(sub2.json.token, sub1.json.token);

        // Fetch .ics feed WITHOUT session cookie (Apple/Google Calendar client)
        const icsRes = await appCtx.request(sub1.json.feedPath);
        assert.equal(icsRes.status, 200);
        assert.ok(icsRes.contentType.includes('text/calendar'), `Expected text/calendar, got ${icsRes.contentType}`);
        assert.ok(icsRes.text.includes('BEGIN:VCALENDAR\r\n'));
        assert.ok(icsRes.text.includes('VERSION:2.0\r\n'));
        assert.ok(icsRes.text.includes('PRODID:-//Fire of God Ministries//Community Portal//EN\r\n'));
        assert.ok(icsRes.text.includes('X-WR-CALNAME:FOG Ministries Portal\r\n'));
        assert.ok(icsRes.text.includes('X-WR-TIMEZONE:Asia/Manila\r\n'));
        assert.ok(icsRes.text.includes('END:VCALENDAR\r\n'));

        // Verify RFC 5545 escaping of semicolon and comma in summary
        assert.ok(icsRes.text.includes('SUMMARY:Worship Night\\; Choir\\, Praise\r\n'));

        // Deduplication: approvedBooking1 + its linked event must emit ONLY booking UID, NOT event UID
        assert.ok(icsRes.text.includes(`UID:booking-${approvedBooking1.id}@fog-portal.local\r\n`));
        assert.ok(!icsRes.text.includes(`UID:event-${approvedBooking1.event_id}@fog-portal.local\r\n`), 'Linked event must be deduplicated when approved booking is included');
        // Standalone event IS included
        assert.ok(icsRes.text.includes(`UID:event-${standaloneEvt.lastID}@fog-portal.local\r\n`));

        // Live permission revocation: revocableApprover starts seeing bookings, then after permissions=[] stops seeing them
        const revSub = await appCtx.request('/api/calendar/subscription', { cookie: revocableApprover.cookie });
        const beforeRevoke = await appCtx.request(revSub.json.feedPath);
        assert.equal(beforeRevoke.status, 200);
        assert.ok(beforeRevoke.text.includes(`UID:booking-${approvedBooking1.id}@fog-portal.local\r\n`));

        await run(appCtx.db, 'UPDATE users SET permissions = ? WHERE id = ?', ['[]', revocableApprover.userId]);
        const afterRevoke = await appCtx.request(revSub.json.feedPath);
        assert.equal(afterRevoke.status, 200);
        assert.ok(!afterRevoke.text.includes(`UID:booking-${approvedBooking1.id}@fog-portal.local\r\n`), 'Revoked user must immediately lose booking items in .ics');
        assert.ok(!afterRevoke.text.includes('IEC Center Maintenance'), 'Revoked user must not see blackouts in .ics');

        // Rotate token -> old URL immediately returns 404, new URL returns 200
        const rotated = await appCtx.request('/api/calendar/subscription/rotate', {
            method: 'POST',
            cookie: approver.cookie
        });
        assert.equal(rotated.status, 200);
        assert.match(rotated.json.token, /^[a-f0-9]{64}$/);
        assert.notEqual(rotated.json.token, sub1.json.token);
        assert.ok(rotated.json.rotatedAt);

        const oldUrlRes = await appCtx.request(sub1.json.feedPath);
        assert.equal(oldUrlRes.status, 404);

        const newUrlRes = await appCtx.request(rotated.json.feedPath);
        assert.equal(newUrlRes.status, 200);
        assert.ok(newUrlRes.text.includes('BEGIN:VCALENDAR\r\n'));

        const badTokenRes = await appCtx.request('/api/calendar/ics/not-a-valid-token.ics');
        assert.equal(badTokenRes.status, 404);
    });

    await t.test('4. Space utilization & booked-vs-actual turnout insights enforce RBAC and compute accurate rollups', async () => {
        const unauthInsights = await appCtx.request(`/api/bookings/insights?start=${rangeStart}&end=${rangeEnd}`);
        assert.equal(unauthInsights.status, 401);

        const ordinaryInsights = await appCtx.request(`/api/bookings/insights?start=${rangeStart}&end=${rangeEnd}`, {
            cookie: ordinaryA.cookie
        });
        assert.equal(ordinaryInsights.status, 403);

        const requesterInsights = await appCtx.request(`/api/bookings/insights?start=${rangeStart}&end=${rangeEnd}`, {
            cookie: requester.cookie
        });
        assert.equal(requesterInsights.status, 403);

        const res = await appCtx.request(`/api/bookings/insights?start=${rangeStart}&end=${rangeEnd}`, {
            cookie: approver.cookie
        });
        assert.equal(res.status, 200);

        const { summary, byMinistry, byWeekday, linkedComparison } = res.json;
        // 2 approved bookings: 2h (50 expected, 3 check-ins) + 3h (30 expected, 1 check-in) = 5h, 80 expected, 4 check-ins => 5% turnout, 1 pending
        assert.equal(summary.totalBookings, 2);
        assert.equal(summary.totalBookedHours, 5);
        assert.equal(summary.linkedEventsCount, 2);
        assert.equal(summary.totalExpectedAttendees, 80);
        assert.equal(summary.totalActualCheckins, 4);
        assert.equal(summary.turnoutRatePct, 5);
        assert.equal(summary.pendingCount, 1);

        assert.equal(byMinistry.length, 2);
        const worshipRollup = byMinistry.find(m => m.ministryId === worshipMinistry.lastID);
        const youthRollup = byMinistry.find(m => m.ministryId === youthMinistry.lastID);
        assert.ok(worshipRollup);
        assert.equal(worshipRollup.bookingsCount, 1);
        assert.equal(worshipRollup.bookedHours, 2);
        assert.equal(worshipRollup.expectedAttendees, 50);
        assert.equal(worshipRollup.actualCheckins, 3);
        assert.ok(youthRollup);
        assert.equal(youthRollup.bookingsCount, 1);
        assert.equal(youthRollup.bookedHours, 3);
        assert.equal(youthRollup.expectedAttendees, 30);
        assert.equal(youthRollup.actualCheckins, 1);

        assert.equal(byWeekday.length, 7);
        assert.deepEqual(byWeekday.map(w => w.day), ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
        const totalWeekdayBookings = byWeekday.reduce((acc, w) => acc + w.bookingsCount, 0);
        const totalWeekdayHours = byWeekday.reduce((acc, w) => acc + w.bookedHours, 0);
        assert.equal(totalWeekdayBookings, 2);
        assert.equal(totalWeekdayHours, 5);

        // linkedComparison ordered by start_at DESC (booking2 on d3 first, booking1 on d2 second)
        assert.equal(linkedComparison.length, 2);
        assert.equal(linkedComparison[0].bookingId, approvedBooking2.id);
        assert.equal(linkedComparison[0].actualCheckins, 1);
        assert.equal(linkedComparison[0].variance, -29);
        assert.equal(linkedComparison[1].bookingId, approvedBooking1.id);
        assert.equal(linkedComparison[1].actualCheckins, 3);
        assert.equal(linkedComparison[1].variance, -47);
    });
});
