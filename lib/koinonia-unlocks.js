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
    AVATAR_REGALIA_IDS,
    AVATAR_REGALIA_ID_SET,
    DEFAULT_AVATAR_CONFIG,
    DEFAULT_AVATAR_EXTRAS,
    sanitizeAvatarConfig,
    sanitizeAvatarExtras
} = require('./koinonia-schema');
const { getManilaDateKey, getManilaTimestamp } = require('./ember-haven-schema');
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

// v235 — Everyday Spark Shop Catalog (8 fun everyday buyable items, value 20–35, STRICTLY below Real-Life Gatherer 75–120)
const DAILY_VISIT_SPARKS_BASE = 20;
const DAILY_VISIT_DAY3_BONUS = 10;
const DAILY_VISIT_DAY7_BONUS = 25;

const SPARK_SHOP_CATALOG = Object.freeze([
    Object.freeze({
        id: 'mint-breeze',
        slot: 'robeColor',
        label: 'Mint Breeze',
        icon: '🌿',
        hex: '#2DD4BF',
        price: 40,
        tier: 'spark_shop',
        tierLabel: 'Spark Shop',
        tierRank: 2,
        frameColor: '#0D9488',
        value: 22,
        valuePoints: 22,
        isRealLife: false,
        unbuyableRealLife: false,
        propNote: 'Breezy sunlit coastal tunic',
        howToUnlock: 'Claim Daily Visit Sparks (+20/day) and unlock for 40 Sparks in the Everyday Spark Shop.'
    }),
    Object.freeze({
        id: 'lavender-dusk',
        slot: 'robeColor',
        label: 'Lavender Dusk',
        icon: '🌅',
        hex: '#A78BFA',
        price: 50,
        tier: 'spark_shop',
        tierLabel: 'Spark Shop',
        tierRank: 2,
        frameColor: '#0D9488',
        value: 25,
        valuePoints: 25,
        isRealLife: false,
        unbuyableRealLife: false,
        propNote: 'Soft evening harbor tunic',
        howToUnlock: 'Claim Daily Visit Sparks (+20/day) and unlock for 50 Sparks in the Everyday Spark Shop.'
    }),
    Object.freeze({
        id: 'straw-sunhat',
        slot: 'headwear',
        label: 'Straw Sunhat',
        icon: '👒',
        hex: null,
        price: 60,
        tier: 'spark_shop',
        tierLabel: 'Spark Shop',
        tierRank: 2,
        frameColor: '#0D9488',
        value: 28,
        valuePoints: 28,
        isRealLife: false,
        unbuyableRealLife: false,
        propNote: 'Woven coastal sunhat for sunny island walks',
        howToUnlock: 'Claim Daily Visit Sparks (+20/day) and unlock for 60 Sparks in the Everyday Spark Shop.'
    }),
    Object.freeze({
        id: 'bucket-hat',
        slot: 'headwear',
        label: 'Bucket Hat',
        icon: '🧢',
        hex: null,
        price: 50,
        tier: 'spark_shop',
        tierLabel: 'Spark Shop',
        tierRank: 2,
        frameColor: '#0D9488',
        value: 24,
        valuePoints: 24,
        isRealLife: false,
        unbuyableRealLife: false,
        propNote: 'Casual coastal bucket hat',
        howToUnlock: 'Claim Daily Visit Sparks (+20/day) and unlock for 50 Sparks in the Everyday Spark Shop.'
    }),
    Object.freeze({
        id: 'acoustic-ukulele',
        slot: 'accessory',
        label: 'Acoustic Ukulele',
        icon: '🎸',
        hex: null,
        price: 70,
        tier: 'spark_shop',
        tierLabel: 'Spark Shop',
        tierRank: 2,
        frameColor: '#0D9488',
        value: 32,
        valuePoints: 32,
        isRealLife: false,
        unbuyableRealLife: false,
        propNote: 'Sunny beachside jam ukulele',
        howToUnlock: 'Claim Daily Visit Sparks (+20/day) and unlock for 70 Sparks in the Everyday Spark Shop.'
    }),
    Object.freeze({
        id: 'wooden-canteen',
        slot: 'accessory',
        label: 'Wooden Canteen',
        icon: '🫗',
        hex: null,
        price: 45,
        tier: 'spark_shop',
        tierLabel: 'Spark Shop',
        tierRank: 2,
        frameColor: '#0D9488',
        value: 20,
        valuePoints: 20,
        isRealLife: false,
        unbuyableRealLife: false,
        propNote: 'Handy trail water canteen',
        howToUnlock: 'Claim Daily Visit Sparks (+20/day) and unlock for 45 Sparks in the Everyday Spark Shop.'
    }),
    Object.freeze({
        id: 'daypack-canvas',
        slot: 'backGear',
        label: 'Canvas Daypack',
        icon: '🎒',
        hex: null,
        price: 80,
        tier: 'spark_shop',
        tierLabel: 'Spark Shop',
        tierRank: 2,
        frameColor: '#0D9488',
        value: 35,
        valuePoints: 35,
        isRealLife: false,
        unbuyableRealLife: false,
        propNote: 'Everyday island canvas daypack',
        howToUnlock: 'Claim Daily Visit Sparks (+20/day) and unlock for 80 Sparks in the Everyday Spark Shop.'
    }),
    Object.freeze({
        id: 'ribbon-streamer',
        slot: 'backGear',
        label: 'Ribbon Streamer',
        icon: '🎀',
        hex: null,
        price: 65,
        tier: 'spark_shop',
        tierLabel: 'Spark Shop',
        tierRank: 2,
        frameColor: '#0D9488',
        value: 30,
        valuePoints: 30,
        isRealLife: false,
        unbuyableRealLife: false,
        propNote: 'Festive coastal breeze ribbon',
        howToUnlock: 'Claim Daily Visit Sparks (+20/day) and unlock for 65 Sparks in the Everyday Spark Shop.'
    })
]);

const SPARK_SHOP_BY_ID = Object.freeze(
    SPARK_SHOP_CATALOG.reduce((acc, item) => {
        acc[item.id] = item;
        return acc;
    }, {})
);

// v237 — Body-Worn Real-Life Role & Lifetime Regalia Catalog (Strictly Real-Life Only, Unbuyable)
const REGALIA_CATALOG = Object.freeze([
    Object.freeze({
        id: 'role-fire-facilitator',
        kind: 'role',
        label: 'Fire Circle Stole',
        subtitle: 'Embroidered woven chest stole',
        roleLabel: 'Fire Circle Facilitator',
        meaning: 'Fire Circle Facilitator · Guiding community fellowship',
        icon: '🧣',
        tier: 'steward',
        tierLabel: 'Calling · Steward',
        frameColor: '#D97706',
        value: 190,
        isRealLife: true,
        unbuyableRealLife: true,
        requirementHint: 'Lead or facilitate a real-life Fire Circle small group',
        howToUnlock: 'Lead or facilitate a real-life Fire Circle small group — Real-Life Only, cannot be bought with Sparks'
    }),
    Object.freeze({
        id: 'role-ministry-leader',
        kind: 'role',
        label: 'Ministry Shoulder Crest',
        subtitle: 'Golden shoulder insignia',
        roleLabel: 'Ministry Leader',
        meaning: 'Ministry Leader · Serving and equipping community ministries',
        icon: '🛡️',
        tier: 'steward',
        tierLabel: 'Calling · Steward',
        frameColor: '#D97706',
        value: 200,
        isRealLife: true,
        unbuyableRealLife: true,
        requirementHint: 'Serve as an active ministry leader, head, or shepherd',
        howToUnlock: 'Serve as an active ministry leader or head in FOG — Real-Life Only, cannot be bought with Sparks'
    }),
    Object.freeze({
        id: 'role-event-crew',
        kind: 'role',
        label: 'Crew Lanyard & Satchel',
        subtitle: 'Crossbody event crew lanyard + hip satchel',
        roleLabel: 'Event Crew',
        meaning: 'Event Crew · Building welcoming spaces for real-life gatherings',
        icon: '🎒',
        tier: 'steward',
        tierLabel: 'Service · Steward',
        frameColor: '#0D9488',
        value: 180,
        isRealLife: true,
        unbuyableRealLife: true,
        requirementHint: 'Serve in at least 1 real-life FOG event role',
        howToUnlock: 'Serve in a real-life event crew role — Real-Life Only, cannot be bought with Sparks'
    }),
    Object.freeze({
        id: 'role-shepherd-steward',
        kind: 'role',
        label: 'Shepherd Medallion',
        subtitle: 'Warm bronze-gold lapel/chest medallion',
        roleLabel: 'Shepherd & Steward',
        meaning: 'Shepherd & Steward · Caring for our community with joyful oversight',
        icon: '🏅',
        tier: 'legend',
        tierLabel: 'Calling · Legend',
        frameColor: '#EA580C',
        value: 310,
        isRealLife: true,
        unbuyableRealLife: true,
        requirementHint: 'Hold Shepherd, Leader oversight, or active Campfire steward role',
        howToUnlock: 'Serve in a Shepherd, Leader, or Campfire steward role — Real-Life Only, cannot be bought with Sparks'
    }),
    Object.freeze({
        id: 'role-worship-strap',
        kind: 'role',
        label: 'Worship Harmony Strap',
        subtitle: 'Woven music strap across shoulder',
        roleLabel: 'Worship & Music Team',
        meaning: 'Worship & Music Team · Lifting joyful praise in real-life gatherings',
        icon: '🎵',
        tier: 'steward',
        tierLabel: 'Service · Steward',
        frameColor: '#7C3AED',
        value: 175,
        isRealLife: true,
        unbuyableRealLife: true,
        requirementHint: 'Serve in Worship, Music, Choir, or Media ministry',
        howToUnlock: 'Serve in a Worship, Music, Choir, or Media ministry — Real-Life Only, cannot be bought with Sparks'
    }),
    Object.freeze({
        id: 'role-torchlabs-pioneer',
        kind: 'role',
        label: 'TorchLabs Pioneer Pin',
        subtitle: 'Iridescent teal-gold collar badge',
        roleLabel: 'TorchLabs Pioneer',
        meaning: 'TorchLabs Pioneer · Helping test and shape Koinonia for the community',
        icon: '🧪',
        tier: 'legend',
        tierLabel: 'Pioneer · Legend',
        frameColor: '#0D9488',
        value: 300,
        isRealLife: true,
        unbuyableRealLife: true,
        requirementHint: 'Authorized TorchLabs tester or beta crew member',
        howToUnlock: 'Awarded to authorized TorchLabs testers & beta crew — Real-Life Only, cannot be bought with Sparks'
    }),
    Object.freeze({
        id: 'life-wrist-cuffs',
        kind: 'lifetime',
        label: 'Beaded Wrist Cuffs',
        subtitle: 'Colorful ringed cuffs on both forearms',
        roleLabel: '3+ Gatherings',
        meaning: '3+ Real-Life Gatherings · Growing roots in community fellowship',
        icon: '📿',
        tier: 'gatherer',
        tierLabel: 'Lifetime · Gatherer',
        frameColor: '#0284C7',
        value: 100,
        target: 3,
        unitLabel: 'Gatherings',
        isRealLife: true,
        unbuyableRealLife: true,
        requirementHint: 'Attend 3+ real-life FOG gatherings',
        howToUnlock: 'Attend 3+ real-life FOG gatherings — Real-Life Only, cannot be bought with Sparks'
    }),
    Object.freeze({
        id: 'life-waist-belt',
        kind: 'lifetime',
        label: 'Crafted Waist Belt & Emblem',
        subtitle: 'Sculpted waist belt with central golden emblem',
        roleLabel: '5+ Gatherings',
        meaning: '5+ Real-Life Gatherings · Walking steadily with our FOG family',
        icon: '⚜️',
        tier: 'gatherer',
        tierLabel: 'Lifetime · Gatherer',
        frameColor: '#0284C7',
        value: 120,
        target: 5,
        unitLabel: 'Gatherings',
        isRealLife: true,
        unbuyableRealLife: true,
        requirementHint: 'Attend 5+ real-life FOG gatherings',
        howToUnlock: 'Attend 5+ real-life FOG gatherings — Real-Life Only, cannot be bought with Sparks'
    }),
    Object.freeze({
        id: 'life-shoulder-mantle',
        kind: 'lifetime',
        label: 'Steward Shoulder Mantle',
        subtitle: 'Layered short shoulder drape over upper torso',
        roleLabel: '10+ Gatherings or 3+ Served',
        meaning: '10+ Gatherings or 3+ Events Served · A joyful pillar of belonging',
        icon: '🧥',
        tier: 'steward',
        tierLabel: 'Lifetime · Steward',
        frameColor: '#D97706',
        value: 210,
        target: 10,
        unitLabel: 'Gatherings',
        isRealLife: true,
        unbuyableRealLife: true,
        requirementHint: 'Attend 10+ real-life FOG gatherings OR serve in 3+ events',
        howToUnlock: 'Attend 10+ real-life FOG gatherings or serve in 3+ events — Real-Life Only, cannot be bought with Sparks'
    }),
    Object.freeze({
        id: 'life-torchbearer-crest',
        kind: 'lifetime',
        label: 'Golden Torchbearer Crest',
        subtitle: 'Radiant layered chest & shoulder crest',
        roleLabel: '20+ Gatherings',
        meaning: '20+ Real-Life Gatherings · Carrying the joyful flame of community',
        icon: '🔥',
        tier: 'legend',
        tierLabel: 'Lifetime · Legend',
        frameColor: '#EA580C',
        value: 350,
        target: 20,
        unitLabel: 'Gatherings',
        isRealLife: true,
        unbuyableRealLife: true,
        requirementHint: 'Attend 20+ real-life FOG gatherings',
        howToUnlock: 'Attend 20+ real-life FOG gatherings — Real-Life Only, cannot be bought with Sparks'
    })
]);

