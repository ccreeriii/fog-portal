/* ==========================================================================
   FOG Portal v160 — Phase 3 2027 Outreach Offline Check-In Pack Manager
   public/js/fog-offline-checkin.js

   Strict Privacy, Security & Data Integrity Contract:
   - Defense-in-depth client allowlist strips ANY unexpected/PII fields,
     retaining ONLY `id`, `full_name`, `qr_code`, `affiliation_type`, and
     `home_site_id` for members (NEVER email, mobile, phone, birthday, age,
     address, parents_name, social_media, password, or pastoral notes).
   - Owner-scoped records (`ownerId::event:<id>`) isolate packs per signed-in
     leader on shared outreach devices.
   - Strict 24-hour TTL (`expiresAt <= downloadedAt + 24h`) enforced on every
     lookup, boot, and Check-In tab open, with immediate auto-purge.
   - 1-tap `Purge` and instant `clearAll()` wipe on Sign Out,
     `clearAuthenticatedClientState`, and HTTP 401 session resets.
   - 100% delegated `data-offline-pack-*` listeners & strict `escapeHtml()`
     (ZERO inline event handlers).
   ========================================================================== */
(function (root, factory) {
    'use strict';

    const api = factory(root);

    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.FogOfflineCheckin = api;
    }
})(typeof window !== 'undefined' ? window : globalThis, function (window) {
    'use strict';

    const DB_NAME = 'fog_offline_checkin_packs_db';
    const DB_VERSION = 1;
    const STORE_NAME = 'packs';
    const PACK_TTL_MS = 24 * 60 * 60 * 1000;
    const SEARCH_MIN_CHARS = 3;
    const SEARCH_LIMIT = 15;

    let dbInstance = null;
    let dbInitPromise = null;
    let idbUnavailable = false;
    const memoryStore = new Map();
    const postSyncHintEvents = new Set();
    let loadingEventId = null;
    let lastErrorByEvent = new Map();
    let rawFetchFn = null;
    let initialized = false;
    let delegatedListenersBound = false;

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function parsePositiveInt(value) {
        if (typeof value === 'number') {
            return Number.isSafeInteger(value) && value > 0 ? value : null;
        }
        const str = String(value == null ? '' : value).trim();
        if (!/^[1-9]\d*$/.test(str)) return null;
        const num = Number(str);
        return Number.isSafeInteger(num) && num > 0 ? num : null;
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

    function makePackKey(ownerId, eventId) {
        return `${ownerId}::event:${eventId}`;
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
        if (options && typeof options.isOnline === 'boolean') return options.isOnline;
        if (window && window.koinoniaAuthStatus === 'offline-readonly') return false;
        if (window && window.navigator && window.navigator.onLine === false) return false;
        return true;
    }

    function sanitizeMember(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const id = parsePositiveInt(raw.id);
        if (!id) return null;
        const fullName = String(raw.full_name != null ? raw.full_name : (raw.name != null ? raw.name : '')).trim();
        const qrCode = raw.qr_code == null ? '' : String(raw.qr_code).trim();
        const affiliationType = raw.affiliation_type == null || String(raw.affiliation_type).trim() === ''
            ? null
            : String(raw.affiliation_type).trim();
        const homeSiteId = raw.home_site_id == null || raw.home_site_id === ''
            ? null
            : parsePositiveInt(raw.home_site_id);

        // Strict 5-field allowlist — defense-in-depth zero-PII enforcement
        return {
            id,
            full_name: fullName,
            qr_code: qrCode,
            affiliation_type: affiliationType,
            home_site_id: homeSiteId
        };
    }

    function sanitizeEvent(raw, fallbackEventId) {
        const src = raw && typeof raw === 'object' ? raw : {};
        const id = parsePositiveInt(src.id) || parsePositiveInt(fallbackEventId);
        return {
            id,
            name: String(src.name || 'Event').trim(),
            event_date: String(src.event_date || '').trim(),
            time_start: String(src.time_start || '').trim(),
            venue: String(src.venue || '').trim(),
            site_id: src.site_id == null || src.site_id === '' ? null : parsePositiveInt(src.site_id),
            site_other: src.site_other == null ? '' : String(src.site_other).trim()
        };
    }

    function sanitizeSite(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const id = parsePositiveInt(raw.id);
        if (!id) return null;
        return {
            id,
            name: String(raw.name || '').trim(),
            area: String(raw.area || '').trim()
        };
    }

    function normalizeUniqueIdList(arr) {
        if (!Array.isArray(arr)) return [];
        const seen = new Set();
        const out = [];
        for (let i = 0; i < arr.length; i += 1) {
            const id = parsePositiveInt(arr[i]);
            if (id && !seen.has(id)) {
                seen.add(id);
                out.push(id);
            }
        }
        return out;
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
                        const store = db.createObjectStore(STORE_NAME, { keyPath: 'packKey' });
                        store.createIndex('ownerId', 'ownerId', { unique: false });
                        store.createIndex('eventId', 'eventId', { unique: false });
                        store.createIndex('expiresAt', 'expiresAt', { unique: false });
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
        memoryStore.set(record.packKey, record);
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

    async function getRecord(packKey) {
        const db = await openDb();
        if (db) {
            const fromDb = await new Promise((resolve) => {
                try {
                    const tx = db.transaction(STORE_NAME, 'readonly');
                    const store = tx.objectStore(STORE_NAME);
                    const req = store.get(packKey);
                    req.onsuccess = () => resolve(req.result || null);
                    req.onerror = () => resolve(undefined);
                } catch (_err) {
                    resolve(undefined);
                }
            });
            if (fromDb !== undefined) {
                if (fromDb) memoryStore.set(packKey, fromDb);
                else memoryStore.delete(packKey);
                return fromDb;
            }
        }
        return memoryStore.get(packKey) || null;
    }

    async function deleteRecord(packKey) {
        memoryStore.delete(packKey);
        const db = await openDb();
        if (!db) return true;
        return new Promise((resolve) => {
            try {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                const req = store.delete(packKey);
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
                    const rec = fromDb[i];
                    if (rec && rec.packKey) memoryStore.set(rec.packKey, rec);
                }
                return fromDb;
            }
        }
        return Array.from(memoryStore.values());
    }

    function emitPackUpdated(detail) {
        if (!window || typeof window.dispatchEvent !== 'function' || typeof CustomEvent !== 'function') return;
        try {
            window.dispatchEvent(new CustomEvent('fog:offline-checkin-pack-updated', { detail: detail || {} }));
        } catch (_err) {}
    }

    function isPackExpired(pack, nowMs) {
        const now = Number.isFinite(nowMs) ? nowMs : Date.now();
        const expiresAt = Number(pack && pack.expiresAt);
        return !Number.isFinite(expiresAt) || now >= expiresAt;
    }

    async function downloadPack(eventId, options) {
        const opts = options && typeof options === 'object' ? options : {};
        const parsedEventId = parsePositiveInt(eventId);
        if (!parsedEventId) {
            throw new Error('Select a valid event first.');
        }

        const ownerId = getCurrentOwnerId(opts.ownerId);
        if (!ownerId) {
            throw new Error('Sign in as an authorized leader to download an Offline Check-In Pack.');
        }

        const fetchImpl = resolveFetchFunction(opts);
        if (!fetchImpl) {
            throw new Error('Network fetch is unavailable.');
        }

        loadingEventId = parsedEventId;
        lastErrorByEvent.delete(parsedEventId);
        void renderPackBar(parsedEventId, opts);

        try {
            const response = await fetchImpl(`/api/events/${encodeURIComponent(parsedEventId)}/offline-checkin-pack`, {
                method: 'GET',
                credentials: 'same-origin',
                cache: 'no-store',
                headers: { Accept: 'application/json' }
            });

            let payload = null;
            if (response && typeof response.json === 'function') {
                try {
                    payload = await response.json();
                } catch (_parseErr) {
                    payload = null;
                }
            }

            if (!response || !response.ok || !payload || payload.ok !== true) {
                const msg = (payload && (payload.error || payload.message)) ||
                    (response && response.status === 403
                        ? 'You do not have permission to download an Offline Check-In Pack.'
                        : 'Unable to download Offline Check-In Pack.');
                throw new Error(msg);
            }

            const downloadedAt = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
            const maxExpiresAt = downloadedAt + PACK_TTL_MS;
            const serverExpiresMs = payload.expiresAt ? Date.parse(payload.expiresAt) : NaN;
            const expiresAt = Number.isFinite(serverExpiresMs) && serverExpiresMs > downloadedAt
                ? Math.min(serverExpiresMs, maxExpiresAt)
                : maxExpiresAt;

            const members = Array.isArray(payload.members)
                ? payload.members.map(sanitizeMember).filter(Boolean)
                : [];
            const sites = Array.isArray(payload.sites)
                ? payload.sites.map(sanitizeSite).filter(Boolean)
                : [];
            const preRegisteredIds = normalizeUniqueIdList(payload.preRegisteredIds);
            const checkedInIds = normalizeUniqueIdList(payload.checkedInIds);

            const packKey = makePackKey(ownerId, parsedEventId);
            const record = {
                packKey,
                ownerId,
                eventId: parsedEventId,
                event: sanitizeEvent(payload.event, parsedEventId),
                members,
                preRegisteredIds,
                checkedInIds,
                localCheckedInIds: [],
                sites,
                memberCount: members.length,
                generatedAt: typeof payload.generatedAt === 'string' && payload.generatedAt
                    ? payload.generatedAt
                    : new Date(downloadedAt).toISOString(),
                downloadedAt,
                expiresAt
            };

            await putRecord(record);
            postSyncHintEvents.delete(parsedEventId);
            lastErrorByEvent.delete(parsedEventId);
            emitPackUpdated({ action: 'download', eventId: parsedEventId, memberCount: members.length });
            return record;
        } catch (err) {
            const errMsg = err && err.message ? err.message : 'Unable to download Offline Check-In Pack.';
            lastErrorByEvent.set(parsedEventId, errMsg);
            throw err;
        } finally {
            if (loadingEventId === parsedEventId) {
                loadingEventId = null;
            }
            void renderPackBar(parsedEventId, opts);
        }
    }

    async function getPack(eventId, options) {
        const opts = options && typeof options === 'object' ? options : {};
        const parsedEventId = parsePositiveInt(eventId);
        if (!parsedEventId) return null;

        const ownerId = getCurrentOwnerId(opts.ownerId);
        if (!ownerId) return null;

        const packKey = makePackKey(ownerId, parsedEventId);
        const record = await getRecord(packKey);
        if (!record) return null;

        if (record.ownerId !== ownerId || isPackExpired(record, opts.nowMs)) {
            await deleteRecord(packKey);
            postSyncHintEvents.delete(parsedEventId);
            emitPackUpdated({ action: 'expired', eventId: parsedEventId });
            return null;
        }

        return record;
    }

    async function listPacks(options) {
        const opts = options && typeof options === 'object' ? options : {};
        const ownerId = getCurrentOwnerId(opts.ownerId);
        if (!ownerId) return [];

        const allRecords = await readAllRecords();
        const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
        const valid = [];

        for (let i = 0; i < allRecords.length; i += 1) {
            const rec = allRecords[i];
            if (!rec || !rec.packKey) continue;
            if (isPackExpired(rec, nowMs)) {
                await deleteRecord(rec.packKey);
                if (rec.eventId) postSyncHintEvents.delete(Number(rec.eventId));
                continue;
            }
            if (rec.ownerId === ownerId) {
                valid.push(rec);
            }
        }

        return valid.sort((a, b) => Number(b.downloadedAt || 0) - Number(a.downloadedAt || 0));
    }

    async function purgeExpired(options) {
        const opts = options && typeof options === 'object' ? options : {};
        const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
        const allRecords = await readAllRecords();
        let purgedCount = 0;

        for (let i = 0; i < allRecords.length; i += 1) {
            const rec = allRecords[i];
            if (!rec || !rec.packKey) continue;
            if (isPackExpired(rec, nowMs)) {
                await deleteRecord(rec.packKey);
                if (rec.eventId) postSyncHintEvents.delete(Number(rec.eventId));
                purgedCount += 1;
            }
        }

        if (purgedCount > 0) {
            emitPackUpdated({ action: 'purge-expired', purgedCount });
        }
        return purgedCount;
    }

    async function purgePack(eventId, options) {
        const opts = options && typeof options === 'object' ? options : {};
        const parsedEventId = parsePositiveInt(eventId);
        const ownerId = getCurrentOwnerId(opts.ownerId);
        if (!parsedEventId || !ownerId) return false;

        const packKey = makePackKey(ownerId, parsedEventId);
        await deleteRecord(packKey);
        postSyncHintEvents.delete(parsedEventId);
        lastErrorByEvent.delete(parsedEventId);
        emitPackUpdated({ action: 'purge', eventId: parsedEventId });
        await renderPackBar(parsedEventId, opts);
        return true;
    }

    async function clearAll() {
        memoryStore.clear();
        postSyncHintEvents.clear();
        lastErrorByEvent.clear();
        loadingEventId = null;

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

        emitPackUpdated({ action: 'clear-all' });
        await renderPackBar(getSelectedEventIdFromDom());
        return true;
    }

    function annotateMemberWithPackState(member, pack) {
        const preRegSet = new Set(pack.preRegisteredIds || []);
        const serverCheckedSet = new Set(pack.checkedInIds || []);
        const localCheckedSet = new Set(pack.localCheckedInIds || []);
        const isCheckedInOnline = serverCheckedSet.has(member.id);
        const isCheckedInOffline = !isCheckedInOnline && localCheckedSet.has(member.id);

        return {
            id: member.id,
            full_name: member.full_name,
            qr_code: member.qr_code,
            affiliation_type: member.affiliation_type,
            home_site_id: member.home_site_id,
            isPreReg: preRegSet.has(member.id),
            isCheckedIn: isCheckedInOnline || isCheckedInOffline,
            isCheckedInOffline
        };
    }

    async function findMemberByQr(eventId, rawCode, options) {
        const pack = await getPack(eventId, options);
        if (!pack || !Array.isArray(pack.members)) return null;

        const cleaned = String(rawCode == null ? '' : rawCode).trim();
        if (!cleaned) return null;
        const lower = cleaned.toLowerCase();

        // 1. Exact case-insensitive match on canonical qr_code
        for (let i = 0; i < pack.members.length; i += 1) {
            const member = pack.members[i];
            if (member && member.qr_code && member.qr_code.toLowerCase() === lower) {
                return annotateMemberWithPackState(member, pack);
            }
        }

        // 2. Fallback match on pure numeric youth_id format (e.g. "42")
        const numericId = parsePositiveInt(cleaned);
        if (numericId) {
            for (let i = 0; i < pack.members.length; i += 1) {
                const member = pack.members[i];
                if (member && Number(member.id) === numericId) {
                    return annotateMemberWithPackState(member, pack);
                }
            }
        }

        return null;
    }

    async function searchMembers(eventId, query, options) {
        const opts = options && typeof options === 'object' ? options : {};
        const trimmed = String(query == null ? '' : query).trim();
        if (trimmed.length < SEARCH_MIN_CHARS) return [];

        const pack = await getPack(eventId, opts);
        if (!pack || !Array.isArray(pack.members)) return [];

        const limit = parsePositiveInt(opts.limit) || SEARCH_LIMIT;
        const lowerQuery = trimmed.toLowerCase();
        const tokens = lowerQuery.split(/\s+/).filter(Boolean);
        if (tokens.length === 0) return [];

        const preRegSet = new Set(pack.preRegisteredIds || []);
        const matched = [];

        for (let i = 0; i < pack.members.length; i += 1) {
            const member = pack.members[i];
            if (!member) continue;
            const nameLower = String(member.full_name || '').toLowerCase();
            const qrLower = String(member.qr_code || '').toLowerCase();
            const combined = `${nameLower} ${qrLower}`;
            const allTokensMatch = tokens.every((tok) => combined.includes(tok));
            if (!allTokensMatch) continue;

            const exactQr = qrLower === lowerQuery;
            const startsName = nameLower.startsWith(lowerQuery);
            const isPreReg = preRegSet.has(member.id);
            const rank = (exactQr ? 0 : startsName ? 1 : 2) * 10 + (isPreReg ? 0 : 1);
            matched.push({ rank, member });
        }

        matched.sort((a, b) => {
            if (a.rank !== b.rank) return a.rank - b.rank;
            return String(a.member.full_name || '').localeCompare(String(b.member.full_name || ''));
        });

        return matched
            .slice(0, limit)
            .map((entry) => annotateMemberWithPackState(entry.member, pack));
    }

    async function isAlreadyCheckedIn(eventId, youthId, options) {
        const parsedYouthId = parsePositiveInt(youthId);
        if (!parsedYouthId) return false;
        const pack = await getPack(eventId, options);
        if (!pack) return false;
        const serverSet = new Set(pack.checkedInIds || []);
        const localSet = new Set(pack.localCheckedInIds || []);
        return serverSet.has(parsedYouthId) || localSet.has(parsedYouthId);
    }

    async function markLocalCheckedIn(eventId, youthId, options) {
        const parsedYouthId = parsePositiveInt(youthId);
        if (!parsedYouthId) return null;
        const pack = await getPack(eventId, options);
        if (!pack) return null;

        const existingLocal = normalizeUniqueIdList(pack.localCheckedInIds);
        const existingServer = new Set(pack.checkedInIds || []);
        if (!existingServer.has(parsedYouthId) && !existingLocal.includes(parsedYouthId)) {
            existingLocal.push(parsedYouthId);
        }

        const updated = {
            ...pack,
            localCheckedInIds: existingLocal
        };
        await putRecord(updated);
        emitPackUpdated({ action: 'local-checkin', eventId: pack.eventId, youthId: parsedYouthId });
        await renderPackBar(pack.eventId, options);
        return updated;
    }

    async function getOfflineStats(eventId, options) {
        const pack = await getPack(eventId, options);
        if (!pack) return null;

        const preRegSet = new Set(pack.preRegisteredIds || []);
        const allCheckedSet = new Set([
            ...(pack.checkedInIds || []),
            ...(pack.localCheckedInIds || [])
        ]);

        let preRegArrived = 0;
        let walkins = 0;
        allCheckedSet.forEach((uid) => {
            if (preRegSet.has(uid)) preRegArrived += 1;
            else walkins += 1;
        });

        const preRegTotal = preRegSet.size;
        const arrived = allCheckedSet.size;
        const turnoutRate = preRegTotal > 0 ? Math.min(100, (preRegArrived / preRegTotal) * 100) : null;
        const localPendingCount = (pack.localCheckedInIds || []).filter((uid) => !(pack.checkedInIds || []).includes(uid)).length;

        return {
            arrived,
            preRegTotal,
            preRegArrived,
            walkins,
            newWalkins: 0,
            turnoutRate,
            localPendingCount,
            checkedInIds: Array.from(allCheckedSet)
        };
    }

    async function handlePostOfflineSync(options) {
        const opts = options && typeof options === 'object' ? options : {};
        const packs = await listPacks(opts);
        let syncedAnyPack = false;

        for (let i = 0; i < packs.length; i += 1) {
            const pack = packs[i];
            const localIds = normalizeUniqueIdList(pack.localCheckedInIds);
            if (localIds.length > 0) {
                const mergedCheckedIn = normalizeUniqueIdList([
                    ...(pack.checkedInIds || []),
                    ...localIds
                ]);
                await putRecord({
                    ...pack,
                    checkedInIds: mergedCheckedIn,
                    localCheckedInIds: []
                });
                postSyncHintEvents.add(Number(pack.eventId));
                syncedAnyPack = true;
            }
        }

        const selectedEventId = parsePositiveInt(opts.eventId) || getSelectedEventIdFromDom();
        if (selectedEventId) {
            await renderPackBar(selectedEventId, opts);
        }
        return syncedAnyPack;
    }

    function formatRemainingExpiry(expiresAtMs, nowMs) {
        const now = Number.isFinite(nowMs) ? nowMs : Date.now();
        const remainingMs = Math.max(0, Number(expiresAtMs || 0) - now);
        const remainingHours = Math.ceil(remainingMs / (60 * 60 * 1000));
        if (remainingHours >= 1) {
            return `${remainingHours}h`;
        }
        const remainingMins = Math.max(1, Math.ceil(remainingMs / (60 * 1000)));
        return `${remainingMins}m`;
    }

    function getSelectedEventIdFromDom() {
        const doc = window && window.document;
        if (!doc) return null;
        const dropdown = doc.getElementById('activeEventDropdown');
        return dropdown ? parsePositiveInt(dropdown.value) : null;
    }

    function buildPackBarHtml({ eventId, pack, isOnline, isLoading, errorMessage, showPostSyncHint, nowMs }) {
        const safeEventId = escapeHtml(eventId || '');
        if (!eventId) {
            return [
                '<div class="fog-checkin-pack-card fog-checkin-pack-card--empty">',
                '  <p class="fog-checkin-pack-sub">Select an event above to prepare an Offline Check-In Pack for low-signal venues.</p>',
                '</div>'
            ].join('\n');
        }

        if (isLoading) {
            return [
                '<div class="fog-checkin-pack-card fog-checkin-pack-card--loading" role="status">',
                '  <span class="fog-checkin-pack-title">📥 Preparing Offline Check-In Pack…</span>',
                '  <p class="fog-checkin-pack-sub">Downloading names &amp; QR codes only (zero contact info)…</p>',
                '</div>'
            ].join('\n');
        }

        const errorBanner = errorMessage
            ? `<p class="fog-checkin-pack-error" role="alert">${escapeHtml(errorMessage)}</p>`
            : '';

        if (pack) {
            const count = Number(pack.memberCount != null ? pack.memberCount : (pack.members ? pack.members.length : 0));
            const expiresText = formatRemainingExpiry(pack.expiresAt, nowMs);
            const localCount = Array.isArray(pack.localCheckedInIds) ? pack.localCheckedInIds.length : 0;
            const localBadge = localCount > 0
                ? `<span class="fog-checkin-pack-pill fog-checkin-pack-pill--pending">📡 ${escapeHtml(localCount)} offline check-in${localCount === 1 ? '' : 's'}</span>`
                : '';
            const postSyncHint = showPostSyncHint
                ? '<p class="fog-checkin-pack-sync-hint">✅ Offline check-ins synced — tap Purge when your outreach finishes.</p>'
                : '';
            const refreshBtn = isOnline
                ? `<button type="button" class="fog-checkin-pack-btn fog-checkin-pack-btn--ghost" data-offline-pack-refresh="${safeEventId}">Refresh</button>`
                : '';

            return [
                '<div class="fog-checkin-pack-card fog-checkin-pack-card--ready">',
                '  <div class="fog-checkin-pack-main">',
                '    <div class="fog-checkin-pack-meta">',
                `      <div class="fog-checkin-pack-title">✅ Offline Pack Ready · ${escapeHtml(count)} member${count === 1 ? '' : 's'} · expires in ${escapeHtml(expiresText)}</div>`,
                '      <p class="fog-checkin-pack-sub">Names &amp; QR codes only (zero contact info) · Auto-wipes on Sign Out</p>',
                localBadge,
                postSyncHint,
                errorBanner,
                '    </div>',
                '    <div class="fog-checkin-pack-actions">',
                `      ${refreshBtn}`,
                `      <button type="button" class="fog-checkin-pack-btn fog-checkin-pack-btn--danger" data-offline-pack-purge="${safeEventId}">Purge</button>`,
                '    </div>',
                '  </div>',
                '</div>'
            ].join('\n');
        }

        if (!isOnline) {
            return [
                '<div class="fog-checkin-pack-card fog-checkin-pack-card--offline-missing" role="status">',
                '  <div class="fog-checkin-pack-title">📡 No offline pack downloaded for this event</div>',
                '  <p class="fog-checkin-pack-sub">No offline pack downloaded for this event — connect to the internet to download or check in.</p>',
                '</div>'
            ].join('\n');
        }

        return [
            '<div class="fog-checkin-pack-card">',
            '  <div class="fog-checkin-pack-main">',
            '    <div class="fog-checkin-pack-meta">',
            `      <button type="button" class="fog-checkin-pack-btn fog-checkin-pack-btn--primary" data-offline-pack-download="${safeEventId}">📥 Download for Offline Check-In</button>`,
            '      <p class="fog-checkin-pack-sub">Saves names &amp; QR codes only (zero contact info) · Auto-expires in 24h</p>',
            errorBanner,
            '    </div>',
            '  </div>',
            '</div>'
        ].join('\n');
    }

    async function renderPackBar(eventId, options) {
        const opts = options && typeof options === 'object' ? options : {};
        const doc = window && window.document;
        if (!doc) return '';
        const host = doc.getElementById('fogOfflineCheckinPackBar');
        if (!host) return '';

        const resolvedEventId = parsePositiveInt(eventId) || getSelectedEventIdFromDom();
        const online = isOnlineNow(opts);
        const pack = resolvedEventId ? await getPack(resolvedEventId, opts) : null;
        const html = buildPackBarHtml({
            eventId: resolvedEventId,
            pack,
            isOnline: online,
            isLoading: Boolean(resolvedEventId && loadingEventId === resolvedEventId),
            errorMessage: resolvedEventId ? (lastErrorByEvent.get(resolvedEventId) || '') : '',
            showPostSyncHint: Boolean(resolvedEventId && postSyncHintEvents.has(resolvedEventId)),
            nowMs: opts.nowMs
        });
        host.innerHTML = html;
        return html;
    }

    function bindDelegatedListeners() {
        const doc = window && window.document;
        if (!doc || delegatedListenersBound) return;
        delegatedListenersBound = true;

        doc.addEventListener('click', (evt) => {
            const target = evt.target && typeof evt.target.closest === 'function' ? evt.target : null;
            if (!target) return;

            const downloadBtn = target.closest('[data-offline-pack-download]');
            if (downloadBtn) {
                evt.preventDefault();
                const evtId = parsePositiveInt(downloadBtn.getAttribute('data-offline-pack-download')) || getSelectedEventIdFromDom();
                if (!evtId) return;
                void downloadPack(evtId)
                    .then(() => {
                        if (typeof window.filterManualCheckin === 'function') {
                            void window.filterManualCheckin();
                        }
                    })
                    .catch(() => null);
                return;
            }

            const refreshBtn = target.closest('[data-offline-pack-refresh]');
            if (refreshBtn) {
                evt.preventDefault();
                if (!isOnlineNow()) return;
                const evtId = parsePositiveInt(refreshBtn.getAttribute('data-offline-pack-refresh')) || getSelectedEventIdFromDom();
                if (!evtId) return;
                void downloadPack(evtId)
                    .then(() => {
                        if (typeof window.updateActiveEventBanner === 'function') {
                            void window.updateActiveEventBanner();
                        }
                    })
                    .catch(() => null);
                return;
            }

            const purgeBtn = target.closest('[data-offline-pack-purge]');
            if (purgeBtn) {
                evt.preventDefault();
                const evtId = parsePositiveInt(purgeBtn.getAttribute('data-offline-pack-purge')) || getSelectedEventIdFromDom();
                if (!evtId) return;
                void purgePack(evtId).then(() => {
                    if (typeof window.filterManualCheckin === 'function') {
                        void window.filterManualCheckin();
                    }
                });
            }
        });
    }

    function init(options) {
        const opts = options && typeof options === 'object' ? options : {};
        if (typeof opts.fetchFn === 'function') {
            rawFetchFn = opts.fetchFn;
        }
        bindDelegatedListeners();

        if (!initialized && window && typeof window.addEventListener === 'function') {
            initialized = true;

            window.addEventListener('online', () => {
                void purgeExpired().then(() => renderPackBar(getSelectedEventIdFromDom()));
            });

            window.addEventListener('offline', () => {
                void purgeExpired().then(() => renderPackBar(getSelectedEventIdFromDom()));
            });

            window.addEventListener('fog:auth-cleared', () => {
                void renderPackBar(getSelectedEventIdFromDom());
            });

            window.addEventListener('fog:outbox-updated', () => {
                if (!isOnlineNow()) {
                    void renderPackBar(getSelectedEventIdFromDom());
                    return;
                }
                if (window.FogOfflineOutbox && typeof window.FogOfflineOutbox.list === 'function') {
                    void window.FogOfflineOutbox.list().then((items) => {
                        const pendingCheckins = Array.isArray(items)
                            ? items.filter((it) => it && it.url === '/api/checkin' && it.status !== 'failed')
                            : [];
                        if (pendingCheckins.length === 0) {
                            void handlePostOfflineSync().then((syncedAny) => {
                                if (syncedAny && typeof window.updateActiveEventBanner === 'function') {
                                    const checkinTab = window.document && window.document.getElementById('checkinTab');
                                    if (checkinTab && checkinTab.classList.contains('active')) {
                                        void window.updateActiveEventBanner();
                                    }
                                }
                            });
                        }
                    }).catch(() => null);
                }
            });
        }

        void purgeExpired().then(() => renderPackBar(getSelectedEventIdFromDom()));
    }

    return {
        DB_NAME,
        DB_VERSION,
        STORE_NAME,
        PACK_TTL_MS,
        SEARCH_MIN_CHARS,
        SEARCH_LIMIT,
        escapeHtml,
        getCurrentOwnerId,
        sanitizeMember,
        downloadPack,
        getPack,
        listPacks,
        purgeExpired,
        purgePack,
        clearAll,
        findMemberByQr,
        searchMembers,
        isAlreadyCheckedIn,
        markLocalCheckedIn,
        getOfflineStats,
        handlePostOfflineSync,
        buildPackBarHtml,
        renderPackBar,
        init
    };
});
