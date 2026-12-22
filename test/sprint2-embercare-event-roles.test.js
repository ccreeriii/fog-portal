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
    getManilaTodayYmd,
    computeUpcomingBirthday
} = require('../routes/embercare');
const { parseCsvText } = require('../routes/event-roles-bulk');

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

function shiftYmd(ymd, deltaDays) {
    const [y, m, d] = ymd.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
    const pad = n => String(n).padStart(2, '0');
    return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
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
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-sprint2-embercare-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });

        await fsp.cp(
            path.join(repositoryRoot, 'public', 'css', 'embercare-roles.css'),
            path.join(temporaryRoot, 'public', 'css', 'embercare-roles.css')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'js', 'embercare.js'),
            path.join(temporaryRoot, 'public', 'js', 'embercare.js')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'js', 'event-roles-pro.js'),
            path.join(temporaryRoot, 'public', 'js', 'event-roles-pro.js')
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

async function createAccountSession(isolated, { name, email, age = 19, birthday = null, permissions = [], sessionId }) {
    const qrCode = `FOG-${sessionId}`;
    const youth = await run(
        isolated.db,
        `INSERT INTO youth (name, age, email, birthday, qr_code, created_at) VALUES (?, ?, ?, ?, ?, '2026-01-01 08:00:00')`,
        [name, age, email, birthday, qrCode]
    );
    const user = await run(
        isolated.db,
        `INSERT INTO users (username, password, permissions, youth_id, created_at) VALUES (?, 'hashed', ?, ?, '2026-01-01 08:00:00')`,
        [email, JSON.stringify(permissions), youth.lastID]
    );
    await isolated.legalAcceptanceStore.acceptCurrentPolicies({
        userId: user.lastID,
        accepted: true
    });
    isolated.sessionStore.set(sessionId, {
        userId: user.lastID,
        youthId: youth.lastID,
        username: email,
        createdAt: Date.now(),
        expiresAt: Date.now() + 60 * 60 * 1000
    });
    return {
        youthId: youth.lastID,
        userId: user.lastID,
        cookie: `koinonia_session=${sessionId}`
    };
}

async function createYouthOnly(isolated, { name, age = 17, birthday = null, tag }) {
    const res = await run(
        isolated.db,
        `INSERT INTO youth (name, age, email, birthday, qr_code, created_at) VALUES (?, ?, ?, ?, ?, '2026-01-01 08:00:00')`,
        [name, age, `${tag}@fog.test`, birthday, `FOG-${tag}`]
    );
    return res.lastID;
}

async function createEvent(isolated, { name, eventDate }) {
    const res = await run(
        isolated.db,
        `INSERT INTO events (name, event_date, time_start, venue, created_at) VALUES (?, ?, '16:00', 'FOG Center', '2026-01-01 08:00:00')`,
        [name, eventDate]
    );
    return res.lastID;
}

async function addAttendance(isolated, youthId, eventId, eventDate) {
    await run(
        isolated.db,
        `INSERT OR IGNORE INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 0, ?)`,
        [youthId, eventId, `${eventDate} 16:05:00`]
    );
}

