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

const {
    FAQ_ASSET_VERSION,
    FAQ_SECTIONS,
    escapeHtml,
    renderFaqPageHtml
} = require('../lib/help-faq');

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
                json,
                text
            });
        };

        res.write = (chunk, encoding, cb) => {
            if (chunk) bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
            return originalWrite(chunk, encoding, cb);
        };
        res.end = (chunk, encoding, cb) => {
            if (chunk && typeof chunk !== 'function') {
                bodyBuffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
            }
            const out = originalEnd(chunk, encoding, cb);
            finishResponse();
            return out;
        };

        res.once('finish', finishResponse);
        res.once('error', err => {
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
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v157-nav-profile-faq-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(repositoryRoot, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(repositoryRoot, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'css'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'js'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public', 'faq'), { recursive: true });

        const staticCopies = [
            ['public', 'index.html'],
            ['public', 'sw.js'],
            ['public', 'css', 'styles.css'],
            ['public', 'css', 'fog-theme-unified.css'],
            ['public', 'css', 'fog-profile.css'],
            ['public', 'css', 'fog-faq.css'],
            ['public', 'js', 'app.js'],
            ['public', 'js', 'fog-pass.js'],
            ['public', 'js', 'fog-profile-forms.js'],
            ['public', 'js', 'fog-faq.js'],
            ['public', 'js', 'postlaunch-hotfix.js'],
            ['public', 'js', 'birthday-blessings-ui.js'],
            ['public', 'faq', 'index.html'],
            ['public', 'faq', 'faq.js']
        ];
        for (const parts of staticCopies) {
            await fsp.cp(path.join(repositoryRoot, ...parts), path.join(temporaryRoot, ...parts));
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
        await fsp.rm(temporaryRoot, {
            recursive: true,
            force: true,
            maxRetries: 5,
            retryDelay: 100
        }).catch(() => {});
        throw error;
    }
}

test('v157 (1): Curved-screen-safe bottom navigation removes Journal icon, enforces safe-area side padding, and preserves Sidebar/Growth Journal access', async () => {
    const [indexHtml, appJs, hotfixJs, stylesCss, unifiedCss] = await Promise.all([
        fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'postlaunch-hotfix.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'styles.css'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-theme-unified.css'), 'utf8')
    ]);

    // 1. Canonical bottom-nav item list in postlaunch-hotfix.js has 7 items & excludes Journal
    const navItemsMatch = hotfixJs.match(/const navItems = Object\.freeze\(\[([\s\S]*?)\]\);/);
    assert.ok(navItemsMatch, 'postlaunch-hotfix.js must define canonical navItems');
    const navItemsBlock = navItemsMatch[1];
    assert.equal(navItemsBlock.includes("'journal'"), false, 'Canonical bottom nav must NOT include journal button');
    assert.equal(navItemsBlock.includes('Journal'), false, 'Canonical bottom nav must NOT include Journal label');
    for (const dest of ["'home'", "'growth'", "'prayer'", "'groups'", "'events'", "'arcade'", "'menu'"]) {
        assert.ok(navItemsBlock.includes(dest), `Canonical bottom nav must preserve ${dest}`);
    }

    // 2. Zero Journal buttons or margin-left: auto hacks on .bottom-nav-btn in app.js
    assert.equal(
        /bottom-nav-btn[^>]*>.*Journal/i.test(appJs),
        false,
        'app.js must remove Journal icon button from all bottom-nav variants'
    );
    assert.equal(
        /bottom-nav-btn[^>]*margin-left:\s*auto/i.test(appJs),
        false,
        'app.js must remove margin-left: auto hacks from bottom-nav buttons'
    );

    // 3. Private Journal remains accessible via Sidebar Menu (delegated) AND Spiritual Growth
    assert.ok(
        appJs.includes('id="navBtnPrivateJournal"') && appJs.includes('data-sidebar-action="open-private-journal"'),
        'Sidebar menu must provide delegated Private Journal entry'
    );
    assert.ok(
        hotfixJs.includes('data-sidebar-action="open-private-journal"') && hotfixJs.includes("navigateBottom('journal')"),
        'postlaunch-hotfix.js must handle delegated Sidebar Private Journal navigation'
    );
    assert.ok(indexHtml.includes('id="growthSubJournal"'), 'Private Journal tab inside Spiritual Growth must remain intact');
    assert.ok(indexHtml.includes("switchGrowthSubTab('Journal')"), 'Spiritual Growth Reflect button to Private Journal must remain intact');

    // 4. Curved-screen safe-area horizontal insets (>= 16px fallback), balanced flex sizing & crisp icon scale
    for (const [label, css] of [
        ['index.html', indexHtml],
        ['styles.css', stylesCss],
        ['fog-theme-unified.css', unifiedCss]
    ]) {
        assert.match(
            css,
            /padding-left:\s*max\((?:1[6-9]|[2-9]\d)px,\s*env\(safe-area-inset-left\)\)/,
            `${label} must enforce >= 16px safe-area-inset-left padding on .bottom-nav`
        );
        assert.match(
            css,
            /padding-right:\s*max\((?:1[6-9]|[2-9]\d)px,\s*env\(safe-area-inset-right\)\)/,
            `${label} must enforce >= 16px safe-area-inset-right padding on .bottom-nav`
        );
        assert.ok(css.includes('flex: 1 1 0;'), `${label} must distribute bottom-nav buttons evenly with flex: 1 1 0`);
        assert.ok(css.includes('min-height: 48px;'), `${label} must ensure 44px+ tap target height on bottom-nav buttons`);
    }
    assert.match(unifiedCss, /font-size:\s*1\.(?:3[5-9]|4\d?|5)rem;/, 'fog-theme-unified.css must scale bottom-nav icons to 1.35rem–1.5rem');
    assert.ok(unifiedCss.includes('border-top: 1px solid #EAE3DA;'), 'Bottom nav must use warm minimalist #EAE3DA top hairline');
});

test('v157 (2): Profile Page (#profileTab) enforces exact vertical section hierarchy in HTML and runtime JS', async () => {
    const [indexHtml, appJs, passJs, profileFormsJs, birthdayJs] = await Promise.all([
        fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-pass.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-profile-forms.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'birthday-blessings-ui.js'), 'utf8')
    ]);

    const profileStart = indexHtml.indexOf('<div id="profileTab"');
    const profileEnd = indexHtml.indexOf('<div id="inboxTab"', profileStart);
    assert.ok(profileStart >= 0 && profileEnd > profileStart, '#profileTab section must exist');
    const profileSlice = indexHtml.slice(profileStart, profileEnd);

    // Exact static DOM order in #profileTab
    const markers = [
        ['Profile Hero', 'class="card profile-header-card fp-hero-card"'],
        ['Personal Details', 'id="myPersonalDetailsCard"'],
        ['Edit Profile Details', 'id="myEditProfileCard"'],
        ['Roles/Participation/Schedule Tabs', 'id="myProfileActivityTabs"'],
        ['Roles Panel', 'id="myProfileTabRoles"'],
        ['Schedule Panel', 'id="myProfileTabSchedule"'],
        ['Participation Panel', 'id="myProfileTabAttendance"'],
        ['Forms Responded', 'id="myFormsRespondedCard"'],
        ['Legal & Privacy Accordion', 'id="myLegalPrivacySection"'],
        ['Notification Preferences Accordion', 'id="notificationPreferencesCard"'],
        ['Admin Settings Container', 'id="adminSettingsCard"'],
        ['Global Brand Settings Accordion', 'id="globalBrandSettingsAccordion"'],
        ['Premium Portal Branding Accordion', 'id="premiumBannerManager"'],
        ['Featured Games Accordion', 'id="featuredGamesAccordion"'],
        ['System Backups Accordion', 'id="adminBackupCard"']
    ];

    let prevIdx = -1;
    let prevLabel = '';
    for (const [label, needle] of markers) {
        const idx = profileSlice.indexOf(needle);
        assert.ok(idx >= 0, `#profileTab must contain ${label} (${needle})`);
        assert.ok(idx > prevIdx, `#profileTab hierarchy violation: ${label} must appear after ${prevLabel}`);
        prevIdx = idx;
        prevLabel = label;
    }

    // Dynamic Section 2 (Quick-Login Pass) mounts right after Hero
    assert.ok(
        passJs.includes("headerCard.insertAdjacentElement('afterend', card)"),
        'fog-pass.js must insert #fogQuickLoginPassCard immediately after .profile-header-card'
    );

    // Dynamic Birthday Blessings mounts right after Legal & Privacy (now below Forms Responded)
    assert.ok(
        birthdayJs.includes("legal.insertAdjacentElement(") && birthdayJs.includes("'afterend'"),
        'birthday-blessings-ui.js must mount #birthdayProfilePreferences immediately after #myLegalPrivacySection'
    );

    // Runtime order guard in populateProfileTab & FogProfileForms
    assert.ok(
        appJs.includes('FogProfileForms.ensureProfileSectionOrder'),
        'populateProfileTab must invoke FogProfileForms.ensureProfileSectionOrder()'
    );
    assert.ok(
        profileFormsJs.includes('function ensureProfileSectionOrder()'),
        'fog-profile-forms.js must define ensureProfileSectionOrder()'
    );
});

