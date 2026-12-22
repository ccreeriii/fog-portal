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

function getRow(database, sql, params = []) {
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

function normalizeSetCookieList(header) {
    if (!header) return [];
    return Array.isArray(header) ? header.map(String) : [String(header)];
}

function extractCookiePair(setCookieHeaders, cookieName) {
    for (const raw of setCookieHeaders) {
        const firstPart = raw.split(';')[0] || '';
        const eq = firstPart.indexOf('=');
        if (eq > 0 && firstPart.slice(0, eq).trim() === cookieName) {
            return firstPart.trim();
        }
    }
    return null;
}

function findSetCookieHeader(setCookieHeaders, cookieName) {
    return setCookieHeaders.find(h => h.startsWith(`${cookieName}=`)) || null;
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
                contentDisposition: String(res.getHeader('content-disposition') || ''),
                location: String(res.getHeader('location') || ''),
                setCookies: normalizeSetCookieList(res.getHeader('set-cookie')),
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

        if (rawBody) {
            req.push(rawBody);
        }
        req.push(null);
    });
}

async function createIsolatedApplication() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-sprint1b-pass-forms-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'css', 'fog-forms.css'),
            path.join(temporaryRoot, 'public', 'css', 'fog-forms.css')
        );
        for (const directory of ['terms', 'privacy']) {
            await fsp.cp(
                path.join(repositoryRoot, 'public', directory),
                path.join(temporaryRoot, 'public', directory),
                { recursive: true }
            );
        }
        await fsp.writeFile(
            path.join(temporaryRoot, 'public', 'index.html'),
            '<!doctype html><title>Sprint 1B Pass and Forms Test</title>'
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

async function createAccountSession(isolated, { name, email, permissions = [], sessionId }) {
    const youth = await run(
        isolated.db,
        `INSERT INTO youth (name, age, email, qr_code) VALUES (?, ?, ?, ?)`,
        [name, 21, email, `QR-${sessionId}`]
    );
    const user = await run(
        isolated.db,
        `INSERT INTO users (username, password, permissions, youth_id, created_at) VALUES (?, ?, ?, ?, datetime('now'))`,
        [email, 'not-used-in-direct-session', JSON.stringify(permissions || []), youth.lastID]
    );
    await isolated.legalAcceptanceStore.acceptCurrentPolicies({
        userId: user.lastID,
        accepted: true
    });
    const now = Date.now();
    isolated.sessionStore.set(sessionId, {
        userId: user.lastID,
        youthId: youth.lastID,
        username: email,
        createdAt: now,
        expiresAt: now + 60 * 60 * 1000
    });
    return {
        youthId: youth.lastID,
        userId: user.lastID,
        email,
        cookie: `koinonia_session=${sessionId}`
    };
}

test('Sprint 1B Pass Link Lifecycle: provision, 365-day cookie login, open-redirect defense, rotation, and admin RBAC', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const member = await createAccountSession(isolated, {
            name: 'Juan Member',
            email: 'juan.member@test.local',
            permissions: null,
            sessionId: 'sess-member-pass-1'
        });
        const otherMember = await createAccountSession(isolated, {
            name: 'Maria Other',
            email: 'maria.other@test.local',
            permissions: null,
            sessionId: 'sess-other-member-1'
        });
        const admin = await createAccountSession(isolated, {
            name: 'Admin Shepherd',
            email: 'admin.shepherd@test.local',
            permissions: ['access_directory', 'access_permissions'],
            sessionId: 'sess-admin-pass-1'
        });

        // 1. Member auto-provisions their own pass on GET /api/pass/me
        const meRes = await isolated.request('/api/pass/me', { cookie: member.cookie });
        assert.equal(meRes.status, 200);
        assert.equal(meRes.json.success, true);
        assert.equal(meRes.json.active, true);
        assert.match(meRes.json.passUrl, /\/pass\/[A-Za-z0-9_-]{32,}$/);
        assert.equal(meRes.json.hasPin, false);
        assert.equal(meRes.json.pinUnlocked, false);

        const firstToken = meRes.json.passUrl.split('/pass/')[1];
        assert.ok(firstToken.length >= 32);

        // Verify raw token is NOT stored in plaintext in SQLite
        const storedRow = await getRow(isolated.db, `SELECT token_hash, token_enc FROM auth_pass_tokens WHERE youth_id = ?`, [member.youthId]);
        assert.ok(storedRow);
        assert.notEqual(storedRow.token_hash, firstToken);
        assert.equal(storedRow.token_enc.includes(firstToken), false);
        assert.match(storedRow.token_enc, /^v1:/);

        // 2. Public GET /pass/:token sets 365-day HTTP-only session cookie & redirects cleanly
        const loginRes = await isolated.request(`/pass/${encodeURIComponent(firstToken)}`);
        assert.equal(loginRes.status, 302);
        assert.equal(loginRes.location, '/?pass_login=1');
        const sessionCookieHeader = findSetCookieHeader(loginRes.setCookies, 'koinonia_session');
        assert.ok(sessionCookieHeader, 'must set koinonia_session cookie');
        assert.match(sessionCookieHeader, /HttpOnly/i);
        assert.match(sessionCookieHeader, /Max-Age=31536000/i, 'session Max-Age must be 365 days (31536000s)');

        const mintedSessionCookie = extractCookiePair(loginRes.setCookies, 'koinonia_session');
        assert.ok(mintedSessionCookie);

        // Minted cookie works immediately with /api/auth/me
        const authMeRes = await isolated.request('/api/auth/me', { cookie: mintedSessionCookie });
        assert.equal(authMeRes.status, 200);
        assert.equal(authMeRes.json.member.id, member.youthId);

        // 3. Open-redirect attempts safely fall back to '/'
        const evilProtoRel = await isolated.request(`/pass/${encodeURIComponent(firstToken)}?next=//evil.com/phish`);
        assert.equal(evilProtoRel.status, 302);
        assert.equal(evilProtoRel.location, '/');

        const evilAbs = await isolated.request(`/pass/${encodeURIComponent(firstToken)}?next=https://evil.com`);
        assert.equal(evilAbs.status, 302);
        assert.equal(evilAbs.location, '/');

        const evilBackslash = await isolated.request(`/pass/${encodeURIComponent(firstToken)}?next=/%5Cevil.com`);
        assert.equal(evilBackslash.status, 302);
        assert.equal(evilBackslash.location, '/');

        // Valid internal relative next path is honored
        const validNext = await isolated.request(`/pass/${encodeURIComponent(firstToken)}?next=/form/2027-facilitator-signup`);
        assert.equal(validNext.status, 302);
        assert.equal(validNext.location, '/form/2027-facilitator-signup');

        // 4. Unauthorized ordinary member CANNOT view or rotate another member's pass (403)
        const unauthGet = await isolated.request(`/api/pass/user/${member.youthId}`, { cookie: otherMember.cookie });
        assert.equal(unauthGet.status, 403);
        const unauthRotate = await isolated.request(`/api/pass/user/${member.youthId}/rotate`, {
            method: 'POST',
            cookie: otherMember.cookie
        });
        assert.equal(unauthRotate.status, 403);

        // 5. Authorized admin CAN view and rotate a member's pass
        const adminView = await isolated.request(`/api/pass/user/${member.youthId}`, { cookie: admin.cookie });
        assert.equal(adminView.status, 200);
        assert.equal(adminView.json.passUrl, meRes.json.passUrl);
        assert.ok(adminView.json.useCount >= 5);

        const rotateRes = await isolated.request('/api/pass/me/rotate', {
            method: 'POST',
            cookie: member.cookie
        });
        assert.equal(rotateRes.status, 200);
        assert.equal(rotateRes.json.success, true);
        const secondToken = rotateRes.json.passUrl.split('/pass/')[1];
        assert.notEqual(secondToken, firstToken);

        // 6. Old token is immediately invalidated after rotation
        const oldTokenRes = await isolated.request(`/pass/${encodeURIComponent(firstToken)}`);
        assert.equal(oldTokenRes.status, 404);
        assert.match(oldTokenRes.contentType, /text\/html/i);
        assert.ok(oldTokenRes.text.includes('No Longer Active'));

        // New token works!
        const newTokenRes = await isolated.request(`/pass/${encodeURIComponent(secondToken)}`);
        assert.equal(newTokenRes.status, 302);
        assert.equal(newTokenRes.location, '/?pass_login=1');
    } finally {
        await isolated.close();
    }
});