const REGALIA_BY_ID = Object.freeze(
    REGALIA_CATALOG.reduce((acc, r) => {
        acc[r.id] = r;
        return acc;
    }, {})
);

// Set of EVERY Real-Life Gatherer/Steward/Legend item ID, milestone slug & body-worn Regalia ID (strictly unbuyable with Sparks!)
const REAL_LIFE_UNBUYABLE_IDS = (() => {
    const s = new Set();
    for (const m of UNLOCK_MILESTONES) {
        if (m.isRealLife) {
            s.add(m.slug);
            for (const u of m.unlocks) {
                if (u && u.id) s.add(u.id);
            }
        }
    }
    for (const r of REGALIA_CATALOG) {
        if (r && r.id) s.add(r.id);
    }
    return Object.freeze(s);
})();

function isRealLifeUnbuyableItem(itemId) {
    const clean = typeof itemId === 'string' ? itemId.trim().toLowerCase() : '';
    return Boolean(clean && REAL_LIFE_UNBUYABLE_IDS.has(clean));
}

function buildHowToUnlockCopy(milestone) {
    if (!milestone) return 'Available from Day 1';
    if (milestone.isRealLife) {
        const base = String(milestone.requirementHint || milestone.howEarned || '').replace(/\s+to unlock$/i, '').trim();
        return `${base} — Real-Life Only, cannot be bought with Sparks`;
    }
    return String(milestone.requirementHint || milestone.howEarned || 'Available from Day 1');
}

function parseDailyShopJson(raw) {
    const fallback = {
        sparkBalance: 0,
        lastDailyClaimDate: null,
        dailyStreak: 0,
        purchasedItemIds: []
    };
    if (!raw) return fallback;
    try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;
        const sparkBalance = Math.max(0, Math.floor(Number(parsed.sparkBalance) || 0));
        const rawDate = typeof parsed.lastDailyClaimDate === 'string' ? parsed.lastDailyClaimDate.trim() : '';
        const lastDailyClaimDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null;
        const dailyStreak = Math.max(0, Math.min(3650, Math.floor(Number(parsed.dailyStreak) || 0)));
        const seen = new Set();
        const purchasedItemIds = [];
        if (Array.isArray(parsed.purchasedItemIds)) {
            for (let i = 0; i < parsed.purchasedItemIds.length; i += 1) {
                const id = typeof parsed.purchasedItemIds[i] === 'string'
                    ? parsed.purchasedItemIds[i].trim().toLowerCase()
                    : '';
                if (id && Object.prototype.hasOwnProperty.call(SPARK_SHOP_BY_ID, id) && !seen.has(id)) {
                    seen.add(id);
                    purchasedItemIds.push(id);
                }
            }
        }
        return {
            sparkBalance,
            lastDailyClaimDate,
            dailyStreak,
            purchasedItemIds
        };
    } catch (_err) {
        return fallback;
    }
}

async function loadAllowHideBadgesPolicy(db) {
    if (!db) return false;
    const row = await dbGetAsync(
        db,
        `SELECT allow_hide_badges FROM koinonia_screentime_settings WHERE id = 1`
    ).catch(() => null);
    return Boolean(row && Number(row.allow_hide_badges) === 1);
}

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

