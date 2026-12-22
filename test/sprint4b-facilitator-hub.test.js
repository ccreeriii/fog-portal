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
    initFacilitatorHubSchema,
    getManilaTodayYmd,
    addDaysYmd
} = require('../lib/facilitator-hub-schema');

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
            } catch {
                json = null;
            }
            resolve({
                status: res.statusCode,
                contentType: String(res.getHeader('content-type') || ''),
                nosniff: String(res.getHeader('x-content-type-options') || ''),
                cacheControl: String(res.getHeader('cache-control') || ''),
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
        res.once('error', err => {
            if (!settled) {
                settled = true;
                reject(err);
            }
        });

        app(req, res, err => {
            if (!settled) {
                settled = true;
                if (err) reject(err);
                else {
                    res.statusCode = 404;
                    resolve({ status: 404, contentType: '', nosniff: '', cacheControl: '', json: null, text: '' });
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
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-sprint4b-fhub-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });

        await fsp.cp(
            path.join(repositoryRoot, 'public', 'css', 'facilitator-hub.css'),
            path.join(temporaryRoot, 'public', 'css', 'facilitator-hub.css')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'js', 'facilitator-hub.js'),
            path.join(temporaryRoot, 'public', 'js', 'facilitator-hub.js')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'js', 'embercare.js'),
            path.join(temporaryRoot, 'public', 'js', 'embercare.js')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'js', 'fog-equip.js'),
            path.join(temporaryRoot, 'public', 'js', 'fog-equip.js')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'sw.js'),
            path.join(temporaryRoot, 'public', 'sw.js')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'index.html'),
            path.join(temporaryRoot, 'public', 'index.html')
        );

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
            email = null,
            mobile = null,
            birthday = null
        }) {
            const qrCode = `QR-${username.toUpperCase()}-${Math.random().toString(16).slice(2, 6)}`;
            const yRes = await run(
                application.db,
                `INSERT INTO youth (name, email, mobile, birthday, qr_code, created_at)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [name, email, mobile, birthday, qrCode, '2026-01-01 10:00:00']
            );
            const youthId = yRes.lastID;

            const uRes = await run(
                application.db,
                `INSERT INTO users (username, password, permissions, youth_id, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                [username, 'hash-placeholder', JSON.stringify(permissions), youthId, '2026-01-01 10:00:00']
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `sess-${username}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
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

test('Sprint 4B (1): RBAC access control, starter Alpha Youth 2027 Prep Cards, Lead CRUD & readiness check-in toggle', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const ordinary = await isolated.createUserSession({
            name: 'Ordinary Youth',
            username: 'youth.ordinary',
            permissions: []
        });
        const lead = await isolated.createUserSession({
            name: 'Pastor Lead',
            username: 'shepherd.lead',
            permissions: ['access_shepherd_lead']
        });
        const facilitator = await isolated.createUserSession({
            name: 'Active Facilitator',
            username: 'fac.active',
            permissions: ['access_facilitator_care']
        });
        const dynamicCoLeader = await isolated.createUserSession({
            name: 'Dynamic Co-Leader',
            username: 'fac.coleader',
            permissions: []
        });

        // Make dynamicCoLeader a Fire Circle co_leader_id without explicit permissions
        await run(
            isolated.db,
            `INSERT INTO small_groups (name, leader_id, co_leader_id, group_type, created_at)
             VALUES (?, ?, ?, 'fire_circle', '2026-01-01 10:00:00')`,
            ['Fire Circle North', facilitator.youthId, dynamicCoLeader.youthId]
        );

        // 1. Unauthenticated -> 401 across all hub endpoints
        for (const [method, url] of [
            ['GET', '/api/facilitator-hub/overview'],
            ['POST', '/api/facilitator-hub/prep'],
            ['POST', '/api/facilitator-hub/debriefs'],
            ['POST', '/api/facilitator-hub/covers']
        ]) {
            const res = await isolated.request(url, { method, body: method === 'POST' ? {} : undefined });
            assert.equal(res.status, 401, `Unauth ${method} ${url} must return 401`);
        }

        // 2. Ordinary youth without permissions or leadership -> 403 across all hub endpoints
        for (const [method, url] of [
            ['GET', '/api/facilitator-hub/overview'],
            ['POST', '/api/facilitator-hub/prep'],
            ['POST', '/api/facilitator-hub/debriefs'],
            ['POST', '/api/facilitator-hub/covers']
        ]) {
            const res = await isolated.request(url, {
                method,
                cookie: ordinary.cookie,
                body: method === 'POST' ? {} : undefined
            });
            assert.equal(res.status, 403, `Ordinary member ${method} ${url} must return 403`);
        }

        // 3. Dynamic co-leader with empty permissions IS allowed
        const dynRes = await isolated.request('/api/facilitator-hub/overview', {
            cookie: dynamicCoLeader.cookie
        });
        assert.equal(dynRes.status, 200);
        assert.equal(dynRes.json.access.allowed, true);
        assert.equal(dynRes.json.access.hasCareScope, true);
        assert.equal(dynRes.json.access.isLead, false);

        // 4. Pre-seeded Alpha Youth 2027 starter Prep Cards exist and schema init is idempotent
        const leadOverview = await isolated.request('/api/facilitator-hub/overview', {
            cookie: lead.cookie
        });
        assert.equal(leadOverview.status, 200);
        assert.equal(leadOverview.json.prep_sessions.length, 2);
        assert.equal(leadOverview.json.prep_sessions[0].title, 'Life: Is This It?');
        assert.equal(leadOverview.json.prep_sessions[1].title, 'Jesus: Who Is He?');

        await initFacilitatorHubSchema(isolated.db);
        const countAfterReinit = await get(isolated.db, `SELECT COUNT(*) AS cnt FROM facilitator_prep_sessions`);
        assert.equal(countAfterReinit.cnt, 2, 'initFacilitatorHubSchema must NOT duplicate starter prep cards');

        // 5. Non-lead cannot create, edit, or delete Prep Cards (403)
        const seededPrepId = leadOverview.json.prep_sessions[0].id;
        const facCreate = await isolated.request('/api/facilitator-hub/prep', {
            method: 'POST',
            cookie: facilitator.cookie,
            body: { title: 'Unauthorized', session_date: '2027-01-16' }
        });
        assert.equal(facCreate.status, 403);

        const facEdit = await isolated.request(`/api/facilitator-hub/prep/${seededPrepId}`, {
            method: 'PUT',
            cookie: facilitator.cookie,
            body: { title: 'Hacked' }
        });
        assert.equal(facEdit.status, 403);

        const facDel = await isolated.request(`/api/facilitator-hub/prep/${seededPrepId}`, {
            method: 'DELETE',
            cookie: facilitator.cookie
        });
        assert.equal(facDel.status, 403);

        // 6. Lead rejects javascript: URL and succeeds on valid create/edit/delete
        const badUrlRes = await isolated.request('/api/facilitator-hub/prep', {
            method: 'POST',
            cookie: lead.cookie,
            body: {
                title: 'Bad Link Week',
                session_date: '2027-01-23',
                episode_link: 'javascript:alert(1)'
            }
        });
        assert.equal(badUrlRes.status, 400, 'Non-http(s) episode_link must be rejected');

        const createRes = await isolated.request('/api/facilitator-hub/prep', {
            method: 'POST',
            cookie: lead.cookie,
            body: {
                series_name: 'Alpha Youth 2027',
                week_number: 3,
                title: 'Cross: Why Did Jesus Die?',
                session_date: '2027-01-23',
                episode_link: 'https://alphayouth.org/week-3',
                icebreaker: 'One word for your week',
                discussion_questions: ['What stood out?', 'Why does forgiveness matter?'],
                facilitator_pairings: [{ group_name: 'Fire Circle North', lead_name: 'Active Facilitator' }],
                host_notes: 'Keep space for quiet reflection.'
            }
        });
        assert.equal(createRes.status, 201);
        const createdPrepId = createRes.json.prep_session.id;

        const editRes = await isolated.request(`/api/facilitator-hub/prep/${createdPrepId}`, {
            method: 'PUT',
            cookie: lead.cookie,
            body: {
                title: 'Cross: Why Did Jesus Die? (Updated)',
                status: 'published'
            }
        });
        assert.equal(editRes.status, 200);
        assert.equal(editRes.json.prep_session.title, 'Cross: Why Did Jesus Die? (Updated)');

        // 7. Readiness check-in toggles cleanly between ready and need_help
        const readyRes = await isolated.request(`/api/facilitator-hub/prep/${createdPrepId}/ready`, {
            method: 'POST',
            cookie: facilitator.cookie,
            body: { status: 'ready' }
        });
        assert.equal(readyRes.status, 200);
        assert.equal(readyRes.json.my_ready_status, 'ready');
        assert.equal(readyRes.json.ready_count, 1);
        assert.deepEqual(readyRes.json.ready_names, ['Active Facilitator']);

        const helpRes = await isolated.request(`/api/facilitator-hub/prep/${createdPrepId}/ready`, {
            method: 'POST',
            cookie: facilitator.cookie,
            body: { status: 'need_help' }
        });
        assert.equal(helpRes.status, 200);
        assert.equal(helpRes.json.my_ready_status, 'need_help');
        assert.equal(helpRes.json.ready_count, 0);
        assert.equal(helpRes.json.need_help_count, 1);
        assert.deepEqual(helpRes.json.need_help_names, ['Active Facilitator']);

        // Lead deletes the prep card and checkins are cleaned up
        const delRes = await isolated.request(`/api/facilitator-hub/prep/${createdPrepId}`, {
            method: 'DELETE',
            cookie: lead.cookie
        });
        assert.equal(delRes.status, 200);
        const orphanCheckins = await all(
            isolated.db,
            `SELECT * FROM facilitator_prep_checkins WHERE prep_session_id = ?`,
            [createdPrepId]
        );
        assert.equal(orphanCheckins.length, 0);
    } finally {
        await isolated.close();
    }
});

test('Sprint 4B (2): 30-Second Debrief Pulse, EmberCare Bridge scoping, Trainee isolation & zero text in activity_logs', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const lead = await isolated.createUserSession({
            name: 'Shepherd Lead',
            username: 'debrief.lead',
            permissions: ['access_shepherd_lead']
        });
        const facilitator = await isolated.createUserSession({
            name: 'Circle Leader',
            username: 'debrief.fac',
            permissions: ['access_facilitator_care']
        });
        const trainee = await isolated.createUserSession({
            name: 'New Trainee',
            username: 'debrief.trainee',
            permissions: ['access_facilitator_trainee']
        });
        const inScopeYouth = await isolated.createUserSession({
            name: 'Mika InScope',
            username: 'youth.inscope',
            email: 'mika@private.test',
            mobile: '09170001111'
        });
        const outOfScopeYouth = await isolated.createUserSession({
            name: 'Jude OutScope',
            username: 'youth.outscope',
            email: 'jude@private.test',
            mobile: '09170002222'
        });

        // Create Fire Circle led by facilitator containing ONLY inScopeYouth
        const grpRes = await run(
            isolated.db,
            `INSERT INTO small_groups (name, leader_id, group_type, created_at)
             VALUES ('Fire Circle Alpha', ?, 'fire_circle', '2026-01-01 10:00:00')`,
            [facilitator.youthId]
        );
        await run(
            isolated.db,
            `INSERT INTO small_group_members (group_id, youth_id, role, status)
             VALUES (?, ?, 'Member', 'Approved')`,
            [grpRes.lastID, inScopeYouth.youthId]
        );

        // Verify selectable_youth scoping and ZERO PII leakage
        const facOverview = await isolated.request('/api/facilitator-hub/overview', {
            cookie: facilitator.cookie
        });
        assert.equal(facOverview.status, 200);
        assert.deepEqual(facOverview.json.selectable_youth, [
            { youth_id: inScopeYouth.youthId, name: 'Mika InScope' }
        ]);
        assert.equal(facOverview.json.selectable_youth[0].email, undefined);
        assert.equal(facOverview.json.selectable_youth[0].mobile, undefined);

        const traineeOverview = await isolated.request('/api/facilitator-hub/overview', {
            cookie: trainee.cookie
        });
        assert.equal(traineeOverview.status, 200);
        assert.equal(traineeOverview.json.access.isTraineeOnly, true);
        assert.equal(traineeOverview.json.access.hasCareScope, false);
        assert.deepEqual(traineeOverview.json.selectable_youth, []);

        // 1. Facilitator flags in-scope youth -> atomically updates embercare_profiles + inserts non-restricted embercare_notes
        const todayYmd = getManilaTodayYmd();
        const expectedNextCheckin = addDaysYmd(todayYmd, 3);
        const secretHighlight = 'Deep conversation about family stress and grace';

        const okDebrief = await isolated.request('/api/facilitator-hub/debriefs', {
            method: 'POST',
            cookie: facilitator.cookie,
            body: {
                small_group_id: grpRes.lastID,
                group_label: 'Fire Circle Alpha',
                session_date: todayYmd,
                vibe_score: 4,
                attendee_count: 8,
                highlight_text: secretHighlight,
                prayer_or_support_note: 'Pray for finals week peace',
                flagged_youth: [
                    { youth_id: inScopeYouth.youthId, reason: 'Quiet today, mentioned family pressure' }
                ]
            }
        });
        assert.equal(okDebrief.status, 201);
        assert.equal(okDebrief.json.debrief.flagged_youth.length, 1);
        assert.equal(okDebrief.json.debrief.flagged_youth[0].synced_to_embercare, true);

        const ecProfile = await get(
            isolated.db,
            `SELECT * FROM embercare_profiles WHERE youth_id = ?`,
            [inScopeYouth.youthId]
        );
        assert.ok(ecProfile, 'embercare_profiles row must be upserted');
        assert.equal(ecProfile.care_status, 'needs_checkin');
        assert.equal(ecProfile.next_checkin_date, expectedNextCheckin);

        const ecNotes = await all(
            isolated.db,
            `SELECT * FROM embercare_notes WHERE youth_id = ?`,
            [inScopeYouth.youthId]
        );
        assert.equal(ecNotes.length, 1);
        assert.equal(ecNotes[0].channel, 'in_person');
        assert.equal(ecNotes[0].status_after, 'needs_checkin');
        assert.equal(ecNotes[0].is_restricted, 0);
        assert.ok(ecNotes[0].note_text.includes('[Debrief Pulse · Fire Circle Alpha]'));
        assert.ok(ecNotes[0].note_text.includes('Quiet today, mentioned family pressure'));

        // 2. Facilitator attempting to flag OUT-OF-SCOPE youth gets 403 and writes NOTHING
        const outScopeRes = await isolated.request('/api/facilitator-hub/debriefs', {
            method: 'POST',
            cookie: facilitator.cookie,
            body: {
                group_label: 'Fire Circle Alpha',
                session_date: todayYmd,
                vibe_score: 3,
                highlight_text: 'Attempted cross-scope flag',
                flagged_youth: [
                    { youth_id: outOfScopeYouth.youthId, reason: 'Out of scope' }
                ]
            }
        });
        assert.equal(outScopeRes.status, 403);
        const outProfile = await get(
            isolated.db,
            `SELECT * FROM embercare_profiles WHERE youth_id = ?`,
            [outOfScopeYouth.youthId]
        );
        const outNotes = await all(
            isolated.db,
            `SELECT * FROM embercare_notes WHERE youth_id = ?`,
            [outOfScopeYouth.youthId]
        );
        assert.equal(outProfile, null, 'Out-of-scope rejection must write nothing to embercare_profiles');
        assert.equal(outNotes.length, 0, 'Out-of-scope rejection must write nothing to embercare_notes');

        // 3. Trainee submits normal Debrief Pulse (201), gets 403 when passing flagged_youth or flagged_youth_ids
        const traineeOk = await isolated.request('/api/facilitator-hub/debriefs', {
            method: 'POST',
            cookie: trainee.cookie,
            body: {
                group_label: 'Fire Circle Alpha',
                session_date: todayYmd,
                vibe_score: 5,
                highlight_text: 'Loved co-hosting the icebreaker!',
                followup_notes: 'Shepherd Lead please check in on our new guest'
            }
        });
        assert.equal(traineeOk.status, 201);
        assert.equal(traineeOk.json.debrief.prayer_or_support_note, 'Shepherd Lead please check in on our new guest');

        const traineeFlagBlocked = await isolated.request('/api/facilitator-hub/debriefs', {
            method: 'POST',
            cookie: trainee.cookie,
            body: {
                group_label: 'Fire Circle Alpha',
                session_date: todayYmd,
                vibe_score: 4,
                highlight_text: 'Trying to flag directly',
                flagged_youth: [{ youth_id: inScopeYouth.youthId, reason: 'Should fail' }]
            }
        });
        assert.equal(traineeFlagBlocked.status, 403);

        const traineeFlagIdsBlocked = await isolated.request('/api/facilitator-hub/debriefs', {
            method: 'POST',
            cookie: trainee.cookie,
            body: {
                group_label: 'Fire Circle Alpha',
                session_date: todayYmd,
                vibe_score: 4,
                highlight_text: 'Trying flagged_youth_ids',
                flagged_youth_ids: [inScopeYouth.youthId]
            }
        });
        assert.equal(traineeFlagIdsBlocked.status, 403);

        // 4. Visibility: Trainee sees ONLY their own debrief; Shepherd Lead sees ALL + avg_vibe = 4.5
        const traineeList = await isolated.request('/api/facilitator-hub/debriefs', {
            cookie: trainee.cookie
        });
        assert.equal(traineeList.status, 200);
        assert.equal(traineeList.json.debriefs.length, 1);
        assert.equal(traineeList.json.debriefs[0].author_user_id, trainee.userId);

        const leadList = await isolated.request('/api/facilitator-hub/debriefs', {
            cookie: lead.cookie
        });
        assert.equal(leadList.status, 200);
        assert.equal(leadList.json.debriefs.length, 2);
        assert.equal(leadList.json.summary.total_count, 2);
        assert.equal(leadList.json.summary.avg_vibe, 4.5);
        assert.equal(leadList.json.summary.flagged_youth_count, 1);

        // 5. Privacy audit: activity_logs MUST NOT contain debrief highlight or support note text
        const logs = await all(
            isolated.db,
            `SELECT action, details FROM activity_logs WHERE action = 'FACILITATOR_DEBRIEF_SUBMITTED'`
        );
        assert.equal(logs.length, 2);
        for (const row of logs) {
            assert.ok(!String(row.details || '').includes(secretHighlight), 'Debrief highlight must never leak into activity_logs');
            assert.ok(!String(row.details || '').includes('finals week'), 'Support note must never leak into activity_logs');
            assert.ok(!String(row.details || '').includes('family pressure'), 'Flag reason must never leak into activity_logs');
        }
    } finally {
        await isolated.close();
    }
});

test('Sprint 4B (3): 1-Tap Cover Board, Trainee role guard, Blockout conflict check, Atomic anti-double-claim, Reopen & Cancel', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const lead = await isolated.createUserSession({
            name: 'Lead Shepherd',
            username: 'cover.lead',
            permissions: ['access_shepherd_lead']
        });
        const facA = await isolated.createUserSession({
            name: 'Facilitator A',
            username: 'cover.faca',
            permissions: ['access_facilitator_care']
        });
        const facB = await isolated.createUserSession({
            name: 'Facilitator B',
            username: 'cover.facb',
            permissions: ['access_facilitator_care']
        });
        const facC = await isolated.createUserSession({
            name: 'Facilitator C',
            username: 'cover.facc',
            permissions: ['access_facilitator_care']
        });
        const trainee = await isolated.createUserSession({
            name: 'Trainee T',
            username: 'cover.trainee',
            permissions: ['access_facilitator_trainee']
        });

        const sessionDate = '2027-02-06';

        // Give Facilitator B a blockout date on sessionDate
        await run(
            isolated.db,
            `INSERT INTO blockout_dates (youth_id, block_date, reason, created_at)
             VALUES (?, ?, 'Family Outing', '2026-01-01 10:00:00')`,
            [facB.youthId, sessionDate]
        );

        // 1. Facilitator A posts a lead_facilitator Cover Request
        const postLeadCover = await isolated.request('/api/facilitator-hub/covers', {
            method: 'POST',
            cookie: facA.cookie,
            body: {
                group_label: 'Fire Circle South',
                session_date: sessionDate,
                role_needed: 'lead_facilitator',
                reason: 'University board exam'
            }
        });
        assert.equal(postLeadCover.status, 201);
        const leadCoverId = postLeadCover.json.cover_request.id;

        // 2. Self-claim prevented (400)
        const selfClaim = await isolated.request(`/api/facilitator-hub/covers/${leadCoverId}/claim`, {
            method: 'POST',
            cookie: facA.cookie,
            body: {}
        });
        assert.equal(selfClaim.status, 400);

        // 3. Trainee rejected (403) trying to claim lead_facilitator
        const traineeLeadClaim = await isolated.request(`/api/facilitator-hub/covers/${leadCoverId}/claim`, {
            method: 'POST',
            cookie: trainee.cookie,
            body: {}
        });
        assert.equal(traineeLeadClaim.status, 403);

        // 4. Trainee CAN claim a co_facilitator request
        const postCoCover = await isolated.request('/api/facilitator-hub/covers', {
            method: 'POST',
            cookie: facA.cookie,
            body: {
                group_label: 'Fire Circle South',
                session_date: sessionDate,
                role_needed: 'co_facilitator',
                reason: 'Need co-host'
            }
        });
        assert.equal(postCoCover.status, 201);
        const coCoverId = postCoCover.json.cover_request.id;

        const traineeCoClaim = await isolated.request(`/api/facilitator-hub/covers/${coCoverId}/claim`, {
            method: 'POST',
            cookie: trainee.cookie,
            body: {}
        });
        assert.equal(traineeCoClaim.status, 200);
        assert.equal(traineeCoClaim.json.cover_request.status, 'covered');
        assert.equal(traineeCoClaim.json.cover_request.cover_user_id, trainee.userId);

        // 5. Facilitator B sees blockout conflict in overview and gets 409 without override
        const facBOverview = await isolated.request('/api/facilitator-hub/overview', {
            cookie: facB.cookie
        });
        const leadCoverView = facBOverview.json.cover_requests.find(c => c.id === leadCoverId);
        assert.ok(leadCoverView);
        assert.equal(leadCoverView.has_blockout_conflict, true);
        assert.equal(leadCoverView.blockout_reason, 'Family Outing');

        const blockoutBlocked = await isolated.request(`/api/facilitator-hub/covers/${leadCoverId}/claim`, {
            method: 'POST',
            cookie: facB.cookie,
            body: {}
        });
        assert.equal(blockoutBlocked.status, 409);
        assert.equal(blockoutBlocked.json.blockout_conflict, true);
        assert.equal(blockoutBlocked.json.blockout_reason, 'Family Outing');

        // 6. Facilitator B confirms override -> succeeds ('covered')
        const blockoutOverride = await isolated.request(`/api/facilitator-hub/covers/${leadCoverId}/claim`, {
            method: 'POST',
            cookie: facB.cookie,
            body: { confirm_blockout_override: true }
        });
        assert.equal(blockoutOverride.status, 200);
        assert.equal(blockoutOverride.json.cover_request.status, 'covered');
        assert.equal(blockoutOverride.json.cover_request.cover_user_id, facB.userId);

        // 7. Facilitator C attempting to claim already-covered request -> 409 (atomic anti-double-claim)
        const doubleClaim = await isolated.request(`/api/facilitator-hub/covers/${leadCoverId}/claim`, {
            method: 'POST',
            cookie: facC.cookie,
            body: {}
        });
        assert.equal(doubleClaim.status, 409);

        // 8. Unrelated facilitator C cannot reopen or cancel (403)
        const unauthReopen = await isolated.request(`/api/facilitator-hub/covers/${leadCoverId}/reopen`, {
            method: 'POST',
            cookie: facC.cookie,
            body: {}
        });
        assert.equal(unauthReopen.status, 403);

        const unauthCancel = await isolated.request(`/api/facilitator-hub/covers/${leadCoverId}/cancel`, {
            method: 'POST',
            cookie: facC.cookie,
            body: {}
        });
        assert.equal(unauthCancel.status, 403);

        // 9. Claimer B reopens -> status 'open' and cover_* columns cleared
        const reopenRes = await isolated.request(`/api/facilitator-hub/covers/${leadCoverId}/reopen`, {
            method: 'POST',
            cookie: facB.cookie,
            body: {}
        });
        assert.equal(reopenRes.status, 200);
        assert.equal(reopenRes.json.cover_request.status, 'open');
        assert.equal(reopenRes.json.cover_request.cover_user_id, null);
        assert.equal(reopenRes.json.cover_request.cover_youth_id, null);
        assert.equal(reopenRes.json.cover_request.cover_name, null);
        assert.equal(reopenRes.json.cover_request.covered_at, null);

        // 10. Requester A cancels -> status 'cancelled' (and Lead can also cancel other requests)
        const cancelRes = await isolated.request(`/api/facilitator-hub/covers/${leadCoverId}/cancel`, {
            method: 'POST',
            cookie: facA.cookie,
            body: {}
        });
        assert.equal(cancelRes.status, 200);
        assert.equal(cancelRes.json.cover_request.status, 'cancelled');

        const leadCancelCo = await isolated.request(`/api/facilitator-hub/covers/${coCoverId}/cancel`, {
            method: 'POST',
            cookie: lead.cookie,
            body: {}
        });
        assert.equal(leadCancelCo.status, 200);
        assert.equal(leadCancelCo.json.cover_request.status, 'cancelled');
    } finally {
        await isolated.close();
    }
});

test('Sprint 4B (4): XSS safety, zero private_journals queries, frontend asset HTTP 200, scroll-safe modal CSS & v135 cache-busting', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const lead = await isolated.createUserSession({
            name: 'XSS Lead',
            username: 'xss.fhub.lead',
            permissions: ['access_shepherd_lead']
        });

        const payload = '<script>alert(1)</script>';
        const todayYmd = getManilaTodayYmd();

        // 1. XSS strings in prep title, debrief highlight, and cover reason are strictly served as JSON (never unescaped HTML)
        const prepRes = await isolated.request('/api/facilitator-hub/prep', {
            method: 'POST',
            cookie: lead.cookie,
            body: {
                title: `Week 9 ${payload}`,
                session_date: todayYmd,
                icebreaker: `Ice ${payload}`
            }
        });
        assert.equal(prepRes.status, 201);
        assert.match(prepRes.contentType, /application\/json/i);
        assert.ok(!/text\/html/i.test(prepRes.contentType));
        assert.equal(prepRes.nosniff, 'nosniff');

        const debriefRes = await isolated.request('/api/facilitator-hub/debriefs', {
            method: 'POST',
            cookie: lead.cookie,
            body: {
                group_label: 'XSS Circle',
                session_date: todayYmd,
                vibe_score: 5,
                highlight_text: `Great night ${payload}`
            }
        });
        assert.equal(debriefRes.status, 201);
        assert.match(debriefRes.contentType, /application\/json/i);
        assert.equal(debriefRes.nosniff, 'nosniff');

        const coverRes = await isolated.request('/api/facilitator-hub/covers', {
            method: 'POST',
            cookie: lead.cookie,
            body: {
                group_label: 'XSS Circle',
                session_date: todayYmd,
                role_needed: 'host',
                reason: `Sick ${payload}`
            }
        });
        assert.equal(coverRes.status, 201);
        assert.match(coverRes.contentType, /application\/json/i);
        assert.equal(coverRes.nosniff, 'nosniff');

        // 2. Backend privacy contract: zero private_journals queries/references in routes/facilitator-hub.js
        const routeSrc = await fsp.readFile(path.join(repositoryRoot, 'routes', 'facilitator-hub.js'), 'utf8');
        assert.ok(!routeSrc.includes('private_journals'), 'routes/facilitator-hub.js must contain ZERO private_journals references');
        assert.ok(!/is_restricted\s*=\s*1/.test(routeSrc), 'routes/facilitator-hub.js must never read/write restricted EmberCare notes');

        // 3. Frontend assets return HTTP 200
        const jsRes = await isolated.request('/js/facilitator-hub.js');
        assert.equal(jsRes.status, 200);
        const cssRes = await isolated.request('/css/facilitator-hub.css');
        assert.equal(cssRes.status, 200);

        // 4. Frontend XSS hygiene, delegated data-fhub-* handlers, zero inline onclick/onsubmit, zero PIN gate
        assert.ok(jsRes.text.includes('function escapeHtml('), 'facilitator-hub.js must define escapeHtml()');
        assert.ok(jsRes.text.includes('data-fhub-action'), 'facilitator-hub.js must use delegated data-fhub-action handlers');
        assert.ok(jsRes.text.includes('data-fhub-tab'), 'facilitator-hub.js must use delegated data-fhub-tab handlers');
        assert.ok(jsRes.text.includes('data-fhub-nav'), 'facilitator-hub.js must use delegated data-fhub-nav handlers');
        assert.ok(!/\bonclick\s*=/i.test(jsRes.text), 'facilitator-hub.js must have ZERO raw inline onclick handlers');
        assert.ok(!/\bonsubmit\s*=/i.test(jsRes.text), 'facilitator-hub.js must have ZERO raw inline onsubmit handlers');
        assert.ok(!jsRes.text.includes('requireSensitivePin'), 'facilitator-hub.js must NOT trigger the 4-digit PIN gate');

        // Verify escapeHtml neutralizes <script>alert(1)</script>
        const escapeMatch = jsRes.text.match(/function escapeHtml\(value\)\s*\{[\s\S]*?\n\s*\}/);
        assert.ok(escapeMatch, 'Must locate escapeHtml implementation');
        const escapeFn = new Function(`${escapeMatch[0]}; return escapeHtml;`)();
        const escapedTitle = escapeFn(prepRes.json.prep_session.title);
        const escapedHighlight = escapeFn(debriefRes.json.debrief.highlight_text);
        const escapedReason = escapeFn(coverRes.json.cover_request.reason);
        for (const rendered of [escapedTitle, escapedHighlight, escapedReason]) {
            assert.ok(!rendered.includes('<script>'), 'Escaped output must never contain raw <script>');
            assert.ok(rendered.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
        }

        // Quick-link wiring in EmberCare & FOG Equip
        const ecJsRes = await isolated.request('/js/embercare.js');
        assert.equal(ecJsRes.status, 200);
        assert.ok(ecJsRes.text.includes('data-fhub-nav="open"'), 'embercare.js must include Facilitator Hub quick-link');

        const eqJsRes = await isolated.request('/js/fog-equip.js');
        assert.equal(eqJsRes.status, 200);
        assert.ok(eqJsRes.text.includes('data-fhub-nav="open"'), 'fog-equip.js must include Facilitator Hub quick-link');

        // 5. Scroll-safe modal CSS contract
        assert.ok(cssRes.text.includes('height: 92dvh;'), 'facilitator-hub.css must enforce height: 92dvh');
        assert.ok(cssRes.text.includes('min-height: 0;'), 'facilitator-hub.css must enforce min-height: 0');
        assert.ok(cssRes.text.includes('-webkit-overflow-scrolling: touch;'), 'facilitator-hub.css must include touch momentum scrolling');
        assert.ok(cssRes.text.includes('overscroll-behavior: contain;'), 'facilitator-hub.css must include overscroll-behavior: contain');
        assert.ok(cssRes.text.includes('touch-action: pan-y;'), 'facilitator-hub.css must include touch-action: pan-y');

        // 6. v138 Cache-busting contract
        const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
        const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');

        assert.ok(html.includes('/css/facilitator-hub.css?v=4b1'));
        assert.ok(html.includes('/js/facilitator-hub.js?v=165'));
        assert.ok(html.includes('fog_sw_reloaded_v167'));

        assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v167'"));
        assert.ok(sw.includes('/css/facilitator-hub.css?v=4b1'));
        assert.ok(sw.includes('/js/facilitator-hub.js?v=165'));
    } finally {
        await isolated.close();
    }
});
