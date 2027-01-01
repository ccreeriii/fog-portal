'use strict';

/**
 * FOG Portal v171 — Koinonia Schema, Dynamic Activity & Landmark Registry,
 * Sports Fest Grounds & Free-Throw Hoops (Solo + Safe Friend Challenges),
 * Matthew 6 Privacy Preferences, Youth-Safe Preset Fellowship & Screen-Time Helpers
 * lib/koinonia-schema.js
 *
 * Strictly additive SQLite migrations safe under PRAGMA foreign_keys = ON.
 * Zero PII stored in Koinonia tables.
 */

const {
    getManilaDateKey,
    getManilaTimestamp
} = require('./ember-haven-schema');

const SCREENTIME_MIN_LIMIT = 10;
const SCREENTIME_MAX_LIMIT = 180;
const SCREENTIME_DEFAULT_WEEKDAY_MIN = 60;
const SCREENTIME_DEFAULT_WEEKEND_MIN = 75;
const SCREENTIME_MAX_BOOST_MIN = 120;
const SCREENTIME_ALLOWED_MODES = Object.freeze(new Set(['daily', '6h_window']));
const SQUAD_CHAT_ALLOWED_MODES = Object.freeze(new Set(['off', 'adults_only', 'verified_all']));
const SQUAD_CHAT_MIN_EVENTS_MIN = 1;
const SQUAD_CHAT_MIN_EVENTS_MAX = 10;

const ACTIVITY_GROUP_KEYS = Object.freeze(new Set([
    'gathering',
    'formation',
    'fellowship',
    'service',
    'external'
]));

const EXTERNAL_PARTICIPATION_ROLES = Object.freeze(new Set(['attended', 'served']));
const EXTERNAL_ACTIVITY_DAILY_CAP = 5;
const EXTERNAL_ACTIVITY_WATER_REWARD = 10;
const EXTERNAL_ACTIVITY_SPARKS_REWARD = 10;

// Strict server-side allowlists for Youth-Safe Preset Fellowship (ZERO free-text messaging)
const FELLOWSHIP_REACTIONS = Object.freeze({
    clap: '👏',
    pray: '🙏',
    fire: '🔥',
    growth: '🌱',
    heart: '❤️'
});

const FELLOWSHIP_PRESETS = Object.freeze({
    hi: 'Hi!',
    god_bless: 'God bless!',
    great_job: 'Great job serving!',
    see_you_gig: 'See you at GiG!',
    praying: 'Praying for you!',
    lets_go: "Let's go!"
});

const FELLOWSHIP_CHEER_DAILY_LIMIT = 10;
const FELLOWSHIP_CHEER_RECIPIENT_WATER = 5;
const FELLOWSHIP_CHEER_COMMUNITY_WATER = 5;

// v171 — Sports Fest Grounds & Free-Throw Hoops Constants (Fun & Fellowship Only — ZERO Holiness Framing)
const SPORTS_ALLOWED_GAMES = Object.freeze(new Set(['free-throw-hoops']));
const SPORTS_SHOTS_PER_ROUND = 10;
const SPORTS_BASE_POINTS_PER_MAKE = 10;
const SPORTS_SWISH_BONUS_MAX_PER_MAKE = 5;
const SPORTS_STREAK_BONUS_STEP = 3;
const SPORTS_DAILY_REWARD_CAP = 5;
const SPORTS_SPARKS_PER_REWARDED_ROUND = 5;
const SPORTS_CHALLENGE_PHRASES = Object.freeze([
    'Beat my score!',
    'Friendly match!',
    "Let's shoot hoops!",
    'Good game!'
]);
const SPORTS_CHALLENGE_PHRASE_SET = Object.freeze(new Set(SPORTS_CHALLENGE_PHRASES));
const SPORTS_CHALLENGE_STATUSES = Object.freeze(new Set(['pending', 'accepted', 'completed', 'declined']));
const SPORTS_EVENT_KEYWORD_PATTERN = /(?:sports\s*fest|sports|basketball|volleyball|athletics|tournament|badminton|fit\s*quest|hoops)/i;

// v172 — Koinonia Avatar Customization Whitelists & Palettes (ZERO Free Text, ZERO PII, Participation Props Only)
const AVATAR_HEX_PALETTE = Object.freeze({
    robeColor: Object.freeze({
        'ember-orange': '#EA580C',
        'sky-blue': '#0284C7',
        'forest-green': '#15803D',
        'royal-purple': '#7C3AED',
        'sand-gold': '#D97706',
        'coral-rose': '#E11D48',
        'ocean-teal': '#0D9488',
        'warm-slate': '#475569',
        'cream-linen': '#E7DCC8',
        'olive-sage': '#657C4A'
    }),
    hairColor: Object.freeze({
        espresso: '#3B2314',
        'warm-black': '#1F1B18',
        chestnut: '#6B3E26',
        auburn: '#9A3412',
        'golden-brown': '#A16207',
        silver: '#CBD5E1'
    }),
    skinTone: Object.freeze({
        'tone-1': '#FDE2C8',
        'tone-2': '#F1C29B',
        'tone-3': '#D99B6C',
        'tone-4': '#B8764B',
        'tone-5': '#8D5524',
        'tone-6': '#5C3820'
    })
});

const KOINONIA_AVATAR_OPTIONS = Object.freeze({
    robeColor: Object.freeze([
        Object.freeze({ id: 'ember-orange', label: 'Ember Orange', hex: AVATAR_HEX_PALETTE.robeColor['ember-orange'] }),
        Object.freeze({ id: 'sky-blue', label: 'Sky Blue', hex: AVATAR_HEX_PALETTE.robeColor['sky-blue'] }),
        Object.freeze({ id: 'forest-green', label: 'Forest Green', hex: AVATAR_HEX_PALETTE.robeColor['forest-green'] }),
        Object.freeze({ id: 'royal-purple', label: 'Royal Purple', hex: AVATAR_HEX_PALETTE.robeColor['royal-purple'] }),
        Object.freeze({ id: 'sand-gold', label: 'Sand Gold', hex: AVATAR_HEX_PALETTE.robeColor['sand-gold'] }),
        Object.freeze({ id: 'coral-rose', label: 'Coral Rose', hex: AVATAR_HEX_PALETTE.robeColor['coral-rose'] }),
        Object.freeze({ id: 'ocean-teal', label: 'Ocean Teal', hex: AVATAR_HEX_PALETTE.robeColor['ocean-teal'] }),
        Object.freeze({ id: 'warm-slate', label: 'Warm Slate', hex: AVATAR_HEX_PALETTE.robeColor['warm-slate'] }),
        Object.freeze({ id: 'cream-linen', label: 'Cream Linen', hex: AVATAR_HEX_PALETTE.robeColor['cream-linen'] }),
        Object.freeze({ id: 'olive-sage', label: 'Olive Sage', hex: AVATAR_HEX_PALETTE.robeColor['olive-sage'] })
    ]),
    hairStyle: Object.freeze([
        Object.freeze({ id: 'short', label: 'Short' }),
        Object.freeze({ id: 'curly', label: 'Curly' }),
        Object.freeze({ id: 'long', label: 'Long' }),
        Object.freeze({ id: 'ponytail', label: 'Ponytail' }),
        Object.freeze({ id: 'cap', label: 'Cap' }),
        Object.freeze({ id: 'headband', label: 'Headband' })
    ]),
    hairColor: Object.freeze([
        Object.freeze({ id: 'espresso', label: 'Espresso', hex: AVATAR_HEX_PALETTE.hairColor.espresso }),
        Object.freeze({ id: 'warm-black', label: 'Warm Black', hex: AVATAR_HEX_PALETTE.hairColor['warm-black'] }),
        Object.freeze({ id: 'chestnut', label: 'Chestnut', hex: AVATAR_HEX_PALETTE.hairColor.chestnut }),
        Object.freeze({ id: 'auburn', label: 'Auburn', hex: AVATAR_HEX_PALETTE.hairColor.auburn }),
        Object.freeze({ id: 'golden-brown', label: 'Golden Brown', hex: AVATAR_HEX_PALETTE.hairColor['golden-brown'] }),
        Object.freeze({ id: 'silver', label: 'Silver', hex: AVATAR_HEX_PALETTE.hairColor.silver })
    ]),
    skinTone: Object.freeze([
        Object.freeze({ id: 'tone-1', label: 'Tone 1', hex: AVATAR_HEX_PALETTE.skinTone['tone-1'] }),
        Object.freeze({ id: 'tone-2', label: 'Tone 2', hex: AVATAR_HEX_PALETTE.skinTone['tone-2'] }),
        Object.freeze({ id: 'tone-3', label: 'Tone 3', hex: AVATAR_HEX_PALETTE.skinTone['tone-3'] }),
        Object.freeze({ id: 'tone-4', label: 'Tone 4', hex: AVATAR_HEX_PALETTE.skinTone['tone-4'] }),
        Object.freeze({ id: 'tone-5', label: 'Tone 5', hex: AVATAR_HEX_PALETTE.skinTone['tone-5'] }),
        Object.freeze({ id: 'tone-6', label: 'Tone 6', hex: AVATAR_HEX_PALETTE.skinTone['tone-6'] })
    ]),
    accessory: Object.freeze([
        Object.freeze({ id: 'none', label: 'None', propNote: 'Classic island robe' }),
        Object.freeze({ id: 'lantern', label: 'Lantern', propNote: 'Campfire gathering prop' }),
        Object.freeze({ id: 'pilgrim-staff', label: 'Pilgrim Staff', propNote: 'Island walking prop' }),
        Object.freeze({ id: 'guitar', label: 'Guitar', propNote: 'Youth Hangout Cove jam-out prop' }),
        Object.freeze({ id: 'apron', label: 'Service Apron', propNote: 'Hospitality & ministry fellowship prop' }),
        Object.freeze({ id: 'compass', label: 'Compass', propNote: 'Archipelago exploration prop' }),
        Object.freeze({ id: 'alpha-pin', label: 'Alpha Pin', propNote: 'Alpha Youth participation keepsake' })
    ])
});

const AVATAR_ROBE_COLORS = Object.freeze(KOINONIA_AVATAR_OPTIONS.robeColor.map((o) => o.id));
const AVATAR_HAIR_STYLES = Object.freeze(KOINONIA_AVATAR_OPTIONS.hairStyle.map((o) => o.id));
const AVATAR_HAIR_COLORS = Object.freeze(KOINONIA_AVATAR_OPTIONS.hairColor.map((o) => o.id));
const AVATAR_SKIN_TONES = Object.freeze(KOINONIA_AVATAR_OPTIONS.skinTone.map((o) => o.id));
const AVATAR_ACCESSORIES = Object.freeze(KOINONIA_AVATAR_OPTIONS.accessory.map((o) => o.id));

// v231 + v235 — Extended Unlockable & Everyday Spark Shop Wardrobe Options (additive — preserves exact v172 base enums above)
const AVATAR_SPARK_SHOP_ROBE_HEX = Object.freeze({
    'mint-breeze': '#2DD4BF',
    'lavender-dusk': '#A78BFA'
});

const AVATAR_EXTENDED_ROBE_HEX = Object.freeze({
    'coastal-navy': '#1E3A5F',
    'sunburst-gold': '#F59E0B',
    'ministry-crimson': '#9F1239',
    'cozy-vest-amber': '#B45309',
    'royal-indigo': '#3730A3',
    ...AVATAR_SPARK_SHOP_ROBE_HEX
});

const AVATAR_SPARK_SHOP_ROBE_OPTIONS = Object.freeze([
    Object.freeze({ id: 'mint-breeze', label: 'Mint Breeze', hex: AVATAR_SPARK_SHOP_ROBE_HEX['mint-breeze'], shopPrice: 40, propNote: 'Breezy sunlit coastal tunic' }),
    Object.freeze({ id: 'lavender-dusk', label: 'Lavender Dusk', hex: AVATAR_SPARK_SHOP_ROBE_HEX['lavender-dusk'], shopPrice: 50, propNote: 'Soft evening harbor tunic' })
]);

