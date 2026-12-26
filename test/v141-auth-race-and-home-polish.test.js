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

function closeDatabase(database) {
    return new Promise((resolve, reject) => {
        database.close(error => (error ? reject(error) : resolve()));
    });
}

class MockSocket extends Duplex {
    constructor(remoteAddress = '127.0.0.1') {
        super({ highWaterMark: 4 * 1024 * 1024 });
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

function dispatchExpressRequest(app, pathname, { method = 'GET', cookie, body, headers = {}, remoteAddress = '127.0.0.1' } = {}) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const socket = new MockSocket(remoteAddress);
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
            const text = Buffer.concat(bodyBuffers).toString('utf8');
            let json = null;
            try {
                json = JSON.parse(text);
            } catch {
                json = null;
            }
            const rawSetCookie = res.getHeader('set-cookie');
            const setCookies = Array.isArray(rawSetCookie)
                ? rawSetCookie.map(String)
                : rawSetCookie
                    ? [String(rawSetCookie)]
                    : [];
            resolve({
                status: res.statusCode,
                contentType: String(res.getHeader('content-type') || ''),
                cacheControl: String(res.getHeader('cache-control') || ''),
                setCookies,
                json,
                text
            });
        };

        res.write = (chunk, encoding, cb) => {
            if (chunk) bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
            return originalWrite(chunk, encoding, cb);
        };
        res.end = (chunk, encoding, cb) => {
            if (chunk) bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
            const out = originalEnd(chunk, encoding, cb);
            finishResponse();
            return out;
        };

        res.on('finish', finishResponse);
        res.on('error', err => {
            if (!settled) {
                settled = true;
                reject(err);
            }
        });

        if (payloadBuf) req.push(payloadBuf);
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
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v141-auth-home-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });

        const staticCopies = [
            ['public', 'index.html'],
            ['public', 'sw.js'],
            ['public', 'css', 'fog-home.css'],
            ['public', 'js', 'app.js'],
            ['public', 'js', 'fog-home.js']
        ];
        for (const parts of staticCopies) {
            await fsp.cp(
                path.join(repositoryRoot, ...parts),
                path.join(temporaryRoot, ...parts)
            );
        }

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

test('v141 (1): GET /api/auth/me Cookie-Race Protection — no Set-Cookie clear when unauthenticated without cookie, Set-Cookie Max-Age=0 when stale cookie sent', async () => {
    const isolated = await createIsolatedApplication();
    try {
        // 1. Unauthenticated request with NO cookie must return 401 WITHOUT Set-Cookie clearing koinonia_session
        const noCookieRes = await isolated.request('/api/auth/me');
        assert.equal(noCookieRes.status, 401, 'GET /api/auth/me without cookie must return 401');
        assert.deepEqual(noCookieRes.json, { success: false, error: 'Authentication required' });
        assert.match(noCookieRes.cacheControl, /no-store/i, 'GET /api/auth/me must emit Cache-Control: no-store');
        assert.equal(
            noCookieRes.setCookies.some(header => /koinonia_session=/i.test(header)),
            false,
            'GET /api/auth/me with no cookie must NOT emit Set-Cookie clearing koinonia_session'
        );

        // 2. Unauthenticated request with an unrelated cookie must also NOT clear koinonia_session
        const unrelatedCookieRes = await isolated.request('/api/auth/me', {
            cookie: 'fog_theme=calm'
        });
        assert.equal(unrelatedCookieRes.status, 401);
        assert.equal(
            unrelatedCookieRes.setCookies.some(header => /koinonia_session=/i.test(header)),
            false,
            'GET /api/auth/me with unrelated cookie must NOT emit Set-Cookie clearing koinonia_session'
        );

        // 3. Unauthenticated request with an invalid/stale koinonia_session cookie MUST emit Set-Cookie clearing it
        const staleCookieRes = await isolated.request('/api/auth/me', {
            cookie: 'koinonia_session=bogus-stale-session-id'
        });
        assert.equal(staleCookieRes.status, 401, 'GET /api/auth/me with stale cookie must return 401');
        assert.deepEqual(staleCookieRes.json, { success: false, error: 'Authentication required' });
        assert.match(staleCookieRes.cacheControl, /no-store/i);
        assert.ok(
            staleCookieRes.setCookies.some(header => /koinonia_session=;/i.test(header) && /Max-Age=0/i.test(header)),
            `GET /api/auth/me with stale cookie must emit Set-Cookie: koinonia_session=; ... Max-Age=0 (got: ${JSON.stringify(staleCookieRes.setCookies)})`
        );
    } finally {
        await isolated.close();
    }
});

