'use strict';

/**
 * FOG Portal v174 — Koinonia Story Rescue Catalog (Wave 1 + Wave 2 Preview Stubs)
 * lib/koinonia-story-catalog.js
 *
 * 100% International English, plain-English NIrV/NIV-style Scripture wording,
 * warm optional Catholic Catechism life echoes, zero Taglish, zero copyright-infringing
 * text, and strict pastoral safety guardrails (micro-cues <= 8 words, spark hooks <= 14 words,
 * rewards celebrate curiosity & participation only — never a holiness score).
 */

const STORY_PASTORAL_DISCLAIMER = 'Stories and stamps celebrate curiosity and participation — never a holiness score.';
const STORY_DAILY_REPLAY_CAP = 3;
const STORY_MIN_DURATION_SECONDS = 25;
const STORY_MAX_DURATION_SECONDS = 1800;

const STANDARD_REWARDS = Object.freeze({
    firstCompletion: Object.freeze({
        livingWater: 20,
        emberSparks: 15,
        lifePoints: 15
    }),
    replay: Object.freeze({
        livingWater: 10,
        emberSparks: 10,
        lifePoints: 0
    }),
    silverBonusSparks: 10,
    goldBonusSparks: 10
});

const STORY_CATALOG = Object.freeze([
    // =========================================================================
    // WAVE 1 — PLAYABLE 3D STORY ADVENTURES (4)
    // =========================================================================
    Object.freeze({
        slug: 'journey-to-bethlehem',
        icon: '⭐',
        title: 'Journey to Bethlehem',
        subtitle: 'The Quiet Night Road',
        scriptureRef: 'Luke 2:1–7',
        seasonTag: 'christmas',
        playable: true,
        comingInWave2: false,
        template: 'escort_mercy',
        parSeconds: 190,
        requiredBeats: 3,
        sparkHook: 'Walk the twilight road to Bethlehem, where humble doors open to wonder.',
        microCues: Object.freeze([
            'Walk beside Mary and Joseph.',
            'Gather warm embers in the chill.',
            'No room at this crowded inn.',
            'Follow the bright Bethlehem star.',
            'A humble stable welcomes you home.'
        ]),
        storyCardEcho: 'God often arrives quietly in ordinary, humble places rather than grand palaces.',
        catechismEcho: 'In the Incarnation, Jesus enters human poverty and humility to show that every quiet place can welcome God (CCC 525 theme).',
        fullStorySummary: Object.freeze([
            'When Caesar Augustus ordered a census across the Roman world, Joseph and Mary traveled south from Nazareth in Galilee to Bethlehem, the town of David.',
            'The hillside road was long and cool at dusk. Along the way, travelers hurried toward bustling courtyards and bright guesthouses already filled to the brim.',
            'Inn after inn had no space left for the weary couple. Yet instead of giving up, they followed a quiet light toward a simple shelter where animals rested.',
            'There in Bethlehem, Mary gave birth to Jesus, wrapped him in soft strips of cloth, and laid him gently in a manger—revealing God’s closeness to the humble.'
        ]),
        skyPalette: Object.freeze({
            top: '#0A1026',
            mid: '#1E2A5E',
            bottom: '#D97706',
            fogColor: '#172044',
            fogDensity: 0.015,
            groundColor: '#4A4339',
            accentColor: '#FDE047'
        }),
        hiddenSpritePos: Object.freeze({
            x: -11.5,
            y: 1.15,
            z: -14.0,
            hint: 'Check the quiet olive-tree alcove past the first closed inn.'
        }),
        zones: Object.freeze([
            Object.freeze({ index: 1, label: 'Hillside Trail', x: 0, z: -8, cue: 'Gather warm embers along the trail.' }),
            Object.freeze({ index: 2, label: 'Crowded Inns', x: 3.5, z: -22, cue: 'Check the crowded inns together.' }),
            Object.freeze({ index: 3, label: 'Bethlehem Stable', x: 0, z: -36, cue: 'Reach the glowing stable under the star.' })
        ]),
        rewards: STANDARD_REWARDS
    }),

    Object.freeze({
        slug: 'good-samaritan',
        icon: '🫒',
        title: 'The Good Samaritan',
        subtitle: 'Mercy on the Jericho Road',
        scriptureRef: 'Luke 10:25–37',
        seasonTag: 'ordinary',
        playable: true,
        comingInWave2: false,
        template: 'escort_mercy',
        parSeconds: 195,
        requiredBeats: 3,
        sparkHook: 'On the Jericho road, mercy slows down to help a hurting neighbor.',
        microCues: Object.freeze([
            'Walk the steep Jericho road.',
            'Stop beside the wounded traveler.',
            'Gather oil and cool water.',
            'Guide your neighbor with steady care.',
            'Safe shelter welcomes you both.'
        ]),
        storyCardEcho: 'True love is shown by slowing down to care for the neighbor right in front of us.',
        catechismEcho: 'Caring for the wounded and welcoming strangers reflects the Corporal Works of Mercy in everyday Catholic life (CCC 2447 theme).',
        fullStorySummary: Object.freeze([
            'When a legal expert asked Jesus, "Who is my neighbor?", Jesus told a story about a traveler walking down the rocky road from Jerusalem to Jericho.',
            'Robbers attacked the traveler, took everything he carried, and left him hurt beside the path. Two passersby hurried past on the other side of the road.',
            'Then a Samaritan traveler came along, saw the wounded man, and felt deep compassion. He stopped, cleaned the man’s wounds with oil and wine, and bandaged them.',
            'He lifted the traveler onto his own donkey, walked him safely to an inn, and paid for his care—showing that mercy crosses every barrier.'
        ]),
        skyPalette: Object.freeze({
            top: '#1D4ED8',
            mid: '#EA580C',
            bottom: '#FDE68A',
            fogColor: '#6B3D2E',
            fogDensity: 0.013,
            groundColor: '#A67C52',
            accentColor: '#F59E0B'
        }),
        hiddenSpritePos: Object.freeze({
            x: 11.8,
            y: 1.15,
            z: -16.5,
            hint: 'Look behind the red sandstone canyon arch off the main road.'
        }),
        zones: Object.freeze([
            Object.freeze({ index: 1, label: 'Rocky Pass', x: 0, z: -8, cue: 'Stop beside the wounded traveler.' }),
            Object.freeze({ index: 2, label: 'Spring & Olive Jar', x: -3.5, z: -22, cue: 'Gather oil and cool water.' }),
            Object.freeze({ index: 3, label: 'Roadside Inn', x: 0, z: -36, cue: 'Escort your neighbor to the inn.' })
        ]),
        rewards: STANDARD_REWARDS
    }),

    Object.freeze({
        slug: 'lost-sheep',
        icon: '🐑',
        title: 'The Lost Sheep',
        subtitle: 'One Voice in the Mist',
        scriptureRef: 'Luke 15:1–7',
        seasonTag: 'lent',
        playable: true,
        comingInWave2: false,
        template: 'search_shepherd',
        parSeconds: 180,
        requiredBeats: 3,
        sparkHook: 'Ninety-nine rest safely, while one lost sheep calls from misty hills.',
        microCues: Object.freeze([
            'Ninety-nine sheep rest by the pen.',
            'Follow the golden chime pulse.',
            'Search gently through the misty hills.',
            'Found! Guide the lost sheep home.',
            'Rejoice! The flock is whole.'
        ]),
        storyCardEcho: 'No one is ever too small or too far away for God’s patient, joyful love.',
        catechismEcho: 'Like the Good Shepherd seeking the hundredth sheep, God’s mercy always seeks us out and welcomes us home in Reconciliation.',
        fullStorySummary: Object.freeze([
            'When critics wondered why Jesus warmly welcomed outsiders and people who had drifted far away, Jesus asked them to picture a shepherd watching over one hundred sheep.',
            'At evening, ninety-nine sheep were safe in the open meadow pen, but one small lamb was missing in the chilly dusk.',
            'Without hesitation, the shepherd left the ninety-nine in safety and searched the rocky hills until he heard and found the one lost sheep.',
            'Joyfully lifting the sheep onto his shoulders, he carried it home and invited friends and neighbors to celebrate—showing heaven’s joy whenever anyone returns.'
        ]),
        skyPalette: Object.freeze({
            top: '#1E1B4B',
            mid: '#4C1D95',
            bottom: '#FDBA74',
            fogColor: '#312E59',
            fogDensity: 0.022,
            groundColor: '#3F624D',
            accentColor: '#FDE047'
        }),
        hiddenSpritePos: Object.freeze({
            x: 13.5,
            y: 1.15,
            z: -24.5,
            hint: 'Wander past the cedar ridge to the glowing stone cairn.'
        }),
        zones: Object.freeze([
            Object.freeze({ index: 1, label: 'Meadow Pen (99)', x: 0, z: 0, cue: 'Follow the distant golden chime.' }),
            Object.freeze({ index: 2, label: 'Misty Ridge', x: -8.5, z: -26, cue: 'Find the hundredth sheep safely.' }),
            Object.freeze({ index: 3, label: 'Homecoming Pen', x: 0, z: 0, cue: 'Guide the sheep home to rejoice.' })
        ]),
        rewards: STANDARD_REWARDS
    }),

    Object.freeze({
        slug: 'loaves-and-fishes',
        icon: '🍞',
        title: 'Loaves & Fishes',
        subtitle: 'Generosity on the Hillside',
        scriptureRef: 'John 6:1–14',
        seasonTag: 'easter',
        playable: true,
        comingInWave2: false,
        template: 'gather_multiply',
        parSeconds: 185,
        requiredBeats: 3,
        sparkHook: 'Five loaves and two fish multiply when shared with hungry crowds.',
        microCues: Object.freeze([
            'Carry five loaves and two fish.',
            'Walk to a hungry hillside group.',
            'Tap Share to bless and multiply.',
            'Keep sharing across the warm hillside.',
            'Twelve baskets overflow with joyful plenty!'
        ]),
        storyCardEcho: 'Even small gifts offered with open hands can nourish a whole community.',
        catechismEcho: 'Offering our small gifts with gratitude points toward the Eucharist, where Christ gives himself to feed and unite his people.',
        fullStorySummary: Object.freeze([
            'A huge crowd followed Jesus across the Sea of Galilee and gathered on a grassy hillside as evening approached.',
            'The disciples wondered how they could ever feed so many hungry families. Then Andrew noticed a young boy willing to share five barley loaves and two small fish.',
            'Jesus invited everyone to sit comfortably on the green grass. He took the loaves, gave thanks to God, and began sharing them out—along with the fish.',
            'Everyone ate until they were completely satisfied, and afterward the friends gathered twelve full baskets of leftovers—a sign of generous grace.'
        ]),
        skyPalette: Object.freeze({
            top: '#0F4C81',
            mid: '#F59E0B',
            bottom: '#FEF3C7',
            fogColor: '#4B5563',
            fogDensity: 0.012,
            groundColor: '#4D7C4F',
            accentColor: '#FBBF24'
        }),
        hiddenSpritePos: Object.freeze({
            x: -13.0,
            y: 1.15,
            z: -21.0,
            hint: 'Look down near the lakeside reeds on the western terrace.'
        }),
        zones: Object.freeze([
            Object.freeze({ index: 1, label: 'Lower Meadow', x: -7, z: -10, cue: 'Share with the first hillside groups.' }),
            Object.freeze({ index: 2, label: 'Center Terrace', x: 7, z: -20, cue: 'Watch your basket grow as you give.' }),
            Object.freeze({ index: 3, label: 'Upper Overlook', x: 0, z: -30, cue: 'Fill twelve baskets for the crowd.' })
        ]),
        rewards: STANDARD_REWARDS
    }),

    // =========================================================================
    // WAVE 2 — PREVIEW STUBS (4, LOCKED UNTIL WAVE 2)
    // =========================================================================
    Object.freeze({
        slug: 'road-to-emmaus',
        icon: '🔥',
        title: 'Road to Emmaus',
        subtitle: 'Hearts Burning on the Trail',
        scriptureRef: 'Luke 24:13–35',
        seasonTag: 'easter',
        playable: false,
        comingInWave2: true,
        template: 'escort_mercy',
        parSeconds: 190,
        requiredBeats: 3,
        sparkHook: 'Walk an evening road where conversation and breaking bread rekindle hope.',
        microCues: Object.freeze([
            'Walk together along the sunset road.',
            'Listen to Scripture along the way.',
            'Welcome the stranger to your table.'
        ]),
        storyCardEcho: 'Even when hope feels dim, Christ walks beside us and meets us at the table.',
        catechismEcho: 'Listening to Scripture and breaking bread together mirrors the Word and Table of Sunday Mass.',
        fullStorySummary: Object.freeze([
            'Two discouraged friends walked seven miles from Jerusalem to Emmaus, talking through all they had witnessed.',
            'A quiet stranger joined them on the trail and opened the Scriptures so their hearts burned with fresh hope.',
            'When they invited him to stay for supper and he broke the bread, their eyes opened to recognize the risen Jesus.'
        ]),
        skyPalette: Object.freeze({
            top: '#1E1B4B',
            mid: '#EA580C',
            bottom: '#FDE68A',
            fogColor: '#3B2340',
            fogDensity: 0.014,
            groundColor: '#6B5842',
            accentColor: '#FB923C'
        }),
        hiddenSpritePos: Object.freeze({ x: 9.5, y: 1.15, z: -18.0, hint: 'Coming in Wave 2.' }),
        zones: Object.freeze([
            Object.freeze({ index: 1, label: 'Jerusalem Gate', x: 0, z: -8, cue: 'Begin the evening walk.' }),
            Object.freeze({ index: 2, label: 'Olive Crossroads', x: 2, z: -22, cue: 'Share the road in hope.' }),
            Object.freeze({ index: 3, label: 'Emmaus Table', x: 0, z: -36, cue: 'Break bread together at dusk.' })
        ]),
        rewards: STANDARD_REWARDS
    }),

    Object.freeze({
        slug: 'parable-of-the-sower',
        icon: '🌾',
        title: 'Parable of the Sower',
        subtitle: 'Seeds on Open Soil',
        scriptureRef: 'Matthew 13:1–23',
        seasonTag: 'ordinary',
        playable: false,
        comingInWave2: true,
        template: 'gather_multiply',
        parSeconds: 185,
        requiredBeats: 3,
        sparkHook: 'Scatter generous seeds across sunlit fields and tend open, welcoming soil.',
        microCues: Object.freeze([
            'Scatter seeds across the hillside.',
            'Clear stones and tangled thorns.',
            'Watch good soil bloom abundantly.'
        ]),
        storyCardEcho: 'A listening, open heart lets God’s word take deep root and bear lasting fruit.',
        catechismEcho: 'Nurturing daily prayer and kindness keeps our hearts open soil for God’s grace to grow.',
        fullStorySummary: Object.freeze([
            'Sitting by the lake, Jesus told a story about a farmer scattering seed generously across paths, rocky ground, thorns, and rich soil.',
            'Some seeds struggled where roots could not grow deep or worries crowded them out.',
            'The seed planted in good, receptive soil grew tall and yielded a harvest many times over.'
        ]),
        skyPalette: Object.freeze({
            top: '#0284C7',
            mid: '#38BDF8',
            bottom: '#FEF3C7',
            fogColor: '#60A5FA',
            fogDensity: 0.011,
            groundColor: '#5F7D3E',
            accentColor: '#FACC15'
        }),
        hiddenSpritePos: Object.freeze({ x: -10.0, y: 1.15, z: -19.0, hint: 'Coming in Wave 2.' }),
        zones: Object.freeze([
            Object.freeze({ index: 1, label: 'Pathway Edge', x: -6, z: -10, cue: 'Scatter seeds generously.' }),
            Object.freeze({ index: 2, label: 'Terrace Garden', x: 6, z: -20, cue: 'Tend the sunlit garden.' }),
            Object.freeze({ index: 3, label: 'Golden Harvest', x: 0, z: -30, cue: 'Celebrate the growing field.' })
        ]),
        rewards: STANDARD_REWARDS
    }),

    Object.freeze({
        slug: 'daniels-steady-light',
        icon: '🦁',
        title: "Daniel's Steady Light",
        subtitle: 'Courage Under the Stars',
        scriptureRef: 'Daniel 6',
        seasonTag: 'lent',
        playable: false,
        comingInWave2: true,
        template: 'search_shepherd',
        parSeconds: 185,
        requiredBeats: 3,
        sparkHook: 'Keep a steady, peaceful light alive when courage is tested in the dark.',
        microCues: Object.freeze([
            'Keep your lantern steady in peace.',
            'Step calmly through the quiet den.',
            'Greet the morning light with gratitude.'
        ]),
        storyCardEcho: 'Quiet faithfulness in daily prayer builds steady courage when hard moments arrive.',
        catechismEcho: 'Persevering in daily prayer anchors our hearts in trust, peace, and quiet courage.',
        fullStorySummary: Object.freeze([
            'Even when jealous rivals passed a harsh decree forbidding prayer, Daniel kept praying peacefully by his open window with gratitude.',
            'Thrown into the lions’ den overnight, Daniel trusted God’s presence in the darkness.',
            'At sunrise, King Darius hurried to the den and found Daniel safe and unharmed, giving praise for God’s faithfulness.'
        ]),
        skyPalette: Object.freeze({
            top: '#0F172A',
            mid: '#312E81',
            bottom: '#F59E0B',
            fogColor: '#1E293B',
            fogDensity: 0.018,
            groundColor: '#52493F',
            accentColor: '#FBBF24'
        }),
        hiddenSpritePos: Object.freeze({ x: 10.5, y: 1.15, z: -22.0, hint: 'Coming in Wave 2.' }),
        zones: Object.freeze([
            Object.freeze({ index: 1, label: 'Courtyard Arch', x: 0, z: -8, cue: 'Hold steady in peace.' }),
            Object.freeze({ index: 2, label: 'Stone Chamber', x: -5, z: -22, cue: 'Trust the quiet light.' }),
            Object.freeze({ index: 3, label: 'Dawn Terrace', x: 0, z: -34, cue: 'Step into morning light.' })
        ]),
        rewards: STANDARD_REWARDS
    }),

    Object.freeze({
        slug: 'david-smooth-stones',
        icon: '🪨',
        title: 'David & the Smooth Stones',
        subtitle: 'Courage by the Brook',
        scriptureRef: '1 Samuel 17',
        seasonTag: 'ordinary',
        playable: false,
        comingInWave2: true,
        template: 'search_shepherd',
        parSeconds: 180,
        requiredBeats: 3,
        sparkHook: 'Gather five smooth stones by the brook and step forward with humble trust.',
        microCues: Object.freeze([
            'Search the cool valley brook.',
            'Gather five smooth river stones.',
            'Stand tall with humble courage.'
        ]),
        storyCardEcho: 'Courage comes not from looking big, but from trusting God with who we already are.',
        catechismEcho: 'God equips young people with everyday gifts and quiet courage to serve their community.',
        fullStorySummary: Object.freeze([
            'In the Valley of Elah, a young shepherd named David offered to stand up when everyone else felt overwhelmed by fear.',
            'Setting aside heavy armor that did not fit him, David walked to the clear stream and chose five smooth stones.',
            'Trusting God rather than outward strength, he stepped forward and brought peace and relief to his people.'
        ]),
        skyPalette: Object.freeze({
            top: '#0369A1',
            mid: '#0EA5E9',
            bottom: '#FDE68A',
            fogColor: '#3B6E8C',
            fogDensity: 0.012,
            groundColor: '#5C6F45',
            accentColor: '#38BDF8'
        }),
        hiddenSpritePos: Object.freeze({ x: -11.0, y: 1.15, z: -20.0, hint: 'Coming in Wave 2.' }),
        zones: Object.freeze([
            Object.freeze({ index: 1, label: 'Valley Brook', x: 0, z: -8, cue: 'Gather smooth river stones.' }),
            Object.freeze({ index: 2, label: 'Shepherd Ridge', x: 5, z: -20, cue: 'Step forward with trust.' }),
            Object.freeze({ index: 3, label: 'Meadow Overlook', x: 0, z: -32, cue: 'Celebrate humble courage.' })
        ]),
        rewards: STANDARD_REWARDS
    })
]);

