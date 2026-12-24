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
    constructor(remoteAddress = '127.0.0.1') {
        super({ highWaterMark: 4 * 1024 * 1024 });
        this.remoteAddress = remoteAddress;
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

function dispatchExpressRequest(app, pathname, { method = 'GET', cookie, body, remoteAddress = '127.0.0.1' } = {}) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const socket = new MockSocket(remoteAddress);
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
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v152-multisite-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });
        for (const directory of ['terms', 'privacy']) {
            await fsp.cp(
                path.join(repositoryRoot, 'public', directory),
                path.join(temporaryRoot, 'public', directory),
                { recursive: true }
            );
        }
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'css', 'fog-sites.css'),
            path.join(temporaryRoot, 'public', 'css', 'fog-sites.css')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'js', 'fog-sites.js'),
            path.join(temporaryRoot, 'public', 'js', 'fog-sites.js')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'preregister.html'),
            path.join(temporaryRoot, 'public', 'preregister.html')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'preregister.js'),
            path.join(temporaryRoot, 'public', 'preregister.js')
        );
        await fsp.writeFile(
            path.join(temporaryRoot, 'public', 'index.html'),
            '<!doctype html><title>v152 Multi-Site Test</title>'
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
        await fsp.rm(temporaryRoot, { recursive: true, force: true }).catch(() => {});
        throw error;
    }
}

