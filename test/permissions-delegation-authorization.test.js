'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const fsp = fs.promises;
const repositoryRoot = path.resolve(__dirname, '..');

function run(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function(error) {
            if (error) return reject(error);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function get(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => error ? reject(error) : resolve(row || null));
    });
}

function closeDatabase(database) {
    return new Promise((resolve, reject) => {
        database.close(error => error ? reject(error) : resolve());
    });
}

function request(app, pathname, { method = 'GET', cookie, body = {}, headers = {} } = {}) {
    const parsedPath = new URL(pathname, 'http://isolated.test');
    const router = app.router || app._router;
    let routeMatch;
    const routeLayer = router.stack.find(layer => {
        if (!layer.route || !layer.route.methods[method.toLowerCase()]) return false;
        routeMatch = layer.matchers[0](parsedPath.pathname);
        return Boolean(routeMatch);
    });
    assert.ok(routeLayer, `${method} ${parsedPath.pathname} is registered`);

    return new Promise((resolve, reject) => {
        let completed = false;
        let handlerIndex = 0;
        const responseHeaders = Object.create(null);
        const req = {
            body,
            params: { ...routeMatch.params },
            query: Object.fromEntries(parsedPath.searchParams),
            headers: {
                ...(cookie ? { cookie } : {}),
                ...Object.fromEntries(
                    Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value])
                )
            },
            ip: '127.0.0.1',
            socket: { remoteAddress: '127.0.0.1', encrypted: false }
        };
        const res = {
            statusCode: 200,
            status(code) { this.statusCode = code; return this; },
            setHeader(name, value) { responseHeaders[name.toLowerCase()] = value; },
            getHeader(name) { return responseHeaders[name.toLowerCase()]; },
            json(json) {
                if (!completed) {
                    completed = true;
                    resolve({ status: this.statusCode, json, headers: responseHeaders });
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
            const handler = routeLayer.route.stack[handlerIndex++]?.handle;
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

async function createIsolatedApplication() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'koinonia-permissions-auth-'));
    let application;
    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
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
            '<!doctype html><title>Isolated permissions test</title>'
        );

        const dependencyCandidates = [
            path.join(repositoryRoot, 'node_modules'),
            path.resolve(repositoryRoot, '..', 'fog-portal-codex', 'node_modules')
        ];
        const dependencyRoot = dependencyCandidates.find(candidate =>
            fs.existsSync(path.join(candidate, 'express', 'package.json'))
        );
        assert.ok(dependencyRoot, 'an existing test dependency installation is available');
        await fsp.symlink(dependencyRoot, path.join(temporaryRoot, 'node_modules'), 'dir');

        const serverSource = await fsp.readFile(path.join(repositoryRoot, 'server.js'), 'utf8');
        const exportHook = [
            'module.exports = {',
            '    app,',
            '    db,',
            '    sessionStore,',
            '    BOOTSTRAP_STRONG_ADMIN_USERNAME,',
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
        await fsp.writeFile(path.join(temporaryRoot, 'server.js'), isolatedSource);

        application = require(path.join(temporaryRoot, 'server.js'));
        await application.ready;
        assert.equal(application.db.filename, path.join(temporaryRoot, 'fog_community.db'));

        return {
            ...application,
            temporaryRoot,
            async close() {
                await closeDatabase(application.db);
                await fsp.rm(temporaryRoot, { recursive: true, force: true });
            }
        };
    } catch (error) {
        if (application && application.db) await closeDatabase(application.db).catch(() => {});
        await fsp.rm(temporaryRoot, { recursive: true, force: true });
        throw error;
    }
}

async function createIdentity(database, suffix, permissions = [], usernameOverride = null) {
    const username = usernameOverride || `PERMISSIONS-${suffix}`;
    const youth = await run(
        database,
        `INSERT INTO youth (name, email, qr_code, created_at)
         VALUES (?, ?, ?, datetime('now'))`,
        [`Permissions ${suffix}`, `${suffix.toLowerCase()}@invalid.test`, username]
    );
    const user = await run(
        database,
        `INSERT INTO users (username, permissions, youth_id, created_at)
         VALUES (?, ?, ?, datetime('now'))`,
        [username, JSON.stringify(permissions), youth.lastID]
    );
    return { username, youthId: youth.lastID, userId: user.lastID };
}

