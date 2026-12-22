'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = fs.promises;
const http = require('node:http');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const { Duplex } = require('node:stream');
const test = require('node:test');
const vm = require('node:vm');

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
        database.get(sql, params, (error, row) => {
            if (error) return reject(error);
            resolve(row || null);
        });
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

function dispatchExpressRequest(app, pathname, { method = 'GET', cookie, body, headers = {} } = {}) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const socket = new MockSocket();
        const req = new http.IncomingMessage(socket);
        req._read = () => {};
        req.method = method.toUpperCase();
        req.url = pathname;
        req.originalUrl = pathname;
        req.headers = { host: 'isolated.test', ...headers };
        if (cookie) req.headers.cookie = cookie;

        let payloadBuffer = null;
        if (body !== undefined) {
            payloadBuffer = Buffer.from(JSON.stringify(body), 'utf8');
            req.headers['content-type'] = 'application/json';
            req.headers['content-length'] = String(payloadBuffer.length);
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
            } catch {
                json = null;
            }
            resolve({
                status: res.statusCode,
                headers: res.getHeaders(),
                contentType: String(res.getHeader('content-type') || ''),
                cacheControl: String(res.getHeader('cache-control') || ''),
                xContentTypeOptions: String(res.getHeader('x-content-type-options') || ''),
                buffer,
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
            if (chunk) {
                bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'));
            }
            const result = originalEnd(chunk, encoding, callback);
            finishResponse();
            return result;
        };

        res.on('finish', finishResponse);
        res.on('error', error => {
            if (!settled) {
                settled = true;
                reject(error);
            }
        });

        app.handle(req, res, error => {
            if (error && !settled) {
                settled = true;
                reject(error);
            }
        });

        if (payloadBuffer) {
            req.push(payloadBuffer);
        }
        req.push(null);
    });
}

async function createIsolatedApplication() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v148-spotlight-'));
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

        const staticCopies = [
            ['public', 'index.html'],
            ['public', 'sw.js'],
            ['public', 'css', 'fog-home-spotlight.css'],
            ['public', 'js', 'fog-home-spotlight.js']
        ];
        for (const parts of staticCopies) {
            await fsp.cp(path.join(repositoryRoot, ...parts), path.join(temporaryRoot, ...parts));
        }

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

