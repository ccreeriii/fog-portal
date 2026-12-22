'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const { Duplex } = require('node:stream');
const test = require('node:test');
const vm = require('node:vm');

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
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v145-events-bday-'));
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
        const assetCopies = [
            ['public', 'index.html'],
            ['public', 'sw.js'],
            ['public', 'css', 'fog-theme-unified.css'],
            ['public', 'css', 'fog-calendar.css'],
            ['public', 'js', 'fog-calendar.js']
        ];
        for (const parts of assetCopies) {
            await fsp.cp(
                path.join(repositoryRoot, ...parts),
                path.join(temporaryRoot, ...parts)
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
        await fsp.rm(temporaryRoot, {
            recursive: true,
            force: true,
            maxRetries: 5,
            retryDelay: 100
        }).catch(() => {});
        throw error;
    }
}

async function createMember(application, {
    name,
    email,
    age = 24,
    mobile = null,
    address = null,
    birthday = null,
    permissions = [],
    createSession = false
}) {
    const youth = await run(
        application.db,
        `INSERT INTO youth (name, age, email, mobile, address, birthday, qr_code, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [name, age, email, mobile, address, birthday, email]
    );

    if (!createSession) {
        return { youthId: youth.lastID, name, email };
    }

    const user = await run(
        application.db,
        `INSERT INTO users (username, permissions, youth_id, created_at)
         VALUES (?, ?, ?, datetime('now'))`,
        [email, JSON.stringify(permissions), youth.lastID]
    );
    const legalResult = await application.legalAcceptanceStore.acceptCurrentPolicies({
        userId: user.lastID,
        accepted: true
    });
    assert.equal(legalResult.accepted, true);

    const sessionId = `v145-${user.lastID}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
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
        name,
        email,
        cookie: `koinonia_session=${sessionId}`
    };
}

function extractFunctionBlock(source, startMarker, endMarker) {
    const startIdx = source.indexOf(startMarker);
    assert.ok(startIdx >= 0, `Could not find marker: ${startMarker}`);
    const endIdx = source.indexOf(endMarker, startIdx);
    assert.ok(endIdx > startIdx, `Could not find end marker: ${endMarker}`);
    return source.slice(startIdx, endIdx);
}