const AVATAR_EXTENDED_ROBE_OPTIONS = Object.freeze([
    Object.freeze({ id: 'coastal-navy', label: 'Coastal Navy', hex: AVATAR_EXTENDED_ROBE_HEX['coastal-navy'], unlockSlug: 'harbor-regular' }),
    Object.freeze({ id: 'sunburst-gold', label: 'Sunburst Gold', hex: AVATAR_EXTENDED_ROBE_HEX['sunburst-gold'], unlockSlug: 'faithful-flame' }),
    Object.freeze({ id: 'ministry-crimson', label: 'Ministry Crimson', hex: AVATAR_EXTENDED_ROBE_HEX['ministry-crimson'], unlockSlug: 'servants-heart' }),
    Object.freeze({ id: 'cozy-vest-amber', label: 'Cozy Vest Amber', hex: AVATAR_EXTENDED_ROBE_HEX['cozy-vest-amber'], unlockSlug: 'circle-keeper' }),
    Object.freeze({ id: 'royal-indigo', label: 'Royal Indigo', hex: AVATAR_EXTENDED_ROBE_HEX['royal-indigo'], unlockSlug: 'community-pillar' }),
    ...AVATAR_SPARK_SHOP_ROBE_OPTIONS
]);

const AVATAR_SPARK_SHOP_ACCESSORY_OPTIONS = Object.freeze([
    Object.freeze({ id: 'acoustic-ukulele', label: 'Acoustic Ukulele', propNote: 'Sunny beachside jam ukulele', shopPrice: 70 }),
    Object.freeze({ id: 'wooden-canteen', label: 'Wooden Canteen', propNote: 'Handy trail water canteen', shopPrice: 45 })
]);

const AVATAR_EXTENDED_ACCESSORY_OPTIONS = Object.freeze([
    Object.freeze({ id: 'scroll-charm', label: 'Scroll Charm', propNote: 'Bible Story Rescue keepsake', unlockSlug: 'story-seeker' }),
    Object.freeze({ id: 'event-camera', label: 'Event Camera', propNote: 'Capturing real-life gathering moments', unlockSlug: 'harbor-regular' }),
    Object.freeze({ id: 'stage-mic', label: 'Stage Mic', propNote: 'Event crew & hosting service gear', unlockSlug: 'crew-builder' }),
    Object.freeze({ id: 'golden-torch', label: 'Golden Torch', propNote: 'Longtime community faithfulness keepsake', unlockSlug: 'torchbearer-veteran' }),
    ...AVATAR_SPARK_SHOP_ACCESSORY_OPTIONS
]);

const AVATAR_SPARK_SHOP_HEADWEAR_OPTIONS = Object.freeze([
    Object.freeze({ id: 'straw-sunhat', label: 'Straw Sunhat', propNote: 'Woven coastal sunhat for island walks', shopPrice: 60 }),
    Object.freeze({ id: 'bucket-hat', label: 'Bucket Hat', propNote: 'Casual coastal bucket hat', shopPrice: 50 })
]);

const AVATAR_HEADWEAR_OPTIONS = Object.freeze([
    Object.freeze({ id: 'none', label: 'None', propNote: 'No headwear', unlockSlug: 'island-explorer' }),
    Object.freeze({ id: 'sailcloth-bandana', label: 'Sailcloth Bandana', propNote: 'Season 1: Dawnbreak voyager bandana', unlockSlug: 'harbor-voyager' }),
    Object.freeze({ id: 'sport-headband', label: 'Sport Headband', propNote: 'Sports Fest athletic keepsake', unlockSlug: 'court-striker' }),
    Object.freeze({ id: 'harbor-beanie', label: 'Harbor Beanie', propNote: 'First real-life FOG gathering keepsake', unlockSlug: 'first-spark' }),
    Object.freeze({ id: 'sunrise-cap', label: 'Sunrise Cap', propNote: 'Early & on-time event check-in keepsake', unlockSlug: 'early-bird' }),
    Object.freeze({ id: 'spark-visor', label: 'Spark Visor', propNote: 'TorchLabs Founding Tester keepsake', unlockSlug: 'torchlabs-founder' }),
    ...AVATAR_SPARK_SHOP_HEADWEAR_OPTIONS
]);

const AVATAR_SPARK_SHOP_BACK_GEAR_OPTIONS = Object.freeze([
    Object.freeze({ id: 'daypack-canvas', label: 'Canvas Daypack', propNote: 'Everyday island canvas daypack', shopPrice: 80 }),
    Object.freeze({ id: 'ribbon-streamer', label: 'Ribbon Streamer', propNote: 'Festive coastal breeze ribbon', shopPrice: 65 })
]);

const AVATAR_BACK_GEAR_OPTIONS = Object.freeze([
    Object.freeze({ id: 'none', label: 'None', propNote: 'No shoulder or back gear', unlockSlug: 'island-explorer' }),
    Object.freeze({ id: 'trail-pack', label: 'Trail Pack', propNote: 'Summit Trials climber pack', unlockSlug: 'ridge-runner' }),
    Object.freeze({ id: 'woven-scarf', label: 'Woven Scarf', propNote: 'Pre-registered & checked in keepsake', unlockSlug: 'promise-keeper' }),
    Object.freeze({ id: 'campfire-medallion', label: 'Campfire Medallion', propNote: 'Fire Circle fellowship emblem', unlockSlug: 'circle-keeper' }),
    Object.freeze({ id: 'steward-sash', label: 'Steward Sash', propNote: 'Event crew & serving shoulder sash', unlockSlug: 'crew-builder' }),
    Object.freeze({ id: 'explorer-pack', label: 'Explorer Pack', propNote: '10+ real-life gatherings pack', unlockSlug: 'community-pillar' }),
    Object.freeze({ id: 'dawnbreak-cloak', label: 'Dawnbreak Cloak', propNote: 'Alpha Youth graduate cloak', unlockSlug: 'alpha-graduate' }),
    Object.freeze({ id: 'golden-sash', label: 'Golden Sash', propNote: '3+ events served shoulder sash', unlockSlug: 'reliable-servant' }),
    Object.freeze({ id: 'ceremonial-cape', label: 'Ceremonial Cape', propNote: '20+ gatherings veteran cape', unlockSlug: 'torchbearer-veteran' }),
    ...AVATAR_SPARK_SHOP_BACK_GEAR_OPTIONS
]);

const AVATAR_AURA_OPTIONS = Object.freeze([
    Object.freeze({ id: 'none', label: 'None', propNote: 'No footstep aura', unlockSlug: 'island-explorer' }),
    Object.freeze({ id: 'soft-ember', label: 'Soft Ember', propNote: 'Warm ember glow at your feet', unlockSlug: 'faithful-flame' }),
    Object.freeze({ id: 'starlight-ring', label: 'Starlight Ring', propNote: 'Shimmering service starlight ring', unlockSlug: 'reliable-servant' }),
    Object.freeze({ id: 'sunrise-halo', label: 'Sunrise Halo', propNote: 'Golden sunrise ground halo', unlockSlug: 'torchbearer-veteran' })
]);

const AVATAR_EXTENDED_ROBE_COLORS = Object.freeze(AVATAR_EXTENDED_ROBE_OPTIONS.map((o) => o.id));
const AVATAR_EXTENDED_ACCESSORIES = Object.freeze(AVATAR_EXTENDED_ACCESSORY_OPTIONS.map((o) => o.id));
const AVATAR_HEADWEAR_IDS = Object.freeze(AVATAR_HEADWEAR_OPTIONS.map((o) => o.id));
const AVATAR_BACK_GEAR_IDS = Object.freeze(AVATAR_BACK_GEAR_OPTIONS.map((o) => o.id));
const AVATAR_AURA_IDS = Object.freeze(AVATAR_AURA_OPTIONS.map((o) => o.id));

// v237 — Whitelisted Real-Life Role & Lifetime Body-Worn Regalia IDs (strictly Real-Life Only, zero new tables)
const AVATAR_REGALIA_IDS = Object.freeze([
    'role-fire-facilitator',
    'role-ministry-leader',
    'role-event-crew',
    'role-shepherd-steward',
    'role-worship-strap',
    'role-torchlabs-pioneer',
    'life-wrist-cuffs',
    'life-waist-belt',
    'life-shoulder-mantle',
    'life-torchbearer-crest'
]);
const AVATAR_REGALIA_ID_SET = Object.freeze(new Set(AVATAR_REGALIA_IDS));

const AVATAR_ALL_ROBE_COLORS = Object.freeze([...AVATAR_ROBE_COLORS, ...AVATAR_EXTENDED_ROBE_COLORS]);
const AVATAR_ALL_ACCESSORIES = Object.freeze([...AVATAR_ACCESSORIES, ...AVATAR_EXTENDED_ACCESSORIES]);

const AVATAR_EXTENDED_OPTIONS = Object.freeze({
    robeColor: Object.freeze([...KOINONIA_AVATAR_OPTIONS.robeColor, ...AVATAR_EXTENDED_ROBE_OPTIONS]),
    hairStyle: KOINONIA_AVATAR_OPTIONS.hairStyle,
    hairColor: KOINONIA_AVATAR_OPTIONS.hairColor,
    skinTone: KOINONIA_AVATAR_OPTIONS.skinTone,
    accessory: Object.freeze([...KOINONIA_AVATAR_OPTIONS.accessory, ...AVATAR_EXTENDED_ACCESSORY_OPTIONS]),
    headwear: AVATAR_HEADWEAR_OPTIONS,
    backGear: AVATAR_BACK_GEAR_OPTIONS,
    aura: AVATAR_AURA_OPTIONS
});

const AVATAR_ALLOWED_SETS = Object.freeze({
    robeColor: Object.freeze(new Set(AVATAR_ROBE_COLORS)),
    hairStyle: Object.freeze(new Set(AVATAR_HAIR_STYLES)),
    hairColor: Object.freeze(new Set(AVATAR_HAIR_COLORS)),
    skinTone: Object.freeze(new Set(AVATAR_SKIN_TONES)),
    accessory: Object.freeze(new Set(AVATAR_ACCESSORIES))
});

const AVATAR_EXTENDED_ALLOWED_SETS = Object.freeze({
    robeColor: Object.freeze(new Set(AVATAR_ALL_ROBE_COLORS)),
    hairStyle: AVATAR_ALLOWED_SETS.hairStyle,
    hairColor: AVATAR_ALLOWED_SETS.hairColor,
    skinTone: AVATAR_ALLOWED_SETS.skinTone,
    accessory: Object.freeze(new Set(AVATAR_ALL_ACCESSORIES)),
    headwear: Object.freeze(new Set(AVATAR_HEADWEAR_IDS)),
    backGear: Object.freeze(new Set(AVATAR_BACK_GEAR_IDS)),
    aura: Object.freeze(new Set(AVATAR_AURA_IDS))
});

const DEFAULT_AVATAR_CONFIG = Object.freeze({
    robeColor: 'ember-orange',
    hairStyle: 'short',
    hairColor: 'espresso',
    skinTone: 'tone-3',
    accessory: 'none'
});

const DEFAULT_AVATAR_EXTRAS = Object.freeze({
    headwear: 'none',
    backGear: 'none',
    aura: 'none',
    pinnedBadges: Object.freeze([]),
    hideBadges: false,
    roomPrivacy: 'private',
    hiddenRegaliaIds: Object.freeze([])
});

const AVATAR_FIELD_SPECS = Object.freeze([
    Object.freeze({ camel: 'robeColor', snake: 'robe_color' }),
    Object.freeze({ camel: 'hairStyle', snake: 'hair_style' }),
    Object.freeze({ camel: 'hairColor', snake: 'hair_color' }),
    Object.freeze({ camel: 'skinTone', snake: 'skin_tone' }),
    Object.freeze({ camel: 'accessory', snake: 'accessory' })
]);

const ALLOWED_AVATAR_INPUT_KEYS = Object.freeze(new Set([
    'robeColor', 'robe_color',
    'hairStyle', 'hair_style',
    'hairColor', 'hair_color',
    'skinTone', 'skin_tone',
    'accessory'
]));

const ALLOWED_EXTENDED_AVATAR_INPUT_KEYS = Object.freeze(new Set([
    ...ALLOWED_AVATAR_INPUT_KEYS,
    'headwear',
    'backGear', 'back_gear',
    'aura',
    'pinnedBadges', 'pinned_badges',
    'hideBadges', 'hide_badges',
    'roomPrivacy', 'room_privacy',
    'hiddenRegaliaIds', 'hidden_regalia_ids'
]));

