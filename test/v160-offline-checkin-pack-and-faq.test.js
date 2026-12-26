'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const { Duplex } = require('node:stream');
const test = require('node:test');
const vm = require('node:vm');

const fsp = fs.promises;
const repositoryRoot = path.resolve(__dirname, '..');

const {
    FAQ_ASSET_VERSION,
    FAQ_AUDIENCE_TABS,
    FAQ_SECTIONS,
    escapeHtml: faqEscapeHtml,
    renderFaqPageHtml
} = require('../lib/help-faq');

const {
    OFFLINE_CHECKIN_PACK_TTL_MS
} = require('../routes/offline-checkin-pack');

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
                text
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

async function createIsolatedApplication() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v160-offline-checkin-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'faq'), { recursive: true });

        const staticCopies = [
            ['public', 'index.html'],
            ['public', 'sw.js'],
            ['public', 'css', 'fog-faq.css'],
            ['public', 'js', 'fog-faq.js'],
            ['public', 'faq', 'index.html'],
            ['public', 'faq', 'faq.js']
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

        async function createUserSession({
            name,
            username,
            permissions = [],
            email,
            mobile = '09171234567',
            birthday = '2004-06-15',
            age = 22,
            parentsName = 'Parent Secret Name',
            socialMedia = '@secret_handle',
            affiliationType = 'fog_member',
            homeSiteId = null
        }) {
            const qrCode = `FOG-MEMBER-${username.toUpperCase()}`;
            const resolvedEmail = email || `${username}@private-pii.test`;
            const yRes = await run(
                application.db,
                `INSERT INTO youth (name, age, email, mobile, social_media, birthday, parents_name, qr_code, password, profile_picture, affiliation_type, home_site_id, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    name,
                    age,
                    resolvedEmail,
                    mobile,
                    socialMedia,
                    birthday,
                    parentsName,
                    qrCode,
                    'hashed-secret-password',
                    'data:image/png;base64,iVBORw0KGgo=',
                    affiliationType,
                    homeSiteId,
                    '2026-06-01 10:00:00'
                ]
            );
            const youthId = yRes.lastID;

            const uRes = await run(
                application.db,
                `INSERT INTO users (username, password, permissions, youth_id, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                [username, 'hashed-user-password', JSON.stringify(permissions), youthId, '2026-06-01 10:00:00']
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `sess-v160-${username}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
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
                qrCode,
                email: resolvedEmail,
                mobile,
                birthday,
                parentsName,
                socialMedia,
                cookie: `koinonia_session=${sessionId}`
            };
        }

        return {
            app: application.app,
            db: application.db,
            createUserSession,
            request: (pathname, options) => dispatchExpressRequest(application.app, pathname, options),
            async close() {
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
        Module._initPaths();
        await fsp.rm(temporaryRoot, { recursive: true, force: true }).catch(() => {});
        throw error;
    }
}

function createFakeIndexedDb() {
    const stores = new Map();
    return {
        _stores: stores,
        open(_name, _version) {
            const req = { result: null, onupgradeneeded: null, onsuccess: null, onerror: null };
            const db = {
                objectStoreNames: {
                    contains: (storeName) => stores.has(storeName)
                },
                createObjectStore: (storeName) => {
                    if (!stores.has(storeName)) stores.set(storeName, new Map());
                    return { createIndex: () => {} };
                },
                transaction: (storeName) => {
                    if (!stores.has(storeName)) stores.set(storeName, new Map());
                    const map = stores.get(storeName);
                    return {
                        objectStore: () => ({
                            put(val) {
                                const r = { onsuccess: null, onerror: null };
                                const key = val.packKey || val.id;
                                map.set(key, JSON.parse(JSON.stringify(val)));
                                queueMicrotask(() => r.onsuccess && r.onsuccess({ target: r }));
                                return r;
                            },
                            get(key) {
                                const r = { result: map.has(key) ? JSON.parse(JSON.stringify(map.get(key))) : undefined, onsuccess: null, onerror: null };
                                queueMicrotask(() => r.onsuccess && r.onsuccess({ target: r }));
                                return r;
                            },
                            getAll() {
                                const r = { result: Array.from(map.values()).map((v) => JSON.parse(JSON.stringify(v))), onsuccess: null, onerror: null };
                                queueMicrotask(() => r.onsuccess && r.onsuccess({ target: r }));
                                return r;
                            },
                            delete(key) {
                                const r = { onsuccess: null, onerror: null };
                                map.delete(key);
                                queueMicrotask(() => r.onsuccess && r.onsuccess({ target: r }));
                                return r;
                            },
                            clear() {
                                const r = { onsuccess: null, onerror: null };
                                map.clear();
                                queueMicrotask(() => r.onsuccess && r.onsuccess({ target: r }));
                                return r;
                            }
                        })
                    };
                },
                close: () => {}
            };
            queueMicrotask(() => {
                req.result = db;
                if (typeof req.onupgradeneeded === 'function') {
                    req.onupgradeneeded({ target: req });
                }
                if (typeof req.onsuccess === 'function') {
                    req.onsuccess({ target: req });
                }
            });
            return req;
        }
    };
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

let sharedIsolated = null;

test.before(async () => {
    sharedIsolated = await createIsolatedApplication();
});

test.after(async () => {
    if (sharedIsolated) {
        await sharedIsolated.close();
        sharedIsolated = null;
    }
});

test('v160 (1): Offline Check-In Pack API enforces strict RBAC, ZERO-PII allowlist, 24h TTL, audit logging & idempotent check-in replay', async () => {
    const isolated = sharedIsolated;
    {
        // Fetch default seeded site (or insert one)
        let siteRow = await get(isolated.db, 'SELECT id, name, area FROM sites WHERE is_active = 1 LIMIT 1');
        if (!siteRow) {
            const sRes = await run(
                isolated.db,
                `INSERT INTO sites (name, category, area, is_active, is_default_hub, sort_order, created_at, updated_at)
                 VALUES ('Barrio San Roque Chapel', 'outreach_site', 'Cebu City', 1, 0, 10, '2026-06-01', '2026-06-01')`
            );
            siteRow = { id: sRes.lastID, name: 'Barrio San Roque Chapel', area: 'Cebu City' };
        }

        const evtRes = await run(
            isolated.db,
            `INSERT INTO events (name, event_date, time_start, venue, site_id, event_points, created_at)
             VALUES ('2027 Barrio Outreach GiG', '2027-02-14', '16:00', 'San Roque Gym', ?, 15, '2026-06-01 10:00:00')`,
            [siteRow.id]
        );
        const eventId = evtRes.lastID;

        const memberRegular = await isolated.createUserSession({
            name: 'Maria Santos',
            username: 'maria.regular',
            permissions: [],
            email: 'maria.secret@example.test',
            mobile: '09179998888',
            birthday: '2003-04-12',
            age: 23,
            parentsName: 'Elena Santos Confidential',
            socialMedia: '@maria_private_ig',
            affiliationType: 'fog_member',
            homeSiteId: siteRow.id
        });
        const memberAlreadyIn = await isolated.createUserSession({
            name: 'Juan Dela Cruz',
            username: 'juan.checked',
            permissions: [],
            email: 'juan.secret@example.test',
            mobile: '09171112222',
            birthday: '2002-11-20',
            age: 24,
            parentsName: 'Pedro Dela Cruz',
            socialMedia: '@juan_fb',
            affiliationType: 'exploring',
            homeSiteId: siteRow.id
        });
        const usherCheckin = await isolated.createUserSession({
            name: 'Lukas Usher',
            username: 'lukas.usher',
            permissions: ['access_checkin']
        });
        const leaderAttendance = await isolated.createUserSession({
            name: 'Ruth Attendance',
            username: 'ruth.attendance',
            permissions: ['access_attendance']
        });
        const leaderEvents = await isolated.createUserSession({
            name: 'Caleb Events',
            username: 'caleb.events',
            permissions: ['access_events']
        });

        await run(
            isolated.db,
            `INSERT INTO pre_registrations (youth_id, event_id, created_at) VALUES (?, ?, '2026-06-01 11:00:00')`,
            [memberRegular.youthId, eventId]
        );
        await run(
            isolated.db,
            `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 0, '2026-06-01 12:00:00')`,
            [memberAlreadyIn.youthId, eventId]
        );

        // 1. Unauthenticated -> 401
        const unauthRes = await isolated.request(`/api/events/${eventId}/offline-checkin-pack`);
        assert.equal(unauthRes.status, 401, 'Unauthenticated request must return 401');

        // 2. Ordinary member without Check-In permission -> 403
        const memberRes = await isolated.request(`/api/events/${eventId}/offline-checkin-pack`, {
            cookie: memberRegular.cookie
        });
        assert.equal(memberRes.status, 403, 'Ordinary member without Check-In RBAC must return 403');

        // 3. Invalid & nonexistent event IDs -> 400 / 404
        const badIdRes = await isolated.request('/api/events/not-a-number/offline-checkin-pack', {
            cookie: usherCheckin.cookie
        });
        assert.equal(badIdRes.status, 400);

        const missingEvtRes = await isolated.request('/api/events/999999/offline-checkin-pack', {
            cookie: usherCheckin.cookie
        });
        assert.equal(missingEvtRes.status, 404);

        // 4. Authorized leaders (`access_checkin`, `access_attendance`, `access_events`) -> 200
        for (const actorSession of [usherCheckin, leaderAttendance, leaderEvents]) {
            const packRes = await isolated.request(`/api/events/${eventId}/offline-checkin-pack`, {
                cookie: actorSession.cookie
            });
            assert.equal(packRes.status, 200, `${actorSession.username} must receive HTTP 200`);
            assert.match(String(packRes.headers['cache-control'] || ''), /no-store/i);
            assert.match(String(packRes.headers['cache-control'] || ''), /private/i);
            assert.equal(packRes.headers['x-content-type-options'], 'nosniff');

            const body = packRes.json;
            assert.equal(body.ok, true);
            assert.equal(body.event.id, eventId);
            assert.equal(body.event.name, '2027 Barrio Outreach GiG');
            assert.equal(body.event.venue, 'San Roque Gym');
            assert.equal(body.event.site_id, siteRow.id);
            assert.ok(Array.isArray(body.members) && body.members.length >= 5);
            assert.equal(body.memberCount, body.members.length);
            assert.ok(body.preRegisteredIds.includes(memberRegular.youthId));
            assert.ok(body.checkedInIds.includes(memberAlreadyIn.youthId));
            assert.ok(Array.isArray(body.sites) && body.sites.some((s) => s.id === siteRow.id));

            // Strict 24-hour TTL contract
            const genMs = Date.parse(body.generatedAt);
            const expMs = Date.parse(body.expiresAt);
            assert.ok(Number.isFinite(genMs) && Number.isFinite(expMs));
            assert.equal(expMs - genMs, OFFLINE_CHECKIN_PACK_TTL_MS, 'expiresAt must be exactly 24 hours after generatedAt');

            // STRICT ZERO-PII ASSERTION on every returned member object
            const allowedMemberKeys = ['affiliation_type', 'full_name', 'home_site_id', 'id', 'qr_code'];
            const forbiddenPiiKeys = [
                'email', 'mobile', 'phone', 'birthday', 'age', 'address',
                'parents_name', 'social_media', 'password', 'profile_picture',
                'pastoral_notes', 'notes', 'home_community_name'
            ];
            for (const m of body.members) {
                assert.deepEqual(
                    Object.keys(m).sort(),
                    allowedMemberKeys,
                    `Member ${m.id} must contain ONLY minimal non-PII keys`
                );
                for (const badKey of forbiddenPiiKeys) {
                    assert.equal(
                        Object.prototype.hasOwnProperty.call(m, badKey),
                        false,
                        `Member payload must NEVER contain PII key "${badKey}"`
                    );
                }
            }

            // Raw response body must NEVER leak any member PII values
            for (const secretVal of [
                memberRegular.email,
                memberRegular.mobile,
                memberRegular.birthday,
                memberRegular.parentsName,
                memberRegular.socialMedia,
                'hashed-secret-password'
            ]) {
                assert.equal(
                    packRes.text.includes(secretVal),
                    false,
                    `Response body must NEVER leak PII value "${secretVal}"`
                );
            }
        }

        // 5. Audit log entry OFFLINE_CHECKIN_PACK_DOWNLOAD committed cleanly without PII
        const auditRows = await all(
            isolated.db,
            `SELECT username, action, details FROM activity_logs WHERE action = 'OFFLINE_CHECKIN_PACK_DOWNLOAD' ORDER BY id ASC`
        );
        assert.equal(auditRows.length, 3, 'Each pack download must log OFFLINE_CHECKIN_PACK_DOWNLOAD');
        assert.ok(auditRows[0].details.includes(`event_id=${eventId}`), 'Audit details must include event_id');
        assert.match(auditRows[0].details, /\(\d+\s+members\)/, 'Audit details must include member count');
        assert.equal(auditRows[0].details.includes(memberRegular.email), false, 'Audit details must contain zero PII');

        // 6. Server-side idempotency replay guard on POST /api/checkin
        const idempKey = 'v160-offline-checkin-replay-0001';
        const checkinPayload = {
            youth_id: memberRegular.youthId,
            qr_code: memberRegular.qrCode,
            event_id: eventId,
            is_walkin: 0
        };
        const firstCheckin = await isolated.request('/api/checkin', {
            method: 'POST',
            cookie: usherCheckin.cookie,
            headers: { 'X-Idempotency-Key': idempKey },
            body: checkinPayload
        });
        assert.equal(firstCheckin.status, 200);
        assert.equal(firstCheckin.json.success, true);

        const replayCheckin = await isolated.request('/api/checkin', {
            method: 'POST',
            cookie: usherCheckin.cookie,
            headers: { 'X-Idempotency-Key': idempKey },
            body: checkinPayload
        });
        assert.equal(replayCheckin.status, 200);
        assert.equal(replayCheckin.headers['x-idempotency-replayed'], '1', 'Replay must be served by idempotency cache');
        assert.equal(replayCheckin.json.success, true);

        const attendanceRows = await all(
            isolated.db,
            `SELECT id FROM attendance WHERE youth_id = ? AND event_id = ?`,
            [memberRegular.youthId, eventId]
        );
        assert.equal(attendanceRows.length, 1, 'Idempotent replay must never duplicate attendance rows');
    }
});

test('v160 (2): FogOfflineCheckin stores minimal fields, resolves QR & 3-letter search, guards duplicate offline scans, auto-expires at 24h & wipes on Sign Out', async () => {
    const [checkinJs, outboxJs, appJs] = await Promise.all([
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-offline-checkin.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-offline-outbox.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8')
    ]);

    const fakeIdb = createFakeIndexedDb();
    const baseTime = Date.parse('2027-02-14T08:00:00.000Z');
    const mockServerPayload = {
        ok: true,
        event: {
            id: 42,
            name: '2027 Parish Outreach',
            event_date: '2027-02-14',
            time_start: '16:00',
            venue: 'St. Therese Parish Hall',
            site_id: 2,
            site_other: ''
        },
        members: [
            {
                id: 101,
                full_name: 'Ana Clarissa Reyes',
                qr_code: 'FOG-MEMBER-101',
                affiliation_type: 'fog_member',
                home_site_id: 2,
                // Synthetic PII injected to prove client defense-in-depth strips it!
                email: 'leaked@evil.test',
                mobile: '09170000001',
                birthday: '2005-01-01',
                age: 22,
                address: '123 Secret St',
                parents_name: 'Secret Parent',
                social_media: '@secret',
                password: 'secret'
            },
            {
                id: 102,
                full_name: 'Marco Villanueva',
                qr_code: 'FOG-MEMBER-102',
                affiliation_type: 'exploring',
                home_site_id: 2
            },
            {
                id: 103,
                full_name: 'Maria Clara Bautista',
                qr_code: 'FOG-MEMBER-103',
                affiliation_type: 'fog_member',
                home_site_id: 1
            }
        ],
        preRegisteredIds: [101, 103],
        checkedInIds: [103],
        sites: [{ id: 2, name: 'St. Therese Parish', area: 'Cebu City' }],
        memberCount: 3,
        generatedAt: new Date(baseTime).toISOString(),
        // Attempt to return 72h expiry from server -> client must clamp to <= 24h!
        expiresAt: new Date(baseTime + 72 * 60 * 60 * 1000).toISOString()
    };

    const sandbox = {
        console,
        Date,
        Map,
        Set,
        Promise,
        URL,
        TextEncoder,
        Response: globalThis.Response,
        crypto: globalThis.crypto,
        navigator: { onLine: true },
        location: { origin: 'https://portal.example.test' },
        indexedDB: fakeIdb,
        currentMember: { id: 10, name: 'Usher Leader' },
        currentUser: 'usher.leader',
        koinoniaAuthStatus: 'authenticated',
        addEventListener: () => {},
        dispatchEvent: () => {},
        document: null
    };
    sandbox.window = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(outboxJs, sandbox);
    vm.runInContext(checkinJs, sandbox);

    const mgr = sandbox.FogOfflineCheckin;
    const outbox = sandbox.FogOfflineOutbox;
    assert.ok(mgr, 'window.FogOfflineCheckin must be defined');
    assert.equal(mgr.DB_NAME, 'fog_offline_checkin_packs_db');
    assert.equal(mgr.STORE_NAME, 'packs');

    // 1. Download pack + verify defense-in-depth client allowlist strips PII & clamps TTL to <= 24h
    const downloaded = await mgr.downloadPack(42, {
        nowMs: baseTime,
        fetchFn: async () => new Response(JSON.stringify(mockServerPayload), { status: 200 })
    });
    assert.equal(downloaded.memberCount, 3);
    assert.equal(downloaded.expiresAt, baseTime + 24 * 60 * 60 * 1000, 'Client must clamp expiresAt to <= 24h');
    assert.deepEqual(
        Object.keys(downloaded.members[0]).sort(),
        ['affiliation_type', 'full_name', 'home_site_id', 'id', 'qr_code'],
        'Client allowlist must strip all unexpected/PII keys'
    );
    assert.equal(downloaded.members[0].email, undefined);
    assert.equal(downloaded.members[0].mobile, undefined);
    assert.equal(downloaded.members[0].password, undefined);

    // 2. Owner scoping isolation (another leader on same device cannot read youth:10's pack)
    const otherLeaderPack = await mgr.getPack(42, { ownerId: 'youth:999', nowMs: baseTime + 1000 });
    assert.equal(otherLeaderPack, null, 'Packs must be isolated per ownerId on shared devices');

    // 3. Offline QR lookup (case-insensitive qr_code + numeric youth_id fallback)
    const qrHit = await mgr.findMemberByQr(42, 'fog-member-101', { nowMs: baseTime + 1000 });
    assert.ok(qrHit);
    assert.equal(qrHit.id, 101);
    assert.equal(qrHit.full_name, 'Ana Clarissa Reyes');
    assert.equal(qrHit.isPreReg, true);
    assert.equal(qrHit.isCheckedIn, false);

    const idHit = await mgr.findMemberByQr(42, '102', { nowMs: baseTime + 1000 });
    assert.ok(idHit);
    assert.equal(idHit.id, 102);
    assert.equal(idHit.isPreReg, false);

    const alreadyServerHit = await mgr.findMemberByQr(42, 'FOG-MEMBER-103', { nowMs: baseTime + 1000 });
    assert.equal(alreadyServerHit.isCheckedIn, true, 'Server-side checked-in member must be flagged isCheckedIn=true');

    // 4. 3-letter local search (rejects <3 chars, returns tagged matches)
    const shortHits = await mgr.searchMembers(42, 'ma', { nowMs: baseTime + 1000 });
    assert.equal(Array.isArray(shortHits), true, 'Search under 3 chars must return an array');
    assert.equal(shortHits.length, 0, 'Search under 3 chars must return []');
    const searchHits = await mgr.searchMembers(42, 'mar', { nowMs: baseTime + 1000 });
    assert.equal(searchHits.length, 2);
    const mariaHit = searchHits.find((m) => m.id === 103);
    const marcoHit = searchHits.find((m) => m.id === 102);
    assert.equal(mariaHit.isPreReg, true);
    assert.equal(mariaHit.isCheckedIn, true);
    assert.equal(marcoHit.isCheckedIn, false);

    // 5. Offline duplicate prevention via markLocalCheckedIn + FogOfflineOutbox queueing
    assert.equal(await mgr.isAlreadyCheckedIn(42, 101, { nowMs: baseTime + 1000 }), false);
    const queuedRecord = await outbox.enqueue('/api/checkin', {
        method: 'POST',
        body: JSON.stringify({ youth_id: 101, qr_code: 'FOG-MEMBER-101', event_id: 42, is_walkin: 0 })
    });
    assert.ok(queuedRecord && queuedRecord.idempotencyKey, 'Offline check-in must enqueue with UUID X-Idempotency-Key');
    await mgr.markLocalCheckedIn(42, 101, { nowMs: baseTime + 1000 });

    assert.equal(await mgr.isAlreadyCheckedIn(42, 101, { nowMs: baseTime + 1000 }), true);
    const afterMark = await mgr.findMemberByQr(42, 'FOG-MEMBER-101', { nowMs: baseTime + 1000 });
    assert.equal(afterMark.isCheckedIn, true);
    assert.equal(afterMark.isCheckedInOffline, true);

    const offlineStats = await mgr.getOfflineStats(42, { nowMs: baseTime + 1000 });
    assert.equal(offlineStats.arrived, 2);
    assert.equal(offlineStats.preRegArrived, 2);
    assert.equal(offlineStats.preRegTotal, 2);
    assert.equal(offlineStats.localPendingCount, 1);

    // 6. Auto-expiry after 24 hours deletes the pack immediately
    const expiredResult = await mgr.getPack(42, { nowMs: baseTime + 24 * 60 * 60 * 1000 + 1 });
    assert.equal(expiredResult, null, 'Pack at/past expiresAt must auto-purge and return null');
    assert.equal(fakeIdb._stores.get('packs').size, 0, 'Expired pack must be deleted from IndexedDB immediately');

    // 7. Re-download & test 1-tap purgePack + clearAll (Sign Out / 401 wipe)
    await mgr.downloadPack(42, {
        nowMs: baseTime,
        fetchFn: async () => new Response(JSON.stringify(mockServerPayload), { status: 200 })
    });
    assert.ok(await mgr.getPack(42, { nowMs: baseTime + 1000 }));
    await mgr.purgePack(42);
    assert.equal(await mgr.getPack(42, { nowMs: baseTime + 1000 }), null, 'purgePack must delete the pack immediately');

    await mgr.downloadPack(42, {
        nowMs: baseTime,
        fetchFn: async () => new Response(JSON.stringify(mockServerPayload), { status: 200 })
    });
    await mgr.clearAll();
    assert.equal(await mgr.getPack(42, { nowMs: baseTime + 1000 }), null, 'clearAll must wipe all packs');
    assert.equal(fakeIdb._stores.get('packs').size, 0);

    // 8. Verify clearAuthenticatedClientState & performSecureLogout in app.js both call FogOfflineCheckin.clearAll
    const clearAuthSlice = appJs.slice(
        appJs.indexOf('window.clearAuthenticatedClientState = function'),
        appJs.indexOf('window.applyCanonicalAuthenticatedIdentity = function')
    );
    assert.ok(
        clearAuthSlice.includes('FogOfflineCheckin.clearAll'),
        'clearAuthenticatedClientState must wipe FogOfflineCheckin packs'
    );
    const logoutSlice = appJs.slice(
        appJs.indexOf('window.performSecureLogout = async function'),
        appJs.indexOf('window.showOfflineNotice = function')
    );
    assert.ok(
        logoutSlice.includes('FogOfflineCheckin.clearAll'),
        'performSecureLogout must wipe FogOfflineCheckin packs'
    );

    // 9. Pack Bar HTML states & XSS escaping
    const htmlDownload = mgr.buildPackBarHtml({ eventId: 42, pack: null, isOnline: true, isLoading: false });
    assert.ok(htmlDownload.includes('data-offline-pack-download="42"'));
    assert.ok(htmlDownload.includes('Download for Offline Check-In'));
    assert.ok(htmlDownload.includes('Auto-expires in 24h'));

    const htmlReady = mgr.buildPackBarHtml({
        eventId: 42,
        pack: { memberCount: 3, expiresAt: baseTime + 12 * 3600 * 1000, localCheckedInIds: [101] },
        isOnline: true,
        nowMs: baseTime
    });
    assert.ok(htmlReady.includes('Offline Pack Ready'));
    assert.ok(htmlReady.includes('expires in 12h'));
    assert.ok(htmlReady.includes('data-offline-pack-refresh="42"'));
    assert.ok(htmlReady.includes('data-offline-pack-purge="42"'));

    const htmlReadyOffline = mgr.buildPackBarHtml({
        eventId: 42,
        pack: { memberCount: 3, expiresAt: baseTime + 12 * 3600 * 1000, localCheckedInIds: [] },
        isOnline: false,
        nowMs: baseTime
    });
    assert.equal(htmlReadyOffline.includes('data-offline-pack-refresh'), false, 'Refresh button must be hidden offline');
    assert.ok(htmlReadyOffline.includes('data-offline-pack-purge="42"'), 'Purge button must remain available offline');

    const htmlOfflineMissing = mgr.buildPackBarHtml({ eventId: 42, pack: null, isOnline: false });
    assert.ok(htmlOfflineMissing.includes('No offline pack downloaded for this event'));

    const htmlXss = mgr.buildPackBarHtml({
        eventId: 42,
        pack: null,
        isOnline: true,
        errorMessage: '<script>alert("xss")</script>'
    });
    assert.equal(htmlXss.includes('<script>'), false, 'Pack Bar must escape error messages');
    assert.ok(htmlXss.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'));
});

test('v160 (3): In-App /faq/ syncs Offline Mode, Sync Queue & Offline Check-In Pack guides through v160 while preserving FlameKeep, Sites & Contact Support security', async () => {
    const isolated = sharedIsolated;
    {
        const res = await isolated.request('/faq/');
        assert.equal(res.status, 200, 'GET /faq/ must return HTTP 200');
        assert.match(String(res.headers['content-type'] || ''), /text\/html/i);

        const staticFaqHtml = await fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');
        const renderedGuestHtml = renderFaqPageHtml({ authenticated: false });
        assert.equal(res.text, renderedGuestHtml, 'GET /faq/ must match renderFaqPageHtml({ authenticated: false })');
        assert.equal(staticFaqHtml, renderedGuestHtml, 'public/faq/index.html must match renderFaqPageHtml byte-for-byte');

        assert.equal(FAQ_ASSET_VERSION, '188', 'FAQ_ASSET_VERSION must be 160');
        assert.equal(FAQ_SECTIONS.length, 10, 'All 10 canonical FAQ sections must remain intact');
        assert.deepEqual(
            FAQ_AUDIENCE_TABS.map((t) => t.id),
            ['all', 'members', 'facilitators', 'leaders']
        );

        const requiredV160Phrases = [
            'v188 / Current Portal Features',
            // Guide 1: Using the Portal Offline
            'Using the Portal Offline',
            'Offline-Ready Screens',
            'Daily Manna',
            'Check-In QR',
            'Unified Calendar',
            'Worship Hub',
            'Weekly Prep',
            'FOG Arcade',
            'Online-Only Live &amp; Privacy Tools',
            'Silas AI',
            'FlameKeep',
            'Member Directory PII',
            'FOG Center Bookings',
            'Cover Board',
            'System Backups',
            // Guide 2: Offline Actions & Automatic Sync Queue
            'Automatic Sync Queue',
            'View Queue',
            'Sync All Now',
            'Retry',
            'Discard',
            'Private Journal',
            // Guide 3: Outreach Offline Check-In Pack
            'Outreach Offline Check-In Pack',
            'Download for Offline Check-In',
            'Names &amp; QR Codes Only',
            'zero contact info',
            '24 hours',
            'Purge',
            // Preserved core guides & Contact Support security
            'Sites Registry',
            'Sign in to message Support'
        ];

        for (const phrase of requiredV160Phrases) {
            assert.ok(
                res.text.toLowerCase().includes(phrase.toLowerCase()),
                `/faq/ must include "${phrase}"`
            );
        }

        // Security & hygiene checks
        assert.equal(/\bon(?:click|input|submit|change)\s*=/i.test(res.text), false, '/faq/ HTML must have ZERO inline handlers');
        assert.equal(/EmberCare|Ember Care/.test(res.text), false, '/faq/ HTML must have ZERO leftover EmberCare strings');
        assert.equal(faqEscapeHtml('<img src=x onerror="x">'), '&lt;img src=x onerror=&quot;x&quot;&gt;');

        // Wave 1 Contact Support security preserved (unauthenticated -> 401)
        const unauthSupportRes = await isolated.request('/api/help/contact-support', {
            method: 'POST',
            body: {
                name: 'Guest Test',
                email: 'guest@example.test',
                category: 'Technical Problem',
                message: 'Testing unauthenticated contact support protection in v160.'
            }
        });
        assert.equal(unauthSupportRes.status, 401, 'Unauthenticated Contact Support POST must remain 401');
    }
});

test('v160 (4): 100% index.html -> sw.js precache parity, v160 cache-busting, warm minimalist tokens, delegation & XSS contract', async () => {
    const [
        swSource,
        indexHtml,
        unifiedCss,
        checkinJs,
        faqShim
    ] = await Promise.all([
        fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-theme-unified.css'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-offline-checkin.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8')
    ]);

    // 1. Version bumps & precache parity
    assert.ok(swSource.includes("const CACHE_NAME = 'fog-portal-v188';"));
    assert.ok(swSource.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v188';"));
    assert.ok(swSource.includes("'/js/fog-offline-checkin.js?v=160'"));
    assert.ok(swSource.includes("'/js/app.js?v=13.42'"));
    assert.ok(swSource.includes("'/css/fog-theme-unified.css?v=160'"));
    assert.ok(swSource.includes("'/css/fog-faq.css?v=188'"));
    assert.ok(swSource.includes("'/js/fog-faq.js?v=188'"));

    assert.ok(indexHtml.includes('fog_sw_reloaded_v188'));
    assert.ok(indexHtml.includes('/js/fog-offline-checkin.js?v=160'));
    assert.ok(indexHtml.includes('/js/app.js?v=13.42'));
    assert.ok(indexHtml.includes('/css/fog-theme-unified.css?v=160'));
    assert.ok(faqShim.includes('/js/fog-faq.js?v=188'));

    assert.ok(
        indexHtml.indexOf('/js/fog-offline-checkin.js?v=160') < indexHtml.indexOf('/js/app.js?v=13.42'),
        'fog-offline-checkin.js must load BEFORE app.js'
    );

    const indexAssets = extractIndexLocalAssets(indexHtml);
    const missingFromSw = indexAssets.filter((url) => !swSource.includes(`'${url}'`));
    assert.deepEqual(missingFromSw, [], `100% of /css/* and /js/* in index.html must be in sw.js (missing: ${missingFromSw.join(', ')})`);

    // 2. #fogOfflineCheckinPackBar placement right under #activeEventDropdown
    const dropdownIdx = indexHtml.indexOf('id="activeEventDropdown"');
    const packBarIdx = indexHtml.indexOf('id="fogOfflineCheckinPackBar"');
    const countersIdx = indexHtml.indexOf('id="checkinCounters"');
    assert.ok(dropdownIdx > 0 && packBarIdx > dropdownIdx && packBarIdx < countersIdx, '#fogOfflineCheckinPackBar must be placed directly beneath #activeEventDropdown');
    assert.ok(indexHtml.includes('id="checkinWalkinOfflineNotice"'));
    assert.ok(indexHtml.includes('data-offline-qr-submit="1"'));

    // 3. Delegation, zero inline handlers & escapeHtml() in fog-offline-checkin.js
    assert.ok(checkinJs.includes('function escapeHtml('));
    assert.ok(checkinJs.includes('data-offline-pack-download'));
    assert.ok(checkinJs.includes('data-offline-pack-refresh'));
    assert.ok(checkinJs.includes('data-offline-pack-purge'));
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(checkinJs), false, 'fog-offline-checkin.js must have ZERO inline event handlers');

    // 4. Warm minimalist tokens preserved in fog-theme-unified.css
    for (const token of ['#FAF8F5', '#FFFFFF', '#EAE3DA', '#EA580C', '#FFF7ED', '#FDBA74', '#C2410C']) {
        assert.ok(unifiedCss.includes(token), `fog-theme-unified.css must preserve warm token ${token}`);
    }
    assert.ok(unifiedCss.includes('.fog-checkin-pack-bar'));
    assert.ok(unifiedCss.includes('.fog-checkin-pack-card--ready'));
});