test('Sprint 2 Part 1: EmberCare 3-Tier RBAC, Fire Circle Scoping, Restricted Notes, Drift Radar, Birthdays, Pulses & CSV', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const todayYmd = getManilaTodayYmd();

        // Create accounts across all 4 permission tiers
        const ordinary = await createAccountSession(isolated, {
            name: 'Ordinary Member',
            email: 'ordinary@fog.test',
            permissions: [],
            sessionId: 'ec-ordinary'
        });
        const trainee = await createAccountSession(isolated, {
            name: 'Trainee Leader',
            email: 'trainee@fog.test',
            permissions: ['access_facilitator_trainee'],
            sessionId: 'ec-trainee'
        });
        const facilitator = await createAccountSession(isolated, {
            name: 'Facilitator Grace',
            email: 'facilitator@fog.test',
            permissions: ['access_facilitator_care'],
            sessionId: 'ec-facilitator'
        });
        const shepherdLead = await createAccountSession(isolated, {
            name: 'Shepherd Lead Mark',
            email: 'lead@fog.test',
            permissions: ['access_shepherd_lead'],
            sessionId: 'ec-lead'
        });

        // Create test members for each drift tier, active, first-timer, and formula injection CSV test
        const bdayIn5Days = shiftYmd(todayYmd, 5);
        const bdayIn5DaysBirth = `2004-${bdayIn5Days.slice(5)}`;
        const mYellow = await createYouthOnly(isolated, { name: 'Yellow Drift Member', age: 16, birthday: bdayIn5DaysBirth, tag: 'm-yellow' });
        const mOrange = await createYouthOnly(isolated, { name: 'Orange Drift Member', age: 20, tag: 'm-orange' });
        const mRedFormula = await createYouthOnly(isolated, { name: '=HYPERLINK("http://evil.test","Red Formula")', age: 23, tag: 'm-red' });
        const mActive = await createYouthOnly(isolated, { name: 'Active Regular Member', age: 18, tag: 'm-active' });
        const mFirstHot = await createYouthOnly(isolated, { name: 'First Timer Hot', age: 15, tag: 'm-ft-hot' });
        const mFirstWarm = await createYouthOnly(isolated, { name: 'First Timer Warm', age: 19, tag: 'm-ft-warm' });

        // Create Fire Circles: Group 1 led by Facilitator Grace (contains mYellow, mFirstHot); Group 2 led by Shepherd Lead (contains mOrange, mRedFormula)
        const fc1 = await run(
            isolated.db,
            `INSERT INTO small_groups (name, leader_id, group_type, created_at) VALUES ('Fire Circle Alpha', ?, 'campfire', '2026-01-01 08:00:00')`,
            [facilitator.youthId]
        );
        const fc2 = await run(
            isolated.db,
            `INSERT INTO small_groups (name, leader_id, group_type, created_at) VALUES ('Fire Circle Beta', ?, 'campfire', '2026-01-01 08:00:00')`,
            [shepherdLead.youthId]
        );
        await run(isolated.db, `INSERT INTO small_group_members (group_id, youth_id, status, role, joined_at) VALUES (?, ?, 'Approved', 'Member', '2026-01-01')`, [fc1.lastID, mYellow]);
        await run(isolated.db, `INSERT INTO small_group_members (group_id, youth_id, status, role, joined_at) VALUES (?, ?, 'Approved', 'Member', '2026-01-01')`, [fc1.lastID, mFirstHot]);
        await run(isolated.db, `INSERT INTO small_group_members (group_id, youth_id, status, role, joined_at) VALUES (?, ?, 'Approved', 'Member', '2026-01-01')`, [fc2.lastID, mOrange]);
        await run(isolated.db, `INSERT INTO small_group_members (group_id, youth_id, status, role, joined_at) VALUES (?, ?, 'Approved', 'Member', '2026-01-01')`, [fc2.lastID, mRedFormula]);

        // Create events at exact relative dates from Asia/Manila today
        const d90 = shiftYmd(todayYmd, -90);
        const d65 = shiftYmd(todayYmd, -65);
        const d40 = shiftYmd(todayYmd, -40);
        const d20 = shiftYmd(todayYmd, -20);
        const d10 = shiftYmd(todayYmd, -10);
        const d5 = shiftYmd(todayYmd, -5);

        const ev90 = await createEvent(isolated, { name: 'GIG 90d Ago', eventDate: d90 });
        const ev65 = await createEvent(isolated, { name: 'GIG 65d Ago', eventDate: d65 });
        const ev40 = await createEvent(isolated, { name: 'GIG 40d Ago', eventDate: d40 });
        const ev20 = await createEvent(isolated, { name: 'GIG 20d Ago', eventDate: d20 });
        const ev10 = await createEvent(isolated, { name: 'GIG 10d Ago', eventDate: d10 });
        const ev5 = await createEvent(isolated, { name: 'GIG 5d Ago', eventDate: d5 });

        // Attendance:
        // mYellow: 2 visits, last 20d ago (14-27d yellow)
        await addAttendance(isolated, mYellow, ev40, d40);
        await addAttendance(isolated, mYellow, ev20, d20);
        // mOrange: 2 visits, last 40d ago (28-59d orange)
        await addAttendance(isolated, mOrange, ev65, d65);
        await addAttendance(isolated, mOrange, ev40, d40);
        // mRedFormula: 2 visits, last 65d ago (60d+ red)
        await addAttendance(isolated, mRedFormula, ev90, d90);
        await addAttendance(isolated, mRedFormula, ev65, d65);
        // mActive: 2 visits, last 5d ago (<14d active — must NOT appear in Drift Radar)
        await addAttendance(isolated, mActive, ev20, d20);
        await addAttendance(isolated, mActive, ev5, d5);
        // mFirstHot: 1 visit, 10d ago (first-timer, hot_welcome = true)
        await addAttendance(isolated, mFirstHot, ev10, d10);
        // mFirstWarm: 1 visit, 20d ago (first-timer, hot_welcome = false — NOT in Drift Radar!)
        await addAttendance(isolated, mFirstWarm, ev20, d20);

        // 1. Ordinary & Trainee get 403 on care endpoints
        for (const actor of [ordinary, trainee]) {
            const dashRes = await isolated.request('/api/embercare/dashboard', { cookie: actor.cookie });
            assert.equal(dashRes.status, 403);
            const memRes = await isolated.request(`/api/embercare/member/${mYellow}`, { cookie: actor.cookie });
            assert.equal(memRes.status, 403);
            const csvRes = await isolated.request('/api/embercare/export.csv', { cookie: actor.cookie });
            assert.equal(csvRes.status, 403);
            const pulsesRes = await isolated.request('/api/embercare/pulses', { cookie: actor.cookie });
            assert.equal(pulsesRes.status, 403);
        }

        // Ordinary gets 403 on leader pulse, while Trainee CAN submit a pulse!
        const ordPulse = await isolated.request('/api/embercare/pulse', {
            method: 'POST',
            cookie: ordinary.cookie,
            body: { energy_level: 'steady' }
        });
        assert.equal(ordPulse.status, 403);

        const traineePulse = await isolated.request('/api/embercare/pulse', {
            method: 'POST',
            cookie: trainee.cookie,
            body: { energy_level: 'need_rest', note: 'Finals week crunch, please pray!' }
        });
        assert.equal(traineePulse.status, 201);
        assert.equal(traineePulse.json.pulse.energy_level, 'need_rest');

        // 2. Shepherd Lead sees full Drift Radar, buckets, First-Timers, and Birthdays
        const leadDash = await isolated.request('/api/embercare/dashboard', { cookie: shepherdLead.cookie });
        assert.equal(leadDash.status, 200);
        assert.equal(leadDash.json.role_scope, 'lead');
        assert.equal(leadDash.json.kpis.drift_14_27, 1);
        assert.equal(leadDash.json.kpis.drift_28_59, 1);
        assert.equal(leadDash.json.kpis.drift_60_plus, 1);
        assert.equal(leadDash.json.kpis.first_timers_30d, 2);

        const driftIds = leadDash.json.drift_radar.map(r => r.youth_id);
        assert.deepEqual(driftIds, [mRedFormula, mOrange, mYellow], 'Drift radar must sort highest days_absent first');
        assert.equal(leadDash.json.drift_radar[0].drift_tier, 'red');
        assert.equal(leadDash.json.drift_radar[1].drift_tier, 'orange');
        assert.equal(leadDash.json.drift_radar[2].drift_tier, 'yellow');
        assert.equal(driftIds.includes(mActive), false, 'Active regular must not be in Drift Radar');
        assert.equal(driftIds.includes(mFirstWarm), false, 'First-timer must not be in Drift Radar');

        const ftHot = leadDash.json.first_timers.find(f => f.youth_id === mFirstHot);
        const ftWarm = leadDash.json.first_timers.find(f => f.youth_id === mFirstWarm);
        assert.ok(ftHot && ftHot.hot_welcome === true);
        assert.ok(ftWarm && ftWarm.hot_welcome === false);

        const bdayEntry = leadDash.json.upcoming_birthdays.find(b => b.youth_id === mYellow);
        assert.ok(bdayEntry, 'Upcoming birthday within 14 days must appear');
        assert.equal(bdayEntry.days_until, 5);

        // Verify Dec -> Jan year boundary wrap deterministically
        const decWrap = computeUpcomingBirthday('2005-01-03', '2026-12-26', 14);
        assert.deepEqual(decWrap, {
            birthday_mmdd: '01-03',
            days_until: 8,
            turning_age: 22
        });

        // 3. Shepherd Lead logs BOTH a normal note AND a restricted pastoral note on Facilitator's group member mYellow
        const leadNormalNote = await isolated.request(`/api/embercare/member/${mYellow}/notes`, {
            method: 'POST',
            cookie: shepherdLead.cookie,
            body: {
                channel: 'messenger',
                note_text: 'Sent warm hello on Messenger',
                status_after: 'contacted',
                is_restricted: false
            }
        });
        assert.equal(leadNormalNote.status, 201);

        const restrictedSecret = 'SENSITIVE_PASTORAL_COUNSELING_TEXT_DO_NOT_LEAK';
        const leadRestrictedNote = await isolated.request(`/api/embercare/member/${mYellow}/notes`, {
            method: 'POST',
            cookie: shepherdLead.cookie,
            body: {
                channel: 'in_person',
                note_text: restrictedSecret,
                is_restricted: true
            }
        });
        assert.equal(leadRestrictedNote.status, 201);
        assert.equal(leadRestrictedNote.json.note.is_restricted, 1);

        // Verify activity_logs NEVER contains note body text
        const logs = await all(isolated.db, `SELECT action, details FROM activity_logs WHERE action = 'EMBERCARE_NOTE_ADDED'`);
        assert.ok(logs.length >= 2);
        for (const l of logs) {
            assert.equal(String(l.details || '').includes(restrictedSecret), false, 'activity_logs must never leak pastoral note text');
        }

        // 4. Facilitator Care scoping & restricted note stripping
        const facDash = await isolated.request('/api/embercare/dashboard', { cookie: facilitator.cookie });
        assert.equal(facDash.status, 200);
        assert.equal(facDash.json.role_scope, 'facilitator');
        assert.deepEqual(facDash.json.drift_radar.map(r => r.youth_id), [mYellow], 'Facilitator must only see Fire Circle members');
        assert.equal(facDash.json.drift_radar[0].note_count, 1, 'Restricted notes must be excluded from facilitator note_count');

        // Facilitator gets 403 on out-of-scope member mOrange (read, notes, profile)
        const facOutRead = await isolated.request(`/api/embercare/member/${mOrange}`, { cookie: facilitator.cookie });
        assert.equal(facOutRead.status, 403);
        const facOutNote = await isolated.request(`/api/embercare/member/${mOrange}/notes`, {
            method: 'POST',
            cookie: facilitator.cookie,
            body: { channel: 'messenger', note_text: 'Out of scope attempt' }
        });
        assert.equal(facOutNote.status, 403);
        const facOutProf = await isolated.request(`/api/embercare/member/${mOrange}/profile`, {
            method: 'PUT',
            cookie: facilitator.cookie,
            body: { care_status: 'contacted' }
        });
        assert.equal(facOutProf.status, 403);

        // Facilitator CAN read in-scope mYellow, but NEVER receives restricted pastoral note
        const facInRead = await isolated.request(`/api/embercare/member/${mYellow}`, { cookie: facilitator.cookie });
        assert.equal(facInRead.status, 200);
        assert.equal(facInRead.json.notes.length, 1);
        assert.equal(facInRead.text.includes(restrictedSecret), false, 'Facilitator must NEVER receive restricted note');

        // Facilitator attempting is_restricted: true gets forced to 0
        const facAttemptRestricted = await isolated.request(`/api/embercare/member/${mYellow}/notes`, {
            method: 'POST',
            cookie: facilitator.cookie,
            body: { channel: 'prayed', note_text: 'Prayed together', is_restricted: true }
        });
        assert.equal(facAttemptRestricted.status, 201);
        assert.equal(facAttemptRestricted.json.note.is_restricted, 0);

        // Facilitator cannot reassign shepherd owner (403)
        const facReassign = await isolated.request(`/api/embercare/member/${mYellow}/profile`, {
            method: 'PUT',
            cookie: facilitator.cookie,
            body: { assigned_shepherd_youth_id: shepherdLead.youthId }
        });
        assert.equal(facReassign.status, 403);

        // Facilitator gets 403 on /pulses and /export.csv
        assert.equal((await isolated.request('/api/embercare/pulses', { cookie: facilitator.cookie })).status, 403);
        assert.equal((await isolated.request('/api/embercare/export.csv', { cookie: facilitator.cookie })).status, 403);

        // 5. Shepherd Lead assigns mOrange explicitly to Facilitator Grace -> now mOrange enters Facilitator's scope!
        const leadAssign = await isolated.request(`/api/embercare/member/${mOrange}/profile`, {
            method: 'PUT',
            cookie: shepherdLead.cookie,
            body: {
                care_status: 'needs_checkin',
                assigned_shepherd_youth_id: facilitator.youthId,
                next_checkin_date: shiftYmd(todayYmd, -1)
            }
        });
        assert.equal(leadAssign.status, 200);
        const facNowAllowed = await isolated.request(`/api/embercare/member/${mOrange}`, { cookie: facilitator.cookie });
        assert.equal(facNowAllowed.status, 200);

        // 6. Shepherd Lead views Leader Pulses & exports neutralized CSV without any restricted note text
        const leadPulses = await isolated.request('/api/embercare/pulses', { cookie: shepherdLead.cookie });
        assert.equal(leadPulses.status, 200);
        assert.equal(leadPulses.json.needs_support_count, 1);
        assert.ok(leadPulses.json.pulses.some(p => p.energy_level === 'need_rest'));

        const leadCsv = await isolated.request('/api/embercare/export.csv', { cookie: shepherdLead.cookie });
        assert.equal(leadCsv.status, 200);
        assert.ok(leadCsv.text.startsWith('\uFEFF'), 'CSV must start with UTF-8 BOM');
        assert.equal(leadCsv.text.includes(restrictedSecret), false, 'CSV export must never leak restricted notes');
        assert.ok(
            leadCsv.text.includes(`"'=HYPERLINK`),
            'CSV export must neutralize leading = formula prefix'
        );
    } finally {
        await isolated.close();
    }
});