function sanitizeAvatarExtras(input, options = {}) {
    const base = options && options.base && typeof options.base === 'object'
        ? options.base
        : DEFAULT_AVATAR_EXTRAS;
    let src = input;
    if (typeof src === 'string') {
        try {
            src = JSON.parse(src);
        } catch (_err) {
            src = {};
        }
    }
    if (!src || typeof src !== 'object' || Array.isArray(src)) {
        src = {};
    }

    const resolveToken = (val, set, fallback) => (
        typeof val === 'string' && set.has(val) ? val : fallback
    );

    const baseHeadwear = resolveToken(base.headwear, AVATAR_EXTENDED_ALLOWED_SETS.headwear, 'none');
    const baseBackGear = resolveToken(base.backGear, AVATAR_EXTENDED_ALLOWED_SETS.backGear, 'none');
    const baseAura = resolveToken(base.aura, AVATAR_EXTENDED_ALLOWED_SETS.aura, 'none');
    const basePinned = Array.isArray(base.pinnedBadges)
        ? base.pinnedBadges.filter((s) => typeof s === 'string' && s.trim()).slice(0, 3)
        : [];
    const baseHide = Boolean(base.hideBadges);
    const baseRoomPrivacy = base.roomPrivacy === 'community' ? 'community' : 'private';
    const baseHiddenRegalia = Array.isArray(base.hiddenRegaliaIds)
        ? base.hiddenRegaliaIds.filter((s) => typeof s === 'string' && AVATAR_REGALIA_ID_SET.has(s))
        : [];

    const rawHeadwear = src.headwear;
    const rawBackGear = src.backGear !== undefined ? src.backGear : src.back_gear;
    const rawAura = src.aura;
    const rawPinned = src.pinnedBadges !== undefined ? src.pinnedBadges : src.pinned_badges;
    const rawHide = src.hideBadges !== undefined ? src.hideBadges : src.hide_badges;
    const rawRoomPrivacy = src.roomPrivacy !== undefined ? src.roomPrivacy : src.room_privacy;
    const rawHiddenRegalia = src.hiddenRegaliaIds !== undefined ? src.hiddenRegaliaIds : src.hidden_regalia_ids;

    let pinnedBadges = [...basePinned];
    if (rawPinned !== undefined) {
        if (Array.isArray(rawPinned)) {
            const seen = new Set();
            const cleaned = [];
            for (let i = 0; i < rawPinned.length && cleaned.length < 3; i += 1) {
                const slug = typeof rawPinned[i] === 'string' ? rawPinned[i].trim().toLowerCase() : '';
                if (slug && !seen.has(slug)) {
                    seen.add(slug);
                    cleaned.push(slug);
                }
            }
            pinnedBadges = cleaned;
        }
    }

    let hiddenRegaliaIds = [...baseHiddenRegalia];
    if (rawHiddenRegalia !== undefined && Array.isArray(rawHiddenRegalia)) {
        const seenReg = new Set();
        const cleanedReg = [];
        for (let i = 0; i < rawHiddenRegalia.length; i += 1) {
            const id = typeof rawHiddenRegalia[i] === 'string' ? rawHiddenRegalia[i].trim().toLowerCase() : '';
            if (id && AVATAR_REGALIA_ID_SET.has(id) && !seenReg.has(id)) {
                seenReg.add(id);
                cleanedReg.push(id);
            }
        }
        hiddenRegaliaIds = cleanedReg;
    }

    return {
        headwear: rawHeadwear !== undefined ? resolveToken(rawHeadwear, AVATAR_EXTENDED_ALLOWED_SETS.headwear, baseHeadwear) : baseHeadwear,
        backGear: rawBackGear !== undefined ? resolveToken(rawBackGear, AVATAR_EXTENDED_ALLOWED_SETS.backGear, baseBackGear) : baseBackGear,
        aura: rawAura !== undefined ? resolveToken(rawAura, AVATAR_EXTENDED_ALLOWED_SETS.aura, baseAura) : baseAura,
        pinnedBadges,
        hideBadges: rawHide !== undefined ? Boolean(rawHide) : baseHide,
        roomPrivacy: ['private', 'community'].includes(rawRoomPrivacy) ? rawRoomPrivacy : baseRoomPrivacy,
        hiddenRegaliaIds
    };
}

function sanitizeAvatarConfig(input, options = {}) {
    const strict = Boolean(options && options.strict);
    const allowExtended = Boolean(options && options.allowExtended);
    const activeAllowedSets = allowExtended || !strict ? AVATAR_EXTENDED_ALLOWED_SETS : AVATAR_ALLOWED_SETS;
    const activeAllowedKeys = allowExtended ? ALLOWED_EXTENDED_AVATAR_INPUT_KEYS : ALLOWED_AVATAR_INPUT_KEYS;
    const baseSource = options && options.base && typeof options.base === 'object'
        ? options.base
        : DEFAULT_AVATAR_CONFIG;

    const resolveFallback = (camel) => {
        const candidate = baseSource[camel];
        return typeof candidate === 'string' && activeAllowedSets[camel].has(candidate)
            ? candidate
            : DEFAULT_AVATAR_CONFIG[camel];
    };

    if (!input || typeof input !== 'object' || Array.isArray(input)) {
        if (strict) {
            return { ok: false, error: 'INVALID_AVATAR_OPTION', field: 'body' };
        }
        return {
            robeColor: resolveFallback('robeColor'),
            hairStyle: resolveFallback('hairStyle'),
            hairColor: resolveFallback('hairColor'),
            skinTone: resolveFallback('skinTone'),
            accessory: resolveFallback('accessory')
        };
    }

    if (strict) {
        const keys = Object.keys(input);
        for (let i = 0; i < keys.length; i += 1) {
            const key = keys[i];
            if (!activeAllowedKeys.has(key)) {
                return { ok: false, error: 'INVALID_AVATAR_OPTION', field: key };
            }
        }
    }

    const result = {};
    for (let i = 0; i < AVATAR_FIELD_SPECS.length; i += 1) {
        const { camel, snake } = AVATAR_FIELD_SPECS[i];
        const hasCamel = Object.prototype.hasOwnProperty.call(input, camel);
        const hasSnake = snake !== camel && Object.prototype.hasOwnProperty.call(input, snake);
        const allowed = activeAllowedSets[camel];

        if (strict) {
            if (hasCamel && hasSnake && input[camel] !== input[snake]) {
                return { ok: false, error: 'INVALID_AVATAR_OPTION', field: camel };
            }
            if (hasCamel || hasSnake) {
                const rawVal = hasCamel ? input[camel] : input[snake];
                if (typeof rawVal !== 'string' || !allowed.has(rawVal)) {
                    return { ok: false, error: 'INVALID_AVATAR_OPTION', field: camel };
                }
                result[camel] = rawVal;
            } else {
                result[camel] = resolveFallback(camel);
            }
        } else {
            const rawVal = hasCamel ? input[camel] : (hasSnake ? input[snake] : undefined);
            result[camel] = typeof rawVal === 'string' && allowed.has(rawVal)
                ? rawVal
                : resolveFallback(camel);
        }
    }

    if (strict && allowExtended) {
        const baseExtras = sanitizeAvatarExtras(options && options.baseExtras);
        const extrasOut = { ...baseExtras, pinnedBadges: [...baseExtras.pinnedBadges] };

        if (Object.prototype.hasOwnProperty.call(input, 'headwear')) {
            if (typeof input.headwear !== 'string' || !AVATAR_EXTENDED_ALLOWED_SETS.headwear.has(input.headwear)) {
                return { ok: false, error: 'INVALID_AVATAR_OPTION', field: 'headwear' };
            }
            extrasOut.headwear = input.headwear;
        }

        const hasBgCamel = Object.prototype.hasOwnProperty.call(input, 'backGear');
        const hasBgSnake = Object.prototype.hasOwnProperty.call(input, 'back_gear');
        if (hasBgCamel && hasBgSnake && input.backGear !== input.back_gear) {
            return { ok: false, error: 'INVALID_AVATAR_OPTION', field: 'backGear' };
        }
        if (hasBgCamel || hasBgSnake) {
            const rawBg = hasBgCamel ? input.backGear : input.back_gear;
            if (typeof rawBg !== 'string' || !AVATAR_EXTENDED_ALLOWED_SETS.backGear.has(rawBg)) {
                return { ok: false, error: 'INVALID_AVATAR_OPTION', field: 'backGear' };
            }
            extrasOut.backGear = rawBg;
        }

        if (Object.prototype.hasOwnProperty.call(input, 'aura')) {
            if (typeof input.aura !== 'string' || !AVATAR_EXTENDED_ALLOWED_SETS.aura.has(input.aura)) {
                return { ok: false, error: 'INVALID_AVATAR_OPTION', field: 'aura' };
            }
            extrasOut.aura = input.aura;
        }

        const hasPbCamel = Object.prototype.hasOwnProperty.call(input, 'pinnedBadges');
        const hasPbSnake = Object.prototype.hasOwnProperty.call(input, 'pinned_badges');
        if (hasPbCamel || hasPbSnake) {
            const rawPb = hasPbCamel ? input.pinnedBadges : input.pinned_badges;
            if (!Array.isArray(rawPb) || rawPb.length > 3) {
                return { ok: false, error: 'INVALID_AVATAR_OPTION', field: 'pinnedBadges' };
            }
            const seen = new Set();
            const cleanPb = [];
            for (let i = 0; i < rawPb.length; i += 1) {
                if (typeof rawPb[i] !== 'string') {
                    return { ok: false, error: 'INVALID_AVATAR_OPTION', field: 'pinnedBadges' };
                }
                const slug = rawPb[i].trim().toLowerCase();
                if (!slug || !/^[a-z0-9-]+$/.test(slug) || slug.length > 48) {
                    return { ok: false, error: 'INVALID_AVATAR_OPTION', field: 'pinnedBadges' };
                }
                if (!seen.has(slug)) {
                    seen.add(slug);
                    cleanPb.push(slug);
                }
            }
            extrasOut.pinnedBadges = cleanPb;
        }

        const hasHbCamel = Object.prototype.hasOwnProperty.call(input, 'hideBadges');
        const hasHbSnake = Object.prototype.hasOwnProperty.call(input, 'hide_badges');
        if (hasHbCamel || hasHbSnake) {
            const rawHb = hasHbCamel ? input.hideBadges : input.hide_badges;
            if (typeof rawHb !== 'boolean' && rawHb !== 0 && rawHb !== 1) {
                return { ok: false, error: 'INVALID_AVATAR_OPTION', field: 'hideBadges' };
            }
            extrasOut.hideBadges = Boolean(rawHb);
        }

        const hasRpCamel = Object.prototype.hasOwnProperty.call(input, 'roomPrivacy');
        const hasRpSnake = Object.prototype.hasOwnProperty.call(input, 'room_privacy');
        if (hasRpCamel || hasRpSnake) {
            const rawRp = hasRpCamel ? input.roomPrivacy : input.room_privacy;
            if (typeof rawRp !== 'string' || !['private', 'community'].includes(rawRp)) {
                return { ok: false, error: 'INVALID_AVATAR_OPTION', field: 'roomPrivacy' };
            }
            extrasOut.roomPrivacy = rawRp;
        }

        const hasHrCamel = Object.prototype.hasOwnProperty.call(input, 'hiddenRegaliaIds');
        const hasHrSnake = Object.prototype.hasOwnProperty.call(input, 'hidden_regalia_ids');
        if (hasHrCamel || hasHrSnake) {
            const rawHr = hasHrCamel ? input.hiddenRegaliaIds : input.hidden_regalia_ids;
            if (!Array.isArray(rawHr) || rawHr.length > AVATAR_REGALIA_IDS.length) {
                return { ok: false, error: 'INVALID_AVATAR_OPTION', field: 'hiddenRegaliaIds' };
            }
            const seenHr = new Set();
            const cleanHr = [];
            for (let i = 0; i < rawHr.length; i += 1) {
                if (typeof rawHr[i] !== 'string') {
                    return { ok: false, error: 'INVALID_AVATAR_OPTION', field: 'hiddenRegaliaIds' };
                }
                const rid = rawHr[i].trim().toLowerCase();
                if (!rid || !AVATAR_REGALIA_ID_SET.has(rid)) {
                    return { ok: false, error: 'INVALID_AVATAR_OPTION', field: 'hiddenRegaliaIds' };
                }
                if (!seenHr.has(rid)) {
                    seenHr.add(rid);
                    cleanHr.push(rid);
                }
            }
            extrasOut.hiddenRegaliaIds = cleanHr;
        }

        return { ok: true, config: result, extras: extrasOut };
    }

    if (strict) {
        return { ok: true, config: result };
    }
    return result;
}

