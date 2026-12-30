'use strict';

/**
 * FOG Portal v231 — Server-Authoritative Real-Life + Digital Claimable Unlock Engine
 * lib/koinonia-unlocks.js
 *
 * Strict 5-Tier Value Ladder where Real-Life FOG Portal Commitments STRICTLY outrank
 * Digital Game Keepsakes. Celebrates real-life faithfulness, participation, and service ONLY —
 * NEVER a holiness score or spiritual worth ranking. Zero PII. Zero new SQLite tables.
 */

const {
    AVATAR_HEX_PALETTE,
    AVATAR_EXTENDED_ROBE_HEX,
    AVATAR_ROBE_COLORS,
    AVATAR_HAIR_STYLES,
    AVATAR_HAIR_COLORS,
    AVATAR_SKIN_TONES,
    AVATAR_ACCESSORIES,
    AVATAR_EXTENDED_OPTIONS,
    DEFAULT_AVATAR_CONFIG,
    DEFAULT_AVATAR_EXTRAS,
    sanitizeAvatarConfig,
    sanitizeAvatarExtras
} = require('./koinonia-schema');
const { getManilaTimestamp } = require('./ember-haven-schema');
const {
    hasFeaturePreviewPermission,
    loadUserAccessScopesFromDb
} = require('./koinonia-features');

const UNLOCK_TIERS = Object.freeze({
    starter: Object.freeze({
        id: 'starter',
        rank: 1,
        label: 'Starter',
        shortLabel: 'Starter',
        minValue: 10,
        maxValue: 10,
        frameColor: '#78716C',
        badgeBg: '#F5F5F4',
        badgeText: '#44403C',
        isRealLife: false,
        description: 'Free from Day 1 for all Guests & Members'
    }),
    digital_keepsake: Object.freeze({
        id: 'digital_keepsake',
        rank: 2,
        label: 'Digital Keepsake',
        shortLabel: 'Digital',
        minValue: 25,
        maxValue: 40,
        frameColor: '#0F766E',
        badgeBg: '#F0FDFA',
        badgeText: '#115E59',
        isRealLife: false,
        description: 'Fun island activity keepsakes'
    }),
    gatherer: Object.freeze({
        id: 'gatherer',
        rank: 3,
        label: 'Gatherer',
        shortLabel: 'Gatherer',
        minValue: 75,
        maxValue: 120,
        frameColor: '#0284C7',
        badgeBg: '#F0F9FF',
        badgeText: '#075985',
        isRealLife: true,
        description: 'Real-life FOG attendance & commitment'
    }),
    steward: Object.freeze({
        id: 'steward',
        rank: 4,
        label: 'Steward',
        shortLabel: 'Steward',
        minValue: 160,
        maxValue: 220,
        frameColor: '#D97706',
        badgeBg: '#FFFBEB',
        badgeText: '#92400E',
        isRealLife: true,
        description: 'Real-life serving, ministries & fellowship'
    }),
    legend: Object.freeze({
        id: 'legend',
        rank: 5,
        label: 'Torchbearer Legend',
        shortLabel: 'Legend',
        minValue: 300,
        maxValue: 500,
        frameColor: '#EA580C',
        badgeBg: '#FFF7ED',
        badgeText: '#9A3412',
        isRealLife: true,
        description: 'Top real-life community faithfulness milestones'
    })
});

const UNLOCK_TIER_ORDER = Object.freeze(['starter', 'digital_keepsake', 'gatherer', 'steward', 'legend']);

