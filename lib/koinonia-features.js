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
const FEATURE_ADMIN_PERMISSIONS = Object.freeze(['manage_koinonia_features', 'access_permissions']);
const FEATURE_PREVIEW_PERMISSIONS = Object.freeze(['manage_koinonia_features', 'access_permissions', 'access_shepherd_lead', 'access_events', 'edit_entries', 'access_embercare']);
const dbFlagCache = new WeakMap();
const CACHE_TTL_MS = 3000;
function sanitizeFeatureNote(raw) { return String(raw == null ? '' : raw).replace(/[<>]/g, '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60); }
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
function canAccessFeature(flags, key, { isLeaderPreview = false } = {}) { const entry = (flags && flags[key]) || { state: 'live', note: '' }; if (entry.state === 'live') return true; if (entry.state === 'hidden') return false; if (entry.state === 'coming_soon' || entry.state === 'leaders_only') return Boolean(isLeaderPreview); return true; }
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
module.exports = { KOINONIA_FEATURE_CATALOG, KOINONIA_FEATURE_KEYS, KOINONIA_FEATURE_STATES, FEATURE_ADMIN_PERMISSIONS, FEATURE_PREVIEW_PERMISSIONS, getDefaultFeatureFlags, parseFeatureFlagsJson, validateFeatureFlagsInput, hasFeatureAdminPermission, hasFeaturePreviewPermission, canAccessFeature, loadFeatureFlagsFromDb, invalidateFeatureFlagsCache };
