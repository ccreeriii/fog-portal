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
            resolve({
                status: res.statusCode,
                contentType: String(res.getHeader('content-type') || ''),
                cacheControl: String(res.getHeader('cache-control') || ''),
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
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v140-home-'));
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
            ['public', 'css', 'fog-profile.css'],
            ['public', 'js', 'app.js'],
            ['public', 'js', 'fog-home.js'],
            ['public', 'js', 'fog-profile-forms.js']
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

test('v140 (1): Profile Polish — no ministry/role pill under My Profile name & Forms Responded ordered strictly below Roles/Participation and above Growth Journey Review', async () => {
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const appJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');
    const profileFormsJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-profile-forms.js'), 'utf8');
    const leadershipJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'growth-journey-leadership.js'), 'utf8');

    // 1. My Profile hero removes ministry/role pill under member's name
    const profileStart = html.indexOf('<div id="profileTab"');
    const profileEnd = html.indexOf('<div id="inboxTab"', profileStart);
    assert.ok(profileStart >= 0 && profileEnd > profileStart, '#profileTab section must exist');
    const profileSlice = html.slice(profileStart, profileEnd);

    assert.equal(profileSlice.includes('id="myProfileRolePill"'), false, 'My Profile hero must NOT render #myProfileRolePill under full name');
    assert.equal(profileSlice.includes('fp-role-pill'), false, 'My Profile hero must NOT render a ministry/role pill');
    assert.equal(profileFormsJs.includes('myProfileRolePill'), false, 'fog-profile-forms.js must no longer populate #myProfileRolePill');
    assert.equal(profileFormsJs.includes('updateMyProfileRolePill'), false, 'fog-profile-forms.js must remove updateMyProfileRolePill');

    // Verify clean hero order: Avatar -> Name -> Pill bar (Code, Points, Check-In QR)
    const avatarIdx = profileSlice.indexOf('id="myProfileAvatar"');
    const nameIdx = profileSlice.indexOf('id="myProfileName"');
    const pillBarIdx = profileSlice.indexOf('class="fp-pill-bar"');
    const checkinBtnIdx = profileSlice.indexOf('id="myCheckinQrBtn"');
    assert.ok(avatarIdx > 0 && avatarIdx < nameIdx && nameIdx < pillBarIdx && pillBarIdx < checkinBtnIdx,
        'My Profile hero must flow cleanly: Avatar -> Full Name -> Pill Bar -> Check-In QR');

    // 2. My Profile Forms Responded strictly BELOW Roles & Participation
    const rolesIdx = profileSlice.indexOf('id="myProfileTabRoles"');
    const attendanceIdx = profileSlice.indexOf('id="myProfileTabAttendance"');
    const myFormsIdx = profileSlice.indexOf('id="myFormsRespondedCard"');
    const notifIdx = profileSlice.indexOf('id="notificationPreferencesCard"');
    assert.ok(rolesIdx > 0 && attendanceIdx > rolesIdx, 'Roles & Participation tabs must exist in #profileTab');
    assert.ok(myFormsIdx > attendanceIdx, 'My Profile #myFormsRespondedCard must appear strictly AFTER Roles & Participation');
    assert.ok(notifIdx > myFormsIdx, 'My Profile #myFormsRespondedCard must appear before Notification Preferences');

    // 3. Directory Profile Modal (#viewProfileModal) Forms Responded strictly BELOW Roles/Participation and strictly ABOVE Growth Journey Review
    const openModalStart = appJs.indexOf('window.openViewProfileModal = async function(id)');
    const openModalEnd = appJs.indexOf('window.switchModalViewTab', openModalStart);
    assert.ok(openModalStart >= 0 && openModalEnd > openModalStart, 'openViewProfileModal must exist in app.js');
    const dirModalSlice = appJs.slice(openModalStart, openModalEnd);

    const dirRolesIdx = dirModalSlice.indexOf('id="viewRoles"');
    const dirAttendanceIdx = dirModalSlice.indexOf('id="viewAttendance"');
    const dirFormsIdx = dirModalSlice.indexOf('id="dirModalFormsRespondedCard"');
    assert.ok(dirRolesIdx > 0 && dirAttendanceIdx > dirRolesIdx, 'Directory Profile Modal must include #viewRoles and #viewAttendance');
    assert.ok(dirFormsIdx > dirAttendanceIdx, 'Directory Profile Modal #dirModalFormsRespondedCard must appear strictly AFTER #viewRoles and #viewAttendance');

    // Growth Journey Review appends to .modal-content AFTER .fp-dir-body (which ends with #dirModalFormsRespondedCard)
    assert.ok(leadershipJs.includes("const REVIEW_CONTAINER_ID = 'growthLeadershipJourneyReview';"),
        'growth-journey-leadership.js must retain canonical #growthLeadershipJourneyReview container');
    assert.ok(leadershipJs.includes('modalContent.append(container);'),
        'Growth Journey Review must append after .fp-dir-body so Forms Responded sits strictly between Roles/Participation and Growth Journey Review');
});

