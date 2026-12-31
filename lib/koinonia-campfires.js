'use strict';

/**
 * FOG Portal v188 — Community-Stewarded Campfires Engine
 * lib/koinonia-campfires.js
 *
 * Terminology Lock: Dynamic friend groups are ALWAYS called "Campfires"
 * (graduating later into official FOG "Fire Circles" via `small_groups`).
 * NEVER use "Koinonia Circles" anywhere.
 *
 * Youth Safety & Privacy Contract:
 * - Zero free-text chat (HTTP 400 on any free-text field)
 * - Zero PII exposed to guests or peers (<=8-char sanitized names + opaque actorKey only)
 * - Non-Steward creates Campfire -> `pending_steward` (max 4 founding seats, cheers locked 409)
 * - Approved Steward creates or claims -> `active` (creator remains `founder`, Steward becomes `steward`, up to 12 seats)
 * - Last active Steward leaves while friends remain -> `needs_steward` (non-destructive pause)
 * - Shepherd Oversight can Promote/Transfer a Campfire into an official Fire Circle (`small_groups`) or Archive.
 */

const crypto = require('crypto');
const { getManilaTimestamp } = require('./ember-haven-schema');
const {
    DEFAULT_AVATAR_CONFIG,
    sanitizeAvatarConfig
} = require('./koinonia-schema');
const {
    deriveOpaqueActorKey,
    generateGuestUuid,
    runImmediateTransaction
} = require('./koinonia-guest');
const {
    contributeToCommunityGoal,
    grantMasteryBadge
} = require('./koinonia-world-loop');

const PENDING_STEWARD_CAP = 4;
const ACTIVE_CAMPFIRE_MAX_MEMBERS = 12;
const MIN_CAMPFIRE_MAX_MEMBERS = 4;
const MAX_CREATED_CAMPFIRES = 3;
const MAX_JOINED_CAMPFIRES = 15;
const INVITE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INVITE_CODE_LENGTH = 6;
const INVITE_CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;

const CAMPFIRE_PRESET_NAMES = Object.freeze([
    'Sunset Crew',
    'Harbor Squad',
    'Summit Seekers',
    'Beacon Builders',
    'Island Explorers',
    'Campfire Friends',
    'Starlight Crew',
    'Hoops & Hangout',
    'Kindness Crew',
    'Golden Hour Squad',
    'Lighthouse Friends',
    'Cebu Trailblazers'
]);
const CAMPFIRE_PRESET_NAME_SET = Object.freeze(new Set(CAMPFIRE_PRESET_NAMES));

const CAMPFIRE_EMBLEMS = Object.freeze([
    Object.freeze({ key: 'flame', icon: '🔥', label: 'Campfire Flame' }),
    Object.freeze({ key: 'lantern', icon: '🏮', label: 'Harbor Lantern' }),
    Object.freeze({ key: 'compass', icon: '🧭', label: 'Trail Compass' }),
    Object.freeze({ key: 'hoops', icon: '🏀', label: 'Hoops Court' }),
    Object.freeze({ key: 'mountain', icon: '⛰️', label: 'Summit Peak' }),
    Object.freeze({ key: 'anchor', icon: '⚓', label: 'Builders Anchor' }),
    Object.freeze({ key: 'star', icon: '🌟', label: 'Starlight' }),
    Object.freeze({ key: 'wave', icon: '🌊', label: 'Ocean Wave' })
]);
const CAMPFIRE_EMBLEM_SET = Object.freeze(new Set(CAMPFIRE_EMBLEMS.map((e) => e.key)));

const CAMPFIRE_PRESET_CHEERS = Object.freeze({
    lets_play: '🎮 Ready to play together!',
    great_run: '⛰️ Awesome Summit run!',
    nice_shot: '🏀 Nice shot, team!',
    teamwork_win: '🤝 Teamwork makes the dream work!',
    welcome_crew: '👋 Welcome to our Campfire!',
    keep_going: '🌟 Keep climbing — you got this!',
    see_you_soon: '🔥 See you at the next gathering!',
    proud_of_you: '👏 Way to go, friend!'
});

const DISALLOWED_FREETEXT_KEYS = Object.freeze([
    'message', 'text', 'chat', 'comment', 'note', 'body', 'content', 'customMessage', 'custom_message', 'freeText', 'free_text'
]);

const BLOCKED_CUSTOM_NAME_RE = /\b(fuck|shit|bitch|cunt|nigg|porn|sex|nazi|puta|gago|pakyu|tanga|ulol|kantot|kupal|kill|rape)\b/i;

function dbGet(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) return reject(err);
            resolve(row || null);
        });
    });
}

function dbAll(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) return reject(err);
            resolve(rows || []);
        });
    });
}

