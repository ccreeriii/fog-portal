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

        if (rawBody) {
            req.push(rawBody);
        }
        req.push(null);
    });
}

async function createIsolatedApplication() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-sprint1a-stats-'));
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
            '<!doctype html><title>Sprint 1A Event Stats Test</title>'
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

async function createStaffCookie(isolated) {
    const email = 'sprint1a-staff@test.local';
    const youth = await run(
        isolated.db,
        `INSERT INTO youth (name, age, email, qr_code) VALUES (?, ?, ?, ?)`,
        ['Sprint1A Staff', 25, email, email]
    );
    const user = await run(
        isolated.db,
        `INSERT INTO users (username, permissions, youth_id, created_at) VALUES (?, ?, ?, datetime('now'))`,
        [email, JSON.stringify(['access_events', 'access_attendance', 'access_checkin', 'edit_entries']), youth.lastID]
    );
    await isolated.legalAcceptanceStore.acceptCurrentPolicies({
        userId: user.lastID,
        accepted: true
    });
    const sessionId = `sprint1a-${user.lastID}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    isolated.sessionStore.set(sessionId, {
        userId: user.lastID,
        youthId: youth.lastID,
        username: email,
        createdAt: Date.now(),
        expiresAt: Date.now() + 600_000
    });
    return `koinonia_session=${sessionId}`;
}

test('Sprint 1A: Anniversary scenario computes exact turnout <=100%, separates Walk-Ins vs First-Timers, and handles edge cases', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const cookie = await createStaffCookie(isolated);
        const db = isolated.db;

        // 1. Seed Event 1 (earlier event) and 88 existing members who attended Event 1
        const event1 = await run(
            db,
            `INSERT INTO events (name, event_date, time_start, venue) VALUES (?, ?, ?, ?)`,
            ['May Worship Night', '2026-05-01', '18:00', 'Main Hall']
        );
        const event2 = await run(
            db,
            `INSERT INTO events (name, event_date, time_start, venue) VALUES (?, ?, ?, ?)`,
            ['FOG Anniversary Celebration', '2026-06-01', '18:00', 'Main Hall']
        );

        const existingIds = [];
        for (let i = 1; i <= 88; i++) {
            const y = await run(
                db,
                `INSERT INTO youth (name, age, email, qr_code) VALUES (?, ?, ?, ?)`,
                [`Existing Member ${i}`, 20, `member${i}@test.local`, `QR-EX-${i}`]
            );
            existingIds.push(y.lastID);
            await run(
                db,
                `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 0, ?)`,
                [y.lastID, event1.lastID, '2026-05-01 18:10:00']
            );
        }

        // Event 2 (Anniversary):
        // - 39 pre-registered: 34 arrive, 5 no-show
        for (let i = 0; i < 39; i++) {
            await run(
                db,
                `INSERT INTO pre_registrations (youth_id, event_id, created_at) VALUES (?, ?, ?)`,
                [existingIds[i], event2.lastID, '2026-05-25 10:00:00']
            );
            if (i < 34) {
                await run(
                    db,
                    `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 0, ?)`,
                    [existingIds[i], event2.lastID, '2026-06-01 18:05:00']
                );
            }
        }

        // - 49 existing members arrive WITHOUT pre-registering (Walk-Ins)
        for (let i = 39; i < 88; i++) {
            await run(
                db,
                `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 0, ?)`,
                [existingIds[i], event2.lastID, '2026-06-01 18:15:00']
            );
        }

        // - 8 brand-new First-Timers arrive (registered at the door)
        for (let i = 1; i <= 8; i++) {
            const ft = await run(
                db,
                `INSERT INTO youth (name, age, email, qr_code) VALUES (?, ?, ?, ?)`,
                [`First Timer ${i}`, 19, `ft${i}@test.local`, `QR-FT-${i}`]
            );
            await run(
                db,
                `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 1, ?)`,
                [ft.lastID, event2.lastID, '2026-06-01 18:20:00']
            );
        }

        const res = await isolated.request(`/api/events/${event2.lastID}/analytics`, { cookie });
        assert.equal(res.status, 200);
        const data = res.json;

        assert.equal(data.arrived_count, 91);
        assert.equal(data.total_arrived, 91);
        assert.equal(data.totalTurnout, 91);
        assert.equal(data.prereg_total, 39);
        assert.equal(data.totalPreRegistered, 39);
        assert.equal(data.prereg_arrived, 34);
        assert.equal(data.preReg, 34);
        assert.equal(data.turnout_rate, 87.2);
        assert.ok(data.turnout_rate <= 100, 'turnout_rate must NEVER exceed 100');
        assert.equal(data.turnoutPercentage, '87.2');
        assert.equal(data.walkin_returning_count, 49);
        assert.equal(data.walkin_count, 49);
        assert.equal(data.walkins, 49);
        assert.equal(data.first_timer_count, 8);
        assert.equal(data.new_walkin_count, 8);
        assert.equal(data.non_prereg_first_timer_count, 8);
        assert.equal(data.prereg_first_timer_count, 0);
        assert.equal(
            data.prereg_arrived + data.walkin_returning_count + data.new_walkin_count,
            data.arrived_count
        );

        // Verify roster enrichment flags
        assert.equal(data.roster.filter(r => r.is_prereg).length, 34);
        assert.equal(data.roster.filter(r => r.is_walkin_returning).length, 49);
        assert.equal(data.roster.filter(r => r.is_new_walkin).length, 8);
        assert.equal(data.roster.filter(r => r.is_first_timer).length, 8);

        // 2. Edge case: prereg_total === 0 returns turnout_rate === null (no Infinity / NaN)
        const event3 = await run(
            db,
            `INSERT INTO events (name, event_date, time_start, venue) VALUES (?, ?, ?, ?)`,
            ['Spontaneous Prayer Night', '2026-07-01', '19:00', 'Chapel']
        );
        for (let i = 0; i < 3; i++) {
            await run(
                db,
                `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 0, ?)`,
                [existingIds[i], event3.lastID, '2026-07-01 19:05:00']
            );
        }
        for (let i = 1; i <= 2; i++) {
            const ft3 = await run(
                db,
                `INSERT INTO youth (name, age, email, qr_code) VALUES (?, ?, ?, ?)`,
                [`Zero PreReg FT ${i}`, 18, `zft${i}@test.local`, `QR-ZFT-${i}`]
            );
            await run(
                db,
                `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 1, ?)`,
                [ft3.lastID, event3.lastID, '2026-07-01 19:10:00']
            );
        }

        const res3 = await isolated.request(`/api/events/${event3.lastID}/analytics`, { cookie });
        assert.equal(res3.status, 200);
        assert.equal(res3.json.arrived_count, 5);
        assert.equal(res3.json.prereg_total, 0);
        assert.equal(res3.json.prereg_arrived, 0);
        assert.equal(res3.json.turnout_rate, null);
        assert.equal(res3.json.turnoutPercentage, null);
        assert.equal(res3.json.walkin_returning_count, 3);
        assert.equal(res3.json.new_walkin_count, 2);
        assert.equal(res3.json.prereg_first_timer_count, 0);
        assert.equal(res3.json.first_timer_count, 2);
        assert.equal(
            res3.json.prereg_arrived + res3.json.walkin_returning_count + res3.json.new_walkin_count,
            res3.json.arrived_count
        );

        // 3. Edge case: First-Timer who pre-registered online ahead of time
        const event4 = await run(
            db,
            `INSERT INTO events (name, event_date, time_start, venue) VALUES (?, ?, ?, ?)`,
            ['Youth Summit', '2026-08-01', '14:00', 'Auditorium']
        );
        const onlineFt = await run(
            db,
            `INSERT INTO youth (name, age, email, qr_code) VALUES (?, ?, ?, ?)`,
            ['Online PreReg First-Timer', 17, 'onlineft@test.local', 'QR-OFT-1']
        );
        await run(
            db,
            `INSERT INTO pre_registrations (youth_id, event_id, created_at) VALUES (?, ?, ?)`,
            [onlineFt.lastID, event4.lastID, '2026-07-20 09:00:00']
        );
        await run(
            db,
            `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 0, ?)`,
            [onlineFt.lastID, event4.lastID, '2026-08-01 14:00:00']
        );

        // One existing member pre-registered and arrived
        await run(
            db,
            `INSERT INTO pre_registrations (youth_id, event_id, created_at) VALUES (?, ?, ?)`,
            [existingIds[0], event4.lastID, '2026-07-21 09:00:00']
        );
        await run(
            db,
            `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 0, ?)`,
            [existingIds[0], event4.lastID, '2026-08-01 14:05:00']
        );

        // One existing member arrived without pre-registering
        await run(
            db,
            `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 0, ?)`,
            [existingIds[1], event4.lastID, '2026-08-01 14:10:00']
        );

        const res4 = await isolated.request(`/api/events/${event4.lastID}/analytics`, { cookie });
        assert.equal(res4.status, 200);
        assert.equal(res4.json.arrived_count, 3);
        assert.equal(res4.json.prereg_total, 2);
        assert.equal(res4.json.prereg_arrived, 2);
        assert.equal(res4.json.turnout_rate, 100);
        assert.equal(res4.json.first_timer_count, 1);
        assert.equal(res4.json.new_walkin_count, 0);
        assert.equal(res4.json.non_prereg_first_timer_count, 0);
        assert.equal(res4.json.prereg_first_timer_count, 1);
        assert.equal(res4.json.walkin_returning_count, 1);
        assert.equal(
            res4.json.prereg_arrived + res4.json.walkin_returning_count + res4.json.new_walkin_count,
            res4.json.arrived_count
        );

        const onlineFtRow = res4.json.roster.find(r => r.youth_id === onlineFt.lastID);
        assert.ok(onlineFtRow, 'pre-registered first-timer must be in roster');
        assert.equal(onlineFtRow.is_prereg, true);
        assert.equal(onlineFtRow.is_first_timer, true);
        assert.equal(onlineFtRow.is_walkin_returning, false);
        assert.equal(onlineFtRow.is_new_walkin, false);

        // 4. Option A Alpha Batch 4 Week 2 scenario:
        //    40 arrived = 14 pre-reg arrived (out of 17 pre-reg, including 1 pre-reg first-timer)
        //               + 18 returning walk-ins
        //               + 8 new walk-ins (non-prereg first-timers)
        //    => first_timer_count = 9 (8 new walk-ins + 1 pre-reg first-timer), turnout_rate = 82.4
        const event5 = await run(
            db,
            `INSERT INTO events (name, event_date, time_start, venue) VALUES (?, ?, ?, ?)`,
            ['Alpha Batch 4 Week 2', '2026-09-01', '18:30', 'Main Hall']
        );

        // 16 existing members pre-registered: 13 arrive, 3 no-show
        for (let i = 0; i < 16; i++) {
            await run(
                db,
                `INSERT INTO pre_registrations (youth_id, event_id, created_at) VALUES (?, ?, ?)`,
                [existingIds[i], event5.lastID, '2026-08-25 10:00:00']
            );
            if (i < 13) {
                await run(
                    db,
                    `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 0, ?)`,
                    [existingIds[i], event5.lastID, '2026-09-01 18:30:00']
                );
            }
        }

        // 1 brand-new First-Timer pre-registered online and arrived (brings pre-reg total to 17, pre-reg arrived to 14)
        const alphaPreRegFt = await run(
            db,
            `INSERT INTO youth (name, age, email, qr_code) VALUES (?, ?, ?, ?)`,
            ['Alpha PreReg First-Timer', 21, 'alpha-prereg-ft@test.local', 'QR-APFT-1']
        );
        await run(
            db,
            `INSERT INTO pre_registrations (youth_id, event_id, created_at) VALUES (?, ?, ?)`,
            [alphaPreRegFt.lastID, event5.lastID, '2026-08-26 11:00:00']
        );
        await run(
            db,
            `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 0, ?)`,
            [alphaPreRegFt.lastID, event5.lastID, '2026-09-01 18:32:00']
        );

        // 18 existing members arrive WITHOUT pre-registering (returning Walk-Ins)
        for (let i = 16; i < 34; i++) {
            await run(
                db,
                `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 0, ?)`,
                [existingIds[i], event5.lastID, '2026-09-01 18:35:00']
            );
        }

        // 8 brand-new First-Timers arrive WITHOUT pre-registering (New Walk-Ins)
        for (let i = 1; i <= 8; i++) {
            const alphaNewWalkin = await run(
                db,
                `INSERT INTO youth (name, age, email, qr_code) VALUES (?, ?, ?, ?)`,
                [`Alpha New Walk-In ${i}`, 20, `alpha-nwi-${i}@test.local`, `QR-ANWI-${i}`]
            );
            await run(
                db,
                `INSERT INTO attendance (youth_id, event_id, is_walkin, checked_in_at) VALUES (?, ?, 1, ?)`,
                [alphaNewWalkin.lastID, event5.lastID, '2026-09-01 18:40:00']
            );
        }

        const res5 = await isolated.request(`/api/events/${event5.lastID}/analytics`, { cookie });
        assert.equal(res5.status, 200);
        assert.equal(res5.json.arrived_count, 40);
        assert.equal(res5.json.prereg_arrived, 14);
        assert.equal(res5.json.prereg_total, 17);
        assert.equal(res5.json.turnout_rate, 82.4);
        assert.equal(res5.json.walkin_returning_count, 18);
        assert.equal(res5.json.new_walkin_count, 8);
        assert.equal(res5.json.non_prereg_first_timer_count, 8);
        assert.equal(res5.json.prereg_first_timer_count, 1);
        assert.equal(res5.json.first_timer_count, 9);
        assert.equal(
            res5.json.prereg_arrived + res5.json.walkin_returning_count + res5.json.new_walkin_count,
            res5.json.arrived_count
        );
        assert.equal(res5.json.roster.filter(r => r.is_new_walkin).length, 8);
        assert.equal(res5.json.roster.filter(r => r.is_first_timer).length, 9);
    } finally {
        await isolated.close();
    }
});

test('Sprint 1A: UI counters, Event Details cards, and SW v126 cache-busting contract', async () => {
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');

    assert.ok(html.includes('ARRIVED'), 'Check-In counter must label ARRIVED');
    assert.ok(html.includes("PRE-REG'D"), "Check-In counter must label PRE-REG'D");
    assert.ok(html.includes('WALK-INS'), 'Check-In counter must label WALK-INS');
    assert.ok(html.includes('NEW WALK-INS'), 'Check-In counter must label NEW WALK-INS');
    assert.ok(html.includes('id="liveTurnoutSub"'), 'Check-In counter must include turnout subtext element');
    assert.ok(html.includes('id="liveFirstTimersSub"'), 'Check-In counter must include first-timers subtext element');
    assert.ok(html.includes('New Guest / First-Timer'), 'Walk-In tab must clearly label New Guest / First-Timer');
    assert.ok(html.includes('id="cardFirstTimer"'), 'Event Details modal must include New Walk-Ins card');
    assert.ok(html.includes('id="statFirstTimers"'), 'Event Details modal must include New Walk-Ins stat');
    assert.ok(html.includes('id="statFirstTimersSub"'), 'Event Details modal must include First-Timers subtext');
    assert.ok(html.includes('fog_sw_reloaded_v169'), 'index.html must bump reload guard to fog_sw_reloaded_v169');
    assert.ok(html.includes('/js/app.js?v=13.42'), 'index.html must load /js/app.js?v=13.42');

    assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v169'"), 'sw.js must bump CACHE_NAME to fog-portal-v169');
    assert.ok(sw.includes('/js/app.js?v=13.42'), 'sw.js must precache /js/app.js?v=13.42');
});