async function computeMemberUnlockState(db, youthId, auth = null, options = {}) {
    const yId = Number(youthId);
    const validYouthId = Number.isInteger(yId) && yId > 0;
    const nowDate = options && options.nowDate instanceof Date ? options.nowDate : new Date();
    const todayKey = getManilaDateKey(nowDate);
    const tableSet = validYouthId && db ? await getExistingTables(db) : new Set();

    const allowHideBadges = options && typeof options.allowHideBadges === 'boolean'
        ? options.allowHideBadges
        : (db && tableSet.has('koinonia_screentime_settings') ? await loadAllowHideBadgesPolicy(db) : false);

    let avatarRow = null;
    if (validYouthId && tableSet.has('koinonia_avatars')) {
        const avCols = await getTableColumns(db, 'koinonia_avatars');
        const selectExtras = avCols.has('extras_json') ? ', extras_json' : '';
        const selectClaims = avCols.has('claims_json') ? ', claims_json' : '';
        const selectDailyShop = avCols.has('daily_shop_json') ? ', daily_shop_json' : '';
        avatarRow = await dbGetAsync(
            db,
            `SELECT robe_color, hair_style, hair_color, skin_tone, accessory${selectExtras}${selectClaims}${selectDailyShop}
             FROM koinonia_avatars WHERE youth_id = ?`,
            [yId]
        ).catch(() => null);
    }

    const extras = sanitizeAvatarExtras(avatarRow && avatarRow.extras_json);
    const storedClaims = parseClaimsJson(avatarRow && avatarRow.claims_json);
    const storedClaimSet = new Set(['island-explorer', ...storedClaims]);
    const dailyShop = parseDailyShopJson(avatarRow && avatarRow.daily_shop_json);
    const purchasedSet = new Set(dailyShop.purchasedItemIds);
    const canClaimDailySparks = dailyShop.lastDailyClaimDate !== todayKey;

    // Real-life counters
    let attendedEvents = 0;
    let preRegCheckedIn = 0;
    let earlyCheckIns = 0;
    let servedEvents = 0;
    let ministriesCount = 0;
    let fireCirclesCount = 0;
    let alphaChaptersCompleted = 0;
    let isTorchLabsFounder = false;

    // v237 — Real-Life Role Regalia flags
    let isFireFacilitator = false;
    let isMinistryLeader = false;
    let isShepherdSteward = false;
    let isWorshipTeam = false;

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

            const erCols = await getTableColumns(db, 'event_roles');
            if (erCols.has('role_name')) {
                const roleNameRows = await dbAllAsync(
                    db,
                    `SELECT role_name FROM event_roles WHERE youth_id = ?`,
                    [yId]
                ).catch(() => []);
                for (let i = 0; i < roleNameRows.length; i += 1) {
                    const rn = String(roleNameRows[i] && roleNameRows[i].role_name ? roleNameRows[i].role_name : '').toLowerCase();
                    if (/facilitat/i.test(rn)) isFireFacilitator = true;
                    if (/worship|music|choir|band|media|sound/i.test(rn)) isWorshipTeam = true;
                }
            }
        }

        // 4. Ministries (+ Ministry Leader & Worship/Music checks)
        if (tableSet.has('ministry_members')) {
            const mmRow = await dbGetAsync(
                db,
                `SELECT COUNT(DISTINCT ministry_id) AS cnt FROM ministry_members WHERE youth_id = ?`,
                [yId]
            ).catch(() => null);
            ministriesCount = Number(mmRow && mmRow.cnt) || 0;

            const mmCols = await getTableColumns(db, 'ministry_members');
            const roleSel = mmCols.has('role') ? 'mm.role' : 'NULL';
            const hasMinTable = tableSet.has('ministries');
            const minJoin = hasMinTable ? 'LEFT JOIN ministries m ON m.id = mm.ministry_id' : '';
            const minNameSel = hasMinTable ? 'm.name' : 'NULL';
            const mmRows = await dbAllAsync(
                db,
                `SELECT ${roleSel} AS m_role, ${minNameSel} AS m_name
                 FROM ministry_members mm
                 ${minJoin}
                 WHERE mm.youth_id = ?`,
                [yId]
            ).catch(() => []);
            for (let i = 0; i < mmRows.length; i += 1) {
                const mr = String(mmRows[i] && mmRows[i].m_role ? mmRows[i].m_role : '').toLowerCase();
                const mn = String(mmRows[i] && mmRows[i].m_name ? mmRows[i].m_name : '').toLowerCase();
                if (/lead|head|admin|shepherd|coord|director|overseer|captain/i.test(mr)) {
                    isMinistryLeader = true;
                }
                if (/shepherd|overseer|pastor/i.test(mr)) {
                    isShepherdSteward = true;
                }
                if (/worship|music|choir|media|levite|seraph|band|creative/i.test(mn) || /worship|music|choir|media/i.test(mr)) {
                    isWorshipTeam = true;
                }
            }
        }
        if (tableSet.has('ministries')) {
            const mCols = await getTableColumns(db, 'ministries');
            if (mCols.has('leader_id')) {
                const ledMin = await dbGetAsync(
                    db,
                    `SELECT 1 AS hit FROM ministries WHERE leader_id = ? LIMIT 1`,
                    [yId]
                ).catch(() => null);
                if (ledMin && ledMin.hit) isMinistryLeader = true;
            }
        }

        // 5. Fire Circles / Small Groups (member OR leader/co-leader)
        const groupIds = new Set();
        if (tableSet.has('small_group_members')) {
            const sgmCols = await getTableColumns(db, 'small_group_members');
            const roleExpr = sgmCols.has('role') ? ', role' : '';
            const gmRows = await dbAllAsync(
                db,
                `SELECT DISTINCT group_id${roleExpr} FROM small_group_members WHERE youth_id = ?`,
                [yId]
            ).catch(() => []);
            for (const r of gmRows) {
                if (Number(r.group_id) > 0) groupIds.add(Number(r.group_id));
                const gr = String(r && r.role ? r.role : '').toLowerCase();
                if (/facilitat|lead|steward|host/i.test(gr)) isFireFacilitator = true;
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
                if (Number(r.id) > 0) {
                    groupIds.add(Number(r.id));
                    isFireFacilitator = true;
                }
            }
        }
        fireCirclesCount = groupIds.size;

        // 5b. Portal Permissions / Shepherd / Facilitator / Campfire Steward Role checks (zero PII)
        const permSet = new Set();
        if (auth && Array.isArray(auth.permissions)) {
            for (const p of auth.permissions) {
                if (typeof p === 'string' && p.trim()) permSet.add(p.trim().toLowerCase());
            }
        }
        if (auth && auth.isAdmin) permSet.add('admin');
        if (tableSet.has('users')) {
            const uCols = await getTableColumns(db, 'users');
            if (uCols.has('permissions') && uCols.has('youth_id')) {
                const uRow = await dbGetAsync(
                    db,
                    `SELECT permissions FROM users WHERE youth_id = ? LIMIT 1`,
                    [yId]
                ).catch(() => null);
                if (uRow && uRow.permissions) {
                    try {
                        const parsed = JSON.parse(uRow.permissions);
                        if (Array.isArray(parsed)) {
                            for (const p of parsed) {
                                if (typeof p === 'string' && p.trim()) permSet.add(p.trim().toLowerCase());
                            }
                        }
                    } catch (_e) {}
                }
            }
        }
        for (const perm of permSet) {
            if (perm === 'access_facilitator_hub' || perm === 'manage_small_groups' || perm === 'facilitator') {
                isFireFacilitator = true;
            }
            if (
                perm === 'access_ministries'
                || perm === 'manage_ministries'
                || perm === 'access_shepherd_lead'
                || perm === 'admin'
                || perm === 'super_admin'
                || perm === 'access_admin'
            ) {
                isMinistryLeader = true;
            }
            if (
                perm === 'access_shepherd_lead'
                || perm === 'manage_koinonia_features'
                || perm === 'admin'
                || perm === 'super_admin'
                || perm === 'access_admin'
                || perm === 'manage_embercare'
            ) {
                isShepherdSteward = true;
            }
        }
        if (!isShepherdSteward && tableSet.has('embercare_campfires')) {
            const cfCols = await getTableColumns(db, 'embercare_campfires');
            if (cfCols.has('steward_id') || cfCols.has('leader_id')) {
                const col = cfCols.has('steward_id') ? 'steward_id' : 'leader_id';
                const cfHit = await dbGetAsync(
                    db,
                    `SELECT 1 AS hit FROM embercare_campfires WHERE ${col} = ? LIMIT 1`,
                    [yId]
                ).catch(() => null);
                if (cfHit && cfHit.hit) isShepherdSteward = true;
            }
        }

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
            valuePoints: m.value,
            isRealLife: m.isRealLife,
            unbuyableRealLife: Boolean(m.isRealLife),
            progress: Math.min(rawProgress, m.target),
            rawProgress,
            target: m.target,
            unitLabel: m.unitLabel,
            earned,
            claimed,
            claimable,
            howEarned: m.howEarned,
            requirementHint: m.requirementHint,
            howToUnlock: buildHowToUnlockCopy(m),
            unlocks: m.unlocks.map((u) => ({ ...u }))
        });
    }

    const claimedSlugSet = new Set(claimedSlugs);
    const badgeBySlug = new Map(badges.map((b) => [b.slug, b]));

    // Build flat wearable items catalog with unlock status & tier metadata (including Spark Shop items)
    const buildSlotItems = (slotName, optionsList) => optionsList.map((opt) => {
        const shopEntry = SPARK_SHOP_BY_ID[opt.id] || null;
        if (shopEntry) {
            const owned = purchasedSet.has(shopEntry.id);
            return {
                slot: slotName,
                id: shopEntry.id,
                label: shopEntry.label,
                icon: shopEntry.icon,
                hex: shopEntry.hex || null,
                propNote: shopEntry.propNote,
                requiredSlug: null,
                requiredName: 'Everyday Spark Shop',
                tier: 'spark_shop',
                tierLabel: 'Spark Shop',
                tierRank: shopEntry.tierRank,
                frameColor: shopEntry.frameColor,
                value: shopEntry.value,
                valuePoints: shopEntry.valuePoints,
                price: shopEntry.price,
                isRealLife: false,
                unbuyableRealLife: false,
                buyableWithSparks: true,
                owned,
                unlocked: owned,
                earned: owned,
                claimable: false,
                progress: owned ? shopEntry.price : Math.min(dailyShop.sparkBalance, shopEntry.price),
                target: shopEntry.price,
                unitLabel: 'Sparks',
                requirementHint: `${shopEntry.price} Sparks in the Everyday Spark Shop`,
                howToUnlock: shopEntry.howToUnlock
            };
        }
        const reqSlug = (ITEM_REQUIRED_SLUG[slotName] && ITEM_REQUIRED_SLUG[slotName][opt.id]) || 'island-explorer';
        const badge = badgeBySlug.get(reqSlug) || badgeBySlug.get('island-explorer');
        const unlocked = claimedSlugSet.has(reqSlug);
        const tierInfo = UNLOCK_TIERS[badge.tier];
        return {
            slot: slotName,
            id: opt.id,
            label: opt.label,
            icon: badge.icon,
            hex: opt.hex || (slotName === 'robeColor' ? (AVATAR_HEX_PALETTE.robeColor[opt.id] || AVATAR_EXTENDED_ROBE_HEX[opt.id] || null) : null),
            propNote: opt.propNote || badge.howEarned,
            requiredSlug: reqSlug,
            requiredName: badge.name,
            tier: badge.tier,
            tierLabel: tierInfo.label,
            tierRank: tierInfo.rank,
            frameColor: tierInfo.frameColor,
            value: badge.value,
            valuePoints: badge.value,
            price: null,
            isRealLife: badge.isRealLife,
            unbuyableRealLife: Boolean(badge.isRealLife),
            buyableWithSparks: false,
            unlocked,
            earned: badge.earned,
            claimable: badge.claimable,
            progress: badge.progress,
            target: badge.target,
            unitLabel: badge.unitLabel,
            requirementHint: badge.requirementHint,
            howToUnlock: badge.howToUnlock
        };
    });

    const items = {
        robeColor: buildSlotItems('robeColor', AVATAR_EXTENDED_OPTIONS.robeColor),
        accessory: buildSlotItems('accessory', AVATAR_EXTENDED_OPTIONS.accessory),
        headwear: buildSlotItems('headwear', AVATAR_EXTENDED_OPTIONS.headwear),
        backGear: buildSlotItems('backGear', AVATAR_EXTENDED_OPTIONS.backGear),
        aura: buildSlotItems('aura', AVATAR_EXTENDED_OPTIONS.aura)
    };

    const shopCatalog = SPARK_SHOP_CATALOG.map((entry) => {
        const owned = purchasedSet.has(entry.id);
        return {
            ...entry,
            owned,
            canAfford: !owned && dailyShop.sparkBalance >= entry.price
        };
    });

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

    const activeAvatar = sanitizeAvatarConfig(avatarRow, { strict: false });

    // v237 — Compute Real-Life Role & Lifetime Body-Worn Regalia
    const regaliaEarnedMap = {
        'role-fire-facilitator': Boolean(isFireFacilitator),
        'role-ministry-leader': Boolean(isMinistryLeader),
        'role-event-crew': servedEvents >= 1,
        'role-shepherd-steward': Boolean(isShepherdSteward),
        'role-worship-strap': Boolean(isWorshipTeam),
        'role-torchlabs-pioneer': Boolean(isTorchLabsFounder),
        'life-wrist-cuffs': attendedEvents >= 3,
        'life-waist-belt': attendedEvents >= 5,
        'life-shoulder-mantle': attendedEvents >= 10 || servedEvents >= 3,
        'life-torchbearer-crest': attendedEvents >= 20
    };
    const hiddenRegaliaSet = new Set(
        Array.isArray(cleanExtras.hiddenRegaliaIds)
            ? cleanExtras.hiddenRegaliaIds.filter((id) => AVATAR_REGALIA_ID_SET.has(id))
            : []
    );
    const earnedRegaliaIds = [];
    const activeRegaliaIds = [];
    const regaliaCatalog = REGALIA_CATALOG.map((entry) => {
        const earned = Boolean(regaliaEarnedMap[entry.id]);
        const hidden = hiddenRegaliaSet.has(entry.id);
        const active = Boolean(earned && !hidden);
        if (earned) earnedRegaliaIds.push(entry.id);
        if (active) activeRegaliaIds.push(entry.id);
        const progress = entry.kind === 'lifetime'
            ? (entry.id === 'life-shoulder-mantle'
                ? Math.max(attendedEvents, servedEvents >= 3 ? 10 : 0)
                : attendedEvents)
            : (earned ? 1 : 0);
        const target = entry.target || 1;
        return {
            ...entry,
            earned,
            hidden,
            active,
            unlocked: earned,
            progress: Math.min(progress, target),
            target
        };
    });
    const regalia = {
        earnedIds: earnedRegaliaIds,
        activeIds: activeRegaliaIds,
        hiddenIds: Array.from(hiddenRegaliaSet),
        catalog: regaliaCatalog
    };

    return {
        highestTitle,
        highestTitleTier,
        highestTitleIcon,
        totalValuePoints,
        allowHideBadges,
        sparkBalance: dailyShop.sparkBalance,
        canClaimDailySparks,
        dailyStreak: dailyShop.dailyStreak,
        lastDailyClaimDate: dailyShop.lastDailyClaimDate,
        purchasedItemIds: dailyShop.purchasedItemIds,
        shopCatalog,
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
        regalia,
        unclaimedSlugs,
        claimedSlugs,
        extras: cleanExtras,
        activeAvatar,
        _unlockedItemIds: unlockedItemIds,
        _claimedSlugSet: claimedSlugSet
    };
}

