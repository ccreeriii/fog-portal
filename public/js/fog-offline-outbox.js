/* ==========================================================================
   FOG Portal v159 — Phase 2 Durable IndexedDB Offline Sync Outbox & Queue UI
   public/js/fog-offline-outbox.js

   Strict Security, Privacy & Data Integrity Contract:
   - Explicit HARD DENYLIST evaluated BEFORE allowlist (never queues Auth,
     Login/Logout, PIN/Pass, Bookings, Cover Board, FlameKeep/EmberCare,
     Admin/Settings/Backups, Directory PII, or FormData/binary uploads).
   - Explicit ALLOWLIST of verified Phase 2 JSON write endpoints only.
   - Private Journal: ONLY queues AES-256-GCM encrypted ciphertext payloads
     matching journal-crypto.js schema — strictly refuses plaintext fields.
   - Owner-scoped records (ownerId) prevent cross-user replay on shared devices;
     wiped via clearAll() on confirmed Sign Out, clearAuthenticatedClientState,
     and 401 session invalidation.
   - Reliable single-flight FIFO sync with X-Idempotency-Key replay safety,
     4xx failure isolation, 401 pause, and bounded exponential backoff.
   - 100% delegated event listeners & escapeHtml() (ZERO inline handlers).
   ========================================================================== */
