'use strict';

/**
 * FOG Portal v177 — Koinonia Story Rescue Catalog (All-Season 5-World Good Samaritan Dioramas
 * + Single-Stage Stories + Wave 2 Stubs + Backward-Safe Archived Metadata)
 * lib/koinonia-story-catalog.js
 *
 * 100% International English, plain-English NIrV/NIV-style Scripture wording,
 * warm optional Catholic Catechism life echoes, zero Taglish, zero copyright-infringing
 * text, and strict pastoral safety guardrails (micro-cues <= 8 words, spark hooks <= 14 words,
 * Echo Gate prompts <= 8 words, Echo lines <= 12 words, scores & stamps celebrate fun, focus &
 * participation only — never a holiness score).
 */

const STORY_PASTORAL_DISCLAIMER = 'Stories and stamps celebrate curiosity and participation — never a holiness score.';
const STORY_LEADERBOARD_DISCLAIMER = 'Story Game Best — celebrates fun, focus & participation, not a holiness score.';
const STORY_DAILY_REPLAY_CAP = 3;
const STORY_MIN_DURATION_SECONDS = 25;
const STORY_MAX_DURATION_SECONDS = 1800;
const STORY_LEVEL_MIN_DURATION_SECONDS = 30;
const STORY_LEVEL_MAX_DURATION_SECONDS = 1800;
const STORY_DEFAULT_LANTERN_CHARGES = 3;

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

const FIVE_LEVEL_REWARDS = Object.freeze({
    firstLevelClear: Object.freeze({
        livingWater: 10,
        emberSparks: 10,
        lifePoints: 0
    }),
    finaleFirstLifePoints: 15,
    replay: Object.freeze({
        livingWater: 10,
        emberSparks: 10,
        lifePoints: 0
    }),
    silverBonusSparks: 10,
    goldBonusSparks: 10
});