function buildPublicShowcase(unlockState, options = {}) {
    if (!unlockState || typeof unlockState !== 'object') {
        return {
            highestTitle: 'Island Explorer',
            highestTitleTier: 'starter',
            highestTitleIcon: '🧭',
            pinnedBadges: [],
            equippedRealLifePerks: [],
            regaliaIds: [],
            regaliaItems: [],
            attendedEvents: 0,
            servedEvents: 0,
            hideBadges: false,
            allowHideBadges: Boolean(options && options.allowHideBadges),
            roomPrivacy: 'private'
        };
    }

    const policyAllowsHide = options && typeof options.allowHideBadges === 'boolean'
        ? options.allowHideBadges
        : Boolean(unlockState.allowHideBadges);

    const roomPrivacy = (unlockState.extras && unlockState.extras.roomPrivacy === 'community')
        ? 'community'
        : 'private';
    // Server enforcement: whenever allow_hide_badges === 0, ignore stored hideBadges: true
    const storedHideBadges = Boolean(unlockState.extras && unlockState.extras.hideBadges);
    const effectiveHideBadges = Boolean(policyAllowsHide && storedHideBadges);
    if (effectiveHideBadges) {
        return {
            highestTitle: null,
            highestTitleTier: 'starter',
            highestTitleIcon: null,
            pinnedBadges: [],
            equippedRealLifePerks: [],
            regaliaIds: [],
            regaliaItems: [],
            attendedEvents: null,
            servedEvents: null,
            hideBadges: true,
            allowHideBadges: policyAllowsHide,
            roomPrivacy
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
            valuePoints: b.valuePoints || b.value,
            isRealLife: b.isRealLife,
            unbuyableRealLife: Boolean(b.isRealLife),
            howEarned: b.howEarned,
            howToUnlock: b.howToUnlock || buildHowToUnlockCopy(MILESTONE_BY_SLUG[b.slug])
        }));

    // Collect equipped Real-Life Gatherer/Steward/Legend items so Zoom-In Spotlight can showcase active gear
    const equippedRealLifePerks = [];
    const avatarSrc = (options && options.avatar) || unlockState.activeAvatar || {};
    const extrasSrc = unlockState.extras || {};
    const slotPairs = [
        { slot: 'robeColor', id: avatarSrc.robeColor },
        { slot: 'accessory', id: avatarSrc.accessory },
        { slot: 'headwear', id: extrasSrc.headwear },
        { slot: 'backGear', id: extrasSrc.backGear },
        { slot: 'aura', id: extrasSrc.aura }
    ];
    for (let i = 0; i < slotPairs.length; i += 1) {
        const { slot, id } = slotPairs[i];
        if (!id || id === 'none') continue;
        const slotList = unlockState.items && Array.isArray(unlockState.items[slot]) ? unlockState.items[slot] : [];
        const match = slotList.find((it) => it && it.id === id);
        if (match && match.isRealLife) {
            equippedRealLifePerks.push({
                slot,
                id: match.id,
                label: match.label,
                icon: match.icon || '🔥',
                tier: match.tier,
                tierLabel: match.tierLabel,
                frameColor: match.frameColor,
                value: match.value,
                valuePoints: match.valuePoints || match.value,
                unbuyableRealLife: true,
                requiredName: match.requiredName,
                howToUnlock: match.howToUnlock
            });
        }
    }

    // v237 — Active body-worn Real-Life Role & Lifetime Regalia (honoring optional hiddenRegaliaIds)
    const regaliaCatalog = (unlockState.regalia && Array.isArray(unlockState.regalia.catalog))
        ? unlockState.regalia.catalog
        : [];
    const activeHiddenSet = new Set(
        Array.isArray(extrasSrc.hiddenRegaliaIds)
            ? extrasSrc.hiddenRegaliaIds.filter((id) => AVATAR_REGALIA_ID_SET.has(id))
            : []
    );
    const activeRegaliaEntries = regaliaCatalog.filter((r) => r && r.earned && !activeHiddenSet.has(r.id));
    const regaliaIds = activeRegaliaEntries.map((r) => r.id).slice(0, 6);
    const regaliaItems = activeRegaliaEntries.map((r) => ({
        id: r.id,
        kind: r.kind,
        label: r.label,
        subtitle: r.subtitle,
        roleLabel: r.roleLabel,
        meaning: r.meaning,
        icon: r.icon,
        tier: r.tier,
        tierLabel: r.tierLabel,
        frameColor: r.frameColor,
        isRealLife: true,
        unbuyableRealLife: true
    }));

    return {
        highestTitle: unlockState.highestTitle || 'Island Explorer',
        highestTitleTier: unlockState.highestTitleTier || 'starter',
        highestTitleIcon: unlockState.highestTitleIcon || '🧭',
        pinnedBadges,
        equippedRealLifePerks,
        regaliaIds,
        regaliaItems,
        attendedEvents: Number(unlockState.realLifeCounts && unlockState.realLifeCounts.attendedEvents) || 0,
        servedEvents: Number(unlockState.realLifeCounts && unlockState.realLifeCounts.servedEvents) || 0,
        hideBadges: false,
        allowHideBadges: policyAllowsHide,
        roomPrivacy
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
            const shopEntry = SPARK_SHOP_BY_ID[val] || null;
            if (shopEntry) {
                return {
                    ok: false,
                    error: 'ITEM_LOCKED',
                    field,
                    item: val,
                    requiredSlug: null,
                    shopPrice: shopEntry.price,
                    message: `Unlock "${shopEntry.label}" for ${shopEntry.price} Sparks in the Everyday Spark Shop before equipping it.`
                };
            }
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
        allowHideBadges: Boolean(state.allowHideBadges),
        sparkBalance: Number(state.sparkBalance) || 0,
        canClaimDailySparks: Boolean(state.canClaimDailySparks),
        dailyStreak: Number(state.dailyStreak) || 0,
        lastDailyClaimDate: state.lastDailyClaimDate || null,
        purchasedItemIds: Array.isArray(state.purchasedItemIds) ? [...state.purchasedItemIds] : [],
        shopCatalog: Array.isArray(state.shopCatalog) ? state.shopCatalog : [],
        realLifeCounts: state.realLifeCounts,
        tiers: state.tiers,
        badges: state.badges,
        items: state.items,
        regalia: state.regalia || { earnedIds: [], activeIds: [], hiddenIds: [], catalog: [] },
        unclaimedSlugs: state.unclaimedSlugs,
        claimedSlugs: state.claimedSlugs,
        extras: state.extras,
        showcase: buildPublicShowcase(state)
    };
}

async function claimDailyVisitSparks(db, youthId, { nowDate = new Date(), nowTs = null } = {}) {
    const yId = Number(youthId);
    const todayKey = getManilaDateKey(nowDate);
    const yesterdayDate = new Date(nowDate.getTime() - 24 * 60 * 60 * 1000);
    const yesterdayKey = getManilaDateKey(yesterdayDate);
    const ts = nowTs || getManilaTimestamp();

    const existingRow = await dbGetAsync(
        db,
        `SELECT youth_id, daily_shop_json FROM koinonia_avatars WHERE youth_id = ?`,
        [yId]
    ).catch(() => null);

    const shop = parseDailyShopJson(existingRow && existingRow.daily_shop_json);
    if (shop.lastDailyClaimDate === todayKey) {
        return {
            ok: true,
            status: 200,
            alreadyClaimedToday: true,
            sparksAwarded: 0,
            baseSparks: 0,
            streakBonus: 0,
            lifePointsAwarded: 0,
            sparkBalance: shop.sparkBalance,
            dailyStreak: shop.dailyStreak,
            lastDailyClaimDate: shop.lastDailyClaimDate,
            canClaimDailySparks: false,
            purchasedItemIds: shop.purchasedItemIds
        };
    }

    const nextStreak = shop.lastDailyClaimDate === yesterdayKey
        ? ((shop.dailyStreak % 7) + 1)
        : 1;
    const baseSparks = DAILY_VISIT_SPARKS_BASE;
    const streakBonus = nextStreak === 7
        ? DAILY_VISIT_DAY7_BONUS
        : (nextStreak === 3 ? DAILY_VISIT_DAY3_BONUS : 0);
    const sparksAwarded = baseSparks + streakBonus;
    const nextShop = {
        sparkBalance: shop.sparkBalance + sparksAwarded,
        lastDailyClaimDate: todayKey,
        dailyStreak: nextStreak,
        purchasedItemIds: shop.purchasedItemIds
    };

    if (existingRow) {
        await dbRunAsync(
            db,
            `UPDATE koinonia_avatars
             SET daily_shop_json = ?, updated_at = ?
             WHERE youth_id = ?`,
            [JSON.stringify(nextShop), ts, yId]
        );
    } else {
        await dbRunAsync(
            db,
            `INSERT INTO koinonia_avatars (
                youth_id, robe_color, hair_style, hair_color, skin_tone, accessory,
                extras_json, claims_json, room_frames_json, daily_shop_json, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', '{}', ?, ?)`,
            [
                yId,
                DEFAULT_AVATAR_CONFIG.robeColor,
                DEFAULT_AVATAR_CONFIG.hairStyle,
                DEFAULT_AVATAR_CONFIG.hairColor,
                DEFAULT_AVATAR_CONFIG.skinTone,
                DEFAULT_AVATAR_CONFIG.accessory,
                JSON.stringify(DEFAULT_AVATAR_EXTRAS),
                JSON.stringify(nextShop),
                ts
            ]
        );
    }

    return {
        ok: true,
        status: 200,
        alreadyClaimedToday: false,
        sparksAwarded,
        baseSparks,
        streakBonus,
        lifePointsAwarded: 0,
        sparkBalance: nextShop.sparkBalance,
        dailyStreak: nextShop.dailyStreak,
        lastDailyClaimDate: nextShop.lastDailyClaimDate,
        canClaimDailySparks: false,
        purchasedItemIds: nextShop.purchasedItemIds
    };
}