(function (root, factory) {
    'use strict';

    const api = factory(root);

    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.FogOfflineOutbox = api;
    }
})(typeof window !== 'undefined' ? window : globalThis, function (window) {
    'use strict';

    const DB_NAME = 'fog_offline_outbox_db';
    const DB_VERSION = 1;
    const STORE_NAME = 'outbox';
    const LEGACY_QUEUE_KEY = 'fog_offline_queue';
    const MAX_QUEUE_ITEMS = 100;
    const MAX_BODY_BYTES = 128 * 1024;
    const BASE_BACKOFF_MS = 1000;
    const MAX_BACKOFF_MS = 60000;

    const ALLOWED_METHODS = new Set(['POST', 'PUT']);
    const BASE64_PATTERN = /^[A-Za-z0-9+/_-]+=*$/;

    // Hard denylist checked FIRST — defense in depth
    const DENYLIST_PATTERNS = Object.freeze([
        /^\/api\/(?:auth|login|logout|register|registration|sign[-_]?up|accounts?|account-claim|account-recovery|member-access|legal)(?:\/|$)/i,
        /^\/api\/(?:pin|pass)(?:\/|$)/i,
        /^\/api\/bookings(?:\/|$)/i,
        /^\/api\/facilitator-hub\/covers(?:\/|$)/i,
        /^\/api\/facilitator-hub\/prep(?:\/[1-9]\d*)?\/?$/i,
        /^\/api\/embercare(?:\/|$)/i,
        /^\/api\/(?:admin|settings|backups?|users|permissions|audit|activity|sites|spotlight|home\/spotlight)(?:\/|$)/i,
        /^\/api\/youth(?:\/|$)/i,
        /^\/api\/forms\/upload-image(?:\/|$)/i,
        /^\/api\/journal-security(?:\/|$)/i,
        /^\/api\/(?:ai|silas|inbox|communications|messages|broadcasts|small-groups|equip|events|event-roles|worship|discipleship|attendance|members?)(?:\/|$)/i,
        /\/(?:uploads?|images?|media|photos?|videos?|files?)(?:\/|$)/i
    ]);

    // Explicit Phase 2 allowlisted JSON write routes
    const ALLOWLIST_RULES = Object.freeze([
        {
            id: 'checkin',
            method: 'POST',
            pattern: /^\/api\/checkin$/i,
            getLabel: (body) => (body && body.is_walkin ? 'Walk-In Check-In' : 'Event Check-In')
        },
        {
            id: 'prayer-create',
            method: 'POST',
            pattern: /^\/api\/prayers$/i,
            getLabel: () => 'Prayer Wall'
        },
        {
            id: 'prayer-intercede',
            method: 'POST',
            pattern: /^\/api\/prayers\/[1-9]\d*\/intercede$/i,
            getLabel: () => 'Prayer Wall'
        },
        {
            id: 'prayer-covenant-daily',
            method: 'POST',
            pattern: /^\/api\/prayer-covenant\/daily-pal\/send$/i,
            getLabel: () => '21-Day Prayer Covenant'
        },
        {
            id: 'prayer-pals-send',
            method: 'POST',
            pattern: /^\/api\/prayer-pals\/send$/i,
            getLabel: () => '21-Day Prayer Covenant'
        },
        {
            id: 'facilitator-debrief',
            method: 'POST',
            pattern: /^\/api\/facilitator-hub\/debriefs$/i,
            getLabel: () => '30-Sec Debrief'
        },
        {
            id: 'facilitator-prep-ready',
            method: 'POST',
            pattern: /^\/api\/facilitator-hub\/prep\/[1-9]\d*\/ready$/i,
            getLabel: () => 'Weekly Prep Readiness'
        },
        {
            id: 'fog-form-submit',
            method: 'POST',
            pattern: /^\/api\/forms\/(?:public\/)?[a-z0-9][a-z0-9-]{0,127}\/submit$/i,
            allowPublic: true,
            getLabel: () => 'FOG Form Submission'
        },
        {
            id: 'journal-create',
            method: 'POST',
            pattern: /^\/api\/journals$/i,
            requireEncryptedJournal: true,
            getLabel: () => 'Private Journal'
        },
        {
            id: 'journal-update',
            method: 'PUT',
            pattern: /^\/api\/journals\/[1-9]\d*$/i,
            requireEncryptedJournal: true,
            getLabel: () => 'Private Journal'
        },
        {
            id: 'games-universal-submit',
            method: 'POST',
            pattern: /^\/api\/games\/universal-submit$/i,
            getLabel: (body) => (body && body.type === 'growth' ? 'Faith Quest XP' : 'Arcade XP')
        },
        {
            id: 'arcade-submit',
            method: 'POST',
            pattern: /^\/api\/arcade\/submit$/i,
            getLabel: () => 'Arcade XP'
        },
        {
            id: 'fq-leaderboard-submit',
            method: 'POST',
            pattern: /^\/api\/fq-leaderboard\/submit$/i,
            getLabel: () => 'Faith Quest Score'
        },
        {
            id: 'growth-games-submit',
            method: 'POST',
            pattern: /^\/api\/growth-games\/(?:verse-scramble|reflex|narrow-gate|emoji|crossword|trivia|whoami|verse-chain)\/submit$/i,
            getLabel: () => 'Faith Quest XP'
        },
        {
            id: 'growth-games-poll-vote',
            method: 'POST',
            pattern: /^\/api\/growth-games\/poll\/vote$/i,
            getLabel: () => 'Faith Quest Poll'
        },
        {
            id: 'ember-haven-water',
            method: 'POST',
            pattern: /^\/api\/ember-haven\/water$/i,
            getLabel: () => 'Ember Haven Watering'
        },
        {
            id: 'ember-haven-rescue-complete',
            method: 'POST',
            pattern: /^\/api\/ember-haven\/rescue\/complete$/i,
            getLabel: () => 'Ember Haven 3D Rescue'
        },
        {
            id: 'ember-haven-bless',
            method: 'POST',
            pattern: /^\/api\/ember-haven\/bless$/i,
            getLabel: () => 'Ember Haven Blessing'
        },
        {
            id: 'ember-haven-chapter-complete',
            method: 'POST',
            pattern: /^\/api\/ember-haven\/campaign\/chapters\/(?:[1-9]|10)\/complete$/i,
            getLabel: () => 'Alpha Youth 3D Chapter'
        },
        {
            id: 'koinonia-external-activity',
            method: 'POST',
            pattern: /^\/api\/koinonia\/activities\/external$/i,
            getLabel: () => 'Koinonia External Activity'
        },
        {
            id: 'koinonia-preferences',
            method: 'PUT',
            pattern: /^\/api\/koinonia\/preferences$/i,
            getLabel: () => 'Koinonia Privacy Preferences'
        },
        {
            id: 'koinonia-fellowship-cheer',
            method: 'POST',
            pattern: /^\/api\/koinonia\/fellowship\/cheer$/i,
            getLabel: () => 'Koinonia Encouragement'
        },
        {
            id: 'koinonia-story-complete',
            method: 'POST',
            pattern: /^\/api\/(?:koinonia|ember-haven)\/stories\/[a-z0-9][a-z0-9-]{0,63}\/complete$/i,
            getLabel: () => 'Koinonia Story Rescue'
        },
        {
            id: 'koinonia-story-level-complete',
            method: 'POST',
            pattern: /^\/api\/(?:koinonia|ember-haven)\/stories\/[a-z0-9][a-z0-9-]{0,63}\/levels\/[1-5]\/complete$/i,
            getLabel: () => 'Koinonia Story Level'
        },
        {
            id: 'koinonia-story-checkpoint',
            method: 'POST',
            pattern: /^\/api\/(?:koinonia|ember-haven)\/stories\/[a-z0-9][a-z0-9-]{0,63}\/save-checkpoint$/i,
            getLabel: () => 'Koinonia Story Checkpoint'
        },
        {
            id: 'koinonia-alpha-obby-checkpoint',
            method: 'POST',
            pattern: /^\/api\/(?:koinonia|ember-haven)\/alpha-obby\/(?:[1-9]|10)\/checkpoint$/i,
            getLabel: () => 'Alpha Youth Obby Checkpoint'
        },
        {
            id: 'koinonia-alpha-obby-complete',
            method: 'POST',
            pattern: /^\/api\/(?:koinonia|ember-haven)\/alpha-obby\/(?:[1-9]|10)\/complete$/i,
            getLabel: () => 'Alpha Youth Obby Run'
        },
        {
            id: 'koinonia-alpha-obby-responses',
            method: 'POST',
            pattern: /^\/api\/(?:koinonia|ember-haven)\/alpha-obby\/(?:[1-9]|10)\/responses$/i,
            getLabel: () => 'Alpha Youth Private Table Card Responses'
        }
    ]);

    const FORBIDDEN_CREDENTIAL_KEYS = new Set([
        'password',
        'passcode',
        'pin',
        'pinhash',
        'recoverykey',
        'recoverycode',
        'journalrecovery',
        'rawmasterkey',
        'masterkey',
        'authorization',
        'cookie',
        'sessionid',
        'passtoken',
        'secret'
    ]);

    const FORBIDDEN_JOURNAL_PLAINTEXT_KEYS = new Set([
        'title',
        'content',
        'mood',
        'plaintext',
        'plain',
        'text',
        'body',
        'note',
        'notes',
        'entry',
        'journal',
        'message',
        'passphrase',
        'password',
        'recoverykey',
        'recoverycode',
        'rawmasterkey',
        'masterkey'
    ]);

    const INLINE_BINARY_DATA_URL_PATTERN = /^data:(?:image|video|audio|application)\//i;

    let dbInstance = null;
    let dbInitPromise = null;
    let idbUnavailable = false;
    const memoryStore = new Map();
    let enqueueSequence = 0;

    let syncInFlightPromise = null;
    let rawFetchFn = null;
    let initialized = false;
    let delegatedListenersBound = false;
    let syncCompleteBannerTimer = null;
    let modalOpen = false;
    let bannerState = {
        syncing: false,
        syncingCount: 0,
        justSyncedCount: 0,
        pausedAuth: false
    };

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function generateUuid() {
        if (window && window.crypto && typeof window.crypto.randomUUID === 'function') {
            return window.crypto.randomUUID();
        }
        const bytes = new Uint8Array(16);
        if (window && window.crypto && typeof window.crypto.getRandomValues === 'function') {
            window.crypto.getRandomValues(bytes);
        } else {
            for (let i = 0; i < 16; i += 1) {
                bytes[i] = Math.floor(Math.random() * 256);
            }
        }
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }

    function normalizeKeyToken(key) {
        return String(key || '').toLowerCase().replace(/[^a-z0-9]/g, '');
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
                search: parsed.search || ''
            };
        } catch (_err) {
            return null;
        }
    }

    function readHeaderValue(headers, targetName) {
        if (!headers) return '';
        const lower = String(targetName || '').toLowerCase();
        if (typeof headers.get === 'function') {
            return String(headers.get(targetName) || headers.get(lower) || '');
        }
        if (Array.isArray(headers)) {
            for (let i = 0; i < headers.length; i += 1) {
                const pair = headers[i];
                if (Array.isArray(pair) && String(pair[0] || '').toLowerCase() === lower) {
                    return String(pair[1] || '');
                }
            }
            return '';
        }
        if (typeof headers === 'object') {
            const keys = Object.keys(headers);
            for (let i = 0; i < keys.length; i += 1) {
                if (keys[i].toLowerCase() === lower) {
                    return String(headers[keys[i]] || '');
                }
            }
        }
        return '';
    }

    function isBinaryOrFormDataBody(body, headers) {
        const contentType = readHeaderValue(headers, 'content-type').toLowerCase();
        if (
            contentType.includes('multipart/form-data') ||
            contentType.includes('application/octet-stream') ||
            contentType.startsWith('image/') ||
            contentType.startsWith('video/') ||
            contentType.startsWith('audio/')
        ) {
            return true;
        }
        if (body == null) return false;
        if (typeof FormData !== 'undefined' && body instanceof FormData) return true;
        if (typeof Blob !== 'undefined' && body instanceof Blob) return true;
        if (typeof File !== 'undefined' && body instanceof File) return true;
        if (typeof ArrayBuffer !== 'undefined' && (body instanceof ArrayBuffer || ArrayBuffer.isView(body))) return true;
        if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) return true;
        if (typeof ReadableStream !== 'undefined' && body instanceof ReadableStream) return true;
        if (typeof body === 'object' && body.constructor && body.constructor.name === 'FormData') return true;
        return false;
    }

    function hasForbiddenPayloadContent(value, depth) {
        const level = typeof depth === 'number' ? depth : 0;
        if (level > 12) return true;
        if (value === null || value === undefined) return false;
        if (typeof value === 'string') {
            return INLINE_BINARY_DATA_URL_PATTERN.test(value.trim());
        }
        if (typeof value !== 'object') return false;
        if (Array.isArray(value)) {
            for (let i = 0; i < value.length; i += 1) {
                if (hasForbiddenPayloadContent(value[i], level + 1)) return true;
            }
            return false;
        }
        const keys = Object.keys(value);
        for (let i = 0; i < keys.length; i += 1) {
            const k = keys[i];
            if (FORBIDDEN_CREDENTIAL_KEYS.has(normalizeKeyToken(k))) {
                return true;
            }
            if (hasForbiddenPayloadContent(value[k], level + 1)) {
                return true;
            }
        }
        return false;
    }

    function containsPlaintextJournalField(value, depth) {
        const level = typeof depth === 'number' ? depth : 0;
        if (level > 6 || !value || typeof value !== 'object') return false;
        if (Array.isArray(value)) {
            return value.some((item) => containsPlaintextJournalField(item, level + 1));
        }
        const keys = Object.keys(value);
        for (let i = 0; i < keys.length; i += 1) {
            const normalized = normalizeKeyToken(keys[i]);
            if (FORBIDDEN_JOURNAL_PLAINTEXT_KEYS.has(normalized)) {
                return true;
            }
            if (containsPlaintextJournalField(value[keys[i]], level + 1)) {
                return true;
            }
        }
        return false;
    }

    function isValidEncryptedJournalPayload(parsed) {
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return false;
        }
        if (containsPlaintextJournalField(parsed, 0)) {
            return false;
        }
        const entryUuid = typeof parsed.entry_uuid === 'string' ? parsed.entry_uuid.trim() : '';
        const cipherAlg = typeof parsed.cipher_alg === 'string' ? parsed.cipher_alg.trim() : '';
        const cryptoVersion = Number(parsed.crypto_version);
        const iv = typeof parsed.iv_b64 === 'string' ? parsed.iv_b64.trim() : '';
        const ciphertext = typeof parsed.ciphertext_b64 === 'string' ? parsed.ciphertext_b64.trim() : '';

        if (entryUuid.length < 8 || entryUuid.length > 128) return false;
        if (cryptoVersion !== 1) return false;
        if (cipherAlg !== 'AES-256-GCM') return false;
        if (iv.length < 12 || !BASE64_PATTERN.test(iv)) return false;
        if (ciphertext.length < 16 || !BASE64_PATTERN.test(ciphertext)) return false;
        return true;
    }

    function parseAndValidateJsonBody(rawBody, headers) {
        if (isBinaryOrFormDataBody(rawBody, headers)) {
            return { valid: false, reason: 'binary-or-formdata' };
        }

        let serialized = '';
        let parsed = null;
        if (typeof rawBody === 'string') {
            serialized = rawBody;
            try {
                parsed = JSON.parse(rawBody);
            } catch (_err) {
                return { valid: false, reason: 'invalid-json' };
            }
        } else if (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) {
            parsed = rawBody;
            try {
                serialized = JSON.stringify(rawBody);
            } catch (_err) {
                return { valid: false, reason: 'unserializable-body' };
            }
        } else {
            return { valid: false, reason: 'missing-json-body' };
        }

        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return { valid: false, reason: 'non-object-json-body' };
        }

        const byteLength = typeof TextEncoder === 'function'
            ? new TextEncoder().encode(serialized).byteLength
            : serialized.length;
        if (byteLength > MAX_BODY_BYTES) {
            return { valid: false, reason: 'body-too-large' };
        }

        if (hasForbiddenPayloadContent(parsed, 0)) {
            return { valid: false, reason: 'forbidden-payload-content' };
        }

        return { valid: true, parsed, bodyJson: serialized };
    }

    function isPathDenied(urlOrPath) {
        const parsed = parseUrl(urlOrPath);
        if (!parsed) return true;
        const { pathname } = parsed;
        if (!pathname.startsWith('/api/')) return true;
        for (let i = 0; i < DENYLIST_PATTERNS.length; i += 1) {
            if (DENYLIST_PATTERNS[i].test(pathname)) {
                return true;
            }
        }
        return false;
    }

    function getCurrentOwnerId(explicitOwnerId) {
        if (typeof explicitOwnerId === 'string' && explicitOwnerId.trim()) {
            return explicitOwnerId.trim();
        }
        if (typeof explicitOwnerId === 'number' && Number.isSafeInteger(explicitOwnerId) && explicitOwnerId > 0) {
            return `youth:${explicitOwnerId}`;
        }
        const member = window && window.currentMember;
        if (member && Number.isSafeInteger(Number(member.id)) && Number(member.id) > 0) {
            return `youth:${Number(member.id)}`;
        }
        const user = window && typeof window.currentUser === 'string' ? window.currentUser.trim() : '';
        if (user && user.toLowerCase() !== 'guest' && window.koinoniaAuthStatus !== 'unauthenticated') {
            return `user:${user.toLowerCase()}`;
        }
        return null;
    }

    function classifyMutation(urlOrPath, method, options) {
        const verb = String(method || (options && options.method) || 'GET').toUpperCase();
        if (!ALLOWED_METHODS.has(verb)) {
            return { allowed: false, reason: 'method-not-allowed' };
        }

        const parsedUrl = parseUrl(urlOrPath);
        if (!parsedUrl) {
            return { allowed: false, reason: 'invalid-url' };
        }

        const { pathname } = parsedUrl;
        if (isPathDenied(pathname)) {
            return { allowed: false, pathname, reason: 'denylisted' };
        }

        let matchedRule = null;
        for (let i = 0; i < ALLOWLIST_RULES.length; i += 1) {
            const rule = ALLOWLIST_RULES[i];
            if (rule.method === verb && rule.pattern.test(pathname)) {
                matchedRule = rule;
                break;
            }
        }
        if (!matchedRule) {
            return { allowed: false, pathname, reason: 'not-allowlisted' };
        }

        const opts = options && typeof options === 'object' ? options : {};
        const bodyCheck = parseAndValidateJsonBody(opts.body, opts.headers);
        if (!bodyCheck.valid) {
            return { allowed: false, pathname, rule: matchedRule, reason: bodyCheck.reason };
        }

        if (matchedRule.requireEncryptedJournal && !isValidEncryptedJournalPayload(bodyCheck.parsed)) {
            return { allowed: false, pathname, rule: matchedRule, reason: 'journal-plaintext-or-invalid-ciphertext' };
        }

        const resolvedOwner = getCurrentOwnerId(opts.ownerId);
        const ownerId = resolvedOwner || (matchedRule.allowPublic ? 'public' : null);
        if (!ownerId) {
            return { allowed: false, pathname, rule: matchedRule, reason: 'missing-owner' };
        }

        const label = typeof matchedRule.getLabel === 'function'
            ? matchedRule.getLabel(bodyCheck.parsed)
            : 'Offline Action';

        return {
            allowed: true,
            ruleId: matchedRule.id,
            method: verb,
            url: pathname,
            ownerId,
            label,
            bodyJson: bodyCheck.bodyJson,
            parsedBody: bodyCheck.parsed,
            reason: 'allowlisted'
        };
    }

    function canQueue(urlOrPath, method, options) {
        return classifyMutation(urlOrPath, method, options).allowed;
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
                        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
                        store.createIndex('ownerId', 'ownerId', { unique: false });
                        store.createIndex('status', 'status', { unique: false });
                        store.createIndex('createdAt', 'createdAt', { unique: false });
                    }
                };
                req.onsuccess = (evt) => {
                    dbInstance = evt.target.result;
                    dbInstance.onversionchange = () => {
                        try { dbInstance.close(); } catch (_err) {}
                        dbInstance = null;
                        dbInitPromise = null;
                    };
                    resolve(dbInstance);
                };
                req.onerror = () => {
                    idbUnavailable = true;
                    resolve(null);
                };
                req.onblocked = () => resolve(null);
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

    async function putRecord(record) {
        memoryStore.set(record.id, { ...record });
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

    async function deleteRecord(id) {
        memoryStore.delete(id);
        const db = await openDb();
        if (!db) return true;
        return new Promise((resolve) => {
            try {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                const req = store.delete(id);
                req.onsuccess = () => resolve(true);
                req.onerror = () => resolve(false);
            } catch (_err) {
                resolve(false);
            }
        });
    }

    async function readAllRecords() {
        const db = await openDb();
        if (db) {
            const fromDb = await new Promise((resolve) => {
                try {
                    const tx = db.transaction(STORE_NAME, 'readonly');
                    const store = tx.objectStore(STORE_NAME);
                    if (typeof store.getAll === 'function') {
                        const req = store.getAll();
                        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
                        req.onerror = () => resolve(null);
                    } else {
                        const rows = [];
                        const req = store.openCursor();
                        req.onsuccess = (evt) => {
                            const cursor = evt.target.result;
                            if (!cursor) {
                                resolve(rows);
                                return;
                            }
                            if (cursor.value) rows.push(cursor.value);
                            cursor.continue();
                        };
                        req.onerror = () => resolve(null);
                    }
                } catch (_err) {
                    resolve(null);
                }
            });
            if (Array.isArray(fromDb)) {
                memoryStore.clear();
                for (let i = 0; i < fromDb.length; i += 1) {
                    const item = fromDb[i];
                    if (item && item.id) memoryStore.set(item.id, item);
                }
                return fromDb.slice().sort(compareRecordsFifo);
            }
        }
        return Array.from(memoryStore.values()).sort(compareRecordsFifo);
    }

    function compareRecordsFifo(a, b) {
        const tA = String((a && a.createdAt) || '');
        const tB = String((b && b.createdAt) || '');
        if (tA < tB) return -1;
        if (tA > tB) return 1;
        const seqA = Number(a && a.seq) || 0;
        const seqB = Number(b && b.seq) || 0;
        if (seqA !== seqB) return seqA - seqB;
        const idA = String((a && a.id) || '');
        const idB = String((b && b.id) || '');
        return idA < idB ? -1 : (idA > idB ? 1 : 0);
    }

    function filterItemsForActiveOwner(items, explicitOwnerId) {
        const activeOwner = getCurrentOwnerId(explicitOwnerId);
        return items.filter((item) => {
            if (!item || !item.ownerId) return false;
            if (item.ownerId === 'public') return true;
            return Boolean(activeOwner && item.ownerId === activeOwner);
        });
    }

    async function list(options) {
        const opts = options && typeof options === 'object' ? options : {};
        const allItems = await readAllRecords();
        if (opts.allOwners === true) {
            return allItems;
        }
        return filterItemsForActiveOwner(allItems, opts.ownerId);
    }

    async function enqueue(urlOrPath, options) {
        const opts = options && typeof options === 'object' ? options : {};
        const classification = classifyMutation(urlOrPath, opts.method || 'POST', opts);
        if (!classification.allowed) {
            return null;
        }

        const existing = await readAllRecords();
        if (existing.length >= MAX_QUEUE_ITEMS) {
            return null;
        }

        const nowIso = new Date().toISOString();
        const id = generateUuid();
        const idempotencyKey = generateUuid();
        enqueueSequence += 1;
        const record = {
            id,
            idempotencyKey,
            seq: enqueueSequence,
            ownerId: classification.ownerId,
            method: classification.method,
            url: classification.url,
            label: typeof opts.label === 'string' && opts.label.trim() ? opts.label.trim() : classification.label,
            bodyJson: classification.bodyJson,
            headers: { 'Content-Type': 'application/json' },
            status: 'pending',
            attempts: 0,
            lastError: null,
            nextRetryAt: 0,
            createdAt: nowIso,
            updatedAt: nowIso
        };

        const ok = await putRecord(record);
        if (!ok) return null;

        bannerState.justSyncedCount = 0;
        emitOutboxUpdated();
        void updateBannerUI();
        if (modalOpen) {
            void renderModal();
        }
        return record;
    }

    function buildQueuedResponse(record) {
        const ResponseCtor = (window && window.Response) || (typeof Response === 'function' ? Response : null);
        const payload = {
            ok: true,
            success: true,
            queuedOffline: true,
            offlineQueued: true,
            queueId: record ? record.id : null,
            idempotencyKey: record ? record.idempotencyKey : null,
            label: record ? record.label : 'Offline Action',
            message: 'Saved offline — will sync automatically when back online.'
        };
        const body = JSON.stringify(payload);
        const headers = {
            'Content-Type': 'application/json; charset=utf-8',
            'X-FOG-Offline-Queued': '1'
        };
        if (ResponseCtor) {
            return new ResponseCtor(body, {
                status: 202,
                statusText: 'Accepted (Saved Offline)',
                headers
            });
        }
        return {
            ok: true,
            status: 202,
            statusText: 'Accepted (Saved Offline)',
            headers: {
                get: (name) => {
                    const key = Object.keys(headers).find((h) => h.toLowerCase() === String(name || '').toLowerCase());
                    return key ? headers[key] : null;
                }
            },
            json: async () => JSON.parse(body),
            text: async () => body,
            clone: () => buildQueuedResponse(record)
        };
    }

    async function migrateLegacyQueue(explicitOwnerId) {
        let raw = null;
        try {
            if (!window || !window.localStorage) return 0;
            raw = window.localStorage.getItem(LEGACY_QUEUE_KEY);
        } catch (_err) {
            return 0;
        }
        if (raw === null) return 0;

        let migrated = 0;
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                for (let i = 0; i < parsed.length; i += 1) {
                    const legacy = parsed[i];
                    if (!legacy || typeof legacy !== 'object') continue;
                    if (legacy.state === 'quarantined') continue;
                    const path = legacy.path || legacy.url;
                    const method = legacy.method || 'POST';
                    const body = legacy.body;
                    let legacyOwner = explicitOwnerId || null;
                    if (!legacyOwner && legacy.owner && legacy.owner.memberId) {
                        legacyOwner = `youth:${legacy.owner.memberId}`;
                    } else if (!legacyOwner && legacy.owner && legacy.owner.username) {
                        legacyOwner = `user:${String(legacy.owner.username).trim().toLowerCase()}`;
                    }
                    const record = await enqueue(path, {
                        method,
                        body,
                        ownerId: legacyOwner
                    });
                    if (record) migrated += 1;
                }
            }
        } catch (_err) {}

        try {
            window.localStorage.removeItem(LEGACY_QUEUE_KEY);
        } catch (_err) {}

        return migrated;
    }

    function sanitizeErrorMessage(rawMessage, fallback) {
        const clean = String(rawMessage || fallback || 'Unable to sync this action.')
            .replace(/[\r\n\t]+/g, ' ')
            .replace(/\s{2,}/g, ' ')
            .trim();
        if (!clean) return fallback || 'Unable to sync this action.';
        return clean.length > 180 ? `${clean.slice(0, 177)}...` : clean;
    }

    function computeBackoffMs(attempts) {
        const exponent = Math.max(0, Math.min(Number(attempts) || 1, 6) - 1);
        return Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, exponent));
    }

    function resolveFetchFunction(options) {
        if (options && typeof options.fetchFn === 'function') return options.fetchFn;
        if (typeof rawFetchFn === 'function') return rawFetchFn;
        if (window && typeof window.__fogRawFetch === 'function') return window.__fogRawFetch;
        if (window && typeof window.fetch === 'function') return window.fetch.bind(window);
        if (typeof fetch === 'function') return fetch;
        return null;
    }

    function isOnlineNow(options) {
        if (options && options.assumeOnline === true) return true;
        if (window && window.navigator && window.navigator.onLine === false) return false;
        return true;
    }

    async function runSyncAll(options) {
        const opts = options && typeof options === 'object' ? options : {};
        if (!isOnlineNow(opts)) {
            await updateBannerUI();
            return { synced: 0, failed: 0, remaining: (await list(opts)).length, pausedAuth: false, offline: true };
        }

        const fetchImpl = resolveFetchFunction(opts);
        if (!fetchImpl) {
            return { synced: 0, failed: 0, remaining: (await list(opts)).length, pausedAuth: false };
        }

        const ownedItems = await list({ ownerId: opts.ownerId });
        const nowMs = Date.now();
        const runnable = ownedItems.filter((item) => {
            if (!item) return false;
            if (opts.includeFailed === true && item.status === 'failed') return true;
            if (item.status !== 'pending' && item.status !== 'syncing') return false;
            if (!opts.force && Number(item.nextRetryAt || 0) > nowMs) return false;
            return true;
        });

        if (runnable.length === 0) {
            bannerState.syncing = false;
            bannerState.syncingCount = 0;
            await updateBannerUI();
            return {
                synced: 0,
                failed: ownedItems.filter((i) => i.status === 'failed').length,
                remaining: ownedItems.length,
                pausedAuth: bannerState.pausedAuth
            };
        }

        bannerState.syncing = true;
        bannerState.syncingCount = runnable.length;
        bannerState.pausedAuth = false;
        bannerState.justSyncedCount = 0;
        clearTimeout(syncCompleteBannerTimer);
        await updateBannerUI();
        if (modalOpen) void renderModal();

        let syncedCount = 0;
        let failedCount = 0;
        let pausedAuth = false;

        for (let i = 0; i < runnable.length; i += 1) {
            const item = runnable[i];
            if (!isOnlineNow(opts)) break;

            const syncingItem = {
                ...item,
                status: 'syncing',
                updatedAt: new Date().toISOString()
            };
            await putRecord(syncingItem);
            if (modalOpen) void renderModal();

            let response;
            try {
                response = await fetchImpl(item.url, {
                    method: item.method,
                    credentials: 'same-origin',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Idempotency-Key': item.idempotencyKey,
                        'X-FOG-Offline-Sync': '1'
                    },
                    body: item.bodyJson
                });
            } catch (_networkErr) {
                const nextAttempts = (Number(item.attempts) || 0) + 1;
                await putRecord({
                    ...item,
                    status: 'pending',
                    attempts: nextAttempts,
                    lastError: 'Connection lost during sync — will retry automatically.',
                    nextRetryAt: Date.now() + computeBackoffMs(nextAttempts),
                    updatedAt: new Date().toISOString()
                });
                break;
            }

            const status = Number(response && response.status) || 0;
            const replayed = Boolean(
                response &&
                response.headers &&
                typeof response.headers.get === 'function' &&
                response.headers.get('X-Idempotency-Replayed') === '1'
            );

            if ((status >= 200 && status < 300) || replayed) {
                await deleteRecord(item.id);
                syncedCount += 1;
                continue;
            }

            if (status === 401) {
                pausedAuth = true;
                bannerState.pausedAuth = true;
                await putRecord({
                    ...item,
                    status: 'pending',
                    lastError: 'Session expired — sign in to resume syncing your saved actions.',
                    nextRetryAt: 0,
                    updatedAt: new Date().toISOString()
                });
                break;
            }

            let serverMsg = '';
            if (response && typeof response.json === 'function') {
                try {
                    const errBody = await response.json();
                    serverMsg = (errBody && (errBody.error || errBody.message)) || '';
                } catch (_parseErr) {}
            }

            if (status >= 400 && status < 500 && status !== 408 && status !== 429) {
                // Permanent 4xx failure — isolate so subsequent FIFO items still sync!
                const nextAttempts = (Number(item.attempts) || 0) + 1;
                await putRecord({
                    ...item,
                    status: 'failed',
                    attempts: nextAttempts,
                    lastError: sanitizeErrorMessage(serverMsg, `Request rejected (HTTP ${status}).`),
                    nextRetryAt: 0,
                    updatedAt: new Date().toISOString()
                });
                failedCount += 1;
                continue;
            }

            // Transient 5xx / 408 / 429 — keep pending with bounded backoff
            const nextAttempts = (Number(item.attempts) || 0) + 1;
            await putRecord({
                ...item,
                status: 'pending',
                attempts: nextAttempts,
                lastError: sanitizeErrorMessage(serverMsg, `Server busy (HTTP ${status || 'network'}) — retrying shortly.`),
                nextRetryAt: Date.now() + computeBackoffMs(nextAttempts),
                updatedAt: new Date().toISOString()
            });
            break;
        }

        bannerState.syncing = false;
        bannerState.syncingCount = 0;

        const afterItems = await list({ ownerId: opts.ownerId });
        const remainingPending = afterItems.filter((it) => it.status === 'pending' || it.status === 'syncing').length;
        const remainingFailed = afterItems.filter((it) => it.status === 'failed').length;

        if (syncedCount > 0 && remainingPending === 0 && remainingFailed === 0 && !pausedAuth) {
            bannerState.justSyncedCount = syncedCount;
            clearTimeout(syncCompleteBannerTimer);
            syncCompleteBannerTimer = setTimeout(() => {
                bannerState.justSyncedCount = 0;
                void updateBannerUI();
            }, 3000);
            if (window && typeof window.refreshActiveTabAfterOfflineSync === 'function') {
                try {
                    window.refreshActiveTabAfterOfflineSync();
                } catch (_refreshErr) {}
            }
        }

        emitOutboxUpdated();
        await updateBannerUI();
        if (modalOpen) {
            await renderModal();
        }

        return {
            synced: syncedCount,
            failed: failedCount,
            remaining: afterItems.length,
            pausedAuth
        };
    }

    function syncAll(options) {
        if (syncInFlightPromise) {
            return syncInFlightPromise;
        }
        syncInFlightPromise = runSyncAll(options)
            .catch(() => ({ synced: 0, failed: 0, remaining: 0, pausedAuth: false }))
            .finally(() => {
                syncInFlightPromise = null;
            });
        return syncInFlightPromise;
    }

    async function retryItem(id, options) {
        if (!id) return false;
        const allItems = await readAllRecords();
        const target = allItems.find((it) => it && it.id === id);
        if (!target) return false;
        await putRecord({
            ...target,
            status: 'pending',
            lastError: null,
            nextRetryAt: 0,
            updatedAt: new Date().toISOString()
        });
        bannerState.pausedAuth = false;
        emitOutboxUpdated();
        await updateBannerUI();
        if (modalOpen) await renderModal();
        if (isOnlineNow(options)) {
            await syncAll({ ...(options || {}), force: true });
        }
        return true;
    }

    async function discardItem(id) {
        if (!id) return false;
        await deleteRecord(id);
        emitOutboxUpdated();
        await updateBannerUI();
        if (modalOpen) await renderModal();
        return true;
    }

    async function clearAll() {
        memoryStore.clear();
        bannerState.syncing = false;
        bannerState.syncingCount = 0;
        bannerState.justSyncedCount = 0;
        bannerState.pausedAuth = false;
        clearTimeout(syncCompleteBannerTimer);
        try {
            if (window && window.localStorage) {
                window.localStorage.removeItem(LEGACY_QUEUE_KEY);
            }
        } catch (_err) {}

        const db = await openDb();
        if (db) {
            await new Promise((resolve) => {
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

        emitOutboxUpdated();
        await updateBannerUI();
        if (modalOpen) {
            closeModal();
        }
        return true;
    }

    function emitOutboxUpdated() {
        if (!window || typeof window.dispatchEvent !== 'function' || typeof CustomEvent !== 'function') return;
        try {
            window.dispatchEvent(new CustomEvent('fog:outbox-updated'));
        } catch (_err) {}
    }

    function formatItemTimestamp(isoStr) {
        if (!isoStr) return '';
        try {
            const d = new Date(isoStr);
            if (Number.isNaN(d.getTime())) return String(isoStr);
            return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) +
                ' · ' +
                d.toLocaleDateString([], { month: 'short', day: 'numeric' });
        } catch (_err) {
            return String(isoStr);
        }
    }

    async function getSummary(options) {
        const items = await list(options);
        let pending = 0;
        let syncing = 0;
        let failed = 0;
        for (let i = 0; i < items.length; i += 1) {
            const st = items[i] && items[i].status;
            if (st === 'failed') failed += 1;
            else if (st === 'syncing') syncing += 1;
            else pending += 1;
        }
        return {
            total: items.length,
            pending,
            syncing,
            failed,
            items
        };
    }

    function computeBannerDescriptor(summary, isOffline) {
        const total = summary ? summary.total : 0;
        const failed = summary ? summary.failed : 0;

        if (!isOffline && bannerState.syncing && bannerState.syncingCount > 0) {
            return {
                visible: true,
                stateClass: 'is-syncing',
                html: `<span class="fog-offline-banner-text">🔄 Syncing ${escapeHtml(bannerState.syncingCount)} offline action(s)...</span>`
            };
        }

        if (!isOffline && bannerState.justSyncedCount > 0 && total === 0) {
            return {
                visible: true,
                stateClass: 'is-reconnected',
                html: `<span class="fog-offline-banner-text">✅ All ${escapeHtml(bannerState.justSyncedCount)} offline action(s) synced</span>`
            };
        }

        if (!isOffline && (failed > 0 || (bannerState.pausedAuth && total > 0))) {
            const attentionCount = failed > 0 ? failed : total;
            return {
                visible: true,
                stateClass: 'is-attention',
                html: `<span class="fog-offline-banner-text">⚠️ ${escapeHtml(attentionCount)} offline action(s) need attention</span><button type="button" class="fog-offline-banner-btn" data-outbox-open="1">Review</button>`
            };
        }

        if (isOffline) {
            if (total > 0) {
                return {
                    visible: true,
                    stateClass: 'is-queued',
                    html: `<span class="fog-offline-banner-text">📡 Offline Mode · ${escapeHtml(total)} saved to sync</span><button type="button" class="fog-offline-banner-btn" data-outbox-open="1">View Queue</button>`
                };
            }
            return {
                visible: true,
                stateClass: '',
                html: '<span class="fog-offline-banner-text">📡 Offline Mode — Showing saved data (some live tools paused)</span>'
            };
        }

        return { visible: false, stateClass: '', html: '' };
    }

    async function updateBannerUI() {
        const doc = window && window.document;
        if (!doc) return;
        const banner = doc.getElementById('offlineBanner');
        if (!banner) return;

        const offlineFlag = Boolean(
            (window.navigator && window.navigator.onLine === false) ||
            window.koinoniaAuthStatus === 'offline-readonly' ||
            (window.koinoniaAuthStatus === 'checking' && window.koinoniaReadOnlyLock && window.navigator && window.navigator.onLine === false)
        );

        const summary = await getSummary();
        const isSignedOutOffline = Boolean(offlineFlag && window.koinoniaAuthStatus === 'unauthenticated');
        const descriptor = isSignedOutOffline
            ? {
                visible: true,
                stateClass: '',
                html: '<span class="fog-offline-banner-text">📡 Offline Mode — Reconnect to sign in</span>'
            }
            : computeBannerDescriptor(summary, offlineFlag);

        banner.classList.remove('is-reconnected', 'is-syncing', 'is-attention', 'is-queued');
        if (descriptor.visible) {
            if (descriptor.stateClass) {
                banner.classList.add(descriptor.stateClass);
            }
            banner.innerHTML = descriptor.html;
            banner.style.display = 'flex';
            if (doc.body) doc.body.classList.add('is-offline');
        } else {
            const showingReconnectToast = Boolean(
                window.OfflineManager &&
                window.OfflineManager.showingReconnectToast &&
                !offlineFlag
            );
            if (!showingReconnectToast) {
                banner.style.display = 'none';
                if (doc.body) doc.body.classList.remove('is-offline');
            }
        }
    }

    function buildModalListHtml(items) {
        if (!Array.isArray(items) || items.length === 0) {
            return [
                '<div class="fog-outbox-empty" role="status">',
                '  <div class="fog-outbox-empty-icon" aria-hidden="true">✅</div>',
                '  <p class="fog-outbox-empty-title">Your offline sync queue is empty</p>',
                '  <p class="fog-outbox-empty-copy">Actions saved while offline appear here and sync automatically once you reconnect.</p>',
                '</div>'
            ].join('\n');
        }

        return items.map((item) => {
            const status = item.status === 'failed'
                ? 'failed'
                : (item.status === 'syncing' ? 'syncing' : 'pending');
            const badgeLabel = status === 'failed'
                ? 'Needs Attention'
                : (status === 'syncing' ? 'Syncing' : 'Pending');
            const safeId = escapeHtml(item.id);
            const safeLabel = escapeHtml(item.label || 'Offline Action');
            const safeTime = escapeHtml(formatItemTimestamp(item.createdAt));
            const safeError = item.lastError
                ? `<p class="fog-outbox-item-error">${escapeHtml(item.lastError)}</p>`
                : '';

            return [
                `<article class="fog-outbox-item fog-outbox-item--${escapeHtml(status)}" data-outbox-item-id="${safeId}">`,
                '  <div class="fog-outbox-item-top">',
                '    <div class="fog-outbox-item-meta">',
                `      <h4 class="fog-outbox-item-label">${safeLabel}</h4>`,
                `      <span class="fog-outbox-item-time">${safeTime}</span>`,
                '    </div>',
                `    <span class="fog-outbox-badge fog-outbox-badge--${escapeHtml(status)}">${escapeHtml(badgeLabel)}</span>`,
                '  </div>',
                safeError,
                '  <div class="fog-outbox-item-actions">',
                `    <button type="button" class="fog-outbox-btn fog-outbox-btn--primary" data-outbox-retry="${safeId}" ${status === 'syncing' ? 'disabled' : ''}>Retry</button>`,
                `    <button type="button" class="fog-outbox-btn fog-outbox-btn--ghost" data-outbox-discard="${safeId}" ${status === 'syncing' ? 'disabled' : ''}>Discard</button>`,
                '  </div>',
                '</article>'
            ].join('\n');
        }).join('\n');
    }

    async function renderModal() {
        const doc = window && window.document;
        if (!doc) return;
        const listEl = doc.getElementById('fogOfflineOutboxList');
        const summaryEl = doc.getElementById('fogOfflineOutboxSummary');
        const syncAllBtn = doc.getElementById('fogOfflineOutboxSyncAllBtn');
        if (!listEl) return;

        const summary = await getSummary();
        listEl.innerHTML = buildModalListHtml(summary.items);

        if (summaryEl) {
            if (summary.total === 0) {
                summaryEl.textContent = 'All caught up — no pending offline actions.';
            } else {
                const parts = [];
                if (summary.pending + summary.syncing > 0) parts.push(`${summary.pending + summary.syncing} pending`);
                if (summary.failed > 0) parts.push(`${summary.failed} needing attention`);
                summaryEl.textContent = `${summary.total} queued action(s): ${parts.join(' · ')}`;
            }
        }

        if (syncAllBtn) {
            const offlineNow = Boolean(window.navigator && window.navigator.onLine === false);
            syncAllBtn.disabled = summary.total === 0 || bannerState.syncing || offlineNow;
            syncAllBtn.textContent = bannerState.syncing ? 'Syncing…' : 'Sync All Now';
        }
    }

    async function openModal() {
        const doc = window && window.document;
        if (!doc) return;
        const modal = doc.getElementById('fogOfflineOutboxModal');
        if (!modal) return;
        modalOpen = true;
        modal.classList.add('active');
        modal.setAttribute('aria-hidden', 'false');
        if (doc.body) doc.body.classList.add('fog-outbox-modal-open');
        await renderModal();
    }

    function closeModal() {
        const doc = window && window.document;
        if (!doc) return;
        const modal = doc.getElementById('fogOfflineOutboxModal');
        modalOpen = false;
        if (modal) {
            modal.classList.remove('active');
            modal.setAttribute('aria-hidden', 'true');
        }
        if (doc.body) doc.body.classList.remove('fog-outbox-modal-open');
    }

    function bindDelegatedUiListeners() {
        const doc = window && window.document;
        if (!doc || delegatedListenersBound) return;
        delegatedListenersBound = true;

        doc.addEventListener('click', (evt) => {
            const target = evt.target && typeof evt.target.closest === 'function' ? evt.target : null;
            if (!target) return;

            if (target.closest('[data-outbox-open]')) {
                evt.preventDefault();
                void openModal();
                return;
            }

            if (target.closest('[data-outbox-close]')) {
                evt.preventDefault();
                closeModal();
                return;
            }

            if (target.id === 'fogOfflineOutboxModal') {
                evt.preventDefault();
                closeModal();
                return;
            }

            const retryBtn = target.closest('[data-outbox-retry]');
            if (retryBtn) {
                evt.preventDefault();
                const itemId = retryBtn.getAttribute('data-outbox-retry');
                void retryItem(itemId);
                return;
            }

            const discardBtn = target.closest('[data-outbox-discard]');
            if (discardBtn) {
                evt.preventDefault();
                const itemId = discardBtn.getAttribute('data-outbox-discard');
                void discardItem(itemId);
                return;
            }

            if (target.closest('[data-outbox-sync-all]')) {
                evt.preventDefault();
                void syncAll({ force: true, includeFailed: true });
            }
        });

        doc.addEventListener('keydown', (evt) => {
            if (evt.key === 'Escape' && modalOpen) {
                closeModal();
            }
        });
    }

    function init(options) {
        const opts = options && typeof options === 'object' ? options : {};
        if (typeof opts.fetchFn === 'function') {
            rawFetchFn = opts.fetchFn;
        }
        bindDelegatedUiListeners();

        if (!initialized && window && typeof window.addEventListener === 'function') {
            initialized = true;

            window.addEventListener('online', () => {
                if (!window.OfflineManager) {
                    void syncAll({ force: true });
                }
            });

            window.addEventListener('offline', () => {
                void updateBannerUI();
            });

            window.addEventListener('fog:auth-ready', () => {
                bannerState.pausedAuth = false;
                if (isOnlineNow()) {
                    void migrateLegacyQueue().then(() => syncAll({ force: true }));
                } else {
                    void updateBannerUI();
                }
            });

            window.addEventListener('fog:auth-cleared', () => {
                void updateBannerUI();
            });

            if (window.document && typeof window.document.addEventListener === 'function') {
                window.document.addEventListener('visibilitychange', () => {
                    if (window.document.visibilityState === 'visible' && isOnlineNow()) {
                        void syncAll();
                    }
                });
            }
        }

        void migrateLegacyQueue().then(() => updateBannerUI());
    }

    return {
        DB_NAME,
        DB_VERSION,
        STORE_NAME,
        LEGACY_QUEUE_KEY,
        escapeHtml,
        isPathDenied,
        isValidEncryptedJournalPayload,
        classifyMutation,
        canQueue,
        getCurrentOwnerId,
        enqueue,
        list,
        getSummary,
        buildQueuedResponse,
        buildModalListHtml,
        computeBannerDescriptor,
        migrateLegacyQueue,
        syncAll,
        retryItem,
        discardItem,
        clearAll,
        updateBannerUI,
        openModal,
        closeModal,
        renderModal,
        init
    };
});
