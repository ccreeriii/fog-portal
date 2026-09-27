'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const fsp = fs.promises;
const repositoryRoot = path.resolve(__dirname, '..');
const {
    ensureCampfireChallengeLobbySchema
} = require('../lib/campfire-challenge-lobby');
const {
    ensureCampfireChallengeEngineSchema
} = require('../lib/campfire-challenge-engine');
const {
    ensureCampfireChallengeDeviceLeaseSchema
} = require('../lib/campfire-challenge-device-lease');

function run(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function callback(error) {
            if (error) return reject(error);
            return resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function get(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => error ? reject(error) : resolve(row));
    });
}

function all(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => error ? reject(error) : resolve(rows));
    });
}

function request(app, pathname, { method = 'GET', cookie, body = {} } = {}) {
    const parsedPath = new URL(pathname, 'http://isolated.test');
    const router = app.router || app._router;
    const matchingRoutes = router.stack.flatMap(layer => {
        if (!layer.route || !layer.route.methods[method.toLowerCase()]) return [];
        const match = layer.matchers[0](parsedPath.pathname);
        return match ? [{ route: layer.route, params: match.params }] : [];
    });
    assert.equal(matchingRoutes.length, 1, `${method} ${parsedPath.pathname} has one registration`);
    const { route, params } = matchingRoutes[0];

    return new Promise((resolve, reject) => {
        let completed = false;
        let handlerIndex = 0;
        const req = {
            body,
            params: { ...params },
            query: Object.fromEntries(parsedPath.searchParams),
            headers: cookie ? { cookie } : {},
            ip: '127.0.0.1',
            socket: { remoteAddress: '127.0.0.1', encrypted: false }
        };
        const res = {
            statusCode: 200,
            status(code) { this.statusCode = code; return this; },
            setHeader() {},
            getHeader() { return undefined; },
            json(json) {
                if (!completed) {
                    completed = true;
                    resolve({ status: this.statusCode, json });
                }
                return this;
            },
            send(value) { return this.json(value); }
        };
        const next = error => {
            if (completed) return;
            if (error) {
                completed = true;
                reject(error);
                return;
            }
            const handler = route.stack[handlerIndex++]?.handle;
            if (!handler) {
                completed = true;
                reject(new Error(`${method} ${parsedPath.pathname} completed without a response`));
                return;
            }
            try {
                Promise.resolve(handler(req, res, next)).catch(reject);
            } catch (handlerError) {
                completed = true;
                reject(handlerError);
            }
        };
        next();
    });
}

async function createIdentity(database, suffix, permissions = []) {
    const username = `CHALLENGE-${suffix}`;
    const youth = await run(
        database,
        `INSERT INTO youth (name, email, qr_code, password, created_at)
         VALUES (?, ?, ?, 'disposable-password', datetime('now'))`,
        [`Challenge ${suffix}`, `${suffix.toLowerCase()}@invalid.test`, username]
    );
    const user = await run(
        database,
        `INSERT INTO users (username, password, permissions, youth_id, created_at)
         VALUES (?, 'disposable-password', ?, ?, datetime('now'))`,
        [username, JSON.stringify(permissions), youth.lastID]
    );
    return { username, youthId: youth.lastID, userId: user.lastID };
}

function createSession(sessionStore, identity) {
    const sessionId = `campfire-challenge-${identity.userId}`;
    sessionStore.set(sessionId, {
        userId: identity.userId,
        youthId: identity.youthId,
        username: identity.username,
        createdAt: Date.now(),
        expiresAt: Date.now() + 600_000
    });
    return `koinonia_session=${sessionId}`;
}