test('Sprint 1B 4-Digit PIN Lifecycle: setup, verify, 5-attempt lockout (429), logout clears PIN cookie, and admin reset', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const member = await createAccountSession(isolated, {
            name: 'Pedro Pin',
            email: 'pedro.pin@test.local',
            permissions: null,
            sessionId: 'sess-member-pin-1'
        });
        const admin = await createAccountSession(isolated, {
            name: 'Perm Admin',
            email: 'perm.admin@test.local',
            permissions: ['access_permissions'],
            sessionId: 'sess-admin-pin-1'
        });

        // Initial PIN status
        const status0 = await isolated.request('/api/pin/status', { cookie: member.cookie });
        assert.equal(status0.status, 200);
        assert.equal(status0.json.hasPin, false);
        assert.equal(status0.json.pinUnlocked, false);

        // Reject invalid non-4-digit PIN
        const badSetup = await isolated.request('/api/pin/setup', {
            method: 'POST',
            cookie: member.cookie,
            body: { pin: '12ab' }
        });
        assert.equal(badSetup.status, 400);

        // Setup valid 4-digit PIN -> sets HttpOnly fog_pin_unlock cookie
        const setupRes = await isolated.request('/api/pin/setup', {
            method: 'POST',
            cookie: member.cookie,
            body: { pin: '2580' }
        });
        assert.equal(setupRes.status, 200);
        assert.equal(setupRes.json.hasPin, true);
        assert.equal(setupRes.json.pinUnlocked, true);
        const pinCookieHeader = findSetCookieHeader(setupRes.setCookies, 'fog_pin_unlock');
        assert.ok(pinCookieHeader, 'must set fog_pin_unlock cookie');
        assert.match(pinCookieHeader, /HttpOnly/i);
        const pinCookie = extractCookiePair(setupRes.setCookies, 'fog_pin_unlock');
        assert.ok(pinCookie);

        // Status with PIN cookie reports unlocked
        const statusUnlocked = await isolated.request('/api/pin/status', {
            cookie: `${member.cookie}; ${pinCookie}`
        });
        assert.equal(statusUnlocked.status, 200);
        assert.equal(statusUnlocked.json.hasPin, true);
        assert.equal(statusUnlocked.json.pinUnlocked, true);

        // Verify with correct PIN works
        const verifyOk = await isolated.request('/api/pin/verify', {
            method: 'POST',
            cookie: member.cookie,
            body: { pin: '2580' }
        });
        assert.equal(verifyOk.status, 200);
        assert.equal(verifyOk.json.pinUnlocked, true);

        // 4 consecutive wrong PINs -> 401; 5th consecutive wrong PIN -> 429 lockout
        for (let attempt = 1; attempt <= 4; attempt += 1) {
            const wrong = await isolated.request('/api/pin/verify', {
                method: 'POST',
                cookie: member.cookie,
                body: { pin: '9999' }
            });
            assert.equal(wrong.status, 401, `Attempt ${attempt} must return 401`);
            assert.equal(wrong.json.failedAttempts, attempt);
        }
        const fifthWrong = await isolated.request('/api/pin/verify', {
            method: 'POST',
            cookie: member.cookie,
            body: { pin: '9999' }
        });
        assert.equal(fifthWrong.status, 429, '5th consecutive wrong attempt must trigger 429 lockout');
        assert.ok(fifthWrong.json.lockedUntil);

        // Even correct PIN is blocked while locked out (429)
        const duringLockout = await isolated.request('/api/pin/verify', {
            method: 'POST',
            cookie: member.cookie,
            body: { pin: '2580' }
        });
        assert.equal(duringLockout.status, 429);

        // Logout clears BOTH koinonia_session AND fog_pin_unlock cookies
        const logoutRes = await isolated.request('/api/logout', {
            method: 'POST',
            cookie: `${member.cookie}; ${pinCookie}`,
            body: {}
        });
        assert.equal(logoutRes.status, 200);
        const clearedPinCookie = findSetCookieHeader(logoutRes.setCookies, 'fog_pin_unlock');
        assert.ok(clearedPinCookie, 'logout must clear fog_pin_unlock cookie');
        assert.match(clearedPinCookie, /Max-Age=0/i);

        // Ordinary member cannot reset PIN (403)
        const other = await createAccountSession(isolated, {
            name: 'No Perm Member',
            email: 'noperm@test.local',
            permissions: null,
            sessionId: 'sess-noperm-pin-1'
        });
        const forbiddenReset = await isolated.request(`/api/pin/reset/${member.youthId}`, {
            method: 'POST',
            cookie: other.cookie
        });
        assert.equal(forbiddenReset.status, 403);

        // Admin with access_permissions resets member PIN
        const adminReset = await isolated.request(`/api/pin/reset/${member.youthId}`, {
            method: 'POST',
            cookie: admin.cookie
        });
        assert.equal(adminReset.status, 200);
        assert.equal(adminReset.json.reset, true);

        // Re-authenticate member and verify PIN was cleared
        const now = Date.now();
        isolated.sessionStore.set('sess-member-pin-2', {
            userId: member.userId,
            youthId: member.youthId,
            username: member.email,
            createdAt: now,
            expiresAt: now + 60 * 60 * 1000
        });
        const afterResetStatus = await isolated.request('/api/pin/status', {
            cookie: 'koinonia_session=sess-member-pin-2'
        });
        assert.equal(afterResetStatus.status, 200);
        assert.equal(afterResetStatus.json.hasPin, false);
        assert.equal(afterResetStatus.json.lockedUntil, null);
    } finally {
        await isolated.close();
    }
});

