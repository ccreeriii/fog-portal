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

const {
    DEFAULT_KOINONIA_ACTIVITY_CATEGORIES,
    EXTERNAL_ACTIVITY_DAILY_CAP,
    EXTERNAL_ACTIVITY_WATER_REWARD,
    EXTERNAL_ACTIVITY_SPARKS_REWARD,
    computeScreenTimeState
} = require('../lib/koinonia-schema');

const {
    FAQ_ASSET_VERSION,
    FAQ_SECTIONS,
    renderFaqPageHtml
} = require('../lib/help-faq');

function run(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function onRun(error) {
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
        database.close((error) => (error ? reject(error) : resolve()));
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

function dispatchExpressRequest(app, pathname, { method = 'GET', cookie, body, headers = {} } = {}) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const socket = new MockSocket();
        const req = new http.IncomingMessage(socket);
        req._read = () => {};
        req.method = method.toUpperCase();
        req.url = pathname;
        req.originalUrl = pathname;
        req.headers = { host: 'isolated.test' };
        for (const [k, v] of Object.entries(headers)) {
            req.headers[k.toLowerCase()] = v;
        }
        if (cookie) req.headers.cookie = cookie;

        let payloadBuf = null;
        if (body !== undefined) {
            payloadBuf = Buffer.from(JSON.stringify(body), 'utf8');
            req.headers['content-type'] = 'application/json';
            req.headers['content-length'] = String(payloadBuf.length);
        }

        const res = new http.ServerResponse(req);
        res.assignSocket(socket);

        const bodyBuffers = [];
        const originalWrite = res.write.bind(res);
        const originalEnd = res.end.bind(res);

        const finishResponse = () => {
            if (settled) return;
            settled = true;
            const buffer = Buffer.concat(bodyBuffers);
            const text = buffer.toString('utf8');
            let json = null;
            try {
                json = JSON.parse(text);
            } catch (_err) {
                json = null;
            }
            const responseHeaders = {};
            const rawHeaders = typeof res.getHeaders === 'function' ? res.getHeaders() : {};
            for (const [hk, hv] of Object.entries(rawHeaders)) {
                responseHeaders[hk.toLowerCase()] = hv;
            }
            resolve({
                status: res.statusCode,
                headers: responseHeaders,
                json,
                text,
                byteLength: buffer.length
            });
        };

        res.write = (chunk, encoding, callback) => {
            if (chunk) {
                bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'));
            }
            originalWrite(chunk, encoding, callback);
            return true;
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
        res.once('error', (err) => {
            if (!settled) {
                settled = true;
                reject(err);
            }
        });

        app(req, res, (err) => {
            if (!settled) {
                settled = true;
                if (err) reject(err);
                else {
                    res.statusCode = 404;
                    resolve({ status: 404, headers: {}, json: null, text: '', byteLength: 0 });
                }
            }
        });

        setImmediate(() => {
            if (payloadBuf) req.push(payloadBuf);
            req.push(null);
        });
    });
}

function extractIndexLocalAssets(indexHtml) {
    const assets = [];
    const seen = new Set();
    const pattern = /(?:href|src)="(\/(?:css|js)\/[^"]+)"/g;
    let match;
    while ((match = pattern.exec(indexHtml)) !== null) {
        const url = match[1];
        if (!seen.has(url)) {
            seen.add(url);
            assets.push(url);
        }
    }
    return assets;
}

function collectObjectKeys(value, bag = new Set()) {
    if (!value || typeof value !== 'object') return bag;
    if (Array.isArray(value)) {
        for (const item of value) collectObjectKeys(item, bag);
        return bag;
    }
    for (const [k, v] of Object.entries(value)) {
        bag.add(k.toLowerCase());
        collectObjectKeys(v, bag);
    }
    return bag;
}

function assertZeroPii(payload, piiTokens, label) {
    const serialized = JSON.stringify(payload || {});
    for (const token of piiTokens) {
        assert.equal(serialized.includes(token), false, `${label}: must NEVER leak PII token "${token}"`);
    }
    const keys = collectObjectKeys(payload);
    const forbiddenKeys = [
        'email',
        'mobile',
        'birthday',
        'address',
        'parents_name',
        'qr_code',
        'password',
        'restricted_notes',
        'intent_message',
        'social_media'
    ];
    for (const fk of forbiddenKeys) {
        assert.equal(keys.has(fk), false, `${label}: must NEVER expose forbidden field "${fk}"`);
    }
}

