'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = fs.promises;
const http = require('node:http');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const { Duplex } = require('node:stream');
const test = require('node:test');
const vm = require('node:vm');

const Dashboard = require('../public/js/journey-dashboard');

const repositoryRoot = path.resolve(__dirname, '..');

// Minimal valid image byte buffers (real magic bytes)
const VALID_PNG_BYTES = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
    'hex'
);
const VALID_JPEG_BYTES = Buffer.from('ffd8ffe000104a46494600010101004800480000ffdb00040001ffd9', 'hex');
const VALID_WEBP_BYTES = Buffer.from('524946461a000000574542505650384c0e0000002f00000010071011118888fe0700', 'hex');

const VALID_PNG_DATA_URL = `data:image/png;base64,${VALID_PNG_BYTES.toString('base64')}`;
const VALID_JPEG_DATA_URL = `data:image/jpeg;base64,${VALID_JPEG_BYTES.toString('base64')}`;
const VALID_WEBP_DATA_URL = `data:image/webp;base64,${VALID_WEBP_BYTES.toString('base64')}`;

function run(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function onRun(error) {
            if (error) return reject(error);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function get(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => {
            if (error) return reject(error);
            resolve(row || null);
        });
    });
}

function all(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => {
            if (error) return reject(error);
            resolve(rows || []);
        });
    });
}

function closeDatabase(database) {
    return new Promise((resolve, reject) => {
        database.close(error => (error ? reject(error) : resolve()));
    });
}

function extractBlock(source, startMarker, endMarker) {
    const startIdx = source.indexOf(startMarker);
    assert.ok(startIdx >= 0, `Could not find start marker: ${startMarker}`);
    const endIdx = source.indexOf(endMarker, startIdx);
    assert.ok(endIdx > startIdx, `Could not find end marker: ${endMarker}`);
    return source.slice(startIdx, endIdx);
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
        req.headers = { host: 'isolated.test', ...headers };
        if (cookie) req.headers.cookie = cookie;

        let payloadBuffer = null;
        if (body !== undefined) {
            payloadBuffer = Buffer.from(JSON.stringify(body), 'utf8');
            req.headers['content-type'] = 'application/json';
            req.headers['content-length'] = String(payloadBuffer.length);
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
                headers: res.getHeaders(),
                contentType: String(res.getHeader('content-type') || ''),
                cacheControl: String(res.getHeader('cache-control') || ''),
                xContentTypeOptions: String(res.getHeader('x-content-type-options') || ''),
                buffer,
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

        if (payloadBuffer) {
            req.push(payloadBuffer);
        }
        req.push(null);
    });
}

