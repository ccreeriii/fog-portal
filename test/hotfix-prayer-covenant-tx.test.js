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

function execSql(database, sql) {
    return new Promise((resolve, reject) => {
        database.exec(sql, error => (error ? reject(error) : resolve()));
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
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-hotfix-prayer-tx-'));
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
            '<!doctype html><title>Hotfix Prayer Covenant TX Test</title>'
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
            '    GrowthJourney,',
            '    PrayerCovenantDaily,',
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

        for (const migrationFile of [
            '20260913_growth_journey_v1.sql',
            '20260914_growth_prayer_rhythm_v1.sql'
        ]) {
            const sql = await fsp.readFile(path.join(repositoryRoot, 'migrations', migrationFile), 'utf8');
            await execSql(application.db, sql);
        }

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

async function createEnrolledMember(application, index) {
    const email = `prayer-tx-member-${index}@invalid.test`;
    const name = `Prayer Member ${index}`;
    const youth = await run(
        application.db,
        `INSERT INTO youth (name, age, email, mobile, social_media, birthday, parents_name, qr_code, address, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [name, 22, email, `0917000000${index}`, `@prayer${index}`, '2004-04-04', 'Guardian Name', email, '123 Test St']
    );
    const user = await run(
        application.db,
        `INSERT INTO users (username, permissions, youth_id, created_at)
         VALUES (?, ?, ?, datetime('now'))`,
        [email, '[]', youth.lastID]
    );
    const legalResult = await application.legalAcceptanceStore.acceptCurrentPolicies({
        userId: user.lastID,
        accepted: true
    });
    assert.equal(legalResult.accepted, true);

    await application.GrowthJourney.enrollPrayerCovenantChallenge(application.db, youth.lastID, {
        actor: email
    });

    const sessionId = `hotfix-tx-${user.lastID}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    application.sessionStore.set(sessionId, {
        userId: user.lastID,
        youthId: youth.lastID,
        username: email,
        createdAt: Date.now(),
        expiresAt: Date.now() + 600_000
    });

    return {
        youthId: youth.lastID,
        userId: user.lastID,
        username: email,
        name,
        cookie: `koinonia_session=${sessionId}`
    };
}

test('Hotfix — Prayer Covenant Daily concurrent load & send never trigger nested SQLite transactions', { concurrency: false }, async t => {
    const appCtx = await createIsolatedApplication();
    t.after(() => appCtx.close());

    const capturedErrors = [];
    const originalConsoleError = console.error;
    console.error = (...args) => {
        capturedErrors.push(args.map(arg => (arg instanceof Error ? `${arg.message}\n${arg.stack}` : String(arg))).join(' '));
        originalConsoleError(...args);
    };
    t.after(() => {
        console.error = originalConsoleError;
    });

    const members = [];
    for (let i = 1; i <= 5; i += 1) {
        members.push(await createEnrolledMember(appCtx, i));
    }

    await t.test('1. Cold-start Promise.all of 5 simultaneous GET /api/prayer-covenant/daily-pal calls succeeds cleanly', async () => {
        const responses = await Promise.all(
            members.map(member =>
                appCtx.request('/api/prayer-covenant/daily-pal', {
                    method: 'GET',
                    cookie: member.cookie
                })
            )
        );

        assert.equal(responses.length, 5);
        for (let i = 0; i < responses.length; i += 1) {
            const res = responses[i];
            const member = members[i];
            assert.equal(res.status, 200, `Expected 200 for member ${member.youthId}, got ${res.status}: ${res.text}`);
            assert.equal(res.json.success, true);
            assert.equal(res.json.available, true);
            assert.ok(res.json.prayerPal && Number.isInteger(res.json.prayerPal.youthId));
            assert.notEqual(res.json.prayerPal.youthId, member.youthId, 'Prayer Pal must never be self');
            member.palYouthId = res.json.prayerPal.youthId;
        }
    });

    await t.test('2. Simultaneous overlapping POST /send (including duplicate sender) and GET /daily-pal calls never collide', async () => {
        const [
            send1a,
            send1b,
            send2,
            send3,
            load4,
            load5
        ] = await Promise.all([
            appCtx.request('/api/prayer-covenant/daily-pal/send', {
                method: 'POST',
                cookie: members[0].cookie,
                body: { receiver_id: members[0].palYouthId, message: 'Praying for peace and strength today (A).' }
            }),
            appCtx.request('/api/prayer-covenant/daily-pal/send', {
                method: 'POST',
                cookie: members[0].cookie,
                body: { receiver_id: members[0].palYouthId, message: 'Praying for peace and strength today (B).' }
            }),
            appCtx.request('/api/prayer-covenant/daily-pal/send', {
                method: 'POST',
                cookie: members[1].cookie,
                body: { receiver_id: members[1].palYouthId, message: 'Lifting you up in prayer today.' }
            }),
            appCtx.request('/api/prayer-covenant/daily-pal/send', {
                method: 'POST',
                cookie: members[2].cookie,
                body: { receiver_id: members[2].palYouthId, message: 'May God bless your week ahead.' }
            }),
            appCtx.request('/api/prayer-covenant/daily-pal', {
                method: 'GET',
                cookie: members[3].cookie
            }),
            appCtx.request('/api/prayer-covenant/daily-pal', {
                method: 'GET',
                cookie: members[4].cookie
            })
        ]);

        // Duplicate concurrent sends by member 1: exactly one 200 and one 409 already_sent_today
        const dupStatuses = [send1a.status, send1b.status].sort((a, b) => a - b);
        assert.deepEqual(dupStatuses, [200, 409], `Expected [200, 409] for duplicate send, got ${JSON.stringify(dupStatuses)}`);
        const dup409 = send1a.status === 409 ? send1a : send1b;
        assert.equal(dup409.json.reason, 'already_sent_today');

        // Distinct senders and concurrent loads all succeed
        assert.equal(send2.status, 200, `send2 failed: ${send2.text}`);
        assert.equal(send2.json.success, true);
        assert.equal(send2.json.prayedToday, true);

        assert.equal(send3.status, 200, `send3 failed: ${send3.text}`);
        assert.equal(send3.json.success, true);
        assert.equal(send3.json.prayedToday, true);

        assert.equal(load4.status, 200, `load4 failed: ${load4.text}`);
        assert.equal(load4.json.success, true);
        assert.equal(load4.json.available, true);

        assert.equal(load5.status, 200, `load5 failed: ${load5.text}`);
        assert.equal(load5.json.success, true);
        assert.equal(load5.json.available, true);
    });

    await t.test('3. Failed transaction inside runSerializedTransaction rolls back cleanly without dangling state', async () => {
        await assert.rejects(
            () => appCtx.PrayerCovenantDaily.runSerializedTransaction(appCtx.db, async () => {
                throw new Error('simulated_tx_failure');
            }),
            /simulated_tx_failure/
        );

        // Immediately following serialized transaction must succeed without nested transaction error
        const ok = await appCtx.PrayerCovenantDaily.runSerializedTransaction(appCtx.db, async () => 'recovered');
        assert.equal(ok, 'recovered');
    });

    const nestedTxErrors = capturedErrors.filter(msg =>
        msg.includes('cannot start a transaction within a transaction') ||
        msg.includes('[PRAYER_COVENANT_DAILY]')
    );
    assert.deepEqual(nestedTxErrors, [], `Unexpected Prayer Covenant DB errors: ${nestedTxErrors.join('\n')}`);
});