test('Sprint 1B FOG Forms Lifecycle: pre-seeded 2027 Facilitator Sign-Up, branching submit, analytics, RBAC, and CSV injection neutralization', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const leader = await createAccountSession(isolated, {
            name: 'Alpha Coordinator',
            email: 'alpha.coord@test.local',
            permissions: ['access_events'],
            sessionId: 'sess-forms-leader-1'
        });
        const ordinaryMember = await createAccountSession(isolated, {
            name: 'Regular Youth',
            email: 'regular.youth@test.local',
            permissions: null,
            sessionId: 'sess-forms-member-1'
        });

        // 1. Short shareable link redirects to /?form=2027-facilitator-signup
        const shortLinkRes = await isolated.request('/form/2027-facilitator-signup');
        assert.equal(shortLinkRes.status, 302);
        assert.equal(shortLinkRes.location, '/?form=2027-facilitator-signup');

        // 2. Pre-seeded 2027 Facilitator Sign-Up loads publicly without auth
        const pubRes = await isolated.request('/api/forms/public/2027-facilitator-signup');
        assert.equal(pubRes.status, 200);
        assert.equal(pubRes.json.success, true);
        assert.equal(pubRes.json.form.slug, '2027-facilitator-signup');
        assert.ok(pubRes.json.form.title.includes('2027 Alpha Youth Facilitator Sign-Up'));
        assert.equal(pubRes.json.form.responses, undefined, 'public endpoint must never leak responses');

        const schema = pubRes.json.form.schema;
        const sectionIds = schema.sections.map(s => s.id);
        assert.deepEqual(sectionIds, ['section_1', 'section_2a', 'section_2b', 'section_3', 'section_4']);

        // Verify Sinulog Weekend note & Jan 23 Session 2 exist
        const sec4 = schema.sections.find(s => s.id === 'section_4');
        const availQ = sec4.questions.find(q => q.id === 'jan_2027_availability');
        assert.ok(availQ.options.some(o => o.includes('Jan 16, 2027') && o.includes('Sinulog Weekend')));
        assert.ok(availQ.options.some(o => o.includes('Jan 23, 2027')));

        const sec3 = schema.sections.find(s => s.id === 'section_3');
        const heartOptions = sec3.questions.find(q => q.id === 'heart_checklist').options;
        assert.equal(heartOptions.length, 5);

        // 3. Validation rejects incomplete submission (missing required fields for chosen branch)
        const invalidSub = await isolated.request('/api/forms/2027-facilitator-signup/submit', {
            method: 'POST',
            body: {
                answers: {
                    full_name: 'Incomplete User',
                    facilitator_journey: 'new_facilitator'
                }
            }
        });
        assert.equal(invalidSub.status, 400);
        assert.equal(invalidSub.json.success, false);
        assert.ok(Array.isArray(invalidSub.json.missingFields) && invalidSub.json.missingFields.length > 0);

        // 4. Submit Brand-New Facilitator (2A) response with CSV formula injection payload in name/text
        const newFacSubmit = await isolated.request('/api/forms/2027-facilitator-signup/submit', {
            method: 'POST',
            cookie: ordinaryMember.cookie,
            body: {
                answers: {
                    full_name: '=HYPERLINK("http://evil.test","Click")',
                    nickname_fb: '@EvilHandle',
                    age_group: '19–22 (College / Young Adult)',
                    alpha_batch: 'Alpha Youth 2025 / 2026',
                    facilitator_journey: 'new_facilitator',
                    new_excitement: '+SUM(1,2) Excited to serve!',
                    new_starting_style: 'Co-facilitating alongside an experienced facilitator',
                    new_nervous: ['Awkward silences in small group discussions'],
                    new_nervous__other: '-CMD|calc',
                    heart_checklist: heartOptions,
                    service_contexts: ['Senior High (16–18)', 'External Schools & Campus Alpha'],
                    jan_2027_availability: [
                        'Sat, Jan 16, 2027 (Session 1 — Note: Sinulog Weekend)',
                        'Sat, Jan 23, 2027 (Session 2)'
                    ],
                    prayer_or_notes: 'Please pray for courage!'
                }
            }
        });
        assert.equal(newFacSubmit.status, 201);
        assert.equal(newFacSubmit.json.success, true);
        assert.equal(newFacSubmit.json.branch_key, 'new_facilitator');
        assert.ok(newFacSubmit.json.responseId > 0);

        // Verify logged-in youth_id was auto-attached
        const savedResp1 = await getRow(isolated.db, `SELECT youth_id, branch_key FROM fog_form_responses WHERE id = ?`, [newFacSubmit.json.responseId]);
        assert.equal(savedResp1.youth_id, ordinaryMember.youthId);
        assert.equal(savedResp1.branch_key, 'new_facilitator');

        // 5. Submit Returning Facilitator (2B) response as public guest (no cookie)
        const retFacSubmit = await isolated.request('/api/forms/2027-facilitator-signup/submit', {
            method: 'POST',
            body: {
                answers: {
                    full_name: 'Kuya Marco',
                    nickname_fb: 'Marco Santos',
                    age_group: '23–25 (Young Professional)',
                    alpha_batch: 'Alpha Youth Batch 2',
                    facilitator_journey: 'returning_facilitator',
                    ret_highlight: 'Watching quiet guests open up on Alpha Weekend!',
                    ret_mentoring: "Yes, I'd love to mentor a new co-facilitator!",
                    ret_refresher_topics: ['Mentoring and empowering a new co-facilitator'],
                    heart_checklist: heartOptions,
                    service_contexts: ['College / Young Adults (19–25)', 'External Parishes & Community Outreaches'],
                    jan_2027_availability: [
                        'Sat, Jan 23, 2027 (Session 2)',
                        'Weekday evening online kickoff via Google Meet'
                    ]
                }
            }
        });
        assert.equal(retFacSubmit.status, 201);
        assert.equal(retFacSubmit.json.success, true);
        assert.equal(retFacSubmit.json.branch_key, 'returning_facilitator');

        // 6. Ordinary member gets 403 on leader endpoints (/api/forms, analytics, CSV export)
        const formId = pubRes.json.form.id;
        const memberList = await isolated.request('/api/forms', { cookie: ordinaryMember.cookie });
        assert.equal(memberList.status, 403);
        const memberAnalytics = await isolated.request(`/api/forms/${formId}/analytics`, { cookie: ordinaryMember.cookie });
        assert.equal(memberAnalytics.status, 403);
        const memberCsv = await isolated.request(`/api/forms/${formId}/export.csv`, { cookie: ordinaryMember.cookie });
        assert.equal(memberCsv.status, 403);

        // 7. Leader lists forms and inspects live analytics
        const leaderList = await isolated.request('/api/forms', { cookie: leader.cookie });
        assert.equal(leaderList.status, 200);
        const seededFormSummary = leaderList.json.forms.find(f => f.slug === '2027-facilitator-signup');
        assert.ok(seededFormSummary);
        assert.equal(seededFormSummary.response_count, 2);

        const analyticsRes = await isolated.request(`/api/forms/${formId}/analytics`, { cookie: leader.cookie });
        assert.equal(analyticsRes.status, 200);
        assert.equal(analyticsRes.json.totalResponses, 2);
        const newBranchStat = analyticsRes.json.branchBreakdown.find(b => b.key === 'new_facilitator');
        const retBranchStat = analyticsRes.json.branchBreakdown.find(b => b.key === 'returning_facilitator');
        assert.equal(newBranchStat.count, 1);
        assert.equal(newBranchStat.percentage, 50);
        assert.equal(retBranchStat.count, 1);
        assert.equal(retBranchStat.percentage, 50);

        // Check per-option percentages on Jan 2027 availability
        const availAnalytics = analyticsRes.json.questions.find(q => q.id === 'jan_2027_availability');
        const jan23Opt = availAnalytics.options.find(o => o.value.includes('Jan 23, 2027'));
        const jan16Opt = availAnalytics.options.find(o => o.value.includes('Jan 16, 2027'));
        assert.equal(jan23Opt.count, 2);
        assert.equal(jan23Opt.percentage, 100);
        assert.equal(jan16Opt.count, 1);
        assert.equal(jan16Opt.percentage, 50);

        // Branch filter query param returns only matching branch
        const filteredAnalytics = await isolated.request(`/api/forms/${formId}/analytics?branch=returning_facilitator`, {
            cookie: leader.cookie
        });
        assert.equal(filteredAnalytics.status, 200);
        assert.equal(filteredAnalytics.json.totalResponses, 2);
        assert.equal(filteredAnalytics.json.filteredResponsesCount, 1);
        assert.equal(filteredAnalytics.json.responses.length, 1);
        assert.equal(filteredAnalytics.json.responses[0].respondent_name, 'Kuya Marco');

        // 8. CSV export includes UTF-8 BOM and strictly neutralizes =, +, -, @ formula injection
        const csvRes = await isolated.request(`/api/forms/${formId}/export.csv`, { cookie: leader.cookie });
        assert.equal(csvRes.status, 200);
        assert.match(csvRes.contentType, /text\/csv/i);
        assert.equal(csvRes.text.charCodeAt(0), 0xFEFF, 'CSV export must start with UTF-8 BOM');
        assert.ok(csvRes.text.includes('"=HYPERLINK') === false, 'unneutralized =HYPERLINK formula must not appear');
        assert.ok(csvRes.text.includes("'=HYPERLINK("), '=HYPERLINK must be prefixed with single quote');
        assert.ok(csvRes.text.includes("'@EvilHandle"), '@ prefix must be neutralized');
        assert.ok(csvRes.text.includes("'+SUM(1,2)"), '+ prefix must be neutralized');

        // 9. Leader can create and update a custom form
        const createRes = await isolated.request('/api/forms', {
            method: 'POST',
            cookie: leader.cookie,
            body: {
                title: 'Quick Feedback Form',
                slug: 'quick-feedback-2027',
                status: 'active',
                allow_public: true,
                schema: {
                    version: 1,
                    sections: [{
                        id: 's1',
                        title: 'Feedback',
                        questions: [{ id: 'rating', type: 'scale', label: 'How was tonight?', required: true }]
                    }]
                }
            }
        });
        assert.equal(createRes.status, 201);
        assert.equal(createRes.json.form.slug, 'quick-feedback-2027');

        const updateRes = await isolated.request(`/api/forms/${createRes.json.form.id}`, {
            method: 'PUT',
            cookie: leader.cookie,
            body: { status: 'closed' }
        });
        assert.equal(updateRes.status, 200);
        assert.equal(updateRes.json.form.status, 'closed');

        // Verify human-readable branch_label on seeded 2027-facilitator-signup analytics
        const retResp = analyticsRes.json.responses.find(r => r.branch_key === 'returning_facilitator');
        const newResp = analyticsRes.json.responses.find(r => r.branch_key === 'new_facilitator');
        assert.ok(retResp && typeof retResp.branch_label === 'string' && retResp.branch_label.includes('Returning Facilitator'));
        assert.ok(newResp && typeof newResp.branch_label === 'string' && newResp.branch_label.includes('Brand-New Facilitator'));
    } finally {
        await isolated.close();
    }
});

