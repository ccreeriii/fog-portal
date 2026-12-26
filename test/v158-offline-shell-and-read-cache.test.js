'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const fsp = fs.promises;
const repositoryRoot = path.resolve(__dirname, '..');

function extractIndexLocalAssets(indexHtml) {
    const assets = [];
    const seen = new Set();
    const pattern = /(?:href|src)="(\/(?:css|js)\/[^"]+)"/g;
    let match;
    while ((match = pattern.exec(indexHtml)) !== null) {
        const url = match[1];
        if (!seen.has(url)) {
            seen.add(url);
            assets.push(url);
        }
    }
    return assets;
}

function createServiceWorkerSandbox(swSource, options = {}) {
    const listeners = new Map();
    const cacheStorageMap = new Map();
    const networkImpl = options.fetchImpl || (async () => ({ ok: true, status: 200, clone() { return this; } }));
    const openWindowCalls = [];
    const focusCalls = [];
    const navigateCalls = [];
    const mockClients = options.clients || [];

    function makeCache(name) {
        if (!cacheStorageMap.has(name)) {
            cacheStorageMap.set(name, new Map());
        }
        const entries = cacheStorageMap.get(name);
        return {
            async put(req, res) {
                const key = typeof req === 'string' ? req : req.url;
                entries.set(key, res);
            },
            async match(req, opts = {}) {
                const rawKey = typeof req === 'string' ? req : req.url;
                if (entries.has(rawKey)) return entries.get(rawKey);
                try {
                    const parsed = new URL(rawKey, 'https://portal.example.test');
                    const pathWithSearch = parsed.pathname + parsed.search;
                    if (entries.has(pathWithSearch)) return entries.get(pathWithSearch);
                    if (opts.ignoreSearch && entries.has(parsed.pathname)) return entries.get(parsed.pathname);
                } catch (_err) {}
                return undefined;
            },
            async keys() {
                return Array.from(entries.keys()).map((url) => ({ url }));
            },
            async delete(req) {
                const key = typeof req === 'string' ? req : req.url;
                return entries.delete(key);
            }
        };
    }

    const cachesApi = {
        async open(name) {
            return makeCache(name);
        },
        async keys() {
            return Array.from(cacheStorageMap.keys());
        },
        async delete(name) {
            return cacheStorageMap.delete(name);
        },
        async match(req, opts = {}) {
            for (const name of cacheStorageMap.keys()) {
                const hit = await makeCache(name).match(req, opts);
                if (hit) return hit;
            }
            return undefined;
        }
    };

    const selfObj = {
        location: { origin: 'https://portal.example.test' },
        addEventListener(type, fn) {
            listeners.set(type, fn);
        },
        async skipWaiting() {
            selfObj._skipWaitingCalled = true;
        },
        clients: {
            async claim() {
                selfObj._clientsClaimCalled = true;
            },
            async matchAll() {
                return mockClients.map((c) => ({
                    url: c.url,
                    async focus() {
                        focusCalls.push(c.url);
                        return c;
                    },
                    async navigate(href) {
                        navigateCalls.push(href);
                        return c;
                    }
                }));
            },
            async openWindow(href) {
                openWindowCalls.push(href);
                return { url: href };
            }
        },
        registration: {
            async showNotification() {}
        }
    };

    const sandbox = {
        self: selfObj,
        clients: selfObj.clients,
        caches: cachesApi,
        fetch: networkImpl,
        URL,
        Response: globalThis.Response,
        Promise,
        Set,
        Map,
        console
    };

    vm.createContext(sandbox);
    vm.runInContext(
        `${swSource}\nself.__exports = { CACHE_NAME, MEDIA_CACHE_NAME, MEDIA_CACHE_MAX_ENTRIES, ESSENTIAL_SHELL_ASSETS, OPTIONAL_SHELL_ASSETS };`,
        sandbox
    );

    return {
        self: selfObj,
        exports: selfObj.__exports,
        listeners,
        cacheStorageMap,
        cachesApi,
        openWindowCalls,
        focusCalls,
        navigateCalls
    };
}