async function purchaseSparkShopItem(db, youthId, auth, { itemId, nowDate = new Date(), nowTs = null } = {}) {
    const yId = Number(youthId);
    const cleanId = typeof itemId === 'string' ? itemId.trim().toLowerCase() : '';
    if (!cleanId) {
        return {
            ok: false,
            status: 400,
            error: 'INVALID_SHOP_ITEM',
            message: 'Please choose an Everyday Spark Shop item to unlock.'
        };
    }

    // Strict barrier: Real-Life Gatherer/Steward/Legend perks can NEVER be purchased with Sparks!
    if (isRealLifeUnbuyableItem(cleanId)) {
        return {
            ok: false,
            status: 403,
            error: 'REAL_LIFE_ONLY_UNBUYABLE',
            itemId: cleanId,
            message: 'Real-Life Gatherer, Steward, and Legend perks celebrate real-life FOG gatherings and service — they can never be bought with Sparks.'
        };
    }

    const shopItem = SPARK_SHOP_BY_ID[cleanId] || null;
    if (!shopItem) {
        return {
            ok: false,
            status: 400,
            error: 'INVALID_SHOP_ITEM',
            itemId: cleanId,
            message: 'Unknown Everyday Spark Shop item.'
        };
    }

    const ts = nowTs || getManilaTimestamp();
    const existingRow = await dbGetAsync(
        db,
        `SELECT youth_id, daily_shop_json FROM koinonia_avatars WHERE youth_id = ?`,
        [yId]
    ).catch(() => null);

    const shop = parseDailyShopJson(existingRow && existingRow.daily_shop_json);
    if (shop.purchasedItemIds.includes(cleanId)) {
        const updated = await computeMemberUnlockState(db, yId, auth, { nowDate });
        return {
            ok: true,
            status: 200,
            alreadyOwned: true,
            item: { ...shopItem, owned: true },
            sparkBalance: shop.sparkBalance,
            dailyStreak: shop.dailyStreak,
            purchasedItemIds: shop.purchasedItemIds,
            unlocks: serializeUnlockStateForClient(updated)
        };
    }

    if (shop.sparkBalance < shopItem.price) {
        return {
            ok: false,
            status: 400,
            error: 'INSUFFICIENT_SPARKS',
            itemId: cleanId,
            required: shopItem.price,
            sparkBalance: shop.sparkBalance,
            message: `Need ${shopItem.price} Sparks (you have ${shop.sparkBalance}). Claim Daily Visit Sparks (+20/day) to earn more!`
        };
    }

    const nextShop = {
        ...shop,
        sparkBalance: shop.sparkBalance - shopItem.price,
        purchasedItemIds: [...shop.purchasedItemIds, cleanId]
    };

    if (existingRow) {
        await dbRunAsync(
            db,
            `UPDATE koinonia_avatars
             SET daily_shop_json = ?, updated_at = ?
             WHERE youth_id = ?`,
            [JSON.stringify(nextShop), ts, yId]
        );
    } else {
        await dbRunAsync(
            db,
            `INSERT INTO koinonia_avatars (
                youth_id, robe_color, hair_style, hair_color, skin_tone, accessory,
                extras_json, claims_json, room_frames_json, daily_shop_json, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', '{}', ?, ?)`,
            [
                yId,
                DEFAULT_AVATAR_CONFIG.robeColor,
                DEFAULT_AVATAR_CONFIG.hairStyle,
                DEFAULT_AVATAR_CONFIG.hairColor,
                DEFAULT_AVATAR_CONFIG.skinTone,
                DEFAULT_AVATAR_CONFIG.accessory,
                JSON.stringify(DEFAULT_AVATAR_EXTRAS),
                JSON.stringify(nextShop),
                ts
            ]
        );
    }

    const updated = await computeMemberUnlockState(db, yId, auth, { nowDate });
    return {
        ok: true,
        status: 200,
        alreadyOwned: false,
        item: { ...shopItem, owned: true },
        sparkBalance: nextShop.sparkBalance,
        dailyStreak: nextShop.dailyStreak,
        purchasedItemIds: nextShop.purchasedItemIds,
        unlocks: serializeUnlockStateForClient(updated)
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

const SAFE_GALLERY_PHOTO_URL_RE = /^\/(?:uploads\/event-photos\/[A-Za-z0-9._-]+|api\/events\/[1-9]\d*\/media\/poster)$/;
const YOUTH_GATHERING_PRIORITY_RE = /(?:gig|saturday\s*gig|youth\s*hangout|torchbearer|alpha\s*youth|jam\s*out|campfire|sports\s*fest)/i;
const GRACE_REPORT_HOURS_THRESHOLD = 20;

function parseRoomFramesJson(raw) {
    if (!raw) return {};
    try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
        const out = {};
        for (const [k, v] of Object.entries(parsed)) {
            if (/^[1-9]\d*$/.test(String(k)) && typeof v === 'string' && SAFE_GALLERY_PHOTO_URL_RE.test(v.trim())) {
                out[String(k)] = v.trim();
            }
        }
        return out;
    } catch (_err) {
        return {};
    }
}

function formatTime12hManila(rawTime) {
    const tStr = String(rawTime || '').trim();
    if (!tStr) return '';
    const m12 = tStr.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i);
    if (m12) {
        const hh = Math.max(1, Math.min(12, Number(m12[1]) || 12));
        const mm = String(Math.max(0, Math.min(59, Number(m12[2] || 0)))).padStart(2, '0');
        return `${hh}:${mm} ${m12[3].toUpperCase()}`;
    }
    const m24 = tStr.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (m24) {
        const h24 = Number(m24[1]);
        const mm = Number(m24[2]);
        if (Number.isFinite(h24) && h24 >= 0 && h24 <= 23 && Number.isFinite(mm) && mm >= 0 && mm <= 59) {
            const meridiem = h24 >= 12 ? 'PM' : 'AM';
            const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
            return `${h12}:${String(mm).padStart(2, '0')} ${meridiem}`;
        }
    }
    return tStr.slice(0, 24);
}

function formatSafeGalleryOwnerName(rawName, rawAlias) {
    const aliasTrim = String(rawAlias || '').trim();
    if (aliasTrim) {
        return aliasTrim.replace(/[<>]/g, '').slice(0, 20);
    }
    const cleaned = String(rawName || '')
        .replace(/[<>]/g, '')
        .replace(/\S+@\S+\.\S+/g, '')
        .replace(/https?:\/\/\S+/gi, '')
        .replace(/\b\d{4,}\b/g, '')
        .trim();
    if (!cleaned) return 'Friend';
    const first = cleaned.split(/\s+/)[0] || 'Friend';
    return first.slice(0, 16);
}

function parseDateKeyDiffDays(dateKeyA, dateKeyB) {
    const msA = Date.parse(`${String(dateKeyA || '').slice(0, 10)}T00:00:00+08:00`);
    const msB = Date.parse(`${String(dateKeyB || '').slice(0, 10)}T00:00:00+08:00`);
    if (!Number.isFinite(msA) || !Number.isFinite(msB)) return 999;
    return Math.round((msB - msA) / (24 * 60 * 60 * 1000));
}

async function findNextUpcomingEvent(db, viewerYouthId, { maxDaysAhead = null, nowDate = new Date(), tableSet = null } = {}) {
    const tables = tableSet || await getExistingTables(db);
    if (!tables.has('events')) return null;

    const evCols = await getTableColumns(db, 'events');
    const dateCol = evCols.has('event_date') ? 'e.event_date' : (evCols.has('date') ? 'e.date' : null);
    if (!dateCol) return null;

    const timeCol = evCols.has('time_start') ? 'e.time_start' : 'NULL';
    const venueCol = evCols.has('venue') ? 'e.venue' : 'NULL';
    const hasPosterCol = evCols.has('poster');
    const hasSiteId = evCols.has('site_id') && tables.has('sites');
    const hasSiteOther = evCols.has('site_other');
    const posterExpr = hasPosterCol
        ? `CASE WHEN e.poster IS NOT NULL AND TRIM(e.poster) != '' THEN 1 ELSE 0 END`
        : '0';
    const siteJoin = hasSiteId ? 'LEFT JOIN sites s ON s.id = e.site_id' : '';
    const siteNameExpr = hasSiteId ? 's.name' : 'NULL';
    const siteOtherExpr = hasSiteOther ? 'e.site_other' : 'NULL';

    const todayKey = getManilaDateKey(nowDate);
    const params = [todayKey];
    let upperBoundClause = '';
    if (Number.isFinite(maxDaysAhead) && maxDaysAhead > 0) {
        const endDate = new Date(nowDate.getTime() + maxDaysAhead * 24 * 60 * 60 * 1000);
        const maxDateKey = getManilaDateKey(endDate);
        upperBoundClause = `AND ${dateCol} <= ?`;
        params.push(maxDateKey);
    }

    const rows = await dbAllAsync(
        db,
        `SELECT e.id, e.name, ${dateCol} AS event_date, ${timeCol} AS time_start,
                ${venueCol} AS venue, ${siteNameExpr} AS site_name, ${siteOtherExpr} AS site_other,
                ${posterExpr} AS has_poster
         FROM events e
         ${siteJoin}
         WHERE ${dateCol} IS NOT NULL AND ${dateCol} >= ? ${upperBoundClause}
         ORDER BY ${dateCol} ASC, COALESCE(${timeCol}, '') ASC, e.id ASC
         LIMIT 25`,
        params
    ).catch(() => []);

    if (!rows || rows.length === 0) return null;

    // Prioritize youth/community gatherings (GiG / Youth Hangout / Torchbearers) when multiple events share the same week
    const earliestDate = String(rows[0].event_date || '');
    const sameWeekCandidates = rows.filter((r) => parseDateKeyDiffDays(earliestDate, r.event_date) <= 7);
    const prioritized = sameWeekCandidates.find((r) => YOUTH_GATHERING_PRIORITY_RE.test(String(r.name || '')));
    const chosen = prioritized || rows[0];

    const eventId = Number(chosen.id);
    let alreadyPreRegistered = false;
    if (Number.isInteger(viewerYouthId) && viewerYouthId > 0 && tables.has('pre_registrations')) {
        const prRow = await dbGetAsync(
            db,
            `SELECT 1 AS hit FROM pre_registrations WHERE youth_id = ? AND event_id = ? LIMIT 1`,
            [viewerYouthId, eventId]
        ).catch(() => null);
        alreadyPreRegistered = Boolean(prRow && prRow.hit);
    }

    const siteName = String(chosen.site_name || chosen.site_other || chosen.venue || 'FOG Center').trim() || 'FOG Center';
    const venue = String(chosen.venue || siteName).trim() || 'FOG Center';
    const hasPoster = Number(chosen.has_poster) === 1;
    const posterUrl = hasPoster ? `/api/events/${eventId}/media/poster` : null;
    const timeLabel12h = formatTime12hManila(chosen.time_start);

    return {
        id: eventId,
        name: String(chosen.name || 'FOG Community Gathering'),
        eventDate: String(chosen.event_date || ''),
        timeStart: chosen.time_start ? String(chosen.time_start) : '',
        timeLabel12h: timeLabel12h || 'Check Event Details',
        venue,
        siteName,
        posterUrl,
        alreadyPreRegistered,
        unlockTeaser: alreadyPreRegistered
            ? 'You are pre-registered! Check in on event day to unlock Promise Keeper + your next Wall of Faith photo!'
            : 'Pre-register & check in to unlock Promise Keeper + your next Wall of Faith photo!'
    };
}