const UNLOCK_MILESTONES = Object.freeze([
    // Tier 1 — Starter (value 10, auto-earned & auto-claimed Day 1)
    Object.freeze({
        slug: 'island-explorer',
        name: 'Island Explorer',
        icon: '🧭',
        tier: 'starter',
        value: 10,
        isRealLife: false,
        autoClaimed: true,
        target: 1,
        unitLabel: 'Welcome',
        howEarned: 'Free from Day 1 for every Koinonia Island explorer',
        requirementHint: 'Available from Day 1',
        unlocks: Object.freeze([])
    }),

    // Tier 2 — Digital Keepsake (value 25–40 — STRICTLY LOWER than Real-Life)
    Object.freeze({
        slug: 'story-seeker',
        name: 'Story Seeker',
        icon: '📜',
        tier: 'digital_keepsake',
        value: 30,
        isRealLife: false,
        autoClaimed: false,
        target: 1,
        unitLabel: 'Story Rescues',
        howEarned: 'Completed a Bible Story Rescue adventure',
        requirementHint: 'Complete any Bible Story Rescue adventure to unlock',
        unlocks: Object.freeze([
            Object.freeze({ slot: 'accessory', id: 'scroll-charm', label: 'Scroll Charm' })
        ])
    }),
    Object.freeze({
        slug: 'harbor-voyager',
        name: 'Harbor Voyager',
        icon: '⛵',
        tier: 'digital_keepsake',
        value: 30,
        isRealLife: false,
        autoClaimed: false,
        target: 3,
        unitLabel: 'Dawnbreak Days',
        howEarned: 'Completed 3+ days in Season 1: Dawnbreak',
        requirementHint: 'Complete 3+ days in Season 1: Dawnbreak to unlock',
        unlocks: Object.freeze([
            Object.freeze({ slot: 'headwear', id: 'sailcloth-bandana', label: 'Sailcloth Bandana' })
        ])
    }),
    Object.freeze({
        slug: 'court-striker',
        name: 'Court Striker',
        icon: '🏀',
        tier: 'digital_keepsake',
        value: 25,
        isRealLife: false,
        autoClaimed: false,
        target: 1,
        unitLabel: 'Gold / 120+ Score',
        howEarned: 'Earned a Gold medal or 120+ score in Sports Fest',
        requirementHint: 'Earn a Gold medal or 120+ score in Sports Fest to unlock',
        unlocks: Object.freeze([
            Object.freeze({ slot: 'headwear', id: 'sport-headband', label: 'Sport Headband' })
        ])
    }),
    Object.freeze({
        slug: 'ridge-runner',
        name: 'Ridge Runner',
        icon: '⛰️',
        tier: 'digital_keepsake',
        value: 35,
        isRealLife: false,
        autoClaimed: false,
        target: 1,
        unitLabel: 'Summit Gold Clear',
        howEarned: 'Cleared a Summit Trials Gold tier run',
        requirementHint: 'Clear any Summit Trials Gold tier to unlock',
        unlocks: Object.freeze([
            Object.freeze({ slot: 'backGear', id: 'trail-pack', label: 'Trail Pack' })
        ])
    }),

    // Tier 3 — Gatherer (value 75–120 — Real-Life Attendance & Commitment)
    Object.freeze({
        slug: 'first-spark',
        name: 'First Spark',
        icon: '✨',
        tier: 'gatherer',
        value: 75,
        isRealLife: true,
        autoClaimed: false,
        target: 1,
        unitLabel: 'Gatherings',
        howEarned: 'Attended a real-life FOG gathering',
        requirementHint: 'Attend 1 real-life FOG gathering to unlock',
        unlocks: Object.freeze([
            Object.freeze({ slot: 'headwear', id: 'harbor-beanie', label: 'Harbor Beanie' })
        ])
    }),
    Object.freeze({
        slug: 'early-bird',
        name: 'Early Bird',
        icon: '🌅',
        tier: 'gatherer',
        value: 85,
        isRealLife: true,
        autoClaimed: false,
        target: 1,
        unitLabel: 'On-Time Check-Ins',
        howEarned: 'Checked in early or on time to a real-life FOG event',
        requirementHint: 'Check in early or on time to a real-life gathering to unlock',
        unlocks: Object.freeze([
            Object.freeze({ slot: 'headwear', id: 'sunrise-cap', label: 'Sunrise Cap' })
        ])
    }),
    Object.freeze({
        slug: 'promise-keeper',
        name: 'Promise Keeper',
        icon: '🤝',
        tier: 'gatherer',
        value: 90,
        isRealLife: true,
        autoClaimed: false,
        target: 1,
        unitLabel: 'Pre-Reg Check-Ins',
        howEarned: 'Pre-registered and checked in to the same real-life FOG event',
        requirementHint: 'Pre-register and check in to the same real-life gathering to unlock',
        unlocks: Object.freeze([
            Object.freeze({ slot: 'backGear', id: 'woven-scarf', label: 'Woven Scarf' })
        ])
    }),
    Object.freeze({
        slug: 'harbor-regular',
        name: 'Harbor Regular',
        icon: '📸',
        tier: 'gatherer',
        value: 100,
        isRealLife: true,
        autoClaimed: false,
        target: 3,
        unitLabel: 'Gatherings',
        howEarned: 'Attended 3+ real-life FOG gatherings',
        requirementHint: 'Attend 3 real-life gatherings to unlock',
        unlocks: Object.freeze([
            Object.freeze({ slot: 'robeColor', id: 'coastal-navy', label: 'Coastal Navy' }),
            Object.freeze({ slot: 'accessory', id: 'event-camera', label: 'Event Camera' })
        ])
    }),
    Object.freeze({
        slug: 'faithful-flame',
        name: 'Faithful Flame',
        icon: '🔥',
        tier: 'gatherer',
        value: 120,
        isRealLife: true,
        autoClaimed: false,
        target: 5,
        unitLabel: 'Gatherings',
        howEarned: 'Attended 5+ real-life FOG gatherings',
        requirementHint: 'Attend 5 real-life gatherings to unlock',
        unlocks: Object.freeze([
            Object.freeze({ slot: 'robeColor', id: 'sunburst-gold', label: 'Sunburst Gold' }),
            Object.freeze({ slot: 'aura', id: 'soft-ember', label: 'Soft Ember' })
        ])
    }),

    // Tier 4 — Steward (value 160–220 — Real-Life Serving, Ministries & Fellowship)
    Object.freeze({
        slug: 'circle-keeper',
        name: 'Circle Keeper',
        icon: '⭕',
        tier: 'steward',
        value: 165,
        isRealLife: true,
        autoClaimed: false,
        target: 1,
        unitLabel: 'Fire Circles',
        howEarned: 'Member or leader of a real-life Fire Circle small group',
        requirementHint: 'Join or lead a real-life Fire Circle small group to unlock',
        unlocks: Object.freeze([
            Object.freeze({ slot: 'robeColor', id: 'cozy-vest-amber', label: 'Cozy Vest Amber' }),
            Object.freeze({ slot: 'backGear', id: 'campfire-medallion', label: 'Campfire Medallion' })
        ])
    }),
    Object.freeze({
        slug: 'servants-heart',
        name: "Servant's Heart",
        icon: '⚓',
        tier: 'steward',
        value: 170,
        isRealLife: true,
        autoClaimed: false,
        target: 1,
        unitLabel: 'Ministries',
        howEarned: 'Active member of a real-life FOG ministry',
        requirementHint: 'Serve in an active FOG ministry to unlock',
        unlocks: Object.freeze([
            Object.freeze({ slot: 'robeColor', id: 'ministry-crimson', label: 'Ministry Crimson' })
        ])
    }),
    Object.freeze({
        slug: 'crew-builder',
        name: 'Crew Builder',
        icon: '🎤',
        tier: 'steward',
        value: 180,
        isRealLife: true,
        autoClaimed: false,
        target: 1,
        unitLabel: 'Events Served',
        howEarned: 'Served on a real-life event crew or committee',
        requirementHint: 'Serve in at least 1 real-life event role to unlock',
        unlocks: Object.freeze([
            Object.freeze({ slot: 'backGear', id: 'steward-sash', label: 'Steward Sash' }),
            Object.freeze({ slot: 'accessory', id: 'stage-mic', label: 'Stage Mic' })
        ])
    }),
    Object.freeze({
        slug: 'community-pillar',
        name: 'Community Pillar',
        icon: '🎒',
        tier: 'steward',
        value: 210,
        isRealLife: true,
        autoClaimed: false,
        target: 10,
        unitLabel: 'Gatherings',
        howEarned: 'Attended 10+ real-life FOG gatherings',
        requirementHint: 'Attend 10 real-life gatherings to unlock',
        unlocks: Object.freeze([
            Object.freeze({ slot: 'backGear', id: 'explorer-pack', label: 'Explorer Pack' }),
            Object.freeze({ slot: 'robeColor', id: 'royal-indigo', label: 'Royal Indigo' })
        ])
    }),

    // Tier 5 — Torchbearer Legend (value 300+ — Top Real-Life Prestige)
    Object.freeze({
        slug: 'alpha-graduate',
        name: 'Alpha Graduate',
        icon: '🕊️',
        tier: 'legend',
        value: 300,
        isRealLife: true,
        autoClaimed: false,
        target: 10,
        unitLabel: 'Alpha Chapters',
        howEarned: 'Completed all 10 Alpha Youth Companion chapters',
        requirementHint: 'Complete all 10 Alpha Youth chapters to unlock',
        unlocks: Object.freeze([
            Object.freeze({ slot: 'backGear', id: 'dawnbreak-cloak', label: 'Dawnbreak Cloak' })
        ])
    }),
    Object.freeze({
        slug: 'torchlabs-founder',
        name: 'TorchLabs Founder',
        icon: '🧪',
        tier: 'legend',
        value: 300,
        isRealLife: true,
        autoClaimed: false,
        target: 1,
        unitLabel: 'Founding Tester',
        howEarned: 'Helped pioneer Koinonia as an authorized TorchLabs tester',
        requirementHint: 'Awarded to authorized TorchLabs founding testers',
        unlocks: Object.freeze([
            Object.freeze({ slot: 'headwear', id: 'spark-visor', label: 'Spark Visor' })
        ])
    }),
    Object.freeze({
        slug: 'reliable-servant',
        name: 'Reliable Servant',
        icon: '🌟',
        tier: 'legend',
        value: 320,
        isRealLife: true,
        autoClaimed: false,
        target: 3,
        unitLabel: 'Events Served',
        howEarned: 'Served faithfully in 3+ distinct real-life FOG events',
        requirementHint: 'Serve in 3+ distinct real-life events to unlock',
        unlocks: Object.freeze([
            Object.freeze({ slot: 'backGear', id: 'golden-sash', label: 'Golden Sash' }),
            Object.freeze({ slot: 'aura', id: 'starlight-ring', label: 'Starlight Ring' })
        ])
    }),
    Object.freeze({
        slug: 'torchbearer-veteran',
        name: 'Torchbearer Veteran',
        icon: '🔥',
        tier: 'legend',
        value: 350,
        isRealLife: true,
        autoClaimed: false,
        target: 20,
        unitLabel: 'Gatherings',
        howEarned: 'Attended 20+ real-life FOG gatherings',
        requirementHint: 'Attend 20 real-life gatherings to unlock',
        unlocks: Object.freeze([
            Object.freeze({ slot: 'backGear', id: 'ceremonial-cape', label: 'Ceremonial Cape' }),
            Object.freeze({ slot: 'accessory', id: 'golden-torch', label: 'Golden Torch' }),
            Object.freeze({ slot: 'aura', id: 'sunrise-halo', label: 'Sunrise Halo' })
        ])
    })
]);