const STORY_BY_SLUG = new Map(STORY_CATALOG.map((story) => [story.slug, story]));
const PLAYABLE_STORIES = Object.freeze(STORY_CATALOG.filter((story) => story.playable));
const PLAYABLE_STORY_SLUGS = Object.freeze(PLAYABLE_STORIES.map((story) => story.slug));

function getStoryBySlug(slug) {
    if (typeof slug !== 'string') return null;
    const key = slug.trim().toLowerCase();
    return STORY_BY_SLUG.get(key) || null;
}

function getPlayableStories() {
    return PLAYABLE_STORIES;
}

function parseMonthDay(dateInput) {
    if (typeof dateInput === 'string') {
        const m = dateInput.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (m) {
            return {
                year: Number(m[1]),
                month: Number(m[2]),
                day: Number(m[3])
            };
        }
    }
    const d = dateInput instanceof Date && !Number.isNaN(dateInput.getTime())
        ? dateInput
        : new Date();
    // Default to Asia/Manila wall-clock date when no explicit YYYY-MM-DD is supplied
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Manila',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(d);
    const map = {};
    for (let i = 0; i < parts.length; i += 1) {
        map[parts[i].type] = Number(parts[i].value);
    }
    return {
        year: map.year || d.getUTCFullYear(),
        month: map.month || (d.getUTCMonth() + 1),
        day: map.day || d.getUTCDate()
    };
}