function createSession(sessionStore, identity, suffix) {
    const sessionId = `permissions-${suffix}-${identity.userId}`;
    sessionStore.set(sessionId, {
        userId: identity.userId,
        youthId: identity.youthId,
        username: identity.username,
        createdAt: Date.now(),
        expiresAt: Date.now() + 600_000
    });
    return `koinonia_session=${sessionId}`;
}

async function storedPermissions(database, userId) {
    const row = await get(database, 'SELECT permissions FROM users WHERE id = ?', [userId]);
    return JSON.parse(row.permissions);
}

test('delegated permissions mutation preserves canonical Strong Admin boundaries', { concurrency: false }, async t => {
    const application = await createIsolatedApplication();
    t.after(() => application.close());

    const ordinary = await createIdentity(application.db, 'ORDINARY');
    const delegate = await createIdentity(application.db, 'DELEGATE', ['access_permissions']);
    const target = await createIdentity(application.db, 'TARGET', ['access_events']);
    const protectedDelegate = await createIdentity(
        application.db,
        'PROTECTED-DELEGATE',
        ['access_permissions', 'access_events']
    );
    const strongAdmin = await createIdentity(
        application.db,
        'STRONG',
        ['access_permissions'],
        application.BOOTSTRAP_STRONG_ADMIN_USERNAME
    );

    const ordinaryCookie = createSession(application.sessionStore, ordinary, 'ordinary');
    const delegateCookie = createSession(application.sessionStore, delegate, 'delegate');
    const strongCookie = createSession(application.sessionStore, strongAdmin, 'strong');
    const endpoint = youthId => `/api/youth/${youthId}/permissions`;

    await t.test('authentication and delegated named permission are required', async () => {
        const before = await storedPermissions(application.db, target.userId);
        assert.equal((await request(application.app, endpoint(target.youthId), {
            method: 'PUT', body: { permissions: ['access_events'] }
        })).status, 401);
        assert.equal((await request(application.app, endpoint(target.youthId), {
            method: 'PUT', cookie: ordinaryCookie,
            body: { permissions: ['access_events'], actor: strongAdmin.username }
        })).status, 403);
        assert.deepEqual(await storedPermissions(application.db, target.userId), before);
    });

    await t.test('delegate can grant and remove ordinary recognized permissions', async () => {
        const granted = await request(application.app, endpoint(target.youthId), {
            method: 'PUT', cookie: delegateCookie,
            body: { permissions: ['access_events', 'access_activity'] }
        });
        assert.equal(granted.status, 200);
        assert.deepEqual(granted.json, { success: true });
        assert.deepEqual(
            await storedPermissions(application.db, target.userId),
            ['access_events', 'access_activity']
        );

        const removed = await request(application.app, endpoint(target.youthId), {
            method: 'PUT', cookie: delegateCookie, body: { permissions: [] }
        });
        assert.equal(removed.status, 200);
        assert.deepEqual(await storedPermissions(application.db, target.userId), []);
    });

    await t.test('delegate cannot grant or remove access_permissions', async () => {
        const beforeGrant = await storedPermissions(application.db, target.userId);
        assert.equal((await request(application.app, endpoint(target.youthId), {
            method: 'PUT', cookie: delegateCookie,
            body: { permissions: ['access_permissions', 'access_events'] }
        })).status, 403);
        assert.deepEqual(await storedPermissions(application.db, target.userId), beforeGrant);

        const beforeRemoval = await storedPermissions(application.db, protectedDelegate.userId);
        assert.equal((await request(application.app, endpoint(protectedDelegate.youthId), {
            method: 'PUT', cookie: delegateCookie,
            body: { permissions: ['access_events'] }
        })).status, 403);
        assert.deepEqual(
            await storedPermissions(application.db, protectedDelegate.userId),
            beforeRemoval
        );
    });

    await t.test('delegate cannot modify the canonical Strong Admin target at all', async () => {
        const before = await storedPermissions(application.db, strongAdmin.userId);
        const response = await request(application.app, endpoint(strongAdmin.youthId), {
            method: 'PUT', cookie: delegateCookie,
            body: { permissions: ['access_permissions', 'access_events'] }
        });
        assert.equal(response.status, 403);
        assert.deepEqual(await storedPermissions(application.db, strongAdmin.userId), before);
    });

    await t.test('canonical Strong Admin can grant and remove access_permissions', async () => {
        assert.equal((await request(application.app, endpoint(target.youthId), {
            method: 'PUT', cookie: strongCookie,
            body: { permissions: ['access_directory', 'access_permissions'] }
        })).status, 200);
        assert.deepEqual(
            await storedPermissions(application.db, target.userId),
            ['access_directory', 'access_permissions']
        );

        assert.equal((await request(application.app, endpoint(target.youthId), {
            method: 'PUT', cookie: strongCookie,
            body: { permissions: ['access_directory'] }
        })).status, 200);
        assert.deepEqual(await storedPermissions(application.db, target.userId), ['access_directory']);
    });

    await t.test('invalid payloads return 400 without mutation', async () => {
        const invalidCases = [
            { permissions: ['access_directory', 'unknown_permission'] },
            { permissions: 'access_directory' },
            {},
            { permissions: ['access_directory', 7] },
            { permissions: ['access_directory', 'access_directory'] }
        ];
        for (const body of invalidCases) {
            const before = await storedPermissions(application.db, target.userId);
            const response = await request(application.app, endpoint(target.youthId), {
                method: 'PUT', cookie: delegateCookie, body
            });
            assert.equal(response.status, 400, JSON.stringify(body));
            assert.deepEqual(await storedPermissions(application.db, target.userId), before);
        }

        const beforePartialId = await storedPermissions(application.db, target.userId);
        assert.equal((await request(application.app, `/api/youth/${target.youthId}junk/permissions`, {
            method: 'PUT', cookie: delegateCookie,
            body: { permissions: ['access_activity'] }
        })).status, 400);
        assert.deepEqual(await storedPermissions(application.db, target.userId), beforePartialId);
    });

    await t.test('nonexistent target returns 404', async () => {
        const response = await request(application.app, '/api/youth/999999999/permissions', {
            method: 'PUT', cookie: delegateCookie,
            body: { permissions: ['access_directory'] }
        });
        assert.equal(response.status, 404);
        assert.deepEqual(response.json, { success: false, error: 'Member not found.' });
    });

    await t.test('failed required database write never reports success', async () => {
        await run(application.db, `CREATE TRIGGER reject_permissions_update
            BEFORE UPDATE OF permissions ON users
            WHEN OLD.id = ${Number(target.userId)}
            BEGIN SELECT RAISE(ABORT, 'simulated permissions write failure'); END`);
        try {
            const before = await storedPermissions(application.db, target.userId);
            const response = await request(application.app, endpoint(target.youthId), {
                method: 'PUT', cookie: delegateCookie,
                body: { permissions: ['access_activity'] }
            });
            assert.equal(response.status, 500);
            assert.deepEqual(response.json, {
                success: false,
                error: 'Unable to update permissions.'
            });
            assert.deepEqual(await storedPermissions(application.db, target.userId), before);
        } finally {
            await run(application.db, 'DROP TRIGGER reject_permissions_update');
        }
    });

    await t.test('ordinary replacement still works and legacy actor cannot elevate authority', async () => {
        const replaced = await request(application.app, endpoint(target.youthId), {
            method: 'PUT', cookie: delegateCookie,
            body: {
                permissions: ['access_checkin', 'edit_entries'],
                actor: strongAdmin.username
            }
        });
        assert.equal(replaced.status, 200);
        assert.deepEqual(
            await storedPermissions(application.db, target.userId),
            ['access_checkin', 'edit_entries']
        );

        const beforeForgery = await storedPermissions(application.db, target.userId);
        const forged = await request(application.app, endpoint(target.youthId), {
            method: 'PUT', cookie: ordinaryCookie,
            body: {
                permissions: ['access_permissions'],
                actor: strongAdmin.username,
                is_admin: true
            }
        });
        assert.equal(forged.status, 403);
        assert.deepEqual(await storedPermissions(application.db, target.userId), beforeForgery);
    });

    await t.test('delegated administrator remains forbidden from unrelated Strong Admin route', async () => {
        assert.equal((await request(application.app, `/api/admin/pass-id/${target.youthId}`, {
            cookie: delegateCookie
        })).status, 403);
        assert.equal((await request(application.app, `/api/admin/pass-id/${target.youthId}`, {
            cookie: strongCookie
        })).status, 404);
    });
});