test('v141 (2): Pending-Logout Clear on Explicit Login & Transient /api/auth/me Retry Contract', async () => {
    const appJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');

    // 1. app.js exposes window.clearLogoutPending
    assert.ok(
        appJs.includes('window.clearLogoutPending = clearLogoutPending;'),
        'public/js/app.js must expose window.clearLogoutPending for cross-script login handlers'
    );

    // 2. Every POST /api/login handler in app.js calls clearLogoutPending() BEFORE refreshAuthenticatedIdentity()
    const loginCallMatches = [...appJs.matchAll(/fetch\('\/api\/login'/g)];
    assert.ok(loginCallMatches.length >= 2, 'Expected both POST /api/login handlers in public/js/app.js');
    for (const match of loginCallMatches) {
        const slice = appJs.slice(match.index, match.index + 900);
        const successIdx = slice.indexOf('if (data.success)');
        const clearIdx = slice.indexOf('clearLogoutPending()');
        const refreshIdx = slice.indexOf('window.refreshAuthenticatedIdentity()');
        assert.ok(successIdx >= 0, 'Each /api/login handler must check if (data.success)');
        assert.ok(clearIdx > successIdx, 'Each /api/login handler must call clearLogoutPending() inside if (data.success)');
        assert.ok(
            refreshIdx > clearIdx,
            'Each /api/login handler must call clearLogoutPending() BEFORE window.refreshAuthenticatedIdentity()'
        );
    }

    // 3. Google Sign-In handler in index.html calls window.clearLogoutPending() BEFORE refreshAuthenticatedIdentity()
    const googleFinishStart = html.indexOf('window.finishGooglePortalLogin = async function');
    assert.ok(googleFinishStart >= 0, 'public/index.html must define window.finishGooglePortalLogin');
    const googleFinishSlice = html.slice(googleFinishStart, googleFinishStart + 800);
    const googleClearIdx = googleFinishSlice.indexOf('window.clearLogoutPending()');
    const googleRefreshIdx = googleFinishSlice.indexOf('window.refreshAuthenticatedIdentity()');
    assert.ok(
        googleClearIdx > 0 && googleRefreshIdx > googleClearIdx,
        'Google Sign-In success path must call window.clearLogoutPending() BEFORE window.refreshAuthenticatedIdentity()'
    );

    // 4. refreshAuthenticatedIdentity retries once after 350ms on transient network/abort error (not 401)
    const refreshStart = appJs.indexOf('window.refreshAuthenticatedIdentity = function()');
    assert.ok(refreshStart >= 0);
    const refreshSlice = appJs.slice(refreshStart, refreshStart + 3200);
    assert.ok(refreshSlice.includes('setTimeout(resolve, 350)'), 'refreshAuthenticatedIdentity must retry transient failures after 350ms');
    assert.ok(refreshSlice.includes('if (response.status === 401)'), 'refreshAuthenticatedIdentity must still handle 401 immediately without retrying');
    assert.ok(refreshSlice.includes('isStaleAttempt()'), 'refreshAuthenticatedIdentity must guard against superseded boot responses clobbering newer login state');
});

test('v141 (3): Home Manila Date Eyebrow, Context-Aware Footer Help & FAQ Link, Speed Polish & fog-portal-v145 Cache-Busting', async () => {
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const appJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');
    const homeJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-home.js'), 'utf8');
    const homeCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-home.css'), 'utf8');

    // 1. Zone 1 eyebrow removes redundant "Fire of God Ministries" label and uses #fogHomeDateEyebrow
    const homeStart = html.indexOf('<div id="pulseDashboardTab"');
    const homeEnd = html.indexOf('<div id="profileTab"', homeStart);
    assert.ok(homeStart >= 0 && homeEnd > homeStart);
    const homeSlice = html.slice(homeStart, homeEnd);
    const zone1End = homeSlice.indexOf('data-home-zone="daily-manna"');
    const zone1Slice = homeSlice.slice(0, zone1End);

    assert.ok(zone1Slice.includes('id="fogHomeDateEyebrow"'), 'Home Zone 1 must render #fogHomeDateEyebrow');
    assert.equal(
        />[\s]*Fire of God Ministries[\s]*</i.test(zone1Slice),
        false,
        'Home Zone 1 must NOT hardcode redundant "Fire of God Ministries" eyebrow text above greeting'
    );

    // 2. Pure unit tests for Manila Date Eyebrow & sessionStorage Daily Manna cache key
    const FogHome = require(path.join(repositoryRoot, 'public', 'js', 'fog-home.js'));
    assert.equal(
        FogHome.formatManilaDateEyebrow(new Date('2026-12-16T00:30:00Z')),
        'WEDNESDAY, DEC 16',
        'Manila date eyebrow must format UTC 00:30 as WEDNESDAY, DEC 16'
    );
    assert.equal(
        FogHome.formatManilaDateEyebrow(new Date('2026-12-15T18:00:00Z')),
        'WEDNESDAY, DEC 16',
        'Manila date eyebrow must roll over at Asia/Manila midnight (UTC 16:00+)'
    );
    assert.equal(
        FogHome.getManilaDateKey(new Date('2026-12-15T18:00:00Z')),
        '2026-12-16',
        'Manila date key must use Asia/Manila YYYY-MM-DD'
    );
    assert.equal(
        FogHome.getMannaSessionCacheKey(new Date('2026-12-16T00:30:00Z')),
        'fog_home_manna_v1_2026-12-16',
        'Daily Manna sessionStorage key must match fog_home_manna_v1_YYYY-MM-DD'
    );

    // 3. Context-aware footer contract: hidden ONLY on Home via body.fog-home-active
    const footerStart = html.indexOf('<footer id="globalLegalFooter"');
    assert.ok(footerStart >= 0, 'Global legal footer must have id="globalLegalFooter"');
    const footerSlice = html.slice(footerStart, html.indexOf('</footer>', footerStart) + 9);
    assert.ok(footerSlice.includes('href="/privacy/"') && footerSlice.includes('Privacy Policy'));
    assert.ok(footerSlice.includes('href="/terms/"') && footerSlice.includes('Terms of Service'));
    assert.ok(footerSlice.includes('id="globalFooterFaqItem"'), 'Footer must wrap Help & FAQ item in #globalFooterFaqItem');
    assert.ok(footerSlice.includes('id="globalFooterFaqSep"'), 'Footer must tag FAQ separator with #globalFooterFaqSep');
    assert.ok(footerSlice.includes('id="globalFooterFaqLink"') && footerSlice.includes('href="/faq/"') && footerSlice.includes('Help &amp; FAQ'));

    assert.match(
        homeCss,
        /body\.fog-home-active\s+#globalFooterFaqItem[\s\S]*?display:\s*none\s*!important/i,
        'fog-home.css must hide #globalFooterFaqItem ONLY when body.fog-home-active is present'
    );

    // Tab switching hooks sync fog-home-active in both app.js and fog-home.js
    const showTabIdx = appJs.indexOf('function showTabWithoutOnlineHooks(tabId)');
    assert.ok(
        appJs.slice(showTabIdx, showTabIdx + 500).includes("classList.toggle('fog-home-active'"),
        'showTabWithoutOnlineHooks must toggle body.fog-home-active'
    );
    const finalSwitchTabIdx = appJs.indexOf('const previousSwitchTabNotificationCenter');
    assert.ok(
        appJs.slice(finalSwitchTabIdx, finalSwitchTabIdx + 1700).includes("classList.toggle('fog-home-active'"),
        'Final window.switchTab wrapper must toggle body.fog-home-active'
    );
    assert.ok(homeJs.includes('function syncHomeActiveState()'), 'fog-home.js must define syncHomeActiveState()');
    assert.ok(
        homeJs.includes("attributeFilter: ['class', 'style']"),
        'fog-home.js must observe #pulseDashboardTab class/style mutations to keep fog-home-active in sync'
    );

    // 4. Home Speed Polish: sessionStorage Daily Manna cache + debounced MutationObservers
    assert.ok(homeJs.includes("const MANNA_SESSION_CACHE_PREFIX = 'fog_home_manna_v1_';"));
    assert.ok(homeJs.includes('window.sessionStorage.getItem(') && homeJs.includes('window.sessionStorage.setItem('));
    assert.ok(homeJs.includes('function debounceHomeSync('), 'fog-home.js must debounce MutationObserver callbacks');
    assert.ok(homeJs.includes('debounceHomeSync(syncPrayerDoorSummary, 60)'));
    assert.ok(homeJs.includes('debounceHomeSync(syncGrowthDoorSummary, 60)'));
    assert.ok(homeJs.includes('debounceHomeSync(syncUpNextEventsCard, 60)'));
    assert.equal(
        /\bon(click|input|submit|change)\s*=/i.test(homeJs),
        false,
        'fog-home.js must preserve zero inline event handlers'
    );

    // 5. fog-portal-v193 cache-busting alignment across public/sw.js and public/index.html
    assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v193'"), 'sw.js must bump CACHE_NAME to fog-portal-v193');
    assert.ok(sw.includes('/js/app.js?v=13.42'), 'sw.js must precache /js/app.js?v=13.42');
    assert.ok(sw.includes('/js/fog-home.js?v=158'), 'sw.js must precache /js/fog-home.js?v=158');
    assert.ok(sw.includes('/css/fog-home.css?v=156'), 'sw.js must precache /css/fog-home.css?v=156');

    assert.ok(html.includes('fog_sw_reloaded_v193'), 'index.html must bump reload guard to fog_sw_reloaded_v193');
    assert.ok(html.includes('/js/app.js?v=13.42'), 'index.html must load /js/app.js?v=13.42');
    assert.ok(html.includes('/js/fog-home.js?v=158'), 'index.html must load /js/fog-home.js?v=158');
    assert.ok(html.includes('/css/fog-home.css?v=156'), 'index.html must link /css/fog-home.css?v=156');
});