test('Sprint 2 Part 2: Easy Event Roles — Templates, Copy-From-Event with Blockouts, CSV Import Preview & Bulk Assign', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const ordinary = await createAccountSession(isolated, {
            name: 'Regular Youth',
            email: 'regular-roles@fog.test',
            permissions: [],
            sessionId: 'erp-ordinary'
        });
        const coordinator = await createAccountSession(isolated, {
            name: 'Event Coord Ana',
            email: 'coord@fog.test',
            permissions: ['access_events', 'add_entries'],
            sessionId: 'erp-coord'
        });

        const yJuan = await createYouthOnly(isolated, { name: 'Juan Dela Cruz', tag: 'juan' });
        const yMaria = await createYouthOnly(isolated, { name: 'Maria Santos', tag: 'maria' });
        const yPedro = await createYouthOnly(isolated, { name: 'Pedro Reyes', tag: 'pedro' });

        const evSource = await createEvent(isolated, { name: 'Saturday GIG Week 1', eventDate: '2026-12-19' });
        const evTarget = await createEvent(isolated, { name: 'Saturday GIG Week 2', eventDate: '2026-12-26' });

        // 1. Pre-seeded 3 FOG crew templates exist
        const tplListRes = await isolated.request('/api/event-roles/templates', { cookie: ordinary.cookie });
        assert.equal(tplListRes.status, 200);
        const tplNames = tplListRes.json.templates.map(t => t.name);
        assert.ok(tplNames.includes('Saturday GIG Standard Crew'));
        assert.ok(tplNames.includes('Alpha Youth Series Run'));
        assert.ok(tplNames.includes('Youth Hangout Crew'));

        // Ordinary member cannot create/delete templates or bulk-assign
        assert.equal(
            (await isolated.request('/api/event-roles/templates', {
                method: 'POST',
                cookie: ordinary.cookie,
                body: { name: 'Unauth Template', roles: [{ role_name: 'Host' }] }
            })).status,
            403
        );
        assert.equal(
            (await isolated.request(`/api/events/${evTarget}/roles/bulk-assign`, {
                method: 'POST',
                cookie: ordinary.cookie,
                body: { assignments: [{ youth_id: yJuan, role_name: 'Host' }] }
            })).status,
            403
        );

        // 2. Coordinator creates and deletes a custom template
        const createTpl = await isolated.request('/api/event-roles/templates', {
            method: 'POST',
            cookie: coordinator.cookie,
            body: {
                name: 'Christmas Special Crew',
                description: 'Custom holiday crew',
                roles: [
                    { role_name: 'Worship Lead', sub_role: 'Seraphs' },
                    { role_name: 'Lights & Stage', sub_role: 'Levites' }
                ]
            }
        });
        assert.equal(createTpl.status, 201);
        const customTplId = createTpl.json.template.id;
        assert.ok(customTplId > 0);

        const delTpl = await isolated.request(`/api/event-roles/templates/${customTplId}`, {
            method: 'DELETE',
            cookie: coordinator.cookie
        });
        assert.equal(delTpl.status, 200);
        assert.equal(delTpl.json.deleted, customTplId);

        // 3. Seed roles on source event + blockout for Maria on target event date
        await run(
            isolated.db,
            `INSERT INTO event_roles (event_id, youth_id, role_name, sub_role, assigned_at, status) VALUES (?, ?, 'Worship Lead', 'Seraphs', '2026-12-10', 'Accepted')`,
            [evSource, yJuan]
        );
        await run(
            isolated.db,
            `INSERT INTO event_roles (event_id, youth_id, role_name, sub_role, assigned_at, status) VALUES (?, ?, 'Sound & Tech', 'Levites', '2026-12-10', 'Accepted')`,
            [evSource, yMaria]
        );
        await run(
            isolated.db,
            `INSERT INTO blockout_dates (youth_id, block_date, reason, created_at) VALUES (?, '2026-12-26', 'Family Christmas Trip', '2026-12-10')`,
            [yMaria]
        );

        // Copy-From-Event copies Juan, flags Maria's blockout cleanly without failing
        const copyRes = await isolated.request(`/api/events/${evTarget}/roles/copy-from`, {
            method: 'POST',
            cookie: coordinator.cookie,
            body: { source_event_id: evSource }
        });
        assert.equal(copyRes.status, 200);
        assert.equal(copyRes.json.imported, 1);
        assert.equal(copyRes.json.skipped_duplicates, 0);
        assert.equal(copyRes.json.blockout_conflicts.length, 1);
        assert.equal(copyRes.json.blockout_conflicts[0].youth_id, yMaria);
        assert.equal(copyRes.json.blockout_conflicts[0].reason, 'Family Christmas Trip');

        // Re-running copy-from skips Juan as duplicate
        const copyAgain = await isolated.request(`/api/events/${evTarget}/roles/copy-from`, {
            method: 'POST',
            cookie: coordinator.cookie,
            body: { source_event_id: evSource }
        });
        assert.equal(copyAgain.status, 200);
        assert.equal(copyAgain.json.imported, 0);
        assert.equal(copyAgain.json.skipped_duplicates, 1);
        assert.equal(copyAgain.json.blockout_conflicts.length, 1);

        // 4. CSV Template download & CSV Import Preview with quoted commas, unmatched, duplicate, and blockouts
        const csvTplRes = await isolated.request('/api/event-roles/csv-template', { cookie: coordinator.cookie });
        assert.equal(csvTplRes.status, 200);
        assert.ok(csvTplRes.text.startsWith('\uFEFFrole_name,sub_role,member_name'));

        const csvInput = [
            'role_name,sub_role,member_name',
            '"Worship, Music & Media","Band, Vocals",Pedro Reyes',
            'Worship Lead,Seraphs,Juan Dela Cruz',
            'Ushering,Hospitality,Maria Santos',
            'Intercession,Watchtower,Unknown Typo Person'
        ].join('\n');

        const parsedDirect = parseCsvText(csvInput);
        assert.equal(parsedDirect[1][0], 'Worship, Music & Media');
        assert.equal(parsedDirect[1][1], 'Band, Vocals');

        const previewRes = await isolated.request(`/api/events/${evTarget}/roles/import-preview`, {
            method: 'POST',
            cookie: coordinator.cookie,
            body: { csvText: csvInput }
        });
        assert.equal(previewRes.status, 200);
        const rows = previewRes.json.rows;
        assert.equal(rows.length, 4);
        assert.equal(rows[0].role_name, 'Worship, Music & Media');
        assert.equal(rows[0].status, 'matched');
        assert.equal(rows[0].matched_youth_id, yPedro);
        assert.equal(rows[1].status, 'duplicate');
        assert.equal(rows[2].status, 'blocked');
        assert.equal(rows[2].blockout_reason, 'Family Christmas Trip');
        assert.equal(rows[3].status, 'unmatched');

        // Verify preview did NOT mutate event_roles
        const targetRolesBeforeBulk = await all(isolated.db, `SELECT * FROM event_roles WHERE event_id = ?`, [evTarget]);
        assert.equal(targetRolesBeforeBulk.length, 1);

        // 5. Bulk-assign inserts atomically and skips duplicates + blocked dates
        const bulkRes = await isolated.request(`/api/events/${evTarget}/roles/bulk-assign`, {
            method: 'POST',
            cookie: coordinator.cookie,
            body: {
                skip_blocked: true,
                assignments: [
                    { youth_id: yPedro, role_name: 'Worship, Music & Media', sub_role: 'Band, Vocals' },
                    { youth_id: yJuan, role_name: 'Worship Lead', sub_role: 'Seraphs' }, // duplicate
                    { youth_id: yMaria, role_name: 'Ushering', sub_role: 'Hospitality' } // blocked
                ]
            }
        });
        assert.equal(bulkRes.status, 200);
        assert.equal(bulkRes.json.success, true);
        assert.equal(bulkRes.json.added, 1);
        assert.equal(bulkRes.json.skipped_duplicates, 1);
        assert.equal(bulkRes.json.skipped_blocked, 1);

        const targetRolesAfterBulk = await all(isolated.db, `SELECT * FROM event_roles WHERE event_id = ?`, [evTarget]);
        assert.equal(targetRolesAfterBulk.length, 2);
        const pedroRole = targetRolesAfterBulk.find(r => r.youth_id === yPedro);
        assert.ok(pedroRole && pedroRole.role_name === 'Worship, Music & Media');
    } finally {
        await isolated.close();
    }
});