function dbRun(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function hasDisallowedFreeText(body) {
    if (!body || typeof body !== 'object') return false;
    for (let i = 0; i < DISALLOWED_FREETEXT_KEYS.length; i += 1) {
        const k = DISALLOWED_FREETEXT_KEYS[i];
        if (Object.prototype.hasOwnProperty.call(body, k) && body[k] !== undefined && body[k] !== null && String(body[k]).trim() !== '') {
            return true;
        }
    }
    return false;
}

function formatSafeShortName(raw, fallback = 'Friend') {
    const cleaned = String(raw == null ? '' : raw)
        .replace(/[<>]/g, '')
        .replace(/\S+@\S+\.\S+/g, '')
        .replace(/\b\d{3,}\b/g, '')
        .replace(/[^A-Za-z0-9 ]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!cleaned) return fallback;
    return (cleaned.split(' ')[0] || fallback).slice(0, 8);
}

function normalizeInviteCode(raw) {
    const clean = String(raw == null ? '' : raw).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    return INVITE_CODE_RE.test(clean) ? clean : null;
}

function sanitizeStewardCustomName(raw) {
    if (raw === null || raw === undefined || String(raw).trim() === '') {
        return { ok: true, value: null };
    }
    const collapsed = String(raw).trim().replace(/\s+/g, ' ');
    if (collapsed.length < 2 || collapsed.length > 20) {
        return { ok: false, code: 'INVALID_CUSTOM_NAME', error: 'Custom Campfire name must be 2 to 20 characters.' };
    }
    if (!/^[A-Za-z0-9 '&-]+$/.test(collapsed)) {
        return { ok: false, code: 'INVALID_CUSTOM_NAME', error: 'Custom Campfire name may only use letters, numbers, spaces, &, -, or apostrophes.' };
    }
    if (BLOCKED_CUSTOM_NAME_RE.test(collapsed)) {
        return { ok: false, code: 'DISALLOWED_CUSTOM_NAME', error: 'Please choose a friendly, welcoming Campfire name.' };
    }
    return { ok: true, value: collapsed };
}

async function generateUniqueInviteCode(db) {
    for (let attempt = 0; attempt < 40; attempt += 1) {
        let code = '';
        for (let i = 0; i < INVITE_CODE_LENGTH; i += 1) {
            code += INVITE_CODE_ALPHABET[crypto.randomInt(0, INVITE_CODE_ALPHABET.length)];
        }
        const exists = await dbGet(db, `SELECT id FROM koinonia_campfires WHERE invite_code = ? LIMIT 1`, [code]);
        if (!exists) return code;
    }
    throw new Error('Unable to allocate unique Campfire invite code.');
}

function parsePermissionsSet(auth) {
    const out = new Set();
    if (!auth) return out;
    let raw = auth.permissions;
    if (typeof raw === 'string') {
        try {
            raw = JSON.parse(raw);
        } catch (_err) {
            raw = null;
        }
    }
    if (Array.isArray(raw)) {
        for (let i = 0; i < raw.length; i += 1) {
            const p = String(raw[i] || '').trim();
            if (p) out.add(p);
        }
    } else if (raw instanceof Set) {
        for (const p of raw) {
            if (p) out.add(String(p).trim());
        }
    } else if (raw && typeof raw === 'object') {
        for (const [k, v] of Object.entries(raw)) {
            if (v) out.add(String(k).trim());
        }
    }
    return out;
}

function isExploringAuth(auth) {
    if (!auth) return true;
    const member = auth.member;
    if (member && String(member.affiliation_type || '').trim().toLowerCase() === 'exploring') {
        return true;
    }
    return false;
}

function isAdminOrSuperadminAuth(auth, permSet) {
    const role = String(
        (auth && auth.role)
        || (auth && auth.member && auth.member.account_tier)
        || ''
    ).trim().toLowerCase();
    if (role === 'superadmin' || role === 'admin') return true;
    if (permSet && (permSet.has('access_permissions') || permSet.has('manage_permissions'))) return true;
    return false;
}

function isCampfireOversightLeader(auth) {
    if (!auth || (!auth.youthId && !auth.userId)) return false;
    if (isExploringAuth(auth)) return false;
    const permSet = parsePermissionsSet(auth);
    if (isAdminOrSuperadminAuth(auth, permSet)) return true;
    return permSet.has('access_shepherd_lead') || permSet.has('access_discipleship');
}

/**
 * Approved Campfire Steward (Torchbearers Companion):
 * - false for guests or `exploring` users
 * - true for verified FOG members holding `koinonia_group_steward`,
 *   Facilitator (`access_facilitator_care`), active `small_groups` leader or co-leader/Admin,
 *   Shepherd Lead (`access_shepherd_lead`), Discipleship (`access_discipleship`), or Admin/Superadmin.
 */
async function isApprovedCampfireSteward(db, auth) {
    if (!auth || (!auth.youthId && !auth.userId)) return false;
    if (isExploringAuth(auth)) return false;

    const youthId = auth.youthId ? Number(auth.youthId) : null;
    if (youthId) {
        const yRow = await dbGet(db, `SELECT affiliation_type FROM youth WHERE id = ? LIMIT 1`, [youthId]).catch(() => null);
        if (yRow && String(yRow.affiliation_type || '').trim().toLowerCase() === 'exploring') {
            return false;
        }
    }

    if (isCampfireOversightLeader(auth)) return true;

    const permSet = parsePermissionsSet(auth);
    if (permSet.has('koinonia_group_steward') || permSet.has('access_facilitator_care')) {
        return true;
    }

    if (youthId && db) {
        // Check if active small_groups leader (owner)
        const leaderRow = await dbGet(
            db,
            `SELECT id FROM small_groups WHERE leader_id = ? LIMIT 1`,
            [youthId]
        ).catch(() => null);
        if (leaderRow) return true;

        // Defensively check co_leader_id if present in schema
        const cols = await dbAll(db, `PRAGMA table_info(small_groups)`).catch(() => []);
        const hasCoLeaderCol = cols.some((c) => c && c.name === 'co_leader_id');
        if (hasCoLeaderCol) {
            const coRow = await dbGet(
                db,
                `SELECT id FROM small_groups WHERE co_leader_id = ? LIMIT 1`,
                [youthId]
            ).catch(() => null);
            if (coRow) return true;
        }

        // Check approved co-leader / group Admin in small_group_members
        const adminRow = await dbGet(
            db,
            `SELECT id FROM small_group_members
             WHERE youth_id = ? AND status = 'Approved' AND role = 'Admin'
             LIMIT 1`,
            [youthId]
        ).catch(() => null);
        if (adminRow) return true;
    }

    return false;
}

function getActorIdentity(actor) {
    if (actor && actor.mode === 'member' && actor.auth && actor.auth.youthId) {
        const youthId = Number(actor.auth.youthId);
        return {
            actorType: 'member',
            youthId,
            guestId: null,
            actorKey: deriveOpaqueActorKey('member', youthId)
        };
    }
    if (actor && actor.mode === 'guest' && actor.guest && actor.guest.id) {
        const guestId = String(actor.guest.id);
        return {
            actorType: 'guest',
            youthId: null,
            guestId,
            actorKey: actor.guest.actorKey || deriveOpaqueActorKey('guest', guestId)
        };
    }
    return null;
}

async function hydrateCampfireDetail(db, campfireId, viewerIdentity = null) {
    const cf = await dbGet(
        db,
        `SELECT c.*, sg.name AS promoted_fire_circle_name
         FROM koinonia_campfires c
         LEFT JOIN small_groups sg ON sg.id = c.promoted_small_group_id
         WHERE c.id = ? LIMIT 1`,
        [campfireId]
    );
    if (!cf) return null;

    const [memberRows, activityRows] = await Promise.all([
        dbAll(
            db,
            `SELECT m.id, m.actor_type, m.youth_id, m.guest_id, m.role, m.status, m.joined_at,
                    y.name AS member_name,
                    g.display_name AS guest_name,
                    g.avatar_json AS guest_avatar_json,
                    a.robe_color, a.hair_style, a.hair_color, a.skin_tone, a.accessory
             FROM koinonia_campfire_members m
             LEFT JOIN youth y ON y.id = m.youth_id
             LEFT JOIN koinonia_guests g ON g.id = m.guest_id
             LEFT JOIN koinonia_avatars a ON a.youth_id = m.youth_id
             WHERE m.campfire_id = ? AND m.status = 'active'
             ORDER BY CASE m.role WHEN 'steward' THEN 0 WHEN 'founder' THEN 1 ELSE 2 END, m.id ASC`,
            [campfireId]
        ),
        dbAll(
            db,
            `SELECT act.id, act.actor_type, act.youth_id, act.guest_id, act.activity_kind,
                    act.preset_code, act.event_id, act.created_at,
                    y.name AS member_name,
                    g.display_name AS guest_name,
                    e.name AS event_name, e.prereg_title, e.event_date, e.time_start, e.venue, e.site_other
             FROM koinonia_campfire_activities act
             LEFT JOIN youth y ON y.id = act.youth_id
             LEFT JOIN koinonia_guests g ON g.id = act.guest_id
             LEFT JOIN events e ON e.id = act.event_id
             WHERE act.campfire_id = ?
             ORDER BY act.id DESC
             LIMIT 25`,
            [campfireId]
        )
    ]);

    const members = memberRows.map((m) => {
        const isMember = m.actor_type === 'member' && m.youth_id != null;
        const actorKey = deriveOpaqueActorKey(isMember ? 'member' : 'guest', isMember ? m.youth_id : m.guest_id);
        let avatar = { ...DEFAULT_AVATAR_CONFIG };
        if (isMember && m.robe_color) {
            avatar = sanitizeAvatarConfig(m, { strict: false });
        } else if (!isMember && m.guest_avatar_json) {
            try {
                avatar = sanitizeAvatarConfig(JSON.parse(m.guest_avatar_json), { strict: false });
            } catch (_err) {}
        }
        const isSelf = Boolean(viewerIdentity && viewerIdentity.actorKey === actorKey);
        return {
            actorKey,
            actorType: isMember ? 'member' : 'guest',
            displayName: formatSafeShortName(isMember ? m.member_name : m.guest_name, isMember ? 'Friend' : 'Guest'),
            role: String(m.role || 'member'),
            avatar,
            isSelf,
            joinedAt: m.joined_at
        };
    });

    const stewards = members.filter((m) => m.role === 'steward');
    const activities = activityRows.map((a) => {
        const isMember = a.actor_type === 'member' && a.youth_id != null;
        const isGuest = a.actor_type === 'guest' && a.guest_id != null;
        const actorKey = isMember
            ? deriveOpaqueActorKey('member', a.youth_id)
            : (isGuest ? deriveOpaqueActorKey('guest', a.guest_id) : 'system');
        const actorName = isMember
            ? formatSafeShortName(a.member_name, 'Friend')
            : (isGuest ? formatSafeShortName(a.guest_name, 'Guest') : 'Campfire');
        const eventCard = a.event_id
            ? {
                eventId: Number(a.event_id),
                title: String(a.prereg_title || a.event_name || 'Torchbearers Gathering').slice(0, 90),
                eventDate: String(a.event_date || '').slice(0, 24),
                timeStart: String(a.time_start || '').slice(0, 20),
                venue: String(a.venue || a.site_other || 'Fire Of God Ministries').slice(0, 80),
                preregUrl: `/?event=${Number(a.event_id)}`
            }
            : null;
        return {
            id: Number(a.id),
            actorKey,
            actorName,
            activityKind: String(a.activity_kind),
            presetCode: a.preset_code || null,
            presetLabel: a.preset_code && CAMPFIRE_PRESET_CHEERS[a.preset_code] ? CAMPFIRE_PRESET_CHEERS[a.preset_code] : null,
            eventCard,
            createdAt: a.created_at
        };
    });

    const effectiveCap = cf.status === 'pending_steward'
        ? Math.min(PENDING_STEWARD_CAP, Number(cf.max_members) || ACTIVE_CAMPFIRE_MAX_MEMBERS)
        : Number(cf.max_members) || ACTIVE_CAMPFIRE_MAX_MEMBERS;

    const myRow = viewerIdentity ? members.find((m) => m.isSelf) : null;
    const isCreator = Boolean(
        viewerIdentity
        && (
            (viewerIdentity.youthId && cf.creator_actor_type === 'member' && Number(cf.creator_youth_id) === Number(viewerIdentity.youthId))
            || (viewerIdentity.guestId && cf.creator_actor_type === 'guest' && String(cf.creator_guest_id || '') === String(viewerIdentity.guestId))
        )
    );

    return {
        id: String(cf.id),
        inviteCode: String(cf.invite_code),
        name: String(cf.custom_name || cf.preset_name),
        presetName: String(cf.preset_name),
        customName: cf.custom_name ? String(cf.custom_name) : null,
        emblemKey: String(cf.emblem_key || 'flame'),
        status: String(cf.status),
        maxMembers: Number(cf.max_members) || ACTIVE_CAMPFIRE_MAX_MEMBERS,
        effectiveCap,
        memberCount: members.length,
        stewardCount: stewards.length,
        sharedSparks: Number(cf.shared_sparks) || 0,
        promotedSmallGroupId: cf.promoted_small_group_id != null ? Number(cf.promoted_small_group_id) : null,
        promotedFireCircleName: cf.promoted_fire_circle_name ? String(cf.promoted_fire_circle_name) : null,
        myRole: myRow ? myRow.role : null,
        isMember: Boolean(myRow),
        isCreator,
        canCheer: cf.status === 'active' && Boolean(myRow),
        members,
        activities,
        createdAt: cf.created_at,
        activatedAt: cf.activated_at || null,
        updatedAt: cf.updated_at
    };
}

async function getActorCampfireQuotaCounts(db, ident) {
    if (!ident) {
        return {
            createdCount: 0,
            maxCreated: MAX_CREATED_CAMPFIRES,
            joinedCount: 0,
            maxJoined: MAX_JOINED_CAMPFIRES
        };
    }
    const [createdRow, joinedRow] = ident.youthId
        ? await Promise.all([
            dbGet(
                db,
                `SELECT COUNT(*) AS cnt
                 FROM koinonia_campfires
                 WHERE creator_actor_type = 'member'
                   AND creator_youth_id = ?
                   AND status NOT IN ('archived', 'promoted')
                   AND promoted_small_group_id IS NULL`,
                [ident.youthId]
            ),
            dbGet(
                db,
                `SELECT COUNT(DISTINCT m.campfire_id) AS cnt
                 FROM koinonia_campfire_members m
                 JOIN koinonia_campfires c ON c.id = m.campfire_id
                 WHERE m.youth_id = ? AND m.status = 'active' AND c.status != 'archived'`,
                [ident.youthId]
            )
        ])
        : await Promise.all([
            dbGet(
                db,
                `SELECT COUNT(*) AS cnt
                 FROM koinonia_campfires
                 WHERE creator_actor_type = 'guest'
                   AND creator_guest_id = ?
                   AND status NOT IN ('archived', 'promoted')
                   AND promoted_small_group_id IS NULL`,
                [ident.guestId]
            ),
            dbGet(
                db,
                `SELECT COUNT(DISTINCT m.campfire_id) AS cnt
                 FROM koinonia_campfire_members m
                 JOIN koinonia_campfires c ON c.id = m.campfire_id
                 WHERE m.guest_id = ? AND m.status = 'active' AND c.status != 'archived'`,
                [ident.guestId]
            )
        ]);
    return {
        createdCount: Number(createdRow && createdRow.cnt) || 0,
        maxCreated: MAX_CREATED_CAMPFIRES,
        joinedCount: Number(joinedRow && joinedRow.cnt) || 0,
        maxJoined: MAX_JOINED_CAMPFIRES
    };
}

async function createCampfire(db, { actor, body = {} }) {
    if (hasDisallowedFreeText(body)) {
        return { ok: false, status: 400, code: 'FREE_TEXT_NOT_ALLOWED', error: 'Campfires use preset names and cheers only — free-text chat is disabled.' };
    }
    const ident = getActorIdentity(actor);
    if (!ident) {
        return { ok: false, status: 401, code: 'ACTOR_REQUIRED', error: 'Active guest or member session required.' };
    }

    const quota = await getActorCampfireQuotaCounts(db, ident);
    if (quota.createdCount >= MAX_CREATED_CAMPFIRES) {
        return {
            ok: false,
            status: 400,
            code: 'CAMPFIRE_CREATE_LIMIT_REACHED',
            error: 'You already lead 3 Campfires (maximum). Delete one of your existing Campfires to create a new one.',
            quota
        };
    }
    if (quota.joinedCount >= MAX_JOINED_CAMPFIRES) {
        return {
            ok: false,
            status: 400,
            code: 'CAMPFIRE_JOIN_LIMIT_REACHED',
            error: 'You already belong to 15 active Campfires (maximum). Leave a Campfire before creating a new one.',
            quota
        };
    }

    const presetName = String(body.presetName || body.preset_name || CAMPFIRE_PRESET_NAMES[0]).trim();
    if (!CAMPFIRE_PRESET_NAME_SET.has(presetName)) {
        return { ok: false, status: 400, code: 'INVALID_PRESET_NAME', error: 'Please select one of the preset Campfire names.' };
    }

    const emblemKey = String(body.emblemKey || body.emblem_key || 'flame').trim();
    if (!CAMPFIRE_EMBLEM_SET.has(emblemKey)) {
        return { ok: false, status: 400, code: 'INVALID_EMBLEM', error: 'Please select one of the preset Campfire emblems.' };
    }

    const stewardApproved = actor.mode === 'member'
        ? await isApprovedCampfireSteward(db, actor.auth)
        : false;

    const rawCustomName = body.customName !== undefined ? body.customName : body.custom_name;
    let cleanCustomName = null;
    if (rawCustomName !== undefined && rawCustomName !== null && String(rawCustomName).trim() !== '') {
        if (!stewardApproved) {
            return {
                ok: false,
                status: 400,
                code: 'CUSTOM_NAME_STEWARD_ONLY',
                error: 'Only an approved Torchbearers Companion can set a custom Campfire name.'
            };
        }
        const checked = sanitizeStewardCustomName(rawCustomName);
        if (!checked.ok) {
            return { ok: false, status: 400, code: checked.code, error: checked.error };
        }
        cleanCustomName = checked.value;
    }

    let maxMembers = ACTIVE_CAMPFIRE_MAX_MEMBERS;
    if (body.maxMembers !== undefined || body.max_members !== undefined) {
        const parsedMax = Number(body.maxMembers !== undefined ? body.maxMembers : body.max_members);
        if (!Number.isInteger(parsedMax) || parsedMax < MIN_CAMPFIRE_MAX_MEMBERS || parsedMax > ACTIVE_CAMPFIRE_MAX_MEMBERS) {
            return { ok: false, status: 400, code: 'INVALID_MAX_MEMBERS', error: 'Campfire size must be between 4 and 12.' };
        }
        maxMembers = parsedMax;
    }

    const nowIso = new Date().toISOString();
    const campfireId = generateGuestUuid();
    const inviteCode = await generateUniqueInviteCode(db);
    const initialStatus = stewardApproved ? 'active' : 'pending_steward';
    const initialRole = stewardApproved ? 'steward' : 'founder';

    await runImmediateTransaction(db, async () => {
        await dbRun(
            db,
            `INSERT INTO koinonia_campfires (
                id, invite_code, preset_name, custom_name, emblem_key, status, max_members,
                creator_actor_type, creator_youth_id, creator_guest_id,
                promoted_small_group_id, shared_sparks, created_at, activated_at, updated_at, archived_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?, ?, NULL)`,
            [
                campfireId,
                inviteCode,
                presetName,
                cleanCustomName,
                emblemKey,
                initialStatus,
                maxMembers,
                ident.actorType,
                ident.youthId,
                ident.guestId,
                nowIso,
                stewardApproved ? nowIso : null,
                nowIso
            ]
        );

        await dbRun(
            db,
            `INSERT INTO koinonia_campfire_members (
                campfire_id, actor_type, youth_id, guest_id, role, status, joined_at, left_at
            ) VALUES (?, ?, ?, ?, ?, 'active', ?, NULL)`,
            [campfireId, ident.actorType, ident.youthId, ident.guestId, initialRole, nowIso]
        );

        await dbRun(
            db,
            `INSERT INTO koinonia_campfire_activities (
                campfire_id, actor_type, youth_id, guest_id, activity_kind, preset_code, event_id, created_at
            ) VALUES (?, ?, ?, ?, 'created', NULL, NULL, ?)`,
            [campfireId, ident.actorType, ident.youthId, ident.guestId, nowIso]
        );
    });

    await grantMasteryBadge(db, actor, 'campfire-friend').catch(() => {});

    const detail = await hydrateCampfireDetail(db, campfireId, ident);
    return { ok: true, status: 201, campfire: detail };
}

async function joinCampfireByCode(db, { actor, inviteCode: rawCode }) {
    const ident = getActorIdentity(actor);
    if (!ident) {
        return { ok: false, status: 401, code: 'ACTOR_REQUIRED', error: 'Active guest or member session required.' };
    }
    const inviteCode = normalizeInviteCode(rawCode);
    if (!inviteCode) {
        return { ok: false, status: 400, code: 'INVALID_INVITE_CODE', error: 'Please enter a valid 6-character Campfire invite code.' };
    }

    const cf = await dbGet(db, `SELECT * FROM koinonia_campfires WHERE invite_code = ? LIMIT 1`, [inviteCode]);
    if (!cf) {
        return { ok: false, status: 404, code: 'CAMPFIRE_NOT_FOUND', error: 'Campfire not found for that invite code.' };
    }
    if (cf.status === 'archived') {
        return { ok: false, status: 409, code: 'CAMPFIRE_ARCHIVED', error: 'This Campfire has been archived.' };
    }

    // Idempotent if already an active member
    const existing = ident.youthId
        ? await dbGet(db, `SELECT id, role FROM koinonia_campfire_members WHERE campfire_id = ? AND youth_id = ? AND status = 'active' LIMIT 1`, [cf.id, ident.youthId])
        : await dbGet(db, `SELECT id, role FROM koinonia_campfire_members WHERE campfire_id = ? AND guest_id = ? AND status = 'active' LIMIT 1`, [cf.id, ident.guestId]);
    if (existing) {
        const detail = await hydrateCampfireDetail(db, cf.id, ident);
        return { ok: true, status: 200, alreadyMember: true, campfire: detail };
    }

    const quota = await getActorCampfireQuotaCounts(db, ident);
    if (quota.joinedCount >= MAX_JOINED_CAMPFIRES) {
        return {
            ok: false,
            status: 400,
            code: 'CAMPFIRE_JOIN_LIMIT_REACHED',
            error: 'You already belong to 15 active Campfires (maximum). Leave a Campfire to join a new one.',
            quota
        };
    }

    const stewardApproved = actor.mode === 'member'
        ? await isApprovedCampfireSteward(db, actor.auth)
        : false;

    const countRow = await dbGet(
        db,
        `SELECT COUNT(*) AS cnt FROM koinonia_campfire_members WHERE campfire_id = ? AND status = 'active'`,
        [cf.id]
    );
    const activeCount = Number(countRow && countRow.cnt) || 0;

    if (cf.status === 'needs_steward' && !stewardApproved) {
        return {
            ok: false,
            status: 409,
            code: 'CAMPFIRE_NEEDS_STEWARD',
            error: 'This Campfire is waiting for a Torchbearers Companion before new friends can join.'
        };
    }

    if (cf.status === 'pending_steward' && !stewardApproved && activeCount >= PENDING_STEWARD_CAP) {
        return {
            ok: false,
            status: 409,
            code: 'PENDING_STEWARD_CAP_REACHED',
            error: 'This Campfire has reached its 4 founding seats. Once a Torchbearers Companion joins, up to 12 friends can gather!'
        };
    }

    const maxMembers = Number(cf.max_members) || ACTIVE_CAMPFIRE_MAX_MEMBERS;
    if (activeCount >= maxMembers) {
        return {
            ok: false,
            status: 409,
            code: 'CAMPFIRE_FULL',
            error: 'This Campfire is currently full.'
        };
    }

    const nowIso = new Date().toISOString();
    const joinRole = (stewardApproved && (cf.status === 'pending_steward' || cf.status === 'needs_steward'))
        ? 'steward'
        : 'member';
    const activatesCampfire = joinRole === 'steward' && (cf.status === 'pending_steward' || cf.status === 'needs_steward');

    await runImmediateTransaction(db, async () => {
        await dbRun(
            db,
            `INSERT INTO koinonia_campfire_members (
                campfire_id, actor_type, youth_id, guest_id, role, status, joined_at, left_at
            ) VALUES (?, ?, ?, ?, ?, 'active', ?, NULL)`,
            [cf.id, ident.actorType, ident.youthId, ident.guestId, joinRole, nowIso]
        );

        if (activatesCampfire) {
            await dbRun(
                db,
                `UPDATE koinonia_campfires
                 SET status = 'active', activated_at = COALESCE(activated_at, ?), updated_at = ?
                 WHERE id = ?`,
                [nowIso, nowIso, cf.id]
            );
            await dbRun(
                db,
                `INSERT INTO koinonia_campfire_activities (
                    campfire_id, actor_type, youth_id, guest_id, activity_kind, preset_code, event_id, created_at
                ) VALUES (?, ?, ?, ?, 'steward_joined', NULL, NULL, ?)`,
                [cf.id, ident.actorType, ident.youthId, ident.guestId, nowIso]
            );
        } else {
            await dbRun(
                db,
                `UPDATE koinonia_campfires SET updated_at = ? WHERE id = ?`,
                [nowIso, cf.id]
            );
            await dbRun(
                db,
                `INSERT INTO koinonia_campfire_activities (
                    campfire_id, actor_type, youth_id, guest_id, activity_kind, preset_code, event_id, created_at
                ) VALUES (?, ?, ?, ?, 'member_joined', NULL, NULL, ?)`,
                [cf.id, ident.actorType, ident.youthId, ident.guestId, nowIso]
            );
        }
    });

    await grantMasteryBadge(db, actor, 'campfire-friend').catch(() => {});

    const detail = await hydrateCampfireDetail(db, cf.id, ident);
    return { ok: true, status: 200, alreadyMember: false, activated: activatesCampfire, campfire: detail };
}

async function listMyCampfires(db, { actor }) {
    const ident = getActorIdentity(actor);
    if (!ident) {
        return { ok: false, status: 401, code: 'ACTOR_REQUIRED', error: 'Active guest or member session required.' };
    }

    const rows = ident.youthId
        ? await dbAll(
            db,
            `SELECT DISTINCT c.id
             FROM koinonia_campfire_members m
             JOIN koinonia_campfires c ON c.id = m.campfire_id
             WHERE m.youth_id = ? AND m.status = 'active' AND c.status != 'archived'
             ORDER BY c.updated_at DESC`,
            [ident.youthId]
        )
        : await dbAll(
            db,
            `SELECT DISTINCT c.id
             FROM koinonia_campfire_members m
             JOIN koinonia_campfires c ON c.id = m.campfire_id
             WHERE m.guest_id = ? AND m.status = 'active' AND c.status != 'archived'
             ORDER BY c.updated_at DESC`,
            [ident.guestId]
        );

    const campfires = [];
    for (let i = 0; i < rows.length; i += 1) {
        const detail = await hydrateCampfireDetail(db, rows[i].id, ident);
        if (detail) campfires.push(detail);
    }

    const isSteward = actor.mode === 'member' ? await isApprovedCampfireSteward(db, actor.auth) : false;
    const isOversight = actor.mode === 'member' ? isCampfireOversightLeader(actor.auth) : false;
    const quota = await getActorCampfireQuotaCounts(db, ident);

    return {
        ok: true,
        campfires,
        quota,
        capabilities: {
            isSteward,
            isOversight
        }
    };
}

async function getCampfireById(db, { actor, campfireId }) {
    const ident = getActorIdentity(actor);
    if (!ident) {
        return { ok: false, status: 401, code: 'ACTOR_REQUIRED', error: 'Active guest or member session required.' };
    }
    const detail = await hydrateCampfireDetail(db, String(campfireId || '').trim(), ident);
    if (!detail) {
        return { ok: false, status: 404, code: 'CAMPFIRE_NOT_FOUND', error: 'Campfire not found.' };
    }

    const isSteward = actor.mode === 'member' ? await isApprovedCampfireSteward(db, actor.auth) : false;
    const isOversight = actor.mode === 'member' ? isCampfireOversightLeader(actor.auth) : false;
    if (!detail.isMember && !isSteward && !isOversight) {
        return { ok: false, status: 403, code: 'NOT_CAMPFIRE_MEMBER', error: 'Join this Campfire with its invite code to view details.' };
    }
    return { ok: true, campfire: detail };
}

async function sendCampfireCheer(db, { actor, campfireId, body = {} }) {
    if (hasDisallowedFreeText(body)) {
        return { ok: false, status: 400, code: 'FREE_TEXT_NOT_ALLOWED', error: 'Campfire cheers use safe presets only — free-text chat is disabled.' };
    }
    const ident = getActorIdentity(actor);
    if (!ident) {
        return { ok: false, status: 401, code: 'ACTOR_REQUIRED', error: 'Active guest or member session required.' };
    }
    const presetCode = String(body.presetCode || body.preset_code || body.cheer || '').trim();
    if (!Object.prototype.hasOwnProperty.call(CAMPFIRE_PRESET_CHEERS, presetCode)) {
        return { ok: false, status: 400, code: 'INVALID_PRESET_CHEER', error: 'Please select a valid preset cheer.' };
    }

    const cf = await dbGet(db, `SELECT * FROM koinonia_campfires WHERE id = ? LIMIT 1`, [campfireId]);
    if (!cf) {
        return { ok: false, status: 404, code: 'CAMPFIRE_NOT_FOUND', error: 'Campfire not found.' };
    }
    const membership = ident.youthId
        ? await dbGet(db, `SELECT id, role FROM koinonia_campfire_members WHERE campfire_id = ? AND youth_id = ? AND status = 'active' LIMIT 1`, [cf.id, ident.youthId])
        : await dbGet(db, `SELECT id, role FROM koinonia_campfire_members WHERE campfire_id = ? AND guest_id = ? AND status = 'active' LIMIT 1`, [cf.id, ident.guestId]);
    if (!membership) {
        return { ok: false, status: 403, code: 'NOT_CAMPFIRE_MEMBER', error: 'You must belong to this Campfire to send cheers.' };
    }
    if (cf.status !== 'active') {
        return {
            ok: false,
            status: 409,
            code: 'CAMPFIRE_NOT_ACTIVE',
            error: 'Campfire cheers unlock once a Torchbearers Companion joins and activates your Campfire.'
        };
    }

    const nowIso = new Date().toISOString();
    await runImmediateTransaction(db, async () => {
        await dbRun(
            db,
            `INSERT INTO koinonia_campfire_activities (
                campfire_id, actor_type, youth_id, guest_id, activity_kind, preset_code, event_id, created_at
            ) VALUES (?, ?, ?, ?, 'preset_cheer', ?, NULL, ?)`,
            [cf.id, ident.actorType, ident.youthId, ident.guestId, presetCode, nowIso]
        );
        await dbRun(
            db,
            `UPDATE koinonia_campfires SET shared_sparks = shared_sparks + 5, updated_at = ? WHERE id = ?`,
            [nowIso, cf.id]
        );
    });

    const communityGoal = await contributeToCommunityGoal(db, {
        points: 5,
        actorKey: ident.actorKey
    });

    const detail = await hydrateCampfireDetail(db, cf.id, ident);
    return {
        ok: true,
        presetCode,
        presetLabel: CAMPFIRE_PRESET_CHEERS[presetCode],
        communityGoal,
        campfire: detail
    };
}

async function leaveCampfire(db, { actor, campfireId }) {
    const ident = getActorIdentity(actor);
    if (!ident) {
        return { ok: false, status: 401, code: 'ACTOR_REQUIRED', error: 'Active guest or member session required.' };
    }
    const cf = await dbGet(db, `SELECT * FROM koinonia_campfires WHERE id = ? LIMIT 1`, [campfireId]);
    if (!cf) {
        return { ok: false, status: 404, code: 'CAMPFIRE_NOT_FOUND', error: 'Campfire not found.' };
    }

    const membership = ident.youthId
        ? await dbGet(db, `SELECT id, role FROM koinonia_campfire_members WHERE campfire_id = ? AND youth_id = ? AND status = 'active' LIMIT 1`, [cf.id, ident.youthId])
        : await dbGet(db, `SELECT id, role FROM koinonia_campfire_members WHERE campfire_id = ? AND guest_id = ? AND status = 'active' LIMIT 1`, [cf.id, ident.guestId]);
    if (!membership) {
        return { ok: false, status: 404, code: 'NOT_CAMPFIRE_MEMBER', error: 'You are not an active member of this Campfire.' };
    }

    const nowIso = new Date().toISOString();
    let shiftedToNeedsSteward = false;

    await runImmediateTransaction(db, async () => {
        await dbRun(
            db,
            `UPDATE koinonia_campfire_members SET status = 'left', left_at = ? WHERE id = ?`,
            [nowIso, membership.id]
        );

        if (membership.role === 'steward') {
            await dbRun(
                db,
                `INSERT INTO koinonia_campfire_activities (
                    campfire_id, actor_type, youth_id, guest_id, activity_kind, preset_code, event_id, created_at
                ) VALUES (?, ?, ?, ?, 'steward_left', NULL, NULL, ?)`,
                [cf.id, ident.actorType, ident.youthId, ident.guestId, nowIso]
            );
        }

        const counts = await dbGet(
            db,
            `SELECT
                COUNT(*) AS remaining_total,
                SUM(CASE WHEN role = 'steward' THEN 1 ELSE 0 END) AS remaining_stewards
             FROM koinonia_campfire_members
             WHERE campfire_id = ? AND status = 'active'`,
            [cf.id]
        );
        const remainingTotal = Number(counts && counts.remaining_total) || 0;
        const remainingStewards = Number(counts && counts.remaining_stewards) || 0;

        if (cf.status === 'active' && remainingStewards === 0 && remainingTotal > 0) {
            shiftedToNeedsSteward = true;
            await dbRun(
                db,
                `UPDATE koinonia_campfires SET status = 'needs_steward', updated_at = ? WHERE id = ?`,
                [nowIso, cf.id]
            );
        } else {
            await dbRun(
                db,
                `UPDATE koinonia_campfires SET updated_at = ? WHERE id = ?`,
                [nowIso, cf.id]
            );
        }
    });

    const updated = await hydrateCampfireDetail(db, cf.id, ident);
    return {
        ok: true,
        left: true,
        shiftedToNeedsSteward,
        campfire: updated
    };
}

async function listStewardQueue(db, { auth }) {
    const rows = await dbAll(
        db,
        `SELECT id FROM koinonia_campfires
         WHERE status IN ('pending_steward', 'needs_steward')
         ORDER BY CASE status WHEN 'needs_steward' THEN 0 ELSE 1 END, created_at ASC
         LIMIT 50`
    );
    const viewerIdent = auth && auth.youthId
        ? { actorType: 'member', youthId: Number(auth.youthId), guestId: null, actorKey: deriveOpaqueActorKey('member', auth.youthId) }
        : null;
    const queue = [];
    for (let i = 0; i < rows.length; i += 1) {
        const detail = await hydrateCampfireDetail(db, rows[i].id, viewerIdent);
        if (detail) queue.push(detail);
    }
    return { ok: true, queue };
}

async function claimCampfireAsSteward(db, { auth, campfireId }) {
    const youthId = auth && auth.youthId ? Number(auth.youthId) : null;
    if (!youthId) {
        return { ok: false, status: 403, code: 'LINKED_MEMBER_REQUIRED', error: 'A linked FOG member profile is required to steward a Campfire.' };
    }
    const cf = await dbGet(db, `SELECT * FROM koinonia_campfires WHERE id = ? LIMIT 1`, [campfireId]);
    if (!cf) {
        return { ok: false, status: 404, code: 'CAMPFIRE_NOT_FOUND', error: 'Campfire not found.' };
    }
    if (cf.status === 'archived') {
        return { ok: false, status: 409, code: 'CAMPFIRE_ARCHIVED', error: 'Archived Campfires cannot be claimed.' };
    }

    const nowIso = new Date().toISOString();
    const ident = { actorType: 'member', youthId, guestId: null, actorKey: deriveOpaqueActorKey('member', youthId) };

    await runImmediateTransaction(db, async () => {
        const existing = await dbGet(
            db,
            `SELECT id, role FROM koinonia_campfire_members WHERE campfire_id = ? AND youth_id = ? AND status = 'active' LIMIT 1`,
            [cf.id, youthId]
        );
        if (existing) {
            if (existing.role !== 'steward') {
                await dbRun(db, `UPDATE koinonia_campfire_members SET role = 'steward' WHERE id = ?`, [existing.id]);
            }
        } else {
            await dbRun(
                db,
                `INSERT INTO koinonia_campfire_members (
                    campfire_id, actor_type, youth_id, guest_id, role, status, joined_at, left_at
                ) VALUES (?, 'member', ?, NULL, 'steward', 'active', ?, NULL)`,
                [cf.id, youthId, nowIso]
            );
        }

        await dbRun(
            db,
            `UPDATE koinonia_campfires
             SET status = 'active', activated_at = COALESCE(activated_at, ?), updated_at = ?
             WHERE id = ?`,
            [nowIso, nowIso, cf.id]
        );

        await dbRun(
            db,
            `INSERT INTO koinonia_campfire_activities (
                campfire_id, actor_type, youth_id, guest_id, activity_kind, preset_code, event_id, created_at
            ) VALUES (?, 'member', ?, NULL, 'steward_joined', NULL, NULL, ?)`,
            [cf.id, youthId, nowIso]
        );
    });

    const detail = await hydrateCampfireDetail(db, cf.id, ident);
    return { ok: true, campfire: detail };
}

async function postCampfireEventInvite(db, { auth, campfireId, eventId }) {
    const youthId = auth && auth.youthId ? Number(auth.youthId) : null;
    if (!youthId) {
        return { ok: false, status: 403, code: 'LINKED_MEMBER_REQUIRED', error: 'Linked FOG profile required.' };
    }
    const cf = await dbGet(db, `SELECT * FROM koinonia_campfires WHERE id = ? LIMIT 1`, [campfireId]);
    if (!cf) {
        return { ok: false, status: 404, code: 'CAMPFIRE_NOT_FOUND', error: 'Campfire not found.' };
    }
    if (cf.status !== 'active') {
        return { ok: false, status: 409, code: 'CAMPFIRE_NOT_ACTIVE', error: 'Activate this Campfire before sharing event invites.' };
    }

    const isOversight = isCampfireOversightLeader(auth);
    const stewardRow = await dbGet(
        db,
        `SELECT id FROM koinonia_campfire_members WHERE campfire_id = ? AND youth_id = ? AND role = 'steward' AND status = 'active' LIMIT 1`,
        [cf.id, youthId]
    );
    if (!stewardRow && !isOversight) {
        return { ok: false, status: 403, code: 'STEWARD_MEMBERSHIP_REQUIRED', error: 'Only an assigned Companion of this Campfire can share event invites.' };
    }

    const cleanEventId = Number(eventId);
    if (!Number.isInteger(cleanEventId) || cleanEventId <= 0) {
        return { ok: false, status: 400, code: 'INVALID_EVENT_ID', error: 'Valid eventId is required.' };
    }
    const ev = await dbGet(db, `SELECT id, name, event_date, time_start, venue, prereg_title, site_other FROM events WHERE id = ? LIMIT 1`, [cleanEventId]);
    if (!ev) {
        return { ok: false, status: 404, code: 'EVENT_NOT_FOUND', error: 'Event not found.' };
    }

    const nowIso = new Date().toISOString();
    await runImmediateTransaction(db, async () => {
        await dbRun(
            db,
            `INSERT INTO koinonia_campfire_activities (
                campfire_id, actor_type, youth_id, guest_id, activity_kind, preset_code, event_id, created_at
            ) VALUES (?, 'member', ?, NULL, 'event_invite', NULL, ?, ?)`,
            [cf.id, youthId, cleanEventId, nowIso]
        );
        await dbRun(db, `UPDATE koinonia_campfires SET updated_at = ? WHERE id = ?`, [nowIso, cf.id]);
    });

    const ident = { actorType: 'member', youthId, guestId: null, actorKey: deriveOpaqueActorKey('member', youthId) };
    const detail = await hydrateCampfireDetail(db, cf.id, ident);
    return { ok: true, campfire: detail };
}

async function updateCampfireSettings(db, { auth, campfireId, body = {} }) {
    if (hasDisallowedFreeText(body)) {
        return { ok: false, status: 400, code: 'FREE_TEXT_NOT_ALLOWED', error: 'Free-text fields are not allowed.' };
    }
    const youthId = auth && auth.youthId ? Number(auth.youthId) : null;
    const cf = await dbGet(db, `SELECT * FROM koinonia_campfires WHERE id = ? LIMIT 1`, [campfireId]);
    if (!cf) {
        return { ok: false, status: 404, code: 'CAMPFIRE_NOT_FOUND', error: 'Campfire not found.' };
    }

    const isOversight = isCampfireOversightLeader(auth);
    const stewardRow = youthId
        ? await dbGet(
            db,
            `SELECT id FROM koinonia_campfire_members WHERE campfire_id = ? AND youth_id = ? AND role = 'steward' AND status = 'active' LIMIT 1`,
            [cf.id, youthId]
        )
        : null;
    if (!stewardRow && !isOversight) {
        return { ok: false, status: 403, code: 'STEWARD_MEMBERSHIP_REQUIRED', error: 'Only an assigned Companion or Shepherd Leader can update Campfire settings.' };
    }

    let nextCustomName = cf.custom_name;
    if (body.customName !== undefined || body.custom_name !== undefined) {
        const raw = body.customName !== undefined ? body.customName : body.custom_name;
        const checked = sanitizeStewardCustomName(raw);
        if (!checked.ok) return { ok: false, status: 400, code: checked.code, error: checked.error };
        nextCustomName = checked.value;
    }

    let nextEmblem = cf.emblem_key;
    if (body.emblemKey !== undefined || body.emblem_key !== undefined) {
        const rawEmblem = String(body.emblemKey !== undefined ? body.emblemKey : body.emblem_key).trim();
        if (!CAMPFIRE_EMBLEM_SET.has(rawEmblem)) {
            return { ok: false, status: 400, code: 'INVALID_EMBLEM', error: 'Invalid emblem key.' };
        }
        nextEmblem = rawEmblem;
    }

    let nextMax = Number(cf.max_members) || ACTIVE_CAMPFIRE_MAX_MEMBERS;
    if (body.maxMembers !== undefined || body.max_members !== undefined) {
        const parsedMax = Number(body.maxMembers !== undefined ? body.maxMembers : body.max_members);
        if (!Number.isInteger(parsedMax) || parsedMax < MIN_CAMPFIRE_MAX_MEMBERS || parsedMax > ACTIVE_CAMPFIRE_MAX_MEMBERS) {
            return { ok: false, status: 400, code: 'INVALID_MAX_MEMBERS', error: 'maxMembers must be between 4 and 12.' };
        }
        nextMax = parsedMax;
    }

    const nowIso = new Date().toISOString();
    await dbRun(
        db,
        `UPDATE koinonia_campfires SET custom_name = ?, emblem_key = ?, max_members = ?, updated_at = ? WHERE id = ?`,
        [nextCustomName, nextEmblem, nextMax, nowIso, cf.id]
    );

    const ident = youthId
        ? { actorType: 'member', youthId, guestId: null, actorKey: deriveOpaqueActorKey('member', youthId) }
        : null;
    const detail = await hydrateCampfireDetail(db, cf.id, ident);
    return { ok: true, campfire: detail };
}

async function getCampfireOversight(db, { auth }) {
    const rows = await dbAll(
        db,
        `SELECT id FROM koinonia_campfires
         ORDER BY CASE status
             WHEN 'needs_steward' THEN 0
             WHEN 'pending_steward' THEN 1
             WHEN 'active' THEN 2
             ELSE 3
         END, updated_at DESC
         LIMIT 100`
    );
    const viewerIdent = auth && auth.youthId
        ? { actorType: 'member', youthId: Number(auth.youthId), guestId: null, actorKey: deriveOpaqueActorKey('member', auth.youthId) }
        : null;
    const campfires = [];
    const summary = { total: 0, active: 0, pendingSteward: 0, needsSteward: 0, archived: 0, promoted: 0 };
    for (let i = 0; i < rows.length; i += 1) {
        const detail = await hydrateCampfireDetail(db, rows[i].id, viewerIdent);
        if (!detail) continue;
        campfires.push(detail);
        summary.total += 1;
        if (detail.status === 'active') summary.active += 1;
        else if (detail.status === 'pending_steward') summary.pendingSteward += 1;
        else if (detail.status === 'needs_steward') summary.needsSteward += 1;
        else if (detail.status === 'archived') summary.archived += 1;
        if (detail.promotedSmallGroupId) summary.promoted += 1;
    }
    return { ok: true, summary, campfires };
}

async function promoteCampfireToFireCircle(db, { auth, campfireId, body = {} }) {
    const cf = await dbGet(db, `SELECT * FROM koinonia_campfires WHERE id = ? LIMIT 1`, [campfireId]);
    if (!cf) {
        return { ok: false, status: 404, code: 'CAMPFIRE_NOT_FOUND', error: 'Campfire not found.' };
    }
    if (cf.status === 'archived') {
        return { ok: false, status: 409, code: 'CAMPFIRE_ARCHIVED', error: 'Cannot promote an archived Campfire.' };
    }

    const nowIso = new Date().toISOString();
    const nowTs = getManilaTimestamp();
    const actorYouthId = auth && auth.youthId ? Number(auth.youthId) : null;

    let targetSmallGroupId = body.smallGroupId !== undefined ? Number(body.smallGroupId) : (body.small_group_id !== undefined ? Number(body.small_group_id) : null);

    await runImmediateTransaction(db, async () => {
        if (targetSmallGroupId && Number.isInteger(targetSmallGroupId) && targetSmallGroupId > 0) {
            const existingGroup = await dbGet(db, `SELECT id FROM small_groups WHERE id = ? LIMIT 1`, [targetSmallGroupId]);
            if (!existingGroup) {
                throw Object.assign(new Error('Target Fire Circle small_group not found.'), { status: 404, code: 'FIRE_CIRCLE_NOT_FOUND' });
            }
        } else {
            // Find an active steward's youth_id as Fire Circle leader, falling back to oversight leader
            const stewardMember = await dbGet(
                db,
                `SELECT youth_id FROM koinonia_campfire_members
                 WHERE campfire_id = ? AND status = 'active' AND role = 'steward' AND youth_id IS NOT NULL
                 ORDER BY id ASC LIMIT 1`,
                [cf.id]
            );
            const leaderYouthId = (stewardMember && Number(stewardMember.youth_id)) || actorYouthId || null;
            const groupName = String(body.fireCircleName || cf.custom_name || cf.preset_name || 'Fire Circle').trim().slice(0, 60);
            const inserted = await dbRun(
                db,
                `INSERT INTO small_groups (name, leader_id, meeting_schedule, venue, group_type, games_enabled, created_at)
                 VALUES (?, ?, ?, ?, 'fire_circle', 1, ?)`,
                [groupName, leaderYouthId, 'Weekly', 'Torchbearers Community', nowTs]
            );
            targetSmallGroupId = Number(inserted.lastID);
        }

        // Enroll verified member participants from this Campfire into the Fire Circle
        const verifiedMembers = await dbAll(
            db,
            `SELECT youth_id, role FROM koinonia_campfire_members
             WHERE campfire_id = ? AND status = 'active' AND youth_id IS NOT NULL`,
            [cf.id]
        );
        for (let i = 0; i < verifiedMembers.length; i += 1) {
            const m = verifiedMembers[i];
            await dbRun(
                db,
                `INSERT OR IGNORE INTO small_group_members (group_id, youth_id, joined_at, status, role)
                 VALUES (?, ?, ?, 'Approved', 'Member')`,
                [targetSmallGroupId, Number(m.youth_id), nowTs]
            ).catch(() => {});
        }

        await dbRun(
            db,
            `UPDATE koinonia_campfires
             SET promoted_small_group_id = ?, updated_at = ?
             WHERE id = ?`,
            [targetSmallGroupId, nowIso, cf.id]
        );

        await dbRun(
            db,
            `INSERT INTO koinonia_campfire_activities (
                campfire_id, actor_type, youth_id, guest_id, activity_kind, preset_code, event_id, created_at
            ) VALUES (?, ?, ?, NULL, 'promoted_fire_circle', NULL, NULL, ?)`,
            [cf.id, actorYouthId ? 'member' : 'system', actorYouthId, nowIso]
        );
    });

    const ident = actorYouthId
        ? { actorType: 'member', youthId: actorYouthId, guestId: null, actorKey: deriveOpaqueActorKey('member', actorYouthId) }
        : null;
    const detail = await hydrateCampfireDetail(db, cf.id, ident);
    return {
        ok: true,
        promotedSmallGroupId: targetSmallGroupId,
        campfire: detail
    };
}

async function archiveCampfire(db, { auth, campfireId }) {
    const cf = await dbGet(db, `SELECT * FROM koinonia_campfires WHERE id = ? LIMIT 1`, [campfireId]);
    if (!cf) {
        return { ok: false, status: 404, code: 'CAMPFIRE_NOT_FOUND', error: 'Campfire not found.' };
    }
    const nowIso = new Date().toISOString();
    const actorYouthId = auth && auth.youthId ? Number(auth.youthId) : null;

    await runImmediateTransaction(db, async () => {
        await dbRun(
            db,
            `UPDATE koinonia_campfires
             SET status = 'archived', archived_at = COALESCE(archived_at, ?), updated_at = ?
             WHERE id = ?`,
            [nowIso, nowIso, cf.id]
        );
        await dbRun(
            db,
            `INSERT INTO koinonia_campfire_activities (
                campfire_id, actor_type, youth_id, guest_id, activity_kind, preset_code, event_id, created_at
            ) VALUES (?, ?, ?, NULL, 'archived', NULL, NULL, ?)`,
            [cf.id, actorYouthId ? 'member' : 'system', actorYouthId, nowIso]
        );
    });

    const ident = actorYouthId
        ? { actorType: 'member', youthId: actorYouthId, guestId: null, actorKey: deriveOpaqueActorKey('member', actorYouthId) }
        : null;
    const detail = await hydrateCampfireDetail(db, cf.id, ident);
    return { ok: true, archived: true, campfire: detail };
}

async function deleteCampfire(db, { auth, campfireId }) {
    const cf = await dbGet(db, `SELECT * FROM koinonia_campfires WHERE id = ? LIMIT 1`, [String(campfireId || '').trim()]);
    if (!cf) {
        return { ok: false, status: 404, code: 'CAMPFIRE_NOT_FOUND', error: 'Campfire not found.' };
    }
    const actorYouthId = auth && auth.youthId ? Number(auth.youthId) : null;
    const isCreator = Boolean(
        actorYouthId
        && cf.creator_actor_type === 'member'
        && Number(cf.creator_youth_id) === actorYouthId
    );
    const isOversight = isCampfireOversightLeader(auth);
    if (!isCreator && !isOversight) {
        return {
            ok: false,
            status: 403,
            code: 'FORBIDDEN_DELETE_CAMPFIRE',
            error: 'Only the Campfire creator or an authorized leader can delete this Campfire.'
        };
    }

    const nowIso = new Date().toISOString();
    await runImmediateTransaction(db, async () => {
        await dbRun(
            db,
            `UPDATE koinonia_campfires
             SET status = 'archived', archived_at = COALESCE(archived_at, ?), updated_at = ?
             WHERE id = ?`,
            [nowIso, nowIso, cf.id]
        );
        await dbRun(
            db,
            `UPDATE koinonia_campfire_members
             SET status = 'left', left_at = COALESCE(left_at, ?)
             WHERE campfire_id = ? AND status = 'active'`,
            [nowIso, cf.id]
        );
        await dbRun(
            db,
            `INSERT INTO koinonia_campfire_activities (
                campfire_id, actor_type, youth_id, guest_id, activity_kind, preset_code, event_id, created_at
            ) VALUES (?, ?, ?, NULL, 'archived', NULL, NULL, ?)`,
            [cf.id, actorYouthId ? 'member' : 'system', actorYouthId, nowIso]
        );
    });

    const ident = actorYouthId
        ? { actorType: 'member', youthId: actorYouthId, guestId: null, actorKey: deriveOpaqueActorKey('member', actorYouthId) }
        : null;
    const quota = ident ? await getActorCampfireQuotaCounts(db, ident) : null;
    return { ok: true, status: 200, deleted: true, campfireId: String(cf.id), quota };
}

module.exports = {
    PENDING_STEWARD_CAP,
    ACTIVE_CAMPFIRE_MAX_MEMBERS,
    MIN_CAMPFIRE_MAX_MEMBERS,
    MAX_CREATED_CAMPFIRES,
    MAX_JOINED_CAMPFIRES,
    CAMPFIRE_PRESET_NAMES,
    CAMPFIRE_EMBLEMS,
    CAMPFIRE_PRESET_CHEERS,
    normalizeInviteCode,
    sanitizeStewardCustomName,
    isApprovedCampfireSteward,
    isCampfireOversightLeader,
    getActorCampfireQuotaCounts,
    createCampfire,
    joinCampfireByCode,
    listMyCampfires,
    getCampfireById,
    sendCampfireCheer,
    leaveCampfire,
    deleteCampfire,
    listStewardQueue,
    claimCampfireAsSteward,
    postCampfireEventInvite,
    updateCampfireSettings,
    getCampfireOversight,
    promoteCampfireToFireCircle,
    archiveCampfire
};