const MILESTONE_BY_SLUG = Object.freeze(
    UNLOCK_MILESTONES.reduce((acc, m) => {
        acc[m.slug] = m;
        return acc;
    }, {})
);

// Map each wearable slot+id -> milestone slug required (null/starter means always free)
const ITEM_REQUIRED_SLUG = (() => {
    const map = {
        robeColor: {},
        accessory: {},
        headwear: { none: 'island-explorer' },
        backGear: { none: 'island-explorer' },
        aura: { none: 'island-explorer' }
    };
    for (const id of AVATAR_ROBE_COLORS) map.robeColor[id] = 'island-explorer';
    for (const id of AVATAR_ACCESSORIES) map.accessory[id] = 'island-explorer';
    for (const m of UNLOCK_MILESTONES) {
        for (const item of m.unlocks) {
            if (map[item.slot]) {
                map[item.slot][item.id] = m.slug;
            }
        }
    }
    return Object.freeze(map);
})();

function dbGetAsync(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || null)));
    });
}

function dbAllAsync(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
    });
}

function dbRunAsync(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            return resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

async function getExistingTables(db) {
    const rows = await dbAllAsync(db, `SELECT name FROM sqlite_master WHERE type = 'table'`).catch(() => []);
    return new Set(rows.map((r) => String(r && r.name ? r.name : '').toLowerCase()));
}

async function getTableColumns(db, tableName) {
    const rows = await dbAllAsync(db, `PRAGMA table_info(${tableName})`).catch(() => []);
    return new Set(rows.map((r) => String(r && r.name ? r.name : '').toLowerCase()));
}

function parseClaimsJson(raw) {
    if (!raw) return [];
    try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (!Array.isArray(parsed)) return [];
        const seen = new Set();
        const out = [];
        for (let i = 0; i < parsed.length; i += 1) {
            const slug = typeof parsed[i] === 'string' ? parsed[i].trim().toLowerCase() : '';
            if (slug && Object.prototype.hasOwnProperty.call(MILESTONE_BY_SLUG, slug) && !seen.has(slug)) {
                seen.add(slug);
                out.push(slug);
            }
        }
        return out;
    } catch (_err) {
        return [];
    }
}

