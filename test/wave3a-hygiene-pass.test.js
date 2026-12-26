'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const { Duplex } = require('node:stream');
const test = require('node:test');
const sqlite3 = require('sqlite3');

const fsp = fs.promises;
const repositoryRoot = path.resolve(__dirname, '..');

const {
    initHygieneArchiveSchema,
    auditOrphanRecords,
    cleanupOrphanRecords
} = require('../lib/db-hygiene');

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

function openSqlite(filePath) {
    return new Promise((resolve, reject) => {
        const database = new sqlite3.Database(filePath, error => (error ? reject(error) : resolve(database)));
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

async function createIsolatedApplication({ envOverrides = {} } = {}) {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-wave3a-hygiene-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;
    const managedEnvKeys = [
        'GOOGLE_OAUTH_CLIENT_ID',
        'GOOGLE_CLIENT_ID',
        'GEMINI_API_KEY',
        'SESSION_SECRET',
        'SMTP_PASS',
        'KOINONIA_PUBLIC_ORIGIN',
        'EMAIL_OUTBOX_ENCRYPTION_KEY'
    ];
    const savedEnv = {};
    for (const key of managedEnvKeys) {
        savedEnv[key] = process.env[key];
    }

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public'), { recursive: true });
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

        // Apply controlled environment for this isolated app
        delete process.env.GOOGLE_OAUTH_CLIENT_ID;
        delete process.env.GOOGLE_CLIENT_ID;
        for (const [key, value] of Object.entries(envOverrides)) {
            if (value === undefined || value === null) {
                delete process.env[key];
            } else {
                process.env[key] = String(value);
            }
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
            '    campfireChallengeDatabase,',
            '    gameDatabase,',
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
                'const PASSWORD_RECOVERY_WORKER_INTERVAL_MS = 30 * 1000;',
                'const PASSWORD_RECOVERY_WORKER_INTERVAL_MS = 60 * 60 * 1000;'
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

        async function createAdminSession() {
            const qrCode = `QR-W3A-${crypto.randomBytes(3).toString('hex')}`;
            const yRes = await run(
                application.db,
                `INSERT INTO youth (name, email, qr_code, created_at) VALUES (?, ?, ?, ?)`,
                ['Wave 3A Admin', 'w3a-admin@isolated.test', qrCode, '2026-01-01 10:00:00']
            );
            const permissions = [
                'access_directory',
                'access_events',
                'access_discipleship',
                'add_entries',
                'edit_entries',
                'delete_entries'
            ];
            const uRes = await run(
                application.db,
                `INSERT INTO users (username, password, permissions, youth_id, created_at) VALUES (?, ?, ?, ?, ?)`,
                ['w3a-admin', 'hash-placeholder', JSON.stringify(permissions), yRes.lastID, '2026-01-01 10:00:00']
            );
            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId: uRes.lastID,
                youthId: yRes.lastID,
                source: 'existing_user_gate',
                accepted: true
            });
            const sid = crypto.randomBytes(24).toString('hex');
            application.sessionStore.set(sid, {
                userId: uRes.lastID,
                youthId: yRes.lastID,
                username: 'w3a-admin',
                createdAt: Date.now(),
                expiresAt: Date.now() + 60 * 60 * 1000
            });
            return {
                cookie: `koinonia_session=${sid}`,
                userId: uRes.lastID,
                youthId: yRes.lastID
            };
        }

        return {
            app: application.app,
            db: application.db,
            legalAcceptanceStore: application.legalAcceptanceStore,
            createAdminSession,
            request(pathname, options) {
                return dispatchExpressRequest(application.app, pathname, options);
            },
            async close() {
                try {
                    if (application && application.db) await closeDatabase(application.db);
                } catch {}
                try {
                    if (application && application.campfireChallengeDatabase) {
                        await closeDatabase(application.campfireChallengeDatabase);
                    }
                } catch {}
                try {
                    if (application && application.gameDatabase) {
                        await closeDatabase(application.gameDatabase);
                    }
                } catch {}
                delete require.cache[isolatedServerPath];
                for (const key of managedEnvKeys) {
                    if (savedEnv[key] === undefined) delete process.env[key];
                    else process.env[key] = savedEnv[key];
                }
                if (previousNodePath === undefined) delete process.env.NODE_PATH;
                else process.env.NODE_PATH = previousNodePath;
                Module._initPaths();
                await fsp.rm(temporaryRoot, { recursive: true, force: true });
            }
        };
    } catch (error) {
        for (const key of managedEnvKeys) {
            if (savedEnv[key] === undefined) delete process.env[key];
            else process.env[key] = savedEnv[key];
        }
        if (previousNodePath === undefined) delete process.env.NODE_PATH;
        else process.env.NODE_PATH = previousNodePath;
        Module._initPaths();
        await fsp.rm(temporaryRoot, { recursive: true, force: true });
        throw error;
    }
}

async function seedLegacyOrphanFixtureDb(filePath) {
    const db = await openSqlite(filePath);
    try {
        await run(db, 'PRAGMA foreign_keys = OFF;');
        await run(db, `CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, qr_code TEXT)`);
        await run(db, `CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, event_date TEXT)`);
        await run(db, `CREATE TABLE small_groups (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)`);
        await run(db, `CREATE TABLE attendance (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER, event_id INTEGER, is_walkin INTEGER DEFAULT 0)`);
        await run(db, `CREATE TABLE pre_registrations (id INTEGER PRIMARY KEY AUTOINCREMENT, youth_id INTEGER, event_id INTEGER)`);
        await run(db, `CREATE TABLE event_roles (id INTEGER PRIMARY KEY AUTOINCREMENT, event_id INTEGER, youth_id INTEGER, role_name TEXT)`);
        await run(db, `CREATE TABLE small_group_members (id INTEGER PRIMARY KEY AUTOINCREMENT, group_id INTEGER, youth_id INTEGER)`);

        const validYouth = await run(db, `INSERT INTO youth (name, qr_code) VALUES (?, ?)`, ['Valid Member', 'QR-VALID-1']);
        const validEvent = await run(db, `INSERT INTO events (name, event_date) VALUES (?, ?)`, ['Valid Event', '2026-06-01']);
        const validGroup = await run(db, `INSERT INTO small_groups (name) VALUES (?)`, ['Valid Campfire']);

        // Valid rows (must survive untouched)
        const validAtt = await run(db, `INSERT INTO attendance (youth_id, event_id, is_walkin) VALUES (?, ?, 0)`, [validYouth.lastID, validEvent.lastID]);
        const validPrereg = await run(db, `INSERT INTO pre_registrations (youth_id, event_id) VALUES (?, ?)`, [validYouth.lastID, validEvent.lastID]);
        const validGuestPrereg = await run(db, `INSERT INTO pre_registrations (youth_id, event_id) VALUES (NULL, ?)`, [validEvent.lastID]);
        const validRole = await run(db, `INSERT INTO event_roles (event_id, youth_id, role_name) VALUES (?, ?, 'Usher')`, [validEvent.lastID, validYouth.lastID]);
        const validUnassignedRole = await run(db, `INSERT INTO event_roles (event_id, youth_id, role_name) VALUES (?, NULL, 'Backup Host')`, [validEvent.lastID]);
        const validMember = await run(db, `INSERT INTO small_group_members (group_id, youth_id) VALUES (?, ?)`, [validGroup.lastID, validYouth.lastID]);

        // Synthetic legacy orphan rows (8 total across 4 tables)
        const orphanAttBadEvent = await run(db, `INSERT INTO attendance (youth_id, event_id, is_walkin) VALUES (?, ?, 1)`, [validYouth.lastID, 99901]);
        const orphanAttBadYouth = await run(db, `INSERT INTO attendance (youth_id, event_id, is_walkin) VALUES (?, ?, 0)`, [88801, validEvent.lastID]);
        const orphanPreregBadEvent = await run(db, `INSERT INTO pre_registrations (youth_id, event_id) VALUES (?, ?)`, [validYouth.lastID, 99902]);
        const orphanPreregBadYouth = await run(db, `INSERT INTO pre_registrations (youth_id, event_id) VALUES (?, ?)`, [88802, validEvent.lastID]);
        const orphanRoleBadEvent = await run(db, `INSERT INTO event_roles (event_id, youth_id, role_name) VALUES (?, ?, 'Sound')`, [99903, validYouth.lastID]);
        const orphanRoleBadYouth = await run(db, `INSERT INTO event_roles (event_id, youth_id, role_name) VALUES (?, ?, 'Tech')`, [validEvent.lastID, 88803]);
        const orphanSgmBadGroup = await run(db, `INSERT INTO small_group_members (group_id, youth_id) VALUES (?, ?)`, [77701, validYouth.lastID]);
        const orphanSgmBadYouth = await run(db, `INSERT INTO small_group_members (group_id, youth_id) VALUES (?, ?)`, [validGroup.lastID, 88804]);

        await run(db, 'PRAGMA foreign_keys = ON;');

        return {
            validIds: {
                attendance: validAtt.lastID,
                pre_registrations: [validPrereg.lastID, validGuestPrereg.lastID],
                event_roles: [validRole.lastID, validUnassignedRole.lastID],
                small_group_members: validMember.lastID
            },
            orphanIds: {
                attendance: [orphanAttBadEvent.lastID, orphanAttBadYouth.lastID],
                pre_registrations: [orphanPreregBadEvent.lastID, orphanPreregBadYouth.lastID],
                event_roles: [orphanRoleBadEvent.lastID, orphanRoleBadYouth.lastID],
                small_group_members: [orphanSgmBadGroup.lastID, orphanSgmBadYouth.lastID]
            }
        };
    } finally {
        await closeDatabase(db);
    }
}

async function collectScanFiles(targets) {
    const allowedExt = new Set(['.js', '.html', '.mjs', '.cjs']);
    const collected = [];

    async function walk(entryPath) {
        const stat = await fsp.stat(entryPath);
        if (stat.isFile()) {
            if (allowedExt.has(path.extname(entryPath).toLowerCase())) {
                collected.push(entryPath);
            }
            return;
        }
        if (stat.isDirectory()) {
            const entries = await fsp.readdir(entryPath, { withFileTypes: true });
            for (const entry of entries) {
                if (entry.name.startsWith('.env') || entry.name === 'node_modules' || entry.name === '.git') {
                    continue;
                }
                await walk(path.join(entryPath, entry.name));
            }
        }
    }

    for (const target of targets) {
        const full = path.join(repositoryRoot, target);
        if (fs.existsSync(full)) {
            await walk(full);
        }
    }
    return collected;
}

test('Wave 3A (1): Runtime PRAGMA foreign_keys = ON enforces FK constraints and safe parent DELETE routes', async () => {
    const isolated = await createIsolatedApplication();
    try {
        // 1. Live DB connection reports foreign_keys === 1
        const fkRow = await get(isolated.db, 'PRAGMA foreign_keys;');
        assert.ok(fkRow, 'PRAGMA foreign_keys must return a row');
        assert.equal(Number(fkRow.foreign_keys), 1, 'Runtime SQLite connection must have PRAGMA foreign_keys = ON (1)');

        // 2. Inserting a child row referencing a nonexistent parent fails with SQLITE_CONSTRAINT_FOREIGNKEY
        await assert.rejects(
            () => run(
                isolated.db,
                `INSERT INTO watchtower_prayer_claims
                    (coverage_date, covered_youth_id, claimant_youth_id, claimed_at, expires_at)
                 VALUES ('2026-06-01', 999999, 999998, '2026-06-01T00:00:00Z', '2026-06-01T01:00:00Z')`
            ),
            err => {
                assert.match(String(err.code || err.message), /SQLITE_CONSTRAINT/i);
                assert.match(String(err.message || ''), /FOREIGN KEY constraint failed/i);
                return true;
            },
            'Inserting a child row with nonexistent parent youth_id must fail with SQLITE_CONSTRAINT_FOREIGNKEY'
        );

        await assert.rejects(
            () => run(
                isolated.db,
                `INSERT INTO legal_acceptances
                    (user_id, terms_version, privacy_version, terms_sha256, privacy_sha256, accepted_at, source)
                 VALUES (999999, 'v1', 'v1', 'h1', 'h2', 1700000000000, 'registration')`
            ),
            err => /FOREIGN KEY constraint failed/i.test(String(err.message || '')),
            'Inserting legal_acceptances for a nonexistent user_id must fail with FOREIGN KEY constraint failed'
        );

        // 3. Safe parent DELETE endpoints work cleanly with PRAGMA foreign_keys = ON
        const admin = await isolated.createAdminSession();

        // 3a. DELETE /api/events/:id cleans attendance/preregs/roles and nullifies facility_bookings.event_id
        const evRes = await run(
            isolated.db,
            `INSERT INTO events (name, event_date, time_start, venue, event_points, created_at)
             VALUES ('FK Delete Test Event', '2026-07-01', '18:00', 'Main Hall', 10, '2026-01-01 10:00:00')`
        );
        const eventId = evRes.lastID;
        const spaceRow = await get(isolated.db, `SELECT id FROM facility_spaces LIMIT 1`);
        await run(isolated.db, `INSERT INTO attendance (youth_id, event_id) VALUES (?, ?)`, [admin.youthId, eventId]);
        await run(isolated.db, `INSERT INTO pre_registrations (youth_id, event_id) VALUES (?, ?)`, [admin.youthId, eventId]);
        await run(isolated.db, `INSERT INTO event_roles (event_id, youth_id, role_name) VALUES (?, ?, 'Host')`, [eventId, admin.youthId]);
        let bookingId = null;
        if (spaceRow) {
            const bRes = await run(
                isolated.db,
                `INSERT INTO facility_bookings
                    (space_id, event_id, title, start_at, end_at, requested_by_user_id, status, visibility)
                 VALUES (?, ?, 'Linked Booking', '2026-07-01T18:00:00', '2026-07-01T20:00:00', ?, 'approved', 'community')`,
                [spaceRow.id, eventId, admin.userId]
            );
            bookingId = bRes.lastID;
        }

        const delEventRes = await isolated.request(`/api/events/${eventId}`, {
            method: 'DELETE',
            cookie: admin.cookie
        });
        assert.equal(delEventRes.status, 200);
        assert.equal(delEventRes.json.deleted, 1);
        assert.equal((await get(isolated.db, 'SELECT COUNT(*) AS c FROM attendance WHERE event_id = ?', [eventId])).c, 0);
        if (bookingId) {
            const bookingAfter = await get(isolated.db, 'SELECT event_id FROM facility_bookings WHERE id = ?', [bookingId]);
            assert.equal(bookingAfter.event_id, null, 'facility_bookings.event_id must ON DELETE SET NULL');
        }

        // 3b. DELETE /api/youth/:id cleans FK-referenced legal_acceptances & watchtower claims + child rows
        const targetYouth = await run(
            isolated.db,
            `INSERT INTO youth (name, email, qr_code, created_at) VALUES ('Delete Me', 'delme@isolated.test', 'QR-DELME-1', '2026-01-01 10:00:00')`
        );
        const targetUser = await run(
            isolated.db,
            `INSERT INTO users (username, password, permissions, youth_id, created_at) VALUES ('delme-user', 'hash', '[]', ?, '2026-01-01 10:00:00')`,
            [targetYouth.lastID]
        );
        await isolated.legalAcceptanceStore.acceptCurrentPolicies({
            userId: targetUser.lastID,
            youthId: targetYouth.lastID,
            source: 'existing_user_gate',
            accepted: true
        });
        await run(
            isolated.db,
            `INSERT INTO watchtower_prayer_claims (coverage_date, covered_youth_id, claimant_youth_id, claimed_at, expires_at)
             VALUES ('2026-07-01', ?, ?, '2026-07-01T00:00:00Z', '2026-07-01T01:00:00Z')`,
            [targetYouth.lastID, admin.youthId]
        );

        const delYouthRes = await isolated.request(`/api/youth/${targetYouth.lastID}`, {
            method: 'DELETE',
            cookie: admin.cookie
        });
        assert.equal(delYouthRes.status, 200);
        assert.equal(delYouthRes.json.deleted, 1);

        // 3c. DELETE /api/small-groups/:id cleans child small_group_members before deleting parent
        const grpRes = await run(
            isolated.db,
            `INSERT INTO small_groups (name, leader_id, created_at) VALUES ('Temp Campfire', ?, '2026-01-01 10:00:00')`,
            [admin.youthId]
        );
        await run(
            isolated.db,
            `INSERT INTO small_group_members (group_id, youth_id, joined_at) VALUES (?, ?, '2026-01-01 10:00:00')`,
            [grpRes.lastID, admin.youthId]
        );
        const delGrpRes = await isolated.request(`/api/small-groups/${grpRes.lastID}`, {
            method: 'DELETE',
            cookie: admin.cookie
        });
        assert.equal(delGrpRes.status, 200);
        assert.equal(delGrpRes.json.success, true);
        assert.equal((await get(isolated.db, 'SELECT COUNT(*) AS c FROM small_group_members WHERE group_id = ?', [grpRes.lastID])).c, 0);

        const fkViolations = await all(isolated.db, 'PRAGMA foreign_key_check;');
        assert.equal(fkViolations.length, 0, 'Post-delete PRAGMA foreign_key_check must have 0 violations');
    } finally {
        await isolated.close();
    }
});

test('Wave 3A (2): Orphan attendance/prereg/roles/group archive & cleanup (dryRun, apply, and CLI)', async () => {
    const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-wave3a-orphans-'));
    const fixturePath = path.join(tempDir, 'legacy-orphans.db');
    const cliFixturePath = path.join(tempDir, 'legacy-orphans-cli.db');
    let db;

    try {
        const seeded = await seedLegacyOrphanFixtureDb(fixturePath);
        await fsp.copyFile(fixturePath, cliFixturePath);

        db = await openSqlite(fixturePath);
        await run(db, 'PRAGMA foreign_keys = ON;');

        // 1. Read-only audit detects all 8 synthetic orphans and preserves valid/nullable rows
        const audit = await auditOrphanRecords(db);
        assert.equal(audit.foreign_keys_enabled, true);
        assert.equal(audit.total_orphans, 8);
        assert.equal(audit.orphans.attendance.count, 2);
        assert.equal(audit.orphans.pre_registrations.count, 2);
        assert.equal(audit.orphans.event_roles.count, 2);
        assert.equal(audit.orphans.small_group_members.count, 2);
        assert.deepEqual(audit.orphans.attendance.sample_ids, seeded.orphanIds.attendance);
        assert.deepEqual(audit.orphans.pre_registrations.sample_ids, seeded.orphanIds.pre_registrations);
        assert.deepEqual(audit.orphans.event_roles.sample_ids, seeded.orphanIds.event_roles);
        assert.deepEqual(audit.orphans.small_group_members.sample_ids, seeded.orphanIds.small_group_members);

        // 2. Dry-run returns exact audit report without mutating a single row
        const dryRes = await cleanupOrphanRecords(db, { dryRun: true });
        assert.equal(dryRes.dryRun, true);
        assert.equal(dryRes.total_orphans, 8);
        assert.equal((await get(db, 'SELECT COUNT(*) AS c FROM attendance')).c, 3);
        assert.equal((await get(db, 'SELECT COUNT(*) AS c FROM pre_registrations')).c, 4);
        assert.equal((await get(db, 'SELECT COUNT(*) AS c FROM event_roles')).c, 4);
        assert.equal((await get(db, 'SELECT COUNT(*) AS c FROM small_group_members')).c, 3);
        const archiveTableExistsBeforeApply = await get(
            db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'hygiene_orphan_archive'`
        );
        assert.equal(archiveTableExistsBeforeApply, null, 'dryRun must not mutate schema or create archive rows');

        // 3. Apply archives every orphan with JSON snapshot + reason, deletes orphans, preserves valid rows
        const applyRes = await cleanupOrphanRecords(db, { dryRun: false });
        assert.equal(applyRes.dryRun, false);
        assert.equal(applyRes.archivedCount, 8);
        assert.deepEqual(applyRes.deletedByTable, {
            attendance: 2,
            pre_registrations: 2,
            event_roles: 2,
            small_group_members: 2
        });
        assert.deepEqual(applyRes.postCheckFkViolations, []);

        // Verify valid rows remained untouched
        const remainingAtt = await all(db, 'SELECT id FROM attendance ORDER BY id ASC');
        assert.deepEqual(remainingAtt.map(r => r.id), [seeded.validIds.attendance]);
        const remainingPrereg = await all(db, 'SELECT id FROM pre_registrations ORDER BY id ASC');
        assert.deepEqual(remainingPrereg.map(r => r.id), seeded.validIds.pre_registrations);
        const remainingRoles = await all(db, 'SELECT id FROM event_roles ORDER BY id ASC');
        assert.deepEqual(remainingRoles.map(r => r.id), seeded.validIds.event_roles);
        const remainingSgm = await all(db, 'SELECT id FROM small_group_members ORDER BY id ASC');
        assert.deepEqual(remainingSgm.map(r => r.id), [seeded.validIds.small_group_members]);

        // Verify archive table rows & JSON snapshots
        const archivedRows = await all(db, 'SELECT * FROM hygiene_orphan_archive ORDER BY id ASC');
        assert.equal(archivedRows.length, 8);
        for (const row of archivedRows) {
            assert.ok(row.source_table);
            assert.ok(row.source_row_id);
            assert.ok(row.reason);
            assert.ok(row.archived_at);
            const parsed = JSON.parse(row.row_json);
            assert.equal(String(parsed.id), String(row.source_row_id));
        }

        // Verify post-cleanup audit is 0 orphans & 0 FK violations, and initHygieneArchiveSchema is idempotent
        await initHygieneArchiveSchema(db);
        const postAudit = await auditOrphanRecords(db);
        assert.equal(postAudit.total_orphans, 0);
        assert.deepEqual(postAudit.fk_violations, []);
        await closeDatabase(db);
        db = null;

        // 4. Standalone CLI verification (--dry-run then --apply)
        const cliScript = path.join(repositoryRoot, 'scripts', 'wave3a-db-hygiene.js');
        const dryOut = execFileSync(process.execPath, [cliScript, '--db', cliFixturePath, '--dry-run'], {
            encoding: 'utf8'
        });
        const dryJson = JSON.parse(dryOut);
        assert.equal(dryJson.ok, true);
        assert.equal(dryJson.mode, 'dry-run');
        assert.equal(dryJson.integrity_check, 'ok');
        assert.equal(dryJson.audit.total_orphans, 8);
        assert.equal(dryJson.cleanup, undefined);

        const applyOut = execFileSync(process.execPath, [cliScript, '--db', cliFixturePath, '--apply'], {
            encoding: 'utf8'
        });
        const applyJson = JSON.parse(applyOut);
        assert.equal(applyJson.ok, true);
        assert.equal(applyJson.mode, 'apply');
        assert.equal(applyJson.integrity_check, 'ok');
        assert.equal(applyJson.cleanup.archivedCount, 8);
        assert.deepEqual(applyJson.cleanup.postCheckFkViolations, []);
    } finally {
        if (db) {
            try { await closeDatabase(db); } catch {}
        }
        await fsp.rm(tempDir, { recursive: true, force: true });
    }
});

test('Wave 3A (3): Zero hardcoded Google OAuth Client IDs, .env.example safe placeholders, and /api/config/public contract', async () => {
    // 1. Static scan across server.js, routes/, lib/, public/ confirms ZERO hardcoded apps.googleusercontent.com strings
    const scanFiles = await collectScanFiles(['server.js', 'routes', 'lib', 'public']);
    assert.ok(scanFiles.length > 10, 'Static scan must cover server.js, routes/, lib/, and public/');
    const offendingFiles = [];
    for (const filePath of scanFiles) {
        const content = await fsp.readFile(filePath, 'utf8');
        if (/apps\.googleusercontent\.com/i.test(content)) {
            offendingFiles.push(path.relative(repositoryRoot, filePath));
        }
    }
    assert.deepEqual(
        offendingFiles,
        [],
        `Hardcoded apps.googleusercontent.com strings must be removed from: ${offendingFiles.join(', ')}`
    );

    // 2. Verify .env.example exists with safe placeholders only
    const envExamplePath = path.join(repositoryRoot, '.env.example');
    const envExample = await fsp.readFile(envExamplePath, 'utf8');
    assert.match(envExample, /^GOOGLE_OAUTH_CLIENT_ID=\s*$/m);
    assert.match(envExample, /^GEMINI_API_KEY=\s*$/m);
    assert.match(envExample, /^GEMINI_MODEL=gemini-3\.5-flash-lite\s*$/m);
    assert.equal(/apps\.googleusercontent\.com/i.test(envExample), false, '.env.example must not contain real OAuth IDs');

    // 3. With GOOGLE_OAUTH_CLIENT_ID configured (+ secret env vars present to verify zero leakage)
    const testClientId = 'wave3a-test-client-id.example.invalid';
    const secretGeminiKey = 'AIza-FAKE-TEST-SECRET-DO-NOT-LEAK';
    const secretSession = 'super-secret-session-token-999';
    const enabledApp = await createIsolatedApplication({
        envOverrides: {
            GOOGLE_OAUTH_CLIENT_ID: testClientId,
            GEMINI_API_KEY: secretGeminiKey,
            SESSION_SECRET: secretSession
        }
    });
    try {
        const res = await enabledApp.request('/api/config/public');
        assert.equal(res.status, 200);
        assert.match(res.cacheControl, /no-store/i);
        assert.match(res.cacheControl, /private/i);
        assert.equal(res.nosniff.toLowerCase(), 'nosniff');
        assert.deepEqual(Object.keys(res.json).sort(), ['googleOauthClientId', 'googleSignInEnabled']);
        assert.deepEqual(res.json, {
            googleOauthClientId: testClientId,
            googleSignInEnabled: true
        });
        assert.equal(res.text.includes(secretGeminiKey), false, 'Must NEVER leak GEMINI_API_KEY');
        assert.equal(res.text.includes(secretSession), false, 'Must NEVER leak SESSION_SECRET');
        assert.equal(res.text.includes('GEMINI_API_KEY'), false);
        assert.equal(res.text.includes('SESSION_SECRET'), false);
    } finally {
        await enabledApp.close();
    }

    // 4. Without GOOGLE_OAUTH_CLIENT_ID configured -> disabled cleanly + POST /api/auth/google returns 503
    const disabledApp = await createIsolatedApplication({
        envOverrides: {
            GOOGLE_OAUTH_CLIENT_ID: null,
            GOOGLE_CLIENT_ID: null
        }
    });
    try {
        const cfgRes = await disabledApp.request('/api/config/public');
        assert.equal(cfgRes.status, 200);
        assert.deepEqual(cfgRes.json, {
            googleOauthClientId: null,
            googleSignInEnabled: false
        });

        const googleLoginRes = await disabledApp.request('/api/auth/google', {
            method: 'POST',
            body: { token: 'fake-id-token' }
        });
        assert.equal(googleLoginRes.status, 503);
        assert.deepEqual(googleLoginRes.json, {
            error: 'Google Sign-In is not configured on this server.'
        });

        const claimGoogleRes = await disabledApp.request('/api/account-claim/activate-google', {
            method: 'POST',
            body: { token: 'fake-claim-token', google_token: 'fake-id-token' }
        });
        assert.equal(claimGoogleRes.status, 503);
        assert.deepEqual(claimGoogleRes.json, {
            error: 'Google Sign-In is not configured on this server.'
        });
    } finally {
        await disabledApp.close();
    }
});

test('Wave 3A (4): fog-portal-v184 cache-busting and dynamic frontend Google Sign-In wiring', async () => {
    const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const appJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');
    const claimJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'claim.js'), 'utf8');

    assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v184'"), 'public/sw.js must bump CACHE_NAME to fog-portal-v184');
    assert.ok(sw.includes('/js/app.js?v=13.42'), 'public/sw.js must precache /js/app.js?v=13.42');

    assert.ok(html.includes('fog_sw_reloaded_v184'), 'public/index.html must bump reload guard to fog_sw_reloaded_v184');
    assert.ok(html.includes('/js/app.js?v=13.42'), 'public/index.html must reference /js/app.js?v=13.42');
    assert.ok(html.includes('id="googleSignInContainer"'), 'public/index.html must include hidden #googleSignInContainer');
    assert.equal(html.includes('data-client_id='), false, 'public/index.html must not contain hardcoded data-client_id');

    assert.ok(appJs.includes('/api/config/public'), 'public/js/app.js must fetch /api/config/public');
    assert.ok(appJs.includes('__FOG_PUBLIC_CONFIG__'), 'public/js/app.js must cache public config on window.__FOG_PUBLIC_CONFIG__');
    assert.ok(appJs.includes('google.accounts.id.initialize'), 'public/js/app.js must initialize GSI dynamically');
    assert.ok(appJs.includes('google.accounts.id.renderButton'), 'public/js/app.js must render Google button dynamically');

    assert.ok(claimJs.includes('/api/config/public'), 'public/js/claim.js must fetch /api/config/public');
    assert.ok(claimJs.includes('__FOG_PUBLIC_CONFIG__'), 'public/js/claim.js must cache public config on window.__FOG_PUBLIC_CONFIG__');
});