test('v158 (1): 100% index.html -> sw.js precache parity, /faq/ shell, resilient install, bounded uploads SWR & notificationclick', async () => {
    const [indexHtml, swSource] = await Promise.all([
        fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8')
    ]);

    const indexAssets = extractIndexLocalAssets(indexHtml);
    assert.ok(indexAssets.length >= 100, `Expected >= 100 local CSS/JS assets in index.html, found ${indexAssets.length}`);

    const failedOptionalUrls = new Set(['/img/icon-staging.png', '/apple-touch-icon.png']);
    let offlineMode = false;

    const sw = createServiceWorkerSandbox(swSource, {
        fetchImpl: async (req) => {
            const rawUrl = typeof req === 'string' ? req : req.url;
            if (offlineMode) {
                throw new Error('Network offline');
            }
            if (failedOptionalUrls.has(rawUrl)) {
                return new Response('Not Found', { status: 404 });
            }
            return new Response(`body-for:${rawUrl}`, {
                status: 200,
                headers: { 'Content-Type': rawUrl.endsWith('.html') ? 'text/html' : 'text/plain' }
            });
        },
        clients: [{ url: 'https://portal.example.test/' }]
    });

    assert.equal(sw.exports.CACHE_NAME, 'fog-portal-v193', 'sw.js CACHE_NAME must be fog-portal-v193');
    assert.equal(sw.exports.MEDIA_CACHE_NAME, 'fog-portal-media-v193', 'sw.js MEDIA_CACHE_NAME must be fog-portal-media-v193');
    assert.equal(sw.exports.MEDIA_CACHE_MAX_ENTRIES, 40, 'sw.js /uploads/ SWR cache must be capped at 40 entries');

    // Permanent Drift Guard: 100% of /css/* and /js/* in public/index.html must appear in ESSENTIAL_SHELL_ASSETS
    const swAssetSet = new Set(sw.exports.ESSENTIAL_SHELL_ASSETS);
    const missingFromSw = indexAssets.filter((url) => !swAssetSet.has(url));
    assert.deepEqual(
        missingFromSw,
        [],
        `Every /css/* and /js/* URL in public/index.html must be in ESSENTIAL_SHELL_ASSETS (missing: ${missingFromSw.join(', ')})`
    );

    // Core app shell & /faq/ precache requirements
    const requiredShellExtras = [
        '/',
        '/index.html',
        '/manifest.json',
        '/faq/',
        '/faq/index.html',
        '/css/fog-faq.css?v=193',
        '/js/fog-faq.js?v=193',
        '/faq/faq.js',
        '/js/fog-offline-cache.js?v=193',
        '/img/logo.png'
    ];
    for (const url of requiredShellExtras) {
        assert.ok(swAssetSet.has(url), `sw.js ESSENTIAL_SHELL_ASSETS must include ${url}`);
    }

    // Resilient SW install: missing staging/prod icon must NOT abort install!
    let installWaitPromise = null;
    sw.listeners.get('install')({
        waitUntil(p) {
            installWaitPromise = p;
        }
    });
    await installWaitPromise;
    assert.equal(sw.self._skipWaitingCalled, true, 'SW install must succeed and call skipWaiting() even when optional icons 404');
    assert.ok(sw.cacheStorageMap.get('fog-portal-v193').has('/index.html'), 'SW must cache /index.html during install');
    assert.ok(sw.cacheStorageMap.get('fog-portal-v193').has('/faq/index.html'), 'SW must cache /faq/index.html during install');
    assert.equal(sw.cacheStorageMap.get('fog-portal-v193').has('/img/icon-staging.png'), false, '404 optional icon must not pollute cache');

    // Activate cleans stale fog-portal-v157 cache without deleting v158 shell or media cache
    sw.cacheStorageMap.set('fog-portal-v157', new Map([['/index.html', new Response('old')]]));
    sw.cacheStorageMap.set('fog-portal-media-v193', new Map());
    let activatePromise = null;
    sw.listeners.get('activate')({
        waitUntil(p) {
            activatePromise = p;
        }
    });
    await activatePromise;
    assert.equal(sw.cacheStorageMap.has('fog-portal-v157'), false, 'activate must delete old fog-portal-v157 cache');
    assert.equal(sw.cacheStorageMap.has('fog-portal-v193'), true, 'activate must keep fog-portal-v193');
    assert.equal(sw.cacheStorageMap.has('fog-portal-media-v193'), true, 'activate must keep fog-portal-media-v193');

    // /api/* must NEVER be intercepted by Service Worker CacheStorage
    let apiIntercepted = false;
    sw.listeners.get('fetch')({
        request: { method: 'GET', mode: 'cors', url: 'https://portal.example.test/api/events' },
        respondWith() {
            apiIntercepted = true;
        }
    });
    assert.equal(apiIntercepted, false, 'sw.js must leave /api/* out of SW CacheStorage');

    // Offline navigation fallback for / and /faq/
    offlineMode = true;
    let navRootPromise = null;
    sw.listeners.get('fetch')({
        request: { method: 'GET', mode: 'navigate', url: 'https://portal.example.test/' },
        respondWith(p) {
            navRootPromise = p;
        }
    });
    const navRootRes = await navRootPromise;
    assert.equal(navRootRes.status, 200, 'Offline navigation to / must return cached /index.html');
    assert.equal(await navRootRes.text(), 'body-for:/index.html');

    let navFaqPromise = null;
    sw.listeners.get('fetch')({
        request: { method: 'GET', mode: 'navigate', url: 'https://portal.example.test/faq/' },
        respondWith(p) {
            navFaqPromise = p;
        }
    });
    const navFaqRes = await navFaqPromise;
    assert.equal(navFaqRes.status, 200, 'Offline navigation to /faq/ must return cached /faq/index.html');
    assert.equal(await navFaqRes.text(), 'body-for:/faq/index.html');

    // Bounded /uploads/ SWR cache: 45 unique images must stay capped at 40
    offlineMode = false;
    for (let i = 1; i <= 45; i += 1) {
        let uploadPromise = null;
        sw.listeners.get('fetch')({
            request: { method: 'GET', mode: 'no-cors', url: `https://portal.example.test/uploads/poster-${i}.webp` },
            respondWith(p) {
                uploadPromise = p;
            }
        });
        const res = await uploadPromise;
        assert.equal(res.status, 200);
    }
    const mediaEntries = sw.cacheStorageMap.get('fog-portal-media-v193');
    assert.equal(mediaEntries.size, 40, '/uploads/ SWR cache must enforce max 40 entries');
    assert.equal(mediaEntries.has('https://portal.example.test/uploads/poster-1.webp'), false, 'Oldest upload entry must be evicted');
    assert.equal(mediaEntries.has('https://portal.example.test/uploads/poster-45.webp'), true, 'Newest upload entry must be retained');

    // Fixed notificationclick URL matching against self.location.origin
    let notifPromise = null;
    sw.listeners.get('notificationclick')({
        notification: {
            data: '/',
            close() {}
        },
        waitUntil(p) {
            notifPromise = p;
        }
    });
    await notifPromise;
    assert.deepEqual(
        sw.focusCalls,
        ['https://portal.example.test/'],
        'notificationclick must match client.url origin path and focus open window instead of comparing client.url === "/"'
    );
    assert.equal(sw.openWindowCalls.length, 0, 'notificationclick should focus existing same-origin tab instead of opening duplicate');
});