function parseEventStartTimestamp(eventDate, timeStart) {
    const dStr = String(eventDate || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dStr)) return null;
    const tStr = String(timeStart || '').trim();
    if (!tStr) return null;

    let hours = null;
    let minutes = 0;
    const m24 = tStr.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    const m12 = tStr.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i);
    if (m24) {
        hours = Number(m24[1]);
        minutes = Number(m24[2]);
    } else if (m12) {
        hours = Number(m12[1]);
        minutes = Number(m12[2] || 0);
        const meridiem = m12[3].toLowerCase();
        if (meridiem === 'pm' && hours < 12) hours += 12;
        if (meridiem === 'am' && hours === 12) hours = 0;
    }
    if (hours === null || !Number.isFinite(hours) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
        return null;
    }
    const iso = `${dStr}T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00+08:00`;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : null;
}

function parseCheckInTimestamp(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(s)) {
        const normalized = s.includes('T') ? s : s.replace(' ', 'T');
        const withTz = /[zZ]|[+-]\d{2}:?\d{2}$/.test(normalized) ? normalized : `${normalized}+08:00`;
        const ms = Date.parse(withTz);
        if (Number.isFinite(ms)) return ms;
    }
    const fallback = Date.parse(s);
    return Number.isFinite(fallback) ? fallback : null;
}