function computeMaxPlausibleHoopsScore(shotsMade, maxStreak) {
    const made = Math.max(0, Math.min(SPORTS_SHOTS_PER_ROUND, Math.floor(Number(shotsMade) || 0)));
    const streak = Math.max(0, Math.min(made, Math.floor(Number(maxStreak) || 0)));
    if (made === 0) return 0;
    const baseAndSwishMax = made * (SPORTS_BASE_POINTS_PER_MAKE + SPORTS_SWISH_BONUS_MAX_PER_MAKE);
    const maxStreakBonus = streak >= 2 ? Math.max(0, made - 1) * SPORTS_STREAK_BONUS_STEP : 0;
    return baseAndSwishMax + maxStreakBonus;
}

function computeMinPlausibleHoopsScore(shotsMade) {
    const made = Math.max(0, Math.min(SPORTS_SHOTS_PER_ROUND, Math.floor(Number(shotsMade) || 0)));
    return made * SPORTS_BASE_POINTS_PER_MAKE;
}

const PLACE_DISTRICT_TYPES = Object.freeze(new Set([
    'home',
    'alpha_pier',
    'alpha_day',
    'gig_plaza',
    'fire_circle',
    'hangout_cove',
    'ministry_harbor',
    'outreach_lighthouse',
    'custom'
]));

const PLACE_PORTAL_TARGETS = Object.freeze(new Set([
    'events',
    'groups',
    'ministries',
    'alpha_journey',
    'alpha_day',
    'fog_equip',
    'external_log',
    'rescue',
    'sanctuary'
]));

const DEFAULT_KOINONIA_PLACES = Object.freeze([
    {
        slug: 'home_sanctuary',
        name: 'Burning Bush · Home',
        district_type: 'home',
        icon: '🔥',
        description: 'The sacred heart of your Living Community Island — centered on the Burning Bush and circular online campfire seating, reflecting your 7-Phase Growth Milestone, daily tending streak, and 10 Alpha Youth Relics ring.',
        unlock_hint: 'Tend the Burning Bush daily, gather around the online campfire circle, explore Alpha Youth sessions, and walk with your community to watch your home sanctuary shine.',
        portal_target: 'sanctuary',
        map_x: 0,
        map_z: 0,
        accent_color: '#EA580C',
        sort_order: 1
    },
    {
        slug: 'alpha_youth_pier',
        name: 'Alpha Youth Pier (10 Sessions)',
        district_type: 'alpha_pier',
        icon: '🧭',
        description: 'A glowing harbor pier gathering all 10 Alpha Youth Companion story chapters and conversation questions along one welcoming boardwalk.',
        unlock_hint: 'Play any Before-Session or After-Session 3D chapter to light pier lanterns and unlock all 10 Sanctuary Relics.',
        portal_target: 'alpha_journey',
        map_x: -14.5,
        map_z: -11.5,
        accent_color: '#D97706',
        sort_order: 2
    },
    {
        slug: 'alpha_youth_day',
        name: 'Alpha Youth Day Amphitheater',
        district_type: 'alpha_day',
        icon: '🕊️',
        description: 'A radiant open-air amphitheater spotlighting Sessions 6 & 7 (Alpha Youth Day) with soaring golden skybeams when unlocked.',
        unlock_hint: 'Complete Alpha Youth Session 6 (Winds of Fruits) or Session 7 (Ask, Search, Knock) to awaken the amphitheater skybeams.',
        portal_target: 'alpha_day',
        map_x: 0,
        map_z: -15.5,
        accent_color: '#F59E0B',
        sort_order: 3
    },
    {
        slug: 'saturday_gig_plaza',
        name: 'FOG Center · Saturday GiG Plaza',
        district_type: 'gig_plaza',
        icon: '🔥',
        description: 'Our lively gathering plaza that glows gold when you pre-register for upcoming gatherings and blooms with garlands as you attend.',
        unlock_hint: 'Pre-register ahead of time for upcoming Saturday GiG gatherings to raise your golden Early Bird Seal pennant and deepen plaza lushness.',
        portal_target: 'events',
        map_x: 13.5,
        map_z: -4.5,
        accent_color: '#EA580C',
        sort_order: 4
    },
    {
        slug: 'fire_circle_ridge',
        name: 'Fire Circle Ridge & Campfire Grove',
        district_type: 'fire_circle',
        icon: '⭕',
        description: 'A warm permanent hearth honoring fixed Fire Circle belonging, bordered by calm shoreline Commemorative Memory Ember Stones for completed Campfires.',
        unlock_hint: 'Join a Fire Circle whenever your season allows to ignite your permanent hearth; completed Campfires gently rest as Memory Stones.',
        portal_target: 'groups',
        map_x: 11.5,
        map_z: 10.5,
        accent_color: '#C2410C',
        sort_order: 5
    },
    {
        slug: 'youth_hangout_cove',
        name: 'Youth Hangout Cove',
        district_type: 'hangout_cove',
        icon: '🎸',
        description: 'A cozy coastal pier draped in warm string lights with acoustic props and lakeside seating reflecting fellowship hangouts and jam-outs.',
        unlock_hint: 'Join fellowship hangouts, acoustic jam-outs, sports fests, or community nights to brighten the cove string lights and acoustic pier.',
        portal_target: 'events',
        map_x: -12.5,
        map_z: 12.5,
        accent_color: '#0D9488',
        sort_order: 6
    },
    {
        slug: 'ministry_harbor',
        name: 'Ministry & Service Harbor',
        district_type: 'ministry_harbor',
        icon: '⚓',
        description: 'An optional calling harbor celebrating ministry membership (Seraphs, JOY, Levites, Creative Arts, Lighthouse, Watchtower, Genesis, Shepherds) and event crew committees.',
        unlock_hint: 'Serving in a ministry or event crew committee (Host, Facilitator, Welcoming & Hospitality, Food, Worship, Tech) is always an optional calling that adds 3D harbor booths and props.',
        portal_target: 'ministries',
        map_x: -14.5,
        map_z: 0.5,
        accent_color: '#0284C7',
        sort_order: 7
    },
    {
        slug: 'outreach_lighthouse',
        name: 'Outreach Lighthouse',
        district_type: 'outreach_lighthouse',
        icon: '🌊',
        description: 'A coastal islet lighthouse connected by a wooden bridge that sweeps radiant ocean beams for multi-site outreach and logged external gatherings such as National Youth Congress.',
        unlock_hint: 'Join a parish, school, or multi-site outreach or log an external gathering or service activity to ignite the lighthouse ocean beams.',
        portal_target: 'external_log',
        map_x: 18.5,
        map_z: -15.5,
        accent_color: '#0EA5E9',
        sort_order: 8
    },
    {
        slug: 'sports-fest-grounds',
        name: 'Sports Fest Grounds',
        district_type: 'custom',
        icon: '🏀',
        description: 'An outdoor community basketball court and Sports Fest pavilion celebrating fun, fellowship, friendly 10-shot Free-Throw Hoops matches, and real-life FOG Sports Fest gatherings.',
        unlock_hint: 'Play a 10-shot round of Free-Throw Hoops, invite a friend to a safe friendly match, or attend a real-life FOG Sports Fest to earn a richer Real-Life Activity Bonus.',
        portal_target: 'events',
        map_x: -2.0,
        map_z: 13.2,
        accent_color: '#F97316',
        sort_order: 9,
        event_keywords: 'sports,sports fest,basketball,volleyball,pickleball,badminton,tournament,athletics'
    },
    {
        slug: 'torchbearer-town',
        name: "Torchbearer Town — Torchbearer's Time",
        district_type: 'custom',
        icon: '🔥',
        description: "A sunlit coastal extension island across the eastern footbridge celebrating Torchbearer's Time — joyful youth rallies, worship nights, genuine friendships, and welcoming gatherings for newcomers.",
        unlock_hint: "Walk across the eastern footbridge to watch the gathering explainer, browse real memories, and pre-register for upcoming Torchbearer's Time events.",
        portal_target: 'events',
        map_x: 24.0,
        map_z: 4.0,
        accent_color: '#F59E0B',
        sort_order: 10,
        event_keywords: "torchbearer,torchbearers,torchbearer's time,youth rally,worship night"
    }
]);

const DEFAULT_PLACE_EVENT_KEYWORDS = Object.freeze({
    'torchbearer-town': "torchbearer,torchbearers,torchbearer's time,youth rally,worship night",
    saturday_gig_plaza: 'gig,saturday gig,god is good,gathering,fellowship',
    fire_circle_ridge: 'fire circle,small group,cell,discipleship',
    youth_hangout_cove: 'hangout,jam out,jam outs,campfire,acoustic,game night',
    ministry_harbor: 'ministry,rehearsal,soundcheck,crew,setup,volunteer,dry run,serve',
    outreach_lighthouse: 'outreach,parish,school,barrio,mission,campus',
    'sports-fest-grounds': 'sports,sports fest,basketball,volleyball,pickleball,badminton,tournament,athletics',
    alpha_youth_pier: 'alpha,alpha youth,alpha day,alpha mini',
    alpha_youth_day: 'alpha,alpha youth,alpha day,alpha mini'
});

const DEFAULT_KOINONIA_ACTIVITY_CATEGORIES = Object.freeze([
    {
        slug: 'saturday_gig',
        name: 'Saturday GiG / Weekly Gathering',
        group_key: 'gathering',
        icon: '🔥',
        is_external: 0,
        sort_order: 1
    },
    {
        slug: 'alpha_youth',
        name: 'Alpha Youth Series & Day',
        group_key: 'formation',
        icon: '🧭',
        is_external: 0,
        sort_order: 2
    },
    {
        slug: 'fire_circle',
        name: 'Fire Circle Small Group',
        group_key: 'fellowship',
        icon: '⭕',
        is_external: 0,
        sort_order: 3
    },
    {
        slug: 'campfire',
        name: 'Campfire / Youth Hangout / Jam Out',
        group_key: 'fellowship',
        icon: '🏕️',
        is_external: 0,
        sort_order: 4
    },
    {
        slug: 'leadership_training',
        name: 'Leadership Training & Core Formation',
        group_key: 'formation',
        icon: '🛡️',
        is_external: 0,
        sort_order: 5
    },
    {
        slug: 'facilitator_training',
        name: 'Facilitators Training / FOG Equip',
        group_key: 'formation',
        icon: '🎓',
        is_external: 0,
        sort_order: 6
    },
    {
        slug: 'sports_fest',
        name: 'Sports Fest / Fit Quest',
        group_key: 'fellowship',
        icon: '🏅',
        is_external: 0,
        sort_order: 7
    },
    {
        slug: 'retreat_camp',
        name: 'Youth Camp / Retreat / Recollection',
        group_key: 'formation',
        icon: '⛰️',
        is_external: 0,
        sort_order: 8
    },
    {
        slug: 'worship_prayer',
        name: 'Worship Night / Prayer Vigil',
        group_key: 'gathering',
        icon: '🎵',
        is_external: 0,
        sort_order: 9
    },
    {
        slug: 'outreach_mission',
        name: 'Parish / School / Community Outreach',
        group_key: 'service',
        icon: '🌊',
        is_external: 0,
        sort_order: 10
    },
    {
        slug: 'charity_service',
        name: 'Mercy & Community Service Drive',
        group_key: 'service',
        icon: '🤝',
        is_external: 0,
        sort_order: 11
    },
    {
        slug: 'external_gathering',
        name: 'External Gathering & Service (e.g. National Youth Congress, Partner Community)',
        group_key: 'external',
        icon: '🌍',
        is_external: 1,
        sort_order: 12
    }
]);

function dbRun(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            return resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function isManilaWeekend(nowDate = new Date()) {
    try {
        const weekday = new Intl.DateTimeFormat('en-US', {
            timeZone: 'Asia/Manila',
            weekday: 'short'
        }).format(nowDate);
        return weekday === 'Sat' || weekday === 'Sun';
    } catch (_err) {
        const day = nowDate.getUTCDay();
        return day === 0 || day === 6;
    }
}

function clampInt(value, min, max, fallback) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(min, Math.min(max, Math.floor(num)));
}