async function seedAccount(isolated, { name, email, username, qrCode, permissions = [], age = 22 }) {
    const youth = await run(
        isolated.db,
        `INSERT INTO youth (name, age, email, qr_code, created_at)
         VALUES (?, ?, ?, ?, '2026-12-18 09:00:00')`,
        [name, age, email, qrCode]
    );
    const user = await run(
        isolated.db,
        `INSERT INTO users (username, password, permissions, youth_id, created_at)
         VALUES (?, 'hashed-pw', ?, ?, '2026-12-18 09:00:00')`,
        [username, JSON.stringify(permissions), youth.lastID]
    );
    await isolated.legalAcceptanceStore.acceptCurrentPolicies({
        userId: user.lastID,
        accepted: true
    });
    const sessionId = `v152-${user.lastID}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    isolated.sessionStore.set(sessionId, {
        userId: user.lastID,
        youthId: youth.lastID,
        username,
        createdAt: Date.now(),
        expiresAt: Date.now() + 600_000
    });
    return {
        youthId: youth.lastID,
        userId: user.lastID,
        username,
        qrCode,
        cookie: `koinonia_session=${sessionId}`
    };
}

let sharedIsolated = null;

async function resetSharedState(isolated) {
    isolated.sessionStore.clear();
    const tablesToClear = [
        'attendance',
        'pre_registrations',
        'event_photos',
        'event_roles',
        'events',
        'legal_acceptances',
        'legal_policy_acceptances',
        'user_legal_acceptances',
        'auth_persistent_sessions',
        'gamification_points',
        'point_transactions',
        'users',
        'youth'
    ];
    await run(isolated.db, 'PRAGMA foreign_keys = OFF');
    try {
        for (const table of tablesToClear) {
            const exists = await get(
                isolated.db,
                `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`,
                [table]
            );
            if (exists) {
                await run(isolated.db, `DELETE FROM ${table}`);
            }
        }
        await run(isolated.db, `DELETE FROM event_templates WHERE is_seeded = 0`);
        await run(isolated.db, `DELETE FROM sites WHERE is_default_hub = 0`);
    } finally {
        await run(isolated.db, 'PRAGMA foreign_keys = ON');
    }
}

test.before(async () => {
    sharedIsolated = await createIsolatedApplication();
});

test.after(async () => {
    if (sharedIsolated) {
        await sharedIsolated.close();
        sharedIsolated = null;
    }
});

test('v152 (1): Schema, idempotent IEC default hub seeding & non-destructive migration under PRAGMA foreign_keys = ON', async () => {
    const isolated = sharedIsolated;
    await resetSharedState(isolated);
    {
        const fkRow = await get(isolated.db, 'PRAGMA foreign_keys');
        assert.equal(Number(fkRow.foreign_keys), 1, 'PRAGMA foreign_keys must remain ON');

        const sites = await all(isolated.db, 'SELECT * FROM sites');
        assert.equal(sites.length, 1, 'Exactly one default hub site must be seeded');
        assert.equal(sites[0].name, 'IEC Convention Center');
        assert.equal(sites[0].category, 'fog_center');
        assert.equal(sites[0].area, 'Cebu City');
        assert.equal(Number(sites[0].is_default_hub), 1);
        assert.equal(Number(sites[0].is_active), 1);
        assert.equal(Number(sites[0].sort_order), 1);

        // Insert two legacy events and re-run ensureSitesSchema to verify idempotence & non-destructive IEC linking
        const iecLegacy = await run(
            isolated.db,
            `INSERT INTO events (name, event_date, venue, created_at) VALUES (?, ?, ?, '2026-12-18 09:00:00')`,
            ['Legacy IEC Night', '2026-11-01', '  iec convention center  ']
        );
        const otherLegacy = await run(
            isolated.db,
            `INSERT INTO events (name, event_date, venue, created_at) VALUES (?, ?, ?, '2026-12-18 09:00:00')`,
            ['Legacy Beach Camp', '2026-11-08', 'Moalboal Beach']
        );

        const { ensureSitesSchema } = require(path.join(isolated.temporaryRoot, 'lib', 'sites-schema.js'));
        await ensureSitesSchema(isolated.db);
        await ensureSitesSchema(isolated.db);

        const sitesAfter = await all(isolated.db, 'SELECT * FROM sites');
        assert.equal(sitesAfter.length, 1, 'Re-running ensureSitesSchema must not duplicate IEC Convention Center');

        const iecRow = await get(isolated.db, 'SELECT site_id, venue FROM events WHERE id = ?', [iecLegacy.lastID]);
        const otherRow = await get(isolated.db, 'SELECT site_id, venue FROM events WHERE id = ?', [otherLegacy.lastID]);
        assert.equal(Number(iecRow.site_id), Number(sites[0].id), 'Legacy IEC event must link to IEC Convention Center');
        assert.equal(otherRow.site_id, null, 'Other legacy venues must remain unlinked');
        assert.equal(otherRow.venue, 'Moalboal Beach', 'Other legacy venue text must never be overwritten');

        // Confirm additive columns exist across events, event_templates, youth, and pre_registrations
        const colNames = async (table) => new Set((await all(isolated.db, `PRAGMA table_info(${table})`)).map(c => c.name));
        const eventCols = await colNames('events');
        assert.ok(eventCols.has('site_id') && eventCols.has('site_other'));

        const tplCols = await colNames('event_templates');
        assert.ok(tplCols.has('default_site_id') && tplCols.has('default_site_other'));

        const youthCols = await colNames('youth');
        for (const c of ['affiliation_type', 'home_community_name', 'home_site_id', 'home_site_other']) {
            assert.ok(youthCols.has(c), `youth table must have column ${c}`);
        }

        const preregCols = await colNames('pre_registrations');
        for (const c of [
            'affiliation_at_registration',
            'home_community_at_registration',
            'home_site_id_at_registration',
            'home_site_other_at_registration'
        ]) {
            assert.ok(preregCols.has(c), `pre_registrations table must have column ${c}`);
        }
    }
});

test('v152 (2): Sites Registry RBAC, duplicate 409 handling, and soft-deactivation preserving history', async () => {
    const isolated = sharedIsolated;
    await resetSharedState(isolated);
    {
        const superAdmin = await seedAccount(isolated, {
            name: 'Super Admin',
            email: 'super@test.local',
            username: isolated.BOOTSTRAP_STRONG_ADMIN_USERNAME,
            qrCode: 'FOG-SA-001',
            permissions: ['access_permissions', 'access_events', 'edit_entries', 'add_entries', 'access_directory']
        });
        const siteLeader = await seedAccount(isolated, {
            name: 'Events Leader',
            email: 'leader@test.local',
            username: 'events_leader',
            qrCode: 'FOG-LDR-001',
            permissions: ['access_events', 'edit_entries', 'add_entries']
        });
        const eventsOnly = await seedAccount(isolated, {
            name: 'Events Viewer',
            email: 'evonly@test.local',
            username: 'events_only',
            qrCode: 'FOG-EV-001',
            permissions: ['access_events']
        });
        const editOnly = await seedAccount(isolated, {
            name: 'Editor Only',
            email: 'editonly@test.local',
            username: 'edit_only',
            qrCode: 'FOG-ED-001',
            permissions: ['edit_entries']
        });
        const ordinaryMember = await seedAccount(isolated, {
            name: 'Ordinary Member',
            email: 'member@test.local',
            username: 'ordinary_mem',
            qrCode: 'FOG-MEM-001',
            permissions: []
        });

        // Public GET /api/sites succeeds without auth and omits PII
        const publicRes = await isolated.request('/api/sites');
        assert.equal(publicRes.status, 200);
        assert.equal(publicRes.json.sites.length, 1);
        assert.equal(publicRes.json.sites[0].name, 'IEC Convention Center');
        assert.equal(publicRes.json.sites[0].created_by, undefined, 'Public sites list must not leak created_by');
        const defaultHubId = publicRes.json.sites[0].id;

        // Unauthenticated writes -> 401
        const unauthCreate = await isolated.request('/api/sites', {
            method: 'POST',
            body: { name: 'Unauthorized Site', category: 'parish' }
        });
        assert.equal(unauthCreate.status, 401);

        // Ordinary member and single-permission users -> 403
        for (const actor of [ordinaryMember, eventsOnly, editOnly]) {
            const res = await isolated.request('/api/sites', {
                method: 'POST',
                cookie: actor.cookie,
                body: { name: `Forbidden ${actor.username}`, category: 'parish' }
            });
            assert.equal(res.status, 403, `${actor.username} must receive 403 on POST /api/sites`);
        }

        // Leader with access_events + edit_entries can create a site
        const createdRes = await isolated.request('/api/sites', {
            method: 'POST',
            cookie: siteLeader.cookie,
            body: {
                name: 'St. Therese Parish',
                category: 'parish',
                area: 'Lahug, Cebu City',
                address: 'Lahug Road',
                sort_order: 20
            }
        });
        assert.equal(createdRes.status, 201);
        assert.equal(createdRes.json.site.name, 'St. Therese Parish');
        assert.equal(createdRes.json.site.category, 'parish');
        assert.equal(createdRes.json.site.area, 'Lahug, Cebu City');
        const parishSiteId = createdRes.json.site.id;

        // Case-insensitive duplicate returns 409
        const dupRes = await isolated.request('/api/sites', {
            method: 'POST',
            cookie: superAdmin.cookie,
            body: { name: 'st. therese parish', category: 'parish' }
        });
        assert.equal(dupRes.status, 409);

        // Super Admin can edit site
        const editRes = await isolated.request(`/api/sites/${parishSiteId}`, {
            method: 'PUT',
            cookie: superAdmin.cookie,
            body: {
                name: 'St. Therese Parish Hall',
                category: 'parish',
                area: 'Cebu City',
                sort_order: 15
            }
        });
        assert.equal(editRes.status, 200);
        assert.equal(editRes.json.site.name, 'St. Therese Parish Hall');
        assert.equal(editRes.json.site.sort_order, 15);

        // Link an event and a youth member to parishSiteId before soft-deactivating
        const linkedEvt = await isolated.request('/api/events', {
            method: 'POST',
            cookie: siteLeader.cookie,
            body: {
                name: 'Lahug Outreach Night',
                event_date: '2027-02-14',
                time_start: '18:00',
                site_id: parishSiteId
            }
        });
        assert.equal(linkedEvt.status, 200);
        await run(isolated.db, 'UPDATE youth SET home_site_id = ? WHERE id = ?', [parishSiteId, ordinaryMember.youthId]);

        // Blocking deactivating default hub without explicit clear
        const blockHubDeact = await isolated.request(`/api/sites/${defaultHubId}/status`, {
            method: 'PATCH',
            cookie: superAdmin.cookie,
            body: { is_active: 0 }
        });
        assert.equal(blockHubDeact.status, 400);

        // Soft-deactivate parishSiteId
        const deactRes = await isolated.request(`/api/sites/${parishSiteId}/status`, {
            method: 'PATCH',
            cookie: siteLeader.cookie,
            body: { is_active: 0 }
        });
        assert.equal(deactRes.status, 200);
        assert.equal(deactRes.json.site.is_active, false);

        // Public GET /api/sites (and non-manager ?include_inactive=1) only returns active sites
        const publicAfterDeact = await isolated.request('/api/sites?include_inactive=1');
        assert.equal(publicAfterDeact.status, 200);
        assert.equal(publicAfterDeact.json.sites.length, 1);

        const memberIncludeInactive = await isolated.request('/api/sites?include_inactive=1', {
            cookie: ordinaryMember.cookie
        });
        assert.equal(memberIncludeInactive.status, 200);
        assert.equal(memberIncludeInactive.json.sites.length, 1);

        // Authorized Site Manager ?include_inactive=1 returns both active and inactive sites
        const managerAll = await isolated.request('/api/sites?include_inactive=1', {
            cookie: siteLeader.cookie
        });
        assert.equal(managerAll.status, 200);
        assert.equal(managerAll.json.sites.length, 2);

        // Linked event and member remain completely intact (never orphaned)
        const evtCheck = await get(isolated.db, 'SELECT site_id, venue FROM events WHERE id = ?', [linkedEvt.json.id]);
        const memCheck = await get(isolated.db, 'SELECT home_site_id FROM youth WHERE id = ?', [ordinaryMember.youthId]);
        assert.equal(Number(evtCheck.site_id), parishSiteId);
        assert.equal(evtCheck.venue, 'St. Therese Parish Hall');
        assert.equal(Number(memCheck.home_site_id), parishSiteId);
    }
});

test('v152 (3): Events & Event Templates sync site_id/site_other to events.venue and support duplication', async () => {
    const isolated = sharedIsolated;
    await resetSharedState(isolated);
    {
        const leader = await seedAccount(isolated, {
            name: 'Program Lead',
            email: 'program@test.local',
            username: 'program_lead',
            qrCode: 'FOG-PRG-001',
            permissions: ['access_events', 'add_entries', 'edit_entries']
        });

        const siteRes = await isolated.request('/api/sites', {
            method: 'POST',
            cookie: leader.cookie,
            body: { name: 'Tabuk Kalinga Outreach Center', category: 'outreach_site', area: 'Tabuk, Kalinga', sort_order: 10 }
        });
        assert.equal(siteRes.status, 201);
        const tabukId = siteRes.json.site.id;

        // 1. Create event with site_id -> venue synced automatically
        const createRes = await isolated.request('/api/events', {
            method: 'POST',
            cookie: leader.cookie,
            body: {
                name: 'Kalinga Youth Mission',
                event_date: '2027-03-10',
                time_start: '17:00',
                site_id: tabukId,
                venue: 'Ignored stale venue'
            }
        });
        assert.equal(createRes.status, 200);
        assert.equal(createRes.json.site_id, tabukId);
        assert.equal(createRes.json.venue, 'Tabuk Kalinga Outreach Center');

        const detailRes = await isolated.request(`/api/events/${createRes.json.id}`);
        assert.equal(detailRes.status, 200);
        assert.equal(detailRes.json.site_id, tabukId);
        assert.equal(detailRes.json.site_name, 'Tabuk Kalinga Outreach Center');
        assert.equal(detailRes.json.site_category, 'outreach_site');
        assert.equal(detailRes.json.site_area, 'Tabuk, Kalinga');
        assert.equal(detailRes.json.venue, 'Tabuk Kalinga Outreach Center');

        // 2. Duplicate event preserves site_id and synced venue
        const dupRes = await isolated.request(`/api/events/${createRes.json.id}/duplicate`, {
            method: 'POST',
            cookie: leader.cookie,
            body: { event_date: '2027-04-10' }
        });
        assert.equal(dupRes.status, 201);
        assert.equal(Number(dupRes.json.event.site_id), tabukId);
        assert.equal(dupRes.json.event.venue, 'Tabuk Kalinga Outreach Center');
        assert.equal(dupRes.json.event.event_date, '2027-04-10');

        // 3. Edit event to "other" + custom site_other syncs venue and clears site_id
        const editOtherRes = await isolated.request(`/api/events/${createRes.json.id}`, {
            method: 'PUT',
            cookie: leader.cookie,
            body: {
                name: 'Kalinga Youth Mission',
                event_date: '2027-03-10',
                time_start: '17:00',
                site_id: 'other',
                site_other: 'Barangay Gym Covered Court'
            }
        });
        assert.equal(editOtherRes.status, 200);
        assert.equal(editOtherRes.json.site_id, null);
        assert.equal(editOtherRes.json.site_other, 'Barangay Gym Covered Court');
        assert.equal(editOtherRes.json.venue, 'Barangay Gym Covered Court');

        // 4. Event template persists default_site_id and returns joined default_site_name
        const tplCreate = await isolated.request('/api/event-templates', {
            method: 'POST',
            cookie: leader.cookie,
            body: {
                name: 'Kalinga Monthly Gathering',
                title_pattern: 'Kalinga Youth Gathering',
                default_site_id: tabukId,
                time_start: '16:30',
                category: 'Fellowship'
            }
        });
        assert.equal(tplCreate.status, 201);
        assert.equal(tplCreate.json.template.default_site_id, tabukId);
        assert.equal(tplCreate.json.template.default_site_name, 'Tabuk Kalinga Outreach Center');
        assert.equal(tplCreate.json.template.venue, 'Tabuk Kalinga Outreach Center');

        const tplUpdate = await isolated.request(`/api/event-templates/${tplCreate.json.template.id}`, {
            method: 'PUT',
            cookie: leader.cookie,
            body: {
                default_site_id: 'other',
                default_site_other: 'Municipal Plaza Stage'
            }
        });
        assert.equal(tplUpdate.status, 200);
        assert.equal(tplUpdate.json.template.default_site_id, null);
        assert.equal(tplUpdate.json.template.default_site_other, 'Municipal Plaza Stage');
        assert.equal(tplUpdate.json.template.venue, 'Municipal Plaza Stage');
    }
});

test('v152 (4): Pre-Reg, Check-In New Guest & Member Profile enforce affiliation rules and snapshot registration state', async () => {
    const isolated = sharedIsolated;
    await resetSharedState(isolated);
    {
        const staff = await seedAccount(isolated, {
            name: 'Door Lead',
            email: 'door@test.local',
            username: 'door_lead',
            qrCode: 'FOG-DOOR-001',
            permissions: ['access_events', 'add_entries', 'edit_entries', 'access_checkin']
        });
        const existingMember = await seedAccount(isolated, {
            name: 'Legacy Member',
            email: 'legacy@test.local',
            username: 'legacy_mem',
            qrCode: 'FOG-LEG-001',
            permissions: []
        });

        // Existing youth rows stay NULL (never auto-guessed)
        const legacyBefore = await get(isolated.db, 'SELECT affiliation_type, home_site_id FROM youth WHERE id = ?', [existingMember.youthId]);
        assert.equal(legacyBefore.affiliation_type, null, 'Existing members must keep affiliation_type NULL');
        assert.equal(legacyBefore.home_site_id, null);

        const sitesList = await isolated.request('/api/sites');
        const hubId = sitesList.json.sites[0].id;

        const evtRes = await isolated.request('/api/events', {
            method: 'POST',
            cookie: staff.cookie,
            body: { name: '2027 Kickoff', event_date: '2027-01-15', site_id: hubId }
        });
        const eventId = evtRes.json.id;

        // 1. guest_other_community WITHOUT home_community_name rejected with 400
        const badPrereg = await isolated.request('/api/preregister', {
            method: 'POST',
            body: {
                event_id: eventId,
                youth_id: existingMember.youthId,
                affiliation_type: 'guest_other_community',
                home_community_name: '   ',
                affiliation_required: true
            }
        });
        assert.equal(badPrereg.status, 400);

        // 2. Valid guest_other_community + home_community_name + home_site_id saves on youth AND snapshots on pre_registrations
        const goodPrereg = await isolated.request('/api/preregister', {
            method: 'POST',
            body: {
                event_id: eventId,
                youth_id: existingMember.youthId,
                affiliation_type: 'guest_other_community',
                home_community_name: 'Singles for Christ Cebu',
                home_site_id: hubId,
                affiliation_required: true
            }
        });
        assert.equal(goodPrereg.status, 200);
        assert.equal(goodPrereg.json.success, true);

        const youthAfterPrereg = await get(
            isolated.db,
            'SELECT affiliation_type, home_community_name, home_site_id FROM youth WHERE id = ?',
            [existingMember.youthId]
        );
        assert.equal(youthAfterPrereg.affiliation_type, 'guest_other_community');
        assert.equal(youthAfterPrereg.home_community_name, 'Singles for Christ Cebu');
        assert.equal(Number(youthAfterPrereg.home_site_id), hubId);

        const snapRow = await get(
            isolated.db,
            `SELECT affiliation_at_registration, home_community_at_registration, home_site_id_at_registration
             FROM pre_registrations WHERE event_id = ? AND youth_id = ?`,
            [eventId, existingMember.youthId]
        );
        assert.equal(snapRow.affiliation_at_registration, 'guest_other_community');
        assert.equal(snapRow.home_community_at_registration, 'Singles for Christ Cebu');
        assert.equal(Number(snapRow.home_site_id_at_registration), hubId);

        // 3. Check-In New Guest Walk-In rejects guest_other_community without org, succeeds with valid payload
        const badWalkin = await isolated.request('/api/youth', {
            method: 'POST',
            body: {
                name: 'Walkin Invalid',
                age: 19,
                affiliation_type: 'guest_other_community'
            }
        });
        assert.equal(badWalkin.status, 400);

        const goodWalkin = await isolated.request('/api/youth', {
            method: 'POST',
            body: {
                name: 'Walkin Explorer',
                age: 20,
                affiliation_type: 'exploring',
                home_site_id: 'other',
                home_site_other: 'USC Talamban'
            }
        });
        assert.equal(goodWalkin.status, 200);
        assert.equal(goodWalkin.json.affiliation_type, 'exploring');
        assert.equal(goodWalkin.json.home_site_other, 'USC Talamban');

        // 4. Member Profile self-update switches from guest_other_community to fog_member and clears home_community_name
        const badProfileUpdate = await isolated.request(`/api/youth/profile/${existingMember.youthId}`, {
            method: 'PUT',
            cookie: existingMember.cookie,
            body: {
                name: 'Legacy Member',
                age: 22,
                affiliation_type: 'guest_other_community',
                home_community_name: ''
            }
        });
        assert.equal(badProfileUpdate.status, 400);

        const profileUpdate = await isolated.request(`/api/youth-v37/profile/${existingMember.youthId}`, {
            method: 'PUT',
            cookie: existingMember.cookie,
            body: {
                name: 'Legacy Member',
                age: 22,
                affiliation_type: 'fog_member',
                home_community_name: 'Should Be Cleared',
                home_site_id: hubId
            }
        });
        assert.equal(profileUpdate.status, 200);
        assert.equal(profileUpdate.json.member.affiliation_type, 'fog_member');
        assert.equal(profileUpdate.json.member.home_community_name, null, 'home_community_name must be cleared when not guest_other_community');
        assert.equal(profileUpdate.json.member.home_site_name, 'IEC Convention Center');
        assert.equal(profileUpdate.json.member.home_site_area, 'Cebu City');

        // Profile GET and /api/auth/me return joined home_site_name & home_site_area
        const profileGet = await isolated.request(`/api/youth/profile/${existingMember.youthId}`, {
            cookie: existingMember.cookie
        });
        assert.equal(profileGet.status, 200);
        assert.equal(profileGet.json.member.home_site_name, 'IEC Convention Center');
        assert.equal(profileGet.json.member.home_site_area, 'Cebu City');

        const authMe = await isolated.request('/api/auth/me', { cookie: existingMember.cookie });
        assert.equal(authMe.status, 200);
        assert.equal(authMe.json.member.home_site_name, 'IEC Convention Center');

        // Historical pre_registrations snapshot MUST stay preserved even after youth changed to fog_member
        const snapStillPreserved = await get(
            isolated.db,
            `SELECT affiliation_at_registration, home_community_at_registration
             FROM pre_registrations WHERE event_id = ? AND youth_id = ?`,
            [eventId, existingMember.youthId]
        );
        assert.equal(snapStillPreserved.affiliation_at_registration, 'guest_other_community');
        assert.equal(snapStillPreserved.home_community_at_registration, 'Singles for Christ Cebu');
    }
});

test('v152 (5): Member Directory separates Home Site vs Attended Event Site and neutralizes CSV formula prefixes', async () => {
    const isolated = sharedIsolated;
    await resetSharedState(isolated);
    {
        const dirAdmin = await seedAccount(isolated, {
            name: 'Dir Admin',
            email: 'diradmin@test.local',
            username: isolated.BOOTSTRAP_STRONG_ADMIN_USERNAME,
            qrCode: 'FOG-DIR-001',
            permissions: ['access_permissions', 'access_directory', 'access_events', 'add_entries', 'edit_entries', 'access_checkin']
        });

        const siteARes = await isolated.request('/api/sites', {
            method: 'POST',
            cookie: dirAdmin.cookie,
            body: { name: 'Site Alpha Parish', category: 'parish', area: 'North Cebu' }
        });
        const siteBRes = await isolated.request('/api/sites', {
            method: 'POST',
            cookie: dirAdmin.cookie,
            body: { name: 'Site Beta School', category: 'school', area: 'South Cebu' }
        });
        const siteAId = siteARes.json.site.id;
        const siteBId = siteBRes.json.site.id;

        const evtSiteA = await isolated.request('/api/events', {
            method: 'POST',
            cookie: dirAdmin.cookie,
            body: { name: 'Alpha Gathering', event_date: '2027-05-01', site_id: siteAId }
        });
        const evtSiteB = await isolated.request('/api/events', {
            method: 'POST',
            cookie: dirAdmin.cookie,
            body: { name: 'Beta Campus Night', event_date: '2027-05-08', site_id: siteBId }
        });

        // Member 1: Home Site = A, Attended Event at Site B, fog_member
        const m1 = await run(
            isolated.db,
            `INSERT INTO youth (name, age, email, qr_code, affiliation_type, home_site_id, created_at)
             VALUES ('Alice AlphaHome', 20, 'alice@test.local', 'QR-M1', 'fog_member', ?, '2027-05-01')`,
            [siteAId]
        );
        await run(
            isolated.db,
            `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 0, '2027-05-08 18:00:00')`,
            [m1.lastID, evtSiteB.json.id]
        );

        // Member 2: Home Site = B, Attended Event at Site A, guest_other_community with formula payload
        const m2 = await run(
            isolated.db,
            `INSERT INTO youth (name, age, email, qr_code, affiliation_type, home_community_name, home_site_id, created_at)
             VALUES ('Bob BetaHome', 21, 'bob@test.local', 'QR-M2', 'guest_other_community', '=CMD(\"calc\")', ?, '2027-05-01')`,
            [siteBId]
        );
        await run(
            isolated.db,
            `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 1, '2027-05-01 18:00:00')`,
            [m2.lastID, evtSiteA.json.id]
        );

        // Member 3: Home Site = Other (+custom formula), exploring
        const m3 = await run(
            isolated.db,
            `INSERT INTO youth (name, age, email, qr_code, affiliation_type, home_site_other, created_at)
             VALUES ('Cara CustomSite', 18, 'cara@test.local', 'QR-M3', 'exploring', '+SUM(1,2)', '2027-05-01')`
        );

        // Filter 1: home_site_id = Site A -> returns Alice ONLY
        const homeARes = await isolated.request(`/api/youth?home_site_id=${siteAId}`, { cookie: dirAdmin.cookie });
        assert.equal(homeARes.status, 200);
        assert.deepEqual(homeARes.json.map(m => m.name), ['Alice AlphaHome']);
        assert.equal(homeARes.json[0].home_site_name, 'Site Alpha Parish');

        // Filter 2: attended_site_id = Site B -> returns Alice ONLY (proving Home Site A != Attended Event Site B!)
        const attendedBRes = await isolated.request(`/api/youth?attended_site_id=${siteBId}`, { cookie: dirAdmin.cookie });
        assert.equal(attendedBRes.status, 200);
        assert.deepEqual(attendedBRes.json.map(m => m.name), ['Alice AlphaHome']);

        // Filter 3: home_site_id = Site B -> returns Bob ONLY
        const homeBRes = await isolated.request(`/api/youth?home_site_id=${siteBId}`, { cookie: dirAdmin.cookie });
        assert.equal(homeBRes.status, 200);
        assert.deepEqual(homeBRes.json.map(m => m.name), ['Bob BetaHome']);

        // Filter 4: home_site_id = other -> returns Cara ONLY
        const homeOtherRes = await isolated.request('/api/youth?home_site_id=other', { cookie: dirAdmin.cookie });
        assert.equal(homeOtherRes.status, 200);
        assert.deepEqual(homeOtherRes.json.map(m => m.name), ['Cara CustomSite']);

        // Filter 5: affiliation_type = guest_other_community & unspecified
        const guestRes = await isolated.request('/api/youth?affiliation_type=guest_other_community', { cookie: dirAdmin.cookie });
        assert.equal(guestRes.status, 200);
        assert.deepEqual(guestRes.json.map(m => m.name), ['Bob BetaHome']);

        const unspecRes = await isolated.request('/api/youth?affiliation_type=unspecified', { cookie: dirAdmin.cookie });
        assert.equal(unspecRes.status, 200);
        assert.ok(unspecRes.json.some(m => m.name === 'Dir Admin'));
        assert.ok(!unspecRes.json.some(m => m.name === 'Alice AlphaHome'));

        // Invalid filter returns 400
        const badFilter = await isolated.request('/api/youth?affiliation_type=hacked', { cookie: dirAdmin.cookie });
        assert.equal(badFilter.status, 400);

        // CSV Export includes Community Status, Home Community / Org, Home Site & neutralizes formula prefixes
        const csvRes = await isolated.request('/api/youth/export.csv', { cookie: dirAdmin.cookie });
        assert.equal(csvRes.status, 200);
        assert.ok(csvRes.contentType.includes('text/csv'));
        const csvText = csvRes.text;
        assert.ok(csvText.includes('"Community Status","Home Community / Org","Home Site"'));
        assert.ok(csvText.includes('"FOG Member / Regular"'));
        assert.ok(csvText.includes('"Guest — Another Community"'));
        assert.ok(csvText.includes('"No Community Yet / Exploring"'));
        assert.ok(csvText.includes('"Unspecified"'));
        assert.ok(csvText.includes('"\'=CMD(""calc"")"'), 'Leading = formula must be neutralized with leading single quote');
        assert.ok(csvText.includes('"\'+SUM(1,2)"'), 'Leading + formula must be neutralized with leading single quote');
        assert.ok(!csvText.includes(',"=CMD('), 'Raw un-neutralized =CMD formula must never appear in CSV');

        // Filtered CSV via ?format=csv also respects attended_site_id
        const filteredCsvRes = await isolated.request(`/api/youth?format=csv&attended_site_id=${siteBId}`, { cookie: dirAdmin.cookie });
        assert.equal(filteredCsvRes.status, 200);
        assert.ok(filteredCsvRes.text.includes('Alice AlphaHome'));
        assert.ok(!filteredCsvRes.text.includes('Bob BetaHome'));
        assert.ok(m3.lastID > 0);
    }
});

test('v152 (6): Frontend assets, XSS/delegation safety, iOS modal scroll contract & fog-portal-v177 cache-busting', async () => {
    const isolated = sharedIsolated;
    {
        const cssRes = await isolated.request('/css/fog-sites.css');
        assert.equal(cssRes.status, 200);
        const jsRes = await isolated.request('/js/fog-sites.js');
        assert.equal(jsRes.status, 200);
        const preregHtmlRes = await isolated.request('/preregister.html');
        assert.equal(preregHtmlRes.status, 200);
        const preregJsRes = await isolated.request('/preregister.js');
        assert.equal(preregJsRes.status, 200);

        const sitesCss = cssRes.text;
        const sitesJs = jsRes.text;
        const preregHtml = preregHtmlRes.text;
        const preregJs = preregJsRes.text;

        // Warm minimalist palette & iOS-safe v150 modal scroll rules
        assert.ok(sitesCss.includes('#FAF8F5'), 'fog-sites.css must use #FAF8F5 warm canvas');
        assert.ok(sitesCss.includes('#FFFFFF'), 'fog-sites.css must use #FFFFFF card surfaces');
        assert.ok(sitesCss.includes('#EAE3DA'), 'fog-sites.css must use #EAE3DA borders');
        assert.ok(sitesCss.includes('#EA580C'), 'fog-sites.css must use #EA580C warm amber accent');
        assert.ok(sitesCss.includes('.fed-modal-header'), 'fog-sites.css must style fixed .fed-modal-header');
        assert.ok(sitesCss.includes('.fed-modal-scroll-body'), 'fog-sites.css must style .fed-modal-scroll-body');
        assert.ok(sitesCss.includes('flex: 1 1 auto'), 'scroll body must use flex: 1 1 auto');
        assert.ok(sitesCss.includes('min-height: 0'), 'scroll body must use min-height: 0');
        assert.ok(sitesCss.includes('-webkit-overflow-scrolling: touch'), 'scroll body must enable iOS touch momentum');
        assert.ok(sitesCss.includes('overscroll-behavior: contain'), 'scroll body must use overscroll-behavior: contain');
        assert.ok(sitesCss.includes('touch-action: pan-y'), 'scroll body must use touch-action: pan-y');
        assert.ok(sitesCss.includes('fog-modal-scroll-lock'), 'fog-sites.css must include fog-modal-scroll-lock');

        // XSS escaping & delegated listeners (zero inline dynamic handlers)
        const inlineHandlerRe = /\bon(?:click|change|input|submit)\s*=/i;
        assert.ok(sitesJs.includes('function escapeHtml('), 'fog-sites.js must define escapeHtml()');
        assert.ok(!inlineHandlerRe.test(sitesJs), 'fog-sites.js must have ZERO inline event handlers');
        assert.ok(sitesJs.includes('data-site-action'), 'fog-sites.js must use delegated data-site-* attributes');
        assert.ok(sitesJs.includes('data-affil-scope'), 'fog-sites.js must use delegated data-affil-* attributes');
        assert.ok(sitesJs.includes('fog-modal-scroll-lock'), 'fog-sites.js must manage fog-modal-scroll-lock');
        assert.ok(sitesJs.includes('window.scrollTo(0, restoreY)'), 'fog-sites.js must restore exact scrollY');

        assert.ok(preregJs.includes('function escapeHtml('), 'preregister.js must define escapeHtml()');
        assert.ok(!inlineHandlerRe.test(preregJs), 'preregister.js must have ZERO inline event handlers');
        assert.ok(!inlineHandlerRe.test(preregHtml), 'preregister.html must have ZERO inline event handlers');
        assert.ok(preregJs.includes('affiliation_required: true'), 'preregister.js must submit affiliation_required: true');

        // Cache-busting contract in public/sw.js and public/index.html
        const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
        const indexHtml = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');

        assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v177'"), 'public/sw.js must bump CACHE_NAME to fog-portal-v177');
        assert.ok(sw.includes("'/css/fog-sites.css?v=155'"), 'public/sw.js must precache /css/fog-sites.css?v=155');
        assert.ok(sw.includes("'/js/fog-sites.js?v=155'"), 'public/sw.js must precache /js/fog-sites.js?v=155');
        assert.ok(sw.includes("'/js/app.js?v=13.42'"), 'public/sw.js must precache /js/app.js?v=13.42');
        assert.ok(sw.includes("'/js/fog-event-media.js?v=158'"), 'public/sw.js must precache /js/fog-event-media.js?v=158');

        assert.ok(indexHtml.includes('fog_sw_reloaded_v177'), 'public/index.html must bump reload guard to fog_sw_reloaded_v177');
        assert.ok(indexHtml.includes('/css/fog-sites.css?v=155'), 'public/index.html must load /css/fog-sites.css?v=155');
        assert.ok(indexHtml.includes('/js/fog-sites.js?v=155'), 'public/index.html must load /js/fog-sites.js?v=155');
        assert.ok(indexHtml.includes('/js/app.js?v=13.42'), 'public/index.html must load /js/app.js?v=13.42');
        assert.ok(indexHtml.includes('/js/fog-event-media.js?v=158'), 'public/index.html must load /js/fog-event-media.js?v=158');
    }
});