async function createSharedIsolatedApp() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v166-koinonia-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'img'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'faq'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'vendor', 'three'), { recursive: true });

        const staticCopies = [
            ['public', 'index.html'],
            ['public', 'sw.js'],
            ['public', 'img', 'logo.png'],
            ['public', 'css', 'ember-haven-3d.css'],
            ['public', 'css', 'fog-faq.css'],
            ['public', 'js', 'ember-haven-3d.js'],
            ['public', 'js', 'ember-haven-chapters.js'],
            ['public', 'js', 'fog-offline-cache.js'],
            ['public', 'js', 'fog-offline-outbox.js'],
            ['public', 'js', 'fog-faq.js'],
            ['public', 'faq', 'index.html'],
            ['public', 'faq', 'faq.js'],
            ['public', 'vendor', 'three', 'three.module.min.js'],
            ['public', 'vendor', 'three', 'three.core.min.js']
        ];
        for (const parts of staticCopies) {
            await fsp.cp(path.join(repositoryRoot, ...parts), path.join(temporaryRoot, ...parts));
        }
        for (const directory of ['terms', 'privacy']) {
            await fsp.cp(
                path.join(repositoryRoot, 'public', directory),
                path.join(temporaryRoot, 'public', directory),
                { recursive: true }
            );
        }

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

        const isolatedServerPath = path.join(temporaryRoot, 'server.js');
        await fsp.writeFile(isolatedServerPath, isolatedSource);

        application = require(isolatedServerPath);
        await application.ready;

        let seq = 0;
        async function createMemberSession({ name, username, permissions = [], accountTier = 'Committed Member' }) {
            seq += 1;
            const qrCode = `FOG-SECRET-PASS-V166-${username.toUpperCase()}-${seq}`;
            const email = `${username}@secret-pii-v166.test`;
            const mobile = `09179993${String(100 + seq)}`;
            const birthday = '2003-05-14';
            const parentsName = `Private Parent ${seq}`;
            const socialMedia = `@private_v166_${seq}`;

            const yRes = await run(
                application.db,
                `INSERT INTO youth (name, age, email, mobile, social_media, birthday, parents_name, qr_code, password, profile_picture, account_tier, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    name,
                    20,
                    email,
                    mobile,
                    socialMedia,
                    birthday,
                    parentsName,
                    qrCode,
                    'super-secret-hash-v166',
                    'data:image/png;base64,iVBORw0KGgo=',
                    accountTier,
                    '2026-07-01 09:00:00'
                ]
            );
            const youthId = yRes.lastID;

            const uRes = await run(
                application.db,
                `INSERT INTO users (username, password, permissions, youth_id, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                [username, 'hashed-user-pass-v166', JSON.stringify(permissions), youthId, '2026-07-01 09:00:00']
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `sess-v166-${username}-${Date.now()}-${seq}`;
            application.sessionStore.set(sessionId, {
                userId,
                youthId,
                username,
                createdAt: Date.now(),
                expiresAt: Date.now() + 60 * 60 * 1000
            });

            return {
                userId,
                youthId,
                username,
                name,
                cookie: `koinonia_session=${sessionId}`,
                piiTokens: [email, mobile, birthday, parentsName, socialMedia, qrCode, 'super-secret-hash-v166']
            };
        }

        return {
            app: application.app,
            db: application.db,
            request: (pathname, opts) => dispatchExpressRequest(application.app, pathname, opts),
            createMemberSession,
            async cleanup() {
                if (application && application.app && application.app.locals && application.app.locals.emberHavenCoop) {
                    application.app.locals.emberHavenCoop.destroy();
                }
                if (application && application.db) {
                    await closeDatabase(application.db).catch(() => {});
                }
                for (const key of Object.keys(require.cache)) {
                    if (key.startsWith(temporaryRoot)) {
                        delete require.cache[key];
                    }
                }
                if (previousNodePath === undefined) {
                    delete process.env.NODE_PATH;
                } else {
                    process.env.NODE_PATH = previousNodePath;
                }
                Module._initPaths();
                await fsp.rm(temporaryRoot, { recursive: true, force: true }).catch(() => {});
            }
        };
    } catch (err) {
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
        throw err;
    }
}