test('Campfire Challenge HTTP routes enforce canonical manager and platform permission matrices', { concurrency: false }, async t => {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'koinonia-campfire-challenge-http-'));
    let database;
    t.after(async () => {
        if (database) {
            await new Promise((resolve, reject) => {
                database.close(error => error ? reject(error) : resolve());
            });
        }
        await fsp.rm(temporaryRoot, { recursive: true, force: true });
    });

    await fsp.mkdir(path.join(temporaryRoot, 'lib'), { recursive: true });
    await fsp.mkdir(path.join(temporaryRoot, 'public', 'img'), { recursive: true });
    for (const directory of ['terms', 'privacy']) {
        await fsp.cp(
            path.join(repositoryRoot, 'public', directory),
            path.join(temporaryRoot, 'public', directory),
            { recursive: true }
        );
    }

    let serverSource = await fsp.readFile(path.join(repositoryRoot, 'server.js'), 'utf8');
    const replacements = [
        ['void runDatabaseBackup();', 'void Promise.resolve();'],
        ['setInterval(() => { void runDatabaseBackup(); }, 1000 * 60 * 60);', 'setInterval(() => {}, 1000 * 60 * 60).unref();'],
        ["cron.schedule('0 9 * * 1',", "((expression, task, options) => ({ stop() {} }))('0 9 * * 1',"],
        ['startServerAfterRuntimeSchemaReady();', 'module.exports = { app, db, sessionStore, ready: applyDeterministicRuntimeMigration() };']
    ];
    for (const [original, replacement] of replacements) {
        assert.ok(serverSource.includes(original), `isolation hook exists: ${original}`);
        serverSource = serverSource.replace(original, replacement);
    }
    await fsp.writeFile(path.join(temporaryRoot, 'server.js'), serverSource);
    await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), {
        recursive: true,
        force: true
    });
    await fsp.symlink(path.join(repositoryRoot, 'node_modules'), path.join(temporaryRoot, 'node_modules'), 'dir');
    await fsp.writeFile(
        path.join(temporaryRoot, 'public', 'index.html'),
        '<!doctype html><title>Isolated Campfire Challenge test</title>'
    );

    const isolated = require(path.join(temporaryRoot, 'server.js'));
    database = isolated.db;
    assert.equal(database.filename, path.join(temporaryRoot, 'fog_community.db'));
    await isolated.ready;
    await ensureCampfireChallengeLobbySchema(database);
    await ensureCampfireChallengeEngineSchema(database);
    await ensureCampfireChallengeDeviceLeaseSchema(database);

    const owner = await createIdentity(database, 'OWNER');
    const admin = await createIdentity(database, 'GROUP-ADMIN');
    const member = await createIdentity(database, 'MEMBER');
    const outsider = await createIdentity(database, 'OUTSIDER');
    const platformEditor = await createIdentity(database, 'PLATFORM-EDITOR', [
        'access_discipleship', 'edit_entries'
    ]);
    const challengeCreator = await createIdentity(database, 'CHALLENGE-CREATOR', [
        'access_discipleship', 'add_entries'
    ]);
    const accessOnly = await createIdentity(database, 'ACCESS-ONLY', ['access_discipleship']);

    const cookies = Object.fromEntries([
        owner, admin, member, outsider, platformEditor, challengeCreator, accessOnly
    ].map(identity => [identity.username, createSession(isolated.sessionStore, identity)]));

    for (let id = 1; id <= 6; id += 1) {
        await run(
            database,
            `INSERT INTO small_groups
                (id, name, leader_id, group_type, games_enabled, created_at)
             VALUES (?, ?, ?, 'campfire', 0, datetime('now'))`,
            [id, `HTTP Campfire ${id}`, owner.youthId]
        );
        await run(
            database,
            `INSERT INTO small_group_members
                (group_id, youth_id, joined_at, status, role)
             VALUES (?, ?, datetime('now'), 'Approved', 'Member')`,
            [id, owner.youthId]
        );
    }
    await run(
        database,
        `INSERT INTO small_groups
            (id, name, leader_id, group_type, games_enabled, created_at)
         VALUES (7, 'HTTP Fire Circle', ?, 'fire_circle', 0, datetime('now'))`,
        [owner.youthId]
    );
    await run(
        database,
        `INSERT INTO small_group_members
            (group_id, youth_id, joined_at, status, role)
         VALUES (2, ?, datetime('now'), 'Approved', 'Admin')`,
        [admin.youthId]
    );
    await run(
        database,
        `INSERT INTO small_group_members
            (group_id, youth_id, joined_at, status, role)
         VALUES (4, ?, datetime('now'), 'Approved', 'Member')`,
        [member.youthId]
    );

    const patchGames = (id, identity, value) => request(
        isolated.app,
        `/api/small-groups/${id}/games-enabled`,
        {
            method: 'PATCH',
            cookie: cookies[identity.username],
            body: { games_enabled: value }
        }
    );

    await t.test('owner, approved Admin, and platform editor may change eligibility', async () => {
        assert.equal((await patchGames(1, owner, 1)).status, 200);
        assert.equal((await patchGames(2, admin, 1)).status, 200);
        assert.equal((await patchGames(3, platformEditor, 1)).status, 200);
        assert.deepEqual(
            (await all(database, 'SELECT id, games_enabled FROM small_groups WHERE id IN (1,2,3) ORDER BY id'))
                .map(row => row.games_enabled),
            [1, 1, 1]
        );
        assert.equal((await patchGames(2, admin, 0)).status, 200);
        assert.equal((await patchGames(2, admin, 1)).status, 200);
    });

    await t.test('ordinary member, nonmember, invalid values, and Fire Circle are rejected', async () => {
        assert.equal((await patchGames(4, member, 1)).status, 403);
        assert.equal((await patchGames(5, outsider, 1)).status, 403);
        const invalid = await patchGames(1, owner, 2);
        assert.equal(invalid.status, 400);
        assert.equal(invalid.json.code, 'INVALID_GAMES_ENABLED');
        const fireCircle = await patchGames(7, owner, 1);
        assert.equal(fireCircle.status, 400);
        assert.equal(fireCircle.json.code, 'FIRE_CIRCLE_GAMES_FORBIDDEN');
        assert.equal((await get(database, 'SELECT games_enabled FROM small_groups WHERE id = 7')).games_enabled, 0);
    });

    await t.test('Challenge creation requires access_discipleship plus add_entries', async () => {
        const payload = { title: 'Authorized HTTP Challenge', campfire_ids: [1, 2, 3] };
        assert.equal((await request(isolated.app, '/api/admin/campfire-challenges', {
            method: 'POST', cookie: cookies[member.username], body: payload
        })).status, 403);
        assert.equal((await request(isolated.app, '/api/admin/campfire-challenges', {
            method: 'POST', cookie: cookies[accessOnly.username], body: payload
        })).status, 403);

        const created = await request(isolated.app, '/api/admin/campfire-challenges', {
            method: 'POST', cookie: cookies[challengeCreator.username], body: payload
        });
        assert.equal(created.status, 201);
        assert.equal(created.json.challenge.status, 'setup');
        assert.equal(created.json.challenge.teams.length, 3);
        assert.equal(created.json.challenge.created_by_user_id, challengeCreator.userId);
    });

    await t.test('Challenge editing requires access_discipleship plus edit_entries', async () => {
        const challenge = await get(database, 'SELECT id FROM campfire_challenges ORDER BY id DESC LIMIT 1');
        const payload = { title: 'Edited HTTP Challenge', campfire_ids: [1, 3] };
        assert.equal((await request(isolated.app, `/api/admin/campfire-challenges/${challenge.id}`, {
            method: 'PUT', cookie: cookies[challengeCreator.username], body: payload
        })).status, 403);

        const edited = await request(isolated.app, `/api/admin/campfire-challenges/${challenge.id}`, {
            method: 'PUT', cookie: cookies[platformEditor.username], body: payload
        });
        assert.equal(edited.status, 200);
        assert.equal(edited.json.challenge.title, payload.title);
        assert.deepEqual(edited.json.challenge.teams.map(team => team.campfire_id), [1, 3]);
    });

    await t.test('Abort & Reset requires edit authority, is auditable, and hides cancelled setup', async () => {
        const challenge = await get(database, 'SELECT id FROM campfire_challenges ORDER BY id DESC LIMIT 1');
        assert.equal((await request(isolated.app, `/api/admin/campfire-challenges/${challenge.id}/abort`, {
            method: 'POST', cookie: cookies[member.username]
        })).status, 403);
        assert.equal((await request(isolated.app, `/api/admin/campfire-challenges/${challenge.id}/abort`, {
            method: 'POST', cookie: cookies[challengeCreator.username]
        })).status, 403);

        const aborted = await request(
            isolated.app,
            `/api/admin/campfire-challenges/${challenge.id}/abort`,
            { method: 'POST', cookie: cookies[platformEditor.username] }
        );
        assert.equal(aborted.status, 200);
        assert.equal(aborted.json.challenge.status, 'cancelled');
        assert.equal(aborted.json.already_cancelled, false);
        assert.equal(aborted.json.realtime_notified, false);
        const listed = await request(isolated.app, '/api/admin/campfire-challenges', {
            cookie: cookies[platformEditor.username]
        });
        assert.equal(listed.status, 200);
        assert.equal(listed.json.challenges.some(item => item.id === challenge.id), false);

        const audit = await get(
            database,
            "SELECT username, details FROM activity_logs WHERE action = 'ABORT_CAMPFIRE_CHALLENGE' ORDER BY id DESC LIMIT 1"
        );
        assert.ok(audit);
        assert.match(audit.details, new RegExp(`Challenge ID ${challenge.id}`));
        assert.match(audit.details, /resulting status cancelled/);

        const repeated = await request(
            isolated.app,
            `/api/admin/campfire-challenges/${challenge.id}/abort`,
            { method: 'POST', cookie: cookies[platformEditor.username] }
        );
        assert.equal(repeated.status, 200);
        assert.equal(repeated.json.already_cancelled, true);
    });
});
