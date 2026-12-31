'use strict';
const KOINONIA_FEATURE_CATALOG = Object.freeze([
    { key: 'alpha_youth', label: 'Alpha Youth Companion', group: 'Core Hubs', icon: '\u{1F9ED}', defaultNote: 'Launching June 2027' },
    { key: 'story_rescue', label: 'Bible Story Rescue', group: 'Core Hubs', icon: '\u{1F4D6}', defaultNote: 'Coming Soon' },
    { key: 'campaigns', label: 'Harbor Crew Campaigns', group: 'Core Hubs', icon: '\u{1F5FA}\uFE0F', defaultNote: 'Coming Soon' },
    { key: 'campfires', label: 'Community Campfires', group: 'Core Hubs', icon: '\u{1F525}', defaultNote: 'Coming Soon' },
    { key: 'live_stage', label: 'Torchbearers Live Stage', group: 'Core Hubs', icon: '\u{1F3A4}', defaultNote: 'Coming Soon' },
    { key: 'builders_bay', label: 'Builders Bay Co-Op', group: 'Play Hub Games', icon: '\u2693', defaultNote: 'Coming Soon' },
    { key: 'summit_trials', label: 'Summit Trials Parkour', group: 'Play Hub Games', icon: '\u26F0\uFE0F', defaultNote: 'Coming Soon' },
    { key: 'sports_fest', label: 'Sports Fest Stadium', group: 'Play Hub Games', icon: '\u{1F3C5}', defaultNote: 'Coming Soon' }
]);
const KOINONIA_FEATURE_KEYS = new Set(KOINONIA_FEATURE_CATALOG.map((f) => f.key));
const KOINONIA_FEATURE_STATES = new Set(['live', 'coming_soon', 'leaders_only', 'hidden']);
const KOINONIA_ACCESS_MODES = Object.freeze(['open', 'testers_only']);
const KOINONIA_ACCESS_MODE_SET = Object.freeze(new Set(KOINONIA_ACCESS_MODES));
const FEATURE_ADMIN_PERMISSIONS = Object.freeze(['manage_koinonia_features', 'access_permissions']);
const FEATURE_PREVIEW_PERMISSIONS = Object.freeze(['manage_koinonia_features', 'access_permissions', 'access_shepherd_lead', 'access_events', 'edit_entries', 'access_embercare']);
const ONLINE_ROSTER_PERMISSIONS = Object.freeze(['view_koinonia_online']);
const CHAT_AUDIT_LOG_PERMISSIONS = Object.freeze(['view_koinonia_chat_logs', 'moderate_koinonia_igns', 'manage_koinonia_features', 'access_shepherd_lead', 'access_permissions']);
const KOINONIA_TESTER_SCOPES = Object.freeze([
    'playtest_all_days',
    'preview_coming_soon',
    'test_alpha_youth',
    'test_dawnbreak',
    'test_sports_builders',
    'can_submit_feedback'
]);
const KOINONIA_TESTER_SCOPE_SET = Object.freeze(new Set(KOINONIA_TESTER_SCOPES));
const TESTER_FEEDBACK_AREAS = Object.freeze([
    'dawnbreak',
    'overworld_map',
    'alpha_youth',
    'builders_bay',
    'summit_trials',
    'sports_fest',
    'controls_camera',
    'general'
]);
const TESTER_FEEDBACK_AREA_SET = Object.freeze(new Set(TESTER_FEEDBACK_AREAS));
const TESTER_FEEDBACK_CATEGORIES = Object.freeze([
    'bug',
    'controls',
    'ui_mobile',
    'gameplay',
    'idea'
]);
const TESTER_FEEDBACK_CATEGORY_SET = Object.freeze(new Set(TESTER_FEEDBACK_CATEGORIES));
const dbFlagCache = new WeakMap();
const dbUserAccessCache = new WeakMap();
const dbAccessModeCache = new WeakMap();
const CACHE_TTL_MS = 3000;
function sanitizeFeatureNote(raw) { return String(raw == null ? '' : raw).replace(/[<>]/g, '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60); }
function sanitizeTesterNote(raw) { return String(raw == null ? '' : raw).replace(/[<>]/g, '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120); }
function sanitizeTesterFeedbackMessage(raw) { return String(raw == null ? '' : raw).replace(/[<>]/g, '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim(); }
function getEmptyUserAccessScopes() {
    const out = {};
    for (const s of KOINONIA_TESTER_SCOPES) out[s] = false;
    return out;
}
function parseUserAccessScopes(rawJson) {
    const out = getEmptyUserAccessScopes();
    if (!rawJson) return out;
    try {
        const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
        for (const s of KOINONIA_TESTER_SCOPES) {
            if (parsed[s] === true) out[s] = true;
        }
    } catch (_err) {}
    return out;
}
function validateUserAccessScopesInput(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return { ok: false, error: 'scopes payload must be an object.' };
    }
    const out = getEmptyUserAccessScopes();
    for (const key of Object.keys(input)) {
        if (!KOINONIA_TESTER_SCOPE_SET.has(key)) {
            return { ok: false, error: 'Unknown tester scope: ' + key };
        }
        out[key] = Boolean(input[key]);
    }
    return { ok: true, scopes: out };
}
function canUserPreviewFeature(featureKey, userScopes) {
    if (!userScopes || typeof userScopes !== 'object') return false;
    if (userScopes.preview_coming_soon === true) return true;
    if (featureKey === 'alpha_youth' && userScopes.test_alpha_youth === true) return true;
    if ((featureKey === 'campaigns' || featureKey === 'dawnbreak') && userScopes.test_dawnbreak === true) return true;
    if ((featureKey === 'builders_bay' || featureKey === 'summit_trials' || featureKey === 'sports_fest') && userScopes.test_sports_builders === true) return true;
    return false;
}
function invalidateUserAccessCache(db, youthId = null) {
    if (!db || typeof db !== 'object') return;
    const map = dbUserAccessCache.get(db);
    if (!map) return;
    if (youthId == null) map.clear();
    else map.delete(Number(youthId));
}
async function loadUserAccessScopesFromDb(db, youthId, { bypassCache = false } = {}) {
    const yid = Number(youthId);
    if (!db || typeof db.get !== 'function' || !Number.isInteger(yid) || yid <= 0) {
        return getEmptyUserAccessScopes();
    }
    let map = dbUserAccessCache.get(db);
    if (!map) {
        map = new Map();
        dbUserAccessCache.set(db, map);
    }
    const now = Date.now();
    if (!bypassCache) {
        const cached = map.get(yid);
        if (cached && (now - cached.ts) < CACHE_TTL_MS) return cached.scopes;
    }
    const row = await new Promise((resolve) => {
        db.get('SELECT scopes_json FROM koinonia_user_access WHERE youth_id = ? LIMIT 1', [yid], (err, r) => resolve(err ? null : (r || null)));
    });
    const scopes = parseUserAccessScopes(row && row.scopes_json);
    map.set(yid, { ts: now, scopes });
    return scopes;
}
function getDefaultFeatureFlags() { const out = {}; for (const item of KOINONIA_FEATURE_CATALOG) out[item.key] = { state: 'live', note: '' }; return out; }
function parseFeatureFlagsJson(rawJson) {
    const flags = getDefaultFeatureFlags();
    if (!rawJson) return flags;
    try {
        const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
        if (!parsed || typeof parsed !== 'object') return flags;
        for (const key of KOINONIA_FEATURE_KEYS) {
            const entry = parsed[key];
            if (!entry || typeof entry !== 'object') continue;
            const st = String(entry.state || 'live').trim().toLowerCase();
            if (KOINONIA_FEATURE_STATES.has(st)) {
                const next = { state: st, note: sanitizeFeatureNote(entry.note) };
                if (key === 'campaigns' && typeof entry.playtestUnlockAll === 'boolean') {
                    next.playtestUnlockAll = entry.playtestUnlockAll;
                }
                flags[key] = next;
            }
        }
    } catch (_err) {}
    return flags;
}
function validateFeatureFlagsInput(input, existingFlags = null) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'features payload must be an object.' };
    const base = existingFlags ? { ...getDefaultFeatureFlags(), ...existingFlags } : getDefaultFeatureFlags();
    const keys = Object.keys(input);
    if (keys.length === 0) return { ok: false, error: 'At least one feature setting is required.' };
    for (const key of keys) {
        if (!KOINONIA_FEATURE_KEYS.has(key)) return { ok: false, error: 'Unknown Koinonia feature key: ' + key };
        const entry = input[key];
        if (!entry || typeof entry !== 'object') return { ok: false, error: 'Invalid setting for ' + key };
        const st = String(entry.state || '').trim().toLowerCase();
        if (!KOINONIA_FEATURE_STATES.has(st)) return { ok: false, error: 'Invalid state for ' + key };
        const next = { state: st, note: sanitizeFeatureNote(entry.note) };
        if (key === 'campaigns') {
            if (typeof entry.playtestUnlockAll === 'boolean') {
                next.playtestUnlockAll = entry.playtestUnlockAll;
            } else if (base.campaigns && typeof base.campaigns.playtestUnlockAll === 'boolean') {
                next.playtestUnlockAll = base.campaigns.playtestUnlockAll;
            }
        }
        base[key] = next;
    }
    return { ok: true, flags: base };
}
function hasFeatureAdminPermission(auth) { if (!auth) return false; if (String(auth.role || '').toLowerCase() === 'superadmin') return true; const perms = Array.isArray(auth.permissions) ? auth.permissions : []; return FEATURE_ADMIN_PERMISSIONS.some((p) => perms.includes(p)); }
function hasFeaturePreviewPermission(auth) { if (!auth) return false; if (hasFeatureAdminPermission(auth)) return true; const perms = Array.isArray(auth.permissions) ? auth.permissions : []; return FEATURE_PREVIEW_PERMISSIONS.some((p) => perms.includes(p)); }
function canAccessFeature(flags, key, { isLeaderPreview = false, userScopes = null } = {}) {
    const resolvedKey = (key === 'dawnbreak' && flags && !flags.dawnbreak && flags.campaigns) ? 'campaigns' : key;
    const entry = (flags && flags[resolvedKey]) || { state: 'live', note: '' };
    if (entry.state === 'live') return true;
    if (entry.state === 'hidden') return false;
    if (entry.state === 'coming_soon' || entry.state === 'leaders_only') {
        return Boolean(isLeaderPreview || canUserPreviewFeature(key, userScopes) || canUserPreviewFeature(resolvedKey, userScopes));
    }
    return true;
}
function normalizeKoinoniaAccessMode(raw) {
    const v = String(raw == null ? 'open' : raw).trim().toLowerCase();
    return KOINONIA_ACCESS_MODE_SET.has(v) ? v : 'open';
}
function hasAnyTesterScope(userScopes) {
    if (!userScopes || typeof userScopes !== 'object') return false;
    return KOINONIA_TESTER_SCOPES.some((s) => userScopes[s] === true);
}
function canEnterKoinonia({ accessMode = 'open', isLeaderPreview = false, userScopes = null, isGuest = false } = {}) {
    if (normalizeKoinoniaAccessMode(accessMode) !== 'testers_only') return true;
    if (isGuest) return false;
    return Boolean(isLeaderPreview || hasAnyTesterScope(userScopes));
}
function invalidateKoinoniaAccessModeCache(db) {
    if (db && typeof db === 'object') dbAccessModeCache.delete(db);
}
async function loadKoinoniaAccessModeFromDb(db, { bypassCache = false } = {}) {
    if (!db || typeof db.get !== 'function') return 'open';
    const now = Date.now();
    if (!bypassCache) {
        const c = dbAccessModeCache.get(db);
        if (c && (now - c.ts) < CACHE_TTL_MS) return c.mode;
    }
    const row = await new Promise((resolve) => {
        db.get('SELECT koinonia_access_mode FROM koinonia_screentime_settings WHERE id = 1', [], (err, r) => resolve(err ? null : (r || null)));
    });
    const mode = normalizeKoinoniaAccessMode(row && row.koinonia_access_mode);
    dbAccessModeCache.set(db, { ts: now, mode });
    return mode;
}
function hasOnlineRosterPermission(auth) {
    if (!auth) return false;
    if (String(auth.role || '').toLowerCase() === 'superadmin') return true;
    const perms = Array.isArray(auth.permissions) ? auth.permissions : [];
    return ONLINE_ROSTER_PERMISSIONS.some((p) => perms.includes(p));
}
function hasChatAuditLogPermission(auth) {
    if (!auth) return false;
    if (String(auth.role || '').toLowerCase() === 'superadmin') return true;
    const perms = Array.isArray(auth.permissions) ? auth.permissions : [];
    return CHAT_AUDIT_LOG_PERMISSIONS.some((p) => perms.includes(p));
}
function invalidateFeatureFlagsCache(db) { if (db && typeof db === 'object') dbFlagCache.delete(db); }
async function loadFeatureFlagsFromDb(db, { bypassCache = false } = {}) {
    if (!db || typeof db.get !== 'function') return getDefaultFeatureFlags();
    const now = Date.now();
    if (!bypassCache) { const c = dbFlagCache.get(db); if (c && (now - c.ts) < CACHE_TTL_MS) return c.flags; }
    const row = await new Promise((resolve) => { db.get('SELECT feature_flags_json FROM koinonia_screentime_settings WHERE id = 1', [], (err, r) => resolve(err ? null : (r || null))); });
    const flags = parseFeatureFlagsJson(row && row.feature_flags_json);
    dbFlagCache.set(db, { ts: now, flags });
    return flags;
}
module.exports = {
    KOINONIA_ACCESS_MODES,
    KOINONIA_ACCESS_MODE_SET,
    normalizeKoinoniaAccessMode,
    hasAnyTesterScope,
    canEnterKoinonia,
    loadKoinoniaAccessModeFromDb,
    invalidateKoinoniaAccessModeCache,
    KOINONIA_FEATURE_CATALOG,
    KOINONIA_FEATURE_KEYS,
    KOINONIA_FEATURE_STATES,
    FEATURE_ADMIN_PERMISSIONS,
    FEATURE_PREVIEW_PERMISSIONS,
    ONLINE_ROSTER_PERMISSIONS,
    hasOnlineRosterPermission,
    CHAT_AUDIT_LOG_PERMISSIONS,
    hasChatAuditLogPermission,
    KOINONIA_TESTER_SCOPES,
    KOINONIA_TESTER_SCOPE_SET,
    TESTER_FEEDBACK_AREAS,
    TESTER_FEEDBACK_AREA_SET,
    TESTER_FEEDBACK_CATEGORIES,
    TESTER_FEEDBACK_CATEGORY_SET,
    sanitizeTesterNote,
    sanitizeTesterFeedbackMessage,
    getEmptyUserAccessScopes,
    parseUserAccessScopes,
    validateUserAccessScopesInput,
    canUserPreviewFeature,
    loadUserAccessScopesFromDb,
    invalidateUserAccessCache,
    getDefaultFeatureFlags,
    parseFeatureFlagsJson,
    validateFeatureFlagsInput,
    hasFeatureAdminPermission,
    hasFeaturePreviewPermission,
    canAccessFeature,
    loadFeatureFlagsFromDb,
    invalidateFeatureFlagsCache
};