async function createIsolatedApplication() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v155-suite-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'migrations'), path.join(temporaryRoot, 'migrations'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });

        for (const directory of ['terms', 'privacy']) {
            await fsp.cp(
                path.join(repositoryRoot, 'public', directory),
                path.join(temporaryRoot, 'public', directory),
                { recursive: true }
            );
        }

        const staticCopies = [
            ['public', 'index.html'],
            ['public', 'sw.js'],
            ['public', 'css', 'fog-home.css'],
            ['public', 'css', 'fog-sites.css'],
            ['public', 'css', 'fog-theme-unified.css'],
            ['public', 'js', 'journey-dashboard.js'],
            ['public', 'js', 'fog-sites.js'],
            ['public', 'js', 'fog-event-media.js']
        ];
        for (const parts of staticCopies) {
            await fsp.cp(path.join(repositoryRoot, ...parts), path.join(temporaryRoot, ...parts));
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

function createFakeDomTree() {
    class FakeElement {
        constructor(tagName) {
            this.tagName = String(tagName || 'div').toUpperCase();
            this.id = '';
            this.className = '';
            this.textContent = '';
            this.type = '';
            this.src = '';
            this.alt = '';
            this.loading = '';
            this.decoding = '';
            this.dataset = {};
            this.style = {};
            this.attributes = {};
            this.children = [];
            this.parentNode = null;
            this._listeners = {};
        }
        get firstChild() {
            return this.children[0] || null;
        }
        get classList() {
            const self = this;
            return {
                contains: cls => self.className.split(/\s+/).includes(cls),
                add: cls => {
                    const set = new Set(self.className.split(/\s+/).filter(Boolean));
                    set.add(cls);
                    self.className = [...set].join(' ');
                },
                remove: cls => {
                    const set = new Set(self.className.split(/\s+/).filter(Boolean));
                    set.delete(cls);
                    self.className = [...set].join(' ');
                }
            };
        }
        setAttribute(name, val) {
            this.attributes[name] = String(val);
        }
        getAttribute(name) {
            return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
        }
        appendChild(child) {
            child.parentNode = this;
            this.children.push(child);
            return child;
        }
        removeChild(child) {
            const idx = this.children.indexOf(child);
            if (idx >= 0) {
                this.children.splice(idx, 1);
                child.parentNode = null;
            }
            return child;
        }
        addEventListener(type, fn) {
            if (!this._listeners[type]) this._listeners[type] = [];
            this._listeners[type].push(fn);
        }
        closest(selector) {
            let cur = this;
            while (cur) {
                if (selector === '#journeyFirstDashboard.fh-home-shell') {
                    if (cur.id === 'journeyFirstDashboard' && cur.classList.contains('fh-home-shell')) return cur;
                }
                cur = cur.parentNode;
            }
            return null;
        }
        matchesClass(cls) {
            return this.className.split(/\s+/).includes(cls);
        }
        querySelectorAll(selector) {
            const results = [];
            const cls = selector.startsWith('.') ? selector.slice(1) : null;
            const walk = node => {
                for (const child of node.children) {
                    if (cls && child.matchesClass(cls)) results.push(child);
                    walk(child);
                }
            };
            walk(this);
            return results;
        }
        querySelector(selector) {
            return this.querySelectorAll(selector)[0] || null;
        }
    }

    const byId = new Map();
    const doc = {
        createElement: tag => new FakeElement(tag),
        createTextNode: text => {
            const el = new FakeElement('#text');
            el.textContent = String(text);
            return el;
        },
        getElementById: id => byId.get(id) || null
    };

    const dashboard = doc.createElement('div');
    dashboard.id = 'journeyFirstDashboard';
    dashboard.className = 'journey-home fog-premium fh-home-shell';
    byId.set('journeyFirstDashboard', dashboard);

    const eventsCard = doc.createElement('section');
    eventsCard.id = 'journeyEventsCard';
    eventsCard.className = 'journey-card journey-events fh-upnext-card';
    dashboard.appendChild(eventsCard);
    byId.set('journeyEventsCard', eventsCard);

    return { doc, dashboard, eventsCard };
}

function createMockControlElement(id, attrs = {}) {
    const listeners = new Map();
    const classSet = new Set();
    return {
        id,
        dataset: {},
        style: {},
        hidden: false,
        value: '',
        innerHTML: '',
        innerText: '',
        textContent: '',
        className: '',
        options: [],
        attributes: { ...attrs },
        childrenMap: new Map(),
        classList: {
            add(cls) { classSet.add(cls); },
            remove(cls) { classSet.delete(cls); },
            toggle(cls, force) {
                if (force === undefined) {
                    if (classSet.has(cls)) classSet.delete(cls);
                    else classSet.add(cls);
                    return classSet.has(cls);
                }
                if (force) classSet.add(cls);
                else classSet.delete(cls);
                return Boolean(force);
            },
            contains(cls) { return classSet.has(cls); }
        },
        addEventListener(type, fn) {
            if (!listeners.has(type)) listeners.set(type, []);
            listeners.get(type).push(fn);
        },
        dispatch(type, evt) {
            for (const fn of listeners.get(type) || []) fn(evt);
        },
        getAttribute(name) {
            return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
        },
        setAttribute(name, val) {
            this.attributes[name] = String(val);
        },
        contains(node) {
            return Boolean(node);
        },
        querySelector(selector) {
            return this.childrenMap.get(selector) || null;
        }
    };
}

let sharedApp;
let adminCookie;
let youthCookie;

async function createSessionCookie(isolated, { email, name, permissions, mobile = '09171234567', birthday = '2004-05-15' }) {
    const youth = await run(
        isolated.db,
        `INSERT INTO youth (name, age, email, mobile, birthday, qr_code) VALUES (?, ?, ?, ?, ?, ?)`,
        [name, 22, email, mobile, birthday, email]
    );
    const user = await run(
        isolated.db,
        `INSERT INTO users (username, permissions, youth_id, created_at) VALUES (?, ?, ?, datetime('now'))`,
        [email, JSON.stringify(permissions), youth.lastID]
    );
    await isolated.legalAcceptanceStore.acceptCurrentPolicies({
        userId: user.lastID,
        accepted: true
    });
    const sessionId = `v155-${user.lastID}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    isolated.sessionStore.set(sessionId, {
        userId: user.lastID,
        youthId: youth.lastID,
        username: email,
        createdAt: Date.now(),
        expiresAt: Date.now() + 600_000
    });
    return `koinonia_session=${sessionId}`;
}

function execSql(database, sql) {
    return new Promise((resolve, reject) => {
        database.exec(sql, error => (error ? reject(error) : resolve()));
    });
}

test.before(async () => {
    sharedApp = await createIsolatedApplication();
    for (const migFile of [
        '20260913_growth_journey_v1.sql',
        '20260914_growth_encounter_readiness_v1.sql',
        '20260914_growth_prayer_rhythm_v1.sql'
    ]) {
        const sql = await fsp.readFile(path.join(repositoryRoot, 'migrations', migFile), 'utf8');
        await execSql(sharedApp.db, sql);
    }
    adminCookie = await createSessionCookie(sharedApp, {
        email: 'celsocreeriii@gmail.com',
        name: 'Celso SuperAdmin',
        permissions: ['access_events', 'add_entries', 'edit_entries', 'delete_entries']
    });
    youthCookie = await createSessionCookie(sharedApp, {
        email: 'youth-v155@example.com',
        name: 'Ordinary Youth',
        permissions: []
    });
});

test.after(async () => {
    if (sharedApp) {
        await sharedApp.close();
        sharedApp = null;
    }
});

// =========================================================================
// 1. 12-HOUR TIME FORMATTING & HOME UP NEXT CONTRACT
// =========================================================================
test('v155 (1): formatEventTime12h handles 24h edge cases, Home dashboard returns lightweight posterUrl & Up Next renders thumb + inline 12h pill', async () => {
    // 1A. Unit test formatEventTime12h edge cases
    assert.equal(Dashboard.formatEventTime12h('00:00'), '12:00 AM');
    assert.equal(Dashboard.formatEventTime12h('09:30'), '9:30 AM');
    assert.equal(Dashboard.formatEventTime12h('12:00'), '12:00 PM');
    assert.equal(Dashboard.formatEventTime12h('14:00'), '2:00 PM');
    assert.equal(Dashboard.formatEventTime12h('18:45:00'), '6:45 PM');
    assert.equal(Dashboard.formatEventTime12h('23:59'), '11:59 PM');
    assert.equal(Dashboard.formatEventTime12h('2:00 PM'), '2:00 PM');
    assert.equal(Dashboard.formatEventTime12h('9:30 am'), '9:30 AM');
    assert.equal(Dashboard.formatEventTime12h(''), '');
    assert.equal(Dashboard.formatEventTime12h(null), '');
    assert.equal(Dashboard.formatEventTime12h('25:99'), '');
    assert.equal(Dashboard.formatEventTime12h('not-a-time'), '');

    // 1B. Backend Home Dashboard upcomingEvents returns posterUrl + hasPoster with ZERO Base64
    const withPosterInsert = await run(
        sharedApp.db,
        `INSERT INTO events (name, event_date, time_start, venue, poster, event_points, created_at)
         VALUES ('V155 Upcoming With Poster', '2099-01-09', '14:00', 'IEC Convention Center', ?, 10, '2026-01-01 00:00:00')`,
        [VALID_PNG_DATA_URL]
    );
    const noPosterInsert = await run(
        sharedApp.db,
        `INSERT INTO events (name, event_date, time_start, venue, poster, event_points, created_at)
         VALUES ('V155 Upcoming No Poster', '2099-01-16', '09:30', '', NULL, 10, '2026-01-01 00:00:00')`
    );

    const homeRes = await sharedApp.request('/api/growth-journey/me', { cookie: youthCookie });
    assert.equal(homeRes.status, 200);
    assert.ok(Array.isArray(homeRes.json.upcomingEvents), 'upcomingEvents must be an array');
    assert.equal(homeRes.text.includes('data:image/'), false, 'Home dashboard JSON must NEVER embed Base64 image blobs');

    const withPosterEvent = homeRes.json.upcomingEvents.find(e => e.id === withPosterInsert.lastID);
    const noPosterEvent = homeRes.json.upcomingEvents.find(e => e.id === noPosterInsert.lastID);
    assert.ok(withPosterEvent, 'Upcoming event with poster must appear in upcomingEvents');
    assert.equal(withPosterEvent.hasPoster, true);
    assert.equal(withPosterEvent.posterUrl, `/api/events/${withPosterInsert.lastID}/media/poster`);
    assert.ok(noPosterEvent, 'Upcoming event without poster must appear in upcomingEvents');
    assert.equal(noPosterEvent.hasPoster, false);
    assert.equal(noPosterEvent.posterUrl, null);

    // 1C. Home Up Next DOM rendering: poster thumb, fallback tile, venue-only meta (no raw 24h), inline 12h pill + Details ->
    const { doc, eventsCard } = createFakeDomTree();
    Dashboard.renderEvents(doc, {}, { upcomingEvents: [withPosterEvent, noPosterEvent] });

    const renderedRows = eventsCard.querySelectorAll('.journey-event');
    assert.equal(renderedRows.length, 2, 'Up Next must render 2 upcoming event rows');

    // Row 1 (has poster): <img> inside .journey-event__thumb, clean venue, Jan 9 · 2:00 PM pill beside Details ->
    const row1Thumb = renderedRows[0].querySelector('.journey-event__thumb');
    const row1Img = renderedRows[0].querySelector('.journey-event__thumb-img');
    const row1Meta = renderedRows[0].querySelector('.journey-event__meta');
    const row1Footer = renderedRows[0].querySelector('.journey-event__footer');
    const row1Pill = renderedRows[0].querySelector('.journey-event__datetime-pill');
    const row1Arrow = renderedRows[0].querySelector('.journey-event__arrow');
    assert.ok(row1Thumb && row1Img, 'Poster event must render .journey-event__thumb with .journey-event__thumb-img');
    assert.equal(row1Img.src, `/api/events/${withPosterInsert.lastID}/media/poster`);
    assert.equal(row1Img.loading, 'lazy');
    assert.equal(row1Meta.textContent, 'IEC Convention Center', 'Up Next meta must show clean venue only (no raw 24h time)');
    assert.equal(row1Meta.textContent.includes('14:00'), false, 'Raw 24-hour time must not appear in Up Next meta');
    assert.ok(row1Footer, 'Up Next row must render inline .journey-event__footer');
    assert.equal(row1Pill.textContent, 'Jan 9 · 2:00 PM');
    assert.equal(row1Arrow.textContent, 'Details →');

    // Row 2 (no poster): warm minimalist fallback tile, fallback venue copy, Jan 16 · 9:30 AM pill
    const row2Fallback = renderedRows[1].querySelector('.journey-event__thumb--fallback');
    const row2Img = renderedRows[1].querySelector('.journey-event__thumb-img');
    const row2Meta = renderedRows[1].querySelector('.journey-event__meta');
    const row2Pill = renderedRows[1].querySelector('.journey-event__datetime-pill');
    assert.ok(row2Fallback && !row2Img, 'Event without poster must render .journey-event__thumb--fallback without <img>');
    assert.equal(row2Meta.textContent, 'Details in Events');
    assert.equal(row2Pill.textContent, 'Jan 16 · 9:30 AM');

    // 1D. Zero-flicker signature diffing: identical refresh keeps exact DOM node
    const firstNodeBefore = renderedRows[0];
    Dashboard.renderEvents(doc, {}, { upcomingEvents: [withPosterEvent, noPosterEvent] });
    assert.equal(eventsCard.querySelectorAll('.journey-event')[0], firstNodeBefore, 'Identical refresh must preserve DOM node (zero flicker)');

    // Clean up test events so later spotlight tests start clean
    await run(sharedApp.db, `DELETE FROM events WHERE id IN (?, ?)`, [withPosterInsert.lastID, noPosterInsert.lastID]);
});

// =========================================================================
// 2. EVENTS LIST VIEW POLISH (THUMBNAIL + 12-HOUR PILL + PRESERVED ACTIONS)
// =========================================================================
test('v155 (2): Events list renders poster thumb + 12-hour date/time pill + site pill while preserving v145/v146/v154 contracts', async () => {
    const appSrc = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');
    const unifiedCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-theme-unified.css'), 'utf8');

    assert.ok(unifiedCss.includes('#eventsTab .fog-event-datetime-pill'), 'fog-theme-unified.css must style .fog-event-datetime-pill');
    assert.ok(unifiedCss.includes('#eventsTab .fog-event-list-venue'), 'fog-theme-unified.css must style plain-text .fog-event-list-venue');

    const escapeHtmlSrc = extractBlock(appSrc, 'function escapeHtml(value)', 'function bindPreregSearchResultsDelegate()');
    const eventHelpersSrc = extractBlock(appSrc, '// === P9 PHASE C EVENT EXPERIENCE HELPERS ===', 'window.loadEvents = async function()');

    const sandbox = {
        eventViewMode: 'list',
        eventsData: [],
        document: { getElementById: () => null },
        window: {
            hasPerm: perm => ['access_events', 'add_entries', 'edit_entries', 'delete_entries'].includes(perm),
            renderCalendarView: () => {}
        },
        Intl, Date, Number, String, Array, Object, Boolean, RegExp
    };
    sandbox.window.window = sandbox.window;
    vm.createContext(sandbox);
    vm.runInContext(`${escapeHtmlSrc}\n${eventHelpersSrc}`, sandbox);

    assert.equal(sandbox.window.formatEventTime12h('14:00'), '2:00 PM');
    assert.equal(sandbox.window.formatEventTime12h('00:00'), '12:00 AM');
    assert.equal(sandbox.window.formatEventTime12h('12:00'), '12:00 PM');
    assert.equal(sandbox.window.formatEventTime12h('23:59'), '11:59 PM');

    const refDate = new Date('2026-12-18T08:00:00+08:00');
    const sampleEvents = [
        {
            id: 501,
            name: 'Torchbearer Night <script>bad()</script>',
            event_date: '2027-01-09',
            time_start: '14:00',
            venue: 'IEC Convention Center',
            site_id: 1,
            site_name: 'IEC Convention Center',
            site_area: 'Cebu City',
            has_poster: true,
            poster_url: '/api/events/501/media/poster'
        },
        {
            id: 502,
            name: 'Past Fellowship Gathering',
            event_date: '2026-11-10',
            time_start: '09:30',
            venue: 'Parish Hall',
            has_poster: false,
            poster_url: null
        }
    ];

    const capabilities = sandbox.window.getEventViewerCapabilities();
    const rendered = sandbox.window.renderEventsListMarkup(sampleEvents, {
        capabilities,
        searchQuery: '',
        siteFilter: 'all',
        pastExpanded: false,
        referenceDate: refDate
    });

    // 12-hour formatted date/time pills in BOTH Upcoming & Past sections (NO raw "@ 14:00")
    assert.ok(rendered.html.includes('fog-event-datetime-pill'), 'Events list cards must render .fog-event-datetime-pill');
    assert.ok(rendered.html.includes('Jan 9, 2027 · 2:00 PM'), 'Upcoming card must format 14:00 as 2:00 PM');
    assert.ok(rendered.html.includes('Nov 10, 2026 · 9:30 AM'), 'Past card must format 09:30 as 9:30 AM');
    assert.equal(rendered.html.includes('@ 14:00'), false, 'Events list must not render legacy raw "@ 14:00" format');
    assert.ok(rendered.html.includes('src="/api/events/501/media/poster"'), 'Poster card must use lightweight poster URL');
    assert.ok(rendered.html.includes('fog-event-list-thumb-placeholder'), 'Event without poster must render calm placeholder');
    assert.ok(rendered.html.includes('<div class="fog-event-list-venue">IEC Convention Center · Cebu City</div>'), 'Venue line must show plain-text Site · Area');
    assert.ok(rendered.html.includes('<div class="fog-event-list-venue">Parish Hall</div>'), 'Fallback plain-text venue line must render when site_name is absent');

    // XSS safety + v145 actions + v146 collapsible past preserved
    assert.equal(rendered.html.includes('<script>bad()</script>'), false);
    assert.ok(rendered.html.includes('&lt;script&gt;bad()&lt;/script&gt;'));
    assert.ok(rendered.html.includes('>Details</button>') && rendered.html.includes('>Form</button>') && rendered.html.includes('>Growth</button>'));
    assert.ok(rendered.html.includes('data-event-action="edit" data-event-id="501"'));
    assert.ok(rendered.html.includes('data-event-action="delete" data-event-id="501"'));
    assert.match(rendered.html, /id="pastEventsToggleBtn"[^>]*aria-expanded="false"/);
});

// =========================================================================
// 3. POST-LOGIN SITES DROPDOWN HYDRATION FIX (ZERO REFRESH REQUIRED)
// =========================================================================
test('v155 (3): FogSites never locks on empty pre-login failure and hydrates #eventsSiteFilterSelect & Calendar on fog:auth-ready', async () => {
    const fogSitesSrc = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-sites.js'), 'utf8');
    const appSrc = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');
    const calSrc = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-calendar.js'), 'utf8');

    // Static contract checks for all hydration entrypoints
    assert.ok(appSrc.includes("'/api/sites'"), 'publicReadDuringAuthLock must allow GET /api/sites');
    assert.match(appSrc, /applyCanonicalAuthenticatedIdentity[\s\S]*?FogSites\.loadSites\(\{\s*includeInactive:\s*false,\s*force:\s*true\s*\}\)/);
    assert.match(appSrc, /window\.loadEvents\s*=\s*function\(\)[\s\S]*?FogSites\.ensureLoaded/);
    assert.match(calSrc, /mount\(container\)[\s\S]*?FogSites\.ensureLoaded/);

    // Live VM simulation of fresh login lifecycle
    const windowListeners = new Map();
    const docListeners = new Map();
    let fetchCalls = 0;
    let isLoggedIn = false;
    let calendarRefreshedCount = 0;

    const eventsSelect = createMockControlElement('eventsSiteFilterSelect', { 'data-events-site-select': '1' });
    const createSiteSelect = createMockControlElement('evtSiteSelect', { 'data-site-select': 'create-event' });

    let refreshBarCalls = 0;
    const mockSitesFromServer = [
        { id: 1, name: 'IEC Convention Center', area: 'Cebu City', is_active: 1, is_default_hub: 1 },
        { id: 7, name: 'Tabok Outreach Parish', area: 'Mandaue', is_active: 1, is_default_hub: 0 },
        { id: 9, name: 'Mactan Youth Chapel', area: 'Lapu-Lapu', is_active: 1, is_default_hub: 0 }
    ];

    const sandbox = {
        console,
        Promise,
        Set,
        Map,
        Array,
        Object,
        Number,
        String,
        Boolean,
        RegExp,
        CustomEvent: class CustomEvent {
            constructor(type, init = {}) {
                this.type = type;
                this.detail = init.detail;
            }
        },
        fetch: async (url) => {
            fetchCalls += 1;
            if (!isLoggedIn) {
                // Simulate initial pre-login failure / locked state
                return { ok: false, status: 503, json: async () => ({ error: 'locked' }) };
            }
            return {
                ok: true,
                status: 200,
                json: async () => ({ sites: mockSitesFromServer })
            };
        },
        document: {
            readyState: 'complete',
            documentElement: { classList: { add() {}, remove() {} } },
            body: { classList: { add() {}, remove() {} }, style: {} },
            getElementById: () => null,
            querySelector: () => null,
            querySelectorAll: (sel) => (sel === 'select[data-site-select]' ? [createSiteSelect] : []),
            addEventListener: (type, fn) => {
                if (!docListeners.has(type)) docListeners.set(type, []);
                docListeners.get(type).push(fn);
            },
            dispatchEvent: () => true
        },
        window: {
            addEventListener: (type, fn) => {
                if (!windowListeners.has(type)) windowListeners.set(type, []);
                windowListeners.get(type).push(fn);
            },
            authReady: Promise.resolve({ authenticated: false }),
            refreshEventSiteFilterBar: () => {
                refreshBarCalls += 1;
                const active = sandbox.window.FogSites.getActiveSites();
                eventsSelect.innerHTML = active.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
            },
            FogCalendar: {
                refreshSiteFilterOptions: () => {
                    calendarRefreshedCount += 1;
                }
            }
        }
    };
    sandbox.window.document = sandbox.document;
    sandbox.window.fetch = sandbox.fetch;
    vm.createContext(sandbox);
    vm.runInContext(fogSitesSrc, sandbox);

    // Wait for initial failed pre-login fetch to settle
    await new Promise(resolve => setTimeout(resolve, 25));
    assert.equal(sandbox.window.FogSites.getActiveSites().length, 0, 'Pre-login failed fetch leaves sites empty');

    // Now user logs in via SPA (no page refresh!) -> dispatches fog:auth-ready
    isLoggedIn = true;
    const authListeners = windowListeners.get('fog:auth-ready') || [];
    assert.ok(authListeners.length >= 1, 'FogSites must subscribe to fog:auth-ready');
    authListeners.forEach(fn => fn({ detail: { authenticated: true } }));

    await new Promise(resolve => setTimeout(resolve, 25));

    const hydratedSites = sandbox.window.FogSites.getActiveSites();
    assert.equal(hydratedSites.length, 3, 'Custom sites must be hydrated immediately after fog:auth-ready');
    assert.ok(eventsSelect.innerHTML.includes('Tabok Outreach Parish'), '#eventsSiteFilterSelect must include custom sites after login without refresh');
    assert.ok(eventsSelect.innerHTML.includes('Mactan Youth Chapel'), '#eventsSiteFilterSelect must include all custom sites');
    assert.ok(createSiteSelect.innerHTML.includes('Tabok Outreach Parish'), 'Create Event site select must also populate automatically');
    assert.ok(refreshBarCalls >= 1, 'refreshEventSiteFilterBar must be invoked on hydration');
    assert.ok(calendarRefreshedCount >= 1, 'FogCalendar.refreshSiteFilterOptions must be invoked on hydration');

    // Calling ensureLoaded() once hydrated is idempotent and does NOT re-fetch unnecessarily
    const callsBefore = fetchCalls;
    const cached = await sandbox.window.FogSites.ensureLoaded();
    assert.equal(cached.length, 3);
    assert.equal(fetchCalls, callsBefore, 'ensureLoaded() must reuse hydrated cache when already populated');
});

// =========================================================================
// 4. CUSTOM EVENT SLIDESHOW THUMBNAIL & POSTER FALLBACK + CLEANUP
// =========================================================================
test('v155 (4): Custom Event slideshow thumbnail upload, RBAC/magic-byte validation, Spotlight poster fallback, duplicate ref-count & delete cleanup', async () => {
    // 4A. Additive schema migration under PRAGMA foreign_keys = ON
    const fkRow = await get(sharedApp.db, `PRAGMA foreign_keys`);
    assert.equal(Number(fkRow.foreign_keys), 1, 'PRAGMA foreign_keys must remain ON');
    const eventCols = await all(sharedApp.db, `PRAGMA table_info('events')`);
    assert.ok(eventCols.some(c => c.name === 'spotlight_image_url'), 'events table must contain spotlight_image_url column');

    // Create Event A (has BOTH poster and custom slideshow image) and Event B (ONLY custom slideshow image, NO poster)
    const createA = await sharedApp.request('/api/events', {
        method: 'POST',
        cookie: adminCookie,
        body: {
            name: 'V155 Spotlight Fallback Event A',
            event_date: '2099-03-15',
            time_start: '16:00',
            venue: 'IEC Convention Center',
            poster: VALID_PNG_DATA_URL,
            event_points: 10
        }
    });
    assert.equal(createA.status, 200);
    const eventAId = createA.json.id;

    const createB = await sharedApp.request('/api/events', {
        method: 'POST',
        cookie: adminCookie,
        body: {
            name: 'V155 Custom-Thumb-Only Event B',
            event_date: '2099-03-20',
            time_start: '18:00',
            venue: 'Tabok Parish',
            poster: null,
            event_points: 10
        }
    });
    assert.equal(createB.status, 200);
    const eventBId = createB.json.id;

    // 4B. RBAC: Unauthenticated -> 401; Ordinary youth -> 403
    const unauthUpload = await sharedApp.request(`/api/events/${eventAId}/media/spotlight`, {
        method: 'POST',
        body: { dataUrl: VALID_JPEG_DATA_URL, filename: 'banner.jpg' }
    });
    assert.equal(unauthUpload.status, 401);

    const youthUpload = await sharedApp.request(`/api/events/${eventAId}/media/spotlight`, {
        method: 'POST',
        cookie: youthCookie,
        body: { dataUrl: VALID_JPEG_DATA_URL, filename: 'banner.jpg' }
    });
    assert.equal(youthUpload.status, 403);

    // 4C. Security validation: spoofed magic bytes -> 400; oversized > 1.5 MB -> 400
    const spoofedPayload = `data:image/png;base64,${Buffer.from('<svg onload=alert(1)>').toString('base64')}`;
    const badMagicRes = await sharedApp.request(`/api/events/${eventAId}/media/spotlight`, {
        method: 'POST',
        cookie: adminCookie,
        body: { dataUrl: spoofedPayload, filename: 'evil.png' }
    });
    assert.equal(badMagicRes.status, 400);
    assert.match(badMagicRes.json.error, /magic-byte/i);

    const hugeBuffer = Buffer.concat([VALID_PNG_BYTES, Buffer.alloc(Math.floor(1.6 * 1024 * 1024))]);
    const oversizedRes = await sharedApp.request(`/api/events/${eventAId}/media/spotlight`, {
        method: 'POST',
        cookie: adminCookie,
        body: { dataUrl: `data:image/png;base64,${hugeBuffer.toString('base64')}`, filename: 'huge.png' }
    });
    assert.equal(oversizedRes.status, 400);
    assert.match(oversizedRes.json.error, /1\.5 MB/i);

    // 4D. Valid upload for Event A (JPEG) & Event B (WebP) -> disk files in uploads/spotlight-images/
    const uploadA = await sharedApp.request(`/api/events/${eventAId}/media/spotlight`, {
        method: 'POST',
        cookie: adminCookie,
        body: { dataUrl: VALID_JPEG_DATA_URL, filename: 'hero-a.jpg' }
    });
    assert.equal(uploadA.status, 200);
    assert.equal(uploadA.json.ok, true);
    assert.match(uploadA.json.spotlight_image_url, /^\/uploads\/spotlight-images\/[0-9a-f-]+\.jpg$/i);
    const filePathA = path.join(sharedApp.temporaryRoot, uploadA.json.spotlight_image_url.replace(/^\//, ''));
    assert.equal(fs.existsSync(filePathA), true, 'Uploaded slideshow thumbnail must be saved on disk');

    // Static serving check: immutable cache + nosniff
    const serveA = await sharedApp.request(uploadA.json.spotlight_image_url);
    assert.equal(serveA.status, 200);
    assert.equal(serveA.contentType, 'image/jpeg');
    assert.match(serveA.cacheControl, /immutable/i);
    assert.equal(serveA.xContentTypeOptions, 'nosniff');

    const uploadB = await sharedApp.request(`/api/events/${eventBId}/media/spotlight`, {
        method: 'POST',
        cookie: adminCookie,
        body: { imageBase64: VALID_WEBP_DATA_URL, filename: 'hero-b.webp' }
    });
    assert.equal(uploadB.status, 200);
    assert.match(uploadB.json.spotlight_image_url, /^\/uploads\/spotlight-images\/[0-9a-f-]+\.webp$/i);
    const filePathB = path.join(sharedApp.temporaryRoot, uploadB.json.spotlight_image_url.replace(/^\//, ''));
    assert.equal(fs.existsSync(filePathB), true);

    // GET /api/events returns short spotlight_image_url with ZERO Base64
    const listRes = await sharedApp.request('/api/events', { cookie: youthCookie });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.text.includes('data:image/'), false, 'GET /api/events must NEVER contain Base64');
    const listedA = listRes.json.find(e => e.id === eventAId);
    assert.equal(listedA.spotlight_image_url, uploadA.json.spotlight_image_url);

    // 4E. GET /api/home/spotlight uses custom spotlight_image_url ahead of poster, AND includes custom-thumb-only Event B
    const feedWithCustom = await sharedApp.request('/api/home/spotlight', { cookie: youthCookie });
    assert.equal(feedWithCustom.status, 200);
    assert.equal(feedWithCustom.text.includes('data:image/'), false, 'GET /api/home/spotlight must NEVER contain Base64');
    const slideA1 = feedWithCustom.json.slides.find(s => s.event_id === eventAId);
    const slideB1 = feedWithCustom.json.slides.find(s => s.event_id === eventBId);
    assert.ok(slideA1, 'Event A must appear in spotlight carousel');
    assert.equal(slideA1.image_url, uploadA.json.spotlight_image_url, 'Carousel must prefer custom spotlight_image_url over poster');
    assert.ok(slideB1, 'Event B with ONLY custom spotlight_image_url (no poster) must still appear in carousel');
    assert.equal(slideB1.image_url, uploadB.json.spotlight_image_url);

    // 4F. Remove custom slideshow image on Event A -> disk file unlinked & carousel falls back cleanly to poster
    const removeA = await sharedApp.request(`/api/events/${eventAId}/media/spotlight`, {
        method: 'DELETE',
        cookie: adminCookie
    });
    assert.equal(removeA.status, 200);
    assert.equal(removeA.json.ok, true);
    assert.equal(removeA.json.spotlight_image_url, null);
    assert.equal(fs.existsSync(filePathA), false, 'Unreferenced custom slideshow thumbnail must be unlinked on DELETE');

    const feedAfterRemove = await sharedApp.request('/api/home/spotlight', { cookie: youthCookie });
    assert.equal(feedAfterRemove.status, 200);
    const slideA2 = feedAfterRemove.json.slides.find(s => s.event_id === eventAId);
    assert.ok(slideA2, 'Event A must still appear in carousel after removing custom thumbnail');
    assert.equal(
        slideA2.image_url,
        `/api/events/${eventAId}/media/poster`,
        'Carousel must automatically fall back to Event Poster when custom spotlight image is removed'
    );

    // 4G. Duplicate Event B -> shares spotlight_image_url safely; deleting original keeps file until duplicate is also deleted
    const dupB = await sharedApp.request(`/api/events/${eventBId}/duplicate`, {
        method: 'POST',
        cookie: adminCookie,
        body: { name: 'V155 Duplicated Event B', event_date: '2099-03-27' }
    });
    assert.equal(dupB.status, 201);
    const dupBId = dupB.json.id;
    assert.equal(dupB.json.event.spotlight_image_url, uploadB.json.spotlight_image_url);

    const delOriginalB = await sharedApp.request(`/api/events/${eventBId}`, {
        method: 'DELETE',
        cookie: adminCookie
    });
    assert.equal(delOriginalB.status, 200);
    assert.equal(fs.existsSync(filePathB), true, 'Shared spotlight file MUST NOT be unlinked while duplicated event still references it');

    const delDupB = await sharedApp.request(`/api/events/${dupBId}`, {
        method: 'DELETE',
        cookie: adminCookie
    });
    assert.equal(delDupB.status, 200);
    assert.equal(fs.existsSync(filePathB), false, 'Disk file MUST be unlinked once last referencing event is deleted');

    await sharedApp.request(`/api/events/${eventAId}`, { method: 'DELETE', cookie: adminCookie });
});

// =========================================================================
// 5. CACHE-BUSTING (v155) & SECURITY / DELEGATION CONTRACT
// =========================================================================
test('v155 (5): fog-portal-v164 Cache-Busting, Create/Edit Form Fields, escapeHtml & Zero Inline Dynamic Handlers', async () => {
    const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const mediaJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-event-media.js'), 'utf8');

    // Service Worker & index.html cache-busting alignment
    assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v164'"), 'sw.js must bump CACHE_NAME to fog-portal-v164');
    assert.ok(html.includes('fog_sw_reloaded_v164'), 'index.html must bump reload guard to fog_sw_reloaded_v164');

    const expectedAssets = [
        '/js/app.js?v=13.42',
        '/js/journey-dashboard.js?v=158',
        '/js/fog-home.js?v=158',
        '/js/fog-sites.js?v=155',
        '/js/fog-event-media.js?v=158',
        '/js/fog-calendar.js?v=155',
        '/css/fog-home.css?v=156',
        '/css/fog-sites.css?v=155',
        '/css/fog-theme-unified.css?v=160'
    ];
    for (const asset of expectedAssets) {
        assert.ok(sw.includes(asset), `sw.js must precache ${asset}`);
        assert.ok(html.includes(asset), `index.html must reference ${asset}`);
    }

    // Create Event & Edit Event slideshow thumbnail inputs present with ZERO inline handlers
    assert.ok(html.includes('id="evtSpotlightThumb"'), 'Create Event form must include #evtSpotlightThumb');
    assert.ok(html.includes('id="editEvtSpotlightThumb"'), 'Edit Event form must include #editEvtSpotlightThumb');
    assert.ok(html.includes('id="editEvtSpotlightPreview"'), 'Edit Event form must include #editEvtSpotlightPreview');
    assert.ok(
        html.includes('Shown in the Home Featured &amp; Highlights slideshow. Leave blank to use the Event Poster automatically.'),
        'Slideshow thumbnail field must include clear helper copy'
    );

    const createFieldStart = html.indexOf('id="evtSpotlightThumb"');
    const createFieldSnippet = html.slice(createFieldStart - 120, createFieldStart + 260);
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(createFieldSnippet), false, '#evtSpotlightThumb must have zero inline handlers');

    const editFieldStart = html.indexOf('id="editEvtSpotlightPreview"');
    const editFieldSnippet = html.slice(editFieldStart - 120, editFieldStart + 320);
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(editFieldSnippet), false, '#editEvtSpotlightThumb must have zero inline handlers');

    // Delegated remove button + escapeHtml safety in fog-event-media.js
    assert.ok(mediaJs.includes('data-event-spotlight-remove'), 'fog-event-media.js must use delegated data-event-spotlight-remove button');
    assert.ok(mediaJs.includes('Using Event Poster (default)'), 'Edit Event preview must show poster fallback hint when unset');
    assert.ok(mediaJs.includes('window.FogHomeSpotlight.refresh'), 'fog-event-media.js must refresh FogHomeSpotlight after upload/remove');
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(extractBlock(mediaJs, 'function sanitizeEventSpotlightUrl', 'function isTrackedModalOpen')), false, 'Event spotlight preview HTML must contain ZERO inline handlers');
});