/**
 * Returns the seasonal spotlight playable story slug for a given date.
 * - December (Advent/Christmas) & Jan 1–12 (Christmas/Epiphany): 'journey-to-bethlehem'
 * - March & April (Lent): 'lost-sheep'
 * - May & June (Eastertide): 'loaves-and-fishes'
 * - Otherwise: safe rotating default across playable Wave 1 stories (anchored to good-samaritan / month).
 */
function getSeasonalSpotlightSlug(dateStr) {
    const { month, day } = parseMonthDay(dateStr);
    if (month === 12 || (month === 1 && day <= 12)) {
        return 'journey-to-bethlehem';
    }
    if (month === 3 || month === 4) {
        return 'lost-sheep';
    }
    if (month === 5 || month === 6) {
        return 'loaves-and-fishes';
    }
    // Safe rotating default across the 4 playable stories for Ordinary Time
    const nonChristmasPlayable = ['good-samaritan', 'lost-sheep', 'loaves-and-fishes'];
    const idx = Math.abs((month + Math.floor((day - 1) / 14))) % nonChristmasPlayable.length;
    return nonChristmasPlayable[idx] || 'good-samaritan';
}

module.exports = {
    STORY_CATALOG,
    PLAYABLE_STORIES,
    PLAYABLE_STORY_SLUGS,
    STORY_PASTORAL_DISCLAIMER,
    STORY_DAILY_REPLAY_CAP,
    STORY_MIN_DURATION_SECONDS,
    STORY_MAX_DURATION_SECONDS,
    getStoryBySlug,
    getPlayableStories,
    getSeasonalSpotlightSlug
};