function computeScreenTimeState(settingsRow, usedSeconds, options = {}) {
    const nowDate = options.nowDate instanceof Date ? options.nowDate : new Date();
    const nowMs = nowDate.getTime();
    const playDate = options.playDate || getManilaDateKey(nowDate);
    const isWeekend = typeof options.isWeekend === 'boolean'
        ? options.isWeekend
        : isManilaWeekend(nowDate);

    const enabled = settingsRow && settingsRow.enabled !== undefined
        ? Boolean(Number(settingsRow.enabled))
        : true;
    const publicTimeLimitEnabled = settingsRow && settingsRow.public_time_limit_enabled !== undefined
        ? Boolean(Number(settingsRow.public_time_limit_enabled))
        : false;
    const guestModeEnabled = settingsRow && settingsRow.guest_mode_enabled !== undefined
        ? Boolean(Number(settingsRow.guest_mode_enabled))
        : true;
    const weekdayLimitMin = clampInt(
        settingsRow && settingsRow.weekday_limit_min,
        SCREENTIME_MIN_LIMIT,
        SCREENTIME_MAX_LIMIT,
        SCREENTIME_DEFAULT_WEEKDAY_MIN
    );
    const weekendLimitMin = clampInt(
        settingsRow && settingsRow.weekend_limit_min,
        SCREENTIME_MIN_LIMIT,
        SCREENTIME_MAX_LIMIT,
        SCREENTIME_DEFAULT_WEEKEND_MIN
    );
    const specialBoostMin = clampInt(
        settingsRow && settingsRow.special_boost_min,
        0,
        SCREENTIME_MAX_BOOST_MIN,
        0
    );
    const specialBoostLabel = String((settingsRow && settingsRow.special_boost_label) || '').trim().slice(0, 80);
    const specialBoostUntil = settingsRow && settingsRow.special_boost_until
        ? String(settingsRow.special_boost_until).trim()
        : null;
    const rawScheduleMode = String((settingsRow && settingsRow.schedule_mode) || 'daily').trim();
    const scheduleMode = SCREENTIME_ALLOWED_MODES.has(rawScheduleMode) ? rawScheduleMode : 'daily';
    const rawSquadChatMode = String((settingsRow && settingsRow.squad_chat_mode) || 'off').trim().toLowerCase();
    const squadChatMode = SQUAD_CHAT_ALLOWED_MODES.has(rawSquadChatMode) ? rawSquadChatMode : 'off';
    const squadChatMinEvents = clampInt(
        settingsRow && settingsRow.squad_chat_min_events,
        SQUAD_CHAT_MIN_EVENTS_MIN,
        SQUAD_CHAT_MIN_EVENTS_MAX,
        1
    );
    const allowHideBadges = settingsRow && settingsRow.allow_hide_badges !== undefined
        ? Boolean(Number(settingsRow.allow_hide_badges))
        : false;

    // Special occasion boost is automatically ignored once expired
    let activeBoostMin = 0;
    let activeBoostLabel = '';
    if (specialBoostMin > 0) {
        if (!specialBoostUntil) {
            activeBoostMin = specialBoostMin;
            activeBoostLabel = specialBoostLabel || 'Special Event Boost';
        } else {
            const untilMs = Date.parse(specialBoostUntil);
            if (Number.isFinite(untilMs) && untilMs > nowMs) {
                activeBoostMin = specialBoostMin;
                activeBoostLabel = specialBoostLabel || 'Special Event Boost';
            }
        }
    }

    const baseLimitMin = isWeekend ? weekendLimitMin : weekdayLimitMin;
    const effectiveLimitMin = baseLimitMin + activeBoostMin;
    const effectiveLimitSeconds = effectiveLimitMin * 60;
    const used = Math.max(0, Math.floor(Number(usedSeconds) || 0));
    const isPublicMode = Boolean(options.isPublicMode);
    const limitActive = isPublicMode ? Boolean(enabled && publicTimeLimitEnabled) : enabled;
    const remainingSeconds = limitActive ? Math.max(0, effectiveLimitSeconds - used) : effectiveLimitSeconds;
    const isRestMode = Boolean(limitActive && used >= effectiveLimitSeconds);

    return {
        enabled,
        publicTimeLimitEnabled,
        public_time_limit_enabled: publicTimeLimitEnabled ? 1 : 0,
        guestModeEnabled,
        guest_mode_enabled: guestModeEnabled ? 1 : 0,
        unlimitedBeta: Boolean(!publicTimeLimitEnabled),
        playDate,
        isWeekend,
        weekdayLimitMin,
        weekendLimitMin,
        baseLimitMin,
        specialBoostMin,
        specialBoostLabel,
        specialBoostUntil,
        activeBoostMin,
        activeBoostLabel,
        effectiveLimitMin,
        usedSeconds: used,
        remainingSeconds,
        remainingMinutes: Math.ceil(remainingSeconds / 60),
        isRestMode,
        scheduleMode,
        squadChatMode,
        squad_chat_mode: squadChatMode,
        squadChatMinEvents,
        squad_chat_min_events: squadChatMinEvents,
        allowHideBadges,
        allow_hide_badges: allowHideBadges ? 1 : 0,
        canManageSettings: Boolean(options.canManageSettings)
    };
}