async function buildWallOfFaithFrames(db, ownerYouthId, savedFrameMap, tableSet) {
    if (!tableSet.has('attendance') || !tableSet.has('events')) return [];

    const evCols = await getTableColumns(db, 'events');
    const attCols = await getTableColumns(db, 'attendance');
    const dateCol = evCols.has('event_date') ? 'e.event_date' : (evCols.has('date') ? 'e.date' : 'NULL');
    const venueCol = evCols.has('venue') ? 'e.venue' : 'NULL';
    const hasPosterCol = evCols.has('poster');
    const hasSiteId = evCols.has('site_id') && tableSet.has('sites');
    const hasSiteOther = evCols.has('site_other');
    const checkedCol = attCols.has('checked_in_at') ? 'a.checked_in_at' : 'NULL';

    const posterExpr = hasPosterCol
        ? `CASE WHEN e.poster IS NOT NULL AND TRIM(e.poster) != '' THEN 1 ELSE 0 END`
        : '0';
    const siteJoin = hasSiteId ? 'LEFT JOIN sites s ON s.id = e.site_id' : '';
    const siteNameExpr = hasSiteId ? 's.name' : 'NULL';
    const siteOtherExpr = hasSiteOther ? 'e.site_other' : 'NULL';

    const attendedRows = await dbAllAsync(
        db,
        `SELECT DISTINCT e.id AS event_id, e.name AS event_name, ${dateCol} AS event_date,
                ${venueCol} AS venue, ${siteNameExpr} AS site_name, ${siteOtherExpr} AS site_other,
                ${posterExpr} AS has_poster, ${checkedCol} AS checked_in_at
         FROM attendance a
         JOIN events e ON e.id = a.event_id
         ${siteJoin}
         WHERE a.youth_id = ?
         ORDER BY COALESCE(${dateCol}, '') DESC, COALESCE(${checkedCol}, '') DESC, e.id DESC
         LIMIT 24`,
        [ownerYouthId]
    ).catch(() => []);

    if (!attendedRows || attendedRows.length === 0) return [];

    const eventIds = attendedRows.map((r) => Number(r.event_id)).filter((id) => Number.isInteger(id) && id > 0);
    if (eventIds.length === 0) return [];
    const placeholders = eventIds.map(() => '?').join(', ');

    // Serving roles per event
    const rolesByEvent = new Map();
    if (tableSet.has('event_roles')) {
        const roleRows = await dbAllAsync(
            db,
            `SELECT event_id, role_name
             FROM event_roles
             WHERE youth_id = ? AND event_id IN (${placeholders})
             ORDER BY id ASC`,
            [ownerYouthId, ...eventIds]
        ).catch(() => []);
        for (const rr of roleRows) {
            const eid = Number(rr.event_id);
            const rName = String(rr.role_name || '').trim();
            if (!rName) continue;
            if (!rolesByEvent.has(eid)) rolesByEvent.set(eid, []);
            const arr = rolesByEvent.get(eid);
            if (!arr.includes(rName)) arr.push(rName);
        }
    }

    // Uploaded event highlight photos per event (zero raw Base64)
    const photosByEvent = new Map();
    if (tableSet.has('event_photos')) {
        const photoRows = await dbAllAsync(
            db,
            `SELECT id, event_id, url, caption, sort_order
             FROM event_photos
             WHERE event_id IN (${placeholders})
             ORDER BY sort_order ASC, id ASC`,
            eventIds
        ).catch(() => []);
        for (const pr of photoRows) {
            const eid = Number(pr.event_id);
            const cleanUrl = typeof pr.url === 'string' ? pr.url.trim() : '';
            if (!cleanUrl || !SAFE_GALLERY_PHOTO_URL_RE.test(cleanUrl)) continue;
            if (!photosByEvent.has(eid)) photosByEvent.set(eid, []);
            photosByEvent.get(eid).push({
                id: Number(pr.id),
                url: cleanUrl,
                caption: String(pr.caption || '').trim().slice(0, 160),
                source: 'event_photo'
            });
        }
    }

    return attendedRows.map((row) => {
        const eventId = Number(row.event_id);
        const eventName = String(row.event_name || 'FOG Gathering').trim();
        const eventDate = String(row.event_date || '').trim();
        const siteName = String(row.site_name || row.site_other || row.venue || 'FOG Center').trim() || 'FOG Center';
        const roles = rolesByEvent.get(eventId) || [];
        const servedRole = roles.length > 0 ? roles.join(' · ') : null;
        const frameStyle = servedRole ? 'gold_steward' : 'oak_gatherer';
        const uploadedPhotos = photosByEvent.get(eventId) || [];
        const hasPoster = Number(row.has_poster) === 1;
        const posterUrl = hasPoster ? `/api/events/${eventId}/media/poster` : null;

        const availablePhotos = uploadedPhotos.map((p) => ({
            url: p.url,
            caption: p.caption,
            source: 'event_photo'
        }));
        if (posterUrl && !availablePhotos.some((p) => p.url === posterUrl)) {
            availablePhotos.push({
                url: posterUrl,
                caption: 'Event Poster',
                source: 'poster'
            });
        }

        const savedChoice = savedFrameMap && savedFrameMap[String(eventId)] ? savedFrameMap[String(eventId)] : null;
        const validSavedChoice = savedChoice && availablePhotos.some((p) => p.url === savedChoice) ? savedChoice : null;
        const selectedPhotoUrl = validSavedChoice
            || (uploadedPhotos.length > 0 ? uploadedPhotos[0].url : null)
            || posterUrl
            || null;

        return {
            eventId,
            eventName,
            eventDate,
            siteName,
            servedRole,
            frameStyle,
            selectedPhotoUrl,
            availablePhotos,
            hasUploadedPhoto: uploadedPhotos.length > 0,
            fallbackStamp: {
                title: eventName,
                dateLabel: eventDate || 'FOG Gathering',
                siteName,
                badgeIcon: servedRole ? '🌟' : '🔥',
                subtitle: servedRole ? `Served as ${servedRole}` : 'Verified Gathering Memory'
            }
        };
    });
}

async function buildEmberGalleryData(db, { viewerYouthId, targetYouthId = null, auth = null, nowDate = new Date() } = {}) {
    const vId = Number(viewerYouthId);
    const tId = targetYouthId !== null && targetYouthId !== undefined ? Number(targetYouthId) : vId;
    const isSelf = tId === vId;
    const tableSet = await getExistingTables(db);

    const ownerRow = await dbGetAsync(db, `SELECT id, name FROM youth WHERE id = ?`, [tId]).catch(() => null);
    if (!ownerRow) {
        return { ok: false, status: 404, error: 'MEMBER_NOT_FOUND', message: 'Member profile not found.' };
    }

    let ownerAvatarRow = null;
    if (tableSet.has('koinonia_avatars')) {
        const avCols = await getTableColumns(db, 'koinonia_avatars');
        const selExtras = avCols.has('extras_json') ? ', extras_json' : '';
        const selFrames = avCols.has('room_frames_json') ? ', room_frames_json' : '';
        ownerAvatarRow = await dbGetAsync(
            db,
            `SELECT youth_id${selExtras}${selFrames} FROM koinonia_avatars WHERE youth_id = ?`,
            [tId]
        ).catch(() => null);
    }
    const ownerExtras = sanitizeAvatarExtras(ownerAvatarRow && ownerAvatarRow.extras_json);
    const ownerRoomPrivacy = ownerExtras.roomPrivacy === 'community' ? 'community' : 'private';

    let ownerPrefRow = null;
    if (tableSet.has('koinonia_preferences')) {
        const prefCols = await getTableColumns(db, 'koinonia_preferences');
        const selAlias = prefCols.has('koinonia_alias') ? ', koinonia_alias' : '';
        ownerPrefRow = await dbGetAsync(
            db,
            `SELECT incognito_mode${selAlias} FROM koinonia_preferences WHERE youth_id = ?`,
            [tId]
        ).catch(() => null);
    }
    const ownerIncognito = Boolean(ownerPrefRow && Number(ownerPrefRow.incognito_mode) === 1);

    if (!isSelf && (ownerIncognito || ownerRoomPrivacy !== 'community')) {
        return {
            ok: false,
            status: 403,
            error: 'GALLERY_PRIVATE',
            message: 'This member keeps their Ember Gallery private.'
        };
    }

    const savedFrames = parseRoomFramesJson(ownerAvatarRow && ownerAvatarRow.room_frames_json);
    const [wallOfFaith, unlockState, nextUpcomingEvent] = await Promise.all([
        buildWallOfFaithFrames(db, tId, savedFrames, tableSet),
        computeMemberUnlockState(db, tId, isSelf ? auth : null),
        findNextUpcomingEvent(db, vId, { maxDaysAhead: null, nowDate, tableSet })
    ]);

    const digitalKeepsakeShelf = (unlockState.badges || [])
        .filter((b) => b.tier === 'digital_keepsake')
        .filter((b) => isSelf || b.claimed)
        .map((b) => ({
            slug: b.slug,
            name: b.name,
            icon: b.icon,
            tier: b.tier,
            tierLabel: b.tierLabel,
            value: b.value,
            earned: b.earned,
            claimed: b.claimed,
            claimable: isSelf ? b.claimable : false,
            progress: b.progress,
            target: b.target,
            unitLabel: b.unitLabel,
            howEarned: b.howEarned,
            requirementHint: b.requirementHint,
            shelfLabel: 'Digital Keepsake'
        }));

    const ownerDisplayName = formatSafeGalleryOwnerName(ownerRow.name, ownerPrefRow && ownerPrefRow.koinonia_alias);
    const showcase = buildPublicShowcase(unlockState);

    return {
        ok: true,
        status: 200,
        isSelf,
        ownerYouthId: tId,
        ownerDisplayName,
        roomPrivacy: ownerRoomPrivacy,
        highestTitle: showcase.highestTitle,
        highestTitleIcon: showcase.highestTitleIcon,
        unclaimedRewardsCount: isSelf ? unlockState.unclaimedSlugs.length : 0,
        wallOfFaith,
        digitalKeepsakeShelf,
        emptyCuriosityFrames: wallOfFaith.length === 0 ? 3 : 0,
        nextUpcomingEvent,
        pastoralNote: 'Every Wall of Faith frame celebrates real-life gathering, grace, and fellowship — never a holiness score.'
    };
}

async function saveGalleryFrameSelection(db, youthId, { eventId, photoUrl, nowTs = null } = {}) {
    const yId = Number(youthId);
    const eId = Number(eventId);
    const cleanUrl = typeof photoUrl === 'string' ? photoUrl.trim() : '';

    if (!Number.isInteger(eId) || eId <= 0 || !cleanUrl || !SAFE_GALLERY_PHOTO_URL_RE.test(cleanUrl)) {
        return {
            ok: false,
            status: 400,
            error: 'INVALID_FRAME_PHOTO',
            message: 'Frame photo must be a verified photo or poster from an event you attended.'
        };
    }

    const tableSet = await getExistingTables(db);
    if (!tableSet.has('attendance') || !tableSet.has('events')) {
        return {
            ok: false,
            status: 400,
            error: 'INVALID_FRAME_PHOTO',
            message: 'Event attendance records are unavailable.'
        };
    }

    // 1. Verify the member genuinely attended this event
    const attRow = await dbGetAsync(
        db,
        `SELECT 1 AS hit FROM attendance WHERE youth_id = ? AND event_id = ? LIMIT 1`,
        [yId, eId]
    ).catch(() => null);
    if (!attRow || !attRow.hit) {
        return {
            ok: false,
            status: 400,
            error: 'INVALID_FRAME_PHOTO',
            message: 'You can only customize Wall of Faith frames for events you attended.'
        };
    }

    // 2. Verify photoUrl strictly belongs to this event's event_photos or poster
    let urlAllowed = false;
    if (cleanUrl === `/api/events/${eId}/media/poster`) {
        const evCols = await getTableColumns(db, 'events');
        if (evCols.has('poster')) {
            const evRow = await dbGetAsync(
                db,
                `SELECT CASE WHEN poster IS NOT NULL AND TRIM(poster) != '' THEN 1 ELSE 0 END AS has_poster
                 FROM events WHERE id = ?`,
                [eId]
            ).catch(() => null);
            urlAllowed = Boolean(evRow && Number(evRow.has_poster) === 1);
        }
    } else if (tableSet.has('event_photos')) {
        const photoRow = await dbGetAsync(
            db,
            `SELECT 1 AS hit FROM event_photos WHERE event_id = ? AND url = ? LIMIT 1`,
            [eId, cleanUrl]
        ).catch(() => null);
        urlAllowed = Boolean(photoRow && photoRow.hit);
    }

    if (!urlAllowed) {
        return {
            ok: false,
            status: 400,
            error: 'INVALID_FRAME_PHOTO',
            message: 'Selected photo does not belong to this event.'
        };
    }

    // 3. Persist selection into koinonia_avatars.room_frames_json
    const ts = nowTs || getManilaTimestamp();
    const existingAvatar = await dbGetAsync(
        db,
        `SELECT room_frames_json FROM koinonia_avatars WHERE youth_id = ?`,
        [yId]
    ).catch(() => null);
    const nextFrames = parseRoomFramesJson(existingAvatar && existingAvatar.room_frames_json);
    nextFrames[String(eId)] = cleanUrl;

    if (existingAvatar) {
        await dbRunAsync(
            db,
            `UPDATE koinonia_avatars
             SET room_frames_json = ?, updated_at = ?
             WHERE youth_id = ?`,
            [JSON.stringify(nextFrames), ts, yId]
        );
    } else {
        await dbRunAsync(
            db,
            `INSERT INTO koinonia_avatars (
                youth_id, robe_color, hair_style, hair_color, skin_tone, accessory,
                extras_json, claims_json, room_frames_json, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?, ?)`,
            [
                yId,
                DEFAULT_AVATAR_CONFIG.robeColor,
                DEFAULT_AVATAR_CONFIG.hairStyle,
                DEFAULT_AVATAR_CONFIG.hairColor,
                DEFAULT_AVATAR_CONFIG.skinTone,
                DEFAULT_AVATAR_CONFIG.accessory,
                JSON.stringify(DEFAULT_AVATAR_EXTRAS),
                JSON.stringify(nextFrames),
                ts
            ]
        );
    }

    const updatedFrames = await buildWallOfFaithFrames(db, yId, nextFrames, tableSet);
    const updatedFrame = updatedFrames.find((f) => f.eventId === eId) || {
        eventId: eId,
        selectedPhotoUrl: cleanUrl
    };

    return {
        ok: true,
        status: 200,
        frame: updatedFrame
    };
}

