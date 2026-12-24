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
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-wave2c-ui-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });

        for (const directory of ['terms', 'privacy']) {
            await fsp.cp(
                path.join(repositoryRoot, 'public', directory),
                path.join(temporaryRoot, 'public', directory),
                { recursive: true }
            );
        }

        // Copy real Wave 2C assets (100% symlink-free)
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'index.html'),
            path.join(temporaryRoot, 'public', 'index.html')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'sw.js'),
            path.join(temporaryRoot, 'public', 'sw.js')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'css', 'fog-calendar.css'),
            path.join(temporaryRoot, 'public', 'css', 'fog-calendar.css')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'js', 'fog-calendar.js'),
            path.join(temporaryRoot, 'public', 'js', 'fog-calendar.js')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'js', 'fog-bookings-workspace.js'),
            path.join(temporaryRoot, 'public', 'js', 'fog-bookings-workspace.js')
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

test('Wave 2C static calendar & workspace assets are served with valid content types', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const cssRes = await isolated.request('/css/fog-calendar.css');
        assert.equal(cssRes.status, 200);
        assert.match(cssRes.contentType, /text\/css/i);
        assert.ok(cssRes.text.includes('.fog-cal-root'));
        assert.ok(cssRes.text.includes('.fog-ws-kpi-grid'));

        const calJsRes = await isolated.request('/js/fog-calendar.js');
        assert.equal(calJsRes.status, 200);
        assert.match(calJsRes.contentType, /javascript/i);
        assert.ok(calJsRes.text.includes('window.FogCalendar'));

        const wsJsRes = await isolated.request('/js/fog-bookings-workspace.js');
        assert.equal(wsJsRes.status, 200);
        assert.match(wsJsRes.contentType, /javascript/i);
        assert.ok(wsJsRes.text.includes('registerExtension'));
    } finally {
        await isolated.close();
    }
});

test('public/index.html wires all Wave 2C assets, 3 booking permissions, and introduces zero duplicate IDs', async () => {
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');

    assert.ok(html.includes('/css/fog-calendar.css?v=154'), 'index.html must link fog-calendar.css?v=154');
    assert.ok(html.includes('/js/app.js?v=13.42'), 'index.html must load app.js?v=13.42');
    assert.ok(html.includes('/js/fog-calendar.js?v=155'), 'index.html must load fog-calendar.js?v=155');
    assert.ok(html.includes('/js/fog-bookings-workspace.js?v=158'), 'index.html must load fog-bookings-workspace.js?v=158');
    assert.ok(html.includes('id="evtVenueMode"'), 'index.html must include #evtVenueMode selector');
    assert.ok(html.includes('value="fog_center"'), 'index.html must include fog_center venue option');
    assert.ok(html.includes('value="other"'), 'index.html must include other venue option');
    assert.equal(html.includes('id="viewBtnGrid"'), false, 'index.html must not include #viewBtnGrid');
    assert.ok(html.includes('FOG Center Calendar (View)'), 'index.html must use FOG Center permission label');
    assert.ok(html.includes('FOG Center (Request Booking)'), 'index.html must use FOG Center request permission label');
    assert.ok(html.includes('FOG Center (Approve &amp; Manage)'), 'index.html must use FOG Center approve permission label');

    const calIdx = html.indexOf('/js/fog-calendar.js?v=155');
    const wsIdx = html.indexOf('/js/fog-bookings-workspace.js?v=158');
    assert.ok(wsIdx > calIdx, 'fog-bookings-workspace.js must load after fog-calendar.js');

    const appSrc = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');
    assert.ok(appSrc.includes("window.location.replace('/')"), 'logout must navigate via window.location.replace("/")');
    assert.ok(appSrc.includes("removeLocalStorageItem('fog_user')"), 'logout must clear fog_user from localStorage');
    assert.ok(appSrc.includes('window.handleLogout = window.logout;'), 'handleLogout must alias unified window.logout');

    assert.ok(html.includes('class="permCheckModal" value="access_bookings"'), 'access_bookings checkbox missing');
    assert.ok(html.includes('class="permCheckModal" value="request_bookings"'), 'request_bookings checkbox missing');
    assert.ok(html.includes('class="permCheckModal" value="approve_bookings"'), 'approve_bookings checkbox missing');

    const indexIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
    const newDynamicIds = [
        'fogCalDynamicModal',
        'fogCalSubModalTitle',
        'fogCalSubUrlInput',
        'fogWsModal',
        'fogWsModalTitle',
        'fogWsBookingModal',
        'fogWsBookingModalTitle',
        'fogWsBookingForm',
        'fogWsBookingAlert',
        'fogWsBlackoutForm',
        'fogWsMilestoneForm',
        'fogWsInsightsRangeForm'
    ];
    for (const id of newDynamicIds) {
        assert.equal(indexIds.has(id), false, `New dynamic modal ID "${id}" must not collide with index.html`);
    }
});