async function initKoinoniaSchema(db, options = {}) {
    if (!db || typeof db.run !== 'function') {
        throw new TypeError('A valid SQLite database instance is required for initKoinoniaSchema.');
    }

    const nowTs = typeof options.getManilaTime === 'function'
        ? options.getManilaTime()
        : getManilaTimestamp();

    // 1. Dynamic Leader-Configurable Screen-Time Guardrails (singleton id = 1)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_screentime_settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
            weekday_limit_min INTEGER NOT NULL DEFAULT 60 CHECK (weekday_limit_min >= 10 AND weekday_limit_min <= 180),
            weekend_limit_min INTEGER NOT NULL DEFAULT 75 CHECK (weekend_limit_min >= 10 AND weekend_limit_min <= 180),
            special_boost_min INTEGER NOT NULL DEFAULT 0 CHECK (special_boost_min >= 0 AND special_boost_min <= 120),
            special_boost_label TEXT DEFAULT '',
            special_boost_until TEXT,
            schedule_mode TEXT NOT NULL DEFAULT 'daily' CHECK (schedule_mode IN ('daily', '6h_window')),
            updated_by INTEGER,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`
    );

    await dbRun(
        db,
        `INSERT OR IGNORE INTO koinonia_screentime_settings (
            id, enabled, weekday_limit_min, weekend_limit_min,
            special_boost_min, special_boost_label, special_boost_until,
            schedule_mode, updated_by, updated_at
        ) VALUES (1, 1, 60, 75, 0, '', NULL, 'daily', NULL, ?)`,
        [nowTs]
    );

    // v187 additive columns on koinonia_screentime_settings (guarded by PRAGMA table_info)
    const stColumns = await new Promise((resolve, reject) => {
        db.all(`PRAGMA table_info(koinonia_screentime_settings)`, [], (err, rows) => {
            if (err) return reject(err);
            resolve(new Set((rows || []).map((r) => String(r && r.name ? r.name : ''))));
        });
    });
    if (!stColumns.has('public_time_limit_enabled')) {
        await dbRun(
            db,
            `ALTER TABLE koinonia_screentime_settings
             ADD COLUMN public_time_limit_enabled INTEGER NOT NULL DEFAULT 0`
        );
    }
    if (!stColumns.has('guest_mode_enabled')) {
        await dbRun(
            db,
            `ALTER TABLE koinonia_screentime_settings
             ADD COLUMN guest_mode_enabled INTEGER NOT NULL DEFAULT 1`
        );
    }
    if (!stColumns.has('feature_flags_json')) {
        await dbRun(
            db,
            `ALTER TABLE koinonia_screentime_settings
             ADD COLUMN feature_flags_json TEXT NOT NULL DEFAULT '{}'`
        );
    }
    if (!stColumns.has('koinonia_access_mode')) {
        await dbRun(
            db,
            `ALTER TABLE koinonia_screentime_settings
             ADD COLUMN koinonia_access_mode TEXT NOT NULL DEFAULT 'open'`
        );
    }
    // v233 additive columns on koinonia_screentime_settings (ZERO new tables — exact 31 koinonia_* tables preserved)
    if (!stColumns.has('squad_chat_mode')) {
        await dbRun(
            db,
            `ALTER TABLE koinonia_screentime_settings
             ADD COLUMN squad_chat_mode TEXT NOT NULL DEFAULT 'off' CHECK (squad_chat_mode IN ('off', 'adults_only', 'verified_all'))`
        );
    }
    if (!stColumns.has('squad_chat_min_events')) {
        await dbRun(
            db,
            `ALTER TABLE koinonia_screentime_settings
             ADD COLUMN squad_chat_min_events INTEGER NOT NULL DEFAULT 1 CHECK (squad_chat_min_events BETWEEN 1 AND 10)`
        );
    }
    // v235 additive column on koinonia_screentime_settings (ZERO new tables — exact 31 koinonia_* tables preserved)
    if (!stColumns.has('allow_hide_badges')) {
        await dbRun(
            db,
            `ALTER TABLE koinonia_screentime_settings
             ADD COLUMN allow_hide_badges INTEGER NOT NULL DEFAULT 0 CHECK (allow_hide_badges IN (0, 1))`
        );
    }

    // 2. Daily Playtime Ledger (Asia/Manila date-keyed per member)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_daily_playtime (
            youth_id INTEGER NOT NULL,
            play_date TEXT NOT NULL,
            active_seconds INTEGER NOT NULL DEFAULT 0,
            last_heartbeat_at TEXT,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (youth_id, play_date),
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_daily_playtime_date
         ON koinonia_daily_playtime (play_date)`
    );

    // 3. Dynamic 12-Category Community Activity Registry
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_activity_categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            slug TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            group_key TEXT NOT NULL CHECK (group_key IN ('gathering', 'formation', 'fellowship', 'service', 'external')),
            icon TEXT NOT NULL,
            is_external INTEGER NOT NULL DEFAULT 0 CHECK (is_external IN (0, 1)),
            is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_by INTEGER,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_activity_categories_active
         ON koinonia_activity_categories (is_active, sort_order, id)`
    );

    for (let i = 0; i < DEFAULT_KOINONIA_ACTIVITY_CATEGORIES.length; i += 1) {
        const cat = DEFAULT_KOINONIA_ACTIVITY_CATEGORIES[i];
        await dbRun(
            db,
            `INSERT OR IGNORE INTO koinonia_activity_categories (
                slug, name, group_key, icon, is_external, is_active, sort_order, created_by, created_at
            ) VALUES (?, ?, ?, ?, ?, 1, ?, NULL, ?)`,
            [cat.slug, cat.name, cat.group_key, cat.icon, cat.is_external, cat.sort_order, nowTs]
        );
    }

    // 4. External Activities & Inter-Community Service Log
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_external_activities (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            youth_id INTEGER NOT NULL,
            category_slug TEXT NOT NULL,
            title TEXT NOT NULL,
            organization TEXT NOT NULL,
            activity_date TEXT NOT NULL,
            participation_role TEXT NOT NULL DEFAULT 'attended' CHECK (participation_role IN ('attended', 'served')),
            note TEXT,
            verified_by INTEGER,
            verified_at TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_external_activities_youth_date
         ON koinonia_external_activities (youth_id, activity_date DESC, id DESC)`
    );

    // 5. Dynamic Open-Map 3D Archipelago Landmarks Registry (v167)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_places (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            slug TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            district_type TEXT NOT NULL CHECK (district_type IN (
                'home', 'alpha_pier', 'alpha_day', 'gig_plaza', 'fire_circle',
                'hangout_cove', 'ministry_harbor', 'outreach_lighthouse', 'custom'
            )),
            icon TEXT NOT NULL,
            description TEXT NOT NULL,
            unlock_hint TEXT NOT NULL,
            portal_target TEXT NOT NULL CHECK (portal_target IN (
                'events', 'groups', 'ministries', 'alpha_journey', 'alpha_day',
                'fog_equip', 'external_log', 'rescue', 'sanctuary'
            )),
            map_x REAL NOT NULL DEFAULT 0,
            map_z REAL NOT NULL DEFAULT 0,
            accent_color TEXT DEFAULT '#EA580C',
            is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_by INTEGER,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_places_active
         ON koinonia_places (is_active, sort_order, id)`
    );

    // v241 — Additive Event Hub columns on koinonia_places (ZERO new koinonia_* tables!)
    const placeCols = await new Promise((resolve, reject) => {
        db.all(`PRAGMA table_info(koinonia_places)`, [], (err, rows) => {
            if (err) return reject(err);
            resolve(new Set((rows || []).map((r) => String(r && r.name || '').toLowerCase())));
        });
    });
    if (!placeCols.has('explainer_video_url')) {
        await dbRun(
            db,
            `ALTER TABLE koinonia_places ADD COLUMN explainer_video_url TEXT NOT NULL DEFAULT ''`
        );
    }
    if (!placeCols.has('event_keywords')) {
        await dbRun(
            db,
            `ALTER TABLE koinonia_places ADD COLUMN event_keywords TEXT NOT NULL DEFAULT ''`
        );
    }

    for (let i = 0; i < DEFAULT_KOINONIA_PLACES.length; i += 1) {
        const place = DEFAULT_KOINONIA_PLACES[i];
        const defaultKw = String(place.event_keywords || DEFAULT_PLACE_EVENT_KEYWORDS[place.slug] || '');
        await dbRun(
            db,
            `INSERT OR IGNORE INTO koinonia_places (
                slug, name, district_type, icon, description, unlock_hint,
                portal_target, map_x, map_z, accent_color, is_active, sort_order,
                explainer_video_url, event_keywords, created_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, '', ?, NULL, ?)`,
            [
                place.slug,
                place.name,
                place.district_type,
                place.icon,
                place.description,
                place.unlock_hint,
                place.portal_target,
                place.map_x,
                place.map_z,
                place.accent_color,
                place.sort_order,
                defaultKw,
                nowTs
            ]
        );
        if (defaultKw) {
            await dbRun(
                db,
                `UPDATE koinonia_places
                 SET event_keywords = ?
                 WHERE slug = ? AND COALESCE(TRIM(event_keywords), '') = ''`,
                [defaultKw, place.slug]
            );
        }
    }

    // Upgrade legacy default home_sanctuary label to v169 Burning Bush · Home (preserving custom admin renames)
    const defaultHome = DEFAULT_KOINONIA_PLACES[0];
    if (defaultHome && defaultHome.slug === 'home_sanctuary') {
        await dbRun(
            db,
            `UPDATE koinonia_places
             SET name = ?, icon = ?, description = ?, unlock_hint = ?
             WHERE slug = 'home_sanctuary' AND name = 'My Home & Living Tree' AND created_by IS NULL`,
            [
                defaultHome.name,
                defaultHome.icon,
                defaultHome.description,
                defaultHome.unlock_hint
            ]
        );
    }

    // 6. Matthew 6 Privacy & Humility Preferences (v168)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_preferences (
            youth_id INTEGER PRIMARY KEY,
            incognito_mode INTEGER NOT NULL DEFAULT 0 CHECK (incognito_mode IN (0, 1)),
            share_first_name_only INTEGER NOT NULL DEFAULT 1 CHECK (share_first_name_only IN (0, 1)),
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE
        )`
    );

    const prefColumns = await new Promise((resolve, reject) => {
        db.all(`PRAGMA table_info(koinonia_preferences)`, [], (err, rows) => {
            if (err) return reject(err);
            resolve(new Set((rows || []).map((r) => String(r && r.name ? r.name : ''))));
        });
    });
    if (!prefColumns.has('public_badges_json')) {
        await dbRun(
            db,
            `ALTER TABLE koinonia_preferences
             ADD COLUMN public_badges_json TEXT NOT NULL DEFAULT '[]'`
        );
    }
    if (!prefColumns.has('koinonia_alias')) {
        await dbRun(
            db,
            `ALTER TABLE koinonia_preferences
             ADD COLUMN koinonia_alias TEXT DEFAULT NULL`
        );
    }
    if (!prefColumns.has('alias_locked_until')) {
        await dbRun(
            db,
            `ALTER TABLE koinonia_preferences
             ADD COLUMN alias_locked_until TEXT DEFAULT NULL`
        );
    }

    // 7. Youth-Safe Structured Preset Fellowship Cheers (v168 — ZERO free-text columns)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_preset_cheers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            from_youth_id INTEGER NOT NULL,
            to_youth_id INTEGER NOT NULL,
            cheer_date TEXT NOT NULL,
            reaction_code TEXT NOT NULL,
            preset_key TEXT NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (from_youth_id) REFERENCES youth(id) ON DELETE CASCADE,
            FOREIGN KEY (to_youth_id) REFERENCES youth(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_preset_cheers_to_date
         ON koinonia_preset_cheers (to_youth_id, cheer_date, id DESC)`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_preset_cheers_from_date
         ON koinonia_preset_cheers (from_youth_id, cheer_date)`
    );

    // 8. Sports Fest Grounds — Async Turn-Based Friend Challenges (v171 — ZERO Free Text, Whitelisted Phrases ONLY)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_sports_challenges (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            game_slug TEXT NOT NULL DEFAULT 'free-throw-hoops',
            challenger_id INTEGER NOT NULL,
            opponent_id INTEGER NOT NULL,
            challenger_score INTEGER NOT NULL DEFAULT 0 CHECK (challenger_score >= 0),
            challenger_shots_made INTEGER NOT NULL DEFAULT 0 CHECK (challenger_shots_made >= 0 AND challenger_shots_made <= 10),
            opponent_score INTEGER,
            opponent_shots_made INTEGER,
            preset_phrase TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'completed', 'declined')),
            winner_id INTEGER,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            completed_at TEXT,
            FOREIGN KEY (challenger_id) REFERENCES youth(id) ON DELETE CASCADE,
            FOREIGN KEY (opponent_id) REFERENCES youth(id) ON DELETE CASCADE,
            FOREIGN KEY (winner_id) REFERENCES youth(id) ON DELETE SET NULL
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_sports_challenges_opponent
         ON koinonia_sports_challenges (opponent_id, status, id DESC)`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_sports_challenges_challenger
         ON koinonia_sports_challenges (challenger_id, status, id DESC)`
    );

    // 9. Sports Fest Grounds — Verified Mini-Game Scores Ledger (v171 — Strictly Additive, ZERO PII)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_sports_scores (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            youth_id INTEGER NOT NULL,
            game_slug TEXT NOT NULL DEFAULT 'free-throw-hoops',
            mode TEXT NOT NULL DEFAULT 'solo' CHECK (mode IN ('solo', 'challenge')),
            score INTEGER NOT NULL DEFAULT 0 CHECK (score >= 0),
            shots_made INTEGER NOT NULL DEFAULT 0 CHECK (shots_made >= 0 AND shots_made <= 10),
            shots_total INTEGER NOT NULL DEFAULT 10 CHECK (shots_total = 10),
            max_streak INTEGER NOT NULL DEFAULT 0 CHECK (max_streak >= 0 AND max_streak <= 10),
            challenge_id INTEGER,
            play_date TEXT NOT NULL DEFAULT '',
            sparks_awarded INTEGER NOT NULL DEFAULT 0,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE,
            FOREIGN KEY (challenge_id) REFERENCES koinonia_sports_challenges(id) ON DELETE SET NULL
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_sports_scores_youth_game
         ON koinonia_sports_scores (youth_id, game_slug, score DESC, id DESC)`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_sports_scores_youth_date
         ON koinonia_sports_scores (youth_id, play_date)`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_sports_scores_game_score
         ON koinonia_sports_scores (game_slug, score DESC)`
    );

    // 10. Koinonia Avatar Customization (v172 — Whitelisted Enums ONLY, ZERO Free Text, ZERO PII)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_avatars (
            youth_id INTEGER PRIMARY KEY,
            robe_color TEXT NOT NULL,
            hair_style TEXT NOT NULL,
            hair_color TEXT NOT NULL,
            skin_tone TEXT NOT NULL,
            accessory TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE
        )`
    );

    // v231 additive JSON columns on koinonia_avatars (guarded by PRAGMA table_info — ZERO new tables)
    const avatarColumns = await new Promise((resolve, reject) => {
        db.all(`PRAGMA table_info(koinonia_avatars)`, [], (err, rows) => {
            if (err) return reject(err);
            resolve(new Set((rows || []).map((r) => String(r && r.name ? r.name : ''))));
        });
    });
    if (!avatarColumns.has('extras_json')) {
        await dbRun(
            db,
            `ALTER TABLE koinonia_avatars
             ADD COLUMN extras_json TEXT NOT NULL DEFAULT '{}'`
        );
    }
    if (!avatarColumns.has('claims_json')) {
        await dbRun(
            db,
            `ALTER TABLE koinonia_avatars
             ADD COLUMN claims_json TEXT NOT NULL DEFAULT '[]'`
        );
    }
    if (!avatarColumns.has('room_frames_json')) {
        await dbRun(
            db,
            `ALTER TABLE koinonia_avatars
             ADD COLUMN room_frames_json TEXT NOT NULL DEFAULT '{}'`
        );
    }
    if (!avatarColumns.has('grace_report_seen_at')) {
        await dbRun(
            db,
            `ALTER TABLE koinonia_avatars
             ADD COLUMN grace_report_seen_at TEXT DEFAULT NULL`
        );
    }
    // v235 additive column on koinonia_avatars for Daily Visit Sparks & Everyday Spark Shop (ZERO new tables)
    if (!avatarColumns.has('daily_shop_json')) {
        await dbRun(
            db,
            `ALTER TABLE koinonia_avatars
             ADD COLUMN daily_shop_json TEXT NOT NULL DEFAULT '{}'`
        );
    }

    // 11. Koinonia Story Rescue Progress & Stamps (v174 — Strictly Additive, ZERO Free Text, ZERO PII)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_story_progress (
            youth_id INTEGER NOT NULL,
            story_slug TEXT NOT NULL,
            completions INTEGER NOT NULL DEFAULT 0,
            bronze_unlocked INTEGER NOT NULL DEFAULT 0,
            silver_unlocked INTEGER NOT NULL DEFAULT 0,
            gold_unlocked INTEGER NOT NULL DEFAULT 0,
            best_seconds INTEGER,
            last_played_at TEXT,
            PRIMARY KEY (youth_id, story_slug),
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE
        )`
    );

    // 12. Koinonia Story Rescue Daily Replay Cap Ledger (v174 — Anti-Inflation 3 Rewarded Replays/Day)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_story_runs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            youth_id INTEGER NOT NULL,
            story_slug TEXT NOT NULL,
            run_date TEXT NOT NULL,
            duration_seconds INTEGER NOT NULL,
            sprite_found INTEGER NOT NULL DEFAULT 0,
            completed_beat_count INTEGER NOT NULL DEFAULT 3,
            is_first_completion INTEGER NOT NULL DEFAULT 0,
            reward_applied INTEGER NOT NULL DEFAULT 0,
            living_water_awarded INTEGER NOT NULL DEFAULT 0,
            ember_sparks_awarded INTEGER NOT NULL DEFAULT 0,
            life_points_awarded INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_story_runs_youth_date
         ON koinonia_story_runs (youth_id, run_date, is_first_completion, reward_applied)`
    );

    // 13. Koinonia 5-Level Story Rescue Per-Level Progress & Best Score (v176 — Strictly Additive)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_story_level_progress (
            youth_id INTEGER NOT NULL,
            story_slug TEXT NOT NULL,
            level_num INTEGER NOT NULL,
            completed INTEGER NOT NULL DEFAULT 0,
            bronze_unlocked INTEGER NOT NULL DEFAULT 0,
            silver_unlocked INTEGER NOT NULL DEFAULT 0,
            gold_unlocked INTEGER NOT NULL DEFAULT 0,
            best_score INTEGER NOT NULL DEFAULT 0,
            best_seconds INTEGER,
            last_played_at TEXT,
            PRIMARY KEY (youth_id, story_slug, level_num),
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_story_level_progress_slug
         ON koinonia_story_level_progress (story_slug, youth_id, level_num)`
    );

    // 14. Koinonia 5-Level Story Rescue Checkpoints & Campaign Score (v176 — Strictly Additive)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_story_checkpoints (
            youth_id INTEGER NOT NULL,
            story_slug TEXT NOT NULL,
            current_level INTEGER NOT NULL DEFAULT 1,
            highest_unlocked_level INTEGER NOT NULL DEFAULT 1,
            campaign_score INTEGER NOT NULL DEFAULT 0,
            last_saved_seconds_left INTEGER,
            last_saved_at TEXT,
            PRIMARY KEY (youth_id, story_slug),
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_story_checkpoints_rank
         ON koinonia_story_checkpoints (story_slug, campaign_score DESC, highest_unlocked_level DESC)`
    );

    // 15. Alpha Youth Session Action-Obby Checkpoints (v182 — Strictly Additive, Whitelisted Question Keys ONLY)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_alpha_obby_checkpoints (
            youth_id INTEGER NOT NULL,
            session_number INTEGER NOT NULL,
            mode TEXT NOT NULL CHECK (mode IN ('pre', 'after')),
            act_num INTEGER NOT NULL DEFAULT 1,
            elapsed_ms INTEGER NOT NULL DEFAULT 0,
            falls_count INTEGER NOT NULL DEFAULT 0,
            sprite_found INTEGER NOT NULL DEFAULT 0,
            chosen_question_key TEXT,
            updated_at TEXT NOT NULL,
            PRIMARY KEY (youth_id, session_number, mode),
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE
        )`
    );

    // 16. Alpha Youth Session Action-Obby Time-Attack Runs & Medals (v182 — Strictly Additive, ZERO PII)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_alpha_obby_runs (
            youth_id INTEGER NOT NULL,
            session_number INTEGER NOT NULL,
            mode TEXT NOT NULL CHECK (mode IN ('pre', 'after')),
            best_ms INTEGER NOT NULL,
            best_falls INTEGER NOT NULL DEFAULT 0,
            zero_fall_cleared INTEGER NOT NULL DEFAULT 0,
            sprite_found INTEGER NOT NULL DEFAULT 0,
            medal TEXT NOT NULL DEFAULT 'bronze',
            chosen_question_key TEXT,
            completions INTEGER NOT NULL DEFAULT 1,
            last_played_at TEXT NOT NULL,
            PRIMARY KEY (youth_id, session_number, mode),
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_alpha_obby_runs_rank
         ON koinonia_alpha_obby_runs (session_number, mode, best_ms ASC, best_falls ASC)`
    );

    // 17. Alpha Youth Session Private Survey & Echo Responses (v183 — Strictly Additive, FOG-Forms Privacy)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_alpha_session_responses (
            youth_id INTEGER NOT NULL,
            session_number INTEGER NOT NULL,
            mode TEXT NOT NULL CHECK (mode IN ('pre', 'after')),
            question_id TEXT NOT NULL,
            selected_choice_key TEXT NOT NULL,
            custom_answer_text TEXT,
            updated_at TEXT NOT NULL,
            PRIMARY KEY (youth_id, session_number, mode, question_id),
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_alpha_session_responses_session_mode
         ON koinonia_alpha_session_responses (session_number, mode, question_id)`
    );

    // 18. Koinonia Public Open-World Guests (v187 — Strictly Additive, ZERO PII, 30-day rolling TTL)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_guests (
            id TEXT PRIMARY KEY,
            display_name TEXT NOT NULL,
            avatar_json TEXT NOT NULL,
            progress_json TEXT NOT NULL DEFAULT '{}',
            referral_tag TEXT,
            merged_to_youth_id INTEGER,
            merged_at TEXT,
            is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
            created_at TEXT NOT NULL,
            last_seen_at TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            FOREIGN KEY (merged_to_youth_id) REFERENCES youth(id) ON DELETE SET NULL
        )`
    );

    const guestCols = await new Promise((resolve, reject) => {
        db.all('PRAGMA table_info(koinonia_guests)', [], (err, rows) => err ? reject(err) : resolve(new Set((rows || []).map((r) => String(r && r.name ? r.name : '')))));
    });
    if (!guestCols.has('alias_locked_until')) {
        await dbRun(db, 'ALTER TABLE koinonia_guests ADD COLUMN alias_locked_until TEXT DEFAULT NULL');
    }

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_guests_merged_to
         ON koinonia_guests (merged_to_youth_id)`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_guests_expires
         ON koinonia_guests (expires_at, is_active)`
    );

    // 19. Koinonia Public Guest Sessions (v187 — SHA-256 token_hash ONLY, raw token NEVER stored)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_guest_sessions (
            token_hash TEXT PRIMARY KEY,
            guest_id TEXT NOT NULL,
            created_at TEXT NOT NULL,
            last_used_at TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            revoked_at TEXT,
            FOREIGN KEY (guest_id) REFERENCES koinonia_guests(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_guest_sessions_guest
         ON koinonia_guest_sessions (guest_id, revoked_at)`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_guest_sessions_expires
         ON koinonia_guest_sessions (expires_at)`
    );

    // 20. Community-Stewarded Campfires (v188 — Transferable to Official FOG Fire Circles, ZERO PII)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_campfires (
            id TEXT PRIMARY KEY,
            invite_code TEXT NOT NULL UNIQUE,
            preset_name TEXT NOT NULL,
            custom_name TEXT,
            emblem_key TEXT NOT NULL DEFAULT 'flame',
            status TEXT NOT NULL DEFAULT 'pending_steward' CHECK (status IN ('pending_steward', 'active', 'needs_steward', 'archived')),
            max_members INTEGER NOT NULL DEFAULT 12 CHECK (max_members >= 4 AND max_members <= 12),
            creator_actor_type TEXT NOT NULL CHECK (creator_actor_type IN ('member', 'guest')),
            creator_youth_id INTEGER,
            creator_guest_id TEXT,
            promoted_small_group_id INTEGER,
            shared_sparks INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            activated_at TEXT,
            updated_at TEXT NOT NULL,
            archived_at TEXT,
            FOREIGN KEY (creator_youth_id) REFERENCES youth(id) ON DELETE SET NULL,
            FOREIGN KEY (creator_guest_id) REFERENCES koinonia_guests(id) ON DELETE SET NULL,
            FOREIGN KEY (promoted_small_group_id) REFERENCES small_groups(id) ON DELETE SET NULL
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_campfires_status
         ON koinonia_campfires (status, updated_at DESC)`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_campfires_promoted
         ON koinonia_campfires (promoted_small_group_id)`
    );

    // 21. Community-Stewarded Campfire Memberships (v188 — Partial Unique Active Member Constraints)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_campfire_members (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            campfire_id TEXT NOT NULL,
            actor_type TEXT NOT NULL CHECK (actor_type IN ('member', 'guest')),
            youth_id INTEGER,
            guest_id TEXT,
            role TEXT NOT NULL CHECK (role IN ('founder', 'member', 'steward')),
            status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'left', 'removed')),
            joined_at TEXT NOT NULL,
            left_at TEXT,
            FOREIGN KEY (campfire_id) REFERENCES koinonia_campfires(id) ON DELETE CASCADE,
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE,
            FOREIGN KEY (guest_id) REFERENCES koinonia_guests(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_koinonia_campfire_members_active_youth
         ON koinonia_campfire_members (campfire_id, youth_id)
         WHERE status = 'active' AND youth_id IS NOT NULL`
    );

    await dbRun(
        db,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_koinonia_campfire_members_active_guest
         ON koinonia_campfire_members (campfire_id, guest_id)
         WHERE status = 'active' AND guest_id IS NOT NULL`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_campfire_members_lookup_youth
         ON koinonia_campfire_members (youth_id, status)`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_campfire_members_lookup_guest
         ON koinonia_campfire_members (guest_id, status)`
    );

    // 22. Community-Stewarded Campfire Activities (v188 — Strictly Whitelisted Preset Codes, ZERO Free Text)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_campfire_activities (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            campfire_id TEXT NOT NULL,
            actor_type TEXT NOT NULL CHECK (actor_type IN ('member', 'guest', 'system')),
            youth_id INTEGER,
            guest_id TEXT,
            activity_kind TEXT NOT NULL CHECK (activity_kind IN (
                'created', 'steward_joined', 'steward_left', 'member_joined',
                'preset_cheer', 'event_invite', 'promoted_fire_circle', 'archived'
            )),
            preset_code TEXT,
            event_id INTEGER,
            created_at TEXT NOT NULL,
            FOREIGN KEY (campfire_id) REFERENCES koinonia_campfires(id) ON DELETE CASCADE,
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE SET NULL,
            FOREIGN KEY (guest_id) REFERENCES koinonia_guests(id) ON DELETE SET NULL
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_campfire_activities_campfire
         ON koinonia_campfire_activities (campfire_id, id DESC)`
    );

    // 23. Island-Wide Shared Community Goal Bar (v188 — Daily Asia/Manila Values Theme)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_community_goals (
            goal_date TEXT PRIMARY KEY,
            theme_key TEXT NOT NULL,
            target_points INTEGER NOT NULL DEFAULT 250,
            current_points INTEGER NOT NULL DEFAULT 0,
            contributors_count INTEGER NOT NULL DEFAULT 0,
            unlocked_at TEXT,
            updated_at TEXT NOT NULL
        )`
    );

    // 24. Summit Trials 3D Speedrun Scores & Mastery Medals (v188 — ZERO PII, Guest + Member)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_summit_scores (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            course_slug TEXT NOT NULL,
            tier TEXT NOT NULL CHECK (tier IN ('casual', 'skilled', 'master')),
            actor_type TEXT NOT NULL CHECK (actor_type IN ('member', 'guest')),
            youth_id INTEGER,
            guest_id TEXT,
            best_ms INTEGER NOT NULL,
            best_falls INTEGER NOT NULL DEFAULT 0,
            medal TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE,
            FOREIGN KEY (guest_id) REFERENCES koinonia_guests(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_koinonia_summit_scores_youth
         ON koinonia_summit_scores (course_slug, tier, youth_id)
         WHERE youth_id IS NOT NULL`
    );

    await dbRun(
        db,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_koinonia_summit_scores_guest
         ON koinonia_summit_scores (course_slug, tier, guest_id)
         WHERE guest_id IS NOT NULL`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_summit_scores_rank
         ON koinonia_summit_scores (course_slug, tier, best_ms ASC, best_falls ASC)`
    );

    // 25. Builders Bay 2–4P Co-Op Teamwork Mission Scores (v190 — ZERO PII, Guest + Member)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_builders_scores (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            mission_slug TEXT NOT NULL,
            mode TEXT NOT NULL DEFAULT 'coop' CHECK (mode IN ('coop', 'solo_bot')),
            actor_type TEXT NOT NULL CHECK (actor_type IN ('member', 'guest')),
            youth_id INTEGER,
            guest_id TEXT,
            best_ms INTEGER NOT NULL,
            team_size INTEGER NOT NULL DEFAULT 2,
            revives_count INTEGER NOT NULL DEFAULT 0,
            relays_count INTEGER NOT NULL DEFAULT 0,
            medal TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE,
            FOREIGN KEY (guest_id) REFERENCES koinonia_guests(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_koinonia_builders_scores_youth
         ON koinonia_builders_scores (mission_slug, youth_id)
         WHERE youth_id IS NOT NULL`
    );

    await dbRun(
        db,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_koinonia_builders_scores_guest
         ON koinonia_builders_scores (mission_slug, guest_id)
         WHERE guest_id IS NOT NULL`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_builders_scores_rank
         ON koinonia_builders_scores (mission_slug, best_ms ASC)`
    );

    // 26. Sports Fest Stadium Multi-Sport Scores (v191/v221/v224/v249 — Hoops, Penalty Kick, Volley Rally, Sprint Relay, Pickleball, Beach Tennis, Coastal 3v3 Basketball; ZERO PII)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_sports_fest_scores (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sport_slug TEXT NOT NULL CHECK (sport_slug IN ('hoops', 'penalty-kick', 'volley-rally', 'sprint-relay', 'pickleball', 'beach-tennis', 'basketball-3v3')),
            actor_type TEXT NOT NULL CHECK (actor_type IN ('member', 'guest')),
            youth_id INTEGER,
            guest_id TEXT,
            best_score INTEGER NOT NULL DEFAULT 0,
            best_ms INTEGER,
            medal TEXT NOT NULL DEFAULT 'bronze',
            updated_at TEXT NOT NULL,
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE,
            FOREIGN KEY (guest_id) REFERENCES koinonia_guests(id) ON DELETE CASCADE
        )`
    );

    // v224/v249 idempotent upgrade: widen existing koinonia_sports_fest_scores CHECK constraint to allow 'pickleball', 'beach-tennis' & 'basketball-3v3' (zero new tables)
    const sfSchemaRow = await new Promise((resolve) => {
        db.get(
            `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'koinonia_sports_fest_scores' LIMIT 1`,
            [],
            (err, row) => resolve(err ? null : (row || null))
        );
    });
    if (sfSchemaRow && typeof sfSchemaRow.sql === 'string' && (!sfSchemaRow.sql.includes("'pickleball'") || !sfSchemaRow.sql.includes("'beach-tennis'") || !sfSchemaRow.sql.includes("'basketball-3v3'"))) {
        await dbRun(db, `DROP TABLE IF EXISTS _tmp_sf_scores_v249`);
        await dbRun(
            db,
            `CREATE TABLE _tmp_sf_scores_v249 (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sport_slug TEXT NOT NULL CHECK (sport_slug IN ('hoops', 'penalty-kick', 'volley-rally', 'sprint-relay', 'pickleball', 'beach-tennis', 'basketball-3v3')),
                actor_type TEXT NOT NULL CHECK (actor_type IN ('member', 'guest')),
                youth_id INTEGER,
                guest_id TEXT,
                best_score INTEGER NOT NULL DEFAULT 0,
                best_ms INTEGER,
                medal TEXT NOT NULL DEFAULT 'bronze',
                updated_at TEXT NOT NULL,
                FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE,
                FOREIGN KEY (guest_id) REFERENCES koinonia_guests(id) ON DELETE CASCADE
            )`
        );
        await dbRun(
            db,
            `INSERT INTO _tmp_sf_scores_v249 (id, sport_slug, actor_type, youth_id, guest_id, best_score, best_ms, medal, updated_at)
             SELECT id, sport_slug, actor_type, youth_id, guest_id, best_score, best_ms, medal, updated_at
             FROM koinonia_sports_fest_scores`
        );
        await dbRun(db, `DROP TABLE koinonia_sports_fest_scores`);
        await dbRun(db, `ALTER TABLE _tmp_sf_scores_v249 RENAME TO koinonia_sports_fest_scores`);
    }

    await dbRun(
        db,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_koinonia_sports_fest_scores_youth
         ON koinonia_sports_fest_scores (sport_slug, youth_id)
         WHERE youth_id IS NOT NULL`
    );

    await dbRun(
        db,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_koinonia_sports_fest_scores_guest
         ON koinonia_sports_fest_scores (sport_slug, guest_id)
         WHERE guest_id IS NOT NULL`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_sports_fest_scores_rank
         ON koinonia_sports_fest_scores (sport_slug, best_score DESC, best_ms ASC)`
    );

    // 27. Multi-Chapter Koinonia Campaigns Progress ("The Harbor Crew Chronicles", v193 — ZERO PII, Guest + Member)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_campaign_progress (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            campaign_slug TEXT NOT NULL DEFAULT 'harbor-crew',
            chapter_num INTEGER NOT NULL CHECK (chapter_num BETWEEN 1 AND 4),
            actor_type TEXT NOT NULL CHECK (actor_type IN ('member', 'guest')),
            youth_id INTEGER,
            guest_id TEXT,
            best_ms INTEGER NOT NULL,
            medal TEXT NOT NULL DEFAULT 'bronze',
            story_choice TEXT,
            completed_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE,
            FOREIGN KEY (guest_id) REFERENCES koinonia_guests(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_koinonia_campaign_progress_youth
         ON koinonia_campaign_progress (campaign_slug, chapter_num, youth_id)
         WHERE youth_id IS NOT NULL`
    );

    await dbRun(
        db,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_koinonia_campaign_progress_guest
         ON koinonia_campaign_progress (campaign_slug, chapter_num, guest_id)
         WHERE guest_id IS NOT NULL`
    );

    // 28. Season 1: Dawnbreak 30-Day Solo + Weekend Co-Op Saga Progress (v199 — ZERO PII, Guest + Member)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_season_progress (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            season_slug TEXT NOT NULL DEFAULT 'jan-2027-dawnbreak',
            actor_type TEXT NOT NULL CHECK (actor_type IN ('member', 'guest')),
            youth_id INTEGER,
            guest_id TEXT,
            started_date TEXT NOT NULL,
            highest_completed_day INTEGER NOT NULL DEFAULT 0 CHECK (highest_completed_day >= 0 AND highest_completed_day <= 30),
            completed_days_json TEXT NOT NULL DEFAULT '[]',
            unlocked_roles_json TEXT NOT NULL DEFAULT '["navigator"]',
            anchor_prayers_count INTEGER NOT NULL DEFAULT 0,
            coop_ops_completed INTEGER NOT NULL DEFAULT 0,
            keepsake_unlocked INTEGER NOT NULL DEFAULT 0,
            keepsake_unlocked_at TEXT,
            last_completed_day_at TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (youth_id) REFERENCES youth(id) ON DELETE CASCADE,
            FOREIGN KEY (guest_id) REFERENCES koinonia_guests(id) ON DELETE CASCADE
        )`
    );

    await dbRun(
        db,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_koinonia_season_progress_youth
         ON koinonia_season_progress (season_slug, youth_id)
         WHERE youth_id IS NOT NULL`
    );

    await dbRun(
        db,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_koinonia_season_progress_guest
         ON koinonia_season_progress (season_slug, guest_id)
         WHERE guest_id IS NOT NULL`
    );

    // 29. Per-User "Game Test / Dev Crew" Access Scopes (v202 — ZERO PII, additive under PRAGMA foreign_keys = ON)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_user_access (
            youth_id INTEGER PRIMARY KEY REFERENCES youth(id) ON DELETE CASCADE,
            scopes_json TEXT NOT NULL DEFAULT '{}',
            note TEXT,
            updated_by_user_id INTEGER,
            updated_at TEXT
        )`
    );

    // 30. Per-User Tester Feedback Inbox (v202 — ZERO PII, additive under PRAGMA foreign_keys = ON)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_tester_feedback (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            youth_id INTEGER NOT NULL REFERENCES youth(id) ON DELETE CASCADE,
            area TEXT NOT NULL,
            category TEXT NOT NULL,
            message TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'open',
            created_at TEXT NOT NULL
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_tester_feedback_status
         ON koinonia_tester_feedback (status, created_at DESC)`
    );

    // 31. Dawnbreak Family Feud–Style Community Pulse Survey Answers (v217 — ZERO Free Text, ZERO PII, Integer Choice Index Only)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS koinonia_dawnbreak_pulse_answers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            season_slug TEXT NOT NULL DEFAULT 'jan-2027-dawnbreak',
            actor_type TEXT NOT NULL CHECK (actor_type IN ('member', 'guest')),
            youth_id INTEGER REFERENCES youth(id) ON DELETE CASCADE,
            guest_id TEXT REFERENCES koinonia_guests(id) ON DELETE CASCADE,
            day_num INTEGER NOT NULL CHECK (day_num BETWEEN 1 AND 30),
            step_index INTEGER NOT NULL CHECK (step_index BETWEEN 0 AND 2),
            choice_index INTEGER NOT NULL CHECK (choice_index BETWEEN 0 AND 3),
            rank_matched INTEGER NOT NULL CHECK (rank_matched BETWEEN 1 AND 4),
            points_earned INTEGER NOT NULL CHECK (points_earned IN (10, 20, 30, 50)),
            answered_at TEXT NOT NULL
        )`
    );

    await dbRun(
        db,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_koinonia_pulse_answers_youth
         ON koinonia_dawnbreak_pulse_answers (season_slug, youth_id, day_num, step_index)
         WHERE youth_id IS NOT NULL`
    );

    await dbRun(
        db,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_koinonia_pulse_answers_guest
         ON koinonia_dawnbreak_pulse_answers (season_slug, guest_id, day_num, step_index)
         WHERE guest_id IS NOT NULL`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_koinonia_pulse_answers_agg
         ON koinonia_dawnbreak_pulse_answers (season_slug, day_num, step_index, choice_index)`
    );

    // v240 — Leader-Only Co-Op & Lobby Chat Safety Audit Log (intentionally NOT prefixed with koinonia_ to preserve exact 31 koinonia_* tables)
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS coop_chat_audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            room_code TEXT NOT NULL DEFAULT '',
            context_type TEXT NOT NULL DEFAULT 'lobby',
            sender_youth_id INTEGER,
            sender_ign TEXT NOT NULL DEFAULT '',
            sender_portal_name TEXT NOT NULL DEFAULT '',
            raw_message TEXT NOT NULL DEFAULT '',
            censored_message TEXT NOT NULL DEFAULT '',
            was_flagged INTEGER NOT NULL DEFAULT 0 CHECK (was_flagged IN (0, 1)),
            matched_terms_json TEXT NOT NULL DEFAULT '[]',
            alert_reviewed_at TEXT,
            alert_reviewed_by INTEGER,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_coop_chat_audit_created
         ON coop_chat_audit_logs(created_at DESC)`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_coop_chat_audit_flagged
         ON coop_chat_audit_logs(was_flagged, alert_reviewed_at)`
    );
}

module.exports = {
    SCREENTIME_MIN_LIMIT,
    SCREENTIME_MAX_LIMIT,
    SCREENTIME_DEFAULT_WEEKDAY_MIN,
    SCREENTIME_DEFAULT_WEEKEND_MIN,
    SCREENTIME_MAX_BOOST_MIN,
    SCREENTIME_ALLOWED_MODES,
    SQUAD_CHAT_ALLOWED_MODES,
    SQUAD_CHAT_MIN_EVENTS_MIN,
    SQUAD_CHAT_MIN_EVENTS_MAX,
    ACTIVITY_GROUP_KEYS,
    EXTERNAL_PARTICIPATION_ROLES,
    EXTERNAL_ACTIVITY_DAILY_CAP,
    EXTERNAL_ACTIVITY_WATER_REWARD,
    EXTERNAL_ACTIVITY_SPARKS_REWARD,
    FELLOWSHIP_REACTIONS,
    FELLOWSHIP_PRESETS,
    FELLOWSHIP_CHEER_DAILY_LIMIT,
    FELLOWSHIP_CHEER_RECIPIENT_WATER,
    FELLOWSHIP_CHEER_COMMUNITY_WATER,
    SPORTS_ALLOWED_GAMES,
    SPORTS_SHOTS_PER_ROUND,
    SPORTS_BASE_POINTS_PER_MAKE,
    SPORTS_SWISH_BONUS_MAX_PER_MAKE,
    SPORTS_STREAK_BONUS_STEP,
    SPORTS_DAILY_REWARD_CAP,
    SPORTS_SPARKS_PER_REWARDED_ROUND,
    SPORTS_CHALLENGE_PHRASES,
    SPORTS_CHALLENGE_PHRASE_SET,
    SPORTS_CHALLENGE_STATUSES,
    SPORTS_EVENT_KEYWORD_PATTERN,
    AVATAR_HEX_PALETTE,
    AVATAR_SPARK_SHOP_ROBE_HEX,
    AVATAR_EXTENDED_ROBE_HEX,
    KOINONIA_AVATAR_OPTIONS,
    AVATAR_EXTENDED_OPTIONS,
    AVATAR_SPARK_SHOP_ROBE_OPTIONS,
    AVATAR_SPARK_SHOP_ACCESSORY_OPTIONS,
    AVATAR_SPARK_SHOP_HEADWEAR_OPTIONS,
    AVATAR_SPARK_SHOP_BACK_GEAR_OPTIONS,
    AVATAR_EXTENDED_ROBE_OPTIONS,
    AVATAR_EXTENDED_ACCESSORY_OPTIONS,
    AVATAR_HEADWEAR_OPTIONS,
    AVATAR_BACK_GEAR_OPTIONS,
    AVATAR_AURA_OPTIONS,
    AVATAR_ROBE_COLORS,
    AVATAR_EXTENDED_ROBE_COLORS,
    AVATAR_ALL_ROBE_COLORS,
    AVATAR_HAIR_STYLES,
    AVATAR_HAIR_COLORS,
    AVATAR_SKIN_TONES,
    AVATAR_ACCESSORIES,
    AVATAR_EXTENDED_ACCESSORIES,
    AVATAR_ALL_ACCESSORIES,
    AVATAR_HEADWEAR_IDS,
    AVATAR_BACK_GEAR_IDS,
    AVATAR_AURA_IDS,
    AVATAR_REGALIA_IDS,
    AVATAR_REGALIA_ID_SET,
    DEFAULT_AVATAR_CONFIG,
    DEFAULT_AVATAR_EXTRAS,
    sanitizeAvatarConfig,
    sanitizeAvatarExtras,
    computeMaxPlausibleHoopsScore,
    computeMinPlausibleHoopsScore,
    PLACE_DISTRICT_TYPES,
    PLACE_PORTAL_TARGETS,
    DEFAULT_KOINONIA_ACTIVITY_CATEGORIES,
    DEFAULT_KOINONIA_PLACES,
    DEFAULT_PLACE_EVENT_KEYWORDS,
    isManilaWeekend,
    computeScreenTimeState,
    initKoinoniaSchema
};
