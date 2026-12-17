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

function all(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => {
            if (error) return reject(error);
            resolve(rows || []);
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

function dispatchExpressRequest(app, pathname, { method = 'GET', cookie, body, rawBody, headers = {} } = {}) {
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
        if (Buffer.isBuffer(rawBody)) {
            payloadBuffer = rawBody;
            req.headers['content-length'] = String(payloadBuffer.length);
        } else if (body !== undefined) {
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
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v147-media-'));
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
            path.join(repositoryRoot, 'public', 'index.html'),
            path.join(temporaryRoot, 'public', 'index.html')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'sw.js'),
            path.join(temporaryRoot, 'public', 'sw.js')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'css', 'fog-event-details.css'),
            path.join(temporaryRoot, 'public', 'css', 'fog-event-details.css')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'js', 'fog-event-media.js'),
            path.join(temporaryRoot, 'public', 'js', 'fog-event-media.js')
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

async function createSessionCookie(isolated, { email, name, permissions }) {
    const youth = await run(
        isolated.db,
        `INSERT INTO youth (name, age, email, qr_code) VALUES (?, ?, ?, ?)`,
        [name, 22, email, email]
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
    const sessionId = `v147-${user.lastID}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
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

function buildMultipartPayload({ boundary, fieldName = 'photo', filename, contentType, fileBuffer, caption }) {
    const chunks = [];
    if (caption !== undefined) {
        chunks.push(
            Buffer.from(
                `--${boundary}\r\nContent-Disposition: form-data; name="caption"\r\n\r\n${caption}\r\n`,
                'utf8'
            )
        );
    }
    chunks.push(
        Buffer.from(
            `--${boundary}\r\nContent-Disposition: form-data; name="${fieldName}"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`,
            'utf8'
        )
    );
    chunks.push(fileBuffer);
    chunks.push(Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8'));
    return Buffer.concat(chunks);
}

test('v147 (1): Event Photos API, Max-5 Cap, Magic-Byte Validation, RBAC & Cascade Disk Cleanup', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const db = isolated.db;
        const memberCookie = await createSessionCookie(isolated, {
            email: 'member-v147@test.local',
            name: 'Ordinary Member',
            permissions: ['access_events']
        });
        const leaderCookie = await createSessionCookie(isolated, {
            email: 'leader-v147@test.local',
            name: 'Event Leader',
            permissions: ['access_events', 'add_entries', 'edit_entries', 'delete_entries']
        });

        const evRes = await isolated.request('/api/events', {
            method: 'POST',
            cookie: leaderCookie,
            body: {
                name: 'Saturday GiG Highlight Night',
                event_date: '2026-11-14',
                time_start: '16:00',
                venue: 'FOG Ministry Center',
                additional_info: 'Worship and fellowship night'
            }
        });
        assert.equal(evRes.status, 200);
        const eventId = evRes.json.id;
        assert.ok(eventId > 0);

        const validJpegDataUrl = `data:image/jpeg;base64,${makeValidJpegBuffer().toString('base64')}`;

        // 1. Unauthenticated requests -> 401
        const unauthGet = await isolated.request(`/api/events/${eventId}/photos`);
        assert.equal(unauthGet.status, 401);
        const unauthPost = await isolated.request(`/api/events/${eventId}/photos`, {
            method: 'POST',
            body: { dataUrl: validJpegDataUrl, filename: 'pic.jpg' }
        });
        assert.equal(unauthPost.status, 401);
        const unauthDel = await isolated.request(`/api/events/${eventId}/photos/1`, { method: 'DELETE' });
        assert.equal(unauthDel.status, 401);

        // 2. Ordinary member can GET (200) but gets 403 on POST/DELETE
        const memberGet = await isolated.request(`/api/events/${eventId}/photos`, { cookie: memberCookie });
        assert.equal(memberGet.status, 200);
        assert.deepEqual(memberGet.json.photos, []);
        assert.equal(memberGet.json.max, 5);

        const memberPost = await isolated.request(`/api/events/${eventId}/photos`, {
            method: 'POST',
            cookie: memberCookie,
            body: { dataUrl: validJpegDataUrl, filename: 'pic.jpg' }
        });
        assert.equal(memberPost.status, 403);

        const memberDel = await isolated.request(`/api/events/${eventId}/photos/1`, {
            method: 'DELETE',
            cookie: memberCookie
        });
        assert.equal(memberDel.status, 403);

        // 3. Invalid magic bytes / SVG / script / oversized payload -> 400
        const svgPayload = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'utf8');
        const badSvgRes = await isolated.request(`/api/events/${eventId}/photos`, {
            method: 'POST',
            cookie: leaderCookie,
            body: {
                dataUrl: `data:image/svg+xml;base64,${svgPayload.toString('base64')}`,
                filename: 'xss.svg'
            }
        });
        assert.equal(badSvgRes.status, 400, 'SVG uploads must be rejected with 400');

        const spoofedJpegRes = await isolated.request(`/api/events/${eventId}/photos`, {
            method: 'POST',
            cookie: leaderCookie,
            body: {
                dataUrl: `data:image/jpeg;base64,${svgPayload.toString('base64')}`,
                filename: 'fake.jpg'
            }
        });
        assert.equal(spoofedJpegRes.status, 400, 'Spoofed JPEG magic bytes must be rejected with 400');

        const oversizedBuf = makeValidJpegBuffer(Math.floor(1.6 * 1024 * 1024));
        const oversizedRes = await isolated.request(`/api/events/${eventId}/photos`, {
            method: 'POST',
            cookie: leaderCookie,
            body: {
                dataUrl: `data:image/jpeg;base64,${oversizedBuf.toString('base64')}`,
                filename: 'huge.jpg'
            }
        });
        assert.equal(oversizedRes.status, 400, 'Payloads > 1.5 MB must be rejected with 400');

        // 4. Upload 5 valid compressed photos (JPEG, PNG, WebP across multipart + JSON)
        const uploadedPhotos = [];
        const samples = [
            { mode: 'multipart', buf: makeValidWebpBuffer(), mime: 'image/webp', filename: 'highlight1.webp', caption: 'Opening Worship' },
            { mode: 'multipart', buf: makeValidJpegBuffer(64), mime: 'image/jpeg', filename: 'highlight2.jpg', caption: 'Small Group' },
            { mode: 'json', buf: makeValidPngBuffer(), mime: 'image/png', filename: 'highlight3.png', caption: 'Fellowship' },
            { mode: 'multipart', buf: makeValidWebpBuffer(), mime: 'image/webp', filename: 'highlight4.webp', caption: 'Prayer Time' },
            { mode: 'json', buf: makeValidJpegBuffer(48), mime: 'image/jpeg', filename: 'highlight5.jpg', caption: 'Group Photo' }
        ];

        for (let i = 0; i < samples.length; i++) {
            const sample = samples[i];
            let res;
            if (sample.mode === 'multipart') {
                const boundary = `----FogTestBoundary${i}`;
                const rawBody = buildMultipartPayload({
                    boundary,
                    filename: sample.filename,
                    contentType: sample.mime,
                    fileBuffer: sample.buf,
                    caption: sample.caption
                });
                res = await isolated.request(`/api/events/${eventId}/photos`, {
                    method: 'POST',
                    cookie: leaderCookie,
                    rawBody,
                    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` }
                });
            } else {
                res = await isolated.request(`/api/events/${eventId}/photos`, {
                    method: 'POST',
                    cookie: leaderCookie,
                    body: {
                        dataUrl: `data:${sample.mime};base64,${sample.buf.toString('base64')}`,
                        filename: sample.filename,
                        caption: sample.caption
                    }
                });
            }
            assert.equal(res.status, 201, `Photo #${i + 1} upload must succeed with 201`);
            assert.equal(res.json.count, i + 1);
            assert.equal(res.json.max, 5);
            assert.match(res.json.photo.url, /^\/uploads\/event-photos\/[0-9a-f-]{36}\.(jpg|png|webp)$/i);
            assert.equal(res.json.photo.caption, sample.caption);
            uploadedPhotos.push(res.json.photo);
        }

        // 5. 6th photo rejected with HTTP 400
        const sixthRes = await isolated.request(`/api/events/${eventId}/photos`, {
            method: 'POST',
            cookie: leaderCookie,
            body: { dataUrl: validJpegDataUrl, filename: 'overflow6.jpg' }
        });
        assert.equal(sixthRes.status, 400, '6th photo must be rejected server-side with 400');
        assert.match(sixthRes.json.error, /5/);

        // 6. GET /api/events stays lean: ZERO Base64 blobs, ZERO embedded gallery arrays
        const listEventsRes = await isolated.request('/api/events', { cookie: memberCookie });
        assert.equal(listEventsRes.status, 200);
        assert.equal(listEventsRes.text.includes('data:image/'), false, 'GET /api/events must NEVER contain Base64');
        const listedEv = listEventsRes.json.find(ev => Number(ev.id) === Number(eventId));
        assert.ok(listedEv);
        assert.equal('photos' in listedEv, false, 'GET /api/events must NEVER embed photos arrays');
        assert.equal('event_photos' in listedEv, false, 'GET /api/events must NEVER embed event_photos');

        // 7. Served photo URL returns 200 with immutable Cache-Control & nosniff; path traversal -> 404
        const servedRes = await isolated.request(uploadedPhotos[0].url);
        assert.equal(servedRes.status, 200);
        assert.equal(servedRes.contentType, 'image/webp');
        assert.match(servedRes.cacheControl, /public/i);
        assert.match(servedRes.cacheControl, /max-age=31536000/i);
        assert.match(servedRes.cacheControl, /immutable/i);
        assert.equal(servedRes.xContentTypeOptions.toLowerCase(), 'nosniff');
        assert.deepEqual(servedRes.buffer, samples[0].buf);

        const traversalRes = await isolated.request('/uploads/event-photos/..%2Fserver.js');
        assert.equal(traversalRes.status, 404);

        // Record disk paths from DB before deletion checks
        const dbRows = await all(db, `SELECT id, file_path FROM event_photos WHERE event_id = ? ORDER BY id ASC`, [eventId]);
        assert.equal(dbRows.length, 5);
        for (const row of dbRows) {
            assert.ok(fs.existsSync(row.file_path), `Uploaded photo file must exist on disk: ${row.file_path}`);
        }

        // 8. DELETE individual photo removes DB row AND disk file
        const firstRow = dbRows[0];
        const delPhotoRes = await isolated.request(`/api/events/${eventId}/photos/${firstRow.id}`, {
            method: 'DELETE',
            cookie: leaderCookie
        });
        assert.equal(delPhotoRes.status, 200);
        assert.equal(delPhotoRes.json.deleted, true);
        assert.equal(delPhotoRes.json.count, 4);
        assert.equal(fs.existsSync(firstRow.file_path), false, 'Deleted photo disk file must be unlinked');

        // 9. DELETE parent event under PRAGMA foreign_keys = ON cascades remaining 4 DB rows AND unlinks all 4 disk files
        const fkPragma = await get(db, 'PRAGMA foreign_keys;');
        assert.equal(Number(fkPragma.foreign_keys), 1, 'PRAGMA foreign_keys must be ON');

        const delEventRes = await isolated.request(`/api/events/${eventId}`, {
            method: 'DELETE',
            cookie: leaderCookie
        });
        assert.equal(delEventRes.status, 200);
        assert.equal(delEventRes.json.deleted, 1);

        const remainingDbRows = await all(db, `SELECT id FROM event_photos WHERE event_id = ?`, [eventId]);
        assert.equal(remainingDbRows.length, 0, 'Deleting event must cascade-delete all event_photos rows');

        for (const row of dbRows.slice(1)) {
            assert.equal(fs.existsSync(row.file_path), false, `Event deletion must unlink disk file: ${row.file_path}`);
        }

        const fkViolations = await all(db, 'PRAGMA foreign_key_check;');
        assert.equal(fkViolations.length, 0, 'Zero foreign key violations after event deletion');
    } finally {
        await isolated.close();
    }
});

