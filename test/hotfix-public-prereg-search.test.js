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

function closeDatabase(database) {
    return new Promise((resolve, reject) => {
        database.close(error => (error ? reject(error) : resolve()));
    });
}

class MockSocket extends Duplex {
    constructor(remoteAddress = '127.0.0.1') {
        super();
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
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-hotfix-prereg-search-'));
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
            '<!doctype html><title>Hotfix Public Prereg Search Test</title>'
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
        await fsp.rm(temporaryRoot, {
            recursive: true,
            force: true,
            maxRetries: 5,
            retryDelay: 100
        }).catch(() => {});
        throw error;
    }
}

async function seedMemberAndSession(isolated, { name, email, mobile, birthday, age, parentsName, socialMedia, qrCode, username, permissions = [] }) {
    const youth = await run(
        isolated.db,
        `INSERT INTO youth (name, age, email, mobile, social_media, birthday, parents_name, qr_code, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, '2026-12-09 09:00:00')`,
        [name, age, email, mobile, socialMedia, birthday, parentsName, qrCode]
    );
    const user = await run(
        isolated.db,
        `INSERT INTO users (username, password, permissions, youth_id, created_at)
         VALUES (?, 'hashed-secret-pw', ?, ?, '2026-12-09 09:00:00')`,
        [username, JSON.stringify(permissions), youth.lastID]
    );
    const legalResult = await isolated.legalAcceptanceStore.acceptCurrentPolicies({
        userId: user.lastID,
        accepted: true
    });
    assert.equal(legalResult.accepted, true);

    const sessionId = `hotfix-prereg-${user.lastID}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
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
        qrCode,
        cookie: `koinonia_session=${sessionId}`
    };
}

test('Public pre-registration search enforces 3-letter non-PII lookup without weakening /api/youth security', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const evt = await run(
            isolated.db,
            `INSERT INTO events (name, event_date, venue, prereg_title, prereg_info, created_at)
             VALUES (?, ?, ?, ?, ?, '2026-12-09 08:00:00')`,
            ['Youth Night 2026', '2026-12-20', 'FOG Ministry Center', 'Youth Night Pre-Reg', 'Bring a friend!']
        );
        const eventId = evt.lastID;

        const maria = await seedMemberAndSession(isolated, {
            name: 'Maria Clara',
            email: 'maria@example.com',
            mobile: '09170000001',
            birthday: '2003-05-10',
            age: 23,
            parentsName: 'Parent Clara',
            socialMedia: '@mariaclara',
            qrCode: 'FOG-MEMBER-101',
            username: 'maria_member',
            permissions: []
        });

        const omar = await seedMemberAndSession(isolated, {
            name: 'Omar Santos',
            email: 'omar@example.com',
            mobile: '09170000002',
            birthday: '2002-04-12',
            age: 24,
            parentsName: 'Parent Santos',
            socialMedia: '@omarsantos',
            qrCode: 'FOG-MEMBER-102',
            username: 'omar_member',
            permissions: []
        });

        // 1. GET /api/youth MUST remain locked down (401 unauthenticated, 403 ordinary member)
        const unauthYouth = await isolated.request('/api/youth');
        assert.equal(unauthYouth.status, 401, 'GET /api/youth must return 401 when unauthenticated');

        const memberYouth = await isolated.request('/api/youth', { cookie: maria.cookie });
        assert.equal(memberYouth.status, 403, 'GET /api/youth must return 403 for ordinary logged-in member');

        // 2. Public event details still load cleanly without auth
        const publicEvents = await isolated.request('/api/events');
        assert.equal(publicEvents.status, 200);
        const publicEventDetail = await isolated.request(`/api/events/${eventId}`);
        assert.equal(publicEventDetail.status, 200);
        assert.equal(publicEventDetail.json.prereg_title, 'Youth Night Pre-Reg');

        // 3. Invalid / nonexistent event_id validation
        const badEventId = await isolated.request('/api/preregister/search?event_id=abc&q=mar');
        assert.equal(badEventId.status, 400);

        const missingEvent = await isolated.request('/api/preregister/search?event_id=999999&q=mar');
        assert.equal(missingEvent.status, 404);

        // 4. < 3 chars returns 200 with empty results and minLength: 3
        const shortQuery = await isolated.request(`/api/preregister/search?event_id=${eventId}&q=ab`);
        assert.equal(shortQuery.status, 200);
        assert.deepEqual(shortQuery.json, { results: [], minLength: 3 });

        // 5. >= 3 chars unauthenticated returns strictly non-PII matches with prefix match first
        const searchRes = await isolated.request(`/api/preregister/search?event_id=${eventId}&q=mar`);
        assert.equal(searchRes.status, 200);
        assert.ok(Array.isArray(searchRes.json.results));
        assert.equal(searchRes.json.results.length, 2);
        assert.equal(searchRes.json.results[0].name, 'Maria Clara', 'prefix match must sort before substring match');
        assert.equal(searchRes.json.results[1].name, 'Omar Santos');

        for (const row of searchRes.json.results) {
            assert.deepEqual(Object.keys(row).sort(), ['already_registered', 'id', 'name']);
            assert.equal(row.already_registered, false);
            assert.equal(row.email, undefined);
            assert.equal(row.mobile, undefined);
            assert.equal(row.birthday, undefined);
            assert.equal(row.age, undefined);
            assert.equal(row.parents_name, undefined);
            assert.equal(row.social_media, undefined);
            assert.equal(row.password, undefined);
            assert.equal(row.username, undefined);
            assert.equal(row.qr_code, undefined);
        }

        // 6. Ordinary logged-in member (permissions: []) can also search via /api/preregister/search
        const memberSearchRes = await isolated.request(`/api/preregister/search?event_id=${eventId}&q=mar`, {
            cookie: maria.cookie
        });
        assert.equal(memberSearchRes.status, 200);
        assert.equal(memberSearchRes.json.results.length, 2);

        // 7. Unauthenticated POST /api/preregister registers youth_id and returns qr_code for Step 4
        const preregRes = await isolated.request('/api/preregister', {
            method: 'POST',
            body: { event_id: eventId, youth_id: maria.youthId }
        });
        assert.equal(preregRes.status, 200);
        assert.equal(preregRes.json.success, true);
        assert.ok(Number.isInteger(preregRes.json.id) && preregRes.json.id > 0);
        assert.equal(preregRes.json.youth_id, maria.youthId);
        assert.equal(preregRes.json.event_id, eventId);
        assert.equal(preregRes.json.qr_code, 'FOG-MEMBER-101');
        assert.equal(preregRes.json.name, 'Maria Clara');
        assert.equal(preregRes.json.already_registered, false);

        // Idempotent second POST /api/preregister still returns qr_code and marks already_registered: true
        const preregAgainRes = await isolated.request('/api/preregister', {
            method: 'POST',
            body: { event_id: eventId, youth_id: maria.youthId }
        });
        assert.equal(preregAgainRes.status, 200);
        assert.equal(preregAgainRes.json.success, true);
        assert.equal(preregAgainRes.json.qr_code, 'FOG-MEMBER-101');
        assert.equal(preregAgainRes.json.already_registered, true);

        // 8. Subsequent search reflects already_registered: true for Maria, false for Omar
        const afterSearchRes = await isolated.request(`/api/preregister/search?event_id=${eventId}&q=mar`);
        assert.equal(afterSearchRes.status, 200);
        const mariaAfter = afterSearchRes.json.results.find(r => r.id === maria.youthId);
        const omarAfter = afterSearchRes.json.results.find(r => r.id === omar.youthId);
        assert.equal(mariaAfter.already_registered, true);
        assert.equal(omarAfter.already_registered, false);

        // 9. Frontend static safety checks
        const appJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');
        const launchBlockStart = appJs.indexOf('window.launchPublicPrereg = async function');
        const launchBlockEnd = appJs.indexOf('window.closePublicPrereg = function', launchBlockStart);
        const launchBlock = appJs.slice(launchBlockStart, launchBlockEnd);
        assert.equal(launchBlock.includes("fetch('/api/youth')"), false, 'launchPublicPrereg must not fetch /api/youth');
        assert.ok(appJs.includes('/api/preregister/search?event_id='), 'filterPreregSearch must call /api/preregister/search');
        assert.ok(appJs.includes('data-prereg-youth-id='), 'filterPreregSearch must use data-prereg-youth-id delegated clicks');
        assert.ok(appJs.includes('escapeHtml(y.name'), 'filterPreregSearch must escape dynamic member names');
    } finally {
        await isolated.close();
    }
});
