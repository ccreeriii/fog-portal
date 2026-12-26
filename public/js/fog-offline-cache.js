/* ==========================================================================
   FOG Portal v158 — Privacy-Scoped Non-PII IndexedDB Read Cache
   public/js/fog-offline-cache.js

   Strict Privacy & Security Contract:
   - Explicit HARD DENYLIST checked BEFORE allowlist (never caches PII, PIN,
     pastoral care, E2EE journal, Silas AI, admin, backups, or auth data).
   - Explicit ALLOWLIST of non-PII GET endpoints only (default-deny).
   - Member-scoped keys (member:<id>) prevent shared-device leakage; self-ID
     endpoints verify path ID === active member ID.
   - Immediately wiped via clearAll() on Sign Out, clearAuthenticatedClientState,
     and HTTP 401 session resets.
   - Zero inline event handlers; strict escapeHtml() for offline guard UI.
   ========================================================================== */
(function (root, factory) {
    'use strict';

    const api = factory(root);

    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.FogOfflineCache = api;
    }
})(typeof window !== 'undefined' ? window : globalThis, function (window) {
    'use strict';

    const DB_NAME = 'fog_offline_read_cache';
    const DB_VERSION = 1;
    const STORE_NAME = 'read_snapshots';
    const MAX_ENTRY_BYTES = 512 * 1024;
    const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

    const ONLINE_ONLY_MESSAGE = 'Requires an internet connection — reconnect to use this feature.';

    // Hard denylist evaluated FIRST — defense in depth against any accidental match
    const DENYLIST_PATTERNS = Object.freeze([
        /^\/api\/youth\/?$/i,
        /^\/api\/youth\/export/i,
        /^\/api\/youth\/profile(?:\/|$)/i,
        /^\/api\/youth\/[^/]+\/(?!history\/?$)/i,
        /^\/api\/youth\/[^/]+\/?$/i,
        /^\/api\/embercare(?:\/|$)/i,
        /^\/api\/journal(?:\/|$)/i,
        /^\/api\/ai(?:\/|$)/i,
        /^\/api\/admin(?:\/|$)/i,
        /^\/api\/backups?(?:\/|$)/i,
        /^\/api\/pin(?:\/|$)/i,
        /^\/api\/auth(?:\/|$)/i,
        /^\/api\/pass(?:\/|$)/i,
        /^\/api\/login(?:\/|$)/i,
        /^\/api\/logout(?:\/|$)/i,
        /^\/api\/register(?:\/|$)/i,
        /^\/api\/forms\/[^/]+\/responses(?:\/|$)/i,
        /^\/api\/(?:attendance|activity|audit|users|permissions|inbox|communications|messages|broadcasts)(?:\/|$)/i,
        /^\/api\/events\/[^/]+\/(?:analytics|roster|attendance|checkins?|prereg)/i,
        /^\/api\/equip\/admin(?:\/|$)/i,
        /^\/api\/bookings(?:\/(?!meta\/?$)|$)/i,
        /^\/api\/facilitator-hub\/(?:overview|debriefs?|covers?)(?:\/|$)/i
    ]);

    // Public/shared non-PII GET endpoints (stored under scope 'public')
    const PUBLIC_ALLOWLIST_PATHS = new Set([
        '/api/sites',
        '/api/readings/today',
        '/api/readings/snippet',
        '/api/liturgical/today',
        '/api/help/faq'
    ]);

    // Member-scoped non-PII GET endpoints (stored under scope 'member:<id>')
    const MEMBER_EXACT_ALLOWLIST_PATHS = new Set([
        '/api/growth-journey/me',
        '/api/home/spotlight',
        '/api/prayer-covenant/daily-pal',
        '/api/prayer-requests',
        '/api/events',
        '/api/calendar/feed',
        '/api/bookings/meta',
        '/api/forms/my-submissions',
        '/api/ministries',
        '/api/small-groups',
        '/api/worship/songs',
        '/api/worship/setlists',
        '/api/equip/courses',
        '/api/equip/my-progress',
        '/api/facilitator-hub/prep',
        '/api/ember-haven/state',
        '/api/ember-haven/campaign',
        '/api/koinonia/mirror',
        '/api/koinonia/places',
        '/api/koinonia/preferences',
        '/api/koinonia/fellowship/cheers',
        '/api/koinonia/activities/categories',
        '/api/koinonia/activities/external',
        '/api/koinonia/stories',
        '/api/ember-haven/stories'
    ]);

    // Parameterized non-PII member-scoped content patterns (non-PII read guides / song setlists)
    const MEMBER_CONTENT_PATTERNS = Object.freeze([
        /^\/api\/worship\/setlists\/([1-9]\d*)\/songs$/i,
        /^\/api\/equip\/courses\/([1-9]\d*)$/i,
        /^\/api\/(?:koinonia|ember-haven)\/alpha-obby\/(?:[1-9]|10)$/i
    ]);

    // Self-ID member-scoped endpoints (path :id MUST strictly equal currentMemberId)
    const SELF_ID_ALLOWLIST_PATTERNS = Object.freeze([
        /^\/api\/youth\/([1-9]\d*)\/history$/i,
        /^\/api\/discipleship\/member-progress\/([1-9]\d*)$/i,
        /^\/api\/discipleship\/next-step\/([1-9]\d*)$/i,
        /^\/api\/gamification\/points\/([1-9]\d*)$/i,
        /^\/api\/forms\/member\/([1-9]\d*)\/participations$/i
    ]);

    const FORBIDDEN_FIELD_PATTERN = /(?:password|passcode|pin_hash|token|secret|credential|authorization|cookie|session|unique[_-]?pass[_-]?id|pass[_-]?token|google[_-]?id|facebook[_-]?id|encrypted[_-]?body)/i;

    let dbInstance = null;
    let dbInitPromise = null;
    let idbUnavailable = false;
    const memoryStore = new Map();

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function normalizeMemberId(candidate) {
        if (candidate != null && candidate !== '') {
            const num = Number(candidate);
            if (Number.isSafeInteger(num) && num > 0) return num;
        }
        const member = window && window.currentMember;
        if (member && member.id != null) {
            const num = Number(member.id);
            if (Number.isSafeInteger(num) && num > 0) return num;
        }
        return null;
    }

    function parseUrl(urlOrPath) {
        if (typeof urlOrPath !== 'string' || !urlOrPath.trim()) return null;
        try {
            const origin = (window && window.location && window.location.origin && window.location.origin !== 'null')
                ? window.location.origin
                : 'http://localhost';
            const parsed = new URL(urlOrPath.trim(), origin);
            if (parsed.origin !== origin) return null;
            const pathname = parsed.pathname.length > 1 && parsed.pathname.endsWith('/')
                ? parsed.pathname.slice(0, -1)
                : parsed.pathname;
            return {
                pathname,
                search: parsed.search || '',
                searchParams: parsed.searchParams
            };
        } catch (_err) {
            return null;
        }
    }

    function buildNormalizedQuery(pathname, searchParams) {
        if (!searchParams) return '';
        const allowedParams = [];
        if (pathname === '/api/calendar/feed') {
            ['start', 'end', 'site_id'].forEach((key) => {
                const val = searchParams.get(key);
                if (val !== null && val !== '') allowedParams.push([key, val]);
            });
        } else if (pathname === '/api/sites') {
            const inc = searchParams.get('include_inactive');
            if (inc === '1' || inc === 'true') allowedParams.push(['include_inactive', '1']);
        }
        if (allowedParams.length === 0) return '';
        const params = new URLSearchParams(allowedParams);
        return `?${params.toString()}`;
    }

    function isPathDenied(urlOrPath) {
        const parsed = parseUrl(urlOrPath);
        if (!parsed) return true;
        const { pathname, searchParams } = parsed;
        if (!pathname.startsWith('/api/')) return true;

        // Never cache quiz answer keys or admin query variants
        if (searchParams && (searchParams.get('include_answers') === '1' || searchParams.get('include_answers') === 'true')) {
            return true;
        }

        for (let i = 0; i < DENYLIST_PATTERNS.length; i += 1) {
            if (DENYLIST_PATTERNS[i].test(pathname)) {
                return true;
            }
        }
        return false;
    }

    function classifyRequest(urlOrPath, method, explicitMemberId) {
        const verb = String(method || 'GET').toUpperCase();
        if (verb !== 'GET') {
            return { allowed: false, scope: null, cacheKey: null, normalizedPath: '', reason: 'non-get' };
        }

        const parsed = parseUrl(urlOrPath);
        if (!parsed) {
            return { allowed: false, scope: null, cacheKey: null, normalizedPath: '', reason: 'invalid-url' };
        }

        const { pathname, searchParams } = parsed;
        if (isPathDenied(urlOrPath)) {
            return { allowed: false, scope: null, cacheKey: null, normalizedPath: pathname, reason: 'denylisted' };
        }

        const querySuffix = buildNormalizedQuery(pathname, searchParams);
        const normalizedPath = `${pathname}${querySuffix}`;

        if (PUBLIC_ALLOWLIST_PATHS.has(pathname)) {
            return {
                allowed: true,
                scope: 'public',
                scopeKey: 'public',
                cacheKey: `public::${normalizedPath}`,
                fallbackCacheKey: querySuffix ? `public::${pathname}` : null,
                normalizedPath,
                pathname,
                reason: 'allowlisted-public'
            };
        }

        const memberId = normalizeMemberId(explicitMemberId);

        if (MEMBER_EXACT_ALLOWLIST_PATHS.has(pathname)) {
            if (!memberId) {
                return { allowed: false, scope: 'member', cacheKey: null, normalizedPath, reason: 'missing-member-scope' };
            }
            const scopeKey = `member:${memberId}`;
            return {
                allowed: true,
                scope: 'member',
                scopeKey,
                cacheKey: `${scopeKey}::${normalizedPath}`,
                fallbackCacheKey: querySuffix ? `${scopeKey}::${pathname}` : null,
                normalizedPath,
                pathname,
                reason: 'allowlisted-member'
            };
        }

        for (let i = 0; i < MEMBER_CONTENT_PATTERNS.length; i += 1) {
            if (MEMBER_CONTENT_PATTERNS[i].test(pathname)) {
                if (!memberId) {
                    return { allowed: false, scope: 'member', cacheKey: null, normalizedPath, reason: 'missing-member-scope' };
                }
                const scopeKey = `member:${memberId}`;
                return {
                    allowed: true,
                    scope: 'member',
                    scopeKey,
                    cacheKey: `${scopeKey}::${pathname}`,
                    fallbackCacheKey: null,
                    normalizedPath: pathname,
                    pathname,
                    reason: 'allowlisted-content'
                };
            }
        }

        for (let i = 0; i < SELF_ID_ALLOWLIST_PATTERNS.length; i += 1) {
            const match = pathname.match(SELF_ID_ALLOWLIST_PATTERNS[i]);
            if (match) {
                const targetId = Number(match[1]);
                if (!memberId || targetId !== memberId) {
                    return { allowed: false, scope: 'member', cacheKey: null, normalizedPath: pathname, reason: 'other-member-denied' };
                }
                const scopeKey = `member:${memberId}`;
                return {
                    allowed: true,
                    scope: 'member',
                    scopeKey,
                    cacheKey: `${scopeKey}::${pathname}`,
                    fallbackCacheKey: null,
                    normalizedPath: pathname,
                    pathname,
                    reason: 'allowlisted-self'
                };
            }
        }

        return { allowed: false, scope: null, cacheKey: null, normalizedPath: pathname, reason: 'not-allowlisted' };
    }

    function canCache(urlOrPath, method, explicitMemberId) {
        return classifyRequest(urlOrPath, method || 'GET', explicitMemberId).allowed;
    }

    function sanitizePayload(value, depth) {
        const level = typeof depth === 'number' ? depth : 0;
        if (level > 8) return null;
        if (value === null || value === undefined) return value;
        if (typeof value !== 'object') return value;
        if (Array.isArray(value)) {
            return value.map((item) => sanitizePayload(item, level + 1));
        }
        const clean = {};
        const keys = Object.keys(value);
        for (let i = 0; i < keys.length; i += 1) {
            const k = keys[i];
            if (FORBIDDEN_FIELD_PATTERN.test(k)) continue;
            const v = value[k];
            if (typeof v === 'function') continue;
            clean[k] = sanitizePayload(v, level + 1);
        }
        return clean;
    }

    function openDb() {
        if (idbUnavailable || !window || !window.indexedDB) {
            return Promise.resolve(null);
        }
        if (dbInstance) {
            return Promise.resolve(dbInstance);
        }
        if (dbInitPromise) {
            return dbInitPromise;
        }

        dbInitPromise = new Promise((resolve) => {
            try {
                const req = window.indexedDB.open(DB_NAME, DB_VERSION);
                req.onupgradeneeded = (evt) => {
                    const db = evt.target.result;
                    if (!db.objectStoreNames.contains(STORE_NAME)) {
                        const store = db.createObjectStore(STORE_NAME, { keyPath: 'cacheKey' });
                        store.createIndex('scopeKey', 'scopeKey', { unique: false });
                    }
                };
                req.onsuccess = (evt) => {
                    dbInstance = evt.target.result;
                    dbInstance.onversionchange = () => {
                        try { dbInstance.close(); } catch (_e) {}
                        dbInstance = null;
                        dbInitPromise = null;
                    };
                    resolve(dbInstance);
                };
                req.onerror = () => {
                    idbUnavailable = true;
                    resolve(null);
                };
                req.onblocked = () => {
                    resolve(null);
                };
            } catch (_err) {
                idbUnavailable = true;
                resolve(null);
            }
        }).catch(() => {
            idbUnavailable = true;
            return null;
        });

        return dbInitPromise;
    }

    async function writeRecord(record) {
        memoryStore.set(record.cacheKey, record);
        const db = await openDb();
        if (!db) return true;
        return new Promise((resolve) => {
            try {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                const req = store.put(record);
                req.onsuccess = () => resolve(true);
                req.onerror = () => resolve(false);
            } catch (_err) {
                resolve(false);
            }
        });
    }

    async function readRecord(cacheKey) {
        const db = await openDb();
        if (db) {
            const fromDb = await new Promise((resolve) => {
                try {
                    const tx = db.transaction(STORE_NAME, 'readonly');
                    const store = tx.objectStore(STORE_NAME);
                    const req = store.get(cacheKey);
                    req.onsuccess = () => resolve(req.result || null);
                    req.onerror = () => resolve(null);
                } catch (_err) {
                    resolve(null);
                }
            });
            if (fromDb) {
                memoryStore.set(cacheKey, fromDb);
                return fromDb;
            }
        }
        return memoryStore.get(cacheKey) || null;
    }

    async function put(urlOrPath, data, options) {
        const opts = options && typeof options === 'object' ? options : {};
        if (opts.status != null && Number(opts.status) !== 200) {
            return false;
        }
        const classification = classifyRequest(urlOrPath, opts.method || 'GET', opts.memberId);
        if (!classification.allowed || !classification.cacheKey) {
            return false;
        }
        if (data === undefined || data === null) {
            return false;
        }

        const sanitized = sanitizePayload(data, 0);
        let serialized = '';
        try {
            serialized = JSON.stringify(sanitized);
        } catch (_err) {
            return false;
        }
        if (!serialized || serialized.length > MAX_ENTRY_BYTES) {
            return false;
        }

        const nowMs = Date.now();
        const savedAt = new Date(nowMs).toISOString();
        const record = {
            cacheKey: classification.cacheKey,
            scopeKey: classification.scopeKey,
            path: classification.normalizedPath,
            pathname: classification.pathname,
            data: sanitized,
            savedAt,
            savedAtMs: nowMs
        };

        const wrotePrimary = await writeRecord(record);
        // Also mirror query-parameterized reads (e.g. /api/calendar/feed?start=...&end=...)
        // under the base path so offline fallback works smoothly across month switches.
        if (classification.fallbackCacheKey) {
            await writeRecord({
                ...record,
                cacheKey: classification.fallbackCacheKey
            });
        }
        return wrotePrimary;
    }

    function isRecordFresh(record, maxAgeMs) {
        if (!record || typeof record !== 'object') return false;
        const limit = typeof maxAgeMs === 'number' && maxAgeMs > 0 ? maxAgeMs : MAX_AGE_MS;
        const savedAtMs = Number(record.savedAtMs || 0);
        if (!Number.isFinite(savedAtMs) || savedAtMs <= 0) return true;
        return (Date.now() - savedAtMs) <= limit;
    }

    async function get(urlOrPath, options) {
        const opts = options && typeof options === 'object' ? options : {};
        const classification = classifyRequest(urlOrPath, opts.method || 'GET', opts.memberId);
        if (!classification.allowed || !classification.cacheKey) {
            return null;
        }

        let record = await readRecord(classification.cacheKey);
        if (!record && classification.fallbackCacheKey) {
            record = await readRecord(classification.fallbackCacheKey);
        }
        if (!record || record.scopeKey !== classification.scopeKey) {
            return null;
        }
        if (!isRecordFresh(record, opts.maxAgeMs)) {
            return null;
        }
        return record;
    }

    function buildCachedResponse(entry) {
        const ResponseCtor = (window && window.Response) || (typeof Response === 'function' ? Response : null);
        const body = JSON.stringify(entry && entry.data !== undefined ? entry.data : null);
        const headers = {
            'Content-Type': 'application/json; charset=utf-8',
            'X-FOG-Offline-Cache': '1',
            'X-FOG-Offline-Saved-At': String((entry && entry.savedAt) || new Date().toISOString())
        };
        if (ResponseCtor) {
            return new ResponseCtor(body, {
                status: 200,
                statusText: 'OK (Offline Cache)',
                headers
            });
        }
        return {
            ok: true,
            status: 200,
            statusText: 'OK (Offline Cache)',
            headers: {
                get: (name) => {
                    const key = Object.keys(headers).find((h) => h.toLowerCase() === String(name || '').toLowerCase());
                    return key ? headers[key] : null;
                }
            },
            json: async () => JSON.parse(body),
            text: async () => body,
            clone: () => buildCachedResponse(entry)
        };
    }

    async function clearMember(memberId) {
        const id = normalizeMemberId(memberId);
        if (!id) return false;
        const targetScope = `member:${id}`;
        for (const [k, v] of memoryStore.entries()) {
            if (v && v.scopeKey === targetScope) {
                memoryStore.delete(k);
            }
        }
        const db = await openDb();
        if (!db) return true;
        return new Promise((resolve) => {
            try {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                const req = store.openCursor();
                req.onsuccess = (evt) => {
                    const cursor = evt.target.result;
                    if (!cursor) {
                        resolve(true);
                        return;
                    }
                    if (cursor.value && cursor.value.scopeKey === targetScope) {
                        cursor.delete();
                    }
                    cursor.continue();
                };
                req.onerror = () => resolve(false);
            } catch (_err) {
                resolve(false);
            }
        });
    }

    async function clearAll() {
        memoryStore.clear();
        const db = await openDb();
        if (!db) return true;
        return new Promise((resolve) => {
            try {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                const req = store.clear();
                req.onsuccess = () => resolve(true);
                req.onerror = () => resolve(false);
            } catch (_err) {
                resolve(false);
            }
        });
    }

    function isOfflineMode() {
        const navOffline = Boolean(window && window.navigator && window.navigator.onLine === false);
        const statusOffline = Boolean(window && window.koinoniaAuthStatus === 'offline-readonly');
        return navOffline || statusOffline;
    }

    function getOnlineOnlyMessage(featureName) {
        const clean = typeof featureName === 'string' ? featureName.trim() : '';
        if (!clean) return ONLINE_ONLY_MESSAGE;
        return `${clean}: ${ONLINE_ONLY_MESSAGE}`;
    }

    function renderOfflineGuardHtml(title, detail) {
        const safeTitle = escapeHtml(title || 'Internet Connection Required');
        const safeDetail = escapeHtml(detail || ONLINE_ONLY_MESSAGE);
        return [
            '<div class="fog-offline-guard-card" role="status" aria-live="polite">',
            '  <div class="fog-offline-guard-icon" aria-hidden="true">📡</div>',
            `  <h3 class="fog-offline-guard-title">${safeTitle}</h3>`,
            `  <p class="fog-offline-guard-copy">${safeDetail}</p>`,
            '</div>'
        ].join('\n');
    }

    return {
        DB_NAME,
        DB_VERSION,
        STORE_NAME,
        ONLINE_ONLY_MESSAGE,
        escapeHtml,
        isPathDenied,
        classifyRequest,
        canCache,
        put,
        get,
        buildCachedResponse,
        clearMember,
        clearAll,
        isOfflineMode,
        getOnlineOnlyMessage,
        renderOfflineGuardHtml
    };
});
