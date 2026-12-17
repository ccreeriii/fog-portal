'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const { Duplex } = require('node:stream');
const test = require('node:test');

const fsp = fs.promises;
const repositoryRoot = path.resolve(__dirname, '..');

const { decryptOutboxPayload } = require('../lib/email-security');
const {
    FAQ_ASSET_VERSION,
    FAQ_AUDIENCE_TABS,
    FAQ_SECTIONS,
    escapeHtml,
    getFaqSectionsForAccess,
    renderFaqPageHtml
} = require('../lib/help-faq');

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
                vary: String(res.getHeader('vary') || ''),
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
                    resolve({ status: 404, contentType: '', nosniff: '', cacheControl: '', vary: '', json: null, text: '' });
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
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-post-sprint4-faq-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;
    const savedEnv = {
        KOINONIA_PUBLIC_ORIGIN: process.env.KOINONIA_PUBLIC_ORIGIN,
        EMAIL_OUTBOX_ENCRYPTION_KEY: process.env.EMAIL_OUTBOX_ENCRYPTION_KEY
    };
    const encryptionKey = crypto.randomBytes(32).toString('base64url');
    const transportCalls = [];

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'faq'), { recursive: true });

        await fsp.cp(
            path.join(repositoryRoot, 'public', 'css', 'fog-faq.css'),
            path.join(temporaryRoot, 'public', 'css', 'fog-faq.css')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'js', 'fog-faq.js'),
            path.join(temporaryRoot, 'public', 'js', 'fog-faq.js')
        );
        await fsp.cp(
            path.join(repositoryRoot, 'public', 'faq'),
            path.join(temporaryRoot, 'public', 'faq'),
            { recursive: true }
        );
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

        // Offline stub for email transport (zero external network calls)
        global.__fogFaqTestTransport = {
            async send(message) {
                transportCalls.push(message);
                return { providerMessageId: 'offline-faq-test-id' };
            }
        };
        await fsp.writeFile(
            path.join(temporaryRoot, 'lib', 'email-transport.js'),
            "'use strict';\nmodule.exports = { createEmailTransportFromEnv() { return global.__fogFaqTestTransport; } };\n",
            'utf8'
        );

        process.env.KOINONIA_PUBLIC_ORIGIN = 'https://staging.fogmin.site';
        process.env.EMAIL_OUTBOX_ENCRYPTION_KEY = encryptionKey;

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

        async function createUserSession({
            name,
            username,
            permissions = [],
            email = null
        }) {
            const qrCode = `QR-${username.toUpperCase()}-${Math.random().toString(16).slice(2, 6)}`;
            const yRes = await run(
                application.db,
                `INSERT INTO youth (name, email, qr_code, created_at)
                 VALUES (?, ?, ?, ?)`,
                [name, email, qrCode, '2026-01-01 10:00:00']
            );
            const youthId = yRes.lastID;

            const uRes = await run(
                application.db,
                `INSERT INTO users (username, password, permissions, youth_id, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                [username, 'hash-placeholder', JSON.stringify(permissions), youthId, '2026-01-01 10:00:00']
            );
            const userId = uRes.lastID;

            await application.legalAcceptanceStore.acceptCurrentPolicies({
                userId,
                accepted: true
            });

            const sessionId = `sess-faq-${username}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
            application.sessionStore.set(sessionId, {
                userId,
                youthId,
                username,
                createdAt: Date.now(),
                expiresAt: Date.now() + 60 * 60 * 1000
            });

            return {
                userId,
                youthId,
                username,
                name,
                cookie: `koinonia_session=${sessionId}`
            };
        }

        return {
            app: application.app,
            db: application.db,
            encryptionKey,
            transportCalls,
            createUserSession,
            request: (pathname, options) => dispatchExpressRequest(application.app, pathname, options),
            async close() {
                if (application && application.db) {
                    await closeDatabase(application.db).catch(() => {});
                }
                for (const key of Object.keys(require.cache)) {
                    if (key.startsWith(temporaryRoot)) {
                        delete require.cache[key];
                    }
                }
                delete global.__fogFaqTestTransport;
                for (const [k, v] of Object.entries(savedEnv)) {
                    if (v === undefined) delete process.env[k];
                    else process.env[k] = v;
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
        delete global.__fogFaqTestTransport;
        for (const [k, v] of Object.entries(savedEnv)) {
            if (v === undefined) delete process.env[k];
            else process.env[k] = v;
        }
        if (previousNodePath === undefined) delete process.env.NODE_PATH;
        else process.env.NODE_PATH = previousNodePath;
        Module._initPaths();
        await fsp.rm(temporaryRoot, { recursive: true, force: true }).catch(() => {});
        throw error;
    }
}

test('Post-Sprint 4 FAQ (1): GET /faq/ and /faq return HTTP 200 HTML with all Sprints 1–4 workflows and zero stale legacy guidance', async () => {
    const isolated = await createIsolatedApplication();
    try {
        for (const endpoint of ['/faq/', '/faq']) {
            const res = await isolated.request(endpoint);
            assert.equal(res.status, 200, `${endpoint} must return HTTP 200`);
            assert.match(res.contentType, /text\/html/i, `${endpoint} must return text/html`);
            assert.equal(res.nosniff, 'nosniff');
            assert.match(res.cacheControl, /no-store/i);

            const requiredWorkflows = [
                'Quick-Login Pass',
                '4-Digit',
                '365-Day Persistent Session',
                'FOG Forms',
                'EmberCare',
                'Easy Event Roles',
                'FOG Equip',
                'Silas AI',
                '3.5 Flash-Lite',
                '4 Hydrogen',
                'Facilitator Hub',
                'Cover Board',
                '13-ministry',
                '2027-facilitator-signup',
                'Offline Safe Mode',
                '← Back to Portal'
            ];
            for (const phrase of requiredWorkflows) {
                assert.ok(
                    res.text.includes(phrase),
                    `${endpoint} HTML must include updated workflow phrase: ${phrase}`
                );
            }

            // Deep-link section anchors
            for (const hashId of ['quick-pass', 'events-attendance', 'calendar-bookings', 'fog-forms', 'event-roles', 'embercare', 'fog-equip', 'silas-ai', 'facilitator-hub', 'daily-growth']) {
                assert.ok(
                    res.text.includes(`id="${hashId}"`),
                    `${endpoint} HTML must include deep-link section anchor #${hashId}`
                );
            }

            // Zero stale legacy password-first / account-claim-only guidance
            assert.doesNotMatch(
                res.text,
                /What is Account Claim\?|Account Claim helps an existing FOG member|Tap “Forgot password\?” on the Sign In page/i,
                `${endpoint} must not contain stale legacy account-claim-only or password-first onboarding copy`
            );

            // Zero internal secrets, env var names, or private server paths
            assert.doesNotMatch(
                res.text,
                /GEMINI_API_KEY|EMAIL_OUTBOX_ENCRYPTION_KEY|RESEND_API_KEY|celsocreeriii|\/home\/|D:\\Projects/i,
                `${endpoint} must never leak internal env var names, credentials, or server paths`
            );

            // Signed-out visitor sees "Sign in to message Support" prompt instead of active 401 CTA
            assert.ok(res.text.includes('data-faq-authenticated="false"'));
            assert.ok(res.text.includes('Sign in to message Support'));
            assert.match(res.text, /id="faqSupportAuthed"[^>]*hidden/);
            assert.doesNotMatch(res.text, /id="faqSupportGuest"[^>]*hidden/);
        }

        // Signed-in visitor gets authenticated Contact Support controls
        const member = await isolated.createUserSession({
            name: 'FAQ Signed Member',
            username: 'faq.signed.member',
            email: 'faq.member@example.test',
            permissions: []
        });
        const authedRes = await isolated.request('/faq/', { cookie: member.cookie });
        assert.equal(authedRes.status, 200);
        assert.ok(authedRes.text.includes('data-faq-authenticated="true"'));
        assert.doesNotMatch(authedRes.text, /id="faqSupportAuthed"[^>]*hidden/);
        assert.match(authedRes.text, /id="faqSupportGuest"[^>]*hidden/);

        // JSON API endpoint returns structured sections + audiences
        const apiRes = await isolated.request('/api/help/faq', { cookie: member.cookie });
        assert.equal(apiRes.status, 200);
        assert.equal(apiRes.json.success, true);
        assert.equal(apiRes.json.authenticated, true);
        assert.equal(apiRes.json.sections.length, 10);
        assert.deepEqual(
            apiRes.json.audiences.map(a => a.id),
            ['all', 'members', 'facilitators', 'leaders']
        );
    } finally {
        await isolated.close();
    }
});

test('Post-Sprint 4 FAQ (2): Structured data has 4 audience scopes, live search, delegated data-faq-* handlers, zero inline handlers & escapeHtml() XSS safety', async () => {
    assert.deepEqual(
        FAQ_AUDIENCE_TABS.map(tab => tab.id),
        ['all', 'members', 'facilitators', 'leaders']
    );
    assert.equal(FAQ_SECTIONS.length, 10);

    for (const audience of ['all', 'members', 'facilitators', 'leaders']) {
        const filtered = getFaqSectionsForAccess({ audience });
        assert.ok(filtered.length > 0, `Audience "${audience}" must return matching FAQ sections`);
    }

    // Verify server-side escapeHtml() neutralizes XSS payloads completely
    const xssPayload = '<script>alert("xss")</script><img src=x onerror=alert(1)>';
    const escapedServer = escapeHtml(xssPayload);
    assert.ok(!escapedServer.includes('<script>'));
    assert.ok(!escapedServer.includes('<img'));
    assert.ok(escapedServer.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'));

    // Verify rendered HTML uses escapeHtml even when synthetic XSS strings are injected
    const syntheticHtml = renderFaqPageHtml({
        authenticated: true,
        sections: [
            {
                id: 'xss-check',
                audience: 'public',
                primaryAudience: 'members',
                audiences: ['members'],
                icon: '🛡️',
                shortLabel: 'XSS Check',
                badge: 'Safe',
                title: `Title ${xssPayload}`,
                summary: `Summary ${xssPayload}`,
                items: [
                    {
                        id: 'xss-item',
                        audiences: ['members'],
                        question: `Question ${xssPayload}`,
                        answer: `Answer ${xssPayload}`,
                        steps: [`Step ${xssPayload}`],
                        keywords: xssPayload
                    }
                ]
            }
        ]
    });
    assert.ok(!syntheticHtml.includes('<script>alert('), 'Rendered FAQ HTML must never contain unescaped <script>');
    assert.ok(syntheticHtml.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'));

    // Verify full rendered HTML + client JS adhere to delegated data-faq-* & zero inline handlers
    const fullHtml = renderFaqPageHtml({ authenticated: true });
    const faqJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-faq.js'), 'utf8');
    const faqCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-faq.css'), 'utf8');

    for (const audience of ['all', 'members', 'facilitators', 'leaders']) {
        assert.ok(fullHtml.includes(`data-faq-audience="${audience}"`), `HTML must include audience tab: ${audience}`);
    }
    assert.ok(fullHtml.includes('id="faqSearch"'), 'HTML must include live search input');
    assert.ok(fullHtml.includes('id="faqMatchCount"'), 'HTML must include live match counter');
    assert.ok(fullHtml.includes('data-faq-action="clear-search"'), 'HTML must include search clear button');
    assert.ok(fullHtml.includes('data-faq-action="toggle-expand-all"'), 'HTML must include Expand/Collapse All toggle');
    assert.ok(fullHtml.includes('data-faq-input="search"'), 'HTML must wire delegated search input');
    assert.ok(fullHtml.includes('data-faq-form="support"'), 'HTML must wire delegated support form');
    assert.ok(fullHtml.includes('data-faq-toggle='), 'HTML must wire delegated accordion toggles');
    assert.ok(fullHtml.includes('data-faq-jump='), 'HTML must wire delegated category jump pills');

    // ZERO raw inline onclick/oninput/onsubmit/onchange in HTML or JS
    const inlineEventPattern = /\bon(?:click|input|submit|change)\s*=/i;
    assert.ok(!inlineEventPattern.test(fullHtml), 'Rendered /faq/ HTML must have ZERO inline event handlers');
    assert.ok(!inlineEventPattern.test(faqJs), 'public/js/fog-faq.js must have ZERO inline event handlers');
    assert.ok(!/\binnerHTML\b/.test(faqJs), 'public/js/fog-faq.js must not use innerHTML');
    assert.ok(!/\b(?:localStorage|sessionStorage|indexedDB|caches)\b/.test(faqJs), 'public/js/fog-faq.js must not persist FAQ/support data in browser storage');

    // Verify client escapeHtml() implementation works
    assert.ok(faqJs.includes('function escapeHtml('), 'public/js/fog-faq.js must define escapeHtml()');
    const escapeMatch = faqJs.match(/function escapeHtml\(value\)\s*\{[\s\S]*?\n\s*\}/);
    assert.ok(escapeMatch, 'Must locate client escapeHtml() implementation');
    const clientEscape = new Function(`${escapeMatch[0]}; return escapeHtml;`)();
    assert.equal(clientEscape('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');

    // Verify scroll-safe modal CSS standard (v129)
    assert.ok(faqCss.includes('height: 92dvh;'), 'fog-faq.css must enforce height: 92dvh on modal dialog');
    assert.ok(faqCss.includes('min-height: 0;'), 'fog-faq.css must enforce min-height: 0 on modal scroll body');
    assert.ok(faqCss.includes('-webkit-overflow-scrolling: touch;'), 'fog-faq.css must include touch momentum scrolling');
    assert.ok(faqCss.includes('overscroll-behavior: contain;'), 'fog-faq.css must include overscroll-behavior: contain');
    assert.ok(faqCss.includes('touch-action: pan-y;'), 'fog-faq.css must include touch-action: pan-y');
});

test('Post-Sprint 4 FAQ (3): Wave 1 Contact Support security contract (401 unauthenticated, server-derived actor, XSS escaping, input validation)', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const validPayload = {
            name: 'Guest <script>alert(1)</script>',
            email: 'member.support@example.test',
            category: 'Technical Problem',
            message: 'Testing Contact Support with <script>alert("support-xss")</script> payload safely.',
            youth_id: 999999,
            user_id: 999999,
            username: 'FORGED-ACTOR',
            permissions: ['access_permissions'],
            recipient: 'attacker@evil.test',
            subject: 'Forged Subject',
            html: '<b>Forged HTML</b>'
        };

        // 1. Unauthenticated POST MUST return 401 and enqueue nothing
        const unauthRes = await isolated.request('/api/help/contact-support', {
            method: 'POST',
            body: validPayload
        });
        assert.equal(unauthRes.status, 401, 'Unauthenticated POST /api/help/contact-support must return 401');
        const unauthRows = await all(isolated.db, "SELECT * FROM email_outbox WHERE message_type = 'support_request'");
        assert.equal(unauthRows.length, 0, 'Unauthenticated support request must not write to email_outbox');

        // 2. Authenticated POST succeeds with server-derived actor identity and strict XSS escaping
        const member = await isolated.createUserSession({
            name: 'Canonical Support User',
            username: 'CANONICAL-FAQ-USER',
            email: 'canonical.faq@example.test',
            permissions: []
        });

        const authedRes = await isolated.request('/api/help/contact-support', {
            method: 'POST',
            cookie: member.cookie,
            body: validPayload
        });
        assert.equal(authedRes.status, 202, 'Authenticated POST /api/help/contact-support must return 202');
        assert.equal(authedRes.json.success, true);
        assert.match(authedRes.cacheControl, /no-store/i);
        assert.equal(authedRes.vary, 'Cookie');
        assert.doesNotMatch(JSON.stringify(authedRes.json), /EMAIL_OUTBOX|support@fogmin\.site|celsocreeriii/i);

        const row = await get(
            isolated.db,
            "SELECT * FROM email_outbox WHERE message_type = 'support_request' ORDER BY id DESC LIMIT 1"
        );
        assert.ok(row, 'Authenticated support message must be queued in encrypted email_outbox');
        assert.equal(row.recipient, 'support@fogmin.site');
        assert.equal(JSON.stringify(row).includes('support-xss'), false, 'Outbox row must be encrypted at rest');

        const decrypted = decryptOutboxPayload({
            version: row.encryption_version,
            ciphertext: row.payload_ciphertext,
            iv: row.payload_iv,
            tag: row.payload_tag
        }, isolated.encryptionKey);

        assert.equal(decrypted.subject, '[FOG Portal Support] Technical Problem');
        assert.match(decrypted.text, /Authenticated: Yes/);
        assert.match(decrypted.text, new RegExp(`Member ID: ${member.youthId}`));
        assert.match(decrypted.text, /Canonical Sign-in ID: CANONICAL-FAQ-USER/);
        assert.doesNotMatch(decrypted.text, /999999|FORGED-ACTOR|attacker@evil\.test|Forged Subject/);
        assert.match(decrypted.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
        assert.match(decrypted.html, /&lt;script&gt;alert\(&quot;support-xss&quot;\)&lt;\/script&gt;/);
        assert.doesNotMatch(decrypted.html, /<script>|<b>Forged HTML<\/b>/);

        // 3. Invalid payload returns 400
        const badRes = await isolated.request('/api/help/contact-support', {
            method: 'POST',
            cookie: member.cookie,
            body: {
                name: 'Ok Name',
                email: 'ok@example.test',
                category: 'Invalid Category\r\nBcc: attacker@evil.test',
                message: 'Short'
            }
        });
        assert.equal(badRes.status, 400);
        assert.equal(badRes.json.success, false);
    } finally {
        await isolated.close();
    }
});

test('Post-Sprint 4 FAQ (4): fog-portal-v151 cache-busting and FAQ static assets return HTTP 200', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const cssPath = `/css/fog-faq.css?v=${FAQ_ASSET_VERSION}`;
        const jsPath = `/js/fog-faq.js?v=${FAQ_ASSET_VERSION}`;

        const cssRes = await isolated.request(cssPath);
        assert.equal(cssRes.status, 200, `${cssPath} must return HTTP 200`);
        assert.match(cssRes.contentType, /text\/css/i);

        const jsRes = await isolated.request(jsPath);
        assert.equal(jsRes.status, 200, `${jsPath} must return HTTP 200`);
        assert.match(jsRes.contentType, /javascript/i);

        const swRes = await isolated.request('/sw.js');
        assert.equal(swRes.status, 200);
        assert.ok(swRes.text.includes("CACHE_NAME = 'fog-portal-v151'"), 'sw.js must bump CACHE_NAME to fog-portal-v151');
        assert.ok(swRes.text.includes(cssPath), `sw.js must precache ${cssPath}`);
        assert.ok(swRes.text.includes(jsPath), `sw.js must precache ${jsPath}`);

        const indexHtml = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
        assert.ok(indexHtml.includes('fog_sw_reloaded_v151'), 'public/index.html must bump reload guard to fog_sw_reloaded_v151');
    } finally {
        await isolated.close();
    }
});
