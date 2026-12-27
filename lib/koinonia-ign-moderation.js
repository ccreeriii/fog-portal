'use strict';
const LOVED_BASE = 'I Am Loved';
const LOVED_NAME_RE = /^I Am Loved(?: \d+)?$/;
const IGN_MODERATION_PERMISSIONS = Object.freeze(['moderate_koinonia_igns', 'manage_koinonia_features', 'koinonia_group_steward', 'access_shepherd_lead', 'access_permissions']);
const BLOCKED_IGN_ROOTS = Object.freeze([
    'fuck', 'fck', 'fuk', 'shit', 'bitch', 'btch', 'cunt', 'dick', 'pussy', 'whore', 'slut', 'porn', 'nigg', 'fagg', 'retard', 'rapist', 'nazi', 'hitler', 'satan',
    'puta', 'putang', 'gago', 'gagu', 'tanga', 'bobo', 'ulol', 'tarantado', 'pakyu', 'pakyo', 'kantot', 'iyot', 'bilat', 'oten', 'otin', 'piste', 'pisti', 'yawa', 'buang', 'boang', 'lintik', 'kupal', 'burat', 'tite', 'titi', 'puke', 'puki', 'leche', 'punyeta', 'hinayupak', 'hayop', 'bastos'
]);
function isModeratedLovedName(raw) { return LOVED_NAME_RE.test(String(raw == null ? '' : raw).trim()); }
function normalizeLeet(str) {
    return String(str == null ? '' : str).toLowerCase()
        .replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't').replace(/@/g, 'a').replace(/\$/g, 's')
        .replace(/[^a-z]/g, '');
}
function isIgnBlocked(raw) {
    const norm = normalizeLeet(raw);
    if (!norm) return false;
    if (/^(sex|rape|kill|nude|cock|tite|titi)$/.test(norm) || /666/.test(String(raw || ''))) return true;
    for (let i = 0; i < BLOCKED_IGN_ROOTS.length; i += 1) {
        if (norm.includes(BLOCKED_IGN_ROOTS[i])) return true;
    }
    return false;
}
function hasIgnModerationPermission(auth) {
    if (!auth) return false;
    if (String(auth.role || '').toLowerCase() === 'superadmin') return true;
    const perms = Array.isArray(auth.permissions) ? auth.permissions : [];
    return IGN_MODERATION_PERMISSIONS.some((p) => perms.includes(p));
}
async function allocateNextLovedAlias(db) {
    const all = (sql, p = []) => new Promise((res) => db.all(sql, p, (e, r) => res(e ? [] : (r || []))));
    const [prefRows, guestRows] = await Promise.all([
        all("SELECT koinonia_alias AS name FROM koinonia_preferences WHERE koinonia_alias LIKE 'I Am Loved%'"),
        all("SELECT display_name AS name FROM koinonia_guests WHERE display_name LIKE 'I Am Loved%'")
    ]);
    const used = new Set();
    for (const r of [...prefRows, ...guestRows]) {
        const n = String((r && r.name) || '').trim();
        if (n === LOVED_BASE) used.add(0);
        else { const m = n.match(/^I Am Loved (\d+)$/); if (m) used.add(Number(m[1])); }
    }
    if (!used.has(0)) return LOVED_BASE;
    let idx = 1;
    while (used.has(idx)) idx += 1;
    return LOVED_BASE + ' ' + idx;
}
module.exports = { LOVED_BASE, LOVED_NAME_RE, IGN_MODERATION_PERMISSIONS, isModeratedLovedName, isIgnBlocked, hasIgnModerationPermission, allocateNextLovedAlias };