test('Sprint 1B Polish Studio v2: 11 field types, conditional logic, Google Forms routing, image upload, schedule/one-per-user, and response delete', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const leader = await createAccountSession(isolated, {
            name: 'Studio Leader',
            email: 'studio.leader@test.local',
            permissions: ['access_events'],
            sessionId: 'sess-studio-leader-1'
        });
        const member = await createAccountSession(isolated, {
            name: 'Studio Youth',
            email: 'studio.youth@test.local',
            permissions: null,
            sessionId: 'sess-studio-member-1'
        });

        // 0. Verify /css/fog-forms.css is served cleanly (200)
        const cssRes = await isolated.request('/css/fog-forms.css');
        assert.equal(cssRes.status, 200);
        assert.ok(cssRes.text.includes('.fog-studio-modal'));

        // 1. Image upload validation: valid 1x1 PNG succeeds; .exe / .html / spoofed content rejected; non-leader gets 403
        const validPngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=';
        const validPngDataUrl = `data:image/png;base64,${validPngBase64}`;

        const unauthUpload = await isolated.request('/api/forms/upload-image', {
            method: 'POST',
            cookie: member.cookie,
            body: { dataUrl: validPngDataUrl, filename: 'banner.png' }
        });
        assert.equal(unauthUpload.status, 403);

        const exeUpload = await isolated.request('/api/forms/upload-image', {
            method: 'POST',
            cookie: leader.cookie,
            body: { dataUrl: validPngDataUrl, filename: 'malware.exe' }
        });
        assert.equal(exeUpload.status, 400);

        const htmlUpload = await isolated.request('/api/forms/upload-image', {
            method: 'POST',
            cookie: leader.cookie,
            body: { dataUrl: 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==', filename: 'xss.html' }
        });
        assert.equal(htmlUpload.status, 400);

        const spoofedPngUpload = await isolated.request('/api/forms/upload-image', {
            method: 'POST',
            cookie: leader.cookie,
            body: { dataUrl: 'data:image/png;base64,SGVsbG8gV29ybGQ=', filename: 'fake.png' }
        });
        assert.equal(spoofedPngUpload.status, 400);

        const goodUpload = await isolated.request('/api/forms/upload-image', {
            method: 'POST',
            cookie: leader.cookie,
            body: { dataUrl: validPngDataUrl, filename: 'camp-banner.png' }
        });
        assert.equal(goodUpload.status, 200);
        assert.equal(goodUpload.json.success, true);
        assert.match(goodUpload.json.url, /^\/uploads\/forms\/form-[a-z0-9-]+\.png$/i);

        // Uploaded image is served statically
        const servedImg = await isolated.request(goodUpload.json.url);
        assert.equal(servedImg.status, 200);

        // 2. Create Studio v2 form with banner, themeColor, 11 field types + image_block, conditional logic, and goToSectionId routing
        const studioCreate = await isolated.request('/api/forms', {
            method: 'POST',
            cookie: leader.cookie,
            body: {
                title: 'Youth Camp Studio v2 Registration',
                slug: 'youth-camp-v2',
                status: 'active',
                allow_public: true,
                schema: {
                    version: 2,
                    bannerImageUrl: goodUpload.json.url,
                    themeColor: '#4F46E5',
                    submitLabel: 'Register Now',
                    oneResponsePerUser: true,
                    sections: [
                        {
                            id: 'sec_intro',
                            title: 'Intro & RSVP',
                            questions: [
                                {
                                    id: 'banner_info',
                                    type: 'image_block',
                                    label: 'Camp Flyer',
                                    imageUrl: goodUpload.json.url,
                                    caption: 'See you at Camp!'
                                },
                                {
                                    id: 'full_name',
                                    type: 'short_text',
                                    label: 'Full Name',
                                    required: true
                                },
                                {
                                    id: 'email_addr',
                                    type: 'email',
                                    label: 'Email',
                                    required: true
                                },
                                {
                                    id: 'mobile_num',
                                    type: 'phone',
                                    label: 'Mobile Number',
                                    required: false
                                },
                                {
                                    id: 'attending',
                                    type: 'radio',
                                    label: 'Are you attending?',
                                    required: true,
                                    routeByAnswer: true,
                                    options: [
                                        { value: 'yes_camp', label: 'Yes, count me in!', goToSectionId: 'sec_details' },
                                        { value: 'no_camp', label: 'Cannot make it this time', goToSectionId: '__submit__' }
                                    ]
                                },
                                {
                                    id: 'has_allergies',
                                    type: 'dropdown',
                                    label: 'Any food allergies?',
                                    required: true,
                                    options: ['No', 'Yes']
                                },
                                {
                                    id: 'allergy_notes',
                                    type: 'short_text',
                                    label: 'Please list your allergies',
                                    required: true,
                                    condition: {
                                        enabled: true,
                                        sourceQuestionId: 'has_allergies',
                                        operator: 'equals',
                                        value: 'Yes'
                                    }
                                }
                            ]
                        },
                        {
                            id: 'sec_details',
                            title: 'Camp Preferences',
                            questions: [
                                {
                                    id: 'arrival_date',
                                    type: 'date',
                                    label: 'Preferred Arrival Date',
                                    required: true
                                },
                                {
                                    id: 'arrival_time',
                                    type: 'time',
                                    label: 'Arrival Time',
                                    required: false
                                },
                                {
                                    id: 'excitement_scale',
                                    type: 'scale',
                                    label: 'Excitement Level',
                                    required: true,
                                    scaleMin: 1,
                                    scaleMax: 10,
                                    minLabel: 'Chill',
                                    maxLabel: 'Hyped!'
                                },
                                {
                                    id: 'past_camp_rating',
                                    type: 'rating',
                                    label: 'Rate Last Year Camp',
                                    required: true
                                }
                            ]
                        }
                    ]
                }
            }
        });
        assert.equal(studioCreate.status, 201);
        assert.equal(studioCreate.json.form.schema.themeColor, '#4F46E5');
        assert.equal(studioCreate.json.form.schema.bannerImageUrl, goodUpload.json.url);
        const studioFormId = studioCreate.json.form.id;

        // 3. Conditional logic enforcement: when has_allergies='Yes', allergy_notes IS required (400 if omitted)
        const missingConditional = await isolated.request('/api/forms/youth-camp-v2/submit', {
            method: 'POST',
            body: {
                answers: {
                    full_name: 'Ana Conditional',
                    email_addr: 'ana@test.local',
                    attending: 'no_camp',
                    has_allergies: 'Yes'
                }
            }
        });
        assert.equal(missingConditional.status, 400);
        assert.ok(missingConditional.json.missingFields.some(f => f.id === 'allergy_notes'));

        // 4. Google Forms __submit__ routing + hidden conditional field skipped:
        //    attending='no_camp' routes to __submit__ (skipping sec_details required fields),
        //    has_allergies='No' hides allergy_notes (skipping required allergy_notes).
        const skipSubmit = await isolated.request('/api/forms/youth-camp-v2/submit', {
            method: 'POST',
            body: {
                answers: {
                    full_name: 'Carlos Decline',
                    email_addr: 'carlos@test.local',
                    attending: 'no_camp',
                    has_allergies: 'No'
                }
            }
        });
        assert.equal(skipSubmit.status, 201);
        assert.equal(skipSubmit.json.branch_key, 'no_camp');

        // 5. Full submit going to sec_details with all new field types + oneResponsePerUser check
        const fullSubmit = await isolated.request('/api/forms/youth-camp-v2/submit', {
            method: 'POST',
            cookie: member.cookie,
            body: {
                answers: {
                    full_name: 'Studio Youth',
                    email_addr: 'studio.youth@test.local',
                    mobile_num: '09171234567',
                    attending: 'yes_camp',
                    has_allergies: 'Yes',
                    allergy_notes: 'Peanuts',
                    arrival_date: '2027-05-15',
                    arrival_time: '08:30',
                    excitement_scale: '9',
                    past_camp_rating: '5'
                }
            }
        });
        assert.equal(fullSubmit.status, 201);
        assert.equal(fullSubmit.json.branch_key, 'yes_camp');

        // Second submission by same logged-in member blocked (409) by oneResponsePerUser
        const dupSubmit = await isolated.request('/api/forms/youth-camp-v2/submit', {
            method: 'POST',
            cookie: member.cookie,
            body: {
                answers: {
                    full_name: 'Studio Youth',
                    email_addr: 'studio.youth@test.local',
                    attending: 'no_camp',
                    has_allergies: 'No'
                }
            }
        });
        assert.equal(dupSubmit.status, 409);

        // 6. Analytics returns human-readable branch_label, chronological timeline, scale average, rating average, dropdown counts, and sections metadata
        const studioAnalytics = await isolated.request(`/api/forms/${studioFormId}/analytics`, { cookie: leader.cookie });
        assert.equal(studioAnalytics.status, 200);
        assert.equal(studioAnalytics.json.totalResponses, 2);
        assert.ok(Array.isArray(studioAnalytics.json.timeline) && studioAnalytics.json.timeline.length >= 1, 'analytics must include non-empty timeline');
        const timelineTotal = studioAnalytics.json.timeline.reduce((sum, pt) => sum + Number(pt.count || 0), 0);
        assert.equal(timelineTotal, 2, 'timeline counts must match filtered response count');
        for (let i = 0; i < studioAnalytics.json.timeline.length; i += 1) {
            const pt = studioAnalytics.json.timeline[i];
            assert.match(pt.date, /^\d{4}-\d{2}-\d{2}$/);
            assert.ok(typeof pt.label === 'string' && pt.label.length > 0);
            if (i > 0) {
                assert.ok(studioAnalytics.json.timeline[i - 1].date <= pt.date, 'timeline must be sorted chronologically');
            }
        }
        const yesResp = studioAnalytics.json.responses.find(r => r.branch_key === 'yes_camp');
        assert.equal(yesResp.branch_label, 'Yes, count me in!');
        const scaleQ = studioAnalytics.json.questions.find(q => q.id === 'excitement_scale');
        assert.equal(scaleQ.average, 9);
        const ratingQ = studioAnalytics.json.questions.find(q => q.id === 'past_camp_rating');
        assert.equal(ratingQ.average, 5);
        assert.ok(Array.isArray(studioAnalytics.json.sections) && studioAnalytics.json.sections.length === 2);

        // 7. Single-response delete RBAC & cleanup
        const unauthDelete = await isolated.request(`/api/forms/${studioFormId}/responses/${skipSubmit.json.responseId}`, {
            method: 'DELETE',
            cookie: member.cookie
        });
        assert.equal(unauthDelete.status, 403);

        const leaderDelete = await isolated.request(`/api/forms/${studioFormId}/responses/${skipSubmit.json.responseId}`, {
            method: 'DELETE',
            cookie: leader.cookie
        });
        assert.equal(leaderDelete.status, 200);
        assert.equal(leaderDelete.json.deletedId, skipSubmit.json.responseId);

        const afterDeleteAnalytics = await isolated.request(`/api/forms/${studioFormId}/analytics`, { cookie: leader.cookie });
        assert.equal(afterDeleteAnalytics.status, 200);
        assert.equal(afterDeleteAnalytics.json.totalResponses, 1);

        // 8. Schedule enforcement (openAt in future rejects submissions with 403)
        const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        const schedUpdate = await isolated.request(`/api/forms/${studioFormId}`, {
            method: 'PUT',
            cookie: leader.cookie,
            body: {
                schema: {
                    ...studioCreate.json.form.schema,
                    openAt: futureDate
                }
            }
        });
        assert.equal(schedUpdate.status, 200);

        const earlySubmit = await isolated.request('/api/forms/youth-camp-v2/submit', {
            method: 'POST',
            body: {
                answers: {
                    full_name: 'Too Early',
                    email_addr: 'early@test.local',
                    attending: 'no_camp',
                    has_allergies: 'No'
                }
            }
        });
        assert.equal(earlySubmit.status, 403);
    } finally {
        await isolated.close();
    }
});