test('v158 (2): FogOfflineCache enforces strict non-PII allowlist, hard privacy denylist, member scoping & clearAll()', async () => {
    const cacheMod = require(path.join(repositoryRoot, 'public', 'js', 'fog-offline-cache.js'));
    await cacheMod.clearAll();

    // 1. Verify EVERY allowlisted non-PII endpoint is allowed & round-trips cleanly
    const allowedEndpoints = [
        '/api/growth-journey/me',
        '/api/readings/today',
        '/api/readings/snippet',
        '/api/liturgical/today',
        '/api/home/spotlight',
        '/api/prayer-covenant/daily-pal',
        '/api/prayer-requests',
        '/api/events',
        '/api/calendar/feed?start=2026-12-01&end=2026-12-31',
        '/api/sites',
        '/api/bookings/meta',
        '/api/youth/42/history',
        '/api/discipleship/member-progress/42',
        '/api/discipleship/next-step/42',
        '/api/gamification/points/42',
        '/api/forms/my-submissions',
        '/api/forms/member/42/participations',
        '/api/ministries',
        '/api/small-groups',
        '/api/worship/songs',
        '/api/worship/setlists',
        '/api/worship/setlists/7/songs',
        '/api/equip/courses',
        '/api/equip/courses/3',
        '/api/equip/my-progress',
        '/api/facilitator-hub/prep'
    ];

    for (const endpoint of allowedEndpoints) {
        assert.equal(
            cacheMod.canCache(endpoint, 'GET', 42),
            true,
            `Allowlisted non-PII GET endpoint must be cacheable: ${endpoint}`
        );
        const saved = await cacheMod.put(endpoint, { ok: true, endpoint, secret_token: 'strip-me', password: 'never' }, {
            memberId: 42,
            status: 200
        });
        assert.equal(saved, true, `put() must succeed for ${endpoint}`);
        const entry = await cacheMod.get(endpoint, { memberId: 42 });
        assert.ok(entry && entry.data && entry.data.ok === true, `get() must return cached entry for ${endpoint}`);
        assert.equal(entry.data.secret_token, undefined, 'Sanitizer must strip token fields');
        assert.equal(entry.data.password, undefined, 'Sanitizer must strip password fields');

        const syntheticRes = cacheMod.buildCachedResponse(entry);
        assert.equal(syntheticRes.status, 200);
        assert.equal(syntheticRes.headers.get('X-FOG-Offline-Cache'), '1');
        assert.ok(syntheticRes.headers.get('X-FOG-Offline-Saved-At'), 'Synthetic response must expose X-FOG-Offline-Saved-At');
    }

    // 2. Verify EVERY PII, PIN-protected, admin, auth, and other-member endpoint is STRICTLY REFUSED
    const deniedEndpoints = [
        '/api/youth',
        '/api/youth?site_id=1',
        '/api/youth/42',
        '/api/youth/profile/42',
        '/api/youth/99/history',
        '/api/discipleship/member-progress/99',
        '/api/discipleship/next-step/99',
        '/api/gamification/points/99',
        '/api/forms/member/99/participations',
        '/api/embercare/dashboard',
        '/api/embercare/member/42',
        '/api/embercare/campfires',
        '/api/journal/entries',
        '/api/journal/keys',
        '/api/ai/status',
        '/api/ai/chat',
        '/api/ai/usage',
        '/api/admin/users',
        '/api/backups',
        '/api/backups/restore',
        '/api/pin/status',
        '/api/pin/verify',
        '/api/auth/me',
        '/api/pass/me',
        '/api/forms/12/responses',
        '/api/equip/courses/3?include_answers=1',
        '/api/equip/admin/matrix',
        '/api/bookings',
        '/api/bookings?status=pending',
        '/api/facilitator-hub/overview',
        '/api/facilitator-hub/debriefs',
        '/api/facilitator-hub/covers',
        '/api/events/10/analytics',
        '/api/events/10/roster'
    ];

    for (const endpoint of deniedEndpoints) {
        assert.equal(
            cacheMod.canCache(endpoint, 'GET', 42),
            false,
            `Sensitive/PII/PIN endpoint must be strictly REFUSED: ${endpoint}`
        );
        const putResult = await cacheMod.put(endpoint, { sensitive: true }, { memberId: 42, status: 200 });
        assert.equal(putResult, false, `put() must refuse sensitive endpoint ${endpoint}`);
        const getResult = await cacheMod.get(endpoint, { memberId: 42 });
        assert.equal(getResult, null, `get() must return null for sensitive endpoint ${endpoint}`);
    }

    // 3. Refuse non-GET methods & 401/403 status codes
    assert.equal(cacheMod.canCache('/api/events', 'POST', 42), false, 'POST must never be cached');
    assert.equal(await cacheMod.put('/api/events', { leaked: true }, { memberId: 42, status: 401 }), false, '401 must never be cached');
    assert.equal(await cacheMod.put('/api/events', { leaked: true }, { memberId: 42, status: 403 }), false, '403 must never be cached');

    // 4. Shared-device isolation: member 99 must NEVER read member 42's cached snapshot
    const otherMemberEntry = await cacheMod.get('/api/growth-journey/me', { memberId: 99 });
    assert.equal(otherMemberEntry, null, 'Member 99 must not see member 42 cached data');

    // 5. clearAll() wipes everything immediately
    await cacheMod.clearAll();
    assert.equal(await cacheMod.get('/api/events', { memberId: 42 }), null, 'clearAll() must wipe member snapshots');
    assert.equal(await cacheMod.get('/api/sites', { memberId: 42 }), null, 'clearAll() must wipe public snapshots');
});

