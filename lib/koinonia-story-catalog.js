'use strict';

/**
 * FOG Portal v181 — Koinonia Story Rescue Catalog (Hard-Mode Story Rescue Pilot for
 * The Good Samaritan & The Lost Sheep + All-Season 35-World Wave 1 + Wave 2 Complete:
 * Loaves & Fishes, Road to Emmaus, Parable of the Sower, Daniel's Steady Light &
 * David & the Smooth Stones + Backward-Safe Archived Metadata)
 * lib/koinonia-story-catalog.js
 *
 * 100% International English, plain-English NIrV/NIV-style Scripture wording,
 * warm optional Catholic Catechism life echoes, zero Taglish, zero copyright-infringing
 * text, and strict pastoral safety guardrails (micro-cues <= 8 words, spark hooks <= 14 words,
 * Echo lines <= 14 words, zero free-text inputs, scores & stamps celebrate fun, focus &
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Explore the market stalls and herbalist shop to gather oil, bandages, and water, find hidden Clue Stones, and unlock the City Gate Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 240,
        parSeconds: 165,
        goldTargetScore: 860,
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
            Object.freeze({ id: 'gate1', label: 'Unlock Jerusalem Gate Letter Cipher', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'exit', label: 'Walk through the open city gate', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sam1-r1', label: 'Spice Pouch', x: 5.5, z: -26.0 }),
            Object.freeze({ id: 'sam1-r2', label: 'Merchant Coin', x: -6.0, z: -56.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Luke 10:25–30a',
            title: 'The Steep Road Down from Jerusalem',
            excerpt: 'One day an expert in the law stood up to test Jesus and asked what he must do to inherit eternal life. Jesus pointed him to the greatest command: love God with all your heart and love your neighbor as yourself. Wanting to clarify his duty, the man asked who his neighbor really was. In reply, Jesus began a story about a traveler walking down the steep desert road from Jerusalem to Jericho.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'sam1-cs1',
                x: -7.8,
                z: -28.5,
                label: 'Market Milestone',
                hint: 'The traveler walked steeply downhill from Jerusalem toward an ancient oasis city.'
            }),
            Object.freeze({
                id: 'sam1-cs2',
                x: 8.2,
                z: -59.0,
                label: 'Gatekeeper Tablet',
                hint: 'This seven-letter Judean city begins with J and ends with O.'
            })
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
                gateType: 'letter_cipher',
                progressFrac: 0.72,
                gateStyle: 'hinged_door',
                prompt: 'Spell the downhill city from Jerusalem.',
                cluePrompt: 'Spell the downhill desert city the traveler was walking toward from Jerusalem.',
                answerWord: 'JERICHO',
                decoyLetters: Object.freeze(['A', 'L', 'M', 'S', 'T']),
                verseRef: 'Luke 10:30a',
                echoLine: 'The steep Jericho road was lonely and full of hidden hazards.',
                clueHint: 'Starts with J — the oasis city seventeen miles downhill from Jerusalem.'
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
        scriptureRef: 'Luke 10:30b–32',
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Navigate terraced canyon switchbacks, skip tempting decoy coins, brave brisk dust gusts, and crack 2 Hard-Mode Echo Gates.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 245,
        parSeconds: 175,
        goldTargetScore: 1080,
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
            Object.freeze({ id: 'ravine1', label: 'Crack First Canyon Arch 4-Choice Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'supplies', label: 'Gather water & oil along the switchback', targetType: 'supply' }),
            Object.freeze({ id: 'ravine2', label: 'Unlock High Ravine 8-Word Lock', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'bend', label: 'Reach the wounded traveler’s canyon bend', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sam2-r1', label: 'Sandstone Seal', x: 6.2, z: -28.0 }),
            Object.freeze({ id: 'sam2-r2', label: 'Canyon Lantern Shard', x: -6.4, z: -62.0 }),
            Object.freeze({ id: 'sam2-r3', label: 'Pilgrim Token', x: 5.8, z: -88.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Luke 10:30b–32',
            title: 'Robbers & Two Passersby in the Ravine',
            excerpt: 'Along the narrow ravine, robbers ambushed the traveler. They stripped off his clothes, beat him, and went away leaving him half dead beside the path. A temple priest happened to be going down that same road, saw the man, and crossed to the other side. Soon afterward, a Levite assistant arrived at the place, looked at him, and also passed by on the far side.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'sam2-cs1',
                x: -8.2,
                z: -30.5,
                label: 'Ravine Ledger Stone',
                hint: 'A priest walked past first; a temple assistant from the tribe of Levi walked past second.'
            }),
            Object.freeze({
                id: 'sam2-cs2',
                x: 8.0,
                z: -66.0,
                label: 'Canyon Echo Marker',
                hint: 'Luke 10:30 describes the beaten traveler as left half dead beside the rocky road.'
            })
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
                gateType: 'hard_choice',
                progressFrac: 0.40,
                gateStyle: 'stone_arch',
                prompt: 'Who walked past the wounded traveler second?',
                choices: Object.freeze(['A temple priest', 'A Levite assistant', 'A Roman tax collector', 'A village innkeeper']),
                correctIndex: 1,
                verseRef: 'Luke 10:31–32',
                echoLine: 'Both the priest and the Levite hurried past the wounded man.',
                clueHint: 'First came the priest, then came the temple assistant who served alongside priests.'
            }),
            Object.freeze({
                id: 'sam-2-2',
                gateType: 'word_bank',
                progressFrac: 0.76,
                gateStyle: 'stone_arch',
                prompt: 'Complete Luke 10:30b from the word bank.',
                blankSentence: 'Robbers stripped the traveler, beat him, and went away leaving him half _____.',
                wordBank: Object.freeze(['dead', 'asleep', 'hidden', 'silent', 'trapped', 'blinded', 'waiting', 'bound']),
                answerWord: 'dead',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([1, 2, 4, 6]),
                verseRef: 'Luke 10:30b',
                echoLine: 'Noticing someone in deep distress calls us to pause and care.',
                clueHint: 'A four-letter word showing how dangerously injured the traveler was.'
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
        scriptureRef: 'Luke 10:33–34',
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Escort the wounded traveler through misty woods, pull 2 bridge levers, and solve a Word-Bank Lock and Letter Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 255,
        parSeconds: 185,
        goldTargetScore: 1220,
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
            Object.freeze({ id: 'gate1', label: 'Unlock Briar Clearing 8-Word Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'lever2', label: 'Pull East Lever & cross stream', targetType: 'lever', leverIndex: 1 }),
            Object.freeze({ id: 'oasis', label: 'Solve Pine Gate Cipher & reach camp', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sam3-r1', label: 'Cedar Charm', x: 6.4, z: -42.0 }),
            Object.freeze({ id: 'sam3-r2', label: 'Forest Ember', x: -6.5, z: -72.0 }),
            Object.freeze({ id: 'sam3-r3', label: 'Mossy Signet', x: 6.2, z: -104.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Luke 10:33–34',
            title: 'Compassion & Hands-On Care',
            excerpt: 'Then a Samaritan traveling down the road came to where the injured man lay. When he saw him, he felt deep compassion and stopped right away. He knelt beside the stranger and bandaged his wounds, pouring on olive oil and wine to soothe and cleanse them. Afterward he lifted the man onto his own donkey and brought him safely toward an inn.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'sam3-cs1',
                x: -7.6,
                z: -44.0,
                label: 'Apothecary Bark Stone',
                hint: 'Along with olive oil, ancient travelers poured a fermented grape liquid to cleanse wounds.'
            }),
            Object.freeze({
                id: 'sam3-cs2',
                x: 7.8,
                z: -98.0,
                label: 'Cedar Heart Tablet',
                hint: 'A ten-letter virtue beginning with C meaning deep, active pity for someone hurting.'
            })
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
                gateType: 'word_bank',
                progressFrac: 0.44,
                gateStyle: 'timber_gate',
                prompt: 'Complete Luke 10:34 from the word bank.',
                blankSentence: 'He bandaged the wounds, pouring on olive oil and _____.',
                wordBank: Object.freeze(['wine', 'water', 'honey', 'vinegar', 'myrrh', 'milk', 'balm', 'salt']),
                answerWord: 'wine',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([2, 4, 5, 7]),
                verseRef: 'Luke 10:34a',
                echoLine: 'Mercy shows up with practical, hands-on healing and care.',
                clueHint: 'Paired with olive oil in Luke 10:34 to cleanse open wounds.'
            }),
            Object.freeze({
                id: 'sam-3-2',
                gateType: 'letter_cipher',
                progressFrac: 0.80,
                gateStyle: 'timber_gate',
                prompt: 'Spell what moved the Samaritan.',
                cluePrompt: 'Spell the deep feeling that moved the Samaritan the moment he saw the wounded man.',
                answerWord: 'COMPASSION',
                decoyLetters: Object.freeze(['E', 'T', 'R', 'U']),
                verseRef: 'Luke 10:33',
                echoLine: 'Deep compassion turns noticing a stranger into courageous action.',
                clueHint: 'Starts with COMP — literally meaning to suffer with another person.'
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
        scriptureRef: 'Luke 10:29, 32, 36–37a',
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Explore 3 courtyard wings past brisk watch-lantern beams and solve a 4-Choice Lock, an 8-Word Lock, and a Letter Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 260,
        parSeconds: 195,
        goldTargetScore: 1420,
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
            Object.freeze({ id: 'wing1', label: 'Solve School Wing 4-Choice Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'wing2', label: 'Unlock Timber Wing 8-Word Gate', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'wing3', label: 'Crack Market Wing Letter Cipher', targetType: 'gate', gateIndex: 2 }),
            Object.freeze({ id: 'arch', label: 'Cross the Courtyard Drawbridge Arch', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sam4-r1', label: 'Scholar Scroll', x: -7.5, z: -28.0 }),
            Object.freeze({ id: 'sam4-r2', label: 'Courtyard Key', x: 7.5, z: -84.0 }),
            Object.freeze({ id: 'sam4-r3', label: 'Lantern Crest', x: -6.8, z: -112.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Luke 10:29, 32, 36–37a',
            title: 'Who Proved to Be a Neighbor?',
            excerpt: 'Earlier in the conversation, the legal expert wanted to justify himself, so he asked Jesus, "And who is my neighbor?" After telling how the priest and the Levite both passed by while the Samaritan stopped to care, Jesus turned the question around. He asked which of the three proved to be a neighbor to the man who fell into the hands of robbers. The expert answered, "The one who had mercy on him."'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'sam4-cs1',
                x: -8.6,
                z: -54.0,
                label: 'Courtyard Bench Plaque',
                hint: 'Luke 10:29 notes the legal expert asked his question because he wanted to justify himself.'
            }),
            Object.freeze({
                id: 'sam4-cs2',
                x: 8.6,
                z: -102.0,
                label: 'Temple Pillar Relief',
                hint: 'The second passerby belonged to the tribe of Levi — six letters starting with L.'
            })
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
                gateType: 'hard_choice',
                progressFrac: 0.28,
                gateStyle: 'drawbridge',
                prompt: 'Why did the expert ask about neighbors?',
                choices: Object.freeze([
                    'To justify himself before Jesus',
                    'To ask for directions to Jericho',
                    'To invite Jesus to a feast',
                    'To learn temple travel rules'
                ]),
                correctIndex: 0,
                verseRef: 'Luke 10:29',
                echoLine: 'Mercy looks for who needs help instead of drawing limits.',
                clueHint: 'Luke 10:29 says he hoped to show he was already doing enough.'
            }),
            Object.freeze({
                id: 'sam-4-2',
                gateType: 'word_bank',
                progressFrac: 0.56,
                gateStyle: 'hinged_door',
                prompt: 'Complete Luke 10:36 from the word bank.',
                blankSentence: 'Which of these three proved to be a _____ to the man attacked by robbers?',
                wordBank: Object.freeze(['neighbor', 'guardian', 'merchant', 'messenger', 'teacher', 'soldier', 'traveler', 'witness']),
                answerWord: 'neighbor',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([2, 3, 5, 7]),
                verseRef: 'Luke 10:36',
                echoLine: 'Being a true neighbor crosses barriers with everyday kindness.',
                clueHint: 'The exact word from the legal expert’s opening question in Luke 10:29.'
            }),
            Object.freeze({
                id: 'sam-4-3',
                gateType: 'letter_cipher',
                progressFrac: 0.82,
                gateStyle: 'drawbridge',
                prompt: 'Spell the second passerby’s title.',
                cluePrompt: 'Spell the six-letter title of the second temple helper who looked at the wounded man and passed by.',
                answerWord: 'LEVITE',
                decoyLetters: Object.freeze(['A', 'R', 'S', 'O', 'N']),
                verseRef: 'Luke 10:32',
                echoLine: 'Knowing Scripture matters most when we live out its mercy.',
                clueHint: 'A member of the tribe of Levi who assisted priests in worship.'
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
        scriptureRef: 'Luke 10:35–37b',
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Brave brisk outer gusts into the timber-framed Inn, complete 4 care stations, and crack 2 tough Letter Ciphers plus a 4-Choice Lock.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 270,
        parSeconds: 205,
        goldTargetScore: 1580,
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
            Object.freeze({ id: 'approach', label: 'Crack Outer Cipher & open Inn Doors', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'care1', label: 'Clean & bandage wounds inside the Inn', targetType: 'station', stationIndex: 1 }),
            Object.freeze({ id: 'care2', label: 'Rest at guest bed & leave 2 silver coins', targetType: 'station', stationIndex: 3 }),
            Object.freeze({ id: 'sunrise', label: 'Solve Sunrise Cipher & finish journey', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sam5-r1', label: 'Traveler’s Flask', x: 6.4, z: -22.0 }),
            Object.freeze({ id: 'sam5-r2', label: 'Hearth Amber', x: -6.5, z: -48.0 }),
            Object.freeze({ id: 'sam5-r3', label: 'Silver Denarius', x: 6.2, z: -72.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Luke 10:35–37b',
            title: 'Two Silver Coins & Faithful Care',
            excerpt: 'The next morning the Samaritan took out two silver denarii and gave them to the innkeeper. "Look after him," he said, "and when I return, I will repay any extra expense you may have." Jesus concluded the parable by asking who acted as a true neighbor to the wounded man. When the legal expert replied, "The one who had mercy on him," Jesus said, "Go and do likewise."'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'sam5-cs1',
                x: -7.8,
                z: -24.0,
                label: 'Roman Coin Ledger',
                hint: 'Each Roman silver day-wage coin was a denarius — the plural ends in double I.'
            }),
            Object.freeze({
                id: 'sam5-cs2',
                x: 8.2,
                z: -112.0,
                label: 'Guest Registry Plaque',
                hint: 'Nine letters: the person who keeps the roadside inn and cared for the guest.'
            })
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
                gateType: 'letter_cipher',
                progressFrac: 0.26,
                gateStyle: 'stone_arch',
                prompt: 'Spell the two silver coins paid.',
                cluePrompt: 'Spell the plural name of the two Roman silver coins given for the traveler’s care.',
                answerWord: 'DENARII',
                decoyLetters: Object.freeze(['S', 'O', 'T', 'L', 'M']),
                verseRef: 'Luke 10:35a',
                echoLine: 'Generous love gives willingly without keeping score of the cost.',
                clueHint: 'Plural of denarius — seven letters ending with II.'
            }),
            Object.freeze({
                id: 'sam-5-2',
                gateType: 'hard_choice',
                progressFrac: 0.64,
                gateStyle: 'inn_arch',
                prompt: 'What did the Samaritan promise the host?',
                choices: Object.freeze([
                    'To repay any extra expense on his return',
                    'To stay at the inn for seven full days',
                    'To send a temple priest back with silver',
                    'To ask the wounded man to repay him later'
                ]),
                correctIndex: 0,
                verseRef: 'Luke 10:35b',
                echoLine: 'Faithful mercy stays committed beyond the first moment of help.',
                clueHint: 'He promised to settle any additional care costs when he passed back through.'
            }),
            Object.freeze({
                id: 'sam-5-3',
                gateType: 'letter_cipher',
                progressFrac: 0.90,
                gateStyle: 'hinged_door',
                prompt: 'Spell who cared for the guest.',
                cluePrompt: 'Spell the nine-letter title of the host entrusted with two silver coins to look after the traveler.',
                answerWord: 'INNKEEPER',
                decoyLetters: Object.freeze(['A', 'S', 'T', 'O']),
                verseRef: 'Luke 10:35',
                echoLine: 'Go and do likewise—bring steady mercy into every day.',
                clueHint: 'Compound word combining INN + KEEPER.'
            })
        ]),
        skyStart: Object.freeze({ top: '#0F172A', mid: '#7C2D12', bottom: '#EA580C', fogColor: '#3B2020' }),
        skyEnd: Object.freeze({ top: '#0284C7', mid: '#F59E0B', bottom: '#FEF9C3', fogColor: '#8B5E3C' })
    })
]);

const LOST_SHEEP_LEVELS = Object.freeze([
    Object.freeze({
        levelNum: 1,
        title: 'Morning Sheepfold & Gatehouse',
        locationName: 'Morning Sheepfold & Gatehouse',
        zoneBadge: 'Sheepfold Yard',
        dioramaType: 'sheepfold_yard',
        scriptureRef: 'Luke 15:1–3',
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Gather your shepherd staff, counting bell, and lantern oil in the walled sheepfold, find hidden Clue Stones, and unlock the 8-Word Gatehouse Lock.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 240,
        parSeconds: 165,
        goldTargetScore: 860,
        trailLengthUnits: 112,
        hazardsCount: 2,
        hazardTypes: Object.freeze(['wind_gust', 'wind_gust']),
        hazards: Object.freeze([
            Object.freeze({ id: 'sheep1-h1', type: 'wind_gust', x: 1.4, z: -26, amp: 3.9, speed: 1.25, radius: 1.65 }),
            Object.freeze({ id: 'sheep1-h2', type: 'wind_gust', x: -1.6, z: -56, amp: 4.1, speed: 1.35, radius: 1.65 })
        ]),
        collectiblesCount: 3,
        supplies: Object.freeze([
            Object.freeze({ key: 'shepherd_staff', label: 'Oak Shepherd Staff', x: -5.0, z: -18.0 }),
            Object.freeze({ key: 'counting_bell', label: 'Bronze Counting Bell', x: 5.4, z: -38.0 }),
            Object.freeze({ key: 'lantern_oil', label: 'Gatehouse Lantern Oil', x: -4.2, z: -54.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'staff', label: 'Gather oak staff by the sheepfold troughs', targetType: 'supply', supplyIndex: 0 }),
            Object.freeze({ id: 'bell', label: 'Collect counting bell & gatehouse oil', targetType: 'supply', supplyIndex: 1 }),
            Object.freeze({ id: 'gate1', label: 'Unlock Gatehouse 8-Word Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'exit', label: 'Step out onto the morning ridge trail', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sheep1-r1', label: 'Woven Sling', x: 6.2, z: -26.0 }),
            Object.freeze({ id: 'sheep1-r2', label: 'Pasture Whistle', x: -6.2, z: -60.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Luke 15:1–3',
            title: 'A Welcoming Table & a Parable',
            excerpt: 'Crowds of tax collectors and sinners were gathering close around Jesus to hear his teaching. Seeing this, the Pharisees and the teachers of the law began to mutter in disapproval. "This man welcomes sinners and eats with them," they complained. In answer to their grumbling, Jesus told them a gentle parable about a shepherd and a missing lamb.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'sheep1-cs1',
                x: -8.0,
                z: -28.0,
                label: 'Gatehouse Hearth Stone',
                hint: 'Critics grumbled because Jesus shared everyday meals at the table with outsiders.'
            }),
            Object.freeze({
                id: 'sheep1-cs2',
                x: 8.0,
                z: -58.0,
                label: 'Table Fellowship Marker',
                hint: 'A four-letter present-tense verb from Luke 15:2: he welcomes sinners and ____ with them.'
            })
        ]),
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        spriteHint: 'Peek inside the stone hay-loft alcove beside the western sheepfold wall.',
        hiddenSpritePos: Object.freeze({ x: -12.6, y: 1.15, z: -40.0, hint: 'Peek inside the stone hay-loft alcove beside the western sheepfold wall.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Pasture Troughs', progressFrac: 0.28, x: 0, z: -22, cue: 'Count the flock inside the morning pen.' }),
            Object.freeze({ index: 2, label: 'Hay-Loft Yard', progressFrac: 0.56, x: 0, z: -48, cue: 'Gather your bell and lantern oil.' }),
            Object.freeze({ index: 3, label: 'Gatehouse Arch', progressFrac: 0.96, x: 0, z: -90, cue: 'Step bravely toward the open hills.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sheep-1-1',
                gateType: 'word_bank',
                progressFrac: 0.72,
                gateStyle: 'hinged_door',
                prompt: 'Complete Luke 15:2 from the word bank.',
                blankSentence: 'Critics muttered that Jesus welcomes sinners and _____ with them.',
                wordBank: Object.freeze(['eats', 'travels', 'prays', 'sings', 'walks', 'argues', 'hides', 'trades']),
                answerWord: 'eats',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([2, 3, 6, 7]),
                verseRef: 'Luke 15:1–2',
                echoLine: 'Jesus warmly welcomes everyone who comes close to listen.',
                clueHint: 'Sharing food at a table was the strongest sign of friendship in Jesus’ day.'
            })
        ]),
        skyStart: Object.freeze({ top: '#1E3A8A', mid: '#3B82F6', bottom: '#FDE68A', fogColor: '#3F5E4D' }),
        skyEnd: Object.freeze({ top: '#0284C7', mid: '#65A30D', bottom: '#FEF3C7', fogColor: '#4D6B53' })
    }),
    Object.freeze({
        levelNum: 2,
        title: 'Windy Ridge & Stone Trails',
        locationName: 'Windy Ridge & Stone Trails',
        zoneBadge: 'Windy Ridge',
        dioramaType: 'hillside_terraces',
        scriptureRef: 'Luke 15:2–4a',
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Climb stepped hillside terraces, skip shiny decoy bells, pull the pasture lever, and crack a 4-Choice Lock and Letter Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 245,
        parSeconds: 175,
        goldTargetScore: 1080,
        trailLengthUnits: 126,
        hazardsCount: 3,
        hazardTypes: Object.freeze(['wind_gust', 'wind_gust', 'wind_gust']),
        hazards: Object.freeze([
            Object.freeze({ id: 'sheep2-h1', type: 'wind_gust', x: -1.4, z: -28, amp: 4.3, speed: 1.35, radius: 1.7 }),
            Object.freeze({ id: 'sheep2-h2', type: 'wind_gust', x: 1.8, z: -70, amp: 4.5, speed: 1.45, radius: 1.75 }),
            Object.freeze({ id: 'sheep2-h3', type: 'wind_gust', x: -1.2, z: -94, amp: 4.4, speed: 1.55, radius: 1.75 })
        ]),
        collectiblesCount: 4,
        supplies: Object.freeze([
            Object.freeze({ key: 'hoofprint_1', label: 'Fresh Hoofprint Clue', x: -2.6, z: -18.0 }),
            Object.freeze({ key: 'cairn_wool', label: 'Cairn Wool Strand', x: 2.8, z: -42.0 }),
            Object.freeze({ key: 'trail_marker', label: 'Terrace Trail Marker', x: -2.4, z: -76.0 }),
            Object.freeze({ key: 'ridge_flask', label: 'Ridge Dew Flask', x: 2.6, z: -102.0 })
        ]),
        bridgeLevers: Object.freeze([
            Object.freeze({ id: 'pasture-stile', label: 'Pasture Terrace Lever', leverX: -4.8, leverZ: -54.0, bridgeX: 0, bridgeZ: -60.5 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'gate1', label: 'Solve Lower Terrace 4-Choice Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'lever1', label: 'Pull Pasture Terrace Lever to bridge gap', targetType: 'lever', leverIndex: 0 }),
            Object.freeze({ id: 'gate2', label: 'Crack High Cairn Letter Cipher', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'ridge', label: 'Cross the windy ridge overlook', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sheep2-r1', label: 'Shepherd Cairn Stone', x: 6.4, z: -28.0 }),
            Object.freeze({ id: 'sheep2-r2', label: 'Terrace Sun Medallion', x: -6.5, z: -68.0 }),
            Object.freeze({ id: 'sheep2-r3', label: 'Ridge Horn Token', x: 6.0, z: -96.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Luke 15:2–4a',
            title: 'Counting Every One of the Hundred',
            excerpt: 'When the Pharisees and teachers of the law complained about the people listening to Jesus, he asked them to picture a faithful shepherd watching over one hundred sheep. Even with ninety-nine accounted for, he immediately noticed that one small sheep had wandered off. Not willing to lose even a single member of the flock, he set out at once to search.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'sheep2-cs1',
                x: -8.0,
                z: -30.0,
                label: 'Ridge Watch Stone',
                hint: 'Luke 15:2 names two religious groups who grumbled: the Pharisees and the teachers of the law.'
            }),
            Object.freeze({
                id: 'sheep2-cs2',
                x: 8.2,
                z: -74.0,
                label: 'Flock Cairn Tablet',
                hint: 'Eight letters beginning with SH — the caretaker who guards and guides the flock.'
            })
        ]),
        hasDetourCoins: true,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        spriteHint: 'Search behind the stacked stone cairn on the eastern hillside ledge.',
        hiddenSpritePos: Object.freeze({ x: 13.2, y: 1.15, z: -64.0, hint: 'Search behind the stacked stone cairn on the eastern hillside ledge.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Lower Stone Terrace', progressFrac: 0.30, x: -1.0, z: -32, cue: 'Follow real hoofprints past shiny decoys.' }),
            Object.freeze({ index: 2, label: 'Pasture Stile Crossing', progressFrac: 0.62, x: 1.0, z: -72, cue: 'Keep climbing steady against ridge gusts.' }),
            Object.freeze({ index: 3, label: 'Cairn Overlook', progressFrac: 0.96, x: 0, z: -112, cue: 'Enter the misty woodland thicket ahead.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sheep-2-1',
                gateType: 'hard_choice',
                progressFrac: 0.36,
                gateStyle: 'stone_arch',
                prompt: 'Who muttered when sinners gathered near Jesus?',
                choices: Object.freeze([
                    'The Pharisees and teachers of the law',
                    'The fishermen along Lake Galilee',
                    'The shepherds guarding the village pen',
                    'The Roman guards at the city gate'
                ]),
                correctIndex: 0,
                verseRef: 'Luke 15:2',
                echoLine: 'Jesus told this parable to reveal God’s welcoming heart.',
                clueHint: 'Religious leaders and Scripture scholars who questioned Jesus’ hospitality.'
            }),
            Object.freeze({
                id: 'sheep-2-2',
                gateType: 'letter_cipher',
                progressFrac: 0.78,
                gateStyle: 'stone_arch',
                prompt: 'Spell the caretaker of the flock.',
                cluePrompt: 'Spell the eight-letter title of the caretaker who notices one missing lamb out of a hundred.',
                answerWord: 'SHEPHERD',
                decoyLetters: Object.freeze(['A', 'I', 'L', 'T', 'N']),
                verseRef: 'Luke 15:4',
                echoLine: 'Every single person is known by the Good Shepherd.',
                clueHint: 'Starts with SHEP and ends with HERD.'
            })
        ]),
        skyStart: Object.freeze({ top: '#1E3A8A', mid: '#4D7C0F', bottom: '#FDE68A', fogColor: '#3E5641' }),
        skyEnd: Object.freeze({ top: '#312E81', mid: '#0D9488', bottom: '#FDBA74', fogColor: '#3B4F52' })
    }),
    Object.freeze({
        levelNum: 3,
        title: 'Misty Thicket & Bramble Maze',
        locationName: 'Misty Thicket & Bramble Maze',
        zoneBadge: 'Misty Thicket',
        dioramaType: 'misty_thicket_search',
        scriptureRef: 'Luke 15:4',
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Navigate the misty woodland maze by lantern posts, follow golden bleat rings to wool clues, and unlock an 8-Word Lock and Letter Cipher.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 255,
        parSeconds: 185,
        goldTargetScore: 1220,
        trailLengthUnits: 138,
        hazardsCount: 3,
        hazardTypes: Object.freeze(['shadow_wave', 'wind_gust', 'shadow_wave']),
        hazards: Object.freeze([
            Object.freeze({ id: 'sheep3-h1', type: 'shadow_wave', x: 0.6, z: -38, amp: 4.1, speed: 1.35, radius: 1.8 }),
            Object.freeze({ id: 'sheep3-h2', type: 'wind_gust', x: -1.4, z: -72, amp: 4.4, speed: 1.48, radius: 1.75 }),
            Object.freeze({ id: 'sheep3-h3', type: 'shadow_wave', x: 1.2, z: -104, amp: 4.2, speed: 1.55, radius: 1.8 })
        ]),
        collectiblesCount: 4,
        supplies: Object.freeze([
            Object.freeze({ key: 'wool_west', label: 'West Bramble Wool Tuft', x: -5.4, z: -22.0 }),
            Object.freeze({ key: 'wool_post', label: 'Lantern Post Wool Tuft', x: 5.4, z: -48.0 }),
            Object.freeze({ key: 'wool_hollow', label: 'Cedar Hollow Wool Tuft', x: -5.2, z: -84.0 }),
            Object.freeze({ key: 'wool_arch', label: 'Mossy Arch Wool Tuft', x: 4.8, z: -112.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'wool1', label: 'Follow bleat ping to first wool tuft', targetType: 'supply', supplyIndex: 0 }),
            Object.freeze({ id: 'gate1', label: 'Unlock Bramble Clearing 8-Word Lock', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'wool2', label: 'Gather deeper wool-tuft clues in alcoves', targetType: 'supply', supplyIndex: 2 }),
            Object.freeze({ id: 'cave', label: 'Solve Hollow Gate Cipher & enter Caves', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sheep3-r1', label: 'Dewdrop Amber', x: 7.0, z: -38.0 }),
            Object.freeze({ id: 'sheep3-r2', label: 'Thicket Lantern Key', x: -7.2, z: -74.0 }),
            Object.freeze({ id: 'sheep3-r3', label: 'Cedar Shepherd Ring', x: 6.8, z: -106.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Luke 15:4',
            title: 'Leaving the Ninety-Nine to Search',
            excerpt: 'Jesus asked, "Suppose one of you has a hundred sheep and loses one of them. Doesn’t he leave the ninety-nine in the open country and rugged wilderness to go after the lost sheep until he finds it?" Through chilly mist, thick brambles, and tangled hills, the shepherd listens closely for one faint bleat calling out from the shadows.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'sheep3-cs1',
                x: -8.2,
                z: -40.0,
                label: 'Bramble Trail Stone',
                hint: 'Luke 15:4 says the ninety-nine rest safely in the open country while the search begins.'
            }),
            Object.freeze({
                id: 'sheep3-cs2',
                x: 8.2,
                z: -94.0,
                label: 'Misty Cedar Tablet',
                hint: 'Ten letters starting with WILD — untamed hills outside the village walls.'
            })
        ]),
        hasBleatBeacon: true,
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        spriteHint: 'Look inside the lantern-lit cedar hollow on the far western bramble bend.',
        hiddenSpritePos: Object.freeze({ x: -13.4, y: 1.15, z: -68.0, hint: 'Look inside the lantern-lit cedar hollow on the far western bramble bend.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Lantern Bramble Fork', progressFrac: 0.28, x: 0, z: -36, cue: 'Listen for the soft golden bleat ring.' }),
            Object.freeze({ index: 2, label: 'Misty Cedar Clearing', progressFrac: 0.64, x: 0, z: -80, cue: 'Check side alcoves for white wool tufts.' }),
            Object.freeze({ index: 3, label: 'Echo Cavern Mouth', progressFrac: 0.96, x: 0, z: -124, cue: 'The lamb calls from the cavern ledges!' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sheep-3-1',
                gateType: 'word_bank',
                progressFrac: 0.44,
                gateStyle: 'timber_gate',
                prompt: 'Complete Luke 15:4 from the word bank.',
                blankSentence: 'He leaves the ninety-nine in the open _____ and goes after the lost sheep.',
                wordBank: Object.freeze(['country', 'market', 'harbor', 'courtyard', 'vineyard', 'temple', 'valley', 'orchard']),
                answerWord: 'country',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([1, 2, 5, 7]),
                verseRef: 'Luke 15:4a',
                echoLine: 'Patient love leaves comfort behind to seek one lost lamb.',
                clueHint: 'Paired with "open" in Luke 15:4 to describe the pastureland.'
            }),
            Object.freeze({
                id: 'sheep-3-2',
                gateType: 'letter_cipher',
                progressFrac: 0.80,
                gateStyle: 'timber_gate',
                prompt: 'Spell the untamed open hills.',
                cluePrompt: 'Spell the ten-letter word for the untamed open land where the ninety-nine remain.',
                answerWord: 'WILDERNESS',
                decoyLetters: Object.freeze(['A', 'O', 'T', 'M']),
                verseRef: 'Luke 15:4',
                echoLine: 'Steady patience searches through rough hills until the lamb is safe.',
                clueHint: 'Begins with WILD and ends with NESS.'
            })
        ]),
        skyStart: Object.freeze({ top: '#1E1B4B', mid: '#312E81', bottom: '#A78BFA', fogColor: '#28254B' }),
        skyEnd: Object.freeze({ top: '#1E293B', mid: '#4C1D95', bottom: '#FDBA74', fogColor: '#312E59' })
    }),
    Object.freeze({
        levelNum: 4,
        title: 'Echo Caves & Ledge Bridges',
        locationName: 'Echo Caves & Ledge Bridges',
        zoneBadge: 'Echo Caves',
        dioramaType: 'cliff_cave_alcoves',
        scriptureRef: 'Luke 15:4b–6a',
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Cross cavern ledges past brisk hazards, solve a 4-Choice Lock, Letter Cipher, and 8-Word Lock, and comfort the lost lamb.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 260,
        parSeconds: 195,
        goldTargetScore: 1420,
        trailLengthUnits: 144,
        hazardsCount: 4,
        hazardTypes: Object.freeze(['watch_beam', 'wind_gust', 'shadow_wave', 'wind_gust']),
        hazards: Object.freeze([
            Object.freeze({ id: 'sheep4-h1', type: 'watch_beam', x: 0, z: -26, amp: 3.4, speed: 1.4, radius: 2.0 }),
            Object.freeze({ id: 'sheep4-h2', type: 'wind_gust', x: -1.8, z: -58, amp: 4.4, speed: 1.52, radius: 1.75 }),
            Object.freeze({ id: 'sheep4-h3', type: 'shadow_wave', x: 1.4, z: -88, amp: 4.3, speed: 1.6, radius: 1.85 }),
            Object.freeze({ id: 'sheep4-h4', type: 'wind_gust', x: -1.0, z: -116, amp: 4.2, speed: 1.65, radius: 1.75 })
        ]),
        collectiblesCount: 4,
        careStations: Object.freeze([
            Object.freeze({ id: 'comfort_lamb', label: 'Comfort & Lift the Lost Lamb', x: 0.0, z: -125.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'cave1', label: 'Solve First Cavern 4-Choice Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'cave2', label: 'Crack Ledge Bridge Letter Cipher', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'cave3', label: 'Unlock Inner Grotto 8-Word Lock & lift lamb', targetType: 'station', stationIndex: 0 }),
            Object.freeze({ id: 'return', label: 'Carry the found lamb out toward home', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sheep4-r1', label: 'Quartz Cavern Crystal', x: -7.4, z: -30.0 }),
            Object.freeze({ id: 'sheep4-r2', label: 'Echo Stone Seal', x: 7.4, z: -78.0 }),
            Object.freeze({ id: 'sheep4-r3', label: 'Grotto Lantern Gem', x: -6.8, z: -112.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Luke 15:4b–6a',
            title: 'Found & Lifted with Joy',
            excerpt: 'The determined shepherd refuses to turn back early; he keeps searching until he finds it. The moment he spots the frightened lamb tucked inside the rocky cleft, he does not scold or hurry it along. Instead, he joyfully lifts the sheep onto his shoulders and carries it safely all the way home.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'sheep4-cs1',
                x: -8.6,
                z: -56.0,
                label: 'Cavern Arch Carving',
                hint: 'Nine letters: the sturdy part of the body where the shepherd carries the tired lamb.'
            }),
            Object.freeze({
                id: 'sheep4-cs2',
                x: 8.6,
                z: -98.0,
                label: 'Grotto Waystone',
                hint: 'After lifting the lamb joyfully, the shepherd heads straight back home.'
            })
        ]),
        hasBleatBeacon: true,
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: true,
        slowerEscort: false,
        spriteHint: 'Peek inside the glowing crystal side grotto along the eastern cavern wall.',
        hiddenSpritePos: Object.freeze({ x: 13.4, y: 1.15, z: -76.0, hint: 'Peek inside the glowing crystal side grotto along the eastern cavern wall.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Outer Cavern Ledge', progressFrac: 0.28, x: 0, z: -36, cue: 'Search the first rocky cave alcove.' }),
            Object.freeze({ index: 2, label: 'Misty Arch Span', progressFrac: 0.60, x: 0, z: -80, cue: 'Cross the stone arch toward the bleat.' }),
            Object.freeze({ index: 3, label: 'Sheltered Lamb Grotto', progressFrac: 0.96, x: 0, z: -130, cue: 'Lift the found lamb with joyful care!' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sheep-4-1',
                gateType: 'hard_choice',
                progressFrac: 0.28,
                gateStyle: 'stone_arch',
                prompt: 'How long does the shepherd keep searching?',
                choices: Object.freeze([
                    'Until he finds it',
                    'Until evening shadows fall',
                    'Until he reaches the ridge',
                    'Until neighbors come to help'
                ]),
                correctIndex: 0,
                verseRef: 'Luke 15:4b',
                echoLine: 'God’s mercy never gives up searching until the lost is found.',
                clueHint: 'Luke 15:4 sets no time limit — only one clear goal.'
            }),
            Object.freeze({
                id: 'sheep-4-2',
                gateType: 'letter_cipher',
                progressFrac: 0.56,
                gateStyle: 'drawbridge',
                prompt: 'Spell where he carries the lamb.',
                cluePrompt: 'Spell where the joyful shepherd lifts the tired sheep to carry it safely back.',
                answerWord: 'SHOULDERS',
                decoyLetters: Object.freeze(['A', 'N', 'T', 'I']),
                verseRef: 'Luke 15:5',
                echoLine: 'He joyfully lifts the weary lamb onto his own shoulders.',
                clueHint: 'Nine letters starting with SH — plural.'
            }),
            Object.freeze({
                id: 'sheep-4-3',
                gateType: 'word_bank',
                progressFrac: 0.80,
                gateStyle: 'hinged_door',
                prompt: 'Complete Luke 15:5–6 from the word bank.',
                blankSentence: 'He joyfully puts the found sheep on his shoulders and goes _____.',
                wordBank: Object.freeze(['home', 'west', 'south', 'alone', 'quietly', 'back', 'down', 'away']),
                answerWord: 'home',
                correctIndex: 0,
                decoyEliminateIndices: Object.freeze([1, 2, 4, 7]),
                verseRef: 'Luke 15:5–6',
                echoLine: 'Being found brings gentle strength for the whole journey home.',
                clueHint: 'Where his friends and neighbors wait to celebrate.'
            })
        ]),
        skyStart: Object.freeze({ top: '#0F172A', mid: '#334155', bottom: '#F59E0B', fogColor: '#1E293B' }),
        skyEnd: Object.freeze({ top: '#1E3A8A', mid: '#D97706', bottom: '#FEF3C7', fogColor: '#475569' })
    }),
    Object.freeze({
        levelNum: 5,
        title: 'Village Celebration Hall',
        locationName: 'Village Celebration Hall',
        zoneBadge: 'Village Hall',
        dioramaType: 'village_feast_return',
        scriptureRef: 'Luke 15:6–7',
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        goalSummary: 'Escort the rescued lamb into the Celebration Hall, light 3 joy braziers, and solve 2 finale Letter Ciphers.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 270,
        parSeconds: 205,
        goldTargetScore: 1580,
        trailLengthUnits: 152,
        hazardsCount: 4,
        hazardTypes: Object.freeze(['wind_gust', 'shadow_wave', 'wind_gust', 'shadow_wave']),
        hazards: Object.freeze([
            Object.freeze({ id: 'sheep5-h1', type: 'wind_gust', x: -1.5, z: -22, amp: 4.4, speed: 1.5, radius: 1.75 }),
            Object.freeze({ id: 'sheep5-h2', type: 'shadow_wave', x: 1.6, z: -48, amp: 4.5, speed: 1.58, radius: 1.85 }),
            Object.freeze({ id: 'sheep5-h3', type: 'wind_gust', x: -1.2, z: -72, amp: 4.3, speed: 1.64, radius: 1.75 }),
            Object.freeze({ id: 'sheep5-h4', type: 'shadow_wave', x: 0.9, z: -88, amp: 4.1, speed: 1.68, radius: 1.85 })
        ]),
        collectiblesCount: 4,
        careStations: Object.freeze([
            Object.freeze({ id: 'brazier_porch', label: 'Light Porch Welcome Brazier', x: -4.2, z: -104.0 }),
            Object.freeze({ id: 'brazier_hearth', label: 'Light Hearthside Neighbors Brazier', x: 4.2, z: -116.0 }),
            Object.freeze({ id: 'brazier_feast', label: 'Light Banquet Feast Brazier', x: -3.8, z: -127.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'escort', label: 'Crack Village Lane Cipher with lamb', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'brazier1', label: 'Light Porch & Hearthside Joy Braziers', targetType: 'station', stationIndex: 1 }),
            Object.freeze({ id: 'brazier3', label: 'Light the Banquet Feast Brazier', targetType: 'station', stationIndex: 2 }),
            Object.freeze({ id: 'rejoice', label: 'Solve Final Rejoice Cipher & celebrate', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sheep5-r1', label: 'Olive Garland Crown', x: 6.4, z: -24.0 }),
            Object.freeze({ id: 'sheep5-r2', label: 'Festival Oil Lamp', x: -6.5, z: -52.0 }),
            Object.freeze({ id: 'sheep5-r3', label: 'Homecoming Bell', x: 6.2, z: -76.0 })
        ]),
        storyScroll: Object.freeze({
            ref: 'Luke 15:6–7',
            title: 'Heaven’s Joy Over One Found Soul',
            excerpt: 'When the shepherd arrives home, he calls his friends and neighbors together to share the good news. "Rejoice with me," he says, "for I have found my lost sheep!" Jesus told the crowd that in the same way there is greater joy in heaven over one sinner who turns back to God than over ninety-nine righteous people who do not need to repent.'
        }),
        clueStones: Object.freeze([
            Object.freeze({
                id: 'sheep5-cs1',
                x: -8.0,
                z: -50.0,
                label: 'Village Welcome Arch',
                hint: 'Nine letters: the people who live nearby, invited together with the shepherd’s friends.'
            }),
            Object.freeze({
                id: 'sheep5-cs2',
                x: 8.2,
                z: -112.0,
                label: 'Banquet Song Tablet',
                hint: 'Seven letters starting with REJ — a joyful celebration word spoken in Luke 15:6.'
            })
        ]),
        hasCompanionLamb: true,
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: true,
        hasDawnFlare: true,
        spriteHint: 'Check the warm garlanded pantry alcove along the western Village Hall wall.',
        hiddenSpritePos: Object.freeze({ x: -11.4, y: 1.15, z: -118.0, hint: 'Check the warm garlanded pantry alcove along the western Village Hall wall.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Garlanded Village Lane', progressFrac: 0.30, x: 0, z: -38, cue: 'Guide the little lamb gently toward home.' }),
            Object.freeze({ index: 2, label: 'Celebration Hall Entrance', progressFrac: 0.68, x: 0, z: -100, cue: 'Light all three celebration braziers inside!' }),
            Object.freeze({ index: 3, label: 'Homecoming Terrace', progressFrac: 0.97, x: 0, z: -144, cue: 'Rejoice together—the lost lamb is home!' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sheep-5-1',
                gateType: 'letter_cipher',
                progressFrac: 0.56,
                gateStyle: 'stone_arch',
                prompt: 'Spell who is invited with friends.',
                cluePrompt: 'Spell the people the shepherd calls together with his friends upon arriving home.',
                answerWord: 'NEIGHBORS',
                decoyLetters: Object.freeze(['A', 'T', 'L', 'M']),
                verseRef: 'Luke 15:6a',
                echoLine: 'Returning home calls friends and neighbors together in joyful celebration.',
                clueHint: 'Nine letters, plural — people living right next door.'
            }),
            Object.freeze({
                id: 'sheep-5-2',
                gateType: 'letter_cipher',
                progressFrac: 0.90,
                gateStyle: 'hinged_door',
                prompt: 'Spell the joyful invitation word.',
                cluePrompt: 'Spell what the shepherd invites everyone to do when the lost lamb is found.',
                answerWord: 'REJOICE',
                decoyLetters: Object.freeze(['A', 'S', 'T', 'N', 'L']),
                verseRef: 'Luke 15:6–7',
                echoLine: 'Heaven rejoices with great joy whenever one lost person returns.',
                clueHint: 'Seven letters meaning to celebrate with deep gladness.'
            })
        ]),
        skyStart: Object.freeze({ top: '#1E1B4B', mid: '#9A3412', bottom: '#FB923C', fogColor: '#3B2838' }),
        skyEnd: Object.freeze({ top: '#0284C7', mid: '#F59E0B', bottom: '#FEF9C3', fogColor: '#8B5E3C' })
    })
]);

const LOAVES_AND_FISHES_LEVELS = Object.freeze([
    Object.freeze({
        levelNum: 1,
        title: 'Galilean Shore & Fishing Pier',
        locationName: 'Galilean Shore & Fishing Pier',
        zoneBadge: 'Fishing Pier',
        dioramaType: 'lakeside_shore_gathering',
        scriptureRef: 'John 6:1–5',
        goalSummary: 'Explore the wooden pier, moored boats, and woven nets to gather shoreline baskets and water jugs, then open the Uphill Echo Gate.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 240,
        parSeconds: 185,
        goldTargetScore: 760,
        trailLengthUnits: 112,
        hazardsCount: 2,
        hazardTypes: Object.freeze(['wind_gust', 'wind_gust']),
        hazards: Object.freeze([
            Object.freeze({ id: 'loaves1-h1', type: 'wind_gust', x: -1.4, z: -26, amp: 3.9, speed: 1.25, radius: 1.65 }),
            Object.freeze({ id: 'loaves1-h2', type: 'wind_gust', x: 1.6, z: -56, amp: 4.1, speed: 1.35, radius: 1.65 })
        ]),
        collectiblesCount: 3,
        supplies: Object.freeze([
            Object.freeze({ key: 'reed_basket', label: 'Woven Reed Basket', x: -4.8, z: -16.0 }),
            Object.freeze({ key: 'water_jug', label: 'Shoreline Water Jug', x: 5.2, z: -38.0 }),
            Object.freeze({ key: 'pier_lantern', label: 'Pier Mooring Lantern', x: -3.8, z: -54.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'basket', label: 'Gather woven reed basket on the pier', targetType: 'supply', supplyIndex: 0 }),
            Object.freeze({ id: 'jugs', label: 'Collect shoreline water jugs by the boats', targetType: 'supply', supplyIndex: 1 }),
            Object.freeze({ id: 'gate1', label: 'Open Uphill Shore Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'climb', label: 'Climb the hillside trail above Galilee', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'loaves1-r1', label: 'Galilee Net Float', x: 6.2, z: -24.0 }),
            Object.freeze({ id: 'loaves1-r2', label: 'Mariner Shell Token', x: -6.2, z: -58.0 })
        ]),
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        spriteHint: 'Check the reed-fringed boat cove beside the eastern pier pilings.',
        hiddenSpritePos: Object.freeze({ x: 12.8, y: 1.15, z: -40.0, hint: 'Check the reed-fringed boat cove beside the eastern pier pilings.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Timber Pier Deck', progressFrac: 0.28, x: 0, z: -22, cue: 'Gather woven baskets beside the boats.' }),
            Object.freeze({ index: 2, label: 'Pebble Shoreline', progressFrac: 0.56, x: 0, z: -48, cue: 'Carry cool water toward the hillside.' }),
            Object.freeze({ index: 3, label: 'Hillside Trailhead', progressFrac: 0.96, x: 0, z: -90, cue: 'Follow the gathering crowd uphill.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'loaves-1-1',
                progressFrac: 0.72,
                gateStyle: 'timber_gate',
                prompt: 'Which sea did Jesus cross before teaching?',
                choices: Object.freeze(['The Sea of Galilee', 'The Mediterranean Sea']),
                correctIndex: 0,
                verseRef: 'John 6:1',
                echoLine: 'Crowds followed Jesus eagerly up the sunlit Galilean hillside.'
            })
        ]),
        skyStart: Object.freeze({ top: '#0369A1', mid: '#38BDF8', bottom: '#FEF3C7', fogColor: '#3B6E8C' }),
        skyEnd: Object.freeze({ top: '#0284C7', mid: '#F59E0B', bottom: '#FEF9C3', fogColor: '#4D7C6F' })
    }),
    Object.freeze({
        levelNum: 2,
        title: 'Terrace Supply Camp',
        locationName: 'Terrace Supply Camp',
        zoneBadge: 'Supply Camp',
        dioramaType: 'hillside_market_supplies',
        scriptureRef: 'John 6:6–9',
        goalSummary: 'Search walled outdoor tents and carts to gather 5 barley loaves and 2 fish tokens while skipping decoy gold coins, and open 2 Echo Gates.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 245,
        parSeconds: 195,
        goldTargetScore: 980,
        trailLengthUnits: 126,
        hazardsCount: 3,
        hazardTypes: Object.freeze(['wind_gust', 'wind_gust', 'wind_gust']),
        hazards: Object.freeze([
            Object.freeze({ id: 'loaves2-h1', type: 'wind_gust', x: 1.5, z: -28, amp: 4.3, speed: 1.35, radius: 1.7 }),
            Object.freeze({ id: 'loaves2-h2', type: 'wind_gust', x: -1.8, z: -62, amp: 4.5, speed: 1.45, radius: 1.75 }),
            Object.freeze({ id: 'loaves2-h3', type: 'wind_gust', x: 1.2, z: -90, amp: 4.4, speed: 1.55, radius: 1.75 })
        ]),
        collectiblesCount: 4,
        supplies: Object.freeze([
            Object.freeze({ key: 'barley_loaves_a', label: 'Three Warm Barley Loaves', x: -4.2, z: -20.0 }),
            Object.freeze({ key: 'barley_loaves_b', label: 'Two Barley Loaves', x: 4.4, z: -48.0 }),
            Object.freeze({ key: 'small_fish_a', label: 'First Small Dried Fish', x: -4.0, z: -72.0 }),
            Object.freeze({ key: 'small_fish_b', label: 'Second Small Dried Fish', x: 4.2, z: -96.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'gate1', label: 'Open Camp Tent Entrance Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'lunch', label: 'Gather 5 barley loaves & 2 fish tokens', targetType: 'supply' }),
            Object.freeze({ id: 'gate2', label: 'Open Andrew’s Hillside Echo Gate', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'bring', label: 'Carry the shared basket up the ridge', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'loaves2-r1', label: 'Barley Sheaf Pin', x: 6.4, z: -28.0 }),
            Object.freeze({ id: 'loaves2-r2', label: 'Camp Olive Jar', x: -6.5, z: -62.0 }),
            Object.freeze({ id: 'loaves2-r3', label: 'Woven Lunch Cloth', x: 6.0, z: -90.0 })
        ]),
        hasDetourCoins: true,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        spriteHint: 'Peek behind the striped canvas supply tent on the western terrace wall.',
        hiddenSpritePos: Object.freeze({ x: -13.0, y: 1.15, z: -64.0, hint: 'Peek behind the striped canvas supply tent on the western terrace wall.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Outer Tent Row', progressFrac: 0.30, x: 0, z: -32, cue: 'Skip gold decoys and gather humble bread.' }),
            Object.freeze({ index: 2, label: 'Vendor Cart Plaza', progressFrac: 0.64, x: 0, z: -74, cue: 'Collect both small fish tokens.' }),
            Object.freeze({ index: 3, label: 'Andrew’s Overlook', progressFrac: 0.96, x: 0, z: -112, cue: 'Bring the boy’s gift gladly to Jesus.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'loaves-2-1',
                progressFrac: 0.38,
                gateStyle: 'stone_arch',
                prompt: 'Who shared his small hillside lunch?',
                choices: Object.freeze(['A wealthy merchant', 'A young boy']),
                correctIndex: 1,
                verseRef: 'John 6:9',
                echoLine: 'One young boy offered his humble lunch with open hands.'
            }),
            Object.freeze({
                id: 'loaves-2-2',
                progressFrac: 0.78,
                gateStyle: 'hinged_door',
                prompt: 'What was inside the boy’s shared basket?',
                choices: Object.freeze(['Silver coins only', 'Five loaves and two fish', 'Royal platters']),
                correctIndex: 1,
                verseRef: 'John 6:9',
                echoLine: 'Five barley loaves and two small fish became a feast.'
            })
        ]),
        skyStart: Object.freeze({ top: '#0284C7', mid: '#D97706', bottom: '#FEF3C7', fogColor: '#5C5338' }),
        skyEnd: Object.freeze({ top: '#0369A1', mid: '#F59E0B', bottom: '#FEF9C3', fogColor: '#4F6D4A' })
    }),
    Object.freeze({
        levelNum: 3,
        title: 'Grassy Amphitheater & Seating Rings',
        locationName: 'Grassy Amphitheater & Seating Rings',
        zoneBadge: 'Seating Rings',
        dioramaType: 'amphitheater_seating',
        scriptureRef: 'John 6:10',
        goalSummary: 'Walk across tiered semi-circular hillside seating rings, pull 2 aisle divider levers to welcome families onto the grass, and open 2 Echo Gates.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 255,
        parSeconds: 205,
        goldTargetScore: 1120,
        trailLengthUnits: 138,
        hazardsCount: 3,
        hazardTypes: Object.freeze(['wind_gust', 'shadow_wave', 'wind_gust']),
        hazards: Object.freeze([
            Object.freeze({ id: 'loaves3-h1', type: 'wind_gust', x: 0.8, z: -42, amp: 4.2, speed: 1.38, radius: 1.75 }),
            Object.freeze({ id: 'loaves3-h2', type: 'shadow_wave', x: -1.2, z: -72, amp: 4.4, speed: 1.5, radius: 1.8 }),
            Object.freeze({ id: 'loaves3-h3', type: 'wind_gust', x: 1.0, z: -104, amp: 4.2, speed: 1.56, radius: 1.75 })
        ]),
        collectiblesCount: 4,
        bridgeLevers: Object.freeze([
            Object.freeze({ id: 'aisle-lower', label: 'Lower Seating Divider Lever', leverX: -5.2, leverZ: -24.5, bridgeX: 0, bridgeZ: -30.5 }),
            Object.freeze({ id: 'aisle-upper', label: 'Upper Terrace Divider Lever', leverX: 5.2, leverZ: -78.5, bridgeX: 0, bridgeZ: -84.5 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'lever1', label: 'Pull Lower Divider Lever to open rings', targetType: 'lever', leverIndex: 0 }),
            Object.freeze({ id: 'gate1', label: 'Open Center Amphitheater Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'lever2', label: 'Pull Upper Divider Lever for family circles', targetType: 'lever', leverIndex: 1 }),
            Object.freeze({ id: 'seat', label: 'Open Summit Gate & seat all four rings', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'loaves3-r1', label: 'Hillside Olive Branch', x: 6.6, z: -42.0 }),
            Object.freeze({ id: 'loaves3-r2', label: 'Campfire Mat Medallion', x: -6.6, z: -72.0 }),
            Object.freeze({ id: 'loaves3-r3', label: 'Meadow Bell', x: 6.4, z: -104.0 })
        ]),
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        spriteHint: 'Check the mossy olive-tree terrace tucked beside the eastern campfire ring.',
        hiddenSpritePos: Object.freeze({ x: 13.2, y: 1.15, z: -66.0, hint: 'Check the mossy olive-tree terrace tucked beside the eastern campfire ring.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Lower Grassy Ring', progressFrac: 0.28, x: 0, z: -36, cue: 'Welcome families onto the green grass.' }),
            Object.freeze({ index: 2, label: 'Middle Campfire Tier', progressFrac: 0.64, x: 0, z: -76, cue: 'Open the upper seating aisle lever.' }),
            Object.freeze({ index: 3, label: 'Amphitheater Crest', progressFrac: 0.96, x: 0, z: -124, cue: 'All four hillside circles sit ready!' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'loaves-3-1',
                progressFrac: 0.44,
                gateStyle: 'timber_gate',
                prompt: 'Where did Jesus invite everyone to sit?',
                choices: Object.freeze(['On the green grass', 'Inside stone halls']),
                correctIndex: 0,
                verseRef: 'John 6:10',
                echoLine: 'Everyone rested together on the soft green hillside grass.'
            }),
            Object.freeze({
                id: 'loaves-3-2',
                progressFrac: 0.80,
                gateStyle: 'timber_gate',
                prompt: 'Roughly how many people gathered there?',
                choices: Object.freeze(['About fifty people', 'About five thousand men', 'Only twelve friends']),
                correctIndex: 1,
                verseRef: 'John 6:10',
                echoLine: 'Thousands of hungry neighbors found room at the hillside table.'
            })
        ]),
        skyStart: Object.freeze({ top: '#0F4C81', mid: '#15803D', bottom: '#FDE68A', fogColor: '#365845' }),
        skyEnd: Object.freeze({ top: '#0284C7', mid: '#65A30D', bottom: '#FEF3C7', fogColor: '#4D7C4F' })
    }),
    Object.freeze({
        levelNum: 4,
        title: 'Stewardship Lanes & Serving Plaza',
        locationName: 'Stewardship Lanes & Serving Plaza',
        zoneBadge: 'Serving Plaza',
        dioramaType: 'sharing_lanes_courtyard',
        scriptureRef: 'John 6:11–12a',
        goalSummary: 'Carry blessed loaves from the central table across 3 radiating serving aisles (East Terrace, South Shade, North Ridge) and open 3 physical Echo Gates.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 260,
        parSeconds: 210,
        goldTargetScore: 1320,
        trailLengthUnits: 144,
        hazardsCount: 4,
        hazardTypes: Object.freeze(['watch_beam', 'wind_gust', 'watch_beam', 'shadow_wave']),
        hazards: Object.freeze([
            Object.freeze({ id: 'loaves4-h1', type: 'watch_beam', x: 0, z: -26, amp: 3.4, speed: 1.4, radius: 2.0 }),
            Object.freeze({ id: 'loaves4-h2', type: 'wind_gust', x: -1.8, z: -56, amp: 4.4, speed: 1.54, radius: 1.75 }),
            Object.freeze({ id: 'loaves4-h3', type: 'watch_beam', x: 0, z: -86, amp: 3.5, speed: 1.6, radius: 2.0 }),
            Object.freeze({ id: 'loaves4-h4', type: 'shadow_wave', x: 1.4, z: -112, amp: 4.3, speed: 1.65, radius: 1.85 })
        ]),
        collectiblesCount: 4,
        careStations: Object.freeze([
            Object.freeze({ id: 'aisle_east', label: 'Serve East Terrace Families', x: 5.6, z: -42.0 }),
            Object.freeze({ id: 'aisle_south', label: 'Serve South Shade Circle', x: -5.6, z: -80.0 }),
            Object.freeze({ id: 'aisle_north', label: 'Serve North Ridge Overlook', x: 0.0, z: -122.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'east', label: 'Open East Terrace Gate & serve families', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'south', label: 'Open South Shade Gate & share loaves', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'north', label: 'Open North Ridge Gate & finish serving', targetType: 'station', stationIndex: 2 }),
            Object.freeze({ id: 'meadow', label: 'Walk into the golden sunset meadow', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'loaves4-r1', label: 'Blessing Cup Token', x: -7.4, z: -28.0 }),
            Object.freeze({ id: 'loaves4-r2', label: 'Steward Apron Pin', x: 7.4, z: -84.0 }),
            Object.freeze({ id: 'loaves4-r3', label: 'Golden Wheat Crest', x: -6.8, z: -112.0 })
        ]),
        hasBasketCarry: true,
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: true,
        slowerEscort: false,
        spriteHint: 'Search the shaded stone pergola beside the western South Shade serving aisle.',
        hiddenSpritePos: Object.freeze({ x: -13.4, y: 1.15, z: -76.0, hint: 'Search the shaded stone pergola beside the western South Shade serving aisle.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'East Terrace Aisle', progressFrac: 0.28, x: 0, z: -36, cue: 'Give thanks and share across each aisle.' }),
            Object.freeze({ index: 2, label: 'South Shade Arbor', progressFrac: 0.60, x: 0, z: -78, cue: 'Everyone receives plenty to eat!' }),
            Object.freeze({ index: 3, label: 'North Ridge Plaza', progressFrac: 0.96, x: 0, z: -130, cue: 'Step toward the Sunset Storehouse.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'loaves-4-1',
                progressFrac: 0.26,
                gateStyle: 'hinged_door',
                prompt: 'What did Jesus do before sharing bread?',
                choices: Object.freeze(['Hid the basket', 'Gave thanks to God', 'Sent crowds away']),
                correctIndex: 1,
                verseRef: 'John 6:11',
                echoLine: 'Gratitude turns even small gifts into abundant shared blessings.'
            }),
            Object.freeze({
                id: 'loaves-4-2',
                progressFrac: 0.54,
                gateStyle: 'drawbridge',
                prompt: 'How much did everyone receive to eat?',
                choices: Object.freeze(['As much as they wanted', 'Only tiny crumbs']),
                correctIndex: 0,
                verseRef: 'John 6:11',
                echoLine: 'God’s generosity satisfies every hungry heart around the hillside.'
            }),
            Object.freeze({
                id: 'loaves-4-3',
                progressFrac: 0.80,
                gateStyle: 'timber_gate',
                prompt: 'How can we live this miracle today?',
                choices: Object.freeze(['Hoard our talents', 'Share gladly with others', 'Wait until wealthy']),
                correctIndex: 1,
                verseRef: 'John 6:11–12',
                echoLine: 'Sharing what we have blesses our whole community today.'
            })
        ]),
        skyStart: Object.freeze({ top: '#1E3A8A', mid: '#D97706', bottom: '#FDBA74', fogColor: '#5B4632' }),
        skyEnd: Object.freeze({ top: '#0284C7', mid: '#F59E0B', bottom: '#FEF3C7', fogColor: '#785A36' })
    }),
    Object.freeze({
        levelNum: 5,
        title: 'Sunset Meadow & Storehouse',
        locationName: 'Sunset Meadow & Storehouse',
        zoneBadge: 'Storehouse',
        dioramaType: 'twelve_baskets_finale',
        scriptureRef: 'John 6:12b–14',
        goalSummary: 'Cross the golden-hour meadow into the timber-and-stone Storehouse pavilion, gather all 12 leftover baskets across 3 brisk clusters, and open the Final Gate.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 270,
        parSeconds: 220,
        goldTargetScore: 1480,
        trailLengthUnits: 152,
        hazardsCount: 4,
        hazardTypes: Object.freeze(['wind_gust', 'shadow_wave', 'wind_gust', 'shadow_wave']),
        hazards: Object.freeze([
            Object.freeze({ id: 'loaves5-h1', type: 'wind_gust', x: 1.5, z: -22, amp: 4.4, speed: 1.5, radius: 1.75 }),
            Object.freeze({ id: 'loaves5-h2', type: 'shadow_wave', x: -1.6, z: -48, amp: 4.5, speed: 1.58, radius: 1.85 }),
            Object.freeze({ id: 'loaves5-h3', type: 'wind_gust', x: 1.2, z: -72, amp: 4.3, speed: 1.64, radius: 1.75 }),
            Object.freeze({ id: 'loaves5-h4', type: 'shadow_wave', x: -0.9, z: -88, amp: 4.1, speed: 1.68, radius: 1.85 })
        ]),
        collectiblesCount: 4,
        careStations: Object.freeze([
            Object.freeze({ id: 'baskets_meadow', label: 'Gather Meadow Baskets 1–4 (4/12)', x: -4.2, z: -102.0 }),
            Object.freeze({ id: 'baskets_porch', label: 'Gather Porch Baskets 5–8 (8/12)', x: 4.2, z: -115.0 }),
            Object.freeze({ id: 'baskets_shelves', label: 'Store Pavilion Baskets 9–12 (12/12)', x: -3.8, z: -127.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'b1', label: 'Gather Meadow Baskets 1–4 (4/12)', targetType: 'station', stationIndex: 0 }),
            Object.freeze({ id: 'b2', label: 'Gather Storehouse Porch Baskets 5–8 (8/12)', targetType: 'station', stationIndex: 1 }),
            Object.freeze({ id: 'b3', label: 'Store Pavilion Shelf Baskets 9–12 (12/12)', targetType: 'station', stationIndex: 2 }),
            Object.freeze({ id: 'finale', label: 'Open Sunset Storehouse Gate & rejoice', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'loaves5-r1', label: 'Golden Barley Seal', x: -6.4, z: -24.0 }),
            Object.freeze({ id: 'loaves5-r2', label: 'Storehouse Lantern Key', x: 6.5, z: -52.0 }),
            Object.freeze({ id: 'loaves5-r3', label: 'Twelve-Basket Emblem', x: -6.2, z: -76.0 })
        ]),
        hasBasketCarry: true,
        hasTwelveBasketsCounter: true,
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        hasDawnFlare: true,
        spriteHint: 'Peek inside the warm cedar shelf alcove on the eastern Storehouse pavilion wall.',
        hiddenSpritePos: Object.freeze({ x: 11.4, y: 1.15, z: -118.0, hint: 'Peek inside the warm cedar shelf alcove on the eastern Storehouse pavilion wall.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Golden Sunset Meadow', progressFrac: 0.30, x: 0, z: -38, cue: 'Gather leftovers across the sunset meadow.' }),
            Object.freeze({ index: 2, label: 'Storehouse Pavilion', progressFrac: 0.68, x: 0, z: -100, cue: 'Fill all twelve woven baskets inside!' }),
            Object.freeze({ index: 3, label: 'Abundance Terrace', progressFrac: 0.97, x: 0, z: -144, cue: 'Twelve full baskets overflow with grace!' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'loaves-5-1',
                progressFrac: 0.90,
                gateStyle: 'hinged_door',
                prompt: 'How many full baskets of leftovers remained?',
                choices: Object.freeze(['Five small baskets', 'Twelve full baskets', 'Zero leftovers']),
                correctIndex: 1,
                verseRef: 'John 6:12–13',
                echoLine: 'Twelve overflowing baskets showed nothing shared in love is wasted.'
            })
        ]),
        skyStart: Object.freeze({ top: '#1E293B', mid: '#B45309', bottom: '#F59E0B', fogColor: '#4A3525' }),
        skyEnd: Object.freeze({ top: '#0284C7', mid: '#F59E0B', bottom: '#FEF9C3', fogColor: '#8B6538' })
    })
]);

const EMMAUS_LEVELS = Object.freeze([
    Object.freeze({
        levelNum: 1,
        title: 'Jerusalem Outer Gate',
        locationName: 'Jerusalem Outer Gate',
        zoneBadge: 'Outer Gate',
        dioramaType: 'emmaus_gate_departure',
        scriptureRef: 'Luke 24:13–16',
        goalSummary: 'Explore the walled archway courtyard, traveler packs, benches, and mile markers to gather 3 travel clues/scrolls and open the Valley Road Echo Gate.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 240,
        parSeconds: 185,
        goldTargetScore: 760,
        trailLengthUnits: 112,
        hazardsCount: 2,
        hazardTypes: Object.freeze(['wind_gust', 'wind_gust']),
        hazards: Object.freeze([
            Object.freeze({ id: 'emmaus1-h1', type: 'wind_gust', x: -1.4, z: -26, amp: 3.8, speed: 1.25, radius: 1.65 }),
            Object.freeze({ id: 'emmaus1-h2', type: 'wind_gust', x: 1.6, z: -56, amp: 4.0, speed: 1.35, radius: 1.65 })
        ]),
        collectiblesCount: 3,
        supplies: Object.freeze([
            Object.freeze({ key: 'traveler_scroll', label: 'Traveler Waybill Scroll', x: -4.6, z: -16.0 }),
            Object.freeze({ key: 'gate_pack_clue', label: 'Courtyard Pack Clue', x: 5.0, z: -38.0 }),
            Object.freeze({ key: 'mile_marker_note', label: 'Seven-Mile Marker Note', x: -3.6, z: -56.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'scroll1', label: 'Gather traveler scroll near courtyard bench', targetType: 'supply', supplyIndex: 0 }),
            Object.freeze({ id: 'scroll2', label: 'Collect pack clue beside the stone arch', targetType: 'supply', supplyIndex: 1 }),
            Object.freeze({ id: 'gate1', label: 'Open Valley Road Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'depart', label: 'Step out onto the Emmaus valley road', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'emmaus1-r1', label: 'Gatekeeper Clay Lamp', x: 6.2, z: -24.0 }),
            Object.freeze({ id: 'emmaus1-r2', label: 'Wayfarer Bronze Pin', x: -6.2, z: -58.0 })
        ]),
        hasCompanionTraveler: true,
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        spriteHint: 'Peek inside the arched stonework alcove beside the eastern bench row.',
        hiddenSpritePos: Object.freeze({ x: 12.6, y: 1.15, z: -40.0, hint: 'Peek inside the arched stonework alcove beside the eastern bench row.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Outer Gate Courtyard', progressFrac: 0.28, x: 0, z: -22, cue: 'Gather travel clues before leaving the gate.' }),
            Object.freeze({ index: 2, label: 'Seven-Mile Marker', progressFrac: 0.56, x: 0, z: -48, cue: 'A quiet fellow traveler joins your road.' }),
            Object.freeze({ index: 3, label: 'Valley Road Arch', progressFrac: 0.96, x: 0, z: -90, cue: 'Walk onward toward the village of Emmaus.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'emmaus-1-1',
                progressFrac: 0.72,
                gateStyle: 'stone_arch',
                prompt: 'How far was Emmaus from Jerusalem?',
                choices: Object.freeze(['About seven miles away', 'Across the sea']),
                correctIndex: 0,
                verseRef: 'Luke 24:13',
                echoLine: 'Two friends walked seven miles from Jerusalem, sharing their hopes and questions.'
            })
        ]),
        skyStart: Object.freeze({ top: '#1E3A8A', mid: '#EA580C', bottom: '#FDE68A', fogColor: '#5B4236' }),
        skyEnd: Object.freeze({ top: '#312E81', mid: '#D97706', bottom: '#FED7AA', fogColor: '#593A31' })
    }),
    Object.freeze({
        levelNum: 2,
        title: 'Dusty Waystone Road',
        locationName: 'Dusty Waystone Road',
        zoneBadge: 'Waystone Road',
        dioramaType: 'emmaus_waystone_path',
        scriptureRef: 'Luke 24:17–24',
        goalSummary: 'Follow the winding stone-post road with shaded olive alcoves, collect wandering question scrolls, skip decoy rumor tokens, dodge swirling dust gusts, and open 2 Echo Gates.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 245,
        parSeconds: 195,
        goldTargetScore: 980,
        trailLengthUnits: 126,
        hazardsCount: 3,
        hazardTypes: Object.freeze(['wind_gust', 'wind_gust', 'wind_gust']),
        hazards: Object.freeze([
            Object.freeze({ id: 'emmaus2-h1', type: 'wind_gust', x: 1.5, z: -28, amp: 4.2, speed: 1.35, radius: 1.7 }),
            Object.freeze({ id: 'emmaus2-h2', type: 'wind_gust', x: -1.8, z: -62, amp: 4.5, speed: 1.45, radius: 1.75 }),
            Object.freeze({ id: 'emmaus2-h3', type: 'wind_gust', x: 1.2, z: -90, amp: 4.3, speed: 1.55, radius: 1.75 })
        ]),
        collectiblesCount: 4,
        supplies: Object.freeze([
            Object.freeze({ key: 'question_scroll_1', label: 'Cleopas Question Scroll', x: -4.0, z: -20.0 }),
            Object.freeze({ key: 'question_scroll_2', label: 'Empty Tomb Witness Note', x: 4.4, z: -48.0 }),
            Object.freeze({ key: 'question_scroll_3', label: 'Olive Alcove Reflection', x: -3.8, z: -72.0 }),
            Object.freeze({ key: 'question_scroll_4', label: 'Dawn Report Scroll', x: 4.0, z: -96.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'gate1', label: 'Open First Waystone Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'scrolls', label: 'Collect wandering question scrolls in olive alcoves', targetType: 'supply' }),
            Object.freeze({ id: 'gate2', label: 'Open Shaded Olive Echo Gate', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'continue', label: 'Walk beside your companion toward the terrace', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'emmaus2-r1', label: 'Carved Waystone Seal', x: 6.4, z: -28.0 }),
            Object.freeze({ id: 'emmaus2-r2', label: 'Olive Leaf Medallion', x: -6.5, z: -62.0 }),
            Object.freeze({ id: 'emmaus2-r3', label: 'Traveler Staff Ring', x: 6.0, z: -90.0 })
        ]),
        hasCompanionTraveler: true,
        hasDetourCoins: true,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        spriteHint: 'Look beneath the shaded gnarled olive alcove west of the central waystone.',
        hiddenSpritePos: Object.freeze({ x: -13.0, y: 1.15, z: -64.0, hint: 'Look beneath the shaded gnarled olive alcove west of the central waystone.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'First Milepost Curve', progressFrac: 0.30, x: 0, z: -32, cue: 'Skip decoy rumors and keep listening closely.' }),
            Object.freeze({ index: 2, label: 'Olive Shade Alcove', progressFrac: 0.64, x: 0, z: -74, cue: 'Share honest questions along the dusty road.' }),
            Object.freeze({ index: 3, label: 'Terrace Trailhead', progressFrac: 0.96, x: 0, z: -112, cue: 'Step up toward the Prophets’ Terrace.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'emmaus-2-1',
                progressFrac: 0.38,
                gateStyle: 'timber_gate',
                prompt: 'Who quietly walked alongside the two friends?',
                choices: Object.freeze(['The risen Jesus', 'A Roman courier']),
                correctIndex: 0,
                verseRef: 'Luke 24:15–16',
                echoLine: 'Even before they recognized him, the risen Jesus walked gently beside them.'
            }),
            Object.freeze({
                id: 'emmaus-2-2',
                progressFrac: 0.78,
                gateStyle: 'stone_arch',
                prompt: 'What did the stranger invite them to share?',
                choices: Object.freeze(['Only silent haste', 'What they were discussing', 'Rumor coins']),
                correctIndex: 1,
                verseRef: 'Luke 24:17',
                echoLine: 'Christ welcomes our honest questions and listens patiently along the road.'
            })
        ]),
        skyStart: Object.freeze({ top: '#312E81', mid: '#C2410C', bottom: '#FDBA74', fogColor: '#5C3D31' }),
        skyEnd: Object.freeze({ top: '#1E1B4B', mid: '#EA580C', bottom: '#FDE68A', fogColor: '#4E3133' })
    }),
    Object.freeze({
        levelNum: 3,
        title: "Prophets' Terrace & Scroll Garden",
        locationName: "Prophets' Terrace & Scroll Garden",
        zoneBadge: 'Scroll Garden',
        dioramaType: 'emmaus_scroll_terrace',
        scriptureRef: 'Luke 24:25–27',
        goalSummary: 'Explore the terraced garden courtyard with 3 lectern shrines (Law, Psalms, Prophets), pull 2 wooden shutter levers to illuminate scroll markers, and open 2 Echo Gates.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 255,
        parSeconds: 205,
        goldTargetScore: 1120,
        trailLengthUnits: 138,
        hazardsCount: 3,
        hazardTypes: Object.freeze(['wind_gust', 'shadow_wave', 'wind_gust']),
        hazards: Object.freeze([
            Object.freeze({ id: 'emmaus3-h1', type: 'wind_gust', x: 0.8, z: -42, amp: 4.2, speed: 1.38, radius: 1.75 }),
            Object.freeze({ id: 'emmaus3-h2', type: 'shadow_wave', x: -1.2, z: -72, amp: 4.4, speed: 1.5, radius: 1.8 }),
            Object.freeze({ id: 'emmaus3-h3', type: 'wind_gust', x: 1.0, z: -104, amp: 4.2, speed: 1.56, radius: 1.75 })
        ]),
        collectiblesCount: 3,
        supplies: Object.freeze([
            Object.freeze({ key: 'scroll_law', label: 'Scroll of the Law (Moses)', x: -4.2, z: -18.0 }),
            Object.freeze({ key: 'scroll_psalms', label: 'Scroll of the Psalms', x: 4.2, z: -56.0 }),
            Object.freeze({ key: 'scroll_prophets', label: 'Scroll of the Prophets', x: -4.0, z: -98.0 })
        ]),
        bridgeLevers: Object.freeze([
            Object.freeze({ id: 'shutter-lower', label: 'Lower Shutter Lever (Law & Psalms)', leverX: -5.2, leverZ: -24.5, bridgeX: 0, bridgeZ: -30.5 }),
            Object.freeze({ id: 'shutter-upper', label: 'Upper Shutter Lever (Prophets)', leverX: 5.2, leverZ: -78.5, bridgeX: 0, bridgeZ: -84.5 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'lever1', label: 'Pull Lower Shutter Lever for Law & Psalms', targetType: 'lever', leverIndex: 0 }),
            Object.freeze({ id: 'gate1', label: 'Open Psalms Lectern Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'lever2', label: 'Pull Upper Shutter Lever for Prophets', targetType: 'lever', leverIndex: 1 }),
            Object.freeze({ id: 'terrace', label: 'Open Prophets’ Terrace Gate onto dusk ridge', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'emmaus3-r1', label: 'Brass Lectern Finial', x: 6.6, z: -42.0 }),
            Object.freeze({ id: 'emmaus3-r2', label: 'Cedar Scroll Case', x: -6.6, z: -72.0 }),
            Object.freeze({ id: 'emmaus3-r3', label: 'Illuminated Inkwell', x: 6.4, z: -104.0 })
        ]),
        hasCompanionTraveler: true,
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        spriteHint: 'Check the fragrant cedar alcove beside the eastern Psalms lectern.',
        hiddenSpritePos: Object.freeze({ x: 13.0, y: 1.15, z: -66.0, hint: 'Check the fragrant cedar alcove beside the eastern Psalms lectern.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Law Lectern Terrace', progressFrac: 0.28, x: 0, z: -36, cue: 'Open the shutter lever to light the scrolls.' }),
            Object.freeze({ index: 2, label: 'Psalms Courtyard', progressFrac: 0.64, x: 0, z: -76, cue: 'Scripture begins to warm discouraged hearts.' }),
            Object.freeze({ index: 3, label: 'Prophets’ Overlook', progressFrac: 0.96, x: 0, z: -124, cue: 'Follow the glowing path toward evening.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'emmaus-3-1',
                progressFrac: 0.44,
                gateStyle: 'hinged_door',
                prompt: 'How did Jesus help them understand the story?',
                choices: Object.freeze(['Opened Moses and the Prophets', 'Skipped the Scriptures']),
                correctIndex: 0,
                verseRef: 'Luke 24:27',
                echoLine: 'Starting with Moses and all the Prophets, Jesus illuminated every promise.'
            }),
            Object.freeze({
                id: 'emmaus-3-2',
                progressFrac: 0.80,
                gateStyle: 'stone_arch',
                prompt: 'How did their hearts feel as he spoke?',
                choices: Object.freeze(['Cold and closed', 'Burning within them', 'Too rushed to listen']),
                correctIndex: 1,
                verseRef: 'Luke 24:32',
                echoLine: 'Listening to God’s Word together rekindles quiet joy and hope.'
            })
        ]),
        skyStart: Object.freeze({ top: '#1E1B4B', mid: '#9A3412', bottom: '#FDBA74', fogColor: '#452C3E' }),
        skyEnd: Object.freeze({ top: '#1E1B4B', mid: '#C2410C', bottom: '#FDE68A', fogColor: '#4B2E3B' })
    }),
    Object.freeze({
        levelNum: 4,
        title: 'Evening Crossroad & Forked Lanterns',
        locationName: 'Evening Crossroad & Forked Lanterns',
        zoneBadge: 'Dusk Crossroad',
        dioramaType: 'emmaus_dusk_crossroad',
        scriptureRef: 'Luke 24:28–29',
        goalSummary: 'Navigate the dusk-lit village fork across 3 lantern lanes (Inn Approach, Ridge Detour, Quiet Orchard), evade sweeping watch-lantern beams, and open 3 physical Echo Gates.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 260,
        parSeconds: 210,
        goldTargetScore: 1320,
        trailLengthUnits: 144,
        hazardsCount: 4,
        hazardTypes: Object.freeze(['watch_beam', 'wind_gust', 'watch_beam', 'shadow_wave']),
        hazards: Object.freeze([
            Object.freeze({ id: 'emmaus4-h1', type: 'watch_beam', x: 0, z: -26, amp: 3.4, speed: 1.4, radius: 2.0 }),
            Object.freeze({ id: 'emmaus4-h2', type: 'wind_gust', x: -1.8, z: -56, amp: 4.4, speed: 1.54, radius: 1.75 }),
            Object.freeze({ id: 'emmaus4-h3', type: 'watch_beam', x: 0, z: -86, amp: 3.5, speed: 1.6, radius: 2.0 }),
            Object.freeze({ id: 'emmaus4-h4', type: 'shadow_wave', x: 1.4, z: -112, amp: 4.3, speed: 1.65, radius: 1.85 })
        ]),
        collectiblesCount: 3,
        supplies: Object.freeze([
            Object.freeze({ key: 'inn_lantern_oil', label: 'Inn Approach Lantern Oil', x: 5.2, z: -38.0 }),
            Object.freeze({ key: 'ridge_signpost', label: 'Ridge Hospitality Sign', x: -5.2, z: -76.0 }),
            Object.freeze({ key: 'orchard_fig_basket', label: 'Quiet Orchard Welcome Figs', x: 4.6, z: -116.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'lane1', label: 'Open Inn Approach Echo Gate at the fork', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'lane2', label: 'Open Ridge Detour Echo Gate past watch beams', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'lane3', label: 'Open Quiet Orchard Echo Gate in hospitality', targetType: 'gate', gateIndex: 2 }),
            Object.freeze({ id: 'stay', label: 'Invite the traveler into Emmaus village', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'emmaus4-r1', label: 'Crossroad Brass Lantern', x: -7.2, z: -28.0 }),
            Object.freeze({ id: 'emmaus4-r2', label: 'Orchard Olive Press Seal', x: 7.2, z: -84.0 }),
            Object.freeze({ id: 'emmaus4-r3', label: 'Village Hospitality Key', x: -6.8, z: -112.0 })
        ]),
        hasCompanionTraveler: true,
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: true,
        slowerEscort: false,
        spriteHint: 'Search behind the quiet orchard lantern post along the western lane.',
        hiddenSpritePos: Object.freeze({ x: -13.2, y: 1.15, z: -76.0, hint: 'Search behind the quiet orchard lantern post along the western lane.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Inn Approach Fork', progressFrac: 0.28, x: 0, z: -36, cue: 'Dusk is falling — invite your companion to stay.' }),
            Object.freeze({ index: 2, label: 'Ridge Detour Arch', progressFrac: 0.60, x: 0, z: -78, cue: 'Step cleanly past sweeping evening watch-lanterns.' }),
            Object.freeze({ index: 3, label: 'Quiet Orchard Entry', progressFrac: 0.96, x: 0, z: -130, cue: 'The warm windows of Emmaus glow ahead!' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'emmaus-4-1',
                progressFrac: 0.26,
                gateStyle: 'timber_gate',
                prompt: 'What did the friends urge as dusk arrived?',
                choices: Object.freeze(['Keep walking alone', 'Stay with us, it is evening', 'Wait until winter']),
                correctIndex: 1,
                verseRef: 'Luke 24:29',
                echoLine: 'Warm hospitality invited the risen Lord right into their evening.'
            }),
            Object.freeze({
                id: 'emmaus-4-2',
                progressFrac: 0.54,
                gateStyle: 'drawbridge',
                prompt: 'How did Jesus respond to their invitation?',
                choices: Object.freeze(['He went in to stay with them', 'He turned away silently']),
                correctIndex: 0,
                verseRef: 'Luke 24:29',
                echoLine: 'Christ gladly enters wherever an open door and warm welcome await.'
            }),
            Object.freeze({
                id: 'emmaus-4-3',
                progressFrac: 0.80,
                gateStyle: 'hinged_door',
                prompt: 'What simple habit builds Christian hospitality?',
                choices: Object.freeze(['Rushing past guests', 'Making room at the table', 'Locking every shutter']),
                correctIndex: 1,
                verseRef: 'Luke 24:28–29',
                echoLine: 'Making room for others prepares our hearts to recognize grace.'
            })
        ]),
        skyStart: Object.freeze({ top: '#0F172A', mid: '#581C87', bottom: '#EA580C', fogColor: '#2D2040' }),
        skyEnd: Object.freeze({ top: '#1E1B4B', mid: '#9A3412', bottom: '#F59E0B', fogColor: '#3E2538' })
    }),
    Object.freeze({
        levelNum: 5,
        title: 'Emmaus Hearth & Table',
        locationName: 'Emmaus Hearth & Table',
        zoneBadge: 'Hearth & Table',
        dioramaType: 'emmaus_hearth_table',
        scriptureRef: 'Luke 24:30–35',
        goalSummary: 'Walk through the village courtyard into the timber-framed upper dining room, complete 4 sequential bread & cup hospitality stations as golden light blooms, and open the Final Gate.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 270,
        parSeconds: 220,
        goldTargetScore: 1480,
        trailLengthUnits: 152,
        hazardsCount: 4,
        hazardTypes: Object.freeze(['wind_gust', 'shadow_wave', 'wind_gust', 'shadow_wave']),
        hazards: Object.freeze([
            Object.freeze({ id: 'emmaus5-h1', type: 'wind_gust', x: 1.4, z: -22, amp: 4.3, speed: 1.5, radius: 1.75 }),
            Object.freeze({ id: 'emmaus5-h2', type: 'shadow_wave', x: -1.6, z: -48, amp: 4.4, speed: 1.58, radius: 1.85 }),
            Object.freeze({ id: 'emmaus5-h3', type: 'wind_gust', x: 1.2, z: -72, amp: 4.2, speed: 1.64, radius: 1.75 }),
            Object.freeze({ id: 'emmaus5-h4', type: 'shadow_wave', x: -0.9, z: -88, amp: 4.0, speed: 1.68, radius: 1.85 })
        ]),
        collectiblesCount: 4,
        careStations: Object.freeze([
            Object.freeze({ id: 'hearth_kindle', label: '1. Kindle Warm Hearth Sconces', x: -4.2, z: -102.0 }),
            Object.freeze({ id: 'table_bread', label: '2. Set Warm Loaf on Oak Table', x: 4.2, z: -112.0 }),
            Object.freeze({ id: 'table_cup', label: '3. Pour Welcome Cup & Give Thanks', x: -4.0, z: -122.0 }),
            Object.freeze({ id: 'table_break', label: '4. Break Bread in Recognition', x: 0.0, z: -130.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'st1', label: 'Kindle hearth fire & wall sconces inside', targetType: 'station', stationIndex: 0 }),
            Object.freeze({ id: 'st2', label: 'Set warm bread & cup on the oak table', targetType: 'station', stationIndex: 2 }),
            Object.freeze({ id: 'st3', label: 'Break bread together in golden recognition', targetType: 'station', stationIndex: 3 }),
            Object.freeze({ id: 'finale', label: 'Open Final Recognition Gate & carry joy', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'emmaus5-r1', label: 'Hearth Ember Sconce', x: -6.4, z: -24.0 }),
            Object.freeze({ id: 'emmaus5-r2', label: 'Carved Oak Blessing Cup', x: 6.5, z: -52.0 }),
            Object.freeze({ id: 'emmaus5-r3', label: 'Emmaus Table Cloth Pin', x: -6.2, z: -76.0 })
        ]),
        hasCompanionTraveler: true,
        hasHearthBloom: true,
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: true,
        hasDawnFlare: true,
        spriteHint: 'Peek near the warm stone hearth alcove along the eastern dining room wall.',
        hiddenSpritePos: Object.freeze({ x: 11.2, y: 1.15, z: -118.0, hint: 'Peek near the warm stone hearth alcove along the eastern dining room wall.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Emmaus Courtyard Walk', progressFrac: 0.30, x: 0, z: -38, cue: 'Escort your companion toward the warm doorway.' }),
            Object.freeze({ index: 2, label: 'Upper Dining Room', progressFrac: 0.68, x: 0, z: -100, cue: 'Complete all four hospitality table stations!' }),
            Object.freeze({ index: 3, label: 'Golden Recognition Arch', progressFrac: 0.97, x: 0, z: -144, cue: 'Their eyes opened in the breaking of bread!' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'emmaus-5-1',
                progressFrac: 0.90,
                gateStyle: 'hinged_door',
                prompt: 'When did the disciples recognize the risen Jesus?',
                choices: Object.freeze(['In the breaking of the bread', 'Only the next week']),
                correctIndex: 0,
                verseRef: 'Luke 24:30–31, 35',
                echoLine: 'They knew him breaking bread and hurried back with joyful news.'
            })
        ]),
        skyStart: Object.freeze({ top: '#1E1B4B', mid: '#9A3412', bottom: '#FB923C', fogColor: '#3B2336' }),
        skyEnd: Object.freeze({ top: '#0284C7', mid: '#F59E0B', bottom: '#FEF9C3', fogColor: '#8B5E3C' })
    })
]);

const SOWER_LEVELS = Object.freeze([
    Object.freeze({
        levelNum: 1,
        title: 'The Lakeside Field Shed',
        locationName: 'The Lakeside Field Shed',
        zoneBadge: 'Field Shed',
        dioramaType: 'sower_field_shed',
        scriptureRef: 'Matt 13:1–3',
        goalSummary: 'Step inside the walled timber tool shed opening onto a fenced starter plot, gather seed satchel, trowel, and watering jug from shelves, and clear 1 physical Echo Gate.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 240,
        parSeconds: 185,
        goldTargetScore: 760,
        trailLengthUnits: 112,
        hazardsCount: 2,
        hazardTypes: Object.freeze(['wind_gust', 'wind_gust']),
        hazards: Object.freeze([
            Object.freeze({ id: 'sower1-h1', type: 'wind_gust', x: -1.4, z: -26, amp: 3.8, speed: 1.25, radius: 1.65 }),
            Object.freeze({ id: 'sower1-h2', type: 'wind_gust', x: 1.6, z: -56, amp: 4.0, speed: 1.35, radius: 1.65 })
        ]),
        collectiblesCount: 3,
        supplies: Object.freeze([
            Object.freeze({ key: 'seed_satchel', label: 'Woven Seed Satchel', x: -4.6, z: -16.0 }),
            Object.freeze({ key: 'garden_trowel', label: 'Iron Soil Trowel', x: 5.0, z: -38.0 }),
            Object.freeze({ key: 'watering_jug', label: 'Clay Watering Jug', x: -3.6, z: -56.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'satchel', label: 'Collect seed satchel from timber shed shelf', targetType: 'supply', supplyIndex: 0 }),
            Object.freeze({ id: 'trowel', label: 'Gather garden trowel and watering jug', targetType: 'supply', supplyIndex: 2 }),
            Object.freeze({ id: 'gate1', label: 'Open Starter Plot Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'field', label: 'Step out onto the sunlit farm lanes', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sower1-r1', label: 'Cedar Seed Scoop', x: 6.2, z: -24.0 }),
            Object.freeze({ id: 'sower1-r2', label: 'Lakeside Reed Twine', x: -6.2, z: -58.0 })
        ]),
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        spriteHint: 'Peek behind the watering barrels along the eastern starter plot fence.',
        hiddenSpritePos: Object.freeze({ x: 12.6, y: 1.15, z: -40.0, hint: 'Peek behind the watering barrels along the eastern starter plot fence.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Timber Tool Shed', progressFrac: 0.28, x: 0, z: -22, cue: 'Gather satchel, trowel, and jug from shelves.' }),
            Object.freeze({ index: 2, label: 'Fenced Starter Plot', progressFrac: 0.56, x: 0, z: -48, cue: 'Prepare to sow generously across the field.' }),
            Object.freeze({ index: 3, label: 'Lakeside Field Gate', progressFrac: 0.96, x: 0, z: -90, cue: 'Carry your seed satchel into the open lanes.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sower-1-1',
                progressFrac: 0.72,
                gateStyle: 'timber_gate',
                prompt: 'Where did Jesus teach the Sower parable?',
                choices: Object.freeze(['From a boat by the lake', 'Inside a royal palace']),
                correctIndex: 0,
                verseRef: 'Matt 13:1–3',
                echoLine: 'Jesus taught from a boat so every shoreline listener could hear.'
            })
        ]),
        skyStart: Object.freeze({ top: '#0284C7', mid: '#38BDF8', bottom: '#FEF3C7', fogColor: '#4E7A8C' }),
        skyEnd: Object.freeze({ top: '#0369A1', mid: '#65A30D', bottom: '#FEF9C3', fogColor: '#567C52' })
    }),
    Object.freeze({
        levelNum: 2,
        title: 'Hard-Packed Footpath',
        locationName: 'Hard-Packed Footpath',
        zoneBadge: 'Footpath Edges',
        dioramaType: 'sower_footpath_edges',
        scriptureRef: 'Matt 13:4, 19',
        goalSummary: 'Cross compact farm lanes crisscrossing bare plots, dodge sweeping bird-shadow gusts, skip decoy chaff, protect seed markers, and open 2 Echo Gates.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 245,
        parSeconds: 195,
        goldTargetScore: 980,
        trailLengthUnits: 126,
        hazardsCount: 3,
        hazardTypes: Object.freeze(['wind_gust', 'wind_gust', 'wind_gust']),
        hazards: Object.freeze([
            Object.freeze({ id: 'sower2-h1', type: 'wind_gust', x: 1.5, z: -28, amp: 4.3, speed: 1.38, radius: 1.7 }),
            Object.freeze({ id: 'sower2-h2', type: 'wind_gust', x: -1.8, z: -62, amp: 4.5, speed: 1.48, radius: 1.75 }),
            Object.freeze({ id: 'sower2-h3', type: 'wind_gust', x: 1.2, z: -90, amp: 4.4, speed: 1.56, radius: 1.75 })
        ]),
        collectiblesCount: 4,
        supplies: Object.freeze([
            Object.freeze({ key: 'seed_marker_1', label: 'East Lane Seed Marker', x: -4.2, z: -20.0 }),
            Object.freeze({ key: 'seed_marker_2', label: 'Cross-Path Seed Marker', x: 4.4, z: -48.0 }),
            Object.freeze({ key: 'seed_marker_3', label: 'Furrow Edge Seed Marker', x: -4.0, z: -72.0 }),
            Object.freeze({ key: 'seed_marker_4', label: 'Field Corner Seed Marker', x: 4.2, z: -96.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'gate1', label: 'Open Farm Lane Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'markers', label: 'Protect seed markers & skip decoy chaff', targetType: 'supply' }),
            Object.freeze({ id: 'gate2', label: 'Open Bare Plot Exit Echo Gate', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'ridge', label: 'Reach the stepped limestone quarry terrace', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sower2-r1', label: 'Clay Seed Bell', x: 6.4, z: -28.0 }),
            Object.freeze({ id: 'sower2-r2', label: 'Farm Boundary Stone', x: -6.5, z: -62.0 }),
            Object.freeze({ id: 'sower2-r3', label: 'Linen Seed Ribbon', x: 6.0, z: -90.0 })
        ]),
        hasDetourCoins: true,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        spriteHint: 'Check the mossy boundary cairn west of the second footpath crossing.',
        hiddenSpritePos: Object.freeze({ x: -13.0, y: 1.15, z: -64.0, hint: 'Check the mossy boundary cairn west of the second footpath crossing.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Hard-Packed Lane', progressFrac: 0.30, x: 0, z: -32, cue: 'Step cleanly past sweeping bird-shadow gusts.' }),
            Object.freeze({ index: 2, label: 'Bare Plot Crossing', progressFrac: 0.64, x: 0, z: -74, cue: 'Skip decoy chaff and protect every seed marker.' }),
            Object.freeze({ index: 3, label: 'Quarry Trailhead', progressFrac: 0.96, x: 0, z: -112, cue: 'Climb toward the Rocky Quarry Terrace.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sower-2-1',
                progressFrac: 0.38,
                gateStyle: 'timber_gate',
                prompt: 'What happened to seed on the hard footpath?',
                choices: Object.freeze(['Birds swooped down and ate it', 'It grew into giant cedars']),
                correctIndex: 0,
                verseRef: 'Matt 13:4',
                echoLine: 'A rushed path leaves little room for God’s word to root.'
            }),
            Object.freeze({
                id: 'sower-2-2',
                progressFrac: 0.78,
                gateStyle: 'stone_arch',
                prompt: 'How do we guard God’s word from snatching?',
                choices: Object.freeze(['Ignore every question', 'Listen and reflect gently', 'Chase noisy distractions']),
                correctIndex: 1,
                verseRef: 'Matt 13:19',
                echoLine: 'Pausing to understand Scripture helps the seed take lasting root.'
            })
        ]),
        skyStart: Object.freeze({ top: '#0369A1', mid: '#D97706', bottom: '#FEF3C7', fogColor: '#6D5D42' }),
        skyEnd: Object.freeze({ top: '#0284C7', mid: '#EAB308', bottom: '#FEF9C3', fogColor: '#686A45' })
    }),
    Object.freeze({
        levelNum: 3,
        title: 'Rocky Quarry Terrace',
        locationName: 'Rocky Quarry Terrace',
        zoneBadge: 'Rocky Terrace',
        dioramaType: 'sower_rocky_terrace',
        scriptureRef: 'Matt 13:5–6, 20–21',
        goalSummary: 'Climb stepped limestone garden plots with shallow beds, pull 2 shade-canopy / water-sluice levers calming heat-glare gusts so sprouts rise, and open 2 Echo Gates.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 255,
        parSeconds: 205,
        goldTargetScore: 1120,
        trailLengthUnits: 138,
        hazardsCount: 3,
        hazardTypes: Object.freeze(['wind_gust', 'shadow_wave', 'wind_gust']),
        hazards: Object.freeze([
            Object.freeze({ id: 'sower3-h1', type: 'wind_gust', x: 0.8, z: -42, amp: 4.2, speed: 1.38, radius: 1.75 }),
            Object.freeze({ id: 'sower3-h2', type: 'shadow_wave', x: -1.2, z: -72, amp: 4.4, speed: 1.5, radius: 1.8 }),
            Object.freeze({ id: 'sower3-h3', type: 'wind_gust', x: 1.0, z: -104, amp: 4.2, speed: 1.56, radius: 1.75 })
        ]),
        collectiblesCount: 3,
        supplies: Object.freeze([
            Object.freeze({ key: 'deep_loam_1', label: 'Deep Loam Basket', x: -4.0, z: -18.0 }),
            Object.freeze({ key: 'cool_spring_jar', label: 'Terrace Spring Jar', x: 4.2, z: -56.0 }),
            Object.freeze({ key: 'root_mulch_pack', label: 'Cool Root Mulch', x: -4.0, z: -98.0 })
        ]),
        bridgeLevers: Object.freeze([
            Object.freeze({ id: 'shade-canopy-lever', label: 'Shade-Canopy Lever', leverX: -5.2, leverZ: -24.5, bridgeX: 0, bridgeZ: -30.5 }),
            Object.freeze({ id: 'water-sluice-lever', label: 'Water-Sluice Lever', leverX: 5.2, leverZ: -78.5, bridgeX: 0, bridgeZ: -84.5 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'lever1', label: 'Pull Shade-Canopy Lever to cool shallow beds', targetType: 'lever', leverIndex: 0 }),
            Object.freeze({ id: 'gate1', label: 'Open Limestone Terrace Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'lever2', label: 'Pull Water-Sluice Lever to nourish deep roots', targetType: 'lever', leverIndex: 1 }),
            Object.freeze({ id: 'terrace', label: 'Open Quarry Crest Gate toward the orchard', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sower3-r1', label: 'Limestone Cistern Cup', x: 6.6, z: -42.0 }),
            Object.freeze({ id: 'sower3-r2', label: 'Sun-Shade Cloth Pin', x: -6.6, z: -72.0 }),
            Object.freeze({ id: 'sower3-r3', label: 'Deep Root Token', x: 6.4, z: -104.0 })
        ]),
        hasGrowthStages: true,
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        spriteHint: 'Look beside the cool limestone cistern alcove on the eastern terrace.',
        hiddenSpritePos: Object.freeze({ x: 13.0, y: 1.15, z: -66.0, hint: 'Look beside the cool limestone cistern alcove on the eastern terrace.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Lower Limestone Bed', progressFrac: 0.28, x: 0, z: -36, cue: 'Pull the shade canopy to calm midday glare.' }),
            Object.freeze({ index: 2, label: 'Water Sluice Terrace', progressFrac: 0.64, x: 0, z: -76, cue: 'Open the water sluice so young roots deepen!' }),
            Object.freeze({ index: 3, label: 'Quarry Garden Crest', progressFrac: 0.96, x: 0, z: -124, cue: 'Strong roots hold steady through every season.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sower-3-1',
                progressFrac: 0.44,
                gateStyle: 'stone_arch',
                prompt: 'Why did sprouts on rocky ground wither quickly?',
                choices: Object.freeze(['They had no deep roots', 'There was too much rain']),
                correctIndex: 0,
                verseRef: 'Matt 13:5–6',
                echoLine: 'Daily habits of prayer and community help our roots grow deep.'
            }),
            Object.freeze({
                id: 'sower-3-2',
                progressFrac: 0.80,
                gateStyle: 'timber_gate',
                prompt: 'What helps faith stay steady in tough times?',
                choices: Object.freeze(['Shallow rushing', 'Deep roots in trust and care', 'Giving up immediately']),
                correctIndex: 1,
                verseRef: 'Matt 13:20–21',
                echoLine: 'Deeply rooted hearts stay peaceful even under midday heat.'
            })
        ]),
        skyStart: Object.freeze({ top: '#0369A1', mid: '#EA580C', bottom: '#FDE68A', fogColor: '#785B3C' }),
        skyEnd: Object.freeze({ top: '#0284C7', mid: '#16A34A', bottom: '#FEF3C7', fogColor: '#4F7552' })
    }),
    Object.freeze({
        levelNum: 4,
        title: 'Thorn Patch & Overgrown Garden',
        locationName: 'Thorn Patch & Overgrown Garden',
        zoneBadge: 'Thorn Patch',
        dioramaType: 'sower_thorn_patch',
        scriptureRef: 'Matt 13:7, 22',
        goalSummary: 'Explore a walled orchard split into 3 tangled hedge wings, dodge moving bramble gusts, skip distracting shiny worry-coin decoys, and clear 3 physical Echo Gates to prune paths open.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 260,
        parSeconds: 210,
        goldTargetScore: 1320,
        trailLengthUnits: 144,
        hazardsCount: 4,
        hazardTypes: Object.freeze(['watch_beam', 'wind_gust', 'watch_beam', 'shadow_wave']),
        hazards: Object.freeze([
            Object.freeze({ id: 'sower4-h1', type: 'watch_beam', x: 0, z: -26, amp: 3.4, speed: 1.4, radius: 2.0 }),
            Object.freeze({ id: 'sower4-h2', type: 'wind_gust', x: -1.8, z: -56, amp: 4.4, speed: 1.54, radius: 1.75 }),
            Object.freeze({ id: 'sower4-h3', type: 'watch_beam', x: 0, z: -86, amp: 3.5, speed: 1.6, radius: 2.0 }),
            Object.freeze({ id: 'sower4-h4', type: 'shadow_wave', x: 1.4, z: -112, amp: 4.3, speed: 1.65, radius: 1.85 })
        ]),
        collectiblesCount: 3,
        supplies: Object.freeze([
            Object.freeze({ key: 'pruning_shears', label: 'Orchard Pruning Shears', x: 5.2, z: -38.0 }),
            Object.freeze({ key: 'clear_trellis', label: 'Sunlit Trellis Stake', x: -5.2, z: -76.0 }),
            Object.freeze({ key: 'open_soil_bell', label: 'Peaceful Heart Bell', x: 4.6, z: -116.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'wing1', label: 'Clear East Hedge Wing Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'wing2', label: 'Skip worry-coin decoys & open West Wing Gate', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'wing3', label: 'Open North Orchard Echo Gate to prune clear', targetType: 'gate', gateIndex: 2 }),
            Object.freeze({ id: 'harvest', label: 'Step into the sunlit Good Soil wheat field', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sower4-r1', label: 'Brass Orchard Shears', x: -7.2, z: -28.0 }),
            Object.freeze({ id: 'sower4-r2', label: 'Sunlit Vine Seal', x: 7.2, z: -84.0 }),
            Object.freeze({ id: 'sower4-r3', label: 'Calm Garden Emblem', x: -6.8, z: -112.0 })
        ]),
        hasDetourCoins: true,
        hasClosedInns: false,
        hasWatchBeams: true,
        slowerEscort: false,
        spriteHint: 'Peek behind the pruned stone bench alcove along the western hedge wing.',
        hiddenSpritePos: Object.freeze({ x: -13.2, y: 1.15, z: -76.0, hint: 'Peek behind the pruned stone bench alcove along the western hedge wing.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'East Hedge Wing', progressFrac: 0.28, x: 0, z: -36, cue: 'Leave shiny worry-coins behind and stay focused.' }),
            Object.freeze({ index: 2, label: 'West Bramble Wing', progressFrac: 0.60, x: 0, z: -78, cue: 'Prune away clutter so young plants can breathe.' }),
            Object.freeze({ index: 3, label: 'Sunlit Orchard Gate', progressFrac: 0.96, x: 0, z: -130, cue: 'Golden wheat fields shine beyond the wall!' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sower-4-1',
                progressFrac: 0.26,
                gateStyle: 'timber_gate',
                prompt: 'What choked plants inside the thorn patch?',
                choices: Object.freeze(['Gentle morning dew', 'Thorns of worry and riches', 'Friendly neighbors']),
                correctIndex: 1,
                verseRef: 'Matt 13:7, 22',
                echoLine: 'Crowded worries and chasing wealth can quietly choke out joy.'
            }),
            Object.freeze({
                id: 'sower-4-2',
                progressFrac: 0.54,
                gateStyle: 'drawbridge',
                prompt: 'What helps clear space for God’s word today?',
                choices: Object.freeze(['Pruning noisy distractions', 'Collecting worry coins']),
                correctIndex: 0,
                verseRef: 'Matt 13:22',
                echoLine: 'Choosing peace and gratitude keeps room for healthy growth.'
            }),
            Object.freeze({
                id: 'sower-4-3',
                progressFrac: 0.80,
                gateStyle: 'hinged_door',
                prompt: 'What kind of soil lets every seed flourish?',
                choices: Object.freeze(['Packed concrete', 'Open, welcoming good soil', 'Tangled weeds']),
                correctIndex: 1,
                verseRef: 'Matt 13:8',
                echoLine: 'An open, attentive heart welcomes grace to grow abundantly.'
            })
        ]),
        skyStart: Object.freeze({ top: '#1E293B', mid: '#3F6212', bottom: '#CA8A04', fogColor: '#3B4A2D' }),
        skyEnd: Object.freeze({ top: '#0284C7', mid: '#65A30D', bottom: '#FDE68A', fogColor: '#56703B' })
    }),
    Object.freeze({
        levelNum: 5,
        title: 'Good Soil Harvest Barn',
        locationName: 'Good Soil Harvest Barn',
        zoneBadge: 'Harvest Barn',
        dioramaType: 'sower_harvest_barn',
        scriptureRef: 'Matt 13:8, 23',
        goalSummary: 'Walk across the sunlit terraced wheat field into the timber-framed Harvest Barn interior, tend 4 sequential growth stations (soil -> seed -> water -> harvest bundle), and open the Final Gate.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 270,
        parSeconds: 220,
        goldTargetScore: 1480,
        trailLengthUnits: 152,
        hazardsCount: 4,
        hazardTypes: Object.freeze(['wind_gust', 'shadow_wave', 'wind_gust', 'shadow_wave']),
        hazards: Object.freeze([
            Object.freeze({ id: 'sower5-h1', type: 'wind_gust', x: 1.5, z: -22, amp: 4.4, speed: 1.5, radius: 1.75 }),
            Object.freeze({ id: 'sower5-h2', type: 'shadow_wave', x: -1.6, z: -48, amp: 4.5, speed: 1.58, radius: 1.85 }),
            Object.freeze({ id: 'sower5-h3', type: 'wind_gust', x: 1.2, z: -72, amp: 4.3, speed: 1.64, radius: 1.75 }),
            Object.freeze({ id: 'sower5-h4', type: 'shadow_wave', x: -0.9, z: -88, amp: 4.1, speed: 1.68, radius: 1.85 })
        ]),
        collectiblesCount: 4,
        careStations: Object.freeze([
            Object.freeze({ id: 'stage_soil', label: '1. Prepare Rich Open Soil', x: -4.2, z: -102.0 }),
            Object.freeze({ id: 'stage_seed', label: '2. Sow Generous Seed Furrow', x: 4.2, z: -112.0 }),
            Object.freeze({ id: 'stage_water', label: '3. Water Sprouting Rows', x: -4.0, z: -122.0 }),
            Object.freeze({ id: 'stage_harvest', label: '4. Bind Golden Harvest Bundle', x: 0.0, z: -130.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'st1', label: 'Prepare rich open soil & sow seed in the barn', targetType: 'station', stationIndex: 1 }),
            Object.freeze({ id: 'st2', label: 'Water sprouting green stalks inside the floor', targetType: 'station', stationIndex: 2 }),
            Object.freeze({ id: 'st3', label: 'Bind the golden hundredfold harvest bundle', targetType: 'station', stationIndex: 3 }),
            Object.freeze({ id: 'finale', label: 'Open Harvest Barn Gate & celebrate abundance', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'sower5-r1', label: 'Golden Wheat Sheaf', x: -6.4, z: -24.0 }),
            Object.freeze({ id: 'sower5-r2', label: 'Barn Rafter Lantern', x: 6.5, z: -52.0 }),
            Object.freeze({ id: 'sower5-r3', label: 'Hundredfold Harvest Seal', x: -6.2, z: -76.0 })
        ]),
        hasGrowthStages: true,
        hasDetourCoins: false,
        hasClosedInns: false,
        hasWatchBeams: false,
        slowerEscort: false,
        hasDawnFlare: true,
        spriteHint: 'Check the warm grain-bin alcove along the eastern Harvest Barn wall.',
        hiddenSpritePos: Object.freeze({ x: 11.4, y: 1.15, z: -118.0, hint: 'Check the warm grain-bin alcove along the eastern Harvest Barn wall.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Terraced Wheat Field', progressFrac: 0.30, x: 0, z: -38, cue: 'Walk through golden terraced wheat toward the barn.' }),
            Object.freeze({ index: 2, label: 'Harvest Barn Floor', progressFrac: 0.68, x: 0, z: -100, cue: 'Tend all four growth stations inside the barn!' }),
            Object.freeze({ index: 3, label: 'Hundredfold Archway', progressFrac: 0.97, x: 0, z: -144, cue: 'Good soil yields thirty, sixty, and a hundredfold!' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'sower-5-1',
                progressFrac: 0.90,
                gateStyle: 'hinged_door',
                prompt: 'What harvest did good soil yield?',
                choices: Object.freeze(['Thirty, sixty, or a hundredfold', 'Only a single stalk']),
                correctIndex: 0,
                verseRef: 'Matt 13:8, 23',
                echoLine: 'Open, generous hearts bear a joyful harvest that feeds many.'
            })
        ]),
        skyStart: Object.freeze({ top: '#0284C7', mid: '#CA8A04', bottom: '#FEF3C7', fogColor: '#6D6538' }),
        skyEnd: Object.freeze({ top: '#0369A1', mid: '#F59E0B', bottom: '#FEF9C3', fogColor: '#8B7238' })
    })
]);

const DANIEL_LEVELS = Object.freeze([
    Object.freeze({
        levelNum: 1,
        title: 'Royal Scroll Courtroom',
        locationName: 'Royal Scroll Courtroom',
        zoneBadge: 'Scroll Courtroom',
        dioramaType: 'daniel_scroll_courtroom',
        scriptureRef: 'Dan 6:1–5',
        goalSummary: 'Explore the marble-columned administrative hall with scribe desks, ledger shelves, and seal chests to gather 3 fair-stewardship seals, dodge rumor shadows, and clear the Royal Seal Echo Gate.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 240,
        parSeconds: 185,
        goldTargetScore: 760,
        trailLengthUnits: 112,
        hazardsCount: 2,
        hazardTypes: Object.freeze(['shadow_wave', 'shadow_wave']),
        hazards: Object.freeze([
            Object.freeze({ id: 'daniel1-h1', type: 'shadow_wave', x: -1.5, z: -28, amp: 4.0, speed: 1.25, radius: 1.7 }),
            Object.freeze({ id: 'daniel1-h2', type: 'shadow_wave', x: 1.8, z: -56, amp: 4.2, speed: 1.35, radius: 1.7 })
        ]),
        collectiblesCount: 3,
        supplies: Object.freeze([
            Object.freeze({ key: 'stewardship_seal_1', label: 'Ledger Integrity Seal', x: -5.4, z: -18.0 }),
            Object.freeze({ key: 'stewardship_seal_2', label: 'Fairness Scroll Seal', x: 5.4, z: -40.0 }),
            Object.freeze({ key: 'stewardship_seal_3', label: 'Royal Trust Seal', x: -4.6, z: -58.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'seal1', label: 'Gather Ledger Integrity Seal at scribe desk', targetType: 'supply', supplyIndex: 0 }),
            Object.freeze({ id: 'seal2', label: 'Collect Fairness Scroll Seal beside ledger shelves', targetType: 'supply', supplyIndex: 1 }),
            Object.freeze({ id: 'gate1', label: 'Open Royal Courtroom Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'ascend', label: 'Step toward the upper prayer stairs', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'daniel1-r1', label: 'Golden Wax Stamp', x: 6.4, z: -28.0 }),
            Object.freeze({ id: 'daniel1-r2', label: 'Scribe Inkwell Charm', x: -6.4, z: -56.0 })
        ]),
        hasPrayerPulse: false,
        hasDetourCoins: false,
        hasWatchBeams: false,
        spriteHint: 'Peek inside the marble archive alcove along the eastern ledger shelves.',
        hiddenSpritePos: Object.freeze({ x: 12.6, y: 1.15, z: -42.0, hint: 'Peek inside the marble archive alcove along the eastern ledger shelves.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Marble Scribe Hall', progressFrac: 0.28, x: 0, z: -24, cue: 'Gather fair-stewardship seals with steady honesty.' }),
            Object.freeze({ index: 2, label: 'Seal Chest Gallery', progressFrac: 0.56, x: 0, z: -50, cue: 'Dodge swirling rumor shadows along the columns.' }),
            Object.freeze({ index: 3, label: 'Upper Stair Arch', progressFrac: 0.96, x: 0, z: -90, cue: 'Head upstairs to keep your daily prayer rhythm.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'daniel-1-1',
                progressFrac: 0.72,
                gateStyle: 'stone_arch',
                prompt: 'Why did King Darius trust Daniel?',
                choices: Object.freeze(['He was faithful and honest', 'He made boastful speeches']),
                correctIndex: 0,
                verseRef: 'Dan 6:3–4',
                echoLine: 'Quiet honesty and faithful work shine clearly even under scrutiny.'
            })
        ]),
        skyStart: Object.freeze({ top: '#1E3A8A', mid: '#6366F1', bottom: '#FDE68A', fogColor: '#3B3F6B' }),
        skyEnd: Object.freeze({ top: '#1E1B4B', mid: '#4F46E5', bottom: '#FCD34D', fogColor: '#312E61' })
    }),
    Object.freeze({
        levelNum: 2,
        title: 'Upper Window Prayer Chamber',
        locationName: 'Upper Window Prayer Chamber',
        zoneBadge: 'Prayer Chamber',
        dioramaType: 'daniel_window_chamber',
        scriptureRef: 'Dan 6:6–10',
        goalSummary: 'Walk the walled upstairs chamber with its open arched skyline window, shutters, woven prayer rug, and oil lamps; skip decoy edict banners, pull 2 light-shutter levers, and clear 2 Echo Gates.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 245,
        parSeconds: 195,
        goldTargetScore: 980,
        trailLengthUnits: 128,
        hazardsCount: 3,
        hazardTypes: Object.freeze(['shadow_wave', 'wind_gust', 'shadow_wave']),
        hazards: Object.freeze([
            Object.freeze({ id: 'daniel2-h1', type: 'shadow_wave', x: 1.4, z: -26, amp: 4.2, speed: 1.35, radius: 1.7 }),
            Object.freeze({ id: 'daniel2-h2', type: 'wind_gust', x: -1.6, z: -60, amp: 4.4, speed: 1.45, radius: 1.75 }),
            Object.freeze({ id: 'daniel2-h3', type: 'shadow_wave', x: 1.4, z: -92, amp: 4.2, speed: 1.5, radius: 1.75 })
        ]),
        collectiblesCount: 3,
        supplies: Object.freeze([
            Object.freeze({ key: 'prayer_lamp_oil', label: 'Evening Lamp Oil', x: -4.8, z: -18.0 }),
            Object.freeze({ key: 'psalm_scroll', label: 'Gratitude Psalm Scroll', x: 4.8, z: -50.0 }),
            Object.freeze({ key: 'window_lantern', label: 'Open-Window Lantern', x: -4.4, z: -84.0 })
        ]),
        bridgeLevers: Object.freeze([
            Object.freeze({ id: 'shutter_lever_1', label: 'West Light-Shutter Lever', leverX: -7.4, leverZ: -38.0, bridgeX: 0, bridgeZ: -42.0 }),
            Object.freeze({ id: 'shutter_lever_2', label: 'East Light-Shutter Lever', leverX: 7.4, leverZ: -74.0, bridgeX: 0, bridgeZ: -78.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'lever1', label: 'Pull West Light-Shutter Lever', targetType: 'lever', leverIndex: 0 }),
            Object.freeze({ id: 'gate1', label: 'Open Prayer Rug Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'lever2', label: 'Pull East Light-Shutter Lever', targetType: 'lever', leverIndex: 1 }),
            Object.freeze({ id: 'gate2', label: 'Open Arched Skyline Echo Gate', targetType: 'gate', gateIndex: 1 })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'daniel2-r1', label: 'Woven Prayer Tassel', x: 6.2, z: -26.0 }),
            Object.freeze({ id: 'daniel2-r2', label: 'Brass Shutter Pin', x: -6.4, z: -60.0 }),
            Object.freeze({ id: 'daniel2-r3', label: 'Skyline Oil Wick', x: 6.0, z: -92.0 })
        ]),
        hasPrayerPulse: false,
        hasDetourCoins: true,
        hasWatchBeams: false,
        spriteHint: 'Check the sunlit corner alcove behind the western oil-lamp stand.',
        hiddenSpritePos: Object.freeze({ x: -12.8, y: 1.15, z: -62.0, hint: 'Check the sunlit corner alcove behind the western oil-lamp stand.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Woven Prayer Rug', progressFrac: 0.30, x: 0, z: -32, cue: 'Skip decoy edict banners and keep praying with thanks.' }),
            Object.freeze({ index: 2, label: 'Arched Skyline Window', progressFrac: 0.64, x: 0, z: -76, cue: 'Open both light-shutters to keep peace shining.' }),
            Object.freeze({ index: 3, label: 'Chamber Threshold', progressFrac: 0.96, x: 0, z: -114, cue: 'Step down calmly into the palace courtyard.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'daniel-2-1',
                progressFrac: 0.44,
                gateStyle: 'hinged_door',
                prompt: 'How often did Daniel kneel and give thanks?',
                choices: Object.freeze(['Three times every day', 'Only once a year']),
                correctIndex: 0,
                verseRef: 'Dan 6:10',
                echoLine: 'Daniel kept praying and thanking God three times every day.'
            }),
            Object.freeze({
                id: 'daniel-2-2',
                progressFrac: 0.80,
                gateStyle: 'stone_arch',
                prompt: 'What did Daniel do after the decree?',
                choices: Object.freeze(['Hid in panic', 'Prayed calmly with gratitude', 'Argued loudly']),
                correctIndex: 1,
                verseRef: 'Dan 6:10',
                echoLine: 'Daily gratitude anchors the heart in calm courage when pressure rises.'
            })
        ]),
        skyStart: Object.freeze({ top: '#1E1B4B', mid: '#4338CA', bottom: '#FDBA74', fogColor: '#3B2F5C' }),
        skyEnd: Object.freeze({ top: '#0F172A', mid: '#312E81', bottom: '#F59E0B', fogColor: '#29244A' })
    }),
    Object.freeze({
        levelNum: 3,
        title: 'Palace Courtyard & Decoy Traps',
        locationName: 'Palace Courtyard & Decoy Traps',
        zoneBadge: 'Palace Courtyard',
        dioramaType: 'daniel_palace_courtyard',
        scriptureRef: 'Dan 6:11–15',
        goalSummary: 'Cross the grand colonnaded courtyard with its central fountain, guard alcoves, and rotating watch-lantern beams; use Prayer Pulse golden calm rings to pass prowling shadow patrols and clear 2 Echo Gates.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 255,
        parSeconds: 205,
        goldTargetScore: 1080,
        trailLengthUnits: 138,
        hazardsCount: 4,
        hazardTypes: Object.freeze(['watch_beam', 'shadow_lion', 'watch_beam', 'shadow_lion']),
        hazards: Object.freeze([
            Object.freeze({ id: 'daniel3-h1', type: 'watch_beam', x: 0, z: -26, amp: 3.4, speed: 1.2, radius: 2.0 }),
            Object.freeze({ id: 'daniel3-h2', type: 'shadow_lion', x: -1.6, z: -56, amp: 5.0, speed: 1.45, radius: 1.85 }),
            Object.freeze({ id: 'daniel3-h3', type: 'watch_beam', x: 0, z: -84, amp: 3.6, speed: 1.32, radius: 2.05 }),
            Object.freeze({ id: 'daniel3-h4', type: 'shadow_lion', x: 1.6, z: -108, amp: 5.2, speed: 1.55, radius: 1.85 })
        ]),
        collectiblesCount: 3,
        supplies: Object.freeze([
            Object.freeze({ key: 'courtyard_lamp', label: 'Colonnade Peace Lamp', x: -5.6, z: -22.0 }),
            Object.freeze({ key: 'fountain_token', label: 'Still Water Token', x: 5.6, z: -64.0 }),
            Object.freeze({ key: 'steady_mantle', label: 'Faithful Watch Scroll', x: -5.0, z: -96.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'pulse1', label: 'Use Prayer Pulse to calm courtyard shadow patrols', targetType: 'supply', supplyIndex: 0 }),
            Object.freeze({ id: 'gate1', label: 'Open Central Fountain Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'scroll2', label: 'Gather courtyard lamps past watch-lantern beams', targetType: 'supply', supplyIndex: 1 }),
            Object.freeze({ id: 'gate2', label: 'Open Courtyard Arch Echo Gate', targetType: 'gate', gateIndex: 1 })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'daniel3-r1', label: 'Fountain Mosaic Tile', x: 6.8, z: -26.0 }),
            Object.freeze({ id: 'daniel3-r2', label: 'Golden Pillar Ring', x: -6.8, z: -56.0 }),
            Object.freeze({ id: 'daniel3-r3', label: 'Courtyard Amber Seal', x: 6.8, z: -108.0 })
        ]),
        hasPrayerPulse: true,
        hasDetourCoins: true,
        hasWatchBeams: true,
        spriteHint: 'Search the quiet marble alcove east of the central courtyard fountain.',
        hiddenSpritePos: Object.freeze({ x: 13.0, y: 1.15, z: -66.0, hint: 'Search the quiet marble alcove east of the central courtyard fountain.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'West Colonnade', progressFrac: 0.28, x: 0, z: -32, cue: 'Tap Prayer Pulse to freeze prowling shadows calmly!' }),
            Object.freeze({ index: 2, label: 'Central Fountain', progressFrac: 0.62, x: 0, z: -78, cue: 'Step smoothly between rotating watch-lantern beams.' }),
            Object.freeze({ index: 3, label: 'Den Courtyard Gate', progressFrac: 0.96, x: 0, z: -124, cue: 'Enter the night watch with peaceful trust.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'daniel-3-1',
                progressFrac: 0.42,
                gateStyle: 'stone_arch',
                prompt: 'How did King Darius feel about the trap?',
                choices: Object.freeze(['Deeply distressed for Daniel', 'Glad to punish him']),
                correctIndex: 0,
                verseRef: 'Dan 6:14',
                echoLine: 'King Darius worked until sunset trying to rescue his faithful friend.'
            }),
            Object.freeze({
                id: 'daniel-3-2',
                progressFrac: 0.82,
                gateStyle: 'hinged_door',
                prompt: 'What blessing did the king speak to Daniel?',
                choices: Object.freeze(['Flee in secret', 'May your God rescue you', 'Forget your prayers']),
                correctIndex: 1,
                verseRef: 'Dan 6:16',
                echoLine: 'Even the king recognized Daniel’s steady faithfulness to God.'
            })
        ]),
        skyStart: Object.freeze({ top: '#0F172A', mid: '#312E81', bottom: '#D97706', fogColor: '#252347' }),
        skyEnd: Object.freeze({ top: '#090D1F', mid: '#1E293B', bottom: '#B45309', fogColor: '#1B2038' })
    }),
    Object.freeze({
        levelNum: 4,
        title: 'The Stone-Sealed Den',
        locationName: 'The Stone-Sealed Den',
        zoneBadge: 'Stone-Sealed Den',
        dioramaType: 'daniel_stone_den',
        scriptureRef: 'Dan 6:16–20',
        goalSummary: 'Walk the circular terraced stone pit lit by torch sconces and arched alcoves; trigger Prayer Pulse to freeze 3 patrolling shadow-lion silhouettes calmly inside golden peace rings, light 3 alcove beacons, and clear 3 Echo Gates.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 260,
        parSeconds: 210,
        goldTargetScore: 1220,
        trailLengthUnits: 148,
        hazardsCount: 3,
        hazardTypes: Object.freeze(['shadow_lion', 'shadow_lion', 'shadow_lion']),
        hazards: Object.freeze([
            Object.freeze({ id: 'daniel4-h1', type: 'shadow_lion', x: -1.8, z: -30, amp: 5.2, speed: 1.5, radius: 1.9 }),
            Object.freeze({ id: 'daniel4-h2', type: 'shadow_lion', x: 1.8, z: -72, amp: 5.4, speed: 1.6, radius: 1.9 }),
            Object.freeze({ id: 'daniel4-h3', type: 'shadow_lion', x: -1.2, z: -108, amp: 5.2, speed: 1.68, radius: 1.9 })
        ]),
        collectiblesCount: 3,
        supplies: Object.freeze([
            Object.freeze({ key: 'alcove_ember_1', label: 'Quiet Trust Ember', x: -5.8, z: -22.0 }),
            Object.freeze({ key: 'alcove_ember_2', label: 'Peace Ring Torch', x: 5.8, z: -64.0 }),
            Object.freeze({ key: 'alcove_ember_3', label: 'Steadfast Watch Lamp', x: -5.4, z: -100.0 })
        ]),
        careStations: Object.freeze([
            Object.freeze({ id: 'den_beacon_1', label: '1. Light West Alcove Beacon', x: -6.2, z: -42.0 }),
            Object.freeze({ id: 'den_beacon_2', label: '2. Light East Alcove Beacon', x: 6.2, z: -84.0 }),
            Object.freeze({ id: 'den_beacon_3', label: '3. Light Center Peace Beacon', x: 0.0, z: -116.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'gate1', label: 'Open First Den Terraces Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'beacons', label: 'Light all 3 stone alcove beacons with Prayer Pulse', targetType: 'station' }),
            Object.freeze({ id: 'gate2', label: 'Open Second Stone Arch Echo Gate', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'gate3', label: 'Open Night Watch Echo Gate', targetType: 'gate', gateIndex: 2 })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'daniel4-r1', label: 'Peace Ring Medallion', x: 6.8, z: -30.0 }),
            Object.freeze({ id: 'daniel4-r2', label: 'Torch Sconce Ember', x: -6.8, z: -72.0 }),
            Object.freeze({ id: 'daniel4-r3', label: 'Night Watch Lantern', x: 6.6, z: -108.0 })
        ]),
        hasPrayerPulse: true,
        hasDetourCoins: false,
        hasWatchBeams: false,
        spriteHint: 'Look inside the arched stone niche along the western terraced pit wall.',
        hiddenSpritePos: Object.freeze({ x: -13.2, y: 1.15, z: -76.0, hint: 'Look inside the arched stone niche along the western terraced pit wall.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Upper Stone Ledge', progressFrac: 0.28, x: 0, z: -36, cue: 'Hold steady — Prayer Pulse calms prowling shadow-lions!' }),
            Object.freeze({ index: 2, label: 'Terraced Pit Ring', progressFrac: 0.62, x: 0, z: -88, cue: 'Light every alcove beacon inside the quiet den.' }),
            Object.freeze({ index: 3, label: 'Dawn Stair Foot', progressFrac: 0.96, x: 0, z: -134, cue: 'First light is breaking above the stone seal!' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'daniel-4-1',
                progressFrac: 0.24,
                gateStyle: 'stone_arch',
                prompt: 'How did God protect Daniel overnight?',
                choices: Object.freeze(['Sent an angel to bring peace', 'Told him to fight']),
                correctIndex: 0,
                verseRef: 'Dan 6:22',
                echoLine: 'God sent his messenger to keep Daniel safe all night.'
            }),
            Object.freeze({
                id: 'daniel-4-2',
                progressFrac: 0.56,
                gateStyle: 'stone_arch',
                prompt: 'How did the king spend that night?',
                choices: Object.freeze(['Feasting with music', 'Fasting and awake in concern', 'Traveling away']),
                correctIndex: 1,
                verseRef: 'Dan 6:18',
                echoLine: 'The king stayed awake and hurried to the den at dawn.'
            }),
            Object.freeze({
                id: 'daniel-4-3',
                progressFrac: 0.86,
                gateStyle: 'hinged_door',
                prompt: 'What kept Daniel calm in the dark pit?',
                choices: Object.freeze(['Trusting God’s steady presence', 'Heavy iron armor']),
                correctIndex: 0,
                verseRef: 'Dan 6:23',
                echoLine: 'Trusting God’s steady presence replaces fear with deep, quiet peace.'
            })
        ]),
        skyStart: Object.freeze({ top: '#090D1F', mid: '#1E293B', bottom: '#475569', fogColor: '#141B2D' }),
        skyEnd: Object.freeze({ top: '#1E1B4B', mid: '#312E81', bottom: '#D97706', fogColor: '#262547' })
    }),
    Object.freeze({
        levelNum: 5,
        title: 'Dawn Watch & Stone Roll-Back',
        locationName: 'Dawn Watch & Stone Roll-Back',
        zoneBadge: 'Dawn Ascent',
        dioramaType: 'daniel_dawn_ascent',
        scriptureRef: 'Dan 6:21–24, 26–27',
        goalSummary: 'Step from the midnight den floor up to the entrance seal stone and morning veranda; raise 3 sunrise light braziers, sustain Prayer Pulse through the final shadow wave, and physically roll the entrance stone aside into dawn light.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 270,
        parSeconds: 220,
        goldTargetScore: 1380,
        trailLengthUnits: 146,
        hazardsCount: 3,
        hazardTypes: Object.freeze(['shadow_lion', 'shadow_wave', 'shadow_lion']),
        hazards: Object.freeze([
            Object.freeze({ id: 'daniel5-h1', type: 'shadow_lion', x: -1.5, z: -28, amp: 5.0, speed: 1.55, radius: 1.9 }),
            Object.freeze({ id: 'daniel5-h2', type: 'shadow_wave', x: 1.5, z: -58, amp: 5.2, speed: 1.62, radius: 1.85 }),
            Object.freeze({ id: 'daniel5-h3', type: 'shadow_lion', x: 0.0, z: -86, amp: 5.4, speed: 1.68, radius: 1.9 })
        ]),
        collectiblesCount: 3,
        supplies: Object.freeze([
            Object.freeze({ key: 'dawn_flame_1', label: 'First-Light Ember', x: -4.2, z: -18.0 }),
            Object.freeze({ key: 'dawn_flame_2', label: 'Morning Watch Spark', x: 4.2, z: -48.0 }),
            Object.freeze({ key: 'dawn_flame_3', label: 'Sunrise Song Torch', x: -4.0, z: -76.0 })
        ]),
        careStations: Object.freeze([
            Object.freeze({ id: 'sunrise_brazier_1', label: '1. Raise First Sunrise Brazier', x: -4.8, z: -98.0 }),
            Object.freeze({ id: 'sunrise_brazier_2', label: '2. Raise Second Sunrise Brazier', x: 4.8, z: -110.0 }),
            Object.freeze({ id: 'sunrise_brazier_3', label: '3. Raise Dawn Veranda Brazier', x: 0.0, z: -120.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'gate1', label: 'Open First Ascent Step Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'braziers', label: 'Raise all 3 sunrise light braziers', targetType: 'station' }),
            Object.freeze({ id: 'gate2', label: 'Roll back the Entrance Seal Stone Echo Gate', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'veranda', label: 'Step out onto the golden dawn veranda', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'daniel5-r1', label: 'Dawn Watch Signet', x: 6.4, z: -28.0 }),
            Object.freeze({ id: 'daniel5-r2', label: 'Golden Sunrise Coin', x: -6.4, z: -58.0 }),
            Object.freeze({ id: 'daniel5-r3', label: 'Veranda Peace Crest', x: 6.2, z: -86.0 })
        ]),
        hasPrayerPulse: true,
        hasRollingSealStone: true,
        hasDetourCoins: false,
        hasWatchBeams: false,
        spriteHint: 'Peek beside the sunlit stone pillar on the eastern dawn veranda wall.',
        hiddenSpritePos: Object.freeze({ x: 11.4, y: 1.15, z: -114.0, hint: 'Peek beside the sunlit stone pillar on the eastern dawn veranda wall.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Den Ascent Steps', progressFrac: 0.28, x: 0, z: -34, cue: 'Use Prayer Pulse to keep every shadow calm.' }),
            Object.freeze({ index: 2, label: 'Sunrise Brazier Terrace', progressFrac: 0.68, x: 0, z: -94, cue: 'Raise all 3 sunrise braziers before the seal stone!' }),
            Object.freeze({ index: 3, label: 'Morning Veranda', progressFrac: 0.96, x: 0, z: -132, cue: 'The stone rolls back — step into joyful morning light!' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'daniel-5-1',
                progressFrac: 0.44,
                gateStyle: 'stone_arch',
                prompt: 'How was Daniel found at sunrise?',
                choices: Object.freeze(['Completely safe and unharmed', 'Exhausted and forgotten']),
                correctIndex: 0,
                verseRef: 'Dan 6:23',
                echoLine: 'Not one scratch touched Daniel because he trusted his God.'
            }),
            Object.freeze({
                id: 'daniel-5-2',
                progressFrac: 0.88,
                gateStyle: 'rolling_stone',
                prompt: 'What did King Darius proclaim across the land?',
                choices: Object.freeze(['Only fear rules', 'God rescues and endures forever', 'Close all windows']),
                correctIndex: 1,
                verseRef: 'Dan 6:26–27',
                echoLine: 'The stone rolled back and all heard of God’s faithfulness.'
            })
        ]),
        skyStart: Object.freeze({ top: '#0F172A', mid: '#312E81', bottom: '#D97706', fogColor: '#1E2442' }),
        skyEnd: Object.freeze({ top: '#0284C7', mid: '#F59E0B', bottom: '#FEF3C7', fogColor: '#8B6834' })
    })
]);

const DAVID_LEVELS = Object.freeze([
    Object.freeze({
        levelNum: 1,
        title: "Shepherd's Pasture & Provision Cart",
        locationName: "Shepherd's Pasture & Provision Cart",
        zoneBadge: "Shepherd's Pasture",
        dioramaType: 'david_pasture_camp',
        scriptureRef: '1 Sam 17:12–20',
        goalSummary: 'Explore the walled wooden supply fence, sheep shed, and loaded provision cart to gather bread, roasted grain, and cheese bundles, then clear the Pasture Gate.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 240,
        parSeconds: 185,
        goldTargetScore: 760,
        trailLengthUnits: 112,
        hazardsCount: 2,
        hazardTypes: Object.freeze(['wind_gust', 'wind_gust']),
        hazards: Object.freeze([
            Object.freeze({ id: 'david1-h1', type: 'wind_gust', x: -1.4, z: -28, amp: 3.8, speed: 1.25, radius: 1.65 }),
            Object.freeze({ id: 'david1-h2', type: 'wind_gust', x: 1.6, z: -56, amp: 4.0, speed: 1.35, radius: 1.65 })
        ]),
        collectiblesCount: 3,
        supplies: Object.freeze([
            Object.freeze({ key: 'pasture_bread', label: 'Warm Loaves Bundle', x: -5.2, z: -18.0 }),
            Object.freeze({ key: 'roasted_grain', label: 'Roasted Grain Sack', x: 5.2, z: -38.0 }),
            Object.freeze({ key: 'cheese_pack', label: 'Hillside Cheese Pack', x: -4.4, z: -58.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'bread', label: 'Gather Warm Loaves Bundle by the sheep shed', targetType: 'supply', supplyIndex: 0 }),
            Object.freeze({ id: 'grain', label: 'Collect Roasted Grain & Cheese for the provision cart', targetType: 'supply', supplyIndex: 1 }),
            Object.freeze({ id: 'gate1', label: 'Open Pasture Fence Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'depart', label: 'Set out toward the ridge camp with provisions', targetType: 'goal' })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'david1-r1', label: 'Carved Shepherd Harp', x: 6.2, z: -28.0 }),
            Object.freeze({ id: 'david1-r2', label: 'Wool Fleece Ribbon', x: -6.2, z: -56.0 })
        ]),
        hasVirtueStones: false,
        hasCouragePulse: false,
        hasHeavyArmorSlowZones: false,
        spriteHint: 'Peek behind the stacked hay bales along the eastern wooden sheep shed.',
        hiddenSpritePos: Object.freeze({ x: 12.4, y: 1.15, z: -40.0, hint: 'Peek behind the stacked hay bales along the eastern wooden sheep shed.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Wooden Sheep Shed', progressFrac: 0.28, x: 0, z: -24, cue: 'Pack bread, roasted grain, and cheese for your brothers.' }),
            Object.freeze({ index: 2, label: 'Loaded Provision Cart', progressFrac: 0.56, x: 0, z: -50, cue: 'Faithful errands prepare us for bigger moments.' }),
            Object.freeze({ index: 3, label: 'Pasture Trail Gate', progressFrac: 0.96, x: 0, z: -90, cue: 'Head toward the hilltop camp with a cheerful heart.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'david-1-1',
                progressFrac: 0.72,
                gateStyle: 'timber_gate',
                prompt: 'What everyday errand brought David to the camp?',
                choices: Object.freeze(['Bringing food to his brothers', 'Searching for gold crowns']),
                correctIndex: 0,
                verseRef: '1 Sam 17:17–20',
                echoLine: 'David began his journey simply by carrying food faithfully for his family.'
            })
        ]),
        skyStart: Object.freeze({ top: '#0284C7', mid: '#38BDF8', bottom: '#FEF3C7', fogColor: '#5B7C6B' }),
        skyEnd: Object.freeze({ top: '#0369A1', mid: '#0EA5E9', bottom: '#FDE68A', fogColor: '#527160' })
    }),
    Object.freeze({
        levelNum: 2,
        title: 'Ridge Camp & Armor Tent',
        locationName: 'Ridge Camp & Armor Tent',
        zoneBadge: 'Armor Tent',
        dioramaType: 'david_armor_tent',
        scriptureRef: '1 Sam 17:21–39',
        goalSummary: 'Navigate hillside canvas tents, bronze gear racks, and oversized heavy bronze armor mannequins that gently slow your stride if brushed; set aside heavy armor, pick up shepherd sling and staff, and clear 2 Echo Gates.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 245,
        parSeconds: 195,
        goldTargetScore: 980,
        trailLengthUnits: 126,
        hazardsCount: 3,
        hazardTypes: Object.freeze(['wind_gust', 'shadow_wave', 'wind_gust']),
        hazards: Object.freeze([
            Object.freeze({ id: 'david2-h1', type: 'wind_gust', x: 1.4, z: -26, amp: 4.2, speed: 1.35, radius: 1.7 }),
            Object.freeze({ id: 'david2-h2', type: 'shadow_wave', x: -1.6, z: -60, amp: 4.4, speed: 1.45, radius: 1.75 }),
            Object.freeze({ id: 'david2-h3', type: 'wind_gust', x: 1.2, z: -90, amp: 4.2, speed: 1.5, radius: 1.75 })
        ]),
        collectiblesCount: 3,
        supplies: Object.freeze([
            Object.freeze({ key: 'shepherd_staff', label: 'Simple Shepherd Staff', x: -4.8, z: -20.0 }),
            Object.freeze({ key: 'leather_pouch', label: 'Shepherd Pouch', x: 4.8, z: -52.0 }),
            Object.freeze({ key: 'shepherd_sling', label: 'Woven Shepherd Sling', x: -4.4, z: -84.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'staff', label: 'Pick up Simple Shepherd Staff (avoid heavy armor)', targetType: 'supply', supplyIndex: 0 }),
            Object.freeze({ id: 'gate1', label: 'Open Ridge Tent Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'sling', label: 'Collect Shepherd Pouch & Woven Sling', targetType: 'supply', supplyIndex: 2 }),
            Object.freeze({ id: 'gate2', label: 'Open Valley Trailhead Echo Gate', targetType: 'gate', gateIndex: 1 })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'david2-r1', label: 'Camp Lantern Hook', x: 6.4, z: -26.0 }),
            Object.freeze({ id: 'david2-r2', label: 'Oak Staff Carving', x: -6.4, z: -60.0 }),
            Object.freeze({ id: 'david2-r3', label: 'Woven Cord Charm', x: 6.2, z: -90.0 })
        ]),
        hasVirtueStones: false,
        hasCouragePulse: false,
        hasHeavyArmorSlowZones: true,
        hasDetourCoins: true,
        spriteHint: 'Look inside the quiet western supply tent past the bronze armor stands.',
        hiddenSpritePos: Object.freeze({ x: -12.8, y: 1.15, z: -62.0, hint: 'Look inside the quiet western supply tent past the bronze armor stands.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Hillside Canvas Tents', progressFrac: 0.30, x: 0, z: -32, cue: 'Heavy bronze armor slows you down — step light!' }),
            Object.freeze({ index: 2, label: 'King’s Armor Stand', progressFrac: 0.64, x: 0, z: -74, cue: 'Trust the everyday gifts God already gave you.' }),
            Object.freeze({ index: 3, label: 'Brook Descent Path', progressFrac: 0.96, x: 0, z: -112, cue: 'Walk down to the cool valley brook.' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'david-2-1',
                progressFrac: 0.40,
                gateStyle: 'timber_gate',
                prompt: 'Why did David set aside heavy armor?',
                choices: Object.freeze(['He was not used to it', 'It was too bright']),
                correctIndex: 0,
                verseRef: '1 Sam 17:38–39',
                echoLine: 'Courage grows when we serve faithfully as who God made us.'
            }),
            Object.freeze({
                id: 'david-2-2',
                progressFrac: 0.80,
                gateStyle: 'stone_arch',
                prompt: 'What did David choose instead of heavy bronze?',
                choices: Object.freeze(['A chariot team', 'His shepherd staff and sling', 'A taller helmet']),
                correctIndex: 1,
                verseRef: '1 Sam 17:40',
                echoLine: 'God equips humble hearts with familiar everyday gifts for extraordinary service.'
            })
        ]),
        skyStart: Object.freeze({ top: '#0369A1', mid: '#0284C7', bottom: '#FDE68A', fogColor: '#5B6C6E' }),
        skyEnd: Object.freeze({ top: '#075985', mid: '#0EA5E9', bottom: '#FEF3C7', fogColor: '#4C6B73' })
    }),
    Object.freeze({
        levelNum: 3,
        title: 'Valley Brook & Five Smooth Stones',
        locationName: 'Valley Brook & Five Smooth Stones',
        zoneBadge: 'Valley Brook',
        dioramaType: 'david_valley_brook',
        scriptureRef: '1 Sam 17:40',
        goalSummary: 'Follow the winding stone brook with stepping stones, reeds, bank alcoves, and shadow-gust currents; gather 5 smooth Virtue Stones (Trust, Calm, Truth, Brave, Humble), pull 2 stepping-stone levers, and clear 2 Echo Gates.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 255,
        parSeconds: 205,
        goldTargetScore: 1120,
        trailLengthUnits: 138,
        hazardsCount: 3,
        hazardTypes: Object.freeze(['wind_gust', 'shadow_wave', 'wind_gust']),
        hazards: Object.freeze([
            Object.freeze({ id: 'david3-h1', type: 'wind_gust', x: -1.4, z: -26, amp: 4.5, speed: 1.4, radius: 1.75 }),
            Object.freeze({ id: 'david3-h2', type: 'shadow_wave', x: 1.6, z: -64, amp: 4.8, speed: 1.5, radius: 1.85 }),
            Object.freeze({ id: 'david3-h3', type: 'wind_gust', x: -1.2, z: -102, amp: 4.6, speed: 1.58, radius: 1.8 })
        ]),
        collectiblesCount: 5,
        supplies: Object.freeze([
            Object.freeze({ key: 'virtue_stone_trust', label: 'Smooth Stone: Trust', virtue: 'Trust', x: -4.2, z: -16.0 }),
            Object.freeze({ key: 'virtue_stone_calm', label: 'Smooth Stone: Calm', virtue: 'Calm', x: 4.6, z: -34.0 }),
            Object.freeze({ key: 'virtue_stone_truth', label: 'Smooth Stone: Truth', virtue: 'Truth', x: -4.6, z: -58.0 }),
            Object.freeze({ key: 'virtue_stone_brave', label: 'Smooth Stone: Brave', virtue: 'Brave', x: 4.4, z: -84.0 }),
            Object.freeze({ key: 'virtue_stone_humble', label: 'Smooth Stone: Humble', virtue: 'Humble', x: -3.8, z: -108.0 })
        ]),
        bridgeLevers: Object.freeze([
            Object.freeze({ id: 'brook_sluice_1', label: 'Upper Stepping-Stone Lever', leverX: -7.4, leverZ: -44.0, bridgeX: 0, bridgeZ: -48.0 }),
            Object.freeze({ id: 'brook_sluice_2', label: 'Lower Sluice-Gate Lever', leverX: 7.4, leverZ: -90.0, bridgeX: 0, bridgeZ: -94.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'stones_start', label: 'Gather 5 Virtue Stones (Trust, Calm, Truth, Brave, Humble)', targetType: 'supply', supplyIndex: 0 }),
            Object.freeze({ id: 'lever1', label: 'Pull Upper Stepping-Stone Lever across the brook', targetType: 'lever', leverIndex: 0 }),
            Object.freeze({ id: 'gate1', label: 'Open Reed Bank Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'gate2', label: 'Open Brook Crossing Echo Gate', targetType: 'gate', gateIndex: 1 })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'david3-r1', label: 'River Quartz Pebble', x: 6.6, z: -26.0 }),
            Object.freeze({ id: 'david3-r2', label: 'Reed Whistle Charm', x: -6.6, z: -64.0 }),
            Object.freeze({ id: 'david3-r3', label: 'Clear Brook Shell', x: 6.4, z: -102.0 })
        ]),
        hasVirtueStones: true,
        hasCouragePulse: false,
        hasHeavyArmorSlowZones: false,
        spriteHint: 'Check the mossy bank alcove tucked behind the eastern brook reeds.',
        hiddenSpritePos: Object.freeze({ x: 13.0, y: 1.15, z: -68.0, hint: 'Check the mossy bank alcove tucked behind the eastern brook reeds.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Upper Brook Bank', progressFrac: 0.28, x: 0, z: -32, cue: 'Gather smooth Virtue Stones along the clear stream.' }),
            Object.freeze({ index: 2, label: 'Reed Stepping Stones', progressFrac: 0.62, x: 0, z: -78, cue: 'Pull both sluice levers to cross the rushing current.' }),
            Object.freeze({ index: 3, label: 'Ravine Footpath', progressFrac: 0.96, x: 0, z: -124, cue: 'All five smooth stones tucked safely in your pouch!' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'david-3-1',
                progressFrac: 0.50,
                gateStyle: 'drawbridge',
                prompt: 'How many smooth stones did David pick?',
                choices: Object.freeze(['Five smooth stones', 'Fifty heavy boulders']),
                correctIndex: 0,
                verseRef: '1 Sam 17:40',
                echoLine: 'David chose five smooth stones from the stream for his pouch.'
            }),
            Object.freeze({
                id: 'david-3-2',
                progressFrac: 0.84,
                gateStyle: 'stone_arch',
                prompt: 'What turns small gifts into steady courage?',
                choices: Object.freeze(['Loud boasting', 'Calm trust in God', 'Hiding away']),
                correctIndex: 1,
                verseRef: '1 Sam 17:37, 40',
                echoLine: 'Remembering how God helped us before fills small steps with steady trust.'
            })
        ]),
        skyStart: Object.freeze({ top: '#0369A1', mid: '#0EA5E9', bottom: '#BAE6FD', fogColor: '#3B6E8C' }),
        skyEnd: Object.freeze({ top: '#1D4ED8', mid: '#38BDF8', bottom: '#FDE68A', fogColor: '#486C82' })
    }),
    Object.freeze({
        levelNum: 4,
        title: 'The Valley Echo Ridge',
        locationName: 'The Valley Echo Ridge',
        zoneBadge: 'Echo Ridge',
        dioramaType: 'david_echo_ridge',
        scriptureRef: '1 Sam 17:41–47',
        goalSummary: 'Cross the terraced ravine amphitheater between opposing cliffs while sheltering behind boulders from sweeping intimidation shadow waves from a distant towering silhouette, and unlock 3 physical Echo Gates.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 260,
        parSeconds: 210,
        goldTargetScore: 1220,
        trailLengthUnits: 148,
        hazardsCount: 4,
        hazardTypes: Object.freeze(['shadow_wave', 'shadow_wave', 'shadow_wave', 'shadow_wave']),
        hazards: Object.freeze([
            Object.freeze({ id: 'david4-h1', type: 'shadow_wave', x: 0, z: -28, amp: 5.4, speed: 1.48, radius: 1.9 }),
            Object.freeze({ id: 'david4-h2', type: 'shadow_wave', x: -1.4, z: -60, amp: 5.6, speed: 1.58, radius: 1.9 }),
            Object.freeze({ id: 'david4-h3', type: 'shadow_wave', x: 1.4, z: -92, amp: 5.5, speed: 1.65, radius: 1.95 }),
            Object.freeze({ id: 'david4-h4', type: 'shadow_wave', x: 0, z: -118, amp: 5.6, speed: 1.72, radius: 1.95 })
        ]),
        collectiblesCount: 3,
        supplies: Object.freeze([
            Object.freeze({ key: 'ridge_banner_1', label: 'Steadfast Heart Banner', x: -5.4, z: -22.0 }),
            Object.freeze({ key: 'ridge_banner_2', label: 'Boulder Shelter Lantern', x: 5.4, z: -66.0 }),
            Object.freeze({ key: 'ridge_banner_3', label: 'Humble Hope Standard', x: -5.0, z: -102.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'gate1', label: 'Shelter behind boulders & open West Ridge Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'banners', label: 'Gather 3 steadfast ridge markers between shadow waves', targetType: 'supply', supplyIndex: 1 }),
            Object.freeze({ id: 'gate2', label: 'Open Ravine Amphitheater Echo Gate', targetType: 'gate', gateIndex: 1 }),
            Object.freeze({ id: 'gate3', label: 'Open Valley Clearing Echo Gate', targetType: 'gate', gateIndex: 2 })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'david4-r1', label: 'Cliffside Amber Stone', x: 6.8, z: -28.0 }),
            Object.freeze({ id: 'david4-r2', label: 'Echo Ridge Compass', x: -6.8, z: -60.0 }),
            Object.freeze({ id: 'david4-r3', label: 'Sunlit Ravine Pin', x: 6.6, z: -92.0 })
        ]),
        hasVirtueStones: false,
        hasCouragePulse: false,
        hasHeavyArmorSlowZones: false,
        spriteHint: 'Peek behind the tall shelter boulder along the western ravine cliff.',
        hiddenSpritePos: Object.freeze({ x: -13.2, y: 1.15, z: -74.0, hint: 'Peek behind the tall shelter boulder along the western ravine cliff.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'West Ravine Ledge', progressFrac: 0.28, x: 0, z: -36, cue: 'Pause behind shelter boulders as fear waves sweep past.' }),
            Object.freeze({ index: 2, label: 'Amphitheater Rim', progressFrac: 0.62, x: 0, z: -88, cue: 'Keep your eyes on God’s strength, not noisy shadows.' }),
            Object.freeze({ index: 3, label: 'Elah Clearing Overlook', progressFrac: 0.96, x: 0, z: -134, cue: 'Step down into the broad Elah Sunrise Clearing!' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'david-4-1',
                progressFrac: 0.24,
                gateStyle: 'stone_arch',
                prompt: 'In whose name did David step forward?',
                choices: Object.freeze(['In the name of the Lord', 'In his own boastful name']),
                correctIndex: 0,
                verseRef: '1 Sam 17:45',
                echoLine: 'David answered loud intimidation with calm confidence in God’s name.'
            }),
            Object.freeze({
                id: 'david-4-2',
                progressFrac: 0.56,
                gateStyle: 'stone_arch',
                prompt: 'What does God use to rescue his people?',
                choices: Object.freeze(['Only towering height', 'Faithful hearts, not heavy gear', 'Loud threats']),
                correctIndex: 1,
                verseRef: '1 Sam 17:47',
                echoLine: 'The whole assembly learned that the Lord saves through faithful, humble hearts.'
            }),
            Object.freeze({
                id: 'david-4-3',
                progressFrac: 0.86,
                gateStyle: 'hinged_door',
                prompt: 'How should we face intimidating shadows?',
                choices: Object.freeze(['With calm trust and steady steps', 'By returning harsh insults']),
                correctIndex: 0,
                verseRef: '1 Sam 17:45–47',
                echoLine: 'Calm trust outlasts noisy fear and brings peace to the whole community.'
            })
        ]),
        skyStart: Object.freeze({ top: '#1E293B', mid: '#475569', bottom: '#F59E0B', fogColor: '#3B3D52' }),
        skyEnd: Object.freeze({ top: '#312E81', mid: '#D97706', bottom: '#FDE68A', fogColor: '#56433E' })
    }),
    Object.freeze({
        levelNum: 5,
        title: 'Elah Sunrise Clearing',
        locationName: 'Elah Sunrise Clearing',
        zoneBadge: 'Elah Clearing',
        dioramaType: 'david_valley_victory',
        scriptureRef: '1 Sam 17:48–54',
        goalSummary: 'Step across the broad valley arena ringed with ridge tents shifting from dusk to sunrise; gather all 5 Virtue Stones, trigger 3 calm Courage Pulse rings to shatter the towering fear-shadow barrier in a golden light wave, and clear the final Echo Gate.',
        lanternCharges: STORY_DEFAULT_LANTERN_CHARGES,
        timeLimitSeconds: 270,
        parSeconds: 220,
        goldTargetScore: 1400,
        trailLengthUnits: 146,
        hazardsCount: 3,
        hazardTypes: Object.freeze(['shadow_wave', 'shadow_wave', 'wind_gust']),
        hazards: Object.freeze([
            Object.freeze({ id: 'david5-h1', type: 'shadow_wave', x: -1.5, z: -28, amp: 5.0, speed: 1.52, radius: 1.85 }),
            Object.freeze({ id: 'david5-h2', type: 'shadow_wave', x: 1.5, z: -58, amp: 5.2, speed: 1.6, radius: 1.9 }),
            Object.freeze({ id: 'david5-h3', type: 'wind_gust', x: 0.0, z: -84, amp: 5.0, speed: 1.65, radius: 1.85 })
        ]),
        collectiblesCount: 5,
        supplies: Object.freeze([
            Object.freeze({ key: 'valley_stone_trust', label: 'Virtue Stone: Trust', virtue: 'Trust', x: -4.4, z: -16.0 }),
            Object.freeze({ key: 'valley_stone_calm', label: 'Virtue Stone: Calm', virtue: 'Calm', x: 4.4, z: -34.0 }),
            Object.freeze({ key: 'valley_stone_truth', label: 'Virtue Stone: Truth', virtue: 'Truth', x: -4.4, z: -50.0 }),
            Object.freeze({ key: 'valley_stone_brave', label: 'Virtue Stone: Brave', virtue: 'Brave', x: 4.4, z: -68.0 }),
            Object.freeze({ key: 'valley_stone_humble', label: 'Virtue Stone: Humble', virtue: 'Humble', x: 0.0, z: -82.0 })
        ]),
        careStations: Object.freeze([
            Object.freeze({ id: 'courage_ring_1', label: '1. Channel Courage Pulse Ring I', x: -4.8, z: -98.0 }),
            Object.freeze({ id: 'courage_ring_2', label: '2. Channel Courage Pulse Ring II', x: 4.8, z: -110.0 }),
            Object.freeze({ id: 'courage_ring_3', label: '3. Shatter Fear-Shadow Barrier in Golden Light', x: 0.0, z: -120.0 })
        ]),
        objectives: Object.freeze([
            Object.freeze({ id: 'virtue_stones', label: 'Gather all 5 Virtue Stones across the valley', targetType: 'supply', supplyIndex: 0 }),
            Object.freeze({ id: 'gate1', label: 'Open Valley Approach Echo Gate', targetType: 'gate', gateIndex: 0 }),
            Object.freeze({ id: 'courage_rings', label: 'Trigger 3 Courage Pulse rings to shatter fear-shadow barrier', targetType: 'station' }),
            Object.freeze({ id: 'gate2', label: 'Open Elah Sunrise Celebration Echo Gate', targetType: 'gate', gateIndex: 1 })
        ]),
        bonusRelics: Object.freeze([
            Object.freeze({ id: 'david5-r1', label: 'Elah Dawn Crest', x: 6.4, z: -28.0 }),
            Object.freeze({ id: 'david5-r2', label: 'Five-Stone Pouch Emblem', x: -6.4, z: -58.0 }),
            Object.freeze({ id: 'david5-r3', label: 'Sunrise Peace Banner', x: 6.2, z: -84.0 })
        ]),
        hasVirtueStones: true,
        hasCouragePulse: true,
        hasHeavyArmorSlowZones: false,
        spriteHint: 'Look beside the sunlit celebration tent along the eastern arena edge.',
        hiddenSpritePos: Object.freeze({ x: 11.4, y: 1.15, z: -114.0, hint: 'Look beside the sunlit celebration tent along the eastern arena edge.' }),
        checkpoints: Object.freeze([
            Object.freeze({ index: 1, label: 'Valley Approach', progressFrac: 0.28, x: 0, z: -34, cue: 'Gather all 5 Virtue Stones as sunrise brightens the ridge.' }),
            Object.freeze({ index: 2, label: 'Courage Pulse Circle', progressFrac: 0.68, x: 0, z: -94, cue: 'Trigger all 3 Courage Pulse rings to shatter the fear-shadow!' }),
            Object.freeze({ index: 3, label: 'Elah Sunrise Arch', progressFrac: 0.96, x: 0, z: -132, cue: 'Fear shattered in golden light — peace returns to the valley!' })
        ]),
        echoGates: Object.freeze([
            Object.freeze({
                id: 'david-5-1',
                progressFrac: 0.44,
                gateStyle: 'stone_arch',
                prompt: 'How did David move toward the challenge?',
                choices: Object.freeze(['Quickly with steady trust', 'Retreating behind tents']),
                correctIndex: 0,
                verseRef: '1 Sam 17:48',
                echoLine: 'Trusting God, David stepped forward calmly while fear gave way to hope.'
            }),
            Object.freeze({
                id: 'david-5-2',
                progressFrac: 0.88,
                gateStyle: 'hinged_door',
                prompt: 'What brought joy to the whole valley?',
                choices: Object.freeze(['Pride and rivalry', 'Humble courage and God’s faithful rescue', 'Heavier shields']),
                correctIndex: 1,
                verseRef: '1 Sam 17:50–52',
                echoLine: 'Humble courage grounded in God lifts fear and unites the entire community.'
            })
        ]),
        skyStart: Object.freeze({ top: '#1E1B4B', mid: '#C2410C', bottom: '#FDBA74', fogColor: '#4E3538' }),
        skyEnd: Object.freeze({ top: '#0284C7', mid: '#F59E0B', bottom: '#FEF9C3', fogColor: '#8B7238' })
    })
]);

// =========================================================================
// ACTIVE ALL-SEASON STORY CATALOG (7 PLAYABLE STORIES — WAVE 1 & 2 COMPLETE)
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
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        levels: SAMARITAN_LEVELS,
        template: 'escort_mercy',
        parSeconds: 185,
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
        mode: 'five_level',
        levelCount: 5,
        challengeTier: 'hard_pilot',
        lifelinesPerLevel: 2,
        wrongGatePenaltySeconds: 10,
        wrongGateLockoutMs: 4000,
        scrollPeekPenaltySeconds: 10,
        hazardSpeedScale: 1.28,
        hitInvulnSeconds: 0.85,
        levels: LOST_SHEEP_LEVELS,
        template: 'search_shepherd',
        parSeconds: 185,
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
        mode: 'five_level',
        levelCount: 5,
        levels: LOAVES_AND_FISHES_LEVELS,
        template: 'gather_multiply',
        parSeconds: 195,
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
    // WAVE 2A — PLAYABLE 5-LEVEL ALL-SEASON STORIES (ROAD TO EMMAUS & SOWER)
    // =========================================================================
    Object.freeze({
        slug: 'road-to-emmaus',
        icon: '🔥',
        title: 'Road to Emmaus',
        subtitle: 'Hearts Burning on the Trail',
        scriptureRef: 'Luke 24:13–35',
        seasonTag: 'all_season',
        seasonLabel: 'All Seasons',
        playable: true,
        archived: false,
        comingInWave2: false,
        mode: 'five_level',
        levelCount: 5,
        levels: EMMAUS_LEVELS,
        template: 'escort_mercy',
        parSeconds: 195,
        requiredBeats: 3,
        sparkHook: 'Walk an evening road where conversation and breaking bread rekindle hope.',
        microCues: Object.freeze([
            'Gather travel clues at Jerusalem Gate.',
            'Walk the dusty waystone road together.',
            'Illuminate scrolls in the Prophets’ garden.',
            'Invite the traveler at evening crossroads.',
            'Break bread at Emmaus hearth and table.'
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
        hiddenSpritePos: Object.freeze({
            x: 11.2,
            y: 1.15,
            z: -118.0,
            hint: 'Peek near the warm stone hearth alcove along the eastern dining room wall.'
        }),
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
        playable: true,
        archived: false,
        comingInWave2: false,
        mode: 'five_level',
        levelCount: 5,
        levels: SOWER_LEVELS,
        template: 'gather_multiply',
        parSeconds: 195,
        requiredBeats: 3,
        sparkHook: 'Scatter generous seeds across sunlit fields and tend open, welcoming soil.',
        microCues: Object.freeze([
            'Gather seed tools inside the shed.',
            'Protect seed markers along farm paths.',
            'Cool rocky beds so deep roots grow.',
            'Prune tangled thorns and skip worry coins.',
            'Reap a golden harvest in the barn.'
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
        hiddenSpritePos: Object.freeze({
            x: 11.4,
            y: 1.15,
            z: -118.0,
            hint: 'Check the warm grain-bin alcove along the eastern Harvest Barn wall.'
        }),
        zones: Object.freeze([
            Object.freeze({ index: 1, label: 'Pathway Edge', x: -6, z: -10, cue: 'Scatter seeds generously.' }),
            Object.freeze({ index: 2, label: 'Terrace Garden', x: 6, z: -20, cue: 'Tend the sunlit garden.' }),
            Object.freeze({ index: 3, label: 'Golden Harvest', x: 0, z: -30, cue: 'Celebrate the growing field.' })
        ]),
        rewards: STANDARD_REWARDS
    }),

    // =========================================================================
    // WAVE 2B — PLAYABLE 5-LEVEL ALL-SEASON STORIES (DANIEL & DAVID)
    // =========================================================================

    Object.freeze({
        slug: 'daniels-steady-light',
        icon: '🦁',
        title: "Daniel's Steady Light",
        subtitle: 'Courage Under the Stars',
        scriptureRef: 'Daniel 6',
        seasonTag: 'all_season',
        seasonLabel: 'All Seasons',
        playable: true,
        archived: false,
        comingInWave2: false,
        mode: 'five_level',
        levelCount: 5,
        levels: DANIEL_LEVELS,
        template: 'search_shepherd',
        parSeconds: 205,
        requiredBeats: 3,
        sparkHook: 'Keep a steady, peaceful light alive when courage is tested in the dark.',
        microCues: Object.freeze([
            'Gather fair-stewardship seals in the courtroom.',
            'Pull window light-shutters in the prayer chamber.',
            'Calm courtyard shadow patrols with Prayer Pulse.',
            'Light stone den beacons inside golden peace rings.',
            'Roll back the entrance stone into golden dawn.'
        ]),
        storyCardEcho: 'Quiet faithfulness in daily prayer builds steady courage when hard moments arrive.',
        catechismEcho: 'Persevering in daily prayer anchors our hearts in trust, peace, and quiet courage.',
        fullStorySummary: Object.freeze([
            'Even when jealous rivals passed a harsh decree forbidding prayer, Daniel kept praying peacefully by his open window with gratitude.',
            'Placed into the stone-sealed den overnight, Daniel trusted God’s calm presence in the darkness.',
            'At sunrise, King Darius hurried to the den, rolled back the stone, and found Daniel safe and unharmed, giving praise for God’s faithfulness.'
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
        hiddenSpritePos: Object.freeze({ x: 11.4, y: 1.15, z: -114.0, hint: 'Peek beside the sunlit stone pillar on the eastern dawn veranda wall.' }),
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
        playable: true,
        archived: false,
        comingInWave2: false,
        mode: 'five_level',
        levelCount: 5,
        levels: DAVID_LEVELS,
        template: 'search_shepherd',
        parSeconds: 205,
        requiredBeats: 3,
        sparkHook: 'Gather five smooth stones by the brook and step forward with humble trust.',
        microCues: Object.freeze([
            'Pack loaves, grain, and cheese in the pasture.',
            'Set aside heavy armor for your shepherd sling.',
            'Gather five smooth Virtue Stones by the brook.',
            'Shelter behind ridge boulders past fear waves.',
            'Channel Courage Pulse to shatter the fear-shadow.'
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
        hiddenSpritePos: Object.freeze({ x: 11.4, y: 1.15, z: -114.0, hint: 'Look beside the sunlit celebration tent along the eastern arena edge.' }),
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
const COMING_SOON_STORIES = Object.freeze(STORY_CATALOG.filter((story) => !story.playable && !story.archived));
const PLAYABLE_STORY_SLUGS = Object.freeze(PLAYABLE_STORIES.map((story) => story.slug));
const FIVE_LEVEL_STORY_SLUGS = Object.freeze(
    PLAYABLE_STORIES.filter((story) => story.mode === 'five_level').map((story) => story.slug)
);
const EVERGREEN_FEATURED_SLUGS = Object.freeze([
    'good-samaritan',
    'lost-sheep',
    'loaves-and-fishes',
    'road-to-emmaus',
    'parable-of-the-sower',
    'daniels-steady-light',
    'david-smooth-stones'
]);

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
    zeroHitClear = false,
    challengeTier = null,
    lifelinesUsed = 0,
    scrollPeeks = 0,
    clueStonesFound = 0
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
    const clampedLifelines = Math.max(0, Math.min(2, Math.floor(Number(lifelinesUsed) || 0)));
    const clampedScrollPeeks = Math.max(0, Math.min(10, Math.floor(Number(scrollPeeks) || 0)));
    const clampedClueStones = Math.max(0, Math.min(2, Math.floor(Number(clueStonesFound) || 0)));
    const isHardPilot = challengeTier === 'hard_pilot';

    const baseScore = 300 + lv * 100;
    const remainingSeconds = Math.max(0, limit - dur);
    const timeBonus = remainingSeconds * 2;
    const echoBonus = echoCount * 120;
    const streakBonus = streak * 40;
    const comboBonus = (clampedCombo - 1) * 75;
    const relicBonus = clampedRelics * 60;
    const zeroHitBonus = isZeroHit ? 100 : 0;
    const spriteBonus = hasSprite ? 200 : 0;
    const clueStoneBonus = clampedClueStones * 35;
    const scholarBonus = (isHardPilot && maxGates > 0 && clampedLifelines === 0 && clampedScrollPeeks === 0 && echoCount >= maxGates)
        ? 150
        : 0;
    const totalScore = baseScore + timeBonus + echoBonus + streakBonus + comboBonus + relicBonus + zeroHitBonus + spriteBonus + clueStoneBonus + scholarBonus;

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
        lifelinesUsed: clampedLifelines,
        scrollPeeks: clampedScrollPeeks,
        clueStonesFound: clampedClueStones,
        clueStoneBonus,
        scholarBonus,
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
 * Strictly rotates ONLY the 7 active evergreen playable stories
 * ('good-samaritan', 'lost-sheep', 'loaves-and-fishes', 'road-to-emmaus',
 * 'parable-of-the-sower', 'daniels-steady-light', 'david-smooth-stones')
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
    COMING_SOON_STORIES,
    PLAYABLE_STORY_SLUGS,
    FIVE_LEVEL_STORY_SLUGS,
    EVERGREEN_FEATURED_SLUGS,
    SAMARITAN_LEVELS,
    LOST_SHEEP_LEVELS,
    LOAVES_AND_FISHES_LEVELS,
    EMMAUS_LEVELS,
    SOWER_LEVELS,
    DANIEL_LEVELS,
    DAVID_LEVELS,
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