test('v157 (3): All lower Profile sections are closed-by-default collapsible accordions with delegated toggle, zero inline handlers & preserved admin guards', async () => {
    const [indexHtml, profileFormsJs, birthdayJs, profileCss, v10Js] = await Promise.all([
        fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-profile-forms.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'birthday-blessings-ui.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-profile.css'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'v10-expansion.js'), 'utf8')
    ]);

    const profileStart = indexHtml.indexOf('<div id="profileTab"');
    const profileEnd = indexHtml.indexOf('<div id="inboxTab"', profileStart);
    const profileSlice = indexHtml.slice(profileStart, profileEnd);

    const staticAccordions = [
        ['legal-privacy', 'fogProfileAccPanelLegalPrivacy', 'Legal &amp; Privacy'],
        ['notification-preferences', 'fogProfileAccPanelNotifications', 'Notification Preferences'],
        ['global-brand-settings', 'fogProfileAccPanelGlobalBrand', 'Global Brand Settings'],
        ['premium-portal-branding', 'fogProfileAccPanelPremiumBranding', 'Premium Portal Branding'],
        ['featured-games-control', 'fogProfileAccPanelFeaturedGames', 'Featured Games Control'],
        ['system-backups', 'fogProfileAccPanelSystemBackups', 'System Backups &amp; Restore']
    ];

    for (const [key, panelId, titleText] of staticAccordions) {
        const btnRe = new RegExp(
            `<button[^>]*class="fog-profile-accordion-btn"[^>]*data-profile-accordion-toggle="${key}"[^>]*aria-expanded="false"[^>]*aria-controls="${panelId}"[^>]*>[\\s\\S]*?${titleText}[\\s\\S]*?<\\/button>`
        );
        const btnMatch = profileSlice.match(btnRe);
        assert.ok(btnMatch, `Accordion button for ${key} must default to aria-expanded="false" and control ${panelId}`);
        assert.equal(/\bonclick\s*=/i.test(btnMatch[0]), false, `Accordion button ${key} must have ZERO inline onclick`);

        const panelRe = new RegExp(`<div\\s+id="${panelId}"\\s+class="fog-profile-accordion-body"\\s+hidden>`);
        assert.match(profileSlice, panelRe, `Accordion panel ${panelId} must start collapsed with hidden attribute`);
    }

    // Birthday Blessings dynamic accordion contract
    assert.ok(birthdayJs.includes('birthday-profile-section fog-profile-accordion'), 'Birthday Blessings must use .fog-profile-accordion');
    assert.ok(birthdayJs.includes("'data-profile-accordion-toggle'") && birthdayJs.includes("'birthday-blessings'"), 'Birthday Blessings must wire delegated accordion toggle');
    assert.ok(birthdayJs.includes("'aria-expanded'") && birthdayJs.includes("'false'"), 'Birthday Blessings must start collapsed');
    assert.ok(birthdayJs.includes("'fogProfileAccPanelBirthdayBlessings'") && birthdayJs.includes('panel.hidden ='), 'Birthday Blessings panel must start hidden');
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(birthdayJs), false, 'birthday-blessings-ui.js must have zero inline handlers');

    // Admin visibility guards remain strictly enforced (non-admins never see Global Brand Settings, Premium Portal Branding, or System Backups)
    assert.match(profileSlice, /id="adminSettingsCard"[^>]*style="display:\s*none;"/, '#adminSettingsCard must remain display: none by default');
    assert.match(profileSlice, /id="adminBackupCard"[^>]*style="display:\s*none;"/, '#adminBackupCard must remain display: none by default');
    assert.ok(
        v10Js.includes("const settingsCard = document.getElementById('adminSettingsCard');"),
        'v10-expansion.js admin visibility guard for #adminSettingsCard must remain intact'
    );

    // Delegated accordion & detail-tab wiring in fog-profile-forms.js (zero inline handlers)
    assert.ok(profileFormsJs.includes("closest('[data-profile-accordion-toggle]')"), 'fog-profile-forms.js must delegate accordion clicks');
    assert.ok(profileFormsJs.includes("closest('[data-profile-detail-tab]')"), 'fog-profile-forms.js must delegate Personal/Edit profile tab clicks');
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(profileFormsJs), false, 'fog-profile-forms.js must have ZERO inline event handlers');

    // Unified warm minimalist CSS contract in fog-profile.css
    for (const token of ['#FAF8F5', '#FFFFFF', '#EAE3DA', '#F1EAE1', '#1C1917', '#78716C', '#EA580C', '#FFF7ED', '#FDBA74', '#C2410C']) {
        assert.ok(profileCss.includes(token), `fog-profile.css must align with warm minimalist token ${token}`);
    }
    assert.ok(profileCss.includes('.fog-profile-accordion-btn[aria-expanded="true"] .fog-profile-accordion-chevron'), 'Chevron rotation rule must exist');
    assert.ok(profileCss.includes('.fog-profile-accordion-body[hidden]'), 'Hidden accordion body rule must exist');
});