test('v166 — Koinonia 3D Phase 1: Real-Life Community Mirror, Dynamic Screen-Time & Starry Rest Mode, 12+ Categories & External Activities, and /faq/ v166 Sync', async (t) => {
    const sandbox = await createSharedIsolatedApp();
    t.after(async () => {
        await sandbox.cleanup();
    });

    const member = await sandbox.createMemberSession({
        name: 'Hannah Brooks',
        username: 'hannah_v166',
        permissions: [],
        accountTier: 'Committed Member'
    });
    const newcomer = await sandbox.createMemberSession({
        name: 'Eli Mercer',
        username: 'eli_v166',
        permissions: [],
        accountTier: 'New Member'
    });
    const leader = await sandbox.createMemberSession({
        name: 'Pastor David Cole',
        username: 'david_lead_v166',
        permissions: ['access_shepherd_lead', 'access_events'],
        accountTier: 'Committed Member'
    });

    await t.test('1. Real-Life Community Mirror Engine (GET /api/koinonia/mirror) — Attendance Lushness, Early Bird Seal, Fire Circle vs Past Campfire Memory Stones, Optional Ministries, Service Roles & ZERO PII', async () => {
        const unauth = await sandbox.request('/api/koinonia/mirror');
        assert.equal(unauth.status, 401, 'Unauthenticated GET /api/koinonia/mirror must return 401');

        // Seed real-life Portal records for Hannah
        const ev1 = await run(
            sandbox.db,
            `INSERT INTO events (name, event_date, time_start, venue, event_points, created_at)
             VALUES ('Saturday GiG Night', '2026-10-03', '17:00', 'Main Chapel', 10, '2026-10-01 10:00:00')`
        );
        const ev2 = await run(
            sandbox.db,
            `INSERT INTO events (name, event_date, time_start, venue, event_points, created_at)
             VALUES ('Alpha Youth Launch', '2026-10-10', '17:00', 'Youth Hall', 10, '2026-10-05 10:00:00')`
        );
        const ev3 = await run(
            sandbox.db,
            `INSERT INTO events (name, event_date, time_start, venue, event_points, created_at)
             VALUES ('Parish School Outreach Mission', '2026-10-17', '09:00', 'Community Outreach Center', 15, '2026-10-12 10:00:00')`
        );

        for (const evId of [ev1.lastID, ev2.lastID, ev3.lastID]) {
            await run(
                sandbox.db,
                `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 0, '2026-10-17 09:30:00')`,
                [member.youthId, evId]
            );
        }
        // Pre-register for 2 of 3 attended events -> earlyBirdSeal === true
        await run(
            sandbox.db,
            `INSERT INTO pre_registrations (youth_id, event_id, created_at) VALUES (?, ?, '2026-10-01 12:00:00')`,
            [member.youthId, ev1.lastID]
        );
        await run(
            sandbox.db,
            `INSERT INTO pre_registrations (youth_id, event_id, created_at) VALUES (?, ?, '2026-10-06 12:00:00')`,
            [member.youthId, ev2.lastID]
        );

        // Real Event Service Roles (Hospitality + Facilitator)
        await run(
            sandbox.db,
            `INSERT INTO event_roles (event_id, youth_id, role_name, assigned_at) VALUES (?, ?, 'Welcoming & Hospitality Usher', '2026-10-03 16:00:00')`,
            [ev1.lastID, member.youthId]
        );
        await run(
            sandbox.db,
            `INSERT INTO event_roles (event_id, youth_id, role_name, assigned_at) VALUES (?, ?, 'Table Facilitator', '2026-10-10 16:00:00')`,
            [ev2.lastID, member.youthId]
        );

        // Fixed Fire Circle membership
        const fcGroup = await run(
            sandbox.db,
            `INSERT INTO small_groups (name, leader_id, meeting_schedule, venue, group_type, created_at)
             VALUES ('North Flame Fire Circle', ?, 'Fridays 7PM', 'Chapel Room B', 'fire_circle', '2026-08-01 10:00:00')`,
            [leader.youthId]
        );
        await run(
            sandbox.db,
            `INSERT INTO small_group_members (group_id, youth_id, joined_at, status, role)
             VALUES (?, ?, '2026-08-05 10:00:00', 'Approved', 'Member')`,
            [fcGroup.lastID, member.youthId]
        );

        // One retired past Campfire (> 21 days ago) and one active recent Campfire
        const pastCf = await run(
            sandbox.db,
            `INSERT INTO embercare_campfire_sessions (title, event_id, session_date, facilitator_youth_id, notes, created_by, created_at)
             VALUES ('Summer Kickoff Campfire', ?, '2025-05-01', ?, 'Confidential facilitator notes', 'leader', '2025-05-01 19:00:00')`,
            [ev1.lastID, leader.youthId]
        );
        await run(
            sandbox.db,
            `INSERT INTO embercare_campfire_members (session_id, youth_id) VALUES (?, ?)`,
            [pastCf.lastID, member.youthId]
        );

        const todayIso = new Date().toISOString().slice(0, 10);
        const activeCf = await run(
            sandbox.db,
            `INSERT INTO embercare_campfire_sessions (title, event_id, session_date, facilitator_youth_id, notes, created_by, created_at)
             VALUES ('This Week Alpha Campfire', ?, ?, ?, 'Confidential recent notes', 'leader', '2026-12-20 19:00:00')`,
            [ev2.lastID, todayIso, leader.youthId]
        );
        await run(
            sandbox.db,
            `INSERT INTO embercare_campfire_members (session_id, youth_id) VALUES (?, ?)`,
            [activeCf.lastID, member.youthId]
        );

        // Optional Ministry (with sensitive restricted_notes that MUST NOT leak!)
        const minRow = await run(
            sandbox.db,
            `INSERT INTO ministries (name, description, restricted_notes, created_at)
             VALUES ('Hospitality Ministry', 'Welcoming guests with warmth', 'SECRET-RESTRICTED-MINISTRY-NOTE', '2026-07-01 09:00:00')`
        );
        await run(
            sandbox.db,
            `INSERT INTO ministry_members (ministry_id, youth_id, role, intent_message, assigned_at)
             VALUES (?, ?, 'Active Servant', 'SECRET-INTENT-MESSAGE', '2026-09-01 09:00:00')`,
            [minRow.lastID, member.youthId]
        );

        // Query Hannah's mirror
        const mirrorRes = await sandbox.request('/api/koinonia/mirror', { cookie: member.cookie });
        assert.equal(mirrorRes.status, 200);
        assert.equal(mirrorRes.json.ok, true);

        const m = mirrorRes.json;
        assert.equal(m.identity.firstName, 'Hannah');
        assert.equal(m.attendance.totalEventsAttended, 3);
        assert.equal(m.attendance.preRegCount, 2);
        assert.equal(m.attendance.preRegAttendedCount, 2);
        assert.equal(m.attendance.earlyBirdSeal, true, 'Consistent pre-registration must earn Early Bird Seal');
        assert.equal(m.attendance.lushnessTier, 3, '3 real events attended should map to Lushness Tier 3');
        assert.ok(m.attendance.outreachCount >= 1, 'Outreach event must increment outreachCount');

        // Fire Circle vs Active Campfire vs Retired Past Campfire Memory Stones
        assert.equal(m.fireCircle.hasFireCircle, true);
        assert.equal(m.fireCircle.isGoalMet, true);
        assert.equal(m.fireCircle.groups[0].name, 'North Flame Fire Circle');
        assert.equal(m.campfires.activeCampfires.length, 1);
        assert.equal(m.campfires.pastCampfireMemories.length, 1);
        assert.equal(m.campfires.pastCampfireMemories[0].title, 'Summer Kickoff Campfire');

        // Optional Ministry & Event Service Badges
        assert.ok(/optional calling/i.test(m.ministries.isOptionalNote), 'Ministries must be explicitly framed as an optional calling');
        assert.equal(m.ministries.activeMinistries.length, 1);
        assert.equal(m.ministries.isActiveServant, true);
        assert.equal(m.serviceRoles.totalShiftsServed, 2);
        const badgeLabels = m.serviceRoles.badges.map((b) => b.label);
        assert.ok(badgeLabels.includes('Welcoming & Hospitality'));
        assert.ok(badgeLabels.includes('Facilitator'));

        // Pastoral disclaimer — NEVER a holiness score
        assert.ok(/never a holiness score/i.test(m.growthJourney.pastoralDisclaimer));
        assert.ok(m.growthJourney.phaseNumber >= 1 && m.growthJourney.phaseNumber <= 7);

        // ZERO PII & zero private/restricted strings
        assertZeroPii(m, [
            ...member.piiTokens,
            ...leader.piiTokens,
            'SECRET-RESTRICTED-MINISTRY-NOTE',
            'SECRET-INTENT-MESSAGE',
            'Confidential facilitator notes'
        ], 'GET /api/koinonia/mirror');

        // Unassigned newcomer sees warm zero-shame Fire Circle invitation
        const newRes = await sandbox.request('/api/koinonia/mirror', { cookie: newcomer.cookie });
        assert.equal(newRes.status, 200);
        assert.equal(newRes.json.fireCircle.hasFireCircle, false);
        assert.equal(newRes.json.attendance.lushnessTier, 1);
        assert.equal(newRes.json.attendance.earlyBirdSeal, false);
        assert.ok(newRes.json.nextSteps.some((s) => s.targetTab === 'groups'), 'Unassigned member should get friendly Fire Circle next step');
        assertZeroPii(newRes.json, newcomer.piiTokens, 'GET /api/koinonia/mirror (newcomer)');
    });

    await t.test('2. Dynamic Screen-Time Policy, Leader RBAC, Expired Boost Guard & Heartbeat -> Starry Rest Mode', async () => {
        const unauthGet = await sandbox.request('/api/koinonia/settings/screentime');
        assert.equal(unauthGet.status, 401);

        const defaultRes = await sandbox.request('/api/koinonia/settings/screentime', { cookie: member.cookie });
        assert.equal(defaultRes.status, 200);
        assert.equal(defaultRes.json.settings.weekdayLimitMin, 60, 'Default weekday limit must be 60m');
        assert.equal(defaultRes.json.settings.weekendLimitMin, 75, 'Default weekend limit must be 75m');
        assert.equal(defaultRes.json.screenTime.enabled, true);
        assert.equal(defaultRes.json.screenTime.isRestMode, false);
        assert.equal(defaultRes.json.screenTime.canManageSettings, false);

        // Ordinary member gets 403 on PUT /api/koinonia/settings/screentime
        const forbiddenPut = await sandbox.request('/api/koinonia/settings/screentime', {
            method: 'PUT',
            cookie: member.cookie,
            body: { weekday_limit_min: 30 }
        });
        assert.equal(forbiddenPut.status, 403, 'Ordinary youth must get 403 updating screen-time settings');

        // Leader sets valid limits + active future boost
        const futureIso = new Date(Date.now() + 2 * 3600 * 1000).toISOString();
        const boostPut = await sandbox.request('/api/koinonia/settings/screentime', {
            method: 'PUT',
            cookie: leader.cookie,
            body: {
                enabled: true,
                weekday_limit_min: 10,
                weekend_limit_min: 10,
                special_boost_min: 15,
                special_boost_label: 'Alpha Youth Day Boost',
                special_boost_until: futureIso,
                schedule_mode: 'daily'
            }
        });
        assert.equal(boostPut.status, 200);
        assert.equal(boostPut.json.screenTime.activeBoostMin, 15, 'Active future boost must add +15m');
        assert.equal(boostPut.json.screenTime.effectiveLimitMin, 25);

        // Expired boost timestamp must be automatically ignored
        const pastIso = new Date(Date.now() - 3600 * 1000).toISOString();
        const expiredBoostState = computeScreenTimeState(
            {
                enabled: 1,
                weekday_limit_min: 10,
                weekend_limit_min: 10,
                special_boost_min: 30,
                special_boost_label: 'Expired Boost',
                special_boost_until: pastIso,
                schedule_mode: 'daily'
            },
            0
        );
        assert.equal(expiredBoostState.activeBoostMin, 0, 'Expired special_boost_until must be ignored automatically');
        assert.equal(expiredBoostState.effectiveLimitMin, 10);

        // Clear boost so effective limit is strictly 10 minutes (600s) for Rest Mode test
        const basePut = await sandbox.request('/api/koinonia/settings/screentime', {
            method: 'PUT',
            cookie: leader.cookie,
            body: {
                enabled: true,
                weekday_limit_min: 10,
                weekend_limit_min: 10,
                special_boost_min: 0
            }
        });
        assert.equal(basePut.status, 200);
        assert.equal(basePut.json.screenTime.effectiveLimitMin, 10);

        // Heartbeat auth & deltaSeconds server clamping (<= 65s)
        const unauthHb = await sandbox.request('/api/koinonia/playtime/heartbeat', {
            method: 'POST',
            body: { deltaSeconds: 30 }
        });
        assert.equal(unauthHb.status, 401);

        const clampedHb = await sandbox.request('/api/koinonia/playtime/heartbeat', {
            method: 'POST',
            cookie: member.cookie,
            body: { deltaSeconds: 9999 }
        });
        assert.equal(clampedHb.status, 200);
        assert.equal(clampedHb.json.creditedSeconds, 65, 'Server must strictly clamp deltaSeconds to <= 65s');
        assert.equal(clampedHb.json.screenTime.usedSeconds, 65);
        assert.equal(clampedHb.json.screenTime.isRestMode, false);

        // Send 9 more heartbeats of 65s (65 * 10 = 650s >= 600s) -> flips isRestMode: true!
        let latestHb = clampedHb;
        for (let i = 0; i < 9; i += 1) {
            latestHb = await sandbox.request('/api/koinonia/playtime/heartbeat', {
                method: 'POST',
                cookie: member.cookie,
                body: { deltaSeconds: 65 }
            });
            assert.equal(latestHb.status, 200);
        }
        assert.equal(latestHb.json.screenTime.isRestMode, true, 'Reaching daily limit must flip isRestMode to true');
        assert.equal(latestHb.json.screenTime.remainingSeconds, 0);

        // Once in Rest Mode, additional heartbeats must NOT increment active_seconds
        const afterRestHb = await sandbox.request('/api/koinonia/playtime/heartbeat', {
            method: 'POST',
            cookie: member.cookie,
            body: { deltaSeconds: 30 }
        });
        assert.equal(afterRestHb.status, 200);
        assert.equal(afterRestHb.json.creditedSeconds, 0);
        assert.equal(afterRestHb.json.alreadyInRestMode, true);
        assert.equal(afterRestHb.json.screenTime.usedSeconds, 650);
    });

    await t.test('3. Dynamic 12-Category Activity Registry, External Activity Log (Idempotent + Daily Cap + Zero LP Inflation) & Leader Verification RBAC', async () => {
        const unauthCat = await sandbox.request('/api/koinonia/activities/categories');
        assert.equal(unauthCat.status, 401);

        const catRes = await sandbox.request('/api/koinonia/activities/categories', { cookie: member.cookie });
        assert.equal(catRes.status, 200);
        assert.equal(catRes.json.categories.length, DEFAULT_KOINONIA_ACTIVITY_CATEGORIES.length, 'All 12 default activity categories must be pre-seeded');
        assert.ok(catRes.json.categories.some((c) => c.slug === 'external_gathering' && c.isExternal === true));

        // Ordinary member gets 403 adding a new dynamic category
        const forbiddenCat = await sandbox.request('/api/koinonia/activities/categories', {
            method: 'POST',
            cookie: member.cookie,
            body: { name: 'Diocesan Youth Day', group_key: 'external', icon: '🕊️' }
        });
        assert.equal(forbiddenCat.status, 403);

        // Leader dynamically adds a new category without code edits
        const createdCat = await sandbox.request('/api/koinonia/activities/categories', {
            method: 'POST',
            cookie: leader.cookie,
            body: { name: 'Diocesan Youth Day', group_key: 'external', icon: '🕊️', is_external: true }
        });
        assert.equal(createdCat.status, 201);
        assert.equal(createdCat.json.category.slug, 'diocesan_youth_day');

        // Duplicate slug rejected cleanly with 409
        const dupCat = await sandbox.request('/api/koinonia/activities/categories', {
            method: 'POST',
            cookie: leader.cookie,
            body: { name: 'Diocesan Youth Day', slug: 'diocesan_youth_day', group_key: 'external' }
        });
        assert.equal(dupCat.status, 409);

        // Member logs an external activity ("National Youth Congress") with X-Idempotency-Key
        const beforeLp = await get(sandbox.db, `SELECT COALESCE(points, 0) AS pts FROM gamification_points WHERE youth_id = ?`, [member.youthId]);
        const idempKey = 'v166-ext-log-nyc-001';
        const logPayload = {
            category_slug: 'external_gathering',
            title: 'National Youth Congress 2026',
            organization: 'National Youth Ministry',
            activity_date: '2026-11-14',
            participation_role: 'served',
            note: 'Served in hospitality welcome team!'
        };
        const logRes = await sandbox.request('/api/koinonia/activities/external', {
            method: 'POST',
            cookie: member.cookie,
            headers: { 'X-Idempotency-Key': idempKey },
            body: logPayload
        });
        assert.equal(logRes.status, 201);
        assert.equal(logRes.json.activity.title, 'National Youth Congress 2026');
        assert.equal(logRes.json.activity.participationRole, 'served');
        assert.equal(logRes.json.activity.isVerified, false);
        assert.equal(logRes.json.rewards.livingWater, EXTERNAL_ACTIVITY_WATER_REWARD);
        assert.equal(logRes.json.rewards.emberSparks, EXTERNAL_ACTIVITY_SPARKS_REWARD);
        assert.equal(logRes.json.rewards.lifePoints, 0, 'External activity log must NOT inflate daily Life Points caps');

        const afterLp = await get(sandbox.db, `SELECT COALESCE(points, 0) AS pts FROM gamification_points WHERE youth_id = ?`, [member.youthId]);
        assert.equal(Number(afterLp && afterLp.pts) || 0, Number(beforeLp && beforeLp.pts) || 0, 'Life Points must remain unchanged');

        // Idempotent replay with same key must NOT duplicate entry or double rewards
        const replayRes = await sandbox.request('/api/koinonia/activities/external', {
            method: 'POST',
            cookie: member.cookie,
            headers: { 'X-Idempotency-Key': idempKey },
            body: logPayload
        });
        assert.equal(replayRes.status, 201);
        const listAfterReplay = await sandbox.request('/api/koinonia/activities/external', { cookie: member.cookie });
        assert.equal(listAfterReplay.json.activities.length, 1, 'Idempotent replay must not create duplicate row');

        // Strict self-scoping: newcomer cannot see Hannah's external activities
        const otherList = await sandbox.request('/api/koinonia/activities/external', { cookie: newcomer.cookie });
        assert.equal(otherList.status, 200);
        assert.equal(otherList.json.activities.length, 0);

        // Verification RBAC: ordinary member gets 403, leader gets 200
        const activityId = logRes.json.activity.id;
        const forbiddenVerify = await sandbox.request(`/api/koinonia/activities/external/${activityId}/verify`, {
            method: 'PUT',
            cookie: member.cookie
        });
        assert.equal(forbiddenVerify.status, 403, 'Ordinary member must get 403 verifying external activity');

        const verifiedRes = await sandbox.request(`/api/koinonia/activities/external/${activityId}/verify`, {
            method: 'PUT',
            cookie: leader.cookie
        });
        assert.equal(verifiedRes.status, 200);
        assert.equal(verifiedRes.json.activity.isVerified, true);
        assertZeroPii(verifiedRes.json, [...member.piiTokens, ...leader.piiTokens], 'PUT /api/koinonia/activities/external/:id/verify');

        // Daily cap enforcement (5 logs/day -> 6th returns 429)
        for (let i = 2; i <= EXTERNAL_ACTIVITY_DAILY_CAP; i += 1) {
            const extra = await sandbox.request('/api/koinonia/activities/external', {
                method: 'POST',
                cookie: member.cookie,
                body: {
                    category_slug: 'diocesan_youth_day',
                    title: `Partner Gathering #${i}`,
                    organization: 'Partner Parish',
                    activity_date: '2026-11-15',
                    participation_role: 'attended'
                }
            });
            assert.equal(extra.status, 201);
        }
        const overCap = await sandbox.request('/api/koinonia/activities/external', {
            method: 'POST',
            cookie: member.cookie,
            body: {
                category_slug: 'external_gathering',
                title: 'Over Cap Activity 6',
                organization: 'Partner Parish',
                activity_date: '2026-11-15',
                participation_role: 'attended'
            }
        });
        assert.equal(overCap.status, 429, '6th external activity in a single Manila day must return 429');
    });

    await t.test('4. Koinonia 3D Rebrand, Zero-Downtime Backward Compat, Offline Allowlists, /faq/ v166 Sync & Precache Parity', async () => {
        // Zero-downtime backward compatibility: legacy /api/ember-haven/state still returns 200
        const legacyState = await sandbox.request('/api/ember-haven/state', { cookie: member.cookie });
        assert.equal(legacyState.status, 200, 'Legacy /api/ember-haven/state must remain 100% functional');
        assert.equal(legacyState.json.ok, true);

        // Offline Cache & Outbox Allowlists for Koinonia 3D
        const cacheMod = require(path.join(repositoryRoot, 'public', 'js', 'fog-offline-cache.js'));
        assert.equal(cacheMod.canCache('/api/koinonia/mirror', 'GET', member.youthId), true);
        assert.equal(cacheMod.canCache('/api/koinonia/activities/categories', 'GET', member.youthId), true);
        assert.equal(cacheMod.canCache('/api/koinonia/activities/external', 'GET', member.youthId), true);
        assert.equal(cacheMod.canCache('/api/koinonia/activities/external', 'POST', member.youthId), false);

        const outboxMod = require(path.join(repositoryRoot, 'public', 'js', 'fog-offline-outbox.js'));
        const extCls = outboxMod.classifyMutation('/api/koinonia/activities/external', 'POST', {
            ownerId: member.youthId,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: 'National Youth Congress', organization: 'Partner Parish' })
        });
        assert.equal(extCls.allowed, true, 'POST /api/koinonia/activities/external must be allowlisted in fog-offline-outbox.js');

        // /faq/ v166 Sync & Byte-for-Byte Match
        assert.equal(FAQ_ASSET_VERSION, '168');
        assert.equal(FAQ_SECTIONS.length, 10);
        const faqRes = await sandbox.request('/faq/', { cookie: member.cookie });
        assert.equal(faqRes.status, 200);
        assert.ok(faqRes.text.includes('v168 / Current Portal Features'));
        for (const phrase of [
            'Koinonia 3D',
            'Real-Life Community Mirror',
            'never a holiness score',
            'Fire Circle Hearth',
            'Memory Ember Stones',
            'optional calling',
            'National Youth Congress',
            'Starry Rest Mode',
            'Alpha Youth 10-Session 3D Companion'
        ]) {
            assert.ok(
                faqRes.text.toLowerCase().includes(phrase.toLowerCase()),
                `/faq/ must include "${phrase}"`
            );
        }

        const [
            indexHtml,
            swSource,
            engineJs,
            engineCss,
            staticFaqHtml,
            faqShim
        ] = await Promise.all([
            fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8')
        ]);

        assert.equal(staticFaqHtml, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must match renderFaqPageHtml byte-for-byte');
        assert.ok(faqShim.includes('/js/fog-faq.js?v=168'));

        // Rebrand & Dual Window Aliases
        assert.ok(indexHtml.includes('KOINONIA · 3D'));
        assert.ok(indexHtml.includes('Koinonia 3D — Living Community Island'));
        assert.ok(indexHtml.includes('data-launch-ember-haven="1"'));
        assert.ok(indexHtml.includes('data-launch-koinonia-3d="1"'));
        assert.ok(engineJs.includes('window.EmberHaven3D ='));
        assert.ok(engineJs.includes('window.Koinonia3D ='));
        assert.ok(engineJs.includes('id="ehMirrorModal"'));
        assert.ok(engineJs.includes('Starry Rest Mode'));
        assert.ok(engineJs.includes("from './ember-haven-chapters.js?v=168'"));

        // 100% index.html -> sw.js precache parity + v166 cache bumps
        assert.ok(swSource.includes("const CACHE_NAME = 'fog-portal-v168';"));
        assert.ok(swSource.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v168';"));
        assert.ok(indexHtml.includes('fog_sw_reloaded_v168'));
        const indexAssets = extractIndexLocalAssets(indexHtml);
        const missingFromSw = indexAssets.filter((url) => !swSource.includes(`'${url}'`));
        assert.deepEqual(missingFromSw, [], `100% index.html -> sw.js precache parity (missing: ${missingFromSw.join(', ')})`);

        // 60 FPS WebGL Hygiene, Warm Minimalist Tokens, XSS & Zero Inline Handlers
        assert.ok(engineJs.includes("import * as THREE from '/vendor/three/three.module.min.js';"));
        assert.ok(engineJs.includes('THREE.InstancedMesh'));
        assert.ok(engineJs.includes('THREE.PCFShadowMap'));
        assert.ok(engineJs.includes('THREE.ACESFilmicToneMapping'));
        assert.ok(engineJs.includes('Math.min(window.devicePixelRatio || 1, 2)'));
        assert.ok(engineJs.includes('this.renderer.dispose()'));
        assert.ok(engineJs.includes('function escapeHtml('));
        assert.equal(/\bon(?:click|change|input|submit|keydown|pointerdown|error)\s*=/i.test(engineJs), false, 'ZERO inline dynamic handlers in ember-haven-3d.js');
        assert.equal(/https?:\/\/(?:cdn|unpkg|jsdelivr|cdnjs|fonts\.googleapis)/i.test(engineJs), false, 'ZERO external CDNs');
        for (const token of ['#FAF8F5', '#FFFFFF', '#EAE3DA', '#EA580C', '#FFF7ED']) {
            assert.ok(engineCss.includes(token), `ember-haven-3d.css must keep warm minimalist token ${token}`);
        }
    });
});