test('permissions frontend classifies HTTP failures and gates the effective UI', () => {
    const appSource = fs.readFileSync(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');
    const saveStart = appSource.indexOf('window.handleSavePermissionsFromModal = function()');
    const saveEnd = appSource.indexOf("document.addEventListener('DOMContentLoaded'", saveStart);
    assert.ok(saveStart >= 0 && saveEnd > saveStart);
    const saveHandler = appSource.slice(saveStart, saveEnd);

    for (const status of [400, 401, 403, 404]) {
        assert.match(saveHandler, new RegExp(`res\\.status === ${status}`));
    }
    assert.match(saveHandler, /res\.status >= 500/);
    assert.match(saveHandler, /connect to the server[\s\S]*network connection/i);
    assert.match(saveHandler, /unexpected response/i);
    assert.doesNotMatch(saveHandler, /if\s*\(!res\.ok\)\s*throw/);
    assert.doesNotMatch(saveHandler, /actor\s*:\s*currentUser/);
    assert.doesNotMatch(saveHandler, /Network error updating permissions/);

    const finalRouterStart = appSource.indexOf('window.switchTab = function(tabId, subTabId = null)');
    const finalRouterEnd = appSource.indexOf('window.renderBottomNav = function', finalRouterStart);
    const finalRouter = appSource.slice(finalRouterStart, finalRouterEnd);
    assert.match(
        finalRouter,
        /tabId === 'permissionsTab' && !window\.hasPerm\('access_permissions'\)/
    );

    const sidebarStart = appSource.indexOf('// --- 1. DEFINITIVE SIDEBAR MENU WITH MEMBERSHIP LOGS ---');
    const sidebarEnd = appSource.indexOf('// Ensure Membership Admin Tab exists in HTML', sidebarStart);
    const sidebar = appSource.slice(sidebarStart, sidebarEnd);
    assert.match(
        sidebar,
        /const canManagePermissions = Boolean\(window\.hasPerm && window\.hasPerm\('access_permissions'\)\)/
    );
    assert.match(sidebar, /if \(canManagePermissions\)[\s\S]*data-target="permissionsTab"/);
    assert.equal((sidebar.match(/data-target="permissionsTab"/g) || []).length, 1);
    const permissionsControl = sidebar.indexOf('data-target="permissionsTab"');
    assert.ok(permissionsControl > sidebar.indexOf('if (canManagePermissions)'));
});

test('backend keeps one recognized permission list and unrelated Strong Admin guards', () => {
    const serverSource = fs.readFileSync(path.join(repositoryRoot, 'server.js'), 'utf8');
    assert.match(serverSource, /const PORTAL_PERMISSION_NAMES = Object\.freeze\(\[/);
    assert.match(serverSource, /const superadminPermissions = JSON\.stringify\(PORTAL_PERMISSION_NAMES\)/);
    assert.match(
        serverSource,
        /app\.put\('\/api\/youth\/:id\/permissions', requirePermission\('access_permissions'\),/
    );
    assert.match(
        serverSource,
        /app\.get\('\/api\/admin\/pass-id\/:id', requireStrongAdmin,/
    );
    assert.match(serverSource, /function isCanonicalStrongAdminUser\(user\)/);
});
