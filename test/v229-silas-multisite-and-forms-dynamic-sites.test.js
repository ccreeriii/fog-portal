'use strict';

/**
 * FOG Portal v229 — Silas AI v2 Multi-Site & Community Affiliation Analytics +
 * FOG Forms Dynamic Active Sites Option Source + Exact 31 Koinonia Tables &
 * fog-portal-v233 Precache Parity
 * test/v229-silas-multisite-and-forms-dynamic-sites.test.js
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const { Duplex } = require('node:stream');
const test = require('node:test');

const fsp = fs.promises;
const ROOT = path.resolve(__dirname, '..');

const {
    TOOL_LABELS,
    getAuthorizedToolNames,
    executeTool
} = require('../lib/silas-tools');
const { getManilaTodayYmd } = require('../routes/embercare');
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require('../lib/help-faq');

function shiftYmd(ymd, deltaDays) {
    const [y, m, d] = ymd.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d) + deltaDays * 24 * 60 * 60 * 1000);
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function runSql(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function onRun(error) {
            if (error) return reject(error);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function getSql(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => (error ? reject(error) : resolve(row || null)));
    });
}

function allSql(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => (error ? reject(error) : resolve(rows || [])));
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
                location: String(res.getHeader('location') || ''),
                contentType: String(res.getHeader('content-type') || ''),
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
                    resolve({ status: 404, location: '', contentType: '', json: null, text: '' });
                }
            }
        });

        setImmediate(() => {
            if (payloadBuf) req.push(payloadBuf);
            req.push(null);
        });
    });
}

async function createIsolatedApplication() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v229-multisite-forms-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(ROOT, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(ROOT, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'faq'), { recursive: true });

        for (const directory of ['terms', 'privacy']) {
            await fsp.cp(
                path.join(ROOT, 'public', directory),
                path.join(temporaryRoot, 'public', directory),
                { recursive: true }
            );
        }
        await fsp.cp(path.join(ROOT, 'public', 'faq', 'index.html'), path.join(temporaryRoot, 'public', 'faq', 'index.html'));
        await fsp.cp(path.join(ROOT, 'public', 'index.html'), path.join(temporaryRoot, 'public', 'index.html'));
        await fsp.cp(path.join(ROOT, 'public', 'sw.js'), path.join(temporaryRoot, 'public', 'sw.js'));
        await fsp.cp(path.join(ROOT, 'public', 'js', 'silas-ai.js'), path.join(temporaryRoot, 'public', 'js', 'silas-ai.js'));
        await fsp.cp(path.join(ROOT, 'public', 'js', 'fog-forms.js'), path.join(temporaryRoot, 'public', 'js', 'fog-forms.js'));

        const nodeModulesDir = path.join(ROOT, 'node_modules');
        process.env.NODE_PATH = previousNodePath
            ? `${nodeModulesDir}${path.delimiter}${previousNodePath}`
            : nodeModulesDir;
        Module._initPaths();

        const serverSource = await fsp.readFile(path.join(ROOT, 'server.js'), 'utf8');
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

        const isolatedServerPath = path.join(temporaryRoot, 'server.js');
        await fsp.writeFile(isolatedServerPath, isolatedSource);

        application = require(isolatedServerPath);
        await application.ready;

        async function createUserSession({
            name,
            username,
            permissions = [],
            email = null,
            mobile = null,
            affiliation_type = null,
            home_community_name = null,
            home_site_id = null,
            home_site_other = null
        }) {
            const qrCode = `QR-${username.toUpperCase()}-${Math.random().toString(16).slice(2, 6)}`;
            const yRes = await runSql(
                application.db,
                `INSERT INTO youth (
                    name, email, mobile, qr_code,
                    affiliation_type, home_community_name, home_site_id, home_site_other, created_at
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '2026-01-01 10:00:00')`,
                [name, email, mobile, qrCode, affiliation_type, home_community_name, home_site_id, home_site_other]
            );
            const youthId = yRes.lastID;

            const uRes = await runSql(
                application.db,
                `INSERT INTO users (username, password, permissions, youth_id, created_at)
                 VALUES (?, 'hash-placeholder', ?, ?, '2026-01-01 10:00:00')`,
                [username, JSON.stringify(permissions), youthId]
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `v229-${username}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
            application.sessionStore.set(sessionId, {
                userId,
                youthId,
                username,
                createdAt: Date.now(),
                expiresAt: Date.now() + 60 * 60 * 1000
            });
            return {
                youthId,
                userId,
                username,
                name,
                cookie: `koinonia_session=${sessionId}`
            };
        }

        return {
            temporaryRoot,
            app: application.app,
            db: application.db,
            createUserSession,
            request: (pathname, options) => dispatchExpressRequest(application.app, pathname, options),
            async close() {
                if (application && application.db) {
                    await closeDatabase(application.db).catch(() => {});
                }
                if (previousNodePath === undefined) delete process.env.NODE_PATH;
                else process.env.NODE_PATH = previousNodePath;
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
        if (previousNodePath === undefined) delete process.env.NODE_PATH;
        else process.env.NODE_PATH = previousNodePath;
        Module._initPaths();
        await fsp.rm(temporaryRoot, { recursive: true, force: true }).catch(() => {});
        throw error;
    }
}

// =========================================================================
// 1. SILAS AI v2 MULTI-SITE TOOL, RBAC, PII PROTECTION & OFFLINE FALLBACK
// =========================================================================
test('v229 (1): Silas AI v2 Multi-Site Tool, Site-Filtered Turnout/FlameKeep Drift, RBAC, PII Protection & Offline Fallback', async () => {
    const isolated = await createIsolatedApplication();
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
        const todayYmd = getManilaTodayYmd();
        const d50 = shiftYmd(todayYmd, -50);
        const d25 = shiftYmd(todayYmd, -25);
        const d5 = shiftYmd(todayYmd, -5);

        const defaultHub = await getSql(isolated.db, `SELECT id, name FROM sites WHERE is_default_hub = 1`);
        assert.ok(defaultHub && defaultHub.id > 0, 'IEC Convention Center default hub must exist');

        // Create 1 active outreach site + 1 deactivated site
        const tabukRes = await runSql(
            isolated.db,
            `INSERT INTO sites (name, category, area, is_default_hub, is_active, sort_order, created_at, updated_at)
             VALUES ('Tabuk Mission Center', 'outreach_site', 'Tabuk, Kalinga', 0, 1, 20, '2026-01-01 09:00:00', '2026-01-01 09:00:00')`
        );
        const tabukId = tabukRes.lastID;

        const inactiveRes = await runSql(
            isolated.db,
            `INSERT INTO sites (name, category, area, is_default_hub, is_active, sort_order, created_at, updated_at)
             VALUES ('Archived Old Chapel', 'chapel', 'Old District', 0, 0, 99, '2026-01-01 09:00:00', '2026-01-01 09:00:00')`
        );
        const inactiveSiteId = inactiveRes.lastID;

        // Seed RBAC actors
        const aiOnlyUser = await isolated.createUserSession({
            name: 'AI Only Member',
            username: 'v229.ai.only',
            permissions: ['access_ai']
        });
        const traineeUser = await isolated.createUserSession({
            name: 'Facilitator Trainee',
            username: 'v229.trainee',
            permissions: ['access_ai', 'access_facilitator_trainee']
        });
        const facilitatorUser = await isolated.createUserSession({
            name: 'Fire Circle Facilitator',
            username: 'v229.facilitator',
            permissions: ['access_ai', 'access_facilitator_care']
        });
        const eventsLeader = await isolated.createUserSession({
            name: 'Events Leader',
            username: 'v229.events.leader',
            permissions: ['access_ai', 'access_events']
        });
        const shepherdLead = await isolated.createUserSession({
            name: 'Shepherd Lead',
            username: 'v229.shepherd.lead',
            permissions: ['access_ai', 'access_shepherd_lead']
        });

        // Seed community members with distinct sites, affiliations & private contact PII
        const iecFogMember = await isolated.createUserSession({
            name: 'Cebu Regular Member',
            username: 'v229.iec.fog',
            email: 'secret.cebu.fog@test.local',
            mobile: '09170001111',
            affiliation_type: 'fog_member',
            home_site_id: defaultHub.id
        });
        const iecVisitingGuest = await isolated.createUserSession({
            name: 'Cebu Visiting Guest',
            username: 'v229.iec.guest',
            email: 'secret.cebu.guest@test.local',
            mobile: '09170002222',
            affiliation_type: 'guest_other_community',
            home_community_name: 'SFC Cebu',
            home_site_id: defaultHub.id
        });
        const tabukExploring = await isolated.createUserSession({
            name: 'Tabuk Exploring Youth',
            username: 'v229.tabuk.exp',
            email: 'secret.tabuk.exp@test.local',
            mobile: '09170003333',
            affiliation_type: 'exploring',
            home_site_id: tabukId
        });
        const tabukGuest = await isolated.createUserSession({
            name: 'Tabuk Visiting Guest',
            username: 'v229.tabuk.guest',
            email: 'secret.tabuk.guest@test.local',
            mobile: '09170004444',
            affiliation_type: 'guest_other_community',
            home_community_name: 'Kalinga Parish Youth',
            home_site_id: tabukId
        });

        // Seed events at IEC & Tabuk + attendance (making Tabuk exploring & Tabuk guest both 25d absent -> drifting!)
        const iecEvt = await runSql(
            isolated.db,
            `INSERT INTO events (name, event_date, venue, site_id) VALUES ('IEC Worship Night', ?, 'IEC Convention Center', ?)`,
            [d5, defaultHub.id]
        );
        const tabukEvt1 = await runSql(
            isolated.db,
            `INSERT INTO events (name, event_date, venue, site_id) VALUES ('Tabuk Outreach 1', ?, 'Tabuk Mission Center', ?)`,
            [d50, tabukId]
        );
        const tabukEvt2 = await runSql(
            isolated.db,
            `INSERT INTO events (name, event_date, venue, site_id) VALUES ('Tabuk Outreach 2', ?, 'Tabuk Mission Center', ?)`,
            [d25, tabukId]
        );

        // IEC event: 1 fog_member + 1 visiting_guest = 2 arrived (1 core/exploring, 1 visiting guest)
        await runSql(
            isolated.db,
            `INSERT INTO attendance (event_id, youth_id, checked_in_at, is_walkin) VALUES (?, ?, ?, 0), (?, ?, ?, 1)`,
            [iecEvt.lastID, iecFogMember.youthId, `${d5} 18:00:00`, iecEvt.lastID, iecVisitingGuest.youthId, `${d5} 18:05:00`]
        );

        // Tabuk events: both tabukExploring and tabukGuest attended both events (last 25d ago -> drift_14_27)
        for (const yid of [tabukExploring.youthId, tabukGuest.youthId]) {
            await runSql(
                isolated.db,
                `INSERT INTO attendance (event_id, youth_id, checked_in_at, is_walkin) VALUES (?, ?, ?, 0), (?, ?, ?, 0)`,
                [tabukEvt1.lastID, yid, `${d50} 18:00:00`, tabukEvt2.lastID, yid, `${d25} 18:00:00`]
            );
        }

        // 1A. RBAC Gate Verification on get_multisite_community_summary
        assert.ok(TOOL_LABELS.get_multisite_community_summary, 'TOOL_LABELS must register get_multisite_community_summary');

        for (const deniedActor of [
            { actor: aiOnlyUser, perms: ['access_ai'] },
            { actor: traineeUser, perms: ['access_ai', 'access_facilitator_trainee'] },
            { actor: facilitatorUser, perms: ['access_ai', 'access_facilitator_care'] }
        ]) {
            const ctx = {
                db: isolated.db,
                user: { userId: deniedActor.actor.userId, youthId: deniedActor.actor.youthId, permissions: deniedActor.perms },
                hasPerm: p => deniedActor.perms.includes(p),
                isSuperAdmin: false
            };
            assert.equal(getAuthorizedToolNames(ctx).includes('get_multisite_community_summary'), false);
            const denied = await executeTool('get_multisite_community_summary', {}, ctx);
            assert.equal(denied.allowed, false);
            assert.equal(denied.error, 'Forbidden');
        }

        // Authorized leader (access_events) gets accurate per-site & affiliation aggregates with ZERO PII
        const eventsCtx = {
            db: isolated.db,
            user: { userId: eventsLeader.userId, youthId: eventsLeader.youthId, permissions: ['access_ai', 'access_events'] },
            hasPerm: p => ['access_ai', 'access_events'].includes(p),
            isSuperAdmin: false
        };
        assert.ok(getAuthorizedToolNames(eventsCtx).includes('get_multisite_community_summary'));

        const summary = await executeTool('get_multisite_community_summary', {}, eventsCtx);
        assert.equal(summary.allowed, true);
        assert.equal(summary.pii_withheld, true);

        // Active sites registry excludes Archived Old Chapel by default
        assert.equal(summary.sites_registry.length, 2);
        assert.ok(summary.sites_registry.some(s => s.name === 'IEC Convention Center' && s.is_default_hub === true));
        assert.ok(summary.sites_registry.some(s => s.name === 'Tabuk Mission Center'));
        assert.equal(summary.sites_registry.some(s => s.id === inactiveSiteId), false);

        // include_inactive: true surfaces deactivated site cleanly
        const summaryWithInactive = await executeTool('get_multisite_community_summary', { include_inactive: true }, eventsCtx);
        assert.equal(summaryWithInactive.sites_registry.length, 3);
        assert.ok(summaryWithInactive.sites_registry.some(s => s.id === inactiveSiteId && s.is_active === false));

        // Per-site member & affiliation counts
        const iecMembers = summary.members_by_site.find(s => s.site_id === defaultHub.id);
        const tabukMembers = summary.members_by_site.find(s => s.site_id === tabukId);
        assert.equal(iecMembers.fog_member, 1);
        assert.equal(iecMembers.guest_other_community, 1);
        assert.equal(iecMembers.total_members, 2);
        assert.equal(tabukMembers.exploring, 1);
        assert.equal(tabukMembers.guest_other_community, 1);
        assert.equal(tabukMembers.total_members, 2);

        // Per-site event attendance & exact visiting_guests_count vs. core_and_exploring_count
        const iecEvents = summary.events_by_site.find(s => s.site_id === defaultHub.id);
        const tabukEvents = summary.events_by_site.find(s => s.site_id === tabukId);
        assert.equal(iecEvents.events_count, 1);
        assert.equal(iecEvents.total_arrived, 2);
        assert.equal(iecEvents.visiting_guests_count, 1);
        assert.equal(iecEvents.core_and_exploring_count, 1);
        assert.equal(tabukEvents.events_count, 2);
        assert.equal(tabukEvents.total_arrived, 4);
        assert.equal(tabukEvents.visiting_guests_count, 2);
        assert.equal(tabukEvents.core_and_exploring_count, 2);

        // Strict zero-PII verification (even if caller without access_directory requests include_member_sample)
        const noDirSampleAttempt = await executeTool('get_multisite_community_summary', { include_member_sample: true }, eventsCtx);
        assert.equal(noDirSampleAttempt.pii_withheld, true);
        assert.equal(noDirSampleAttempt.member_summary_sample, undefined);
        const serializedSummary = JSON.stringify(noDirSampleAttempt);
        assert.equal(serializedSummary.includes('secret.cebu.fog@test.local'), false);
        assert.equal(serializedSummary.includes('09170001111'), false);
        assert.equal(serializedSummary.includes('secret.tabuk.exp@test.local'), false);
        assert.equal(serializedSummary.includes('09170003333'), false);

        // Site-filtered summary (site_name: 'Tabuk')
        const tabukOnly = await executeTool('get_multisite_community_summary', { site_name: 'Tabuk' }, eventsCtx);
        assert.equal(tabukOnly.sites_registry.length, 1);
        assert.equal(tabukOnly.sites_registry[0].name, 'Tabuk Mission Center');
        assert.equal(tabukOnly.totals.total_events, 2);

        // 1B. Enriched get_event_turnout_stats site filtering + visiting_guests_count
        const tabukTurnout = await executeTool('get_event_turnout_stats', { site_name: 'Tabuk' }, eventsCtx);
        assert.equal(tabukTurnout.allowed, true);
        assert.equal(tabukTurnout.events_count, 2);
        assert.ok(tabukTurnout.events.every(e => e.site_id === tabukId && e.visiting_guests_count === 1 && e.core_and_exploring_count === 1));

        // 1C. Enriched get_embercare_drift_summary: site filter + excludes guest_other_community by default, always includes exploring
        const shepherdCtx = {
            db: isolated.db,
            user: { userId: shepherdLead.userId, youthId: shepherdLead.youthId, permissions: ['access_ai', 'access_shepherd_lead'] },
            hasPerm: p => ['access_ai', 'access_shepherd_lead'].includes(p),
            isSuperAdmin: false
        };
        const tabukDriftDefault = await executeTool('get_embercare_drift_summary', { site_name: 'Tabuk' }, shepherdCtx);
        assert.equal(tabukDriftDefault.allowed, true);
        assert.equal(tabukDriftDefault.include_visiting_guests, false);
        assert.equal(tabukDriftDefault.excluded_visiting_guests_count, 1);
        assert.deepEqual(tabukDriftDefault.drifting_members.map(m => m.name), ['Tabuk Exploring Youth']);
        assert.equal(tabukDriftDefault.drifting_members[0].affiliation_type, 'exploring');

        // Opt-in include_visiting_guests: true includes the Tabuk visiting guest
        const tabukDriftWithGuests = await executeTool(
            'get_embercare_drift_summary',
            { site_id: tabukId, include_visiting_guests: true },
            shepherdCtx
        );
        assert.equal(tabukDriftWithGuests.include_visiting_guests, true);
        assert.deepEqual(
            tabukDriftWithGuests.drifting_members.map(m => m.name).sort(),
            ['Tabuk Exploring Youth', 'Tabuk Visiting Guest']
        );

        // 1D. Offline Silas fallback routes multi-site questions accurately & enforces RBAC
        const offlineChat = await isolated.request('/api/ai/chat', {
            method: 'POST',
            cookie: eventsLeader.cookie,
            body: { message: 'How many visiting guests or exploring members per site?' }
        });
        assert.equal(offlineChat.status, 200);
        assert.equal(offlineChat.json.mode, 'offline_fallback');
        assert.deepEqual(offlineChat.json.tools_called, ['get_multisite_community_summary']);
        assert.ok(offlineChat.json.reply.includes('Multi-Site & Community Affiliation Summary'));
        assert.ok(offlineChat.json.reply.includes('IEC Convention Center'));
        assert.ok(offlineChat.json.reply.includes('Tabuk Mission Center'));
        assert.equal(offlineChat.text.includes('secret.tabuk.exp@test.local'), false);

        const offlineDenied = await isolated.request('/api/ai/chat', {
            method: 'POST',
            cookie: aiOnlyUser.cookie,
            body: { message: 'Show site breakdown' }
        });
        assert.equal(offlineDenied.status, 200);
        assert.equal(offlineDenied.json.mode, 'offline_fallback');
        assert.deepEqual(offlineDenied.json.tools_called, []);
        assert.match(offlineDenied.json.reply, /does not have access/i);

        // 1E. Strict zero private_journals references in lib/silas-tools.js & routes/silas-ai.js + quick-prompt chip in silas-ai.js
        const toolsSrc = await fsp.readFile(path.join(ROOT, 'lib', 'silas-tools.js'), 'utf8');
        const routesSrc = await fsp.readFile(path.join(ROOT, 'routes', 'silas-ai.js'), 'utf8');
        const silasUiSrc = await fsp.readFile(path.join(ROOT, 'public', 'js', 'silas-ai.js'), 'utf8');
        assert.equal(toolsSrc.includes('private_journals'), false, 'lib/silas-tools.js must NEVER reference private_journals');
        assert.equal(routesSrc.includes('private_journals'), false, 'routes/silas-ai.js must NEVER reference private_journals');
        assert.ok(silasUiSrc.includes('📍 Multi-Site & Affiliation Breakdown'), 'silas-ai.js must include Multi-Site quick-prompt chip');
        assert.ok(silasUiSrc.includes("tool: 'get_multisite_community_summary'"), 'Quick-prompt chip must be RBAC-gated to get_multisite_community_summary');
        assert.equal(/EmberCare|Ember Care/.test(silasUiSrc), false, 'silas-ai.js must keep FlameKeep branding');
        assert.equal(/\bon(?:click|submit|change|input)\s*=/i.test(silasUiSrc), false, 'silas-ai.js must have ZERO inline event handlers');
    } finally {
        if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = prevKey;
        await isolated.close();
    }
});

// =========================================================================
// 2. FOG FORMS DYNAMIC active_sites HYDRATION, SUBMISSION & BUILDER UI PROOF
// =========================================================================
test('v229 (2): FOG Forms Dynamic active_sites Hydration (Auth & Public), Strict Validation, allowOther & Admin Builder UI Hooks', async () => {
    const isolated = await createIsolatedApplication();

    try {
        const leader = await isolated.createUserSession({
            name: 'Forms Site Leader',
            username: 'v229.forms.leader',
            permissions: ['access_events', 'edit_entries']
        });

        // Create a FOG Form with a `select` (normalized to dropdown) using optionSource: 'active_sites'
        // plus an optional checkbox field using optionSource: 'active_sites' with allowOther: true
        const createRes = await isolated.request('/api/forms', {
            method: 'POST',
            cookie: leader.cookie,
            body: {
                title: '2027 Multi-Site Gathering RSVP',
                slug: 'multisite-rsvp-2027',
                status: 'active',
                allow_public: true,
                schema: {
                    version: 2,
                    sections: [
                        {
                            id: 'sec_main',
                            title: 'Site Preference',
                            questions: [
                                {
                                    id: 'full_name',
                                    type: 'short_text',
                                    label: 'Full Name',
                                    required: true
                                },
                                {
                                    id: 'preferred_site',
                                    type: 'select',
                                    label: 'Which FOG Site will you attend?',
                                    required: true,
                                    optionSource: 'active_sites'
                                },
                                {
                                    id: 'backup_sites',
                                    type: 'checkbox',
                                    label: 'Backup Sites (Optional)',
                                    required: false,
                                    optionSource: 'active_sites',
                                    allowOther: true
                                }
                            ]
                        }
                    ]
                }
            }
        });
        assert.equal(createRes.status, 201, `Form creation must succeed: ${createRes.text}`);
        const formId = createRes.json.form.id;
        const createdPrefQ = createRes.json.form.schema.sections[0].questions.find(q => q.id === 'preferred_site');
        assert.equal(createdPrefQ.type, 'dropdown', 'select alias must normalize cleanly to dropdown');
        assert.equal(createdPrefQ.optionSource, 'active_sites');

        // Add 1 new active site + 1 deactivated site AFTER form creation to prove live server-side hydration!
        const addActiveRes = await isolated.request('/api/sites', {
            method: 'POST',
            cookie: leader.cookie,
            body: { name: 'Bohol Outreach Hub', category: 'outreach_site', area: 'Tagbilaran, Bohol', sort_order: 15 }
        });
        assert.equal(addActiveRes.status, 201);

        const addInactiveRes = await isolated.request('/api/sites', {
            method: 'POST',
            cookie: leader.cookie,
            body: { name: 'Deactivated Old Hall', category: 'chapel', area: 'Archived Area', sort_order: 50 }
        });
        assert.equal(addInactiveRes.status, 201);
        const deactRes = await isolated.request(`/api/sites/${addInactiveRes.json.site.id}/status`, {
            method: 'PATCH',
            cookie: leader.cookie,
            body: { is_active: 0 }
        });
        assert.equal(deactRes.status, 200);

        // Verify ALL form definition endpoints hydrate live active sites & exclude deactivated sites
        const authListRes = await isolated.request('/api/forms', { cookie: leader.cookie });
        assert.equal(authListRes.status, 200);
        const authListForm = authListRes.json.forms.find(f => f.id === formId);

        const authSingleRes = await isolated.request(`/api/forms/${formId}`, { cookie: leader.cookie });
        assert.equal(authSingleRes.status, 200);

        const publicCanonicalRes = await isolated.request('/api/forms/public/multisite-rsvp-2027');
        assert.equal(publicCanonicalRes.status, 200);

        const publicAliasRes = await isolated.request('/api/public/forms/multisite-rsvp-2027');
        assert.equal(publicAliasRes.status, 200);

        const shortLinkRes = await isolated.request('/form/multisite-rsvp-2027');
        assert.equal(shortLinkRes.status, 302);
        assert.equal(shortLinkRes.location, '/?form=multisite-rsvp-2027');

        for (const [label, formObj] of [
            ['GET /api/forms', authListForm],
            ['GET /api/forms/:id', authSingleRes.json.form],
            ['GET /api/forms/public/:slug', publicCanonicalRes.json.form],
            ['GET /api/public/forms/:slug', publicAliasRes.json.form]
        ]) {
            const prefQ = formObj.schema.sections[0].questions.find(q => q.id === 'preferred_site');
            const backupQ = formObj.schema.sections[0].questions.find(q => q.id === 'backup_sites');
            assert.equal(prefQ.optionSource, 'active_sites', `${label} must preserve optionSource`);
            assert.deepEqual(
                prefQ.options,
                ['IEC Convention Center', 'Bohol Outreach Hub'],
                `${label} preferred_site must dynamically list active sites only in hub/sort order`
            );
            assert.equal(prefQ.options.includes('Deactivated Old Hall'), false, `${label} must exclude inactive site`);
            assert.deepEqual(
                backupQ.options,
                ['IEC Convention Center', 'Bohol Outreach Hub', 'Other'],
                `${label} backup_sites with allowOther must append Other cleanly`
            );
        }

        // Spoofed/invalid site value rejected with 400
        const spoofSubmit = await isolated.request('/api/forms/public/multisite-rsvp-2027/submit', {
            method: 'POST',
            body: {
                answers: {
                    full_name: 'Spoof Tester',
                    preferred_site: 'Evil Spoofed Venue'
                }
            }
        });
        assert.equal(spoofSubmit.status, 400);

        // Deactivated site value rejected with 400
        const inactiveSubmit = await isolated.request('/api/public/forms/multisite-rsvp-2027/submit', {
            method: 'POST',
            body: {
                answers: {
                    full_name: 'Inactive Site Tester',
                    preferred_site: 'Deactivated Old Hall'
                }
            }
        });
        assert.equal(inactiveSubmit.status, 400);

        // Valid active site submission + allowOther choice succeeds cleanly (201)
        const validSubmit = await isolated.request('/api/public/forms/multisite-rsvp-2027/submit', {
            method: 'POST',
            body: {
                answers: {
                    full_name: 'Maria Bohol',
                    preferred_site: 'Bohol Outreach Hub',
                    backup_sites: ['IEC Convention Center', 'Other'],
                    backup_sites__other: 'Panglao Youth Center'
                }
            }
        });
        assert.equal(validSubmit.status, 201);
        assert.equal(validSubmit.json.success, true);

        // Analytics reflects the live active site submission cleanly
        const analyticsRes = await isolated.request(`/api/forms/${formId}/analytics`, { cookie: leader.cookie });
        assert.equal(analyticsRes.status, 200);
        assert.equal(analyticsRes.json.totalResponses, 1);
        const prefAnalytics = analyticsRes.json.questions.find(q => q.id === 'preferred_site');
        const boholOpt = prefAnalytics.options.find(o => o.value === 'Bohol Outreach Hub');
        assert.equal(boholOpt.count, 1);

        // Verify Admin Form Builder UI hooks in public/js/fog-forms.js & portal bootstrap in public/js/app.js
        const fogFormsJs = await fsp.readFile(path.join(ROOT, 'public', 'js', 'fog-forms.js'), 'utf8');
        const appJs = await fsp.readFile(path.join(ROOT, 'public', 'js', 'app.js'), 'utf8');
        assert.ok(fogFormsJs.includes('data-fb-prop="optionSource"'), 'fog-forms.js must render delegated Option Source selector');
        assert.ok(fogFormsJs.includes('📍 Dynamic: Active FOG Sites'), 'fog-forms.js must include Dynamic Active FOG Sites option');
        assert.ok(fogFormsJs.includes('Automatically pulls all active venues from the Sites Registry'), 'fog-forms.js must show live preview note');
        assert.ok(fogFormsJs.includes('function escapeHtml('), 'fog-forms.js must use escapeHtml()');
        assert.equal(/\bon(?:click|input|change|submit)\s*=/i.test(fogFormsJs), false, 'fog-forms.js must have ZERO inline handlers');
        assert.ok(appJs.includes('window.FogForms.openFormRunner'), 'app.js must bootstrap FogForms runner for /?form=:slug');
    } finally {
        await isolated.close();
    }
});

// =========================================================================
// 3. PARITY, FAQ SYNC, v189 CSS GUARDRAIL & EXACT 31 KOINONIA TABLES PROOF
// =========================================================================
test('v229 (3): fog-portal-v233 Parity, FAQ Sync, Zero Stale ?v=228 Refs, v189 CSS Guardrail & Exact 31 Koinonia Tables', async () => {
    const isolated = await createIsolatedApplication();
    try {
        // Exact 31 koinonia_* SQLite tables (ZERO new tables!)
        const koinoniaTables = await allSql(
            isolated.db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC`
        );
        assert.equal(koinoniaTables.length, 31, `Expected exact 31 koinonia_* tables, found ${koinoniaTables.length}`);
    } finally {
        await isolated.close();
    }

    const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const playHtml = fs.readFileSync(path.join(ROOT, 'public', 'play.html'), 'utf8');
    const playJoinHtml = fs.readFileSync(path.join(ROOT, 'public', 'play-join.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'index.html'), 'utf8');
    const faqJs = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'faq.js'), 'utf8');
    const ehCss = fs.readFileSync(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8');

    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v233';"), 'public/sw.js must use fog-portal-v233');
    assert.equal(sw.includes('?v=228'), false, 'public/sw.js must have zero stale ?v=228 refs');
    assert.equal(indexHtml.includes('?v=228'), false, 'public/index.html must have zero stale ?v=228 refs');
    assert.equal(playHtml.includes('?v=228'), false, 'public/play.html must have zero stale ?v=228 refs');
    assert.equal(playJoinHtml.includes('?v=228'), false, 'public/play-join.html must have zero stale ?v=228 refs');

    const jsDir = path.join(ROOT, 'public', 'js');
    for (const fileName of fs.readdirSync(jsDir).filter(n => n.endsWith('.js'))) {
        const src = fs.readFileSync(path.join(jsDir, fileName), 'utf8');
        assert.equal(src.includes('?v=228'), false, `public/js/${fileName} must have zero stale ?v=228 refs`);
    }

    assert.equal(FAQ_ASSET_VERSION, '233', 'FAQ_ASSET_VERSION must be 229');
    assert.ok(faqJs.includes('?v=233'), 'public/faq/faq.js must reference ?v=233');
    assert.ok(faqHtml.includes('Synced · v233'), 'public/faq/index.html must show Synced · v233');
    assert.ok(faqHtml.includes('Dynamic Active FOG Sites'), 'FAQ must document FOG Forms Dynamic Active Sites');
    assert.ok(faqHtml.includes('Multi-Site &amp; Community Affiliation'), 'FAQ must document Silas AI v2 Multi-Site Analytics');
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must match renderFaqPageHtml() byte-for-byte');

    // v189 CSS guardrail intact
    const landIdx = ehCss.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0, 'ember-haven-3d.css must contain landscape media query');
    assert.equal(
        ehCss.slice(landIdx).includes('margin-left: auto'),
        false,
        'v189 CSS guardrail: zero margin-left: auto after landscape media query'
    );
});