test('Sprint 2 Part 3: Frontend Assets HTTP 200, Scroll-Safe CSS, Z-Index Fix, PIN Gate, Zero Private Journals & XSS Contract', async () => {
    const isolated = await createIsolatedApplication();
    try {
        // 1. Static assets return 200
        const cssRes = await isolated.request('/css/embercare-roles.css');
        const ecJsRes = await isolated.request('/js/embercare.js');
        const erpJsRes = await isolated.request('/js/event-roles-pro.js');

        assert.equal(cssRes.status, 200);
        assert.equal(ecJsRes.status, 200);
        assert.equal(erpJsRes.status, 200);

        const css = cssRes.text;
        const ecJs = ecJsRes.text;
        const erpJs = erpJsRes.text;

        // 2. Scroll-safe v129 CSS & Z-Index Fix assertions
        assert.ok(css.includes('height: 92dvh;'), 'Modal dialog must set height: 92dvh');
        assert.ok(css.includes('min-height: 0;'), 'Scrollable modal body must set min-height: 0');
        assert.ok(css.includes('-webkit-overflow-scrolling: touch;'), 'Scrollable modal body must enable touch momentum scrolling');
        assert.ok(css.includes('overscroll-behavior: contain;'), 'Scrollable modal body must contain overscroll');
        assert.ok(css.includes('touch-action: pan-y;'), 'Scrollable modal body must set touch-action: pan-y');
        assert.ok(css.includes('#eventAnalyticsModal'), 'CSS must anchor #eventAnalyticsModal z-index');
        assert.ok(css.includes('#editEventRoleModal'), 'CSS must elevate #editEventRoleModal z-index');
        assert.ok(css.includes('#confirmModal'), 'CSS must elevate #confirmModal z-index');

        // 3. PIN Gate wiring, pagination options, and zero inline onclick handlers
        assert.ok(
            ecJs.includes("FogPass.requireSensitivePin('embercare'"),
            'embercare.js must gate workspace with FogPass.requireSensitivePin(\'embercare\', ...)'
        );
        assert.ok(ecJs.includes('function escapeHtml('), 'embercare.js must define escapeHtml');
        assert.ok(erpJs.includes('function escapeHtml('), 'event-roles-pro.js must define escapeHtml');
        assert.equal(/\bonclick\s*=/i.test(ecJs), false, 'embercare.js must have zero inline onclick attributes');
        assert.equal(/\bonclick\s*=/i.test(erpJs), false, 'event-roles-pro.js must have zero inline onclick attributes');

        // 4. Strict privacy: zero private_journals queries/references in routes/embercare.js
        const emberCareRouteSrc = await fsp.readFile(path.join(repositoryRoot, 'routes', 'embercare.js'), 'utf8');
        assert.equal(
            /private_journals/i.test(emberCareRouteSrc),
            false,
            'routes/embercare.js must NEVER query or reference private_journals'
        );

        // 5. Cache-busting v132 & Permissions UI wiring
        const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
        const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');

        assert.ok(html.includes('/css/embercare-roles.css?v=153'));
        assert.ok(html.includes('/js/embercare.js?v=158'));
        assert.ok(html.includes('/js/event-roles-pro.js?v=2a1'));
        assert.ok(html.includes('fog_sw_reloaded_v162'));
        assert.ok(html.includes('value="access_shepherd_lead"'));
        assert.ok(html.includes('value="access_ministry_care"'));
        assert.ok(html.includes('value="access_facilitator_care"'));
        assert.ok(html.includes('value="access_facilitator_trainee"'));

        assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v162'"));
        assert.ok(sw.includes('/css/embercare-roles.css?v=153'));
        assert.ok(sw.includes('/js/embercare.js?v=158'));
        assert.ok(sw.includes('/js/event-roles-pro.js?v=2a1'));
    } finally {
        await isolated.close();
    }
});