const SAMARITAN_LEVELS = Object.freeze([
    Object.freeze({
        levelNum: 1,
        title: 'Jerusalem Market & Herbalist Shop',
        locationName: 'Jerusalem Market & Herbalist Shop',
        zoneBadge: 'Market & Shop',
        dioramaType: 'market_shop_interior',
        scriptureRef: 'Luke 10:30a',
        goalSummary: 'Explore the market stalls and herbalist shop to gather oil, bandages, and water, then open the City Gate.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 240,
        parSeconds: 185,
        goldTargetScore: 760,
        trailLengthUnits: 112,
        hazardsCount: 2,
        hazardTypes: Object.freeze(['wind_gust', 'wind_gust']),
        hazards: Object.freeze([
            Object.freeze({ id: 'sam1-h1', type: 'wind_gust', x: 1.5, z: -26, amp: 4.0, speed: 1.25, radius: 1.65 }),
            Object.freeze({ id: 'sam1-h2', type: 'wind_gust', x: -1.8, z: -56, amp: 4.2, speed: 1.35, radius: 1.65 })
        ]),
        collectiblesCount: 3,
        supplies: Object.freeze([
            Object.freeze({ key: 'oil_flask', label: 'Olive Oil Flask', x: -5.2, z: -16.0 }),
            Object.freeze({ key: 'bandages', label: 'Linen Bandages', x: 6.4, z: -38.0 }),
            Object.freeze({ key: 'water_skin', label: 'Cool Water Skin', x: 4.8, z: -45.5 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'oil', label: 'Collect olive oil at market stalls', targetType: 'supply', supplyIndex: 0 }),
            Object.freeze({ id: 'shop', label: 'Enter herbalist shop for bandages & water', targetType: 'supply', supplyIndex: 1 }),
            Object.freeze({ id: 'gate1', label: 'Open Jerusalem Gate Echo Door', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'exit', label: 'Walk through the open city gate', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sam1-r1', label: 'Spice Pouch', x: 5.5, z: -26.0 }),
            Object.freeze({ id: 'sam1-r2', label: 'Merchant Coin', x: -6.0, z: -56.0 })
        ]),
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        spriteHint: 'Peek inside the quiet apothecary side room behind the herbalist shelves.',
        hiddenSpritePos: Object.freeze({ x: 12.6, y: 1.15, z: -42.5, hint: 'Peek inside the quiet apothecary side room behind the herbalist shelves.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Market Alley', progressFrac: 0.28, x: 0, z: -22, cue: 'Gather olive oil from the market stalls.' }),
            Object.freeze({ index: 2, label: 'Herbalist Shop', progressFrac: 0.56, x: 2.5, z: -42, cue: 'Collect bandages and water inside the shop.' }),
            Object.freeze({ index: 3, label: 'Jerusalem City Gate', progressFrac: 0.96, x: 0, z: -86, cue: 'Step out through the open city gate.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sam-1-1',
                progressFrac: 0.72,
                gateStyle: 'hinged_door',
                prompt: 'Where was the wounded traveler walking?',
                choices: Object.freeze(['From Jerusalem to Jericho', 'Across Lake Galilee']),
                correctIndex: 0,
                verseRef: 'Luke 10:30a',
                echoLine: 'The steep Jericho road was lonely and full of hidden hazards.'
            })
        ]),
        skyStart: Object.freeze({ top: '#1D4ED8', mid: '#D97706', bottom: '#FDE68A', fogColor: '#6B4226' }),
        skyEnd: Object.freeze({ top: '#1E40AF', mid: '#EA580C', bottom: '#FEF3C7', fogColor: '#7C4D2B' })
    }),
    Object.freeze({
        levelNum: 2,
        title: 'Jericho Rocky Ravine',
        locationName: 'Jericho Rocky Ravine',
        zoneBadge: 'Rocky Ravine',
        dioramaType: 'canyon_ambush',
        scriptureRef: 'Luke 10:30b',
        goalSummary: 'Navigate terraced canyon switchbacks, skip tempting decoy coins, brave dust gusts, and open 2 Echo Gates.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 245,
        parSeconds: 195,
        goldTargetScore: 980,
        trailLengthUnits: 126,
        hazardsCount: 3,
        hazardTypes: Object.freeze(['wind_gust', 'wind_gust', 'wind_gust']),
        hazards: Object.freeze([
            Object.freeze({ id: 'sam2-h1', type: 'wind_gust', x: -1.5, z: -28, amp: 4.4, speed: 1.35, radius: 1.7 }),
            Object.freeze({ id: 'sam2-h2', type: 'wind_gust', x: 2.2, z: -62, amp: 4.6, speed: 1.45, radius: 1.75 }),
            Object.freeze({ id: 'sam2-h3', type: 'wind_gust', x: -1.0, z: -88, amp: 4.4, speed: 1.55, radius: 1.75 })
        ]),
        collectiblesCount: 4,
        objectives: Object.freeze([
            Object.freeze({ id: 'ravine1', label: 'Pass the First Canyon Arch Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'supplies', label: 'Gather water & oil along the switchback', targetType: 'supply' }),
            Object.freeze({ id: 'ravine2', label: 'Open the High Ravine Echo Gate', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'bend', label: 'Reach the wounded traveler’s canyon bend', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sam2-r1', label: 'Sandstone Seal', x: 6.2, z: -28.0 }),
            Object.freeze({ id: 'sam2-r2', label: 'Canyon Lantern Shard', x: -6.4, z: -62.0 }),
            Object.freeze({ id: 'sam2-r3', label: 'Pilgrim Token', x: 5.8, z: -88.0 })
        ]),
        hasDetourCoins: true,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        spriteHint: 'Look behind the red sandstone pillar tucked into the right cliff alcove.',
        hiddenSpritePos: Object.freeze({ x: 13.0, y: 1.15, z: -64.0, hint: 'Look behind the red sandstone pillar tucked into the right cliff alcove.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Terrace Switchback', progressFrac: 0.30, x: -1.5, z: -32, cue: 'Skip shortcut decoys and watch dust gusts.' }),
            Object.freeze({ index: 2, label: 'Broken Stone Arch', progressFrac: 0.65, x: 1.5, z: -74, cue: 'Stay steady through the winding ravine.' }),
            Object.freeze({ index: 3, label: 'Roadside Bend', progressFrac: 0.96, x: 0, z: -112, cue: 'Pause beside the traveler in need.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sam-2-1',
                progressFrac: 0.40,
                gateStyle: 'stone_arch',
                prompt: 'What did the first two passersby do?',
                choices: Object.freeze(['Stopped right away', 'Passed on the other side']),
                correctIndex: 1,
                verseRef: 'Luke 10:31–32',
                echoLine: 'Being busy can make us miss someone hurting right beside us.'
            }),
            Object.freeze({
                id: 'sam-2-2',
                progressFrac: 0.76,
                gateStyle: 'stone_arch',
                prompt: 'What turns noticing into real mercy?',
                choices: Object.freeze(['Walking faster', 'Stopping to help', 'Looking away']),
                correctIndex: 1,
                verseRef: 'Luke 10:31–33',
                echoLine: 'Mercy begins the moment we pause and step closer.'
            })
        ]),
        skyStart: Object.freeze({ top: '#1E3A8A', mid: '#C2410C', bottom: '#FDBA74', fogColor: '#5B3427' }),
        skyEnd: Object.freeze({ top: '#1D4ED8', mid: '#EA580C', bottom: '#FDE68A', fogColor: '#6B3D2E' })
    }),
    Object.freeze({
        levelNum: 3,
        title: 'Briar Forest & Broken Bridge',
        locationName: 'Briar Forest & Broken Bridge',
        zoneBadge: 'Briar Bridge',
        dioramaType: 'forest_bridge',
        scriptureRef: 'Luke 10:31–34',
        goalSummary: 'Escort the wounded traveler through misty woods, pull 2 bridge levers to lower planks, and open 2 Echo Gates.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 255,
        parSeconds: 205,
        goldTargetScore: 1120,
        trailLengthUnits: 138,
        hazardsCount: 3,
        hazardTypes: Object.freeze(['shadow_wave', 'wind_gust', 'shadow_wave']),
        hazards: Object.freeze([
            Object.freeze({ id: 'sam3-h1', type: 'shadow_wave', x: 0.5, z: -42, amp: 4.2, speed: 1.35, radius: 1.8 }),
            Object.freeze({ id: 'sam3-h2', type: 'wind_gust', x: -1.2, z: -72, amp: 4.5, speed: 1.5, radius: 1.75 }),
            Object.freeze({ id: 'sam3-h3', type: 'shadow_wave', x: 1.0, z: -104, amp: 4.2, speed: 1.55, radius: 1.8 })
        ]),
        collectiblesCount: 4,
        bridgeLevers: Object.freeze([
            Object.freeze({ id: 'lever-west', label: 'West Ravine Lever', leverX: -4.8, leverZ: -24.5, bridgeX: 0, bridgeZ: -30.5 }),
            Object.freeze({ id: 'lever-east', label: 'East Brook Lever', leverX: 4.8, leverZ: -78.5, bridgeX: 0, bridgeZ: -84.5 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'lever1', label: 'Pull West Lever to lower bridge', targetType: 'lever', leverIndex: 0 }),
            Object.freeze({ id: 'gate1', label: 'Open Briar Clearing Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'lever2', label: 'Pull East Lever & cross stream', targetType: 'lever', leverIndex: 1 }),
            Object.freeze({ id: 'oasis', label: 'Open Pine Gate & reach forest camp', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sam3-r1', label: 'Cedar Charm', x: 6.4, z: -42.0 }),
            Object.freeze({ id: 'sam3-r2', label: 'Forest Ember', x: -6.5, z: -72.0 }),
            Object.freeze({ id: 'sam3-r3', label: 'Mossy Signet', x: 6.2, z: -104.0 })
        ]),
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: true,
        spriteHint: 'Check the mossy boulder grove lit by fireflies off the left forest bend.',
        hiddenSpritePos: Object.freeze({ x: -12.8, y: 1.15, z: -66.0, hint: 'Check the mossy boulder grove lit by fireflies off the left forest bend.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'West Ravine Bridge', progressFrac: 0.28, x: 0, z: -36, cue: 'Lower the wooden planks and cross safely.' }),
            Object.freeze({ index: 2, label: 'Campfire Clearing', progressFrac: 0.64, x: 0, z: -76, cue: 'Pull the second lever to bridge the brook.' }),
            Object.freeze({ index: 3, label: 'Woodland Sanctuary', progressFrac: 0.96, x: 0, z: -124, cue: 'Escort your neighbor to the warm camp.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sam-3-1',
                progressFrac: 0.44,
                gateStyle: 'timber_gate',
                prompt: 'How did the Samaritan tend the wounds?',
                choices: Object.freeze(['With oil, wine, and bandages', 'With hurried words only']),
                correctIndex: 0,
                verseRef: 'Luke 10:34',
                echoLine: 'Compassion shows up with practical, hands-on kindness.'
            }),
            Object.freeze({
                id: 'sam-3-2',
                progressFrac: 0.80,
                gateStyle: 'timber_gate',
                prompt: 'How did the traveler ride to safety?',
                choices: Object.freeze(['Walked alone behind', 'On the Samaritan’s donkey', 'Left by the road']),
                correctIndex: 1,
                verseRef: 'Luke 10:34',
                echoLine: 'True care shares our own strength to carry someone forward.'
            })
        ]),
        skyStart: Object.freeze({ top: '#14332B', mid: '#2D5A4C', bottom: '#EAB308', fogColor: '#253D36' }),
        skyEnd: Object.freeze({ top: '#1E40AF', mid: '#3F7D58', bottom: '#FEF08A', fogColor: '#365647' })
    }),
    Object.freeze({
        levelNum: 4,
        title: 'Crossroads Courtyard',
        locationName: 'Crossroads Courtyard',
        zoneBadge: 'Courtyard Wings',
        dioramaType: 'courtyard_wings',
        scriptureRef: 'Luke 10:29, 36–37a',
        goalSummary: 'Explore 3 courtyard mini-wings past rotating watch-lantern beams and swing open all 3 physical Echo Gates.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 260,
        parSeconds: 210,
        goldTargetScore: 1320,
        trailLengthUnits: 144,
        hazardsCount: 4,
        hazardTypes: Object.freeze(['watch_beam', 'wind_gust', 'watch_beam', 'shadow_wave']),
        hazards: Object.freeze([
            Object.freeze({ id: 'sam4-h1', type: 'watch_beam', x: 0, z: -28, amp: 3.4, speed: 1.4, radius: 2.0 }),
            Object.freeze({ id: 'sam4-h2', type: 'wind_gust', x: -2.0, z: -56, amp: 4.5, speed: 1.55, radius: 1.75 }),
            Object.freeze({ id: 'sam4-h3', type: 'watch_beam', x: 0, z: -84, amp: 3.6, speed: 1.6, radius: 2.0 }),
            Object.freeze({ id: 'sam4-h4', type: 'shadow_wave', x: 1.5, z: -112, amp: 4.4, speed: 1.65, radius: 1.85 })
        ]),
        collectiblesCount: 4,
        objectives: Object.freeze([
            Object.freeze({ id: 'wing1', label: 'Open School Bench Wing Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'wing2', label: 'Open Neighborhood Timber Wing Gate', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'wing3', label: 'Open Market Lane Wing Gate', targetType: 'gate', gateIndex: 2 }),
            Object.freeze({ id: 'arch', label: 'Cross the Courtyard Drawbridge Arch', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sam4-r1', label: 'Scholar Scroll', x: -7.5, z: -28.0 }),
            Object.freeze({ id: 'sam4-r2', label: 'Courtyard Key', x: 7.5, z: -84.0 }),
            Object.freeze({ id: 'sam4-r3', label: 'Lantern Crest', x: -6.8, z: -112.0 })
        ]),
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: true,
        slowerEscort: false,
        spriteHint: 'Search the sunlit stone fountain alcove beside the eastern neighborhood wing.',
        hiddenSpritePos: Object.freeze({ x: 13.4, y: 1.15, z: -74.0, hint: 'Search the sunlit stone fountain alcove beside the eastern neighborhood wing.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'School Bench Wing', progressFrac: 0.28, x: 0, z: -34, cue: 'Apply mercy to everyday classmates.' }),
            Object.freeze({ index: 2, label: 'Neighborhood Plaza', progressFrac: 0.60, x: 0, z: -78, cue: 'Step past watch beams into each wing.' }),
            Object.freeze({ index: 3, label: 'Crossroads Overlook', progressFrac: 0.96, x: 0, z: -130, cue: 'Step through toward the Roadside Inn.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sam-4-1',
                progressFrac: 0.28,
                gateStyle: 'drawbridge',
                prompt: 'A classmate sits left out at lunch.',
                choices: Object.freeze(['Walk past quietly', 'Invite them to sit', 'Wait for others']),
                correctIndex: 1,
                verseRef: 'Luke 10:36–37a',
                echoLine: 'Making space at the table is everyday neighborly love.'
            }),
            Object.freeze({
                id: 'sam-4-2',
                progressFrac: 0.56,
                gateStyle: 'hinged_door',
                prompt: 'A newcomer looks lost at youth night.',
                choices: Object.freeze(['Greet and guide them', 'Stay only with friends']),
                correctIndex: 0,
                verseRef: 'Luke 10:29, 36',
                echoLine: 'Welcoming newcomers reflects the heart of the Good Samaritan.'
            }),
            Object.freeze({
                id: 'sam-4-3',
                progressFrac: 0.82,
                gateStyle: 'drawbridge',
                prompt: 'Even a rival drops everything and trips.',
                choices: Object.freeze(['Laugh and keep going', 'Pause and help pick up', 'Pretend not to see']),
                correctIndex: 1,
                verseRef: 'Luke 10:36–37a',
                echoLine: 'Mercy crosses barriers and chooses kindness even for rivals.'
            })
        ]),
        skyStart: Object.freeze({ top: '#1E1B4B', mid: '#9A3412', bottom: '#F97316', fogColor: '#452626' }),
        skyEnd: Object.freeze({ top: '#0284C7', mid: '#F59E0B', bottom: '#FEF3C7', fogColor: '#784A32' })
    }),
    Object.freeze({
        levelNum: 5,
        title: 'The Roadside Inn',
        locationName: 'The Roadside Inn',
        zoneBadge: 'Roadside Inn',
        dioramaType: 'inn_interior_finale',
        scriptureRef: 'Luke 10:34–37b',
        goalSummary: 'Brave outer gusts into the timber-framed Inn interior, complete 4 care stations, and open the final Sunrise Gate.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 270,
        parSeconds: 220,
        goldTargetScore: 1480,
        trailLengthUnits: 152,
        hazardsCount: 4,
        hazardTypes: Object.freeze(['wind_gust', 'shadow_wave', 'wind_gust', 'shadow_wave']),
        hazards: Object.freeze([
            Object.freeze({ id: 'sam5-h1', type: 'wind_gust', x: -1.5, z: -22, amp: 4.5, speed: 1.5, radius: 1.75 }),
            Object.freeze({ id: 'sam5-h2', type: 'shadow_wave', x: 1.8, z: -48, amp: 4.6, speed: 1.6, radius: 1.85 }),
            Object.freeze({ id: 'sam5-h3', type: 'wind_gust', x: -1.2, z: -72, amp: 4.4, speed: 1.65, radius: 1.75 }),
            Object.freeze({ id: 'sam5-h4', type: 'shadow_wave', x: 0.8, z: -92, amp: 4.2, speed: 1.7, radius: 1.85 })
        ]),
        collectiblesCount: 4,
        careStations: Object.freeze([
            Object.freeze({ id: 'clean', label: 'Clean Wounds (Washbasin)', x: -4.2, z: -108.0 }),
            Object.freeze({ id: 'bandage', label: 'Apply Oil & Bandages', x: 4.2, z: -115.0 }),
            Object.freeze({ id: 'rest', label: 'Guide Neighbor to Guest Bed', x: -4.5, z: -124.0 }),
            Object.freeze({ id: 'coins', label: 'Leave 2 Silver Coins at Desk', x: 4.0, z: -131.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'approach', label: 'Cross outer yard & open Inn Doors', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'care1', label: 'Clean & bandage wounds inside the Inn', targetType: 'station', stationIndex: 1 }),
            Object.freeze({ id: 'care2', label: 'Rest at guest bed & leave 2 silver coins', targetType: 'station', stationIndex: 3 }),
            Object.freeze({ id: 'sunrise', label: 'Open Sunrise Gate & finish journey', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sam5-r1', label: 'Traveler’s Flask', x: 6.4, z: -22.0 }),
            Object.freeze({ id: 'sam5-r2', label: 'Hearth Amber', x: -6.5, z: -48.0 }),
            Object.freeze({ id: 'sam5-r3', label: 'Silver Denarius', x: 6.2, z: -72.0 })
        ]),
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: true,
        hasDawnFlare: true,
        spriteHint: 'Check the warm timber hearth alcove inside the western corner of the Inn.',
        hiddenSpritePos: Object.freeze({ x: -11.4, y: 1.15, z: -119.5, hint: 'Check the warm timber hearth alcove inside the western corner of the Inn.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Outer Inn Yard', progressFrac: 0.30, x: 0, z: -38, cue: 'Keep your neighbor close past dusk gusts.' }),
            Object.freeze({ index: 2, label: 'Inn Reception Hall', progressFrac: 0.68, x: 0, z: -102, cue: 'Complete each care station inside the Inn.' }),
            Object.freeze({ index: 3, label: 'Sunrise Terrace', progressFrac: 0.97, x: 0, z: -144, cue: 'Step into sunrise after caring faithfully!' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sam-5-1',
                progressFrac: 0.26,
                gateStyle: 'stone_arch',
                prompt: 'Who proved to be a true neighbor?',
                choices: Object.freeze(['The one who showed mercy', 'The fastest traveler']),
                correctIndex: 0,
                verseRef: 'Luke 10:36–37',
                echoLine: 'Being a neighbor is measured by compassion in action.'
            }),
            Object.freeze({
                id: 'sam-5-2',
                progressFrac: 0.64,
                gateStyle: 'inn_arch',
                prompt: 'How did the Samaritan ensure ongoing care?',
                choices: Object.freeze(['Paid the innkeeper kindly', 'Left at the doorstep', 'Asked for a reward']),
                correctIndex: 0,
                verseRef: 'Luke 10:35',
                echoLine: 'Generous care stays faithful even after the first moment.'
            }),
            Object.freeze({
                id: 'sam-5-3',
                progressFrac: 0.90,
                gateStyle: 'hinged_door',
                prompt: 'What was Jesus’ closing invitation?',
                choices: Object.freeze(['Keep the story private', 'Go and do likewise']),
                correctIndex: 1,
                verseRef: 'Luke 10:37b',
                echoLine: 'Go and do likewise—bring mercy into every day.'
            })
        ]),
        skyStart: Object.freeze({ top: '#0F172A', mid: '#7C2D12', bottom: '#EA580C', fogColor: '#3B2020' }),
        skyEnd: Object.freeze({ top: '#0284C7', mid: '#F59E0B', bottom: '#FEF9C3', fogColor: '#8B5E3C' })
    })
]);

// =========================================================================
// ACTIVE ALL-SEASON STORY CATALOG (3 PLAYABLE WAVE 1 + 4 WAVE 2 STUBS)
// =========================================================================
const STORY_CATALOG = Object.freeze([
    Object.freeze({
        slug: 'good-samaritan',
        icon: '🫒',
        title: 'The Good Samaritan',
        subtitle: 'Mercy on the Jericho Road',
        scriptureRef: 'Luke 10:25–37',
        seasonTag: 'all_season',
        seasonLabel: 'All Seasons',
        playable: true,
        archived: false,
        comingInWave2: false,
        mode: 'five_level',
        levelCount: 5,
        levels: SAMARITAN_LEVELS,
        template: 'escort_mercy',
        parSeconds: 195,
        requiredBeats: 3,
        sparkHook: 'On the Jericho road, mercy slows down to help a hurting neighbor.',
        microCues: Object.freeze([
            'Gather supplies in the Jerusalem market.',
            'Watch out along the rocky ravine.',
            'Lower the forest bridges with steady care.',
            'Open every courtyard wing in mercy.',
            'Care faithfully inside the Roadside Inn.'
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
        seasonTag: 'all_season',
        seasonLabel: 'All Seasons',
        playable: true,
        archived: false,
        comingInWave2: false,
        mode: 'single',
        levelCount: 1,
        levels: Object.freeze([]),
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
        seasonTag: 'all_season',
        seasonLabel: 'All Seasons',
        playable: true,
        archived: false,
        comingInWave2: false,
        mode: 'single',
        levelCount: 1,
        levels: Object.freeze([]),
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
    // WAVE 2 — TIMELESS PREVIEW STUBS (4, LOCKED UNTIL WAVE 2)
    // =========================================================================
    Object.freeze({
        slug: 'road-to-emmaus',
        icon: '🔥',
        title: 'Road to Emmaus',
        subtitle: 'Hearts Burning on the Trail',
        scriptureRef: 'Luke 24:13–35',
        seasonTag: 'all_season',
        seasonLabel: 'All Seasons',
        playable: false,
        archived: false,
        comingInWave2: true,
        mode: 'single',
        levelCount: 1,
        levels: Object.freeze([]),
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
        seasonTag: 'all_season',
        seasonLabel: 'All Seasons',
        playable: false,
        archived: false,
        comingInWave2: true,
        mode: 'single',
        levelCount: 1,
        levels: Object.freeze([]),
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
        seasonTag: 'all_season',
        seasonLabel: 'All Seasons',
        playable: false,
        archived: false,
        comingInWave2: true,
        mode: 'single',
        levelCount: 1,
        levels: Object.freeze([]),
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
        seasonTag: 'all_season',
        seasonLabel: 'All Seasons',
        playable: false,
        archived: false,
        comingInWave2: true,
        mode: 'single',
        levelCount: 1,
        levels: Object.freeze([]),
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

// =========================================================================
// ARCHIVED STORIES (SQLITE BACKWARD-SAFE METADATA ONLY — EXCLUDED FROM ACTIVE UI)
// =========================================================================
const ARCHIVED_STORIES = Object.freeze([
    Object.freeze({
        slug: 'journey-to-bethlehem',
        icon: '⭐',
        title: 'Journey to Bethlehem',
        subtitle: 'Archived Seasonal Edition',
        scriptureRef: 'Luke 2:1–7',
        seasonTag: 'archived',
        seasonLabel: 'Archived',
        playable: false,
        archived: true,
        comingInWave2: false,
        mode: 'five_level',
        levelCount: 5,
        levels: Object.freeze([]),
        template: 'escort_mercy',
        parSeconds: 190,
        requiredBeats: 3,
        rewards: STANDARD_REWARDS
    })
]);

const STORY_BY_SLUG = new Map([
    ...STORY_CATALOG.map((story) => [story.slug, story]),
    ...ARCHIVED_STORIES.map((story) => [story.slug, story])
]);
const ACTIVE_STORY_CATALOG = STORY_CATALOG;
const PLAYABLE_STORIES = Object.freeze(STORY_CATALOG.filter((story) => story.playable && !story.archived));
const PLAYABLE_STORY_SLUGS = Object.freeze(PLAYABLE_STORIES.map((story) => story.slug));
const FIVE_LEVEL_STORY_SLUGS = Object.freeze(
    PLAYABLE_STORIES.filter((story) => story.mode === 'five_level').map((story) => story.slug)
);
const EVERGREEN_FEATURED_SLUGS = Object.freeze(['good-samaritan', 'lost-sheep', 'loaves-and-fishes']);

function getStoryBySlug(slug) {
    if (typeof slug !== 'string') return null;
    const key = slug.trim().toLowerCase();
    return STORY_BY_SLUG.get(key) || null;
}

function getStoryLevel(slug, levelNum) {
    const story = getStoryBySlug(slug);
    if (!story || story.archived || story.mode !== 'five_level' || !Array.isArray(story.levels)) return null;
    const num = Number(levelNum);
    if (!Number.isInteger(num) || num < 1 || num > story.levels.length) return null;
    return story.levels[num - 1] || null;
}

function computeLevelScore({
    levelNum = 1,
    timeLimitSeconds = 240,
    durationSeconds = 240,
    echoFirstTryCount = 0,
    maxStreak = 0,
    spriteFound = false,
    echoGateCount = 3,
    maxCombo = 1,
    bonusRelicsFound = 0,
    maxBonusRelics = 3,
    zeroHitClear = false
} = {}) {
    const lv = Math.max(1, Math.min(5, Math.floor(Number(levelNum) || 1)));
    const limit = Math.max(60, Math.floor(Number(timeLimitSeconds) || 240));
    const dur = Math.max(0, Math.floor(Number(durationSeconds) || 0));
    const maxGates = Math.max(0, Math.floor(Number(echoGateCount) || 0));
    const echoCount = Math.max(0, Math.min(maxGates, Math.floor(Number(echoFirstTryCount) || 0)));
    const streak = Math.max(0, Math.min(20, Math.floor(Number(maxStreak) || 0)));
    const hasSprite = Boolean(spriteFound);
    const clampedCombo = Math.max(1, Math.min(4, Math.floor(Number(maxCombo) || 1)));
    const relicCap = Math.max(0, Math.min(10, Math.floor(Number(maxBonusRelics) || 0)));
    const clampedRelics = Math.max(0, Math.min(relicCap, Math.floor(Number(bonusRelicsFound) || 0)));
    const isZeroHit = Boolean(zeroHitClear);

    const baseScore = 300 + lv * 100;
    const remainingSeconds = Math.max(0, limit - dur);
    const timeBonus = remainingSeconds * 2;
    const echoBonus = echoCount * 120;
    const streakBonus = streak * 40;
    const comboBonus = (clampedCombo - 1) * 75;
    const relicBonus = clampedRelics * 60;
    const zeroHitBonus = isZeroHit ? 100 : 0;
    const spriteBonus = hasSprite ? 200 : 0;
    const totalScore = baseScore + timeBonus + echoBonus + streakBonus + comboBonus + relicBonus + zeroHitBonus + spriteBonus;

    return {
        baseScore,
        timeBonus,
        remainingSeconds,
        echoBonus,
        streakBonus,
        maxCombo: clampedCombo,
        comboBonus,
        bonusRelicsFound: clampedRelics,
        relicBonus,
        zeroHitClear: isZeroHit,
        zeroHitBonus,
        spriteBonus,
        totalScore
    };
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
 * Deterministic all-season evergreen featured story rotation starting with 'good-samaritan'.
 * Strictly rotates ONLY evergreen playable stories ('good-samaritan', 'lost-sheep', 'loaves-and-fishes')
 * and NEVER returns 'journey-to-bethlehem' in any month.
 */
function getFeaturedStorySlug(dateStr) {
    if (!dateStr) {
        return EVERGREEN_FEATURED_SLUGS[0];
    }
    const { month, day } = parseMonthDay(dateStr);
    const idx = Math.abs((month - 1) + Math.floor((day - 1) / 14)) % EVERGREEN_FEATURED_SLUGS.length;
    return EVERGREEN_FEATURED_SLUGS[idx] || 'good-samaritan';
}

/**
 * Backward-compatible alias delegating strictly to getFeaturedStorySlug(dateStr).
 */
function getSeasonalSpotlightSlug(dateStr) {
    return getFeaturedStorySlug(dateStr);
}

module.exports = {
    STORY_CATALOG,
    ACTIVE_STORY_CATALOG,
    ARCHIVED_STORIES,
    PLAYABLE_STORIES,
    PLAYABLE_STORY_SLUGS,
    FIVE_LEVEL_STORY_SLUGS,
    EVERGREEN_FEATURED_SLUGS,
    SAMARITAN_LEVELS,
    FIVE_LEVEL_REWARDS,
    STORY_PASTORAL_DISCLAIMER,
    STORY_LEADERBOARD_DISCLAIMER,
    STORY_DAILY_REPLAY_CAP,
    STORY_MIN_DURATION_SECONDS,
    STORY_MAX_DURATION_SECONDS,
    STORY_LEVEL_MIN_DURATION_SECONDS,
    STORY_LEVEL_MAX_DURATION_SECONDS,
    STORY_DEFAULT_LANTERN_CHARGES,
    getStoryBySlug,
    getStoryLevel,
    computeLevelScore,
    getPlayableStories,
    getFeaturedStorySlug,
    getSeasonalSpotlightSlug
};
