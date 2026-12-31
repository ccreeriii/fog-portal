'use strict';

/**
 * FOG Portal v232 — Ember Gallery (Wall of Faith + Digital Keepsake Shelf),
 * Welcome-Back Grace Report (Smart Frequency + Next-Week Spotlight),
 * Opt-In Community Visiting Privacy, Exact 31 Koinonia Tables & fog-portal-v242 Parity
 * test/v232-ember-gallery-wall-of-faith-and-grace-report.test.js
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const { Duplex } = require('node:stream');
const test = require('node:test');

const fsp = fs.promises;
const ROOT = path.resolve(__dirname, '..');

const { getManilaDateKey } = require('../lib/ember-haven-schema');
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require('../lib/help-faq');

function runSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function getSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || null)));
    });
}

function allSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
    });
}

function closeDatabase(db) {
    return new Promise((resolve, reject) => {
        db.close((err) => (err ? reject(err) : resolve()));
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
            resolve({ status: res.statusCode, headers: responseHeaders, json, text });
        };

        res.write = (chunk, encoding, callback) => {
            if (chunk) bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'));
            originalWrite(chunk, encoding, callback);
            return true;
        };
        res.end = (chunk, encoding, callback) => {
            if (chunk && typeof chunk !== 'function') bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'));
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
                    resolve({ status: 404, headers: {}, json: null, text: '' });
                }
            }
        });

        setImmediate(() => {
            if (payloadBuf) req.push(payloadBuf);
            req.push(null);
        });
    });
}

function assertZeroPii(payload, piiTokens, label) {
    const serialized = JSON.stringify(payload || {});
    for (const token of piiTokens) {
        assert.equal(serialized.includes(token), false, `${label}: must NEVER leak PII token "${token}"`);
    }
    assert.equal(serialized.includes('data:image/'), false, `${label}: must NEVER return raw Base64 image blobs`);
}

function addDaysManilaKey(daysOffset) {
    return getManilaDateKey(new Date(Date.now() + daysOffset * 24 * 60 * 60 * 1000));
}

async function createIsolatedApp() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v232-gallery-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(ROOT, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(ROOT, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });
        await fsp.cp(
            path.join(ROOT, 'public', 'js', 'koinonia-avatar.js'),
            path.join(temporaryRoot, 'public', 'js', 'koinonia-avatar.js')
        );
        for (const directory of ['terms', 'privacy']) {
            await fsp.cp(path.join(ROOT, 'public', directory), path.join(temporaryRoot, 'public', directory), { recursive: true });
        }

        const nodeModulesDir = path.join(ROOT, 'node_modules');
        process.env.NODE_PATH = previousNodePath
            ? `${nodeModulesDir}${path.delimiter}${previousNodePath}`
            : nodeModulesDir;
        Module._initPaths();

        const serverSource = await fsp.readFile(path.join(ROOT, 'server.js'), 'utf8');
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
        async function createMemberSession({ name, username, permissions = [] }) {
            seq += 1;
            const qrCode = `FOG-SECRET-V232-${username.toUpperCase()}-${seq}`;
            const email = `${username}@secret-v232.test`;
            const mobile = `0917999${String(1000 + seq)}`;
            const birthday = '2005-04-22';
            const parentsName = `Guardian V232 ${seq}`;

            const yRes = await runSql(
                application.db,
                `INSERT INTO youth (name, age, email, mobile, birthday, parents_name, qr_code, password, profile_picture, account_tier, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    name,
                    18,
                    email,
                    mobile,
                    birthday,
                    parentsName,
                    qrCode,
                    'secret-hash-v232',
                    'data:image/png;base64,iVBORw0KGgo=',
                    'Committed Member',
                    '2026-10-01 09:00:00'
                ]
            );
            const youthId = yRes.lastID;

            const uRes = await runSql(
                application.db,
                `INSERT INTO users (username, password, permissions, youth_id, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                [username, 'hashed-pass-v232', JSON.stringify(permissions), youthId, '2026-10-01 09:00:00']
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `sess-v232-${username}-${Date.now()}-${seq}`;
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
                piiTokens: [email, mobile, birthday, parentsName, qrCode, 'secret-hash-v232']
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
                if (previousNodePath === undefined) delete process.env.NODE_PATH;
                else process.env.NODE_PATH = previousNodePath;
                Module._initPaths();
                await fsp.rm(temporaryRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
            }
        };
    } catch (err) {
        if (application && application.db) await closeDatabase(application.db).catch(() => {});
        if (previousNodePath === undefined) delete process.env.NODE_PATH;
        else process.env.NODE_PATH = previousNodePath;
        Module._initPaths();
        await fsp.rm(temporaryRoot, { recursive: true, force: true }).catch(() => {});
        throw err;
    }
}

test('v232 — Ember Gallery (Wall of Faith + Keepsake Shelf) & Welcome-Back Grace Report', async (t) => {
    const ctx = await createIsolatedApp();
    t.after(async () => {
        await ctx.cleanup();
    });

    const memberA = await ctx.createMemberSession({ name: 'Hannah Santos', username: 'hannah_v232' });
    const memberB = await ctx.createMemberSession({ name: 'Daniel Reyes', username: 'daniel_v232' });
    const allPii = [...memberA.piiTokens, ...memberB.piiTokens];

    const pastDate1 = addDaysManilaKey(-10);
    const pastDate2 = addDaysManilaKey(-4);
    const upcomingDateAdmin = addDaysManilaKey(2);
    const upcomingDateGig = addDaysManilaKey(4);

    // Seed attended events, event_roles, event_photos, poster, digital keepsakes, and upcoming events
    const evSteward = await runSql(
        ctx.db,
        `INSERT INTO events (name, event_date, time_start, venue, poster, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
        ['Saturday GiG: Radiant Hope', pastDate1, '16:00', 'IEC Convention Center', 'data:image/png;base64,iVBORw0KGgo=', '2026-10-01 08:00:00']
    );
    const evGatherer = await runSql(
        ctx.db,
        `INSERT INTO events (name, event_date, time_start, venue, created_at) VALUES (?, ?, ?, ?, ?)`,
        ['Youth Hangout Acoustic Night', pastDate2, '18:30', 'FOG Ministry Center', '2026-10-02 08:00:00']
    );
    const evUnattended = await runSql(
        ctx.db,
        `INSERT INTO events (name, event_date, time_start, venue, created_at) VALUES (?, ?, ?, ?, ?)`,
        ['Leaders Retreat Secret Event', pastDate2, '09:00', 'Retreat House', '2026-10-02 08:00:00']
    );
    const evUpAdmin = await runSql(
        ctx.db,
        `INSERT INTO events (name, event_date, time_start, venue, created_at) VALUES (?, ?, ?, ?, ?)`,
        ['Logistics Prep Meeting', upcomingDateAdmin, '13:00', 'FOG Center Room B', '2026-10-03 08:00:00']
    );
    const evUpGig = await runSql(
        ctx.db,
        `INSERT INTO events (name, event_date, time_start, venue, poster, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
        ['Saturday GiG · Worship & Word', upcomingDateGig, '16:00', 'IEC Convention Center', 'data:image/png;base64,iVBORw0KGgo=', '2026-10-03 08:00:00']
    );

    const photo1Url = '/uploads/event-photos/11111111-1111-1111-1111-111111111111.jpg';
    const photo2Url = '/uploads/event-photos/22222222-2222-2222-2222-222222222222.jpg';
    const photoUnattendedUrl = '/uploads/event-photos/33333333-3333-3333-3333-333333333333.jpg';

    await runSql(
        ctx.db,
        `INSERT INTO event_photos (event_id, file_path, url, caption, mime_type, size_bytes, sort_order, uploaded_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [evSteward.lastID, photo1Url, photo1Url, 'Worship circle highlight', 'image/jpeg', 24000, 0, 'leader', '2026-10-02 10:00:00']
    );
    await runSql(
        ctx.db,
        `INSERT INTO event_photos (event_id, file_path, url, caption, mime_type, size_bytes, sort_order, uploaded_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [evSteward.lastID, photo2Url, photo2Url, 'Fellowship group photo', 'image/jpeg', 28000, 1, 'leader', '2026-10-02 10:05:00']
    );
    await runSql(
        ctx.db,
        `INSERT INTO event_photos (event_id, file_path, url, caption, mime_type, size_bytes, sort_order, uploaded_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [evUnattended.lastID, photoUnattendedUrl, photoUnattendedUrl, 'Unattended event photo', 'image/jpeg', 18000, 0, 'leader', '2026-10-02 10:10:00']
    );

    const pastCheckIn1 = `${pastDate1} 15:50:00`;
    const pastCheckIn2 = `${pastDate2} 18:20:00`;
    await runSql(
        ctx.db,
        `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, ?, ?)`,
        [memberA.youthId, evSteward.lastID, 0, pastCheckIn1]
    );
    await runSql(
        ctx.db,
        `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, ?, ?)`,
        [memberA.youthId, evGatherer.lastID, 1, pastCheckIn2]
    );
    await runSql(
        ctx.db,
        `INSERT INTO event_roles (event_id, youth_id, role_name, assigned_at) VALUES (?, ?, ?, ?)`,
        [evSteward.lastID, memberA.youthId, 'Host', pastCheckIn1]
    );
    await runSql(
        ctx.db,
        `INSERT INTO point_transactions (youth_id, type, game_name, amount, created_at) VALUES (?, ?, ?, ?, ?)`,
        [memberA.youthId, 'event', 'Saturday GiG Check-In', 50, pastCheckIn1]
    );

    // Seed Koinonia digital plays for Member A
    await runSql(
        ctx.db,
        `INSERT INTO koinonia_sports_fest_scores (sport_slug, actor_type, youth_id, best_score, medal, updated_at)
         VALUES ('hoops', 'member', ?, 130, 'gold', ?)`,
        [memberA.youthId, pastCheckIn2]
    );
    await runSql(
        ctx.db,
        `INSERT INTO koinonia_season_progress (season_slug, actor_type, youth_id, started_date, highest_completed_day, completed_days_json, last_completed_day_at, created_at, updated_at)
         VALUES ('jan-2027-dawnbreak', 'member', ?, ?, 3, '[1,2,3]', ?, ?, ?)`,
        [memberA.youthId, pastDate1, pastCheckIn2, pastCheckIn1, pastCheckIn2]
    );
    await runSql(
        ctx.db,
        `INSERT INTO koinonia_story_runs (youth_id, story_slug, run_date, duration_seconds, sprite_found, completed_beat_count, is_first_completion, reward_applied, living_water_awarded, ember_sparks_awarded, life_points_awarded, created_at)
         VALUES (?, 'good-samaritan', ?, 74, 1, 3, 1, 1, 15, 10, 15, ?)`,
        [memberA.youthId, pastDate2, pastCheckIn2]
    );
    await runSql(
        ctx.db,
        `INSERT INTO koinonia_summit_scores (course_slug, tier, actor_type, youth_id, best_ms, best_falls, medal, updated_at)
         VALUES ('sky-ridge-run', 'master', 'member', ?, 42000, 0, 'gold', ?)`,
        [memberA.youthId, pastCheckIn2]
    );

    // -----------------------------------------------------------------------
    // 1. Ember Gallery & Wall of Faith API Proof
    // -----------------------------------------------------------------------
    await t.test('1. Ember Gallery & Wall of Faith API, Frame Picker Validation & Opt-In Visiting Privacy Guard', async () => {
        // Unauthenticated blocked
        const unauthRes = await ctx.request('/api/koinonia/gallery');
        assert.equal(unauthRes.status, 401);

        // Self gallery for Member A
        const galA = await ctx.request('/api/koinonia/gallery', { cookie: memberA.cookie });
        assert.equal(galA.status, 200);
        assert.ok(String(galA.headers['cache-control'] || '').includes('no-store'));
        assertZeroPii(galA.json, allPii, 'GET /api/koinonia/gallery');

        assert.equal(galA.json.isSelf, true);
        assert.equal(galA.json.roomPrivacy, 'private');
        assert.equal(galA.json.emptyCuriosityFrames, 0);
        assert.equal(galA.json.wallOfFaith.length, 2);

        // Newest first: Youth Hangout (pastDate2, oak_gatherer, stamp fallback) then Saturday GiG (pastDate1, gold_steward, uploaded photos + poster)
        const gathererFrame = galA.json.wallOfFaith.find((f) => f.eventId === evGatherer.lastID);
        const stewardFrame = galA.json.wallOfFaith.find((f) => f.eventId === evSteward.lastID);
        assert.ok(gathererFrame && stewardFrame, 'Both attended events must appear on Wall of Faith');

        assert.equal(gathererFrame.frameStyle, 'oak_gatherer');
        assert.equal(gathererFrame.servedRole, null);
        assert.equal(gathererFrame.hasUploadedPhoto, false);
        assert.equal(gathererFrame.selectedPhotoUrl, null);
        assert.ok(gathererFrame.fallbackStamp && gathererFrame.fallbackStamp.title.includes('Youth Hangout'));

        assert.equal(stewardFrame.frameStyle, 'gold_steward');
        assert.equal(stewardFrame.servedRole, 'Host');
        assert.equal(stewardFrame.hasUploadedPhoto, true);
        assert.equal(stewardFrame.selectedPhotoUrl, photo1Url);
        assert.equal(stewardFrame.availablePhotos.length, 3, 'Expected 2 uploaded event_photos + 1 poster URL');
        assert.ok(stewardFrame.availablePhotos.some((p) => p.url === `/api/events/${evSteward.lastID}/media/poster`));

        // Digital Keepsake Shelf present beside Wall of Faith
        assert.ok(Array.isArray(galA.json.digitalKeepsakeShelf) && galA.json.digitalKeepsakeShelf.length === 4);
        assert.ok(galA.json.digitalKeepsakeShelf.every((k) => k.tier === 'digital_keepsake' && k.shelfLabel === 'Digital Keepsake'));

        // Next upcoming event prioritizes youth/community gathering (Saturday GiG) within the same week
        assert.ok(galA.json.nextUpcomingEvent, 'Expected nextUpcomingEvent');
        assert.equal(galA.json.nextUpcomingEvent.id, evUpGig.lastID, 'Should prioritize Saturday GiG over Logistics Prep Meeting in same week');
        assert.equal(galA.json.nextUpcomingEvent.timeLabel12h, '4:00 PM');
        assert.equal(galA.json.nextUpcomingEvent.posterUrl, `/api/events/${evUpGig.lastID}/media/poster`);

        // Member B with 0 attended events gets 3 Empty Curiosity Frames
        const galBEmpty = await ctx.request('/api/koinonia/gallery', { cookie: memberB.cookie });
        assert.equal(galBEmpty.status, 200);
        assert.equal(galBEmpty.json.wallOfFaith.length, 0);
        assert.equal(galBEmpty.json.emptyCuriosityFrames, 3);

        // PUT /api/koinonia/gallery/frame accepts valid 2nd highlight photo from attended event
        const pickRes = await ctx.request('/api/koinonia/gallery/frame', {
            method: 'PUT',
            cookie: memberA.cookie,
            headers: { 'X-Idempotency-Key': `frame-pick-${Date.now()}` },
            body: { eventId: evSteward.lastID, photoUrl: photo2Url }
        });
        assert.equal(pickRes.status, 200);
        assert.equal(pickRes.json.ok, true);
        assert.equal(pickRes.json.frame.selectedPhotoUrl, photo2Url);

        // Persisted into koinonia_avatars.room_frames_json
        const avRow = await getSql(ctx.db, `SELECT room_frames_json FROM koinonia_avatars WHERE youth_id = ?`, [memberA.youthId]);
        const savedFrames = JSON.parse(avRow.room_frames_json);
        assert.equal(savedFrames[String(evSteward.lastID)], photo2Url);

        // Rejects external URL, Base64 data URI, and unattended event photo with HTTP 400 INVALID_FRAME_PHOTO
        const badExternal = await ctx.request('/api/koinonia/gallery/frame', {
            method: 'PUT',
            cookie: memberA.cookie,
            body: { eventId: evSteward.lastID, photoUrl: 'https://evil.example/fake.jpg' }
        });
        assert.equal(badExternal.status, 400);
        assert.equal(badExternal.json.error, 'INVALID_FRAME_PHOTO');

        const badBase64 = await ctx.request('/api/koinonia/gallery/frame', {
            method: 'PUT',
            cookie: memberA.cookie,
            body: { eventId: evSteward.lastID, photoUrl: 'data:image/png;base64,AAAA' }
        });
        assert.equal(badBase64.status, 400);
        assert.equal(badBase64.json.error, 'INVALID_FRAME_PHOTO');

        const badUnattended = await ctx.request('/api/koinonia/gallery/frame', {
            method: 'PUT',
            cookie: memberA.cookie,
            body: { eventId: evUnattended.lastID, photoUrl: photoUnattendedUrl }
        });
        assert.equal(badUnattended.status, 400);
        assert.equal(badUnattended.json.error, 'INVALID_FRAME_PHOTO');

        const badCrossEvent = await ctx.request('/api/koinonia/gallery/frame', {
            method: 'PUT',
            cookie: memberA.cookie,
            body: { eventId: evSteward.lastID, photoUrl: photoUnattendedUrl }
        });
        assert.equal(badCrossEvent.status, 400);
        assert.equal(badCrossEvent.json.error, 'INVALID_FRAME_PHOTO');

        // Opt-in visiting privacy guard: private by default -> HTTP 403 GALLERY_PRIVATE with zero leaked event details
        const visitPrivate = await ctx.request(`/api/koinonia/gallery?targetYouthId=${memberA.youthId}`, {
            cookie: memberB.cookie
        });
        assert.equal(visitPrivate.status, 403);
        assert.equal(visitPrivate.json.error, 'GALLERY_PRIVATE');
        assert.equal(JSON.stringify(visitPrivate.json).includes('Radiant Hope'), false, 'Private 403 must leak zero event details');

        // Member A switches roomPrivacy to 'community' -> Member B can visit (HTTP 200, zero PII)
        const openPrivRes = await ctx.request('/api/koinonia/avatar', {
            method: 'PUT',
            cookie: memberA.cookie,
            body: { roomPrivacy: 'community' }
        });
        assert.equal(openPrivRes.status, 200);
        assert.equal(openPrivRes.json.extras.roomPrivacy, 'community');

        const visitOpen = await ctx.request(`/api/koinonia/gallery?targetYouthId=${memberA.youthId}`, {
            cookie: memberB.cookie
        });
        assert.equal(visitOpen.status, 200);
        assert.equal(visitOpen.json.isSelf, false);
        assert.equal(visitOpen.json.wallOfFaith.length, 2);
        assert.equal(visitOpen.json.wallOfFaith.find((f) => f.eventId === evSteward.lastID).selectedPhotoUrl, photo2Url);
        assertZeroPii(visitOpen.json, allPii, 'GET /api/koinonia/gallery?targetYouthId (community)');

        // Member A enables Matthew 6 incognito_mode -> overrides community visibility -> HTTP 403 GALLERY_PRIVATE
        const incogOn = await ctx.request('/api/koinonia/preferences', {
            method: 'PUT',
            cookie: memberA.cookie,
            body: { incognito_mode: true }
        });
        assert.equal(incogOn.status, 200);

        const visitIncog = await ctx.request(`/api/koinonia/gallery?targetYouthId=${memberA.youthId}`, {
            cookie: memberB.cookie
        });
        assert.equal(visitIncog.status, 403);
        assert.equal(visitIncog.json.error, 'GALLERY_PRIVATE');
        assert.equal(JSON.stringify(visitIncog.json).includes('Radiant Hope'), false, 'Incognito 403 must leak zero event details');

        // Restore incognito off for Member A
        await ctx.request('/api/koinonia/preferences', {
            method: 'PUT',
            cookie: memberA.cookie,
            body: { incognito_mode: false, roomPrivacy: 'private' }
        });
        const prefCheck = await ctx.request('/api/koinonia/preferences', { cookie: memberA.cookie });
        assert.equal(prefCheck.status, 200);
        assert.equal(prefCheck.json.preferences.roomPrivacy, 'private');
    });

    // -----------------------------------------------------------------------
    // 2. Welcome-Back Grace Report Smart Frequency & Next-Week Spotlight Proof
    // -----------------------------------------------------------------------
    await t.test('2. Welcome-Back Grace Report Smart Frequency, Next-Week Spotlight & Exact 31 Koinonia Tables', async () => {
        const unauthGr = await ctx.request('/api/koinonia/grace-report');
        assert.equal(unauthGr.status, 401);

        // Initial fetch (never dismissed before) -> shouldAutoOpen: true
        const gr1 = await ctx.request('/api/koinonia/grace-report', { cookie: memberA.cookie });
        assert.equal(gr1.status, 200);
        assert.ok(String(gr1.headers['cache-control'] || '').includes('no-store'));
        assertZeroPii(gr1.json, allPii, 'GET /api/koinonia/grace-report');

        assert.equal(gr1.json.shouldAutoOpen, true);
        assert.equal(gr1.json.realLifeHighlights.totalAttendedEvents, 2);
        assert.equal(gr1.json.realLifeHighlights.totalServedEvents, 1);
        assert.equal(gr1.json.realLifeHighlights.realLifeLifePointsEarned, 50);
        assert.ok(gr1.json.realLifeHighlights.realLifeUnlocks.some((u) => u.slug === 'first-spark'));
        assert.ok(gr1.json.realLifeHighlights.realLifeUnlocks.some((u) => u.slug === 'crew-builder'));

        assert.ok(gr1.json.koinoniaPlayRecap.recentPlays.length >= 3, 'Expected recent Koinonia plays in recap');
        assert.ok(gr1.json.koinoniaPlayRecap.unclaimedRewardsCount > 0, 'Expected unclaimed rewards count');

        assert.ok(gr1.json.nextWeekSpotlight, 'Expected nextWeekSpotlight within next 14 days');
        assert.equal(gr1.json.nextWeekSpotlight.id, evUpGig.lastID);
        assert.equal(gr1.json.nextWeekSpotlight.timeLabel12h, '4:00 PM');
        assert.equal(gr1.json.nextWeekSpotlight.posterUrl, `/api/events/${evUpGig.lastID}/media/poster`);
        assert.ok(gr1.json.nextWeekSpotlight.unlockTeaser.includes('Wall of Faith'));

        // Dismiss Grace Report -> updates grace_report_seen_at -> immediate repeat fetch returns shouldAutoOpen: false (ZERO refresh spam!)
        const dismissRes = await ctx.request('/api/koinonia/grace-report/dismiss', {
            method: 'POST',
            cookie: memberA.cookie,
            body: {}
        });
        assert.equal(dismissRes.status, 200);
        assert.equal(dismissRes.json.ok, true);
        assert.ok(dismissRes.json.graceReportSeenAt);

        const grAfterDismiss = await ctx.request('/api/koinonia/grace-report', { cookie: memberA.cookie });
        assert.equal(grAfterDismiss.status, 200);
        assert.equal(grAfterDismiss.json.shouldAutoOpen, false, 'Immediate refresh after dismiss MUST NOT spam Grace Report');
        assert.equal(grAfterDismiss.json.autoOpenReason, 'recently_dismissed');

        // Simulate 21 hours elapsed since grace_report_seen_at -> shouldAutoOpen: true again!
        const oldIso = new Date(Date.now() - 21 * 60 * 60 * 1000).toISOString();
        await runSql(ctx.db, `UPDATE koinonia_avatars SET grace_report_seen_at = ? WHERE youth_id = ?`, [oldIso, memberA.youthId]);

        const grNextDay = await ctx.request('/api/koinonia/grace-report', { cookie: memberA.cookie });
        assert.equal(grNextDay.status, 200);
        assert.equal(grNextDay.json.shouldAutoOpen, true, 'Grace Report should reopen after 20+ hours');

        // Dismiss again, then attend a brand-new real-life event AFTER grace_report_seen_at -> shouldAutoOpen: true!
        await ctx.request('/api/koinonia/grace-report/dismiss', { method: 'POST', cookie: memberA.cookie, body: {} });
        const grQuiet = await ctx.request('/api/koinonia/grace-report', { cookie: memberA.cookie });
        assert.equal(grQuiet.json.shouldAutoOpen, false);

        const futureCheckInIso = new Date(Date.now() + 60 * 1000).toISOString();
        await runSql(
            ctx.db,
            `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 0, ?)`,
            [memberA.youthId, evUpAdmin.lastID, futureCheckInIso]
        );
        const grNewEvent = await ctx.request('/api/koinonia/grace-report', { cookie: memberA.cookie });
        assert.equal(grNewEvent.status, 200);
        assert.equal(grNewEvent.json.shouldAutoOpen, true, 'New attended real-life event after dismiss MUST trigger Grace Report');

        // Verify exact 31 koinonia_* SQLite tables + grace_report_seen_at column on koinonia_avatars
        const koinoniaTables = await allSql(
            ctx.db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC`
        );
        assert.equal(koinoniaTables.length, 31, `Expected exact 31 koinonia_* tables, found ${koinoniaTables.length}`);

        const avatarCols = await allSql(ctx.db, `PRAGMA table_info(koinonia_avatars)`);
        const colNames = new Set(avatarCols.map((c) => c.name));
        assert.ok(colNames.has('room_frames_json'), 'koinonia_avatars must have room_frames_json');
        assert.ok(colNames.has('grace_report_seen_at'), 'koinonia_avatars must have additive grace_report_seen_at column');
    });

    // -----------------------------------------------------------------------
    // 3. UI Hooks, XSS Safety & v232 Parity Proof
    // -----------------------------------------------------------------------
    await t.test('3. UI Hooks (#ehEmberGalleryModal & #ehGraceReportModal), XSS Safety, fog-portal-v242 Parity & v189 CSS Guardrail', async () => {
        const [ehJs, ehCss, sw, indexHtml, playHtml, playJoinHtml, faqHtml, faqJs] = await Promise.all([
            fsp.readFile(path.join(ROOT, 'public', 'js', 'ember-haven-3d.js'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'sw.js'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'index.html'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'play.html'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'play-join.html'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'faq', 'index.html'), 'utf8'),
            fsp.readFile(path.join(ROOT, 'public', 'faq', 'faq.js'), 'utf8')
        ]);

        // UI Modal IDs & delegated data-* hooks
        assert.ok(ehJs.includes('id="ehEmberGalleryModal"'), 'Must render #ehEmberGalleryModal');
        assert.ok(ehJs.includes('id="ehGraceReportModal"'), 'Must render #ehGraceReportModal');
        assert.ok(ehJs.includes('data-eh-open-ember-gallery="1"'), 'Must include Ember Gallery launch hooks');
        assert.ok(ehJs.includes('data-eh-visit-gallery='), 'Must include Visit Gallery hook on greet/peer popover');
        assert.ok(ehJs.includes('data-eh-gallery-privacy='), 'Must include Room Privacy toggle hooks');
        assert.ok(ehJs.includes('data-eh-gallery-pick-photo='), 'Must include Pick Event Photo hook');
        assert.ok(ehJs.includes('data-eh-keepsake-shelf="1"'), 'Must include Digital Keepsake Shelf hook');
        assert.ok(ehJs.includes('data-eh-open-grace-report="1"'), 'Must include reopen Grace Report hook');
        assert.ok(ehJs.includes('data-eh-grace-dismiss="1"'), 'Must include Grace Report dismiss hook');
        assert.ok(ehJs.includes('data-eh-grace-claim-rewards="1"'), 'Must include Grace Report 1-tap Claim Rewards hook');
        assert.ok(ehJs.includes("fetch('/api/koinonia/grace-report'"), 'Must fetch /api/koinonia/grace-report');
        assert.ok(ehJs.includes("fetch('/api/koinonia/grace-report/dismiss'"), 'Must post /api/koinonia/grace-report/dismiss');
        assert.ok(ehJs.includes("fetch('/api/koinonia/gallery/frame'"), 'Must put /api/koinonia/gallery/frame');
        assert.ok(ehJs.includes('escapeHtml('), 'Must sanitize dynamic markup with escapeHtml()');
        assert.equal(/\bon(?:click|change|input|submit)=/i.test(ehJs), false, 'ember-haven-3d.js must have ZERO inline event handlers');

        // SW & Asset v232 Parity (zero stale ?v=231 refs)
        assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v242';"), 'public/sw.js must use fog-portal-v242');
        assert.equal(sw.includes('?v=231'), false, 'public/sw.js must have zero stale ?v=231 refs');
        assert.equal(indexHtml.includes('?v=231'), false, 'public/index.html must have zero stale ?v=231 refs');
        assert.equal(playHtml.includes('?v=231'), false, 'public/play.html must have zero stale ?v=231 refs');
        assert.equal(playJoinHtml.includes('?v=231'), false, 'public/play-join.html must have zero stale ?v=231 refs');
        assert.ok(indexHtml.includes('/js/ember-haven-3d.js?v=242'), 'index.html must reference ember-haven-3d.js?v=242');

        const jsDir = path.join(ROOT, 'public', 'js');
        const jsFiles = (await fsp.readdir(jsDir)).filter((f) => f.endsWith('.js'));
        for (const f of jsFiles) {
            const src = await fsp.readFile(path.join(jsDir, f), 'utf8');
            assert.equal(src.includes('?v=231'), false, `public/js/${f} must have zero stale ?v=231 refs`);
        }

        // FAQ v232 sync & new Ember Gallery / Grace Report entries (zero unnecessary "3D" labels)
        assert.equal(FAQ_ASSET_VERSION, '242', 'FAQ_ASSET_VERSION must be 232');
        assert.ok(faqJs.includes('?v=242'), 'public/faq/faq.js must reference ?v=242');
        assert.ok(faqHtml.includes('Synced · v242'), 'public/faq/index.html must show Synced · v242');
        assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must stay byte-synced with lib/help-faq.js');
        assert.ok(faqHtml.includes('growth-koinonia-v232-ember-gallery'), 'FAQ must include Ember Gallery & Wall of Faith entry');
        assert.ok(faqHtml.includes('growth-koinonia-v232-grace-report'), 'FAQ must include Welcome-Back Grace Report entry');

        // v189 CSS Guardrail: NO margin-left: auto; after @media (orientation: landscape) and (max-height: 540px)
        const v189Idx = ehCss.indexOf('@media (orientation: landscape) and (max-height: 540px)');
        assert.ok(v189Idx > 0, 'Expected v189 landscape media query in ember-haven-3d.css');
        const afterV189 = ehCss.slice(v189Idx);
        assert.equal(afterV189.includes('margin-left: auto;'), false, 'v189 CSS guardrail violated: found margin-left: auto; after 540px landscape block');
    });
});