test('fog-calendar.js and fog-bookings-workspace.js expose hooks, escapeHtml XSS safety, and all Wave 2A/2B endpoints', async () => {
    const calSrc = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-calendar.js'), 'utf8');
    const wsSrc = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-bookings-workspace.js'), 'utf8');
    const combined = `${calSrc}\n${wsSrc}`;

    assert.ok(calSrc.includes('window.FogCalendar = FogCalendar;'), 'must expose window.FogCalendar');
    assert.ok(calSrc.includes('window.renderCalendarView = function'), 'must hook window.renderCalendarView');
    assert.ok(calSrc.includes('function escapeHtml('), 'must define escapeHtml');
    assert.ok(wsSrc.includes('FogCal.registerExtension({'), 'workspace must register extension hooks');
    assert.ok(wsSrc.includes('openBookingModal'), 'must register openBookingModal');
    assert.ok(wsSrc.includes('openIecWorkspace'), 'must register openIecWorkspace');
    assert.ok(wsSrc.includes('handleQuickReview'), 'must register handleQuickReview');
    assert.ok(wsSrc.includes('handleQuickCancel'), 'must register handleQuickCancel');

    // XSS safety: no inline onclick handlers in either new module
    assert.equal(/\bonclick\s*=/i.test(calSrc), false, 'fog-calendar.js must not use inline onclick');
    assert.equal(/\bonclick\s*=/i.test(wsSrc), false, 'fog-bookings-workspace.js must not use inline onclick');

    // Wave 2E FOG Center rebrand & branded popups + 1-tap pre-register assertions
    assert.equal(/IEC Center|IEC Ministry Center/i.test(combined), false, 'UI modules must not display legacy IEC Center labels');
    assert.ok(calSrc.includes('FOG Center'), 'fog-calendar.js must use FOG Center labels');
    assert.ok(wsSrc.includes('FOG Ministry Workspace'), 'fog-bookings-workspace.js must use FOG Ministry Workspace title');
    assert.ok(wsSrc.includes('Person-in-Charge (PIC) *'), 'booking form must require PIC');
    assert.ok(wsSrc.includes('Schedule Already Booked'), 'workspace must render branded conflict popup');
    assert.ok(wsSrc.includes('Back & Choose Another Date/Time'), 'conflict popup must offer back button');
    assert.ok(wsSrc.includes('Booking Confirmed'), 'workspace must render branded booking confirmation popup');
    assert.ok(wsSrc.includes('Done & View Calendar'), 'confirmation popup must offer Done button');
    assert.ok(calSrc.includes('self-preregister'), 'fog-calendar.js must wire self-preregister');
    assert.ok(calSrc.includes('navigator.share'), 'fog-calendar.js must wire Web Share API');
    assert.ok(calSrc.includes('Pre-Register Also'), 'fog-calendar.js must include Pre-Register Also button');

    const requiredEndpoints = [
        '/api/calendar/feed',
        '/api/bookings/meta',
        '/api/bookings/preview-recurring',
        '/api/bookings',
        '/review',
        '/cancel',
        '/api/bookings/blackouts',
        '/api/calendar/milestones',
        '/api/calendar/subscription',
        '/api/calendar/subscription/rotate',
        '/api/bookings/insights'
    ];
    for (const endpoint of requiredEndpoints) {
        assert.ok(combined.includes(endpoint), `Expected UI modules to wire endpoint: ${endpoint}`);
    }
});


test('PWA service worker (/sw.js), root HTML (/ & /index.html), and /manifest.json enforce no-cache and Sprint 1A v126 assets', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const swRes = await isolated.request('/sw.js');
        assert.equal(swRes.status, 200);
        assert.match(swRes.cacheControl, /no-cache/i);
        assert.ok(swRes.text.includes('fog-portal-v177'), 'sw.js must bump CACHE_NAME to fog-portal-v177');
        assert.ok(swRes.text.includes('/js/app.js?v=13.42'), 'sw.js must precache app.js?v=13.42');
        assert.ok(swRes.text.includes('/css/fog-calendar.css?v=154'), 'sw.js must precache fog-calendar.css?v=154');
        assert.ok(swRes.text.includes('/js/fog-calendar.js?v=155'), 'sw.js must precache fog-calendar.js?v=155');
        assert.ok(swRes.text.includes('/js/fog-bookings-workspace.js?v=158'), 'sw.js must precache fog-bookings-workspace.js?v=158');

        const rootRes = await isolated.request('/');
        assert.equal(rootRes.status, 200);
        assert.match(rootRes.cacheControl, /no-cache/i);

        const indexRes = await isolated.request('/index.html');
        assert.equal(indexRes.status, 200);
        assert.match(indexRes.cacheControl, /no-cache/i);

        const manifestRes = await isolated.request('/manifest.json');
        assert.equal(manifestRes.status, 200);
        assert.match(manifestRes.cacheControl, /no-cache/i);
    } finally {
        await isolated.close();
    }
});