test('v140 (2): Minimalist 4-Zone Home Page Contract, Progressive Disclosure Doors, Role-Aware Leader Strip & XSS/Scroll-Safe CSS', async () => {
    const isolated = await createIsolatedApplication();
    try {
        // 1. New static assets return HTTP 200
        const cssRes = await isolated.request('/css/fog-home.css');
        assert.equal(cssRes.status, 200, '/css/fog-home.css must return HTTP 200');
        assert.match(cssRes.contentType, /text\/css/i);

        const jsRes = await isolated.request('/js/fog-home.js');
        assert.equal(jsRes.status, 200, '/js/fog-home.js must return HTTP 200');
        assert.match(jsRes.contentType, /javascript/i);

        // 2. Scroll-safe modal/sheet CSS rules + Up Next single-event highlight
        assert.ok(cssRes.text.includes('92dvh'), 'fog-home.css must include 92dvh scroll-safe sheet height');
        assert.ok(cssRes.text.includes('min-height: 0'), 'fog-home.css must include min-height: 0');
        assert.ok(cssRes.text.includes('-webkit-overflow-scrolling: touch'), 'fog-home.css must include touch momentum scrolling');
        assert.ok(cssRes.text.includes('overscroll-behavior: contain'), 'fog-home.css must include overscroll-behavior: contain');
        assert.ok(cssRes.text.includes('touch-action: pan-y'), 'fog-home.css must include touch-action: pan-y');
        assert.ok(cssRes.text.includes('.journey-event:nth-child(n + 4)'), 'fog-home.css must hide 4th+ events by default for Top 3 Up Next card');

        // 3. XSS & zero inline event handlers contract in fog-home.js
        assert.ok(jsRes.text.includes('function escapeHtml('), 'fog-home.js must define escapeHtml()');
        assert.ok(jsRes.text.includes('data-home-door'), 'fog-home.js must delegate data-home-door triggers');
        assert.ok(jsRes.text.includes('data-home-action'), 'fog-home.js must delegate data-home-action triggers');
        assert.ok(jsRes.text.includes('data-home-nav'), 'fog-home.js must delegate data-home-nav triggers');
        assert.ok(jsRes.text.includes('data-home-leader'), 'fog-home.js must delegate data-home-leader triggers');
        assert.equal(/\bon(click|input|submit|change)\s*=/i.test(jsRes.text), false,
            'fog-home.js must contain ZERO inline onclick/oninput/onsubmit/onchange attributes');

        // 4. 4-Zone markup contract inside #pulseDashboardTab (zero broken IDs, zero duplicate IDs)
        const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
        const homeStart = html.indexOf('<div id="pulseDashboardTab"');
        const homeEnd = html.indexOf('<div id="profileTab"', homeStart);
        assert.ok(homeStart >= 0 && homeEnd > homeStart, '#pulseDashboardTab must exist');
        const homeSlice = html.slice(homeStart, homeEnd);

        const zone1Idx = homeSlice.indexOf('data-home-zone="greeting"');
        const zone2Idx = homeSlice.indexOf('data-home-zone="daily-manna"');
        const upNextIdx = homeSlice.indexOf('data-home-zone="up-next"');
        const zone3Idx = homeSlice.indexOf('data-home-zone="daily-rhythm"');
        const zone4Idx = homeSlice.indexOf('data-home-zone="up-next-and-quick-strip"');
        assert.ok(
            zone1Idx > 0 && zone1Idx < zone2Idx && zone2Idx < upNextIdx && upNextIdx < zone3Idx && zone3Idx < zone4Idx,
            'Home tab must contain all zones in v146 order: Greeting -> Daily Manna -> Up Next -> Daily Rhythm -> Community Quick Strip'
        );

        // Zone 1 elements
        assert.ok(homeSlice.includes('id="journeyHomeGreeting"'), 'Zone 1 must preserve #journeyHomeGreeting');
        assert.ok(homeSlice.includes('id="fogHomeDateEyebrow"'), 'Zone 1 must include dynamic Manila date eyebrow #fogHomeDateEyebrow');
        assert.ok(homeSlice.includes('data-home-action="open-checkin-qr"'), 'Zone 1 must include 1-tap Check-In QR pill');
        assert.ok(homeSlice.includes('id="fogHomePointsPill"'), 'Zone 1 must include Life Points pill');
        assert.ok(homeSlice.includes('id="fogHomePointsValue"'), 'Zone 1 must include live points counter');

        // Zone 2 elements
        assert.ok(homeSlice.includes('id="fogHomeDailyManna"'), 'Zone 2 must include Daily Manna primary focus hero');
        assert.ok(homeSlice.includes('id="fogHomeMannaSnippet"'), 'Zone 2 must include Daily Manna scripture container');
        assert.ok(homeSlice.includes('data-home-action="open-readings"'), 'Zone 2 must include delegated Read Full Gospel trigger');
        assert.ok(homeSlice.includes('data-home-action="open-journal"'), 'Zone 2 must include delegated Reflect trigger');

        // Zone 3 closed-by-default door cards & preserved DOM IDs
        assert.match(homeSlice, /data-home-door="prayer-covenant"[\s\S]*?aria-expanded="false"/,
            'Prayer Covenant door must default to aria-expanded="false"');
        assert.match(homeSlice, /data-home-door="growth-journey"[\s\S]*?aria-expanded="false"/,
            'Growth Journey door must default to aria-expanded="false"');
        assert.match(homeSlice, /id="fogHomeSheetPrayer"[\s\S]*?hidden/,
            'Prayer Covenant sheet must be hidden by default');
        assert.match(homeSlice, /id="fogHomeSheetGrowth"[\s\S]*?hidden/,
            'Growth Journey sheet must be hidden by default');

        // Existing DOM IDs preserved in v146 canonical order (Up Next -> Daily Rhythm -> Connected)
        const prayerIdx = homeSlice.indexOf('id="journeyPrayerCard"');
        const growthIdx = homeSlice.indexOf('id="journeyGrowthCard"');
        const eventsIdx = homeSlice.indexOf('id="journeyEventsCard"');
        const connectedIdx = homeSlice.indexOf('id="journeyConnectedCard"');
        assert.ok(eventsIdx > 0 && eventsIdx < prayerIdx && prayerIdx < growthIdx && growthIdx < connectedIdx,
            'Existing Home card IDs must stay intact in v146 canonical order');

        // Zone 4 Up Next + 4-Tile Quick Strip + Role-Gated Leader Strip
        assert.ok(homeSlice.includes('id="fogHomeAllEventsLink"'), 'Zone 4 must include See all events link');
        assert.ok(homeSlice.includes('data-home-nav="prayer-wall"'), 'Zone 4 Quick Strip must include Prayer Wall tile');
        assert.ok(homeSlice.includes('data-home-nav="forms"'), 'Zone 4 Quick Strip must include FOG Forms tile');
        assert.ok(homeSlice.includes('data-home-nav="arcade"'), 'Zone 4 Quick Strip must include Faith Quest & Arcade tile');
        assert.ok(homeSlice.includes('href="/faq/"') && homeSlice.includes('data-home-nav="faq"'),
            'Zone 4 Quick Strip must link cleanly to /faq/');
        assert.match(homeSlice, /id="fogHomeLeaderStrip"[\s\S]*?hidden/,
            'Role-aware Leader Tools strip must be hidden by default for ordinary youth');
        assert.match(homeSlice, /data-home-action="toggle-leader-tools"[\s\S]*?aria-expanded="false"/,
            'Leader Tools strip must start collapsed with aria-expanded="false"');

        // Zero inline event handlers inside Home markup
        assert.equal(/\bon(click|input|submit|change)\s*=/i.test(homeSlice), false,
            '#pulseDashboardTab markup must have zero inline onclick/oninput/onsubmit/onchange');

        // Zero duplicate IDs inside #pulseDashboardTab
        const homeIds = [...homeSlice.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
        assert.equal(new Set(homeIds).size, homeIds.length, '#pulseDashboardTab must contain zero duplicate DOM IDs');

        // 5. Pure unit tests on FogHome logic (Manila greeting, XSS escaping, role-gated leader shortcuts)
        const FogHome = require(path.join(repositoryRoot, 'public', 'js', 'fog-home.js'));
        assert.equal(FogHome.escapeHtml('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');

        // UTC 00:30 -> Manila 08:30 (Morning)
        assert.equal(
            FogHome.formatManilaGreeting({ name: 'Hannah Reyes' }, new Date('2026-12-16T00:30:00Z')),
            'Good morning, Hannah'
        );
        // UTC 06:00 -> Manila 14:00 (Afternoon)
        assert.equal(
            FogHome.formatManilaGreeting({ name: 'Hannah Reyes' }, new Date('2026-12-16T06:00:00Z')),
            'Good afternoon, Hannah'
        );
        // UTC 12:30 -> Manila 20:30 (Evening)
        assert.equal(
            FogHome.formatManilaGreeting({ name: 'Hannah Reyes' }, new Date('2026-12-16T12:30:00Z')),
            'Good evening, Hannah'
        );

        // Ordinary youth -> ZERO leader shortcuts (strip stays hidden!)
        const ordinaryYouthEnv = {
            koinoniaAuthStatus: 'authenticated',
            currentMember: { id: 10, name: 'Regular Youth' },
            currentUser: 'youth@example.com',
            hasPerm: () => false
        };
        assert.deepEqual(FogHome.getAuthorizedLeaderShortcuts(ordinaryYouthEnv), []);

        // Unauthenticated guest -> ZERO leader shortcuts
        assert.deepEqual(FogHome.getAuthorizedLeaderShortcuts({ koinoniaAuthStatus: 'guest', hasPerm: () => true }), []);

        // Facilitator Trainee -> Facilitator Hub + FOG Equip ONLY
        const traineeKeys = FogHome.getAuthorizedLeaderShortcuts({
            koinoniaAuthStatus: 'authenticated',
            currentMember: { id: 11, name: 'Trainee' },
            currentUser: 'trainee@example.com',
            hasPerm: p => p === 'access_facilitator_trainee'
        }).map(s => s.key);
        assert.deepEqual(traineeKeys, ['facilitator-hub', 'fog-equip']);

        // Ministry Care -> EmberCare + FOG Equip ONLY
        const ministryKeys = FogHome.getAuthorizedLeaderShortcuts({
            koinoniaAuthStatus: 'authenticated',
            currentMember: { id: 12, name: 'Ministry Head' },
            currentUser: 'minhead@example.com',
            hasPerm: p => p === 'access_ministry_care'
        }).map(s => s.key);
        assert.deepEqual(ministryKeys, ['embercare', 'fog-equip']);

        // AI-only user -> Silas AI ONLY
        const aiOnlyKeys = FogHome.getAuthorizedLeaderShortcuts({
            koinoniaAuthStatus: 'authenticated',
            currentMember: { id: 13, name: 'AI Helper' },
            currentUser: 'ai@example.com',
            hasPerm: p => p === 'access_ai'
        }).map(s => s.key);
        assert.deepEqual(aiOnlyKeys, ['silas-ai']);

        // Superadmin -> all 4 leader workspaces
        const superKeys = FogHome.getAuthorizedLeaderShortcuts({
            koinoniaAuthStatus: 'authenticated',
            currentMember: { id: 1, name: 'Super Admin' },
            currentUser: 'celsocreeriii@gmail.com',
            hasPerm: () => false
        }).map(s => s.key);
        assert.deepEqual(superKeys, ['embercare', 'facilitator-hub', 'fog-equip', 'silas-ai']);
    } finally {
        await isolated.close();
    }
});

test('v140 (3): fog-portal-v162 Cache-Busting Contract across public/sw.js and public/index.html', async () => {
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');

    assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v162'"), 'sw.js must bump CACHE_NAME to fog-portal-v162');
    assert.ok(sw.includes('/css/fog-home.css?v=156'), 'sw.js must precache /css/fog-home.css?v=156');
    assert.ok(sw.includes('/js/fog-home.js?v=158'), 'sw.js must precache /js/fog-home.js?v=158');
    assert.ok(sw.includes('/css/fog-profile.css?v=157'), 'sw.js must precache /css/fog-profile.css?v=157');
    assert.ok(sw.includes('/js/fog-profile-forms.js?v=158'), 'sw.js must precache /js/fog-profile-forms.js?v=158');
    assert.ok(sw.includes('/js/app.js?v=13.42'), 'sw.js must precache /js/app.js?v=13.42');

    assert.ok(html.includes('fog_sw_reloaded_v162'), 'index.html must bump reload guard to fog_sw_reloaded_v162');
    assert.ok(html.includes('/css/fog-home.css?v=156'), 'index.html must link /css/fog-home.css?v=156');
    assert.ok(html.includes('/js/fog-home.js?v=158'), 'index.html must load /js/fog-home.js?v=158');
    assert.ok(html.includes('/css/fog-profile.css?v=157'), 'index.html must link /css/fog-profile.css?v=157');
    assert.ok(html.includes('/js/fog-profile-forms.js?v=158'), 'index.html must load /js/fog-profile-forms.js?v=158');
    assert.ok(html.includes('/js/app.js?v=13.42'), 'index.html must load /js/app.js?v=13.42');
});