test('Sprint 1B Frontend Security, Cache-Busting v129, Modal Scroll, SVG Charts, Pagination, and XSS Contract', async () => {
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const passJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-pass.js'), 'utf8');
    const formsJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-forms.js'), 'utf8');
    const formsCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-forms.css'), 'utf8');

    assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v168'"));
    assert.ok(sw.includes('/js/app.js?v=13.42'));
    assert.ok(sw.includes('/js/fog-pass.js?v=153'));
    assert.ok(sw.includes('/css/fog-forms.css?v=1b4'));
    assert.ok(sw.includes('/js/fog-forms.js?v=1b4'));

    assert.ok(html.includes('fog_sw_reloaded_v168'));
    assert.ok(html.includes('/js/app.js?v=13.42'));
    assert.ok(html.includes('/js/fog-pass.js?v=153'));
    assert.ok(html.includes('/css/fog-forms.css?v=1b4'));
    assert.ok(html.includes('/js/fog-forms.js?v=1b4'));

    // Dedicated stylesheet + flex-scroll regression guards
    assert.ok(formsCss.includes('.fog-studio-modal'));
    assert.ok(formsCss.includes('.fog-resp-row'));
    assert.ok(formsCss.includes('min-height: 0;'), 'modal scroll body must set min-height: 0');
    assert.ok(formsCss.includes('-webkit-overflow-scrolling: touch;'), 'modal scroll body must set -webkit-overflow-scrolling: touch');
    assert.ok(formsCss.includes('overscroll-behavior: contain;'), 'modal scroll body must contain overscroll');

    // Inline SVG chart renderers (offline, zero CDN)
    assert.ok(formsJs.includes('function renderSvgDonutChart('), 'fog-forms.js must include SVG Donut/Pie chart renderer');
    assert.ok(formsJs.includes('function renderSvgVerticalColumnChart('), 'fog-forms.js must include SVG Vertical Column chart renderer');
    assert.ok(formsJs.includes('function renderSvgTrendLineChart('), 'fog-forms.js must include SVG Trend Line chart renderer');

    // Pagination options (10, 20, 30, 50, all) contract
    assert.ok(formsJs.includes('value="10"'));
    assert.ok(formsJs.includes('value="20"'));
    assert.ok(formsJs.includes('value="30"'));
    assert.ok(formsJs.includes('value="50"'));
    assert.ok(formsJs.includes('value="all"'));

    // XSS & clean modular contract
    assert.ok(passJs.includes('window.FogPass = FogPass;'));
    assert.ok(passJs.includes('requireSensitivePin'));
    assert.ok(passJs.includes('function escapeHtml('));
    assert.equal(/\bonclick\s*=/i.test(passJs), false, 'fog-pass.js must not inject inline onclick attributes');

    assert.ok(formsJs.includes('window.FogForms = FogForms;'));
    assert.ok(formsJs.includes('function escapeHtml('));
    assert.equal(/\bonclick\s*=/i.test(formsJs), false, 'fog-forms.js must not inject inline onclick attributes');
});