async function createSessionCookie(isolated, { email, name, permissions, mobile = '09171234567', birthday = '2004-05-15' }) {
    const youth = await run(
        isolated.db,
        `INSERT INTO youth (name, age, email, mobile, birthday, qr_code) VALUES (?, ?, ?, ?, ?, ?)`,
        [name, 22, email, mobile, birthday, email]
    );
    const user = await run(
        isolated.db,
        `INSERT INTO users (username, permissions, youth_id, created_at) VALUES (?, ?, ?, datetime('now'))`,
        [email, JSON.stringify(permissions), youth.lastID]
    );
    await isolated.legalAcceptanceStore.acceptCurrentPolicies({
        userId: user.lastID,
        accepted: true
    });
    const sessionId = `v148-${user.lastID}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    isolated.sessionStore.set(sessionId, {
        userId: user.lastID,
        youthId: youth.lastID,
        username: email,
        createdAt: Date.now(),
        expiresAt: Date.now() + 600_000
    });
    return `koinonia_session=${sessionId}`;
}

function makeValidJpegBuffer(extraBytes = 32) {
    const header = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01]);
    const body = Buffer.alloc(extraBytes, 0x2A);
    const footer = Buffer.from([0xFF, 0xD9]);
    return Buffer.concat([header, body, footer]);
}

function makeValidPngBuffer() {
    const header = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
    const payload = Buffer.from('0000000d4948445200000001000000010802000000907753de', 'hex');
    return Buffer.concat([header, payload]);
}

function makeValidWebpBuffer() {
    const riff = Buffer.from('RIFF', 'ascii');
    const size = Buffer.from([0x18, 0x00, 0x00, 0x00]);
    const webp = Buffer.from('WEBP', 'ascii');
    const chunk = Buffer.from('VP8 0123456789abcdef', 'ascii');
    return Buffer.concat([riff, size, webp, chunk]);
}

function toDataUrl(mime, buffer) {
    return `data:${mime};base64,${buffer.toString('base64')}`;
}

test('v148 (1): Spotlight Curated Feed & Auto-Curation (GET /api/home/spotlight) — auth, priority merge, date windows, cap <= 8, zero PII & zero Base64', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const db = isolated.db;

        // Unauthenticated request rejected with 401
        const unauthRes = await isolated.request('/api/home/spotlight');
        assert.equal(unauthRes.status, 401, 'GET /api/home/spotlight must require authentication (401)');

        const memberCookie = await createSessionCookie(isolated, {
            email: 'member-v148@test.local',
            name: 'Ordinary Youth',
            mobile: '09998887777',
            birthday: '2005-11-22',
            permissions: ['access_events']
        });
        const leaderCookie = await createSessionCookie(isolated, {
            email: 'leader-v148@test.local',
            name: 'Events Leader',
            mobile: '09170001111',
            birthday: '1999-03-04',
            permissions: ['access_events', 'add_entries', 'edit_entries']
        });

        // Seed private journal entry to verify non-PII isolation
        await run(
            db,
            `INSERT INTO private_journals (youth_id, title, content, mood, created_at) VALUES (1, 'Secret Prayer', 'Very private journal text', 'Grateful', datetime('now'))`
        );

        // Seed Events:
        // - Ev1: upcoming event that will also be pinned (must NOT duplicate in upcoming section)
        // - Ev2: upcoming event with legacy Base64 poster -> served via /api/events/:id/media/poster (ZERO Base64 in JSON)
        // - Ev3: upcoming event with clean /uploads/... poster
        // - Ev4: past event with poster (must NOT appear in Upcoming Event posters) + 3 highlight photos (max 2 per event)
        // - Ev5: another past event with 2 highlight photos
        const jpegDataUrl = toDataUrl('image/jpeg', makeValidJpegBuffer(40));
        const ev1 = await run(
            db,
            `INSERT INTO events (name, event_date, time_start, venue, poster, roles_restricted_notes) VALUES (?, ?, ?, ?, ?, ?)`,
            ['Pinned Youth Camp', '2099-06-10', '09:00', 'Camp Highlands', '/uploads/event-photos/11111111-1111-1111-1111-111111111111.jpg', 'CONFIDENTIAL_STAFF_NOTE']
        );
        const ev2 = await run(
            db,
            `INSERT INTO events (name, event_date, time_start, venue, poster, roles_restricted_notes) VALUES (?, ?, ?, ?, ?, ?)`,
            ['Saturday GiG Worship', '2099-06-12', '16:00', 'FOG Ministry Center', jpegDataUrl, 'SECRET_LOGISTICS']
        );
        const ev3 = await run(
            db,
            `INSERT INTO events (name, event_date, time_start, venue, poster) VALUES (?, ?, ?, ?, ?)`,
            ['Torchbearer Night', '2099-06-20', '18:30', 'Main Hall', '/img/logo.png']
        );
        const ev4 = await run(
            db,
            `INSERT INTO events (name, event_date, time_start, venue, poster) VALUES (?, ?, ?, ?, ?)`,
            ['Last Month Revival', '2020-01-15', '17:00', 'Auditorium', '/img/logo.png']
        );
        const ev5 = await run(
            db,
            `INSERT INTO events (name, event_date, time_start, venue) VALUES (?, ?, ?, ?)`,
            ['Community Outreach Day', '2020-02-20', '08:00', 'Barangay Hall']
        );

        // Insert 3 photos for Ev4 (should be capped at 2 per event!) and 2 photos for Ev5, plus 1 invalid Base64 photo
        for (let i = 1; i <= 3; i += 1) {
            await run(
                db,
                `INSERT INTO event_photos (event_id, file_path, url, caption, mime_type, size_bytes, sort_order, uploaded_by)
                 VALUES (?, ?, ?, ?, 'image/jpeg', 1200, ?, 'leader-v148@test.local')`,
                [ev4.lastID, `/tmp/p4-${i}.jpg`, `/uploads/event-photos/44444444-4444-4444-4444-44444444444${i}.jpg`, `Revival shot ${i}`, i]
            );
        }
        for (let i = 1; i <= 2; i += 1) {
            await run(
                db,
                `INSERT INTO event_photos (event_id, file_path, url, caption, mime_type, size_bytes, sort_order, uploaded_by)
                 VALUES (?, ?, ?, ?, 'image/webp', 1100, ?, 'leader-v148@test.local')`,
                [ev5.lastID, `/tmp/p5-${i}.webp`, `/uploads/event-photos/55555555-5555-5555-5555-55555555555${i}.webp`, `Outreach shot ${i}`, i]
            );
        }
        await run(
            db,
            `INSERT INTO event_photos (event_id, file_path, url, caption, mime_type, size_bytes, sort_order, uploaded_by)
             VALUES (?, ?, ?, 'Legacy base64', 'image/jpeg', 120, 9, 'leader-v148@test.local')`,
            [ev5.lastID, '', jpegDataUrl]
        );

        // Insert pinned spotlights:
        // - 2 active & in-window (one targeting Ev1 so Ev1 shouldn't duplicate as upcoming event!)
        // - 1 inactive (must be excluded)
        // - 1 future starts_at (must be excluded)
        // - 1 expired ends_at (must be excluded)
        await run(
            db,
            `INSERT INTO home_spotlights (title, subtitle, badge, image_url, target_type, target_value, sort_order, is_active, starts_at, ends_at, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            ['Register for Youth Camp', 'Early bird open now', 'Registration Open', '', 'event', String(ev1.lastID), 1, 1, '2020-01-01', '2099-12-31', 'leader-v148@test.local']
        );
        await run(
            db,
            `INSERT INTO home_spotlights (title, subtitle, badge, image_url, target_type, target_value, sort_order, is_active, starts_at, ends_at, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            ['Explore Faith Quest', 'Daily scripture challenges', 'Featured', '', 'tab', 'arcade', 2, 1, '', '', 'leader-v148@test.local']
        );
        await run(
            db,
            `INSERT INTO home_spotlights (title, subtitle, badge, target_type, target_value, sort_order, is_active)
             VALUES ('Hidden Draft', 'Not ready', 'Featured', 'none', '', 0, 0)`
        );
        await run(
            db,
            `INSERT INTO home_spotlights (title, subtitle, badge, target_type, target_value, sort_order, is_active, starts_at)
             VALUES ('Future Promo', 'Starts in 2099', 'Featured', 'none', '', 0, 1, '2099-12-25')`
        );
        await run(
            db,
            `INSERT INTO home_spotlights (title, subtitle, badge, target_type, target_value, sort_order, is_active, ends_at)
             VALUES ('Expired Promo', 'Ended in 2020', 'Featured', 'none', '', 0, 1, '2020-01-01')`
        );

        const memberFeed = await isolated.request('/api/home/spotlight', { cookie: memberCookie });
        assert.equal(memberFeed.status, 200);
        assert.equal(memberFeed.json.canManage, false, 'Ordinary member must have canManage=false');
        assert.equal(memberFeed.json.total, memberFeed.json.slides.length);
        assert.ok(memberFeed.json.slides.length <= 8, 'Carousel feed must be capped at <= 8 slides');

        const slides = memberFeed.json.slides;
        // First 2 slides are active in-window pinned spotlights in sort_order
        assert.equal(slides[0].source, 'pinned');
        assert.equal(slides[0].title, 'Register for Youth Camp');
        assert.equal(slides[0].target_type, 'event');
        assert.equal(slides[0].target_value, String(ev1.lastID));
        assert.equal(slides[1].source, 'pinned');
        assert.equal(slides[1].title, 'Explore Faith Quest');
        assert.equal(slides[1].target_type, 'tab');
        assert.equal(slides[1].target_value, 'arcade');

        // Excluded inactive, future, expired pinned spotlights
        assert.equal(slides.some(s => s.title === 'Hidden Draft'), false);
        assert.equal(slides.some(s => s.title === 'Future Promo'), false);
        assert.equal(slides.some(s => s.title === 'Expired Promo'), false);

        // Upcoming event posters: Ev1 excluded (already pinned), Ev2 & Ev3 included soonest-first
        const upcomingSlides = slides.filter(s => s.source === 'upcoming_event');
        assert.equal(upcomingSlides.length, 2, 'Upcoming event posters must exclude pinned event and past events');
        assert.equal(upcomingSlides[0].title, 'Saturday GiG Worship');
        assert.equal(upcomingSlides[0].badge, 'Upcoming Event');
        assert.equal(upcomingSlides[0].image_url, `/api/events/${ev2.lastID}/media/poster`);
        assert.equal(upcomingSlides[1].title, 'Torchbearer Night');
        assert.equal(upcomingSlides[1].image_url, '/img/logo.png');

        // Event Highlights: max 2 per event (Ev4 has 3 photos -> max 2, Ev5 has 2 valid photos -> 2)
        const highlightSlides = slides.filter(s => s.source === 'event_highlight');
        assert.equal(highlightSlides.length, 4, 'Highlights fill remaining slots up to 8 total with max 2 per event');
        const ev4Highlights = highlightSlides.filter(s => s.event_id === ev4.lastID);
        assert.equal(ev4Highlights.length, 2, 'At most 2 highlight photos per single event');
        assert.equal(slides.length, 8, 'Merged feed reaches 8 total slides cleanly');

        // Zero raw Base64 bloat & zero PII leakage
        const rawJson = JSON.stringify(memberFeed.json);
        assert.equal(rawJson.includes('data:image/'), false, 'Feed must NEVER return raw Base64 data URLs');
        assert.equal(rawJson.includes('09998887777'), false, 'Feed must NEVER leak member phone');
        assert.equal(rawJson.includes('member-v148@test.local'), false, 'Feed must NEVER leak member email');
        assert.equal(rawJson.includes('leader-v148@test.local'), false, 'Feed must NEVER leak uploader/creator email');
        assert.equal(rawJson.includes('2005-11-22'), false, 'Feed must NEVER leak member birthday');
        assert.equal(rawJson.includes('Very private journal text'), false, 'Feed must NEVER leak private journals');
        assert.equal(rawJson.includes('CONFIDENTIAL_STAFF_NOTE'), false, 'Feed must NEVER leak restricted event notes');

        // Leader sees canManage = true
        const leaderFeed = await isolated.request('/api/home/spotlight', { cookie: leaderCookie });
        assert.equal(leaderFeed.status, 200);
        assert.equal(leaderFeed.json.canManage, true, 'Authorized leader must have canManage=true');
    } finally {
        await isolated.close();
    }
});

test('v148 (2): Admin Spotlight CRUD, Magic-Byte Validation, Safe Target Whitelist, Immutable Serving & Disk Cleanup', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const memberCookie = await createSessionCookie(isolated, {
            email: 'regular-v148@test.local',
            name: 'Regular Member',
            permissions: ['access_events']
        });
        const leaderCookie = await createSessionCookie(isolated, {
            email: 'admin-v148@test.local',
            name: 'Spotlight Admin',
            permissions: ['access_events', 'add_entries', 'edit_entries']
        });

        // Ordinary member receives 403 on all management routes
        const mManage = await isolated.request('/api/home/spotlights/manage', { cookie: memberCookie });
        assert.equal(mManage.status, 403);
        const mPost = await isolated.request('/api/home/spotlights', {
            method: 'POST',
            cookie: memberCookie,
            body: { title: 'Unauthorized Banner' }
        });
        assert.equal(mPost.status, 403);
        const mPut = await isolated.request('/api/home/spotlights/1', {
            method: 'PUT',
            cookie: memberCookie,
            body: { title: 'Unauthorized Edit' }
        });
        assert.equal(mPut.status, 403);
        const mDel = await isolated.request('/api/home/spotlights/1', {
            method: 'DELETE',
            cookie: memberCookie
        });
        assert.equal(mDel.status, 403);

        // Reject unsafe targets (open redirects / XSS schemes) with HTTP 400
        const unsafePayloads = [
            { title: 'XSS Path', target_type: 'path', target_value: 'javascript:alert(1)' },
            { title: 'External HTTPS', target_type: 'path', target_value: 'https://evil.example/phish' },
            { title: 'Protocol-Relative', target_type: 'path', target_value: '//evil.example/phish' },
            { title: 'Data URI Path', target_type: 'path', target_value: 'data:text/html,<script>alert(1)</script>' },
            { title: 'Unknown Target Type', target_type: 'url', target_value: 'https://evil.example' },
            { title: 'Disallowed Tab', target_type: 'tab', target_value: 'permissions' },
            { title: 'Invalid Event ID', target_type: 'event', target_value: 'abc' },
            { title: 'Inverted Date Window', title_ok: true, target_type: 'none', starts_at: '2026-12-30', ends_at: '2026-12-01' }
        ];
        for (const payload of unsafePayloads) {
            const badRes = await isolated.request('/api/home/spotlights', {
                method: 'POST',
                cookie: leaderCookie,
                body: payload
            });
            assert.equal(badRes.status, 400, `Unsafe/invalid payload "${payload.title}" must be rejected with HTTP 400`);
        }

        // Reject invalid magic bytes (spoofed text pretending to be PNG / SVG / oversized > 1.5 MB)
        const fakePng = toDataUrl('image/png', Buffer.from('not really a png file!', 'utf8'));
        const badMagicRes = await isolated.request('/api/home/spotlights', {
            method: 'POST',
            cookie: leaderCookie,
            body: { title: 'Spoofed Image', image_data: fakePng, image_filename: 'evil.png' }
        });
        assert.equal(badMagicRes.status, 400, 'Spoofed magic bytes must be rejected with HTTP 400');

        const svgData = toDataUrl('image/svg+xml', Buffer.from('<svg onload="alert(1)"></svg>', 'utf8'));
        const badSvgRes = await isolated.request('/api/home/spotlights', {
            method: 'POST',
            cookie: leaderCookie,
            body: { title: 'SVG Attempt', image_data: svgData, image_filename: 'banner.svg' }
        });
        assert.equal(badSvgRes.status, 400, 'SVG uploads must be rejected with HTTP 400');

        const oversizedJpeg = toDataUrl('image/jpeg', makeValidJpegBuffer(1_600_000));
        const oversizedRes = await isolated.request('/api/home/spotlights', {
            method: 'POST',
            cookie: leaderCookie,
            body: { title: 'Huge Banner', image_data: oversizedJpeg, image_filename: 'huge.jpg' }
        });
        assert.equal(oversizedRes.status, 400, 'Images > 1.5 MB must be rejected with HTTP 400');

        // Authorized leader creates spotlight with valid compressed WebP upload + safe internal path
        const webpData = toDataUrl('image/webp', makeValidWebpBuffer());
        const createRes = await isolated.request('/api/home/spotlights', {
            method: 'POST',
            cookie: leaderCookie,
            body: {
                title: 'Welcome to FOG Portal',
                subtitle: 'Check out our updated FAQ guide',
                badge: 'Announcement',
                target_type: 'path',
                target_value: '/faq/',
                sort_order: 1,
                image_data: webpData,
                image_filename: 'welcome.webp'
            }
        });
        assert.equal(createRes.status, 201, `Create spotlight failed: ${createRes.text}`);
        const created = createRes.json.spotlight;
        assert.ok(created.id > 0);
        assert.match(
            created.image_url,
            /^\/uploads\/spotlight-images\/[0-9a-f-]{36}\.webp$/i,
            'Uploaded spotlight image must use random UUID filename under /uploads/spotlight-images/'
        );
        assert.equal(Object.hasOwn(created, 'file_path'), false, 'Serialized response must never expose server file_path');

        // Verify disk file exists & SQLite does not store Base64
        const dbRow = await get(isolated.db, `SELECT image_url, file_path FROM home_spotlights WHERE id = ?`, [created.id]);
        assert.ok(dbRow && dbRow.file_path && fs.existsSync(dbRow.file_path), 'Spotlight image must exist on disk');
        assert.equal(dbRow.image_url.startsWith('data:'), false, 'SQLite must NEVER store Base64 image blobs');
        const originalDiskPath = dbRow.file_path;

        // Verify immutable image serving + nosniff + path traversal blocked
        const imgRes = await isolated.request(created.image_url);
        assert.equal(imgRes.status, 200);
        assert.equal(imgRes.contentType, 'image/webp');
        assert.match(imgRes.cacheControl, /public,\s*max-age=31536000,\s*immutable/i);
        assert.equal(imgRes.xContentTypeOptions, 'nosniff');

        const traversalRes = await isolated.request('/uploads/spotlight-images/..%2F..%2Fserver.js');
        assert.equal(traversalRes.status, 404, 'Path traversal attempts must return 404');

        // Verify GET /api/home/spotlights/manage returns created spotlight
        const manageRes = await isolated.request('/api/home/spotlights/manage', { cookie: leaderCookie });
        assert.equal(manageRes.status, 200);
        assert.equal(manageRes.json.spotlights.length, 1);
        assert.equal(manageRes.json.spotlights[0].id, created.id);

        // Update spotlight: toggle inactive + replace image with PNG -> old WebP file unlinked cleanly
        const pngData = toDataUrl('image/png', makeValidPngBuffer());
        const updateRes = await isolated.request(`/api/home/spotlights/${created.id}`, {
            method: 'PUT',
            cookie: leaderCookie,
            body: {
                title: 'Updated Welcome Banner',
                is_active: false,
                target_type: 'tab',
                target_value: 'events',
                image_data: pngData,
                image_filename: 'updated.png'
            }
        });
        assert.equal(updateRes.status, 200);
        assert.equal(updateRes.json.spotlight.title, 'Updated Welcome Banner');
        assert.equal(updateRes.json.spotlight.is_active, false);
        assert.equal(updateRes.json.spotlight.target_type, 'tab');
        assert.equal(updateRes.json.spotlight.target_value, 'events');
        assert.match(updateRes.json.spotlight.image_url, /\.png$/i);

        const updatedDbRow = await get(isolated.db, `SELECT file_path FROM home_spotlights WHERE id = ?`, [created.id]);
        assert.equal(fs.existsSync(originalDiskPath), false, 'Replacing spotlight image must cleanly unlink old disk file');
        assert.ok(fs.existsSync(updatedDbRow.file_path), 'New spotlight image must exist on disk');
        const replacedDiskPath = updatedDbRow.file_path;

        // Delete spotlight -> DB row deleted & disk file cleanly unlinked
        const delRes = await isolated.request(`/api/home/spotlights/${created.id}`, {
            method: 'DELETE',
            cookie: leaderCookie
        });
        assert.equal(delRes.status, 200);
        assert.equal(delRes.json.deleted, true);
        assert.equal(fs.existsSync(replacedDiskPath), false, 'Deleting spotlight must cleanly unlink its disk image');

        const repeatDel = await isolated.request(`/api/home/spotlights/${created.id}`, {
            method: 'DELETE',
            cookie: leaderCookie
        });
        assert.equal(repeatDel.status, 404, 'Deleting missing spotlight must return 404');
    } finally {
        await isolated.close();
    }
});

test('v148 (3): Frontend Carousel Placement, Zero-Flicker Signature Diff, Auto-Advance Pause, Safe CTA & XSS Contract', async () => {
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const css = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-home-spotlight.css'), 'utf8');
    const js = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-home-spotlight.js'), 'utf8');

    // 1. Placement inside #pulseDashboardTab: strictly AFTER Welcome Card, strictly BEFORE Daily Manna
    const homeStart = html.indexOf('<div id="pulseDashboardTab"');
    const homeEnd = html.indexOf('<div id="profileTab"', homeStart);
    assert.ok(homeStart >= 0 && homeEnd > homeStart, '#pulseDashboardTab must exist');
    const homeSlice = html.slice(homeStart, homeEnd);

    const heroIdx = homeSlice.indexOf('id="fogHomeHeroZone"');
    const greetingIdx = homeSlice.indexOf('id="journeyHomeGreeting"');
    const spotlightIdx = homeSlice.indexOf('id="fogHomeSpotlightZone"');
    const mannaIdx = homeSlice.indexOf('id="fogHomeDailyManna"');
    const upNextIdx = homeSlice.indexOf('id="fogHomeUpNextZone"');
    const rhythmIdx = homeSlice.indexOf('id="fogHomeRhythmZone"');
    const communityIdx = homeSlice.indexOf('id="fogHomeCommunityZone"');

    assert.ok(heroIdx > 0 && greetingIdx > heroIdx, 'Welcome card must exist first');
    assert.ok(spotlightIdx > greetingIdx, '#fogHomeSpotlightZone must sit strictly below Welcome Card');
    assert.ok(mannaIdx > spotlightIdx, '#fogHomeSpotlightZone must sit strictly above Daily Manna');
    assert.ok(
        mannaIdx < upNextIdx && upNextIdx < rhythmIdx && rhythmIdx < communityIdx,
        'Home order underneath Spotlight must preserve Daily Manna -> Up Next -> My Daily Rhythm -> Community'
    );

    // Zero duplicate IDs & zero inline event handlers in #pulseDashboardTab and #spotlightManagerModal
    const homeIds = [...homeSlice.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(homeIds).size, homeIds.length, '#pulseDashboardTab must have zero duplicate IDs');
    assert.equal(/\bon(click|input|submit|change)\s*=/i.test(homeSlice), false, '#pulseDashboardTab must have zero inline handlers');

    const modalStart = html.indexOf('id="spotlightManagerModal"');
    const footerStart = html.indexOf('<footer id="globalLegalFooter"', modalStart);
    assert.ok(modalStart > 0 && footerStart > modalStart, '#spotlightManagerModal must exist before footer');
    const modalSlice = html.slice(modalStart, footerStart);
    assert.equal(/\bon(click|input|submit|change)\s*=/i.test(modalSlice), false, '#spotlightManagerModal must have zero inline handlers');

    // 2. CSS contract: scroll-snap, v129 scroll-safe modal geometry, reduced-motion support
    assert.match(css, /scroll-snap-type:\s*x\s+mandatory/i);
    assert.match(css, /scroll-snap-align:\s*start/i);
    assert.ok(css.includes('92dvh'), 'fog-home-spotlight.css must preserve v129 92dvh scroll-safe modal geometry');
    assert.ok(css.includes('min-height: 0'), 'fog-home-spotlight.css must include min-height: 0 for modal scroll body');
    assert.ok(css.includes('-webkit-overflow-scrolling: touch'));
    assert.ok(css.includes('overscroll-behavior: contain'));
    assert.ok(css.includes('touch-action: pan-y'));
    assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/i);

    // 3. JS source contract: signature diff, escapeHtml, zero inline dynamic handlers, lazy loading, FogEventMedia reuse
    assert.ok(js.includes('dataset.spotlightSignature'), 'fog-home-spotlight.js must use dataset.spotlightSignature diffing');
    assert.ok(js.includes('function escapeHtml('), 'fog-home-spotlight.js must define escapeHtml()');
    assert.equal(/\bon(click|input|submit|change)\s*=/i.test(js), false, 'fog-home-spotlight.js must contain ZERO inline dynamic event handlers');
    assert.ok(js.includes('prefers-reduced-motion: reduce'), 'fog-home-spotlight.js must respect prefers-reduced-motion');
    assert.ok(js.includes('visibilityState'), 'fog-home-spotlight.js must pause auto-advance when tab is hidden');
    assert.ok(js.includes("loading=\"${loadingAttr}\"") && js.includes("'lazy'") && js.includes("'eager'"), 'Secondary slides must use loading="lazy" and slide 0 eager');
    assert.ok(js.includes('FogEventMedia.compressImageFile'), 'Manager upload must reuse window.FogEventMedia.compressImageFile');

    // 4. Behavioral VM execution test: XSS escaping, zero-flicker signature diff, auto-advance guards, safe CTA routing
    let innerHtmlWrites = 0;
    let hostHtml = '';
    const hostEl = {
        dataset: {},
        get innerHTML() { return hostHtml; },
        set innerHTML(val) {
            innerHtmlWrites += 1;
            hostHtml = String(val);
        }
    };
    const zoneEl = { hidden: true };
    const manageBtnEl = { hidden: true };
    const trackEl = {
        dataset: {},
        clientWidth: 360,
        scrollLeft: 0,
        scrollTo({ left }) { this.scrollLeft = left; },
        addEventListener() {}
    };

    const bodyClasses = new Set(['fog-home-active']);
    let reducedMotion = false;
    const switchedTabs = [];
    const openedEventIds = [];
    const assignedPaths = [];

    const fakeDoc = {
        readyState: 'complete',
        hidden: false,
        visibilityState: 'visible',
        body: {
            style: {},
            classList: {
                contains: cls => bodyClasses.has(cls),
                add: cls => bodyClasses.add(cls),
                remove: cls => bodyClasses.delete(cls)
            }
        },
        getElementById(id) {
            if (id === 'fogHomeSpotlightZone') return zoneEl;
            if (id === 'fogHomeSpotlightHost') return hostEl;
            if (id === 'fogHomeSpotlightManageBtn') return manageBtnEl;
            if (id === 'fogHomeSpotlightTrack') return trackEl;
            return null;
        },
        querySelectorAll() { return []; },
        querySelector() { return null; },
        addEventListener() {}
    };

    const sandbox = {
        document: fakeDoc,
        koinoniaAuthStatus: 'authenticated',
        currentMember: { id: 7, name: 'Test Youth' },
        authReady: Promise.resolve(),
        matchMedia: () => ({ matches: reducedMotion }),
        switchTab: tabId => switchedTabs.push(tabId),
        openEventDetails: eventId => openedEventIds.push(eventId),
        location: { assign: p => assignedPaths.push(p) },
        setTimeout: fn => { fn(); return 1; },
        clearTimeout() {},
        setInterval: () => 42,
        clearInterval() {},
        Promise,
        JSON,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Math,
        console
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;

    vm.runInNewContext(js, sandbox, { filename: 'fog-home-spotlight.js' });
    const Spotlight = sandbox.FogHomeSpotlight;
    assert.ok(Spotlight, 'FogHomeSpotlight must attach to window');

    // Empty slides + non-manager -> stays hidden (zero empty space)
    Spotlight.renderSpotlightCarousel([], false);
    assert.equal(zoneEl.hidden, true, 'Empty spotlight zone must remain hidden for ordinary members');

    // Empty slides + manager -> shows unobtrusive Add Spotlight prompt
    Spotlight.renderSpotlightCarousel([], true);
    assert.equal(zoneEl.hidden, false, 'Empty spotlight zone shows Add Spotlight prompt for managers');
    assert.ok(hostHtml.includes('Feature an announcement or event banner'));

    // Render slides with XSS title/badge + 2 slides (slide 0 eager, slide 1 lazy)
    const testSlides = [
        {
            id: 'pinned-1',
            source: 'pinned',
            title: '<img src=x onerror="alert(1)"> Revival',
            subtitle: 'Saturday <b>4PM</b>',
            badge: 'Featured',
            image_url: '/uploads/spotlight-images/11111111-1111-1111-1111-111111111111.webp',
            target_type: 'event',
            target_value: '42',
            cta_label: 'View Event'
        },
        {
            id: 'highlight-2',
            source: 'event_highlight',
            title: 'Worship Night Highlights',
            subtitle: 'Dec 12, 2026 · FOG Ministry Center',
            badge: 'Event Highlight',
            image_url: '/uploads/event-photos/22222222-2222-2222-2222-222222222222.jpg',
            target_type: 'tab',
            target_value: 'prayer',
            cta_label: 'Explore'
        }
    ];

    const writesBefore = innerHtmlWrites;
    const firstRenderChanged = Spotlight.renderSpotlightCarousel(testSlides, false);
    assert.equal(firstRenderChanged, true);
    assert.equal(innerHtmlWrites, writesBefore + 1);
    assert.ok(hostHtml.includes('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;'), 'Dynamic title must be HTML-escaped');
    assert.equal(hostHtml.includes('<img src=x'), false, 'Raw XSS tag must never be injected');
    assert.ok(hostHtml.includes('loading="eager"'), 'Slide 0 must use loading="eager"');
    assert.ok(hostHtml.includes('loading="lazy"'), 'Slide 1+ must use loading="lazy"');

    // Signature-diff zero-flicker check: rendering identical payload performs ZERO DOM rewrites
    const secondRenderChanged = Spotlight.renderSpotlightCarousel(testSlides, false);
    assert.equal(secondRenderChanged, false, 'Unchanged slides must short-circuit via dataset.spotlightSignature');
    assert.equal(innerHtmlWrites, writesBefore + 1, 'Unchanged slides must perform ZERO innerHTML writes');

    // Auto-advance guard checks
    assert.equal(Spotlight.shouldAutoAdvance(), true, 'Auto-advance allowed when visible on Home with >1 slides');
    reducedMotion = true;
    assert.equal(Spotlight.shouldAutoAdvance(), false, 'Auto-advance pauses under prefers-reduced-motion');
    reducedMotion = false;
    fakeDoc.hidden = true;
    fakeDoc.visibilityState = 'hidden';
    assert.equal(Spotlight.shouldAutoAdvance(), false, 'Auto-advance pauses when tab is hidden');
    fakeDoc.hidden = false;
    fakeDoc.visibilityState = 'visible';
    bodyClasses.delete('fog-home-active');
    assert.equal(Spotlight.shouldAutoAdvance(), false, 'Auto-advance pauses when user leaves Home tab');
    bodyClasses.add('fog-home-active');
    assert.equal(Spotlight.shouldAutoAdvance(), true);

    // Safe click-through execution checks
    assert.equal(Spotlight.executeSlideTarget(testSlides[0]), true);
    assert.deepEqual(switchedTabs.slice(-1), ['eventsTab']);
    assert.deepEqual(openedEventIds.slice(-1), [42]);

    assert.equal(Spotlight.executeSlideTarget({ target_type: 'path', target_value: '/faq/' }), true);
    assert.deepEqual(assignedPaths, ['/faq/']);

    // Unsafe click-through targets are strictly rejected client-side too
    assert.equal(Spotlight.executeSlideTarget({ target_type: 'path', target_value: 'javascript:alert(1)' }), false);
    assert.equal(Spotlight.executeSlideTarget({ target_type: 'path', target_value: 'https://evil.example' }), false);
    assert.equal(Spotlight.executeSlideTarget({ target_type: 'path', target_value: '//evil.example' }), false);
    assert.equal(assignedPaths.length, 1, 'Unsafe targets must never navigate');

    Spotlight.stopAutoAdvance();
});

test('v148 (4): fog-portal-v166 Cache-Busting Contract & Static Assets HTTP 200', async () => {
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');

    assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v166'"), 'public/sw.js must bump CACHE_NAME to fog-portal-v166');
    assert.ok(sw.includes("'/css/fog-home-spotlight.css?v=148'"), 'public/sw.js must precache /css/fog-home-spotlight.css?v=148');
    assert.ok(sw.includes("'/js/fog-home-spotlight.js?v=158'"), 'public/sw.js must precache /js/fog-home-spotlight.js?v=158');

    assert.ok(html.includes('fog_sw_reloaded_v166'), 'public/index.html must bump reload guard to fog_sw_reloaded_v166');
    assert.ok(html.includes('/css/fog-home-spotlight.css?v=148'), 'public/index.html must link /css/fog-home-spotlight.css?v=148');
    assert.ok(html.includes('/js/fog-home-spotlight.js?v=158'), 'public/index.html must load /js/fog-home-spotlight.js?v=158');

    const isolated = await createIsolatedApplication();
    try {
        const cssRes = await isolated.request('/css/fog-home-spotlight.css');
        assert.equal(cssRes.status, 200);
        assert.match(cssRes.contentType, /text\/css/i);

        const jsRes = await isolated.request('/js/fog-home-spotlight.js');
        assert.equal(jsRes.status, 200);
        assert.match(jsRes.contentType, /javascript/i);
    } finally {
        await isolated.close();
    }
});