test('v158 (3): OfflineManager.overrideFetch serves cached GETs offline, guards online-only APIs & wipes cache on logout/401', async () => {
    const [appSource, cacheSource] = await Promise.all([
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8'),
        fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-offline-cache.js'), 'utf8')
    ]);

    // Verify source wiring for logout / 401 / clearAuthenticatedClientState wipe
    assert.ok(
        appSource.includes('window.FogOfflineCache.clearAll()'),
        'app.js must call window.FogOfflineCache.clearAll() on auth clear / logout'
    );
    const clearAuthSlice = appSource.slice(
        appSource.indexOf('window.clearAuthenticatedClientState = function'),
        appSource.indexOf('window.applyCanonicalAuthenticatedIdentity = function')
    );
    assert.ok(
        clearAuthSlice.includes('FogOfflineCache.clearAll'),
        'clearAuthenticatedClientState must invoke FogOfflineCache.clearAll()'
    );
    const logoutSlice = appSource.slice(
        appSource.indexOf('window.performSecureLogout = async function'),
        appSource.indexOf('window.showOfflineNotice = function')
    );
    assert.ok(
        logoutSlice.includes('FogOfflineCache.clearAll'),
        'performSecureLogout must invoke FogOfflineCache.clearAll()'
    );

    // Execute OfflineManager.overrideFetch in an isolated VM harness to verify end-to-end fetch behavior
    const overrideStart = appSource.indexOf('function getSameOriginRequestUrlParts(resource)');
    const overrideEnd = appSource.indexOf('window.OfflineManager = OfflineManager;');
    assert.ok(overrideStart > 0 && overrideEnd > overrideStart, 'Must locate OfflineManager block in app.js');

    const localStorageMap = new Map();
    let onlineFlag = true;
    let networkCalls = [];
    let auth401Triggered = false;

    const sandbox = {
        window: null,
        navigator: {
            get onLine() { return onlineFlag; }
        },
        document: {
            body: { classList: { add() {}, remove() {} } },
            getElementById() { return null; },
            querySelector() { return null; }
        },
        localStorage: {
            getItem(k) { return localStorageMap.has(k) ? localStorageMap.get(k) : null; },
            setItem(k, v) { localStorageMap.set(k, String(v)); },
            removeItem(k) { localStorageMap.delete(k); }
        },
        URL,
        URLSearchParams,
        Response: globalThis.Response,
        Promise,
        Set,
        Map,
        console,
        setTimeout,
        clearTimeout,
        currentMember: { id: 55, name: 'Ana Reyes', account_tier: 'Core Member' },
        OFFLINE_SAFE_METHODS: new Set(['GET', 'HEAD', 'OPTIONS']),
        getOfflineRequestMethod: (r, o) => String((o && o.method) || 'GET').toUpperCase(),
        getSameOriginRequestPath: (r) => new URL(String(r), 'https://portal.example.test').pathname,
        readAndSanitizeOfflineQueue: () => [],
        hasPendingLogout: () => false,
        normalizeOfflineMutationPath: () => null,
        getOfflineAllowlistRule: () => null,
        isPermanentlyBlockedOfflineMutation: () => true,
        currentCanonicalOfflineOwner: () => null,
        validateOfflineBody: () => null,
        createOfflineQueueId: () => null,
        isSafeVersionedQueueEntry: () => false,
        writeSafeOfflineQueue: () => true,
        getCanonicalOfflineOwner: () => null,
        offlineOwnersMatch: () => false,
        _originalFetch: async (resource) => {
            const url = String(resource);
            networkCalls.push(url);
            if (!onlineFlag) throw new Error('Offline network failure');
            if (url === '/api/events') {
                return new Response(JSON.stringify([{ id: 1, name: 'Saturday GiG' }]), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' }
                });
            }
            if (url === '/api/youth') {
                return new Response(JSON.stringify([{ id: 1, name: 'PII User', mobile: '0917' }]), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' }
                });
            }
            if (url === '/api/trigger-401') {
                return new Response(JSON.stringify({ error: 'Unauthorized' }), {
                    status: 401,
                    headers: { 'Content-Type': 'application/json' }
                });
            }
            return new Response(JSON.stringify({ ok: true }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' }
            });
        }
    };
    sandbox.window = sandbox;
    sandbox.location = { origin: 'https://portal.example.test' };
    sandbox.koinoniaAuthStatus = 'authenticated';
    sandbox.koinoniaReadOnlyLock = false;
    sandbox.addEventListener = () => {};
    sandbox.authReady = Promise.resolve();
    sandbox.handleAuthenticatedApi401 = () => {
        auth401Triggered = true;
        sandbox.koinoniaAuthStatus = 'unauthenticated';
        void sandbox.FogOfflineCache.clearAll();
    };

    vm.createContext(sandbox);
    vm.runInContext(cacheSource, sandbox);
    vm.runInContext(
        `${appSource.slice(overrideStart, overrideEnd)}\nwindow.OfflineManager = OfflineManager;`,
        sandbox
    );
    sandbox.OfflineManager.overrideFetch();

    // 1. Online fetch of allowlisted GET /api/events populates FogOfflineCache
    const onlineEventsRes = await sandbox.fetch('/api/events');
    assert.equal(onlineEventsRes.status, 200);
    assert.deepEqual(await onlineEventsRes.json(), [{ id: 1, name: 'Saturday GiG' }]);

    // Online fetch of sensitive /api/youth works online but MUST NOT populate FogOfflineCache
    const onlineYouthRes = await sandbox.fetch('/api/youth');
    assert.equal(onlineYouthRes.status, 200);
    // Flush microtasks for async response.clone().json() caching
    await new Promise((r) => setTimeout(r, 25));

    // 2. Switch offline with koinoniaReadOnlyLock = true
    onlineFlag = false;
    sandbox.koinoniaAuthStatus = 'offline-readonly';
    sandbox.koinoniaReadOnlyLock = true;
    networkCalls = [];

    // Allowlisted /api/events must return 200 OK from IndexedDB cache (NOT 503!)
    const offlineEventsRes = await sandbox.fetch('/api/events');
    assert.equal(offlineEventsRes.status, 200, 'Offline allowlisted GET must return 200 OK from FogOfflineCache (never 503)');
    assert.equal(offlineEventsRes.headers.get('X-FOG-Offline-Cache'), '1');
    assert.deepEqual(await offlineEventsRes.json(), [{ id: 1, name: 'Saturday GiG' }]);
    assert.equal(networkCalls.length, 0, 'Offline cached read must not attempt network');

    // Sensitive /api/youth must return clean 503 offline JSON (NEVER cached!)
    const offlineYouthRes = await sandbox.fetch('/api/youth');
    assert.equal(offlineYouthRes.status, 503, 'Offline /api/youth must return 503 online-only notice');
    const offlineYouthBody = await offlineYouthRes.json();
    assert.equal(offlineYouthBody.offline, true);
    assert.match(offlineYouthBody.message, /Requires an internet connection/i);

    // Sensitive /api/embercare/dashboard must also return clean 503 offline JSON
    const offlineFlameKeepRes = await sandbox.fetch('/api/embercare/dashboard');
    assert.equal(offlineFlameKeepRes.status, 503);

    // 3. Online 401 triggers session clear + wipes FogOfflineCache
    onlineFlag = true;
    sandbox.koinoniaAuthStatus = 'authenticated';
    sandbox.koinoniaReadOnlyLock = false;
    const res401 = await sandbox.fetch('/api/trigger-401');
    assert.equal(res401.status, 401);
    assert.equal(auth401Triggered, true, '401 must invoke handleAuthenticatedApi401');
    await new Promise((r) => setTimeout(r, 15));

    // Going offline after 401 clear -> /api/events cache is GONE (shared-device safety!)
    onlineFlag = false;
    sandbox.koinoniaAuthStatus = 'offline-readonly';
    sandbox.koinoniaReadOnlyLock = true;
    const postWipeRes = await sandbox.fetch('/api/events');
    assert.equal(postWipeRes.status, 503, 'After 401 / logout wipe, offline cache must be completely cleared');
});

