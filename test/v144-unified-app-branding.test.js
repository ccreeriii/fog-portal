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

function dispatchExpressRequest(app, pathname, { method = 'GET', headers = {}, remoteAddress = '127.0.0.1' } = {}) {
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

        const res = new http.ServerResponse(req);
        res.assignSocket(socket);

        const bodyBuffers = [];
        const originalWrite = res.write.bind(res);
        const originalEnd = res.end.bind(res);

        const finishResponse = () => {
            if (settled) return;
            settled = true;
            const text = Buffer.concat(bodyBuffers).toString('utf8');
            resolve({
                status: res.statusCode,
                contentType: String(res.getHeader('content-type') || ''),
                cacheControl: String(res.getHeader('cache-control') || ''),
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
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v144-theme-'));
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
            ['public', 'css', 'fog-theme-unified.css'],
            ['public', 'css', 'fog-home.css'],
            ['public', 'css', 'fog-profile.css']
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

        delete require.cache[isolatedServerPath];
        application = require(isolatedServerPath);
        await application.ready;
        assert.equal(application.db.filename, path.join(temporaryRoot, 'fog_community.db'));

        return {
            request: (pathname, options) => dispatchExpressRequest(application.app, pathname, options),
            async cleanup() {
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

/**
 * Strip CSS comments and return parsed top-level & media-nested rule blocks
 * as `{ selector, declarations }`.
 */
function parseCssRules(cssSource) {
    const clean = cssSource.replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [];
    let idx = 0;

    function scan(str) {
        let pos = 0;
        while (pos < str.length) {
            const openIdx = str.indexOf('{', pos);
            if (openIdx === -1) break;
            const header = str.slice(pos, openIdx).trim();

            let depth = 1;
            let cur = openIdx + 1;
            while (cur < str.length && depth > 0) {
                if (str[cur] === '{') depth += 1;
                else if (str[cur] === '}') depth -= 1;
                cur += 1;
            }
            const body = str.slice(openIdx + 1, cur - 1);
            if (header.startsWith('@media') || header.startsWith('@supports')) {
                scan(body);
            } else if (header && !header.startsWith('@keyframes')) {
                rules.push({ selector: header, declarations: body });
            }
            pos = cur;
        }
    }

    scan(clean);
    idx += rules.length;
    assert.ok(idx > 0, 'stylesheet must contain parsed CSS rules');
    return rules;
}

/**
 * Determine whether a selector string directly targets `.feature-intro`
 * (ignoring negations such as `:not(.feature-intro)` or `:not(.feature-intro--growth)`).
 */
function selectorTargetsFeatureIntro(selectorGroup) {
    const withoutNot = selectorGroup.replace(/:not\([^)]*\)/g, '');
    return /\.feature-intro\b|\.feature-intro--[a-z]+/i.test(withoutNot);
}

test('v144 (1): Asset Delivery & Load Order — GET /css/fog-theme-unified.css returns HTTP 200 text/css and loads after fog-premium.css & before fog-home.css / fog-profile.css', async t => {
    const isolated = await createIsolatedApplication();
    t.after(() => isolated.cleanup());

    const cssRes = await isolated.request('/css/fog-theme-unified.css');
    assert.equal(cssRes.status, 200, '/css/fog-theme-unified.css must return HTTP 200');
    assert.match(cssRes.contentType, /text\/css/i, '/css/fog-theme-unified.css must be served as text/css');
    assert.ok(cssRes.text.length > 500, '/css/fog-theme-unified.css must contain unified styling rules');

    const htmlRes = await isolated.request('/index.html');
    assert.equal(htmlRes.status, 200, '/index.html must return HTTP 200');
    const html = htmlRes.text;

    const stylesIdx = html.indexOf('/css/styles.css');
    const premiumIdx = html.indexOf('/css/fog-premium.css');
    const unifiedIdx = html.indexOf('/css/fog-theme-unified.css?v=144');
    const profileIdx = html.indexOf('/css/fog-profile.css');
    const homeIdx = html.indexOf('/css/fog-home.css');

    assert.ok(stylesIdx > 0, 'index.html must link styles.css');
    assert.ok(premiumIdx > stylesIdx, 'fog-premium.css must load after styles.css');
    assert.ok(unifiedIdx > premiumIdx, 'fog-theme-unified.css?v=144 must load strictly AFTER fog-premium.css');
    assert.ok(profileIdx > unifiedIdx, 'fog-theme-unified.css?v=144 must load strictly BEFORE fog-profile.css');
    assert.ok(homeIdx > unifiedIdx, 'fog-theme-unified.css?v=144 must load strictly BEFORE fog-home.css');
});

test('v144 (2): Unified Warm Minimalist Tokens — #FAF8F5 canvas, #FFFFFF/#EAE3DA cards, #F1EAE1 hairlines & warm-amber pills/buttons across all primary tabs without touching game arenas or Home rules', async () => {
    const css = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-theme-unified.css'), 'utf8');
    const rules = parseCssRules(css);

    // Core v143/v144 design tokens defined in :root
    const rootRule = rules.find(r => r.selector === ':root');
    assert.ok(rootRule, 'fog-theme-unified.css must define :root design tokens');
    for (const tokenColor of ['#FAF8F5', '#FFFFFF', '#EAE3DA', '#F1EAE1', '#1C1917', '#6B655F', '#78716C', '#FFF7ED', '#FDBA74', '#C2410C', '#EA580C', '#FFEDD5']) {
        assert.ok(
            rootRule.declarations.toUpperCase().includes(tokenColor),
            `:root must define token palette color ${tokenColor}`
        );
    }

    // Warm #FAF8F5 canvas applied to main shell + Growth, Prayer, Journal, Groups, Events, Games & supporting tabs
    const canvasRule = rules.find(r => r.selector.includes('#discipleshipTab') && r.selector.includes('#arcadeTab'));
    assert.ok(canvasRule, 'fog-theme-unified.css must style tab canvas surfaces');
    assert.match(canvasRule.declarations, /#FAF8F5/i, 'tab canvas rule must apply #FAF8F5 warm off-white backdrop');
    for (const tabSelector of [
        '#discipleshipTab',
        '#growthSubHome',
        '#growthSubPrayer',
        '#growthSubJournal',
        '#growthSubGroups',
        '#eventsTab',
        '#arcadeTab',
        '#inboxTab',
        '#directoryTab',
        '#fogFormsTab',
        '#fogEquipTab',
        '#facilitatorHubTab',
        '#embercareTab',
        '#aiAssistantTab',
        '#checkinTab'
    ]) {
        assert.ok(canvasRule.selector.includes(tabSelector), `Warm #FAF8F5 canvas must include ${tabSelector}`);
    }

    // Crisp #FFFFFF cards with #EAE3DA borders & 18px radius across Growth, Prayer, Journal, Groups, Events, Games
    const cardRule = rules.find(
        r =>
            r.selector.includes('#growthSubHome .card') &&
            r.selector.includes('#growthSubPrayer .feature-card') &&
            r.selector.includes('#growthSubJournal .feature-card') &&
            r.selector.includes('#growthSubGroups #smallGroupsContainer') &&
            r.selector.includes('#eventsTab .event-card') &&
            r.selector.includes('#arcadeGamesList .arcade-game-tile')
    );
    assert.ok(cardRule, 'fog-theme-unified.css must define unified card surface rules across all 6 core tabs');
    assert.match(cardRule.declarations, /background:\s*#FFFFFF/i, 'unified cards must use crisp #FFFFFF background');
    assert.match(cardRule.declarations, /1px\s+solid\s+#EAE3DA/i, 'unified cards must use 1px solid #EAE3DA border');
    assert.match(cardRule.declarations, /border-radius:\s*18px/i, 'unified cards must use 18px border-radius');

    // Hairline dividers (#F1EAE1), warm-amber pills (#FFF7ED / #FDBA74 / #C2410C) & primary buttons (#EA580C)
    assert.match(css, /#F1EAE1/i, 'stylesheet must apply #F1EAE1 hairline dividers');
    assert.match(css, /#growthSubPrayer[\s\S]*?#FFF7ED[\s\S]*?#FDBA74[\s\S]*?#C2410C/i, 'Prayer tab must style warm-amber Praying/Amen pills');
    assert.match(css, /#growthSubJournal[\s\S]*?#FFF7ED[\s\S]*?#FDBA74[\s\S]*?#C2410C/i, 'Journal tab must apply warm-amber editorial accents');
    assert.match(css, /#eventsTab[\s\S]*?#FFF7ED[\s\S]*?#FDBA74[\s\S]*?#C2410C/i, 'Events tab must style warm-amber date chips & action pills');
    assert.match(css, /#arcadeTab[\s\S]*?\.game-tile-action[\s\S]*?#FFF7ED[\s\S]*?#FDBA74[\s\S]*?#C2410C/i, 'Games tiles must style warm-amber play buttons');
    assert.match(css, /\.btn-primary[\s\S]*?background:\s*#EA580C/i, 'Primary buttons must use refined warm amber-orange #EA580C');

    // Playable game arenas / canvases & Home-only body.fog-home-active rules MUST NOT be overridden
    const forbiddenArenaSelectors = [
        /#gameImmersiveHost\b/i,
        /\.game-immersive-stage\b/i,
        /\.games-active-area\b/i,
        /#growthActiveGameArea\b/i,
        /#arcadeActiveGameArea\b/i,
        /#campfireChallengeLiveEngine\b/i,
        /\.campfire-projector\b/i,
        /\bcanvas\b/i,
        /body\.fog-home-active\b/i
    ];
    for (const rule of rules) {
        for (const pattern of forbiddenArenaSelectors) {
            assert.doesNotMatch(
                rule.selector,
                pattern,
                `fog-theme-unified.css must NOT override active game arena / canvas / body.fog-home-active selector (${pattern}) in: ${rule.selector}`
            );
        }
    }
});

test('v144 (3): Top Brown/Photo Hero Banner Protection — all 6 tab banners preserved in HTML/JS/CSS and strictly protected from white-card flattening', async () => {
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const polishJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'community-feature-polish.js'), 'utf8');
    const premiumCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-premium.css'), 'utf8');
    const unifiedCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-theme-unified.css'), 'utf8');

    // 1. All static hero banners & all 6 custom image CSS variable bindings remain intact in index.html + JS
    for (const bannerClass of [
        'feature-intro feature-intro--growth',
        'feature-intro feature-intro--prayer',
        'feature-intro feature-intro--groups',
        'feature-intro feature-intro--events',
        'feature-intro feature-intro--arcade'
    ]) {
        assert.ok(html.includes(bannerClass), `public/index.html must retain top hero banner markup: ${bannerClass}`);
    }
    assert.ok(
        polishJs.includes('feature-intro feature-intro--journal'),
        'community-feature-polish.js must retain dynamic Private Journal hero banner markup'
    );

    for (const photoVar of [
        '--fog-growth-banner-photo',
        '--fog-prayer-banner-photo',
        '--fog-journal-banner-photo',
        '--fog-groups-banner-photo',
        '--fog-events-banner-photo',
        '--fog-arcade-banner-photo'
    ]) {
        assert.ok(html.includes(photoVar), `public/index.html must retain ${photoVar}`);
        assert.ok(premiumCss.includes(photoVar), `fog-premium.css must retain ${photoVar} background-image binding`);
    }

    // 2. Parse fog-theme-unified.css and verify all 6 hero banners receive ONLY clean framing (20px radius & spacing),
    //    NEVER background flattening, background-image: none, color darkening, or hiding!
    const rules = parseCssRules(unifiedCss);
    const heroRules = rules.filter(r => selectorTargetsFeatureIntro(r.selector));
    assert.ok(heroRules.length >= 1, 'fog-theme-unified.css must explicitly frame the 6 protected hero banners');

    const expectedBannerSelectors = [
        '#growthSubHome .feature-intro--growth',
        '#growthSubPrayer .feature-intro--prayer',
        '#growthSubJournal .feature-intro--journal',
        '#growthSubGroups .feature-intro--groups',
        '#eventsTab .feature-intro--events',
        '#arcadeTab .feature-intro--arcade'
    ];
    for (const sel of expectedBannerSelectors) {
        const matched = heroRules.some(r => r.selector.includes(sel) && /border-radius:\s*20px/i.test(r.declarations));
        assert.ok(matched, `Protected banner ${sel} must retain clean 20px border-radius framing`);
    }

    const forbiddenHeroProps = [
        /(?:^|;|\s)background\s*:/i,
        /(?:^|;|\s)background-color\s*:/i,
        /(?:^|;|\s)background-image\s*:/i,
        /(?:^|;|\s)color\s*:/i,
        /(?:^|;|\s)display\s*:\s*none/i,
        /(?:^|;|\s)visibility\s*:\s*hidden/i,
        /(?:^|;|\s)opacity\s*:\s*0\b/i,
        /(?:^|;|\s)filter\s*:/i
    ];

    for (const rule of heroRules) {
        for (const propPattern of forbiddenHeroProps) {
            assert.doesNotMatch(
                rule.declarations,
                propPattern,
                `Hero banner rule (${rule.selector}) must NEVER declare ${propPattern}`
            );
        }
    }

    // 3. White-card flattening rules must explicitly exclude .feature-intro* and #liturgicalCard
    const whiteCardRules = rules.filter(
        r => /background:\s*#FFFFFF/i.test(r.declarations) && r.selector.includes('.card')
    );
    assert.ok(whiteCardRules.length >= 1, 'Unified white card rules must exist');
    for (const rule of whiteCardRules) {
        assert.match(rule.selector, /:not\(\.feature-intro/i, 'White card rule must explicitly exclude .feature-intro banners');
        assert.match(rule.selector, /:not\(#liturgicalCard\)/i, 'White card rule must explicitly exclude #liturgicalCard');
    }
});

test('v144 (4): fog-portal-v144 Cache-Busting Contract across public/sw.js and public/index.html', async t => {
    const isolated = await createIsolatedApplication();
    t.after(() => isolated.cleanup());

    const swRes = await isolated.request('/sw.js');
    const htmlRes = await isolated.request('/index.html');

    assert.equal(swRes.status, 200, '/sw.js must return HTTP 200');
    assert.equal(htmlRes.status, 200, '/index.html must return HTTP 200');

    assert.ok(swRes.text.includes("CACHE_NAME = 'fog-portal-v144'"), 'sw.js must bump CACHE_NAME to fog-portal-v144');
    assert.ok(swRes.text.includes('/css/fog-theme-unified.css?v=144'), 'sw.js must precache /css/fog-theme-unified.css?v=144');
    assert.ok(swRes.text.includes('/css/fog-home.css?v=143'), 'sw.js must retain /css/fog-home.css?v=143 precache');
    assert.ok(swRes.text.includes('/css/fog-profile.css?v=140'), 'sw.js must retain /css/fog-profile.css?v=140 precache');

    assert.ok(htmlRes.text.includes('fog_sw_reloaded_v144'), 'index.html must bump reload guard to fog_sw_reloaded_v144');
    assert.ok(htmlRes.text.includes('/css/fog-theme-unified.css?v=144'), 'index.html must link /css/fog-theme-unified.css?v=144');
});