async function buildGraceReportData(db, youthId, auth = null, { nowDate = new Date() } = {}) {
    const yId = Number(youthId);
    const nowMs = nowDate.getTime();
    const tableSet = await getExistingTables(db);

    let avatarRow = null;
    if (tableSet.has('koinonia_avatars')) {
        const avCols = await getTableColumns(db, 'koinonia_avatars');
        const selFrames = avCols.has('room_frames_json') ? ', room_frames_json' : '';
        const selSeen = avCols.has('grace_report_seen_at') ? ', grace_report_seen_at' : '';
        avatarRow = await dbGetAsync(
            db,
            `SELECT youth_id${selFrames}${selSeen} FROM koinonia_avatars WHERE youth_id = ?`,
            [yId]
        ).catch(() => null);
    }

    const graceReportSeenAt = avatarRow && avatarRow.grace_report_seen_at
        ? String(avatarRow.grace_report_seen_at)
        : null;
    const seenAtMs = graceReportSeenAt ? parseCheckInTimestamp(graceReportSeenAt) : null;
    const hoursSinceSeen = seenAtMs !== null ? (nowMs - seenAtMs) / (1000 * 60 * 60) : Infinity;

    const savedFrames = parseRoomFramesJson(avatarRow && avatarRow.room_frames_json);
    const [unlockState, wallOfFaith, nextWeekSpotlight] = await Promise.all([
        computeMemberUnlockState(db, yId, auth),
        buildWallOfFaithFrames(db, yId, savedFrames, tableSet),
        findNextUpcomingEvent(db, yId, { maxDaysAhead: 14, nowDate, tableSet })
    ]);

    // Check recent real-life events (attendance + event_roles timestamps vs grace_report_seen_at)
    let hasNewRealLifeEvent = false;
    const eventTimestampMap = new Map();
    if (tableSet.has('attendance')) {
        const attCols = await getTableColumns(db, 'attendance');
        const tsCol = attCols.has('checked_in_at') ? 'checked_in_at' : null;
        if (tsCol) {
            const attRows = await dbAllAsync(
                db,
                `SELECT event_id, ${tsCol} AS ts_val FROM attendance WHERE youth_id = ?`,
                [yId]
            ).catch(() => []);
            for (const r of attRows) {
                const ms = parseCheckInTimestamp(r.ts_val);
                if (ms !== null) {
                    const prev = eventTimestampMap.get(Number(r.event_id)) || 0;
                    if (ms > prev) eventTimestampMap.set(Number(r.event_id), ms);
                    if (seenAtMs !== null && ms > seenAtMs) {
                        hasNewRealLifeEvent = true;
                    }
                }
            }
        }
    }
    if (tableSet.has('event_roles')) {
        const erCols = await getTableColumns(db, 'event_roles');
        const tsCol = erCols.has('assigned_at') ? 'assigned_at' : null;
        if (tsCol) {
            const erRows = await dbAllAsync(
                db,
                `SELECT event_id, ${tsCol} AS ts_val FROM event_roles WHERE youth_id = ?`,
                [yId]
            ).catch(() => []);
            for (const r of erRows) {
                const ms = parseCheckInTimestamp(r.ts_val);
                if (ms !== null) {
                    const prev = eventTimestampMap.get(Number(r.event_id)) || 0;
                    if (ms > prev) eventTimestampMap.set(Number(r.event_id), ms);
                    if (seenAtMs !== null && ms > seenAtMs) {
                        hasNewRealLifeEvent = true;
                    }
                }
            }
        }
    }

    // Real-life Life Points earned (non-PII aggregate totals from point_transactions)
    let realLifeLifePointsEarned = 0;
    let recentLifePointsEarned = 0;
    if (tableSet.has('point_transactions')) {
        const ptRows = await dbAllAsync(
            db,
            `SELECT amount, type, created_at FROM point_transactions WHERE youth_id = ?`,
            [yId]
        ).catch(() => []);
        const recentCutoffMs = seenAtMs !== null ? seenAtMs : (nowMs - 30 * 24 * 60 * 60 * 1000);
        for (const r of ptRows) {
            const amt = Number(r.amount) || 0;
            const kind = String(r.type || '').trim().toLowerCase();
            if (kind === 'event' || kind === 'growth' || kind === 'real_life') {
                realLifeLifePointsEarned += amt;
                const ms = parseCheckInTimestamp(r.created_at);
                if (ms !== null && ms >= recentCutoffMs) {
                    recentLifePointsEarned += amt;
                }
            }
        }
    }

    const recentEvents = wallOfFaith.slice(0, 6).map((frame) => {
        const evMs = eventTimestampMap.get(frame.eventId) || null;
        const isNewSinceSeen = Boolean(seenAtMs === null || (evMs !== null && evMs > seenAtMs));
        return {
            eventId: frame.eventId,
            eventName: frame.eventName,
            eventDate: frame.eventDate,
            siteName: frame.siteName,
            servedRole: frame.servedRole,
            frameStyle: frame.frameStyle,
            photoUrl: frame.selectedPhotoUrl,
            hasPhoto: Boolean(frame.selectedPhotoUrl),
            isNewSinceSeen
        };
    });

    const newFramedPhotosCount = recentEvents.filter((ev) => ev.isNewSinceSeen).length;
    const realLifeUnlocks = (unlockState.badges || [])
        .filter((b) => b.isRealLife && b.earned)
        .map((b) => ({
            slug: b.slug,
            name: b.name,
            icon: b.icon,
            tier: b.tier,
            tierLabel: b.tierLabel,
            value: b.value,
            claimed: b.claimed,
            claimable: b.claimable,
            unlocks: b.unlocks
        }));

    const encouragementCopy = recentEvents.length > 0
        ? 'So grateful for every moment you gathered and walked with the FOG family. Your presence blesses the whole community!'
        : 'Welcome back to Koinonia! There is always a warm seat waiting for you at our next real-life gathering — no pressure, just grace and fellowship.';

    // Section 2: Koinonia Play Recap (across Sports Fest, Dawnbreak, Story Rescue, Summit Trials)
    const recentPlays = [];
    let hasNewPlaySinceSeen = false;
    let recentSparksEarned = 0;
    let sparksTotal = 0;

    if (tableSet.has('ember_haven_profiles')) {
        const profRow = await dbGetAsync(
            db,
            `SELECT ember_sparks FROM ember_haven_profiles WHERE youth_id = ?`,
            [yId]
        ).catch(() => null);
        sparksTotal = Number(profRow && profRow.ember_sparks) || 0;
    }

    const pushPlay = (label, icon, detail, tsStr, sparks = 0) => {
        const ms = parseCheckInTimestamp(tsStr);
        if (seenAtMs !== null && ms !== null && ms > seenAtMs) {
            hasNewPlaySinceSeen = true;
        }
        recentSparksEarned += Math.max(0, Number(sparks) || 0);
        recentPlays.push({
            label,
            icon,
            detail,
            playedAt: tsStr || null,
            _sortMs: ms || 0
        });
    };

    if (tableSet.has('koinonia_sports_fest_scores')) {
        const sfRows = await dbAllAsync(
            db,
            `SELECT sport_slug, best_score, medal, updated_at
             FROM koinonia_sports_fest_scores
             WHERE youth_id = ?
             ORDER BY updated_at DESC LIMIT 4`,
            [yId]
        ).catch(() => []);
        for (const r of sfRows) {
            pushPlay(
                'Sports Fest',
                '🏀',
                `${String(r.sport_slug || 'hoops').replace(/-/g, ' ')} · Best ${Number(r.best_score) || 0} (${String(r.medal || 'bronze')})`,
                r.updated_at,
                5
            );
        }
    }

    if (tableSet.has('koinonia_season_progress')) {
        const spRows = await dbAllAsync(
            db,
            `SELECT highest_completed_day, last_completed_day_at, updated_at
             FROM koinonia_season_progress
             WHERE youth_id = ? AND highest_completed_day > 0
             ORDER BY updated_at DESC LIMIT 2`,
            [yId]
        ).catch(() => []);
        for (const r of spRows) {
            pushPlay(
                'Season 1: Dawnbreak',
                '⛵',
                `Reached Day ${Number(r.highest_completed_day) || 0} of 30`,
                r.last_completed_day_at || r.updated_at,
                10
            );
        }
    }
    if (tableSet.has('koinonia_dawnbreak_progress')) {
        const legacyDbRows = await dbAllAsync(
            db,
            `SELECT * FROM koinonia_dawnbreak_progress WHERE youth_id = ? LIMIT 3`,
            [yId]
        ).catch(() => []);
        for (const r of legacyDbRows) {
            pushPlay('Season 1: Dawnbreak', '⛵', 'Dawnbreak voyage progress', r.updated_at || r.completed_at || null, 10);
        }
    }

    if (tableSet.has('koinonia_story_runs')) {
        const srRows = await dbAllAsync(
            db,
            `SELECT story_slug, ember_sparks_awarded, created_at
             FROM koinonia_story_runs
             WHERE youth_id = ?
             ORDER BY id DESC LIMIT 4`,
            [yId]
        ).catch(() => []);
        for (const r of srRows) {
            pushPlay(
                'Bible Story Rescue',
                '📜',
                `${String(r.story_slug || 'story').replace(/-/g, ' ')} completed`,
                r.created_at,
                Number(r.ember_sparks_awarded) || 0
            );
        }
    } else if (tableSet.has('koinonia_story_progress')) {
        const stRows = await dbAllAsync(
            db,
            `SELECT story_slug, completions, last_played_at
             FROM koinonia_story_progress
             WHERE youth_id = ? AND completions > 0
             ORDER BY last_played_at DESC LIMIT 4`,
            [yId]
        ).catch(() => []);
        for (const r of stRows) {
            pushPlay(
                'Bible Story Rescue',
                '📜',
                `${String(r.story_slug || 'story').replace(/-/g, ' ')} ×${Number(r.completions) || 1}`,
                r.last_played_at,
                5
            );
        }
    }

    if (tableSet.has('koinonia_summit_scores')) {
        const smRows = await dbAllAsync(
            db,
            `SELECT course_slug, tier, medal, updated_at
             FROM koinonia_summit_scores
             WHERE youth_id = ?
             ORDER BY updated_at DESC LIMIT 4`,
            [yId]
        ).catch(() => []);
        for (const r of smRows) {
            pushPlay(
                'Summit Trials',
                '⛰️',
                `${String(r.course_slug || 'course').replace(/-/g, ' ')} · ${String(r.medal || 'bronze')}`,
                r.updated_at,
                5
            );
        }
    }
    if (tableSet.has('koinonia_summit_runs')) {
        const srunRows = await dbAllAsync(
            db,
            `SELECT * FROM koinonia_summit_runs WHERE youth_id = ? LIMIT 3`,
            [yId]
        ).catch(() => []);
        for (const r of srunRows) {
            pushPlay('Summit Trials', '⛰️', 'Summit Trials run', r.created_at || r.updated_at || null, 5);
        }
    }

    recentPlays.sort((a, b) => (b._sortMs || 0) - (a._sortMs || 0));
    const cleanRecentPlays = recentPlays.slice(0, 6).map(({ _sortMs, ...rest }) => rest);

    const unclaimedCount = unlockState.unclaimedSlugs.length;
    const hasElapsed20Hours = seenAtMs === null || hoursSinceSeen >= GRACE_REPORT_HOURS_THRESHOLD;
    const hasFreshUnclaimed = unclaimedCount > 0 && (seenAtMs === null || hasNewRealLifeEvent || hasNewPlaySinceSeen);
    const shouldAutoOpen = Boolean(hasNewRealLifeEvent || hasFreshUnclaimed || hasElapsed20Hours);

    let autoOpenReason = 'recently_dismissed';
    if (seenAtMs === null) autoOpenReason = 'first_visit';
    else if (hasNewRealLifeEvent) autoOpenReason = 'new_real_life_event';
    else if (hasFreshUnclaimed) autoOpenReason = 'new_unclaimed_reward';
    else if (hasElapsed20Hours) autoOpenReason = 'daily_recap';

    return {
        ok: true,
        shouldAutoOpen,
        autoOpenReason,
        graceReportSeenAt,
        realLifeHighlights: {
            recentEvents,
            newFramedPhotosCount,
            totalAttendedEvents: unlockState.realLifeCounts.attendedEvents,
            totalServedEvents: unlockState.realLifeCounts.servedEvents,
            realLifeLifePointsEarned,
            recentLifePointsEarned,
            realLifeUnlocks,
            encouragementCopy
        },
        koinoniaPlayRecap: {
            recentPlays: cleanRecentPlays,
            totalPlaysCount: recentPlays.length,
            sparksTotal,
            recentSparksEarned,
            unclaimedRewardsCount: unclaimedCount,
            unclaimedSlugs: unlockState.unclaimedSlugs,
            summaryCopy: cleanRecentPlays.length > 0
                ? 'Fun island moments and keepsakes from your recent Koinonia adventures.'
                : 'Try Bible Story Rescue, Season 1: Dawnbreak, Sports Fest, or Summit Trials anytime for relaxing fellowship fun!'
        },
        nextWeekSpotlight,
        pastoralNote: 'Grace, fellowship, and real-life celebration — never a holiness score.'
    };
}