test('v147 (2): Event Templates API, Idempotent Pre-Seeded FOG Templates & RBAC', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const memberCookie = await createSessionCookie(isolated, {
            email: 'member-tpl@test.local',
            name: 'Template Viewer',
            permissions: ['access_events']
        });
        const leaderCookie = await createSessionCookie(isolated, {
            email: 'leader-tpl@test.local',
            name: 'Template Leader',
            permissions: ['access_events', 'add_entries', 'edit_entries']
        });

        // 1. Unauthenticated -> 401
        const unauthGet = await isolated.request('/api/event-templates');
        assert.equal(unauthGet.status, 401);
        const unauthPost = await isolated.request('/api/event-templates', {
            method: 'POST',
            body: { name: 'Custom', title_pattern: 'Custom' }
        });
        assert.equal(unauthPost.status, 401);

        // 2. Ordinary member can GET pre-seeded templates (200) and gets 403 on POST/DELETE
        const getRes = await isolated.request('/api/event-templates', { cookie: memberCookie });
        assert.equal(getRes.status, 200);
        const names = getRes.json.templates.map(t => t.name);
        for (const expectedName of [
            'Saturday GiG',
            "Torchbearer's Time",
            'Jam Outs',
            'Rehearsal & Soundcheck',
            'Event Setup & Dry Run'
        ]) {
            assert.ok(names.includes(expectedName), `Seeded template missing: ${expectedName}`);
        }

        const satGig = getRes.json.templates.find(t => t.name === 'Saturday GiG');
        assert.equal(satGig.venue, 'FOG Ministry Center');
        assert.equal(satGig.time_start, '16:00');
        assert.equal(satGig.category, 'Fellowship');
        assert.equal(satGig.is_seeded, true);

        const memberPost = await isolated.request('/api/event-templates', {
            method: 'POST',
            cookie: memberCookie,
            body: { name: 'Member Attempt', title_pattern: 'Member Attempt' }
        });
        assert.equal(memberPost.status, 403);

        const memberDel = await isolated.request(`/api/event-templates/${satGig.id}`, {
            method: 'DELETE',
            cookie: memberCookie
        });
        assert.equal(memberDel.status, 403);

        // 3. Re-running schema initializer stays 100% idempotent (no duplicate seeded templates)
        const { initEventMediaAndTemplatesSchema } = require(path.join(repositoryRoot, 'routes', 'event-media-templates.js'));
        await initEventMediaAndTemplatesSchema(isolated.db);
        const afterReseed = await isolated.request('/api/event-templates', { cookie: memberCookie });
        assert.equal(afterReseed.json.templates.filter(t => t.is_seeded).length, 5);

        // 4. Leader creates custom template, validates required name, prevents duplicates, and deletes cleanly
        const emptyNameRes = await isolated.request('/api/event-templates', {
            method: 'POST',
            cookie: leaderCookie,
            body: { name: '   ', title_pattern: '' }
        });
        assert.equal(emptyNameRes.status, 400);

        const createRes = await isolated.request('/api/event-templates', {
            method: 'POST',
            cookie: leaderCookie,
            body: {
                name: 'Campus Outreach Night',
                title_pattern: 'Campus Outreach Night',
                venue: 'University Amphitheater',
                time_start: '18:30',
                description: 'Monthly youth outreach gathering',
                category: 'Outreach'
            }
        });
        assert.equal(createRes.status, 201);
        assert.equal(createRes.json.template.name, 'Campus Outreach Night');
        assert.equal(createRes.json.template.is_seeded, false);
        const customId = createRes.json.template.id;

        const dupNameRes = await isolated.request('/api/event-templates', {
            method: 'POST',
            cookie: leaderCookie,
            body: { name: 'Campus Outreach Night', title_pattern: 'Campus Outreach Night' }
        });
        assert.equal(dupNameRes.status, 409);

        const delRes = await isolated.request(`/api/event-templates/${customId}`, {
            method: 'DELETE',
            cookie: leaderCookie
        });
        assert.equal(delRes.status, 200);
        assert.equal(delRes.json.deleted, true);

        const missingDelRes = await isolated.request(`/api/event-templates/${customId}`, {
            method: 'DELETE',
            cookie: leaderCookie
        });
        assert.equal(missingDelRes.status, 404);
    } finally {
        await isolated.close();
    }
});