async function computeMemberUnlockState(db, youthId, auth = null) {
    const yId = Number(youthId);
    const validYouthId = Number.isInteger(yId) && yId > 0;
    const tableSet = validYouthId && db ? await getExistingTables(db) : new Set();

    let avatarRow = null;
    if (validYouthId && tableSet.has('koinonia_avatars')) {
        const avCols = await getTableColumns(db, 'koinonia_avatars');
        const selectExtras = avCols.has('extras_json') ? ', extras_json' : '';
        const selectClaims = avCols.has('claims_json') ? ', claims_json' : '';
        avatarRow = await dbGetAsync(
            db,
            `SELECT robe_color, hair_style, hair_color, skin_tone, accessory${selectExtras}${selectClaims}
             FROM koinonia_avatars WHERE youth_id = ?`,
            [yId]
        ).catch(() => null);
    }

    const extras = sanitizeAvatarExtras(avatarRow && avatarRow.extras_json);
    const storedClaims = parseClaimsJson(avatarRow && avatarRow.claims_json);
    const storedClaimSet = new Set(['island-explorer', ...storedClaims]);

    // Real-life counters
    let attendedEvents = 0;
    let preRegCheckedIn = 0;
    let earlyCheckIns = 0;
    let servedEvents = 0;
    let ministriesCount = 0;
    let fireCirclesCount = 0;
    let alphaChaptersCompleted = 0;
    let isTorchLabsFounder = false;

    // Digital counters
    let storyCompletions = 0;
    let dawnbreakDays = 0;
    let sportsGoldOrHighScore = 0;
    let summitGoldClears = 0;

    if (validYouthId && db) {
        // 1. Attendance + Early Bird
        if (tableSet.has('attendance')) {
            const attRow = await dbGetAsync(
                db,
                `SELECT COUNT(DISTINCT event_id) AS cnt FROM attendance WHERE youth_id = ?`,
                [yId]
            ).catch(() => null);
            attendedEvents = Number(attRow && attRow.cnt) || 0;

            const attCols = await getTableColumns(db, 'attendance');
            const hasCheckedInAt = attCols.has('checked_in_at');
            const hasCheckInTime = attCols.has('check_in_time');
            const hasIsWalkin = attCols.has('is_walkin');
            const hasStatus = attCols.has('status');

            if (tableSet.has('events')) {
                const evCols = await getTableColumns(db, 'events');
                const dateCol = evCols.has('event_date') ? 'e.event_date' : (evCols.has('date') ? 'e.date' : 'NULL');
                const timeCol = evCols.has('time_start') ? 'e.time_start' : 'NULL';
                const tsCol = hasCheckedInAt ? 'a.checked_in_at' : (hasCheckInTime ? 'a.check_in_time' : 'NULL');
                const walkCol = hasIsWalkin ? 'a.is_walkin' : 'NULL';
                const statusCol = hasStatus ? 'a.status' : 'NULL';
                const rows = await dbAllAsync(
                    db,
                    `SELECT a.event_id, ${tsCol} AS ts_val, ${walkCol} AS walk_val, ${statusCol} AS status_val,
                            ${dateCol} AS ev_date, ${timeCol} AS ev_time
                     FROM attendance a
                     LEFT JOIN events e ON e.id = a.event_id
                     WHERE a.youth_id = ?`,
                    [yId]
                ).catch(() => []);

                const earlyEventIds = new Set();
                for (let i = 0; i < rows.length; i += 1) {
                    const r = rows[i];
                    const statusNorm = String(r.status_val || '').trim().toLowerCase();
                    if (statusNorm === 'early' || statusNorm === 'on_time' || statusNorm === 'ontime') {
                        earlyEventIds.add(Number(r.event_id));
                        continue;
                    }
                    const startMs = parseEventStartTimestamp(r.ev_date, r.ev_time);
                    const checkMs = parseCheckInTimestamp(r.ts_val);
                    if (startMs !== null && checkMs !== null) {
                        if (checkMs <= startMs + 5 * 60 * 1000) {
                            earlyEventIds.add(Number(r.event_id));
                        }
                    } else if (r.walk_val !== null && Number(r.walk_val) === 0 && r.ts_val) {
                        earlyEventIds.add(Number(r.event_id));
                    }
                }
                earlyCheckIns = earlyEventIds.size;
            }
        }

        // 2. Promise Keeper (pre_registrations JOIN attendance)
        if (tableSet.has('pre_registrations') && tableSet.has('attendance')) {
            const prRow = await dbGetAsync(
                db,
                `SELECT COUNT(DISTINCT pr.event_id) AS cnt
                 FROM pre_registrations pr
                 JOIN attendance a ON a.event_id = pr.event_id AND a.youth_id = pr.youth_id
                 WHERE pr.youth_id = ?`,
                [yId]
            ).catch(() => null);
            preRegCheckedIn = Number(prRow && prRow.cnt) || 0;
        }

        // 3. Event Roles served (distinct real-life events)
        if (tableSet.has('event_roles')) {
            const erRow = await dbGetAsync(
                db,
                `SELECT COUNT(DISTINCT event_id) AS cnt FROM event_roles WHERE youth_id = ?`,
                [yId]
            ).catch(() => null);
            servedEvents = Number(erRow && erRow.cnt) || 0;
        }

        // 4. Ministries
        if (tableSet.has('ministry_members')) {
            const mmRow = await dbGetAsync(
                db,
                `SELECT COUNT(DISTINCT ministry_id) AS cnt FROM ministry_members WHERE youth_id = ?`,
                [yId]
            ).catch(() => null);
            ministriesCount = Number(mmRow && mmRow.cnt) || 0;
        }

        // 5. Fire Circles / Small Groups (member OR leader/co-leader)
        const groupIds = new Set();
        if (tableSet.has('small_group_members')) {
            const gmRows = await dbAllAsync(
                db,
                `SELECT DISTINCT group_id FROM small_group_members WHERE youth_id = ?`,
                [yId]
            ).catch(() => []);
            for (const r of gmRows) {
                if (Number(r.group_id) > 0) groupIds.add(Number(r.group_id));
            }
        }
        if (tableSet.has('small_groups')) {
            const sgCols = await getTableColumns(db, 'small_groups');
            const hasCoLeader = sgCols.has('co_leader_id');
            const ledRows = await dbAllAsync(
                db,
                hasCoLeader
                    ? `SELECT id FROM small_groups WHERE leader_id = ? OR co_leader_id = ?`
                    : `SELECT id FROM small_groups WHERE leader_id = ?`,
                hasCoLeader ? [yId, yId] : [yId]
            ).catch(() => []);
            for (const r of ledRows) {
                if (Number(r.id) > 0) groupIds.add(Number(r.id));
            }
        }
        fireCirclesCount = groupIds.size;

        // 6. Alpha Youth Chapters Completed
        if (tableSet.has('ember_haven_chapter_progress')) {
            const chRow = await dbGetAsync(
                db,
                `SELECT COUNT(DISTINCT session_number) AS cnt
                 FROM ember_haven_chapter_progress
                 WHERE youth_id = ? AND (relic_unlocked = 1 OR completed_at IS NOT NULL OR completed_after = 1)`,
                [yId]
            ).catch(() => null);
            alphaChaptersCompleted = Number(chRow && chRow.cnt) || 0;
        }

        // 7. TorchLabs Founder (koinonia_beta_testers OR koinonia_user_access OR authorized tester/leader)
        if (tableSet.has('koinonia_beta_testers')) {
            const btRow = await dbGetAsync(
                db,
                `SELECT 1 AS hit FROM koinonia_beta_testers WHERE youth_id = ? LIMIT 1`,
                [yId]
            ).catch(() => null);
            if (btRow && btRow.hit) isTorchLabsFounder = true;
        }
        if (!isTorchLabsFounder && tableSet.has('koinonia_user_access')) {
            const scopes = await loadUserAccessScopesFromDb(db, yId).catch(() => null);
            if (scopes && Object.values(scopes).some((v) => v === true)) {
                isTorchLabsFounder = true;
            } else {
                const uaRow = await dbGetAsync(
                    db,
                    `SELECT 1 AS hit FROM koinonia_user_access WHERE youth_id = ? LIMIT 1`,
                    [yId]
                ).catch(() => null);
                if (uaRow && uaRow.hit) isTorchLabsFounder = true;
            }
        }
        if (!isTorchLabsFounder && auth && hasFeaturePreviewPermission(auth)) {
            isTorchLabsFounder = true;
        }

        // 8. Digital: Bible Story Rescue completions
        if (tableSet.has('koinonia_story_progress')) {
            const spRow = await dbGetAsync(
                db,
                `SELECT COUNT(*) AS cnt FROM koinonia_story_progress WHERE youth_id = ? AND completions > 0`,
                [yId]
            ).catch(() => null);
            storyCompletions = Number(spRow && spRow.cnt) || 0;
        }

        // 9. Digital: Dawnbreak days completed (koinonia_season_progress + optional koinonia_dawnbreak_progress)
        if (tableSet.has('koinonia_season_progress')) {
            const dbRows = await dbAllAsync(
                db,
                `SELECT highest_completed_day, completed_days_json FROM koinonia_season_progress WHERE youth_id = ?`,
                [yId]
            ).catch(() => []);
            for (const r of dbRows) {
                let count = Number(r.highest_completed_day) || 0;
                if (r.completed_days_json) {
                    try {
                        const arr = JSON.parse(r.completed_days_json);
                        if (Array.isArray(arr)) count = Math.max(count, arr.length);
                    } catch (_e) {}
                }
                dawnbreakDays = Math.max(dawnbreakDays, count);
            }
        }
        if (tableSet.has('koinonia_dawnbreak_progress')) {
            const legacyRow = await dbGetAsync(
                db,
                `SELECT COUNT(*) AS cnt FROM koinonia_dawnbreak_progress WHERE youth_id = ?`,
                [yId]
            ).catch(() => null);
            dawnbreakDays = Math.max(dawnbreakDays, Number(legacyRow && legacyRow.cnt) || 0);
        }

        // 10. Digital: Sports Fest Gold medal or 120+ score
        if (tableSet.has('koinonia_sports_fest_scores')) {
            const sfRow = await dbGetAsync(
                db,
                `SELECT COUNT(*) AS cnt FROM koinonia_sports_fest_scores
                 WHERE youth_id = ? AND (LOWER(COALESCE(medal, '')) = 'gold' OR best_score >= 120)`,
                [yId]
            ).catch(() => null);
            sportsGoldOrHighScore += Number(sfRow && sfRow.cnt) || 0;
        }
        if (tableSet.has('koinonia_sports_scores')) {
            const hsRow = await dbGetAsync(
                db,
                `SELECT COUNT(*) AS cnt FROM koinonia_sports_scores
                 WHERE youth_id = ? AND score >= 120`,
                [yId]
            ).catch(() => null);
            sportsGoldOrHighScore += Number(hsRow && hsRow.cnt) || 0;
        }

        // 11. Digital: Summit Trials Gold tier clear (koinonia_summit_scores + optional koinonia_summit_runs)
        if (tableSet.has('koinonia_summit_scores')) {
            const smRow = await dbGetAsync(
                db,
                `SELECT COUNT(*) AS cnt FROM koinonia_summit_scores
                 WHERE youth_id = ? AND LOWER(COALESCE(medal, '')) = 'gold'`,
                [yId]
            ).catch(() => null);
            summitGoldClears += Number(smRow && smRow.cnt) || 0;
        }
        if (tableSet.has('koinonia_summit_runs')) {
            const srRow = await dbGetAsync(
                db,
                `SELECT COUNT(*) AS cnt FROM koinonia_summit_runs
                 WHERE youth_id = ? AND LOWER(COALESCE(medal, '')) = 'gold'`,
                [yId]
            ).catch(() => null);
            summitGoldClears += Number(srRow && srRow.cnt) || 0;
        }
    }

    const progressBySlug = {
        'island-explorer': 1,
        'story-seeker': storyCompletions,
        'harbor-voyager': dawnbreakDays,
        'court-striker': sportsGoldOrHighScore,
        'ridge-runner': summitGoldClears,
        'first-spark': attendedEvents,
        'early-bird': earlyCheckIns,
        'promise-keeper': preRegCheckedIn,
        'harbor-regular': attendedEvents,
        'faithful-flame': attendedEvents,
        'circle-keeper': fireCirclesCount,
        'servants-heart': ministriesCount,
        'crew-builder': servedEvents,
        'community-pillar': attendedEvents,
        'alpha-graduate': alphaChaptersCompleted,
        'torchlabs-founder': isTorchLabsFounder ? 1 : 0,
        'reliable-servant': servedEvents,
        'torchbearer-veteran': attendedEvents
    };

    const badges = [];
    const unclaimedSlugs = [];
    const claimedSlugs = [];
    let totalValuePoints = 0;
    let highestEarnedClaimed = null;

    for (let i = 0; i < UNLOCK_MILESTONES.length; i += 1) {
        const m = UNLOCK_MILESTONES[i];
        const tierInfo = UNLOCK_TIERS[m.tier];
        const rawProgress = Math.max(0, Number(progressBySlug[m.slug]) || 0);
        const earned = m.autoClaimed ? true : rawProgress >= m.target;
        const claimed = m.autoClaimed ? true : (earned && storedClaimSet.has(m.slug));
        const claimable = Boolean(earned && !claimed);

        if (claimable) unclaimedSlugs.push(m.slug);
        if (claimed) {
            claimedSlugs.push(m.slug);
            totalValuePoints += m.value;
            if (
                !highestEarnedClaimed
                || tierInfo.rank > UNLOCK_TIERS[highestEarnedClaimed.tier].rank
                || (tierInfo.rank === UNLOCK_TIERS[highestEarnedClaimed.tier].rank && m.value >= highestEarnedClaimed.value)
            ) {
                highestEarnedClaimed = m;
            }
        }

        badges.push({
            slug: m.slug,
            name: m.name,
            icon: m.icon,
            tier: m.tier,
            tierLabel: tierInfo.label,
            tierRank: tierInfo.rank,
            frameColor: tierInfo.frameColor,
            value: m.value,
            isRealLife: m.isRealLife,
            progress: Math.min(rawProgress, m.target),
            rawProgress,
            target: m.target,
            unitLabel: m.unitLabel,
            earned,
            claimed,
            claimable,
            howEarned: m.howEarned,
            requirementHint: m.requirementHint,
            unlocks: m.unlocks.map((u) => ({ ...u }))
        });
    }

    const claimedSlugSet = new Set(claimedSlugs);
    const badgeBySlug = new Map(badges.map((b) => [b.slug, b]));

    // Build flat wearable items catalog with unlock status & tier metadata
    const buildSlotItems = (slotName, optionsList) => optionsList.map((opt) => {
        const reqSlug = (ITEM_REQUIRED_SLUG[slotName] && ITEM_REQUIRED_SLUG[slotName][opt.id]) || 'island-explorer';
        const badge = badgeBySlug.get(reqSlug) || badgeBySlug.get('island-explorer');
        const unlocked = claimedSlugSet.has(reqSlug);
        const tierInfo = UNLOCK_TIERS[badge.tier];
        return {
            slot: slotName,
            id: opt.id,
            label: opt.label,
            hex: opt.hex || (slotName === 'robeColor' ? (AVATAR_HEX_PALETTE.robeColor[opt.id] || AVATAR_EXTENDED_ROBE_HEX[opt.id] || null) : null),
            propNote: opt.propNote || badge.howEarned,
            requiredSlug: reqSlug,
            requiredName: badge.name,
            tier: badge.tier,
            tierLabel: tierInfo.label,
            tierRank: tierInfo.rank,
            frameColor: tierInfo.frameColor,
            value: badge.value,
            isRealLife: badge.isRealLife,
            unlocked,
            earned: badge.earned,
            claimable: badge.claimable,
            progress: badge.progress,
            target: badge.target,
            unitLabel: badge.unitLabel,
            requirementHint: badge.requirementHint
        };
    });

    const items = {
        robeColor: buildSlotItems('robeColor', AVATAR_EXTENDED_OPTIONS.robeColor),
        accessory: buildSlotItems('accessory', AVATAR_EXTENDED_OPTIONS.accessory),
        headwear: buildSlotItems('headwear', AVATAR_EXTENDED_OPTIONS.headwear),
        backGear: buildSlotItems('backGear', AVATAR_EXTENDED_OPTIONS.backGear),
        aura: buildSlotItems('aura', AVATAR_EXTENDED_OPTIONS.aura)
    };

    const unlockedItemIds = {
        robeColor: new Set(items.robeColor.filter((x) => x.unlocked).map((x) => x.id)),
        accessory: new Set(items.accessory.filter((x) => x.unlocked).map((x) => x.id)),
        headwear: new Set(items.headwear.filter((x) => x.unlocked).map((x) => x.id)),
        backGear: new Set(items.backGear.filter((x) => x.unlocked).map((x) => x.id)),
        aura: new Set(items.aura.filter((x) => x.unlocked).map((x) => x.id))
    };

    // Sanitize pinnedBadges against actually claimed slugs
    const cleanPinned = (Array.isArray(extras.pinnedBadges) ? extras.pinnedBadges : [])
        .filter((slug) => claimedSlugSet.has(slug))
        .slice(0, 3);
    const cleanExtras = { ...extras, pinnedBadges: cleanPinned };

    const highestTitle = highestEarnedClaimed ? highestEarnedClaimed.name : 'Island Explorer';
    const highestTitleTier = highestEarnedClaimed ? highestEarnedClaimed.tier : 'starter';
    const highestTitleIcon = highestEarnedClaimed ? highestEarnedClaimed.icon : '🧭';

    return {
        highestTitle,
        highestTitleTier,
        highestTitleIcon,
        totalValuePoints,
        realLifeCounts: {
            attendedEvents,
            preRegCheckedIn,
            earlyCheckIns,
            servedEvents,
            ministriesCount,
            fireCirclesCount
        },
        tiers: UNLOCK_TIERS,
        badges,
        items,
        unclaimedSlugs,
        claimedSlugs,
        extras: cleanExtras,
        _unlockedItemIds: unlockedItemIds,
        _claimedSlugSet: claimedSlugSet
    };
}