test('v145 (1): Event Page Icon-Only Edit/Delete Contract matching Directory & CSS polish', async () => {
    const appSrc = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');
    const unifiedCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-theme-unified.css'), 'utf8');

    // Directory retains icon-action-btn pencil/trash convention
    assert.ok(appSrc.includes('class="icon-action-btn" onclick="openEditMemberModal('), 'Directory Edit icon button must remain intact');
    assert.ok(appSrc.includes('title="Edit">✏️<'), 'Directory Edit button must use pencil icon');
    assert.ok(appSrc.includes('title="Delete">🗑️<'), 'Directory Delete button must use trash icon');

    // Extract escapeHtml + renderEventActionButtons + bindEventListActionDelegate and verify runtime behavior in vm
    const escapeHtmlSrc = extractFunctionBlock(appSrc, 'function escapeHtml(value)', 'function bindPreregSearchResultsDelegate()');
    const eventHelpersSrc = extractFunctionBlock(
        appSrc,
        'window.renderEventActionButtons = function(event, capabilities)',
        '// === END P9 PHASE C EVENT EXPERIENCE HELPERS ==='
    );

    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(`${escapeHtmlSrc}\n${eventHelpersSrc}`, sandbox);

    const renderButtons = sandbox.window.renderEventActionButtons;
    assert.equal(typeof renderButtons, 'function');

    // Full editor + delete capabilities
    const maliciousName = `Youth <img src=x onerror=alert(1)> 'Night'`;
    const adminHtml = renderButtons(
        { id: 42, name: maliciousName, preregistration_available: true },
        { isEventPlanner: true, canViewDetails: true, canEdit: true, canDelete: true }
    );

    // Retains Details, Form, and Growth labeled buttons
    assert.ok(adminHtml.includes('>Details</button>'), 'Event actions must retain Details label');
    assert.ok(adminHtml.includes('>Form</button>'), 'Event actions must retain Form label');
    assert.ok(adminHtml.includes('>Growth</button>'), 'Event actions must retain Growth label');

    // Replaces Edit and Del word buttons with accessible icon-only buttons matching Directory
    assert.equal(adminHtml.includes('>Edit</button>'), false, 'Event actions must NOT render word "Edit" button');
    assert.equal(adminHtml.includes('>Del</button>'), false, 'Event actions must NOT render word "Del" button');
    assert.ok(adminHtml.includes('icon-action-btn'), 'Event icon buttons must reuse Directory icon-action-btn class');
    assert.ok(adminHtml.includes('event-icon-action-btn--edit'), 'Event Edit icon button must carry edit modifier class');
    assert.ok(adminHtml.includes('event-icon-action-btn--delete'), 'Event Delete icon button must carry delete modifier class');
    assert.ok(adminHtml.includes('aria-label="Edit event"'), 'Edit icon button must include aria-label="Edit event"');
    assert.ok(adminHtml.includes('title="Edit event"'), 'Edit icon button must include title="Edit event"');
    assert.ok(adminHtml.includes('✏️'), 'Edit icon button must render pencil icon');
    assert.ok(adminHtml.includes('aria-label="Delete event"'), 'Delete icon button must include aria-label="Delete event"');
    assert.ok(adminHtml.includes('title="Delete event"'), 'Delete icon button must include title="Delete event"');
    assert.ok(adminHtml.includes('🗑️'), 'Delete icon button must render trash icon');

    // No inline dynamic onclick on new Edit/Delete icon buttons + XSS-safe escaping of event name
    assert.equal(/data-event-action="(?:edit|delete)"[^>]*onclick=/i.test(adminHtml), false, 'New icon-only Edit/Delete buttons must not use inline onclick');
    assert.equal(adminHtml.includes('<img src=x'), false, 'Event name inside Delete button data attribute must be HTML-escaped');
    assert.ok(adminHtml.includes('&lt;img src=x onerror=alert(1)&gt;'), 'Delete button must HTML-escape event name');

    // RBAC gating: view-only user sees Details only, zero Form/Growth/Edit/Delete controls
    const viewerHtml = renderButtons(
        { id: 42, name: 'Youth Night', preregistration_available: false },
        { isEventPlanner: false, canViewDetails: true, canEdit: false, canDelete: false }
    );
    assert.ok(viewerHtml.includes('>Details</button>'));
    assert.equal(viewerHtml.includes('>Form</button>'), false);
    assert.equal(viewerHtml.includes('>Growth</button>'), false);
    assert.equal(viewerHtml.includes('Edit event'), false);
    assert.equal(viewerHtml.includes('Delete event'), false);

    // Delegated listener wired in setEventViewMode + .event-actions container class
    assert.ok(appSrc.includes('bindEventListActionDelegate(container);'), 'setEventViewMode must bind delegated listener for event icon buttons');
    assert.ok(appSrc.includes('<div class="event-actions">'), 'Event rows must wrap buttons in .event-actions');

    // CSS polish in fog-theme-unified.css
    assert.ok(unifiedCss.includes('#eventsTab .event-actions'), 'fog-theme-unified.css must style #eventsTab .event-actions');
    assert.ok(unifiedCss.includes('#eventsTab .event-icon-action-btn'), 'fog-theme-unified.css must style #eventsTab .event-icon-action-btn');
    assert.match(unifiedCss, /height:\s*36px/i, 'Event action buttons must align to balanced 36px height');
    assert.match(unifiedCss, /\.event-icon-action-btn--edit:hover[\s\S]*?#F5F0E8/i, 'Edit icon hover must apply soft warm-neutral tint');
    assert.match(unifiedCss, /\.event-icon-action-btn--delete:hover[\s\S]*?#FEF2F2/i, 'Delete icon hover must apply soft crimson tint');
});

test('v145 (2): Calendar Birthdays API — Auth, Dec->Jan Wrap, Feb 29 Projection, Opt-Out Respect & Strict Non-PII', async t => {
    const appCtx = await createIsolatedApplication();
    t.after(() => appCtx.close());

    const viewer = await createMember(appCtx, {
        name: 'Calendar Viewer',
        email: 'viewer@invalid.test',
        birthday: '1997-06-15',
        createSession: true
    });
    const decMember = await createMember(appCtx, {
        name: 'Elena Reyes',
        email: 'elena.secret@invalid.test',
        age: 27,
        mobile: '09171234567',
        address: '88 Private Street, Cebu',
        birthday: '1999-12-30'
    });
    const janMmDdMember = await createMember(appCtx, {
        name: 'Marco Santos',
        email: 'marco.secret@invalid.test',
        age: 21,
        mobile: '09189876543',
        birthday: '01-04'
    });
    const leapMember = await createMember(appCtx, {
        name: 'Faith Villanueva',
        email: 'faith.leap@invalid.test',
        age: 26,
        mobile: '09991112222',
        birthday: '2000-02-29'
    });
    const optedOutMember = await createMember(appCtx, {
        name: 'Private OptOut',
        email: 'optout@invalid.test',
        birthday: '1995-12-31'
    });
    await run(
        appCtx.db,
        `INSERT INTO birthday_celebration_preferences (youth_id, celebration_enabled, include_in_notifications)
         VALUES (?, 0, 0)`,
        [optedOutMember.youthId]
    );
    await createMember(appCtx, {
        name: 'Invalid Birthday Row',
        email: 'invalid.bday@invalid.test',
        birthday: '2000-02-30'
    });

    // Seed a community event inside Dec->Jan range to verify layer filtering
    await run(
        appCtx.db,
        `INSERT INTO events (name, event_date, time_start, venue, event_points, created_at)
         VALUES (?, ?, ?, ?, ?, datetime('now'))`,
        ['New Year Worship Vigil', '2026-12-31', '21:00', 'Main Hall', 10]
    );

    // 1. Unauthenticated request strictly returns HTTP 401
    const unauthRes = await appCtx.request('/api/calendar/feed?start=2026-12-27&end=2027-01-09');
    assert.equal(unauthRes.status, 401, 'Unauthenticated /api/calendar/feed must return 401');

    // 2. Authenticated Dec->Jan range includes birthdays by default alongside events
    const crossYearRes = await appCtx.request('/api/calendar/feed?start=2026-12-27&end=2027-01-09', {
        cookie: viewer.cookie
    });
    assert.equal(crossYearRes.status, 200);
    const allItems = crossYearRes.json.items;
    const bdayItems = allItems.filter(i => i.layer === 'birthdays' || i.sourceType === 'birthday');
    assert.equal(bdayItems.length, 2, 'Dec->Jan range should project Elena (2026-12-30) and Marco (2027-01-04) only');

    const elenaItem = bdayItems.find(i => i.youth_id === decMember.youthId);
    assert.ok(elenaItem, 'Elena Dec 30 birthday must be projected onto 2026-12-30');
    assert.equal(elenaItem.id, `bday-${decMember.youthId}-2026-12-30`);
    assert.equal(elenaItem.layer, 'birthdays');
    assert.equal(elenaItem.type, 'birthday');
    assert.equal(elenaItem.category, 'birthday');
    assert.equal(elenaItem.sourceType, 'birthday');
    assert.equal(elenaItem.member_name, 'Elena Reyes');
    assert.equal(elenaItem.title, "Elena Reyes's Birthday");
    assert.equal(elenaItem.date, '2026-12-30');
    assert.equal(elenaItem.start_date, '2026-12-30');
    assert.equal(elenaItem.end_date, '2026-12-30');
    assert.equal(elenaItem.startAt, '2026-12-30');
    assert.equal(elenaItem.endAt, '2026-12-30');
    assert.equal(elenaItem.all_day, true);
    assert.equal(elenaItem.allDay, true);

    const marcoItem = bdayItems.find(i => i.youth_id === janMmDdMember.youthId);
    assert.ok(marcoItem, 'Marco MM-DD (01-04) birthday must be projected onto 2027-01-04');
    assert.equal(marcoItem.id, `bday-${janMmDdMember.youthId}-2027-01-04`);
    assert.equal(marcoItem.date, '2027-01-04');
    assert.equal(marcoItem.title, "Marco Santos's Birthday");

    // Opted-out member must never appear
    assert.equal(
        bdayItems.some(i => i.youth_id === optedOutMember.youthId),
        false,
        'Member with celebration_enabled=0 must be excluded from Birthdays calendar layer'
    );

    // Strict non-PII check across serialized birthday items
    const bdayJsonText = JSON.stringify(bdayItems);
    for (const forbidden of [
        '1999',
        '1995',
        'elena.secret@invalid.test',
        'marco.secret@invalid.test',
        '09171234567',
        '09189876543',
        '88 Private Street',
        '"age"',
        '"birth_year"',
        '"birthYear"',
        '"email"',
        '"mobile"',
        '"phone"',
        '"address"'
    ]) {
        assert.equal(
            bdayJsonText.includes(forbidden),
            false,
            `Birthday calendar items must NEVER expose PII field/value: ${forbidden}`
        );
    }

    // 3. Layer filtering: layers=birthdays returns ONLY birthdays; layers=events excludes birthdays
    const onlyBdaysRes = await appCtx.request('/api/calendar/feed?start=2026-12-27&end=2027-01-09&layers=birthdays', {
        cookie: viewer.cookie
    });
    assert.equal(onlyBdaysRes.status, 200);
    assert.equal(onlyBdaysRes.json.items.length, 2);
    assert.ok(onlyBdaysRes.json.items.every(i => i.layer === 'birthdays' && i.sourceType === 'birthday'));

    const onlyEventsRes = await appCtx.request('/api/calendar/feed?start=2026-12-27&end=2027-01-09&layers=events', {
        cookie: viewer.cookie
    });
    assert.equal(onlyEventsRes.status, 200);
    assert.equal(onlyEventsRes.json.items.length, 1);
    assert.equal(onlyEventsRes.json.items[0].sourceType, 'event');

    // 4. Leap-day (02-29) projection: 2026 (non-leap) -> 2026-02-28; 2028 (leap) -> 2028-02-29
    const nonLeapRes = await appCtx.request('/api/calendar/feed?start=2026-02-01&end=2026-03-05&layers=birthdays', {
        cookie: viewer.cookie
    });
    assert.equal(nonLeapRes.status, 200);
    const leapIn2026 = nonLeapRes.json.items.find(i => i.youth_id === leapMember.youthId);
    assert.ok(leapIn2026, 'Feb 29 birthday must project onto Feb 28 in non-leap year 2026');
    assert.equal(leapIn2026.date, '2026-02-28');
    assert.equal(leapIn2026.id, `bday-${leapMember.youthId}-2026-02-28`);
    assert.equal(JSON.stringify(leapIn2026).includes('2000'), false, 'Leap-day item must never leak birth year 2000');

    const leapRes = await appCtx.request('/api/calendar/feed?start=2028-02-01&end=2028-03-05&layers=birthdays', {
        cookie: viewer.cookie
    });
    assert.equal(leapRes.status, 200);
    const leapIn2028 = leapRes.json.items.find(i => i.youth_id === leapMember.youthId);
    assert.ok(leapIn2028, 'Feb 29 birthday must project onto Feb 29 in leap year 2028');
    assert.equal(leapIn2028.date, '2028-02-29');
    assert.equal(leapIn2028.id, `bday-${leapMember.youthId}-2028-02-29`);
});

test('v145 (3): Calendar Frontend Birthdays Layer, Rose-Pink Dot (#EC4899), Filter Toggle & escapeHtml XSS Safety', async () => {
    const calJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-calendar.js'), 'utf8');
    const calCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-calendar.css'), 'utf8');

    // XSS hygiene: zero inline onclick in fog-calendar.js
    assert.equal(/\bonclick\s*=/i.test(calJs), false, 'fog-calendar.js must not use inline onclick');

    // Rose Pink palette tokens & classes in fog-calendar.css
    assert.match(calCss, /--fog-cal-birthday:\s*#EC4899/i, 'fog-calendar.css must define --fog-cal-birthday: #EC4899');
    assert.ok(calCss.includes('.fog-cal-dot--birthday'), 'fog-calendar.css must define .fog-cal-dot--birthday');
    assert.ok(calCss.includes('.fog-cal-chip--birthdays'), 'fog-calendar.css must define .fog-cal-chip--birthdays');
    assert.match(calCss, /\.fog-cal-chip--birthdays[\s\S]*?#FDF2F8/i, 'Birthdays chip must use #FDF2F8 soft rose background');
    assert.match(calCss, /\.fog-cal-chip--birthdays[\s\S]*?#FBCFE8/i, 'Birthdays chip must use #FBCFE8 soft rose border');
    assert.match(calCss, /\.fog-cal-chip--birthdays[\s\S]*?#BE185D/i, 'Birthdays chip must use #BE185D rose text');
    assert.ok(calCss.includes('.fog-cal-item-card--birthday'), 'fog-calendar.css must style .fog-cal-item-card--birthday');
    assert.ok(calCss.includes('.fog-cal-status-pill--birthday'), 'fog-calendar.css must style .fog-cal-status-pill--birthday');

    // Execute real fog-calendar.js in a lightweight DOM-mocked vm context
    const fakeContainer = {
        className: '',
        innerHTML: '',
        __fogCalBound: false,
        addEventListener() {},
        contains() { return true; }
    };
    const feedItems = [
        {
            id: 'event-1',
            sourceType: 'event',
            title: 'Morning Worship',
            startAt: '2026-05-14 09:00',
            endAt: '2026-05-14 11:00',
            allDay: false,
            colorToken: 'event'
        },
        {
            id: 'booking-2',
            sourceType: 'booking',
            title: 'Hall Rehearsal',
            startAt: '2026-05-14 13:00',
            endAt: '2026-05-14 15:00',
            allDay: false,
            status: 'approved',
            colorToken: 'booking-approved'
        },
        {
            id: 'milestone-3',
            sourceType: 'milestone',
            title: 'Pentecost Novena',
            startAt: '2026-05-14',
            endAt: '2026-05-14',
            allDay: true,
            status: 'liturgical',
            colorToken: 'milestone-liturgical'
        },
        {
            id: 'bday-99-2026-05-14',
            layer: 'birthdays',
            type: 'birthday',
            category: 'birthday',
            sourceType: 'birthday',
            youth_id: 99,
            member_name: 'Alice <script>alert(1)</script>',
            title: "Alice <script>alert(1)</script>'s Birthday",
            date: '2026-05-14',
            start_date: '2026-05-14',
            end_date: '2026-05-14',
            startAt: '2026-05-14',
            endAt: '2026-05-14',
            all_day: true,
            allDay: true,
            status: 'birthday',
            colorToken: 'birthday',
            meta: { youthId: 99 }
        }
    ];

    const fakeWindow = {
        location: { origin: 'https://portal.test' },
        hasPerm: () => true,
        fetch: async () => ({
            ok: true,
            async json() {
                return {
                    range: { start: '2026-04-26', end: '2026-06-06' },
                    capabilities: { canAccessBookings: true, canRequestBookings: true, canApproveBookings: true },
                    pendingApprovalCount: 0,
                    myPreregisteredEventIds: [],
                    spaces: [],
                    items: feedItems
                };
            }
        })
    };
    const fakeDocument = {
        getElementById: () => null,
        body: { appendChild() {}, contains: () => false }
    };
    const sandbox = {
        window: fakeWindow,
        document: fakeDocument,
        fetch: fakeWindow.fetch,
        Intl,
        Date,
        Set,
        Map,
        console
    };
    vm.createContext(sandbox);
    vm.runInContext(calJs, sandbox);

    const FogCalendar = sandbox.window.FogCalendar;
    assert.ok(FogCalendar, 'window.FogCalendar must be exposed');
    assert.equal(FogCalendar.state.showBirthdays, true, 'Birthdays layer must be enabled by default');

    FogCalendar.state.cursorDate = new Date(2026, 4, 1);
    FogCalendar.state.selectedDate = '2026-05-14';
    FogCalendar.mount(fakeContainer);
    await new Promise(resolve => setTimeout(resolve, 25));

    const renderedAll = fakeContainer.innerHTML;
    assert.ok(renderedAll.includes('data-filter="birthdays"'), 'Filter bar must include Birthdays chip');
    assert.ok(renderedAll.includes('data-action="toggle-birthdays"'), 'Legend must include Birthdays toggle');
    assert.ok(renderedAll.includes('fog-cal-dot--birthday'), 'Month grid cell must render rose-pink birthday dot even when 3+ other items share the day');
    assert.ok(
        renderedAll.includes('🎂 Alice &lt;script&gt;alert(1)&lt;/script&gt;&#39;s Birthday'),
        'Day detail panel must render escaped birthday title with cake icon'
    );
    assert.equal(renderedAll.includes('<script>alert(1)</script>'), false, 'Raw script tag must never appear unescaped in calendar HTML');
    assert.ok(renderedAll.includes('fog-cal-status-pill--birthday'), 'Day detail card must include warm rose Birthday badge');

    // Toggle Birthdays layer OFF in All view -> hides rose dot and birthday card
    FogCalendar.toggleBirthdaysLayer(false);
    const renderedOff = fakeContainer.innerHTML;
    assert.equal(renderedOff.includes('fog-cal-item-card--birthday'), false, 'Toggling Birthdays layer off must hide birthday cards in All view');
    assert.equal(renderedOff.includes('🎂 Alice'), false, 'Toggling Birthdays layer off must hide birthday entry text');

    // Toggle Birthdays layer back ON -> restores birthday card
    FogCalendar.toggleBirthdaysLayer(true);
    assert.ok(fakeContainer.innerHTML.includes('fog-cal-item-card--birthday'), 'Toggling Birthdays layer back on must restore birthday cards');
});

test('v145 (4): fog-portal-v167 Cache-Busting Contract across public/sw.js and public/index.html', async t => {
    const appCtx = await createIsolatedApplication();
    t.after(() => appCtx.close());

    const swRes = await appCtx.request('/sw.js');
    const htmlRes = await appCtx.request('/index.html');

    assert.equal(swRes.status, 200);
    assert.equal(htmlRes.status, 200);

    assert.ok(swRes.text.includes("CACHE_NAME = 'fog-portal-v167'"), 'sw.js must bump CACHE_NAME to fog-portal-v167');
    assert.ok(swRes.text.includes('/js/app.js?v=13.42'), 'sw.js must precache /js/app.js?v=13.42');
    assert.ok(swRes.text.includes('/css/fog-theme-unified.css?v=160'), 'sw.js must precache /css/fog-theme-unified.css?v=160');
    assert.ok(swRes.text.includes('/js/fog-calendar.js?v=155'), 'sw.js must precache /js/fog-calendar.js?v=155');
    assert.ok(swRes.text.includes('/css/fog-calendar.css?v=154'), 'sw.js must precache /css/fog-calendar.css?v=154');

    assert.ok(htmlRes.text.includes('fog_sw_reloaded_v167'), 'index.html must bump reload guard to fog_sw_reloaded_v167');
    assert.ok(htmlRes.text.includes('/js/app.js?v=13.42'), 'index.html must load /js/app.js?v=13.42');
    assert.ok(htmlRes.text.includes('/css/fog-theme-unified.css?v=160'), 'index.html must link /css/fog-theme-unified.css?v=160');
    assert.ok(htmlRes.text.includes('/js/fog-calendar.js?v=155'), 'index.html must load /js/fog-calendar.js?v=155');
    assert.ok(htmlRes.text.includes('/css/fog-calendar.css?v=154'), 'index.html must link /css/fog-calendar.css?v=154');
});
