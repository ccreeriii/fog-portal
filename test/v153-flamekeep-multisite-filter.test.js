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
                contentDisposition: String(res.getHeader('content-disposition') || ''),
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
            if (!settled) {
                settled = true;
                if (err) return reject(err);
                resolve({ status: 404, contentType: '', contentDisposition: '', json: null, text: '' });
            }
        });
    });
}

function getManilaTodayParts() {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Manila',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(new Date());
    const map = {};
    for (const p of parts) map[p.type] = p.value;
    return {
        year: Number(map.year),
        month: Number(map.month),
        day: Number(map.day),
        ymd: `${map.year}-${map.month}-${map.day}`
    };
}

function shiftYmd(baseYmd, deltaDays) {
    const [y, m, d] = baseYmd.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
}

async function createIsolatedApplication() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v153-flamekeep-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;
    const previousGeminiKey = process.env.GEMINI_API_KEY;

    try {
        // Force Silas AI offline/local tool mode for deterministic offline tests
        delete process.env.GEMINI_API_KEY;

        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'faq'), { recursive: true });
        for (const directory of ['terms', 'privacy']) {
            await fsp.cp(
                path.join(repositoryRoot, 'public', directory),
                path.join(temporaryRoot, 'public', directory),
                { recursive: true }
            );
        }
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'faq', 'index.html'),
            path.join(temporaryRoot, 'public', 'faq', 'index.html')
        );
        await fsp.writeFile(
            path.join(temporaryRoot, 'public', 'index.html'),
            '<!doctype html><title>v153 FlameKeep Test</title>'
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
                if (previousNodePath === undefined) delete process.env.NODE_PATH;
                else process.env.NODE_PATH = previousNodePath;
                if (previousGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
                else process.env.GEMINI_API_KEY = previousGeminiKey;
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
        if (previousNodePath === undefined) delete process.env.NODE_PATH;
        else process.env.NODE_PATH = previousNodePath;
        if (previousGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = previousGeminiKey;
        Module._initPaths();
        await fsp.rm(temporaryRoot, { recursive: true, force: true }).catch(() => {});
        throw error;
    }
}

async function seedAccount(isolated, {
    name,
    email,
    username,
    qrCode,
    permissions = [],
    age = 22,
    birthday = null,
    affiliation_type = null,
    home_community_name = null,
    home_site_id = null,
    home_site_other = null
}) {
    const youth = await run(
        isolated.db,
        `INSERT INTO youth (
            name, age, birthday, email, qr_code,
            affiliation_type, home_community_name, home_site_id, home_site_other, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '2026-12-18 09:00:00')`,
        [
            name,
            age,
            birthday,
            email,
            qrCode,
            affiliation_type,
            home_community_name,
            home_site_id,
            home_site_other
        ]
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
    const sessionId = `v153-${user.lastID}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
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
        'embercare_notes',
        'embercare_profiles',
        'embercare_leader_pulses',
        'embercare_campfire_members',
        'embercare_campfire_sessions',
        'embercare_ministry_scopes',
        'small_group_members',
        'small_groups',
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
        await run(isolated.db, `DELETE FROM sites WHERE is_default_hub != 1`);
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

// =========================================================================
// 1. EVENTS & UNIFIED CALENDAR SITE FILTERING (PRESERVING ROSE-PINK BIRTHDAYS)
// =========================================================================
test('v153 (1): Simultaneous-Event Site Filtering on /api/events & /api/calendar/feed preserves Rose-Pink Birthdays', async () => {
    await resetSharedState(sharedIsolated);

    const today = getManilaTodayParts();
    const satDate = shiftYmd(today.ymd, 2);
    const bdayYmd = shiftYmd(today.ymd, 1);
    const bdayMonthDay = bdayYmd.slice(5); // MM-DD
    const rangeStart = shiftYmd(today.ymd, -5);
    const rangeEnd = shiftYmd(today.ymd, 10);

    const defaultHub = await get(sharedIsolated.db, `SELECT id, name FROM sites WHERE is_default_hub = 1`);
    assert.ok(defaultHub && defaultHub.id > 0, 'Default hub site IEC Convention Center must exist');

    const kalingaInsert = await run(
        sharedIsolated.db,
        `INSERT INTO sites (name, category, area, is_default_hub, is_active, sort_order, created_at, updated_at)
         VALUES ('Tabuk Parish Center', 'parish', 'Tabuk / Kalinga', 0, 1, 20, '2026-12-18 09:00:00', '2026-12-18 09:00:00')`
    );
    const kalingaSiteId = kalingaInsert.lastID;

    const member = await seedAccount(sharedIsolated, {
        name: 'Maria Birthday',
        email: 'maria.bday@test.local',
        username: 'maria_bday',
        qrCode: 'QR-MARIA-BDAY',
        birthday: `2004-${bdayMonthDay}`,
        permissions: ['access_events']
    });

    // Simultaneous Saturday events across 3 locations: IEC hub, Tabuk/Kalinga, and Other/Custom venue
    await run(
        sharedIsolated.db,
        `INSERT INTO events (name, event_date, time_start, venue, site_id, site_other, event_points)
         VALUES
            ('Saturday GiG Cebu', ?, '18:00', 'IEC Convention Center', ?, NULL, 10),
            ('Tabuk Youth Outreach', ?, '18:00', 'Tabuk Parish Center', ?, NULL, 10),
            ('Barrio Covered Court Night', ?, '18:00', 'Barangay Hall Covered Court', NULL, 'Barangay Hall Covered Court', 10)`,
        [satDate, defaultHub.id, satDate, kalingaSiteId, satDate]
    );

    // 1A. GET /api/events site_id filtering
    const allEventsRes = await sharedIsolated.request('/api/events', { cookie: member.cookie });
    assert.equal(allEventsRes.status, 200);
    assert.equal(allEventsRes.json.length, 3);

    const kalingaEventsRes = await sharedIsolated.request(`/api/events?site_id=${kalingaSiteId}`, { cookie: member.cookie });
    assert.equal(kalingaEventsRes.status, 200);
    assert.equal(kalingaEventsRes.json.length, 1);
    assert.equal(kalingaEventsRes.json[0].name, 'Tabuk Youth Outreach');
    assert.equal(kalingaEventsRes.json[0].site_name, 'Tabuk Parish Center');
    assert.equal(kalingaEventsRes.json[0].site_area, 'Tabuk / Kalinga');

    const otherEventsRes = await sharedIsolated.request('/api/events?site_id=other', { cookie: member.cookie });
    assert.equal(otherEventsRes.status, 200);
    assert.equal(otherEventsRes.json.length, 1);
    assert.equal(otherEventsRes.json[0].name, 'Barrio Covered Court Night');

    const badEventsRes = await sharedIsolated.request('/api/events?site_id=invalid-id', { cookie: member.cookie });
    assert.equal(badEventsRes.status, 400);

    // 1B. GET /api/calendar/feed site_id filtering preserves Rose-Pink Birthdays layer
    const calAllRes = await sharedIsolated.request(
        `/api/calendar/feed?start=${rangeStart}&end=${rangeEnd}`,
        { cookie: member.cookie }
    );
    assert.equal(calAllRes.status, 200);
    assert.ok(Array.isArray(calAllRes.json.sites) && calAllRes.json.sites.length >= 2, 'Calendar feed must include active sites');
    const allCalEvents = calAllRes.json.items.filter(i => i.sourceType === 'event');
    const allCalBirthdays = calAllRes.json.items.filter(i => i.sourceType === 'birthday' || i.layer === 'birthdays');
    assert.equal(allCalEvents.length, 3);
    assert.equal(allCalBirthdays.length, 1, 'Rose-Pink Birthday item must appear in calendar feed');

    const calKalingaRes = await sharedIsolated.request(
        `/api/calendar/feed?start=${rangeStart}&end=${rangeEnd}&site_id=${kalingaSiteId}`,
        { cookie: member.cookie }
    );
    assert.equal(calKalingaRes.status, 200);
    const kalingaCalEvents = calKalingaRes.json.items.filter(i => i.sourceType === 'event');
    const kalingaCalBirthdays = calKalingaRes.json.items.filter(i => i.sourceType === 'birthday' || i.layer === 'birthdays');
    assert.equal(kalingaCalEvents.length, 1);
    assert.equal(kalingaCalEvents[0].title, 'Tabuk Youth Outreach');
    assert.equal(kalingaCalEvents[0].siteId, kalingaSiteId);
    assert.equal(kalingaCalEvents[0].siteName, 'Tabuk Parish Center');
    assert.equal(kalingaCalBirthdays.length, 1, 'Filtering calendar by site_id MUST preserve Rose-Pink Birthdays layer');

    const calOtherRes = await sharedIsolated.request(
        `/api/calendar/feed?start=${rangeStart}&end=${rangeEnd}&site_id=other`,
        { cookie: member.cookie }
    );
    assert.equal(calOtherRes.status, 200);
    assert.equal(calOtherRes.json.items.filter(i => i.sourceType === 'event').length, 1);
    assert.equal(calOtherRes.json.items.filter(i => i.sourceType === 'event')[0].title, 'Barrio Covered Court Night');
    assert.equal(calOtherRes.json.items.filter(i => i.sourceType === 'birthday' || i.layer === 'birthdays').length, 1);

    // 1C. Frontend wiring checks
    const indexHtml = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const appJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');
    const calJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-calendar.js'), 'utf8');

    assert.ok(indexHtml.includes('id="eventSiteFilterBar"'), 'index.html must include #eventSiteFilterBar');
    assert.ok(indexHtml.includes('id="eventsSiteFilterSelect"'), 'index.html must include #eventsSiteFilterSelect dropdown');
    assert.ok(appJs.includes('data-events-site-select'), 'app.js must wire delegated data-events-site-select dropdown');
    assert.ok(appJs.includes('fog-event-list-venue'), 'app.js must render clean plain-text site/venue line on event cards');
    assert.ok(calJs.includes('data-cal-filters-toggle'), 'fog-calendar.js must render collapsible filter panel toggle');
    assert.ok(calJs.includes('id="fogCalFilterPanel"'), 'fog-calendar.js must render #fogCalFilterPanel');
    assert.ok(calJs.includes('data-cal-site-filter'), 'fog-calendar.js must render compact site filter select');
    assert.ok(calJs.includes('matchesCalendarSiteFilter'), 'fog-calendar.js must filter only event items while preserving birthdays');
});

// =========================================================================
// 2. CHECK-IN VISITING-GUEST FOOTNOTE & SPRINT 1A ADDITIVE 4-BOX MATH
// =========================================================================
test('v153 (2): Event analytics returns exact visiting_guests_count without altering Sprint 1A 4-box math or Turnout %', async () => {
    await resetSharedState(sharedIsolated);

    const today = getManilaTodayParts();
    const earlierDate = shiftYmd(today.ymd, -21);
    const currentDate = today.ymd;

    const checkinStaff = await seedAccount(sharedIsolated, {
        name: 'Checkin Volunteer',
        email: 'checkin@test.local',
        username: 'checkin_vol',
        qrCode: 'QR-CHECKIN',
        permissions: ['access_checkin', 'access_events', 'access_attendance']
    });

    const fogPreReg = await seedAccount(sharedIsolated, {
        name: 'Paolo Regular',
        email: 'paolo@test.local',
        username: 'paolo_reg',
        qrCode: 'QR-PAOLO',
        affiliation_type: 'fog_member'
    });
    const noShowMember = await seedAccount(sharedIsolated, {
        name: 'Nora NoShow',
        email: 'nora@test.local',
        username: 'nora_ns',
        qrCode: 'QR-NORA',
        affiliation_type: 'guest_other_community',
        home_community_name: 'SFC Chapter'
    });
    const returningGuest = await seedAccount(sharedIsolated, {
        name: 'Gab Returning Guest',
        email: 'gab@test.local',
        username: 'gab_guest',
        qrCode: 'QR-GAB',
        affiliation_type: 'guest_other_community',
        home_community_name: 'YFC Parish'
    });
    const newExploring = await seedAccount(sharedIsolated, {
        name: 'Elena Exploring',
        email: 'elena@test.local',
        username: 'elena_exp',
        qrCode: 'QR-ELENA',
        affiliation_type: 'exploring'
    });
    const newGuest = await seedAccount(sharedIsolated, {
        name: 'Marco Visiting Guest',
        email: 'marco@test.local',
        username: 'marco_guest',
        qrCode: 'QR-MARCO',
        affiliation_type: 'guest_other_community',
        home_community_name: 'CFC Youth'
    });

    const prevEv = await run(
        sharedIsolated.db,
        `INSERT INTO events (name, event_date, time_start, venue, event_points) VALUES ('Prior Gathering', ?, '18:00', 'IEC', 10)`,
        [earlierDate]
    );
    const currEv = await run(
        sharedIsolated.db,
        `INSERT INTO events (name, event_date, time_start, venue, event_points) VALUES ('Saturday GiG Multi-Site', ?, '18:00', 'IEC', 10)`,
        [currentDate]
    );
    const zeroGuestEv = await run(
        sharedIsolated.db,
        `INSERT INTO events (name, event_date, time_start, venue, event_points) VALUES ('Core Leaders Night', ?, '18:00', 'IEC', 10)`,
        [currentDate]
    );

    // Earlier attendance so returningGuest counts as Returning Walk-In
    await run(
        sharedIsolated.db,
        `INSERT INTO attendance (event_id, youth_id, checked_in_at, is_walkin) VALUES (?, ?, ?, 0)`,
        [prevEv.lastID, returningGuest.youthId, `${earlierDate} 18:10:00`]
    );

    // Pre-registrations for current event: Paolo (arrives) + Nora (no-show visiting guest)
    await run(
        sharedIsolated.db,
        `INSERT INTO pre_registrations (event_id, youth_id, created_at) VALUES (?, ?, ?), (?, ?, ?)`,
        [currEv.lastID, fogPreReg.youthId, `${currentDate} 10:00:00`, currEv.lastID, noShowMember.youthId, `${currentDate} 10:05:00`]
    );

    // Checked-in arrivals: Paolo (pre-reg), Gab (returning walk-in guest), Elena (new walk-in exploring), Marco (new walk-in guest)
    await run(
        sharedIsolated.db,
        `INSERT INTO attendance (event_id, youth_id, checked_in_at, is_walkin) VALUES
            (?, ?, ?, 0),
            (?, ?, ?, 1),
            (?, ?, ?, 1),
            (?, ?, ?, 1)`,
        [
            currEv.lastID, fogPreReg.youthId, `${currentDate} 18:01:00`,
            currEv.lastID, returningGuest.youthId, `${currentDate} 18:02:00`,
            currEv.lastID, newExploring.youthId, `${currentDate} 18:03:00`,
            currEv.lastID, newGuest.youthId, `${currentDate} 18:04:00`
        ]
    );

    // Zero-guest event arrival: Paolo only
    await run(
        sharedIsolated.db,
        `INSERT INTO attendance (event_id, youth_id, checked_in_at, is_walkin) VALUES (?, ?, ?, 1)`,
        [zeroGuestEv.lastID, fogPreReg.youthId, `${currentDate} 19:00:00`]
    );

    const analyticsRes = await sharedIsolated.request(`/api/events/${currEv.lastID}/analytics`, { cookie: checkinStaff.cookie });
    assert.equal(analyticsRes.status, 200);
    const stats = analyticsRes.json;

    // Sprint 1A additive 4-box math 100% untouched
    assert.equal(stats.arrived_count, 4);
    assert.equal(stats.prereg_total, 2);
    assert.equal(stats.prereg_arrived, 1);
    assert.equal(stats.walkin_returning_count, 1);
    assert.equal(stats.new_walkin_count, 2);
    assert.equal(
        stats.prereg_arrived + stats.walkin_returning_count + stats.new_walkin_count,
        stats.arrived_count,
        'Strict Sprint 1A additive invariant must hold'
    );
    assert.equal(stats.turnout_rate, 50, 'Turnout % must remain Pre-Reg Arrived / Pre-Reg Total (0-100%)');
    assert.ok(stats.turnout_rate >= 0 && stats.turnout_rate <= 100);

    // Visiting guests footnote count: ONLY arrived guest_other_community (Gab + Marco = 2; excludes no-show Nora & exploring Elena)
    assert.equal(stats.visiting_guests_count, 2);

    const zeroRes = await sharedIsolated.request(`/api/events/${zeroGuestEv.lastID}/analytics`, { cookie: checkinStaff.cookie });
    assert.equal(zeroRes.status, 200);
    assert.equal(zeroRes.json.visiting_guests_count, 0);

    const indexHtml = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const appJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');
    assert.ok(indexHtml.includes('id="checkinVisitingGuestsFootnote"'));
    assert.ok(indexHtml.includes('id="eventDetailsVisitingGuestsFootnote"'));
    assert.ok(appJs.includes('formatVisitingGuestsFootnote'));
    assert.ok(appJs.includes('visiting_guests_count'));
});

// =========================================================================
// 3. FLAMEKEEP GUEST ISOLATION, EXPLORING INCLUSION & 4-TIER RBAC
// =========================================================================
test('v153 (3): FlameKeep Drift Radar & First-Timers exclude guest_other_community by default, include exploring, support include_visiting_guests=1 & preserve RBAC', async () => {
    await resetSharedState(sharedIsolated);

    const today = getManilaTodayParts();
    const d40 = shiftYmd(today.ymd, -40);
    const d20 = shiftYmd(today.ymd, -20);
    const d5 = shiftYmd(today.ymd, -5);

    const defaultHub = await get(sharedIsolated.db, `SELECT id FROM sites WHERE is_default_hub = 1`);

    const shepherdLead = await seedAccount(sharedIsolated, {
        name: 'Shepherd Lead',
        email: 'lead@test.local',
        username: 'shepherd_lead',
        qrCode: 'QR-LEAD',
        permissions: ['access_shepherd_lead']
    });
    const facilitator = await seedAccount(sharedIsolated, {
        name: 'Fire Circle Facilitator',
        email: 'fac@test.local',
        username: 'fac_user',
        qrCode: 'QR-FAC',
        permissions: ['access_facilitator_care']
    });
    const trainee = await seedAccount(sharedIsolated, {
        name: 'Trainee User',
        email: 'trainee@test.local',
        username: 'trainee_user',
        qrCode: 'QR-TRAINEE',
        permissions: ['access_facilitator_trainee']
    });
    const ordinary = await seedAccount(sharedIsolated, {
        name: 'Ordinary Youth',
        email: 'ord@test.local',
        username: 'ord_user',
        qrCode: 'QR-ORD',
        permissions: []
    });

    // Returning (2 visits, last 20d ago -> Drift Radar)
    const driftFog = await seedAccount(sharedIsolated, {
        name: 'Daniel FOG Drift',
        email: 'daniel@test.local',
        username: 'daniel_fog',
        qrCode: 'QR-DAN',
        affiliation_type: 'fog_member',
        home_site_id: defaultHub.id
    });
    const driftExploring = await seedAccount(sharedIsolated, {
        name: 'Eva Exploring Drift',
        email: 'eva@test.local',
        username: 'eva_exp',
        qrCode: 'QR-EVA',
        affiliation_type: 'exploring',
        home_site_id: defaultHub.id
    });
    const driftGuest = await seedAccount(sharedIsolated, {
        name: 'Gino Visiting Drift',
        email: 'gino@test.local',
        username: 'gino_guest',
        qrCode: 'QR-GINO',
        affiliation_type: 'guest_other_community',
        home_community_name: 'Partner Parish Youth'
    });

    // First-Timers (1 visit, 5d ago -> First-Timers 14-day hot welcome queue)
    const ftExploring = await seedAccount(sharedIsolated, {
        name: 'Fiona Exploring FirstTimer',
        email: 'fiona@test.local',
        username: 'fiona_ft',
        qrCode: 'QR-FIONA',
        affiliation_type: 'exploring',
        home_site_id: defaultHub.id
    });
    const ftGuest = await seedAccount(sharedIsolated, {
        name: 'Gael Visiting FirstTimer',
        email: 'gael@test.local',
        username: 'gael_ft',
        qrCode: 'QR-GAEL',
        affiliation_type: 'guest_other_community',
        home_community_name: 'Visiting Diocese Choir'
    });

    const evOld = await run(
        sharedIsolated.db,
        `INSERT INTO events (name, event_date, time_start, venue, site_id, event_points) VALUES ('Older GiG', ?, '18:00', 'IEC', ?, 10)`,
        [d40, defaultHub.id]
    );
    const evDrift = await run(
        sharedIsolated.db,
        `INSERT INTO events (name, event_date, time_start, venue, site_id, event_points) VALUES ('Drift GiG', ?, '18:00', 'IEC', ?, 10)`,
        [d20, defaultHub.id]
    );
    const evRecent = await run(
        sharedIsolated.db,
        `INSERT INTO events (name, event_date, time_start, venue, site_id, event_points) VALUES ('Recent GiG', ?, '18:00', 'IEC', ?, 10)`,
        [d5, defaultHub.id]
    );

    // Seed 2 attendances for drift trio
    for (const person of [driftFog, driftExploring, driftGuest]) {
        await run(
            sharedIsolated.db,
            `INSERT INTO attendance (event_id, youth_id, checked_in_at, is_walkin) VALUES (?, ?, ?, 0), (?, ?, ?, 0)`,
            [evOld.lastID, person.youthId, `${d40} 18:00:00`, evDrift.lastID, person.youthId, `${d20} 18:00:00`]
        );
    }
    // Seed 1 attendance for first-timer pair
    for (const person of [ftExploring, ftGuest]) {
        await run(
            sharedIsolated.db,
            `INSERT INTO attendance (event_id, youth_id, checked_in_at, is_walkin) VALUES (?, ?, ?, 1)`,
            [evRecent.lastID, person.youthId, `${d5} 18:00:00`]
        );
    }

    // Put driftExploring and driftGuest into facilitator's Fire Circle to verify scoped isolation
    const circle = await run(
        sharedIsolated.db,
        `INSERT INTO small_groups (name, leader_id, group_type) VALUES ('Alpha Circle', ?, 'fire_circle')`,
        [facilitator.youthId]
    );
    await run(
        sharedIsolated.db,
        `INSERT INTO small_group_members (group_id, youth_id, status) VALUES (?, ?, 'Approved'), (?, ?, 'Approved')`,
        [circle.lastID, driftExploring.youthId, circle.lastID, driftGuest.youthId]
    );

    // 3A. RBAC: Ordinary & Trainee remain denied (403)
    assert.equal((await sharedIsolated.request('/api/embercare/dashboard', { cookie: ordinary.cookie })).status, 403);
    assert.equal((await sharedIsolated.request('/api/embercare/dashboard', { cookie: trainee.cookie })).status, 403);

    // 3B. Default Shepherd Lead dashboard excludes visiting guests, includes exploring
    const defDash = await sharedIsolated.request('/api/embercare/dashboard', { cookie: shepherdLead.cookie });
    assert.equal(defDash.status, 200);
    assert.equal(defDash.json.include_visiting_guests, false);
    assert.equal(defDash.json.excluded_visiting_guests_count, 2);
    assert.equal(defDash.json.excluded_visiting_guests_drift, 1);
    assert.equal(defDash.json.excluded_visiting_guests_first_timers, 1);

    const defDriftIds = defDash.json.drift_radar.map(m => m.youth_id);
    assert.ok(defDriftIds.includes(driftFog.youthId), 'FOG member must appear in Drift Radar');
    assert.ok(defDriftIds.includes(driftExploring.youthId), 'Exploring member must remain included in Drift Radar');
    assert.ok(!defDriftIds.includes(driftGuest.youthId), 'Visiting guest must be EXCLUDED from Drift Radar by default');

    const expDriftCard = defDash.json.drift_radar.find(m => m.youth_id === driftExploring.youthId);
    assert.equal(expDriftCard.affiliation_type, 'exploring');
    assert.equal(expDriftCard.home_site_name, 'IEC Convention Center');

    const defFtIds = defDash.json.first_timers.map(m => m.youth_id);
    assert.ok(defFtIds.includes(ftExploring.youthId), 'Exploring first-timer must remain included');
    assert.ok(!defFtIds.includes(ftGuest.youthId), 'Visiting guest first-timer must be EXCLUDED by default');
    assert.equal(defDash.json.kpis.first_timers_30d, 1, 'First-Timers KPI must exclude hidden visiting guests');
    assert.equal(defDash.json.kpis.drift_14_27, 2, 'Drift KPI must exclude hidden visiting guests');

    // 3C. Opt-in ?include_visiting_guests=1 includes visiting guests cleanly
    const incDash = await sharedIsolated.request('/api/embercare/dashboard?include_visiting_guests=1', { cookie: shepherdLead.cookie });
    assert.equal(incDash.status, 200);
    assert.equal(incDash.json.include_visiting_guests, true);
    assert.equal(incDash.json.excluded_visiting_guests_count, 0);
    assert.ok(incDash.json.drift_radar.some(m => m.youth_id === driftGuest.youthId && m.affiliation_type === 'guest_other_community'));
    assert.ok(incDash.json.first_timers.some(m => m.youth_id === ftGuest.youthId && m.affiliation_type === 'guest_other_community'));

    // 3D. Facilitator Care scope still strictly isolated AND excludes visiting guests by default
    const facDef = await sharedIsolated.request('/api/embercare/dashboard', { cookie: facilitator.cookie });
    assert.equal(facDef.status, 200);
    assert.deepEqual(facDef.json.drift_radar.map(m => m.youth_id), [driftExploring.youthId]);
    assert.equal(facDef.json.excluded_visiting_guests_count, 1);

    const facInc = await sharedIsolated.request('/api/embercare/dashboard?include_visiting_guests=1', { cookie: facilitator.cookie });
    assert.equal(facInc.status, 200);
    const facIncIds = facInc.json.drift_radar.map(m => m.youth_id).sort((a, b) => a - b);
    assert.deepEqual(facIncIds, [driftExploring.youthId, driftGuest.youthId].sort((a, b) => a - b));
    assert.ok(!facIncIds.includes(driftFog.youthId), 'Facilitator must never see out-of-scope youth even with include_visiting_guests=1');
});

// =========================================================================
// 4. FLAMEKEEP SITE FILTERING & FORMULA-SAFE CSV EXPORT
// =========================================================================
test('v153 (4): FlameKeep home_site_id, attended_site_id & affiliation_type filters and formula-safe flamekeep-drift-radar.csv', async () => {
    await resetSharedState(sharedIsolated);

    const today = getManilaTodayParts();
    const d35 = shiftYmd(today.ymd, -35);
    const d18 = shiftYmd(today.ymd, -18);

    const defaultHub = await get(sharedIsolated.db, `SELECT id FROM sites WHERE is_default_hub = 1`);
    const kalingaSite = await run(
        sharedIsolated.db,
        `INSERT INTO sites (name, category, area, is_default_hub, is_active, sort_order, created_at, updated_at)
         VALUES ('Tabuk Mission Hub', 'outreach_site', 'Tabuk / Kalinga', 0, 1, 25, '2026-12-18 09:00:00', '2026-12-18 09:00:00')`
    );

    const lead = await seedAccount(sharedIsolated, {
        name: 'Lead Shepherd',
        email: 'lead2@test.local',
        username: 'lead2',
        qrCode: 'QR-LEAD2',
        permissions: ['access_shepherd_lead']
    });

    const cebuMember = await seedAccount(sharedIsolated, {
        name: 'Cebu Regular',
        email: 'cebu@test.local',
        username: 'cebu_m',
        qrCode: 'QR-CEBU',
        affiliation_type: 'fog_member',
        home_site_id: defaultHub.id
    });
    const kalingaMember = await seedAccount(sharedIsolated, {
        name: '=CMD|Kalinga Member',
        email: 'kalinga@test.local',
        username: 'kalinga_m',
        qrCode: 'QR-KAL',
        affiliation_type: 'exploring',
        home_site_id: kalingaSite.lastID
    });
    const otherHomeMember = await seedAccount(sharedIsolated, {
        name: 'Custom Home Member',
        email: 'other@test.local',
        username: 'other_m',
        qrCode: 'QR-OTH',
        affiliation_type: 'fog_member',
        home_site_other: 'Barrio San Jose'
    });
    const unspecMember = await seedAccount(sharedIsolated, {
        name: 'Unspecified Member',
        email: 'unspec@test.local',
        username: 'unspec_m',
        qrCode: 'QR-UNSPEC'
    });

    const evCebu1 = await run(
        sharedIsolated.db,
        `INSERT INTO events (name, event_date, time_start, venue, site_id, event_points) VALUES ('Cebu GiG 1', ?, '18:00', 'IEC', ?, 10)`,
        [d35, defaultHub.id]
    );
    const evCebu2 = await run(
        sharedIsolated.db,
        `INSERT INTO events (name, event_date, time_start, venue, site_id, event_points) VALUES ('Cebu GiG 2', ?, '18:00', 'IEC', ?, 10)`,
        [d18, defaultHub.id]
    );
    const evKalinga1 = await run(
        sharedIsolated.db,
        `INSERT INTO events (name, event_date, time_start, venue, site_id, event_points) VALUES ('Kalinga Outreach 1', ?, '18:00', 'Tabuk', ?, 10)`,
        [d35, kalingaSite.lastID]
    );
    const evKalinga2 = await run(
        sharedIsolated.db,
        `INSERT INTO events (name, event_date, time_start, venue, site_id, event_points) VALUES ('Kalinga Outreach 2', ?, '18:00', 'Tabuk', ?, 10)`,
        [d18, kalingaSite.lastID]
    );

    // Attendance: cebuMember & unspecMember attended Cebu; kalingaMember & otherHomeMember attended Kalinga
    for (const m of [cebuMember, unspecMember]) {
        await run(
            sharedIsolated.db,
            `INSERT INTO attendance (event_id, youth_id, checked_in_at, is_walkin) VALUES (?, ?, ?, 0), (?, ?, ?, 0)`,
            [evCebu1.lastID, m.youthId, `${d35} 18:00:00`, evCebu2.lastID, m.youthId, `${d18} 18:00:00`]
        );
    }
    for (const m of [kalingaMember, otherHomeMember]) {
        await run(
            sharedIsolated.db,
            `INSERT INTO attendance (event_id, youth_id, checked_in_at, is_walkin) VALUES (?, ?, ?, 0), (?, ?, ?, 0)`,
            [evKalinga1.lastID, m.youthId, `${d35} 18:00:00`, evKalinga2.lastID, m.youthId, `${d18} 18:00:00`]
        );
    }

    // home_site_id filters
    const byKalingaHome = await sharedIsolated.request(`/api/embercare/dashboard?home_site_id=${kalingaSite.lastID}`, { cookie: lead.cookie });
    assert.deepEqual(byKalingaHome.json.drift_radar.map(r => r.youth_id), [kalingaMember.youthId]);

    const byOtherHome = await sharedIsolated.request('/api/embercare/dashboard?home_site_id=other', { cookie: lead.cookie });
    assert.deepEqual(byOtherHome.json.drift_radar.map(r => r.youth_id), [otherHomeMember.youthId]);

    const byUnspecHome = await sharedIsolated.request('/api/embercare/dashboard?home_site_id=unspecified', { cookie: lead.cookie });
    assert.deepEqual(byUnspecHome.json.drift_radar.map(r => r.youth_id), [unspecMember.youthId]);

    // attended_site_id filter
    const byKalingaAttended = await sharedIsolated.request(`/api/embercare/dashboard?attended_site_id=${kalingaSite.lastID}`, { cookie: lead.cookie });
    assert.deepEqual(
        byKalingaAttended.json.drift_radar.map(r => r.youth_id).sort((a, b) => a - b),
        [kalingaMember.youthId, otherHomeMember.youthId].sort((a, b) => a - b)
    );

    // affiliation_type filter
    const byExploring = await sharedIsolated.request('/api/embercare/dashboard?affiliation_type=exploring', { cookie: lead.cookie });
    assert.deepEqual(byExploring.json.drift_radar.map(r => r.youth_id), [kalingaMember.youthId]);

    // CSV export: FlameKeep filename + neutralized formula injection + Community Status / Home Site headers
    const csvRes = await sharedIsolated.request(`/api/embercare/export.csv?home_site_id=${kalingaSite.lastID}`, { cookie: lead.cookie });
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.contentDisposition.includes('flamekeep-drift-radar.csv'), 'CSV filename must be rebranded to flamekeep-drift-radar.csv');
    assert.ok(csvRes.text.includes('Community Status'), 'CSV must include Community Status column');
    assert.ok(csvRes.text.includes('Home Site'), 'CSV must include Home Site column');
    assert.ok(csvRes.text.includes("'=CMD|Kalinga Member"), 'CSV must neutralize leading = formula prefix');
});

// =========================================================================
// 5. FULL ZERO-DOWNTIME REBRAND (EMBERCARE -> FLAMEKEEP) + /FAQ/ SYNC
// =========================================================================
test('v153 (5): Zero-downtime EmberCare -> FlameKeep rebrand across UI, Admin Permissions, Silas AI v2 & /faq/ while keeping backend paths/tables intact', async () => {
    await resetSharedState(sharedIsolated);

    const lead = await seedAccount(sharedIsolated, {
        name: 'Silas Lead',
        email: 'silas.lead@test.local',
        username: 'silas_lead',
        qrCode: 'QR-SILAS-LEAD',
        permissions: ['access_ai', 'access_shepherd_lead']
    });

    // 5A. Silas AI v2 responds with FlameKeep branding
    const silasRes = await sharedIsolated.request('/api/ai/chat', {
        method: 'POST',
        cookie: lead.cookie,
        body: { message: 'Who is drifting in FlameKeep right now?' }
    });
    assert.equal(silasRes.status, 200);
    assert.ok(silasRes.json.reply.includes('FlameKeep Pastoral Summary'), 'Silas AI reply must use FlameKeep branding');
    assert.ok(!silasRes.json.reply.includes('EmberCare'), 'Silas AI reply must not mention EmberCare');

    // 5B. Live /faq/ endpoint and static public/faq/index.html synced with FlameKeep & v152-v153 guides
    const faqRes = await sharedIsolated.request('/faq/');
    assert.equal(faqRes.status, 200);
    const staticFaqHtml = await fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');
    assert.equal(staticFaqHtml, faqRes.text, 'Static public/faq/index.html must match GET /faq/ byte-for-byte');

    for (const requiredPhrase of [
        'FlameKeep',
        'Sites Registry',
        'Zero-Scroll Events Site Dropdown',
        'Unified Calendar Site Filter',
        'Community Status',
        'Visiting Guests',
        'Show Visiting Guests',
        'Exploring',
        'Home Site &amp; Event Site Filters',
        'v182 / Current Portal Features'
    ]) {
        assert.ok(faqRes.text.includes(requiredPhrase), `/faq/ must include "${requiredPhrase}"`);
    }
    assert.ok(!/EmberCare|Ember Care/.test(faqRes.text), '/faq/ must have ZERO leftover user-facing EmberCare strings');
    assert.ok(faqRes.text.includes('id="embercare"'), '/faq/ must preserve #embercare deep-link anchor for zero-downtime');

    // 5C. Zero leftover user-facing EmberCare strings across UI & Admin Permissions & Facilitator Hub & FOG Equip & Silas AI
    const filesToAudit = [
        ['public/index.html', true],
        ['public/js/app.js', true],
        ['public/js/fog-pass.js', true],
        ['public/js/facilitator-hub.js', true],
        ['public/js/fog-equip.js', true],
        ['public/js/silas-ai.js', true],
        ['lib/fog-equip-schema.js', true]
    ];
    for (const [relPath] of filesToAudit) {
        const content = await fsp.readFile(path.join(repositoryRoot, relPath), 'utf8');
        assert.ok(content.includes('FlameKeep'), `${relPath} must use FlameKeep user-facing copy`);
        assert.ok(!/EmberCare|Ember Care/.test(content), `${relPath} must have ZERO leftover EmberCare strings`);
    }

    const indexHtml = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    assert.ok(indexHtml.includes('value="access_shepherd_lead"'), 'Permission key access_shepherd_lead must stay intact');
    assert.ok(indexHtml.includes('value="access_ministry_care"'), 'Permission key access_ministry_care must stay intact');
    assert.ok(indexHtml.includes('value="access_facilitator_care"'), 'Permission key access_facilitator_care must stay intact');
    assert.ok(indexHtml.includes('FlameKeep: Shepherd Lead'));

    const ecJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'embercare.js'), 'utf8');
    assert.ok(ecJs.includes('🔥 FlameKeep'), 'Sidebar nav label must be FlameKeep');
    assert.ok(ecJs.includes('FlameKeep Pastoral Care'), 'Workspace header & PIN lock title must be FlameKeep');
    assert.ok(ecJs.includes("FogPass.requireSensitivePin('embercare'"), 'PIN scope key must remain embercare for zero-downtime');
    assert.ok(ecJs.includes('/api/embercare/dashboard'), 'API path must remain /api/embercare/* for zero-downtime');
    assert.ok(ecJs.includes('window.FlameKeep = EmberCare'), 'window.FlameKeep alias must be exposed alongside window.EmberCare');
    assert.ok(ecJs.includes('data-ec-action="toggle-visiting-guests"'), '1-tap Show Visiting Guests toggle must be wired');
    assert.ok(ecJs.includes('data-ec-filter="home_site"'), 'Home Site filter must be wired');
    assert.ok(ecJs.includes('data-ec-filter="attended_site"'), 'Event Site filter must be wired');

    // 5D. SQLite embercare_* tables remain intact
    for (const tableName of ['embercare_profiles', 'embercare_notes', 'embercare_leader_pulses', 'embercare_campfire_sessions', 'embercare_campfire_members']) {
        const row = await get(sharedIsolated.db, `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`, [tableName]);
        assert.ok(row, `SQLite table ${tableName} must remain intact for zero-downtime`);
    }
});

// =========================================================================
// 6. CACHE-BUSTING (v153) & SECURITY CONTRACT
// =========================================================================
test('v153 (6): fog-portal-v182 Cache-Busting, escapeHtml() & zero inline dynamic handlers contract', async () => {
    const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const indexHtml = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const ecJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'embercare.js'), 'utf8');
    const calJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-calendar.js'), 'utf8');
    const sitesJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-sites.js'), 'utf8');

    assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v182'"));
    assert.ok(indexHtml.includes('fog_sw_reloaded_v182'));

    const expectedAssets = [
        '/js/app.js?v=13.42',
        '/js/fog-sites.js?v=155',
        '/css/fog-sites.css?v=155',
        '/js/fog-calendar.js?v=155',
        '/css/fog-calendar.css?v=154',
        '/js/embercare.js?v=158',
        '/css/embercare-roles.css?v=153',
        '/js/fog-home.js?v=158',
        '/js/fog-pass.js?v=153',
        '/js/fog-equip.js?v=158',
        '/js/silas-ai.js?v=158',
        '/js/facilitator-hub.js?v=165'
    ];
    for (const asset of expectedAssets) {
        assert.ok(sw.includes(`'${asset}'`), `public/sw.js must precache ${asset}`);
        assert.ok(indexHtml.includes(asset), `public/index.html must reference ${asset}`);
    }
    assert.ok(sw.includes("'/css/fog-faq.css?v=182'"));
    assert.ok(sw.includes("'/js/fog-faq.js?v=182'"));

    const inlineHandlerRe = /\bon(?:click|change|input|submit)\s*=/i;
    for (const [label, src] of [
        ['embercare.js', ecJs],
        ['fog-calendar.js', calJs],
        ['fog-sites.js', sitesJs]
    ]) {
        assert.ok(src.includes('function escapeHtml('), `${label} must define escapeHtml()`);
        assert.equal(inlineHandlerRe.test(src), false, `${label} must have ZERO inline event handlers`);
    }
});