function buildPublicShowcase(unlockState) {
    if (!unlockState || typeof unlockState !== 'object') {
        return {
            highestTitle: 'Island Explorer',
            highestTitleTier: 'starter',
            highestTitleIcon: '🧭',
            pinnedBadges: [],
            attendedEvents: 0,
            servedEvents: 0,
            hideBadges: false
        };
    }

    const hideBadges = Boolean(unlockState.extras && unlockState.extras.hideBadges);
    if (hideBadges) {
        return {
            highestTitle: null,
            highestTitleTier: 'starter',
            highestTitleIcon: null,
            pinnedBadges: [],
            attendedEvents: null,
            servedEvents: null,
            hideBadges: true
        };
    }

    const badgeBySlug = new Map((unlockState.badges || []).map((b) => [b.slug, b]));
    const pinnedSlugs = Array.isArray(unlockState.extras && unlockState.extras.pinnedBadges)
        ? unlockState.extras.pinnedBadges.slice(0, 3)
        : [];
    const pinnedBadges = pinnedSlugs
        .map((slug) => badgeBySlug.get(slug))
        .filter((b) => b && b.claimed)
        .map((b) => ({
            slug: b.slug,
            name: b.name,
            icon: b.icon,
            tier: b.tier,
            tierLabel: b.tierLabel,
            frameColor: b.frameColor,
            value: b.value,
            isRealLife: b.isRealLife,
            howEarned: b.howEarned
        }));

    return {
        highestTitle: unlockState.highestTitle || 'Island Explorer',
        highestTitleTier: unlockState.highestTitleTier || 'starter',
        highestTitleIcon: unlockState.highestTitleIcon || '🧭',
        pinnedBadges,
        attendedEvents: Number(unlockState.realLifeCounts && unlockState.realLifeCounts.attendedEvents) || 0,
        servedEvents: Number(unlockState.realLifeCounts && unlockState.realLifeCounts.servedEvents) || 0,
        hideBadges: false
    };
}