test('v157 (4): In-App /faq/ syncs v154–v157 features while preserving FlameKeep, Sites, and Contact Support security', async () => {
    const isolated = await createIsolatedApplication();
    try {
        const res = await isolated.request('/faq/');
        assert.equal(res.status, 200, 'GET /faq/ must return HTTP 200');
        assert.match(res.contentType, /text\/html/i);

        const staticFaqHtml = await fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'index.html'), 'utf8');
        const renderedGuestHtml = renderFaqPageHtml({ authenticated: false });
        assert.equal(res.text, renderedGuestHtml, 'GET /faq/ must match renderFaqPageHtml({ authenticated: false })');
        assert.equal(staticFaqHtml, renderedGuestHtml, 'public/faq/index.html must match renderFaqPageHtml({ authenticated: false }) byte-for-byte');

        assert.equal(FAQ_ASSET_VERSION, '179', 'FAQ_ASSET_VERSION must be bumped to 160');
        assert.equal(FAQ_SECTIONS.length, 10, 'All 10 canonical FAQ sections must remain intact');

        const requiredV154ToV157Phrases = [
            'v179 / Current Portal Features',
            // v154 zero-scroll filters
            'Zero-Scroll Events Site Dropdown',
            'Reset',
            'Collapsible Unified Calendar Filters',
            'Filters',
            'Clear',
            'Rose-Pink Birthdays',
            // v155–v156 12-hour event cards & custom slideshow thumbnail
            '12-hour AM/PM Date &amp; Time pill',
            'Slideshow / Spotlight Image',
            'Event Poster',
            'Remove Custom Image',
            // v157 curved-screen bottom nav & collapsible profile page
            'curved phone screens',
            'Sidebar Menu',
            'Spiritual Growth',
            'Private Journal',
            'Roles, Participation &amp; Schedule',
            'Legal &amp; Privacy',
            'Birthday Blessings',
            'Notification Preferences',
            // Preserved FlameKeep, Sites & Contact Support security
            'FlameKeep',
            'Sites Registry',
            'Sign in to message Support'
        ];

        for (const phrase of requiredV154ToV157Phrases) {
            assert.ok(res.text.includes(phrase), `/faq/ must include "${phrase}"`);
        }

        // Security & privacy preservation checks
        assert.equal(/\bon(?:click|input|submit|change)\s*=/i.test(res.text), false, '/faq/ must have ZERO inline event handlers');
        assert.equal(/EmberCare|Ember Care/.test(res.text), false, '/faq/ must have ZERO leftover EmberCare strings');
        assert.equal(escapeHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
    } finally {
        await isolated.close();
    }
});