function createFakeElement(id = '') {
    const attrs = {};
    const classes = new Set();
    const el = {
        id,
        value: '',
        checked: false,
        innerHTML: '',
        innerText: '',
        textContent: '',
        hidden: false,
        style: {},
        attributes: attrs,
        _focused: false,
        classList: {
            add: (...names) => names.forEach(n => classes.add(n)),
            remove: (...names) => names.forEach(n => classes.delete(n)),
            contains: name => classes.has(name),
            toggle: (name, force) => {
                if (typeof force === 'boolean') {
                    if (force) classes.add(name);
                    else classes.delete(name);
                    return force;
                }
                if (classes.has(name)) {
                    classes.delete(name);
                    return false;
                }
                classes.add(name);
                return true;
            }
        },
        setAttribute(name, val) {
            attrs[name] = String(val);
        },
        getAttribute(name) {
            return Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null;
        },
        removeAttribute(name) {
            delete attrs[name];
        },
        focus() {
            el._focused = true;
        },
        scrollIntoView() {},
        contains() {
            return false;
        },
        closest() {
            return null;
        },
        appendChild() {}
    };
    return el;
}

test('v147 (3): Frontend Compressor (1400px), Zoomable Lightbox, Executive Event Details, Templates & XSS Contract', async () => {
    const mediaJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-event-media.js'), 'utf8');
    const detailsCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-event-details.css'), 'utf8');
    const indexHtml = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');

    // Static XSS & zero inline handler checks on fog-event-media.js
    assert.ok(mediaJs.includes('function escapeHtml('), 'fog-event-media.js must define escapeHtml');
    assert.equal(/\bonclick\s*=/i.test(mediaJs), false, 'fog-event-media.js must have ZERO inline onclick attributes');
    assert.equal(/\boninput\s*=/i.test(mediaJs), false, 'fog-event-media.js must have ZERO inline oninput attributes');
    assert.equal(/\bonsubmit\s*=/i.test(mediaJs), false, 'fog-event-media.js must have ZERO inline onsubmit attributes');

    // CSS contract: 2x2 mobile -> 4x1 desktop KPI grid, warm minimalist palette, v129 scroll-safe modal geometry
    assert.match(detailsCss, /\.fed-kpi-grid\s*\{[\s\S]*?grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/i);
    assert.match(detailsCss, /@media\s*\(min-width:\s*720px\)\s*\{[\s\S]*?\.fed-kpi-grid\s*\{[\s\S]*?grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/i);
    assert.ok(detailsCss.includes('#FAF8F5'), 'CSS must use warm minimalist #FAF8F5 canvas');
    assert.ok(detailsCss.includes('#EAE3DA'), 'CSS must use warm minimalist #EAE3DA hairline borders');
    assert.ok(detailsCss.includes('#EA580C'), 'CSS must use warm amber #EA580C accent');
    assert.ok(detailsCss.includes('92dvh'), 'CSS must preserve v129 92dvh modal geometry');
    assert.ok(detailsCss.includes('min-height: 0;'), 'CSS must preserve v129 min-height: 0');
    assert.ok(detailsCss.includes('-webkit-overflow-scrolling: touch;'), 'CSS must preserve touch momentum scroll');
    assert.ok(detailsCss.includes('overscroll-behavior: contain;'), 'CSS must preserve overscroll-behavior: contain');
    assert.ok(detailsCss.includes('touch-action: pan-y;'), 'CSS must preserve touch-action: pan-y');

    // Sprint 1A & Sprint 2 DOM hooks stay 100% intact inside public/index.html
    for (const requiredId of [
        'id="eventAnalyticsModal"',
        'id="analyticsModalPoster"',
        'id="analyticsEventTitle"',
        'id="analyticsEventMeta"',
        'id="analyticsDuplicateEventBtn"',
        'id="analyticsEditEventBtn"',
        'id="cardTurnout"',
        'id="statTotalTurnout"',
        'id="cardPreReg"',
        'id="statTotalPreReg"',
        'id="statTurnoutPercent"',
        'id="cardWalkin"',
        'id="statWalkins"',
        'id="cardFirstTimer"',
        'id="statFirstTimers"',
        'id="statFirstTimersSub"',
        'id="eventHighlightsSection"',
        'id="attRosterCount"',
        'id="analyticsTabRoles"',
        'id="eventRolesContainer"',
        'id="eventRolesRestrictedSection"',
        'id="eventRoleAssignControls"',
        'id="fogEventLightbox"',
        'id="eventTemplateSearchInput"',
        'id="evtSaveAsTemplateCheckbox"'
    ]) {
        assert.ok(indexHtml.includes(requiredId), `public/index.html must include ${requiredId}`);
    }
    assert.equal(indexHtml.includes('id="attRosterCount" class="badge badge-blue"'), false, 'Pale-blue Total badge must be replaced with warm stone pill');

    // Functional VM test for fog-event-media.js
    const fakeEls = {};
    for (const id of [
        'fogEventLightbox', 'fogLightboxImage', 'fogLightboxCounter', 'fogLightboxCaption',
        'fogLightboxPrevBtn', 'fogLightboxNextBtn', 'fogLightboxZoomBtn', 'fogLightboxCloseBtn',
        'fogLightboxViewport', 'eventHighlightsSection', 'eventTemplatesChipList',
        'eventDuplicateBanner', 'evtName', 'evtDate', 'evtTime', 'evtVenueMode', 'evtVenue',
        'evtPoints', 'evtPhotosUrl', 'evtMaterialsUrl', 'evtDescription', 'evtPoster',
        'evtPrefillPosterUrl', 'evtPrefillPosterNotice', 'subTabEventCreate'
    ]) {
        fakeEls[id] = createFakeElement(id);
    }

    const docListeners = {};
    let webpSupported = true;
    const canvasDrawCalls = [];
    let venueModeSyncCount = 0;
    let closeModalCount = 0;
    const switchedTabs = [];
    const switchedSubTabs = [];
    let permLeader = true;

    const sandbox = {
        console,
        setTimeout,
        clearTimeout,
        Promise,
        Uint8Array,
        Blob: class FakeBlob {
            constructor(parts, opts = {}) {
                this.parts = parts;
                this.type = opts.type || '';
                this.size = 165_000;
            }
        },
        File: class FakeFile {
            constructor(parts, name, opts = {}) {
                this.parts = parts;
                this.name = name;
                this.type = opts.type || '';
                this.size = 165_000;
            }
        },
        document: {
            readyState: 'complete',
            activeElement: null,
            body: { appendChild() {} },
            getElementById: (id) => fakeEls[id] || null,
            createElement: (tag) => {
                if (tag === 'canvas') {
                    const canvas = {
                        width: 0,
                        height: 0,
                        getContext: () => ({
                            imageSmoothingEnabled: false,
                            imageSmoothingQuality: 'low',
                            save() {},
                            restore() {},
                            fillRect() {},
                            drawImage(_src, _x, _y, w, h) {
                                canvasDrawCalls.push({ w, h });
                            }
                        }),
                        toBlob(cb, mime) {
                            if (mime === 'image/webp' && !webpSupported) {
                                cb(new sandbox.Blob(['png'], { type: 'image/png' }));
                                return;
                            }
                            cb(new sandbox.Blob(['img'], { type: mime }));
                        }
                    };
                    return canvas;
                }
                return createFakeElement();
            },
            addEventListener(type, fn) {
                if (!docListeners[type]) docListeners[type] = [];
                docListeners[type].push(fn);
            }
        },
        fetch: async (url) => {
            if (url === '/api/events/42/photos') {
                return {
                    ok: true,
                    json: async () => ({
                        photos: [
                            { id: 10, url: '/uploads/event-photos/11111111-1111-1111-1111-111111111111.webp', caption: '<img src=x onerror=alert(1)>' }
                        ]
                    })
                };
            }
            if (url === '/api/events/99/photos') {
                return { ok: true, json: async () => ({ photos: [] }) };
            }
            return { ok: true, json: async () => ({ templates: [] }) };
        }
    };
    sandbox.window = sandbox;
    sandbox.window.hasPerm = () => permLeader;
    sandbox.window.handleEventVenueModeChange = () => { venueModeSyncCount += 1; };
    sandbox.window.closeAnalyticsModal = () => { closeModalCount += 1; };
    sandbox.window.switchTab = (t) => { switchedTabs.push(t); };
    sandbox.window.switchEventSubTab = (s) => { switchedSubTabs.push(s); };
    sandbox.window.createImageBitmap = async (file) => ({
        width: file._w,
        height: file._h,
        close() {}
    });

    vm.createContext(sandbox);
    vm.runInContext(mediaJs, sandbox);

    const api = sandbox.window.FogEventMedia;
    assert.ok(api, 'window.FogEventMedia must be exposed');

    // A. Client-side compression: 3000x2000 -> 1400x933 WebP, never upscale 600x400, JPEG fallback
    const bigCompressed = await api.compressImageFile({ name: 'IMG_001.HEIC', size: 4_800_000, _w: 3000, _h: 2000 });
    assert.equal(bigCompressed.width, 1400);
    assert.equal(bigCompressed.height, 933);
    assert.equal(bigCompressed.mimeType, 'image/webp');
    assert.equal(bigCompressed.originalBytes, 4_800_000);
    assert.ok(bigCompressed.compressedBytes < 200_000);

    const smallCompressed = await api.compressImageFile({ name: 'small.png', size: 80_000, _w: 600, _h: 400 });
    assert.equal(smallCompressed.width, 600, 'Compressor must NEVER upscale small images');
    assert.equal(smallCompressed.height, 400);

    webpSupported = false;
    const jpegFallback = await api.compressImageFile({ name: 'photo.png', size: 2_000_000, _w: 2000, _h: 1000 });
    assert.equal(jpegFallback.mimeType, 'image/jpeg', 'Must fall back to image/jpeg when WebP encode unavailable');
    assert.equal(jpegFallback.width, 1400);
    assert.equal(jpegFallback.height, 700);

    // B. Lazy Event Gallery rendering, XSS escaping & member empty-state collapse
    await api.loadEventGallery(42, { id: 42, name: 'Test <b>Event</b>' });
    assert.equal(fakeEls.eventHighlightsSection.hidden, false);
    assert.match(fakeEls.eventHighlightsSection.innerHTML, /EVENT HIGHLIGHTS \(1 \/ 5\)/);
    assert.match(fakeEls.eventHighlightsSection.innerHTML, /loading="lazy"/);
    assert.match(fakeEls.eventHighlightsSection.innerHTML, /decoding="async"/);
    assert.equal(fakeEls.eventHighlightsSection.innerHTML.includes('<img src=x onerror='), false, 'XSS caption must be escaped');
    assert.ok(fakeEls.eventHighlightsSection.innerHTML.includes('&lt;img src=x onerror=alert(1)&gt;'));

    permLeader = false;
    await api.loadEventGallery(99, { id: 99, name: 'Empty Event' });
    assert.equal(fakeEls.eventHighlightsSection.hidden, true, 'Empty gallery must stay hidden for regular members');
    permLeader = true;

    // C. Zoomable Lightbox cycling, counter, zoom toggle & keyboard Escape/ArrowRight
    api.openLightbox([
        { url: '/uploads/event-photos/11111111-1111-1111-1111-111111111111.webp', caption: 'First' },
        { url: '/uploads/event-photos/22222222-2222-2222-2222-222222222222.webp', caption: 'Second' }
    ], 0);
    assert.equal(fakeEls.fogEventLightbox.classList.contains('active'), true);
    assert.equal(fakeEls.fogLightboxCounter.textContent, '1 / 2');
    api.toggleLightboxZoom();
    assert.equal(fakeEls.fogLightboxImage.getAttribute('data-zoom'), '2');
    docListeners.keydown.forEach(fn => fn({ key: 'ArrowRight', preventDefault() {} }));
    assert.equal(fakeEls.fogLightboxCounter.textContent, '2 / 2');
    assert.equal(fakeEls.fogLightboxImage.getAttribute('data-zoom'), '1', 'Switching photo resets zoom to 1x');
    docListeners.keydown.forEach(fn => fn({ key: 'Escape', preventDefault() {} }));
    assert.equal(fakeEls.fogEventLightbox.classList.contains('active'), false);

    // D. Template apply & 1-click Duplicate Event leave Date blank & focused
    fakeEls.evtDate.value = '2026-10-10';
    fakeEls.evtDate._focused = false;
    api.applyTemplate({
        id: 1,
        name: 'Saturday GiG',
        title_pattern: 'Saturday GiG',
        venue: 'FOG Ministry Center',
        time_start: '16:00',
        description: 'Weekly gathering'
    });
    assert.equal(fakeEls.evtName.value, 'Saturday GiG');
    assert.equal(fakeEls.evtVenueMode.value, 'fog_center');
    assert.equal(fakeEls.evtTime.value, '16:00');
    assert.equal(fakeEls.evtDescription.value, 'Weekly gathering');
    assert.equal(fakeEls.evtDate.value, '', 'Applying a template MUST leave Event Date empty');
    assert.equal(fakeEls.evtDate._focused, true, 'Applying a template MUST focus Event Date');
    assert.ok(venueModeSyncCount >= 1);

    fakeEls.evtDate.value = '2026-10-20';
    fakeEls.evtDate._focused = false;
    api.duplicateEvent({
        id: 42,
        name: 'Harvest Night <script>',
        event_date: '2026-10-20',
        time_start: '18:00',
        venue: 'IC3 Pavilion',
        event_points: 25,
        additional_info: 'Special worship night',
        poster_url: '/api/events/42/media/poster'
    });
    assert.equal(closeModalCount, 1);
    assert.deepEqual(switchedTabs, ['eventsTab']);
    assert.deepEqual(switchedSubTabs, ['create']);
    assert.equal(fakeEls.evtName.value, 'Harvest Night <script>');
    assert.equal(fakeEls.evtVenue.value, 'IC3 Pavilion');
    assert.equal(fakeEls.evtDate.value, '', 'Duplicating an event MUST leave Event Date empty');
    assert.equal(fakeEls.evtDate._focused, true);
    assert.equal(fakeEls.evtPrefillPosterUrl.value, '/api/events/42/media/poster');
    assert.equal(fakeEls.eventDuplicateBanner.hidden, false);
    assert.ok(fakeEls.eventDuplicateBanner.innerHTML.includes('Harvest Night &lt;script&gt;'));
});

test('v147 (4): fog-portal-v148 Cache-Busting Contract across public/sw.js and public/index.html', async () => {
    const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');

    assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v148'"), 'public/sw.js must bump CACHE_NAME to fog-portal-v148');
    assert.ok(sw.includes('/css/fog-event-details.css?v=147'), 'public/sw.js must precache /css/fog-event-details.css?v=147');
    assert.ok(sw.includes('/js/fog-event-media.js?v=147'), 'public/sw.js must precache /js/fog-event-media.js?v=147');
    assert.ok(sw.includes('/js/app.js?v=13.29'), 'public/sw.js must precache /js/app.js?v=13.29');

    assert.ok(html.includes('fog_sw_reloaded_v148'), 'public/index.html must bump reload guard to fog_sw_reloaded_v148');
    assert.ok(html.includes('/css/fog-event-details.css?v=147'), 'public/index.html must link /css/fog-event-details.css?v=147');
    assert.ok(html.includes('/js/fog-event-media.js?v=147'), 'public/index.html must load /js/fog-event-media.js?v=147');
    assert.ok(html.includes('/js/app.js?v=13.29'), 'public/index.html must load /js/app.js?v=13.29');
});