async function dismissGraceReport(db, youthId, { nowIso = null } = {}) {
    const yId = Number(youthId);
    const seenAt = nowIso || new Date().toISOString();
    const ts = getManilaTimestamp();

    const existing = await dbGetAsync(
        db,
        `SELECT youth_id FROM koinonia_avatars WHERE youth_id = ?`,
        [yId]
    ).catch(() => null);

    if (existing) {
        await dbRunAsync(
            db,
            `UPDATE koinonia_avatars
             SET grace_report_seen_at = ?, updated_at = ?
             WHERE youth_id = ?`,
            [seenAt, ts, yId]
        );
    } else {
        await dbRunAsync(
            db,
            `INSERT INTO koinonia_avatars (
                youth_id, robe_color, hair_style, hair_color, skin_tone, accessory,
                extras_json, claims_json, room_frames_json, grace_report_seen_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', '{}', ?, ?)`,
            [
                yId,
                DEFAULT_AVATAR_CONFIG.robeColor,
                DEFAULT_AVATAR_CONFIG.hairStyle,
                DEFAULT_AVATAR_CONFIG.hairColor,
                DEFAULT_AVATAR_CONFIG.skinTone,
                DEFAULT_AVATAR_CONFIG.accessory,
                JSON.stringify(DEFAULT_AVATAR_EXTRAS),
                seenAt,
                ts
            ]
        );
    }

    return { ok: true, graceReportSeenAt: seenAt };
}

/**
 * v237 — Lightweight zero-N+1 batch hydrator for non-PII leaderboard avatar portraits.
 * Uses single IN (...) SQLite queries to return sanitized { robeColor, hairStyle, hairColor, skinTone, headwear, regaliaIds }.
 */
async function batchHydrateLeaderboardAvatars(db, rawYouthIds = []) {
    const resultMap = new Map();
    if (!db || !Array.isArray(rawYouthIds) || rawYouthIds.length === 0) return resultMap;

    const ids = [];
    const seen = new Set();
    for (let i = 0; i < rawYouthIds.length; i += 1) {
        const n = Number(rawYouthIds[i]);
        if (Number.isInteger(n) && n > 0 && !seen.has(n)) {
            seen.add(n);
            ids.push(n);
        }
    }
    if (ids.length === 0) return resultMap;

    const tableSet = await getExistingTables(db);
    const placeholders = ids.map(() => '?').join(', ');

    const avatarById = new Map();
    const extrasById = new Map();
    if (tableSet.has('koinonia_avatars')) {
        const avCols = await getTableColumns(db, 'koinonia_avatars');
        const exSel = avCols.has('extras_json') ? ', extras_json' : '';
        const avRows = await dbAllAsync(
            db,
            `SELECT youth_id, robe_color, hair_style, hair_color, skin_tone, accessory${exSel}
             FROM koinonia_avatars
             WHERE youth_id IN (${placeholders})`,
            ids
        ).catch(() => []);
        for (let i = 0; i < avRows.length; i += 1) {
            const r = avRows[i];
            const yId = Number(r && r.youth_id);
            if (!Number.isInteger(yId) || yId <= 0) continue;
            avatarById.set(yId, sanitizeAvatarConfig(r, { strict: false }));
            extrasById.set(yId, sanitizeAvatarExtras(r && r.extras_json));
        }
    }

    // Batch real-life attendance & role regalia counts (single IN query per table, zero N+1)
    const attendedById = new Map();
    const servedById = new Map();
    const facilitatorSet = new Set();
    const ministryLeaderSet = new Set();

    const batchJobs = [];
    if (tableSet.has('attendance')) {
        batchJobs.push(
            dbAllAsync(
                db,
                `SELECT youth_id, COUNT(DISTINCT event_id) AS cnt
                 FROM attendance WHERE youth_id IN (${placeholders})
                 GROUP BY youth_id`,
                ids
            ).then((rows) => {
                for (const r of rows) attendedById.set(Number(r.youth_id), Number(r.cnt) || 0);
            }).catch(() => {})
        );
    }
    if (tableSet.has('event_roles')) {
        batchJobs.push(
            dbAllAsync(
                db,
                `SELECT youth_id, COUNT(DISTINCT event_id) AS cnt
                 FROM event_roles WHERE youth_id IN (${placeholders})
                 GROUP BY youth_id`,
                ids
            ).then((rows) => {
                for (const r of rows) servedById.set(Number(r.youth_id), Number(r.cnt) || 0);
            }).catch(() => {})
        );
    }
    if (tableSet.has('small_groups')) {
        batchJobs.push(
            dbAllAsync(
                db,
                `SELECT leader_id AS youth_id FROM small_groups WHERE leader_id IN (${placeholders})`,
                ids
            ).then((rows) => {
                for (const r of rows) facilitatorSet.add(Number(r.youth_id));
            }).catch(() => {})
        );
    }
    if (tableSet.has('ministry_members')) {
        batchJobs.push(
            getTableColumns(db, 'ministry_members').then((cols) => {
                if (!cols.has('role')) return;
                return dbAllAsync(
                    db,
                    `SELECT youth_id, role FROM ministry_members WHERE youth_id IN (${placeholders})`,
                    ids
                ).then((rows) => {
                    for (const r of rows) {
                        if (/lead|head|admin|shepherd|coord/i.test(String(r.role || ''))) {
                            ministryLeaderSet.add(Number(r.youth_id));
                        }
                    }
                });
            }).catch(() => {})
        );
    }
    if (batchJobs.length > 0) {
        await Promise.all(batchJobs);
    }

    for (let i = 0; i < ids.length; i += 1) {
        const yId = ids[i];
        const av = avatarById.get(yId) || { ...DEFAULT_AVATAR_CONFIG };
        const ex = extrasById.get(yId) || { ...DEFAULT_AVATAR_EXTRAS };
        const hiddenSet = new Set(Array.isArray(ex.hiddenRegaliaIds) ? ex.hiddenRegaliaIds : []);
        const att = attendedById.get(yId) || 0;
        const srv = servedById.get(yId) || 0;
        const regaliaIds = [];
        if (facilitatorSet.has(yId) && !hiddenSet.has('role-fire-facilitator')) regaliaIds.push('role-fire-facilitator');
        if (ministryLeaderSet.has(yId) && !hiddenSet.has('role-ministry-leader')) regaliaIds.push('role-ministry-leader');
        if (srv >= 1 && !hiddenSet.has('role-event-crew')) regaliaIds.push('role-event-crew');
        if (att >= 20 && !hiddenSet.has('life-torchbearer-crest')) regaliaIds.push('life-torchbearer-crest');
        else if ((att >= 10 || srv >= 3) && !hiddenSet.has('life-shoulder-mantle')) regaliaIds.push('life-shoulder-mantle');
        else if (att >= 5 && !hiddenSet.has('life-waist-belt')) regaliaIds.push('life-waist-belt');
        else if (att >= 3 && !hiddenSet.has('life-wrist-cuffs')) regaliaIds.push('life-wrist-cuffs');

        resultMap.set(yId, {
            robeColor: av.robeColor,
            hairStyle: av.hairStyle,
            hairColor: av.hairColor,
            skinTone: av.skinTone,
            headwear: ex.headwear || 'none',
            regaliaIds: regaliaIds.slice(0, 6)
        });
    }

    return resultMap;
}

module.exports = {
    UNLOCK_TIERS,
    UNLOCK_TIER_ORDER,
    UNLOCK_MILESTONES,
    MILESTONE_BY_SLUG,
    ITEM_REQUIRED_SLUG,
    REGALIA_CATALOG,
    REGALIA_BY_ID,
    DAILY_VISIT_SPARKS_BASE,
    DAILY_VISIT_DAY3_BONUS,
    DAILY_VISIT_DAY7_BONUS,
    SPARK_SHOP_CATALOG,
    SPARK_SHOP_BY_ID,
    REAL_LIFE_UNBUYABLE_IDS,
    isRealLifeUnbuyableItem,
    parseDailyShopJson,
    loadAllowHideBadgesPolicy,
    computeMemberUnlockState,
    claimMemberUnlocks,
    claimDailyVisitSparks,
    purchaseSparkShopItem,
    verifyAvatarSelectionUnlocked,
    buildPublicShowcase,
    serializeUnlockStateForClient,
    parseRoomFramesJson,
    formatTime12hManila,
    buildEmberGalleryData,
    saveGalleryFrameSelection,
    buildGraceReportData,
    dismissGraceReport,
    batchHydrateLeaderboardAvatars
};