test('v158 (4): Offline boot UX, warm-minimalist #offlineBanner, Tier 3 online-only guards, Arcade offline notice & XSS/delegation contract', async () => {
    const filesToRead = [
        ['public', 'sw.js'],
        ['public', 'index.html'],
        ['public', 'css', 'fog-theme-unified.css'],
        ['public', 'js', 'fog-offline-cache.js'],
        ['public', 'js', 'app.js'],
        ['public', 'js', 'fog-home.js'],
        ['public', 'js', 'fog-home-spotlight.js'],
        ['public', 'js', 'journey-dashboard.js'],
        ['public', 'js', 'postlaunch-hotfix.js'],
        ['public', 'js', 'fog-profile-forms.js'],
        ['public', 'js', 'silas-ai.js'],
        ['public', 'js', 'embercare.js'],
        ['public', 'js', 'fog-bookings-workspace.js'],
        ['public', 'js', 'facilitator-hub.js'],
        ['public', 'js', 'fog-equip.js'],
        ['public', 'js', 'fog-event-media.js'],
        ['public', 'js', 'v10-expansion.js']
    ];
    const contents = {};
    await Promise.all(filesToRead.map(async (parts) => {
        const key = parts.join('/');
        contents[key] = await fsp.readFile(path.join(repositoryRoot, ...parts), 'utf8');
    }));

    // 1. Cache-busting alignment for v158
    assert.ok(contents['public/sw.js'].includes("const CACHE_NAME = 'fog-portal-v193';"));
    assert.ok(contents['public/index.html'].includes('fog_sw_reloaded_v193'));
    assert.ok(contents['public/index.html'].includes('/js/fog-offline-cache.js?v=193'));
    assert.ok(contents['public/index.html'].includes('/js/app.js?v=13.42'));
    assert.ok(contents['public/index.html'].includes('/css/fog-theme-unified.css?v=160'));
    assert.ok(
        contents['public/index.html'].indexOf('/js/fog-offline-cache.js?v=193') <
        contents['public/index.html'].indexOf('/js/app.js?v=13.42'),
        'fog-offline-cache.js must load BEFORE app.js'
    );

    // 2. Warm minimalist #offlineBanner styling & exact copy
    const unifiedCss = contents['public/css/fog-theme-unified.css'];
    assert.ok(unifiedCss.includes('#offlineBanner'), 'fog-theme-unified.css must style #offlineBanner');
    assert.ok(unifiedCss.includes('#FFF7ED'), 'Offline banner must use warm amber #FFF7ED');
    assert.ok(unifiedCss.includes('#FDBA74'), 'Offline banner must use warm amber border #FDBA74');
    assert.ok(unifiedCss.includes('#9A3412'), 'Offline banner must use warm amber text #9A3412');
    assert.ok(unifiedCss.includes('#offlineBanner.is-reconnected'), 'Reconnect state must be styled');
    assert.ok(unifiedCss.includes('.fog-offline-guard-card'), 'Warm minimalist offline guard card CSS must exist');

    const appJs = contents['public/js/app.js'];
    assert.ok(
        appJs.includes('📡 Offline Mode — Showing saved data (some live tools paused)'),
        'app.js must show calm offline banner copy'
    );
    assert.ok(
        appJs.includes('✅ Back online — Refreshing data...'),
        'app.js must show calm reconnect toast copy'
    );
    assert.ok(
        contents['public/index.html'].includes('📡 Offline Mode — Showing saved data (some live tools paused)'),
        'index.html #offlineBanner must match calm offline copy'
    );

    // 3. Offline boot supports navigating Home, Events, Calendar, Arcade, Worship, Equip, Weekly Prep & Profile
    // with ZERO inline onclick in renderOfflineReadonlyExperience
    const offlineRenderSlice = appJs.slice(
        appJs.indexOf('window.renderOfflineReadonlyExperience = function'),
        appJs.indexOf('window.populateOfflineDashboard = function')
    );
    assert.equal(
        /\bon(?:click|change|input|submit)\s*=/i.test(offlineRenderSlice),
        false,
        'renderOfflineReadonlyExperience must use delegated data-offline-* attributes (ZERO inline onclick)'
    );
    for (const tabId of ['pulseDashboardTab', 'eventsTab', 'discipleshipTab', 'arcadeTab', 'worshipTab', 'fogEquipTab', 'facilitatorHubTab', 'profileTab']) {
        assert.ok(offlineRenderSlice.includes(tabId), `Offline nav must include ${tabId}`);
    }

    // 4. Tier 3 Online-Only Guards across modules
    const guardedModules = [
        'public/js/silas-ai.js',
        'public/js/embercare.js',
        'public/js/fog-bookings-workspace.js',
        'public/js/facilitator-hub.js',
        'public/js/fog-equip.js',
        'public/js/fog-event-media.js',
        'public/js/fog-home-spotlight.js'
    ];
    for (const modPath of guardedModules) {
        assert.ok(
            contents[modPath].includes('Requires an internet connection — reconnect to use this feature'),
            `${modPath} must include graceful online-only offline guard message`
        );
    }

    // 5. FOG Arcade offline score submission notice (with zero inline handlers in offlineResultMarkup)
    const v10Js = contents['public/js/v10-expansion.js'];
    assert.ok(
        v10Js.includes('Played offline — connect to internet to sync Arcade XP'),
        'v10-expansion.js must display calm offline Arcade XP notice'
    );
    const offlineMarkupSlice = v10Js.slice(
        v10Js.indexOf('offlineResultMarkup: function'),
        v10Js.indexOf('submitGameScore: async function')
    );
    assert.equal(
        /\bon(?:click|change|input|submit)\s*=/i.test(offlineMarkupSlice),
        false,
        'v10-expansion.js offlineResultMarkup must have ZERO inline event handlers'
    );

    // 6. Strict XSS safety (escapeHtml) & zero inline event handlers in modernized modules
    const strictDelegatedModules = [
        'public/js/fog-offline-cache.js',
        'public/js/fog-home.js',
        'public/js/fog-home-spotlight.js',
        'public/js/fog-profile-forms.js',
        'public/js/postlaunch-hotfix.js',
        'public/js/silas-ai.js',
        'public/js/embercare.js',
        'public/js/facilitator-hub.js',
        'public/js/fog-equip.js',
        'public/js/fog-event-media.js'
    ];
    for (const modPath of strictDelegatedModules) {
        assert.equal(
            /\bon(?:click|change|input|submit)\s*=/i.test(contents[modPath]),
            false,
            `${modPath} must have ZERO inline event handlers`
        );
    }
    const cacheMod = require(path.join(repositoryRoot, 'public', 'js', 'fog-offline-cache.js'));
    assert.equal(
        cacheMod.escapeHtml('<img src=x onerror="alert(1)">'),
        '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;'
    );
    const guardHtml = cacheMod.renderOfflineGuardHtml('<script>x</script>', 'Re-connect "now" & retry');
    assert.ok(!guardHtml.includes('<script>'), 'renderOfflineGuardHtml must escape HTML tags');
    assert.ok(guardHtml.includes('&lt;script&gt;x&lt;/script&gt;'));
});