function verifyAvatarSelectionUnlocked(unlockState, avatarConfig, extras) {
    const unlocked = unlockState && unlockState._unlockedItemIds ? unlockState._unlockedItemIds : null;
    const claimedSet = unlockState && unlockState._claimedSlugSet ? unlockState._claimedSlugSet : new Set(['island-explorer']);
    if (!unlocked) return { ok: true };

    const checks = [
        { field: 'robeColor', val: avatarConfig && avatarConfig.robeColor },
        { field: 'accessory', val: avatarConfig && avatarConfig.accessory },
        { field: 'headwear', val: extras && extras.headwear },
        { field: 'backGear', val: extras && extras.backGear },
        { field: 'aura', val: extras && extras.aura }
    ];

    for (let i = 0; i < checks.length; i += 1) {
        const { field, val } = checks[i];
        if (!val || val === 'none') continue;
        if (!unlocked[field] || !unlocked[field].has(val)) {
            const reqSlug = (ITEM_REQUIRED_SLUG[field] && ITEM_REQUIRED_SLUG[field][val]) || null;
            const milestone = reqSlug ? MILESTONE_BY_SLUG[reqSlug] : null;
            return {
                ok: false,
                error: 'ITEM_LOCKED',
                field,
                item: val,
                requiredSlug: reqSlug,
                message: milestone
                    ? `Unlock and claim "${milestone.name}" (${milestone.requirementHint}) before equipping this item.`
                    : 'This item is still locked. Earn and claim its milestone first.'
            };
        }
    }

    if (extras && Array.isArray(extras.pinnedBadges)) {
        for (let i = 0; i < extras.pinnedBadges.length; i += 1) {
            const slug = extras.pinnedBadges[i];
            if (!Object.prototype.hasOwnProperty.call(MILESTONE_BY_SLUG, slug)) {
                return {
                    ok: false,
                    error: 'INVALID_AVATAR_OPTION',
                    field: 'pinnedBadges',
                    message: `Unknown badge slug "${slug}".`
                };
            }
            if (!claimedSet.has(slug)) {
                const milestone = MILESTONE_BY_SLUG[slug];
                return {
                    ok: false,
                    error: 'ITEM_LOCKED',
                    field: 'pinnedBadges',
                    item: slug,
                    requiredSlug: slug,
                    message: `Earn and claim "${milestone.name}" before pinning it to your showcase.`
                };
            }
        }
    }

    return { ok: true };
}

