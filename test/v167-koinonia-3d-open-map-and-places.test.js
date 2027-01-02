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
    DEFAULT_KOINONIA_PLACES,
    PLACE_DISTRICT_TYPES,
    PLACE_PORTAL_TARGETS,
    initKoinoniaSchema
} = require('../lib/koinonia-schema');

function run(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function onRun(error) {
            if (error) return reject(error);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function all(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => (error ? reject(error) : resolve(rows || [])));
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
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v167-archipelago-'));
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
            ['public', 'js', 'koinonia-world-map.js'],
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
            const qrCode = `FOG-SECRET-PASS-V167-${username.toUpperCase()}-${seq}`;
            const email = `${username}@secret-pii-v167.test`;
            const mobile = `09178884${String(100 + seq)}`;
            const birthday = '2004-08-21';
            const parentsName = `Private Guardian ${seq}`;
            const socialMedia = `@private_v167_${seq}`;

            const yRes = await run(
                application.db,
                `INSERT INTO youth (name, age, email, mobile, social_media, birthday, parents_name, qr_code, password, profile_picture, account_tier, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    name,
                    19,
                    email,
                    mobile,
                    socialMedia,
                    birthday,
                    parentsName,
                    qrCode,
                    'super-secret-hash-v167',
                    'data:image/png;base64,iVBORw0KGgo=',
                    accountTier,
                    '2026-08-01 09:00:00'
                ]
            );
            const youthId = yRes.lastID;

            const uRes = await run(
                application.db,
                `INSERT INTO users (username, password, permissions, youth_id, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                [username, 'hashed-user-pass-v167', JSON.stringify(permissions), youthId, '2026-08-01 09:00:00']
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `sess-v167-${username}-${Date.now()}-${seq}`;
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
                piiTokens: [email, mobile, birthday, parentsName, socialMedia, qrCode, 'super-secret-hash-v167']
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

test('v167 — Koinonia 3D Phase 2: Open-Map 3D Archipelago, Dynamic koinonia_places Registry, Landmark Inspector & Committee Accessories', async (t) => {
    const sandbox = await createSharedIsolatedApp();
    t.after(async () => {
        await sandbox.cleanup();
    });

    const member = await sandbox.createMemberSession({
        name: 'Sophia Cruz',
        username: 'sophia_v167',
        permissions: [],
        accountTier: 'Committed Member'
    });
    const newcomer = await sandbox.createMemberSession({
        name: 'Noah Santos',
        username: 'noah_v167',
        permissions: [],
        accountTier: 'New Member'
    });
    const leader = await sandbox.createMemberSession({
        name: 'Pastor Mark Rivera',
        username: 'mark_lead_v167',
        permissions: ['access_shepherd_lead', 'access_events'],
        accountTier: 'Committed Member'
    });

    await t.test('1. koinonia_places Seeds All Core Archipelago Landmarks Idempotently Under PRAGMA foreign_keys = ON', async () => {
        assert.equal(DEFAULT_KOINONIA_PLACES.length, 10);
        assert.equal(PLACE_DISTRICT_TYPES.has('alpha_day'), true);
        assert.equal(PLACE_PORTAL_TARGETS.has('alpha_day'), true);

        await run(sandbox.db, 'PRAGMA foreign_keys = ON');
        await initKoinoniaSchema(sandbox.db);
        await initKoinoniaSchema(sandbox.db);

        const seededRows = await all(
            sandbox.db,
            `SELECT slug, name, district_type, portal_target, is_active FROM koinonia_places ORDER BY sort_order ASC, id ASC`
        );
        assert.equal(seededRows.length, 10, 'Idempotent initKoinoniaSchema must preserve exactly 10 pre-seeded core landmarks');

        const expectedSlugs = [
            'home_sanctuary',
            'alpha_youth_pier',
            'alpha_youth_day',
            'saturday_gig_plaza',
            'fire_circle_ridge',
            'youth_hangout_cove',
            'ministry_harbor',
            'outreach_lighthouse',
            'sports-fest-grounds',
            'torchbearer-town'
        ];
        assert.deepEqual(seededRows.map((r) => r.slug), expectedSlugs);
    });

    await t.test('2. GET /api/koinonia/places (401 unauth) & Embedded Mirror Places Enrich Real Attendance, Early Bird, Fire Circle vs Memory Stones, Optional Ministries, Committees, Alpha Day & Upcoming Events with ZERO PII', async () => {
        const unauth = await sandbox.request('/api/koinonia/places');
        assert.equal(unauth.status, 401, 'Unauthenticated GET /api/koinonia/places must return 401');

        // Seed past attended events + future upcoming Saturday GiG gathering
        const ev1 = await run(
            sandbox.db,
            `INSERT INTO events (name, event_date, time_start, venue, event_points, created_at)
             VALUES ('Saturday GiG Worship Night', '2026-09-05', '17:00', 'FOG Center', 10, '2026-09-01 10:00:00')`
        );
        const ev2 = await run(
            sandbox.db,
            `INSERT INTO events (name, event_date, time_start, venue, event_points, created_at)
             VALUES ('Acoustic Youth Hangout & Jam', '2026-09-12', '18:00', 'Coastal Pavilion', 10, '2026-09-05 10:00:00')`
        );
        const ev3 = await run(
            sandbox.db,
            `INSERT INTO events (name, event_date, time_start, venue, event_points, created_at)
             VALUES ('Parish School Outreach Mission', '2026-09-19', '09:00', 'Community Center', 15, '2026-09-10 10:00:00')`
        );
        const upcomingGig = await run(
            sandbox.db,
            `INSERT INTO events (name, event_date, time_start, venue, event_points, created_at)
             VALUES ('Saturday GiG · Light Up Night', '2099-11-14', '17:00', 'FOG Main Hall', 10, '2026-10-01 10:00:00')`
        );

        for (const evId of [ev1.lastID, ev2.lastID, ev3.lastID]) {
            await run(
                sandbox.db,
                `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 0, '2026-09-19 09:30:00')`,
                [member.youthId, evId]
            );
        }
        // Pre-register for 2 past + 1 upcoming gathering -> Early Bird Seal + upcoming pre-reg glow
        for (const evId of [ev1.lastID, ev2.lastID, upcomingGig.lastID]) {
            await run(
                sandbox.db,
                `INSERT INTO pre_registrations (youth_id, event_id, created_at) VALUES (?, ?, '2026-09-01 12:00:00')`,
                [member.youthId, evId]
            );
        }

        // Fire Circle + Retired Campfire (>21 days old -> Commemorative Memory Stone)
        const fcGrp = await run(
            sandbox.db,
            `INSERT INTO small_groups (name, group_type, leader_id, created_at)
             VALUES ('Dawn Ember Fire Circle', 'fire_circle', ?, '2026-05-01 10:00:00')`,
            [leader.youthId]
        );
        await run(
            sandbox.db,
            `INSERT INTO small_group_members (group_id, youth_id, role, status)
             VALUES (?, ?, 'Member', 'approved')`,
            [fcGrp.lastID, member.youthId]
        );
        const pastCf = await run(
            sandbox.db,
            `INSERT INTO embercare_campfire_sessions (title, session_date, facilitator_youth_id, created_at)
             VALUES ('Summer Alpha Campfire', '2025-06-10', ?, '2025-06-10 18:00:00')`,
            [leader.youthId]
        );
        await run(
            sandbox.db,
            `INSERT INTO embercare_campfire_members (session_id, youth_id) VALUES (?, ?)`,
            [pastCf.lastID, member.youthId]
        );

        // Optional Ministry + Real Event Service Committees (Hospitality + Worship + Tech)
        // Include sensitive restricted_notes & intent_message to prove ZERO leakage!
        const minRes = await run(
            sandbox.db,
            `INSERT INTO ministries (name, description, restricted_notes, created_at)
             VALUES ('Levites Worship', 'Optional worship team', 'SECRET-RESTRICTED-MINISTRY-NOTE-V167', '2026-01-01 09:00:00')`
        );
        await run(
            sandbox.db,
            `INSERT INTO ministry_members (ministry_id, youth_id, role, intent_message, assigned_at)
             VALUES (?, ?, 'Acoustic Guitar', 'SECRET-INTENT-MESSAGE-V167', '2026-04-01 09:00:00')`,
            [minRes.lastID, member.youthId]
        );
        member.piiTokens.push('SECRET-RESTRICTED-MINISTRY-NOTE-V167', 'SECRET-INTENT-MESSAGE-V167');
        await run(
            sandbox.db,
            `INSERT INTO event_roles (event_id, youth_id, role_name) VALUES (?, ?, 'Welcoming & Hospitality')`,
            [ev1.lastID, member.youthId]
        );
        await run(
            sandbox.db,
            `INSERT INTO event_roles (event_id, youth_id, role_name) VALUES (?, ?, 'Worship Band')`,
            [ev1.lastID, member.youthId]
        );
        await run(
            sandbox.db,
            `INSERT INTO event_roles (event_id, youth_id, role_name) VALUES (?, ?, 'Tech & Audio')`,
            [ev2.lastID, member.youthId]
        );

        // Alpha Youth Day Session 6 completed -> Alpha Youth Day Amphitheater active with skybeams!
        await run(
            sandbox.db,
            `INSERT INTO ember_haven_chapter_progress (youth_id, session_number, completed_before, completed_after, relic_unlocked, updated_at)
             VALUES (?, 6, 1, 1, 1, '2026-10-01 12:00:00')`,
            [member.youthId]
        );

        const placesRes = await sandbox.request('/api/koinonia/places', { cookie: member.cookie });
        assert.equal(placesRes.status, 200);
        assert.equal(placesRes.json.ok, true);
        assert.equal(placesRes.json.places.length, 10);
        assert.equal(placesRes.json.canManagePlaces, false);
        assert.ok(placesRes.json.pastoralDisclaimer.toLowerCase().includes('never a holiness score'));
        assertZeroPii(placesRes.json, member.piiTokens, 'GET /api/koinonia/places (Sophia)');

        const bySlug = new Map(placesRes.json.places.map((p) => [p.slug, p]));

        // Check Saturday GiG Plaza: Early Bird Seal + Upcoming Event hint
        const gig = bySlug.get('saturday_gig_plaza');
        assert.equal(gig.status, 'thriving');
        assert.ok(gig.unlockedVisuals.includes('Early Bird Seal'));
        assert.ok(gig.upcomingEvent, 'Saturday GiG Plaza must attach next matching upcoming event');
        assert.equal(gig.upcomingEvent.id, upcomingGig.lastID);
        assert.equal(gig.upcomingEvent.title, 'Saturday GiG · Light Up Night');
        assert.equal(gig.upcomingEvent.isPreRegistered, true);

        // Check Alpha Youth Day Amphitheater: skybeams unlocked from Session 6
        const alphaDay = bySlug.get('alpha_youth_day');
        assert.equal(alphaDay.status, 'active');
        assert.equal(alphaDay.portalTarget, 'alpha_day');
        assert.ok(alphaDay.unlockedVisuals.includes('Amphitheater Golden Skybeams'));

        // Check Fire Circle Ridge vs Memory Stones
        const fcPlace = bySlug.get('fire_circle_ridge');
        assert.equal(fcPlace.status, 'thriving');
        assert.ok(fcPlace.unlockedVisuals.some((v) => v.includes('Dawn Ember Fire Circle')));
        assert.ok(fcPlace.unlockedVisuals.some((v) => v.includes('1 Campfire Memory Stone')));

        // Check Ministry & Service Harbor: optional framing + committee 3D visual props
        const minPlace = bySlug.get('ministry_harbor');
        assert.equal(minPlace.status, 'thriving');
        assert.ok(minPlace.pastoralNote.toLowerCase().includes('optional calling'));
        assert.ok(minPlace.unlockedVisuals.includes('Hospitality Welcome Arch'));
        assert.ok(minPlace.unlockedVisuals.includes('Acoustic Worship Stage'));
        assert.ok(minPlace.unlockedVisuals.includes('Tech Spotlight Rig'));

        // Check Outreach Lighthouse
        const lhPlace = bySlug.get('outreach_lighthouse');
        assert.equal(lhPlace.status, 'active');
        assert.ok(lhPlace.unlockedVisuals.includes('Sweeping Ocean Light Beams'));

        // Check embedded places inside GET /api/koinonia/mirror (single boot round-trip!)
        const mirrorRes = await sandbox.request('/api/koinonia/mirror', { cookie: member.cookie });
        assert.equal(mirrorRes.status, 200);
        assert.equal(Array.isArray(mirrorRes.json.places), true);
        assert.equal(mirrorRes.json.places.length, 10);
        assertZeroPii(mirrorRes.json, member.piiTokens, 'GET /api/koinonia/mirror with embedded places');

        // Newcomer sees warm non-guilt invitations with ZERO PII
        const newRes = await sandbox.request('/api/koinonia/places', { cookie: newcomer.cookie });
        assert.equal(newRes.status, 200);
        assertZeroPii(newRes.json, newcomer.piiTokens, 'GET /api/koinonia/places (Noah)');
        const newFc = newRes.json.places.find((p) => p.slug === 'fire_circle_ridge');
        assert.equal(newFc.status, 'invited');
        assert.ok(newFc.nextUnlockTip.toLowerCase().includes('zero pressure'));
    });

    await t.test('3. POST /api/koinonia/places & PUT /api/koinonia/places/:id Enforce Leader/Admin RBAC (403 Member, 201/200 Leader Custom Landmark & Toggle)', async () => {
        // Ordinary youth cannot add or update landmarks
        const memberPost = await sandbox.request('/api/koinonia/places', {
            method: 'POST',
            cookie: member.cookie,
            body: { name: 'Unauthorized Arena', district_type: 'custom', portal_target: 'events' }
        });
        assert.equal(memberPost.status, 403, 'Ordinary youth must receive 403 on POST /api/koinonia/places');

        const memberPut = await sandbox.request('/api/koinonia/places/1', {
            method: 'PUT',
            cookie: member.cookie,
            body: { name: 'Tampered Home' }
        });
        assert.equal(memberPut.status, 403, 'Ordinary youth must receive 403 on PUT /api/koinonia/places/:id');

        // Validation guards for Leader
        const badDistrict = await sandbox.request('/api/koinonia/places', {
            method: 'POST',
            cookie: leader.cookie,
            body: { name: 'Bad District', district_type: 'invalid_type', portal_target: 'events' }
        });
        assert.equal(badDistrict.status, 400);

        const badCoord = await sandbox.request('/api/koinonia/places', {
            method: 'POST',
            cookie: leader.cookie,
            body: { name: 'Far Away Place', district_type: 'custom', portal_target: 'events', map_x: 999 }
        });
        assert.equal(badCoord.status, 400);

        // Leader adds dynamic "Sports Fest Arena" landmark with idempotency key
        const idempKey = 'v167-place-sports-fest-001';
        const createRes = await sandbox.request('/api/koinonia/places', {
            method: 'POST',
            cookie: leader.cookie,
            headers: { 'x-idempotency-key': idempKey },
            body: {
                name: 'Sports Fest Arena',
                icon: '🏅',
                district_type: 'custom',
                description: 'An energetic outdoor court celebrating FOG Sports Fest & Fit Quest fellowship.',
                unlock_hint: 'Join any FOG Sports Fest or Fit Quest match to celebrate team spirit here.',
                portal_target: 'events',
                map_x: 16.5,
                map_z: 4.5,
                accent_color: '#16A34A'
            }
        });
        assert.equal(createRes.status, 201);
        assert.equal(createRes.json.ok, true);
        assert.equal(createRes.json.place.slug, 'sports_fest_arena');
        assert.equal(createRes.json.place.name, 'Sports Fest Arena');
        assert.equal(createRes.json.place.mapX, 16.5);
        assert.equal(createRes.json.place.mapZ, 4.5);

        const createdId = createRes.json.place.id;

        // Duplicate slug without idempotency key returns 409
        const dupRes = await sandbox.request('/api/koinonia/places', {
            method: 'POST',
            cookie: leader.cookie,
            body: { name: 'Sports Fest Arena', slug: 'sports_fest_arena', district_type: 'custom', portal_target: 'events' }
        });
        assert.equal(dupRes.status, 409);

        // Immediately visible to members on GET /api/koinonia/places
        const memberAfterCreate = await sandbox.request('/api/koinonia/places', { cookie: member.cookie });
        assert.equal(memberAfterCreate.status, 200);
        assert.equal(memberAfterCreate.json.places.length, 11);
        assert.ok(memberAfterCreate.json.places.some((p) => p.slug === 'sports_fest_arena'));

        // Leader repositions & hides the custom landmark via PUT /api/koinonia/places/:id
        const hideRes = await sandbox.request(`/api/koinonia/places/${createdId}`, {
            method: 'PUT',
            cookie: leader.cookie,
            body: { map_x: 15.0, map_z: 5.5, is_active: false }
        });
        assert.equal(hideRes.status, 200);
        assert.equal(hideRes.json.place.isActive, false);
        assert.equal(hideRes.json.place.mapX, 15);
        assert.equal(hideRes.json.place.mapZ, 5.5);

        // Hidden from ordinary member list, visible to leader when ?include_inactive=1
        const memberAfterHide = await sandbox.request('/api/koinonia/places', { cookie: member.cookie });
        assert.equal(memberAfterHide.json.places.length, 10);
        assert.equal(memberAfterHide.json.places.some((p) => p.slug === 'sports_fest_arena'), false);

        const leaderAllRes = await sandbox.request('/api/koinonia/places?include_inactive=1', { cookie: leader.cookie });
        assert.equal(leaderAllRes.status, 200);
        assert.equal(leaderAllRes.json.canManagePlaces, true);
        assert.equal(leaderAllRes.json.places.length, 11);

        // Re-enable cleanly
        const showRes = await sandbox.request(`/api/koinonia/places/${createdId}`, {
            method: 'PUT',
            cookie: leader.cookie,
            body: { is_active: true }
        });
        assert.equal(showRes.status, 200);
        assert.equal(showRes.json.place.isActive, true);
    });

    await t.test('4. Static Assets (/js/koinonia-world-map.js HTTP 200), fog-portal-v250 Precache Parity, Offline Allowlist & 60 FPS WebGL / Security Hygiene', async () => {
        // Legacy backward compatibility preserved
        const legacyState = await sandbox.request('/api/ember-haven/state', { cookie: member.cookie });
        assert.equal(legacyState.status, 200);
        assert.equal(legacyState.json.ok, true);

        // Static serving of new ES module
        const mapAssetRes = await sandbox.request('/js/koinonia-world-map.js');
        assert.equal(mapAssetRes.status, 200, '/js/koinonia-world-map.js must serve HTTP 200');
        assert.ok(mapAssetRes.text.includes('createArchipelagoWorld'));
        assert.ok(mapAssetRes.text.includes('buildCommitteeAccessoriesGroup'));

        // Offline Cache Allowlist includes GET /api/koinonia/places
        const cacheMod = require(path.join(repositoryRoot, 'public', 'js', 'fog-offline-cache.js'));
        assert.equal(cacheMod.canCache('/api/koinonia/places', 'GET', member.youthId), true);
        assert.equal(cacheMod.canCache('/api/koinonia/places', 'POST', member.youthId), false);
        assert.equal(cacheMod.canCache('/api/koinonia/mirror', 'GET', member.youthId), true);

        const [
            indexHtml,
            swSource,
            engineJs,
            worldMapJs,
            engineCss
        ] = await Promise.all([
            fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'ember-haven-3d.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'koinonia-world-map.js'), 'utf8'),
            fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'ember-haven-3d.css'), 'utf8')
        ]);

        // fog-portal-v250 cache-busting & 100% index.html -> sw.js precache parity
        assert.ok(swSource.includes("const CACHE_NAME = 'fog-portal-v250';"));
        assert.ok(swSource.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v250';"));
        assert.ok(swSource.includes("'/js/koinonia-world-map.js?v=250'"));
        assert.ok(swSource.includes("'/js/ember-haven-chapters.js?v=250'"));
        assert.ok(swSource.includes("'/js/ember-haven-3d.js?v=250'"));
        assert.ok(swSource.includes("'/css/ember-haven-3d.css?v=250'"));
        assert.ok(swSource.includes("'/js/fog-offline-cache.js?v=250'"));
        assert.ok(indexHtml.includes('fog_sw_reloaded_v199'));
        assert.ok(indexHtml.includes('/css/ember-haven-3d.css?v=250'));
        assert.ok(indexHtml.includes('/js/fog-offline-cache.js?v=250'));
        assert.ok(indexHtml.includes('<script type="module" src="/js/ember-haven-3d.js?v=250"></script>'));
        assert.ok(engineJs.includes("from './ember-haven-chapters.js?v=250'"));
        assert.ok(engineJs.includes("from './koinonia-world-map.js?v=250'"));

        const indexAssets = extractIndexLocalAssets(indexHtml);
        const missingFromSw = indexAssets.filter((url) => !swSource.includes(`'${url}'`));
        assert.deepEqual(missingFromSw, [], `100% index.html -> sw.js precache parity (missing: ${missingFromSw.join(', ')})`);

        // 60 FPS WebGL, Raycaster, InstancedMesh, Dispose, UI Modals & Security Hygiene
        assert.ok(worldMapJs.includes("import * as THREE from '/vendor/three/three.module.min.js';"));
        assert.ok(worldMapJs.includes('THREE.InstancedMesh'));
        assert.ok(worldMapJs.includes('pickArchipelagoLandmark'));
        assert.ok(worldMapJs.includes('flyCameraToPlace'));
        assert.ok(worldMapJs.includes('disposeObjectTree'));
        assert.ok(worldMapJs.includes('dispose()'));

        assert.ok(engineJs.includes('THREE.Raycaster'));
        assert.ok(engineJs.includes('THREE.InstancedMesh'));
        assert.ok(engineJs.includes('THREE.PCFShadowMap'));
        assert.ok(engineJs.includes('THREE.ACESFilmicToneMapping'));
        assert.ok(engineJs.includes('Math.min(window.devicePixelRatio || 1, 2)'));
        assert.ok(engineJs.includes('this.renderer.dispose()'));
        assert.ok(engineJs.includes('id="ehPlaceModal"'));
        assert.ok(engineJs.includes('data-eh-leader-tab="places"'));
        assert.ok(engineJs.includes('data-eh-district-bar="1"'));
        assert.ok(engineJs.includes('window.Koinonia3D ='));
        assert.ok(engineJs.includes('window.EmberHaven3D ='));
        assert.ok(engineJs.includes('function escapeHtml('));
        assert.equal(/\bon(?:click|change|input|submit|keydown|pointerdown|error)\s*=/i.test(engineJs), false, 'ZERO inline dynamic handlers in ember-haven-3d.js');
        assert.equal(/\bon(?:click|change|input|submit|keydown|pointerdown|error)\s*=/i.test(worldMapJs), false, 'ZERO inline dynamic handlers in koinonia-world-map.js');
        assert.equal(/https?:\/\/(?:cdn|unpkg|jsdelivr|cdnjs|fonts\.googleapis)/i.test(worldMapJs), false, 'ZERO external CDNs in koinonia-world-map.js');

        for (const token of ['#FAF8F5', '#FFFFFF', '#EAE3DA', '#EA580C', '#FFF7ED']) {
            assert.ok(engineCss.includes(token), `ember-haven-3d.css must keep warm minimalist token ${token}`);
        }
    });
});