test('v157 (5): fog-portal-v179 cache-busting, escapeHtml(), and zero inline dynamic handlers contract', async () => {
    const [sw, indexHtml, faqShim, profileFormsJs, hotfixJs] = await Promise.all([
        fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'faq', 'faq.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-profile-forms.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'postlaunch-hotfix.js'), 'utf8')
    ]);

    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v179';"), 'public/sw.js must bump CACHE_NAME to fog-portal-v179');
    assert.ok(indexHtml.includes('fog_sw_reloaded_v179'), 'public/index.html must bump reload guard to fog_sw_reloaded_v179');

    const expectedShellAssets = [
        '/css/styles.css?v=157',
        '/css/fog-theme-unified.css?v=160',
        '/css/fog-profile.css?v=157',
        '/js/app.js?v=13.42',
        '/js/fog-profile-forms.js?v=158',
        '/js/postlaunch-hotfix.js?v=161',
        '/js/birthday-blessings-ui.js?v=157'
    ];
    for (const asset of expectedShellAssets) {
        assert.ok(sw.includes(`'${asset}'`), `public/sw.js must precache ${asset}`);
        assert.ok(indexHtml.includes(asset), `public/index.html must reference ${asset}`);
    }

    assert.ok(sw.includes("'/css/fog-faq.css?v=179'"), 'public/sw.js must precache /css/fog-faq.css?v=179');
    assert.ok(sw.includes("'/js/fog-faq.js?v=179'"), 'public/sw.js must precache /js/fog-faq.js?v=179');
    assert.ok(faqShim.includes('/js/fog-faq.js?v=179'), 'public/faq/faq.js must reference /js/fog-faq.js?v=179');

    assert.ok(profileFormsJs.includes('function escapeHtml('), 'fog-profile-forms.js must define escapeHtml()');
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(profileFormsJs), false, 'fog-profile-forms.js must have ZERO inline event handlers');
    assert.equal(/\bon(?:click|change|input|submit)\s*=/i.test(hotfixJs), false, 'postlaunch-hotfix.js must have ZERO inline event handlers');
});