function serializeUnlockStateForClient(state) {
    if (!state) return null;
    return {
        highestTitle: state.highestTitle,
        highestTitleTier: state.highestTitleTier,
        highestTitleIcon: state.highestTitleIcon,
        totalValuePoints: state.totalValuePoints,
        realLifeCounts: state.realLifeCounts,
        tiers: state.tiers,
        badges: state.badges,
        items: state.items,
        unclaimedSlugs: state.unclaimedSlugs,
        claimedSlugs: state.claimedSlugs,
        extras: state.extras,
        showcase: buildPublicShowcase(state)
    };
}

async function claimMemberUnlocks(db, youthId, auth, { slug = null, claimAll = false, nowTs = null } = {}) {
    const yId = Number(youthId);
    const current = await computeMemberUnlockState(db, yId, auth);
    const badgeBySlug = new Map(current.badges.map((b) => [b.slug, b]));

    let toClaim = [];
    if (claimAll) {
        toClaim = [...current.unclaimedSlugs];
    } else {
        const cleanSlug = typeof slug === 'string' ? slug.trim().toLowerCase() : '';
        if (!cleanSlug || !Object.prototype.hasOwnProperty.call(MILESTONE_BY_SLUG, cleanSlug)) {
            return {
                ok: false,
                status: 400,
                error: 'INVALID_UNLOCK_SLUG',
                message: 'Unknown unlock milestone slug.'
            };
        }
        const badge = badgeBySlug.get(cleanSlug);
        if (!badge || !badge.earned) {
            return {
                ok: false,
                status: 403,
                error: 'MILESTONE_NOT_EARNED',
                slug: cleanSlug,
                progress: badge ? badge.progress : 0,
                target: badge ? badge.target : 1,
                message: badge ? badge.requirementHint : 'Milestone not yet earned.'
            };
        }
        if (!badge.claimed) {
            toClaim.push(cleanSlug);
        }
    }

    const nextClaimsSet = new Set(current.claimedSlugs.filter((s) => s !== 'island-explorer'));
    for (const s of toClaim) {
        if (s !== 'island-explorer') nextClaimsSet.add(s);
    }
    const nextClaimsArr = Array.from(nextClaimsSet);
    const ts = nowTs || getManilaTimestamp();

    const existingRow = await dbGetAsync(
        db,
        `SELECT robe_color, hair_style, hair_color, skin_tone, accessory, extras_json
         FROM koinonia_avatars WHERE youth_id = ?`,
        [yId]
    ).catch(() => null);

    if (existingRow) {
        await dbRunAsync(
            db,
            `UPDATE koinonia_avatars
             SET claims_json = ?, updated_at = ?
             WHERE youth_id = ?`,
            [JSON.stringify(nextClaimsArr), ts, yId]
        );
    } else {
        await dbRunAsync(
            db,
            `INSERT INTO koinonia_avatars (
                youth_id, robe_color, hair_style, hair_color, skin_tone, accessory,
                extras_json, claims_json, room_frames_json, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '{}', ?)`,
            [
                yId,
                DEFAULT_AVATAR_CONFIG.robeColor,
                DEFAULT_AVATAR_CONFIG.hairStyle,
                DEFAULT_AVATAR_CONFIG.hairColor,
                DEFAULT_AVATAR_CONFIG.skinTone,
                DEFAULT_AVATAR_CONFIG.accessory,
                JSON.stringify(DEFAULT_AVATAR_EXTRAS),
                JSON.stringify(nextClaimsArr),
                ts
            ]
        );
    }

    const newlyUnlockedItems = [];
    for (const s of toClaim) {
        const m = MILESTONE_BY_SLUG[s];
        if (m && Array.isArray(m.unlocks)) {
            for (const u of m.unlocks) {
                newlyUnlockedItems.push({ ...u, slug: s, tier: m.tier, value: m.value });
            }
        }
    }

    const updated = await computeMemberUnlockState(db, yId, auth);
    return {
        ok: true,
        status: 200,
        claimedNow: toClaim,
        alreadyClaimed: !claimAll && toClaim.length === 0,
        newlyUnlockedItems,
        unlocks: serializeUnlockStateForClient(updated),
        _rawState: updated
    };
}

module.exports = {
    UNLOCK_TIERS,
    UNLOCK_TIER_ORDER,
    UNLOCK_MILESTONES,
    MILESTONE_BY_SLUG,
    ITEM_REQUIRED_SLUG,
    computeMemberUnlockState,
    claimMemberUnlocks,
    verifyAvatarSelectionUnlocked,
    buildPublicShowcase,
    serializeUnlockStateForClient
};
